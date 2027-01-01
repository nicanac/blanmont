// @vitest-environment jsdom
import React from 'react';
import { act, render } from '@testing-library/react';
import { Toaster, toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ErrorReporter from '@/app/components/analytics/ErrorReporter';
import { _resetErrorReports, reportErrorPage, reportRefusal } from '@/app/lib/logging/report-error';
import { setPractice } from '@/app/lib/brevet/gate';
import { ActivityClientLogSchema } from '@/app/lib/validation/logging';

const fetchMock = vi.fn();
/** What was sent, each one accepted by the route's own schema. */
const reports = (): ReturnType<typeof ActivityClientLogSchema.parse>[] =>
  fetchMock.mock.calls.map(([, init]) => ActivityClientLogSchema.parse(JSON.parse((init as RequestInit).body as string)));
const settle = (): Promise<void> => act(async () => void (await new Promise((r) => setTimeout(r, 20))));

beforeEach(() => {
  _resetErrorReports();
  sessionStorage.clear();
  localStorage.clear();
  fetchMock.mockReset().mockResolvedValue(new Response('{}'));
  vi.stubGlobal('fetch', fetchMock);
  window.history.replaceState(null, '', '/sondage?invite=SECRET');
});
afterEach(() => {
  setPractice(null);
  toast.dismiss();
  vi.unstubAllGlobals();
});

describe('ErrorReporter', () => {
  it('writes the red messages a member reads, once each, and not the others', async () => {
    render(<><Toaster /><ErrorReporter /></>);
    act(() => void toast.error('Erreur lors du retrait de la réponse.'));
    act(() => void toast.success('Merci'));
    const id = toast.loading('Envoi…');
    act(() => void toast.error('Refusé pour ana@club.be', { id }));
    await settle();

    expect(reports()).toEqual([
      expect.objectContaining({ category: 'technical', action: 'error:refusal', severity: 'warn', path: '/sondage', title: 'Message d’erreur affiché : Erreur lors du retrait de la réponse.' }),
      expect.objectContaining({ title: 'Message d’erreur affiché : Refusé pour [e-mail]' }),
    ]);
    // No audience consent was given: no visitor identifier is made or sent.
    expect(JSON.stringify(fetchMock.mock.calls)).not.toMatch(/visitorId|SECRET/);
    expect(localStorage).toHaveLength(0);
  });

  it('writes the errors nothing caught, without the noise of the browser', async () => {
    render(<ErrorReporter />);
    window.dispatchEvent(new ErrorEvent('error', { error: new TypeError('x is not a function'), message: 'x' }));
    window.dispatchEvent(new ErrorEvent('error', { message: 'ResizeObserver loop limit exceeded' }));
    const rejection = Object.assign(new Event('unhandledrejection'), { reason: new Error('Failed to fetch') });
    window.dispatchEvent(rejection);
    window.dispatchEvent(rejection);
    await settle();
    expect(reports().map((r) => r.title)).toEqual(['Erreur du navigateur : TypeError: x is not a function', 'Erreur du navigateur : Error: Failed to fetch']);
  });

  it('keeps a report that cannot leave and sends it with the next page', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    reportErrorPage(Object.assign(new Error('cut'), { digest: '42' }));
    await settle();
    fetchMock.mockClear();

    render(<ErrorReporter />);
    await settle();
    expect(reports()).toEqual([expect.objectContaining({ action: 'error:page', severity: 'error', title: 'Page d’erreur affichée : /sondage', metadata: expect.objectContaining({ digest: '42', occurredAt: expect.any(String) }) })]);
    expect(sessionStorage).toHaveLength(0);
  });

  it('sends nothing from a practice of « Le Brevet », and stops when a page fails in a loop', async () => {
    setPractice({});
    reportRefusal('Refusé');
    expect(fetchMock).not.toHaveBeenCalled();
    setPractice(null);
    for (let i = 0; i < 50; i++) reportRefusal(`Refusé ${i}`);
    expect(fetchMock).toHaveBeenCalledTimes(15);
  });
});
