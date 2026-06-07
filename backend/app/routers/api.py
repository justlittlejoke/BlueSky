from fastapi import APIRouter, Query, HTTPException
from app.models.schemas import CityState, SimulationEvent, ZoneAnalysis, ForecastPoint, AnalyticsSummary
router = APIRouter(prefix='/api', tags=['BlueSky API'])
_engine = None
_analyzer = None
_optimizer = None

def init_services(engine, analyzer, optimizer):
    global _engine, _analyzer, _optimizer
    _engine = engine
    _analyzer = analyzer
    _optimizer = optimizer

@router.get('/state', response_model=CityState)
def get_state():
    return _engine.get_state()

@router.get('/forecast', response_model=list[ForecastPoint])
def get_forecast(hours: int=Query(default=6, ge=1, le=12)):
    return _analyzer.forecast(_engine.get_state(), hours)

@router.get('/analysis/zone', response_model=ZoneAnalysis)
def analyze_zone(lat: float=Query(..., ge=55.0, le=56.5, description='Latitude in Moscow region'), lng: float=Query(..., ge=36.5, le=38.5, description='Longitude in Moscow region')):
    return _analyzer.analyze_zone(lat, lng, _engine.get_state())

@router.post('/simulate/event', response_model=CityState)
def simulate_event(event: SimulationEvent):
    _engine.inject_event(event)
    return _engine.get_state()

@router.get('/analytics/summary', response_model=AnalyticsSummary)
def get_analytics_summary():
    return _analyzer.get_summary(_engine.get_state())

@router.post('/simulate/reset')
def reset_simulation():
    _engine.reset()
    return {'status': 'reset', 'tick': 0}