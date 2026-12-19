import type { Metadata } from 'next'
import Link from 'next/link'
import { SITE } from '@/lib/site'

const BACKEND = process.env.NEXT_PUBLIC_API_URL || 'https://tennisace.onrender.com'
export const revalidate = 300
const CITIES = ['Delhi', 'Bangalore', 'Dubai', 'Barcelona']

export async function generateMetadata({ searchParams }: { searchParams: { city?: string; format?: string } }): Promise<Metadata> {
  const city = searchParams.city
  const dbl = searchParams.format === 'doubles'
  const title = city ? `Tennis ${dbl ? 'Doubles ' : ''}Leaderboard: Top Players in ${city} | TennisAce` : `Tennis ${dbl ? 'Doubles ' : 'Player '}Leaderboard | TennisAce`
  const description = city ? `Top rated recreational tennis players in ${city}, ranked from confirmed match results on TennisAce.` : 'Top rated recreational tennis players, ranked from confirmed match results on TennisAce.'
  return { title, description, alternates: { canonical: `${SITE}/leaderboard${[city ? `city=${encodeURIComponent(city)}` : '', dbl ? 'format=doubles' : ''].filter(Boolean).length ? '?' + [city ? `city=${encodeURIComponent(city)}` : '', dbl ? 'format=doubles' : ''].filter(Boolean).join('&') : ''}` }, openGraph: { title, description } }
}

export default async function Leaderboard({ searchParams }: { searchParams: { city?: string; format?: string } }) {
  const city = searchParams.city
  const dbl = searchParams.format === 'doubles'
  const qs = (c?: string, d = dbl) => { const q = [c ? `city=${encodeURIComponent(c)}` : '', d ? 'format=doubles' : ''].filter(Boolean).join('&'); return `/leaderboard${q ? '?' + q : ''}` }
  let players: any[] = []
  try {
    const r = await fetch(`${BACKEND}/match-history/leaderboard?limit=50${city ? `&city=${encodeURIComponent(city)}` : ''}${dbl ? '&format=doubles' : ''}`, { next: { revalidate: 300 } })
    if (r.ok) players = (await r.json()).players ?? []
  } catch {}

  const chip = (active: boolean): React.CSSProperties => ({ padding: '8px 16px', borderRadius: 999, fontWeight: 700, fontSize: 13, textDecoration: 'none', border: '1px solid var(--border)', background: active ? 'var(--accent)' : 'var(--surface)', color: active ? '#000' : 'var(--text)' })

  return (
    <main style={{ maxWidth: 640, margin: '0 auto', padding: '28px 18px 120px', minHeight: '100vh' }}>
      <p style={{ color: 'var(--accent)', fontSize: 11, fontWeight: 900, letterSpacing: 1.5, textTransform: 'uppercase', margin: '0 0 6px' }}>🏆 Leaderboard</p>
      <h1 style={{ color: 'var(--text)', fontSize: 30, fontWeight: 900, letterSpacing: -0.8, margin: '0 0 6px' }}>{city ? `Top ${dbl ? 'doubles ' : ''}players in ${city}` : `Top ${dbl ? 'doubles ' : ''}players`}</h1>
      <p style={{ color: 'var(--text-2)', fontSize: 14, margin: '0 0 18px' }}>Ranked by TennisAce rating. Only matches confirmed by both players count.</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
        <Link href={qs(undefined, false)} style={chip(!dbl)}>Singles</Link>
        <Link href={qs(city, true)} style={chip(dbl)}>Doubles</Link>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 20 }}>
        <Link href={qs()} style={chip(!city)}>All cities</Link>
        {CITIES.map(c => <Link key={c} href={qs(c)} style={chip(city === c)}>{c}</Link>)}
      </div>

      {players.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '40px 0', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 16 }}>
          <p style={{ fontSize: 36, margin: '0 0 8px' }}>🎾</p>
          <p style={{ color: 'var(--text)', fontWeight: 800, margin: '0 0 6px' }}>No ranked players yet</p>
          <p style={{ color: 'var(--text-2)', fontSize: 14, margin: '0 0 16px' }}>Log a match and get it confirmed to appear here.</p>
          <Link href="/sparring/create" style={{ background: 'var(--accent)', color: '#000', fontWeight: 900, borderRadius: 10, padding: '12px 22px', textDecoration: 'none' }}>Create my profile</Link>
        </div>
      ) : (
        <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {players.map(p => (
            <li key={p.id}>
              <Link href={`/sparring/${p.id}`} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', background: 'var(--surface)', border: `1px solid ${p.rank <= 3 ? 'var(--accent)' : 'var(--border)'}`, borderRadius: 14, textDecoration: 'none' }}>
                <span style={{ width: 32, fontSize: 18, fontWeight: 900, color: p.rank <= 3 ? 'var(--accent)' : 'var(--text-2)' }}>{p.rank}</span>
                <span style={{ width: 40, height: 40, borderRadius: '50%', background: p.photo_url ? `url(${p.photo_url}) center/cover` : 'var(--accent)', color: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, flexShrink: 0 }}>{!p.photo_url && (p.name ?? '?')[0]}</span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', color: 'var(--text)', fontWeight: 800, fontSize: 15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</span>
                  <span style={{ display: 'block', color: 'var(--text-2)', fontSize: 12 }}>{p.city}{p.level ? ` · ${p.level}` : ''} · {p.games} match{p.games === 1 ? '' : 'es'}</span>
                </span>
                <span style={{ textAlign: 'right' }}>
                  <span style={{ display: 'block', color: 'var(--accent)', fontWeight: 900, fontSize: 20 }}>{p.rating}</span>
                  {p.provisional && <span style={{ display: 'block', color: 'var(--text-2)', fontSize: 10 }}>provisional</span>}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </main>
  )
}
