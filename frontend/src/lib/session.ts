import { createSupabaseBrowserClient } from '@/lib/supabase-browser'

const TOKEN_KEY = 'sparring_token'

export function saveSessionToken(token?: string | null) {
  try { if (token) localStorage.setItem(TOKEN_KEY, token) } catch {}
}

export function clearSession() {
  try {
    ;['sparring_token', 'sparring_profile_id', 'sparring_email'].forEach(k => localStorage.removeItem(k))
  } catch {}
}

/** Headers proving who the caller is: our email-code session token, else a Supabase login token. */
export async function authHeaders(extra: Record<string, string> = {}): Promise<Record<string, string>> {
  const h: Record<string, string> = { ...extra }
  try {
    const t = localStorage.getItem(TOKEN_KEY)
    if (t) { h.Authorization = `Bearer ${t}`; return h }
    const sb = createSupabaseBrowserClient()
    const { data } = (await sb?.auth.getSession()) ?? { data: null }
    const at = data?.session?.access_token
    if (at) h.Authorization = `Bearer ${at}`
  } catch {}
  return h
}

/** Send the user to sign in again when the backend says their session is missing/expired. */
export function handleAuthFailure(status: number): boolean {
  if (status === 401) {
    if (typeof window !== 'undefined') window.location.href = '/sparring/login?expired=1'
    return true
  }
  return false
}

/** fetch() that also proves who the caller is. */
export async function authFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const headers = await authHeaders((init.headers as Record<string, string>) ?? {})
  return fetch(url, { ...init, headers })
}
