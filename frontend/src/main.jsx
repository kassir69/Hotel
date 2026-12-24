import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import './horsConnexion'
import { appliquerTheme } from './theme'

// Thème clair, sombre ou auto (revérifié chaque minute)
appliquerTheme()
setInterval(appliquerTheme, 60000)

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
