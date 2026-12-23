/**
 * Answers of the catalog to anonymous reads, kept a short time. The home page alone asks for about
 * twenty of them: without this, some twenty visitors at once are enough to make the catalog late.
 *
 * Answers are kept as text, so that a page can never change what the next one reads.
 */
export interface AnswersOptions {
  /** An answer this recent is given again without asking. */
  freshMs: number;
  /** When the catalog cannot answer, the last answer is given again up to this age. */
  staleMs?: number;
  /** After such a failure, time before asking again. */
  retryMs?: number;
  /** Memory for all the answers; the oldest ones leave first. */
  maxBytes?: number;
  now?: () => number;
}

interface Kept {
  text: string;
  at: number;
  /** Time until which it is given again without asking. */
  freshUntil: number;
}

const size = (key: string, text: string): number => 2 * (key.length + text.length);

export class Answers {
  readonly #freshMs: number;
  readonly #staleMs: number;
  readonly #retryMs: number;
  readonly #maxBytes: number;
  readonly #now: () => number;
  readonly #kept = new Map<string, Kept>();
  readonly #asked = new Map<string, Promise<string>>();
  #bytes = 0;

  constructor(o: AnswersOptions) {
    this.#freshMs = o.freshMs;
    this.#staleMs = o.staleMs ?? 10 * 60_000;
    this.#retryMs = o.retryMs ?? 5000;
    this.#maxBytes = o.maxBytes ?? 32 * 1024 * 1024;
    this.#now = o.now ?? Date.now;
  }

  /**
   * The answer kept for `key`, or the one `ask` gives. Visits that want the same one at the same time
   * wait for a single request. `isOutage` tells the errors that say nothing about the answer itself.
   */
  get(key: string, ask: () => Promise<string>, isOutage: (e: unknown) => boolean): Promise<string> {
    const kept = this.#kept.get(key);
    if (kept && this.#now() < kept.freshUntil) return Promise.resolve(kept.text);
    const pending = this.#asked.get(key);
    if (pending) return pending;
    const asked: Promise<string> = ask().then(
      (text) => {
        // Forgotten in the meantime (something was published): the answer may be from before.
        if (this.#asked.get(key) === asked) {
          this.#asked.delete(key);
          this.#keep(key, text);
        }
        return text;
      },
      (e: unknown) => {
        const current = this.#asked.get(key) === asked;
        if (current) this.#asked.delete(key);
        if (current && kept && isOutage(e) && this.#now() - kept.at < this.#staleMs) {
          kept.freshUntil = this.#now() + this.#retryMs;
          return kept.text;
        }
        throw e;
      },
    );
    this.#asked.set(key, asked);
    return asked;
  }

  /** Forgets everything: what was just written must be seen at once. */
  clear(): void {
    this.#kept.clear();
    this.#asked.clear();
    this.#bytes = 0;
  }

  #forget(key: string): void {
    const old = this.#kept.get(key);
    if (!old) return;
    this.#bytes -= size(key, old.text);
    this.#kept.delete(key);
  }

  #keep(key: string, text: string): void {
    this.#forget(key);
    const bytes = size(key, text);
    // One large file must not push everything else out.
    if (this.#freshMs <= 0 || bytes > this.#maxBytes / 20) return;
    for (const oldest of this.#kept.keys()) {
      if (this.#bytes + bytes <= this.#maxBytes) break;
      this.#forget(oldest);
    }
    const at = this.#now();
    this.#kept.set(key, { text, at, freshUntil: at + this.#freshMs });
    this.#bytes += bytes;
  }
}
