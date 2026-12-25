import { unstable_cache } from 'next/cache';
import { isPractising } from './mode';

type Options = NonNullable<Parameters<typeof unstable_cache>[2]>;

/**
 * `unstable_cache` for the club's data. A practice reads its own invented club, so it goes past the cache both ways:
 * it never sees the real data kept there, and nothing invented is ever kept for the visitors.
 */
export function clubCache<A extends unknown[], R>(read: (...args: A) => Promise<R>, keys: string[], options: Options): (...args: A) => Promise<R> {
  const cached = unstable_cache(read, keys, options);
  return (...args) => (isPractising() ? read(...args) : cached(...args));
}
