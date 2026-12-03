import { beforeEach, describe, expect, it } from 'vitest'
import { fieldBounds, lineupBounds } from '../geometry/snap'
import { DEFAULT_RULES } from '../model/defaults'
import { buildTimeline } from '../playback/timeline'
import { absolutePath } from '../routes/assignments'
import { checkPlay } from '../rules/checkPlay'
import { parsePlaybook } from '../storage/playbookFile'
import { resetEditor, useEditor } from '../store/editorStore'
import { adoptPlays } from './library'
import { starterPlays } from './starterPlays'

const state = () => useEditor.getState()
const starters = starterPlays(DEFAULT_RULES)

beforeEach(resetEditor)

describe('starter plays', () => {
  it('has a good handful, each with its own name', () => {
    expect(starters.length).toBeGreaterThanOrEqual(10)
    expect(new Set(starters.map((p) => p.name)).size).toBe(starters.length)
  })

  it('breaks no league rule', () => {
    for (const play of starters) expect(checkPlay(play, DEFAULT_RULES), play.name).toEqual([])
  })

  it('starts at midfield with seven players lined up legally and every path inside the field', () => {
    for (const play of starters) {
      expect(play.ballOn, play.name).toBe(25)
      expect(play.players, play.name).toHaveLength(7)
      const lineup = lineupBounds(play.ballOn, DEFAULT_RULES)
      const field = fieldBounds(play.ballOn, DEFAULT_RULES)
      for (const player of play.players) {
        expect(player.start.y, `${play.name} ${player.label}`).toBeLessThanOrEqual(lineup.yMax)
        expect(Math.abs(player.start.x), `${play.name} ${player.label}`).toBeLessThanOrEqual(lineup.xMax)
      }
      for (const a of play.assignments) {
        const player = play.players.find((p) => p.id === a.playerId)!
        for (const p of absolutePath(play, player, a)) {
          expect(Math.abs(p.x), `${play.name} ${player.label}`).toBeLessThanOrEqual(field.xMax)
          expect(p.y, `${play.name} ${player.label}`).toBeLessThanOrEqual(field.yMax)
        }
      }
    }
  })

  it('has exactly one primary route each, and it has somewhere to go', () => {
    for (const play of starters) {
      const primary = play.assignments.filter((a) => a.primary)
      expect(primary, play.name).toHaveLength(1)
      expect(primary[0].path.length, play.name).toBeGreaterThan(0)
    }
  })

  it('reads as a valid playbook, and plays back', () => {
    const book = parsePlaybook({ schemaVersion: 1, id: 'x', name: 'Starters', plays: starters })
    expect(book.plays).toEqual(starters)
    for (const play of starters) expect(buildTimeline(play).end, play.name).toBeGreaterThan(1)
  })

  it('fits a narrower field', () => {
    const narrow = { ...DEFAULT_RULES, fieldWidth: 30 }
    for (const play of starterPlays(narrow)) {
      for (const a of play.assignments) {
        const player = play.players.find((p) => p.id === a.playerId)!
        for (const p of absolutePath(play, player, a)) expect(Math.abs(p.x), play.name).toBeLessThanOrEqual(15)
      }
    }
  })
})

describe('adding plays from somewhere else', () => {
  it('copies them in with new ids and the next call numbers, and opens the first', () => {
    const before = state().plays
    const added = state().addPlays(starters.slice(0, 3))
    expect(added).toBe(3)
    const plays = state().plays
    expect(plays).toHaveLength(before.length + 3)
    expect(plays.slice(-3).map((p) => p.number)).toEqual([2, 3, 4])
    expect(plays.slice(-3).map((p) => p.name)).toEqual(starters.slice(0, 3).map((p) => p.name))
    expect(new Set(plays.map((p) => p.id)).size).toBe(plays.length)
    for (const p of plays.slice(-3)) expect(p.id).not.toMatch(/^starter-/)
    expect(state().play.name).toBe(starters[0].name)
  })

  it('can add the same play twice, as two separate plays', () => {
    state().addPlays([starters[0]])
    state().addPlays([starters[0]])
    expect(state().plays.filter((p) => p.name === starters[0].name)).toHaveLength(2)
  })

  it('leaves the source untouched and keeps this team’s genders, not the sender’s', () => {
    state().setGender('p-x', 'F')
    const theirs = structuredClone(starters[0])
    theirs.players = theirs.players.map((p) => (p.label === 'Y' ? { ...p, gender: 'M' as const } : p))
    const snapshot = structuredClone(theirs)
    state().addPlays([theirs])
    expect(theirs).toEqual(snapshot)
    const added = state().plays.at(-1)!
    expect(added.players.find((p) => p.label === 'X')!.gender).toBe('F')
    expect(added.players.find((p) => p.label === 'Y')!.gender).toBeUndefined()
  })

  it('fits plays from a bigger field onto this one', () => {
    const wide = starterPlays({ ...DEFAULT_RULES, fieldWidth: 53 })
    const narrow = { ...DEFAULT_RULES, fieldWidth: 30 }
    for (const play of adoptPlays(wide, [], narrow)) {
      for (const player of play.players) expect(Math.abs(player.start.x), play.name).toBeLessThanOrEqual(15)
    }
  })

  it('adds nothing when given nothing', () => {
    const before = state().plays
    expect(state().addPlays([])).toBe(0)
    expect(state().plays).toBe(before)
  })
})
