import type { Play } from '../model/types'
import { parsePlaybook, PlaybookFormatError } from '../storage/playbookFile'

/**
 * Sharing with no server: the plays themselves travel inside the link.
 *
 * A share link is the app's own address followed by `#share=` and the plays, squeezed and
 * written in letters that are safe in a link. The part after `#` never leaves the browser
 * that opens it, so nothing is uploaded anywhere. Everything inside is in yards, like a
 * backup file, and is checked by the same reader before any of it is used.
 */

/** What a share link carries. */
export type Shared = {
  /** Where the plays came from: a playbook name, or a play name for a single play. */
  name: string
  plays: Play[]
}

/** Links longer than this are cut short by some messaging apps. The user is warned, not stopped. */
export const LONG_LINK = 6000

/** Nothing sensible is bigger than this. Anything that is, is refused before it is unpacked. */
const MAX_PAYLOAD = 2_000_000

const fail = (message: string): never => {
  throw new PlaybookFormatError(message)
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(text: string): Uint8Array {
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(binary, (c) => c.charCodeAt(0))
}

async function through(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream)
  return new Uint8Array(await new Response(out).arrayBuffer())
}

const canCompress = () => typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined'

/**
 * Packs plays into the text that goes after `#share=`.
 * The first letter says how: `z` is squeezed (deflate), `j` is plain, for a browser that cannot squeeze.
 */
export async function encodeShare(shared: Shared): Promise<string> {
  const json = JSON.stringify({ app: 'seven-deep', share: 1, name: shared.name, plays: shared.plays })
  const bytes = new TextEncoder().encode(json)
  if (!canCompress()) return 'j' + toBase64Url(bytes)
  return 'z' + toBase64Url(await through(bytes, new CompressionStream('deflate-raw')))
}

/** Unpacks and checks the text from a share link. Throws PlaybookFormatError with a message for the user. */
export async function decodeShare(payload: string): Promise<Shared> {
  const broken = 'This share link is damaged or was cut short. Ask for it to be sent again.'
  if (payload.length > MAX_PAYLOAD || !/^[zj][A-Za-z0-9_-]+$/.test(payload)) fail(broken)

  let data: unknown
  try {
    const packed = fromBase64Url(payload.slice(1))
    if (payload[0] === 'z' && !canCompress()) fail('This browser cannot open share links. Ask for a backup file instead.')
    const bytes = payload[0] === 'z' ? await through(packed, new DecompressionStream('deflate-raw')) : packed
    data = JSON.parse(new TextDecoder().decode(bytes))
  } catch (error) {
    if (error instanceof PlaybookFormatError) throw error
    fail(broken)
  }

  const o = data as { app?: unknown; share?: unknown; name?: unknown; plays?: unknown }
  if (typeof o !== 'object' || o === null || o.app !== 'seven-deep') fail('This link is not a Seven Deep share link.')
  if (typeof o.share === 'number' && o.share > 1) fail('This link was made by a newer version of the app.')

  // The same reader as a backup file, so a shared play is checked exactly as strictly.
  const name = typeof o.name === 'string' ? o.name : 'Shared plays'
  const { plays } = parsePlaybook({ schemaVersion: 1, id: 'shared', name, plays: o.plays })
  if (plays.length === 0) fail('This share link has no plays in it.')
  return { name, plays }
}

/** The whole link: where the app lives, plus the plays. `appUrl` is the page address with no `#` part. */
export const shareUrl = (appUrl: string, payload: string): string => `${appUrl.replace(/#.*$/, '')}#share=${payload}`

/** The plays part of an address's `#...`, or null when it is not a share link. */
export const sharePayloadFrom = (hash: string): string | null => hash.match(/^#?share=([A-Za-z0-9_-]+)$/)?.[1] ?? null
