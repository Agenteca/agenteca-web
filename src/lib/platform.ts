/** The computer of a visitor, as far as the browser says it: enough to put the right download first. */
export type Platform = 'windows' | 'linux' | 'mac' | 'phone' | 'other';

export function platformOf(userAgent: string | null): Platform {
  const ua = userAgent ?? '';
  // Android says "Linux" too, and phones say "Mac OS X": they come first.
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return 'phone';
  if (/Windows NT/.test(ua)) return 'windows';
  if (/Macintosh/.test(ua)) return 'mac';
  if (/CrOS/.test(ua)) return 'other';
  if (/Linux|X11/.test(ua)) return 'linux';
  return 'other';
}
