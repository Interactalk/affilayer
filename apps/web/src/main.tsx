import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { AuthProvider } from './lib/auth'
import { initAnalytics } from './lib/analytics'
import { reloadOnceForStaleChunk } from './components/error-boundary'

// A deploy replaces the hashed /assets files; a tab opened before it then
// fails to preload a route chunk. Vite fires vite:preloadError for that —
// reload once to pick up the new build (audit FM8).
window.addEventListener('vite:preloadError', (event) => {
  if (reloadOnceForStaleChunk()) event.preventDefault()
})

// PostHog (27 Nov 2026): free tier only, key from VITE_POSTHOG_KEY.
// No key configured yet → initAnalytics() is a no-op and no PostHog
// code loads and no PostHog request is made.
initAnalytics()

// Cloudflare Web Analytics (Q8, 10 Nov 2026): the beacon loads only when a
// site token is configured at build time (VITE_CF_WEB_ANALYTICS_TOKEN).
// The token is public — it ships in page HTML — and is set in the Pages
// environment variables once the Web Analytics site exists in the
// Cloudflare dashboard (the OAuth token has no RUM scope, so the site
// cannot be created via API). No token, no beacon, no third-party request.
const analyticsToken = import.meta.env.VITE_CF_WEB_ANALYTICS_TOKEN as string | undefined
if (analyticsToken && typeof document !== 'undefined') {
  const beacon = document.createElement('script')
  beacon.defer = true
  beacon.src = 'https://static.cloudflareinsights.com/beacon.min.js'
  beacon.setAttribute('data-cf-beacon', JSON.stringify({ token: analyticsToken }))
  document.head.appendChild(beacon)
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </StrictMode>,
)
