// New-System Phase 1 — Live support presence (29 Nov 2026).
//
// 1.1 Presence indicator: reads the admin-controlled flag in
//     support_settings (migration 034) live. Default offline. No hours
//     are shown — none exist on record — and no response time is
//     promised (1.4: nothing is measured yet).
// 1.2 In-app chat: instant auto-answers from the SAME FAQ_GROUPS
//     source as the FAQ page (never a second copy). A question with no
//     FAQ answer says so and offers to open a ticket — never invents
//     an answer. No fake "typing", no fake green dot.
// 1.5 Offline path: when nobody is on, the widget shows the offline
//     state and a leave-a-message form that creates a ticket.
// 1.3 (Telegram bridge) is NOT in this widget: no AffiLayer support
//     bot exists yet. Admin replies arrive in the ticket thread here.
import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { FAQ_GROUPS } from '../lib/faq-data'
import { createTicket, getSupportAvailability, getSupportMessages, getTickets, sendSupportMessage } from '../lib/data'
import type { SupportMessage } from '../lib/data'

const btnCls = 'rounded-lg bg-gradient-to-r from-amber-600 via-amber-500 to-amber-400 px-4 py-2.5 text-sm font-semibold text-[#0B1220]'

/** The top 10 questions from the in-app FAQ, in FAQ order — the same
 *  source the FAQ page renders, so the answers can never drift. */
export const TOP_FAQS: { q: string; a: string }[] = FAQ_GROUPS.flatMap((g) => g.items).slice(0, 10)

const STOP = new Set(['a', 'an', 'the', 'is', 'are', 'was', 'were', 'do', 'does', 'did', 'how', 'what', 'when', 'where', 'why', 'who', 'can', 'i', 'my', 'me', 'to', 'of', 'on', 'in', 'for', 'and', 'or', 'it', 'its', 'you', 'your', 'we', 'us', 'our', 'get', 'gets', 'am', 'be', 'with', 'from', 'by', 'at', 'as', 'if', 'so', 'no', 'not', 'there', 'this', 'that', 'have', 'has', 'an', 'any'])

function tokens(text: string): string[] {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((t) => t.length > 2 && !STOP.has(t))
}

/** Match a free-text question against the FAQ. Returns the FAQ item
 *  only on a real word overlap with its question — a weak match is
 *  NO match, and the caller must say so instead of inventing. */
export function findFaqAnswer(text: string): { q: string; a: string } | null {
  const words = new Set(tokens(text))
  if (words.size === 0) return null
  let best: { q: string; a: string } | null = null
  let bestScore = 0
  for (const item of FAQ_GROUPS.flatMap((g) => g.items)) {
    const qWords = new Set(tokens(item.q))
    const shared = [...words].filter((w) => qWords.has(w)).length
    const aShared = [...words].filter((w) => tokens(item.a).includes(w)).length
    const score = shared * 2 + aShared
    if (shared >= 1 && score > bestScore) { best = item; bestScore = score }
  }
  return bestScore >= 2 ? best : null
}

/** Live availability, refreshed every 60s and on window focus. A failed
 *  or hung read settles to offline (false) — never stuck on "Checking…":
 *  a read error resolves false at once, and a read still unanswered
 *  after 10s resolves false too. Offline is the honest fallback: the
 *  page then shows "leave a message", never a fake green dot. */
export function useSupportAvailability(): boolean | null {
  const [available, setAvailable] = useState<boolean | null>(null)
  useEffect(() => {
    let alive = true
    const load = () => { getSupportAvailability().then((v) => { if (alive) setAvailable(v) }).catch(() => { if (alive) setAvailable(false) }) }
    load()
    const settleTimer = setTimeout(() => { if (alive) setAvailable((prev) => (prev === null ? false : prev)) }, 10000)
    const t = setInterval(load, 60000)
    window.addEventListener('focus', load)
    return () => { alive = false; clearTimeout(settleTimer); clearInterval(t); window.removeEventListener('focus', load) }
  }, [])
  return available
}

/** 1.1 + 1.5 — the presence line. Real state only: the admin flag,
 *  read live. No hours claim, no response-time promise. */
