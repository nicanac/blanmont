/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** Root-layout registrar (docs/pwa.md): registers with the flag on, kill switch with it off. */

const registerServiceWorker = vi.fn(async () => null);
const unregisterServiceWorkers = vi.fn(async () => 0);
const startInstallPromptCapture = vi.fn();
const toast = vi.fn();

vi.mock('@/app/lib/pwa/service-worker', () => ({ registerServiceWorker, unregisterServiceWorkers }));
vi.mock('@/app/lib/pwa/install-prompt', () => ({ startInstallPromptCapture }));
vi.mock('sonner', () => ({ toast }));

async function mountWithFlag(flag: string | undefined, buildId = '') {
  vi.stubEnv('NEXT_PUBLIC_PWA_ENABLED', flag);
  vi.stubEnv('NEXT_PUBLIC_BUILD_ID', buildId);
  vi.resetModules();
  const { default: PwaRegistrar } = await import('@/app/components/pwa/PwaRegistrar');
  return render(<PwaRegistrar />);
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function stubServer(buildId: string | null) {
  const fetchMock = vi.fn(async () => Response.json({ version: '0.89.0', buildId }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const resume = () => document.dispatchEvent(new Event('visibilitychange'));

describe('PwaRegistrar', () => {
  it('flag off (production): no worker, no install listener, only the kill switch', async () => {
    const { container } = await mountWithFlag(undefined);
    expect(container).toBeEmptyDOMElement();
    expect(registerServiceWorker).not.toHaveBeenCalled();
    expect(startInstallPromptCapture).not.toHaveBeenCalled();
    expect(unregisterServiceWorkers).toHaveBeenCalledOnce();
  });

  it('flag on: registers the worker and listens for the install prompt', async () => {
    await mountWithFlag('1');
    expect(startInstallPromptCapture).toHaveBeenCalledOnce();
    expect(registerServiceWorker).toHaveBeenCalledOnce();
    expect(unregisterServiceWorkers).not.toHaveBeenCalled();
  });

  it('waits for the page load before touching the worker', async () => {
    const readyState = vi.spyOn(document, 'readyState', 'get').mockReturnValue('interactive');
    await mountWithFlag('1');
    expect(registerServiceWorker).not.toHaveBeenCalled();
    readyState.mockRestore();
    window.dispatchEvent(new Event('load'));
    expect(registerServiceWorker).toHaveBeenCalledOnce();
  });

  it('on resume, offers a reload when the server runs a newer build', async () => {
    const fetchMock = stubServer('bbbbbbb');
    await mountWithFlag('1', 'aaaaaaa');
    resume();
    await waitFor(() => expect(toast).toHaveBeenCalledOnce());
    expect(fetchMock).toHaveBeenCalledWith('/api/version', { cache: 'no-store' });
    expect(toast.mock.calls[0][0]).toBe('Nouvelle version disponible (v0.89.0)');
  });

  it('without a commit on the server (VPS builds), compares the versions', async () => {
    stubServer(null);
    vi.stubEnv('NEXT_PUBLIC_APP_VERSION', '0.88.0');
    await mountWithFlag('1');
    resume();
    await waitFor(() => expect(toast).toHaveBeenCalledOnce());
    expect(toast.mock.calls[0][0]).toBe('Nouvelle version disponible (v0.89.0)');
  });

  it('same version and no commit: no prompt', async () => {
    const fetchMock = stubServer(null);
    vi.stubEnv('NEXT_PUBLIC_APP_VERSION', '0.89.0');
    await mountWithFlag('1');
    resume();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    expect(toast).not.toHaveBeenCalled();
  });

  it('same build, no build id, or within the cooldown: no prompt', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(10_000_000);
    const fetchMock = stubServer('aaaaaaa');
    const first = await mountWithFlag('1', 'aaaaaaa');
    resume();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    resume(); // within the cooldown
    expect(fetchMock).toHaveBeenCalledOnce();
    first.unmount();

    stubServer('bbbbbbb');
    now.mockReturnValue(10_000_000 + 5 * 60 * 1000);
    await mountWithFlag('1', ''); // local build: no id, the check stays idle
    resume();
    await new Promise((r) => setTimeout(r, 0));
    expect(toast).not.toHaveBeenCalled();
  });
});
