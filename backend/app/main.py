import asyncio
import json
import logging
import time
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
from app.config import settings
from app.routers.api import router, init_services
from app.services.simulation import SimulationEngine
from app.services.ai_analysis import AIAnalyzer
from app.models.schemas import SimulationEvent
logger = logging.getLogger('bluesky')
engine = SimulationEngine()
analyzer = AIAnalyzer()
active_connections: list[WebSocket] = []

@asynccontextmanager
async def lifespan(app: FastAPI):
    init_services(engine, analyzer, None)
    logger.info('BlueSky services initialized. Starting simulation loop, air quality fetchers.')
    sim_task = asyncio.create_task(_simulation_loop())
    iqair_task = asyncio.create_task(_iqair_loop())
    co2_task = asyncio.create_task(_co2_loop())
    yield
    sim_task.cancel()
    iqair_task.cancel()
    co2_task.cancel()
app = FastAPI(title='BlueSky API', description='Urban air quality optimization platform — Moscow', version='0.1.0', lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=['*'], allow_credentials=True, allow_methods=['*'], allow_headers=['*'])
app.include_router(router)

@app.websocket('/ws/simulation')
async def websocket_simulation(websocket: WebSocket):
    await websocket.accept()
    active_connections.append(websocket)
    logger.info(f'WS client connected. Total: {len(active_connections)}')
    try:
        state = engine.get_state()
        await websocket.send_text(state.model_dump_json())
        while True:
            raw = await websocket.receive_text()
            try:
                event = SimulationEvent.model_validate_json(raw)
                engine.inject_event(event)
                await _broadcast(engine.get_state().model_dump_json())
            except Exception as exc:
                logger.warning(f'Bad WS message: {exc}')
    except WebSocketDisconnect:
        active_connections.remove(websocket)
        logger.info(f'WS client disconnected. Total: {len(active_connections)}')

async def _broadcast(message: str) -> None:
    dead = []
    for ws in active_connections:
        try:
            await ws.send_text(message)
        except Exception:
            dead.append(ws)
    for ws in dead:
        active_connections.remove(ws)

async def _simulation_loop() -> None:
    interval = settings.SIMULATION_TICK_INTERVAL_MS / 1000.0
    while True:
        await asyncio.sleep(interval)
        engine.tick()
        if active_connections:
            state_json = engine.get_state().model_dump_json()
            await _broadcast(state_json)

async def _iqair_loop() -> None:
    from app.services.iqair import IQAirFetcher
    while True:
        try:
            res = IQAirFetcher.fetch_live_air_quality()
            if res:
                engine.real_aqi = res['city']['aqi']
                engine.real_pm25 = res['city']['pm25']
                engine.real_stations = res['stations']
        except Exception as exc:
            logger.warning(f'Error in background IQAir loop: {exc}')
        await asyncio.sleep(60.0)

async def _co2_loop() -> None:
    from app.services.co2 import CO2Fetcher
    while True:
        try:
            bg = CO2Fetcher.fetch_background_co2()
            if bg is not None:
                engine.real_co2 = bg
                logger.info(f'CO₂ background updated: {bg:.2f} ppm')
        except Exception as exc:
            logger.warning(f'Error in CO₂ fetch loop: {exc}')
        await asyncio.sleep(1800.0)