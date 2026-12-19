'use client'

import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { useAuth } from '@/components/AuthProvider'

// Three destinations, nothing else: Discover · Community · Profile.
const DiscoverIcon = (a: boolean) => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"
    style={{ color: a ? 'var(--accent)' : 'currentColor' }}>
    <circle cx="11" cy="11" r="7" opacity={a ? 1 : 0.45} />
    <path d="M20 20l-3.5-3.5" opacity={a ? 1 : 0.45} />
  </svg>
)
const CommunityIcon = (a: boolean) => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"
    style={{ color: a ? 'var(--accent)' : 'currentColor' }}>
    <circle cx="9" cy="8" r="3" opacity={a ? 1 : 0.45} />
    <path d="M2 21v-1a6 6 0 0112 0v1" opacity={a ? 1 : 0.45} />
    <path d="M16 11a3 3 0 100-6M14 21v-1a6 6 0 00-2.5-4.87" opacity={a ? 0.7 : 0.3} />
  </svg>
)

// Pages where a tab bar would get in the way (sign-in / onboarding / editing).
const HIDE_ON = ['/sparring/create', '/sparring/login', '/sparring/edit', '/sparring/chat', '/auth', '/delete-account']

export default function BottomNav() {
  const pathname = usePathname()
  const { user, profile } = useAuth()
  const [ownId, setOwnId] = useState<string | null>(null)

  useEffect(() => { setOwnId(localStorage.getItem('sparring_profile_id')) }, [pathname, user])

  if (HIDE_ON.some(p => pathname === p || pathname.startsWith(p + '/'))) return null

  const signedIn = !!(ownId || user)
  const profileHref = ownId ? `/sparring/${ownId}` : user ? '/sparring/create' : '/sparring/login'

  const isProfile =
    pathname === '/profile' || pathname === '/sparring/profile' ||
    pathname.startsWith('/sparring/my-requests') ||
    (!!ownId && pathname === `/sparring/${ownId}`)
  const isCommunity = pathname === '/community' || pathname.startsWith('/community/')
  const isDiscover  = !isProfile && !isCommunity &&
    (pathname === '/' || pathname.startsWith('/sparring') || pathname.startsWith('/play') || pathname.startsWith('/p/'))

  const avatar = user?.user_metadata?.avatar_url as string | undefined
  const name = (profile?.full_name || user?.email || '?') as string

  const tabs = [
    { href: '/sparring', label: 'Discover', active: isDiscover, icon: DiscoverIcon(isDiscover) },
    { href: '/community', label: 'Community', active: isCommunity, icon: CommunityIcon(isCommunity) },
    {
      href: profileHref, label: signedIn ? 'Profile' : 'Sign in', active: isProfile,
      icon: avatar ? (
        <Image src={avatar} alt="" width={26} height={26} className="w-[26px] h-[26px] rounded-full object-cover border-2"
          style={{ borderColor: isProfile ? 'var(--accent)' : 'transparent' }} />
      ) : (
        <div className="w-[26px] h-[26px] rounded-full flex items-center justify-center text-[10px] font-black"
          style={{ background: isProfile ? 'var(--accent)' : 'var(--surface-2)', color: isProfile ? '#000' : 'var(--text-muted)' }}>
          {signedIn ? name.slice(0, 2).toUpperCase() : (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="8" r="4" /><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" /></svg>
          )}
        </div>
      ),
    },
  ]

  return (
    <nav aria-label="Main" className="fixed bottom-0 left-0 right-0 z-30 bottom-nav safe-bottom md:hidden"
      style={{ background: 'var(--surface)', borderTop: '1px solid var(--border)' }}>
      <div className="flex items-stretch justify-around px-2 pt-2 pb-2">
        {tabs.map(t => (
          <Link key={t.label} href={t.href} aria-current={t.active ? 'page' : undefined}
            className="flex flex-col items-center justify-center gap-1 flex-1 min-h-[58px] relative transition-all active:scale-95">
            {t.active && <span className="absolute inset-x-4 inset-y-0 rounded-2xl" style={{ background: 'color-mix(in srgb, var(--accent) 12%, transparent)' }} />}
            <div className="relative z-10">{t.icon}</div>
            <span className="text-[11px] font-bold z-10" style={{ color: t.active ? 'var(--accent)' : 'var(--text-muted)' }}>{t.label}</span>
          </Link>
        ))}
      </div>
    </nav>
  )
}
