import type { APIRoute } from 'astro';

/** An address cut after `/packages` leads to the list of the extensions, with the search it carried. */
export const GET: APIRoute = ({ url, redirect }) => redirect(`/${url.search}`, 301);
