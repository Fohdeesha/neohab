import type { Hsb } from './color'
import { emptyMap, lookup } from './lookup'

export const FULL_BRIGHTNESS = 100

export const LIT_CAP = 200

// stored as [h, s, b]; a bare number is a brightness alone, which is all older builds kept
export type StoredLit = number | [number, number, number]

export interface Lit {
  b: number
  h?: number
  s?: number
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const brightness = (v: unknown): v is number => finite(v) && v > 0 && v <= 100
const hue = (v: unknown): v is number => finite(v) && v >= 0 && v <= 360
const saturation = (v: unknown): v is number => finite(v) && v >= 0 && v <= 100

function readLit(v: unknown): Lit | undefined {
  if (brightness(v)) return { b: v }
  if (Array.isArray(v) && v.length === 3 && hue(v[0]) && saturation(v[1]) && brightness(v[2])) {
    return { h: v[0], s: v[1], b: v[2] }
  }
  return undefined
}

export function litOf(map: Record<string, StoredLit>, item: string): Lit {
  return readLit(lookup(map, item)) ?? { b: FULL_BRIGHTNESS }
}

export function noteLit(map: Record<string, StoredLit>, item: string, hsb: Hsb): Record<string, StoredLit> {
  const entry: [number, number, number] = [hsb.h, hsb.s, hsb.b]
  if (!item || !readLit(entry)) return map
  const was = lookup(map, item)
  if (Array.isArray(was) && was.every((v, i) => v === entry[i])) return map
  const out = emptyMap<StoredLit>()
  for (const [k, v] of Object.entries(map)) if (k !== item) out[k] = v
  out[item] = entry
  const keys = Object.keys(out)
  for (const k of keys.slice(0, Math.max(0, keys.length - LIT_CAP))) delete out[k]
  return out
}

// a lamp that reports black once it is off (a DMX strip reads its state back from RGB) has forgotten its
// colour, so only then does the remembered one win over what the item says
export function relit(current: Hsb, lit: Lit): Hsb {
  const forgotten = current.h === 0 && current.s === 0
  if (forgotten && lit.h !== undefined && lit.s !== undefined) return { h: lit.h, s: lit.s, b: lit.b }
  return { ...current, b: lit.b }
}

export function parseLit(raw: string | null | undefined): Record<string, StoredLit> {
  const out = emptyMap<StoredLit>()
  if (!raw) return out
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return out
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return out
  for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
    const lit = readLit(v)
    if (lit) out[k] = lit.h === undefined || lit.s === undefined ? lit.b : [lit.h, lit.s, lit.b]
  }
  const keys = Object.keys(out)
  for (const k of keys.slice(0, Math.max(0, keys.length - LIT_CAP))) delete out[k]
  return out
}

export function serialiseLit(map: Record<string, StoredLit>): string {
  return JSON.stringify(map)
}
