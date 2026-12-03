import { create } from 'zustand'
import type { Play } from '../model/types'

/** Below this width the layout stacks, and the app opens in view mode. Matches the CSS breakpoint. */
export const PHONE_WIDTH = 820

/** Plays on offer from a share link, a file, or the starter library, waiting to be picked from. */
export type PlayOffer = {
  title: string
  note: string
  plays: Play[]
  /** Start with every play picked: for plays someone sent, as opposed to a library to browse. */
  pickAll: boolean
  /** Set when the offer could not be read. Shown in place of the plays. */
  error?: string
}

export type AppState = {
  /** True in the full-screen view mode for flipping through plays. False in the editor. */
  viewing: boolean
  /** True once everything is saved on the device, so the app opens with no signal. */
  offlineReady: boolean
  setViewing(viewing: boolean): void
  /** Plays waiting to be picked from, or null. Never saved. */
  offer: PlayOffer | null
  setOffer(offer: PlayOffer | null): void
}

const onPhone = () => typeof window !== 'undefined' && window.matchMedia?.(`(max-width: ${PHONE_WIDTH}px)`).matches === true

/** App-level state that is not part of the playbook: which mode is showing, and offline status. */
export const useApp = create<AppState>()((set) => ({
  // On a phone the app is mostly for looking plays up at the field, so it opens in view mode.
  viewing: onPhone(),
  offlineReady: false,
  setViewing: (viewing) => set({ viewing }),
  offer: null,
  setOffer: (offer) => set({ offer }),
}))
