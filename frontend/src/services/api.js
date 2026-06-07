/**
 * API service — all HTTP calls to the FastAPI backend.
 * Base URL comes from Vite env so it works both in dev (proxy) and prod.
 */

const BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000'

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  })
  if (!res.ok) throw new Error(`API ${path} → ${res.status}`)
  return res.json()
}

export const api = {
  getState:        ()           => request('/api/state'),
  getForecast:     (hours = 6) => request(`/api/forecast?hours=${hours}`),
  getZoneAnalysis: (lat, lng)  => request(`/api/analysis/zone?lat=${lat}&lng=${lng}`),
  getSummary:      ()           => request('/api/analytics/summary'),
  getOptimizations:()           => request('/api/optimize', { method: 'POST' }),
  simulateEvent:   (event)      => request('/api/simulate/event', {
    method: 'POST',
    body: JSON.stringify(event),
  }),
  reset:           ()           => request('/api/simulate/reset', { method: 'POST' }),
}
