/**
 * The site that a company installs for itself shows its own space, and nothing else: neither the public
 * catalog, which stays on agenteca.org, nor the pages of its publisher.
 */

/** Answered to someone who is not signed in. */
const OPEN = /^\/(robots\.txt|auth(\/.*)?)$/;
const INSIDE = /^\/(spaces|activate)(\/|$)/;

export type CompanyAnswer =
  | 'page'
  /** The page that only says whose site it is, with the way in. */
  | 'door'
  | 'sign-in'
  | 'home'
  | 'missing';

/** What to do with a request on the site of a company. */
export function companyAnswer(pathname: string, method: string, signedIn: boolean): CompanyAnswer {
  if (OPEN.test(pathname)) return 'page';
  // Its other address is the one that the links to the languages keep.
  if (pathname === '/' || pathname === '/company') return signedIn ? 'home' : 'door';
  if (INSIDE.test(pathname)) {
    if (signedIn) return 'page';
    // A form cannot lead to the directory, which is another site: the visitor goes by the door.
    return method === 'GET' || method === 'HEAD' ? 'sign-in' : 'door';
  }
  return 'missing';
}

/** Name of the server on the computers of its people: that of the company, as in the address of its space. */
export const serverName = (slug: string): string => slug.replace(/-[0-9a-f]{8}$/, '');
