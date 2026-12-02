/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** Root-layout registrar (docs/pwa.md): registers with the flag on, kill switch with it off. */

const registerServiceWorker = vi.fn(async () => null);
const unregisterServiceWorkers = vi.fn(async () => 0);
const startInstallPromptCapture = vi.fn();

vi.mock('@/app/lib/pwa/service-worker', () => ({ registerServiceWorker, unregisterServiceWorkers }));
vi.mock('@/app/lib/pwa/install-prompt', () => ({ startInstallPromptCapture }));

async function mountWithFlag(flag: string | undefined) {
  vi.stubEnv('NEXT_PUBLIC_PWA_ENABLED', flag);
  vi.resetModules();
  const { default: PwaRegistrar } = await import('@/app/components/pwa/PwaRegistrar');
  return render(<PwaRegistrar />);
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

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
});
