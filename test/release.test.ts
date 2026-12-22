import { afterEach, describe, expect, it, vi } from 'vitest';
import { platformOf } from '../src/lib/platform.js';
import { parseUpdateFile } from '../src/lib/release.js';

const WINDOWS = `version: 0.4.2
files:
  - url: Agenteca-Setup.exe
    sha512: Kitn40==
    size: 121698344
path: Agenteca-Setup.exe
sha512: Kitn40==
releaseDate: '2026-12-22T11:10:49.835Z'
`;
const LINUX = `version: 0.4.2
files:
  - url: Agenteca-x86_64.AppImage
    sha512: j1XH6P==
    size: 125977950
    blockMapSize: 132466
  - url: agenteca_amd64.deb
    sha512: FI5Rqb==
    size: 100961092
path: Agenteca-x86_64.AppImage
releaseDate: '2026-12-22T11:11:34.099Z'
`;

describe('the latest release of the app', () => {
  it('reads the version, the date and the size of each package', () => {
    expect(parseUpdateFile(WINDOWS)).toEqual({
      version: '0.4.2',
      date: '2026-12-22T11:10:49.835Z',
      sizes: { 'Agenteca-Setup.exe': 121698344 },
    });
    expect(parseUpdateFile(LINUX)?.sizes).toEqual({
      'Agenteca-x86_64.AppImage': 125977950,
      'agenteca_amd64.deb': 100961092,
    });
    for (const bad of ['', 'Not Found', 'version: <script>', 'version: 1.2'])
      expect(parseUpdateFile(bad)).toBeUndefined();
  });

  describe('asked to GitHub', () => {
    afterEach(() => {
      vi.unstubAllGlobals();
      vi.useRealTimers();
      vi.resetModules();
    });
    const load = async () => (await import('../src/lib/release.js')).latestRelease;
    const answer = (files: Record<string, string>) =>
      vi.fn((url: string) => {
        const body = files[url.split('/').pop()!];
        return Promise.resolve(new Response(body ?? 'Not Found', { status: body ? 200 : 404 }));
      });

    it('is read once for every visitor, then again after half an hour', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      const get = answer({ 'latest.yml': WINDOWS, 'latest-linux.yml': LINUX });
      vi.stubGlobal('fetch', get);
      const latestRelease = await load();
      const [a, b] = await Promise.all([latestRelease({}), latestRelease({})]);
      expect(a).toEqual(b);
      expect(Object.keys(a!.sizes)).toHaveLength(3);
      expect(get).toHaveBeenCalledTimes(2);
      vi.setSystemTime(Date.now() + 31 * 60_000);
      // The known version is given at once, while it is read again.
      expect((await latestRelease({}))?.version).toBe('0.4.2');
      expect(get).toHaveBeenCalledTimes(4);
    });

    it('is unknown when GitHub does not answer, or in the middle of a release', async () => {
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
      expect(await (await load())({})).toBeUndefined();
      vi.resetModules();
      vi.stubGlobal(
        'fetch',
        answer({ 'latest.yml': WINDOWS.replace('0.4.2', '0.4.3'), 'latest-linux.yml': LINUX }),
      );
      expect(await (await load())({})).toBeUndefined();
    });
  });
});

describe('the computer of a visitor', () => {
  it.each([
    [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/145.0.0.0 Safari/537.36',
      'windows',
    ],
    ['Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0', 'linux'],
    [
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/19.0 Safari/605.1.15',
      'mac',
    ],
    [
      'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/145.0.0.0 Mobile Safari/537.36',
      'phone',
    ],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148', 'phone'],
    ['Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 Chrome/145.0.0.0 Safari/537.36', 'other'],
    ['curl/8.5.0', 'other'],
    [null, 'other'],
  ])('%s → %s', (userAgent, platform) => {
    expect(platformOf(userAgent)).toBe(platform);
  });
});
