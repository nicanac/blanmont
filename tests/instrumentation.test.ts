import { describe, it, expect, vi, afterEach } from 'vitest';
import { register, onRequestError } from '@/instrumentation';
import * as technicalLog from '@/app/lib/logging/technical-log';

vi.mock('@sentry/nextjs', () => ({
  init: vi.fn(),
  captureRequestError: vi.fn(),
  captureException: vi.fn(),
  replayIntegration: vi.fn(),
  captureRouterTransitionStart: vi.fn(),
}));

describe('instrumentation.ts', () => {
  const originalRuntime = process.env.NEXT_RUNTIME;

  afterEach(() => {
    process.env.NEXT_RUNTIME = originalRuntime;
    vi.clearAllMocks();
  });

  it('exports onRequestError hook from sentry', () => {
    expect(onRequestError).toBeDefined();
  });

  it('writes a server error in the journal, in the server runtime only', async () => {
    const recordServerError = vi.spyOn(technicalLog, 'recordServerError').mockResolvedValue();
    const request = { path: '/a', method: 'GET', headers: {} };
    const context = { routerKind: 'App Router', routePath: '/a', routeType: 'render' } as never;
    process.env.NEXT_RUNTIME = 'edge';
    await onRequestError(new Error('x'), request, context);
    expect(recordServerError).not.toHaveBeenCalled();
    process.env.NEXT_RUNTIME = 'nodejs';
    await onRequestError(new Error('x'), request, context);
    expect(recordServerError).toHaveBeenCalledWith(expect.any(Error), request, 'render');
  });

  it('handles register in nodejs runtime', async () => {
    process.env.NEXT_RUNTIME = 'nodejs';
    await expect(register()).resolves.toBeUndefined();
  });

  it('handles register in edge runtime', async () => {
    process.env.NEXT_RUNTIME = 'edge';
    await expect(register()).resolves.toBeUndefined();
  });

  it('handles register when NEXT_RUNTIME is not nodejs or edge', async () => {
    delete process.env.NEXT_RUNTIME;
    await expect(register()).resolves.toBeUndefined();
  });
});
