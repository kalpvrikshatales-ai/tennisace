'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'

const ACTIONS = [
  { href: '/sparring/create',        icon: '✨', title: 'Create your profile', desc: 'Add your level, photos and videos. Takes about 2 minutes.', primary: true },
  { href: '/sparring',               icon: '🤝', title: 'Find a player',        desc: 'Hitting partners and practice matches near you.' },
  { href: '/sparring?tab=coaches',   icon: '🎓', title: 'Find a coach',         desc: 'Browse coaches by city, level and format.' },
  { href: '/sparring?tab=play',      icon: '🎾', title: 'Play requests',        desc: 'Post or join a session this week.' },
]

const STEPS = [
  { n: '1', t: 'Create a profile', d: 'Your level, area, availability, photos and a short video of your game.' },
  { n: '2', t: 'Send an invite',   d: 'Find someone near you at your level and invite them to hit.' },
  { n: '3', t: 'Chat and play',    d: 'Once they accept, chat in the app and agree a court and time.' },
]

const SAFETY = [
  { icon: '🛡️', t: 'Report and block',        d: 'One tap on any profile. Blocked people can no longer see or message you.' },
  { icon: '💬', t: 'Invite first, then chat', d: 'Nobody can message you until you accept their invite.' },
  { icon: '📵', t: 'Phone stays private',     d: 'Your number is only shared with people you accept, never shown publicly.' },
  { icon: '🗑️', t: 'You control your data',   d: 'Delete your account and everything on it, any time, inside the app.' },
]

const LEVELS = ['Beginner', 'Intermediate', 'Advanced', 'Competitive']

const card = { background: 'var(--surface)', border: '1px solid var(--border)' } as const
const eyebrow = { color: 'var(--accent)' } as const

