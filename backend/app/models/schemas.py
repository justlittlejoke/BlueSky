"""Pydantic schemas for the BlueSky API.

Every data structure exchanged between frontend and backend is defined here
so validation happens automatically and the OpenAPI docs stay accurate.
"""

from __future__ import annotations
from pydantic import BaseModel, Field
from typing import Literal


class Coordinates(BaseModel):
    lat: float
    lng: float



class PollutionCell(BaseModel):
    row: int
    col: int
    center: Coordinates
    pm25: float = Field(ge=0, description="µg/m³")
    no2: float  = Field(ge=0, description="µg/m³")
    co2: float  = Field(default=449.0, ge=0, description="ppm — CO₂ concentration")


class WindData(BaseModel):
    direction_deg: float = Field(ge=0, lt=360, description="Wind FROM direction in degrees")
    speed_mps: float = Field(ge=0, description="m/s")


class IndustrialZone(BaseModel):
    id: str
    name: str
    coords: Coordinates
    emission_rate: float = Field(description="Relative emission strength 0-1")


class CityState(BaseModel):
    timestamp: float
    simulation_tick: int
    pollution_grid: list[PollutionCell]
    wind: WindData
    industrial_zones: list[IndustrialZone]
    real_pm25: float | None = None
    real_aqi: int | None = None
    real_co2: float | None = None   # NOAA Mauna Loa background ppm


class SimulationEvent(BaseModel):
    type: Literal["industrial_spike"]
    coords: Coordinates | None = None
    severity: float = Field(default=0.7, ge=0, le=1)


class ZoneAnalysis(BaseModel):
    coords: Coordinates
    pm25: float
    no2: float
    co2: float              # ppm — urban CO₂ at this location
    industrial_pct: float
    weather_pct: float
    explanation: str
    suggestions: list[str]


class ForecastPoint(BaseModel):
    hour: int
    pm25: float
    no2: float
    co2: float              # ppm — projected CO₂ for this hour
    aqi: int


class Suggestion(BaseModel):
    type: Literal["reroute", "closure", "signal"]
    description: str
    pm25_reduction_pct: int
    confidence: float

class AnalyticsSummary(BaseModel):
    avg_pm25: float
    avg_no2: float
    avg_co2: float          # ppm — city-wide CO₂ average
    avg_aqi: int
    worst_zone: Coordinates
    source_breakdown: dict[str, float]
    top_hotspots: list[ZoneAnalysis]
    suggestions: list[Suggestion]
