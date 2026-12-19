'use client'

import { useState } from 'react'

const BACKEND = process.env.NEXT_PUBLIC_API_URL || 'https://tennisace.onrender.com'

export default function WaitlistForm() {
  const [email, setEmail] = useState('')
  const [city, setCity] = useState('')
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setState('busy')
    try {
      const r = await fetch(`${BACKEND}/chat/waitlist/join`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, city }),
      })
      setState(r.ok ? 'done' : 'error')
    } catch { setState('error') }
  }

  if (state === 'done') {
    return <p style={{ color: 'var(--accent)', fontWeight: 800, fontSize: 15 }}>You&apos;re on the list! We&apos;ll email you when we reach {city || 'your city'}. 🎾</p>
  }
  const field: React.CSSProperties = { width: '100%', boxSizing: 'border-box', minHeight: 46, borderRadius: 10, border: '1px solid var(--border)', padding: '0 14px', fontSize: 16, background: 'var(--surface)', color: 'var(--text)', outline: 'none' }
  return (
    <form onSubmit={submit} style={{ display: 'grid', gap: 10, maxWidth: 380, margin: '0 auto' }}>
      <input required value={city} onChange={e => setCity(e.target.value)} placeholder="Your city" aria-label="Your city" maxLength={80} style={field} />
      <input required type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" aria-label="Email" style={field} />
      <button type="submit" disabled={state === 'busy'}
        style={{ minHeight: 46, borderRadius: 10, border: 'none', fontWeight: 900, fontSize: 15, background: 'var(--accent)', color: '#000', cursor: 'pointer', opacity: state === 'busy' ? 0.6 : 1 }}>
        {state === 'busy' ? 'Adding…' : 'Notify me when you arrive'}
      </button>
      {state === 'error' && <p style={{ color: '#ef4444', fontSize: 13, margin: 0 }}>Something went wrong. Please try again.</p>}
    </form>
  )
}
