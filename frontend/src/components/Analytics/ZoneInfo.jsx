import { useState, useEffect } from 'react'
import { api } from '../../services/api'
import { pm25Category, fmt } from '../../utils/helpers'

/**
 * ZoneInfo — popup shown when user clicks on the map.
 * Fetches detailed zone analysis from backend and displays:
 * - PM2.5 / NO2 / CO2 values with AQI badge
 * - Source attribution bar chart
 * - Natural language explanation (in Russian)
 * - Action suggestions
 */
export default function ZoneInfo({ coords, onClose }) {
  const [analysis, setAnalysis] = useState(null)
  const [loading, setLoading]   = useState(false)
  const [error, setError]       = useState(null)

  useEffect(() => {
    if (!coords) return
    setLoading(true)
    setError(null)
    api.getZoneAnalysis(coords.lat, coords.lng)
      .then(setAnalysis)
      .catch(() => setError('Не удалось загрузить данные'))
      .finally(() => setLoading(false))
  }, [coords?.lat, coords?.lng])

  if (!coords) return null

  const cat = analysis ? pm25Category(analysis.pm25) : null

  return (
    <div className="panel animate-slide-bottom" style={{
      position: 'absolute',
      bottom: 80,
      left: '50%',
      transform: 'translateX(-50%)',
      width: 460,
      maxWidth: 'calc(100vw - 32px)',
      zIndex: 700,
      padding: 20,
    }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 }}>
        <div>
          <h2 style={{ fontSize: '0.9rem', marginBottom: 3 }}>Анализ зоны</h2>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'var(--font-body)' }}>
            {coords.lat.toFixed(4)}°N &nbsp;{coords.lng.toFixed(4)}°E
          </div>
        </div>
        <button className="btn" onClick={onClose} style={{ padding: '3px 8px' }}>✕</button>
      </div>

      {loading && (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 20 }}>
          <div className="spinner" />
        </div>
      )}

      {error && (
        <div style={{ color: '#ef4444', fontSize: 12 }}>{error}</div>
      )}

      {analysis && (
        <>
          {/* Pollution values — 4 cols: PM2.5, NO2, CO2, AQI badge */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr auto', gap: 12, marginBottom: 16, alignItems: 'end' }}>
            <ValueBlock value={fmt(analysis.pm25, '')} unit="PM2.5 мкг/м³" />
            <ValueBlock value={fmt(analysis.no2,  '')} unit="NO₂ мкг/м³" />
            <Co2Block   ppm={analysis.co2} />
            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 4, paddingBottom: 2 }}>
              <span className={`badge ${cat.cls}`}>{cat.label}</span>
            </div>
          </div>

          <div className="divider" />

          {/* Source attribution */}
          <div style={{ marginBottom: 14 }}>
            <h3 style={{ marginBottom: 8, fontSize: '0.7rem' }}>Источники загрязнения</h3>
            <AttributionBars
              industrial={analysis.industrial_pct}
              weather={analysis.weather_pct}
            />
          </div>

          <div className="divider" />

          {/* AI explanation */}
          <div style={{ marginBottom: 14 }}>
            <h3 style={{ marginBottom: 6, fontSize: '0.7rem' }}>Объяснение</h3>
            <p style={{ fontSize: 11, lineHeight: 1.6, color: 'var(--text-muted)' }}>
              {analysis.explanation}
            </p>
          </div>

          {/* Suggestions */}
          {analysis.suggestions?.length > 0 && (
            <div>
              <h3 style={{ marginBottom: 8, fontSize: '0.7rem' }}>Рекомендации</h3>
              {analysis.suggestions.map((s, i) => (
                <div key={i} style={{
                  fontSize: 11, padding: '6px 10px',
                  borderLeft: '2px solid var(--accent)',
                  marginBottom: 6,
                  color: 'var(--text-muted)',
                  background: 'var(--accent-glow)',
                }}>
                  {s}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}

function ValueBlock({ value, unit }) {
  return (
    <div>
      <div className="metric-value" style={{ fontSize: '1.1rem' }}>{value}</div>
      <div className="metric-label">{unit}</div>
    </div>
  )
}

/** CO2 value block with colour-coded level indicator */
function Co2Block({ ppm }) {
  if (ppm == null) return <ValueBlock value="—" unit="CO₂ ppm" />

  let color = '#4ade80'
  if (ppm > 480)      color = '#f97316'
  else if (ppm > 455) color = '#facc15'

  return (
    <div>
      <div style={{
        fontSize: '1.1rem',
        fontFamily: 'var(--font-heading)',
        fontWeight: 700,
        color,
        lineHeight: 1,
        marginBottom: 4,
      }}>
        {ppm.toFixed(0)}
      </div>
      <div className="metric-label" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <span style={{
          display: 'inline-block', width: 5, height: 5,
          borderRadius: '50%', background: color,
          boxShadow: `0 0 4px ${color}`,
        }} />
        CO₂ ppm
      </div>
    </div>
  )
}

function AttributionBars({ industrial, weather }) {
  const rows = [
    { label: '🏭 Промышленность', pct: industrial, cls: 'source-bar__industrial' },
    { label: '🌤 Погода/фон',    pct: weather,    cls: 'source-bar__weather' },
  ]
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
      {rows.map(({ label, pct, cls }) => (
        <div key={label}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
            <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{label}</span>
            <span style={{ fontSize: 10, color: 'var(--text)' }}>{pct.toFixed(1)}%</span>
          </div>
          <div className="source-bar">
            <div className={cls} style={{ width: `${pct}%` }} />
          </div>
        </div>
      ))}
    </div>
  )
}
