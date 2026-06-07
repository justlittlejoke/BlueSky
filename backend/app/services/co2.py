import urllib.request
import logging
logger = logging.getLogger('bluesky')
NOAA_CO2_URL = 'https://gml.noaa.gov/webdata/ccgg/trends/co2/co2_weekly_mlo.csv'
_MOSCOW_BASE_OFFSET_PPM: float = 25.0
_PM25_CO2_FACTOR: float = 0.8
FALLBACK_BACKGROUND_PPM: float = 424.0

class CO2Fetcher:

    @staticmethod
    def fetch_background_co2() -> float | None:
        try:
            req = urllib.request.Request(NOAA_CO2_URL, headers={'User-Agent': 'BlueSky-AirQuality/1.0'})
            with urllib.request.urlopen(req, timeout=15) as resp:
                text = resp.read().decode('utf-8')
            for line in reversed(text.splitlines()):
                line = line.strip()
                if not line or line.startswith('#'):
                    continue
                parts = line.split(',')
                if len(parts) < 5:
                    continue
                try:
                    ppm = float(parts[4])
                    if ppm > 0:
                        logger.info(f'NOAA CO₂ background fetched: {ppm:.2f} ppm')
                        return ppm
                except ValueError:
                    continue
            logger.warning('NOAA CO₂: no valid reading found in file.')
            return None
        except Exception as exc:
            logger.warning(f'Failed to fetch NOAA CO₂ data: {exc}')
            return None

    @staticmethod
    def urban_co2(background_ppm: float, pm25: float) -> float:
        combustion_enhancement = max(0.0, pm25 - 12.0) * _PM25_CO2_FACTOR
        return round(background_ppm + _MOSCOW_BASE_OFFSET_PPM + combustion_enhancement, 1)