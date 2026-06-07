# BlueSky — Платформа оптимизации трафика и качества воздуха

Интерактивный MVP для анализа транспортных потоков и загрязнения воздуха в Москве.

## Установка

### Бэкенд
```bash
cd backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### Фронтенд
```bash
cd frontend
npm install
npm run dev
```

Создайте `.env` в `backend/` и `frontend/` — см. `.env.example` файлы.
