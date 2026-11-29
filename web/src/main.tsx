import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Component, type ErrorInfo, type ReactNode } from 'react'
import App from './App'
import './index.css'

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .catch(error => console.warn('[CYPHER] SW registration failed:', error))
  })
}

class RootErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[CYPHER] Uncaught UI error', error, info.componentStack)
  }
  render() {
    if (this.state.error) {
      return (
        <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 24, fontFamily: 'system-ui' }}>
          <div style={{ maxWidth: 420, textAlign: 'center' }}>
            <h1 style={{ fontSize: 20, fontWeight: 800 }}>Something went wrong</h1>
            <p style={{ color: '#64748b', marginTop: 8 }}>{this.state.error.message}</p>
            <button type="button" onClick={() => window.location.reload()} style={{ marginTop: 16, padding: '10px 16px', borderRadius: 12, border: 0, background: '#8b5cf6', color: '#fff', fontWeight: 700 }}>
              Reload
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

const root = document.getElementById('root')
if (root) {
  createRoot(root).render(
    <StrictMode>
      <RootErrorBoundary>
        <App />
      </RootErrorBoundary>
    </StrictMode>,
  )
}
