import { SIDE_KEY as KEY } from '../lib/inline-script.mjs';

/**
 * The side of the site chosen in the bar: everyone, or those at ease with a terminal. Kept in this
 * browser only, and never sent: it changes what is shown first, not what the site has.
 */
/** The way used last in the window "Install": who changes sides starts again from the one of that side. */
const WAY = 'agenteca-tool';

export const isTech = (): boolean => {
  try {
    return localStorage.getItem(KEY) === 'tech';
  } catch {
    return false; // storage refused
  }
};

export const chooseSide = (side: string): void => {
  try {
    if ((localStorage.getItem(KEY) ?? 'public') === side) return;
    localStorage.setItem(KEY, side);
    localStorage.removeItem(WAY);
  } catch {
    // not remembered
  }
};
