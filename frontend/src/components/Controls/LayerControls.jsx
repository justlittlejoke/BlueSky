import { useState } from 'react'

const LAYERS = [
  { key: 'pm25',     label: 'PM2.5',    icon: '🌫️' },
  { key: 'no2',      label: 'NO₂',      icon: '💨' },
  { key: 'wind',     label: 'Ветер',    icon: '🌬️' },
]

/**
 * LayerControls — floating top-left panel for toggling map layers.
 */
export default function LayerControls({ activeLayers, onToggle }) {
  return (
    <div style={{
      position: 'absolute',
      top: 20,
      left: 20,
      zIndex: 500,
      display: 'flex',
      flexDirection: 'column',
      gap: 6,
    }}>
      {/* Logo */}
      <div style={{
        fontFamily: 'var(--font-heading)',
        fontSize: '1.25rem',
        fontWeight: 900,
        color: 'var(--accent)',
        letterSpacing: '-0.03em',
        marginBottom: 10,
        textShadow: '0 0 20px rgba(255,77,26,0.5)',
      }}>
        BLUE<span style={{ color: 'var(--text)' }}>SKY</span>
      </div>

      {LAYERS.map(({ key, label, icon }) => (
        <button
          key={key}
          className={`btn ${activeLayers[key] ? 'active' : ''}`}
          onClick={() => onToggle(key)}
          style={{ textAlign: 'left', minWidth: 145 }}
        >
          <span style={{ marginRight: 8 }}>{icon}</span>
          {label}
        </button>
      ))}
    </div>
  )
}
