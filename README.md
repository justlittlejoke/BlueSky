<div align="center">

# 🌤️ BlueSky

**Платформа мониторинга и оптимизации качества воздуха в реальном времени**

[![Python](https://img.shields.io/badge/Python-3.11+-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-8.0-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev/)
[![WebSocket](https://img.shields.io/badge/WebSocket-Real--time-orange?style=for-the-badge&logo=socket.io&logoColor=white)](https://developer.mozilla.org/en-US/docs/Web/API/WebSocket)

*Интерактивная симуляция загрязнения воздуха Москвы с AI-анализом, реальными данными NOAA и IQAir*

</div>

---

## 📋 Содержание

- [О проекте](#-о-проекте)
- [Возможности](#-возможности)
- [Стек технологий](#-стек-технологий)
- [Архитектура](#-архитектура)
- [Быстрый старт](#-быстрый-старт)
- [Конфигурация](#-конфигурация)
- [API Reference](#-api-reference)
- [Структура проекта](#-структура-проекта)

---

## 🌍 О проекте

**BlueSky** — это интерактивная платформа для мониторинга и анализа качества воздуха в Москве. Система объединяет реальные данные о загрязнении воздуха с детерминированной симуляцией распространения загрязнителей, предоставляя городским планировщикам и исследователям инструменты для понимания и прогнозирования экологической обстановки.

### Ключевые концепции

- **Реальные данные**: Загрязнители PM2.5, NO2 — через IQAir API по нескольким станциям; CO₂ — через NOAA Mauna Loa
- **Живая симуляция**: Сетка 10×10 клеток покрывает всю Москву (55.58°–55.92°N, 37.35°–37.85°E). Каждые 2 секунды движок пересчитывает рассеивание, промышленные выбросы и ветровой перенос
- **AI-анализ**: Rule-based атрибуция источников загрязнения с прогнозом на 1–12 часов вперёд

---

## ✨ Возможности

| Функция | Описание |
|---|---|
| 🗺️ **Интерактивная карта** | Тепловая карта PM2.5 / NO2 / CO₂ на Яндекс.Картах с кликом по зонам |
| 📡 **Real-time обновления** | WebSocket-трансляция состояния симуляции каждые 2 сек |
| 🏭 **Промышленные зоны** | Мониторинг 3 ключевых источников: Капотня НПЗ, Очаково, Люблино |
| 🔬 **AI-анализ зон** | Атрибуция по источникам (промышленность / погода) + точечные рекомендации |
| 📈 **Прогноз AQI** | Экстраполяция на 1–12 часов с учётом часа суток и паттернов пиковой нагрузки |
| 📊 **Аналитика** | Сводка по городу: средние показатели, горячие точки, топ-5 загрязнённых зон |
| ⚡ **Событийная система** | Ручная инъекция промышленных выбросов через WebSocket |
| 🌬️ **Физическая модель ветра** | Адвекция загрязнителей, медленная ротация направления ветра |

---

## 🛠️ Стек технологий

### Backend
- **[FastAPI](https://fastapi.tiangolo.com/)** — асинхронный REST API + WebSocket сервер
- **[Uvicorn](https://www.uvicorn.org/)** — ASGI-сервер с поддержкой HTTP/2
- **[NumPy](https://numpy.org/)** — векторизованные вычисления для сетки загрязнителей
- **[Pydantic v2](https://docs.pydantic.dev/)** — валидация данных и сериализация
- **NOAA API** — актуальные данные CO₂ с обсерватории Мауна-Лоа
- **IQAir API** — PM2.5 / AQI по станциям мониторинга Москвы

### Frontend
- **[React 19](https://react.dev/)** — UI с хуками и функциональными компонентами
- **[Vite 8](https://vite.dev/)** — сборка и HMR
- **Яндекс.Карты API** — рендеринг карты и тепловых слоёв
- **Vanilla CSS** — кастомный дизайн без UI-библиотек

---

## 🏗️ Архитектура

```
┌─────────────────────────────────────────────────────┐
│                     Frontend (React)                 │
│  ┌──────────┐  ┌────────────┐  ┌─────────────────┐  │
│  │  CityMap │  │ Analytics  │  │   Simulation    │  │
│  │ (Yandex) │  │   Panel    │  │    Controls     │  │
│  └──────────┘  └────────────┘  └─────────────────┘  │
│         │             │                │             │
│         └─────────────┴────────────────┘             │
│                       │                              │
│              WebSocket / REST API                    │
└───────────────────────┼──────────────────────────────┘
                        │
┌───────────────────────▼──────────────────────────────┐
│                  Backend (FastAPI)                    │
│  ┌─────────────────┐      ┌──────────────────────┐   │
│  │ SimulationEngine │      │     AIAnalyzer       │   │
│  │  ┌───────────┐  │      │  ┌────────────────┐  │   │
│  │  │ 10×10 Grid│  │      │  │  Zone Analysis │  │   │
│  │  │ PM2.5/NO2 │  │      │  │  Forecast      │  │   │
│  │  │ CO₂/Wind  │  │      │  │  Summary       │  │   │
│  │  └───────────┘  │      │  └────────────────┘  │   │
│  └─────────────────┘      └──────────────────────┘   │
│          │                                            │
│  ┌───────┴──────────────────────────────────────┐    │
│  │           External Data Sources              │    │
│  │  IQAir API (PM2.5)  │  NOAA API (CO₂)       │    │
│  └──────────────────────────────────────────────┘    │
└──────────────────────────────────────────────────────┘
```

### Модель симуляции (каждый тик = 2 сек)

```
1. Decay       → PM2.5 × 0.95,  NO2 × 0.95,  CO₂ × 0.999
2. Emissions   → Промышленные зоны добавляют загрязнители в ближайшую клетку
3. Advection   → np.roll() сдвигает сетку в направлении ветра
4. Anchoring   → 70% симуляция + 30% реальные данные IQAir (PM2.5/NO2)
5. CO₂ anchor  → 40% симуляция + 60% NOAA фон + городской прокси
6. Clamp       → PM2.5 ∈ [0, 500],  NO2 ∈ [0, 400],  CO₂ ∈ [380, 650]
```

---

## 🚀 Быстрый старт

### Предварительные требования

- Python 3.11+
- Node.js 20+
- Ключи API: [IQAir](https://www.iqair.com/dashboard/api) и [Яндекс.Карты](https://developer.tech.yandex.ru/)

### 1. Клонирование репозитория

```bash
git clone https://github.com/your-username/bluesky.git
cd bluesky
```

### 2. Backend

```bash
cd backend

# Создать и активировать виртуальное окружение
python -m venv venv
venv\Scripts\activate        # Windows
# source venv/bin/activate   # Linux/macOS

# Установить зависимости
pip install -r requirements.txt

# Настроить переменные окружения (см. раздел Конфигурация)
cp .env.example .env

# Запустить сервер
uvicorn app.main:app --reload --port 8000
```

Swagger UI доступен по адресу: **http://localhost:8000/docs**

### 3. Frontend

```bash
cd frontend

# Установить зависимости
npm install

# Настроить переменные окружения
cp .env.example .env

# Запустить dev-сервер
npm run dev
```

Приложение доступно по адресу: **http://localhost:5173**

---

## ⚙️ Конфигурация

### `backend/.env`

```env
# Внешние API
IQAIR_API_KEY=your_iqair_key_here
YANDEX_MAPS_API_KEY=your_yandex_key_here

# Сервер
HOST=0.0.0.0
PORT=8000
DEBUG=true

# Симуляция
SIMULATION_TICK_INTERVAL_MS=2000   # интервал тика в мс
DEFAULT_CITY=moscow
```

### `frontend/.env`

```env
VITE_API_BASE_URL=http://localhost:8000
VITE_WS_URL=ws://localhost:8000/ws/simulation
VITE_YANDEX_MAPS_KEY=your_yandex_key_here
```

---

## 📡 API Reference

Базовый URL: `http://localhost:8000/api`

| Метод | Endpoint | Описание |
|---|---|---|
| `GET` | `/state` | Полное состояние симуляции (сетка, ветер, зоны) |
| `GET` | `/forecast?hours=6` | Прогноз AQI/PM2.5/NO2/CO₂ на 1–12 ч |
| `GET` | `/analysis/zone?lat=&lng=` | AI-анализ конкретной точки на карте |
| `GET` | `/analytics/summary` | Сводка по городу + топ-5 горячих точек |
| `POST` | `/simulate/event` | Инжектировать событие (промышленный выброс) |
| `POST` | `/simulate/reset` | Сброс симуляции к начальному состоянию |
| `WS` | `/ws/simulation` | Стриминг состояния в реальном времени |

#### Пример: анализ зоны

```bash
curl "http://localhost:8000/api/analysis/zone?lat=55.635&lng=37.795"
```

```json
{
  "coords": { "lat": 55.635, "lng": 37.795 },
  "pm25": 42.3,
  "no2": 38.1,
  "co2": 461.5,
  "industrial_pct": 67.2,
  "weather_pct": 32.8,
  "explanation": "В районе «Капотня» качество воздуха повышенное...",
  "suggestions": ["Усилить мониторинг выбросов на ближайших предприятиях."]
}
```

#### WebSocket: инжекция события

```json
{
  "type": "industrial_spike",
  "severity": 0.8,
  "coords": { "lat": 55.635, "lng": 37.795 }
}
```

---

## 📁 Структура проекта

```
bluesky/
├── backend/
│   ├── app/
│   │   ├── config.py              # Настройки из .env
│   │   ├── main.py                # FastAPI app, WebSocket, фоновые задачи
│   │   ├── data/
│   │   │   ├── mock_data.py       # Генератор начального состояния (зоны, сетка)
│   │   │   └── moscow_districts.json  # GeoJSON границ районов Москвы
│   │   ├── models/
│   │   │   └── schemas.py         # Pydantic-модели (CityState, ZoneAnalysis, …)
│   │   ├── routers/
│   │   │   └── api.py             # REST endpoints
│   │   └── services/
│   │       ├── ai_analysis.py     # Rule-based AI: атрибуция, прогноз, сводка
│   │       ├── co2.py             # NOAA CO₂ fetcher
│   │       ├── iqair.py           # IQAir PM2.5 fetcher
│   │       └── simulation.py      # Движок симуляции (NumPy)
│   └── requirements.txt
│
└── frontend/
    ├── src/
    │   ├── App.jsx                # Корневой компонент, WS-соединение
    │   ├── components/
    │   │   ├── Analytics/
    │   │   │   ├── AnalyticsPanel.jsx  # Прогноз, сводка, рекомендации
    │   │   │   └── ZoneInfo.jsx        # AI-анализ кликнутой точки
    │   │   ├── Controls/
    │   │   │   └── LayerControls.jsx   # Переключение слоёв карты
    │   │   ├── Map/
    │   │   │   └── CityMap.jsx         # Яндекс.Карты + тепловые слои
    │   │   └── Simulation/
    │   │       └── SimulationControls.jsx  # Управление симуляцией
    │   ├── hooks/
    │   │   └── useWebSocket.js    # WS-хук с авто-реконнектом
    │   ├── services/
    │   │   └── api.js             # REST-клиент
    │   └── utils/
    │       └── helpers.js         # AQI-цвета, форматирование
    ├── package.json
    └── vite.config.js
```

---

## 📄 Лицензия

MIT © 2025 BlueSky Team

---

<div align="center">

Сделано с ❤️ для чистого воздуха в Москве

</div>
