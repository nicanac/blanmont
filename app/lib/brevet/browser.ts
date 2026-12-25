/** What every practice changes in its tab, in the browser of a member as in the back office (docs/brevet.md). */
import { STORAGE_PREFIX } from './paths';

/** Shared with the real site: the look, the consent, the anonymous visitor id. */
const SHARED_KEYS = new Set(['cc_blanmont_theme', 'ccb_cookie_consent', 'ccb_visitor_id']);

/**
 * A native modal dialog makes the rest of the page inert, the coach included: nobody could tell the learner what to
 * do in it. In the practice it opens as a plain dialog, drawn the same way (`dialog[data-brevet-modal]`, globals.css),
 * closed by Escape or by a click beside it.
 */
export function openDialogsBesideTheCoach(): void {
  const opened = (): HTMLDialogElement | undefined =>
    Array.from(document.querySelectorAll<HTMLDialogElement>('dialog[open][data-brevet-modal]')).at(-1);
  HTMLDialogElement.prototype.showModal = function () {
    this.dataset.brevetModal = '';
    this.setAttribute('role', 'dialog');
    this.setAttribute('aria-modal', 'true');
    this.show();
  };
  const cancel = (dialog: HTMLDialogElement): void => {
    if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close();
  };
  document.addEventListener('keydown', (event) => {
    const dialog = event.key === 'Escape' && !event.defaultPrevented && opened();
    if (dialog) cancel(dialog);
  });
  document.addEventListener(
    'click',
    (event) => {
      const dialog = opened();
      const at = event.target as Element | null;
      // `isTrusted`: a click of the coach's own demonstration knows what it is doing.
      if (!dialog || !event.isTrusted || !at || dialog.contains(at) || at.closest('[data-brevet-coach]')) return;
      event.preventDefault();
      event.stopPropagation();
      cancel(dialog);
    },
    true
  );
}

/** The screens keep a cart, a group, a pass in the browser: the practice has its own, and leaves the real ones alone. */
export function isolateStorage(): void {
  const own = (key: string): string =>
    key.startsWith(STORAGE_PREFIX) || SHARED_KEYS.has(key) ? key : `${STORAGE_PREFIX}app:${key}`;
  const { getItem, setItem, removeItem } = Storage.prototype;
  Storage.prototype.getItem = function (key) {
    return getItem.call(this, own(String(key)));
  };
  Storage.prototype.setItem = function (key, value) {
    setItem.call(this, own(String(key)), value);
  };
  Storage.prototype.removeItem = function (key) {
    removeItem.call(this, own(String(key)));
  };
}

/** A mission started again starts from empty pockets: no cart, no remembered group. */
export function forgetPracticeStorage(): void {
  for (const storage of [window.localStorage, window.sessionStorage]) {
    for (const key of Object.keys(storage)) if (key.startsWith(`${STORAGE_PREFIX}app:`)) storage.removeItem(key);
  }
}
