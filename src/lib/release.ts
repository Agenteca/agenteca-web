/** The latest release of the desktop app: its version, date and sizes, for the download page. */

export interface AppRelease {
  version: string;
  /** When it was published (ISO 8601). */
  date?: string;
  /** Size in bytes of each package, by file name. */
  sizes: Record<string, number>;
}

export const APP_RELEASES = 'https://github.com/Agenteca/agenteca-desktop/releases';

/** Reads one of the update files that electron-builder attaches to a release (`latest.yml`). */
export function parseUpdateFile(yaml: string): AppRelease | undefined {
  const version = /^version:\s*['"]?(\d+\.\d+\.\d+)['"]?\s*$/m.exec(yaml)?.[1];
  if (!version) return undefined;
  const date = /^releaseDate:\s*['"]?([0-9T:.Z+-]+)['"]?\s*$/m.exec(yaml)?.[1];
  const sizes: Record<string, number> = {};
  for (const m of yaml.matchAll(/^\s*- url:\s*(\S+)\s*\n((?:\s{4,}\S.*\n?)*)/gm)) {
    const size = /^\s*size:\s*(\d+)\s*$/m.exec(m[2]!)?.[1];
    if (size) sizes[m[1]!] = Number(size);
  }
  return { version, ...(date ? { date } : {}), sizes };
}

async function readRelease(base: string): Promise<AppRelease | undefined> {
  const read = async (file: string): Promise<AppRelease | undefined> => {
    const response = await fetch(`${base}/latest/download/${file}`, { signal: AbortSignal.timeout(2500) });
    return response.ok ? parseUpdateFile(await response.text()) : undefined;
  };
  const [windows, linux] = await Promise.all([read('latest.yml'), read('latest-linux.yml')]);
  // In the minutes of a release, one file may be newer than the other: say nothing rather than mix them.
  if (!windows || !linux || windows.version !== linux.version) return undefined;
  return { ...windows, sizes: { ...linux.sizes, ...windows.sizes } };
}

const FRESH_MS = 30 * 60_000;
const RETRY_MS = 5 * 60_000;
let known: AppRelease | undefined;
let nextRead = 0;
let reading: Promise<void> | undefined;

/**
 * The latest release, asked to GitHub at most twice an hour, whatever the number of visitors, and
 * without anything about them. `undefined` when GitHub does not answer: the links still work.
 */
export async function latestRelease(
  env: Record<string, string | undefined> = process.env,
): Promise<AppRelease | undefined> {
  if (Date.now() >= nextRead && !reading) {
    reading = readRelease(env.AGENTECA_APP_RELEASES_URL?.trim() || APP_RELEASES)
      .catch(() => undefined)
      .then((release) => {
        known = release ?? known;
        nextRead = Date.now() + (release ? FRESH_MS : RETRY_MS);
        reading = undefined;
      });
  }
  // Only the very first visitor waits; the others get the known version while it is read again.
  if (!known && reading) await reading;
  return known;
}
