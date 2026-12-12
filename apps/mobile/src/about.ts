// What the Help section shares and links to. Pure, so the text is tested
// without a phone.

/** Where Report a problem takes the person: the project's issue tracker. */
export const ISSUES_URL = 'https://github.com/wsoule/dispatch/issues/new';

export interface DiagnosticsInput {
  version: string;
  build: string | null;
  ios: string;
  /** The Mac in use, or null before pairing. */
  mac: string | null;
  /** The link's state in words (src/connection.ts statusText). */
  link: string;
  /** The relay host, without its scheme. */
  relay: string | null;
  pairedMacs: number;
}

/** A few plain lines to paste into a bug report. It names the Mac and the
 *  relay but never a key, a token or anything the Mac has said. */
export function diagnosticsText(d: DiagnosticsInput): string {
  return [
    `Dispatch for iPhone ${d.version}${d.build === null ? '' : ` (${d.build})`}`,
    `iOS ${d.ios}`,
    `Mac: ${d.mac ?? 'none paired'}${d.pairedMacs > 1 ? ` (${d.pairedMacs} paired)` : ''}`,
    `Link: ${d.link}`,
    `Relay: ${d.relay ?? '—'}`,
  ].join('\n');
}

/** The relay's address as a person reads it: host and path, no scheme. */
export function relayHost(url: string): string {
  return url.replace(/^wss?:\/\//, '');
}
