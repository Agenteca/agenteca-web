import { JSDOM } from 'jsdom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setUpAppLinks } from '../src/scripts/install.js';

/**
 * What the page sees after a click on "Open in the app", as measured with Chromium and Firefox on
 * Linux: the question of the browser takes the focus at once, with or without the app; the answer
 * gives it back; the app takes it again within a second.
 */
describe('Open in the app', () => {
  let dom: JSDOM;
  const el = <T extends HTMLElement>(selector: string) => dom.window.document.querySelector<T>(selector)!;
  const send = (name: string) => dom.window.dispatchEvent(new dom.window.Event(name));
  const click = () => el('[data-app-open]').dispatchEvent(new dom.window.MouseEvent('click'));
  const hint = () => !el('[data-app-missing]').hidden;
  const seen = () => dom.window.localStorage.getItem('agenteca-app');

  const open = (userAgent = 'Mozilla/5.0 (X11; Linux x86_64)', before?: string) => {
    dom = new JSDOM(
      `<div data-app-zone><a href="#" data-app-open>Open</a>
       <p data-app-missing hidden>Nothing opened? <span data-app-linux hidden>AppImage</span></p></div>
       <a href="#" data-app-download>Download</a>`,
      { url: 'https://agenteca.org/packages/5' },
    );
    if (before) dom.window.localStorage.setItem('agenteca-app', before);
    vi.stubGlobal('document', dom.window.document);
    vi.stubGlobal('localStorage', dom.window.localStorage);
    vi.stubGlobal('navigator', { userAgent });
    vi.stubGlobal('window', {
      addEventListener: dom.window.addEventListener.bind(dom.window),
      removeEventListener: dom.window.removeEventListener.bind(dom.window),
      setTimeout: (run: () => void, ms: number) => setTimeout(run, ms),
      clearTimeout: (timer: NodeJS.Timeout) => clearTimeout(timer),
    });
    setUpAppLinks();
  };

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('says that nothing opened when the browser does nothing', () => {
    open();
    click();
    vi.advanceTimersByTime(1000);
    expect(hint()).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(hint()).toBe(true);
    // Leaving the page later for something else is not the app opening.
    send('blur');
    vi.advanceTimersByTime(60_000);
    send('focus');
    send('blur');
    expect(seen()).toBeNull();
    expect(hint()).toBe(true);
  });

  it('does not take the question of the browser for the app', () => {
    open();
    click();
    send('blur'); // "Open xdg-open?"
    vi.advanceTimersByTime(6000);
    expect(hint()).toBe(false);
    send('focus'); // answered, and nothing comes
    vi.advanceTimersByTime(5000);
    expect(hint()).toBe(true);
    expect(seen()).toBeNull();
  });

  it('recognises the app that opens after the question, then trusts the first loss of focus', () => {
    open();
    click();
    send('blur');
    vi.advanceTimersByTime(4000);
    send('focus');
    vi.advanceTimersByTime(500);
    send('blur'); // the app
    expect(seen()).toBe('opened');
    send('focus');
    vi.advanceTimersByTime(60_000);
    expect(hint()).toBe(false);

    // "Always allow": the app comes without a question.
    click();
    send('blur');
    vi.advanceTimersByTime(2000);
    send('focus');
    vi.advanceTimersByTime(60_000);
    expect(hint()).toBe(false);

    // The app was removed since: no question in Firefox, nothing opens.
    click();
    vi.advanceTimersByTime(2000);
    expect(hint()).toBe(true);
  });

  it('takes a long absence for a visit to the app', () => {
    open(undefined, '1');
    click();
    send('blur');
    vi.advanceTimersByTime(30_000);
    send('focus');
    vi.advanceTimersByTime(10_000);
    expect(hint()).toBe(false);
    expect(seen()).toBe('opened');
    el('[data-app-download]').dispatchEvent(new dom.window.MouseEvent('click'));
    expect(seen()).toBe('opened');
  });

  it('explains the AppImage on Linux only', () => {
    open();
    expect(el('[data-app-linux]').hidden).toBe(false);
    open('Mozilla/5.0 (Windows NT 10.0; Win64; x64)');
    expect(el('[data-app-linux]').hidden).toBe(true);
    open('Mozilla/5.0 (Linux; Android 16)');
    expect(el('[data-app-linux]').hidden).toBe(true);
  });
});
