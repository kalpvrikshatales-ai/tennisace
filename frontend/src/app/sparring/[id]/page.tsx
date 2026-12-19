'use client'

import { authFetch, authHeaders, handleAuthFailure, saveSessionToken } from '@/lib/session'

import { useState, useEffect, useCallback, useRef } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { useAuth } from '@/components/AuthProvider'
import { supabase } from '@/lib/supabase'
import SparringShell from '../SparringShell'
import MediaGallery from '@/components/MediaGallery'
import SafetyMenu from '@/components/SafetyMenu'
import ProfileChecklist from '@/components/ProfileChecklist'
import NotifyPrompt from '@/components/NotifyPrompt'
import CityPicker from '@/components/CityPicker'
import { primaryButtonStyle, IconRing } from '@/components/CardKit'

const BACKEND = process.env.NEXT_PUBLIC_API_URL || 'https://tennisace.onrender.com'
const BUCKET  = 'sparring-photos'

const DAYS  = ['mon','tue','wed','thu','fri','sat','sun'] as const
const TIMES = ['morning','afternoon','evening'] as const
const DAY_LABEL:  Record<string,string> = { mon:'Mon', tue:'Tue', wed:'Wed', thu:'Thu', fri:'Fri', sat:'Sat', sun:'Sun' }
const TIME_LABEL: Record<string,string> = { morning:'AM', afternoon:'PM', evening:'Eve' }

const LEVEL_OPTS   = ['beginner','intermediate','advanced','competitive']
const SURFACE_OPTS = ['Hard','Clay','Grass','Indoor']
const HAND_OPTS    = ['Right','Left']
const BACK_OPTS    = ['One-handed','Two-handed']
const STYLE_OPTS   = ['Baseline','Serve & Volley','All-Court','Defensive']

type AvailSlot = { day: string; time: string }
type Profile = {
  id: string; name: string; city: string; country: string; level: string
  role?: string; bio?: string; photo_url?: string; cover_url?: string
  surface: string[]; play_type?: string; play_style?: string
  dominant_hand?: string; backhand?: string; years_playing?: number
  favorite_players?: string; coaching_level?: string; coaching_fee?: string
  created_at: string; availability: AvailSlot[]; email?: string
}
type Request = {
  id: string; status: 'pending'|'accepted'|'declined'; created_at: string
  requester_name?: string; requester_city?: string; from_phone?: string
  to_profile?: { id?: string; name?: string; city?: string; country?: string; phone?: string }
}

function timeAgo(iso: string) {
  const h = Math.floor((Date.now() - new Date(iso).getTime()) / 3600000)
  if (h < 1)  return 'just now'
  if (h < 24) return `${h}h ago`
  return `${Math.floor(h/24)}d ago`
}

// ─── Tennis court SVG lines ───────────────────────────────────────────────────
function CourtLines() {
  return (
    <svg style={{ position:'absolute', inset:0, width:'100%', height:'100%', opacity:0.2, pointerEvents:'none', color:'var(--sr-accent)' }}
      viewBox="0 0 1920 200" preserveAspectRatio="xMidYMid slice">
      <rect x="160" y="16" width="1600" height="168" fill="none" stroke="currentColor" strokeWidth="2"/>
      <line x1="160" y1="100" x2="1760" y2="100" stroke="currentColor" strokeWidth="1.5"/>
      <line x1="960" y1="16"  x2="960"  y2="184" stroke="currentColor" strokeWidth="1.5"/>
      <line x1="560" y1="16"  x2="560"  y2="184" stroke="currentColor" strokeWidth="1"/>
      <line x1="1360" y1="16" x2="1360" y2="184" stroke="currentColor" strokeWidth="1"/>
      <line x1="960" y1="0"   x2="960"  y2="200" stroke="currentColor" strokeWidth="3" strokeDasharray="6 4" opacity="0.6"/>
    </svg>
  )
}

