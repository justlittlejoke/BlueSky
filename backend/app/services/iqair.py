"""IQAir real-time pollution fetcher for Moscow.

Bypasses automated bot detection using browser headers and parses real-time AQI 
and PM2.5 concentrations from the official Moscow page on IQAir, including 
district-level station data.
"""

import urllib.request
import urllib.parse
import re
import logging

logger = logging.getLogger("bluesky")

IQAIR_MOSCOW_URL = "https://www.iqair.com/ru/russia/moscow/moscow"

# Coordinate mapping for prominent Moscow monitoring stations
IQAIR_STATIONS = {
    "dmitrovskoe-highway-107k1": {"name": "Дмитровское шоссе", "lat": 55.885, "lng": 37.542},
    "gorodok": {"name": "Городок", "lat": 55.700, "lng": 37.350},
    "жк-садовые-кварталы": {"name": "ЖК Садовые Кварталы", "lat": 55.726, "lng": 37.575},
    "zr13": {"name": "ЗР13", "lat": 55.760, "lng": 37.660},
    "timoshkino": {"name": "Тимошкино", "lat": 55.772, "lng": 37.195},
    "greenfield": {"name": "Гринфилд", "lat": 55.805, "lng": 37.050},
    "rimush": {"name": "Римуш", "lat": 55.650, "lng": 37.250},
    "shelestovo": {"name": "Шелестово", "lat": 55.450, "lng": 37.150},
    "tagankovo": {"name": "Таганково", "lat": 55.705, "lng": 37.100},
    "butovo-park-2": {"name": "Бутово Парк 2", "lat": 55.535, "lng": 37.595},
    "moscow-obrucheva": {"name": "Обручева", "lat": 55.655, "lng": 37.525},
    "жк-«внуково-2016»": {"name": "ЖК Внуково 2016", "lat": 55.605, "lng": 37.285},
    "olympic-champions-square": {"name": "Площадь Олимпийских Чемпионов", "lat": 55.695, "lng": 37.505},
    "rumyantsevo-park": {"name": "Румянцево Парк", "lat": 55.632, "lng": 37.425},
    "ulitsa-svyazistov": {"name": "Улица Связистов", "lat": 55.725, "lng": 37.360},
    "literator-residential-complex": {"name": "ЖК Литератор", "lat": 55.733, "lng": 37.578},
}

def aqi_to_pm25(aqi: int) -> float:
    """Convert US AQI value to PM2.5 concentration in ug/m3 using US EPA linear interpolation."""
    if aqi <= 50:
        return round(aqi * (12.0 / 50.0), 2)
    elif aqi <= 100:
        return round(12.0 + (aqi - 50) * (35.4 - 12.1) / (100 - 50), 2)
    elif aqi <= 150:
        return round(35.5 + (aqi - 100) * (55.4 - 35.5) / (150 - 100), 2)
    elif aqi <= 200:
        return round(55.5 + (aqi - 150) * (150.4 - 55.5) / (200 - 150), 2)
    elif aqi <= 300:
        return round(150.5 + (aqi - 200) * (250.4 - 150.5) / (300 - 200), 2)
    else:
        return round(250.5 + (aqi - 300) * (500.4 - 250.5) / (500 - 300), 2)


class IQAirFetcher:
    """Scrape and parse real-time AQI and PM2.5 from IQAir Moscow page."""

    @staticmethod
    def fetch_live_air_quality() -> dict | None:
        """Fetch real-time Moscow AQI, PM2.5 and all available district-level stations.

        Returns:
            dict: {
                "city": {"aqi": aqi_points, "pm25": pm25_ug_m3},
                "stations": {
                    "slug": {"name": name, "lat": lat, "lng": lng, "aqi": aqi, "pm25": pm25},
                    ...
                }
            } or None if error.
        """
        try:
            logger.info("Fetching real-time air quality from IQAir Moscow page...")
            headers = {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
                "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
                "Accept-Language": "ru-RU,ru;q=0.8,en-US;q=0.5,en;q=0.3",
            }
            req = urllib.request.Request(IQAIR_MOSCOW_URL, headers=headers)
            with urllib.request.urlopen(req, timeout=10) as response:
                html = response.read().decode('utf-8')

            # 1. Parse city-wide average from JSON-LD structured data
            pm25 = None
            pm25_match = re.search(r'PM2\.5\s+Concentration".*?"value"\s*:\s*(\d+(?:\.\d+)?)', html, re.DOTALL)
            if pm25_match:
                pm25 = float(pm25_match.group(1))

            aqi = None
            aqi_match = re.search(r'Air\s+Quality\s+Index.*?value"\s*:\s*(\d+(?:\.\d+)?)', html, re.DOTALL)
            if aqi_match:
                aqi = int(float(aqi_match.group(1)))

            # Fallbacks for city-wide average:
            if pm25 is None:
                pm25_text = re.search(r'(\d+(?:\.\d+)?)\s*(?:µg/m³|мкг/м³|ug/m³)', html)
                if pm25_text:
                    pm25 = float(pm25_text.group(1))
            
            if aqi is None:
                aqi_text = re.search(r'class="aqi-value__value"[^>]*>(\d+)<', html)
                if aqi_text:
                    aqi = int(aqi_text.group(1))

            if aqi is None or pm25 is None:
                logger.warning("IQAir parsed nodes returned None for city-wide parameters.")
                return None

            # 2. Parse individual station metrics from HTML page
            stations_data = {}
            
            # Precise regex matching the exact HTML list structure:
            pattern = r'href="/ru/russia/moscow/moscow/([^"]+)"[^>]*>\s*<span[^>]*>([^<]+)</span>\s*<span[^>]*></span>\s*<span[^>]*>(\d+)</span>'
            matches = re.findall(pattern, html)
            
            for slug_encoded, raw_name, aqi_str in matches:
                slug = urllib.parse.unquote(slug_encoded).lower()
                if slug in IQAIR_STATIONS:
                    aqi_val = int(aqi_str)
                    pm25_val = aqi_to_pm25(aqi_val)
                    stations_data[slug] = {
                        "name": IQAIR_STATIONS[slug]["name"],
                        "lat": IQAIR_STATIONS[slug]["lat"],
                        "lng": IQAIR_STATIONS[slug]["lng"],
                        "aqi": aqi_val,
                        "pm25": pm25_val
                    }

            # Fallback regex in case class name/whitespace differs
            if not stations_data:
                for slug in IQAIR_STATIONS.keys():
                    slug_esc = re.escape(slug)
                    match = re.search(r'href="[^"]*' + slug_esc + r'"[^>]*>.*?(\d+)\s*</span>', html, re.DOTALL | re.IGNORECASE)
                    if match:
                        aqi_val = int(match.group(1))
                        pm25_val = aqi_to_pm25(aqi_val)
                        stations_data[slug] = {
                            "name": IQAIR_STATIONS[slug]["name"],
                            "lat": IQAIR_STATIONS[slug]["lat"],
                            "lng": IQAIR_STATIONS[slug]["lng"],
                            "aqi": aqi_val,
                            "pm25": pm25_val
                        }

            logger.info(f"IQAir parsed: city AQI={aqi}, PM2.5={pm25}. Found {len(stations_data)} district stations.")
            
            return {
                "city": {"aqi": aqi, "pm25": pm25},
                "stations": stations_data
            }

        except Exception as exc:
            logger.warning(f"Failed to fetch live IQAir Moscow data: {exc}")
            return None
