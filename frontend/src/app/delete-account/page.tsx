import type { Metadata } from 'next'
import Link from 'next/link'
import DeleteAccount from '@/components/DeleteAccount'

export const metadata: Metadata = {
  title: 'Delete your account — TennisAce',
  description: 'Permanently delete your TennisAce account and data.',
}

export default function DeleteAccountPage() {
  return (
    <main style={{ maxWidth: 560, margin: '0 auto', padding: '32px 20px 100px', minHeight: '100vh', background: 'var(--bg)' }}>
      <Link href="/" style={{ color: 'var(--text-secondary)', fontSize: 14, textDecoration: 'none' }}>← Back</Link>
      <h1 style={{ color: 'var(--text)', fontSize: 28, fontWeight: 900, margin: '20px 0 8px' }}>Delete your account</h1>
      <DeleteAccount />
    </main>
  )
}
