import { beforeEach, describe, expect, it } from 'vitest'
import { starterPlays } from '../library/starterPlays'
import { DEFAULT_RULES } from '../model/defaults'
import { PlaybookFormatError } from '../storage/playbookFile'
import { resetEditor, useEditor } from '../store/editorStore'
import { decodeShare, encodeShare, LONG_LINK, sharePayloadFrom, shareUrl } from './shareLink'

const state = () => useEditor.getState()
const idOf = (label: string) => state().play.players.find((p) => p.label === label)!.id

beforeEach(resetEditor)

/** A play with a bit of everything: a tree route, a primary, a hand-drawn curve, motion. */
function busyPlay() {
  state().renamePlay('Corner Strike')
  state().setRoute(idOf('X'), 'corner')
  state().setPrimary(idOf('X'), true)
  state().setRoute(idOf('Y'), 'whip')
  state().startFreehand(idOf('Z'))
  state().addStroke(Array.from({ length: 120 }, (_, i) => ({ x: 8 + Math.sin(i / 10) * 3, y: -1 + i * 0.1 })))
  state().stopFreehand()
  state().startFreehand(idOf('W'), 'motion')
  state().setDrawingStyle('points')
  state().addWaypoint({ x: 12, y: -2 })
  state().stopFreehand()
  return structuredClone(state().play)
}

describe('share links', () => {
  it('carries a play through a link and back, exactly', async () => {
    const play = busyPlay()
    const payload = await encodeShare({ name: 'Corner Strike', plays: [play] })
    const back = await decodeShare(payload)
    expect(back).toEqual({ name: 'Corner Strike', plays: [play] })
  })

  it('uses only characters that are safe in a link, and nothing in pixels', async () => {
    const payload = await encodeShare({ name: 'x', plays: [busyPlay()] })
    expect(payload).toMatch(/^z[A-Za-z0-9_-]+$/)
  })

  it('keeps a single play short enough to send anywhere', async () => {
    const payload = await encodeShare({ name: 'x', plays: [busyPlay()] })
    expect(shareUrl('https://example.test/app/', payload).length).toBeLessThan(LONG_LINK)
  })

  it('carries a whole playbook', async () => {
    const plays = starterPlays(DEFAULT_RULES)
    const back = await decodeShare(await encodeShare({ name: 'Starters', plays }))
    expect(back.plays).toEqual(plays)
  })

  it('builds the link on the app address, and reads the plays part back out of it', () => {
    const url = shareUrl('https://example.test/app/#old', 'zABC_-9')
    expect(url).toBe('https://example.test/app/#share=zABC_-9')
    expect(sharePayloadFrom(new URL(url).hash)).toBe('zABC_-9')
    expect(sharePayloadFrom('')).toBeNull()
    expect(sharePayloadFrom('#rules-check')).toBeNull()
    expect(sharePayloadFrom('#share=bad stuff')).toBeNull()
  })

  it('refuses a link that was cut short or is not ours, with a message for the user', async () => {
    const payload = await encodeShare({ name: 'x', plays: [busyPlay()] })
    await expect(decodeShare(payload.slice(0, 40))).rejects.toThrow(PlaybookFormatError)
    await expect(decodeShare('zzzzzz')).rejects.toThrow(/damaged or was cut short/)
    await expect(decodeShare('not a link')).rejects.toThrow(/damaged or was cut short/)
    const other = 'j' + btoa(JSON.stringify({ app: 'something-else', plays: [] })).replace(/=+$/, '')
    await expect(decodeShare(other)).rejects.toThrow(/not a Seven Deep share link/)
  })

  it('checks shared plays as strictly as a backup file', async () => {
    const play = busyPlay()
    const six = { ...play, players: play.players.slice(0, 6) }
    const payload = await encodeShare({ name: 'x', plays: [six] })
    await expect(decodeShare(payload)).rejects.toThrow('Play 1 has 6 players. A play needs 7.')
    await expect(decodeShare(await encodeShare({ name: 'x', plays: [] }))).rejects.toThrow(/no plays/)
  })
})
