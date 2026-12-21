'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { authFetch, handleAuthFailure } from '@/lib/session'

const BACKEND = process.env.NEXT_PUBLIC_API_URL || 'https://tennisace.onrender.com'
const SITE = 'https://www.tennisace.live'
const SURFACES = ['Hard', 'Clay', 'Grass', 'Indoor', 'Carpet']

const card: React.CSSProperties = { background: 'var(--sr-card)', border: '1px solid var(--sr-border)', borderRadius: 12 }
const muted: React.CSSProperties = { color: 'var(--sr-muted)' }

// ── Share the scorecard image (Instagram story / WhatsApp) ───────────────────
export function ShareCardButton({ matchId, compact }: { matchId: string; compact?: boolean }) {
  const [busy, setBusy] = useState(false)
  async function share() {
    setBusy(true)
    const imgUrl = `/api/scorecard/${matchId}?fmt=story`
    try {
      const blob = await (await fetch(imgUrl)).blob()
      const file = new File([blob], 'tennisace-match.png', { type: 'image/png' })
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text: 'My match on TennisAce 🎾', url: `${SITE}/match/${matchId}` })
        setBusy(false); return
      }
    } catch { /* fall through to opening the image */ }
    window.open(imgUrl, '_blank')
    setBusy(false)
  }
  return (
    <button onClick={share} disabled={busy} aria-label="Share scorecard"
      style={{ background: 'color-mix(in srgb, var(--accent) 14%, transparent)', border: '1px solid var(--accent)', color: 'var(--accent)',
        borderRadius: 8, fontWeight: 800, fontSize: compact ? 11 : 13, padding: compact ? '6px 10px' : '10px 14px', cursor: 'pointer', whiteSpace: 'nowrap' }}>
      {busy ? '…' : '↗ Share card'}
    </button>
  )
}

// ── One-tap rematch: asks your opponent to play again (chat if you already have one, else an invite) ───
export function RematchButton({ matchId }: { matchId: string }) {
  const [state, setState] = useState<'idle' | 'busy' | 'chat' | 'invite' | 'again' | 'error'>('idle')
  const [chatId, setChatId] = useState('')
  const [note, setNote] = useState('')
  async function ask() {
    setState('busy')
    try {
      const res = await authFetch(`${BACKEND}/match-history/rematch/${matchId}`, { method: 'POST' })
      if (handleAuthFailure(res.status)) return
      const d = await res.json().catch(() => ({}))
      if (res.ok) { setChatId(d.request_id || ''); setState(d.mode === 'chat' ? 'chat' : 'invite'); return }
      if (res.status === 409) { setState('again'); return }
      setNote(typeof d.detail === 'string' ? d.detail : 'Could not send'); setState('error')
    } catch { setNote('Network error'); setState('error') }
  }
  const pill: React.CSSProperties = { borderRadius: 8, fontWeight: 800, fontSize: 11, padding: '6px 10px', whiteSpace: 'nowrap' }
  if (state === 'chat') return <Link href={`/sparring/chat/${chatId}`} style={{ ...pill, color: 'var(--accent)', border: '1px solid var(--accent)', textDecoration: 'none' }}>Asked ✓ Open chat</Link>
  if (state === 'invite') return <span style={{ ...pill, color: 'var(--accent)', border: '1px solid var(--accent)' }}>Invite sent ✓</span>
  if (state === 'again') return <span style={{ ...pill, ...muted, border: '1px solid var(--sr-border)' }}>Already asked</span>
  return (
    <button onClick={ask} disabled={state === 'busy'} title={state === 'error' ? note : 'Ask for a rematch'}
      style={{ ...pill, background: 'transparent', border: `1px solid ${state === 'error' ? '#f87171' : 'var(--sr-border)'}`, color: state === 'error' ? '#f87171' : 'var(--sr-text)', cursor: 'pointer' }}>
      {state === 'busy' ? '…' : state === 'error' ? 'Retry' : '↻ Rematch'}
    </button>
  )
}

