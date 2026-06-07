import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'

function loadYandexMaps() {
  return new Promise((resolve, reject) => {

    if (window.ymaps3) { resolve(); return }

    const apiKey = import.meta.env.VITE_YANDEX_MAPS_API_KEY || ''
    const script = document.createElement('script')
    script.src = `https://api-maps.yandex.ru/v3/?apikey=${apiKey}&lang=ru_RU`
    script.async = true
    script.onload  = resolve
    script.onerror = () => {
      console.warn('Yandex Maps failed to load — map tiles will be unavailable')
      resolve() 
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
