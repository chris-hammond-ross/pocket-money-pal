import confetti from 'canvas-confetti';
import { arcade } from '../theme';

const ARCADE_COLOURS = [arcade.gold, arcade.bonus, arcade.due, arcade.overdue, arcade.late];

/**
 * Longest a burst may run before it's cleared by force. A burst lasts ~3.5 s (200 ticks
 * at 60 fps); this leaves room for slow devices and a page that's briefly hidden.
 */
const WATCHDOG_MS = 12_000;

/**
 * Our own cannon on our own canvas, drawn on the main thread.
 *
 * Not the library's default instance: that one draws in a Web Worker, and if the worker's
 * frame loop ever stalls (seen now and then on the kiosk, Electron and Android alike), the
 * burst never reports done, so the canvas keeps its last frame on screen and every later
 * burst is added to the frozen one until the app restarts. On the main thread, a burst
 * pauses while the page is hidden and resumes when it's shown again; the watchdog below
 * clears anything that still gets stuck.
 */
let cannon: confetti.CreateTypes | null = null;
let current: Promise<unknown> | null = null;
let watchdog: ReturnType<typeof setTimeout> | undefined;

function getCannon(): confetti.CreateTypes {
  if (cannon) return cannon;
  const canvas = document.createElement('canvas');
  Object.assign(canvas.style, {
    position: 'fixed',
    inset: '0',
    width: '100%',
    height: '100%',
    pointerEvents: 'none',
    zIndex: '100',
  });
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  cannon = confetti.create(canvas, { resize: true, useWorker: false });
  return cannon;
}

function fire(options: confetti.Options) {
  const shoot = getCannon();
  const burst = shoot({ ...options, disableForReducedMotion: true });
  if (!burst) return;
  // Bursts that overlap share one animation and one promise; restart the clock on each.
  current = burst;
  clearTimeout(watchdog);
  watchdog = setTimeout(() => {
    if (current === burst) {
      current = null;
      shoot.reset();
    }
  }, WATCHDOG_MS);
  void burst.then(() => {
    if (current === burst) {
      current = null;
      clearTimeout(watchdog);
    }
  });
}

/** A burst of confetti; `colours` defaults to the arcade palette. */
export function celebrate(options: { colours?: string[]; y?: number; count?: number } = {}) {
  fire({
    particleCount: options.count ?? 120,
    spread: 90,
    origin: { y: options.y ?? 0.5 },
    colors: options.colours ?? ARCADE_COLOURS,
  });
}

/** A burst fired from the middle of an element on screen (a quest card). */
export function confettiFrom(rect: DOMRect, colours: string[], count = 90) {
  fire({
    particleCount: count,
    spread: 70,
    startVelocity: 35,
    origin: {
      x: (rect.left + rect.width / 2) / window.innerWidth,
      y: (rect.top + rect.height / 2) / window.innerHeight,
    },
    colors: colours,
  });
}
