import type { Metadata } from 'next'
import { SITE } from '@/lib/site'
import CompetitionView from '@/components/CompetitionView'
import { FORMAT_INFO } from '@/components/competition-ui'

const BACKEND = process.env.NEXT_PUBLIC_API_URL || 'https://tennisace.onrender.com'
export const revalidate = 60

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  try {
    const r = await fetch(`${BACKEND}/competitions/${params.id}`, { next: { revalidate: 60 } })
    if (r.ok) {
      const c = (await r.json()).competition
      const f = FORMAT_INFO[c.format]?.label ?? 'Competition'
      const title = `${c.name} | Tennis ${f}${c.city ? ` in ${c.city}` : ''} | TennisAce`
      const description = c.description || `${f} on TennisAce${c.city ? ` in ${c.city}` : ''}. ${c.player_count} of ${c.max_players} players. Join, play and follow the standings.`
      return { title, description, alternates: { canonical: `${SITE}/competitions/${params.id}` }, openGraph: { title, description }, robots: c.status === 'cancelled' ? { index: false } : undefined }
    }
  } catch {}
  return { title: 'Competition | TennisAce', robots: { index: false } }
}

export default function Page({ params }: { params: { id: string } }) {
  return <CompetitionView id={params.id} />
}
