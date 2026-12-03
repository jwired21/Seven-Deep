import { useEffect, useState } from 'react'
import { useApp } from '../app/appStore'
import { useEditor } from '../store/editorStore'
import { PlayThumb } from './PlayThumb'

const count = (n: number) => `${n} play${n === 1 ? '' : 's'}`

/**
 * Plays on offer from somewhere else: a share link, a file, or the starter library.
 * Pick the ones to keep, and copies of them join the playbook. Nothing is added until
 * the button is pressed, and the playbook's own plays are never replaced.
 */
export function AddPlaysDialog() {
  const offer = useApp((s) => s.offer)
  const rules = useEditor((s) => s.rules)
  const [picked, setPicked] = useState<Set<string>>(new Set())

  // A new offer starts with everything picked when it was sent to you, and nothing picked when browsing.
  useEffect(() => {
    setPicked(new Set(offer?.pickAll ? offer.plays.map((p) => p.id) : []))
  }, [offer])

  useEffect(() => {
    if (!offer) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') useApp.getState().setOffer(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [offer])

  if (!offer) return null
  const close = () => useApp.getState().setOffer(null)

  const toggle = (id: string) =>
    setPicked((old) => {
      const next = new Set(old)
      if (!next.delete(id)) next.add(id)
      return next
    })

  const onAdd = () => {
    useEditor.getState().addPlays(offer.plays.filter((p) => picked.has(p.id)))
    close()
  }

  return (
    <div className="dialog-backdrop" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label={offer.title}>
        <header className="dialog-head">
          <div>
            <h2 className="dialog-title">{offer.title}</h2>
            <p className="muted small">{offer.error ?? offer.note}</p>
          </div>
          <button type="button" className="tool" onClick={close}>
            Close
          </button>
        </header>

        {!offer.error && (
          <>
            <ul className="offer-grid" aria-label="Plays to add">
              {offer.plays.map((play) => {
                const on = picked.has(play.id)
                return (
                  <li key={play.id}>
                    <button type="button" className="offer-card" aria-pressed={on} onClick={() => toggle(play.id)}>
                      <PlayThumb play={play} rules={rules} />
                      <span className="offer-name">
                        <span className="offer-check" aria-hidden="true">
                          {on ? '✓' : ''}
                        </span>
                        {play.name || 'Untitled'}
                      </span>
                      <span className="muted small">
                        {play.formation}
                        {play.tags.length > 0 ? ` · ${play.tags.join(', ')}` : ''}
                      </span>
                      {play.notes && <span className="muted small">{play.notes}</span>}
                    </button>
                  </li>
                )
              })}
            </ul>

            <footer className="dialog-foot">
              <button
                type="button"
                className="tool"
                onClick={() => setPicked(new Set(picked.size === offer.plays.length ? [] : offer.plays.map((p) => p.id)))}
              >
                {picked.size === offer.plays.length ? 'Pick none' : 'Pick all'}
              </button>
              <span className="spacer" />
              <span className="muted small">Copies are added. Your own plays stay as they are.</span>
              <button type="button" className="tool primary" disabled={picked.size === 0} onClick={onAdd}>
                {picked.size === 0 ? 'Pick plays to add' : `Add ${count(picked.size)} to my playbook`}
              </button>
            </footer>
          </>
        )}
      </div>
    </div>
  )
}
