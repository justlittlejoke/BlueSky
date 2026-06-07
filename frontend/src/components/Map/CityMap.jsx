import { useEffect, useRef, useState, useMemo, useCallback } from 'react'
import { DISTRICTS } from '../../data/moscow_districts'
import { pm25ToRgba } from '../../utils/helpers'

// ── Load Leaflet from CDN (fallback map engine) ──────────────────────────────

function loadLeaflet() {
  return new Promise((resolve) => {
    if (window.L) { resolve(); return }
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'
    link.crossOrigin = ''
    document.head.appendChild(link)
    const script = document.createElement('script')
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'
    script.crossOrigin = ''
    script.onload = () => resolve()
    script.onerror = () => { console.error('Failed to load Leaflet'); resolve() }
    document.head.appendChild(script)
  })
}

// ── Geo helpers ───────────────────────────────────────────────────────────────

function isPointInPolygon(point, polygon) {
  const [lat, lng] = point
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i][0], yi = polygon[i][1]
    const xj = polygon[j][0], yj = polygon[j][1]
    const intersect = ((yi > lng) !== (yj > lng))
      && (lat < (xj - xi) * (lng - yi) / (yj - yi) + xi)
    if (intersect) inside = !inside
  }
  return inside
}

function isPointInDistrict(point, district) {
  return district.polygons.some(polygon => isPointInPolygon(point, polygon[0]))
}

function getDistrictCentroid(district) {
  const ring = district.polygons[0][0]
  let latSum = 0, lngSum = 0
  ring.forEach(c => { latSum += c[0]; lngSum += c[1] })
  return [latSum / ring.length, lngSum / ring.length]
}

function no2ToRgba(value, alpha) {
  const t = Math.min(value / 100, 1)
  const r = Math.round(80 + t * 100)
  const g = Math.round(20 - t * 20)
  const b = Math.round(200 - t * 50)
  return `rgba(${r},${g},${b},${alpha})`
}

// ── Pre-compute which grid cells belong to each district ─────────────────────
// This is called ONCE when the pollution grid is first available, and the
// result is reused every tick to avoid O(districts × cells) raycasting.

function buildDistrictCellIndex(pollutionGrid) {
  const cellByKey = {}
  pollutionGrid.forEach(c => { cellByKey[`${c.row},${c.col}`] = c })

  return DISTRICTS.map(district => {
    const inside = pollutionGrid.filter(c =>
      isPointInDistrict([c.center.lat, c.center.lng], district)
    )
    if (inside.length > 0) {
      return { district, keys: inside.map(c => `${c.row},${c.col}`), hasCells: true }
    }
    // Fallback: nearest cell centroid
    const centroid = getDistrictCentroid(district)
    const nearest = pollutionGrid.reduce((prev, curr) => {
      const dp = Math.hypot(prev.center.lat - centroid[0], prev.center.lng - centroid[1])
      const dc = Math.hypot(curr.center.lat - centroid[0], curr.center.lng - centroid[1])
      return dc < dp ? curr : prev
    })
    return { district, keys: [`${nearest.row},${nearest.col}`], hasCells: false }
  })
}

// ── Component ─────────────────────────────────────────────────────────────────

const OVERLAY_ALPHA = 0.35   // semi-transparent fill
const STROKE_OPACITY = 0.5    // subtle border
const UPDATE_INTERVAL = 6000   // ms — min time between overlay redraws
const WIND_PARTICLES = 60     // fewer particles for smoother FPS

