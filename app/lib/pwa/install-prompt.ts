/**
 * Install-button state for the PWA (docs/pwa.md). Browser only.
 *
 * `installMode()` answers what « Installer l'app » can do on this browser:
 * - 'prompt': one tap opens the browser's install dialog, through `navigator.install()` (Web Install
 *   API, Chromium 158+) or the captured `beforeinstallprompt` (older Chromium, Samsung Internet).
 * - 'ios': iPhone / iPad. No install API exists there; the button opens a how-to sheet
 *   (Partager → Sur l'écran d'accueil).
 * - null: nothing to offer. The app runs installed (standalone window), the browser reports it as
 *   installed (`getInstalledRelatedApps()`, Chromium), it was just installed, or the browser has no
 *   way to install it (Firefox desktop…). The button is then not rendered at all.
 *
 * Nothing here runs unless startInstallPromptCapture() is called, which PwaRegistrar does only when
 * the PWA flag is on.
 */

/** Chromium's install prompt event (not in lib.dom). */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

type PwaNavigator = Navigator & {
  install?: () => Promise<unknown>;
  getInstalledRelatedApps?: () => Promise<Array<{ platform: string; url?: string; id?: string }>>;
};

export type InstallMode = 'prompt' | 'ios' | null;
export type InstallOutcome = 'accepted' | 'dismissed' | 'unavailable';

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let capturing = false;
let webInstall = false;
let ios = false;
let standalone = false;
let installed = false;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

/** iPhone, iPod, or iPad (iPadOS reports a Mac user agent, but a Mac has no touch screen). */
export function isIosDevice(nav: Pick<Navigator, 'userAgent' | 'maxTouchPoints'>): boolean {
  const ua = nav.userAgent || '';
  return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && (nav.maxTouchPoints ?? 0) > 1);
}

/**
 * Starts listening for the browser's install signals. Call once, as early as possible:
 * `beforeinstallprompt` can fire before React hydrates.
 */
export function startInstallPromptCapture(win: Window = window): void {
  if (capturing) return;
  capturing = true;
  const nav = win.navigator as PwaNavigator;
  webInstall = typeof nav.install === 'function';
  ios = isIosDevice(nav);
  try {
    const query = win.matchMedia('(display-mode: standalone)');
    // iOS home-screen apps report `navigator.standalone` instead of the media query on older versions.
    standalone = query.matches || (nav as Navigator & { standalone?: boolean }).standalone === true;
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
    installed = true;
    emit();
  });
  // Chromium answers whether this web app is installed on the device (manifest related_applications).
  if (typeof nav.getInstalledRelatedApps === 'function') {
    nav
      .getInstalledRelatedApps()
      .then((apps) => {
        if (apps.some((app) => app.platform === 'webapp')) {
          installed = true;
          emit();
        }
      })
      .catch(() => {});
  }
}

/** What « Installer l'app » can do here; null hides the button. */
export function installMode(): InstallMode {
  if (!capturing || standalone || installed) return null;
  if (webInstall || deferredPrompt !== null) return 'prompt';
  if (ios) return 'ios';
  return null;
}

/** True when a tap can open the browser's own install dialog. */
export function canInstallApp(): boolean {
  return installMode() === 'prompt';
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
      await (win.navigator as PwaNavigator).install!();
      installed = true;
      emit();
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
    if (outcome === 'accepted') {
      installed = true;
      emit();
    }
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
  ios = false;
  standalone = false;
  installed = false;
  listeners.clear();
}
