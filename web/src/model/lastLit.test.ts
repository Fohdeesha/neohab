import { describe, expect, it } from 'vitest'
import { FULL_BRIGHTNESS, LIT_CAP, litOf, noteLit, parseLit, relit, serialiseLit, type StoredLit } from './lastLit'
import { emptyMap } from './lookup'

const HOSTILE = ['constructor', 'toString', 'valueOf', 'hasOwnProperty', '__proto__']

const from = (entries: Record<string, StoredLit>): Record<string, StoredLit> => {
  const m = emptyMap<StoredLit>()
  for (const [k, v] of Object.entries(entries)) m[k] = v
  return m
}

const orange = { h: 18, s: 59, b: 56 }

describe('litOf', () => {
  it('gives back the colour that was remembered', () => {
    expect(litOf(from({ lamp: [18, 59, 56] }), 'lamp')).toEqual(orange)
  })

  it('reads a brightness an older build kept, with no colour', () => {
    expect(litOf(from({ lamp: 40 }), 'lamp')).toEqual({ b: 40 })
  })

  it('falls back to full for a lamp it has never seen lit', () => {
    expect(litOf(emptyMap<StoredLit>(), 'lamp')).toEqual({ b: FULL_BRIGHTNESS })
    expect(FULL_BRIGHTNESS).toBe(100) // openHAB's own answer for ON, so the fallback matches it
  })

  it('falls back for an item named after an Object.prototype member', () => {
    for (const name of HOSTILE) expect(litOf(emptyMap<StoredLit>(), name)).toEqual({ b: FULL_BRIGHTNESS })
    expect(litOf({ lamp: (() => 40) as unknown as number }, 'lamp')).toEqual({ b: FULL_BRIGHTNESS })
  })

  it('still reads such a name when the lamp really is called that', () => {
    for (const name of HOSTILE) expect(litOf(from({ [name]: [10, 20, 55] }), name)).toEqual({ h: 10, s: 20, b: 55 })
  })

  it('falls back rather than trusting a stored value off the scale', () => {
    for (const bad of [0, -5, 101, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(litOf(from({ lamp: bad }), 'lamp')).toEqual({ b: FULL_BRIGHTNESS })
      expect(litOf(from({ lamp: [18, 59, bad] }), 'lamp')).toEqual({ b: FULL_BRIGHTNESS })
    }
    for (const bad of [
      [-1, 59, 56],
      [361, 59, 56],
      [18, -1, 56],
      [18, 101, 56],
      [Number.NaN, 59, 56]
    ]) {
      expect(litOf(from({ lamp: bad as [number, number, number] }), 'lamp')).toEqual({ b: FULL_BRIGHTNESS })
    }
  })
})

describe('noteLit', () => {
  it('records the colour a lamp is lit in', () => {
    expect(litOf(noteLit(emptyMap<StoredLit>(), 'lamp', orange), 'lamp')).toEqual(orange)
  })

  it('ignores anything that is not a colour worth restoring', () => {
    const map = emptyMap<StoredLit>()
    for (const bad of [0, -1, 101, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(noteLit(map, 'lamp', { ...orange, b: bad })).toBe(map)
    }
    expect(noteLit(map, 'lamp', { ...orange, h: Number.NaN })).toBe(map)
    expect(noteLit(map, 'lamp', { ...orange, s: 150 })).toBe(map)
    expect(noteLit(map, '', orange)).toBe(map)
  })

  it('returns the same map when nothing changed', () => {
    const map = noteLit(emptyMap<StoredLit>(), 'lamp', orange)
    expect(noteLit(map, 'lamp', { ...orange })).toBe(map)
    expect(noteLit(map, 'lamp', { ...orange, b: 57 })).not.toBe(map)
    expect(noteLit(map, 'lamp', { ...orange, h: 19 })).not.toBe(map)
  })

  it('replaces a brightness an older build kept with the whole colour', () => {
    expect(litOf(noteLit(from({ lamp: 56 }), 'lamp', orange), 'lamp')).toEqual(orange)
  })

  it('does not mutate the map it was given', () => {
    const before = from({ lamp: [18, 59, 40] })
    noteLit(before, 'lamp', orange)
    expect(before.lamp).toEqual([18, 59, 40])
  })

  it('builds a prototype-free map, so every later read is safe too', () => {
    expect(Object.getPrototypeOf(noteLit(emptyMap<StoredLit>(), 'lamp', orange))).toBeNull()
    const hostile = noteLit(emptyMap<StoredLit>(), '__proto__', orange)
    expect(Object.getPrototypeOf(hostile)).toBeNull()
    expect(({} as Record<string, unknown>).lamp).toBeUndefined()
  })

  it('keeps the most recently seen lamps when it is full', () => {
    let map = emptyMap<StoredLit>()
    for (let i = 0; i < LIT_CAP + 5; i++) map = noteLit(map, 'lamp' + i, orange)
    expect(Object.keys(map)).toHaveLength(LIT_CAP)
    expect(litOf(map, 'lamp0')).toEqual({ b: FULL_BRIGHTNESS }) // the oldest went
    expect(litOf(map, 'lamp' + (LIT_CAP + 4))).toEqual(orange)
  })

  it('a lamp seen again survives the cap that would otherwise have dropped it', () => {
    let map = noteLit(emptyMap<StoredLit>(), 'old', orange)
    map = noteLit(map, 'old', { ...orange, b: 41 }) // seen again: moves to the end of the queue
    for (let i = 0; i < LIT_CAP - 1; i++) map = noteLit(map, 'lamp' + i, orange)
    expect(litOf(map, 'old')).toEqual({ ...orange, b: 41 })
  })
})

describe('relit', () => {
  it('brings back the remembered colour when the lamp reports black while off', () => {
    // a DMX strip reads 0,0,0 once its fade out ends
    expect(relit({ h: 0, s: 0, b: 0 }, orange)).toEqual(orange)
  })

  it('keeps the colour the item still has, at the remembered brightness', () => {
    expect(relit({ h: 18, s: 59, b: 0 }, orange)).toEqual(orange)
    // chosen while it was off, somewhere else
    expect(relit({ h: 240, s: 70, b: 0 }, orange)).toEqual({ h: 240, s: 70, b: 56 })
    // white is a colour too
    expect(relit({ h: 120, s: 0, b: 0 }, orange)).toEqual({ h: 120, s: 0, b: 56 })
  })

  it('can only restore a brightness when that is all it remembered', () => {
    expect(relit({ h: 0, s: 0, b: 0 }, { b: 40 })).toEqual({ h: 0, s: 0, b: 40 })
    expect(relit({ h: 200, s: 60, b: 0 }, { b: 40 })).toEqual({ h: 200, s: 60, b: 40 })
  })

  it('falls back to full brightness in the colour the item has', () => {
    expect(relit({ h: 200, s: 60, b: 0 }, { b: FULL_BRIGHTNESS })).toEqual({ h: 200, s: 60, b: 100 })
  })
})

describe('parseLit', () => {
  it('reads back what was written', () => {
    const map = noteLit(noteLit(emptyMap<StoredLit>(), 'a', orange), 'b', { h: 200, s: 0, b: 12 })
    expect(parseLit(serialiseLit(map))).toEqual({ a: [18, 59, 56], b: [200, 0, 12] })
  })

  it('keeps what an older build wrote', () => {
    expect(parseLit('{"a":40,"b":[18,59,56]}')).toEqual({ a: 40, b: [18, 59, 56] })
  })

  it('is an empty memory for anything it cannot read', () => {
    for (const raw of [null, undefined, '', 'not json', '[]', '"a string"', '42', 'null', '{"a":']) {
      expect(Object.keys(parseLit(raw))).toHaveLength(0)
    }
  })

  it('drops entries that are not a usable colour', () => {
    expect(
      parseLit(
        '{"a":40,"b":"70","c":0,"d":null,"e":150,"f":-3,"g":{"h":1},"i":[18,59],"j":[18,59,0],"k":[18,"59",56],"l":[400,59,56],"m":[18,59,56,1]}'
      )
    ).toEqual({ a: 40 })
  })

  it('takes an item named __proto__ as data and pollutes nothing', () => {
    const map = parseLit('{"__proto__":[18,59,56],"lamp":12}')
    expect(Object.getPrototypeOf(map)).toBeNull()
    expect(litOf(map, '__proto__')).toEqual(orange)
    expect(({} as Record<string, unknown>).lamp).toBeUndefined()
    expect(Object.getPrototypeOf({})).toBe(Object.prototype)
  })

  it('caps what it reads, so a file grown by an older build cannot come back unbounded', () => {
    const big: Record<string, number> = {}
    for (let i = 0; i < LIT_CAP + 20; i++) big['lamp' + i] = 40
    expect(Object.keys(parseLit(JSON.stringify(big)))).toHaveLength(LIT_CAP)
  })
})
