'use client'

import { authHeaders, handleAuthFailure, saveSessionToken } from '@/lib/session'

import { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/components/AuthProvider'
import SparringShell from '../SparringShell'
import CityPicker from '@/components/CityPicker'

const BACKEND = process.env.NEXT_PUBLIC_API_URL || 'https://tennisace.onrender.com'

const LEVELS     = ['beginner', 'intermediate', 'advanced', 'competitive']
const SURFACES   = ['Hard', 'Clay', 'Grass', 'Indoor']
const PLAY_TYPES = [
  { value: 'rally',      label: '🎯 Rally only' },
  { value: 'match_play', label: '🏆 Match play' },
  { value: 'drills',     label: '🔄 Drills' },
  { value: 'both',       label: '⚡ Both rally & matches' },
]
const DAYS  = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const
const TIMES = ['morning', 'afternoon', 'evening'] as const
const COACHING_LEVELS = ['Beginners', 'Intermediate', 'Advanced', 'All levels']
const COACHING_FEES   = ['Free', 'Paid']
const HAND_OPTS       = ['Right', 'Left']
const BACK_OPTS       = ['One-handed', 'Two-handed']
const STYLE_OPTS      = ['Baseline', 'Serve & Volley', 'All-Court', 'Defensive']

const COACH_LEVELS  = ['Beginner friendly', 'Intermediate', 'Advanced', 'Professional', 'All levels']
const COACH_FORMATS = [
  { value: 'private', label: '👤 Private 1-on-1'  },
  { value: 'group',   label: '👥 Group sessions'  },
  { value: 'cardio',  label: '🏃 Cardio tennis'   },
  { value: 'match',   label: '🏆 Match play'       },
  { value: 'video',   label: '🎬 Video analysis'   },
]
const LANGUAGES = ['English', 'Spanish', 'French', 'German', 'Arabic', 'Hindi', 'Other']
const CURRENCY_MAP: Record<string, string> = {
  'Spain': '€', 'France': '€', 'Germany': '€', 'Italy': '€', 'Netherlands': '€',
  'Portugal': '€', 'Belgium': '€', 'Austria': '€', 'Switzerland': 'CHF',
  'United States': '$', 'Canada': 'CA$', 'United Kingdom': '£', 'Australia': 'A$',
  'New Zealand': 'NZ$', 'India': '₹', 'United Arab Emirates': 'AED', 'Saudi Arabia': 'SAR',
  'Singapore': 'S$', 'Japan': '¥', 'Brazil': 'R$', 'Mexico': 'MX$',
  'South Africa': 'R', 'Argentina': 'AR$', 'Turkey': '₺', 'South Korea': '₩',
}

type ProfileType = 'player' | 'coach' | 'organizer'
type AvailKey = `${typeof DAYS[number]}-${typeof TIMES[number]}`

const pill = (active: boolean): React.CSSProperties => ({
  padding: '7px 14px', borderRadius: 8, fontSize: 13, fontWeight: 700,
  border: active ? 'none' : '1px solid var(--sr-border)',
  background: active ? 'var(--sr-accent)' : 'var(--sr-card)',
  color: active ? 'var(--sr-on-acc)' : 'var(--sr-muted)',
  cursor: 'pointer',
})

const inputStyle: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box',
  background: 'var(--sr-input)', border: '1px solid var(--sr-border)', borderRadius: 8,
  color: 'var(--sr-text)', padding: '0 14px', fontSize: 14, outline: 'none',
  height: 48,
}

function Label({ text }: { text: string }) {
  return (
    <p style={{ color: 'var(--sr-muted)', fontSize: 12, fontWeight: 700, margin: '0 0 8px', textTransform: 'uppercase', letterSpacing: 0.5 }}>
      {text}
    </p>
  )
}

// ── Hexagon founding badge (pure CSS) ────────────────────────────────────────
function FoundingBadgeLarge({ number, city }: { number: number; city: string }) {
  return (
    <div style={{ textAlign: 'center', marginBottom: 32 }}>
      <div style={{
        display: 'inline-flex', flexDirection: 'column', alignItems: 'center',
        justifyContent: 'center',
        width: 140, height: 140,
        clipPath: 'polygon(50% 0%, 93% 25%, 93% 75%, 50% 100%, 7% 75%, 7% 25%)',
        background: '#0d1b2e',
        border: '2px solid var(--accent)',
        boxShadow: '0 0 32px color-mix(in srgb, var(--accent) 35%, transparent), 0 0 64px color-mix(in srgb, var(--accent) 12%, transparent)',
        position: 'relative',
      }}>
        <style>{`
          @keyframes badge-pulse { 0%,100% { box-shadow: 0 0 24px color-mix(in srgb, var(--accent) 30%, transparent); } 50% { box-shadow: 0 0 40px color-mix(in srgb, var(--accent) 60%, transparent); } }
          @keyframes num-in { from { opacity:0; transform:scale(0.5); } to { opacity:1; transform:scale(1); } }
          @keyframes bar-fill { from { width:0% } to { width: var(--target-w) } }
          @keyframes fade-up { from { opacity:0; transform:translateY(12px); } to { opacity:1; transform:translateY(0); } }
        `}</style>
        <span style={{ color: 'var(--accent)', fontSize: 11, fontWeight: 900, letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 2 }}>Founding</span>
        <span style={{ color: '#fff', fontSize: 36, fontWeight: 900, lineHeight: 1, animation: 'num-in 0.5s ease 0.3s both' }}>#{number}</span>
        <span style={{ color: 'var(--accent)', fontSize: 9, fontWeight: 800, letterSpacing: 1, textTransform: 'uppercase', marginTop: 2 }}>Member</span>
      </div>
      <p style={{ color: 'var(--accent)', fontSize: 11, fontWeight: 800, letterSpacing: 1.5, textTransform: 'uppercase', margin: '14px 0 0' }}>
        {city}
      </p>
    </div>
  )
}

