import { Component, StrictMode, type ErrorInfo, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { initPwaInstallCapture } from './lib/pwaInstall'

initPwaInstallCapture()

function setupServiceWorker() {
  if (!('serviceWorker' in navigator)) return

  let refreshing = false
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing) return
    refreshing = true
    window.location.reload()
  })

  navigator.serviceWorker.addEventListener('message', event => {
    if (event.data?.type === 'CYPHER_SW_UPDATED' && !refreshing) {
      refreshing = true
      window.location.reload()
    }
  })

  void navigator.serviceWorker
    .register('/sw.js', { scope: '/' })
    .then(async registration => {
      try {
        await registration.update()
      } catch {
        /* ignore */
      }

      window.setInterval(() => {
        void registration.update().catch(() => undefined)
      }, 60_000)
    })
    .catch(error => console.warn('[CYPHER] SW registration failed:', error))
}

setupServiceWorker()

class RootErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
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
        <div
          style={{
            minHeight: '100dvh',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            fontFamily: 'system-ui, sans-serif',
            background: '#f5f3ff',
            color: '#0f172a',
            textAlign: 'center',
            gap: 12,
          }}
        >
          <h1 style={{ fontSize: 20, margin: 0 }}>Something went wrong</h1>
          <p style={{ margin: 0, color: '#64748b', maxWidth: 320 }}>
            The app hit an error on this device. Try reloading.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              marginTop: 8,
              padding: '12px 20px',
              borderRadius: 12,
              border: 0,
              background: '#8b5cf6',
              color: '#fff',
              fontWeight: 600,
            }}
          >
            Reload
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

const rootElement = document.getElementById('root')
if (!rootElement) {
  throw new Error('Root element #root not found')
}

createRoot(rootElement).render(
  <StrictMode>
    <RootErrorBoundary>
      <App />
    </RootErrorBoundary>
  </StrictMode>,
)
