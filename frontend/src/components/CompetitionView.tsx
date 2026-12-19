'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { authFetch, handleAuthFailure } from '@/lib/session'
import SparringShell from '@/app/sparring/SparringShell'
import { LogMatchModal, type MatchPreset } from '@/components/MatchCenter'
import { FORMAT_INFO, STATUS_LABEL } from '@/components/competition-ui'

const BACKEND = process.env.NEXT_PUBLIC_API_URL || 'https://tennisace.onrender.com'
const SITE = 'https://www.tennisace.live'
const card: React.CSSProperties = { background: 'var(--sr-card)', border: '1px solid var(--sr-border)', borderRadius: 12 }
const muted: React.CSSProperties = { color: 'var(--sr-muted)' }

function PlayerLink({ p, bold }: { p: any; bold?: boolean }) {
  if (!p) return <span style={{ ...muted, fontStyle: 'italic' }}>TBD</span>
  return <Link href={`/sparring/${p.id}`} style={{ color: 'var(--sr-text)', fontWeight: bold ? 900 : 700, textDecoration: 'none' }}>{p.name}</Link>
}

export default function CompetitionView({ id }: { id: string }) {
  const [data, setData] = useState<any>(null)
  const [err, setErr] = useState('')
  const [me, setMe] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [tab, setTab] = useState<'table' | 'draw' | 'players'>('table')
  const [preset, setPreset] = useState<MatchPreset | null>(null)

  const load = useCallback(() => {
    fetch(`${BACKEND}/competitions/${id}`)
      .then(async r => { if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail || 'Competition not found'); return r.json() })
      .then(setData).catch(e => setErr(e.message))
  }, [id])
  useEffect(() => { try { setMe(localStorage.getItem('sparring_profile_id')) } catch {}; load() }, [load])

  async function act(path: string, body?: object) {
    setBusy(true); setMsg('')
    try {
      const r = await authFetch(`${BACKEND}/competitions/${id}/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) })
      if (handleAuthFailure(r.status)) return
      const d = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(typeof d.detail === 'string' ? d.detail : 'Something went wrong')
      load()
    } catch (e: any) { setMsg(e.message) } finally { setBusy(false) }
  }

  async function share() {
    const url = `${SITE}/competitions/${id}`
    const text = `Join ${data.competition.name} on TennisAce`
    if (navigator.share) { try { await navigator.share({ title: text, text, url }); return } catch {} }
    try { await navigator.clipboard.writeText(url); setMsg('Link copied') } catch { window.prompt('Copy this link', url) }
  }

  if (err) return <SparringShell><main style={{ maxWidth: 600, margin: '0 auto', padding: 28 }}><p style={muted}>{err}</p><Link href="/competitions" style={{ color: 'var(--accent)' }}>← All competitions</Link></main></SparringShell>
  if (!data) return <SparringShell><main style={{ maxWidth: 600, margin: '0 auto', padding: 28 }}><p style={muted}>Loading…</p></main></SparringShell>

  const c = data.competition
  const fmt = FORMAT_INFO[c.format]
  const players: any[] = data.players
  const standings: any[] = data.standings
  const fixtures: any[] = data.fixtures
  const isMember = !!me && players.some(p => p.id === me)
  const isOrganizer = !!me && c.organizer_id === me
  const running = c.status === 'active'
  const canJoin = !isMember && (c.status === 'open' || (c.format === 'ladder' && running)) && players.length < c.max_players
  const hasDraw = c.format !== 'ladder'
  const rounds = Array.from(new Set(fixtures.map(f => f.round_name)))

  const btn = (primary?: boolean): React.CSSProperties => ({ background: primary ? 'var(--accent)' : 'none', border: primary ? 'none' : '1px solid var(--sr-border)', color: primary ? '#000' : 'var(--sr-text)', borderRadius: 10, fontWeight: 800, fontSize: 14, padding: '12px 16px', cursor: busy ? 'not-allowed' : 'pointer', minHeight: 44 })
  const tabBtn = (on: boolean): React.CSSProperties => ({ flex: 1, background: on ? 'var(--accent)' : 'var(--sr-card)', color: on ? '#000' : 'var(--sr-text)', border: '1px solid ' + (on ? 'var(--accent)' : 'var(--sr-border)'), borderRadius: 8, fontWeight: 800, fontSize: 13, padding: '9px 0', cursor: 'pointer' })

  function logVs(opponent: any, fixture?: any) {
    setPreset({ competitionId: id, competitionName: c.name, fixtureId: fixture?.id, opponent, surface: c.surface || undefined })
  }

  return (
    <SparringShell>
      <main style={{ maxWidth: 680, margin: '0 auto', padding: '22px 18px 120px', minHeight: '100vh' }}>
        <Link href="/competitions" style={{ ...muted, fontSize: 13, textDecoration: 'none' }}>← Competitions</Link>

        <div style={{ ...card, padding: 18, margin: '12px 0 14px', background: 'linear-gradient(135deg, var(--sr-card), color-mix(in srgb, var(--accent) 8%, var(--sr-card)))' }}>
          <p style={{ color: 'var(--accent)', fontSize: 11, fontWeight: 900, letterSpacing: 1.2, textTransform: 'uppercase', margin: '0 0 6px' }}>{fmt?.icon} {fmt?.label} · {STATUS_LABEL[c.status]}</p>
          <h1 style={{ color: 'var(--sr-text)', fontSize: 26, fontWeight: 900, letterSpacing: -0.6, margin: '0 0 6px' }}>{c.name}</h1>
          <p style={{ ...muted, fontSize: 13, margin: 0 }}>
            {[c.city, c.surface ? c.surface[0].toUpperCase() + c.surface.slice(1) : null, `${c.player_count}/${c.max_players} players`, c.organizer ? `by ${c.organizer.name}` : null].filter(Boolean).join(' · ')}
          </p>
          {c.description && <p style={{ color: 'var(--sr-text)', fontSize: 14, lineHeight: 1.5, margin: '10px 0 0' }}>{c.description}</p>}
          {c.status === 'open' && c.starts_on && <p style={{ ...muted, fontSize: 13, margin: '8px 0 0' }}>Planned start: {new Date(c.starts_on).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</p>}
        </div>

        {c.status === 'completed' && (
          <div style={{ ...card, borderColor: 'var(--accent)', padding: 16, textAlign: 'center', marginBottom: 14 }}>
            <p style={{ fontSize: 34, margin: '0 0 4px' }}>🏆</p>
            <p style={{ color: 'var(--sr-text)', fontSize: 18, fontWeight: 900, margin: 0 }}>{c.winner ? <PlayerLink p={c.winner} bold /> : 'Finished'}</p>
            {c.winner && <p style={{ ...muted, fontSize: 13, margin: '2px 0 0' }}>Champion</p>}
          </div>
        )}

        {/* actions */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
          {!me && c.status !== 'cancelled' && c.status !== 'completed' && (
            <Link href={`/sparring/login?redirect=/competitions/${id}`} style={{ ...btn(true), textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>Sign in to join</Link>
          )}
          {me && canJoin && <button disabled={busy} onClick={() => act('join', { profile_id: me })} style={btn(true)}>Join</button>}
          {me && isMember && !isOrganizer && (c.status === 'open' || (c.format === 'ladder' && running)) && <button disabled={busy} onClick={() => act('leave', { profile_id: me })} style={btn()}>Leave</button>}
          {isOrganizer && c.status === 'open' && <button disabled={busy} onClick={() => act('start')} style={btn(true)}>Start ({players.length} {players.length === 1 ? 'player' : 'players'})</button>}
          {isOrganizer && running && c.format === 'ladder' && <button disabled={busy} onClick={() => { if (confirm('Close this ladder? The player on top of the table wins.')) act('finish') }} style={btn()}>Close ladder</button>}
          {isOrganizer && (c.status === 'open' || running) && <button disabled={busy} onClick={() => { if (confirm('Cancel this competition for everyone?')) act('cancel') }} style={{ ...btn(), color: '#f87171' }}>Cancel</button>}
          <button onClick={share} style={btn()}>↗ Share</button>
        </div>
        {msg && <p style={{ color: msg === 'Link copied' ? 'var(--accent)' : '#f87171', fontSize: 13, margin: '0 0 12px' }}>{msg}</p>}
        {c.status === 'open' && <p style={{ ...muted, fontSize: 13, lineHeight: 1.5, margin: '0 0 14px' }}>{fmt?.blurb} {isOrganizer ? 'Press Start when everyone has joined.' : 'The organizer starts it once players have joined.'}</p>}

        {(c.status === 'active' || c.status === 'completed') && (
          <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
            <button onClick={() => setTab('table')} style={tabBtn(tab === 'table')}>{c.format === 'knockout' ? 'Results' : 'Table'}</button>
            {hasDraw && <button onClick={() => setTab('draw')} style={tabBtn(tab === 'draw')}>{c.format === 'knockout' ? 'Draw' : 'Fixtures'}</button>}
            <button onClick={() => setTab('players')} style={tabBtn(tab === 'players')}>Players</button>
          </div>
        )}

        {(c.status === 'open' || tab === 'players') ? (
          <div style={{ ...card, padding: '6px 14px' }}>
            {players.length === 0 && <p style={{ ...muted, padding: 12, margin: 0 }}>Nobody has joined yet.</p>}
            {players.map((p, i) => (
              <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 0', borderBottom: i < players.length - 1 ? '1px solid var(--sr-border)' : 'none' }}>
                <span style={{ width: 22, ...muted, fontWeight: 800, fontSize: 13 }}>{i + 1}</span>
                <PlayerLink p={p} bold />
                {p.id === c.organizer_id && <span style={{ ...muted, fontSize: 11, marginLeft: 'auto' }}>Organizer</span>}
              </div>
            ))}
          </div>
        ) : tab === 'draw' && hasDraw ? (
          <div>
            {rounds.map(rn => (
              <div key={rn} style={{ marginBottom: 16 }}>
                <p style={{ ...muted, fontSize: 11, fontWeight: 800, letterSpacing: 1, textTransform: 'uppercase', margin: '0 0 8px' }}>{rn}</p>
                {fixtures.filter(f => f.round_name === rn).map(f => {
                  const mine = !!me && (f.player1_id === me || f.player2_id === me)
                  const ready = f.status === 'scheduled' && f.player1_id && f.player2_id
                  const opponent = f.player1_id === me ? f.player2 : f.player1
                  return (
                    <div key={f.id} style={{ ...card, padding: '10px 14px', marginBottom: 8, borderColor: mine && ready ? 'var(--accent)' : 'var(--sr-border)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div style={{ flex: 1, minWidth: 0, fontSize: 14 }}>
                          <div style={{ fontWeight: f.winner_id === f.player1_id ? 900 : 600 }}>{f.winner_id && f.winner_id === f.player1_id ? '🏆 ' : ''}<PlayerLink p={f.player1} /></div>
                          <div style={{ fontWeight: f.winner_id === f.player2_id ? 900 : 600, marginTop: 4 }}>{f.winner_id && f.winner_id === f.player2_id ? '🏆 ' : ''}<PlayerLink p={f.player2} /></div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          {f.status === 'bye' && <span style={{ ...muted, fontSize: 12, fontWeight: 700 }}>Bye</span>}
                          {f.status === 'completed' && <span style={{ color: 'var(--sr-text)', fontWeight: 800, fontSize: 13 }}>{f.score}</span>}
                          {ready && f.awaiting_confirmation && <span style={{ ...muted, fontSize: 12 }}>Awaiting confirmation</span>}
                          {ready && !f.awaiting_confirmation && !mine && <span style={{ ...muted, fontSize: 12 }}>To play</span>}
                          {ready && !f.awaiting_confirmation && mine && running && (
                            <button onClick={() => logVs(opponent, f)} style={{ background: 'var(--accent)', border: 'none', borderRadius: 8, color: '#000', fontWeight: 800, fontSize: 13, padding: '9px 12px', cursor: 'pointer' }}>Log result</button>
                          )}
                          {f.status === 'scheduled' && !ready && <span style={{ ...muted, fontSize: 12 }}>Waiting</span>}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        ) : (
          <>
            {standings.length === 0 ? <p style={muted}>No players yet.</p> : (
              <div style={{ ...card, padding: '4px 12px', overflowX: 'auto' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '28px 1fr 34px 34px 34px 44px', gap: 4, padding: '10px 0', ...muted, fontSize: 11, fontWeight: 800, textTransform: 'uppercase' }}>
                  <span>#</span><span>Player</span><span style={{ textAlign: 'center' }}>P</span><span style={{ textAlign: 'center' }}>W</span><span style={{ textAlign: 'center' }}>L</span><span style={{ textAlign: 'center' }}>Pts</span>
                </div>
                {standings.map((s, i) => {
                  const canPlay = c.format === 'ladder' && running && isMember && s.profile_id !== me
                  return (
                    <div key={s.profile_id} style={{ display: 'grid', gridTemplateColumns: '28px 1fr 34px 34px 34px 44px', gap: 4, alignItems: 'center', padding: '10px 0', borderTop: '1px solid var(--sr-border)', fontSize: 14 }}>
                      <span style={{ fontWeight: 900, color: i < 3 && s.played ? 'var(--accent)' : 'var(--sr-muted)' }}>{i + 1}</span>
                      <span style={{ minWidth: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}><PlayerLink p={s.profile} bold={s.profile_id === me} /></span>
                        {canPlay && <button onClick={() => logVs(s.profile)} style={{ background: 'none', border: '1px solid var(--accent)', color: 'var(--accent)', borderRadius: 6, fontWeight: 800, fontSize: 11, padding: '3px 8px', cursor: 'pointer', flexShrink: 0 }}>Play</button>}
                      </span>
                      <span style={{ textAlign: 'center', ...muted }}>{s.played}</span>
                      <span style={{ textAlign: 'center', color: 'var(--accent)', fontWeight: 700 }}>{s.wins}</span>
                      <span style={{ textAlign: 'center', color: '#f87171', fontWeight: 700 }}>{s.losses}</span>
                      <span style={{ textAlign: 'center', color: 'var(--sr-text)', fontWeight: 900 }}>{s.points}</span>
                    </div>
                  )
                })}
              </div>
            )}
            <p style={{ ...muted, fontSize: 12, margin: '8px 2px 16px' }}>3 points for a win. Ties are split by set difference, then game difference.</p>

            {data.recent.length > 0 && (
              <>
                <p style={{ ...muted, fontSize: 11, fontWeight: 800, letterSpacing: 1, textTransform: 'uppercase', margin: '0 0 8px' }}>Recent results</p>
                {data.recent.map((m: any) => (
                  <div key={m.id} style={{ ...card, padding: '10px 14px', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{ flex: 1, minWidth: 0, fontSize: 14 }}>
                      <span style={{ fontWeight: m.winner_side === 'p1' ? 900 : 600 }}>{m.player1?.name}</span>
                      <span style={muted}> vs </span>
                      <span style={{ fontWeight: m.winner_side === 'p2' ? 900 : 600 }}>{m.player2?.name}</span>
                    </div>
                    <span style={{ color: 'var(--sr-text)', fontWeight: 800, fontSize: 13 }}>{m.score}</span>
                  </div>
                ))}
              </>
            )}
          </>
        )}
      </main>

      {preset && me && <LogMatchModal profileId={me} preset={preset} onClose={() => setPreset(null)} onLogged={load} />}
    </SparringShell>
  )
}
