import { supabase } from '@/lib/supabase'
import { authHeaders } from '@/lib/session'

const BACKEND = process.env.NEXT_PUBLIC_API_URL || 'https://tennisace.onrender.com'
const BUCKET = 'sparring-photos'

async function compress(file: File, max = 1200): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file)
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height))
    const c = document.createElement('canvas')
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale)
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
    const blob: Blob | null = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85))
    return blob ?? file
  } catch { return file }
}

/** Upload a profile picture/cover through a short-lived signed URL that only the profile's owner can get. */
export async function uploadProfileImage(profileId: string, file: File, kind: 'avatar' | 'cover' = 'avatar'): Promise<string> {
  if (!supabase) throw new Error('Storage not configured')
  const body = await compress(file)
  const sres = await fetch(`${BACKEND}/media/sign`, {
    method: 'POST', headers: await authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ profile_id: profileId, kind, ext: 'jpg' }),
  })
  if (!sres.ok) throw new Error('Could not start the photo upload. Please sign in again.')
  const sign = await sres.json()
  const { error } = await supabase.storage.from(BUCKET).uploadToSignedUrl(sign.path, sign.token, body, { contentType: 'image/jpeg' })
  if (error) throw new Error(error.message)
  return sign.public_url as string
}
