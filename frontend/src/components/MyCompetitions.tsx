'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { authFetch } from '@/lib/session'
import { FORMAT_INFO } from '@/components/competition-ui'

const BACKEND = process.env.NEXT_PUBLIC_API_URL || 'https://tennisace.onrender.com'
const card: React.CSSProperties = { background: 'var(--sr-card)', border: '1px solid var(--sr-border)', borderRadius: 12 }

/** "Your competitions" and "Your next matches" for the signed-in player. Renders nothing when signed out or empty. */
export default function MyCompetitions() {
  const [data, setData] = useState<{ competitions: any[]; todo: any[] } | null>(null)

  useEffect(() => {
    let id: string | null = null
    try { id = localStorage.getItem('sparring_profile_id') } catch {}
    if (!id) return
    authFetch(`${BACKEND}/competitions/mine?profile_id=${id}`).then(r => (r.ok ? r.json() : null)).then(setData).catch(() => {})
  }, [])

  if (!data || (!data.competitions.length && !data.todo.length)) return null
  return (
    <section style={{ marginBottom: 26 }}>
      {data.todo.length > 0 && (
        <div style={{ ...card, borderColor: 'var(--accent)', padding: 14, marginBottom: 14 }}>
          <p style={{ color: 'var(--accent)', fontSize: 11, fontWeight: 900, letterSpacing: 1, textTransform: 'uppercase', margin: '0 0 8px' }}>Your next matches</p>
          {data.todo.map(f => (
            <Link key={f.id} href={`/competitions/${f.competition_id}`} style={{ display: 'block', textDecoration: 'none', padding: '8px 0' }}>
              <span style={{ color: 'var(--sr-text)', fontWeight: 800, fontSize: 14 }}>{f.player1?.name} vs {f.player2?.name}</span>
              <span style={{ display: 'block', color: 'var(--sr-muted)', fontSize: 12 }}>{f.competition_name} · {f.round_name}</span>
            </Link>
          ))}
        </div>
      )}
      {data.competitions.length > 0 && (
        <>
          <p style={{ color: 'var(--sr-muted)', fontSize: 11, fontWeight: 800, letterSpacing: 1, textTransform: 'uppercase', margin: '0 0 8px' }}>Your competitions</p>
          <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
            {data.competitions.map(c => (
              <Link key={c.id} href={`/competitions/${c.id}`} style={{ ...card, flex: '0 0 auto', padding: '10px 14px', textDecoration: 'none', minWidth: 150 }}>
                <span style={{ color: 'var(--sr-text)', fontWeight: 800, fontSize: 14, display: 'block' }}>{FORMAT_INFO[c.format]?.icon} {c.name}</span>
                <span style={{ color: 'var(--sr-muted)', fontSize: 12 }}>{c.role === 'organizer' ? 'You run this' : 'Playing'} · {c.status}</span>
              </Link>
            ))}
          </div>
        </>
      )}
    </section>
  )
}
