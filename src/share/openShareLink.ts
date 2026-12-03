import { useApp } from '../app/appStore'
import { PlaybookFormatError } from '../storage/playbookFile'
import { decodeShare, sharePayloadFrom } from './shareLink'

/**
 * If the page was opened from a share link, offers its plays, then takes the plays out of
 * the address bar so a reload does not offer them again. Nothing is added to the playbook
 * here: the person picks what to keep.
 */
export async function openShareLink(): Promise<void> {
  const payload = sharePayloadFrom(window.location.hash)
  if (!payload) return
  window.history.replaceState(null, '', window.location.pathname + window.location.search)
  try {
    const shared = await decodeShare(payload)
    const n = shared.plays.length
    useApp.getState().setOffer({
      title: n === 1 ? `Shared with you: ${shared.plays[0].name || 'a play'}` : `Shared with you: ${shared.name}`,
      note: `${n} play${n === 1 ? '' : 's'} sent to you. Pick what to add to your playbook.`,
      plays: shared.plays,
      pickAll: true,
    })
  } catch (error) {
    useApp.getState().setOffer({
      title: 'This share link could not be opened',
      note: '',
      plays: [],
      pickAll: false,
      error: error instanceof PlaybookFormatError ? error.message : 'The link could not be read.',
    })
  }
}
