import { afterEach, describe, expect, it, vi } from 'vitest';
import { Answers } from '../src/lib/answers';
import { api, cacheSeconds } from '../src/lib/api';

const outage = (e: unknown) => (e as Error).message === 'outage';

function setup(options: Partial<ConstructorParameters<typeof Answers>[0]> = {}) {
  const clock = { now: 1000 };
  const answers = new Answers({ freshMs: 30_000, now: () => clock.now, ...options });
  let asked = 0;
  const read = (key = 'a', text = () => Promise.resolve(`answer ${asked}`)) =>
    answers.get(
      key,
      () => {
        asked++;
        return text();
      },
      outage,
    );
  return { clock, answers, read, asked: () => asked };
}

describe('answers kept', () => {
  it('asks once for visits at the same time, then again only once the answer is old', async () => {
    const { clock, read, asked } = setup();
    expect(await Promise.all([read(), read(), read()])).toEqual(['answer 1', 'answer 1', 'answer 1']);
    clock.now += 29_999;
    expect(await read()).toBe('answer 1');
    expect(asked()).toBe(1);
    clock.now += 1;
    expect(await read()).toBe('answer 2');
  });

  it('gives the last answer during an outage, up to ten minutes, and tries again after a while', async () => {
    const { clock, read, asked } = setup();
    await read();
    clock.now += 60_000;
    const down = () => Promise.reject(new Error('outage'));
    expect(await read('a', down)).toBe('answer 1');
    expect(await read('a', down)).toBe('answer 1');
    expect(asked()).toBe(2);
    clock.now += 5000;
    expect(await read()).toBe('answer 3');
    clock.now += 600_000;
    await expect(read('a', down)).rejects.toThrow('outage');
  });

  it('never hides a refusal behind an old answer: a package removed is gone', async () => {
    const { clock, read } = setup();
    await read();
    clock.now += 60_000;
    await expect(read('a', () => Promise.reject(new Error('not found')))).rejects.toThrow('not found');
  });

  it('forgets everything on a change, even an answer on its way', async () => {
    const { answers, read, asked } = setup();
    let answer!: (text: string) => void;
    const before = read('a', () => new Promise((r) => (answer = r)));
    answers.clear();
    const after = read('a', () => Promise.resolve('after'));
    answer('before');
    expect(await before).toBe('before');
    expect(await after).toBe('after');
    expect(await read()).toBe('after');
    expect(asked()).toBe(2);
  });

  it('stays within its memory: the oldest leave first, a very large one is not kept', async () => {
    const { read, asked } = setup({ maxBytes: 4000 });
    const long = (n: number) => () => Promise.resolve('x'.repeat(n));
    await read('large', long(200));
    await read('large', long(200));
    expect(asked()).toBe(2);
    for (let i = 0; i < 30; i++) await read(`k${i}`, long(90));
    await read('k29', long(90));
    expect(asked()).toBe(32);
    await read('k0', long(90));
    expect(asked()).toBe(33);
  });
});

describe('reads of the catalog', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('keeps anonymous reads only, and forgets them when the site changes something', async () => {
    const get = vi.fn((..._: unknown[]) =>
      Promise.resolve(Response.json({ items: [{ tag: 'pdf', count: 1 }] })),
    );
    vi.stubGlobal('fetch', get);
    const first = await api.tags();
    first.items.length = 0;
    expect((await api.tags()).items).toHaveLength(1);
    expect(get).toHaveBeenCalledTimes(1);

    await api.me('token');
    await api.me('token');
    expect(get).toHaveBeenCalledTimes(3);

    await api.deleteCollection('token', 'writing');
    await api.tags();
    expect(get).toHaveBeenCalledTimes(5);
  });

  it('is set by AGENTECA_CACHE_SECONDS', () => {
    expect(cacheSeconds({})).toBe(30);
    expect(cacheSeconds({ AGENTECA_CACHE_SECONDS: '' })).toBe(30);
    expect(cacheSeconds({ AGENTECA_CACHE_SECONDS: '0' })).toBe(0);
    expect(cacheSeconds({ AGENTECA_CACHE_SECONDS: 'x' })).toBe(30);
  });
});
