import { createRoot } from 'react-dom/client'
import App from './App.jsx'
// fuentes alojadas en la propia app (sin Google, y funcionan sin conexión); solo el alfabeto latino
import '@fontsource/plus-jakarta-sans/latin-400.css'
import '@fontsource/plus-jakarta-sans/latin-600.css'
import '@fontsource/plus-jakarta-sans/latin-700.css'
import '@fontsource/plus-jakarta-sans/latin-800.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import '@fontsource/ibm-plex-mono/latin-600.css'
import './styles.css'

createRoot(document.getElementById('root')).render(<App />)

// solo en la versión construida y con servidor: en desarrollo el service worker estorba al recargar y desde un
// archivo abierto con doble clic (file://) el navegador no lo admite
if ('serviceWorker' in navigator && import.meta.env.PROD && location.protocol !== 'file:') {
  window.addEventListener('load', () =>
    navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js').catch(() => {}),
  )
}