// ── Badges + win streak (earned from confirmed matches) ───
function BadgesCard({ profileId, isOwn }: { profileId: string; isOwn: boolean }) {
  const [data, setData] = useState<any>(null)
  useEffect(() => {
    fetch(`${BACKEND}/match-history/badges?profile_id=${profileId}`).then(r => (r.ok ? r.json() : null)).then(setData).catch(() => {})
  }, [profileId])
  if (!data?.badges) return null
  const earned = data.badges.filter((b: any) => b.earned)
  if (!isOwn && earned.length === 0) return null
  const next = data.badges.filter((b: any) => !b.earned).sort((a: any, b: any) => b.progress / b.target - a.progress / a.target).slice(0, 2)
  const unit = (b: any) => (b.key.startsWith('rated_') ? ' pts' : '')
  return (
    <div style={{ ...card, padding: 14, marginBottom: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10 }}>
        <p style={{ ...muted, fontSize: 11, fontWeight: 800, letterSpacing: 1, textTransform: 'uppercase', margin: 0 }}>Badges · {data.earned_count}/{data.badges.length}</p>
        {data.current_win_streak >= 2 && <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--accent)' }}>🔥 {data.current_win_streak} wins in a row</span>}
      </div>
      {earned.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: next.length && isOwn ? 12 : 0 }}>
          {earned.map((b: any) => (
            <span key={b.key} title={b.desc}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'color-mix(in srgb, var(--accent) 12%, transparent)', border: '1px solid color-mix(in srgb, var(--accent) 40%, transparent)', borderRadius: 999, padding: '5px 11px', fontSize: 12, fontWeight: 800, color: 'var(--sr-text)' }}>
              <span style={{ fontSize: 15 }}>{b.emoji}</span>{b.name}
            </span>
          ))}
        </div>
      )}
      {isOwn && next.length > 0 && (
        <div>
          <p style={{ ...muted, fontSize: 11, fontWeight: 800, letterSpacing: 1, textTransform: 'uppercase', margin: '0 0 8px' }}>Next up</p>
          {next.map((b: any) => (
            <div key={b.key} style={{ marginBottom: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 700, color: 'var(--sr-text)' }}>
                <span>{b.emoji} {b.name}</span><span style={muted}>{b.progress}/{b.target}{unit(b)}</span>
              </div>
              <p style={{ ...muted, fontSize: 11, margin: '1px 0 4px' }}>{b.desc}</p>
              <div style={{ height: 6, background: 'var(--sr-input)', borderRadius: 3 }}>
                <div style={{ height: 6, width: `${Math.max(4, (100 * b.progress) / b.target)}%`, background: 'var(--accent)', borderRadius: 3 }} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ── Pick a player: someone on TennisAce, or just a name (they get an invite link) ───
type Pick = { profile: any | null; guest: string }
const emptyPick = (): Pick => ({ profile: null, guest: '' })
const pickName = (p: Pick) => p.profile?.name || p.guest.trim()

function PlayerPicker({ label, value, onChange, exclude, locked }: {
  label: string; value: Pick; onChange: (p: Pick) => void; exclude: string[]; locked?: boolean
}) {
  const [search, setSearch] = useState('')
  const [options, setOptions] = useState<any[]>([])
  const [guestMode, setGuestMode] = useState(false)
  const excl = exclude.join(',')

  useEffect(() => {
    if (!search.trim() || value.profile) { setOptions([]); return }
    const t = setTimeout(() => {
      fetch(`${BACKEND}/sparring/profiles?search=${encodeURIComponent(search.trim())}&limit=6`)
        .then(r => (r.ok ? r.json() : null))
        .then(d => setOptions((d?.profiles ?? []).filter((p: any) => !excl.split(',').includes(p.id))))
        .catch(() => {})
    }, 250)
    return () => clearTimeout(t)
  }, [search, value.profile, excl])

  const inp: React.CSSProperties = { width: '100%', background: 'var(--sr-input)', border: '1px solid var(--sr-border)', borderRadius: 8, color: 'var(--sr-text)', fontSize: 14, padding: '11px 13px', outline: 'none', boxSizing: 'border-box', fontFamily: 'inherit' }
  const lbl: React.CSSProperties = { ...muted, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.6, display: 'block', marginBottom: 6 }
  const link: React.CSSProperties = { background: 'none', border: 'none', color: 'var(--accent)', fontSize: 12, fontWeight: 700, cursor: 'pointer', padding: '8px 0 0' }

  return (
    <div style={{ marginBottom: 14 }}>
      <label style={lbl}>{label}</label>
      {value.profile ? (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--sr-input)', border: '1px solid var(--sr-border)', borderRadius: 8, padding: '10px 12px' }}>
          <span style={{ color: 'var(--sr-text)', fontWeight: 700, fontSize: 14 }}>{value.profile.name}</span>
          {!locked && <button onClick={() => { onChange(emptyPick()); setSearch('') }} style={{ background: 'none', border: 'none', color: 'var(--sr-muted)', cursor: 'pointer', fontSize: 13 }}>Change</button>}
        </div>
      ) : guestMode ? (
        <>
          <input value={value.guest} onChange={e => onChange({ profile: null, guest: e.target.value })} placeholder="Their name" style={inp} maxLength={60} />
          <button onClick={() => { setGuestMode(false); onChange(emptyPick()) }} style={link}>← Search players instead</button>
        </>
      ) : (
        <>
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search players on TennisAce…" style={inp} />
          {options.length > 0 && (
            <div style={{ marginTop: 6, border: '1px solid var(--sr-border)', borderRadius: 8, overflow: 'hidden' }}>
              {options.map(o => (
                <button key={o.id} onClick={() => { onChange({ profile: o, guest: '' }); setOptions([]) }}
                  style={{ display: 'block', width: '100%', textAlign: 'left', background: 'var(--sr-input)', border: 'none', borderBottom: '1px solid var(--sr-border)', color: 'var(--sr-text)', fontSize: 13, fontWeight: 600, padding: '10px 12px', cursor: 'pointer' }}>
                  {o.name} {o.city ? `· ${o.city}` : ''}
                </button>
              ))}
            </div>
          )}
          <button onClick={() => setGuestMode(true)} style={link}>Not on TennisAce yet? Add by name →</button>
        </>
      )}
    </div>
  )
}

// ── Log a match (singles, doubles, or a fixture in a competition) ────────────
export type MatchPreset = {
  competitionId?: string; competitionName?: string; fixtureId?: string
  opponent?: any                 // a registered opponent that can't be changed
  surface?: string
}

export function LogMatchModal({ profileId, onClose, onLogged, preset }: {
  profileId: string; onClose: () => void; onLogged: () => void; preset?: MatchPreset
}) {
  const inCompetition = !!preset?.competitionId
  const [format, setFormat] = useState<'singles' | 'doubles'>('singles')
  const [partner, setPartner] = useState<Pick>(emptyPick())
  const [opp1, setOpp1] = useState<Pick>(preset?.opponent ? { profile: preset.opponent, guest: '' } : emptyPick())
  const [opp2, setOpp2] = useState<Pick>(emptyPick())
  const [sets, setSets] = useState<{ a: string; b: string }[]>([{ a: '', b: '' }, { a: '', b: '' }])
  const [surface, setSurface] = useState(preset?.surface ? preset.surface[0].toUpperCase() + preset.surface.slice(1) : 'Hard')
  const [playedAt, setPlayedAt] = useState(() => new Date().toISOString().slice(0, 10))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState<{ token: string; name: string } | null>(null)

  const doubles = format === 'doubles'
  const taken = [profileId, partner.profile?.id, opp1.profile?.id, opp2.profile?.id].filter(Boolean) as string[]

  const filled = sets.filter(s => s.a !== '' || s.b !== '')
  const valid = filled.length > 0 && filled.every(s => s.a !== '' && s.b !== '' && s.a !== s.b)
  const mine = filled.filter(s => Number(s.a) > Number(s.b)).length
  const theirs = filled.filter(s => Number(s.b) > Number(s.a)).length
  const decided = valid && mine !== theirs
  const score = filled.map(s => `${Number(s.a)}-${Number(s.b)}`).join(' ')
  const oppNames = doubles ? [pickName(opp1), pickName(opp2)].filter(Boolean).join(' & ') : pickName(opp1)
  const us = doubles ? 'your team' : 'You'

  async function submit() {
    setError('')
    if (!pickName(opp1)) { setError(doubles ? 'Pick both opponents' : 'Pick your opponent or enter their name'); return }
    if (doubles && (!pickName(partner) || !pickName(opp2))) { setError('Add your partner and both opponents'); return }
    if (!decided) { setError('Enter the set scores, e.g. 6-4 and 6-3 (your games first)'); return }
    setSaving(true)
    try {
      const body: Record<string, unknown> = {
        player1_profile_id: profileId, score, surface: surface.toLowerCase(), played_at: playedAt, format,
        player2_profile_id: opp1.profile?.id, opponent_name: opp1.profile ? undefined : opp1.guest.trim(),
      }
      if (doubles) {
        body.player1b_profile_id = partner.profile?.id; body.partner_name = partner.profile ? undefined : partner.guest.trim()
        body.player2b_profile_id = opp2.profile?.id;    body.opponent2_name = opp2.profile ? undefined : opp2.guest.trim()
      }
      if (inCompetition) { body.competition_id = preset!.competitionId; body.fixture_id = preset!.fixtureId }
      const res = await authFetch(`${BACKEND}/match-history`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      if (handleAuthFailure(res.status)) return
      const d = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(typeof d.detail === 'string' ? d.detail : 'Could not log the match')
      setDone({ token: d.claim_token, name: oppNames })
      onLogged()
    } catch (e: any) { setError(e.message ?? 'Something went wrong') }
    finally { setSaving(false) }
  }

  async function sendLink() {
    const url = `${SITE}/m/${done!.token}`
    const text = `I logged our tennis match (${score}) on TennisAce. Please confirm it: ${url}`
    if (navigator.share) { try { await navigator.share({ text, url }); return } catch {} }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank')
  }

  const inp: React.CSSProperties = { width: '100%', background: 'var(--sr-input)', border: '1px solid var(--sr-border)', borderRadius: 8, color: 'var(--sr-text)', fontSize: 14, padding: '11px 13px', outline: 'none', boxSizing: 'border-box', fontFamily: 'inherit' }
  const lbl: React.CSSProperties = { ...muted, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.6, display: 'block', marginBottom: 6 }
  const num: React.CSSProperties = { ...inp, width: 64, textAlign: 'center', fontSize: 20, fontWeight: 800, padding: '10px 4px' }
  const pill = (on: boolean): React.CSSProperties => ({ flex: 1, background: on ? 'var(--accent)' : 'var(--sr-input)', color: on ? '#000' : 'var(--sr-text)', border: '1px solid ' + (on ? 'var(--accent)' : 'var(--sr-border)'), borderRadius: 8, fontWeight: 800, fontSize: 13, padding: '9px 0', cursor: 'pointer' })

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.88)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 200, padding: 16 }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div style={{ ...card, borderRadius: 14, padding: 22, maxWidth: 460, width: '100%', maxHeight: '92vh', overflowY: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
          <p style={{ color: 'var(--sr-text)', fontWeight: 800, fontSize: 17, margin: 0 }}>{done ? 'Match logged' : inCompetition ? 'Log a result' : 'Log a match'}</p>
          <button onClick={onClose} aria-label="Close" style={{ background: 'none', border: 'none', color: 'var(--sr-muted)', fontSize: 24, cursor: 'pointer', lineHeight: 1, padding: 4 }}>×</button>
        </div>
        {inCompetition && <p style={{ color: 'var(--accent)', fontSize: 12, fontWeight: 800, margin: '0 0 14px' }}>🏆 {preset!.competitionName}</p>}
        {!inCompetition && <div style={{ height: 10 }} />}

        {done ? (
          <div style={{ textAlign: 'center', padding: '8px 0 4px' }}>
            <p style={{ fontSize: 44, margin: '0 0 8px' }}>🎾</p>
            <p style={{ color: 'var(--sr-text)', fontWeight: 800, fontSize: 18, margin: '0 0 6px' }}>{score}</p>
            <p style={{ ...muted, fontSize: 14, lineHeight: 1.5, margin: '0 0 18px' }}>
              Waiting for <b style={{ color: 'var(--sr-text)' }}>{done.name}</b> to confirm. It counts toward your rating{inCompetition ? ' and the standings' : ''} once they do.
            </p>
            <button onClick={sendLink} style={{ width: '100%', background: 'var(--accent)', border: 'none', borderRadius: 10, color: '#000', fontWeight: 800, fontSize: 15, padding: 14, cursor: 'pointer', marginBottom: 10 }}>
              Send confirmation link
            </button>
            <button onClick={onClose} style={{ width: '100%', background: 'none', border: '1px solid var(--sr-border)', borderRadius: 10, color: 'var(--sr-text)', fontWeight: 700, fontSize: 14, padding: 12, cursor: 'pointer' }}>Done</button>
          </div>
        ) : (
          <>
            {!inCompetition && (
              <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
                <button onClick={() => setFormat('singles')} style={pill(!doubles)}>Singles</button>
                <button onClick={() => setFormat('doubles')} style={pill(doubles)}>Doubles</button>
              </div>
            )}

            {doubles && <PlayerPicker label="Your partner" value={partner} onChange={setPartner} exclude={taken} />}
            <PlayerPicker label={doubles ? 'Opponent 1' : 'Opponent'} value={opp1} onChange={setOpp1} exclude={taken} locked={!!preset?.opponent} />
            {doubles && <PlayerPicker label="Opponent 2" value={opp2} onChange={setOpp2} exclude={taken} />}

            <div style={{ marginBottom: 16 }}>
              <label style={lbl}>Score — {doubles ? 'your team\'s' : 'your'} games first</label>
              {sets.map((s, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                  <span style={{ ...muted, fontSize: 12, width: 40 }}>Set {i + 1}</span>
                  <input aria-label={`Set ${i + 1} your games`} type="number" inputMode="numeric" min={0} max={99} value={s.a}
                    onChange={e => setSets(p => p.map((x, j) => (j === i ? { ...x, a: e.target.value } : x)))} style={num} />
                  <span style={{ ...muted, fontWeight: 800 }}>–</span>
                  <input aria-label={`Set ${i + 1} their games`} type="number" inputMode="numeric" min={0} max={99} value={s.b}
                    onChange={e => setSets(p => p.map((x, j) => (j === i ? { ...x, b: e.target.value } : x)))} style={num} />
                </div>
              ))}
              {sets.length < 5 && (
                <button onClick={() => setSets(p => [...p, { a: '', b: '' }])} style={{ background: 'none', border: 'none', color: 'var(--accent)', fontSize: 12, fontWeight: 700, cursor: 'pointer', padding: 0 }}>+ Add a set</button>
              )}
              {decided && (
                <p style={{ margin: '10px 0 0', fontSize: 14, fontWeight: 800, color: mine > theirs ? 'var(--accent)' : '#f87171' }}>
                  {mine > theirs ? `🏆 ${us} won` : `${us} lost`} {score}
                </p>
              )}
            </div>

            <div style={{ display: 'flex', gap: 10, marginBottom: 18 }}>
              <div style={{ flex: 1 }}>
                <label style={lbl}>Surface</label>
                <select value={surface} onChange={e => setSurface(e.target.value)} style={inp}>{SURFACES.map(s => <option key={s}>{s}</option>)}</select>
              </div>
              <div style={{ flex: 1 }}>
                <label style={lbl}>Date</label>
                <input type="date" value={playedAt} max={new Date().toISOString().slice(0, 10)} onChange={e => setPlayedAt(e.target.value)} style={inp} />
              </div>
            </div>

            {error && <p style={{ color: '#f87171', fontSize: 13, margin: '0 0 12px' }}>{error}</p>}
            <button onClick={submit} disabled={saving}
              style={{ width: '100%', background: saving ? 'color-mix(in srgb, var(--accent) 40%, transparent)' : 'var(--accent)', border: 'none', borderRadius: 10, color: '#000', fontWeight: 800, fontSize: 15, padding: 14, cursor: saving ? 'not-allowed' : 'pointer', minHeight: 48 }}>
              {saving ? 'Saving…' : inCompetition ? 'Submit result' : 'Log match'}
            </button>
            <p style={{ ...muted, fontSize: 12, textAlign: 'center', margin: '10px 0 0' }}>Your opponent confirms it, then it counts toward your rating.</p>
          </>
        )}
      </div>
    </div>
  )
}

// ── Matches waiting for me to confirm (also used above the profile tabs) ─────
export function MatchInbox({ profileId }: { profileId: string }) {
  const [data, setData] = useState<{ to_confirm: any[]; waiting: any[] } | null>(null)
  const [invitedToken, setInvitedToken] = useState<string | null>(null)

  const load = useCallback(() => {
    authFetch(`${BACKEND}/match-history/pending?profile_id=${profileId}`)
      .then(r => (r.ok ? r.json() : null)).then(setData).catch(() => {})
  }, [profileId])

  useEffect(() => {
    load()
    try { setInvitedToken(localStorage.getItem('pending_match_token')) } catch {}
  }, [load])

  async function respond(token: string, action: 'confirm' | 'dispute') {
    const r = await authFetch(`${BACKEND}/match-history/claim/${token}/respond`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, profile_id: profileId }),
    })
    if (handleAuthFailure(r.status)) return
    load()
  }

  const list = data?.to_confirm ?? []
  if (!list.length && !invitedToken) return null
  return (
    <div style={{ ...card, borderColor: 'var(--accent)', padding: 14, marginBottom: 16 }}>
      <p style={{ color: 'var(--accent)', fontSize: 11, fontWeight: 900, letterSpacing: 1, textTransform: 'uppercase', margin: '0 0 10px' }}>Confirm your match</p>
      {invitedToken && !list.length && (
        <Link href={`/m/${invitedToken}`} style={{ color: 'var(--sr-text)', fontWeight: 700, fontSize: 14 }}>You were invited to confirm a match → open it</Link>
      )}
      {list.map(m => (
        <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 160 }}>
            <p style={{ color: 'var(--sr-text)', fontWeight: 800, fontSize: 14, margin: 0 }}>
              {m.format === 'doubles' ? `${(m.team1 ?? []).map((p: any) => p.name).join(' & ')} vs your team` : `${m.opponent?.name ?? 'A player'} vs you`}
            </p>
            <p style={{ ...muted, fontSize: 12, margin: '2px 0 0' }}>They say: {m.score} (their games first) · {m.played_at}</p>
          </div>
          <button onClick={() => respond(m.claim_token, 'confirm')} style={{ background: 'var(--accent)', border: 'none', borderRadius: 8, color: '#000', fontWeight: 800, fontSize: 13, padding: '9px 14px', cursor: 'pointer' }}>Confirm</button>
          <button onClick={() => respond(m.claim_token, 'dispute')} style={{ background: 'none', border: '1px solid var(--sr-border)', borderRadius: 8, color: '#f87171', fontWeight: 700, fontSize: 13, padding: '9px 12px', cursor: 'pointer' }}>Not right</button>
        </div>
      ))}
    </div>
  )
}

