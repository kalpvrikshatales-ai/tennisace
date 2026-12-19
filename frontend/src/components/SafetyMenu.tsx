'use client'

import { useState } from 'react'
import { authHeaders, handleAuthFailure } from '@/lib/session'

const BACKEND = process.env.NEXT_PUBLIC_API_URL || 'https://tennisace.onrender.com'
const REASONS: [string, string][] = [
  ['spam', 'Spam or advertising'],
  ['harassment', 'Harassment or bullying'],
  ['inappropriate', 'Inappropriate photos or videos'],
  ['fake', 'Fake profile or impersonation'],
  ['underage', 'Under 16'],
  ['other', 'Something else'],
]

type Props = { targetId: string; ownId: string | null; onBlocked?: () => void }

export default function SafetyMenu({ targetId, ownId, onBlocked }: Props) {
  const [view, setView] = useState<null | 'menu' | 'report' | 'done'>(null)
  const [reason, setReason] = useState('')
  const [details, setDetails] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  const close = () => { setView(null); setReason(''); setDetails(''); setMsg('') }

  async function sendReport() {
    if (!reason) return
    setBusy(true)
    try {
      const r = await fetch(`${BACKEND}/safety/report`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reporter_id: ownId, target_profile_id: targetId, reason, details }),
      })
      if (!r.ok) throw new Error()
      setMsg('Thanks. Our team will review this report.'); setView('done')
    } catch { setMsg('Could not send the report. Please try again.') }
    finally { setBusy(false) }
  }

  async function block() {
    if (!ownId) { window.location.href = '/sparring/create'; return }
    if (!confirm('Block this person? You will no longer see each other.')) return
    setBusy(true)
    try {
      const r = await fetch(`${BACKEND}/safety/block`, {
        method: 'POST', headers: await authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ blocker_id: ownId, blocked_id: targetId }),
      })
      if (handleAuthFailure(r.status)) return
      if (!r.ok) throw new Error()
      setMsg('Blocked.'); setView('done'); onBlocked?.()
    } catch { setMsg('Could not block. Please try again.') }
    finally { setBusy(false) }
  }

  const btn: React.CSSProperties = { width: '100%', textAlign: 'left', background: 'none', border: 'none', padding: '16px 4px', fontSize: 15, fontWeight: 700, cursor: 'pointer', color: 'var(--sr-text)', borderBottom: '1px solid var(--sr-border)' }

  return (
    <>
      <button onClick={() => setView('menu')} aria-label="More options"
        style={{ background: 'transparent', border: '1px solid var(--sr-border)', borderRadius: 10, color: 'var(--sr-text-2)', fontSize: 18, fontWeight: 900, width: 44, minHeight: 44, cursor: 'pointer', lineHeight: 1 }}>
        ⋯
      </button>

      {view && (
        <div onClick={close} style={{ position: 'fixed', inset: 0, zIndex: 120, background: 'rgba(0,0,0,.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
          <div onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 480, background: 'var(--sr-card)', borderRadius: '16px 16px 0 0', padding: '12px 20px 28px', maxHeight: '85vh', overflowY: 'auto' }}>
            {view === 'menu' && (
              <>
                <button style={btn} onClick={() => setView('report')}>Report</button>
                <button style={{ ...btn, color: '#ef4444' }} onClick={block} disabled={busy}>Block</button>
                <button style={{ ...btn, borderBottom: 'none', color: 'var(--sr-muted)' }} onClick={close}>Cancel</button>
                {msg && <p style={{ color: '#ef4444', fontSize: 13 }}>{msg}</p>}
              </>
            )}
            {view === 'report' && (
              <>
                <p style={{ fontWeight: 900, fontSize: 17, margin: '8px 0 12px', color: 'var(--sr-text)' }}>Why are you reporting this?</p>
                {REASONS.map(([k, label]) => (
                  <label key={k} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '12px 2px', fontSize: 15, color: 'var(--sr-text)', cursor: 'pointer' }}>
                    <input type="radio" name="reason" checked={reason === k} onChange={() => setReason(k)} /> {label}
                  </label>
                ))}
                <textarea value={details} onChange={e => setDetails(e.target.value)} maxLength={1000} placeholder="Add details (optional)"
                  style={{ width: '100%', boxSizing: 'border-box', minHeight: 80, margin: '10px 0', padding: 12, borderRadius: 10, border: '1px solid var(--sr-border)', background: 'var(--sr-bg, transparent)', color: 'var(--sr-text)', fontSize: 14 }} />
                {msg && <p style={{ color: '#ef4444', fontSize: 13 }}>{msg}</p>}
                <button onClick={sendReport} disabled={!reason || busy}
                  style={{ width: '100%', padding: 14, borderRadius: 10, border: 'none', fontWeight: 800, fontSize: 15, background: 'var(--sr-accent)', color: 'var(--sr-on-acc)', opacity: !reason || busy ? 0.5 : 1, cursor: 'pointer' }}>
                  {busy ? 'Sending…' : 'Submit report'}
                </button>
              </>
            )}
            {view === 'done' && (
              <>
                <p style={{ fontWeight: 800, fontSize: 16, margin: '14px 0', color: 'var(--sr-text)' }}>{msg}</p>
                <button onClick={close} style={{ ...btn, borderBottom: 'none', textAlign: 'center', color: 'var(--sr-accent)' }}>Close</button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  )
}
