import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { createHash, createHmac } from 'crypto'

// Same format/key as backend/app/services/auth.py — verified there with no extra secret to manage.
function mintToken(email: string, days = 60): string {
  const key = createHash('sha256').update('tennisace-session|' + process.env.SUPABASE_SERVICE_ROLE_KEY!).digest()
  const payload = Buffer.from(JSON.stringify({ email: email.toLowerCase(), exp: Math.floor(Date.now() / 1000) + days * 86400 })).toString('base64url')
  const sig = createHmac('sha256', key).update(`ta1.${payload}`).digest('hex')
  return `ta1.${payload}.${sig}`
}

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
)

export async function POST(req: NextRequest) {
  try {
    const { email, otp } = await req.json()

    if (!email || !otp) {
      return NextResponse.json({ verified: false, error: 'Email and OTP are required' }, { status: 400 })
    }

    // Brute-force guard: max 5 wrong guesses per email per 15 minutes (each failure leaves a marker row)
    const since = new Date(Date.now() - 15 * 60 * 1000).toISOString()
    const { count: fails } = await supabase
      .from('sparring_otps')
      .select('id', { count: 'exact', head: true })
      .eq('email', email)
      .eq('otp', 'FAILED')
      .gte('created_at', since)
    if ((fails ?? 0) >= 5) {
      return NextResponse.json({ verified: false, error: 'Too many attempts. Wait 15 minutes or request a new code later.' }, { status: 429 })
    }

    const { data: rows, error } = await supabase
      .from('sparring_otps')
      .select('id, expires_at, used')
      .eq('email', email)
      .eq('otp', otp)
      .eq('used', false)
      .order('created_at', { ascending: false })
      .limit(1)

    if (error) {
      return NextResponse.json({ verified: false, error: 'Database error' }, { status: 500 })
    }

    if (!rows || rows.length === 0) {
      await supabase.from('sparring_otps').insert({ email, otp: 'FAILED', expires_at: new Date().toISOString(), used: true })
      return NextResponse.json({ verified: false, error: 'Invalid or expired code' })
    }

    const row = rows[0]

    if (new Date(row.expires_at) < new Date()) {
      return NextResponse.json({ verified: false, error: 'Code expired. Request a new one.' })
    }

    // Mark as used
    await supabase
      .from('sparring_otps')
      .update({ used: true })
      .eq('id', row.id)

    return NextResponse.json({ verified: true, token: mintToken(email) })
  } catch (e) {
    console.error('verify-otp error:', e)
    return NextResponse.json({ verified: false, error: 'Internal server error' }, { status: 500 })
  }
}