export default function CityMap({ cityState, activeLayers, onMapClick }) {
  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const canvasRef = useRef(null)
  const ymapsReady = useRef(false)
  const [mapType, setMapType] = useState('yandex')

  // Yandex: persistent feature objects, updated in-place where possible
  const yandexFeaturesRef = useRef([])   // current polygon features

  // Leaflet layer ref
  const leafletPollutionRef = useRef(null)

  // Pre-computed district → cell keys index (built once)
  const districtIndexRef = useRef(null)

  // Store latest cityState in a ref to avoid triggering effects on every WS message
  const cityStateRef = useRef(cityState)
  useEffect(() => { cityStateRef.current = cityState }, [cityState])

  // ── Build district-cell index whenever grid changes ────────────────────────
  // `cityState.pollution_grid` cell positions never change, so one build suffices.
  useEffect(() => {
    if (cityState?.pollution_grid && !districtIndexRef.current) {
      districtIndexRef.current = buildDistrictCellIndex(cityState.pollution_grid)
    }
  }, [cityState?.pollution_grid])

  // ── Initialise map ─────────────────────────────────────────────────────────
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    let retries = 0
    let cleaned = false

    function initYandex() {
      if (cleaned) return
      if (window.ymaps3) {
        window.ymaps3.ready.then(async () => {
          if (cleaned) return
          try {
            ymapsReady.current = true
            const { YMap, YMapDefaultSchemeLayer, YMapDefaultFeaturesLayer } = window.ymaps3
            
            let YMapMarker
            try {
              const markersModule = await window.ymaps3.import('@yandex/ymaps3-markers@0.0.1')
              YMapMarker = markersModule.YMapMarker
            } catch (err) {
              console.warn('YMapMarker not available', err)
            }

            const map = new YMap(containerRef.current, {
              location: { center: [37.6176, 55.7558], zoom: 11 },
              theme: 'dark',
            })

            try {
              map.addChild(new YMapDefaultSchemeLayer({ theme: 'dark', customization: DARK_STYLE }))
            } catch {
              try { map.addChild(new YMapDefaultSchemeLayer({ theme: 'dark' })) } catch { }
            }
            try { map.addChild(new YMapDefaultFeaturesLayer()) } catch { }

            if (YMapMarker) {
              const t1 = document.createElement('div')
              const t2 = document.createElement('div')
              map.addChild(new YMapMarker({ coordinates: [37.6176, 55.7558] }, t1))
              map.addChild(new YMapMarker({ coordinates: [38.6176, 55.7558] }, t2))
              map.tracker1 = t1
              map.tracker2 = t2
            }

            mapRef.current = map

            containerRef.current.addEventListener('click', (e) => {
              if (!mapRef.current) return
              const rect = containerRef.current.getBoundingClientRect()
              try {
                const geoPoint = mapRef.current.projection.fromPixels(
                  [e.clientX - rect.left, e.clientY - rect.top],
                  mapRef.current.zoom
                )
                if (geoPoint && onMapClick) {
                  const lat = geoPoint[1], lng = geoPoint[0]
                  const hit = DISTRICTS.some(d => isPointInDistrict([lat, lng], d))
                  onMapClick(hit ? { lat, lng } : null)
                }
              } catch { }
            })

          } catch (err) {
            console.error('[BlueSky] Yandex init failed, switching to Leaflet:', err)
            switchToLeaflet()
          }
        }).catch(() => switchToLeaflet())
      } else {
        retries++
        if (retries > 5) { switchToLeaflet() }
        else { setTimeout(initYandex, 300) }
      }
    }

    function switchToLeaflet() {
      if (cleaned) return
      loadLeaflet().then(() => {
        if (!containerRef.current || cleaned) return
        containerRef.current.innerHTML = ''
        const leafletMap = window.L.map(containerRef.current, {
          center: [55.7558, 37.6176], zoom: 11,
          zoomControl: false, attributionControl: false,
        })
        window.L.tileLayer(
          'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
          { maxZoom: 19 }
        ).addTo(leafletMap)

        leafletMap.on('click', (e) => {
          if (!onMapClick) return
          const { lat, lng } = e.latlng
          const hit = DISTRICTS.some(d => isPointInDistrict([lat, lng], d))
          onMapClick(hit ? { lat, lng } : null)
        })
        leafletPollutionRef.current = window.L.layerGroup().addTo(leafletMap)
        
        const t1 = document.createElement('div')
        const t2 = document.createElement('div')
        window.L.marker([55.7558, 37.6176], { icon: window.L.divIcon({ html: t1, className: '' }) }).addTo(leafletMap)
        window.L.marker([55.7558, 38.6176], { icon: window.L.divIcon({ html: t2, className: '' }) }).addTo(leafletMap)
        leafletMap.tracker1 = t1
        leafletMap.tracker2 = t2

        mapRef.current = leafletMap
        setMapType('leaflet')
      })
    }

    initYandex()

    return () => {
      cleaned = true
      if (mapRef.current && mapType === 'leaflet') {
        try { mapRef.current.remove() } catch { }
        mapRef.current = null
      }
    }
  }, [onMapClick, mapType])

  // ── Layer redraw — extracted so it can be called from interval and on-demand ──
  const redrawOverlay = useCallback(() => {
    const state = cityStateRef.current
    if (!state || !mapRef.current) return
    if (mapType === 'yandex' && !ymapsReady.current) return
    if (!districtIndexRef.current) return

    const showOverlay = activeLayers.pm25 || activeLayers.no2
    const key = activeLayers.no2 && !activeLayers.pm25 ? 'no2' : 'pm25'

    // Build a quick lookup: row,col → cell value
    const cellValueMap = {}
    if (showOverlay) {
      state.pollution_grid.forEach(c => { cellValueMap[`${c.row},${c.col}`] = c[key] })
    }

    // Compute district values using pre-built index (O(1) per district)
    const districtValues = showOverlay
      ? districtIndexRef.current.map(entry => {
        const vals = entry.keys.map(k => cellValueMap[k] ?? 0).filter(v => v > 0)
        const avg = vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : 0
        return { ...entry.district, value: avg }
      })
      : []

    if (mapType === 'yandex') {
      const { YMapFeature } = window.ymaps3

      // Remove old features cleanly
      yandexFeaturesRef.current.forEach(f => {
        try { mapRef.current.removeChild(f) } catch { }
      })
      yandexFeaturesRef.current = []

      if (showOverlay) {
        districtValues.forEach(d => {
          const color = key === 'no2'
            ? no2ToRgba(d.value, OVERLAY_ALPHA)
            : pm25ToRgba(d.value, OVERLAY_ALPHA)

          d.polygons.forEach(polygon => {
            const rings = polygon.map(ring => ring.map(pt => [pt[1], pt[0]]))
            try {
              const feature = new YMapFeature({
                geometry: { type: 'Polygon', coordinates: rings },
                style: {
                  fill: color,
                  stroke: [{
                    width: 1,
                    color: key === 'pm25' ? '#10b981' : '#8b5cf6',
                    opacity: STROKE_OPACITY,
                    dash: [4, 6],
                  }],
                },
              })
              mapRef.current.addChild(feature)
              yandexFeaturesRef.current.push(feature)
            } catch { }
          })
        })
      }

    } else {
      // Leaflet branch
      leafletPollutionRef.current?.clearLayers()
      if (showOverlay && leafletPollutionRef.current) {
        districtValues.forEach(d => {
          const color = key === 'no2'
            ? no2ToRgba(d.value, OVERLAY_ALPHA)
            : pm25ToRgba(d.value, OVERLAY_ALPHA)

          window.L.polygon(d.polygons, {
            fillColor: color,
            fillOpacity: OVERLAY_ALPHA,
            color: key === 'pm25' ? '#10b981' : '#8b5cf6',
            weight: 1,
            dashArray: '4, 6',
            opacity: STROKE_OPACITY,
          }).addTo(leafletPollutionRef.current)
        })
      }
    }
  }, [activeLayers, mapType])

  // ── Layer update — interval-based instead of per-tick ──────────────────────
  useEffect(() => {
    // Draw immediately on layer toggle / map type change
    redrawOverlay()
    // Then redraw on a fixed interval to pick up new WS data
    const id = setInterval(redrawOverlay, UPDATE_INTERVAL)
    return () => clearInterval(id)
  }, [redrawOverlay])

  // ── Wind particle animation ────────────────────────────────────────────────
  const windRef = useRef(cityState?.wind)
  useEffect(() => {
    windRef.current = cityState?.wind
  }, [cityState?.wind])

  useEffect(() => {
    if (!activeLayers.wind || !canvasRef.current) {
      if (canvasRef.current) {
        const ctx = canvasRef.current.getContext('2d')
        ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height)
      }
      return
    }

    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d', { alpha: true })

    const resize = () => {
      if (!containerRef.current) return
      const r = containerRef.current.getBoundingClientRect()
      canvas.width = r.width
      canvas.height = r.height
    }
    resize()
    window.addEventListener('resize', resize)

    const WIND_PARTICLES_HQ = 250
    const particles = Array.from({ length: WIND_PARTICLES_HQ }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      speed: Math.random() * 1.5 + 0.5,
      alpha: Math.random() * 0.4 + 0.1,
      life: Math.random() * 100,
      maxLife: Math.random() * 100 + 50
    }))

    let currentAngle = windRef.current ? (windRef.current.direction_deg + 180) % 360 : 0
    let currentSpeed = windRef.current ? Math.max(0.5, windRef.current.speed_mps * 0.4) : 0.5

    let raf
    let time = 0
    let lastPx = null
    let lastZoomDist = null

    const draw = () => {
      // 1. Calculate absolute pixel delta using DOM trackers (bulletproof drag sync)
      let dx = 0, dy = 0
      if (mapRef.current && mapRef.current.tracker1) {
        try {
          const rect1 = mapRef.current.tracker1.getBoundingClientRect()
          const px = [rect1.left, rect1.top]
          
          let zoomDist = 100 // arbitrary fallback
          if (mapRef.current.tracker2) {
            const rect2 = mapRef.current.tracker2.getBoundingClientRect()
            zoomDist = Math.hypot(rect1.left - rect2.left, rect1.top - rect2.top)
          }

          if (lastPx && lastZoomDist !== null && Math.abs(lastZoomDist - zoomDist) < 1) {
            dx = px[0] - lastPx[0]
            dy = px[1] - lastPx[1]
          }

          if (lastZoomDist !== null && Math.abs(lastZoomDist - zoomDist) >= 1) {
            // Zoom changed — clear trails to prevent glitching
            ctx.clearRect(0, 0, canvas.width, canvas.height)
            particles.forEach(p => {
              p.x = Math.random() * canvas.width
              p.y = Math.random() * canvas.height
            })
          }

          lastPx = px
          lastZoomDist = zoomDist
        } catch (e) {}
      }

      // 2. Shift particles and trails if map panned
      if (Math.abs(dx) > 0.05 || Math.abs(dy) > 0.05) {
        particles.forEach(p => {
          p.x += dx
          p.y += dy
        })
        ctx.globalCompositeOperation = 'copy'
        ctx.drawImage(canvas, dx, dy)
      }

      // 3. Smoothly interpolate wind direction and speed
      if (windRef.current) {
        const targetAngle = (windRef.current.direction_deg + 180) % 360
        const targetSpeed = Math.max(0.5, windRef.current.speed_mps * 0.4)
        
        let diff = targetAngle - currentAngle
        if (diff > 180) diff -= 360
        if (diff < -180) diff += 360
        
        currentAngle += diff * 0.02
        currentSpeed += (targetSpeed - currentSpeed) * 0.02
      }

      const baseRad = (currentAngle * Math.PI) / 180
      const spd = currentSpeed

      // 4. Fade existing trails smoothly
      ctx.globalCompositeOperation = 'destination-out'
      ctx.fillStyle = 'rgba(0, 0, 0, 0.15)'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      
      ctx.globalCompositeOperation = 'source-over'
      ctx.lineWidth = 1.5
      ctx.lineCap = 'round'

      time += 1

      particles.forEach(p => {
        // Add curl/turbulence based on screen position and time
        const noise = Math.sin(p.x * 0.004 + time * 0.01) * Math.cos(p.y * 0.004) * 0.8
        const currentRad = baseRad + noise
        
        const vx = Math.sin(currentRad) * p.speed * spd
        const vy = -Math.cos(currentRad) * p.speed * spd

        ctx.strokeStyle = `rgba(180, 220, 255, ${p.alpha})` // bluish-white
        ctx.beginPath()
        ctx.moveTo(p.x, p.y)
        p.x += vx
        p.y += vy
        ctx.lineTo(p.x, p.y)
        ctx.stroke()

        p.life++
        const buf = 20
        // Respawn if out of bounds or life ended
        if (p.life > p.maxLife || p.x < -buf || p.x > canvas.width + buf || p.y < -buf || p.y > canvas.height + buf) {
          p.x = Math.random() * canvas.width
          p.y = Math.random() * canvas.height
          
          if (p.life <= p.maxLife) {
            // Out of bounds: spawn at incoming edge for continuous flow
            const sinR = Math.sin(baseRad)
            const cosR = Math.cos(baseRad)
            if (Math.abs(sinR) > Math.abs(cosR)) {
              p.x = sinR > 0 ? -buf : canvas.width + buf
            } else {
              p.y = cosR > 0 ? canvas.height + buf : -buf
            }
          }
          p.life = 0
          p.maxLife = Math.random() * 100 + 50
        }
      })
      raf = requestAnimationFrame(draw)
    }

    draw()
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [activeLayers.wind])

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div style={{ position: 'absolute', inset: 0, background: '#0d0d0f' }}>
      <div ref={containerRef} id="ymap" style={{ position: 'absolute', inset: 0 }} />
      <canvas
        ref={canvasRef}
        style={{
          position: 'absolute', inset: 0,
          width: '100%', height: '100%',
          pointerEvents: 'none',
          zIndex: 400,
          mixBlendMode: 'screen',
          opacity: 0.8
        }}
      />
    </div>
  )
}

