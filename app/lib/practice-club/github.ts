/** The issues behind « Retours visuels » during a practice: the few GitHub answers the board needs, from the invented club. */
import { practiceClub } from './services';

const NODE = 'practice-issues';

interface Issue {
  number: number;
  state: 'open' | 'closed';
  state_reason: string | null;
  comments: number;
  thread?: Record<string, { id: number; body: string; created_at: string }>;
}

/** The answer of the invented club, or null outside a practice. Nothing reaches GitHub. */
export async function practiceGithub(path: string, init?: RequestInit): Promise<{ status: number; data: unknown } | null> {
  const club = practiceClub();
  if (!club) return null;
  const [, number, comments] = /\/issues\/(\d+)(\/comments)?/.exec(path) ?? [];
  // Numbered keys come back as an array with holes, as from the real database.
  const all = Object.values((club.read(NODE) ?? {}) as Record<string, Issue>).filter(Boolean);
  if (!number) {
    return /\/issues\?/.test(path) ? { status: 200, data: all.sort((a, b) => b.number - a.number) } : { status: 404, data: {} };
  }
  const issue = all.find((i) => i.number === Number(number));
  if (!issue) return { status: 404, data: {} };
  const method = (init?.method ?? 'GET').toUpperCase();
  const sent = (typeof init?.body === 'string' ? JSON.parse(init.body) : {}) as Partial<Issue> & { body?: string };
  const now = new Date().toISOString();
  const node = `${NODE}/${number}`;
  if (comments && method === 'POST') {
    const id = issue.comments + 1;
    await club.ref(node).update({ comments: id, updated_at: now, [`thread/${id}`]: { id, body: sent.body ?? '', created_at: now } });
    return { status: 201, data: {} };
  }
  if (comments) return { status: 200, data: Object.values(issue.thread ?? {}).filter(Boolean) };
  if (method === 'PATCH') await club.ref(node).update({ state: sent.state ?? issue.state, state_reason: sent.state_reason ?? null, updated_at: now });
  return { status: 200, data: club.read(node) };
}
