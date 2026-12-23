import type { ActivityLog } from '@/app/types/logging';
import { extractClientIp } from './ipAnonymizer';
import { parseDeviceType } from './visitorSession';

/**
 * Address, page and device of the request in progress, for the events logged on the server (logins,
 * admin changes). Empty outside a request (cron, tests). The caller masks the address.
 */
export async function requestContext(): Promise<Partial<ActivityLog['context']>> {
  try {
    const { headers } = await import('next/headers');
    const h = await headers();
    const userAgent = h.get('user-agent') ?? undefined;
    return {
      path: refererPath(h.get('referer')),
      userAgent,
      deviceType: parseDeviceType(userAgent),
      ip: extractClientIp(h),
    };
  } catch {
    return {};
  }
}

/** The page a server action was called from, without its query (it may hold a token or an email). */
function refererPath(referer: string | null): string | undefined {
  if (!referer) return undefined;
  try {
    return new URL(referer).pathname;
  } catch {
    return undefined;
  }
}
