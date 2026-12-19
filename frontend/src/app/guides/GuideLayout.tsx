import Link from 'next/link'
import { SITE } from '@/lib/site'

export type Section = { h: string; p: string[] }

export function guideMeta(path: string, title: string, description: string) {
  const url = `${SITE}/guides/${path}`
  return {
    title: `${title} | TennisAce`, description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: 'article' as const },
  }
}

export default function GuideLayout({ path, title, intro, sections }: { path: string; title: string; intro: string; sections: Section[] }) {
  const ld = {
    '@context': 'https://schema.org', '@type': 'Article', headline: title, description: intro,
    mainEntityOfPage: `${SITE}/guides/${path}`, publisher: { '@type': 'Organization', name: 'TennisAce', url: SITE },
  }
  return (
    <main style={{ maxWidth: 700, margin: '0 auto', padding: '28px 22px 120px', color: 'var(--text-2)', minHeight: '100vh', background: 'var(--bg)' }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
      <nav aria-label="Breadcrumb" style={{ fontSize: 13, marginBottom: 18 }}>
        <Link href="/" style={{ color: 'var(--text-2)', textDecoration: 'none' }}>Home</Link> / <span>Guides</span>
      </nav>
      <h1 style={{ color: 'var(--text)', fontSize: 'clamp(28px,5vw,38px)', fontWeight: 900, letterSpacing: -0.8, lineHeight: 1.12, margin: '0 0 14px' }}>{title}</h1>
      <p style={{ fontSize: 18, lineHeight: 1.65, margin: '0 0 28px' }}>{intro}</p>
      {sections.map(s => (
        <section key={s.h}>
          <h2 style={{ color: 'var(--text)', fontSize: 22, fontWeight: 800, letterSpacing: -0.3, margin: '30px 0 10px' }}>{s.h}</h2>
          {s.p.map(t => <p key={t} style={{ fontSize: 16, lineHeight: 1.75, margin: '0 0 14px' }}>{t}</p>)}
        </section>
      ))}
      <div style={{ marginTop: 40, padding: 22, borderRadius: 14, border: '1px solid var(--border)', background: 'var(--surface)' }}>
        <p style={{ color: 'var(--text)', fontWeight: 800, fontSize: 18, margin: '0 0 6px' }}>Ready to play?</p>
        <p style={{ margin: '0 0 14px', fontSize: 15 }}>Create a free profile, add a photo, and invite someone near you to hit.</p>
        <Link href="/sparring/create" style={{ display: 'inline-block', background: 'var(--accent)', color: '#000', fontWeight: 900, padding: '12px 22px', borderRadius: 10, textDecoration: 'none' }}>Join TennisAce →</Link>
        <Link href="/sparring" style={{ marginLeft: 14, color: 'var(--accent)', fontWeight: 700, fontSize: 14 }}>Browse players</Link>
      </div>
    </main>
  )
}
