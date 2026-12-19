'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { authFetch, handleAuthFailure } from '@/lib/session'
import SparringShell from '@/app/sparring/SparringShell'
import { FORMAT_INFO } from '@/components/competition-ui'

const BACKEND = process.env.NEXT_PUBLIC_API_URL || 'https://tennisace.onrender.com'
const SURFACES = ['', 'Hard', 'Clay', 'Grass', 'Indoor', 'Carpet']

export default function NewCompetition() {
  const router = useRouter()
  const [me, setMe] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  const [name, setName] = useState('')
  const [format, setFormat] = useState<'ladder' | 'league' | 'knockout'>('knockout')
  const [description, setDescription] = useState('')
  const [city, setCity] = useState('')
  const [surface, setSurface] = useState('')
  const [maxPlayers, setMaxPlayers] = useState('16')
  const [startsOn, setStartsOn] = useState('')
  const [plays, setPlays] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let id: string | null = null
    try { id = localStorage.getItem('sparring_profile_id') } catch {}
    setMe(id); setReady(true)
    if (id) fetch(`${BACKEND}/sparring/profiles/${id}`).then(r => (r.ok ? r.json() : null)).then(p => { if (p?.city) setCity(p.city) }).catch(() => {})
  }, [])
  useEffect(() => { setMaxPlayers(format === 'ladder' ? '64' : format === 'league' ? '8' : '16') }, [format])

  async function submit() {
    setError('')
    if (name.trim().length < 3) { setError('Give it a name (at least 3 characters)'); return }
    setBusy(true)
    try {
      const r = await authFetch(`${BACKEND}/competitions`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ organizer_id: me, name: name.trim(), format, description: description.trim() || undefined, city: city.trim() || undefined,
          surface: surface.toLowerCase() || undefined, max_players: Number(maxPlayers), starts_on: startsOn || undefined, organizer_plays: plays }),
      })
      if (handleAuthFailure(r.status)) return
      const d = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(typeof d.detail === 'string' ? d.detail : 'Could not create the competition')
      router.push(`/competitions/${d.id}`)
    } catch (e: any) { setError(e.message) } finally { setBusy(false) }
  }

  const inp: React.CSSProperties = { width: '100%', background: 'var(--sr-input)', border: '1px solid var(--sr-border)', borderRadius: 8, color: 'var(--sr-text)', fontSize: 14, padding: '11px 13px', outline: 'none', boxSizing: 'border-box', fontFamily: 'inherit' }
  const lbl: React.CSSProperties = { color: 'var(--sr-muted)', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.6, display: 'block', margin: '0 0 6px' }

  return (
    <SparringShell>
      <main style={{ maxWidth: 560, margin: '0 auto', padding: '24px 18px 120px', minHeight: '100vh' }}>
        <Link href="/competitions" style={{ color: 'var(--sr-muted)', fontSize: 13, textDecoration: 'none' }}>← Competitions</Link>
        <h1 style={{ color: 'var(--sr-text)', fontSize: 26, fontWeight: 900, letterSpacing: -0.6, margin: '14px 0 18px' }}>Create a competition</h1>

        {ready && !me ? (
          <div style={{ background: 'var(--sr-card)', border: '1px solid var(--sr-border)', borderRadius: 14, padding: 20 }}>
            <p style={{ color: 'var(--sr-text)', fontWeight: 800, margin: '0 0 6px' }}>Sign in first</p>
            <p style={{ color: 'var(--sr-muted)', fontSize: 14, margin: '0 0 14px' }}>You need a TennisAce profile to run a competition.</p>
            <Link href="/sparring/login?redirect=/competitions/new" style={{ display: 'block', textAlign: 'center', background: 'var(--accent)', color: '#000', fontWeight: 900, borderRadius: 10, padding: 13, textDecoration: 'none' }}>Sign in</Link>
          </div>
        ) : (
          <>
            <label style={lbl}>Type</label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 18 }}>
              {(Object.keys(FORMAT_INFO) as ('ladder' | 'league' | 'knockout')[]).map(k => (
                <button key={k} onClick={() => setFormat(k)} style={{ textAlign: 'left', background: format === k ? 'color-mix(in srgb, var(--accent) 12%, var(--sr-card))' : 'var(--sr-card)', border: `1px solid ${format === k ? 'var(--accent)' : 'var(--sr-border)'}`, borderRadius: 12, padding: '12px 14px', cursor: 'pointer' }}>
                  <span style={{ color: 'var(--sr-text)', fontWeight: 800, fontSize: 15 }}>{FORMAT_INFO[k].icon} {FORMAT_INFO[k].label}</span>
                  <span style={{ display: 'block', color: 'var(--sr-muted)', fontSize: 13, lineHeight: 1.45, marginTop: 3 }}>{FORMAT_INFO[k].blurb}</span>
                </button>
              ))}
            </div>

            <div style={{ marginBottom: 14 }}><label style={lbl}>Name</label><input value={name} onChange={e => setName(e.target.value)} maxLength={80} placeholder="e.g. Koramangala Sunday Ladder" style={inp} /></div>
            <div style={{ marginBottom: 14 }}><label style={lbl}>About (optional)</label><textarea value={description} onChange={e => setDescription(e.target.value)} maxLength={500} rows={3} placeholder="Who can join, where you play, any rules" style={{ ...inp, resize: 'vertical' }} /></div>
            <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
              <div style={{ flex: 1 }}><label style={lbl}>City</label><input value={city} onChange={e => setCity(e.target.value)} style={inp} /></div>
              <div style={{ flex: 1 }}><label style={lbl}>Surface</label><select value={surface} onChange={e => setSurface(e.target.value)} style={inp}>{SURFACES.map(s => <option key={s} value={s}>{s || 'Any'}</option>)}</select></div>
            </div>
            <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
              <div style={{ flex: 1 }}><label style={lbl}>Max players</label><input type="number" inputMode="numeric" min={2} max={64} value={maxPlayers} onChange={e => setMaxPlayers(e.target.value)} style={inp} /></div>
              <div style={{ flex: 1 }}><label style={lbl}>Start date (optional)</label><input type="date" value={startsOn} onChange={e => setStartsOn(e.target.value)} style={inp} /></div>
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--sr-text)', fontSize: 14, margin: '0 0 18px', cursor: 'pointer' }}>
              <input type="checkbox" checked={plays} onChange={e => setPlays(e.target.checked)} style={{ width: 18, height: 18 }} /> I'm playing too
            </label>

            {error && <p style={{ color: '#f87171', fontSize: 13, margin: '0 0 12px' }}>{error}</p>}
            <button onClick={submit} disabled={busy || !me} style={{ width: '100%', background: 'var(--accent)', border: 'none', borderRadius: 12, color: '#000', fontWeight: 900, fontSize: 16, padding: 15, cursor: busy ? 'not-allowed' : 'pointer', minHeight: 50, opacity: busy ? 0.6 : 1 }}>
              {busy ? 'Creating…' : 'Create competition'}
            </button>
            <p style={{ color: 'var(--sr-muted)', fontSize: 12, textAlign: 'center', margin: '10px 0 0' }}>Players join with one tap. You start it when everyone is in.</p>
          </>
        )}
      </main>
    </SparringShell>
  )
}