// ── Stats + history tab ──────────────────────────────────────────────────────
export default function MatchCenter({ profileId, isOwn }: { profileId: string; isOwn: boolean }) {
  const [stats, setStats] = useState<any>(null)
  const [hist, setHist] = useState<any>(null)
  const [pending, setPending] = useState<{ to_confirm: any[]; waiting: any[] }>({ to_confirm: [], waiting: [] })
  const [loading, setLoading] = useState(true)
  const [showLog, setShowLog] = useState(false)
  const [fmt, setFmt] = useState<'singles' | 'doubles'>('singles')

  useEffect(() => {   // "/sparring/<me>?tab=history&log=1" opens the log form straight away
    try { if (isOwn && new URLSearchParams(window.location.search).get('log') === '1') setShowLog(true) } catch {}
  }, [isOwn])

  const refresh = useCallback(() => {
    setLoading(true)
    const reqs: Promise<any>[] = [
      fetch(`${BACKEND}/match-history/stats?profile_id=${profileId}&format=${fmt}`).then(r => (r.ok ? r.json() : null)),
      fetch(`${BACKEND}/match-history?profile_id=${profileId}`).then(r => (r.ok ? r.json() : null)),
    ]
    if (isOwn) reqs.push(authFetch(`${BACKEND}/match-history/pending?profile_id=${profileId}`).then(r => (r.ok ? r.json() : null)))
    Promise.all(reqs).then(([s, h, p]) => { setStats(s); setHist(h); if (p) setPending(p) }).catch(() => {}).finally(() => setLoading(false))
  }, [profileId, isOwn, fmt])
  useEffect(() => { refresh() }, [refresh])

  async function removePending(id: string) {
    const r = await authFetch(`${BACKEND}/match-history/${id}`, { method: 'DELETE' })
    if (handleAuthFailure(r.status)) return
    refresh()
  }
  async function copyLink(token: string) {
    const url = `${SITE}/m/${token}`
    if (navigator.share) { try { await navigator.share({ text: 'Please confirm our tennis match on TennisAce', url }); return } catch {} }
    try { await navigator.clipboard.writeText(url); alert('Link copied') } catch { window.prompt('Copy this link', url) }
  }

  if (loading) return <p style={{ ...muted, textAlign: 'center', padding: '40px 0', fontSize: 14 }}>Loading…</p>

  const matches: any[] = (hist?.matches ?? []).filter((m: any) => (m.format ?? 'singles') === fmt)
  const played = stats?.played ?? 0
  const surfaces = Object.entries(stats?.surfaces ?? {}) as [string, { wins: number; losses: number }][]

  return (
    <div>
      {isOwn && <MatchInbox profileId={profileId} />}

      <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        {(['singles', 'doubles'] as const).map(f => (
          <button key={f} onClick={() => setFmt(f)}
            style={{ flex: 1, background: fmt === f ? 'var(--accent)' : 'var(--sr-card)', color: fmt === f ? '#000' : 'var(--sr-text)', border: '1px solid ' + (fmt === f ? 'var(--accent)' : 'var(--sr-border)'),
              borderRadius: 8, fontWeight: 800, fontSize: 13, padding: '9px 0', cursor: 'pointer', textTransform: 'capitalize' }}>{f}</button>
        ))}
      </div>

      {/* Rating + record */}
      <div style={{ ...card, padding: 16, marginBottom: 12, background: 'linear-gradient(135deg, var(--sr-card), color-mix(in srgb, var(--accent) 8%, var(--sr-card)))' }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 14, flexWrap: 'wrap' }}>
          <div>
            <p style={{ ...muted, fontSize: 11, fontWeight: 800, letterSpacing: 1, textTransform: 'uppercase', margin: 0 }}>{fmt === 'doubles' ? 'Doubles rating' : 'TennisAce rating'}</p>
            <p style={{ color: 'var(--accent)', fontSize: 46, fontWeight: 900, letterSpacing: -2, lineHeight: 1, margin: '4px 0 0' }}>{stats?.rating ?? 1000}</p>
            {stats?.provisional && <p style={{ ...muted, fontSize: 11, margin: '4px 0 0' }}>Provisional · needs {Math.max(0, 5 - (stats?.rated_games ?? 0))} more confirmed matches</p>}
          </div>
          {stats?.city_rank && (
            <Link href={`/leaderboard?city=${encodeURIComponent(stats.city)}${fmt === 'doubles' ? '&format=doubles' : ''}`} style={{ marginLeft: 'auto', textDecoration: 'none', textAlign: 'right' }}>
              <p style={{ color: 'var(--sr-text)', fontSize: 22, fontWeight: 900, margin: 0 }}>#{stats.city_rank}</p>
              <p style={{ ...muted, fontSize: 11, margin: 0 }}>in {stats.city} →</p>
            </Link>
          )}
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
          {[
            { l: 'Played', v: played },
            { l: 'Won', v: stats?.wins ?? 0, c: 'var(--accent)' },
            { l: 'Lost', v: stats?.losses ?? 0, c: '#f87171' },
            { l: 'Win %', v: stats?.win_pct != null ? `${stats.win_pct}%` : '–' },
          ].map(x => (
            <div key={x.l} style={{ flex: 1, background: 'var(--sr-input)', borderRadius: 10, padding: '10px 4px', textAlign: 'center' }}>
              <p style={{ color: x.c ?? 'var(--sr-text)', fontSize: 20, fontWeight: 900, margin: 0 }}>{x.v}</p>
              <p style={{ ...muted, fontSize: 10, fontWeight: 700, margin: '2px 0 0', textTransform: 'uppercase' }}>{x.l}</p>
            </div>
          ))}
        </div>
        {played > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 12, flexWrap: 'wrap' }}>
            <span style={{ ...muted, fontSize: 11, fontWeight: 700 }}>FORM</span>
            {(stats?.last5 ?? []).map((r: string, i: number) => (
              <span key={i} style={{ width: 26, height: 26, borderRadius: 7, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 900,
                background: r === 'W' ? 'color-mix(in srgb, var(--accent) 20%, transparent)' : 'rgba(248,113,113,.18)', color: r === 'W' ? 'var(--accent)' : '#f87171' }}>{r}</span>
            ))}
            {stats?.streak?.count > 1 && (
              <span style={{ marginLeft: 'auto', fontSize: 12, fontWeight: 800, color: stats.streak.type === 'win' ? 'var(--accent)' : '#f87171' }}>
                {stats.streak.type === 'win' ? '🔥' : ''} {stats.streak.count} {stats.streak.type === 'win' ? 'wins' : 'losses'} in a row
              </span>
            )}
          </div>
        )}
      </div>

      <BadgesCard profileId={profileId} isOwn={isOwn} />

      {surfaces.length > 0 && (
        <div style={{ ...card, padding: 14, marginBottom: 12 }}>
          <p style={{ ...muted, fontSize: 11, fontWeight: 800, letterSpacing: 1, textTransform: 'uppercase', margin: '0 0 10px' }}>By surface</p>
          {surfaces.map(([name, v]) => {
            const t = v.wins + v.losses
            return (
              <div key={name} style={{ marginBottom: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--sr-text)', fontWeight: 700, textTransform: 'capitalize' }}>
                  <span>{name}</span><span style={muted}>{v.wins}-{v.losses}</span>
                </div>
                <div style={{ height: 6, background: 'var(--sr-input)', borderRadius: 3, marginTop: 4 }}>
                  <div style={{ height: 6, width: `${t ? (100 * v.wins) / t : 0}%`, background: 'var(--accent)', borderRadius: 3 }} />
                </div>
              </div>
            )
          })}
        </div>
      )}

      {(stats?.rivals ?? []).length > 0 && (
        <div style={{ ...card, padding: 14, marginBottom: 12 }}>
          <p style={{ ...muted, fontSize: 11, fontWeight: 800, letterSpacing: 1, textTransform: 'uppercase', margin: '0 0 8px' }}>Head to head</p>
          {stats.rivals.map((r: any) => (
            <div key={r.profile.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 0' }}>
              <Link href={`/sparring/${r.profile.id}`} style={{ color: 'var(--sr-text)', fontWeight: 700, fontSize: 14, textDecoration: 'none' }}>{r.profile.name ?? 'Player'}</Link>
              <span style={{ fontWeight: 900, fontSize: 14 }}><span style={{ color: 'var(--accent)' }}>{r.wins}</span><span style={muted}> – </span><span style={{ color: '#f87171' }}>{r.losses}</span></span>
            </div>
          ))}
        </div>
      )}

      {(stats?.partners ?? []).length > 0 && (
        <div style={{ ...card, padding: 14, marginBottom: 12 }}>
          <p style={{ ...muted, fontSize: 11, fontWeight: 800, letterSpacing: 1, textTransform: 'uppercase', margin: '0 0 8px' }}>Partners</p>
          {stats.partners.map((r: any) => (
            <div key={r.profile.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 0' }}>
              <Link href={`/sparring/${r.profile.id}`} style={{ color: 'var(--sr-text)', fontWeight: 700, fontSize: 14, textDecoration: 'none' }}>{r.profile.name ?? 'Player'}</Link>
              <span style={{ fontWeight: 900, fontSize: 14 }}><span style={{ color: 'var(--accent)' }}>{r.wins}</span><span style={muted}> – </span><span style={{ color: '#f87171' }}>{r.losses}</span></span>
            </div>
          ))}
        </div>
      )}

      {isOwn && (
        <button onClick={() => setShowLog(true)}
          style={{ width: '100%', background: 'var(--accent)', border: 'none', borderRadius: 10, color: '#000', fontWeight: 900, fontSize: 15, padding: 14, cursor: 'pointer', minHeight: 48, marginBottom: 16 }}>
          + Log a match
        </button>
      )}
      {showLog && <LogMatchModal profileId={profileId} onClose={() => setShowLog(false)} onLogged={refresh} />}

      {isOwn && pending.waiting.length > 0 && (
        <div style={{ marginBottom: 16 }}>
          <p style={{ ...muted, fontSize: 11, fontWeight: 800, letterSpacing: 1, textTransform: 'uppercase', margin: '0 0 8px' }}>Waiting for your opponent</p>
          {pending.waiting.map(m => (
            <div key={m.id} style={{ ...card, padding: '10px 12px', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ color: 'var(--sr-text)', fontWeight: 700, fontSize: 14, margin: 0 }}>{(m.team2 ?? [m.opponent ?? { name: 'Opponent' }]).map((p: any) => p.name).join(' & ')} · {m.score}</p>
                <p style={{ ...muted, fontSize: 11, margin: '2px 0 0' }}>Not confirmed yet · {m.played_at}</p>
              </div>
              <button onClick={() => copyLink(m.claim_token)} style={{ background: 'none', border: '1px solid var(--accent)', color: 'var(--accent)', borderRadius: 8, fontWeight: 700, fontSize: 12, padding: '7px 10px', cursor: 'pointer' }}>Send link</button>
              <button onClick={() => removePending(m.id)} aria-label="Delete" style={{ background: 'none', border: 'none', color: 'var(--sr-muted)', fontSize: 18, cursor: 'pointer' }}>🗑</button>
            </div>
          ))}
        </div>
      )}

      {matches.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '32px 0' }}>
          <p style={{ fontSize: 36, margin: '0 0 10px' }}>🎾</p>
          <p style={{ color: 'var(--sr-text)', fontWeight: 800, fontSize: 15, margin: '0 0 6px' }}>No confirmed matches yet</p>
          <p style={{ ...muted, fontSize: 13, margin: 0 }}>{isOwn ? 'Log your first match. Once your opponent confirms, your rating and stats appear here.' : 'Confirmed matches will show here.'}</p>
        </div>
      ) : (
        <>
          <p style={{ ...muted, fontSize: 11, fontWeight: 800, letterSpacing: 1, textTransform: 'uppercase', margin: '0 0 8px' }}>Match history</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {matches.map(m => {
              const opp = m.opponent ?? {}
              const c = m.result === 'win' ? 'var(--accent)' : m.result === 'loss' ? '#f87171' : 'var(--sr-muted)'
              return (
                <div key={m.id} style={{ ...card, padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{ width: 36, height: 36, borderRadius: 8, background: `${c}18`, border: `1px solid ${c}44`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <span style={{ color: c, fontSize: 16, fontWeight: 900 }}>{m.result === 'win' ? 'W' : m.result === 'loss' ? 'L' : 'D'}</span>
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontWeight: 800, fontSize: 14, margin: '0 0 2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {m.format === 'doubles' ? (
                        <span style={{ color: 'var(--sr-text)' }}>{m.partner?.name ? `with ${m.partner.name} ` : ''}vs {(m.opponents ?? []).map((p: any) => p.name).join(' & ')}</span>
                      ) : opp.id ? <Link href={`/sparring/${opp.id}`} style={{ color: 'var(--sr-text)', textDecoration: 'none' }}>vs {opp.name}</Link> : <span style={{ color: 'var(--sr-text)' }}>vs {opp.name ?? 'Opponent'}</span>}
                    </p>
                    <p style={{ ...muted, fontSize: 12, margin: 0 }}>
                      <b style={{ color: 'var(--sr-text)' }}>{m.score}</b>
                      {m.surface ? ` · ${m.surface}` : ''}{m.competition_id ? ' · 🏆' : ''} · {m.played_at ? new Date(m.played_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : ''}
                    </p>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'stretch' }}>
                    <ShareCardButton matchId={m.id} compact />
                    {isOwn && m.format !== 'doubles' && opp.id ? <RematchButton matchId={m.id} /> : null}
                  </div>
                </div>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
