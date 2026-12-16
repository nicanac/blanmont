/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const m = vi.hoisted(() => ({
  nfc: {
    isWebNfcSupported: vi.fn(),
    isAndroidNonChromeBrowser: vi.fn(),
    chromeIntentUrl: vi.fn((href: string) => `intent://${href}`),
    writeNfcUrl: vi.fn(),
    verifyNfcUrl: vi.fn(),
    nfcErrorMessage: vi.fn(() => 'erreur NFC'),
  },
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
  badge: { getBadgeInfoAction: vi.fn(), markBadgeIssuedAction: vi.fn(), revokeBadgeAction: vi.fn() },
}));
vi.mock('@/app/lib/web-nfc', () => m.nfc);
vi.mock('sonner', () => ({ toast: m.toast }));
vi.mock('@/app/actions/badge', () => m.badge);

import NfcTagWriter from '@/app/profile/pass/NfcTagWriter';
import BadgeRevoke from '@/app/profile/pass/BadgeRevoke';
import MemberBadgePanel from '@/app/admin/members/[id]/edit/MemberBadgePanel';

const URL_OK = 'https://blanmont.vercel.app/admin/pointage-express?memberId=m1&sig=WC7Hbf-ZHSJ7wcPWPDi92Q';

beforeEach(() => {
  vi.clearAllMocks();
  m.nfc.isWebNfcSupported.mockReturnValue(true);
  m.nfc.isAndroidNonChromeBrowser.mockReturnValue(false);
  m.nfc.writeNfcUrl.mockResolvedValue(undefined);
  m.nfc.verifyNfcUrl.mockResolvedValue(true);
  m.badge.markBadgeIssuedAction.mockResolvedValue({ success: true });
});

describe('NfcTagWriter', () => {
  const write = async (): Promise<void> => userEvent.click(await screen.findByRole('button', { name: /Écrire/ }));

  it('reads the tag back after writing and tells the member it is good', async () => {
    const onWritten = vi.fn();
    render(<NfcTagWriter url={URL_OK} onWritten={onWritten} />);
    await write();
    await waitFor(() => expect(m.toast.success).toHaveBeenCalledWith('Étiquette écrite et relue : elle est bonne.'));
    expect(m.nfc.verifyNfcUrl).toHaveBeenCalledWith(URL_OK);
    expect(onWritten).toHaveBeenCalledTimes(1);
  });

  it('warns, but still counts the badge, when the read-back finds nothing', async () => {
    m.nfc.verifyNfcUrl.mockResolvedValue(false);
    const onWritten = vi.fn();
    render(<NfcTagWriter url={URL_OK} onWritten={onWritten} />);
    await write();
    await waitFor(() => expect(m.toast.warning).toHaveBeenCalled());
    expect(m.toast.success).not.toHaveBeenCalled();
    expect(onWritten).toHaveBeenCalledTimes(1);
  });

  it('does not show an error when only the issued-badge count failed', async () => {
    render(<NfcTagWriter url={URL_OK} onWritten={() => Promise.reject(new Error('db down'))} />);
    await write();
    await waitFor(() => expect(m.toast.success).toHaveBeenCalled());
    expect(m.toast.error).not.toHaveBeenCalled();
  });

  it('reports a failed write and does not count the badge', async () => {
    m.nfc.writeNfcUrl.mockRejectedValue(new DOMException('locked', 'NetworkError'));
    const onWritten = vi.fn();
    render(<NfcTagWriter url={URL_OK} onWritten={onWritten} />);
    await write();
    await waitFor(() => expect(m.toast.error).toHaveBeenCalledWith('erreur NFC'));
    expect(m.nfc.verifyNfcUrl).not.toHaveBeenCalled();
    expect(onWritten).not.toHaveBeenCalled();
  });

  it('uses the wording it is given (admin writing for a member)', async () => {
    render(<NfcTagWriter url={URL_OK} buttonLabel="Écrire l’étiquette de ce membre" intro="Texte admin" />);
    expect(await screen.findByRole('button', { name: 'Écrire l’étiquette de ce membre' })).toBeInTheDocument();
    expect(screen.getByText('Texte admin')).toBeInTheDocument();
  });
});

