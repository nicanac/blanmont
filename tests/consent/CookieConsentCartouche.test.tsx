/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import CookieConsentCartouche from '@/app/components/consent/CookieConsentCartouche';
import OpenCookiePreferencesButton from '@/app/components/consent/OpenCookiePreferencesButton';
import {
  getCookieConsent,
  saveCookieConsent,
  purgeConsent,
} from '@/app/lib/consent/cookieConsent';

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

describe('CookieConsentCartouche & Preferences Modal', () => {
  beforeEach(() => {
    localStorage.clear();
    purgeConsent();
    document.cookie.split(';').forEach((cookie) => {
      const eqPos = cookie.indexOf('=');
      const name = eqPos > -1 ? cookie.substr(0, eqPos).trim() : cookie.trim();
      document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/`;
    });
  });

  it('renders cartouche on first visit when no consent exists', () => {
    render(<CookieConsentCartouche />);

    expect(
      screen.getByRole('region', { name: /consentement aux traceurs et cookies/i })
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^accepter$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^refuser$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /réglages/i })).toBeInTheDocument();
  });

  it('does not render cartouche when consent is already recorded', () => {
    saveCookieConsent(true);
    render(<CookieConsentCartouche />);

    expect(
      screen.queryByRole('region', { name: /consentement aux traceurs et cookies/i })
    ).not.toBeInTheDocument();
  });

  it('accepts all cookies upon clicking "Accepter"', () => {
    render(<CookieConsentCartouche />);

    const acceptBtn = screen.getByRole('button', { name: /^accepter$/i });
    fireEvent.click(acceptBtn);

    const consent = getCookieConsent();
    expect(consent).not.toBeNull();
    expect(consent?.analytics).toBe(true);
    expect(consent?.essential).toBe(true);

    expect(
      screen.queryByRole('region', { name: /consentement aux traceurs et cookies/i })
    ).not.toBeInTheDocument();
  });

  it('refuses analytics cookies upon clicking "Refuser"', () => {
    render(<CookieConsentCartouche />);

    const refuseBtn = screen.getByRole('button', { name: /^refuser$/i });
    fireEvent.click(refuseBtn);

    const consent = getCookieConsent();
    expect(consent).not.toBeNull();
    expect(consent?.analytics).toBe(false);
    expect(consent?.essential).toBe(true);

    expect(
      screen.queryByRole('region', { name: /consentement aux traceurs et cookies/i })
    ).not.toBeInTheDocument();
  });

  it('opens granular modal upon clicking "Réglages" and allows custom configuration', () => {
    render(<CookieConsentCartouche />);

    const customizeBtn = screen.getByRole('button', { name: /réglages/i });
    fireEvent.click(customizeBtn);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/Paramètres des Cookies/i)).toBeInTheDocument();
    expect(screen.getByText(/Toujours actif/i)).toBeInTheDocument();

    const checkbox = screen.getByRole('checkbox', {
      name: /Mesure d'audience & Téléchargements GPX/i,
    });
    expect(checkbox).toBeInTheDocument();
    // GDPR opt-in: optional analytics must start unchecked before consent.
    expect(checkbox).not.toBeChecked();

    // Toggle analytics on, then save preferences
    fireEvent.click(checkbox);
    expect(checkbox).toBeChecked();

    // Save preferences
    const saveBtn = screen.getByRole('button', { name: /enregistrer mes choix/i });
    fireEvent.click(saveBtn);

    const consent = getCookieConsent();
    expect(consent).not.toBeNull();
    expect(consent?.analytics).toBe(true);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens modal on triggerOpenConsentModal or OpenCookiePreferencesButton even if banner is hidden', () => {
    saveCookieConsent(false);
    render(
      <>
        <CookieConsentCartouche />
        <OpenCookiePreferencesButton variant="button" />
      </>
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    const triggerBtn = screen.getByRole('button', {
      name: /modifier mes préférences de cookies/i,
    });
    fireEvent.click(triggerBtn);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/Paramètres des Cookies/i)).toBeInTheDocument();

    // Close button
    const closeBtn = screen.getByRole('button', { name: /fermer le panneau/i });
    fireEvent.click(closeBtn);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
