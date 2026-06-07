import { useState, useEffect, useRef, useCallback } from 'react'
import { api } from '../../services/api'
import { pm25Category, fmt } from '../../utils/helpers'

/** Minimum interval between analytics API refreshes (ms) */
const ANALYTICS_REFRESH_INTERVAL = 30_000

/**
 * AnalyticsPanel — slide-in right panel showing city-wide AQI summary,
 * source attribution, 12-hour forecast chart, hotspots, and suggestions.
 */
export default function AnalyticsPanel({ cityState, isOpen, onClose }) {
  const [summary, setSummary]   = useState(null)
  const [forecast, setForecast] = useState([])
  const [loading, setLoading]   = useState(false)
  const fetchingRef = useRef(false)

  const fetchData = useCallback(() => {
    if (fetchingRef.current) return
    fetchingRef.current = true
    setLoading(true)
    Promise.all([api.getSummary(), api.getForecast(12)])
      .then(([s, f]) => { setSummary(s); setForecast(f) })
      .catch(console.error)
      .finally(() => { setLoading(false); fetchingRef.current = false })
  }, [])

  useEffect(() => {
    if (!isOpen || !cityState) return
    fetchData()
    const id = setInterval(fetchData, ANALYTICS_REFRESH_INTERVAL)
    return () => clearInterval(id)
  }, [isOpen, fetchData])

  if (!isOpen) return null

  const cat = summary ? pm25Category(summary.avg_pm25) : null

  return (
    <div className="panel animate-slide-right" style={{
      position: 'absolute',
      top: 0, right: 0,
      width: 'var(--panel-w)',
      height: 'calc(100% - var(--controls-h))',
      zIndex: 600,
      display: 'flex',
      flexDirection: 'column',
      overflow: 'hidden',
    }}>
      {/* Sticky header */}
      <div style={{
        flexShrink: 0,
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '14px 16px 10px',
        borderBottom: '1px solid var(--border)',
      }}>
        <h2>Аналитика</h2>
        <button className="btn" onClick={onClose} style={{ padding: '4px 10px' }}>✕</button>
      </div>

      {/* Scrollable body */}
      <div style={{
        flex: 1,
        minHeight: 0,
        overflowY: 'auto',
        padding: '16px',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
      }}>
        {loading && !summary && (
          <div style={{ display: 'flex', justifyContent: 'center', padding: 20 }}>
            <div className="spinner" />
          </div>
        )}

        {summary && (
          <>
            {/* AQI + Pollutant Summary */}
            <div className="panel" style={{ padding: 16 }}>
              <h3 style={{ marginBottom: 12 }}>Качество воздуха — Москва</h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <Metric value={fmt(summary.avg_pm25, 'мкг/м³')} label="PM2.5 (среднее)" />
                <Metric value={fmt(summary.avg_no2,  'мкг/м³')} label="NO₂ (среднее)" />
                <Metric value={summary.avg_aqi} label="AQI" />
                <div style={{ display: 'flex', alignItems: 'center' }}>
                  <span className={`badge ${cat?.cls}`}>{cat?.label}</span>
                </div>
              </div>

              {/* CO2 — full-width row with accent styling */}
              <div style={{
                marginTop: 12,
                padding: '10px 12px',
                borderRadius: 'var(--radius-md)',
                background: 'linear-gradient(135deg, rgba(34,197,94,0.08), rgba(16,185,129,0.04))',
                border: '1px solid rgba(34,197,94,0.2)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}>
                <div>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 2 }}>
                    🌿 CO₂ (городская среда)
                  </div>
                  <div style={{ fontSize: '1.4rem', fontFamily: 'var(--font-heading)', color: '#4ade80', fontWeight: 700 }}>
                    {summary.avg_co2 != null ? `${summary.avg_co2.toFixed(0)} ppm` : '—'}
                  </div>
                </div>
                <Co2Badge ppm={summary.avg_co2} />
              </div>

              {/* NOAA source note */}
              {cityState?.real_co2 != null && (
                <div style={{ marginTop: 8, fontSize: 9, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span style={{
                    display: 'inline-block', width: 6, height: 6,
                    borderRadius: '50%', background: '#4ade80',
                    boxShadow: '0 0 4px #4ade80',
                  }} />
                  Фон: {cityState.real_co2.toFixed(2)} ppm (NOAA Mauna Loa, реальные данные)
                </div>
              )}
            </div>

            {/* Source Attribution */}
            <div className="panel" style={{ padding: 16 }}>
              <h3 style={{ marginBottom: 10 }}>Источники загрязнения</h3>
              <SourceBreakdown breakdown={summary.source_breakdown} />
            </div>

            {/* Forecast Chart */}
            {forecast.length > 0 && (
              <div className="panel" style={{ padding: 16 }}>
                <h3 style={{ marginBottom: 10 }}>Прогноз PM2.5 / CO₂ (12 ч)</h3>
                <ForecastChart points={forecast} />
              </div>
            )}

            {/* Top Hotspots */}
            {summary.top_hotspots?.length > 0 && (
              <div className="panel" style={{ padding: 16 }}>
                <h3 style={{ marginBottom: 10 }}>Горячие точки</h3>
                {summary.top_hotspots.map((z, i) => (
                  <HotspotRow key={i} zone={z} rank={i + 1} />
                ))}
              </div>
            )}

            {/* Optimization Suggestions */}
            {summary.suggestions?.length > 0 && (
              <div className="panel" style={{ padding: 16 }}>
                <h3 style={{ marginBottom: 10 }}>Рекомендации</h3>
                {summary.suggestions.map((s, i) => (
                  <SuggestionCard key={i} suggestion={s} />
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}

function Metric({ value, label }) {
  return (
    <div>
      <div className="metric-value" style={{ fontSize: '1.3rem' }}>{value}</div>
      <div className="metric-label">{label}</div>
    </div>
  )
}

/** CO2 level badge with colour coding by ASHRAE / OSHA thresholds */
function Co2Badge({ ppm }) {
  if (ppm == null) return null
  let label, color
  if (ppm < 450) { label = 'Норма';    color = '#4ade80' }
  else if (ppm < 480) { label = 'Повышен'; color = '#facc15' }
  else                { label = 'Высокий'; color = '#f97316' }
  return (
    <span style={{
      fontSize: 10, fontWeight: 600, padding: '3px 8px',
      borderRadius: 6, color, border: `1px solid ${color}`,
      background: `${color}18`,
    }}>{label}</span>
  )
}

function SourceBreakdown({ breakdown }) {
  const t = breakdown?.traffic     || 0
  const i = breakdown?.industrial  || 0
  const w = breakdown?.weather     || 0
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <SourceRow label="🚗 Транспорт"      pct={t} cls="source-bar__traffic"    />
      <SourceRow label="🏭 Промышленность" pct={i} cls="source-bar__industrial" />
      <SourceRow label="🌤 Погода/фон"     pct={w} cls="source-bar__weather"    />
    </div>
  )
}

function SourceRow({ label, pct, cls }) {
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{label}</span>
        <span style={{ fontSize: 11, color: 'var(--text)' }}>{pct.toFixed(1)}%</span>
      </div>
      <div className="source-bar">
        <div className={cls} style={{ width: `${pct}%`, transition: 'width 0.6s ease' }} />
      </div>
    </div>
  )
}

function ForecastChart({ points }) {
  const maxPm25 = Math.max(...points.map(p => p.pm25), 1)
  const minCo2  = Math.min(...points.map(p => p.co2 ?? 420))
  const maxCo2  = Math.max(...points.map(p => p.co2 ?? 450), minCo2 + 1)

  return (
    <div>
      {/* PM2.5 bars */}
      <div style={{ position: 'relative', height: 80, marginBottom: 6 }}>
        {[0.25, 0.5, 0.75].map(f => (
          <div key={f} style={{
            position: 'absolute',
            top: `${(1 - f) * 100}%`,
            left: 0, right: 0,
            borderTop: '1px solid var(--border)',
          }} />
        ))}
        <div style={{ display: 'flex', height: '100%', alignItems: 'flex-end', gap: 2 }}>
          {points.map((p, i) => (
            <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
              <div style={{
                width: '100%',
                height: `${(p.pm25 / maxPm25) * 100}%`,
                background: p.pm25 > 55 ? '#ef4444' : p.pm25 > 35 ? '#f97316' : '#ff4d1a',
                opacity: 0.75,
                borderRadius: '2px 2px 0 0',
                minHeight: 2,
                transition: 'height 0.4s ease',
              }} />
              <div style={{ fontSize: 8, color: 'var(--text-muted)', transform: 'rotate(-45deg)', transformOrigin: 'center' }}>
                {p.hour}ч
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* CO2 sparkline */}
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: 32 }}>
        {points.map((p, i) => {
          const co2 = p.co2 ?? 449
          const heightPct = ((co2 - minCo2) / (maxCo2 - minCo2)) * 100
          return (
            <div key={i} title={`CO₂ ${co2} ppm`} style={{
              flex: 1,
              height: `${Math.max(15, heightPct)}%`,
              background: 'linear-gradient(to top, #4ade80, #22d3ee)',
              opacity: 0.6,
              borderRadius: '1px 1px 0 0',
              transition: 'height 0.4s ease',
            }} />
          )
        })}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}>
        <span style={{ fontSize: 9, color: 'var(--text-muted)' }}>🟥 PM2.5</span>
        <span style={{ fontSize: 9, color: 'var(--text-muted)' }}>🟩 CO₂ ({minCo2.toFixed(0)}–{maxCo2.toFixed(0)} ppm)</span>
      </div>
    </div>
  )
}

function HotspotRow({ zone, rank }) {
  const cat = pm25Category(zone.pm25)
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 10,
      padding: '8px 0', borderBottom: '1px solid var(--border)',
    }}>
      <div style={{
        fontFamily: 'var(--font-heading)', fontSize: 11,
        color: 'var(--accent)', minWidth: 16, textAlign: 'center',
      }}>#{rank}</div>
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 11 }}>
          {zone.coords.lat.toFixed(3)}°N {zone.coords.lng.toFixed(3)}°E
        </div>
        <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>
          {zone.explanation?.slice(0, 80)}…
        </div>
        {zone.co2 != null && (
          <div style={{ fontSize: 9, color: '#4ade80', marginTop: 2 }}>
            CO₂ {zone.co2.toFixed(0)} ppm
          </div>
        )}
      </div>
      <span className={`badge ${cat.cls}`}>{fmt(zone.pm25, '')}</span>
    </div>
  )
}

function SuggestionCard({ suggestion }) {
  const typeIcon = { reroute: '🔀', closure: '🚧', signal: '🚦' }
  return (
    <div style={{
      border: '1px solid var(--border)',
      borderRadius: 'var(--radius-md)',
      padding: '10px 12px',
      marginBottom: 8,
    }}>
      <div style={{ display: 'flex', gap: 8, marginBottom: 6, alignItems: 'flex-start' }}>
        <span style={{ fontSize: 14 }}>{typeIcon[suggestion.type] || '📊'}</span>
        <div style={{ fontSize: 11, lineHeight: 1.5 }}>{suggestion.description}</div>
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <span className="badge badge--good">PM2.5 −{suggestion.pm25_reduction_pct}%</span>
        <span style={{ fontSize: 10, color: 'var(--text-muted)', alignSelf: 'center' }}>
          уверенность {(suggestion.confidence * 100).toFixed(0)}%
        </span>
      </div>
    </div>
  )
}
