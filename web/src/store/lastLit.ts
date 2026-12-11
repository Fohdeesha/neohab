import type { Hsb } from '../model/color'
import { litOf, noteLit, parseLit, serialiseLit, type Lit, type StoredLit } from '../model/lastLit'

const KEY = 'neohab:lastLit'

let map: Record<string, StoredLit> | null = null
let written = ''

function load(): Record<string, StoredLit> {
  if (map) return map
  let raw: string | null = null
  try {
    raw = localStorage.getItem(KEY)
  } catch {
    // storage unavailable (private mode)
  }
  written = raw ?? ''
  map = parseLit(raw)
  return map
}

function persist(): void {
  if (!map) return
  const next = serialiseLit(map)
  if (next === written) return
  try {
    localStorage.setItem(KEY, next)
    written = next
  } catch {
    // quota or private mode
  }
}

// armed on first use rather than at import, so the module still loads where there is no window
let listening = false

function armFlush(): void {
  if (listening || typeof window === 'undefined') return
  listening = true
  window.addEventListener('pagehide', persist)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') persist()
  })
}

export function noteLitColor(item: string, hsb: Hsb): void {
  const current = load()
  armFlush()
  if (hsb.b > 0) {
    map = noteLit(current, item, hsb)
    return
  }
  persist()
}

export function lastLit(item: string): Lit {
  return litOf(load(), item)
}
