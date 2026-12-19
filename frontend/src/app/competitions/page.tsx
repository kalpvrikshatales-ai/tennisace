import type { Metadata } from 'next'
import Link from 'next/link'
import { SITE } from '@/lib/site'
import SparringShell from '@/app/sparring/SparringShell'
import MyCompetitions from '@/components/MyCompetitions'
import { FORMAT_INFO, STATUS_LABEL } from '@/components/competition-ui'

const BACKEND = process.env.NEXT_PUBLIC_API_URL || 'https://tennisace.onrender.com'
export const revalidate = 60
const CITIES = ['Delhi', 'Bangalore', 'Dubai', 'Barcelona']

export async function generateMetadata({ searchParams }: { searchParams: { city?: string; format?: string } }): Promise<Metadata> {
  const { city, format } = searchParams
  const what = format && FORMAT_INFO[format] ? FORMAT_INFO[format].label.toLowerCase() + 's' : 'ladders, leagues and tournaments'
  const title = city ? `Tennis ${what} in ${city} | TennisAce` : `Tennis ${what} near you | TennisAce`
  const description = `Join or run a tennis ladder, league or knockout tournament${city ? ` in ${city}` : ''}. Results are confirmed by both players and feed live standings and ratings.`
  return { title, description, alternates: { canonical: `${SITE}/competitions` }, openGraph: { title, description } }
}

export default async function Competitions({ searchParams }: { searchParams: { city?: string; format?: string } }) {
  const { city, format } = searchParams
  let list: any[] = []
  try {
    const q = new URLSearchParams()
    if (city) q.set('city', city)
    if (format) q.set('format', format)
    const r = await fetch(`${BACKEND}/competitions?${q}`, { next: { revalidate: 60 } })
    if (r.ok) list = (await r.json()).competitions ?? []
  } catch {}

  const href = (c?: string, f?: string) => { const q = [c ? `city=${encodeURIComponent(c)}` : '', f ? `format=${f}` : ''].filter(Boolean).join('&'); return `/competitions${q ? '?' + q : ''}` }
  const chip = (on: boolean): React.CSSProperties => ({ padding: '8px 14px', borderRadius: 999, fontWeight: 700, fontSize: 13, textDecoration: 'none', border: '1px solid var(--sr-border)', background: on ? 'var(--accent)' : 'var(--sr-card)', color: on ? '#000' : 'var(--sr-text)' })

  return (
    <SparringShell>
      <main style={{ maxWidth: 680, margin: '0 auto', padding: '24px 18px 110px', minHeight: '100vh' }}>
        <Link href="/" style={{ color: 'var(--sr-muted)', fontSize: 13, textDecoration: 'none' }}>← Home</Link>
        <p style={{ color: 'var(--accent)', fontSize: 11, fontWeight: 900, letterSpacing: 1.5, textTransform: 'uppercase', margin: '14px 0 6px' }}>🏆 Competitions</p>
        <h1 style={{ color: 'var(--sr-text)', fontSize: 30, fontWeight: 900, letterSpacing: -0.8, margin: '0 0 6px' }}>Ladders, leagues and tournaments</h1>
        <p style={{ color: 'var(--sr-muted)', fontSize: 14, lineHeight: 1.5, margin: '0 0 16px' }}>
          Join one in your city, or run your own for your club, academy or friends. Every result is confirmed by both players and updates the standings and ratings.
        </p>
        <Link href="/competitions/new" style={{ display: 'block', textAlign: 'center', background: 'var(--accent)', color: '#000', fontWeight: 900, borderRadius: 12, padding: 14, textDecoration: 'none', marginBottom: 22 }}>
          + Create a competition
        </Link>

        <MyCompetitions />

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
          <Link href={href(city)} style={chip(!format)}>All types</Link>
          {Object.entries(FORMAT_INFO).map(([k, v]) => <Link key={k} href={href(city, k)} style={chip(format === k)}>{v.icon} {v.label}</Link>)}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 18 }}>
          <Link href={href(undefined, format)} style={chip(!city)}>All cities</Link>
          {CITIES.map(c => <Link key={c} href={href(c, format)} style={chip(city === c)}>{c}</Link>)}
        </div>

        {list.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '36px 18px', background: 'var(--sr-card)', border: '1px solid var(--sr-border)', borderRadius: 16 }}>
            <p style={{ fontSize: 36, margin: '0 0 8px' }}>🏆</p>
            <p style={{ color: 'var(--sr-text)', fontWeight: 800, margin: '0 0 6px' }}>No competitions here yet</p>
            <p style={{ color: 'var(--sr-muted)', fontSize: 14, margin: 0 }}>Be the first. Start a ladder for your club or a knockout for your friends.</p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {list.map(c => (
              <Link key={c.id} href={`/competitions/${c.id}`} style={{ display: 'block', textDecoration: 'none', background: 'var(--sr-card)', border: '1px solid var(--sr-border)', borderRadius: 14, padding: '14px 16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                  <span style={{ color: 'var(--sr-text)', fontWeight: 900, fontSize: 16 }}>{FORMAT_INFO[c.format]?.icon} {c.name}</span>
                  <span style={{ fontSize: 11, fontWeight: 800, padding: '3px 9px', borderRadius: 999, background: c.status === 'active' ? 'color-mix(in srgb, var(--accent) 18%, transparent)' : 'var(--sr-input)', color: c.status === 'active' ? 'var(--accent)' : 'var(--sr-muted)', whiteSpace: 'nowrap' }}>{STATUS_LABEL[c.status]}</span>
                </div>
                <p style={{ color: 'var(--sr-muted)', fontSize: 13, margin: '6px 0 0' }}>
                  {FORMAT_INFO[c.format]?.label}{c.city ? ` · ${c.city}` : ''} · {c.player_count}/{c.max_players} players{c.organizer?.name ? ` · by ${c.organizer.name}` : ''}
                </p>
              </Link>
            ))}
          </div>
        )}

        <section style={{ marginTop: 34 }}>
          <h2 style={{ color: 'var(--sr-text)', fontSize: 18, fontWeight: 800, margin: '0 0 12px' }}>Pick the right format</h2>
          {Object.values(FORMAT_INFO).map(f => (
            <p key={f.label} style={{ color: 'var(--sr-muted)', fontSize: 14, lineHeight: 1.55, margin: '0 0 10px' }}><b style={{ color: 'var(--sr-text)' }}>{f.icon} {f.label}.</b> {f.blurb}</p>
          ))}
        </section>
      </main>
    </SparringShell>
  )
}
