import type { Locale } from './i18n';

/** Where a page can be sent from the site: plain links, which load nothing from these companies. */
export const SHARE_TARGETS = ['linkedin', 'x', 'whatsapp', 'email'] as const;
export type ShareTarget = (typeof SHARE_TARGETS)[number];

/**
 * The address to send: it names the language, so that the title and the picture shown beside the link
 * are those of the person who sends it. English is what a program that asks for no language gets.
 */
export const sharedUrl = (page: string, locale: Locale): string =>
  locale === 'en' ? page : `${page}?lang=${locale}`;

/** The link that opens the window of the network, or a message, already filled in. Nothing is sent by it. */
export function shareHref(target: ShareTarget, url: string, text: string): string {
  const [u, t] = [encodeURIComponent(url), encodeURIComponent(text)];
  switch (target) {
    case 'linkedin':
      return `https://www.linkedin.com/sharing/share-offsite/?url=${u}`;
    case 'x':
      return `https://x.com/intent/post?text=${t}&url=${u}`;
    case 'whatsapp':
      return `https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`;
    case 'email':
      return `mailto:?subject=${t}&body=${encodeURIComponent(`${text}\n\n${url}`)}`;
  }
}
