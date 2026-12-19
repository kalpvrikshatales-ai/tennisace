import type { Metadata } from 'next'
import { SITE, BACKEND } from '@/lib/site'

async function getProfile(id: string) {
  try {
    const r = await fetch(`${BACKEND}/sparring/profiles/${id}`, { next: { revalidate: 300 } })
    return r.ok ? await r.json() : null
  } catch { return null }
}

const cap = (s?: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '')

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const p = await getProfile(params.id)
  if (!p) return { title: 'Tennis player | TennisAce', robots: { index: false } }
  const role = p.profile_type === 'coach' || p.role === 'coach' ? 'coach' : 'player'
  const where = [p.city, p.country].filter(Boolean).join(', ')
  const title = `${p.name} — Tennis ${role === 'coach' ? 'Coach' : 'Player'}${p.city ? ` in ${p.city}` : ''} | TennisAce`
  const description = (p.bio && String(p.bio).trim().slice(0, 150)) ||
    `${p.name} is ${p.level ? `a ${p.level} ` : 'a '}tennis ${role}${where ? ` in ${where}` : ''}. See photos, videos and availability, then send a hitting invite on TennisAce.`
  const url = `${SITE}/sparring/${params.id}`
  return {
    title, description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: 'profile', images: p.photo_url ? [{ url: p.photo_url }] : undefined },
    twitter: { card: p.photo_url ? 'summary_large_image' : 'summary', title, description, images: p.photo_url ? [p.photo_url] : undefined },
  }
}

export default async function ProfileLayout({ children, params }: { children: React.ReactNode; params: { id: string } }) {
  const p = await getProfile(params.id)
  const ld = p && {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: p.name,
    url: `${SITE}/sparring/${params.id}`,
    image: p.photo_url || undefined,
    description: p.bio || undefined,
    jobTitle: p.profile_type === 'coach' ? 'Tennis coach' : 'Tennis player',
    address: p.city ? { '@type': 'PostalAddress', addressLocality: p.city, addressCountry: p.country || undefined } : undefined,
    knowsAbout: ['Tennis', ...(p.level ? [`${cap(p.level)} level tennis`] : [])],
  }
  return (
    <>
      {ld && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />}
      {children}
    </>
  )
}
