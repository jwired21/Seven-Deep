import { applyFormation, getFormation } from '../formations/formations'
import { fieldBounds, lineupBounds } from '../geometry/snap'
import { midfield } from '../model/defaults'
import { createPlayers } from '../model/players'
import type { Assignment, Play, RulesProfile, Yd } from '../model/types'
import { buildRoute, getRoute, type RouteId } from '../routes/routeTree'

/** One player's job in a starter play: a template, and optionally its depth and a flip. */
type Job = RouteId | [route: RouteId, depth?: Yd, flipped?: boolean]

type StarterSpec = {
  name: string
  /** A formation id. */
  formation: string
  tags: string[]
  /** What it is for, in a line. */
  notes: string
  jobs: Record<string, Job>
  /** Label of the player whose route is the primary, drawn in red. */
  primary: string
  /** Labels in the QB's read order. */
  reads?: string[]
  /** Labels: the first hands the ball to the second. */
  handoff?: [string, string]
}

/**
 * Well-known 7-on-7 pass concepts and a run, built only from the route tree, so each one
 * can be re-depthed and flipped like any play made by hand. No blocking and no picks.
 */
const SPECS: StarterSpec[] = [
  {
    name: 'Four Verticals',
    formation: 'spread',
    tags: ['pass', 'deep'],
    notes: 'Four receivers straight up the field to stretch the deep coverage. The back is the outlet.',
    jobs: { X: 'go', Y: 'go', Z: 'go', W: 'go', RB: ['out', 2], C: ['hitch', 4] },
    primary: 'Y',
    reads: ['Y', 'Z', 'RB'],
  },
  {
    name: 'All Slants',
    formation: 'spread',
    tags: ['pass', 'quick'],
    notes: 'Quick slants from all four receivers. Throw on rhythm to whoever comes open first.',
    jobs: { X: 'slant', Y: 'slant', Z: 'slant', W: 'slant', RB: ['out', 1], C: ['hitch', 3] },
    primary: 'Z',
    reads: ['Z', 'W', 'RB'],
  },
  {
    name: 'All Hitches',
    formation: 'spread',
    tags: ['pass', 'quick'],
    notes: 'Everyone stops at 6 and turns to the QB. A safe throw against soft coverage.',
    jobs: { X: ['hitch', 6], Y: ['hitch', 6], Z: ['hitch', 6], W: ['hitch', 6], RB: ['out', 2], C: ['go', 9] },
    primary: 'W',
    reads: ['W', 'Z', 'Y'],
  },
  {
    name: 'Smash',
    formation: 'doubles',
    tags: ['pass'],
    notes: 'Outside receivers hitch, slots run the corner over the top. Read the corner defender high to low.',
    jobs: { X: ['hitch', 5], Y: ['corner', 8], Z: ['corner', 8], W: ['hitch', 5], RB: ['out', 2], C: ['in', 4] },
    primary: 'Z',
    reads: ['Z', 'W', 'C'],
  },
  {
    name: 'Mesh',
    formation: 'spread',
    tags: ['pass'],
    notes: 'Two shallow crossers pass each other over the middle, with a post and a corner behind them.',
    jobs: { X: ['post', 8], Y: ['in', 3], Z: ['in', 4], W: ['corner', 8], RB: 'wheel', C: ['hitch', 6] },
    primary: 'Y',
    reads: ['Y', 'Z', 'W'],
  },
  {
    name: 'Flood Right',
    formation: 'trips',
    tags: ['pass'],
    notes: 'Three depths on the right side: deep, middle, and flat. More receivers than that side can cover.',
    jobs: { X: ['post', 8], Y: ['out', 8], Z: ['out', 3], W: 'go', RB: ['out', 1], C: ['hitch', 4] },
    primary: 'Y',
    reads: ['W', 'Y', 'Z'],
  },
  {
    name: 'Stick',
    formation: 'trips',
    tags: ['pass', 'quick'],
    notes: 'A hitch at 5 with an out underneath it and a go to clear the sideline.',
    jobs: { X: 'slant', Y: ['hitch', 5], Z: ['out', 3], W: 'go', RB: ['out', 1, true], C: ['hitch', 3] },
    primary: 'Y',
    reads: ['Z', 'Y', 'X'],
  },
  {
    name: 'Levels',
    formation: 'doubles',
    tags: ['pass'],
    notes: 'Two in-breaking routes at different depths from the left, with a post to hold the safety.',
    jobs: { X: ['in', 4], Y: ['in', 9], Z: ['post', 8], W: 'go', RB: ['out', 2], C: ['hitch', 3] },
    primary: 'Y',
    reads: ['X', 'Y', 'Z'],
  },
  {
    name: 'Bunch Whip',
    formation: 'bunch',
    tags: ['pass', 'red zone'],
    notes: 'From the bunch: a whip back to the sideline under a corner, with an in-breaker going the other way.',
    jobs: { X: ['post', 7], Y: ['in', 5], Z: ['corner', 6], W: 'whip', RB: ['out', 1, true], C: ['hitch', 3] },
    primary: 'W',
    reads: ['W', 'Z', 'Y'],
  },
  {
    name: 'Post Wheel',
    formation: 'doubles',
    tags: ['pass', 'deep'],
    notes: 'The outside receiver runs a post to pull the deep defender inside, and the slot wheels up the sideline behind it.',
    jobs: { X: ['hitch', 5], Y: ['in', 5], Z: 'wheel', W: ['post', 6], RB: ['out', 2, true], C: ['hitch', 3] },
    primary: 'Z',
    reads: ['Z', 'W', 'Y'],
  },
  {
    name: 'Sweep Right',
    formation: 'spread',
    tags: ['run'],
    notes: 'A handoff to the back around the right side. Receivers run off their defenders. Not for the no-run zone.',
    jobs: { X: 'go', Y: ['post', 6], Z: 'go', W: 'go', RB: 'sweep' },
    primary: 'RB',
    handoff: ['QB', 'RB'],
  },
]

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-')