export default function HomeClient() {
  const [ownId, setOwnId] = useState<string | null>(null)
  useEffect(() => { try { setOwnId(localStorage.getItem('sparring_profile_id')) } catch {} }, [])

  return (
    <main className="max-w-3xl mx-auto px-4 py-8 pb-nav md:pb-12">
      {/* ── Primary actions ── */}
      <p className="text-[11px] font-black uppercase tracking-widest mb-4" style={eyebrow}>Get started</p>
      <div className="grid grid-cols-2 gap-3">
        {ACTIONS.map(({ href, icon, title, desc, primary }) => (
          <Link key={href} href={href} className="block">
            <div
              className="h-full p-4 rounded-2xl transition-all hover:scale-[1.01] active:scale-[0.99]"
              style={primary
                ? { background: 'var(--accent)', border: '1px solid var(--accent)' }
                : card}
            >
              <div className="text-2xl mb-3">{icon}</div>
              <p className="text-[16px] font-black leading-tight mb-1" style={{ color: primary ? '#000' : 'var(--text-primary)' }}>{title}</p>
              <p className="text-[12.5px] leading-snug" style={{ color: primary ? 'rgba(0,0,0,.7)' : 'var(--text-secondary)' }}>{desc}</p>
            </div>
          </Link>
        ))}
      </div>

      {ownId && (
        <Link href={`/sparring/${ownId}?tab=history&log=1`} className="block mt-3">
          <div className="p-4 rounded-2xl flex items-center gap-3 transition-all active:scale-[0.99]" style={{ background: 'color-mix(in srgb, var(--accent) 12%, var(--surface))', border: '1px solid var(--accent)' }}>
            <span className="text-2xl">📝</span>
            <span className="flex-1">
              <span className="block text-[15px] font-black" style={{ color: 'var(--text-primary)' }}>Log a match</span>
              <span className="block text-[12.5px]" style={{ color: 'var(--text-secondary)' }}>Singles or doubles. Your opponent confirms, then it counts.</span>
            </span>
            <span style={{ color: 'var(--accent)', fontWeight: 900 }}>→</span>
          </div>
        </Link>
      )}

      <p className="mt-3 text-[13.5px] flex flex-wrap gap-x-5 gap-y-2">
        <Link href="/leaderboard" style={{ color: 'var(--accent)', fontWeight: 700 }}>🏆 City leaderboard →</Link>
        <Link href="/competitions" style={{ color: 'var(--accent)', fontWeight: 700 }}>🪜 Ladders, leagues &amp; tournaments →</Link>
      </p>

      {/* ── How it works ── */}
      <p className="text-[11px] font-black uppercase tracking-widest mt-10 mb-4" style={eyebrow}>How it works</p>
      <div className="space-y-3">
        {STEPS.map(s => (
          <div key={s.n} className="flex items-start gap-4 p-4 rounded-2xl" style={card}>
            <div className="w-9 h-9 rounded-full flex items-center justify-center font-black flex-shrink-0"
                 style={{ background: 'color-mix(in srgb, var(--accent) 15%, transparent)', color: 'var(--accent)' }}>{s.n}</div>
            <div>
              <p className="text-[16px] font-black" style={{ color: 'var(--text-primary)' }}>{s.t}</p>
              <p className="text-[13.5px] leading-snug mt-0.5" style={{ color: 'var(--text-secondary)' }}>{s.d}</p>
            </div>
          </div>
        ))}
      </div>

      {/* ── Example profile card (clearly labelled as an example) ── */}
      <p className="text-[11px] font-black uppercase tracking-widest mt-10 mb-4" style={eyebrow}>What a profile looks like</p>
      <div className="rounded-2xl overflow-hidden" style={card} aria-label="Example profile card">
        <div className="px-4 py-2 text-[11px] font-black uppercase tracking-widest"
             style={{ background: 'color-mix(in srgb, var(--accent) 14%, transparent)', color: 'var(--accent)' }}>
          Example profile
        </div>
        <div className="p-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full flex items-center justify-center text-2xl font-black flex-shrink-0"
                 style={{ background: 'linear-gradient(135deg,#163d29,#3bff12)', color: '#000' }}>A</div>
            <div className="min-w-0">
              <p className="text-[18px] font-black" style={{ color: 'var(--text-primary)' }}>Alex M.</p>
              <p className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>📍 Your city · Weekday evenings</p>
              <div className="flex flex-wrap gap-1.5 mt-2">
                <span className="px-2.5 py-1 rounded-full text-[11px] font-black" style={{ background: 'var(--accent)', color: '#000' }}>Intermediate</span>
                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold" style={{ border: '1px solid var(--border)', color: 'var(--text-secondary)' }}>Hard court</span>
                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold" style={{ border: '1px solid var(--border)', color: 'var(--text-secondary)' }}>Singles</span>
              </div>
            </div>
          </div>
          <p className="text-[13.5px] mt-3 leading-snug" style={{ color: 'var(--text-secondary)' }}>
            “Looking for a steady hitting partner for weekday evenings. Happy to play doubles too.”
          </p>
          <div className="grid grid-cols-3 gap-2 mt-3">
            {['📷 Photos', '🎥 Videos', '👥 Followers'].map(x => (
              <div key={x} className="rounded-xl py-3 text-center text-[12px] font-bold"
                   style={{ background: 'var(--surface-2)', color: 'var(--text-secondary)' }}>{x}</div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Levels (self-rated) ── */}
      <p className="text-[11px] font-black uppercase tracking-widest mt-10 mb-2" style={eyebrow}>Find your level</p>
      <p className="text-[13.5px] mb-3" style={{ color: 'var(--text-secondary)' }}>
        You choose your own level, so you get matched with players who suit your game.
      </p>
      <div className="flex flex-wrap gap-2">
        {LEVELS.map(l => (
          <Link key={l} href={`/sparring?level=${l.toLowerCase()}`}
                className="px-4 py-2 rounded-full text-[13px] font-bold"
                style={{ border: '1px solid var(--border)', color: 'var(--text-primary)', background: 'var(--surface)' }}>{l}</Link>
        ))}
        <Link href="/guides/tennis-levels-explained" className="px-4 py-2 rounded-full text-[13px] font-bold" style={{ color: 'var(--accent)' }}>
          Not sure? Read the guide →
        </Link>
      </div>

      {/* ── Safety ── */}
      <p className="text-[11px] font-black uppercase tracking-widest mt-10 mb-4" style={eyebrow}>Safety, built in</p>
      <div className="grid grid-cols-2 gap-3">
        {SAFETY.map(s => (
          <div key={s.t} className="p-4 rounded-2xl" style={card}>
            <div className="text-xl mb-2">{s.icon}</div>
            <p className="text-[14px] font-black leading-tight" style={{ color: 'var(--text-primary)' }}>{s.t}</p>
            <p className="text-[12.5px] leading-snug mt-1" style={{ color: 'var(--text-secondary)' }}>{s.d}</p>
          </div>
        ))}
      </div>
      <p className="text-[12.5px] mt-3" style={{ color: 'var(--text-muted)' }}>
        Meet at a public court or club the first time. TennisAce is for ages 18 and over.
      </p>

      <p className="text-center text-[12px] mt-10" style={{ color: 'var(--text-muted)' }}>
        <a href="https://instagram.com/tennisacelive" target="_blank" rel="noopener noreferrer">
          Follow us → @tennisacelive on Instagram
        </a>
      </p>
    </main>
  )
}
