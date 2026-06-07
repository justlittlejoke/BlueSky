"""Core simulation engine.

Advances city state tick by tick:
 1. Industrial emissions per zone
 2. Pollution grid: decay → industrial emissions → wind advection → IQAir anchoring
 3. CO2 grid: derived each tick from real NOAA background + PM2.5 combustion proxy
 4. Wind slowly rotates with small random perturbation
"""

import time
import math
import random
import numpy as np

from app.config import settings
from app.data.mock_data import (
    build_industrial_zones,
    build_pollution_grid, build_initial_wind
)
from app.models.schemas import (
    CityState, PollutionCell, WindData,
    IndustrialZone, SimulationEvent, Coordinates
)
from app.services.co2 import CO2Fetcher, FALLBACK_BACKGROUND_PPM


class SimulationEngine:

    def __init__(self):
        self.industrial_zones: list[IndustrialZone] = build_industrial_zones()
        self.pollution_cells: list[PollutionCell] = build_pollution_grid()
        self.wind: WindData = build_initial_wind()
        self.tick_count: int = 0
        self.real_pm25: float | None = None
        self.real_aqi: int | None = None
        self.real_co2: float | None = None   # NOAA Mauna Loa background ppm
        # Station slug → {name, lat, lng, pm25, aqi}
        self.real_stations: dict = {}

        # Precompute nearest IQAir station for each grid cell
        from app.services.iqair import IQAIR_STATIONS
        self._cell_to_station: dict[tuple[int, int], str] = {}
        for c in self.pollution_cells:
            closest = min(
                IQAIR_STATIONS.items(),
                key=lambda kv: (c.center.lat - kv[1]["lat"]) ** 2 +
                               (c.center.lng - kv[1]["lng"]) ** 2
            )
            self._cell_to_station[(c.row, c.col)] = closest[0]

        # Numpy grids for fast computation
        self._pm25_grid = np.array([[
            c.pm25 for c in self.pollution_cells if c.row == row
        ] for row in range(settings.GRID_ROWS)], dtype=float)
        self._no2_grid = np.array([[
            c.no2 for c in self.pollution_cells if c.row == row
        ] for row in range(settings.GRID_ROWS)], dtype=float)
        self._co2_grid = np.array([[
            c.co2 for c in self.pollution_cells if c.row == row
        ] for row in range(settings.GRID_ROWS)], dtype=float)

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    def tick(self) -> None:
        """Advance the simulation by one time step."""
        self.tick_count += 1
        self._update_pollution()
        self._update_wind()
        self._sync_grid_to_cells()

    def inject_event(self, event: SimulationEvent) -> None:
        """Apply a user-triggered event to the simulation state."""
        if event.type == "industrial_spike":
            self._apply_industrial_spike(event)

    def get_state(self) -> CityState:
        return CityState(
            timestamp=time.time(),
            simulation_tick=self.tick_count,
            pollution_grid=self.pollution_cells,
            wind=self.wind,
            industrial_zones=self.industrial_zones,
            real_pm25=self.real_pm25,
            real_aqi=self.real_aqi,
            real_co2=self.real_co2,
        )

    def reset(self) -> None:
        """Restore everything to initial state."""
        self.pollution_cells = build_pollution_grid()
        self.wind = build_initial_wind()
        self.industrial_zones = build_industrial_zones()
        self.tick_count = 0
        self.real_pm25 = None
        self.real_aqi = None
        self.real_co2 = None
        self.real_stations = {}
        self._pm25_grid = np.zeros((settings.GRID_ROWS, settings.GRID_COLS))
        self._no2_grid  = np.zeros((settings.GRID_ROWS, settings.GRID_COLS))
        self._co2_grid  = np.zeros((settings.GRID_ROWS, settings.GRID_COLS))
        self._sync_grid_to_cells()

    # ------------------------------------------------------------------
    # Pollution
    # ------------------------------------------------------------------

    def _update_pollution(self) -> None:
        """Update the pollution grids for one tick."""
        # 1. Decay: natural dispersion removes 5% per tick
        self._pm25_grid *= 0.95
        self._no2_grid  *= 0.95
        # CO2 has an atmospheric lifetime of ~100 years — essentially no local decay
        self._co2_grid  *= 0.999

        # 2. Industrial emissions — constant base + random spikes
        for zone in self.industrial_zones:
            row, col = self._coords_to_cell(zone.coords.lat, zone.coords.lng)
            base_emit = zone.emission_rate * 15
            self._pm25_grid[row, col] += base_emit * (1 + random.gauss(0, 0.1))
            self._no2_grid[row, col]  += base_emit * 0.6 * (1 + random.gauss(0, 0.1))
            # CO2 from industrial combustion (proportional to emission rate)
            self._co2_grid[row, col]  += zone.emission_rate * 1.5 * (1 + random.gauss(0, 0.05))

        # 3. Wind advection — shift pollution in wind direction
        self._apply_wind_advection()

        # 4. Anchor PM2.5/NO2 to nearest IQAir station (or city-wide average)
        #    Blend: 70% simulated dynamics + 30% real observed value.
        for row in range(settings.GRID_ROWS):
            for col in range(settings.GRID_COLS):
                slug = self._cell_to_station.get((row, col))

                if self.real_stations and slug and slug in self.real_stations:
                    real_pm25 = self.real_stations[slug]["pm25"]
                    real_no2  = 20.0 * (real_pm25 / 12.0)
                elif self.real_pm25 is not None:
                    real_pm25 = self.real_pm25
                    real_no2  = 20.0 * (self.real_pm25 / 12.0)
                else:
                    real_pm25 = 12.0
                    real_no2  = 20.0

                self._pm25_grid[row, col] = (
                    self._pm25_grid[row, col] * 0.70 + real_pm25 * 0.30
                )
                self._no2_grid[row, col] = (
                    self._no2_grid[row, col] * 0.70 + real_no2 * 0.30
                )

        # 5. Anchor CO2 to real NOAA background + urban combustion proxy.
        #    Strong anchor (60%) because atmospheric CO2 is well-mixed and
        #    the NOAA reading is the most reliable real value we have.
        bg_co2 = self.real_co2 if self.real_co2 is not None else FALLBACK_BACKGROUND_PPM
        for row in range(settings.GRID_ROWS):
            for col in range(settings.GRID_COLS):
                real_co2_cell = CO2Fetcher.urban_co2(bg_co2, self._pm25_grid[row, col])
                self._co2_grid[row, col] = (
                    self._co2_grid[row, col] * 0.40 + real_co2_cell * 0.60
                )

        # 6. Clamp to physical bounds
        np.clip(self._pm25_grid, 0,   500, out=self._pm25_grid)
        np.clip(self._no2_grid,  0,   400, out=self._no2_grid)
        np.clip(self._co2_grid,  380, 650, out=self._co2_grid)

    def _coords_to_cell(self, lat: float, lng: float) -> tuple[int, int]:
        """Map geographic coordinates to the nearest grid (row, col)."""
        lat_step = (settings.GRID_LAT_MAX - settings.GRID_LAT_MIN) / settings.GRID_ROWS
        lng_step = (settings.GRID_LNG_MAX - settings.GRID_LNG_MIN) / settings.GRID_COLS
        row = int((lat - settings.GRID_LAT_MIN) / lat_step)
        col = int((lng - settings.GRID_LNG_MIN) / lng_step)
        row = max(0, min(settings.GRID_ROWS - 1, row))
        col = max(0, min(settings.GRID_COLS - 1, col))
        return row, col

    def _apply_wind_advection(self) -> None:
        """Shift pollution cells along wind direction by one fractional step.

        Wind direction convention: direction FROM which wind blows.
        A westerly wind (270°) moves pollution eastward (+col).
        """
        direction_rad = math.radians(self.wind.direction_deg)
        d_col = math.sin(direction_rad) * 0.15
        d_row = -math.cos(direction_rad) * 0.15
        shift_row = int(round(d_row))
        shift_col = int(round(d_col))
        if shift_row != 0 or shift_col != 0:
            self._pm25_grid = np.roll(self._pm25_grid, shift_row, axis=0)
            self._pm25_grid = np.roll(self._pm25_grid, shift_col, axis=1)
            self._no2_grid  = np.roll(self._no2_grid,  shift_row, axis=0)
            self._no2_grid  = np.roll(self._no2_grid,  shift_col, axis=1)
            self._co2_grid  = np.roll(self._co2_grid,  shift_row, axis=0)
            self._co2_grid  = np.roll(self._co2_grid,  shift_col, axis=1)

    def _update_wind(self) -> None:
        """Slowly rotate wind direction with small random perturbation."""
        self.wind.direction_deg = (self.wind.direction_deg + random.gauss(0, 2)) % 360
        self.wind.speed_mps = max(0.5, self.wind.speed_mps + random.gauss(0, 0.1))

    def _sync_grid_to_cells(self) -> None:
        """Copy numpy arrays back to Pydantic cell list for serialization."""
        for cell in self.pollution_cells:
            cell.pm25 = round(float(self._pm25_grid[cell.row, cell.col]), 2)
            cell.no2  = round(float(self._no2_grid[cell.row,  cell.col]), 2)
            cell.co2  = round(float(self._co2_grid[cell.row,  cell.col]), 1)

    # ------------------------------------------------------------------
    # Event handlers
    # ------------------------------------------------------------------

    def _apply_industrial_spike(self, event: SimulationEvent) -> None:
        """Temporarily spike the nearest industrial zone's emission rate."""
        if not self.industrial_zones:
            return
        if event.coords:
            zone = min(
                self.industrial_zones,
                key=lambda z: (z.coords.lat - event.coords.lat) ** 2 +
                              (z.coords.lng - event.coords.lng) ** 2
            )
        else:
            zone = self.industrial_zones[0]
        zone.emission_rate = min(zone.emission_rate + event.severity * 0.5, 1.0)
