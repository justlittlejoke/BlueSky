"""CO2 real-time data service.

Fetches the global atmospheric CO2 background from NOAA Global Monitoring
Laboratory (Mauna Loa weekly averages) — public domain, no API key required.

Urban CO2 enhancement is then derived from PM2.5 concentration using the
combustion proxy relationship: the same sources that emit particulate matter
also emit CO2, so PM2.5 above the WHO clean-air baseline (~12 µg/m³) implies
proportionally elevated local CO2.

Typical Moscow values:
  • Global Mauna Loa background: ~424 ppm (June 2026)
  • Moscow urban offset (heating/traffic): +20–30 ppm
  • Near Kapotnya refinery: additional +20–40 ppm
  • Total range observed: 420–490 ppm
"""

import urllib.request
import logging

logger = logging.getLogger("bluesky")

NOAA_CO2_URL = (
    "https://gml.noaa.gov/webdata/ccgg/trends/co2/co2_weekly_mlo.csv"
)

# Moscow is a dense industrial city — urban CO2 consistently exceeds the
# global background by 20–50 ppm due to traffic, heating, and industry.
_MOSCOW_BASE_OFFSET_PPM: float = 25.0

# Combustion proxy coefficient: each µg/m³ of PM2.5 above WHO baseline (12)
# corresponds to ~0.8 ppm extra CO2 from the same combustion sources.
_PM25_CO2_FACTOR: float = 0.8

# Fallback reading used when NOAA is unreachable (based on 2026 trend)
FALLBACK_BACKGROUND_PPM: float = 424.0


class CO2Fetcher:
    """Fetch real atmospheric CO2 background from NOAA Mauna Loa observatory."""

    @staticmethod
    def fetch_background_co2() -> float | None:
        """Return the latest weekly Mauna Loa CO2 reading in ppm, or None on failure.

        CSV format (co2_weekly_mlo.csv):
          # year,month,day,decimal,average,ndays,1_year_ago,10_years_ago,since_1800
          2024,6,2,2024.42,424.84,7,...
        Column index 4 = weekly average CO2 in ppm; NOAA uses -999.99 for missing data.
        """
        try:
            req = urllib.request.Request(
                NOAA_CO2_URL,
                headers={"User-Agent": "BlueSky-AirQuality/1.0"},
            )
            with urllib.request.urlopen(req, timeout=15) as resp:
                text = resp.read().decode("utf-8")

            # Walk lines in reverse to find the most recent valid reading
            for line in reversed(text.splitlines()):
                line = line.strip()
                if not line or line.startswith("#"):
                    continue
                parts = line.split(",")
                if len(parts) < 5:
                    continue
                try:
                    ppm = float(parts[4])
                    if ppm > 0:  # NOAA sentinel for missing = -999.99
                        logger.info(f"NOAA CO₂ background fetched: {ppm:.2f} ppm")
                        return ppm
                except ValueError:
                    continue

            logger.warning("NOAA CO₂: no valid reading found in file.")
            return None

        except Exception as exc:
            logger.warning(f"Failed to fetch NOAA CO₂ data: {exc}")
            return None

    @staticmethod
    def urban_co2(background_ppm: float, pm25: float) -> float:
        """Estimate local urban CO₂ (ppm) from background + combustion proxy.

        Args:
            background_ppm: Global Mauna Loa CO₂ reading (ppm).
            pm25: Local PM2.5 concentration (µg/m³).

        Returns:
            Estimated urban CO₂ in ppm, rounded to 1 decimal.
        """
        combustion_enhancement = max(0.0, pm25 - 12.0) * _PM25_CO2_FACTOR
        return round(
            background_ppm + _MOSCOW_BASE_OFFSET_PPM + combustion_enhancement,
            1,
        )
