import { api } from '../../services/api'

const EVENTS = [
  { type: 'industrial_spike', label: 'Выброс',      icon: '🏭', severity: 0.7 },
]

const SPEEDS = [
  { label: '0.5×', value: 0.5 },
  { label: '1×',   value: 1 },
  { label: '2×',   value: 2 },
  { label: '4×',   value: 4 },
]

/**
 * SimulationControls — bottom bar with play/pause, speed, event injection, reset.
 * Events are sent via the sendEvent WebSocket callback.
 */
export default function SimulationControls({
  cityState, wsStatus, sendEvent, onOpenAnalytics,
}) {
  const tick = cityState?.simulation_tick ?? 0
  const simHour = ((tick % 720) / 30).toFixed(1)

  function handleEvent(eventDef) {
    // Send event to nearest road / default location
    sendEvent({
      type: eventDef.type,
      severity: eventDef.severity,
    })
  }

  async function handleReset() {
    await api.reset()
  }

  return (
    <div className="panel" style={{
      position: 'absolute',
      bottom: 0, left: 0, right: 0,
      zIndex: 500,
      height: 'var(--controls-h)',
      display: 'flex',
      alignItems: 'center',
      gap: 16,
      padding: '0 20px',
      borderTop: '1px solid var(--border)',
      borderLeft: 'none', borderRight: 'none', borderBottom: 'none',
    }}>
      {/* Connection status */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 110 }}>
        <span className={`conn-dot ${
          wsStatus === 'connected'    ? 'conn-dot--on'
          : wsStatus === 'connecting' ? 'conn-dot--connecting'
          : 'conn-dot--off'
        }`} />
        <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
          {wsStatus === 'connected' ? 'LIVE' : wsStatus === 'connecting' ? 'SYNC...' : 'OFFLINE'}
        </span>
      </div>

      <div style={{ width: 1, height: 38, background: 'var(--border)' }} />

      {/* Simulation clock */}
      <div style={{ minWidth: 105 }}>
        <div style={{
          fontFamily: 'var(--font-heading)',
          fontSize: '1.15rem',
          color: 'var(--accent)',
          letterSpacing: '-0.02em',
        }}>
          {String(Math.floor(simHour)).padStart(2,'0')}:{String(Math.round((simHour % 1) * 60)).padStart(2,'0')}
        </div>
        <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>ТИК #{tick}</div>
      </div>

      <div style={{ width: 1, height: 38, background: 'var(--border)' }} />

      {/* Event injection buttons */}
      <div style={{ display: 'flex', gap: 8 }}>
        <span style={{ fontSize: 11.5, color: 'var(--text-muted)', alignSelf: 'center', marginRight: 6 }}>
          СОБЫТИЕ:
        </span>
        {EVENTS.map(ev => (
          <button
            key={ev.type}
            className="btn"
            onClick={() => handleEvent(ev)}
            title={ev.label}
            style={{ padding: '6px 14px' }}
          >
            {ev.icon} {ev.label}
          </button>
        ))}
      </div>

      <div style={{ width: 1, height: 38, background: 'var(--border)' }} />

      {/* Reset */}
      <button className="btn btn--danger" onClick={handleReset} style={{ padding: '6px 16px' }}>
        ↺ Сброс
      </button>

      {/* Spacer */}
      <div style={{ flex: 1 }} />

      {/* Wind info */}
      {cityState?.wind && (
        <div style={{ fontSize: 11.5, color: 'var(--text-muted)', textAlign: 'right' }}>
          <div>Ветер {cityState.wind.direction_deg.toFixed(0)}°</div>
          <div>{cityState.wind.speed_mps.toFixed(1)} м/с</div>
        </div>
      )}

      <div style={{ width: 1, height: 38, background: 'var(--border)' }} />

      {/* Analytics toggle */}
      <button className="btn btn--primary" onClick={onOpenAnalytics} style={{ padding: '8px 20px' }}>
        📊 Аналитика
      </button>
    </div>
  )
}
