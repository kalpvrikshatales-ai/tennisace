'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import SparringShell from '../../SparringShell'
import { authFetch, handleAuthFailure } from '@/lib/session'

const BACKEND = process.env.NEXT_PUBLIC_API_URL || 'https://tennisace.onrender.com'

type Msg = { id: string; body: string; created_at: string; mine: boolean }
type Other = { id?: string | null; name?: string | null; photo_url?: string | null }

export default function ChatPage() {
  const { requestId } = useParams<{ requestId: string }>()
  const [other, setOther] = useState<Other>({})
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [text, setText] = useState('')
  const [err, setErr] = useState('')
  const [ready, setReady] = useState(false)
  const [sending, setSending] = useState(false)
  const last = useRef('')
  const bottom = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    const q = last.current ? `?after=${encodeURIComponent(last.current)}` : ''
    const r = await authFetch(`${BACKEND}/chat/${requestId}${q}`)
    if (handleAuthFailure(r.status)) return
    if (!r.ok) { setErr((await r.json().catch(() => null))?.detail || 'Could not load this chat'); setReady(true); return }
    const d = await r.json()
    setOther(d.other || {})
    if (d.messages?.length) {
      last.current = d.messages[d.messages.length - 1].created_at
      setMsgs(prev => {
        const seen = new Set(prev.map(m => m.id))
        return [...prev, ...d.messages.filter((m: Msg) => !seen.has(m.id))]
      })
    }
    setReady(true)
  }, [requestId])

  useEffect(() => {
    load()
    const t = setInterval(() => { if (!document.hidden) load() }, 4000)
    return () => clearInterval(t)
  }, [load])

  useEffect(() => { bottom.current?.scrollIntoView({ behavior: 'smooth' }) }, [msgs.length])

  async function send() {
    const body = text.trim()
    if (!body || sending) return
    setSending(true); setErr('')
    const r = await authFetch(`${BACKEND}/chat/${requestId}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body }),
    })
    if (handleAuthFailure(r.status)) return
    if (r.ok) {
      const m = await r.json()
      last.current = m.created_at
      setMsgs(prev => [...prev, m]); setText('')
    } else setErr((await r.json().catch(() => null))?.detail || 'Could not send')
    setSending(false)
  }

  const name = other.name || 'Your partner'
  return (
    <SparringShell>
      <div style={{ display: 'flex', flexDirection: 'column', height: '100dvh', maxWidth: 640, margin: '0 auto' }}>
        <header style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', borderBottom: '1px solid var(--sr-border)', background: 'var(--sr-card)' }}>
          <Link href="/sparring/my-requests" aria-label="Back" style={{ color: 'var(--sr-text)', fontSize: 22, textDecoration: 'none', padding: '4px 8px 4px 0' }}>←</Link>
          <div style={{ width: 36, height: 36, borderRadius: '50%', overflow: 'hidden', background: 'var(--sr-accent)', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, color: 'var(--sr-on-acc)' }}>
            {other.photo_url ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={other.photo_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : name[0]?.toUpperCase()}
          </div>
          {other.id
            ? <Link href={`/sparring/${other.id}`} style={{ color: 'var(--sr-text)', fontWeight: 800, fontSize: 16, textDecoration: 'none' }}>{name}</Link>
            : <span style={{ color: 'var(--sr-text)', fontWeight: 800, fontSize: 16 }}>{name}</span>}
        </header>

        <div style={{ flex: 1, overflowY: 'auto', padding: '16px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          {ready && !msgs.length && !err && (
            <p style={{ color: 'var(--sr-muted)', textAlign: 'center', fontSize: 14, margin: '40px 12px' }}>
              You&apos;re connected! Say hi and agree on a court and time. 🎾
            </p>
          )}
          {msgs.map(m => (
            <div key={m.id} style={{ alignSelf: m.mine ? 'flex-end' : 'flex-start', maxWidth: '78%', padding: '9px 13px', borderRadius: 16,
              borderBottomRightRadius: m.mine ? 4 : 16, borderBottomLeftRadius: m.mine ? 16 : 4,
              background: m.mine ? 'var(--sr-accent)' : 'var(--sr-card)', color: m.mine ? 'var(--sr-on-acc)' : 'var(--sr-text)',
              border: m.mine ? 'none' : '1px solid var(--sr-border)', fontSize: 15, lineHeight: 1.4, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
              {m.body}
            </div>
          ))}
          <div ref={bottom} />
        </div>

        {err && <p style={{ color: '#ef4444', fontSize: 13, margin: '0 16px 6px' }}>{err}</p>}
        <form onSubmit={e => { e.preventDefault(); send() }}
          style={{ display: 'flex', gap: 8, padding: '10px 12px calc(10px + env(safe-area-inset-bottom, 0px))', borderTop: '1px solid var(--sr-border)', background: 'var(--sr-card)' }}>
          <input value={text} onChange={e => setText(e.target.value)} maxLength={1000} placeholder="Message…" aria-label="Message"
            style={{ flex: 1, minHeight: 44, borderRadius: 22, border: '1px solid var(--sr-border)', padding: '0 16px', fontSize: 16, background: 'var(--sr-bg)', color: 'var(--sr-text)', outline: 'none' }} />
          <button type="submit" disabled={!text.trim() || sending}
            style={{ minWidth: 64, minHeight: 44, borderRadius: 22, border: 'none', fontWeight: 800, background: 'var(--sr-accent)', color: 'var(--sr-on-acc)', opacity: !text.trim() || sending ? 0.5 : 1, cursor: 'pointer' }}>
            Send
          </button>
        </form>
      </div>
    </SparringShell>
  )
}
