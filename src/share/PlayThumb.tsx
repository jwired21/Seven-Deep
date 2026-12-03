import { useMemo } from 'react'
import { fieldView } from '../geometry/fieldLayout'
import type { Play, RulesProfile } from '../model/types'
import { drawPlay, SCREEN } from '../pdf/drawPlay'
import { SvgSurface } from '../pdf/svgSurface'

const WIDTH = 240

/** A small picture of a play, drawn by the same code as the playbook PDF, in the field's own colors. */
export function PlayThumb({ play, rules }: { play: Play; rules: RulesProfile }) {
  const svg = useMemo(() => {
    const view = fieldView(play.ballOn, rules)
    const height = (WIDTH * (view.yMax - view.yMin)) / (view.xMax - view.xMin)
    const surface = new SvgSurface(`thumb-${play.id}`)
    drawPlay(surface, play, rules, { x: 0, y: 0, width: WIDTH, height }, { theme: SCREEN, fieldLabels: false, minStroke: 1.6, minMarker: 5 })
    return surface.toSvg(WIDTH, height, `Diagram of ${play.name}`)
  }, [play, rules])

  // Our own drawing code made this SVG, and it escapes every piece of text it writes.
  return <div className="play-thumb" dangerouslySetInnerHTML={{ __html: svg }} />
}
