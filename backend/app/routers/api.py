"""REST API routes for BlueSky.

All endpoints are thin wrappers: validation via Pydantic, logic in services.
No business logic lives here — routers only delegate.
"""

from fastapi import APIRouter, Query, HTTPException
from app.models.schemas import (
    CityState, SimulationEvent, ZoneAnalysis,
    ForecastPoint, AnalyticsSummary
)

router = APIRouter(prefix="/api", tags=["BlueSky API"])

# These singletons are injected by main.py after startup
_engine = None
_analyzer = None
_optimizer = None


def init_services(engine, analyzer, optimizer):
    """Called once at startup to wire in service instances."""
    global _engine, _analyzer, _optimizer
    _engine = engine
    _analyzer = analyzer
    _optimizer = optimizer


@router.get("/state", response_model=CityState)
def get_state():
    """Current snapshot of city: roads, pollution grid, wind."""
    return _engine.get_state()


@router.get("/forecast", response_model=list[ForecastPoint])
def get_forecast(hours: int = Query(default=6, ge=1, le=12)):
    """Air quality forecast for the next N hours."""
    return _analyzer.forecast(_engine.get_state(), hours)


@router.get("/analysis/zone", response_model=ZoneAnalysis)
def analyze_zone(
    lat: float = Query(..., ge=55.0, le=56.5, description="Latitude in Moscow region"),
    lng: float = Query(..., ge=36.5, le=38.5, description="Longitude in Moscow region"),
):
    """Detailed pollution attribution for a map click location."""
    return _analyzer.analyze_zone(lat, lng, _engine.get_state())


@router.post("/simulate/event", response_model=CityState)
def simulate_event(event: SimulationEvent):
    """Inject a user event (jam / closure / industrial spike) and return new state."""
    _engine.inject_event(event)
    return _engine.get_state()






@router.get("/analytics/summary", response_model=AnalyticsSummary)
def get_analytics_summary():
    """City-wide analytics: averages, hotspots, source breakdown, suggestions."""
    return _analyzer.get_summary(_engine.get_state())


@router.post("/simulate/reset")
def reset_simulation():
    """Reset simulation to initial state."""
    _engine.reset()
    return {"status": "reset", "tick": 0}
