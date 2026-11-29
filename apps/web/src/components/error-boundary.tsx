import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'
import { useLocation } from 'react-router-dom'

/** Audit FM8 (29 Nov 2026): there was no error boundary, so one render
 *  error — or a lazy route chunk that 404s because a deploy replaced the
 *  hashed files — blanked the whole app. This boundary catches both:
 *  a stale chunk reloads the page once (new HTML, new hashes); anything
 *  else shows a short message with a Reload button instead of a white
 *  screen. It resets when the route changes. */

const RELOAD_KEY = 'affilayer-chunk-reload'

export function isChunkLoadError(err: unknown): boolean {
  const e = err as { name?: string; message?: string } | null
  const msg = `${e?.name ?? ''} ${e?.message ?? ''}`
  return /ChunkLoadError|Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS/i.test(msg)
}

/** Reload once per page for a stale chunk; a second failure within a
 *  minute shows the message instead of looping. */
export function reloadOnceForStaleChunk(): boolean {
  try {
    const key = `${RELOAD_KEY}:${window.location.pathname}`
    const last = Number(sessionStorage.getItem(key) ?? 0)
    // Reloaded for this page in the last minute and still failing: stop.
    if (last && Date.now() - last < 60_000) return false
    sessionStorage.setItem(key, String(Date.now()))
  } catch {
    return false
  }
  window.location.reload()
  return true
}

interface State { error: Error | null }

class Boundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (isChunkLoadError(error) && reloadOnceForStaleChunk()) return
    console.error('AffiLayer render error', error, info.componentStack)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    const stale = isChunkLoadError(error)
    return (
      <div role="alert" className="flex min-h-[60vh] items-center justify-center bg-[#070D1A] px-4 py-16 text-center text-slate-200">
        <div className="max-w-md">
          <img src="/logo-mark.svg" alt="" width={40} height={40} className="mx-auto h-10 w-10" />
          <h1 className="mt-4 text-xl font-bold text-white">{stale ? 'AffiLayer was just updated' : 'Something went wrong on this page'}</h1>
          <p className="mt-2 text-sm text-slate-400">
            {stale
              ? 'A newer version of the site is live. Reload to continue — nothing you saved is lost.'
              : 'Reload the page to try again. If it keeps happening, email support@affilayer.com and tell us which page you were on.'}
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <button type="button" className="pill-btn" onClick={() => window.location.reload()}>Reload</button>
            <a href="/" className="pill-btn-outline">Home</a>
          </div>
        </div>
      </div>
    )
  }
}

/** Route-level boundary: keyed by pathname so navigating away clears it. */
export function RouteErrorBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  return <Boundary key={pathname}>{children}</Boundary>
}
