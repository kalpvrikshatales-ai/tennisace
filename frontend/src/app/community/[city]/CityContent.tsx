import Link from 'next/link'

type CityInfo = { intro: string; notes: string[]; faq: { q: string; a: string }[] }

// Only facts we are confident about. No invented court names, prices or statistics.
const INFO: Record<string, CityInfo> = {
  bangalore: {
    intro: "Bangalore's mild climate makes it one of India's easiest cities to play tennis in all year, and the city has a large, growing community of recreational players, club members and coaches.",
    notes: [
      'Most of the year is comfortable for outdoor tennis; heavy monsoon rain (roughly June to September) can cancel sessions, so many players keep an indoor or covered-court backup.',
      'Mornings and evenings are the most popular times, so being flexible on timing makes it easier to find someone to hit with.',
      'The city has a mix of club courts, apartment-complex courts and academies, which is why listing your area on your profile helps partners nearby find you.',
    ],
    faq: [
      { q: 'How do I find a tennis partner in Bangalore?', a: 'Create a free TennisAce profile with your area, level and the days you can play, then browse players nearby and send a hitting invite. Once they accept you can chat in the app and agree a court and time.' },
      { q: 'Can I find a tennis coach in Bangalore on TennisAce?', a: 'Yes. Coaches can list their profile, location and availability so players in Bangalore can find and contact them directly.' },
      { q: 'Is it free to use?', a: 'Yes. Creating a profile, finding partners and chatting are free for now.' },
    ],
  },
  delhi: {
    intro: 'Delhi NCR is one of the biggest tennis markets in India, with players, coaches and academies spread across Delhi, Gurugram, Noida and the surrounding areas.',
    notes: [
      'The best playing season is roughly October to March. Summer afternoons (about May to June) are very hot, so most people play early morning or after sunset.',
      'In winter, morning fog and poor air quality on some days can make outdoor play unpleasant, so having a flexible schedule or an indoor option helps.',
      'The region is large and traffic is heavy, so listing your area on your profile matters. It lets you find partners a short ride away instead of across the city.',
    ],
    faq: [
      { q: 'How do I find a tennis partner in Delhi?', a: 'Create a free TennisAce profile with your area, level and the days you can play, then browse players nearby and send a hitting invite. Once they accept you can chat in the app and agree a court and time.' },
      { q: 'Does this cover Gurgaon and Noida too?', a: 'Yes. Delhi NCR players, including Gurugram, Noida, Faridabad and Ghaziabad, appear together on the Delhi leaderboard and in Delhi competitions. Put your own area on your profile so nearby players can find you.' },
      { q: 'Can I find a tennis coach in Delhi on TennisAce?', a: 'Yes. Coaches can list their profile, location, fees and availability so players in Delhi can find and contact them directly.' },
      { q: 'Can I run a tennis ladder or league for my club in Delhi?', a: 'Yes. Anyone can create a ladder, league or knockout tournament on TennisAce. Players join with one tap, and results are confirmed by both players.' },
    ],
  },
  dubai: {
    intro: 'Dubai has a strong tennis culture, with year-round play on hard courts and a busy calendar of local and international events.',
    notes: [
      'In the summer months the heat makes early morning or late evening the practical times to play outdoors; many players switch to indoor or floodlit courts.',
      'Hard courts are the most common surface, so partners with a similar level and schedule are what matter most.',
      'A large international population means players of many levels are looking for regular hitting partners.',
    ],
    faq: [
      { q: 'How do I find a tennis partner in Dubai?', a: 'Create a free TennisAce profile with your area, level and availability, browse players near you, and send a hitting invite. Chat opens once they accept.' },
      { q: 'What is the best time to play tennis in Dubai?', a: 'In summer, early morning and late evening are the most comfortable times for outdoor courts. Winter allows play throughout the day.' },
      { q: 'Can coaches list themselves?', a: 'Yes. Coaches can create a profile with their level and availability so players can contact them.' },
    ],
  },
  barcelona: {
    intro: 'Barcelona is one of Europe’s great tennis cities, with a long clay-court tradition and plenty of clubs and public courts.',
    notes: [
      'Clay is the traditional surface here, which suits longer rallies and players building consistency.',
      'The climate allows outdoor play for much of the year, with spring and autumn especially popular.',
      'Both local players and visitors look for hitting partners, so mentioning your level and flexibility helps.',
    ],
    faq: [
      { q: 'How do I find a tennis partner in Barcelona?', a: 'Create a free TennisAce profile with your level and availability, browse players nearby, and send a hitting invite. You can chat once they accept.' },
      { q: 'Is TennisAce free?', a: 'Yes, finding partners and chatting are free for now.' },
    ],
  },
}

const GENERIC: CityInfo = {
  intro: 'Find hitting partners, practice matches and coaches near you, and share photos and videos of your game.',
  notes: [
    'Add your area, level and the days you can play so nearby players can find you.',
    'Photos and short videos help partners see how you play before they invite you.',
  ],
  faq: [
    { q: 'How do I find a tennis partner here?', a: 'Create a free TennisAce profile, browse players near you and send a hitting invite. Chat opens once they accept.' },
    { q: 'Is my city live yet?', a: 'If there are few players here yet, join the waitlist and we will let you know as the community grows.' },
  ],
}

export default function CityContent({ city }: { city: string }) {
  const info = INFO[city.toLowerCase()] ?? GENERIC
  const ld = {
    '@context': 'https://schema.org', '@type': 'FAQPage',
    mainEntity: info.faq.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  }
  return (
    <section style={{ maxWidth: 720, margin: '0 auto', padding: '8px 24px 120px', color: 'var(--text-2)' }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
      <h2 style={{ color: 'var(--text)', fontSize: 24, fontWeight: 900, letterSpacing: -0.4, margin: '0 0 10px' }}>
        Playing tennis in {city}
      </h2>
      <p style={{ fontSize: 16, lineHeight: 1.7, margin: '0 0 16px' }}>{info.intro}</p>
      <ul style={{ margin: '0 0 28px', paddingLeft: 20, lineHeight: 1.7, fontSize: 15 }}>
        {info.notes.map(n => <li key={n} style={{ marginBottom: 6 }}>{n}</li>)}
      </ul>
      <h3 style={{ color: 'var(--text)', fontSize: 18, fontWeight: 800, margin: '0 0 8px' }}>Questions about tennis in {city}</h3>
      {info.faq.map(f => (
        <details key={f.q} style={{ borderTop: '1px solid var(--border)', padding: '14px 0' }}>
          <summary style={{ cursor: 'pointer', color: 'var(--text)', fontWeight: 700, fontSize: 15 }}>{f.q}</summary>
          <p style={{ margin: '10px 0 0', fontSize: 15, lineHeight: 1.65 }}>{f.a}</p>
        </details>
      ))}
      <p style={{ marginTop: 28, fontSize: 14 }}>
        New to finding a partner? Read our guides:{' '}
        <Link href="/guides/find-a-tennis-partner" style={{ color: 'var(--accent)', fontWeight: 700 }}>how to find a tennis partner</Link>,{' '}
        <Link href="/guides/choose-a-tennis-coach" style={{ color: 'var(--accent)', fontWeight: 700 }}>how to choose a coach</Link> and{' '}
        <Link href="/guides/tennis-levels-explained" style={{ color: 'var(--accent)', fontWeight: 700 }}>tennis levels explained</Link>.
      </p>
    </section>
  )
}
