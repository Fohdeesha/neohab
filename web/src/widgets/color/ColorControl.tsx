import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { holdTookGesture } from '../../components/useLongPress'
import type { WidgetContext } from '../types'
import { useKeyboardCommit } from '../common/useKeyboardCommit'
import { useLiveCommand } from '../common/useLiveCommand'
import { useOptimisticValue } from '../common/useOptimisticValue'
import { parseHsb, sameColor, type Hsb } from '../../model/color'
import { STEADY_MS } from '../../model/steady'
import { relit } from '../../model/lastLit'
import { lastLit, noteLitColor } from '../../store/lastLit'
import { useIsDragging } from '../../store/dragging'
import { ColorSliders } from './ColorSliders'

const hsbCommand = (v: Hsb) => `${Math.round(v.h) % 360},${Math.round(v.s)},${Math.round(v.b)}`

export function ColorControl({
  item,
  ctx,
  power = false,
  config
}: {
  item: string
  ctx: WidgetContext
  power?: boolean
  config?: { liveDrag?: unknown }
}) {
  const { t } = useTranslation()
  const state = ctx.getItem(item)
  const [draft, setDraft] = useState<Hsb | null>(null)
  const optimistic = useOptimisticValue(parseHsb(state?.state), state?.state ?? '', sameColor, { item })
  const hsb = draft ?? optimistic.display

  // On brings back the colour the lamp was last seen lit in, and a state only counts once it has held for
  // STEADY_MS: a drag passes through every level, and a strip fading out reports levels on its way down
  const dragging = useIsDragging(item)
  const liveState = state?.state
  useEffect(() => {
    if (!liveState || dragging) return
    const timer = setTimeout(() => noteLitColor(item, parseHsb(liveState)), STEADY_MS)
    return () => clearTimeout(timer)
  }, [item, liveState, dragging])

  const send = (next: Hsb, command: string) => {
    optimistic.commit(next)
    void ctx.sendCommand(item, command).then((accepted) => !accepted && optimistic.cancel(next))
  }

  const commit = (next: Hsb) => {
    setDraft(null)
    if (holdTookGesture()) return
    if (!ctx.editing) send(next, hsbCommand(next))
    else optimistic.commit(next)
  }
  const commitOn = useKeyboardCommit(commit)
  const live = useLiveCommand<Hsb>({
    item,
    config,
    editing: ctx.editing,
    command: hsbCommand,
    send: (v) => ctx.sendCommand(item, hsbCommand(v)),
    onSend: optimistic.commit,
    onRefused: optimistic.cancel
  })

  const off = Math.round(hsb.b) === 0

  const press = (wanted: 'on' | 'off') => {
    if (ctx.editing || holdTookGesture()) return
    if (wanted === 'off') {
      // what is on screen is what gets switched off, even if it has not been up long enough to count yet
      if (!off) noteLitColor(item, hsb)
      send({ ...hsb, b: 0 }, 'OFF')
      return
    }
    const next = off ? relit(hsb, lastLit(item)) : hsb
    send(next, hsbCommand(next))
  }

  const button = (wanted: 'on' | 'off', active: boolean) => (
    <button
      type="button"
      className={'nh-color__pbtn' + (active ? ' nh-color__pbtn--active' : '')}
      disabled={ctx.editing}
      aria-pressed={active}
      onClick={() => press(wanted)}>
      {t(wanted === 'off' ? 'Off' : 'On')}
    </button>
  )

  return (
    <ColorSliders
      hsb={hsb}
      disabled={ctx.editing}
      onInput={(next) => {
        setDraft(next)
        live.stage(next)
      }}
      onCommit={(next) => {
        if (live.end(next)) setDraft(null)
        else commitOn.now(next)
      }}
      onKeyCommit={commitOn.key}
      onPointerDown={live.begin}
      onPointerMove={live.moved}
      onPointerCancel={() => {
        live.cancel()
        setDraft(null)
      }}
      aside={
        power ? (
          <>
            {button('off', off)}
            {button('on', !off)}
          </>
        ) : undefined
      }
    />
  )
}