// ─── Read-only availability grid ──────────────────────────────────────────────
function AvailGrid({ slots, isOwn, onEdit }: { slots: AvailSlot[]; isOwn: boolean; onEdit?: () => void }) {
  const set = new Set(slots.map(s => `${s.day}-${s.time}`))
  return (
    <div>
      <div style={{ overflowX:'auto' }}>
        <table style={{ borderCollapse:'collapse', minWidth:340 }}>
          <thead>
            <tr>
              <td style={{ width:50 }} />
              {DAYS.map(d => (
                <th key={d} style={{ color:'var(--sr-muted)', fontSize:11, fontWeight:700, padding:'4px 5px', textAlign:'center', letterSpacing:0.3 }}>
                  {DAY_LABEL[d]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {TIMES.map(t => (
              <tr key={t}>
                <td style={{ color:'var(--sr-muted)', fontSize:10, fontWeight:700, paddingRight:6, textAlign:'right', whiteSpace:'nowrap', textTransform:'uppercase', letterSpacing:0.4 }}>
                  {TIME_LABEL[t]}
                </td>
                {DAYS.map(d => {
                  const on = set.has(`${d}-${t}`)
                  return (
                    <td key={d} style={{ padding:'3px 4px', textAlign:'center' }}>
                      <div style={{
                        width:28, height:28, borderRadius:6, margin:'0 auto',
                        background: on ? 'var(--sr-success)' : 'var(--sr-input)',
                        border: `1px solid ${on ? 'var(--sr-accent)' : 'var(--sr-border)'}`,
                      }} />
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {isOwn && (
        <button onClick={onEdit}
          style={{ marginTop:10, background:'none', border:'none', color:'var(--sr-accent)', fontSize:12, fontWeight:700, padding:'4px 0', cursor:'pointer' }}>
          Edit availability →
        </button>
      )}
    </div>
  )
}

// ─── Interactive availability editor ─────────────────────────────────────────
function AvailEditor({ value, onChange }: { value: AvailSlot[]; onChange: (v: AvailSlot[]) => void }) {
  const set = new Set(value.map(s => `${s.day}-${s.time}`))
  function toggle(d: string, t: string) {
    const key = `${d}-${t}`
    if (set.has(key)) onChange(value.filter(s => !(s.day===d && s.time===t)))
    else              onChange([...value, { day:d, time:t }])
  }
  return (
    <div style={{ overflowX:'auto' }}>
      <table style={{ borderCollapse:'collapse', minWidth:300 }}>
        <thead>
          <tr>
            <td style={{ width:44 }} />
            {DAYS.map(d => (
              <th key={d} style={{ color:'var(--sr-muted)', fontSize:10, fontWeight:700, padding:'4px 4px', textAlign:'center' }}>
                {DAY_LABEL[d]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {TIMES.map(t => (
            <tr key={t}>
              <td style={{ color:'var(--sr-muted)', fontSize:9, fontWeight:700, paddingRight:5, textAlign:'right', textTransform:'uppercase', letterSpacing:0.4 }}>
                {TIME_LABEL[t]}
              </td>
              {DAYS.map(d => {
                const on = set.has(`${d}-${t}`)
                return (
                  <td key={d} style={{ padding:'2px 3px', textAlign:'center' }}>
                    <button onClick={() => toggle(d,t)}
                      style={{ width:26, height:26, borderRadius:5, border:`1px solid ${on ? 'var(--sr-accent)' : 'var(--sr-border)'}`, background:on ? 'var(--sr-success)' : 'var(--sr-input)', cursor:'pointer' }} />
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// ─── Generic edit modal ───────────────────────────────────────────────────────
type FieldDef = {
  key: string; label: string; type: 'text'|'number'|'textarea'|'select'|'surface-multi'|'availability'
  options?: string[]
}

function EditModal({ field, value, onSave, onClose, saving }: {
  field: FieldDef; value: any; onSave: (v: any) => void; onClose: () => void; saving: boolean
}) {
  const [val, setVal] = useState(value)

  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.88)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:200, padding:16 }}
      onClick={e => { if (e.target===e.currentTarget) onClose() }}>
      <div style={{ background:'var(--sr-card)', border:'1px solid var(--sr-border)', borderRadius:14, padding:24, maxWidth:440, width:'100%', maxHeight:'90vh', overflowY:'auto' }}>
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:20 }}>
          <p style={{ color:'var(--sr-text)', fontWeight:800, fontSize:16, margin:0 }}>{field.label}</p>
          <button onClick={onClose} style={{ background:'none', border:'none', color:'var(--sr-muted)', fontSize:22, cursor:'pointer', lineHeight:1, padding:4 }}>×</button>
        </div>

        {field.type === 'select' && (
          <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
            {(field.options??[]).map(opt => (
              <button key={opt} onClick={() => setVal(opt)}
                style={{ background:val===opt ? 'var(--sr-success)' : 'var(--sr-input)', border:`1px solid ${val===opt ? 'var(--sr-accent)' : 'var(--sr-border)'}`, borderRadius:8, color:val===opt ? 'var(--sr-accent)' : 'var(--sr-text-2)', fontWeight:700, fontSize:14, padding:'12px 16px', textAlign:'left', cursor:'pointer', textTransform:'capitalize' }}>
                {opt}
              </button>
            ))}
          </div>
        )}

        {field.type === 'surface-multi' && (
          <div style={{ display:'flex', flexWrap:'wrap', gap:8 }}>
            {(field.options ?? SURFACE_OPTS).map(s => {
              const arr: string[] = Array.isArray(val) ? val : []
              const on = arr.includes(s)
              return (
                <button key={s} onClick={() => setVal(on ? arr.filter(x=>x!==s) : [...arr,s])}
                  style={{ background:on ? 'var(--sr-success)' : 'var(--sr-input)', border:`1px solid ${on ? 'var(--sr-accent)' : 'var(--sr-border)'}`, borderRadius:8, color:on ? 'var(--sr-accent)' : 'var(--sr-text-2)', fontWeight:700, fontSize:14, padding:'10px 18px', cursor:'pointer' }}>
                  {s}
                </button>
              )
            })}
          </div>
        )}

        {field.type === 'text' && (
          <input value={val??''} onChange={e => setVal(e.target.value)}
            style={{ width:'100%', background:'var(--sr-input)', border:'1px solid var(--sr-border)', borderRadius:8, color:'var(--sr-text)', fontSize:15, padding:'12px 14px', outline:'none', boxSizing:'border-box' }} />
        )}

        {field.type === 'number' && (
          <input type="number" value={val??''} onChange={e => setVal(e.target.value ? Number(e.target.value) : null)}
            style={{ width:'100%', background:'var(--sr-input)', border:'1px solid var(--sr-border)', borderRadius:8, color:'var(--sr-text)', fontSize:15, padding:'12px 14px', outline:'none', boxSizing:'border-box' }} />
        )}

        {field.type === 'textarea' && (
          <textarea value={val??''} onChange={e => setVal(e.target.value)} rows={4}
            style={{ width:'100%', background:'var(--sr-input)', border:'1px solid var(--sr-border)', borderRadius:8, color:'var(--sr-text)', fontSize:15, padding:'12px 14px', outline:'none', resize:'vertical', boxSizing:'border-box', lineHeight:1.5 }} />
        )}

        {field.type === 'availability' && (
          <AvailEditor value={val??[]} onChange={setVal} />
        )}

        <div style={{ display:'flex', gap:8, marginTop:20 }}>
          <button onClick={onClose}
            style={{ flex:1, background:'var(--sr-input)', border:'1px solid var(--sr-border)', borderRadius:8, color:'var(--sr-text-2)', fontWeight:700, fontSize:14, padding:'12px', cursor:'pointer', minHeight:44 }}>
            Cancel
          </button>
          <button onClick={() => onSave(val)} disabled={saving}
            style={{ flex:2, background:saving ? 'var(--sr-success)' : 'var(--sr-accent)', border:'none', borderRadius:8, color:saving ? 'var(--sr-succ-t)' : 'var(--sr-on-acc)', fontWeight:800, fontSize:14, padding:'12px', cursor:saving ? 'not-allowed' : 'pointer', minHeight:44 }}>
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Field card ───────────────────────────────────────────────────────────────
const FIELD_ICONS: Record<string, string> = {
  level:'🎾', play_style:'🎯', dominant_hand:'✋', backhand:'🔄',
  surface:'🏟️', years_playing:'📅', city:'📍', country:'🌍', bio:'📝',
}

// ─── Highlight video (YouTube / Instagram link → embed) ──────────────────────
function getEmbedUrl(url: string): string | null {
  try {
    const u = new URL(url)
    if (u.hostname.includes('youtube.com')) {
      const id = u.searchParams.get('v')
      if (id) return `https://www.youtube.com/embed/${id}`
    }
    if (u.hostname.includes('youtu.be')) {
      const id = u.pathname.slice(1)
      if (id) return `https://www.youtube.com/embed/${id}`
    }
    if (u.hostname.includes('instagram.com')) {
      const m = u.pathname.match(/\/(p|reel)\/([^/]+)/)
      if (m) return `https://www.instagram.com/${m[1]}/${m[2]}/embed`
    }
  } catch {}
  return null
}

const VIDEO_FIELD: FieldDef = { key:'video_url', label:'Highlight Video (YouTube or Instagram link)', type:'text' }

function VideoSection({ videoUrl, isOwn, onEdit }: { videoUrl?: string; isOwn: boolean; onEdit: () => void }) {
  const embed = videoUrl ? getEmbedUrl(videoUrl) : null
  if (!videoUrl && !isOwn) return null

  return (
    <div style={{ background:'var(--sr-card)', border:'1px solid var(--sr-border)', borderRadius:12, padding:16, marginBottom:24 }}>
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom: videoUrl ? 12 : 0 }}>
        <p style={{ color:'var(--sr-muted)', fontSize:11, fontWeight:700, textTransform:'uppercase', letterSpacing:0.7, margin:0 }}>Highlight Video</p>
        {isOwn && (
          <button onClick={onEdit} style={{ background:'none', border:'none', color:'var(--sr-accent)', fontSize:12, fontWeight:700, cursor:'pointer' }}>
            {videoUrl ? 'Change' : '+ Add video'}
          </button>
        )}
      </div>
      {embed ? (
        <div style={{ position:'relative', width:'100%', paddingTop:'56.25%', borderRadius:8, overflow:'hidden' }}>
          <iframe src={embed} title="Highlight video" allowFullScreen
            style={{ position:'absolute', inset:0, width:'100%', height:'100%', border:'none' }} />
        </div>
      ) : videoUrl ? (
        <a href={videoUrl} target="_blank" rel="noopener noreferrer" style={{ color:'var(--sr-accent)', fontSize:13, fontWeight:600 }}>
          {videoUrl} ↗
        </a>
      ) : (
        <p style={{ color:'var(--sr-muted)', fontSize:13, margin:0 }}>
          Add a link to a YouTube or Instagram clip of you playing.
        </p>
      )}
    </div>
  )
}

function FieldCard({ fieldKey, label, value, isOwn, onClick }: {
  fieldKey: string; label: string; value: string|null; isOwn: boolean; onClick?: () => void
}) {
  const empty = !value
  return (
    <button
      onClick={isOwn ? onClick : undefined}
      disabled={!isOwn}
      style={{
        background: 'linear-gradient(160deg, color-mix(in srgb, var(--accent) 6%, transparent) 0%, var(--sr-card) 60%)',
        border: '1px solid color-mix(in srgb, var(--accent) 20%, transparent)', borderRadius: 12,
        padding: '14px 12px', textAlign: 'left', display: 'flex', flexDirection: 'column',
        gap: 7, cursor: isOwn ? 'pointer' : 'default', minHeight: 96, width: '100%', transition: 'border-color 0.15s, transform 0.15s',
      }}
      onMouseEnter={e => { if (isOwn) { e.currentTarget.style.borderColor = 'var(--sr-accent)'; e.currentTarget.style.transform = 'translateY(-2px)' } }}
      onMouseLeave={e => { e.currentTarget.style.borderColor = 'color-mix(in srgb, var(--accent) 20%, transparent)'; e.currentTarget.style.transform = 'none' }}
    >
      <IconRing icon={FIELD_ICONS[fieldKey] ?? '•'} size={28} />
      <span style={{ color:'var(--sr-muted)', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:0.7 }}>{label}</span>
      <span style={{ color:empty ? 'var(--sr-accent)' : 'var(--sr-text)', fontSize:12, fontWeight:700, textTransform:fieldKey==='level' ? 'capitalize' : 'none', wordBreak:'break-word', opacity: empty ? 0.6 : 1 }}>
        {empty ? '+ Add' : value}
      </span>
    </button>
  )
}

// ─── Partners tab ─────────────────────────────────────────────────────────────
function PartnersTab({ profileId }: { profileId: string }) {
  const [partners, setPartners] = useState<any[]>([])
  const [loading,  setLoading]  = useState(true)

  useEffect(() => {
    const email = localStorage.getItem('sparring_email')
    if (!email) { setLoading(false); return }
    Promise.all([
      authFetch(`${BACKEND}/sparring/requests/received?email=${encodeURIComponent(email)}`).then(r=>r.ok?r.json():{requests:[]}),
      authFetch(`${BACKEND}/sparring/requests/sent?email=${encodeURIComponent(email)}`    ).then(r=>r.ok?r.json():{requests:[]}),
    ]).then(([rec, sent]) => {
      const list: any[] = []
      for (const r of (rec.requests??[])) {
        if (r.status==='accepted') list.push({ name:r.requester_name, city:r.requester_city })
      }
      for (const r of (sent.requests??[])) {
        if (r.status==='accepted' && r.to_profile) list.push(r.to_profile)
      }
      setPartners(list)
    }).catch(()=>{}).finally(()=>setLoading(false))
  }, [profileId])

  if (loading) return <p style={{ color:'var(--sr-muted)', fontSize:14, textAlign:'center', padding:'40px 0' }}>Loading…</p>

  if (partners.length === 0) {
    return (
      <div style={{ textAlign:'center', padding:'56px 16px' }}>
        <p style={{ fontSize:40, margin:'0 0 14px' }}>🎾</p>
        <p style={{ color:'var(--sr-text)', fontWeight:800, fontSize:16, margin:'0 0 8px' }}>No partners yet</p>
        <p style={{ color:'var(--sr-muted)', fontSize:14, lineHeight:1.6, margin:'0 0 20px', maxWidth:280, marginLeft:'auto', marginRight:'auto' }}>
          Your next favourite hitting partner is one request away. Browse players and send your first request.
        </p>
        <a href="/sparring" style={{ display:'inline-block', background:'var(--sr-accent)', color:'var(--sr-on-acc)', fontWeight:800, fontSize:13, padding:'10px 20px', borderRadius:10, textDecoration:'none' }}>
          Find a Partner →
        </a>
      </div>
    )
  }

  return (
    <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
      {partners.map((p, i) => (
        <div key={i} style={{ display:'flex', alignItems:'center', gap:12, background:'var(--sr-card)', border:'1px solid var(--sr-border)', borderRadius:12, padding:'12px 14px' }}>
          <div style={{ width:44, height:44, borderRadius:'50%', background:'var(--sr-accent)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:16, fontWeight:900, color:'var(--sr-on-acc)', flexShrink:0 }}>
            {(p.name??'?')[0].toUpperCase()}
          </div>
          <div>
            <p style={{ color:'var(--sr-text)', fontWeight:800, fontSize:14, margin:'0 0 1px' }}>{p.name}</p>
            <p style={{ color:'var(--sr-muted)', fontSize:12, margin:'0 0 2px' }}>{p.city}</p>
            <p style={{ color:'var(--sr-accent)', fontSize:11, fontWeight:700, margin:0 }}>Tennis Partner</p>
          </div>
        </div>
      ))}
    </div>
  )
}

// ─── Requests tab (own only) ──────────────────────────────────────────────────
function RequestsTab({ email }: { email?: string }) {
  const [received, setReceived] = useState<Request[]>([])
  const [sent,     setSent]     = useState<Request[]>([])
  const [loading,  setLoading]  = useState(true)
  const [acting,   setActing]   = useState<string|null>(null)

  useEffect(() => {
    if (!email) { setLoading(false); return }
    Promise.all([
      authFetch(`${BACKEND}/sparring/requests/received?email=${encodeURIComponent(email)}`).then(r=>r.ok?r.json():{requests:[]}),
      authFetch(`${BACKEND}/sparring/requests/sent?email=${encodeURIComponent(email)}`    ).then(r=>r.ok?r.json():{requests:[]}),
    ]).then(([rec, s]) => {
      setReceived(rec.requests??[])
      setSent(s.requests??[])
    }).catch(()=>{}).finally(()=>setLoading(false))
  }, [email])

  async function accept(id: string) {
    setActing(id)
    try {
      const res = await authFetch(`${BACKEND}/sparring/requests/${id}`, {
        method:'PUT', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ status:'accepted' }),
      })
      if (res.ok) {
        const updated = await res.json()
        setReceived(prev => prev.map(r => r.id===id ? {...r, status:'accepted', from_phone:updated.from_phone??r.from_phone} : r))
      }
    } catch {} finally { setActing(null) }
  }

  async function decline(id: string) {
    setActing(id)
    try {
      const res = await authFetch(`${BACKEND}/sparring/requests/${id}`, {
        method:'PUT', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ status:'declined' }),
      })
      if (res.ok) setReceived(prev => prev.map(r => r.id===id ? {...r, status:'declined'} : r))
    } catch {} finally { setActing(null) }
  }

  const STATUS: Record<string, {bg:string;color:string;label:string}> = {
    pending:  { bg:'var(--sr-pending)', color:'var(--sr-pend-t)', label:'Pending'  },
    accepted: { bg:'var(--sr-success)', color:'var(--sr-succ-t)', label:'Accepted' },
    declined: { bg:'var(--sr-danger)',  color:'var(--sr-dang-t)', label:'Declined' },
  }

  if (loading) return <p style={{ color:'var(--sr-muted)', fontSize:14, textAlign:'center', padding:'40px 0' }}>Loading…</p>

  return (
    <div>
      <p style={{ color:'var(--sr-muted)', fontSize:11, fontWeight:700, textTransform:'uppercase', letterSpacing:1, margin:'0 0 12px' }}>
        Received ({received.length})
      </p>
      {received.length === 0
        ? <p style={{ color:'var(--sr-muted)', fontSize:14, marginBottom:28 }}>When someone wants to hit with you, they'll appear here.</p>
        : received.map(req => {
            const s = STATUS[req.status] ?? STATUS.pending
            return (
              <div key={req.id} style={{ background:'var(--sr-card)', border:'1px solid var(--sr-border)', borderRadius:12, padding:'14px 16px', marginBottom:10 }}>
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:6 }}>
                  <div>
                    <p style={{ color:'var(--sr-text)', fontWeight:800, fontSize:14, margin:'0 0 2px' }}>{req.requester_name}</p>
                    <p style={{ color:'var(--sr-muted)', fontSize:12, margin:0 }}>{req.requester_city} · {timeAgo(req.created_at)}</p>
                  </div>
                  <span style={{ background:s.bg, color:s.color, fontSize:11, fontWeight:800, padding:'3px 8px', borderRadius:5, flexShrink:0 }}>{s.label}</span>
                </div>
                {req.status==='accepted' && req.from_phone && (
                  <div style={{ background:'var(--sr-success)', border:'1px solid var(--sr-succ-t)', borderRadius:8, padding:'8px 12px', marginTop:8 }}>
                    <p style={{ color:'var(--sr-muted)', fontSize:10, margin:'0 0 2px', textTransform:'uppercase', fontWeight:700 }}>Their number</p>
                    <p style={{ color:'var(--sr-succ-t)', fontSize:15, fontWeight:800, margin:0 }}>{req.from_phone}</p>
                  </div>
                )}
                {req.status==='pending' && (
                  <div style={{ display:'flex', gap:8, marginTop:10 }}>
                    <button onClick={()=>decline(req.id)} disabled={!!acting}
                      style={{ flex:1, background:'var(--sr-input)', border:'1px solid var(--sr-border)', borderRadius:8, color:'var(--sr-text-2)', fontWeight:700, fontSize:13, padding:'10px', cursor:acting?'not-allowed':'pointer', minHeight:44 }}>
                      Decline
                    </button>
                    <button onClick={()=>accept(req.id)} disabled={!!acting}
                      style={{ flex:2, background:acting===req.id ? 'var(--sr-success)' : 'var(--sr-accent)', border:'none', borderRadius:8, color:acting===req.id ? 'var(--sr-succ-t)' : 'var(--sr-on-acc)', fontWeight:800, fontSize:13, padding:'10px', cursor:acting?'not-allowed':'pointer', minHeight:44 }}>
                      {acting===req.id ? 'Accepting…' : 'Accept'}
                    </button>
                  </div>
                )}
              </div>
            )
          })
      }

      <p style={{ color:'var(--sr-muted)', fontSize:11, fontWeight:700, textTransform:'uppercase', letterSpacing:1, margin:'28px 0 12px' }}>
        Sent ({sent.length})
      </p>
      {sent.length === 0
        ? <p style={{ color:'var(--sr-muted)', fontSize:14 }}>No requests sent yet.</p>
        : sent.map(req => {
            const s = STATUS[req.status] ?? STATUS.pending
            const p = req.to_profile
            return (
              <div key={req.id} style={{ background:'var(--sr-card)', border:'1px solid var(--sr-border)', borderRadius:12, padding:'14px 16px', marginBottom:10 }}>
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
                  <div>
                    <p style={{ color:'var(--sr-text)', fontWeight:800, fontSize:14, margin:'0 0 2px' }}>{p?.name ?? '—'}</p>
                    <p style={{ color:'var(--sr-muted)', fontSize:12, margin:0 }}>
                      {[p?.city, p?.country].filter(Boolean).join(', ')} · {timeAgo(req.created_at)}
                    </p>
                  </div>
                  <span style={{ background:s.bg, color:s.color, fontSize:11, fontWeight:800, padding:'3px 8px', borderRadius:5, flexShrink:0 }}>{s.label}</span>
                </div>
                {req.status==='accepted' && p?.phone && (
                  <div style={{ background:'var(--sr-success)', border:'1px solid var(--sr-succ-t)', borderRadius:8, padding:'8px 12px', marginTop:8 }}>
                    <p style={{ color:'var(--sr-muted)', fontSize:10, margin:'0 0 2px', textTransform:'uppercase', fontWeight:700 }}>Their number</p>
                    <p style={{ color:'var(--sr-succ-t)', fontSize:15, fontWeight:800, margin:0 }}>{p.phone}</p>
                  </div>
                )}
              </div>
            )
          })
      }
    </div>
  )
}

// ─── Request to Play modal ────────────────────────────────────────────────────
function RequestModal({ profile, onClose }: { profile: Profile; onClose: () => void }) {
  const [phone,   setPhone]   = useState('')
  const [name,    setName]    = useState('')
  const [city,    setCity]    = useState('')
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [sent,    setSentOk]  = useState(false)
  const [error,   setError]   = useState('')
  const [closeHover, setCloseHover] = useState(false)

  async function submit() {
    if (!phone.trim()) { setError('Phone number is required'); return }
    setSending(true); setError('')
    try {
      const ownId    = localStorage.getItem('sparring_profile_id')
      const ownEmail = localStorage.getItem('sparring_email')
      const res = await authFetch(`${BACKEND}/sparring/requests`, {
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({
          to_profile_id: profile.id, from_phone: phone.trim(),
          requester_name: name.trim() || 'Anonymous',
          requester_city: city.trim() || profile.city,
          from_profile_id: ownId, from_email: ownEmail,
          message: message.trim(),
        }),
      })
      if (!res.ok) {
        const d = await res.json().catch(()=>({}))
        throw new Error(d.detail || 'Failed to send request')
      }
      setSentOk(true)
    } catch (e: any) { setError(e.message ?? 'Something went wrong') }
    finally { setSending(false) }
  }

  const inputBase: React.CSSProperties = {
    width:'100%', background:'#132236', border:'1px solid #1e3a5f',
    borderRadius:8, color:'#fff', fontSize:14, padding:'11px 13px',
    outline:'none', boxSizing:'border-box', fontFamily:'inherit',
  }
  const labelBase: React.CSSProperties = {
    color:'#7a9cc4', fontSize:11, fontWeight:700,
    textTransform:'uppercase', letterSpacing:0.6, display:'block', marginBottom:6,
  }

  return (
    <div
      style={{
        position:'fixed', inset:0, zIndex:200, padding:16,
        display:'flex', alignItems:'center', justifyContent:'center',
        background:'rgba(0,0,0,0.8)', backdropFilter:'blur(6px)',
      }}
      onClick={e => { if (e.target===e.currentTarget) onClose() }}
    >
      <div style={{
        background:'#0f1520', border:'1px solid #1e3a5f', borderRadius:16,
        padding:28, maxWidth:420, width:'100%',
        boxShadow:'0 24px 80px rgba(0,0,0,0.6)',
      }}>
        {sent ? (
          <div style={{ textAlign:'center', padding:'16px 0' }}>
            <p style={{ fontSize:40, margin:'0 0 14px' }}>🎾</p>
            <p style={{ color:'#fff', fontWeight:900, fontSize:20, margin:'0 0 8px', letterSpacing:-0.3 }}>Request sent!</p>
            <p style={{ color:'#7a9cc4', fontSize:14, margin:'0 0 28px', lineHeight:1.6 }}>
              {profile.name} will see your request. If they accept, you'll both get each other's number.
            </p>
            <button onClick={onClose}
              style={{ background:'var(--accent)', border:'none', borderRadius:10, color:'#000', fontWeight:800, fontSize:14, padding:'13px 32px', cursor:'pointer' }}>
              Done
            </button>
          </div>
        ) : (
          <>
            {/* Header */}
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:6 }}>
              <p style={{ color:'#fff', fontWeight:900, fontSize:17, margin:0, letterSpacing:-0.3 }}>Request to Play</p>
              <button
                onClick={onClose}
                onMouseEnter={() => setCloseHover(true)}
                onMouseLeave={() => setCloseHover(false)}
                style={{ background:'none', border:'none', color: closeHover ? '#fff' : '#4a6a8a', fontSize:24, cursor:'pointer', lineHeight:1, padding:'0 2px', transition:'color 0.12s' }}
              >×</button>
            </div>
            <p style={{ color:'#7a9cc4', fontSize:13, margin:'0 0 20px', lineHeight:1.55 }}>
              Send a request to <strong style={{ color:'#fff' }}>{profile.name}</strong>. If they accept, you'll both receive each other's contact.
            </p>

            {error && (
              <p style={{ color:'#f87171', fontSize:13, margin:'0 0 14px', background:'rgba(239,68,68,0.1)', border:'1px solid rgba(239,68,68,0.25)', borderRadius:8, padding:'8px 12px' }}>
                {error}
              </p>
            )}

            {/* Name */}
            <div style={{ marginBottom:14 }}>
              <label style={labelBase}>Your name</label>
              <input value={name} onChange={e => setName(e.target.value)} style={inputBase} placeholder="Your name" />
            </div>

            {/* City — CityPicker */}
            <div style={{ marginBottom:14 }}>
              <label style={labelBase}>Your city</label>
              <CityPicker
                value={city || undefined}
                onChange={({ city: c }) => setCity(c)}
                inputStyle={{ background:'#132236', border:'1px solid #1e3a5f', color:'#fff', fontSize:14, borderRadius:8, padding:'11px 13px', fontFamily:'inherit', outline:'none', boxSizing:'border-box' as const }}
              />
            </div>

            {/* Phone */}
            <div style={{ marginBottom:14 }}>
              <label style={labelBase}>
                Phone number <span style={{ color:'#f87171' }}>*</span>
              </label>
              <input
                value={phone} onChange={e => setPhone(e.target.value)}
                placeholder="+1 555 000 0000" type="tel" style={inputBase}
              />
            </div>

            {/* Message */}
            <div style={{ marginBottom:24 }}>
              <label style={labelBase}>Message (optional)</label>
              <textarea
                value={message} onChange={e => setMessage(e.target.value)}
                rows={3} placeholder="Hey! I'd love to hit with you sometime 🎾"
                style={{ ...inputBase, resize:'none', lineHeight:1.55 }}
              />
            </div>

            <button onClick={submit} disabled={sending}
              style={{
                width:'100%', background: sending ? 'color-mix(in srgb, var(--accent) 30%, transparent)' : 'var(--accent)',
                border:'none', borderRadius:10, color: sending ? 'var(--accent)' : '#000',
                fontWeight:800, fontSize:15, padding:'14px', cursor: sending ? 'not-allowed' : 'pointer',
                minHeight:48, letterSpacing:-0.2, transition:'opacity 0.15s',
              }}>
              {sending ? 'Sending…' : 'Send Request'}
            </button>
          </>
        )}
      </div>
    </div>
  )
}

// ─── Upload button ────────────────────────────────────────────────────────────
function UploadBtn({ onFile, children, style }: { onFile: (f: File) => void; children: React.ReactNode; style?: React.CSSProperties }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <button onClick={() => ref.current?.click()} style={{ background:'none', border:'none', padding:0, cursor:'pointer', ...style }}>
        {children}
      </button>
      <input ref={ref} type="file" accept="image/*" style={{ display:'none' }}
        onChange={e => { const f=e.target.files?.[0]; if(f) onFile(f); e.target.value='' }} />
    </>
  )
}

// ─── Log a Result modal ───────────────────────────────────────────────────────
function LogResultModal({ profileId, onClose, onLogged }: { profileId: string; onClose: () => void; onLogged: () => void }) {
  const [search,    setSearch]    = useState('')
  const [options,   setOptions]   = useState<any[]>([])
  const [opponent,  setOpponent]  = useState<any|null>(null)
  const [result,    setResult]    = useState<'win'|'loss'|'draw'>('win')
  const [score,     setScore]     = useState('')
  const [playedAt,  setPlayedAt]  = useState(() => new Date().toISOString().slice(0,10))
  const [saving,    setSaving]    = useState(false)
  const [error,     setError]     = useState('')

  useEffect(() => {
    if (!search.trim() || opponent) { setOptions([]); return }
    const t = setTimeout(() => {
      fetch(`${BACKEND}/sparring/profiles?search=${encodeURIComponent(search.trim())}&limit=6`)
        .then(r => r.ok ? r.json() : null)
        .then(d => setOptions((d?.profiles ?? []).filter((p:any) => p.id !== profileId)))
        .catch(() => {})
    }, 250)
    return () => clearTimeout(t)
  }, [search, opponent, profileId])

  async function submit() {
    if (!opponent) { setError('Pick an opponent'); return }
    setSaving(true); setError('')
    try {
      const winner = result === 'win' ? profileId : result === 'loss' ? opponent.id : 'draw'
      const res = await authFetch(`${BACKEND}/match-history`, {
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({
          player1_profile_id: profileId,
          player2_profile_id: opponent.id,
          winner_profile_id:  winner,
          score:      score.trim() || undefined,
          played_at:  playedAt,
        }),
      })
      if (!res.ok) throw new Error('Failed to log result')
      onLogged()
      onClose()
    } catch (e:any) { setError(e.message ?? 'Something went wrong') }
    finally { setSaving(false) }
  }

  const inp: React.CSSProperties = {
    width:'100%', background:'var(--sr-input)', border:'1px solid var(--sr-border)', borderRadius:8,
    color:'var(--sr-text)', fontSize:14, padding:'11px 13px', outline:'none', boxSizing:'border-box', fontFamily:'inherit',
  }
  const lbl: React.CSSProperties = {
    color:'var(--sr-muted)', fontSize:11, fontWeight:700, textTransform:'uppercase', letterSpacing:0.6, display:'block', marginBottom:6,
  }

  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.88)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:200, padding:16 }}
      onClick={e => { if (e.target===e.currentTarget) onClose() }}>
      <div style={{ background:'var(--sr-card)', border:'1px solid var(--sr-border)', borderRadius:14, padding:24, maxWidth:440, width:'100%', maxHeight:'90vh', overflowY:'auto' }}>
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:20 }}>
          <p style={{ color:'var(--sr-text)', fontWeight:800, fontSize:16, margin:0 }}>Log a Result</p>
          <button onClick={onClose} style={{ background:'none', border:'none', color:'var(--sr-muted)', fontSize:22, cursor:'pointer', lineHeight:1, padding:4 }}>×</button>
        </div>

        <div style={{ marginBottom:14 }}>
          <label style={lbl}>Opponent</label>
          {opponent ? (
            <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', background:'var(--sr-input)', border:'1px solid var(--sr-border)', borderRadius:8, padding:'10px 12px' }}>
              <span style={{ color:'var(--sr-text)', fontWeight:700, fontSize:14 }}>{opponent.name}</span>
              <button onClick={() => { setOpponent(null); setSearch('') }} style={{ background:'none', border:'none', color:'var(--sr-muted)', cursor:'pointer', fontSize:13 }}>Change</button>
            </div>
          ) : (
            <>
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by name…" style={inp} />
              {options.length > 0 && (
                <div style={{ marginTop:6, border:'1px solid var(--sr-border)', borderRadius:8, overflow:'hidden' }}>
                  {options.map(o => (
                    <button key={o.id} onClick={() => { setOpponent(o); setOptions([]) }}
                      style={{ display:'block', width:'100%', textAlign:'left', background:'var(--sr-input)', border:'none', borderBottom:'1px solid var(--sr-border)', color:'var(--sr-text)', fontSize:13, fontWeight:600, padding:'9px 12px', cursor:'pointer' }}>
                      {o.name} {o.city ? `· ${o.city}` : ''}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        <div style={{ marginBottom:14 }}>
          <label style={lbl}>Result</label>
          <div style={{ display:'flex', gap:8 }}>
            {(['win','loss','draw'] as const).map(opt => (
              <button key={opt} onClick={() => setResult(opt)}
                style={{ flex:1, background:result===opt ? 'var(--sr-accent)' : 'var(--sr-input)', border:`1px solid ${result===opt ? 'var(--sr-accent)' : 'var(--sr-border)'}`, borderRadius:8, color:result===opt ? 'var(--sr-on-acc)' : 'var(--sr-text-2)', fontWeight:700, fontSize:13, padding:'10px 8px', cursor:'pointer', textTransform:'capitalize' }}>
                {opt}
              </button>
            ))}
          </div>
        </div>

        <div style={{ marginBottom:14 }}>
          <label style={lbl}>Score (optional)</label>
          <input value={score} onChange={e => setScore(e.target.value)} placeholder="6-4, 3-6, 10-8" style={inp} />
        </div>

        <div style={{ marginBottom:20 }}>
          <label style={lbl}>Date</label>
          <input type="date" value={playedAt} onChange={e => setPlayedAt(e.target.value)} style={inp} />
        </div>

        {error && <p style={{ color:'#f87171', fontSize:13, margin:'0 0 12px' }}>{error}</p>}

        <button onClick={submit} disabled={saving || !opponent}
          style={{ width:'100%', background: saving || !opponent ? 'color-mix(in srgb, var(--accent) 40%, transparent)' : 'var(--accent)', border:'none', borderRadius:10, color:'#000', fontWeight:800, fontSize:15, padding:14, cursor: saving || !opponent ? 'not-allowed' : 'pointer', minHeight:48 }}>
          {saving ? 'Saving…' : 'Log Result'}
        </button>
      </div>
    </div>
  )
}

// ─── Match History tab ────────────────────────────────────────────────────────
function MatchHistoryTab({ profileId, isOwn }: { profileId: string; isOwn: boolean }) {
  const [data, setData] = useState<{ matches: any[]; wins: number; losses: number; draws: number } | null>(null)
  const [loading, setLoading] = useState(true)
  const [showLog, setShowLog] = useState(false)

  const refresh = useCallback(() => {
    setLoading(true)
    fetch(`${BACKEND}/match-history?profile_id=${profileId}`)
      .then(r => r.ok ? r.json() : null)
      .then(d => setData(d))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [profileId])

  useEffect(() => { refresh() }, [refresh])

  if (loading) return <p style={{ color:'var(--sr-muted)', textAlign:'center', padding:'40px 0', fontSize:14 }}>Loading…</p>

  const matches = data?.matches ?? []

  return (
    <div>
      <div style={{ display:'flex', gap:10, marginBottom: isOwn ? 14 : 24 }}>
        {[
          { label:'Wins',   val: data?.wins   ?? 0, color:'var(--accent)' },
          { label:'Losses', val: data?.losses ?? 0, color:'#f87171' },
          { label:'Draws',  val: data?.draws  ?? 0, color:'var(--sr-muted)' },
        ].map(s => (
          <div key={s.label} style={{ flex:1, background:'var(--sr-card)', border:'1px solid var(--sr-border)', borderRadius:10, padding:'14px 12px', textAlign:'center' }}>
            <p style={{ color:s.color, fontSize:28, fontWeight:900, margin:'0 0 2px', letterSpacing:-1 }}>{s.val}</p>
            <p style={{ color:'var(--sr-muted)', fontSize:11, fontWeight:700, margin:0, textTransform:'uppercase', letterSpacing:0.5 }}>{s.label}</p>
          </div>
        ))}
      </div>

      {isOwn && (
        <button onClick={() => setShowLog(true)}
          style={{ ...primaryButtonStyle({ compact:true }), width:'100%', marginBottom:24 }}>
          + Log a Result
        </button>
      )}

      {showLog && (
        <LogResultModal profileId={profileId} onClose={() => setShowLog(false)} onLogged={refresh} />
      )}

      {matches.length === 0 ? (
        <div style={{ textAlign:'center', padding:'40px 0' }}>
          <p style={{ fontSize:36, margin:'0 0 10px' }}>🎾</p>
          <p style={{ color:'var(--sr-text)', fontWeight:800, fontSize:15, margin:'0 0 6px' }}>No matches logged yet</p>
          <p style={{ color:'var(--sr-muted)', fontSize:13, margin:0 }}>Log a match result after playing to track your record.</p>
        </div>
      ) : (
        <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
          {matches.map((m: any) => {
            const opp = m.opponent ?? {}
            const resultColor = m.result === 'win' ? 'var(--accent)' : m.result === 'loss' ? '#f87171' : 'var(--sr-muted)'
            const resultLabel = m.result === 'win' ? 'W' : m.result === 'loss' ? 'L' : 'D'
            return (
              <div key={m.id} style={{ background:'var(--sr-card)', border:'1px solid var(--sr-border)', borderRadius:12, padding:'12px 14px', display:'flex', alignItems:'center', gap:12 }}>
                <div style={{ width:36, height:36, borderRadius:8, background:`${resultColor}18`, border:`1px solid ${resultColor}44`, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
                  <span style={{ color:resultColor, fontSize:16, fontWeight:900 }}>{resultLabel}</span>
                </div>
                <div style={{ width:36, height:36, borderRadius:'50%', flexShrink:0, background: opp.photo_url ? `url(${opp.photo_url}) center/cover no-repeat` : 'var(--sr-accent)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:14, fontWeight:900, color:'var(--sr-on-acc)', overflow:'hidden' }}>
                  {!opp.photo_url && (opp.name ?? '?')[0]?.toUpperCase()}
                </div>
                <div style={{ flex:1, minWidth:0 }}>
                  <p style={{ color:'var(--sr-text)', fontWeight:800, fontSize:14, margin:'0 0 1px', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                    {opp.name
                      ? <Link href={`/sparring/${opp.id}`} style={{ color:'var(--sr-text)', textDecoration:'none' }}>{opp.name}</Link>
                      : 'Unknown opponent'}
                  </p>
                  <p style={{ color:'var(--sr-muted)', fontSize:11, margin:0 }}>
                    {m.score ? `${m.score} · ` : ''}
                    {m.played_at ? new Date(m.played_at).toLocaleDateString('en-US', { month:'short', day:'numeric', year:'numeric' }) : ''}
                    {m.format ? ` · ${m.format}` : ''}
                  </p>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ─── Coach Inquiry modal ──────────────────────────────────────────────────────
function CoachInquiryModal({ profile, onClose }: { profile: Profile; onClose: () => void }) {
  const [cName,   setCName]   = useState('')
  const [cEmail,  setCEmail]  = useState('')
  const [cPhone,  setCPhone]  = useState('')
  const [cLevel,  setCLevel]  = useState('')
  const [cGoals,  setCGoals]  = useState('')
  const [cAvail,  setCAvail]  = useState('')
  const [cMsg,    setCMsg]    = useState('')
  const [sending, setSending] = useState(false)
  const [sent,    setSent]    = useState(false)
  const [error,   setError]   = useState('')

  useEffect(() => {
    const saved = localStorage.getItem('sparring_email')
    if (saved) setCEmail(saved)
  }, [])

  async function submit() {
    if (!cName.trim() || !cEmail.trim()) { setError('Name and email are required'); return }
    setSending(true); setError('')
    try {
      const res = await fetch(`${BACKEND}/coach-inquiries`, {
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({
          coach_profile_id: profile.id,
          inquirer_name:    cName.trim(),
          inquirer_email:   cEmail.trim(),
          inquirer_phone:   cPhone.trim() || undefined,
          level:            cLevel || undefined,
          goals:            cGoals.trim() || undefined,
          availability:     cAvail.trim() || undefined,
          message:          cMsg.trim() || undefined,
        }),
      })
      if (!res.ok) { const d = await res.json().catch(()=>({})); throw new Error(d.detail || 'Failed to send') }
      setSent(true)
    } catch (e: any) { setError(e.message ?? 'Something went wrong') }
    finally { setSending(false) }
  }

  const inp: React.CSSProperties = {
    width:'100%', background:'#132236', border:'1px solid #1e3a5f',
    borderRadius:8, color:'#fff', fontSize:14, padding:'11px 13px',
    outline:'none', boxSizing:'border-box', fontFamily:'inherit',
  }
  const lbl: React.CSSProperties = {
    color:'#7a9cc4', fontSize:11, fontWeight:700,
    textTransform:'uppercase', letterSpacing:0.6, display:'block', marginBottom:6,
  }

  return (
    <div style={{ position:'fixed', inset:0, zIndex:200, padding:16, display:'flex', alignItems:'center', justifyContent:'center', background:'rgba(0,0,0,0.8)', backdropFilter:'blur(6px)' }}
      onClick={e => { if (e.target===e.currentTarget) onClose() }}>
      <div style={{ background:'#0f1520', border:'1px solid #1e3a5f', borderRadius:16, padding:28, maxWidth:440, width:'100%', maxHeight:'90vh', overflowY:'auto', boxShadow:'0 24px 80px rgba(0,0,0,0.6)' }}>
        {sent ? (
          <div style={{ textAlign:'center', padding:'16px 0' }}>
            <p style={{ fontSize:40, margin:'0 0 14px' }}>✅</p>
            <p style={{ color:'#fff', fontWeight:900, fontSize:20, margin:'0 0 8px', letterSpacing:-0.3 }}>Inquiry sent!</p>
            <p style={{ color:'#7a9cc4', fontSize:14, margin:'0 0 28px', lineHeight:1.6 }}>
              {profile.name} will get your details by email and reach out.
            </p>
            <button onClick={onClose} style={{ background:'var(--accent)', border:'none', borderRadius:10, color:'#000', fontWeight:800, fontSize:14, padding:'13px 32px', cursor:'pointer' }}>Done</button>
          </div>
        ) : (
          <>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:6 }}>
              <p style={{ color:'#fff', fontWeight:900, fontSize:17, margin:0, letterSpacing:-0.3 }}>Contact Coach</p>
              <button onClick={onClose} style={{ background:'none', border:'none', color:'#4a6a8a', fontSize:24, cursor:'pointer', lineHeight:1, padding:'0 2px' }}>×</button>
            </div>
            <p style={{ color:'#7a9cc4', fontSize:13, margin:'0 0 20px', lineHeight:1.55 }}>
              Send a coaching inquiry to <strong style={{ color:'#fff' }}>{profile.name}</strong>. They'll receive your details by email.
            </p>
            {error && (
              <p style={{ color:'#f87171', fontSize:13, margin:'0 0 14px', background:'rgba(239,68,68,0.1)', border:'1px solid rgba(239,68,68,0.25)', borderRadius:8, padding:'8px 12px' }}>{error}</p>
            )}
            <div style={{ marginBottom:14 }}>
              <label style={lbl}>Your name <span style={{ color:'#f87171' }}>*</span></label>
              <input value={cName} onChange={e => setCName(e.target.value)} style={inp} placeholder="Your name" />
            </div>
            <div style={{ marginBottom:14 }}>
              <label style={lbl}>Your email <span style={{ color:'#f87171' }}>*</span></label>
              <input value={cEmail} onChange={e => setCEmail(e.target.value)} type="email" style={inp} placeholder="you@example.com" />
            </div>
            <div style={{ marginBottom:14 }}>
              <label style={lbl}>Phone (optional)</label>
              <input value={cPhone} onChange={e => setCPhone(e.target.value)} type="tel" style={inp} placeholder="+1 555 000 0000" />
            </div>
            <div style={{ marginBottom:14 }}>
              <label style={lbl}>Your level</label>
              <select value={cLevel} onChange={e => setCLevel(e.target.value)} style={{ ...inp, cursor:'pointer' }}>
                <option value="">Select level</option>
                {['Beginner','Intermediate','Advanced','Competitive'].map(l => <option key={l} value={l}>{l}</option>)}
              </select>
            </div>
            <div style={{ marginBottom:14 }}>
              <label style={lbl}>Training goals</label>
              <textarea value={cGoals} onChange={e => setCGoals(e.target.value)} rows={2} placeholder="What do you want to improve?" style={{ ...inp, resize:'none', lineHeight:1.55 }} />
            </div>
            <div style={{ marginBottom:14 }}>
              <label style={lbl}>Availability</label>
              <input value={cAvail} onChange={e => setCAvail(e.target.value)} style={inp} placeholder="e.g. Weekday mornings, weekends" />
            </div>
            <div style={{ marginBottom:24 }}>
              <label style={lbl}>Message (optional)</label>
              <textarea value={cMsg} onChange={e => setCMsg(e.target.value)} rows={2} placeholder="Anything else you'd like to share" style={{ ...inp, resize:'none', lineHeight:1.55 }} />
            </div>
            <button onClick={submit} disabled={sending}
              style={{ width:'100%', background:sending ? 'color-mix(in srgb, var(--accent) 30%, transparent)' : 'var(--accent)', border:'none', borderRadius:10, color:sending ? 'var(--accent)' : '#000', fontWeight:800, fontSize:15, padding:'14px', cursor:sending ? 'not-allowed' : 'pointer', minHeight:48, letterSpacing:-0.2, transition:'opacity 0.15s' }}>
              {sending ? 'Sending…' : 'Send Inquiry'}
            </button>
          </>
        )}
      </div>
    </div>
  )
}

// ─── Referral card ────────────────────────────────────────────────────────────
function ReferralCard({ profileId }: { profileId: string }) {
  const [data, setData]     = useState<any>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    fetch(`${BACKEND}/referrals/my-link?profile_id=${profileId}`)
      .then(r => r.ok ? r.json() : null)
      .then(d => setData(d))
      .catch(() => {})
  }, [profileId])

  if (!data) return null

  const link    = `https://tennisace.live/r/${data.referral_code}`
  const waText  = encodeURIComponent(`Join me on TennisAce — find tennis partners in your city! ${link}`)

  function copy() {
    navigator.clipboard.writeText(link)
      .then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000) })
      .catch(() => {})
  }

  return (
    <div style={{ background:'var(--sr-card)', border:'1px solid var(--sr-border)', borderRadius:12, padding:'16px', marginBottom:18 }}>
      <p style={{ color:'var(--sr-muted)', fontSize:11, fontWeight:700, textTransform:'uppercase', letterSpacing:0.7, margin:'0 0 10px' }}>
        Invite Friends
      </p>
      <div style={{ display:'flex', gap:8, alignItems:'center', marginBottom:12, flexWrap:'wrap' }}>
        <span style={{ flex:1, background:'var(--sr-input)', border:'1px solid var(--sr-border)', borderRadius:8, color:'var(--sr-text-2)', fontSize:12, padding:'8px 10px', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap', minWidth:0 }}>
          tennisace.live/r/{data.referral_code}
        </span>
        <button onClick={copy} style={{ flexShrink:0, background:copied ? 'var(--sr-success)' : 'var(--sr-accent)', border:'none', borderRadius:8, color:copied ? 'var(--sr-succ-t)' : 'var(--sr-on-acc)', fontWeight:800, fontSize:12, padding:'8px 14px', cursor:'pointer', whiteSpace:'nowrap' }}>
          {copied ? '✓ Copied' : 'Copy'}
        </button>
        <a href={`https://wa.me/?text=${waText}`} target="_blank" rel="noopener noreferrer"
          style={{ flexShrink:0, background:'#25D366', borderRadius:8, color:'#fff', fontWeight:800, fontSize:12, padding:'8px 12px', textDecoration:'none', display:'inline-flex', alignItems:'center', gap:5, whiteSpace:'nowrap' }}>
          📲 WhatsApp
        </a>
      </div>
      <div style={{ display:'flex', gap:20 }}>
        <div>
          <p style={{ color:'var(--sr-text)', fontWeight:900, fontSize:20, margin:'0 0 1px', letterSpacing:-0.5 }}>{data.clicked ?? 0}</p>
          <p style={{ color:'var(--sr-muted)', fontSize:10, fontWeight:700, margin:0, textTransform:'uppercase', letterSpacing:0.5 }}>Clicks</p>
        </div>
        <div>
          <p style={{ color:'var(--accent)', fontWeight:900, fontSize:20, margin:'0 0 1px', letterSpacing:-0.5 }}>{data.converted ?? 0}</p>
          <p style={{ color:'var(--sr-muted)', fontSize:10, fontWeight:700, margin:0, textTransform:'uppercase', letterSpacing:0.5 }}>Joined</p>
        </div>
      </div>
    </div>
  )
}

// ─── Field definitions ────────────────────────────────────────────────────────
const FIELD_DEFS: FieldDef[] = [
  { key:'level',         label:'Tennis Level',  type:'select',       options:LEVEL_OPTS  },
  { key:'play_style',    label:'Play Style',    type:'select',       options:STYLE_OPTS  },
  { key:'dominant_hand', label:'Dominant Hand', type:'select',       options:HAND_OPTS   },
  { key:'backhand',      label:'Backhand',      type:'select',       options:BACK_OPTS   },
  { key:'surface',       label:'Fav Surface',   type:'surface-multi'                     },
  { key:'years_playing', label:'Years Playing', type:'number'                            },
  { key:'city',          label:'City',          type:'text'                              },
  { key:'country',       label:'Country',       type:'text'                              },
  { key:'bio',           label:'Bio',           type:'textarea'                          },
]

const COACH_LEVEL_OPTS    = ['Beginner friendly', 'Intermediate', 'Advanced', 'Professional', 'All levels']
const COACH_FORMAT_LABELS: Record<string, string> = {
  private: 'Private 1-on-1', group: 'Group sessions',
  cardio: 'Cardio tennis', match: 'Match play', video: 'Video analysis',
}
const LANGUAGE_OPTS = ['English', 'Spanish', 'French', 'German', 'Arabic', 'Hindi', 'Other']

const COACH_FORMAT_OPTS = Object.keys(COACH_FORMAT_LABELS)

const COACH_FIELD_DEFS: FieldDef[] = [
  { key:'coaching_level',  label:'Coaching Level', type:'select',       options:COACH_LEVEL_OPTS  },
  { key:'coaching_format', label:'Format',          type:'surface-multi', options:COACH_FORMAT_OPTS },
  { key:'years_coaching',  label:'Years Coaching', type:'number'                                   },
  { key:'certifications',  label:'Certifications', type:'text'                                     },
  { key:'languages',       label:'Languages',       type:'surface-multi', options:LANGUAGE_OPTS     },
  { key:'academy',         label:'Academy / Club', type:'text'                                     },
  { key:'surface',         label:'Surfaces',        type:'surface-multi'                            },
  { key:'city',            label:'City',            type:'text'                                     },
  { key:'bio',             label:'About Coaching', type:'textarea'                                 },
]

// ─── Main page ────────────────────────────────────────────────────────────────
export default function SparringProfilePage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()

  const [profile,       setProfile]       = useState<Profile|null>(null)
  const [loading,       setLoading]       = useState(true)
  const [error,         setError]         = useState('')
  const [isOwn,         setIsOwn]         = useState(false)
  const [activeTab,     setActiveTab]     = useState<'overview'|'history'|'partners'|'requests'>('overview')
  const [editField,     setEditField]     = useState<FieldDef|null>(null)
  const [savingField,   setSavingField]   = useState(false)
  const [showRequest,   setShowRequest]   = useState(false)
  const [uploading,     setUploading]     = useState<'cover'|'avatar'|null>(null)
  const [uploadError,   setUploadError]   = useState<string|null>(null)
  const [partnersCount,    setPartnersCount]    = useState(0)
  const [showCoachInquiry, setShowCoachInquiry] = useState(false)
  const [h2h,              setH2h]              = useState<any>(null)
  const [followCounts,     setFollowCounts]     = useState({ followers: 0, following: 0 })
  const [isFollowing,      setIsFollowing]      = useState(false)
  const [followBusy,       setFollowBusy]       = useState(false)
  const [ownProfileId,     setOwnProfileId]     = useState<string|null>(null)

  useEffect(() => {
    fetch(`${BACKEND}/sparring/profiles/${id}`)
      .then(r => r.ok ? r.json() : Promise.reject('not found'))
      .then(data => setProfile(data))
      .catch(() => setError('Profile not found.'))
      .finally(() => setLoading(false))
  }, [id])

  useEffect(() => {
    const own = localStorage.getItem('sparring_profile_id')
    setIsOwn(own === id)
    setOwnProfileId(own)
  }, [id])

  const refreshFollowCounts = useCallback(() => {
    fetch(`${BACKEND}/social/counts/${id}`)
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (d) setFollowCounts({ followers: d.followers, following: d.following }) })
      .catch(() => {})
  }, [id])

  useEffect(() => { refreshFollowCounts() }, [refreshFollowCounts])

  useEffect(() => {
    if (!ownProfileId || ownProfileId === id) return
    fetch(`${BACKEND}/social/status?follower_id=${ownProfileId}&following_id=${id}`)
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (d) setIsFollowing(d.following) })
      .catch(() => {})
  }, [ownProfileId, id])

  async function toggleFollow() {
    if (!ownProfileId) { router.push(`/sparring/create?from=follow&redirect=/sparring/${id}`); return }
    setFollowBusy(true)
    const next = !isFollowing
    setIsFollowing(next)
    try {
      const fr = await fetch(`${BACKEND}/social/${next ? 'follow' : 'unfollow'}`, {
        method: 'POST', headers: await authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ follower_id: ownProfileId, following_id: id }),
      })
      if (handleAuthFailure(fr.status)) return
      if (!fr.ok) setIsFollowing(!next)
      refreshFollowCounts()
    } catch { setIsFollowing(!next) }
    finally { setFollowBusy(false) }
  }

  useEffect(() => {
    const email = localStorage.getItem('sparring_email')
    if (!email) return
    Promise.all([
      authFetch(`${BACKEND}/sparring/requests/received?email=${encodeURIComponent(email)}`).then(r=>r.ok?r.json():{requests:[]}),
      authFetch(`${BACKEND}/sparring/requests/sent?email=${encodeURIComponent(email)}`    ).then(r=>r.ok?r.json():{requests:[]}),
    ]).then(([rec, sent]) => {
      const n =
        (rec.requests??[]).filter((r:any)=>r.status==='accepted').length +
        (sent.requests??[]).filter((r:any)=>r.status==='accepted').length
      setPartnersCount(n)
    }).catch(()=>{})
  }, [id])

  useEffect(() => {
    const ownId = typeof window !== 'undefined' ? localStorage.getItem('sparring_profile_id') : null
    if (!ownId || ownId === id) return
    fetch(`${BACKEND}/match-history/h2h?player1=${ownId}&player2=${id}`)
      .then(r => r.ok ? r.json() : null)
      .then(data => { if (data && data.total > 0) setH2h({ ...data, ownId }) })
      .catch(() => {})
  }, [id])

  async function saveField(field: FieldDef, value: any) {
    if (!profile) return
    setSavingField(true)
    try {
      const body: Record<string,any> = field.key==='surface'
        ? { surface: Array.isArray(value) ? value : [] }
        : { [field.key]: value }
      const res = await fetch(`${BACKEND}/sparring/profiles/${id}`, {
        method:'PUT', headers: await authHeaders({'Content-Type':'application/json'}),
        body: JSON.stringify(body),
      })
      if (handleAuthFailure(res.status)) return
      if (res.ok) { setProfile(await res.json()); setEditField(null) }
    } catch {} finally { setSavingField(false) }
  }

  async function uploadImage(type: 'cover'|'avatar', file: File) {
    if (!profile) return
    if (!supabase) { setUploadError('Storage not configured'); return }
    setUploading(type)
    setUploadError(null)
    try {
      const ext = (file.name.split('.').pop() ?? 'jpg').toLowerCase()
      const sres = await fetch(`${BACKEND}/media/sign`, {
        method: 'POST', headers: await authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ profile_id: id, kind: type, ext }),
      })
      if (handleAuthFailure(sres.status)) return
      if (!sres.ok) throw new Error('Could not start upload')
      const sign = await sres.json()
      const { error: upErr } = await supabase.storage.from(BUCKET).uploadToSignedUrl(sign.path, sign.token, file)
      if (upErr) throw new Error(upErr.message)
      const data = { publicUrl: sign.public_url }
      const res = await fetch(`${BACKEND}/sparring/profiles/${id}`, {
        method: 'PUT', headers: await authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(type === 'cover' ? { cover_url: data.publicUrl } : { photo_url: data.publicUrl }),
      })
      if (!res.ok) throw new Error('Failed to save photo URL')
      setProfile(await res.json())
    } catch (e: any) {
      setUploadError(e?.message ?? 'Upload failed')
    } finally {
      setUploading(null)
    }
  }

  function getFieldDisplay(f: FieldDef): string|null {
    if (!profile) return null
    const raw = (profile as any)[f.key]
    if (f.key === 'surface')         return Array.isArray(raw) && raw.length ? raw.join(', ') : null
    if (f.key === 'coaching_format') return Array.isArray(raw) && raw.length ? raw.map((v: string) => COACH_FORMAT_LABELS[v] ?? v).join(', ') : null
    if (f.key === 'languages')       return Array.isArray(raw) && raw.length ? raw.join(', ') : null
    return (raw==null || raw==='') ? null : String(raw)
  }

  function getFieldRaw(f: FieldDef) {
    if (!profile) return null
    return (profile as any)[f.key]
  }

  if (loading) {
    return (
      <SparringShell>
        <div style={{ minHeight:'100vh', display:'flex', alignItems:'center', justifyContent:'center' }}>
          <div style={{ width:32, height:32, borderRadius:'50%', border:'3px solid var(--sr-border)', borderTopColor:'var(--sr-accent)', animation:'spin 0.8s linear infinite' }} />
          <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
        </div>
      </SparringShell>
    )
  }

  if (error || !profile) {
    return (
      <SparringShell>
        <div style={{ minHeight:'100vh', display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', gap:16 }}>
          <p style={{ color:'var(--sr-muted)', fontSize:16 }}>{error || 'Profile not found.'}</p>
          <Link href="/sparring" style={{ color:'var(--sr-accent)', fontSize:14 }}>← Back to Find a Partner</Link>
        </div>
      </SparringShell>
    )
  }

  const initial  = (profile.name ?? '?')[0].toUpperCase()
  const ownEmail = typeof window !== 'undefined' ? (localStorage.getItem('sparring_email') ?? undefined) : undefined

  const tabs = [
    { key:'overview',  label:'Overview'  },
    { key:'history',   label:'History'   },
    { key:'partners',  label:'Partners'  },
    ...(isOwn ? [{ key:'requests', label:'Requests' }] : []),
  ] as const

  function handleRequestToPlay() {
    const hasProfile = typeof window !== 'undefined' && !!localStorage.getItem('sparring_profile_id')
    if (!hasProfile) {
      router.push(`/sparring/create?from=request&redirect=/sparring/${id}`)
      return
    }
    setShowRequest(true)
  }

  return (
    <SparringShell>
      <div className="sr-page" style={{ background:'#0d1b2e', minHeight:'100vh' }}>
        <style>{`
          @keyframes spin{to{transform:rotate(360deg)}}
          @media(max-width:600px){.rtp-btn{width:100% !important;justify-content:center !important;}}
        `}</style>

        {/* ── Cover banner ── */}
        <div style={{
          height:200, width:'100%', position:'relative', overflow:'hidden',
          background: profile.cover_url
            ? `url(${profile.cover_url}) center/cover no-repeat`
            : 'linear-gradient(135deg, #050d1a 0%, #0a1a0a 100%)',
        }}>
          {!profile.cover_url && <CourtLines />}

          <button onClick={() => router.back()}
            style={{ position:'absolute', top:14, left:14, background:'rgba(0,0,0,0.5)', border:'1px solid var(--sr-border)', borderRadius:8, color:'var(--sr-text-2)', fontSize:13, fontWeight:700, padding:'7px 13px', cursor:'pointer', backdropFilter:'blur(6px)' }}>
            ← Back
          </button>

          {isOwn && (
            <UploadBtn onFile={f => uploadImage('cover', f)}
              style={{ position:'absolute', bottom:12, right:12 }}>
              <div style={{ background:'rgba(0,0,0,0.6)', border:'1px solid var(--sr-border)', borderRadius:8, color:'var(--sr-text-2)', fontSize:12, fontWeight:700, padding:'7px 12px', backdropFilter:'blur(6px)', display:'flex', alignItems:'center', gap:6 }}>
                {uploading==='cover'
                  ? <div style={{ width:14, height:14, borderRadius:'50%', border:'2px solid var(--sr-border)', borderTopColor:'var(--sr-accent)', animation:'spin 0.7s linear infinite' }} />
                  : <>✏️ Edit cover</>}
              </div>
            </UploadBtn>
          )}
        </div>

        {/* ── Profile content ── */}
        <div style={{ maxWidth:640, margin:'0 auto', padding:'0 16px' }}>

          {/* Avatar + buttons row */}
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-end', marginTop:-48, paddingBottom:14 }}>
            <div style={{ position:'relative', flexShrink:0 }}>
              <div style={{
                width:96, height:96, borderRadius:'50%', border:'4px solid var(--sr-bg)',
                background: profile.photo_url ? `url(${profile.photo_url}) center/cover no-repeat` : 'var(--sr-accent)',
                display:'flex', alignItems:'center', justifyContent:'center',
                fontSize:36, fontWeight:900, color:'var(--sr-on-acc)', overflow:'hidden',
                position:'relative',
              }}>
                {!profile.photo_url && initial}
                {uploading === 'avatar' && (
                  <div style={{ position:'absolute', inset:0, borderRadius:'50%', background:'rgba(0,0,0,0.6)', display:'flex', alignItems:'center', justifyContent:'center' }}>
                    <div style={{ width:24, height:24, borderRadius:'50%', border:'3px solid var(--sr-border)', borderTopColor:'var(--sr-accent)', animation:'spin 0.7s linear infinite' }} />
                  </div>
                )}
              </div>
              {isOwn && (
                <UploadBtn onFile={f => uploadImage('avatar', f)} style={{ position:'absolute', bottom:2, right:2 }}>
                  <div style={{ width:26, height:26, borderRadius:'50%', background:'var(--sr-card)', border:'2px solid var(--sr-bg)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:12 }}>📷</div>
                </UploadBtn>
              )}
            </div>

            <div style={{ display:'flex', gap:8, paddingBottom:4 }}>
              {isOwn ? (
                <>
                  <Link href="/sparring/my-requests"
                    style={{ background:'transparent', border:'1px solid var(--sr-border)', borderRadius:10, color:'var(--sr-text-2)', fontWeight:700, fontSize:13, padding:'9px 14px', textDecoration:'none', whiteSpace:'nowrap', minHeight:44, display:'flex', alignItems:'center' }}>
                    📬 Requests
                  </Link>
                  <Link href={`/sparring/edit/${id}`}
                    style={{ background:'var(--sr-accent)', border:'none', borderRadius:10, color:'var(--sr-on-acc)', fontWeight:800, fontSize:13, padding:'9px 16px', textDecoration:'none', whiteSpace:'nowrap', minHeight:44, display:'flex', alignItems:'center' }}>
                    Edit Profile
                  </Link>
                </>
              ) : (
                <>
                  <button
                    onClick={toggleFollow}
                    disabled={followBusy}
                    style={{
                      background: isFollowing ? 'transparent' : 'var(--sr-accent)',
                      border: isFollowing ? '1px solid var(--sr-border)' : 'none',
                      borderRadius:10, color: isFollowing ? 'var(--sr-text-2)' : 'var(--sr-on-acc)',
                      fontWeight:800, fontSize:13, padding:'9px 16px', cursor: followBusy ? 'not-allowed' : 'pointer',
                      whiteSpace:'nowrap', minHeight:44, display:'flex', alignItems:'center',
                    }}
                  >
                    {isFollowing ? 'Following' : '+ Follow'}
                  </button>
                  <SafetyMenu targetId={id} ownId={ownProfileId} onBlocked={() => router.push('/sparring')} />
                  {(profile as any).profile_type === 'coach' ? (
                    <button
                      className="rtp-btn"
                      onClick={() => setShowCoachInquiry(true)}
                      style={{ background:'var(--sr-accent)', border:'none', borderRadius:10, color:'var(--sr-on-acc)', fontWeight:800, fontSize:13, padding:'9px 22px', cursor:'pointer', whiteSpace:'nowrap', minHeight:44, display:'flex', alignItems:'center' }}
                    >
                      Contact Coach
                    </button>
                  ) : (
                    <button
                      className="rtp-btn"
                      onClick={handleRequestToPlay}
                      style={{ background:'var(--sr-accent)', border:'none', borderRadius:10, color:'var(--sr-on-acc)', fontWeight:800, fontSize:13, padding:'9px 22px', cursor:'pointer', whiteSpace:'nowrap', minHeight:44, display:'flex', alignItems:'center' }}
                    >
                      Request to Play
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Upload error */}
          {uploadError && (
            <div style={{ background:'var(--sr-danger)', border:'1px solid var(--sr-dang-t)', borderRadius:8, padding:'8px 14px', marginBottom:12, display:'flex', alignItems:'center', justifyContent:'space-between', gap:10 }}>
              <span style={{ color:'var(--sr-dang-t)', fontSize:13 }}>{uploadError}</span>
              <button onClick={() => setUploadError(null)} style={{ background:'none', border:'none', color:'var(--sr-dang-t)', cursor:'pointer', fontSize:16, lineHeight:1, padding:2 }}>×</button>
            </div>
          )}

          {/* Profile info */}
          <div style={{ marginBottom:22 }}>
            {(profile as any).profile_type === 'coach' ? (
              (profile as any).coaching_level && (
                <span style={{ display:'inline-block', border:'1px solid #60a5fa', borderRadius:20, color:'#60a5fa', fontSize:11, fontWeight:800, padding:'3px 10px', marginBottom:8, letterSpacing:0.3 }}>
                  🎓 {(profile as any).coaching_level}
                </span>
              )
            ) : (
              profile.level && (
                <span style={{ display:'inline-block', border:'1px solid var(--sr-accent)', borderRadius:20, color:'var(--sr-accent)', fontSize:11, fontWeight:800, padding:'3px 10px', marginBottom:8, textTransform:'capitalize', letterSpacing:0.3 }}>
                  {profile.level}
                </span>
              )
            )}
            <div style={{ display:'flex', alignItems:'center', gap:10, flexWrap:'wrap', margin:'0 0 4px' }}>
              <h1 style={{ color:'var(--sr-text)', fontSize:22, fontWeight:900, margin:0, letterSpacing:-0.5, lineHeight:1.2 }}>
                {profile.name}
              </h1>
              {(profile as any).founding_number && (
                <span
                  title={`Founding Member #${(profile as any).founding_number} · ${profile.city}`}
                  style={{
                    display:'inline-flex', alignItems:'center', justifyContent:'center', flexDirection:'column',
                    width:38, height:42, flexShrink:0,
                    clipPath:'polygon(50% 0%, 93% 25%, 93% 75%, 50% 100%, 7% 75%, 7% 25%)',
                    background:'color-mix(in srgb, var(--accent) 8%, transparent)', border:'1px solid var(--accent)',
                    boxShadow:'0 0 12px color-mix(in srgb, var(--accent) 30%, transparent)',
                    color:'var(--accent)', cursor:'default', gap:1,
                  }}
                >
                  <span style={{ fontSize:7, fontWeight:800, letterSpacing:0.5 }}>FM</span>
                  <span style={{ fontSize:10, fontWeight:900 }}>#{(profile as any).founding_number}</span>
                </span>
              )}
            </div>
            {(profile.city || profile.country) && (
              <p style={{ color:'var(--sr-muted)', fontSize:14, margin:'0 0 4px' }}>
                @{[profile.city, profile.country].filter(Boolean).join(', ')}
              </p>
            )}

            {/* Coach extras: rate range + academy */}
            {(profile as any).profile_type === 'coach' && (() => {
              const p = profile as any
              const rateFrom = p.rate_from, rateTo = p.rate_to
              const hasRate = rateFrom || rateTo
              return (
                <>
                  {hasRate && (
                    <p style={{ color:'var(--accent)', fontSize:15, fontWeight:800, margin:'0 0 4px', letterSpacing:-0.3 }}>
                      {rateFrom && rateTo ? `${rateFrom} – ${rateTo}` : rateFrom ?? rateTo} / hr
                    </p>
                  )}
                  {p.academy && (
                    <p style={{ color:'var(--sr-muted)', fontSize:13, margin:'0 0 4px' }}>🏟 {p.academy}</p>
                  )}
                  {Array.isArray(p.certifications_arr) && false /* placeholder */ }
                  {p.certifications && (
                    <div style={{ display:'flex', flexWrap:'wrap', gap:5, margin:'4px 0' }}>
                      {p.certifications.split(',').map((c: string) => c.trim()).filter(Boolean).map((cert: string) => (
                        <span key={cert} style={{ background:'rgba(96,165,250,0.1)', border:'1px solid rgba(96,165,250,0.3)', borderRadius:20, color:'#60a5fa', fontSize:11, fontWeight:700, padding:'2px 9px' }}>
                          {cert}
                        </span>
                      ))}
                    </div>
                  )}
                  {Array.isArray(p.languages) && p.languages.length > 0 && (
                    <div style={{ display:'flex', flexWrap:'wrap', gap:5, margin:'4px 0' }}>
                      {p.languages.map((l: string) => (
                        <span key={l} style={{ background:'rgba(255,255,255,0.06)', border:'1px solid rgba(255,255,255,0.12)', borderRadius:20, color:'var(--sr-muted)', fontSize:11, fontWeight:600, padding:'2px 8px' }}>
                          {l}
                        </span>
                      ))}
                    </div>
                  )}
                </>
              )
            })()}

            <div style={{ display:'flex', alignItems:'center', gap:12, flexWrap:'wrap' }}>
              {partnersCount === 0 && isOwn ? (
                <a href="/sparring" style={{ color:'var(--sr-accent)', fontSize:13, fontWeight:700, textDecoration:'none' }}>
                  Find your first partner →
                </a>
              ) : (
                <p style={{ color:'var(--sr-muted)', fontSize:13, margin:0 }}>
                  {partnersCount} Tennis Partner{partnersCount !== 1 ? 's' : ''}
                </p>
              )}
              <p style={{ color:'var(--sr-muted)', fontSize:13, margin:0 }}>
                <span style={{ color:'var(--sr-text)', fontWeight:800 }}>{followCounts.followers}</span> follower{followCounts.followers !== 1 ? 's' : ''}
                {' · '}
                <span style={{ color:'var(--sr-text)', fontWeight:800 }}>{followCounts.following}</span> following
              </p>
            </div>
          </div>

          {/* Profile completion bar */}
          {isOwn && (() => {
            const p = profile as any
            const fields = p.profile_type === 'coach'
              ? [p.name, p.city, p.country, p.coaching_level, p.surface?.length, p.bio, p.photo_url, p.availability?.length]
              : [profile.name, profile.city, profile.country, profile.level, profile.surface?.length, profile.play_style, profile.dominant_hand, profile.backhand, profile.years_playing, profile.bio, profile.photo_url, profile.availability?.length]
            const filled   = fields.filter(Boolean).length
            const pct      = Math.round((filled / fields.length) * 100)
            const complete = pct === 100
            return (
              <div style={{ marginBottom:18 }}>
                <div style={{ background:'var(--sr-border)', borderRadius:2, height:4, overflow:'hidden' }}>
                  <div style={{ width:`${pct}%`, height:'100%', background:'var(--sr-accent)', borderRadius:2, transition:'width 0.5s ease' }} />
                </div>
                <p style={{ color: complete ? 'var(--sr-succ-t)' : 'var(--sr-muted)', fontSize:11, margin:'5px 0 0', fontWeight:600 }}>
                  {complete ? '✓ Profile complete' : `${pct}% profile complete`}
                </p>
              </div>
            )
          })()}

          {/* Referral card — own profile only */}
          {isOwn && <ReferralCard profileId={id} />}

          {/* Tabs */}
          <div style={{ display:'flex', borderBottom:'1px solid var(--sr-border)', marginBottom:24 }}>
            {tabs.map(tab => (
              <button key={tab.key} onClick={() => setActiveTab(tab.key as any)}
                style={{
                  background:'none', border:'none',
                  borderBottom: activeTab===tab.key ? '2px solid var(--sr-accent)' : '2px solid transparent',
                  marginBottom:-1,
                  padding:'12px 18px 11px',
                  color: activeTab===tab.key ? 'var(--sr-text)' : 'var(--sr-muted)',
                  fontWeight: activeTab===tab.key ? 800 : 600,
                  fontSize:14, cursor:'pointer', transition:'color 0.15s',
                  whiteSpace:'nowrap',
                  fontFamily: 'inherit',
                }}>
                {tab.label}
              </button>
            ))}
          </div>

          {/* Overview */}
          {activeTab==='overview' && (
            <div>
              {/* H2H panel — only when viewing someone you've played */}
              {!isOwn && h2h && h2h.total > 0 && (
                <div style={{ background:'color-mix(in srgb, var(--accent) 5%, transparent)', border:'1px solid color-mix(in srgb, var(--accent) 20%, transparent)', borderRadius:12, padding:'14px 16px', marginBottom:20 }}>
                  <p style={{ color:'var(--sr-muted)', fontSize:11, fontWeight:700, textTransform:'uppercase', letterSpacing:0.7, margin:'0 0 12px' }}>
                    Head to Head
                  </p>
                  <div style={{ display:'flex', alignItems:'center', gap:16, justifyContent:'center' }}>
                    <div style={{ textAlign:'center' }}>
                      <p style={{ color:'var(--accent)', fontSize:32, fontWeight:900, margin:'0 0 2px', letterSpacing:-1 }}>{h2h.player1_wins}</p>
                      <p style={{ color:'var(--sr-muted)', fontSize:11, fontWeight:700, margin:0 }}>You</p>
                    </div>
                    <p style={{ color:'var(--sr-muted)', fontSize:15, fontWeight:700, margin:0 }}>vs</p>
                    <div style={{ textAlign:'center' }}>
                      <p style={{ color:'#f87171', fontSize:32, fontWeight:900, margin:'0 0 2px', letterSpacing:-1 }}>{h2h.player2_wins}</p>
                      <p style={{ color:'var(--sr-muted)', fontSize:11, fontWeight:700, margin:0 }}>{profile.name.split(' ')[0]}</p>
                    </div>
                    {h2h.draws > 0 && (
                      <>
                        <p style={{ color:'var(--sr-muted)', fontSize:15, fontWeight:700, margin:0 }}>·</p>
                        <div style={{ textAlign:'center' }}>
                          <p style={{ color:'var(--sr-muted)', fontSize:32, fontWeight:900, margin:'0 0 2px', letterSpacing:-1 }}>{h2h.draws}</p>
                          <p style={{ color:'var(--sr-muted)', fontSize:11, fontWeight:700, margin:0 }}>Draws</p>
                        </div>
                      </>
                    )}
                  </div>
                  <p style={{ color:'var(--sr-muted)', fontSize:12, textAlign:'center', margin:'8px 0 0' }}>
                    {h2h.total} match{h2h.total !== 1 ? 'es' : ''} played together
                  </p>
                </div>
              )}

              {/* Field grid — different for coaches vs players */}
              {(() => {
                const isCoach = (profile as any).profile_type === 'coach'
                const defs    = isCoach ? COACH_FIELD_DEFS : FIELD_DEFS
                return (
                  <div style={{ display:'grid', gridTemplateColumns:'repeat(3, 1fr)', gap:10, marginBottom:24 }}>
                    {defs.map(f => (
                      <FieldCard
                        key={f.key}
                        fieldKey={f.key}
                        label={f.label}
                        value={getFieldDisplay(f)}
                        isOwn={isOwn}
                        onClick={() => setEditField(f)}
                      />
                    ))}
                  </div>
                )
              })()}

              {isOwn && <NotifyPrompt />}
              {isOwn && <ProfileChecklist profile={profile as any} />}
              <div id="gallery"><MediaGallery profileId={id} isOwn={isOwn} /></div>

              <VideoSection videoUrl={(profile as any).video_url} isOwn={isOwn} onEdit={() => setEditField(VIDEO_FIELD)} />

              <div style={{ background:'var(--sr-card)', border:'1px solid var(--sr-border)', borderRadius:12, padding:'16px' }}>
                <p style={{ color:'var(--sr-muted)', fontSize:11, fontWeight:700, textTransform:'uppercase', letterSpacing:0.7, margin:'0 0 14px' }}>Availability</p>
                <AvailGrid
                  slots={profile.availability ?? []}
                  isOwn={isOwn}
                  onEdit={() => setEditField({ key:'availability', label:'Availability', type:'availability' })}
                />
              </div>
            </div>
          )}

          {/* History */}
          {activeTab==='history' && <MatchHistoryTab profileId={id} isOwn={isOwn} />}

          {/* Partners */}
          {activeTab==='partners' && <PartnersTab profileId={id} />}

          {/* Requests */}
          {activeTab==='requests' && isOwn && (
            <RequestsTab email={profile.email ?? ownEmail} />
          )}
        </div>
      </div>

      {/* Edit modal */}
      {editField && (
        <EditModal
          field={editField}
          value={getFieldRaw(editField)}
          onSave={v => saveField(editField, v)}
          onClose={() => setEditField(null)}
          saving={savingField}
        />
      )}

      {/* Request modal */}
      {showRequest && <RequestModal profile={profile} onClose={() => setShowRequest(false)} />}

      {/* Coach inquiry modal */}
      {showCoachInquiry && <CoachInquiryModal profile={profile} onClose={() => setShowCoachInquiry(false)} />}
    </SparringShell>
  )
}
