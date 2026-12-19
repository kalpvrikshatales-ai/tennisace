'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { authFetch, handleAuthFailure } from '@/lib/session'

const BACKEND = process.env.NEXT_PUBLIC_API_URL || 'https://tennisace.onrender.com'

export default function ClaimMatch({ params }: { params: { token: string } }) {
  const token = params.token
  const [m, setM] = useState<any>(null)
  const [err, setErr] = useState('')
  const [ownId, setOwnId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [outcome, setOutcome] = useState<'confirmed' | 'disputed' | null>(null)

  useEffect(() => {
    try { setOwnId(localStorage.getItem('sparring_profile_id')) } catch {}
    fetch(`${BACKEND}/match-history/claim/${token}`)
      .then(async r => { if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail || 'Link not valid'); return r.json() })
      .then(setM).catch(e => setErr(e.message))
  }, [token])

  function remember() { try { localStorage.setItem('pending_match_token', token) } catch {} }

  async function respond(action: 'confirm' | 'dispute') {
    if (!ownId) return
    setBusy(true); setErr('')
    try {
      const r = await authFetch(`${BACKEND}/match-history/claim/${token}/respond`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, profile_id: ownId }),
      })
      if (handleAuthFailure(r.status)) return
      const d = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(typeof d.detail === 'string' ? d.detail : 'Something went wrong')
      try { localStorage.removeItem('pending_match_token') } catch {}
      setOutcome(d.status)
    } catch (e: any) { setErr(e.message) } finally { setBusy(false) }
  }

  const wrap: React.CSSProperties = { maxWidth: 480, margin: '0 auto', padding: '28px 20px 120px', minHeight: '100vh' }
  if (err && !m) return <main style={wrap}><h1 style={{ color: 'var(--text)', fontSize: 22 }}>Match link</h1><p style={{ color: 'var(--text-2)' }}>{err}</p><Link href="/" style={{ color: 'var(--accent)' }}>Go to TennisAce →</Link></main>
  if (!m) return <main style={wrap}><p style={{ color: 'var(--text-2)' }}>Loading…</p></main>

  const team1: any[] = m.team1?.length ? m.team1 : [m.player1]
  const team2: any[] = m.team2?.length ? m.team2 : [m.player2]
  const doubles = m.format === 'doubles'
  const names = (t: any[]) => t.map(x => x.name).join(' & ')
  const iAmP1 = !!ownId && team1.some(x => x.id === ownId)
  const onTeam2 = !!ownId && team2.some(x => x.id === ownId)
  const wrongPerson = !!m.player2_profile_id && !!ownId && !iAmP1 && !onTeam2
  const p1Won = m.winner_side === 'p1'

  return (
    <main style={wrap}>
      <p style={{ color: 'var(--accent)', fontSize: 11, fontWeight: 900, letterSpacing: 1.5, textTransform: 'uppercase', margin: '0 0 8px' }}>Confirm a match</p>
      <h1 style={{ color: 'var(--text)', fontSize: 26, fontWeight: 900, letterSpacing: -0.6, margin: '0 0 18px' }}>{names(team1)} {doubles ? 'say' : 'says'} you played</h1>

      <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 16, padding: 20, textAlign: 'center' }}>
        <div style={{ display: 'flex', justifyContent: 'space-around', alignItems: 'center', gap: 8 }}>
          {[team1, team2].map((team, i) => (
            <div key={i} style={{ flex: 1 }}>
              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 8 }}>
                {team.map((p, j) => (
                  <div key={j} style={{ width: doubles ? 50 : 64, height: doubles ? 50 : 64, borderRadius: '50%', marginLeft: j ? -10 : 0, border: '2px solid var(--surface)', background: p.photo_url ? `url(${p.photo_url}) center/cover` : 'var(--accent)', color: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: doubles ? 19 : 24 }}>
                    {!p.photo_url && (p.name ?? '?')[0]}
                  </div>
                ))}
              </div>
              <p style={{ color: 'var(--text)', fontWeight: 800, fontSize: 14, margin: 0 }}>{names(team)}{(i === 0 ? p1Won : !p1Won) ? ' 🏆' : ''}</p>
            </div>
          ))}
        </div>
        <p style={{ color: 'var(--text)', fontSize: 30, fontWeight: 900, letterSpacing: 1, margin: '16px 0 4px' }}>{m.score}</p>
        <p style={{ color: 'var(--text-2)', fontSize: 12, margin: 0 }}>{doubles ? 'First team' : `${team1[0].name}`}'s games first · {m.played_at}{m.surface ? ` · ${m.surface}` : ''}{doubles ? ' · Doubles' : ''}{m.competition_id ? ' · 🏆 Competition' : ''}</p>
      </div>

      {outcome ? (
        <p style={{ marginTop: 20, color: outcome === 'confirmed' ? 'var(--accent)' : '#f87171', fontWeight: 800, fontSize: 16 }}>
          {outcome === 'confirmed' ? '✅ Confirmed. It now counts toward both ratings.' : 'Marked as not right. It won’t count.'}
          <br /><Link href={`/sparring/${ownId}`} style={{ color: 'var(--accent)', fontSize: 14 }}>Open my profile →</Link>
        </p>
      ) : m.status !== 'pending' ? (
        <p style={{ marginTop: 20, color: 'var(--text-2)' }}>This match has already been {m.status}.</p>
      ) : iAmP1 ? (
        <p style={{ marginTop: 20, color: 'var(--text-2)' }}>This is your own match. Send this link to your opponent so they can confirm it.</p>
      ) : wrongPerson ? (
        <p style={{ marginTop: 20, color: 'var(--text-2)' }}>This match was logged against a different player.</p>
      ) : ownId ? (
        <>
          <p style={{ color: 'var(--text-2)', fontSize: 14, margin: '18px 0 12px' }}>Is this score right?</p>
          {err && <p style={{ color: '#f87171', fontSize: 13 }}>{err}</p>}
          <button onClick={() => respond('confirm')} disabled={busy} style={{ width: '100%', background: 'var(--accent)', border: 'none', borderRadius: 12, color: '#000', fontWeight: 900, fontSize: 16, padding: 15, cursor: 'pointer', marginBottom: 10 }}>Yes, confirm</button>
          <button onClick={() => respond('dispute')} disabled={busy} style={{ width: '100%', background: 'none', border: '1px solid var(--border)', borderRadius: 12, color: '#f87171', fontWeight: 700, fontSize: 15, padding: 13, cursor: 'pointer' }}>No, that's not right</button>
        </>
      ) : (
        <div style={{ marginTop: 20 }}>
          <p style={{ color: 'var(--text-2)', fontSize: 14, lineHeight: 1.6 }}>Sign in or create your free profile to confirm this match and get your own rating and scorecards.</p>
          <Link href="/sparring/create" onClick={remember} style={{ display: 'block', textAlign: 'center', background: 'var(--accent)', color: '#000', fontWeight: 900, borderRadius: 12, padding: 15, textDecoration: 'none', marginBottom: 10 }}>Create my profile</Link>
          <Link href="/sparring/login" onClick={remember} style={{ display: 'block', textAlign: 'center', border: '1px solid var(--border)', color: 'var(--text)', fontWeight: 700, borderRadius: 12, padding: 13, textDecoration: 'none' }}>I already have an account</Link>
        </div>
      )}
    </main>
  )
}