/**
 * The starter library, built for a rules profile: at midfield, inside that field's
 * sidelines. These are plain plays. Adding one to the playbook copies it, after which
 * it is edited like any other.
 */
export function starterPlays(rules: RulesProfile): Play[] {
  return SPECS.map((spec, index) => {
    const formation = getFormation(spec.formation)!
    const ballOn = midfield(rules)
    // On a narrow field the widest receivers are pulled in to the sideline.
    const players = applyFormation(createPlayers(formation.spots), formation, lineupBounds(ballOn, rules))
    const bounds = fieldBounds(ballOn, rules)
    const idOf = (label: string) => players.find((p) => p.label === label)!.id

    const assignments: Assignment[] = Object.entries(spec.jobs).map(([label, job]) => {
      const [routeId, depth, flipped] = typeof job === 'string' ? [job] : job
      const route = getRoute(routeId)!
      const player = players.find((p) => p.label === label)!
      const read = (spec.reads?.indexOf(label) ?? -1) + 1
      return {
        playerId: player.id,
        kind: route.kind,
        routeName: routeId,
        routeDepth: depth ?? route.defaultDepth,
        ...(flipped ? { routeFlipped: true } : {}),
        ...(read > 0 && route.kind === 'route' ? { readOrder: read } : {}),
        ...(label === spec.primary ? { primary: true } : {}),
        path: buildRoute(routeId, player.start, { depth, flipped, bounds }),
      }
    })
    if (spec.handoff) {
      assignments.push({ playerId: idOf(spec.handoff[0]), kind: 'handoff', path: [], handoffTo: idOf(spec.handoff[1]) })
    }

    return {
      id: `starter-${slug(spec.name)}`,
      number: index + 1,
      name: spec.name,
      formation: formation.name,
      tags: spec.tags,
      ballOn,
      players,
      assignments,
      notes: spec.notes,
    }
  })
}