export function SupportPresence() {
  const available = useSupportAvailability()
  if (available === null) return <p className="text-sm text-slate-500">Checking if support is online…</p>
  if (available) {
    return (
      <div className="flex items-start gap-3">
        <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-green-600" aria-label="Support online" />
        <div>
          <p className="text-sm font-semibold text-slate-900">Support is online</p>
          <p className="text-sm text-slate-600">Ask us anything in the chat — the most common questions are answered instantly, and a person replies to the rest.</p>
        </div>
      </div>
    )
  }
  return (
    <div className="flex items-start gap-3">
      <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-slate-400" aria-label="Support offline" />
      <div>
        <p className="text-sm font-semibold text-slate-900">Support is offline right now</p>
        <p className="text-sm text-slate-600">Leave a message and a person will reply — by email and in your tickets. The most common questions are still answered instantly below.</p>
        <Link to="/app/affiliate/tickets" className="mt-1 inline-block text-sm font-semibold text-amber-700">Leave a message →</Link>
      </div>
    </div>
  )
}

type ChatEntry = { from: 'me' | 'auto' | 'admin'; text: string; ticketAction?: string }

/** 1.2 + 1.5 — floating in-app chat. FAQ answers are instant and
 *  verbatim from FAQ_GROUPS. Anything else goes to a real ticket. */