// ── Section divider ───────────────────────────────────────────────────────────
function SectionDivider({ label }: { label: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '28px 0 22px' }}>
      <div style={{ flex: 1, height: 1, background: 'var(--sr-border)' }} />
      <span style={{ color: 'var(--sr-muted)', fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: 1.4, whiteSpace: 'nowrap' }}>
        {label}
      </span>
      <div style={{ flex: 1, height: 1, background: 'var(--sr-border)' }} />
    </div>
  )
}

// ── Role type selector card ───────────────────────────────────────────────────
const PROFILE_TYPES: { type: ProfileType; icon: string; title: string; sub: string }[] = [
  { type: 'player',    icon: '🎾', title: 'Player',    sub: 'Looking to find hitting partners' },
  { type: 'coach',     icon: '🎓', title: 'Coach',     sub: 'Offering coaching sessions' },
  { type: 'organizer', icon: '🏆', title: 'Organizer', sub: 'Running tournaments or academies' },
]

function TypeSelector({ onSelect }: { onSelect: (t: ProfileType) => void }) {
  const [hov, setHov] = useState<ProfileType | null>(null)
  return (
    <div style={{
      minHeight: '100vh', background: '#0d1b2e',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      padding: '40px 20px',
    }}>
      <style>{`
        @keyframes type-in { from { opacity:0; transform:translateY(16px); } to { opacity:1; transform:translateY(0); } }
      `}</style>

      <div style={{ textAlign: 'center', marginBottom: 40, animation: 'type-in 0.5s ease' }}>
        <div style={{ fontSize: 40, marginBottom: 16 }}>🎾</div>
        <h1 style={{ color: '#fff', fontSize: 26, fontWeight: 900, margin: '0 0 8px', letterSpacing: -0.5 }}>
          Join TennisAce
        </h1>
        <p style={{ color: 'rgba(255,255,255,0.5)', fontSize: 15, margin: 0 }}>
          Who are you on the court?
        </p>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 14, width: '100%', maxWidth: 380 }}>
        {PROFILE_TYPES.map(({ type, icon, title, sub }, i) => (
          <button
            key={type}
            onClick={() => onSelect(type)}
            onMouseEnter={() => setHov(type)}
            onMouseLeave={() => setHov(null)}
            style={{
              padding: '22px 24px', borderRadius: 16, cursor: 'pointer', textAlign: 'left',
              background: hov === type ? 'color-mix(in srgb, var(--accent) 8%, transparent)' : 'rgba(255,255,255,0.04)',
              border: `1.5px solid ${hov === type ? 'var(--accent)' : 'rgba(255,255,255,0.1)'}`,
              boxShadow: hov === type ? '0 0 24px color-mix(in srgb, var(--accent) 15%, transparent)' : 'none',
              transition: 'all 0.18s ease',
              animation: `type-in 0.4s ease ${0.1 + i * 0.08}s both`,
              display: 'flex', alignItems: 'center', gap: 18,
            }}
          >
            <span style={{ fontSize: 32, flexShrink: 0 }}>{icon}</span>
            <div style={{ flex: 1 }}>
              <p style={{ color: '#fff', fontWeight: 900, fontSize: 18, margin: '0 0 3px', letterSpacing: -0.3 }}>{title}</p>
              <p style={{ color: 'rgba(255,255,255,0.5)', fontSize: 13, margin: 0 }}>{sub}</p>
            </div>
            <span style={{ color: hov === type ? 'var(--accent)' : 'rgba(255,255,255,0.2)', fontSize: 20, transition: 'color 0.15s' }}>→</span>
          </button>
        ))}
      </div>

      <p style={{ color: 'rgba(255,255,255,0.25)', fontSize: 12, margin: '32px 0 0', textAlign: 'center' }}>
        Already have a profile?{' '}
        <Link href="/sparring/login" style={{ color: 'var(--accent)', textDecoration: 'none', fontWeight: 700 }}>Sign in →</Link>
      </p>
    </div>
  )
}

