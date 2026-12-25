/** The pages of the site that a practice holds, by address. Any other address prints « Hors de la feuille ». */
export type PracticePage =
  | {
      name:
        | 'home'
        | 'calendar'
        | 'poll'
        | 'traces'
        | 'messages'
        | 'new-message'
        | 'profile'
        | 'pass'
        | 'carre-vert'
        | 'members'
        | 'safety'
        | 'equipment'
        | 'checkout'
        | 'other';
    }
  | { name: 'trace' | 'conversation' | 'product'; id: string };

const PAGES: Record<string, Exclude<PracticePage, { id: string }>['name']> = {
  '/': 'home',
  '/calendrier': 'calendar',
  '/sondage': 'poll',
  '/traces': 'traces',
  '/messages': 'messages',
  '/messages/nouveau': 'new-message',
  '/profile': 'profile',
  '/profile/pass': 'pass',
  '/leaderboard': 'carre-vert',
  '/members': 'members',
  '/securite': 'safety',
  '/le-club/equipement': 'equipment',
  '/checkout': 'checkout',
};
const WITH_ID: [string, 'trace' | 'conversation' | 'product'][] = [
  ['/traces/', 'trace'],
  ['/messages/', 'conversation'],
  ['/le-club/equipement/', 'product'],
];

export function pageOf(pathname: string): PracticePage {
  const path = pathname.replace(/\/+$/, '') || '/';
  const name = PAGES[path];
  if (name) return { name };
  for (const [prefix, kind] of WITH_ID) {
    const id = path.startsWith(prefix) ? decodeURIComponent(path.slice(prefix.length)) : '';
    if (id && !id.includes('/')) return { name: kind, id };
  }
  return { name: 'other' };
}
