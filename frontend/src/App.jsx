import { useState, useCallback } from 'react'
import './index.css'

import { useWebSocket }       from './hooks/useWebSocket'
import CityMap               from './components/Map/CityMap'
import LayerControls         from './components/Controls/LayerControls'
import AnalyticsPanel        from './components/Analytics/AnalyticsPanel'
import ZoneInfo              from './components/Analytics/ZoneInfo'
import SimulationControls    from './components/Simulation/SimulationControls'

const DEFAULT_LAYERS = {
  pm25:    true,
  no2:     false,
  wind:    true,
}

export default function App() {
  const { cityState, status, sendEvent } = useWebSocket()

  const [activeLayers, setActiveLayers] = useState(DEFAULT_LAYERS)
  const [analyticsOpen, setAnalyticsOpen] = useState(false)
  const [clickedCoords, setClickedCoords] = useState(null)

  const toggleLayer = useCallback((key) => {
    setActiveLayers(prev => ({ ...prev, [key]: !prev[key] }))
  }, [])

  const handleMapClick = useCallback((coords) => {
    setClickedCoords(coords)
    setAnalyticsOpen(false)  
  }, [])

  return (
    <div style={{ position: 'relative', width: '100vw', height: '100vh', overflow: 'hidden' }}>

      {}
      <div className="map-glow" style={{ top: '45%', left: '45%' }} />

      {}
      <CityMap
        cityState={cityState}
        activeLayers={activeLayers}
        onMapClick={handleMapClick}
      />

      {}
      <LayerControls
        activeLayers={activeLayers}
        onToggle={toggleLayer}
      />

      {}
      <TopBar cityState={cityState} wsStatus={status} />

      {}
      <AnalyticsPanel
        cityState={cityState}
        isOpen={analyticsOpen}
        onClose={() => setAnalyticsOpen(false)}
      />

      {}
      <ZoneInfo
        coords={clickedCoords}
        onClose={() => setClickedCoords(null)}
      />

      {}
      <SimulationControls
        cityState={cityState}
        wsStatus={status}
        sendEvent={sendEvent}
        onOpenAnalytics={() => {
          setAnalyticsOpen(true)
          setClickedCoords(null)
        }}
      />
    </div>
  )
}

function TopBar({ cityState, wsStatus }) {
  if (!cityState) return null

  const avgNo2 = cityState.pollution_grid
    ? (cityState.pollution_grid.reduce((s, c) => s + c.no2, 0) / cityState.pollution_grid.length).toFixed(1)
    : '—'

  const realPm25 = cityState.real_pm25
  const realAqi  = cityState.real_aqi

  const pm25Display = realPm25 != null
    ? `${realPm25.toFixed(1)} µg`
    : cityState.pollution_grid
      ? `${(cityState.pollution_grid.reduce((s, c) => s + c.pm25, 0) / cityState.pollution_grid.length).toFixed(1)} µg`
      : '—'

  const aqiColor = realAqi >= 150 ? '#ef4444' : realAqi >= 100 ? '#f97316' : realAqi >= 50 ? '#eab308' : '#22c55e'

  return (
    <div style={{
      position: 'absolute',
      top: 20, right: 20,
      zIndex: 500,
      display: 'flex',
      gap: 10,
      alignItems: 'center',
    }}>
      <MetricPill
        label="PM2.5"
        value={pm25Display}
        sub={realAqi != null ? `AQI ${realAqi}` : null}
        subColor={aqiColor}
      />
      <MetricPill label="NO₂" value={`${avgNo2} µg`} />
    </div>
  )
}

function MetricPill({ label, value, color, sub, subColor }) {
  return (
    <div style={{
      background: 'var(--bg-panel)',
      border: '1px solid var(--border)',
      borderRadius: 2,
      padding: '6px 14px',
      display: 'flex', flexDirection: 'column', alignItems: 'center',
    }}>
      <div style={{ fontSize: 10.5, color: 'var(--text-muted)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
        {label}
      </div>
      {}
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
        <div style={{
          fontFamily: 'var(--font-heading)',
          fontSize: '0.85rem',
          color: color || 'var(--accent)',
          fontWeight: 700,
        }}>
          {value}
        </div>
        {sub && (
          <div style={{
            fontFamily: 'var(--font-heading)',
            fontSize: '0.75rem',
            color: color || 'var(--accent)',
            fontWeight: 700,
            letterSpacing: '0.04em',
          }}>
            {sub}
          </div>
        )}
      </div>
    </div>
  )
}
