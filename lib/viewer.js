// Who is looking at the page. Asked by both the layout and the page, so cache() keeps it to one lookup per visit.
import { cache } from 'react';
import { cookies } from 'next/headers';
import { whoIs } from './auth.js';

const lookUp = cache((cookie) => whoIs({ headers: { cookie } }));

export async function viewer() {
  const session = (await cookies()).get('wwyd')?.value;
  return session ? lookUp(`wwyd=${session}`) : null;
}