export function SupportChat() {
  const available = useSupportAvailability()
  const [open, setOpen] = useState(false)
  const [entries, setEntries] = useState<ChatEntry[]>([])
  const [input, setInput] = useState('')
  const [subject, setSubject] = useState('')
  const [ticketId, setTicketId] = useState<string | null>(null)
  const [thread, setThread] = useState<SupportMessage[]>([])
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [pendingQuestion, setPendingQuestion] = useState('')
  const bottomRef = useRef<HTMLDivElement>(null)

  // Resume the open human thread, if one exists.
  useEffect(() => {
    getTickets().then((ts) => {
      const t = ts.find((x) => x.status === 'open' || x.status === 'in_progress')
      if (t) setTicketId(t.id)
    }).catch(() => undefined)
  }, [])

  // Design-gap #7: the sidebar support card opens this chat — the
  // floating widget is the chat, so the card dispatches this event
  // instead of linking to a second chat page.
  useEffect(() => {
    const openChat = () => setOpen(true)
    window.addEventListener('affilayer:open-chat', openChat)
    return () => window.removeEventListener('affilayer:open-chat', openChat)
  }, [])

  useEffect(() => {
    if (!ticketId || !open) return
    let alive = true
    const load = () => { getSupportMessages(ticketId).then((ms) => { if (alive) setThread(ms) }).catch(() => undefined) }
    load()
    const t = setInterval(load, 30000)
    return () => { alive = false; clearInterval(t) }
  }, [ticketId, open])

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [entries, thread])

  const askFaq = (q: string, a: string) => {
    setEntries((e) => [...e, { from: 'me', text: q }, { from: 'auto', text: a }])
    setPendingQuestion('')
  }

  const sendChat = (e: FormEvent) => {
    e.preventDefault()
    const text = input.trim()
    if (!text) return
    setInput('')
    const hit = findFaqAnswer(text)
    if (hit) { askFaq(text, hit.a); return }
    setEntries((en) => [...en, { from: 'me', text }])
    setEntries((en) => [...en, { from: 'auto', text: 'I don’t have an answer to that in our FAQ — I won’t guess. Send it to the team and a person will answer.', ticketAction: text }])
    setPendingQuestion(text)
  }

  const sendToTeam = async (question: string) => {
    setError('')
    const r = await createTicket(question.slice(0, 80) || 'Support question', question)
    if (r.error || !r.id) { setError(r.error ?? 'Could not send — try the Tickets page.'); return }
    await sendSupportMessage(r.id, question, 'affiliate')
    setTicketId(r.id)
    setPendingQuestion('')
    setEntries((en) => [...en, { from: 'auto', text: 'Sent to the team — your reply will show here and by email.' }])
    setNotice('Message sent.')
  }

  const leaveMessage = async (e: FormEvent) => {
    e.preventDefault()
    const msg = input.trim()
    if (!msg) return
    setError('')
    const r = await createTicket(subject.trim() || msg.slice(0, 80), msg)
    if (r.error || !r.id) { setError(r.error ?? 'Could not send — try the Tickets page.'); return }
    await sendSupportMessage(r.id, msg, 'affiliate')
    setTicketId(r.id)
    setSubject('')
    setInput('')
    setNotice('Message sent — the team will reply by email and in your tickets.')
  }

  return (
    <div className="fixed bottom-4 right-4 z-50">
      {open ? (
        <div className="flex h-[480px] w-[calc(100vw-2rem)] max-w-sm flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-center justify-between bg-[#1e1b4b] px-4 py-3 text-white">
            <div>
              <p className="text-sm font-bold">Support</p>
              <p className="flex items-center gap-1.5 text-xs text-slate-300">
                <span className={`h-2 w-2 rounded-full ${available ? 'bg-green-400' : 'bg-slate-400'}`} />
                {available === null ? 'Checking…' : available ? 'Online' : 'Offline — leave a message'}
              </p>
            </div>
            <button onClick={() => setOpen(false)} className="rounded-lg px-2 py-1 text-sm font-semibold text-white hover:bg-white/10" aria-label="Close chat">✕</button>
          </div>
          <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
            {entries.length === 0 && thread.length === 0 && (
              <div>
                <p className="text-sm text-slate-600">Ask a question — the most common ones are answered instantly from our FAQ.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {TOP_FAQS.map((f) => (
                    <button key={f.q} onClick={() => askFaq(f.q, f.a)} className="rounded-full border border-slate-300 px-3 py-1.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50">{f.q}</button>
                  ))}
                </div>
              </div>
            )}
            {thread.length > 0 && (
              <div className="space-y-2 border-b border-slate-100 pb-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Your conversation with the team</p>
                {thread.map((m) => (
                  <p key={m.id} className={`rounded-lg px-3 py-2 text-sm ${m.sender === 'admin' ? 'bg-amber-50 text-slate-800' : 'bg-slate-100 text-slate-800'}`}>
                    <span className="font-semibold">{m.sender === 'admin' ? 'Team: ' : 'You: '}</span>{m.body}
                  </p>
                ))}
              </div>
            )}
            {entries.map((en, i) => (
              <div key={i} className={`rounded-lg px-3 py-2 text-sm ${en.from === 'me' ? 'ml-6 bg-amber-50 text-slate-800' : 'mr-6 bg-slate-100 text-slate-800'}`}>
                <p>{en.text}</p>
                {en.ticketAction && pendingQuestion === en.ticketAction && (
                  <button onClick={() => sendToTeam(en.ticketAction as string)} className="mt-2 rounded-lg bg-gradient-to-r from-amber-600 via-amber-500 to-amber-400 px-3 py-1.5 text-xs font-semibold text-[#0B1220]">Send to the team →</button>
                )}
              </div>
            ))}
            <div ref={bottomRef} />
          </div>
          {notice && <p className="border-t border-slate-100 bg-green-50 px-4 py-2 text-xs text-green-800">{notice}</p>}
          {error && <p className="border-t border-slate-100 bg-red-50 px-4 py-2 text-xs text-red-700">{error}</p>}
          {available === false ? (
            <form onSubmit={leaveMessage} className="space-y-2 border-t border-slate-200 px-4 py-3">
              <input className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900" placeholder="Subject" aria-label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
              <div className="flex gap-2">
                <input className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900" placeholder="Leave a message for the team…" aria-label="Message" required value={input} onChange={(e) => setInput(e.target.value)} />
                <button className={btnCls}>Send</button>
              </div>
              <p className="text-xs text-slate-500">This creates a ticket — the team replies by email and in your tickets.</p>
            </form>
          ) : (
            <form onSubmit={sendChat} className="flex gap-2 border-t border-slate-200 px-4 py-3">
              <input className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900" placeholder="Ask a question…" aria-label="Ask a question" value={input} onChange={(e) => setInput(e.target.value)} />
              <button className={btnCls}>Send</button>
            </form>
          )}
        </div>
      ) : (
        <button onClick={() => setOpen(true)} className="flex items-center gap-2 rounded-full bg-[#1e1b4b] px-4 py-3 text-sm font-bold text-white shadow-lg hover:bg-[#312e81]" aria-label="Open support chat">
          <span className={`h-2.5 w-2.5 rounded-full ${available ? 'bg-green-400' : 'bg-slate-400'}`} />
          Support {available ? '· online' : '· offline'}
        </button>
      )}
    </div>
  )
}
