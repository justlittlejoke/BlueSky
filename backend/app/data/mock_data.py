import math
import json
from pathlib import Path
from app.models.schemas import Coordinates, IndustrialZone, PollutionCell, WindData
from app.config import settings
_CO2_BACKGROUND_INIT = 424.0
_CO2_URBAN_OFFSET = 25.0

def build_industrial_zones() -> list[IndustrialZone]:
    return [IndustrialZone(id='kapotnya', name='Капотня НПЗ', coords=Coordinates(lat=55.635, lng=37.795), emission_rate=0.9), IndustrialZone(id='ochakovo', name='Очаково промзона', coords=Coordinates(lat=55.675, lng=37.455), emission_rate=0.5), IndustrialZone(id='lyublino', name='Люблино промзона', coords=Coordinates(lat=55.675, lng=37.745), emission_rate=0.6)]

def build_pollution_grid() -> list[PollutionCell]:
    cells = []
    lat_step = (settings.GRID_LAT_MAX - settings.GRID_LAT_MIN) / settings.GRID_ROWS
    lng_step = (settings.GRID_LNG_MAX - settings.GRID_LNG_MIN) / settings.GRID_COLS
    for row in range(settings.GRID_ROWS):
        for col in range(settings.GRID_COLS):
            center_lat = settings.GRID_LAT_MIN + (row + 0.5) * lat_step
            center_lng = settings.GRID_LNG_MIN + (col + 0.5) * lng_step
            d_kapotnya = ((center_lat - 55.635) ** 2 + (center_lng - 37.795) ** 2) ** 0.5
            industrial_factor = max(0, 1 - d_kapotnya * 8)
            baseline_pm25 = 12 + industrial_factor * 30
            baseline_no2 = 20 + industrial_factor * 15
            baseline_co2 = round(_CO2_BACKGROUND_INIT + _CO2_URBAN_OFFSET + max(0, baseline_pm25 - 12.0) * 0.8, 1)
            cells.append(PollutionCell(row=row, col=col, center=Coordinates(lat=center_lat, lng=center_lng), pm25=baseline_pm25, no2=baseline_no2, co2=baseline_co2))
    return cells

def build_initial_wind() -> WindData:
    return WindData(direction_deg=270.0, speed_mps=3.5)