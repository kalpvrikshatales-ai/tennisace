'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { authHeaders, handleAuthFailure } from '@/lib/session'

const BACKEND = process.env.NEXT_PUBLIC_API_URL || 'https://tennisace.onrender.com'

const BUCKET = 'sparring-photos'
const MAX_VIDEO_MB = 50
const MAX_ITEMS = 60

type Media = { id: string; kind: 'image' | 'video'; url: string; path: string; caption?: string | null }

// Shrink big phone photos before upload: 4MB -> ~300KB, so the grid loads fast.
async function compressImage(file: File): Promise<Blob> {
  if (file.type === 'image/gif') return file
  try {
    const bmp = await createImageBitmap(file)
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height))
    const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale)
    const canvas = document.createElement('canvas')
    canvas.width = w; canvas.height = h
    canvas.getContext('2d')!.drawImage(bmp, 0, 0, w, h)
    const blob: Blob | null = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.82))
    return blob ?? file
  } catch { return file }
}

export default function MediaGallery({ profileId, isOwn }: { profileId: string; isOwn: boolean }) {
  const [items, setItems] = useState<Media[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [open, setOpen] = useState<number | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    if (!supabase) { setLoading(false); return }
    const { data } = await supabase.from('profile_media')
      .select('id,kind,url,path,caption').eq('profile_id', profileId)
      .order('created_at', { ascending: false }).limit(MAX_ITEMS)
    setItems((data as Media[]) ?? [])
    setLoading(false)
  }, [profileId])

  useEffect(() => { load() }, [load])

  async function onFiles(files: FileList | null) {
    if (!files?.length || !supabase) return
    setBusy(true); setError('')
    try {
      for (const file of Array.from(files)) {
        if (items.length >= MAX_ITEMS) { setError(`Limit is ${MAX_ITEMS} items`); break }
        const isVideo = file.type.startsWith('video/')
        const isImage = file.type.startsWith('image/')
        if (!isVideo && !isImage) { setError('Only photos and videos are supported'); continue }
        if (isVideo && file.size > MAX_VIDEO_MB * 1024 * 1024) { setError(`Videos must be under ${MAX_VIDEO_MB}MB`); continue }

        const body: Blob = isImage ? await compressImage(file) : file
        const ext = isImage ? 'jpg' : (file.name.split('.').pop() || 'mp4').toLowerCase()
        const sres = await fetch(`${BACKEND}/media/sign`, {
          method: 'POST', headers: await authHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ profile_id: profileId, kind: 'media', ext }),
        })
        if (handleAuthFailure(sres.status)) return
        if (!sres.ok) { setError('Could not start upload. Please try again.'); continue }
        const sign = await sres.json()
        const { error: upErr } = await supabase.storage.from(BUCKET).uploadToSignedUrl(sign.path, sign.token, body, {
          contentType: isImage ? 'image/jpeg' : file.type,
        })
        if (upErr) { setError(upErr.message); continue }
        const mres = await fetch(`${BACKEND}/media`, {
          method: 'POST', headers: await authHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ profile_id: profileId, kind: isVideo ? 'video' : 'image', path: sign.path }),
        })
        if (!mres.ok) setError((await mres.json().catch(() => null))?.detail || 'Could not save upload')
      }
      await load()
    } finally { setBusy(false); if (fileRef.current) fileRef.current.value = '' }
  }

  async function remove(m: Media) {
    if (!confirm('Delete this from your profile?')) return
    setItems(prev => prev.filter(x => x.id !== m.id)); setOpen(null)
    const r = await fetch(`${BACKEND}/media/${m.id}`, { method: 'DELETE', headers: await authHeaders() })
    if (handleAuthFailure(r.status)) return
    if (!r.ok) load()
  }

  if (loading) return null
  if (!items.length && !isOwn) return null

  const current = open !== null ? items[open] : null

  return (
    <div style={{ background: 'var(--sr-card)', border: '1px solid var(--sr-border)', borderRadius: 12, padding: 16, marginBottom: 24 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <p style={{ color: 'var(--sr-muted)', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.7, margin: 0 }}>
          Photos &amp; Videos{items.length ? ` · ${items.length}` : ''}
        </p>
        {isOwn && (
          <>
            <button onClick={() => fileRef.current?.click()} disabled={busy}
              style={{ background: 'none', border: 'none', color: 'var(--sr-accent)', fontSize: 13, fontWeight: 800, cursor: 'pointer', padding: '6px 0' }}>
              {busy ? 'Uploading…' : '+ Add'}
            </button>
            <input ref={fileRef} type="file" accept="image/*,video/*" multiple style={{ display: 'none' }}
              onChange={e => onFiles(e.target.files)} />
          </>
        )}
      </div>

      {error && <p style={{ color: '#ef4444', fontSize: 12, margin: '0 0 10px' }}>{error}</p>}

      {!items.length ? (
        <button onClick={() => fileRef.current?.click()} style={{ width: '100%', border: '1px dashed var(--sr-border)', background: 'none', borderRadius: 10, padding: '28px 12px', cursor: 'pointer', color: 'var(--sr-muted)', fontSize: 13 }}>
          Share photos and videos of your game
        </button>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4 }}>
          {items.map((m, i) => (
            <button key={m.id} onClick={() => setOpen(i)} aria-label={m.kind === 'video' ? 'Play video' : 'Open photo'}
              style={{ position: 'relative', aspectRatio: '1 / 1', padding: 0, border: 'none', background: 'var(--sr-border)', cursor: 'pointer', overflow: 'hidden', borderRadius: 6 }}>
              {m.kind === 'image'
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={m.url} alt="" loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                : <>
                    <video src={`${m.url}#t=0.1`} preload="metadata" muted playsInline style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    <span style={{ position: 'absolute', right: 6, bottom: 6, background: 'rgba(0,0,0,.65)', color: '#fff', borderRadius: 4, fontSize: 11, padding: '1px 6px', fontWeight: 700 }}>▶</span>
                  </>}
            </button>
          ))}
        </div>
      )}

      {current && (
        <div onClick={() => setOpen(null)} style={{ position: 'fixed', inset: 0, zIndex: 100, background: 'rgba(0,0,0,.92)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div onClick={e => e.stopPropagation()} style={{ maxWidth: '100%', maxHeight: '100%', display: 'flex', alignItems: 'center' }}>
            {current.kind === 'image'
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={current.url} alt="" style={{ maxWidth: '100vw', maxHeight: '88vh', objectFit: 'contain' }} />
              : <video src={current.url} controls autoPlay playsInline style={{ maxWidth: '100vw', maxHeight: '88vh' }} />}
          </div>
          <button onClick={() => setOpen(null)} aria-label="Close" style={{ position: 'absolute', top: 14, right: 16, background: 'rgba(255,255,255,.15)', border: 'none', color: '#fff', width: 40, height: 40, borderRadius: 20, fontSize: 20, cursor: 'pointer' }}>✕</button>
          {open! > 0 && <button onClick={e => { e.stopPropagation(); setOpen(open! - 1) }} aria-label="Previous" style={navBtn('left')}>‹</button>}
          {open! < items.length - 1 && <button onClick={e => { e.stopPropagation(); setOpen(open! + 1) }} aria-label="Next" style={navBtn('right')}>›</button>}
          {isOwn && <button onClick={e => { e.stopPropagation(); remove(current) }} style={{ position: 'absolute', bottom: 24, background: 'rgba(239,68,68,.9)', border: 'none', color: '#fff', padding: '10px 20px', borderRadius: 8, fontWeight: 800, cursor: 'pointer' }}>Delete</button>}
        </div>
      )}
    </div>
  )
}

const navBtn = (side: 'left' | 'right'): React.CSSProperties => ({
  position: 'absolute', top: '50%', [side]: 10, transform: 'translateY(-50%)',
  background: 'rgba(255,255,255,.15)', border: 'none', color: '#fff', width: 44, height: 44, borderRadius: 22, fontSize: 26, cursor: 'pointer',
})
