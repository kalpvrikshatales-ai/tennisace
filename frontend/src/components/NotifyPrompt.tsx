'use client'

import { useEffect, useState } from 'react'
import { registerPush, isPushSupported, getPushPermission } from '@/lib/push'

// Small card on your own profile: turn on alerts for invites, accepts, follows and messages.
export default function NotifyPrompt() {
  const [state, setState] = useState<'hidden' | 'idle' | 'busy' | 'done' | 'blocked'>('hidden')

  useEffect(() => {
    if (!isPushSupported()) return
    const perm = getPushPermission()
    if (perm === 'denied') { setState('blocked'); return }
    if (perm === 'granted') {
      // refresh the registration quietly so this device stays linked to this account
      registerPush().then(ok => setState(ok ? 'done' : 'idle')).catch(() => setState('idle'))
      return
    }
    setState('idle')
  }, [])

  if (state === 'hidden' || state === 'done') return null

  async function enable() {
    setState('busy')
    const ok = await registerPush()
    setState(ok ? 'done' : getPushPermission() === 'denied' ? 'blocked' : 'idle')
  }

  return (
    <div style={{ background: 'var(--sr-card)', border: '1px solid var(--sr-border)', borderRadius: 12, padding: '14px 16px', marginBottom: 24, display: 'flex', alignItems: 'center', gap: 12 }}>
      <span style={{ fontSize: 26 }} aria-hidden>🔔</span>
      <div style={{ flex: 1 }}>
        <p style={{ margin: 0, fontWeight: 800, fontSize: 15, color: 'var(--sr-text)' }}>Never miss an invite</p>
        <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--sr-muted)' }}>
          {state === 'blocked' ? 'Notifications are blocked. Allow them in your browser or phone settings.' : 'Get alerts for invites, replies, followers and messages.'}
        </p>
      </div>
      {state !== 'blocked' && (
        <button onClick={enable} disabled={state === 'busy'}
          style={{ minHeight: 44, padding: '0 16px', borderRadius: 10, border: 'none', fontWeight: 800, fontSize: 13, background: 'var(--sr-accent)', color: 'var(--sr-on-acc)', cursor: 'pointer', opacity: state === 'busy' ? 0.6 : 1 }}>
          {state === 'busy' ? '…' : 'Turn on'}
        </button>
      )}
    </div>
  )
}
