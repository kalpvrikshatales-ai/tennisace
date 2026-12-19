'use client'

import { useTheme } from '@/hooks/useTheme'

export default function SparringShell({ children }: { children: React.ReactNode }) {
  const { isDark } = useTheme()
  return (
    <div className={`sparring-root${isDark ? '' : ' light'} pb-nav md:pb-0`}>
      {children}
    </div>
  )
}
