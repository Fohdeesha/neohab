import { describe, expect, it } from 'vitest'
import { markDragging, unmarkDragging, useDraggingStore } from './dragging'

// openHAB accepts these as item names
const HOSTILE = ['constructor', 'toString', 'valueOf', 'hasOwnProperty', '__proto__']

describe('the dragging store', () => {
  it('takes an item in and out of the set, whatever it is called', () => {
    for (const name of HOSTILE) {
      markDragging(name)
      expect(useDraggingStore.getState().items.has(name)).toBe(true)
      unmarkDragging(name)
    }
    expect(useDraggingStore.getState().items.size).toBe(0)
  })

  it('ignores an empty item name', () => {
    markDragging('')
    expect(useDraggingStore.getState().items.has('')).toBe(false)
  })
})
