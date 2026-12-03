import { useRef, useState, type ChangeEvent } from 'react'
import { useApp } from '../app/appStore'
import { starterPlays } from '../library/starterPlays'
import type { Play } from '../model/types'
import { importPlaybook, PlaybookFormatError } from '../storage/playbookFile'
import { useEditor } from '../store/editorStore'
import { encodeShare, LONG_LINK, shareUrl } from './shareLink'

const count = (n: number) => `${n} play${n === 1 ? '' : 's'}`

type Status = { text: string; error?: boolean; link?: string }

/**
 * Sharing, and getting plays from elsewhere. A play or the whole playbook goes out as a
 * link that carries the plays inside it. Plays come in from a link, a file, or the starter
 * library, and are always added as copies beside the plays already here.
 */
export function SharePanel() {
  const play = useEditor((s) => s.play)
  const plays = useEditor((s) => s.plays)
  const playbookName = useEditor((s) => s.playbookName)
  const [status, setStatus] = useState<Status | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  const share = async (name: string, what: Play[]) => {
    try {
      const link = shareUrl(window.location.href, await encodeShare({ name, plays: what }))
      const long = link.length > LONG_LINK ? ' It is a long link, and some apps cut long links short: if it will not open, send a Backup file instead.' : ''
      const title = `${name} · Seven Deep`

      // A phone's own share sheet, where there is one.
      if (navigator.share) {
        try {
          await navigator.share({ title, url: link })
          setStatus({ text: `Shared ${count(what.length)}.${long}`, link })
          return
        } catch (error) {
          // Closing the share sheet is not a failure.
          if (error instanceof DOMException && error.name === 'AbortError') return
        }
      }
      try {
        await navigator.clipboard.writeText(link)
        setStatus({ text: `Link copied. Paste it into a text or an email. Opening it lets them add ${what.length === 1 ? 'the play' : 'the plays'} to their own playbook.${long}`, link })
      } catch {
        setStatus({ text: `Copy this link and send it.${long}`, link })
      }
    } catch (error) {
      console.error(error)
      setStatus({ text: 'The link could not be made.', error: true })
    }
  }

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const playbook = importPlaybook(await file.text())
      setStatus(null)
      useApp.getState().setOffer({
        title: `Plays from “${playbook.name}”`,
        note: `${count(playbook.plays.length)} in this file. Pick the ones to add to your playbook.`,
        plays: playbook.plays,
        pickAll: false,
      })
    } catch (error) {
      const text = error instanceof PlaybookFormatError ? error.message : 'That file could not be read.'
      setStatus({ text: `Could not open the file. ${text}`, error: true })
    }
  }

  const onStarters = () =>
    useApp.getState().setOffer({
      title: 'Starter plays',
      note: 'Well-known 7-on-7 plays to start from. Pick any to add to your playbook, then change them however you like.',
      plays: starterPlays(useEditor.getState().rules),
      pickAll: false,
    })

  return (
    <section className="group">
      <h2 className="eyebrow">Share</h2>
      <div className="route-grid two">
        <button type="button" className="tool" onClick={() => share(play.name || 'A play', [play])}>
          Share this play
        </button>
        <button type="button" className="tool" onClick={() => share(playbookName, plays)}>
          Share playbook
        </button>
      </div>
      {status && (
        <p className={status.error ? 'warn small' : 'ok small'} role="status">
          {status.text}
        </p>
      )}
      {status?.link && (
        <input
          type="text"
          className="input"
          readOnly
          aria-label="Share link"
          value={status.link}
          onFocus={(e) => e.target.select()}
        />
      )}

      <h2 className="eyebrow">Get plays</h2>
      <div className="route-grid two">
        <button type="button" className="tool" onClick={onStarters}>
          Starter plays
        </button>
        <button type="button" className="tool" onClick={() => fileInput.current?.click()}>
          From a file
        </button>
      </div>
      <input ref={fileInput} type="file" accept="application/json,.json" hidden aria-label="File of plays" onChange={onFile} />
      <p className="muted small">
        A share link carries the plays inside it, so nothing is uploaded. When someone sends you a link, open it and
        pick the plays to add.
      </p>
    </section>
  )
}
