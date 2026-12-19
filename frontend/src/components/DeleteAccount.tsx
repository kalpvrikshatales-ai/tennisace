'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useAuth } from '@/components/AuthProvider'
import { createSupabaseBrowserClient } from '@/lib/supabase-browser'

const BACKEND = process.env.NEXT_PUBLIC_API_URL || 'https://tennisace.onrender.com'

export default function DeleteAccount() {
  const { user, loading, signOut } = useAuth()
  const [supabase] = useState(() => createSupabaseBrowserClient())
  const [confirmText, setConfirmText] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [done, setDone] = useState(false)

  async function remove() {
    if (!supabase) return
    setBusy(true); setErr('')
    try {
      const { data } = await supabase.auth.getSession()
      const token = data.session?.access_token
      if (!token) throw new Error('Please sign in again, then retry.')
      const r = await fetch(`${BACKEND}/safety/account`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } })
      if (!r.ok) throw new Error((await r.json().catch(() => null))?.detail || 'Could not delete your account.')
      try { localStorage.clear() } catch {}
      await signOut().catch(() => {})
      setDone(true)
    } catch (e: any) { setErr(e.message || 'Something went wrong.') }
    finally { setBusy(false) }
  }

  if (done) return <p style={{ color: 'var(--text)', fontSize: 16 }}>Your account and all your photos, videos and data have been deleted.</p>
  if (loading) return null
  if (!user) {
    return (
      <p style={{ color: 'var(--text-secondary)', fontSize: 15 }}>
        <Link href="/auth/login" style={{ color: 'var(--accent)', fontWeight: 800 }}>Sign in</Link> to delete your account.
        If you can&apos;t sign in, email us from the address on your account and we&apos;ll delete it.
      </p>
    )
  }
  return (
    <div>
      <p style={{ color: 'var(--text-secondary)', fontSize: 15, lineHeight: 1.7 }}>
        Signed in as <b>{user.email}</b>. This permanently deletes your profile, photos, videos, follows and messages. It cannot be undone.
      </p>
      <input value={confirmText} onChange={e => setConfirmText(e.target.value)} placeholder='Type DELETE to confirm'
        style={{ width: '100%', boxSizing: 'border-box', padding: 12, borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: 15, margin: '8px 0 12px' }} />
      {err && <p style={{ color: '#ef4444', fontSize: 14 }}>{err}</p>}
      <button onClick={remove} disabled={confirmText !== 'DELETE' || busy}
        style={{ width: '100%', padding: 14, borderRadius: 8, border: 'none', background: '#ef4444', color: '#fff', fontWeight: 800, fontSize: 15, opacity: confirmText !== 'DELETE' || busy ? 0.5 : 1, cursor: 'pointer' }}>
        {busy ? 'Deleting…' : 'Delete my account'}
      </button>
    </div>
  )
}
