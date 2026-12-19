import type { Metadata } from 'next'
import Link from 'next/link'
import { SITE } from '@/lib/site'

const BACKEND = process.env.NEXT_PUBLIC_API_URL || 'https://tennisace.onrender.com'
export const revalidate = 300

const teamName = (t: any[] | undefined, fallback: any) => (t?.length ? t : [fallback]).map(p => p?.name).join(' & ')

async function getCard(id: string) {
  try {
    const r = await fetch(`${BACKEND}/match-history/card/${id}`, { next: { revalidate: 300 } })
    return r.ok ? await r.json() : null
  } catch { return null }
}

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const m = await getCard(params.id)
  if (!m) return { title: 'Match | TennisAce', robots: { index: false } }
  const a = teamName(m.team1, m.player1), b = teamName(m.team2, m.player2)
  const title = `${a} vs ${b} ${m.score} | TennisAce`
  const description = `${m.winner === 'p1' ? a : b} won ${m.score}. Log and share your tennis matches on TennisAce.`
  const img = `${SITE}/api/scorecard/${params.id}?fmt=square`
  return { title, description, alternates: { canonical: `${SITE}/match/${params.id}` }, openGraph: { title, description, images: [img] }, twitter: { card: 'summary_large_image', title, description, images: [img] } }
}

export default async function MatchPage({ params }: { params: { id: string } }) {
  const m = await getCard(params.id)
  if (!m) return <main style={{ padding: 32, color: 'var(--text-2)' }}>Match not found. <Link href="/" style={{ color: 'var(--accent)' }}>TennisAce →</Link></main>
  return (
    <main style={{ maxWidth: 560, margin: '0 auto', padding: '24px 20px 120px', minHeight: '100vh' }}>
      <h1 style={{ color: 'var(--text)', fontSize: 24, fontWeight: 900, letterSpacing: -0.5, margin: '0 0 16px' }}>{teamName(m.team1, m.player1)} vs {teamName(m.team2, m.player2)}</h1>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/api/scorecard/${params.id}?fmt=square`} alt={`Scorecard: ${teamName(m.team1, m.player1)} vs ${teamName(m.team2, m.player2)} ${m.score}`} style={{ width: '100%', borderRadius: 16, border: '1px solid var(--border)' }} />
      <p style={{ color: 'var(--text-2)', fontSize: 15, lineHeight: 1.6, margin: '18px 0' }}>Track your own matches, rating and head-to-head record, and share scorecards like this one.</p>
      <Link href="/sparring/create" style={{ display: 'block', textAlign: 'center', background: 'var(--accent)', color: '#000', fontWeight: 900, borderRadius: 12, padding: 15, textDecoration: 'none' }}>Join TennisAce →</Link>
      <p style={{ textAlign: 'center', marginTop: 14 }}><Link href="/leaderboard" style={{ color: 'var(--accent)', fontWeight: 700, fontSize: 14 }}>See the leaderboard</Link></p>
    </main>
  )
}