describe('NfcTagWriter — copy the link for a native NFC app', () => {
  // fireEvent, not userEvent: userEvent swaps navigator.clipboard for its own stub on every call.
  const stubClipboard = (writeText: ReturnType<typeof vi.fn>): void => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  };
  const copyButton = (): Promise<HTMLElement> => screen.findByRole('button', { name: 'Copier le lien de l’étiquette' });

  it('offers the copy on a phone without Web NFC (iPhone) and copies the signed link', async () => {
    m.nfc.isWebNfcSupported.mockReturnValue(false);
    const writeText = vi.fn().mockResolvedValue(undefined);
    stubClipboard(writeText);
    render(<NfcTagWriter url={URL_OK} />);
    expect(screen.queryByRole('button', { name: /Écrire/ })).not.toBeInTheDocument();
    fireEvent.click(await copyButton());
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Lien copié.'));
    expect(writeText).toHaveBeenCalledWith(URL_OK);
  });

  it('offers the copy next to the write button on Chrome Android too', async () => {
    render(<NfcTagWriter url={URL_OK} />);
    expect(await screen.findByRole('button', { name: /Écrire/ })).toBeInTheDocument();
    expect(await copyButton()).toBeInTheDocument();
  });

  it('says so when the clipboard refuses, and keeps the button usable', async () => {
    stubClipboard(vi.fn().mockRejectedValue(new DOMException('denied', 'NotAllowedError')));
    render(<NfcTagWriter url={URL_OK} />);
    const button = await copyButton();
    fireEvent.click(button);
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Copie impossible'));
    expect(button).toBeEnabled();
  });

  it('sends Samsung Internet to Chrome, where the write works (#618)', async () => {
    m.nfc.isWebNfcSupported.mockReturnValue(false);
    m.nfc.isAndroidNonChromeBrowser.mockReturnValue(true);
    render(<NfcTagWriter url={URL_OK} />);
    const link = await screen.findByRole('link', { name: 'Ouvrir cette page dans Chrome' });
    expect(link.getAttribute('href')).toMatch(/^intent:\/\//);
    expect(screen.queryByRole('button', { name: /Écrire/ })).not.toBeInTheDocument();
    expect(await copyButton()).toBeInTheDocument();
  });

  it('offers no Chrome link on an iPhone, only the copy', async () => {
    m.nfc.isWebNfcSupported.mockReturnValue(false);
    render(<NfcTagWriter url={URL_OK} />);
    expect(await copyButton()).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Chrome/ })).not.toBeInTheDocument();
  });

  it('offers no copy when the link could not be signed', () => {
    m.nfc.isWebNfcSupported.mockReturnValue(false);
    render(<NfcTagWriter url={null} />);
    expect(screen.queryByRole('button', { name: 'Copier le lien de l’étiquette' })).not.toBeInTheDocument();
    expect(screen.getByText(/Étiquette indisponible/)).toBeInTheDocument();
  });
});

describe('BadgeRevoke', () => {
  it('asks before revoking, then reports and calls back', async () => {
    m.badge.revokeBadgeAction.mockResolvedValue({ success: true, badge: {} });
    const onRevoked = vi.fn();
    render(<BadgeRevoke onRevoked={onRevoked} />);
    await userEvent.click(screen.getByRole('button', { name: /Badge perdu/ }));
    expect(m.badge.revokeBadgeAction).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Oui, révoquer' }));
    await waitFor(() => expect(onRevoked).toHaveBeenCalled());
    expect(m.toast.success).toHaveBeenCalled();
  });

  it('can be cancelled and shows a refusal', async () => {
    m.badge.revokeBadgeAction.mockResolvedValue({ success: false, error: 'Membre introuvable.' });
    const onRevoked = vi.fn();
    render(<BadgeRevoke onRevoked={onRevoked} />);
    await userEvent.click(screen.getByRole('button', { name: /Badge perdu/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(screen.getByRole('button', { name: /Badge perdu/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Badge perdu/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Oui, révoquer' }));
    await waitFor(() => expect(m.toast.error).toHaveBeenCalledWith('Membre introuvable.'));
    expect(onRevoked).not.toHaveBeenCalled();
  });
});

describe('MemberBadgePanel (admin)', () => {
  const info = (over = {}) => ({ success: true, badge: { memberId: 'm2', sig: 'WC7Hbf-ZHSJ7wcPWPDi92Q', epoch: 0, issuedAt: null, ...over } });

  it('shows that no badge was written and writes one for the member', async () => {
    m.badge.getBadgeInfoAction.mockResolvedValue(info());
    render(<MemberBadgePanel memberId="m2" />);
    expect(await screen.findByText('Aucun badge écrit')).toBeInTheDocument();
    m.badge.getBadgeInfoAction.mockResolvedValue(info({ issuedAt: '2026-12-03T10:00:00.000Z' }));
    await userEvent.click(screen.getByRole('button', { name: 'Écrire l’étiquette de ce membre' }));
    await waitFor(() => expect(m.badge.markBadgeIssuedAction).toHaveBeenCalledWith(0, 'm2'));
    expect(await screen.findByText(/Badge écrit le/)).toBeInTheDocument();
    // The tag carries this member's link, not the admin's.
    expect(m.nfc.writeNfcUrl.mock.calls[0][0]).toContain('memberId=m2&sig=WC7Hbf-ZHSJ7wcPWPDi92Q');
  });

  it('revokes after a confirmation and offers the new signature', async () => {
    m.badge.getBadgeInfoAction.mockResolvedValue(info({ epoch: 1, issuedAt: '2026-12-03T10:00:00.000Z' }));
    m.badge.revokeBadgeAction.mockResolvedValue(info({ epoch: 2 }));
    render(<MemberBadgePanel memberId="m2" />);
    await userEvent.click(await screen.findByRole('button', { name: /Révoquer les badges de ce membre/ }));
    expect(m.badge.revokeBadgeAction).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Confirmer la révocation' }));
    await waitFor(() => expect(m.badge.revokeBadgeAction).toHaveBeenCalledWith('m2'));
    expect(await screen.findByText('Aucun badge écrit')).toBeInTheDocument();
    expect(screen.getByText(/révoqués : 2 fois/)).toBeInTheDocument();
  });

  it('shows why the badge cannot be read', async () => {
    m.badge.getBadgeInfoAction.mockResolvedValue({ success: false, error: 'Membre introuvable.' });
    render(<MemberBadgePanel memberId="ghost" />);
    expect(await screen.findByText('Membre introuvable.')).toBeInTheDocument();
  });
});
