import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'

/**
 * Dynamically inject the Yandex Maps API script using the key from .env
 * This avoids hardcoding the key in index.html and keeps it in one place.
 */
function loadYandexMaps() {
  return new Promise((resolve, reject) => {
    // Already loaded
    if (window.ymaps3) { resolve(); return }

    const apiKey = import.meta.env.VITE_YANDEX_MAPS_API_KEY || ''
    const script = document.createElement('script')
    script.src = `https://api-maps.yandex.ru/v3/?apikey=${apiKey}&lang=ru_RU`
    script.async = true
    script.onload  = resolve
    script.onerror = () => {
      console.warn('Yandex Maps failed to load — map tiles will be unavailable')
      resolve() // don't block the app
    }
    document.head.appendChild(script)
  })
}

loadYandexMaps().then(() => {
  ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  )
})
