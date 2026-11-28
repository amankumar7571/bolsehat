import { Component, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

// Error boundary: a render crash must never leave an elderly user staring
// at a blank white page. Offer a one-tap recovery instead.
class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ maxWidth: 760, margin: '0 auto', padding: 24, fontFamily: 'system-ui, sans-serif', fontSize: '1.4rem' }}>
          <h1>🩺 बोलसेहत</h1>
          <p>माफ़ कीजिए — ऐप में कुछ गड़बड़ हो गई है। आपकी दवाइयाँ सहेजी हुई हैं, घबराइए नहीं।</p>
          <p>Sorry — something went wrong in the app. Your medicines are saved, please don’t worry.</p>
          <p>
            <button
              type="button"
              style={{ fontSize: '1.4rem', padding: '14px 22px', background: '#2e7d32', color: '#fff', border: 'none', borderRadius: 12, cursor: 'pointer' }}
              onClick={() => window.location.reload()}
            >
              फिर से खोलिए / Reopen
            </button>
          </p>
          <p>अगर यह बार-बार हो तो ब्राउज़र की जानकारी (localStorage) साफ़ करके फिर खोलिए। If this keeps happening, clear the browser’s stored data (localStorage) and reopen.</p>
        </div>
      )
    }
    return this.props.children
  }
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
