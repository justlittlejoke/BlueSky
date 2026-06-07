import { useEffect, useRef, useState, useCallback } from 'react'

const WS_URL = import.meta.env.VITE_WS_URL
  ? `${import.meta.env.VITE_WS_URL}/ws/simulation`
  : 'ws://localhost:8000/ws/simulation'

export function useWebSocket() {
  const [cityState, setCityState] = useState(null)
  const [status, setStatus] = useState('connecting') 
  const wsRef = useRef(null)
  const retryRef = useRef(null)
  const retryDelay = useRef(1000)

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return

    const ws = new WebSocket(WS_URL)
    wsRef.current = ws
    setStatus('connecting')

    ws.onopen = () => {
      setStatus('connected')
      retryDelay.current = 1000 
    }

    ws.onmessage = (evt) => {
      try {
        setCityState(JSON.parse(evt.data))
      } catch {

      }
    }

    ws.onclose = () => {
      setStatus('disconnected')

      retryRef.current = setTimeout(() => {
        retryDelay.current = Math.min(retryDelay.current * 1.5, 10000)
        connect()
      }, retryDelay.current)
    }

    ws.onerror = () => ws.close()
  }, [])

  useEffect(() => {
    connect()
    return () => {
      clearTimeout(retryRef.current)
      wsRef.current?.close()
    }
  }, [connect])

  const sendEvent = useCallback((event) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(event))
    }
  }, [])

  return { cityState, status, sendEvent }
}
