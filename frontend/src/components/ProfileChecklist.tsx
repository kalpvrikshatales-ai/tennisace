'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

type P = {
  id: string; photo_url?: string; bio?: string; level?: string; surface?: string[]
  availability?: { day: string; time: string }[]; video_url?: string
}

// "Getting started" card for the profile owner: shows what's missing and links to fix it.
export default function ProfileChecklist({ profile }: { profile: P }) {
  const [media, setMedia] = useState<{ images: number; videos: number } | null>(null)

  useEffect(() => {
    if (!supabase) { setMedia({ images: 0, videos: 0 }); return }
    const count = (kind: string) =>
      supabase!.from('profile_media').select('id', { count: 'exact', head: true }).eq('profile_id', profile.id).eq('kind', kind)
    Promise.all([count('image'), count('video')])
      .then(([i, v]) => setMedia({ images: i.count ?? 0, videos: v.count ?? 0 }))
      .catch(() => setMedia({ images: 0, videos: 0 }))
  }, [profile.id])

  if (!media) return null

  const edit = `/sparring/edit/${profile.id}`
  const items = [
    { done: !!profile.photo_url,                       label: 'Add a profile photo',        href: edit },
    { done: !!(profile.bio && profile.bio.trim()),     label: 'Write a short bio',          href: edit },
    { done: !!(profile.level && profile.surface?.length), label: 'Set your level and surface', href: edit },
    { done: (profile.availability?.length ?? 0) > 0,   label: 'Add when you can play',      href: edit },
    { done: media.images > 0,                          label: 'Share a photo of your game', href: '#gallery' },
    { done: media.videos > 0 || !!profile.video_url,   label: 'Share a video',              href: '#gallery' },
  ]
  const done = items.filter(i => i.done).length
  if (done === items.length) return null
  const pct = Math.round((done / items.length) * 100)
  const R = 20, C = 2 * Math.PI * R

  return (
    <div style={{ background: 'var(--sr-card)', border: '1px solid var(--sr-border)', borderRadius: 12, padding: 16, marginBottom: 24 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 12 }}>
        <svg width="52" height="52" viewBox="0 0 52 52" aria-hidden>
          <circle cx="26" cy="26" r={R} fill="none" stroke="var(--sr-border)" strokeWidth="5" />
          <circle cx="26" cy="26" r={R} fill="none" stroke="var(--sr-accent)" strokeWidth="5" strokeLinecap="round"
            strokeDasharray={C} strokeDashoffset={C * (1 - pct / 100)} transform="rotate(-90 26 26)" />
          <text x="26" y="30" textAnchor="middle" fontSize="12" fontWeight="800" fill="var(--sr-text)">{pct}%</text>
        </svg>
        <div>
          <p style={{ margin: 0, fontWeight: 900, fontSize: 16, color: 'var(--sr-text)' }}>Complete your profile</p>
          <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--sr-muted)' }}>Profiles with photos get far more invites.</p>
        </div>
      </div>
      {items.map(i => (
        <Link key={i.label} href={i.href}
          style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 2px', textDecoration: 'none', borderTop: '1px solid var(--sr-border)', minHeight: 44 }}>
          <span style={{ width: 20, height: 20, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 900,
            background: i.done ? 'var(--sr-accent)' : 'transparent', border: i.done ? 'none' : '2px solid var(--sr-border)', color: 'var(--sr-on-acc)' }}>{i.done ? '✓' : ''}</span>
          <span style={{ flex: 1, fontSize: 14, fontWeight: 600, color: i.done ? 'var(--sr-muted)' : 'var(--sr-text)', textDecoration: i.done ? 'line-through' : 'none' }}>{i.label}</span>
          {!i.done && <span style={{ color: 'var(--sr-accent)', fontWeight: 800 }}>›</span>}
        </Link>
      ))}
    </div>
  )
}
