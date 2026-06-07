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
    setAnalyticsOpen(false)  // close analytics when clicking map
  }, [])

  return (
    <div style={{ position: 'relative', width: '100vw', height: '100vh', overflow: 'hidden' }}>

      {/* Radial orange glow centred on map */}
      <div className="map-glow" style={{ top: '45%', left: '45%' }} />

      {/* Base map — full screen */}
      <CityMap
        cityState={cityState}
        activeLayers={activeLayers}
        onMapClick={handleMapClick}
      />

      {/* Layer toggles — top left */}
      <LayerControls
        activeLayers={activeLayers}
        onToggle={toggleLayer}
      />

      {/* Top-right status strip */}
      <TopBar cityState={cityState} wsStatus={status} />

      {/* Analytics slide-in panel — right */}
      <AnalyticsPanel
        cityState={cityState}
        isOpen={analyticsOpen}
        onClose={() => setAnalyticsOpen(false)}
      />

      {/* Zone info popup — on map click */}
      <ZoneInfo
        coords={clickedCoords}
        onClose={() => setClickedCoords(null)}
      />

      {/* Bottom simulation controls bar */}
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

/** Thin top-right info strip showing live city metrics */
function TopBar({ cityState, wsStatus }) {
  if (!cityState) return null

  const avgNo2 = cityState.pollution_grid
    ? (cityState.pollution_grid.reduce((s, c) => s + c.no2, 0) / cityState.pollution_grid.length).toFixed(1)
    : '—'

  const realPm25 = cityState.real_pm25
  const realAqi  = cityState.real_aqi

  // Fallback to simulated average if IQAir data isn't available yet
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
      {/* Value row: main value + optional inline sub to the right */}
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