export default function CreateSparringPage() {
  const router  = useRouter()
  const fileRef = useRef<HTMLInputElement>(null)
  const { user } = useAuth()

  const [step,          setStep]          = useState<0 | 1>(0)
  const [profileType,   setProfileType]   = useState<ProfileType>('player')

  const [name,          setName]          = useState('')
  const [city,          setCity]          = useState('')
  const [country,       setCountry]       = useState('')
  const [bio,           setBio]           = useState('')
  const [favPlayers,    setFavPlayers]    = useState('')
  const [level,         setLevel]         = useState('')
  const [surfaces,      setSurfaces]      = useState<string[]>([])
  const [playType,      setPlayType]      = useState('')
  const [coachingLevel, setCoachingLevel] = useState('')
  const [coachingFee,   setCoachingFee]   = useState('')
  const [avail,         setAvail]         = useState<Set<AvailKey>>(new Set())
  const [photoFile,     setPhotoFile]     = useState<File | null>(null)
  const [photoPreview,  setPhotoPreview]  = useState<string | null>(null)
  const [dominantHand,  setDominantHand]  = useState('')
  const [backhand,      setBackhand]      = useState('')
  const [playStyle,     setPlayStyle]     = useState('')
  const [yearsPlaying,  setYearsPlaying]  = useState('')
  // Coach-specific
  const [coachFormat,    setCoachFormat]    = useState<string[]>([])
  const [yearsCoaching,  setYearsCoaching]  = useState('')
  const [certifications, setCertifications] = useState('')
  const [languages,      setLanguages]      = useState<string[]>([])
  const [academy,        setAcademy]        = useState('')
  const [rateFrom,       setRateFrom]       = useState('')
  const [rateTo,         setRateTo]         = useState('')

  const [email,       setEmail]       = useState('')
  const [countryCode, setCountryCode] = useState('')
  const [phoneNumber, setPhoneNumber] = useState('')

  const [emailVerified, setEmailVerified] = useState(false)
  const [otpSent,       setOtpSent]       = useState(false)
  const [otp,           setOtp]           = useState('')
  const [sending,       setSending]       = useState(false)
  const [verifying,     setVerifying]     = useState(false)
  const [emailError,    setEmailError]    = useState('')
  const [otpError,      setOtpError]      = useState('')

  const [creating,      setCreating]      = useState(false)
  const [uploading,     setUploading]     = useState(false)
  const [error,         setError]         = useState('')
  const [banner,        setBanner]        = useState('')
  const [alreadyExists, setAlreadyExists] = useState(false)
  const [celebrating,   setCelebrating]   = useState<{
    name: string; profileId: string; foundingNumber: number | null; city: string; handle?: string
  } | null>(null)

  useEffect(() => {
    const p    = new URLSearchParams(window.location.search)
    const from = p.get('from')
    const ref  = p.get('ref')
    if (from === 'request')  setBanner('Create your profile first to send a play request. It takes 3 minutes.')
    if (from === 'requests') setBanner('You need a profile to view your requests.')
    if (from === 'login')    setBanner('No profile found for that email.')
    if (ref) localStorage.setItem('sparring_referral_code', ref)
  }, [])

  useEffect(() => {
    if (!user) return
    if (user.email) setEmail(user.email)
    const authName = user.user_metadata?.full_name ?? user.user_metadata?.name ?? ''
    if (authName && !name) setName(authName)
    setEmailVerified(true)
  }, [user])

  function handleEmailChange(val: string) {
    setEmail(val)
    if (emailVerified || otpSent) {
      setEmailVerified(false); setOtpSent(false); setOtp(''); setEmailError(''); setOtpError('')
    }
  }

  function toggleSurface(s: string) {
    setSurfaces(prev => prev.includes(s) ? prev.filter(x => x !== s) : [...prev, s])
  }

  function toggleAvail(d: typeof DAYS[number], t: typeof TIMES[number]) {
    const key: AvailKey = `${d}-${t}`
    setAvail(prev => { const n = new Set(prev); n.has(key) ? n.delete(key) : n.add(key); return n })
  }

  function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setPhotoFile(file)
    setPhotoPreview(URL.createObjectURL(file))
  }

  function validate(): string | null {
    if (!name.trim())    return 'Name is required'
    if (!city.trim())    return 'City is required'
    if (!country.trim()) return 'Country is required'
    if (!email.trim() || !email.includes('@')) return 'Enter a valid email address'
    if (profileType === 'coach') {
      if (!coachingLevel)        return 'Select your coaching level'
      if (surfaces.length === 0) return 'Select at least one surface'
    } else {
      if (!level)                return 'Select a level'
      if (profileType === 'player' && !playType) return 'Select a play type'
      if (surfaces.length === 0) return 'Select at least one surface'
    }
    return null
  }

  async function sendOtp() {
    setEmailError('')
    if (!email.trim() || !email.includes('@')) { setEmailError('Enter a valid email address'); return }
    setSending(true)
    try {
      const res  = await fetch('/api/sparring/send-otp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim().toLowerCase() }) })
      const data = await res.json()
      if (!res.ok) { setEmailError(data.error ?? 'Failed to send code'); return }
      setOtpSent(true)
    } catch { setEmailError('Network error. Try again.') }
    finally { setSending(false) }
  }

  async function verifyOtp() {
    setOtpError('')
    if (otp.length < 6) { setOtpError('Enter the 6-digit code'); return }
    setVerifying(true)
    try {
      const res  = await fetch('/api/sparring/verify-otp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim().toLowerCase(), otp }) })
      const data = await res.json()
      if (data.verified) { saveSessionToken(data.token); setEmailVerified(true); setOtpError('') }
      else { setOtpError(data.error ?? 'Invalid code. Try again.') }
    } catch { setOtpError('Network error.') }
    finally { setVerifying(false) }
  }

  async function uploadPhoto(file: File): Promise<string> {
    if (!supabase) throw new Error('Storage not configured')
    const ext  = file.name.split('.').pop() ?? 'jpg'
    const path = `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`
    const { error } = await supabase.storage.from('sparring-photos').upload(path, file, { upsert: false })
    if (error) throw new Error(error.message)
    return supabase.storage.from('sparring-photos').getPublicUrl(path).data.publicUrl
  }

  async function submit() {
    const err = validate()
    if (err) { setError(err); return }
    setError(''); setCreating(true)
    try {
      let photo_url: string | undefined
      if (photoFile) { setUploading(true); photo_url = await uploadPhoto(photoFile); setUploading(false) }

      const availability = Array.from(avail).map(key => {
        const [day, time] = key.split('-'); return { day, time }
      })

      const isCoach = profileType === 'coach'
      const res = await fetch(`${BACKEND}/sparring/profiles`, {
        method: 'POST', headers: await authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          name: name.trim(), city: city.trim(), country: country.trim(),
          bio: bio.trim() || undefined,
          favorite_players: isCoach ? undefined : favPlayers.trim() || undefined,
          profile_type: profileType,
          level:         isCoach ? (coachingLevel || 'All levels') : level,
          surface:       surfaces,
          play_type:     isCoach ? undefined : (playType || 'both'),
          play_style:    isCoach ? undefined : (playStyle || undefined),
          dominant_hand: isCoach ? undefined : (dominantHand || undefined),
          backhand:      isCoach ? undefined : (backhand || undefined),
          years_playing: isCoach ? undefined : (yearsPlaying ? parseInt(yearsPlaying) : undefined),
          coaching_level: coachingLevel || undefined,
          coaching_fee:   isCoach ? undefined : (coachingFee || undefined),
          // Coach-specific
          ...(isCoach ? {
            coaching_format: coachFormat.length ? coachFormat : undefined,
            years_coaching:  yearsCoaching ? parseInt(yearsCoaching) : undefined,
            certifications:  certifications.trim() || undefined,
            languages:       languages.length ? languages : undefined,
            academy:         academy.trim() || undefined,
            rate_from:       rateFrom ? parseInt(rateFrom) : undefined,
            rate_to:         rateTo   ? parseInt(rateTo)   : undefined,
          } : {}),
          photo_url,
          email: email.trim().toLowerCase(), email_verified: emailVerified,
          phone: phoneNumber.trim() ? `${countryCode}${phoneNumber.trim()}` : undefined,
          availability,
        }),
      })
      if (res.status === 409) { setAlreadyExists(true); return }
      if (!res.ok) { const d = await res.json(); throw new Error(d.detail ?? 'Failed to create profile') }
      const profile = await res.json()
      localStorage.setItem('sparring_profile_id', profile.id)
      localStorage.setItem('sparring_email', email.trim().toLowerCase())

      // Convert referral if one was tracked
      const refCode = localStorage.getItem('sparring_referral_code')
      if (refCode) {
        fetch(`${BACKEND}/referrals/convert`, {
          method:'POST', headers:{'Content-Type':'application/json'},
          body: JSON.stringify({ referral_code: refCode, referred_profile_id: profile.id }),
        }).catch(() => {})
        localStorage.removeItem('sparring_referral_code')
      }

      setCelebrating({
        name: name.trim(),
        profileId: profile.id,
        foundingNumber: profile.founding_number ?? null,
        city: city.trim(),
        handle: profile.handle ?? undefined,
      })
      const redirectTo = new URLSearchParams(window.location.search).get('redirect')
      setTimeout(() => router.push(redirectTo || `/sparring/${profile.id}`), 5000)
    } catch (e: any) { setError(e.message); setUploading(false) }
    finally { setCreating(false) }
  }

  // ── Step 0: Full-screen role selector ────────────────────────────────────────
  if (step === 0) {
    if (banner) {
      // When coming from a redirect, show sign-in option and new profile inline
    }
    return (
      <div className="sparring-root" style={{ minHeight: '100vh' }}>
        <TypeSelector onSelect={t => { setProfileType(t); setStep(1) }} />
      </div>
    )
  }

  // ── Celebration screen ────────────────────────────────────────────────────────
  if (celebrating) {
    const { name: celebName, foundingNumber, city: celebCity, handle: celebHandle } = celebrating
    const playerTarget = 500
    const pct = foundingNumber ? Math.min((foundingNumber / playerTarget) * 100, 100) : 0
    const typeLabel = profileType === 'coach' ? 'Coach' : profileType === 'organizer' ? 'Organizer' : 'Player'

    return (
      <div style={{
        minHeight: '100vh', background: '#0d1b2e',
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        justifyContent: 'center', padding: '40px 24px', overflow: 'hidden',
      }}>
        <style>{`
          @keyframes num-in    { from { opacity:0; transform:scale(0.5); } to { opacity:1; transform:scale(1); } }
          @keyframes fade-up   { from { opacity:0; transform:translateY(14px); } to { opacity:1; transform:translateY(0); } }
          @keyframes bar-grow  { from { width:0% } to { width:${pct.toFixed(1)}% } }
          @keyframes glow-ring { 0%,100% { box-shadow: 0 0 24px color-mix(in srgb, var(--accent) 30%, transparent); } 50% { box-shadow: 0 0 48px color-mix(in srgb, var(--accent) 60%, transparent); } }
        `}</style>

        {/* Badge */}
        {foundingNumber && (
          <div style={{
            width: 160, height: 160, marginBottom: 32,
            clipPath: 'polygon(50% 0%, 93% 25%, 93% 75%, 50% 100%, 7% 75%, 7% 25%)',
            background: 'linear-gradient(160deg, #0f2a10 0%, #0d1b2e 100%)',
            border: '2px solid var(--accent)',
            animation: 'glow-ring 2s ease-in-out infinite',
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          }}>
            <span style={{ color: 'var(--accent)', fontSize: 10, fontWeight: 900, letterSpacing: 1.5, textTransform: 'uppercase' }}>Founding</span>
            <span style={{ color: '#fff', fontSize: 42, fontWeight: 900, lineHeight: 1, animation: 'num-in 0.5s ease 0.3s both' }}>
              #{foundingNumber}
            </span>
            <span style={{ color: 'var(--accent)', fontSize: 9, fontWeight: 800, letterSpacing: 1.5, textTransform: 'uppercase', marginTop: 2 }}>Member</span>
          </div>
        )}

        {/* Text */}
        <div style={{ textAlign: 'center', animation: 'fade-up 0.5s ease 0.5s both' }}>
          {foundingNumber ? (
            <>
              <h1 style={{ color: '#fff', fontSize: 26, fontWeight: 900, margin: '0 0 10px', letterSpacing: -0.5, lineHeight: 1.2 }}>
                You are Founding {typeLabel} #{foundingNumber} of {celebCity}
              </h1>
              <p style={{ color: 'rgba(255,255,255,0.6)', fontSize: 15, margin: '0 0 28px', lineHeight: 1.6, maxWidth: 340 }}>
                You're helping build {celebCity}'s tennis community from the ground up.
              </p>
            </>
          ) : (
            <>
              <h1 style={{ color: '#fff', fontSize: 26, fontWeight: 900, margin: '0 0 10px' }}>
                Welcome to TennisAce, {celebName}!
              </h1>
              <p style={{ color: 'rgba(255,255,255,0.6)', fontSize: 15, margin: '0 0 28px' }}>
                Your profile is live. Start finding partners near you.
              </p>
            </>
          )}
        </div>

        {/* City progress bar */}
        {foundingNumber && (
          <div style={{ width: '100%', maxWidth: 360, animation: 'fade-up 0.5s ease 0.7s both' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
              <span style={{ color: 'var(--accent)', fontSize: 13, fontWeight: 800 }}>{celebCity}</span>
              <span style={{ color: 'rgba(255,255,255,0.5)', fontSize: 12 }}>
                Players {foundingNumber}/{playerTarget}
              </span>
            </div>
            <div style={{ height: 6, background: 'rgba(255,255,255,0.08)', borderRadius: 3, overflow: 'hidden' }}>
              <div style={{
                height: '100%', borderRadius: 3,
                background: 'linear-gradient(90deg, var(--accent), #00C875)',
                animation: 'bar-grow 1.2s cubic-bezier(0.4,0,0.2,1) 0.9s both',
                width: `${pct.toFixed(1)}%`,
              }} />
            </div>
            <p style={{ color: 'rgba(255,255,255,0.3)', fontSize: 11, margin: '8px 0 0', textAlign: 'center' }}>
              {Math.max(0, 50 - foundingNumber)} more needed to unlock early access
            </p>
          </div>
        )}

        {/* Permanent free message */}
        <div style={{ width: '100%', maxWidth: 360, marginTop: 24, animation: 'fade-up 0.5s ease 1.0s both', background: 'color-mix(in srgb, var(--accent) 6%, transparent)', border: '1px solid color-mix(in srgb, var(--accent) 18%, transparent)', borderRadius: 12, padding: '14px 16px' }}>
          <p style={{ color: 'var(--accent)', fontSize: 13, fontWeight: 800, margin: '0 0 4px' }}>
            Your Founding Member profile is permanently free.
          </p>
          <p style={{ color: 'rgba(255,255,255,0.45)', fontSize: 12, margin: 0, lineHeight: 1.6 }}>
            Once we launch fully, new members will pay. You won't.
          </p>
        </div>

        {/* Profile link */}
        {celebHandle && (
          <div style={{ width: '100%', maxWidth: 360, marginTop: 28, animation: 'fade-up 0.5s ease 1.1s both' }}>
            <p style={{ color: 'rgba(255,255,255,0.4)', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.8, margin: '0 0 8px', textAlign: 'center' }}>
              Your profile link
            </p>
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              background: 'color-mix(in srgb, var(--accent) 7%, transparent)', border: '1px solid color-mix(in srgb, var(--accent) 25%, transparent)',
              borderRadius: 10, padding: '12px 16px',
            }}>
              <span style={{ color: 'var(--accent)', fontSize: 14, fontWeight: 800, fontFamily: 'monospace' }}>
                tennisace.live/p/{celebHandle}
              </span>
              <button
                onClick={() => navigator.clipboard?.writeText(`https://tennisace.live/p/${celebHandle}`)}
                style={{ background: 'none', border: '1px solid color-mix(in srgb, var(--accent) 30%, transparent)', borderRadius: 6, color: 'var(--accent)', fontSize: 11, fontWeight: 700, padding: '5px 10px', cursor: 'pointer' }}
              >
                Copy
              </button>
            </div>
          </div>
        )}

        {/* Redirect timer bar */}
        <div style={{ position: 'fixed', bottom: 0, left: 0, right: 0, height: 3, background: 'rgba(255,255,255,0.06)' }}>
          <div style={{ height: '100%', background: 'var(--accent)', borderRadius: 2, animation: 'bar-grow 5s linear forwards', width: '100%' }} />
        </div>
      </div>
    )
  }

  if (creating) {
    return (
      <SparringShell>
        <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 40, marginBottom: 16 }}>⚡</div>
            <p style={{ color: 'var(--sr-text)', fontWeight: 800, fontSize: 20, margin: '0 0 8px' }}>Creating your profile…</p>
            <p style={{ color: 'var(--sr-muted)', fontSize: 14 }}>{uploading ? 'Uploading photo…' : 'Almost done'}</p>
          </div>
        </div>
      </SparringShell>
    )
  }

  const roleLabel = profileType === 'coach' ? 'Coach' : profileType === 'organizer' ? 'Organizer' : 'Player'

  return (
    <SparringShell>
      <div style={{ maxWidth: 540, margin: '0 auto', padding: '20px 16px 0' }}>

        {/* Back to type selector */}
        <button onClick={() => setStep(0)}
          style={{ background: 'none', border: 'none', color: 'var(--sr-muted)', fontSize: 13, fontWeight: 700, cursor: 'pointer', padding: '0 0 16px', display: 'flex', alignItems: 'center', gap: 6 }}>
          ← Change role
        </button>

        {banner && (
          <div style={{ background: 'rgba(180,150,40,0.1)', border: '1px solid rgba(180,150,40,0.3)', borderRadius: 12, padding: 16, marginBottom: 24 }}>
            <p style={{ color: '#d4b84a', fontSize: 14, fontWeight: 700, margin: '0 0 14px' }}>👋 {banner}</p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <Link href="/sparring/login"
                style={{ display: 'block', textAlign: 'center', padding: '10px', borderRadius: 8, background: 'var(--sr-card)', border: '1px solid var(--sr-border)', color: 'var(--sr-text)', fontWeight: 700, fontSize: 13, textDecoration: 'none', minHeight: 44, lineHeight: '24px' }}>
                Sign in to existing profile
              </Link>
              <span style={{ display: 'block', textAlign: 'center', padding: '10px', borderRadius: 8, background: 'var(--sr-accent)', color: 'var(--sr-on-acc)', fontWeight: 800, fontSize: 13, lineHeight: '24px' }}>
                Create new profile ↓
              </span>
            </div>
          </div>
        )}

        {profileType === 'coach' ? (
          <div style={{ marginBottom: 28 }}>
            <h1 style={{ color: 'var(--sr-text)', fontSize: 22, fontWeight: 900, margin: '0 0 4px', letterSpacing: -0.5 }}>
              🎓 Set up your coaching profile
            </h1>
            <p style={{ color: 'var(--sr-muted)', fontSize: 13, margin: 0 }}>
              Get discovered by players in {city || 'your city'}
            </p>
          </div>
        ) : (
          <div style={{ marginBottom: 28 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
              <h1 style={{ color: 'var(--sr-text)', fontSize: 22, fontWeight: 900, margin: 0, letterSpacing: -0.5 }}>
                {profileType === 'organizer' ? '🏆' : '🎾'} {roleLabel} Profile
              </h1>
            </div>
            <p style={{ color: 'var(--sr-muted)', fontSize: 13, margin: 0 }}>
              Let other players and coaches find you
            </p>
          </div>
        )}

        {/* Photo — single hidden input, avatar size differs by role */}
        <input ref={fileRef} type="file" accept="image/*" onChange={onFileChange} style={{ display: 'none' }} />
        <div style={{ marginBottom: profileType === 'coach' ? 28 : 24, textAlign: 'center' }}>
          <div onClick={() => fileRef.current?.click()}
            style={{
              width: profileType === 'coach' ? 120 : 100,
              height: profileType === 'coach' ? 120 : 100,
              borderRadius: '50%', background: 'var(--sr-card)',
              border: `2px dashed ${photoPreview && profileType === 'coach' ? 'var(--sr-accent)' : 'var(--sr-border)'}`,
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              overflow: 'hidden', cursor: 'pointer',
              boxShadow: photoPreview && profileType === 'coach' ? '0 0 0 4px color-mix(in srgb, var(--accent) 12%, transparent)' : 'none',
              transition: 'all 0.2s',
            }}>
            {photoPreview
              ? <img src={photoPreview} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              : profileType === 'coach'
                ? <div style={{ textAlign: 'center' }}><div style={{ fontSize: 28, marginBottom: 4 }}>📷</div><span style={{ color: 'var(--sr-muted)', fontSize: 12 }}>Add photo</span></div>
                : <span style={{ color: 'var(--sr-muted)', fontSize: 13 }}>+ Photo</span>}
          </div>
          <p style={{ color: 'var(--sr-muted)', fontSize: 11, margin: '6px 0 0' }}>
            {profileType === 'coach' ? 'Professional photo helps players trust you' : 'Optional'}
          </p>
        </div>

        {profileType === 'coach' && <SectionDivider label="Your Details" />}

        {/* Name */}
        <div style={{ marginBottom: 18 }}>
          <Label text="Name *" />
          <input value={name} onChange={e => setName(e.target.value)} placeholder="Your name" style={inputStyle} />
        </div>

        {/* City picker */}
        <div style={{ marginBottom: 18 }}>
          <CityPicker
            label="City *"
            required
            onChange={({ city: c, country: co, callingCode }) => {
              setCity(c)
              setCountry(co)
              if (callingCode) setCountryCode(callingCode)
            }}
          />
          {country && (
            <p style={{ color: 'rgba(255,255,255,0.28)', fontSize: 11, margin: '5px 0 0' }}>{country}</p>
          )}
        </div>

        {/* Email + OTP */}
        <div style={{ marginBottom: 18 }}>
          <Label text="Email * (used to access your requests)" />
          {!user && (
            <p style={{ color: 'var(--sr-muted)', fontSize: 12, margin: '0 0 8px' }}>
              Verifying is optional for now — you can do it later from your profile.
            </p>
          )}
          {user ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--sr-success)', border: '1px solid var(--sr-succ-t)', borderRadius: 8, padding: '11px 14px' }}>
              <span style={{ color: 'var(--sr-succ-t)', fontSize: 14, fontWeight: 800 }}>✓</span>
              <span style={{ color: 'var(--sr-muted)', fontSize: 13 }}>{email}</span>
              <span style={{ marginLeft: 'auto', color: 'var(--sr-succ-t)', fontSize: 11, fontWeight: 700 }}>via account</span>
            </div>
          ) : (
            <>
              <div style={{ display: 'flex', gap: 8, marginBottom: 6 }}>
                <input value={email} onChange={e => handleEmailChange(e.target.value)} placeholder="you@example.com" type="email" disabled={emailVerified}
                  style={{ ...inputStyle, flex: 1, color: emailVerified ? 'var(--sr-muted)' : 'var(--sr-text)' }} />
                {emailVerified ? (
                  <div style={{ display: 'flex', alignItems: 'center', padding: '0 12px', background: 'var(--sr-success)', border: '1px solid var(--sr-succ-t)', borderRadius: 8, color: 'var(--sr-succ-t)', fontSize: 13, fontWeight: 800, whiteSpace: 'nowrap' }}>
                    ✓ Verified
                  </div>
                ) : (
                  <button onClick={sendOtp} disabled={sending || !email.includes('@')}
                    style={{ padding: '0 14px', borderRadius: 8, border: 'none', cursor: 'pointer', fontWeight: 800, fontSize: 13, whiteSpace: 'nowrap', height: 48,
                      background: sending || !email.includes('@') ? 'var(--sr-card)' : 'var(--sr-accent)',
                      color: sending || !email.includes('@') ? 'var(--sr-muted)' : 'var(--sr-on-acc)' }}>
                    {sending ? '…' : otpSent ? 'Resend' : 'Verify (optional)'}
                  </button>
                )}
              </div>
              {emailError && <p style={{ color: 'var(--sr-dang-t)', fontSize: 12, margin: '0 0 8px' }}>{emailError}</p>}
              {otpSent && !emailVerified && (
                <div style={{ background: 'var(--sr-card)', border: '1px solid var(--sr-border)', borderRadius: 10, padding: 16 }}>
                  <p style={{ color: 'var(--sr-muted)', fontSize: 12, margin: '0 0 10px' }}>Check your inbox — 6-digit code sent to {email}</p>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="000000" inputMode="numeric" maxLength={6}
                      style={{ ...inputStyle, flex: 1, textAlign: 'center', fontSize: 22, fontWeight: 900, letterSpacing: 8 }} />
                    <button onClick={verifyOtp} disabled={verifying || otp.length < 6}
                      style={{ padding: '0 16px', borderRadius: 8, border: 'none', cursor: 'pointer', fontWeight: 800, fontSize: 13, height: 48,
                        background: verifying || otp.length < 6 ? 'var(--sr-card)' : 'var(--sr-accent)',
                        color: verifying || otp.length < 6 ? 'var(--sr-muted)' : 'var(--sr-on-acc)' }}>
                      {verifying ? '…' : 'Verify'}
                    </button>
                  </div>
                  {otpError && <p style={{ color: 'var(--sr-dang-t)', fontSize: 12, margin: '8px 0 0' }}>{otpError}</p>}
                </div>
              )}
            </>
          )}
          <p style={{ color: 'var(--sr-muted)', fontSize: 11, margin: '6px 0 0' }}>Used to log in to My Requests. Never shown publicly.</p>
        </div>

        {/* Phone */}
        <div style={{ marginBottom: 18 }}>
          <Label text="Phone (shared only when a request is accepted)" />
          <div style={{ display: 'flex', gap: 8 }}>
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: 'var(--sr-input)', border: '1px solid var(--sr-border)', borderRadius: 8,
              color: countryCode ? 'var(--sr-text)' : 'var(--sr-muted)',
              padding: '0 12px', fontSize: 14, flexShrink: 0, height: 48, whiteSpace: 'nowrap',
              minWidth: 60,
            }}>
              {countryCode || '＋—'}
            </div>
            <input value={phoneNumber} onChange={e => setPhoneNumber(e.target.value.replace(/\D/g, ''))} placeholder="Optional" inputMode="tel" style={{ ...inputStyle, flex: 1 }} />
          </div>
          <p style={{ color: 'var(--sr-muted)', fontSize: 11, margin: '6px 0 0' }}>
            {countryCode ? `Country code auto-set from your city. ` : 'Select a city first to auto-set country code. '}
            Hidden from public. Revealed only when both parties accept.
          </p>
        </div>

        {/* ── COACH FORM ─────────────────────────────────────────────────────── */}
        {profileType === 'coach' && (() => {
          const currency = CURRENCY_MAP[country] ?? '$'
          return (
            <>
              <SectionDivider label="Coaching Info" />

              {/* Coaching level */}
              <div style={{ marginBottom: 18 }}>
                <Label text="Your coaching level *" />
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {COACH_LEVELS.map(l => (
                    <button key={l} onClick={() => setCoachingLevel(l)} style={pill(coachingLevel === l)}>{l}</button>
                  ))}
                </div>
              </div>

              {/* Surfaces */}
              <div style={{ marginBottom: 18 }}>
                <Label text="Surfaces you coach on *" />
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {SURFACES.map(s => <button key={s} onClick={() => toggleSurface(s)} style={pill(surfaces.includes(s))}>{s}</button>)}
                </div>
              </div>

              {/* Coaching format */}
              <div style={{ marginBottom: 18 }}>
                <Label text="Coaching format" />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {COACH_FORMATS.map(f => (
                    <button key={f.value}
                      onClick={() => setCoachFormat(prev => prev.includes(f.value) ? prev.filter(x => x !== f.value) : [...prev, f.value])}
                      style={{ ...pill(coachFormat.includes(f.value)), textAlign: 'left', padding: '10px 14px' }}>
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Years coaching + Certifications */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 18 }}>
                <div>
                  <Label text="Years coaching" />
                  <input type="number" min={0} max={50} value={yearsCoaching} onChange={e => setYearsCoaching(e.target.value)} placeholder="e.g. 8" style={inputStyle} />
                </div>
                <div>
                  <Label text="Certifications" />
                  <input value={certifications} onChange={e => setCertifications(e.target.value)} placeholder="ITF Level 2, PTR…" style={inputStyle} />
                </div>
              </div>

              {/* Languages */}
              <div style={{ marginBottom: 18 }}>
                <Label text="Languages spoken" />
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {LANGUAGES.map(l => (
                    <button key={l}
                      onClick={() => setLanguages(prev => prev.includes(l) ? prev.filter(x => x !== l) : [...prev, l])}
                      style={pill(languages.includes(l))}>
                      {l}
                    </button>
                  ))}
                </div>
              </div>

              {/* Academy */}
              <div style={{ marginBottom: 18 }}>
                <Label text="Academy or club (optional)" />
                <input value={academy} onChange={e => setAcademy(e.target.value)} placeholder="e.g. Club de Tenis Barcelona" style={inputStyle} />
              </div>

              {/* Rate range */}
              <div style={{ marginBottom: 18 }}>
                <Label text={`Hourly rate — ${currency} (optional, shown on profile)`} />
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ position: 'relative', flex: 1 }}>
                    <span style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: 'var(--sr-muted)', fontSize: 13, pointerEvents: 'none', fontWeight: 700 }}>{currency}</span>
                    <input type="number" min={0} value={rateFrom} onChange={e => setRateFrom(e.target.value)} placeholder="40" style={{ ...inputStyle, paddingLeft: currency.length > 1 ? 46 : 34 }} />
                  </div>
                  <span style={{ color: 'var(--sr-muted)', fontSize: 14, fontWeight: 700, flexShrink: 0 }}>–</span>
                  <div style={{ position: 'relative', flex: 1 }}>
                    <span style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: 'var(--sr-muted)', fontSize: 13, pointerEvents: 'none', fontWeight: 700 }}>{currency}</span>
                    <input type="number" min={0} value={rateTo} onChange={e => setRateTo(e.target.value)} placeholder="80" style={{ ...inputStyle, paddingLeft: currency.length > 1 ? 46 : 34 }} />
                  </div>
                  <span style={{ color: 'var(--sr-muted)', fontSize: 13, flexShrink: 0 }}>/ hr</span>
                </div>
              </div>

              {/* Bio */}
              <div style={{ marginBottom: 24 }}>
                <Label text="About your coaching" />
                <textarea value={bio} onChange={e => setBio(e.target.value)}
                  placeholder="Tell players about your coaching style, experience, and what you specialise in"
                  rows={4} style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.5, height: 'auto', paddingTop: 12, paddingBottom: 12 }} />
              </div>
            </>
          )
        })()}

        {/* ── PLAYER / ORGANIZER FORM ─────────────────────────────────────────── */}
        {profileType !== 'coach' && (
          <>
            {/* Level */}
            <div style={{ marginBottom: 18 }}>
              <Label text="Level *" />
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {LEVELS.map(l => (
                  <button key={l} onClick={() => setLevel(l)} style={{ ...pill(level === l), textTransform: 'capitalize' }}>{l}</button>
                ))}
              </div>
            </div>

            {/* Surface */}
            <div style={{ marginBottom: 18 }}>
              <Label text="Surfaces *" />
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {SURFACES.map(s => <button key={s} onClick={() => toggleSurface(s)} style={pill(surfaces.includes(s))}>{s}</button>)}
              </div>
            </div>

            {/* Play type */}
            <div style={{ marginBottom: 18 }}>
              <Label text="Play type *" />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {PLAY_TYPES.map(pt => (
                  <button key={pt.value} onClick={() => setPlayType(pt.value)}
                    style={{ ...pill(playType === pt.value), textAlign: 'left', padding: '10px 14px' }}>
                    {pt.label}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 18 }}>
              <div>
                <Label text="Dominant hand" />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {HAND_OPTS.map(h => (
                    <button key={h} onClick={() => setDominantHand(h)} style={pill(dominantHand === h)}>{h}</button>
                  ))}
                </div>
              </div>
              <div>
                <Label text="Backhand" />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {BACK_OPTS.map(b => (
                    <button key={b} onClick={() => setBackhand(b)} style={{ ...pill(backhand === b), fontSize: 12 }}>{b}</button>
                  ))}
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 18 }}>
              <div>
                <Label text="Play style" />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {STYLE_OPTS.map(s => (
                    <button key={s} onClick={() => setPlayStyle(s)} style={{ ...pill(playStyle === s), fontSize: 12 }}>{s}</button>
                  ))}
                </div>
              </div>
              <div>
                <Label text="Years playing" />
                <input type="number" min={0} max={50} value={yearsPlaying}
                  onChange={e => setYearsPlaying(e.target.value)} placeholder="e.g. 5" style={inputStyle} />
              </div>
            </div>

            {/* Fav players */}
            <div style={{ marginBottom: 18 }}>
              <Label text="Favourite players (who do you watch?)" />
              <input value={favPlayers} onChange={e => setFavPlayers(e.target.value)}
                placeholder="e.g. Federer, Nadal, Djokovic" style={inputStyle} />
            </div>

            {/* Bio */}
            <div style={{ marginBottom: 24 }}>
              <Label text="Bio" />
              <textarea value={bio} onChange={e => setBio(e.target.value)}
                placeholder={profileType === 'organizer' ? 'Tell others about your tournaments, academies, or events…' : 'Tell others about your game, preferred times, anything useful…'}
                rows={3} style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.5, height: 'auto', paddingTop: 12, paddingBottom: 12 }} />
            </div>
          </>
        )}

        {profileType === 'coach' && <SectionDivider label="Availability" />}

        {/* Availability */}
        <div style={{ marginBottom: 28 }}>
          <Label text="Availability" />
          <div style={{ background: 'var(--sr-card)', border: '1px solid var(--sr-border)', borderRadius: 10, padding: 14, overflowX: 'auto' }}>
            <div style={{ minWidth: 320 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '80px repeat(7, 1fr)', gap: 4, marginBottom: 6 }}>
                <div />
                {['mon','tue','wed','thu','fri','sat','sun'].map(d => (
                  <div key={d} style={{ textAlign: 'center', color: 'var(--sr-muted)', fontSize: 10, fontWeight: 700, textTransform: 'uppercase' }}>{d}</div>
                ))}
              </div>
              {TIMES.map(t => (
                <div key={t} style={{ display: 'grid', gridTemplateColumns: '80px repeat(7, 1fr)', gap: 4, marginBottom: 4 }}>
                  <div style={{ color: 'var(--sr-muted)', fontSize: 10, fontWeight: 600, textTransform: 'capitalize', paddingTop: 9 }}>{t}</div>
                  {DAYS.map(d => {
                    const key: AvailKey = `${d}-${t}`
                    return <button key={d} onClick={() => toggleAvail(d, t)}
                      style={{ height: 32, borderRadius: 4, border: 'none', cursor: 'pointer', background: avail.has(key) ? 'var(--sr-accent)' : 'var(--sr-input)' }} />
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>

        {alreadyExists && (
          <div style={{ background: 'var(--sr-success)', border: '1px solid var(--sr-succ-t)', borderRadius: 12, padding: '18px 16px', marginBottom: 16 }}>
            <p style={{ color: 'var(--sr-succ-t)', fontWeight: 800, fontSize: 15, margin: '0 0 6px' }}>You already have a profile</p>
            <p style={{ color: 'var(--sr-muted)', fontSize: 13, margin: '0 0 16px' }}>Sign in to access your requests and profile.</p>
            <button onClick={() => router.push('/sparring/login')}
              style={{ background: 'var(--sr-accent)', border: 'none', borderRadius: 8, color: 'var(--sr-on-acc)', fontWeight: 900, fontSize: 14, padding: '11px 20px', cursor: 'pointer' }}>
              Sign in →
            </button>
          </div>
        )}

        {error && (
          <div style={{ background: 'var(--sr-danger)', border: '1px solid var(--sr-dang-t)', borderRadius: 8, padding: '10px 14px', marginBottom: 16 }}>
            <p style={{ color: 'var(--sr-dang-t)', fontSize: 13, margin: 0 }}>{error}</p>
          </div>
        )}
      </div>

      {/* Sticky submit */}
      {!alreadyExists && (
        <div className="sr-cta" style={{ padding: '14px 16px', paddingBottom: 'calc(14px + env(safe-area-inset-bottom, 0px))', maxWidth: 540, margin: '0 auto' }}>
          <button onClick={submit} disabled={creating}
            style={{
              width: '100%', border: 'none', borderRadius: 10, fontWeight: 900, fontSize: 16, padding: '16px', letterSpacing: -0.3,
              background: !creating ? 'var(--sr-accent)' : 'var(--sr-card)',
              color: !creating ? 'var(--sr-on-acc)' : 'var(--sr-muted)',
              cursor: !creating ? 'pointer' : 'not-allowed',
            }}>
            {creating ? 'Creating profile…' : `Create ${roleLabel} Profile`}
          </button>
          <p style={{ color: 'var(--sr-muted)', fontSize: 12, textAlign: 'center', margin: '12px 0 0', lineHeight: 1.5 }}>
            By creating a profile you agree to our{' '}
            <a href="/terms" style={{ color: 'var(--sr-accent)', textDecoration: 'none' }}>Terms of Service</a>
            {' '}and{' '}
            <a href="/privacy" style={{ color: 'var(--sr-accent)', textDecoration: 'none' }}>Privacy Policy</a>
          </p>
        </div>
      )}
    </SparringShell>
  )
}
