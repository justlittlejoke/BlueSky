import math
import random
import json
import time
from pathlib import Path
from fastapi import HTTPException
from app.config import settings
from app.models.schemas import CityState, ZoneAnalysis, ForecastPoint, AnalyticsSummary, Coordinates, Suggestion
from app.services.co2 import CO2Fetcher, FALLBACK_BACKGROUND_PPM
_CACHE: dict[str, tuple] = {}
_SUMMARY_TTL = 30.0
_FORECAST_TTL = 30.0

def _cache_get(key: str):
    entry = _CACHE.get(key)
    if entry and time.monotonic() < entry[1]:
        return entry[0]
    return None

def _cache_set(key: str, value, ttl: float):
    _CACHE[key] = (value, time.monotonic() + ttl)
_DISTRICTS_PATH = Path(__file__).parent.parent / 'data' / 'moscow_districts.json'
try:
    with open(_DISTRICTS_PATH, 'r', encoding='utf-8') as f:
        _DISTRICTS = json.load(f)
except Exception as e:
    _DISTRICTS = []
    import logging
    logging.getLogger('bluesky').warning(f'Could not load moscow_districts.json: {e}')

def _is_point_in_polygon(lat: float, lng: float, polygon: list[list[float]]) -> bool:
    inside = False
    n = len(polygon)
    if n == 0:
        return False
    j = n - 1
    for i in range(n):
        xi, yi = (polygon[i][0], polygon[i][1])
        xj, yj = (polygon[j][0], polygon[j][1])
        intersect = (yi > lng) != (yj > lng) and lat < (xj - xi) * (lng - yi) / (yj - yi) + xi
        if intersect:
            inside = not inside
        j = i
    return inside

def _is_point_in_district(lat: float, lng: float, polygons: list) -> bool:
    for polygon in polygons:
        if polygon and len(polygon) > 0:
            outer_ring = polygon[0]
            if _is_point_in_polygon(lat, lng, outer_ring):
                return True
    return False

def _find_district(lat: float, lng: float) -> dict | None:
    for district in _DISTRICTS:
        if _is_point_in_district(lat, lng, district['polygons']):
            return district
    return None

def _get_district_centroid(district: dict) -> tuple[float, float]:
    try:
        outer_ring = district['polygons'][0][0]
        lat_sum = sum((pt[0] for pt in outer_ring))
        lng_sum = sum((pt[1] for pt in outer_ring))
        return (lat_sum / len(outer_ring), lng_sum / len(outer_ring))
    except Exception:
        return (55.7558, 37.6176)
_PM25_BREAKPOINTS = [(0, 12, 0, 50), (12.1, 35.4, 51, 100), (35.5, 55.4, 101, 150), (55.5, 150.4, 151, 200), (150.5, 250.4, 201, 300), (250.5, 500.4, 301, 500)]
_DISTRICT_NAMES = {}

def _pm25_to_aqi(pm25: float) -> int:
    for lo_c, hi_c, lo_i, hi_i in _PM25_BREAKPOINTS:
        if lo_c <= pm25 <= hi_c:
            aqi = (hi_i - lo_i) / (hi_c - lo_c) * (pm25 - lo_c) + lo_i
            return int(round(aqi))
    return 500

def _haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371
    dlat = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a = math.sin(dlat / 2) ** 2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlng / 2) ** 2
    return r * 2 * math.asin(math.sqrt(a))

