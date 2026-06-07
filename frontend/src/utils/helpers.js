
export function congestionColor(level) {
  if (level < 0.3) return '#22c55e'   
  if (level < 0.6) return '#eab308'   
  if (level < 0.8) return '#f97316'   
  return '#ef4444'                     
}

export function pm25Category(pm25) {
  if (pm25 <= 12)  return { label: 'Хорошее',      cls: 'badge--good' }
  if (pm25 <= 35)  return { label: 'Умеренное',    cls: 'badge--moderate' }
  if (pm25 <= 55)  return { label: 'Плохое',       cls: 'badge--unhealthy' }
  return             { label: 'Опасное',      cls: 'badge--hazardous' }
}

export function lerpColor(hex1, hex2, t) {
  const parse = h => [
    parseInt(h.slice(1,3),16),
    parseInt(h.slice(3,5),16),
    parseInt(h.slice(5,7),16),
  ]
  const [r1,g1,b1] = parse(hex1)
  const [r2,g2,b2] = parse(hex2)
  const r = Math.round(r1 + (r2-r1)*t)
  const g = Math.round(g1 + (g2-g1)*t)
  const b = Math.round(b1 + (b2-b1)*t)
  return `rgb(${r},${g},${b})`
}

export function pm25ToRgba(value, alpha = 0.6) {
  const t = Math.min(value / 150, 1)   
  if (t < 0.33) {
    const s = t / 0.33
    return `rgba(${Math.round(34+221*s)},${Math.round(197-72*s)},${Math.round(94-94*s)},${alpha})`
  } else if (t < 0.66) {
    const s = (t-0.33)/0.33
    return `rgba(${Math.round(255)},${Math.round(125-125*s)},0,${alpha})`
  } else {
    const s = (t-0.66)/0.34
    return `rgba(${Math.round(255)},0,${Math.round(s*128)},${alpha})`
  }
}

export function fmt(val, unit, decimals = 1) {
  if (val == null) return '—'
  return `${Number(val).toFixed(decimals)} ${unit}`
}
