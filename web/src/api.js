const TOKEN_KEY = 'krikbuzz_token'
const SCOREBOARD_KEY = 'krikbuzz_last_scoreboard'

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || ''
  } catch {
    return ''
  }
}

export function setStoredToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    // ignore storage errors
  }
}

export function saveOfflineScoreboard(scoreboard) {
  try {
    localStorage.setItem(
      SCOREBOARD_KEY,
      JSON.stringify({ scoreboard, savedAt: new Date().toISOString() }),
    )
  } catch {
    // ignore storage errors
  }
}

export function loadOfflineScoreboard() {
  try {
    const raw = localStorage.getItem(SCOREBOARD_KEY)
    if (!raw) return null
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message)
    this.status = status
    this.code = code
  }
}

export async function apiFetch(path, options = {}) {
  const token = getStoredToken()
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  const res = await fetch(path, {
    ...options,
    headers,
  })

  let data = null
  try {
    data = await res.json()
  } catch {
    data = null
  }

  if (!res.ok) {
    const code = data?.error?.code || `HTTP_${res.status}`
    const message = data?.error?.message || `Request failed (${res.status})`
    throw new ApiError(res.status, code, message)
  }
  return data
}
