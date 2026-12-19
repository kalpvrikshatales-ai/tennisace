import Link from 'next/link'

const CITIES = ['Delhi', 'Bangalore', 'Dubai', 'Barcelona']

const FAQ = [
  { q: 'How do I find a tennis partner near me?',
    a: 'Create a free TennisAce profile with your city, level and the times you can play. Browse players near you, send a hitting invite, and once they accept you can chat in the app to agree on a court and time.' },
  { q: 'Is TennisAce free?',
    a: 'Yes. Creating a profile, finding partners and chatting are free for now.' },
  { q: 'Can I find a tennis coach on TennisAce?',
    a: 'Yes. Coaches list their profile, level, location and availability so players nearby can find and contact them.' },
  { q: 'Which cities is TennisAce available in?',
    a: 'TennisAce is live in Delhi NCR, Bangalore, Dubai and Barcelona and growing. If your city is not listed yet, join the waitlist and we will let you know when we arrive.' },
  { q: 'Can I share photos and videos of my game?',
    a: 'Yes. Add photos and short videos to your profile so partners can see how you play before they invite you.' },
]

const ld = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: FAQ.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
}

export default function HomeSeoContent() {
  return (
    <section aria-labelledby="seo-h2" style={{ maxWidth: 760, margin: '0 auto', padding: '8px 24px 120px', color: 'var(--text-2)' }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
      <h2 id="seo-h2" style={{ color: 'var(--text)', fontSize: 26, fontWeight: 900, letterSpacing: -0.5, margin: '0 0 12px' }}>
        Find tennis partners and coaches near you
      </h2>
      <p style={{ fontSize: 16, lineHeight: 1.7, margin: '0 0 20px' }}>
        TennisAce connects tennis players with hitting partners, practice matches and coaches in their city.
        Build a profile, share photos and videos of your game, follow players you like, and invite someone to play.
      </p>
      <p style={{ fontSize: 15, margin: '0 0 28px' }}>
        Find a tennis partner in{' '}
        {CITIES.map((c, i) => (
          <span key={c}>
            <Link href={`/community/${c}`} style={{ color: 'var(--accent)', fontWeight: 700 }}>{c}</Link>
            {i < CITIES.length - 1 ? ', ' : ''}
          </span>
        ))}
        {' '}— or <Link href="/community" style={{ color: 'var(--accent)', fontWeight: 700 }}>join the waitlist for your city</Link>.
      </p>
      <p style={{ fontSize: 15, margin: '0 0 28px' }}>
        Guides:{' '}
        <Link href="/guides/find-a-tennis-partner" style={{ color: 'var(--accent)', fontWeight: 700 }}>how to find a tennis partner</Link>,{' '}
        <Link href="/guides/choose-a-tennis-coach" style={{ color: 'var(--accent)', fontWeight: 700 }}>how to choose a coach</Link>,{' '}
        <Link href="/guides/tennis-levels-explained" style={{ color: 'var(--accent)', fontWeight: 700 }}>tennis levels explained</Link>.
      </p>
      <h3 style={{ color: 'var(--text)', fontSize: 18, fontWeight: 800, margin: '0 0 12px' }}>Frequently asked questions</h3>
      {FAQ.map(f => (
        <details key={f.q} style={{ borderTop: '1px solid var(--border)', padding: '14px 0' }}>
          <summary style={{ cursor: 'pointer', color: 'var(--text)', fontWeight: 700, fontSize: 15 }}>{f.q}</summary>
          <p style={{ margin: '10px 0 0', fontSize: 15, lineHeight: 1.65 }}>{f.a}</p>
        </details>
      ))}
    </section>
  )
}
