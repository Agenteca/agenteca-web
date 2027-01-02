/** The longest request that the catalog keeps. */
const LONGEST = 100;

/**
 * The words of a search that can be sent as a request for an extension; not those that can lead to a
 * person (an address, a link, a long number), which the catalog refuses too.
 */
export function askable(words: string, longest = LONGEST): boolean {
  const said = words.replace(/[\p{C}\s]+/gu, ' ').trim();
  if (said.length < 2 || said.length > longest || !/[\p{L}\p{N}]/u.test(said)) return false;
  return !/@|:\/\/|www\./i.test(said) && said.replace(/\P{Nd}/gu, '').length < 6;
}
