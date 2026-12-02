/**
 * Install-button state for the PWA proof of concept (docs/pwa.md). Browser only.
 *
 * Two ways a page can offer installation, preferred in this order:
 * 1. `navigator.install()` (Web Install API): installs the current app from a click.
 * 2. `beforeinstallprompt` (Chromium): the browser says the app is installable; the captured
 *    event is single-use and opens the browser's install dialog.
 * Safari and Firefox have neither: the button stays hidden and their own menus still work
 * (the member pass page already explains « Sur l'écran d'accueil »).
 * Nothing here runs unless startInstallPromptCapture() is called, which PwaRegistrar does only
 * when the PWA flag is on.
 */

/** Chromium's install prompt event (not in lib.dom). */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

type WebInstallNavigator = Navigator & { install?: () => Promise<unknown> };

export type InstallOutcome = 'accepted' | 'dismissed' | 'unavailable';

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let capturing = false;
let webInstall = false;
let standalone = false;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

/**
 * Starts listening for the browser's install signals. Call once, as early as possible:
 * `beforeinstallprompt` can fire before React hydrates.
 */
export function startInstallPromptCapture(win: Window = window): void {
  if (capturing) return;
  capturing = true;
  webInstall = typeof (win.navigator as WebInstallNavigator).install === 'function';
  try {
    const query = win.matchMedia('(display-mode: standalone)');
    standalone = query.matches;
    query.addEventListener?.('change', (event) => {
      standalone = event.matches;
      emit();
    });
  } catch {
    standalone = false;
  }
  win.addEventListener('beforeinstallprompt', (event) => {
    // Keep Chrome's own mini-infobar from showing: the page offers its own button instead.
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    emit();
  });
  win.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    emit();
  });
}

/** True when a click on « Installer l'app » can open the browser's install dialog. */
export function canInstallApp(): boolean {
  if (!capturing || standalone) return false;
  return webInstall || deferredPrompt !== null;
}

export function subscribeInstallPrompt(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Opens the browser's install dialog. Call directly from the click handler: both APIs need the
 * click's user activation, which an awaited call before them would lose.
 */
export async function promptInstall(win: Window = window): Promise<InstallOutcome> {
  if (webInstall) {
    try {
      await (win.navigator as WebInstallNavigator).install!();
      return 'accepted';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'dismissed';
      return 'unavailable';
    }
  }
  const event = deferredPrompt;
  if (!event) return 'unavailable';
  // Single-use: forget it before awaiting, so the button hides until the browser offers again.
  deferredPrompt = null;
  emit();
  try {
    await event.prompt();
    const { outcome } = await event.userChoice;
    return outcome;
  } catch {
    return 'unavailable';
  }
}

/** Test helper: back to the state before startInstallPromptCapture(). */
export function resetInstallPromptForTests(): void {
  deferredPrompt = null;
  capturing = false;
  webInstall = false;
  standalone = false;
  listeners.clear();
}