class AIAnalyzer:

    def analyze_zone(self, lat: float, lng: float, state: CityState) -> ZoneAnalysis:
        district = _find_district(lat, lng)
        if not district:
            raise HTTPException(status_code=404, detail='Указанные координаты находятся за пределами районов мониторинга')
        cells_in_district = [c for c in state.pollution_grid if _is_point_in_district(c.center.lat, c.center.lng, district['polygons'])]
        if cells_in_district:
            pm25 = sum((c.pm25 for c in cells_in_district)) / len(cells_in_district)
            no2 = sum((c.no2 for c in cells_in_district)) / len(cells_in_district)
            co2 = sum((c.co2 for c in cells_in_district)) / len(cells_in_district)
        else:
            c_lat, c_lng = _get_district_centroid(district)
            cell = min(state.pollution_grid, key=lambda c: (c.center.lat - c_lat) ** 2 + (c.center.lng - c_lng) ** 2)
            pm25 = cell.pm25
            no2 = cell.no2
            co2 = cell.co2
        traffic_score = 0.0
        industrial_score = 0.0
        for zone in state.industrial_zones:
            dist_km = max(_haversine_km(lat, lng, zone.coords.lat, zone.coords.lng), 0.1)
            industrial_score += zone.emission_rate / dist_km ** 2
        weather_score = 0.5
        total = traffic_score + industrial_score + weather_score
        if total == 0:
            total = 1
        t_pct = round(traffic_score / total * 100, 1)
        i_pct = round(industrial_score / total * 100, 1)
        w_pct = round(max(0, 100 - t_pct - i_pct), 1)
        district_name = district['name']
        explanation = self._build_explanation(district_name, pm25, no2, co2, t_pct, i_pct, w_pct, state, lat, lng)
        suggestions = self._build_suggestions(t_pct, i_pct, state, lat, lng)
        return ZoneAnalysis(coords=Coordinates(lat=lat, lng=lng), pm25=round(pm25, 1), no2=round(no2, 1), co2=round(co2, 1), industrial_pct=i_pct, weather_pct=w_pct, explanation=explanation, suggestions=suggestions)

    def forecast(self, state: CityState, hours: int) -> list[ForecastPoint]:
        tick_bucket = state.simulation_tick // 15
        cache_key = f'forecast:{hours}:{tick_bucket}'
        cached = _cache_get(cache_key)
        if cached is not None:
            return cached
        current_pm25 = sum((c.pm25 for c in state.pollution_grid)) / len(state.pollution_grid)
        current_no2 = sum((c.no2 for c in state.pollution_grid)) / len(state.pollution_grid)
        bg_co2 = state.real_co2 if state.real_co2 is not None else FALLBACK_BACKGROUND_PPM
        sim_hour = state.simulation_tick % 720 / 30.0
        points = []
        for h in range(1, hours + 1):
            hour = (sim_hour + h) % 24
            factor = self._hour_pollution_factor(hour)
            noise_pm25 = random.gauss(0, current_pm25 * 0.03)
            noise_no2 = random.gauss(0, current_no2 * 0.03)
            pm25 = max(5, current_pm25 * factor + noise_pm25)
            no2 = max(5, current_no2 * factor + noise_no2)
            co2 = CO2Fetcher.urban_co2(bg_co2, pm25)
            co2 = round(co2 + random.gauss(0, 0.5), 1)
            points.append(ForecastPoint(hour=int(hour), pm25=round(pm25, 1), no2=round(no2, 1), co2=co2, aqi=_pm25_to_aqi(pm25)))
        _cache_set(cache_key, points, _FORECAST_TTL)
        return points

    def get_summary(self, state: CityState) -> AnalyticsSummary:
        tick_bucket = state.simulation_tick // 15
        cache_key = f'summary:{tick_bucket}'
        cached = _cache_get(cache_key)
        if cached is not None:
            return cached
        grid = state.pollution_grid
        avg_pm25 = sum((c.pm25 for c in grid)) / len(grid)
        avg_no2 = sum((c.no2 for c in grid)) / len(grid)
        avg_co2 = sum((c.co2 for c in grid)) / len(grid)
        avg_aqi = _pm25_to_aqi(avg_pm25)
        worst = max(grid, key=lambda c: c.pm25)
        worst_coords = Coordinates(lat=worst.center.lat, lng=worst.center.lng)
        top_hotspots_candidates = sorted(grid, key=lambda c: c.pm25, reverse=True)[:10]
        hotspot_analyses = []
        for c in top_hotspots_candidates:
            try:
                analysis = self.analyze_zone(c.center.lat, c.center.lng, state)
                hotspot_analyses.append(analysis)
                if len(hotspot_analyses) >= 5:
                    break
            except HTTPException:
                continue
        avg_i = sum((z.industrial_pct for z in hotspot_analyses)) / max(1, len(hotspot_analyses))
        avg_w = max(0, 100 - avg_i)
        suggestions = [Suggestion(type='reroute', description='Перенаправить транзитный грузовой транспорт в обход центральных районов для снижения выбросов NO2 и CO2.', pm25_reduction_pct=15, confidence=0.85), Suggestion(type='signal', description='Оптимизировать работу светофоров на главных магистралях в часы пик.', pm25_reduction_pct=10, confidence=0.72), Suggestion(type='closure', description='Временно ограничить въезд неэкологичного транспорта в районах с максимальным загрязнением.', pm25_reduction_pct=25, confidence=0.6)]
        result = AnalyticsSummary(avg_pm25=round(avg_pm25, 1), avg_no2=round(avg_no2, 1), avg_co2=round(avg_co2, 1), avg_aqi=avg_aqi, worst_zone=worst_coords, source_breakdown={'industrial': round(avg_i, 1), 'weather': round(avg_w, 1)}, top_hotspots=hotspot_analyses, suggestions=suggestions)
        _cache_set(cache_key, result, _SUMMARY_TTL)
        return result

    def _hour_pollution_factor(self, hour: float) -> float:
        morning = math.exp(-0.5 * ((hour - 9) / 1.5) ** 2) * 0.45
        evening = math.exp(-0.5 * ((hour - 18) / 1.5) ** 2) * 0.35
        night_base = 0.6
        return night_base + morning + evening

    def _build_explanation(self, district: str, pm25: float, no2: float, co2: float, t_pct: float, i_pct: float, w_pct: float, state: CityState, lat: float, lng: float) -> str:
        parts = []
        quality = 'хорошее' if pm25 < 12 else 'умеренное' if pm25 < 35 else 'повышенное' if pm25 < 55 else 'опасное'
        parts.append(f'В районе «{district}» качество воздуха {quality}: PM2.5 = {pm25:.1f} мкг/м³, NO2 = {no2:.1f} мкг/м³, CO₂ = {co2:.0f} ppm.')
        if co2 > 480:
            parts.append(f'Концентрация CO₂ ({co2:.0f} ppm) значительно превышает глобальный фон — характерно для зон интенсивного промышленного горения.')
        elif co2 > 455:
            parts.append(f'Концентрация CO₂ ({co2:.0f} ppm) умеренно повышена — типично для плотной городской застройки с активным трафиком.')
        if i_pct >= 20:
            nearest_zone = min(state.industrial_zones, key=lambda z: (z.coords.lat - lat) ** 2 + (z.coords.lng - lng) ** 2)
            dist = _haversine_km(lat, lng, nearest_zone.coords.lat, nearest_zone.coords.lng)
            parts.append(f'Промышленный вклад — {i_pct:.0f}%: ближайший источник «{nearest_zone.name}» в {dist:.1f} км (интенсивность выбросов {nearest_zone.emission_rate * 100:.0f}%).')
        wind_dir_name = self._wind_direction_name(state.wind.direction_deg)
        parts.append(f"Ветер {wind_dir_name}, {state.wind.speed_mps:.1f} м/с — {('переносит загрязнения с запада' if state.wind.direction_deg > 200 else 'рассеивает загрязнения на восток')}.")
        return ' '.join(parts)

    def _wind_direction_name(self, deg: float) -> str:
        dirs = ['северный', 'северо-восточный', 'восточный', 'юго-восточный', 'южный', 'юго-западный', 'западный', 'северо-западный']
        idx = int((deg + 22.5) / 45) % 8
        return dirs[idx]

    def _build_suggestions(self, t_pct: float, i_pct: float, state: CityState, lat: float, lng: float) -> list[str]:
        suggestions = []
        if i_pct >= 25:
            suggestions.append('Усилить мониторинг выбросов на ближайших промышленных предприятиях.')
        if i_pct < 20:
            suggestions.append('Источник загрязнения — преимущественно фоновый; ситуация нормальная.')
        if not suggestions:
            suggestions.append('Текущий уровень загрязнения в пределах нормы.')
        return suggestions