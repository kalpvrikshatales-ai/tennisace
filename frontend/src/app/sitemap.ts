import type { MetadataRoute } from 'next'
import { SITE, BACKEND } from '@/lib/site'

export const revalidate = 3600

// Cities with a community page. New cities that have profiles are added automatically below.
const CITIES = ['Delhi', 'Bangalore', 'Dubai', 'Barcelona']

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date()
  const entries: MetadataRoute.Sitemap = [
    { url: SITE,                  lastModified: now, changeFrequency: 'daily',  priority: 1.0 },
    { url: `${SITE}/sparring`,    lastModified: now, changeFrequency: 'hourly', priority: 0.9 },
    { url: `${SITE}/play`,        lastModified: now, changeFrequency: 'hourly', priority: 0.8 },
    { url: `${SITE}/community`,   lastModified: now, changeFrequency: 'daily',  priority: 0.8 },
    { url: `${SITE}/guides/find-a-tennis-partner`,  lastModified: now, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${SITE}/guides/choose-a-tennis-coach`,   lastModified: now, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${SITE}/guides/tennis-levels-explained`, lastModified: now, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${SITE}/leaderboard`,                   lastModified: now, changeFrequency: 'daily',   priority: 0.6 },
    { url: `${SITE}/competitions`,                  lastModified: now, changeFrequency: 'daily',   priority: 0.7 },
    { url: `${SITE}/privacy`,     lastModified: now, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${SITE}/terms`,       lastModified: now, changeFrequency: 'yearly', priority: 0.2 },
  ]

  const cities = new Set<string>(CITIES)
  const profiles: MetadataRoute.Sitemap = []
  try {
    const r = await fetch(`${BACKEND}/sparring/profiles?limit=500`, { next: { revalidate: 3600 } })
    if (r.ok) {
      const d = await r.json()
      for (const p of Array.isArray(d.profiles) ? d.profiles : []) {
        if (p.city) cities.add(String(p.city).trim())
        if (p.id) profiles.push({
          url: `${SITE}/sparring/${p.id}`,
          lastModified: p.updated_at ? new Date(p.updated_at) : now,
          changeFrequency: 'weekly', priority: 0.6,
        })
      }
    }
  } catch { /* sitemap still works with the static entries */ }

  const comps: MetadataRoute.Sitemap = []
  try {
    const r = await fetch(`${BACKEND}/competitions?limit=100`, { next: { revalidate: 3600 } })
    if (r.ok) for (const c of (await r.json()).competitions ?? []) comps.push({ url: `${SITE}/competitions/${c.id}`, lastModified: now, changeFrequency: 'daily', priority: 0.5 })
  } catch {}

  Array.from(cities).forEach(c =>
    entries.push({ url: `${SITE}/community/${encodeURIComponent(c)}`, lastModified: now, changeFrequency: 'daily', priority: 0.8 }))
  return [...entries, ...comps, ...profiles]
}