// ── Dark map style for Yandex Maps v3 ─────────────────────────────────────────
const DARK_STYLE = [
  {
    tags: { any: ['landscape', 'landcover'] }, elements: 'geometry',
    stylers: [{ color: '#0d0f14' }]
  },
  {
    tags: { any: ['road'] }, elements: 'geometry',
    stylers: [{ color: '#2a3050' }]
  },
  {
    tags: { any: ['road'] }, elements: 'label.text.fill',
    stylers: [{ color: '#5a6280' }]
  },
  {
    tags: { any: ['road'] }, elements: 'label.text.outline',
    stylers: [{ color: '#0d0f14' }]
  },
  {
    tags: { any: ['water'] }, elements: 'geometry',
    stylers: [{ color: '#08090f' }]
  },
  {
    tags: { any: ['building', 'structure'] }, elements: 'geometry',
    stylers: [{ color: '#141820' }]
  },
  {
    tags: { any: ['poi'] }, elements: 'geometry',
    stylers: [{ color: '#0f1018' }]
  },
  {
    tags: { any: ['poi'] }, elements: 'label',
    stylers: [{ visibility: 'off' }]
  },
  {
    tags: { any: ['admin'] }, elements: 'geometry',
    stylers: [{ color: '#1f2038' }]
  },
  {
    tags: { any: ['transit'] }, elements: 'geometry',
    stylers: [{ color: '#111520' }]
  },
]
