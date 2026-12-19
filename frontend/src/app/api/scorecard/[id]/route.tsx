import { ImageResponse } from 'next/og'
import type { NextRequest } from 'next/server'

export const runtime = 'edge'
const BACKEND = process.env.NEXT_PUBLIC_API_URL || 'https://tennisace.onrender.com'
const GREEN = '#3bff12'

function Avatar({ p, size, win }: { p: any; size: number; win: boolean }) {
  const border = win ? `6px solid ${GREEN}` : '6px solid #2a3a52'
  return p.photo_url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={p.photo_url} width={size} height={size} alt="" style={{ borderRadius: size, objectFit: 'cover', border }} />
  ) : (
    <div style={{ width: size, height: size, borderRadius: size, background: GREEN, color: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: size / 2, fontWeight: 700, border }}>
      {(p.name ?? '?')[0]?.toUpperCase()}
    </div>
  )
}

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const r = await fetch(`${BACKEND}/match-history/card/${params.id}`)
  if (!r.ok) return new Response('Match not found', { status: 404 })
  const m = await r.json()
  const story = req.nextUrl.searchParams.get('fmt') !== 'square'
  const W = 1080, H = story ? 1920 : 1080
  const p1win = m.winner === 'p1', p2win = m.winner === 'p2'
  const sets: [number, number][] = m.sets ?? []
  const date = m.played_at ? new Date(m.played_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''
  const doubles = m.format === 'doubles'
  const team1: any[] = m.team1?.length ? m.team1 : [m.player1]
  const team2: any[] = m.team2?.length ? m.team2 : [m.player2]
  const av = doubles ? (story ? 120 : 104) : (story ? 170 : 150)

  const Row = ({ team, win, idx }: { team: any[]; win: boolean; idx: 0 | 1 }) => (
    <div style={{ display: 'flex', alignItems: 'center', width: '100%', background: win ? 'rgba(59,255,18,0.10)' : 'rgba(255,255,255,0.04)', border: win ? `2px solid ${GREEN}` : '2px solid #1e2c42', borderRadius: 36, padding: story ? '34px 40px' : '24px 32px' }}>
      <div style={{ display: 'flex' }}>
        {team.map((p, i) => <div key={i} style={{ display: 'flex', marginLeft: i ? -28 : 0 }}><Avatar p={p} size={av} win={win} /></div>)}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', marginLeft: 28, flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', fontSize: doubles ? (story ? 36 : 32) : (story ? 44 : 40), fontWeight: 700, color: '#fff' }}>
          {win ? '🏆 ' : ''}{doubles ? team.map(p => (p.name ?? '').split(' ')[0].slice(0, 12)).join(' & ') : (team[0].name ?? '').slice(0, 16)}
        </div>
        <div style={{ display: 'flex', fontSize: story ? 26 : 28, color: '#8aa4c8', marginTop: 6 }}>
          {doubles ? 'Doubles' : `${team[0].city ?? ''}${team[0].city ? ' · ' : ''}Rating ${team[0].rating}`}
        </div>
      </div>
      <div style={{ display: 'flex' }}>
        {sets.map((s, i) => {
          const g = s[idx], o = s[1 - idx]
          return <div key={i} style={{ display: 'flex', justifyContent: 'center', width: story ? 104 : 92, fontSize: story ? 80 : 68, fontWeight: 700, color: g > o ? '#fff' : '#5b6f8f' }}>{g}</div>
        })}
      </div>
    </div>
  )

  return new ImageResponse(
    (
      <div style={{ width: W, height: H, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between', padding: story ? '110px 70px' : '70px 60px', background: 'linear-gradient(160deg, #0a0f1a 0%, #0f2a1c 55%, #163d29 100%)', color: '#fff' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <div style={{ display: 'flex', fontSize: story ? 58 : 46, fontWeight: 700 }}>Tennis<span style={{ color: GREEN }}>Ace</span></div>
          <div style={{ display: 'flex', fontSize: 28, letterSpacing: 8, color: '#8aa4c8', marginTop: 14 }}>MATCH RESULT</div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 28, width: '100%' }}>
          <Row team={team1} win={p1win} idx={0} />
          <Row team={team2} win={p2win} idx={1} />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <div style={{ display: 'flex', fontSize: story ? 64 : 48, fontWeight: 700, color: GREEN }}>
            {(p1win ? team1 : p2win ? team2 : [{ name: 'Draw' }]).map((p: any) => (p.name ?? '').split(' ')[0]).join(' & ')} won {m.score}
          </div>
          <div style={{ display: 'flex', fontSize: 30, color: '#8aa4c8', marginTop: 16 }}>
            {[m.surface ? String(m.surface).toUpperCase() : null, date].filter(Boolean).join('  ·  ')}
          </div>
          <div style={{ display: 'flex', fontSize: 30, color: '#fff', marginTop: story ? 70 : 30, padding: '16px 36px', border: `2px solid ${GREEN}`, borderRadius: 60 }}>
            Log yours at tennisace.live
          </div>
        </div>
      </div>
    ),
    { width: W, height: H, headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=86400' } },
  )
}
