import type { Metadata } from 'next'
import CityProgressClient from './CityProgressClient'
import CityContent from './CityContent'
import { SITE } from '@/lib/site'

const BACKEND = process.env.NEXT_PUBLIC_API_URL || 'https://tennisace.onrender.com'

export const revalidate = 300

async function getCityData(city: string) {
  try {
    const res = await fetch(`${BACKEND}/sparring/city-progress/${encodeURIComponent(city)}`, {
      next: { revalidate: 300 },
    })
    if (!res.ok) return null
    return await res.json()
  } catch {
    return null
  }
}

export async function generateMetadata({ params }: { params: { city: string } }): Promise<Metadata> {
  const city = decodeURIComponent(params.city)
  const data = await getCityData(city)
  const count = data ? (data.player_count + data.coach_count) : 0
  const title = `Tennis Partners & Coaches in ${city} | TennisAce`
  const description = count > 0
    ? `Find tennis partners and coaches in ${city}. ${count} players and coaches are already on TennisAce — see their profiles, photos and availability, and send a hitting invite.`
    : `Find tennis partners and coaches in ${city}. Be among the first on TennisAce — create a free profile, share photos and videos of your game, and get invites from local players.`
  return {
    title,
    description,
    alternates: { canonical: `${SITE}/community/${encodeURIComponent(city)}` },
    openGraph: { title, description, url: `${SITE}/community/${encodeURIComponent(city)}` },
  }
}

export default async function CityProgressPage({ params }: { params: { city: string } }) {
  const city = decodeURIComponent(params.city)
  const data = await getCityData(city)
  return (
    <>
      <CityProgressClient city={city} initialData={data} />
      <CityContent city={city} />
    </>
  )
}
