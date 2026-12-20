// tslint:disable
/* eslint-disable */
import React, {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type MutableRefObject,
  type RefObject,
} from 'react';

/**  --- Overlay component ---
 * A full-screen UI overlay component used to display game states
 * such as Start Menus, Pause Screens, Game Over, and Victory screens.
 * It renders a semi-transparent background with a title, optional description,
 * and a primary action button.
 */

export type OverlayTone = 'neutral' | 'danger' | 'victory';

export interface OverlayProps {
  title: string;
  description?: string;
  actionLabel: string;
  onAction: () => void;
  icon?: React.ReactNode;
  tone?: OverlayTone;
  autoFocus?: boolean;
  children?: React.ReactNode;
}

const TONE_CLASS: Record<OverlayTone, string> = {
  neutral: 'bg-black/70',
  danger: 'bg-red-900/80',
  victory: 'bg-emerald-900/80',
};

const BUTTON_CLASS: Record<OverlayTone, string> = {
  neutral: 'hover:bg-yellow-400',
  danger: 'hover:bg-red-400',
  victory: 'hover:bg-emerald-400',
};

/**
 * @param title - The main, large heading text to display (e.g., "GAME OVER").
 * @param description - Optional subtitle text to display below the title (e.g., "Final Score: 42").
 * @param actionLabel - The text to display inside the primary action button (e.g., "PLAY AGAIN").
 * @param onAction - Callback function executed when the user clicks the primary action button.
 * @param icon - Optional React node (like a Lucide icon) rendered inside the action button next to the label.
 * @param tone - The visual theme of the overlay which dictates background and hover colors. Defaults to 'neutral'. ('neutral' | 'danger' | 'victory')
 */
/** Focuses the referenced element on mount to ensure Enter works. */
export function useAutoFocus<T extends HTMLElement>(enabled = true) {
  const ref = useRef<T>(null);
  useEffect(() => {
    // Only focus if enabled is true
    if (enabled && ref.current) {
      ref.current.focus();
    }
  }, [enabled]);
  return ref;
}

function isVisible(el: HTMLElement): boolean {
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return false;
  const style = window.getComputedStyle(el);
  return (
    style.visibility !== 'hidden' &&
    style.display !== 'none' &&
    !el.closest('[inert]')
  );
}

function getActiveTvScope(): HTMLElement | null {
  const scopes = Array.from(
    document.querySelectorAll<HTMLElement>('[data-tv-scope]'),
  ).filter(isVisible);
  return scopes.length ? scopes[scopes.length - 1] : null;
}

/**
 * Auto-focuses the primary action button inside an overlay on mount and enables
 * D-pad arrow key focus navigation across focusable controls while cooperating
 * with `tv.tsx` (`useTvFocusRover`, `useTvModalStack`, and `TvScrollArea`).
 */
export function useOverlayFocusNavigation(
  containerRef: RefObject<HTMLElement | null>,
  autoFocus = true,
): void {
  useEffect(() => {
    const container = containerRef.current;
    if (autoFocus && container) {
      const activeScope = getActiveTvScope();
      const isBlockedByExternalScope =
        activeScope != null &&
        !container.contains(activeScope) &&
        !activeScope.contains(container);
      const active = document.activeElement;
      const alreadyFocusedInside =
        active instanceof HTMLElement &&
        active !== document.body &&
        container.contains(active);
      if (!isBlockedByExternalScope && !alreadyFocusedInside) {
        const focusables = Array.from(
          container.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [data-tv-focusable]',
          ),
        );
        const target =
          container.querySelector<HTMLElement>(
            '[data-testid="start-button"]',
          ) ??
          focusables.find(isVisible) ??
          focusables[0];
        target?.focus();
      }
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const currentContainer = containerRef.current;
      if (!currentContainer) return;
      const isDown = e.key === 'ArrowDown' || e.code === 'ArrowDown';
      const isUp = e.key === 'ArrowUp' || e.code === 'ArrowUp';
      const isRight = e.key === 'ArrowRight' || e.code === 'ArrowRight';
      const isLeft = e.key === 'ArrowLeft' || e.code === 'ArrowLeft';
      if (!isDown && !isUp && !isRight && !isLeft) return;

      const activeScope = getActiveTvScope();
      if (
        activeScope != null &&
        !currentContainer.contains(activeScope) &&
        !activeScope.contains(currentContainer)
      ) {
        return;
      }
      const active = document.activeElement;
      if (
        active &&
        active !== document.body &&
        !(active instanceof HTMLCanvasElement) &&
        !currentContainer.contains(active)
      ) {
        return;
      }

      const scopeRoot =
        activeScope != null && currentContainer.contains(activeScope)
          ? activeScope
          : currentContainer;
      const items = Array.from(
        scopeRoot.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [data-tv-focusable]',
        ),
      ).filter(isVisible);
      if (!items.length) return;

      const isRtl =
        typeof window.getComputedStyle === 'function'
          ? window.getComputedStyle(scopeRoot).direction === 'rtl'
          : (document.documentElement?.dir || '').toLowerCase() === 'rtl';
      const isNext = isDown || (isRtl ? isLeft : isRight);
      const index = active instanceof HTMLElement ? items.indexOf(active) : -1;
      const step = isNext ? 1 : -1;
      const next =
        index < 0
          ? items[0]
          : items[(index + step + items.length) % items.length];
      e.preventDefault();
      next.focus();
      next.scrollIntoView({block: 'nearest'});
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [containerRef, autoFocus]);
}

/**
 * Opens the referenced `<dialog>` element as a top-layer modal (`showModal()`)
 * and keeps it open while mounted.
 *
 * Sets `closedby="none"` (Chrome 134+, including Android TV WebView) so the
 * browser's `CloseWatcher` does not consume `Escape` / Android TV Back keys or
 * close the dialog on `START` screens, while keeping `cancel` / `close`
 * fallback listeners for engines without `closedby`.
 */
export function useModalDialog(dialogRef: RefObject<HTMLDialogElement | null>): void {
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    let mounted = true;
    dialog.setAttribute('closedby', 'none');
    const openModal = () => {
      if (!mounted || !dialog.isConnected) return;
      if (typeof dialog.showModal === 'function') {
        const isNativeModal =
          typeof dialog.matches === 'function' && dialog.matches(':modal');
        if (dialog.open && !isNativeModal) {
          dialog.removeAttribute('open');
        }
        if (!dialog.open) {
          try {
            dialog.showModal();
          } catch {
            dialog.setAttribute('open', '');
          }
        }
      } else if (!dialog.open) {
        dialog.setAttribute('open', '');
      }
    };
    const handleCancel = (e: Event) => {
      e.preventDefault();
    };
    const handleClose = () => {
      if (mounted && dialog.isConnected && !dialog.open) {
        openModal();
      }
    };
    dialog.addEventListener('cancel', handleCancel);
    dialog.addEventListener('close', handleClose);
    openModal();
    return () => {
      mounted = false;
      dialog.removeEventListener('cancel', handleCancel);
      dialog.removeEventListener('close', handleClose);
      if (dialog.open) {
        if (typeof dialog.close === 'function') {
          dialog.close();
        } else {
          dialog.removeAttribute('open');
        }
      }
    };
  }, [dialogRef]);
}

/**
 * Full-screen terminal state modal (Start Menu, Pause Screen, Game Over, Victory).
 *
 * Renders a native `<dialog>` opened via `showModal()` in the browser top layer
 * so background canvas and HUD elements are automatically marked `inert`.
 * Because `showModal()` places `<dialog>` in the top layer above all CSS
 * `z-index` stacking contexts, pass any secondary buttons or panels (such as a
 * "Quit to Menu" or "How to Play" button) as `children` inside `<Overlay>`—or
 * use `MenuOverlay`—rather than rendering sibling `z-index` elements outside it.
 */
export function Overlay({
  title,
  description,
  actionLabel,
  onAction,
  icon,
  tone = 'neutral',
  autoFocus = true,
  children,
}: OverlayProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useModalDialog(dialogRef);
  useOverlayFocusNavigation(dialogRef, autoFocus);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      data-overlay-container=""
      data-playground-modal="true"
      className={`fixed inset-0 z-50 m-0 p-0 max-w-none max-h-none w-full h-full border-0 text-inherit backdrop:bg-transparent ${TONE_CLASS[tone]} overflow-y-auto touch-auto`}>
      <div className="min-h-full flex flex-col items-center p-4">
        <div className="m-auto flex flex-col items-center w-full max-w-md">
          <h1
            id={titleId}
            className="text-3xl md:text-5xl font-black mb-4 text-yellow-400 text-center">
            {title}
          </h1>
          {description && (
            <p className="text-lg md:text-2xl mb-8 text-center">
              {description}
            </p>
          )}
          <button
            autoFocus={autoFocus}
            onClick={onAction}
            data-testid="start-button"
            className={`bg-white text-black px-6 md:px-8 py-2 md:py-3 rounded-full font-bold text-lg md:text-xl transition-colors flex items-center gap-2 ${BUTTON_CLASS[tone]}`}>
            {icon}
            {actionLabel}
          </button>
          {children}
        </div>
      </div>
    </dialog>
  );
}

export interface MenuOverlayProps {
  children: React.ReactNode;
  tone?: OverlayTone;
  zIndex?: number;
  autoFocus?: boolean;
}

/**
 * A highly resilient menu wrapper that statically decouples scrolling from flexbox alignment.
 * It strictly avoids the clipping bug on mobile by preventing flex justify-center from being assigned
 * to the overflow-y-auto boundary. Plugs seamlessly into the AI's generation workflows.
 * The inner children should provide their own box styling (e.g., w-full max-w-md bg-slate-900 rounded).
 *
 * Kept as a `zIndex`-positioned `<div role="dialog" aria-modal="true" data-playground-modal="true">`
 * (backed by the host modal containment runtime) rather than a top-layer `showModal()` `<dialog>`,
 * so custom settings panels, confirmation `div`s, or toasts with a higher `zIndex` can still stack
 * above `MenuOverlay` without being trapped underneath the browser top layer.
 */
export function MenuOverlay({
  children,
  tone = 'neutral',
  zIndex = 40,
  autoFocus = true,
}: MenuOverlayProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const fallbackTitleId = useId();
  const [titleId, setTitleId] = useState<string | undefined>(undefined);
  useOverlayFocusNavigation(containerRef, autoFocus);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const heading = container.querySelector<HTMLElement>(
      'h1, h2, h3, [role="heading"]',
    );
    if (heading && heading.textContent?.trim()) {
      if (!heading.id) {
        heading.id = fallbackTitleId;
      }
      setTitleId(heading.id);
    } else {
      setTitleId(undefined);
    }
  }, [children, fallbackTitleId]);

  useLayoutEffect(() => {
    const previousActive =
      document.activeElement instanceof HTMLElement &&
      document.activeElement !== document.body
        ? document.activeElement
        : null;
    return () => {
      if (previousActive && previousActive.isConnected) {
        previousActive.focus();
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-label={titleId ? undefined : 'Game menu'}
      data-overlay-container=""
      data-playground-modal="true"
      className={`absolute inset-0 ${TONE_CLASS[tone]} overflow-y-auto touch-auto`}
      style={{zIndex}}>
      <div className="min-h-full flex flex-col items-center p-4">
        <div className="m-auto w-full max-w-md flex flex-col items-center">
          {children}
        </div>
      </div>
    </div>
  );
}

/** Actions that can be triggered by the user. */
export type InputAction =
  | 'left'
  | 'right'
  | 'up'
  | 'down'
  | 'confirm'
  | 'cancel'
  | 'tap';

/** Represents the state of the pointer (mouse or touch). */
export interface PointerState {
  /** The X coordinate of the pointer. */
  x: number;
  /** The Y coordinate of the pointer. */
  y: number;
  /** Whether the pointer is currently pressed down. */
  down: boolean;
}

/** A snapshot of the input state at a specific frame. */
export interface InputSnapshot {
  /** Map of actions to their active state. */
  actions: Record<InputAction, boolean>;
  /** The current state of the pointer. */
  pointer: PointerState;
}

interface LogicalSize {
  width: number;
  height: number;
}

interface AndroidTvWindow extends Window {
  /** Injected by Android TV WebView when the host handles the Back key. */
  canHandleBackKey?: boolean;
}

const ACTION_KEYS: Record<string, InputAction> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  a: 'left',
  A: 'left',
  KeyA: 'left',
  d: 'right',
  D: 'right',
  KeyD: 'right',
  w: 'up',
  W: 'up',
  KeyW: 'up',
  s: 'down',
  S: 'down',
  KeyS: 'down',
  Enter: 'confirm',
  ' ': 'confirm',
  Space: 'confirm',
  Escape: 'cancel',
};

/**
 * Initializes all input actions to a default 'false' state.
 */
const createEmptyActions = (): Record<InputAction, boolean> => ({
  left: false,
  right: false,
  up: false,
  down: false,
  confirm: false,
  cancel: false,
  tap: false,
});

/**
 * Calculates the pointer's logical X/Y coordinates on the canvas.
 */
const getPointerPosition = (
  event: PointerEvent,
  canvas: HTMLCanvasElement,
  logicalSize?: LogicalSize,
): {x: number; y: number} => {
  const rect = canvas.getBoundingClientRect();
  const width = logicalSize?.width ?? rect.width;
  const height = logicalSize?.height ?? rect.height;
  const x = (event.clientX - rect.left) * (width / rect.width);
  const y = (event.clientY - rect.top) * (height / rect.height);
  return {x, y};
};

/**
 * Hook to capture and manage user input (keyboard and pointer).
 * @param canvasRef Reference to the game canvas element.
 * @param enabled Whether input capture is enabled.
 * @param logicalSize Optional logical size of the canvas for coordinate scaling.
 * @returns A mutable ref containing the current input snapshot.
 */
export const useInput = (
  canvasRef: RefObject<HTMLCanvasElement>,
  enabled = true,
  logicalSize?: LogicalSize,
): MutableRefObject<InputSnapshot> => {
  const inputRef = useRef<InputSnapshot>({
    actions: createEmptyActions(),
    pointer: {x: 0, y: 0, down: false},
  });

  useEffect(() => {
    if (!enabled) {
      inputRef.current.actions = createEmptyActions();
      inputRef.current.pointer = {x: 0, y: 0, down: false};
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      const action = ACTION_KEYS[event.key] ?? ACTION_KEYS[event.code];
      if (!action) return;
      const isArrowOrSpace =
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(
          event.key,
        ) ||
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(
          event.code,
        );
      const isEscapeWithHandshake =
        (event.key === 'Escape' || event.code === 'Escape') &&
        Boolean((window as AndroidTvWindow).canHandleBackKey);
      if (isEscapeWithHandshake) {
        event.preventDefault();
      } else if (isArrowOrSpace) {
        const active = document.activeElement;
        const isUiControlFocused =
          active instanceof HTMLElement &&
          active.matches(
            'button:not([disabled]), [data-tv-focusable], input, select, textarea',
          );
        const hasVisibleOverlayOrModal = Array.from(
          document.querySelectorAll<HTMLElement>(
            '[data-overlay-container], [data-tv-scope]',
          ),
        ).some(isVisible);
        if (!isUiControlFocused && !hasVisibleOverlayOrModal) {
          event.preventDefault();
        }
      }
      inputRef.current.actions[action] = true;
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      const action = ACTION_KEYS[event.key] ?? ACTION_KEYS[event.code];
      if (!action) return;
      inputRef.current.actions[action] = false;
    };

    const canvas = canvasRef.current;
    const handlePointerDown = (event: PointerEvent) => {
      if (!canvas) return;
      try {
        if (
          canvas.isConnected &&
          typeof canvas.setPointerCapture === 'function'
        ) {
          canvas.setPointerCapture(event.pointerId);
        }
      } catch {
        // Ignore InvalidStateError from synthetic or stale pointerIds.
      }
      inputRef.current.pointer = {
        ...getPointerPosition(event, canvas, logicalSize),
        down: true,
      };
      inputRef.current.actions.tap = true;
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (!canvas) return;
      inputRef.current.pointer = {
        ...getPointerPosition(event, canvas, logicalSize),
        down: inputRef.current.pointer.down,
      };
    };

    const handlePointerUp = (event: PointerEvent) => {
      if (!canvas) return;
      try {
        if (
          typeof canvas.releasePointerCapture === 'function' &&
          canvas.hasPointerCapture(event.pointerId)
        ) {
          canvas.releasePointerCapture(event.pointerId);
        }
      } catch {
        // Ignore InvalidStateError when pointer capture was already lost.
      }
      inputRef.current.pointer = {
        ...getPointerPosition(event, canvas, logicalSize),
        down: false,
      };
      inputRef.current.actions.tap = false;
    };

    const handleBlur = () => {
      inputRef.current.actions = createEmptyActions();
      if (inputRef.current.pointer) {
        inputRef.current.pointer.down = false;
      }
      inputRef.current.actions.tap = false;
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        handleBlur();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    if (canvas) {
      canvas.addEventListener('pointerdown', handlePointerDown);
      canvas.addEventListener('pointermove', handlePointerMove);
      canvas.addEventListener('pointerup', handlePointerUp);
      canvas.addEventListener('pointercancel', handlePointerUp);
    }

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('visibilitychange', handleVisibilityChange);

      if (canvas) {
        canvas.removeEventListener('pointerdown', handlePointerDown);
        canvas.removeEventListener('pointermove', handlePointerMove);
        canvas.removeEventListener('pointerup', handlePointerUp);
        canvas.removeEventListener('pointercancel', handlePointerUp);
      }
    };
  }, [canvasRef, enabled]);

  return inputRef;
};

/**
 * audio.ts — procedural sound effects via the Web Audio API.
 *
 * No asset files, no network: every sound is synthesized on the fly. Import the
 * shared `gameAudio` singleton, insert required SFX methods, and call them:
 *
 *   import { gameAudio } from './helper';
 *
 *   // After inserting playArcadeLaser:
 *   gameAudio.playArcadeLaser();         // on shoot
 *
 * Autoplay: browsers block audio until the first user gesture. This module
 * unlocks itself on the first pointer/key/touch event, and every play call also
 * resumes the context — so it is safe to call any method at any time; calls made
 * before the first interaction simply no-op instead of throwing.
 *
 * Volume & mute are global (master): gameAudio.setVolume(0.4),
 * gameAudio.toggleMute().
 */

interface Beat {
  ctx: AudioContext;
  out: GainNode;
  now: number;
}

const SFX_MUTE_STORAGE_KEY = 'diamond_ledger_sfx_muted_v1';
const CROWD_VOL_STORAGE_KEY = 'diamond_ledger_crowd_volume_v1';
const DEFAULT_CROWD_VOLUME = 0.8;

export type CrowdCheerIntensity =
  | 'light'
  | 'medium'
  | 'big'
  | 'massive'
  | 'rally'
  | 'loud'
  | 'homer';

export type BatCrackQuality =
  | 'weak'
  | 'solid'
  | 'extra_base'
  | 'home_run'
  | 'normal'
  | 'extra'
  | 'homer';

function readPersistedSfxMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SFX_MUTE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function writePersistedSfxMuted(muted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SFX_MUTE_STORAGE_KEY, muted ? 'true' : 'false');
  } catch {
    // Ignore storage write errors cleanly
  }
}

function readPersistedCrowdVolume(): number {
  if (typeof window === 'undefined') return DEFAULT_CROWD_VOLUME;
  try {
    const raw = window.localStorage.getItem(CROWD_VOL_STORAGE_KEY);
    if (raw === null) return DEFAULT_CROWD_VOLUME;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return DEFAULT_CROWD_VOLUME;
    return Math.max(0, Math.min(1, parsed));
  } catch {
    return DEFAULT_CROWD_VOLUME;
  }
}

function writePersistedCrowdVolume(volume: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      CROWD_VOL_STORAGE_KEY,
      String(Math.max(0, Math.min(1, volume))),
    );
  } catch {
    // Ignore storage write errors cleanly
  }
}

interface ActiveAmbientGraph {
  bodySrc: AudioBufferSourceNode;
  airSrc: AudioBufferSourceNode;
  bodyBp: BiquadFilterNode;
  bodyLp: BiquadFilterNode;
  bodyGain: GainNode;
  airBp: BiquadFilterNode;
  airGain: GainNode;
  modGain: GainNode;
  ambMaster: GainNode;
  lfo1: OscillatorNode;
  lfo1AmpGain: GainNode;
  lfo1FilterGain: GainNode;
  lfo2: OscillatorNode;
  lfo2AmpGain: GainNode;
  lfo2FilterGain: GainNode;
}

interface ActiveCrowdVoice {
  kind: 'cheer' | 'boo';
  startedAtMs: number;
  isFadingOut: boolean;
  softFadeOut: (fadeSec: number) => void;
}

// Module-level retention Set so active crowd cheer/boo Web Audio nodes can never
// be prematurely garbage-collected mid-sustain or mid-fade; entries remove
// themselves strictly inside sourceNode.onended after playback completes.
const activeCrowdVoices = new Set<ActiveCrowdVoice>();
const MAX_CONCURRENT_CHEER_VOICES = 3;
const MAX_CONCURRENT_BOO_VOICES = 2;

class GameAudio {
  private ctx: AudioContext | null = null;
  private muteGain: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private crowdBus: GainNode | null = null;
  private muted = readPersistedSfxMuted(); // Persisted master SFX+Crowd mute state (default false)
  private volume = 0.6; // SFX bus volume, 0..1
  private crowdVolume = readPersistedCrowdVolume(); // Independent Crowd/Ambient bus volume, 0..1 (default 0.8)
  private crowdVolumeListeners = new Set<(vol: number) => void>();

  // Multi-layered Seamless Ambient Ballpark Crowd Bed & Shared Noise Buffers
  private ambientDesired = false;
  private crowdBodyBuffer: AudioBuffer | null = null;
  private crowdAirBuffer: AudioBuffer | null = null;
  private crowdPinkBuffer: AudioBuffer | null = null;
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private activeAmbient: ActiveAmbientGraph | null = null;
  private lastOrganWalkUpAt = 0;

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('playground-mute', (e: Event) => {
        const customEvent = e as CustomEvent<{muted?: boolean}>;
        if (typeof customEvent.detail?.muted === 'boolean') {
          this.setMuted(customEvent.detail.muted);
        }
      });
    }
  }

  // --- Context lifecycle -----------------------------------------------------

  /**
   * Lazily create the AudioContext + independent SFX & Crowd buses routed
   * through a master mute node and soft-knee DynamicsCompressorNode so warm
   * stadium ambience, multi-second crowd roars/boos, and sharp bat cracks
   * stay punchy and 100% distortion/clipping-free.
   */
  private ensure(): AudioContext | null {
    if (this.ctx) return this.ctx;
    if (typeof window === 'undefined') return null;

    const Ctor =
      window.AudioContext ||
      (window as unknown as {webkitAudioContext?: typeof AudioContext})
        .webkitAudioContext;
    if (!Ctor) {
      console.warn('[audio] Web Audio API not supported');
      return null;
    }

    this.ctx = new Ctor();
    const now = Math.max(0, Number.isFinite(this.ctx.currentTime) ? this.ctx.currentTime : 0);

    this.sfxBus = this.ctx.createGain();
    this.sfxBus.gain.setValueAtTime(this.volume, now);

    this.crowdBus = this.ctx.createGain();
    this.crowdBus.gain.setValueAtTime(this.crowdVolume, now);

    this.muteGain = this.ctx.createGain();
    this.muteGain.gain.setValueAtTime(this.muted ? 0 : 1, now);

    this.sfxBus.connect(this.muteGain);
    this.crowdBus.connect(this.muteGain);

    if (typeof this.ctx.createDynamicsCompressor === 'function') {
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-14, now);
      comp.knee.setValueAtTime(18, now);
      comp.ratio.setValueAtTime(4, now);
      comp.attack.setValueAtTime(0.006, now);
      comp.release.setValueAtTime(0.16, now);
      this.muteGain.connect(comp);
      comp.connect(this.ctx.destination);
    } else {
      this.muteGain.connect(this.ctx.destination);
    }

    this.attachUnlock();
    return this.ctx;
  }

  /** Resume the context on the first user gesture (one-shot). */
  private attachUnlock() {
    if (typeof window === 'undefined') return;
    const unlock = () => {
      void this.ctx?.resume().then(() => {
        if (this.ambientDesired && !this.muted && !this.activeAmbient) {
          this.startBallparkAmbience();
        }
      }).catch(() => {});
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('touchstart', unlock);
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    window.addEventListener('touchstart', unlock);
  }

  /** Manually resume the context — call from a click handler if needed. */
  resume() {
    const ctx = this.ensure();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().then(() => {
        if (this.ambientDesired && !this.muted && !this.activeAmbient) {
          this.startBallparkAmbience();
        }
      }).catch(() => {});
    }
  }

  /** Prepare to play an SFX one-shot (bat crack, mitt pop, organ, UI). */
  private begin(): Beat | null {
    const ctx = this.ensure();
    const out = this.sfxBus;
    if (!ctx || !out || this.muted || this.volume <= 0.0005) return null;
    if (ctx.state === 'suspended') {
      void ctx.resume().then(() => {
        if (this.ambientDesired && !this.muted && !this.activeAmbient) {
          this.startBallparkAmbience();
        }
      }).catch(() => {});
    }
    return {ctx, out, now: Math.max(0, ctx.currentTime)};
  }

  /** Prepare to play a crowd reaction (cheer / boo) through the dedicated Crowd bus. */
  private beginCrowd(): Beat | null {
    const ctx = this.ensure();
    const out = this.crowdBus;
    if (!ctx || !out || this.muted || this.crowdVolume <= 0.0005) return null;
    if (ctx.state === 'suspended') {
      void ctx.resume().then(() => {
        if (this.ambientDesired && !this.muted && !this.activeAmbient) {
          this.startBallparkAmbience();
        }
      }).catch(() => {});
    }
    return {ctx, out, now: Math.max(0, ctx.currentTime)};
  }

  // --- Master & Bus Volume Controls ------------------------------------------

  /** Set SFX bus volume (0..1). Affects bat cracks, mitt pops, horn, organ & UI SFX. */
  setVolume(v: number) {
    if (!Number.isFinite(v)) return;
    this.volume = Math.max(0, Math.min(1, v));
    if (this.sfxBus && this.ctx && Number.isFinite(this.ctx.currentTime)) {
      const now = Math.max(0, this.ctx.currentTime);
      if (typeof this.sfxBus.gain.setTargetAtTime === 'function') {
        this.sfxBus.gain.setTargetAtTime(this.volume, now, 0.015);
      } else {
        this.sfxBus.gain.setValueAtTime(this.volume, now);
      }
    }
  }

  /** Get current SFX bus volume (0..1). */
  getVolume(): number {
    return this.volume;
  }

  /** Set independent Crowd / Ambient stadium bus volume (0..1, persisted in localStorage). */
  setCrowdVolume(v: number) {
    if (!Number.isFinite(v)) return;
    const clamped = Math.max(0, Math.min(1, v));
    this.crowdVolume = clamped;
    writePersistedCrowdVolume(clamped);
    if (this.crowdBus && this.ctx && Number.isFinite(this.ctx.currentTime)) {
      const now = Math.max(0, this.ctx.currentTime);
      if (typeof this.crowdBus.gain.setTargetAtTime === 'function') {
        this.crowdBus.gain.setTargetAtTime(clamped, now, 0.02);
      } else {
        this.crowdBus.gain.setValueAtTime(clamped, now);
      }
    }
    this.crowdVolumeListeners.forEach((cb) => {
      try {
        cb(clamped);
      } catch {
        // Ignore subscriber errors
      }
    });
  }

  /** Get current Crowd / Ambient stadium bus volume (0..1). */
  getCrowdVolume(): number {
    return this.crowdVolume;
  }

  /** Subscribe to Crowd / Ambient volume changes so multiple UI panels stay synchronized. */
  subscribeCrowdVolume(listener: (vol: number) => void): () => void {
    this.crowdVolumeListeners.add(listener);
    return () => {
      this.crowdVolumeListeners.delete(listener);
    };
  }

  /** Toggle global SFX + Crowd mute. Returns the new muted state. */
  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    writePersistedSfxMuted(muted);
    if (this.muteGain && this.ctx && Number.isFinite(this.ctx.currentTime)) {
      const now = Math.max(0, this.ctx.currentTime);
      if (typeof this.muteGain.gain.setTargetAtTime === 'function') {
        this.muteGain.gain.setTargetAtTime(muted ? 0 : 1, now, 0.012);
      } else {
        this.muteGain.gain.setValueAtTime(muted ? 0 : 1, now);
      }
    }
    if (muted) {
      activeCrowdVoices.forEach((voice) => {
        voice.softFadeOut(0.08);
      });
      this.teardownAmbienceNodes(true);
    } else if (this.ambientDesired) {
      this.startBallparkAmbience();
    }
  }

  getMuteState(): boolean {
    return this.muted;
  }

  // --- Pre-Generated Seamless Stereo Noise Buffers ---------------------------

  /**
   * Builds a stereo circularly crossfaded noise buffer (zero loop seam, constant RMS).
   * - 'body': warm pink + brown noise blend for rich stadium crowd murmur
   * - 'air': clean pink noise for open-air upper-deck shimmer
   * - 'pink': pure smooth stereo pink noise with zero cyclic clicks for seamless roaring crowd cheers
   */
  private buildSeamlessStereoNoiseBuffer(
    ctx: AudioContext,
    seconds: number,
    mode: 'body' | 'air' | 'pink',
  ): AudioBuffer {
    const sr = ctx.sampleRate;
    const len = Math.max(256, Math.floor(sr * seconds));
    const fadeLen = Math.min(Math.floor(sr * 0.45), Math.floor(len / 5));
    const totalGen = len + fadeLen;
    const buffer = ctx.createBuffer(2, len, sr);
    const halfPi = Math.PI * 0.5;

    for (let ch = 0; ch < 2; ch++) {
      const raw = new Float32Array(totalGen);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;
      let brown = 0;

      // Warm up filter states slightly so start of buffer is already settled
      for (let w = 0; w < 64; w++) {
        const wn = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + wn * 0.0555179;
        b1 = 0.99332 * b1 + wn * 0.0750759;
        b2 = 0.969 * b2 + wn * 0.153852;
        brown = (brown + 0.022 * wn) / 1.022;
      }

      for (let i = 0; i < totalGen; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.969 * b2 + white * 0.153852;
        b3 = 0.8665 * b3 + white * 0.3104856;
        b4 = 0.55 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.016898;
        const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.095;
        b6 = white * 0.115926;

        brown = (brown + 0.022 * white) / 1.022;

        let sample: number;
        if (mode === 'body') {
          sample = pink * 0.62 + brown * 1.65;
        } else if (mode === 'air') {
          sample = pink * 0.92 + white * 0.08;
        } else {
          sample = pink * 1.12;
        }
        raw[i] = Math.max(-1, Math.min(1, sample));
      }

      const dst = buffer.getChannelData(ch);
      for (let i = 0; i < fadeLen; i++) {
        const p = i / fadeLen;
        const fadeIn = Math.sin(p * halfPi);
        const fadeOut = Math.cos(p * halfPi);
        dst[i] = raw[i] * fadeIn + raw[len + i] * fadeOut;
      }
      dst.set(raw.subarray(fadeLen, len), fadeLen);
    }

    return buffer;
  }

  private getCrowdBuffers(ctx: AudioContext): {
    body: AudioBuffer;
    air: AudioBuffer;
    pink: AudioBuffer;
  } {
    if (
      !this.crowdBodyBuffer ||
      this.crowdBodyBuffer.sampleRate !== ctx.sampleRate
    ) {
      this.crowdBodyBuffer = this.buildSeamlessStereoNoiseBuffer(ctx, 7.0, 'body');
    }
    if (
      !this.crowdAirBuffer ||
      this.crowdAirBuffer.sampleRate !== ctx.sampleRate
    ) {
      this.crowdAirBuffer = this.buildSeamlessStereoNoiseBuffer(ctx, 7.2, 'air');
    }
    if (
      !this.crowdPinkBuffer ||
      this.crowdPinkBuffer.sampleRate !== ctx.sampleRate
    ) {
      this.crowdPinkBuffer = this.buildSeamlessStereoNoiseBuffer(
        ctx,
        7.5,
        'pink',
      );
    }
    return {
      body: this.crowdBodyBuffer,
      air: this.crowdAirBuffer,
      pink: this.crowdPinkBuffer,
    };
  }

  private getWhiteNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (
      !this.whiteNoiseBuffer ||
      this.whiteNoiseBuffer.sampleRate !== ctx.sampleRate
    ) {
      const len = Math.max(256, Math.floor(ctx.sampleRate * 0.6));
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.whiteNoiseBuffer = buffer;
    }
    return this.whiteNoiseBuffer;
  }

  // --- Multi-Layered Living Ambient Ballpark Stadium Bed ---------------------

  private teardownAmbienceNodes(immediate = false) {
    const ctx = this.ctx;
    const amb = this.activeAmbient;
    this.activeAmbient = null;
    if (!ctx || !amb) return;

    const now = Math.max(0, ctx.currentTime);
    const fadeSec = immediate ? 0.025 : 0.42;
    try {
      amb.ambMaster.gain.cancelScheduledValues(now);
      amb.ambMaster.gain.setValueAtTime(
        Math.max(0.0001, amb.ambMaster.gain.value),
        now,
      );
      amb.ambMaster.gain.exponentialRampToValueAtTime(0.0001, now + fadeSec);
      const stopAt = now + fadeSec + 0.04;
      amb.bodySrc.stop(stopAt);
      amb.airSrc.stop(stopAt);
      amb.lfo1.stop(stopAt);
      amb.lfo2.stop(stopAt);

      window.setTimeout(() => {
        try {
          amb.bodySrc.disconnect();
          amb.airSrc.disconnect();
          amb.bodyBp.disconnect();
          amb.bodyLp.disconnect();
          amb.bodyGain.disconnect();
          amb.airBp.disconnect();
          amb.airGain.disconnect();
          amb.modGain.disconnect();
          amb.ambMaster.disconnect();
          amb.lfo1.disconnect();
          amb.lfo1AmpGain.disconnect();
          amb.lfo1FilterGain.disconnect();
          amb.lfo2.disconnect();
          amb.lfo2AmpGain.disconnect();
          amb.lfo2FilterGain.disconnect();
        } catch {
          // Ignore already disconnected nodes
        }
      }, Math.ceil((fadeSec + 0.1) * 1000));
    } catch {
      // Ignore stop errors if context closed
    }
  }

  /**
   * Start rich, warm multi-layered ambient ballpark crowd murmur during Game Day:
   *  - Warm Low-Mid Crowd Body (250-1200 Hz pink+brown stereo bed)
   *  - Distant Upper-Deck Stadium Air (900-1800 Hz subtle stereo shimmer)
   *  - Dual slow non-harmonic LFO breathing (~0.11 Hz & ~0.23 Hz, ±14% depth + subtle filter drift)
   */
  startBallparkAmbience() {
    this.ambientDesired = true;
    if (this.muted) return;
    const ctx = this.ensure();
    const out = this.crowdBus;
    if (!ctx || !out) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().then(() => {
        if (this.ambientDesired && !this.muted && !this.activeAmbient) {
          this.startBallparkAmbience();
        }
      }).catch(() => {});
      return;
    }
    if (this.activeAmbient) return;

    const now = Math.max(0, ctx.currentTime);
    const buffers = this.getCrowdBuffers(ctx);

    // Layer 1: Warm Low-Mid Crowd Body (250 Hz - 1,200 Hz)
    const bodySrc = ctx.createBufferSource();
    bodySrc.buffer = buffers.body;
    bodySrc.loop = true;

    const bodyBp = ctx.createBiquadFilter();
    bodyBp.type = 'bandpass';
    bodyBp.frequency.setValueAtTime(560, now);
    bodyBp.Q.setValueAtTime(0.62, now);

    const bodyLp = ctx.createBiquadFilter();
    bodyLp.type = 'lowpass';
    bodyLp.frequency.setValueAtTime(1220, now);
    bodyLp.Q.setValueAtTime(0.65, now);

    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.24, now);

    // Layer 2: Subtle Distant Stadium Air / Upper-Deck Shimmer (900 Hz - 1,800 Hz)
    const airSrc = ctx.createBufferSource();
    airSrc.buffer = buffers.air;
    airSrc.loop = true;

    const airBp = ctx.createBiquadFilter();
    airBp.type = 'bandpass';
    airBp.frequency.setValueAtTime(1320, now);
    airBp.Q.setValueAtTime(1.05, now);

    const airGain = ctx.createGain();
    airGain.gain.setValueAtTime(0.068, now);

    // Slow Organic Crowd Breathing (Dual Non-Harmonic LFOs: 0.11 Hz & 0.23 Hz, ±14% depth)
    const modGain = ctx.createGain();
    modGain.gain.setValueAtTime(1.0, now);

    const lfo1 = ctx.createOscillator();
    lfo1.type = 'sine';
    lfo1.frequency.setValueAtTime(0.11, now);
    const lfo1AmpGain = ctx.createGain();
    lfo1AmpGain.gain.setValueAtTime(0.085, now);
    const lfo1FilterGain = ctx.createGain();
    lfo1FilterGain.gain.setValueAtTime(75, now);
    lfo1.connect(lfo1AmpGain);
    lfo1AmpGain.connect(modGain.gain);
    lfo1.connect(lfo1FilterGain);
    lfo1FilterGain.connect(bodyBp.frequency);

    const lfo2 = ctx.createOscillator();
    lfo2.type = 'sine';
    lfo2.frequency.setValueAtTime(0.23, now);
    const lfo2AmpGain = ctx.createGain();
    lfo2AmpGain.gain.setValueAtTime(0.055, now);
    const lfo2FilterGain = ctx.createGain();
    lfo2FilterGain.gain.setValueAtTime(90, now);
    lfo2.connect(lfo2AmpGain);
    lfo2AmpGain.connect(modGain.gain);
    lfo2.connect(lfo2FilterGain);
    lfo2FilterGain.connect(airBp.frequency);

    // Master ambient fade envelope
    const ambMaster = ctx.createGain();
    ambMaster.gain.setValueAtTime(0.0001, now);
    ambMaster.gain.exponentialRampToValueAtTime(1.0, now + 0.78);

    bodySrc.connect(bodyBp);
    bodyBp.connect(bodyLp);
    bodyLp.connect(bodyGain);
    bodyGain.connect(modGain);

    airSrc.connect(airBp);
    airBp.connect(airGain);
    airGain.connect(modGain);

    modGain.connect(ambMaster);
    ambMaster.connect(out);

    bodySrc.start(now, Math.random() * 2.5);
    airSrc.start(now, Math.random() * 2.5);
    lfo1.start(now);
    lfo2.start(now);

    this.activeAmbient = {
      bodySrc,
      airSrc,
      bodyBp,
      bodyLp,
      bodyGain,
      airBp,
      airGain,
      modGain,
      ambMaster,
      lfo1,
      lfo1AmpGain,
      lfo1FilterGain,
      lfo2,
      lfo2AmpGain,
      lfo2FilterGain,
    };
  }

  /**
   * Fade out & stop the continuous ambient ballpark crowd murmur cleanly.
   * Intentionally leaves active crowd cheer/boo tails untouched so celebrations
   * finish their full natural 1.5-2.0s fade-out without abrupt cutoffs.
   */
  stopBallparkAmbience() {
    this.ambientDesired = false;
    this.teardownAmbienceNodes(false);
  }

  /**
   * Caps simultaneous voices of a given crowd kind by smoothly crossfading out
   * only the oldest excess voice over 0.60s — never abruptly cutting off active cheers.
   */
  private capCrowdVoices(kind: 'cheer' | 'boo', maxVoices: number): void {
    const activeOfKind = Array.from(activeCrowdVoices).filter(
      (v) => v.kind === kind && !v.isFadingOut,
    );
    if (activeOfKind.length < maxVoices) return;
    activeOfKind.sort((a, b) => a.startedAtMs - b.startedAtMs);
    const excessCount = activeOfKind.length - maxVoices + 1;
    for (let i = 0; i < excessCount; i++) {
      activeOfKind[i]?.softFadeOut(0.6);
    }
  }

  // --- Synthesis helpers -----------------------------------------------------

  /** Schedule one enveloped oscillator. */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  private blip(
    b: Beat,
    at: number,
    o: {
      freq: number;
      freqTo?: number;
      dur: number;
      type?: OscillatorType;
      gain?: number;
      glide?: 'exp' | 'lin';
    },
  ) {
    if (
      !Number.isFinite(at) ||
      !Number.isFinite(o.freq) ||
      !Number.isFinite(o.dur) ||
      o.dur <= 0
    ) {
      return;
    }
    const {ctx, out} = b;
    const startAt = Math.max(0, at);
    const dur = o.dur;
    const isLinear = (o.glide ?? 'exp') === 'lin';
    const startFreq = isLinear ? o.freq : Math.max(1, o.freq);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();

    osc.type = o.type ?? 'square';
    osc.frequency.setValueAtTime(startFreq, startAt);
    if (o.freqTo !== undefined && Number.isFinite(o.freqTo)) {
      if (isLinear) {
        osc.frequency.linearRampToValueAtTime(o.freqTo, startAt + dur);
      } else {
        // Exponential ramps cannot target <= 0.
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(1, o.freqTo),
          startAt + dur,
        );
      }
    }

    const peak =
      o.gain !== undefined && Number.isFinite(o.gain)
        ? Math.max(0.0001, o.gain)
        : 0.15;
    g.gain.setValueAtTime(peak, startAt);
    g.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);

    osc.connect(g);
    g.connect(out);
    osc.start(startAt);
    osc.stop(startAt + dur + 0.02);
  }

  /** Schedule a filtered white-noise burst (impacts, explosions). */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  private noiseBurst(
    b: Beat,
    at: number,
    o: {
      dur: number;
      gain?: number;
      from?: number;
      to?: number;
      filterType?: BiquadFilterType;
      q?: number;
      attack?: number;
    },
  ) {
    if (!Number.isFinite(at) || !Number.isFinite(o.dur) || o.dur <= 0) {
      return;
    }
    const {ctx, out} = b;
    const startAt = Math.max(0, at);
    const dur = o.dur;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const fromFreq =
      o.from !== undefined && Number.isFinite(o.from)
        ? Math.max(1, o.from)
        : 1000;
    const toFreq =
      o.to !== undefined && Number.isFinite(o.to) ? Math.max(1, o.to) : 80;
    const filter = ctx.createBiquadFilter();
    filter.type = o.filterType ?? 'lowpass';
    filter.Q.setValueAtTime(o.q ?? 1.0, startAt);
    filter.frequency.setValueAtTime(fromFreq, startAt);
    filter.frequency.exponentialRampToValueAtTime(toFreq, startAt + dur);

    const peak =
      o.gain !== undefined && Number.isFinite(o.gain)
        ? Math.max(0.0001, o.gain)
        : 0.18;
    const g = ctx.createGain();
    const attack = o.attack ? Math.min(dur * 0.45, o.attack) : 0;
    if (attack > 0) {
      g.gain.setValueAtTime(0.0001, startAt);
      g.gain.exponentialRampToValueAtTime(peak, startAt + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);
    } else {
      g.gain.setValueAtTime(peak, startAt);
      g.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);
    }

    src.connect(filter);
    filter.connect(g);
    g.connect(out);
    src.start(startAt);
    src.stop(startAt + dur + 0.02);
  }

  /** Warm Hammond/ballpark stadium organ voice (additive drawbars + rotary tremolo). */
  private playOrganNote(
    b: Beat,
    at: number,
    freq: number,
    dur: number,
    gain = 0.08,
  ) {
    if (!Number.isFinite(freq) || freq <= 0 || dur <= 0) return;
    const {ctx, out} = b;
    const startAt = Math.max(0, at);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2450, startAt);

    // Rotary speaker gentle tremolo
    const trem = ctx.createGain();
    trem.gain.setValueAtTime(1, startAt);
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(5.8, startAt);
    lfoGain.gain.setValueAtTime(0.09, startAt);
    lfo.connect(lfoGain);
    lfoGain.connect(trem.gain);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startAt);
    env.gain.linearRampToValueAtTime(gain, startAt + 0.016);
    env.gain.setValueAtTime(gain * 0.88, startAt + Math.max(0.02, dur - 0.04));
    env.gain.exponentialRampToValueAtTime(0.0001, startAt + dur + 0.03);

    // Additive drawbar harmonics: 8' (1x), 4' (2x), 2-2/3' (3x), 2' (4x)
    const harmonics: Array<{mult: number; amp: number; type: OscillatorType}> = [
      {mult: 1, amp: 0.52, type: 'triangle'},
      {mult: 2, amp: 0.26, type: 'sine'},
      {mult: 3, amp: 0.14, type: 'sine'},
      {mult: 4, amp: 0.08, type: 'sine'},
    ];

    harmonics.forEach((h) => {
      const osc = ctx.createOscillator();
      const hg = ctx.createGain();
      osc.type = h.type;
      osc.frequency.setValueAtTime(freq * h.mult, startAt);
      hg.gain.setValueAtTime(h.amp, startAt);
      osc.connect(hg);
      hg.connect(lp);
      osc.start(startAt);
      osc.stop(startAt + dur + 0.05);
    });

    lp.connect(trem);
    trem.connect(env);
    env.connect(out);
    lfo.start(startAt);
    lfo.stop(startAt + dur + 0.05);
  }

  /** Small random multiplier so rapid-fire sounds don't feel robotic. */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  private vary(amount = 0.05): number {
    return 1 + (Math.random() * 2 - 1) * amount;
  }

  // --- Synthesized Baseball Game Day SFX -------------------------------------

  /** Catcher's mitt pop on pitches, balls, strikes & strikeouts. */
  playMittPop(delaySec = 0) {
    const b = this.begin();
    if (!b) return;
    const v = this.vary(0.06);
    const t = b.now + Math.max(0, delaySec);
    // Punchy leather low-mid body thump (120 -> 58 Hz fast pitch drop)
    this.blip(b, t, {
      type: 'triangle',
      freq: 124 * v,
      freqTo: 56 * v,
      dur: 0.07,
      gain: 0.26,
    });
    this.blip(b, t, {
      type: 'sine',
      freq: 92 * v,
      freqTo: 48 * v,
      dur: 0.055,
      gain: 0.18,
    });
    // Crisp bandpass-filtered leather snap (1.1-2.4 kHz, ~55ms decay)
    this.noiseBurst(b, t, {
      dur: 0.058,
      gain: 0.22,
      from: 2100 * v,
      to: 1200 * v,
      filterType: 'bandpass',
      q: 1.5,
    });
  }

  /**
   * Rich 3-Layer Wooden Bat Impact scaled dynamically by hit quality:
   *  1. Transient Snap (0-15 ms): high-passed/bandpassed white noise (2,500-5,000 Hz)
   *     with instant <1 ms attack and tight 12-15 ms decay for sharp leather-on-ash click.
   *  2. Ash/Maple Wood Resonance (0-5 ms onset ringing 45-95 ms): two tight woody voices
   *     around 1,150 Hz and 1,850 Hz (±3% natural per-hit variation) combining high-Q
   *     resonant bandpass impulse noise + subtle woody triangle-wave pings.
   *  3. Low-End Thump (0-70 ms): punchy sine+triangle pitch sweep from 240 Hz -> 95 Hz
   *     for heavy, authoritative barrel impact.
   */
  playBatCrack(quality: BatCrackQuality | number = 'solid') {
    const b = this.begin();
    if (!b) return;

    // Normalize string aliases or numeric intensity (0..1) into 4 calibrated hit-quality tiers
    let tier: 'weak' | 'solid' | 'extra_base' | 'home_run';
    if (typeof quality === 'number') {
      if (quality >= 0.85) tier = 'home_run';
      else if (quality >= 0.6) tier = 'extra_base';
      else if (quality >= 0.35) tier = 'solid';
      else tier = 'weak';
    } else if (quality === 'home_run' || quality === 'homer') {
      tier = 'home_run';
    } else if (quality === 'extra_base' || quality === 'extra') {
      tier = 'extra_base';
    } else if (quality === 'weak') {
      tier = 'weak';
    } else {
      tier = 'solid';
    }

    const spec =
      tier === 'home_run'
        ? {
            toneLpHz: 8200,
            snapDur: 0.015,
            snapLowHz: 2500,
            snapHighHz: 5100,
            snapGain: 0.56,
            woodPitchScale: 1.02,
            woodDur: 0.095,
            woodQ1: 8.6,
            woodQ2: 9.4,
            woodNoiseGain1: 0.48,
            woodNoiseGain2: 0.38,
            woodToneGain1: 0.22,
            woodToneGain2: 0.16,
            thumpStartHz: 245,
            thumpEndHz: 92,
            thumpDur: 0.07,
            thumpSineGain: 0.46,
            thumpTriGain: 0.19,
          }
        : tier === 'extra_base'
          ? {
              toneLpHz: 6800,
              snapDur: 0.014,
              snapLowHz: 2500,
              snapHighHz: 5000,
              snapGain: 0.46,
              woodPitchScale: 1.01,
              woodDur: 0.078,
              woodQ1: 8.0,
              woodQ2: 8.8,
              woodNoiseGain1: 0.38,
              woodNoiseGain2: 0.3,
              woodToneGain1: 0.17,
              woodToneGain2: 0.12,
              thumpStartHz: 242,
              thumpEndHz: 94,
              thumpDur: 0.065,
              thumpSineGain: 0.36,
              thumpTriGain: 0.14,
            }
          : tier === 'solid'
            ? {
                toneLpHz: 5800,
                snapDur: 0.013,
                snapLowHz: 2500,
                snapHighHz: 4800,
                snapGain: 0.36,
                woodPitchScale: 1.0,
                woodDur: 0.068,
                woodQ1: 7.4,
                woodQ2: 8.2,
                woodNoiseGain1: 0.3,
                woodNoiseGain2: 0.22,
                woodToneGain1: 0.13,
                woodToneGain2: 0.09,
                thumpStartHz: 240,
                thumpEndHz: 95,
                thumpDur: 0.06,
                thumpSineGain: 0.27,
                thumpTriGain: 0.1,
              }
            : {
                // 'weak' — jammed / off-the-end-of-the-bat wooden thud
                toneLpHz: 2350,
                snapDur: 0.011,
                snapLowHz: 2300,
                snapHighHz: 3400,
                snapGain: 0.14,
                woodPitchScale: 0.94,
                woodDur: 0.046,
                woodQ1: 5.4,
                woodQ2: 6.0,
                woodNoiseGain1: 0.15,
                woodNoiseGain2: 0.085,
                woodToneGain1: 0.06,
                woodToneGain2: 0.035,
                thumpStartHz: 215,
                thumpEndHz: 90,
                thumpDur: 0.046,
                thumpSineGain: 0.15,
                thumpTriGain: 0.05,
              };

    const {ctx, out} = b;
    const t = b.now;
    const v1 = this.vary(0.03);
    const v2 = this.vary(0.03);
    const vt = this.vary(0.03);
    const whiteBuf = this.getWhiteNoiseBuffer(ctx);

    const nodesToDisconnect: AudioNode[] = [];

    // Per-hit master stage with subtle tonal tilt routed into SFX bus
    const hitMaster = ctx.createGain();
    hitMaster.gain.setValueAtTime(1.0, t);
    const toneTilt = ctx.createBiquadFilter();
    toneTilt.type = 'lowpass';
    toneTilt.Q.setValueAtTime(0.7, t);
    toneTilt.frequency.setValueAtTime(spec.toneLpHz, t);
    hitMaster.connect(toneTilt);
    toneTilt.connect(out);
    nodesToDisconnect.push(hitMaster, toneTilt);

    // --- LAYER 1: Transient Snap (0-15 ms, 2,500-5,000 Hz white noise) ---
    const snapSrc = ctx.createBufferSource();
    snapSrc.buffer = whiteBuf;
    const snapHp = ctx.createBiquadFilter();
    snapHp.type = 'highpass';
    snapHp.Q.setValueAtTime(0.85, t);
    snapHp.frequency.setValueAtTime(Math.max(100, spec.snapLowHz * vt), t);
    const snapLp = ctx.createBiquadFilter();
    snapLp.type = 'lowpass';
    snapLp.Q.setValueAtTime(0.9, t);
    snapLp.frequency.setValueAtTime(Math.max(500, spec.snapHighHz * vt), t);
    const snapEnv = ctx.createGain();
    snapEnv.gain.setValueAtTime(0.0001, t);
    snapEnv.gain.linearRampToValueAtTime(spec.snapGain, t + 0.0006);
    snapEnv.gain.exponentialRampToValueAtTime(0.0001, t + spec.snapDur);

    snapSrc.connect(snapHp);
    snapHp.connect(snapLp);
    snapLp.connect(snapEnv);
    snapEnv.connect(hitMaster);
    snapSrc.start(t, Math.random() * 0.18);
    snapSrc.stop(t + spec.snapDur + 0.015);
    nodesToDisconnect.push(snapSrc, snapHp, snapLp, snapEnv);

    // --- LAYER 2: Ash/Maple Wood Resonance (~1,150 Hz & ~1,850 Hz, ±3% variation) ---
    const woodF1 = 1150 * spec.woodPitchScale * v1;
    const woodF2 = 1850 * spec.woodPitchScale * v2;

    const woodNoiseSrc = ctx.createBufferSource();
    woodNoiseSrc.buffer = whiteBuf;

    const woodBp1 = ctx.createBiquadFilter();
    woodBp1.type = 'bandpass';
    woodBp1.Q.setValueAtTime(spec.woodQ1, t);
    woodBp1.frequency.setValueAtTime(woodF1, t);
    const woodNoiseEnv1 = ctx.createGain();
    woodNoiseEnv1.gain.setValueAtTime(0.0001, t);
    woodNoiseEnv1.gain.linearRampToValueAtTime(spec.woodNoiseGain1, t + 0.0014);
    woodNoiseEnv1.gain.exponentialRampToValueAtTime(0.0001, t + spec.woodDur);

    const woodBp2 = ctx.createBiquadFilter();
    woodBp2.type = 'bandpass';
    woodBp2.Q.setValueAtTime(spec.woodQ2, t);
    woodBp2.frequency.setValueAtTime(woodF2, t);
    const woodNoiseEnv2 = ctx.createGain();
    woodNoiseEnv2.gain.setValueAtTime(0.0001, t);
    woodNoiseEnv2.gain.linearRampToValueAtTime(spec.woodNoiseGain2, t + 0.0012);
    woodNoiseEnv2.gain.exponentialRampToValueAtTime(
      0.0001,
      t + spec.woodDur * 0.86,
    );

    woodNoiseSrc.connect(woodBp1);
    woodBp1.connect(woodNoiseEnv1);
    woodNoiseEnv1.connect(hitMaster);

    woodNoiseSrc.connect(woodBp2);
    woodBp2.connect(woodNoiseEnv2);
    woodNoiseEnv2.connect(hitMaster);

    woodNoiseSrc.start(t, 0.22 + Math.random() * 0.18);
    woodNoiseSrc.stop(t + spec.woodDur + 0.02);
    nodesToDisconnect.push(
      woodNoiseSrc,
      woodBp1,
      woodNoiseEnv1,
      woodBp2,
      woodNoiseEnv2,
    );

    // Subtle woody triangle-wave barrel resonance pings at 1,150 Hz & 1,850 Hz
    const woodOsc1 = ctx.createOscillator();
    woodOsc1.type = 'triangle';
    woodOsc1.frequency.setValueAtTime(woodF1, t + 0.001);
    woodOsc1.frequency.exponentialRampToValueAtTime(
      Math.max(100, woodF1 * 0.94),
      t + spec.woodDur,
    );
    const woodOscEnv1 = ctx.createGain();
    woodOscEnv1.gain.setValueAtTime(0.0001, t + 0.001);
    woodOscEnv1.gain.linearRampToValueAtTime(spec.woodToneGain1, t + 0.003);
    woodOscEnv1.gain.exponentialRampToValueAtTime(0.0001, t + spec.woodDur);
    woodOsc1.connect(woodOscEnv1);
    woodOscEnv1.connect(hitMaster);
    woodOsc1.start(t + 0.001);
    woodOsc1.stop(t + spec.woodDur + 0.015);

    const woodOsc2 = ctx.createOscillator();
    woodOsc2.type = 'triangle';
    const woodDur2 = spec.woodDur * 0.82;
    woodOsc2.frequency.setValueAtTime(woodF2, t + 0.001);
    woodOsc2.frequency.exponentialRampToValueAtTime(
      Math.max(100, woodF2 * 0.94),
      t + woodDur2,
    );
    const woodOscEnv2 = ctx.createGain();
    woodOscEnv2.gain.setValueAtTime(0.0001, t + 0.001);
    woodOscEnv2.gain.linearRampToValueAtTime(spec.woodToneGain2, t + 0.0025);
    woodOscEnv2.gain.exponentialRampToValueAtTime(0.0001, t + woodDur2);
    woodOsc2.connect(woodOscEnv2);
    woodOscEnv2.connect(hitMaster);
    woodOsc2.start(t + 0.001);
    woodOsc2.stop(t + woodDur2 + 0.015);
    nodesToDisconnect.push(woodOsc1, woodOscEnv1, woodOsc2, woodOscEnv2);

    // --- LAYER 3: Low-End Thump (0-70 ms, rapid 240 Hz -> 95 Hz body sweep) ---
    const thumpStart = Math.max(40, spec.thumpStartHz * vt);
    const thumpEnd = Math.max(30, spec.thumpEndHz * vt);

    const thumpSine = ctx.createOscillator();
    thumpSine.type = 'sine';
    thumpSine.frequency.setValueAtTime(thumpStart, t);
    thumpSine.frequency.exponentialRampToValueAtTime(thumpEnd, t + spec.thumpDur);
    const thumpSineEnv = ctx.createGain();
    thumpSineEnv.gain.setValueAtTime(0.0001, t);
    thumpSineEnv.gain.linearRampToValueAtTime(spec.thumpSineGain, t + 0.001);
    thumpSineEnv.gain.exponentialRampToValueAtTime(0.0001, t + spec.thumpDur);
    thumpSine.connect(thumpSineEnv);
    thumpSineEnv.connect(hitMaster);
    thumpSine.start(t);
    thumpSine.stop(t + spec.thumpDur + 0.015);

    const thumpTri = ctx.createOscillator();
    thumpTri.type = 'triangle';
    const thumpTriDur = spec.thumpDur * 0.85;
    thumpTri.frequency.setValueAtTime(thumpStart, t);
    thumpTri.frequency.exponentialRampToValueAtTime(thumpEnd, t + thumpTriDur);
    const thumpTriEnv = ctx.createGain();
    thumpTriEnv.gain.setValueAtTime(0.0001, t);
    thumpTriEnv.gain.linearRampToValueAtTime(spec.thumpTriGain, t + 0.001);
    thumpTriEnv.gain.exponentialRampToValueAtTime(0.0001, t + thumpTriDur);
    thumpTri.connect(thumpTriEnv);
    thumpTriEnv.connect(hitMaster);
    thumpTri.start(t);
    thumpTri.stop(t + thumpTriDur + 0.015);
    nodesToDisconnect.push(thumpSine, thumpSineEnv, thumpTri, thumpTriEnv);

    window.setTimeout(() => {
      nodesToDisconnect.forEach((n) => {
        try {
          n.disconnect();
        } catch {
          // Ignore already disconnected
        }
      });
    }, 220);
  }

  /**
   * Smooth, Seamless Stadium Crowd Cheer (3.3s - 4.8s, ZERO LFOs / tremolo / clap bursts):
   *  - Sourced from looped, circularly crossfaded stereo pink noise routed in parallel through
   *    4 overlapping bandpass filters (500 Hz, 900 Hz, 1,450 Hz, 2,100 Hz; gentle Q 1.4-1.6).
   *  - Clean ADSR envelope: ~0.30s smooth fade-in swell, 1.5s-2.5s steady sustain, and a
   *    gradual 1.5s-2.0s exponential fade-out down to 0.0001 -> 0 with explicit release anchor.
   *  - High-frequency roll-off: 1,450 Hz and 2,100 Hz branch gains roll down ahead of the
   *    warm 500 Hz / 900 Hz body during the release tail so the roar cools naturally into
   *    the ambient stadium murmur.
   *  - Guaranteed delayed stop(endTime + 0.05) strictly after gain reaches 0, module-level
   *    voice retention against GC, and node disconnect strictly inside sourceNode.onended.
   */
  playCrowdCheer(intensity: CrowdCheerIntensity = 'medium', delaySec = 0) {
    const b = this.beginCrowd();
    if (!b) return;

    // Normalize tier aliases into 4 calibrated stadium tiers
    const tier: 'light' | 'medium' | 'big' | 'massive' =
      intensity === 'massive'
        ? 'massive'
        : intensity === 'big' || intensity === 'loud' || intensity === 'homer'
          ? 'big'
          : intensity === 'light'
            ? 'light'
            : 'medium';

    const spec =
      tier === 'massive'
        ? {
            attack: 0.3,
            sustain: 2.5,
            release: 2.0,
            gain: 0.5,
            swellNudge: 1.16,
            band4Gain: 0.46,
          }
        : tier === 'big'
          ? {
              attack: 0.3,
              sustain: 2.25,
              release: 1.9,
              gain: 0.43,
              swellNudge: 1.14,
              band4Gain: 0.42,
            }
          : tier === 'medium'
            ? {
                attack: 0.3,
                sustain: 1.9,
                release: 1.75,
                gain: 0.35,
                swellNudge: 1.12,
                band4Gain: 0.37,
              }
            : {
                attack: 0.3,
                sustain: 1.5,
                release: 1.5,
                gain: 0.26,
                swellNudge: 1.1,
                band4Gain: 0.32,
              };

    // Never abruptly stop existing cheers; only smooth-crossfade oldest excess if > 3 overlap
    this.capCrowdVoices('cheer', MAX_CONCURRENT_CHEER_VOICES);

    const {ctx, out} = b;
    const t = b.now + Math.max(0, delaySec);
    const buffers = this.getCrowdBuffers(ctx);
    const attackEnd = t + spec.attack;
    const swellPeakAt = attackEnd + 0.25;
    const releaseStart = attackEnd + spec.sustain;
    const endTime = releaseStart + spec.release;
    const zeroTime = endTime + 0.03;
    const stopAt = endTime + 0.05;
    const peakGain = spec.gain;

    // Shared output stage for this voice (enables smooth 0.60s crossfade only if polyphony capped)
    const clipOut = ctx.createGain();
    clipOut.gain.setValueAtTime(1.0, t);
    clipOut.connect(out);

    // Smooth ADSR envelope: ~0.30s swell, 1.5-2.5s steady sustain, 1.5-2.0s gradual release to 0
    const masterEnv = ctx.createGain();
    masterEnv.gain.setValueAtTime(0.0001, t);
    masterEnv.gain.linearRampToValueAtTime(peakGain, attackEnd);
    masterEnv.gain.setValueAtTime(peakGain, releaseStart);
    masterEnv.gain.exponentialRampToValueAtTime(0.0001, endTime);
    masterEnv.gain.linearRampToValueAtTime(0, zeroTime);
    masterEnv.connect(clipOut);

    // Continuous zero-click looped stereo pink noise source (can never run out of samples)
    const pinkSrc = ctx.createBufferSource();
    pinkSrc.buffer = buffers.pink;
    pinkSrc.loop = true;

    const nodesToDisconnect: AudioNode[] = [clipOut, masterEnv, pinkSrc];

    // 4 overlapping bandpass filters (ZERO LFOs, ZERO tremolo); upper bands cool first on release
    const bands: Array<{
      freq: number;
      q: number;
      gain: number;
      earlyRollOffSec: number;
    }> = [
      {freq: 500, q: 1.4, gain: 0.64, earlyRollOffSec: 0}, // Band 1: warm chesty stadium body
      {freq: 900, q: 1.55, gain: 0.8, earlyRollOffSec: 0}, // Band 2: core crowd vocal fullness
      {freq: 1450, q: 1.6, gain: 0.66, earlyRollOffSec: 0.34}, // Band 3: bright upper-mid roar (cools ~0.34s early)
      {freq: 2100, q: 1.4, gain: spec.band4Gain, earlyRollOffSec: 0.44}, // Band 4: open stadium air (cools ~0.44s early)
    ];

    bands.forEach((band) => {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.setValueAtTime(band.q, t);
      bp.frequency.setValueAtTime(band.freq, t);
      // Single ultra-slow subtle +10-16% upward nudge on attack swell, then gentle relaxation on tail
      bp.frequency.exponentialRampToValueAtTime(
        band.freq * spec.swellNudge,
        swellPeakAt,
      );
      bp.frequency.setValueAtTime(band.freq * spec.swellNudge, releaseStart);
      bp.frequency.exponentialRampToValueAtTime(
        band.earlyRollOffSec > 0 ? band.freq * 0.92 : band.freq,
        endTime,
      );

      const bg = ctx.createGain();
      bg.gain.setValueAtTime(band.gain, t);
      if (band.earlyRollOffSec > 0) {
        const hiEnd = Math.max(
          releaseStart + 0.4,
          endTime - band.earlyRollOffSec,
        );
        bg.gain.setValueAtTime(band.gain, releaseStart);
        bg.gain.exponentialRampToValueAtTime(0.0001, hiEnd);
        bg.gain.linearRampToValueAtTime(0, hiEnd + 0.03);
      }

      pinkSrc.connect(bp);
      bp.connect(bg);
      bg.connect(masterEnv);
      nodesToDisconnect.push(bp, bg);
    });

    const pinkOffset =
      buffers.pink.duration > 0.5
        ? Math.random() * (buffers.pink.duration - 0.25)
        : 0;
    pinkSrc.start(t, pinkOffset);
    pinkSrc.stop(stopAt);

    let cleanedUp = false;
    const cleanupVoice = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      activeCrowdVoices.delete(voice);
      pinkSrc.onended = null;
      nodesToDisconnect.forEach((n) => {
        try {
          n.disconnect();
        } catch {
          // Ignore already disconnected
        }
      });
    };

    const voice: ActiveCrowdVoice = {
      kind: 'cheer',
      startedAtMs: Date.now() + Math.round(Math.max(0, delaySec) * 1000),
      isFadingOut: false,
      softFadeOut: (fadeSec: number) => {
        if (cleanedUp || voice.isFadingOut) return;
        voice.isFadingOut = true;
        try {
          const nowFade = Math.max(t, ctx.currentTime);
          const dur = Math.max(0.06, fadeSec);
          const fadeEnd = nowFade + dur;
          const gainParam = clipOut.gain as AudioParam & {
            cancelAndHoldAtTime?: (cancelTime: number) => AudioParam;
          };
          if (typeof gainParam.cancelAndHoldAtTime === 'function') {
            gainParam.cancelAndHoldAtTime(nowFade);
          } else {
            clipOut.gain.cancelScheduledValues(nowFade);
            clipOut.gain.setValueAtTime(
              Math.max(0.0001, clipOut.gain.value),
              nowFade,
            );
          }
          clipOut.gain.exponentialRampToValueAtTime(0.0001, fadeEnd);
          clipOut.gain.linearRampToValueAtTime(0, fadeEnd + 0.03);
        } catch {
          // Ignore scheduling errors if context closed
        }
      },
    };

    activeCrowdVoices.add(voice);
    pinkSrc.onended = cleanupVoice;
  }

  /** Deep resonant brassy stadium foghorn / home-run air-horn chord (~1.5s). */
  playHomeRunHorn(delaySec = 0.14) {
    const b = this.begin();
    if (!b) return;
    const {ctx, out} = b;
    const t = b.now + Math.max(0, delaySec);
    const dur = 1.55;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(1.6, t);
    filter.frequency.setValueAtTime(640, t);
    filter.frequency.exponentialRampToValueAtTime(1320, t + 0.22);
    filter.frequency.exponentialRampToValueAtTime(760, t + dur);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.18, t + 0.09);
    env.gain.setValueAtTime(0.165, t + dur - 0.38);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    // Subtle brass vibrato LFO
    const vib = ctx.createOscillator();
    const vibGain = ctx.createGain();
    vib.type = 'sine';
    vib.frequency.setValueAtTime(5.1, t);
    vibGain.gain.setValueAtTime(1.6, t);
    vib.connect(vibGain);

    // Detuned low brass fifths chord: Bb2 (116.54), F3 (174.61), Bb3 (233.08)
    const voices: Array<{freq: number; type: OscillatorType; amp: number}> = [
      {freq: 116.54, type: 'sawtooth', amp: 0.34},
      {freq: 117.3, type: 'triangle', amp: 0.26},
      {freq: 174.61, type: 'sawtooth', amp: 0.24},
      {freq: 175.4, type: 'triangle', amp: 0.18},
      {freq: 233.08, type: 'sawtooth', amp: 0.18},
    ];

    voices.forEach((vo) => {
      const osc = ctx.createOscillator();
      const vg = ctx.createGain();
      osc.type = vo.type;
      osc.frequency.setValueAtTime(vo.freq, t);
      vibGain.connect(osc.frequency);
      vg.gain.setValueAtTime(vo.amp, t);
      osc.connect(vg);
      vg.connect(filter);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    });

    filter.connect(env);
    env.connect(out);
    vib.start(t);
    vib.stop(t + dur + 0.05);
  }

  /** Classic jaunty 6-note stadium organ walk-up hook (with subtle cooldown). */
  playOrganWalkUp(delaySec = 0, ignoreCooldown = false) {
    const b = this.begin();
    if (!b) return;
    const nowMs = Date.now();
    if (!ignoreCooldown && nowMs - this.lastOrganWalkUpAt < 5500) return;
    this.lastOrganWalkUpAt = nowMs;

    const t = b.now + Math.max(0, delaySec);
    // Jaunty ascending ballpark organ walk-up motif (C4 - E4 - G4 - A4 - G4 - C5)
    const motif: Array<{f: number; at: number; dur: number}> = [
      {f: 261.63, at: 0.0, dur: 0.13},
      {f: 329.63, at: 0.14, dur: 0.13},
      {f: 392.0, at: 0.28, dur: 0.14},
      {f: 440.0, at: 0.44, dur: 0.16},
      {f: 392.0, at: 0.62, dur: 0.12},
      {f: 523.25, at: 0.76, dur: 0.34},
    ];
    motif.forEach((n) => {
      this.playOrganNote(b, t + n.at, n.f, n.dur, 0.072);
    });
  }

  /** Classic upbeat stadium organ "Charge!" / between-innings ballpark fanfare. */
  playOrganInningBreak(delaySec = 0.28) {
    const b = this.begin();
    if (!b) return;
    const t = b.now + Math.max(0, delaySec);
    // Classic 9-note ballpark charge + upbeat cadence
    const fanfare: Array<{f: number; at: number; dur: number; g?: number}> = [
      {f: 392.0, at: 0.0, dur: 0.12}, // G4
      {f: 523.25, at: 0.13, dur: 0.12}, // C5
      {f: 659.25, at: 0.26, dur: 0.12}, // E5
      {f: 783.99, at: 0.39, dur: 0.24}, // G5
      {f: 659.25, at: 0.68, dur: 0.11}, // E5
      {f: 783.99, at: 0.81, dur: 0.36}, // G5
      // Warm resolved organ chord hit
      {f: 523.25, at: 1.24, dur: 0.42, g: 0.055}, // C5
      {f: 659.25, at: 1.24, dur: 0.42, g: 0.05}, // E5
      {f: 783.99, at: 1.24, dur: 0.42, g: 0.055}, // G5
    ];
    fanfare.forEach((n) => {
      this.playOrganNote(b, t + n.at, n.f, n.dur, n.g ?? 0.075);
    });
  }

  /**
   * Multi-Voice Vocal-Formant Stadium Crowd Booing (2.5s - 3.5s):
   *  - Layer A: 6-7 slightly detuned low-mid sawtooth/triangle voices (115 - 195 Hz)
   *    with subtle per-voice vibrato routed through resonant "oo/boo" formant filters
   *    (F1: 280 - 480 Hz, F2: 720 - 880 Hz)
   *  - Layer B: Breath/crowd pink-noise underpinning tuned to the exact 280 - 480 Hz
   *    band to fuse voices into a massive stadium wall of thousands of fans booing
   *  - Natural 9-11% downward pitch & formant droop over sustain/tail
   *  - 'light': ~2.65s | 'heavy': ~3.45s
   */
  playCrowdBoo(intensity: 'light' | 'heavy' = 'light', delaySec = 0) {
    const b = this.beginCrowd();
    if (!b) return;
    const isHeavy = intensity === 'heavy';
    const attack = isHeavy ? 0.28 : 0.24;
    const sustain = isHeavy ? 1.97 : 1.45;
    const decay = isHeavy ? 1.2 : 0.96;
    const totalDur = attack + sustain + decay; // 3.45s heavy / 2.65s light
    const vol = isHeavy ? 0.38 : 0.26;

    // Never abruptly cut off an active cheer; cap simultaneous boos smoothly over 0.60s
    this.capCrowdVoices('boo', MAX_CONCURRENT_BOO_VOICES);

    const {ctx, out} = b;
    const t = b.now + Math.max(0, delaySec);
    const buffers = this.getCrowdBuffers(ctx);
    const endTime = t + totalDur;
    const zeroTime = endTime + 0.03;
    const stopAt = endTime + 0.05;
    const droopStart = t + attack + 0.22;
    const endSustain = t + attack + sustain;
    const sustainEndVol = vol * 0.92;

    const clipOut = ctx.createGain();
    clipOut.gain.setValueAtTime(1.0, t);
    clipOut.connect(out);

    const masterEnv = ctx.createGain();
    masterEnv.gain.setValueAtTime(0.0001, t);
    masterEnv.gain.linearRampToValueAtTime(vol, t + attack);
    masterEnv.gain.linearRampToValueAtTime(sustainEndVol, endSustain);
    masterEnv.gain.setValueAtTime(sustainEndVol, endSustain);
    masterEnv.gain.exponentialRampToValueAtTime(0.0001, endTime);
    masterEnv.gain.linearRampToValueAtTime(0, zeroTime);
    masterEnv.connect(clipOut);

    const nodesToDisconnect: AudioNode[] = [clipOut, masterEnv];

    // --- LAYER A: 6-7 Detuned Low-Mid Vocal-Formant Chorus (115 - 195 Hz) ---
    const voiceMixer = ctx.createGain();
    voiceMixer.gain.setValueAtTime(0.74, t);

    // Gentle low-pass smoothing to remove any synthetic saw buzz before formants
    const voiceSmoothLp = ctx.createBiquadFilter();
    voiceSmoothLp.type = 'lowpass';
    voiceSmoothLp.frequency.setValueAtTime(1080, t);
    voiceMixer.connect(voiceSmoothLp);

    // Primary "oo/boo" Formant F1 (280 - 480 Hz resonant peak with ~11% droop)
    const f1Filter = ctx.createBiquadFilter();
    f1Filter.type = 'bandpass';
    f1Filter.Q.setValueAtTime(isHeavy ? 4.3 : 3.9, t);
    f1Filter.frequency.setValueAtTime(415, t);
    f1Filter.frequency.setValueAtTime(415, droopStart);
    f1Filter.frequency.exponentialRampToValueAtTime(365, endSustain);
    f1Filter.frequency.exponentialRampToValueAtTime(340, t + totalDur);

    const f1Gain = ctx.createGain();
    f1Gain.gain.setValueAtTime(1.05, t);

    // Secondary subtle "oo/boo" Formant F2 (720 - 880 Hz with ~10% droop)
    const f2Filter = ctx.createBiquadFilter();
    f2Filter.type = 'bandpass';
    f2Filter.Q.setValueAtTime(4.8, t);
    f2Filter.frequency.setValueAtTime(835, t);
    f2Filter.frequency.setValueAtTime(835, droopStart);
    f2Filter.frequency.exponentialRampToValueAtTime(755, endSustain);
    f2Filter.frequency.exponentialRampToValueAtTime(725, t + totalDur);

    const f2Gain = ctx.createGain();
    f2Gain.gain.setValueAtTime(0.32, t);

    voiceSmoothLp.connect(f1Filter);
    f1Filter.connect(f1Gain);
    f1Gain.connect(masterEnv);

    voiceSmoothLp.connect(f2Filter);
    f2Filter.connect(f2Gain);
    f2Gain.connect(masterEnv);

    nodesToDisconnect.push(
      voiceMixer,
      voiceSmoothLp,
      f1Filter,
      f1Gain,
      f2Filter,
      f2Gain,
    );

    const voiceSpecs: Array<{
      freq: number;
      type: OscillatorType;
      amp: number;
      vibHz: number;
    }> = isHeavy
      ? [
          {freq: 116, type: 'sawtooth', amp: 0.21, vibHz: 4.3},
          {freq: 128, type: 'triangle', amp: 0.2, vibHz: 4.9},
          {freq: 141, type: 'sawtooth', amp: 0.2, vibHz: 5.2},
          {freq: 154, type: 'triangle', amp: 0.19, vibHz: 4.6},
          {freq: 168, type: 'sawtooth', amp: 0.18, vibHz: 5.5},
          {freq: 181, type: 'triangle', amp: 0.16, vibHz: 4.8},
          {freq: 194, type: 'sawtooth', amp: 0.15, vibHz: 5.7},
        ]
      : [
          {freq: 121, type: 'sawtooth', amp: 0.23, vibHz: 4.5},
          {freq: 136, type: 'triangle', amp: 0.22, vibHz: 5.1},
          {freq: 151, type: 'sawtooth', amp: 0.21, vibHz: 4.8},
          {freq: 166, type: 'triangle', amp: 0.2, vibHz: 5.4},
          {freq: 179, type: 'sawtooth', amp: 0.18, vibHz: 4.7},
          {freq: 192, type: 'triangle', amp: 0.16, vibHz: 5.6},
        ];

    voiceSpecs.forEach((vs, idx) => {
      const osc = ctx.createOscillator();
      const vg = ctx.createGain();
      const vStart = t + idx * 0.008;
      const baseFreq = vs.freq * this.vary(0.022);
      const droopFactor = 0.895 + (Math.random() * 0.02 - 0.01); // ~10.5% downward droop

      osc.type = vs.type;
      osc.frequency.setValueAtTime(baseFreq, vStart);
      osc.frequency.setValueAtTime(baseFreq, Math.max(vStart + 0.05, droopStart));
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(70, baseFreq * droopFactor),
        t + totalDur,
      );

      // Slow organic vocal vibrato per voice
      const vib = ctx.createOscillator();
      const vibG = ctx.createGain();
      vib.type = 'sine';
      vib.frequency.setValueAtTime(vs.vibHz, vStart);
      vibG.gain.setValueAtTime(1.6 + (idx % 3) * 0.45, vStart);
      vib.connect(vibG);
      vibG.connect(osc.frequency);

      vg.gain.setValueAtTime(vs.amp, vStart);
      osc.connect(vg);
      vg.connect(voiceMixer);

      osc.start(vStart);
      osc.stop(stopAt);
      vib.start(vStart);
      vib.stop(stopAt);
      nodesToDisconnect.push(osc, vg, vib, vibG);
    });

    // --- LAYER B: Breath / Crowd Pink-Noise Wall Tuned Strictly to 280 - 480 Hz ---
    const breathSrc = ctx.createBufferSource();
    breathSrc.buffer = buffers.body;
    breathSrc.loop = true;

    const breathF1 = ctx.createBiquadFilter();
    breathF1.type = 'bandpass';
    breathF1.Q.setValueAtTime(2.6, t);
    breathF1.frequency.setValueAtTime(395, t);
    breathF1.frequency.setValueAtTime(395, droopStart);
    breathF1.frequency.exponentialRampToValueAtTime(345, endSustain);
    breathF1.frequency.exponentialRampToValueAtTime(325, endTime);

    const breathF1Gain = ctx.createGain();
    breathF1Gain.gain.setValueAtTime(1.15, t);

    // Subtle breathy upper formant fusion (720 - 860 Hz)
    const breathF2 = ctx.createBiquadFilter();
    breathF2.type = 'bandpass';
    breathF2.Q.setValueAtTime(3.6, t);
    breathF2.frequency.setValueAtTime(810, t);
    breathF2.frequency.exponentialRampToValueAtTime(730, endTime);

    const breathF2Gain = ctx.createGain();
    breathF2Gain.gain.setValueAtTime(0.32, t);

    breathSrc.connect(breathF1);
    breathF1.connect(breathF1Gain);
    breathF1Gain.connect(masterEnv);

    breathSrc.connect(breathF2);
    breathF2.connect(breathF2Gain);
    breathF2Gain.connect(masterEnv);

    const bodyOffset =
      buffers.body.duration > 0.5
        ? Math.random() * (buffers.body.duration - 0.25)
        : 0;
    breathSrc.start(t, bodyOffset);
    breathSrc.stop(stopAt);
    nodesToDisconnect.push(
      breathSrc,
      breathF1,
      breathF1Gain,
      breathF2,
      breathF2Gain,
    );

    let cleanedUp = false;
    const cleanupVoice = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      activeCrowdVoices.delete(voice);
      breathSrc.onended = null;
      nodesToDisconnect.forEach((n) => {
        try {
          n.disconnect();
        } catch {
          // Ignore already disconnected
        }
      });
    };

    const voice: ActiveCrowdVoice = {
      kind: 'boo',
      startedAtMs: Date.now() + Math.round(Math.max(0, delaySec) * 1000),
      isFadingOut: false,
      softFadeOut: (fadeSec: number) => {
        if (cleanedUp || voice.isFadingOut) return;
        voice.isFadingOut = true;
        try {
          const nowFade = Math.max(t, ctx.currentTime);
          const dur = Math.max(0.06, fadeSec);
          const fadeEnd = nowFade + dur;
          const gainParam = clipOut.gain as AudioParam & {
            cancelAndHoldAtTime?: (cancelTime: number) => AudioParam;
          };
          if (typeof gainParam.cancelAndHoldAtTime === 'function') {
            gainParam.cancelAndHoldAtTime(nowFade);
          } else {
            clipOut.gain.cancelScheduledValues(nowFade);
            clipOut.gain.setValueAtTime(
              Math.max(0.0001, clipOut.gain.value),
              nowFade,
            );
          }
          clipOut.gain.exponentialRampToValueAtTime(0.0001, fadeEnd);
          clipOut.gain.linearRampToValueAtTime(0, fadeEnd + 0.03);
        } catch {
          // Ignore scheduling errors if context closed
        }
      },
    };

    activeCrowdVoices.add(voice);
    breathSrc.onended = cleanupVoice;
  }

  // --- Sound effects ---------------------------------------------------------

  /** Generic one-shot tone — escape hatch for custom blips. */
  playTone(o: {
    type?: OscillatorType;
    freq: number;
    freqTo?: number;
    dur?: number;
    gain?: number;
  }) {
    const b = this.begin();
    if (!b) return;
    this.blip(b, b.now, {
      type: o.type,
      freq: o.freq,
      freqTo: o.freqTo,
      dur: o.dur ?? 0.15,
      gain: o.gain,
    });
  }

  // INSERT_SFX_HERE
  playCrispClick() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    this.blip(b, b.now, {type: 'sine', freq: 1200 * v, dur: 0.015, gain: 0.1});
  }

  playConfirmSelect() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    this.blip(b, b.now, {type: 'sine', freq: 523.25 * v, dur: 0.1, gain: 0.08});
    this.blip(b, b.now + 0.08, {
      type: 'sine',
      freq: 783.99 * v,
      dur: 0.15,
      gain: 0.1,
    });
  }

  playErrorBuzz() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    this.blip(b, b.now, {
      type: 'sawtooth',
      freq: 150 * v,
      dur: 0.2,
      gain: 0.08,
    });
    this.blip(b, b.now, {
      type: 'sawtooth',
      freq: 159 * v,
      dur: 0.2,
      gain: 0.08,
    });
  }

  playFootstepWood() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    this.blip(b, b.now, {
      type: 'triangle',
      freq: 180 * v,
      freqTo: 60 * v,
      dur: 0.09,
      gain: 0.1,
    });
    this.noiseBurst(b, b.now, {dur: 0.04, gain: 0.05, from: 800, to: 300});
  }

  playCoinPickup() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    this.blip(b, b.now, {
      type: 'square',
      freq: 987.77 * v,
      dur: 0.1,
      gain: 0.08,
    });
    this.blip(b, b.now + 0.08, {
      type: 'square',
      freq: 1318.51 * v,
      dur: 0.2,
      gain: 0.08,
    });
  }

  playPowerupChime() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((freq, i) => {
      this.blip(b, b.now + i * 0.06, {
        type: 'sine',
        freq: freq * v,
        dur: 0.15,
        gain: 0.06,
      });
    });
  }

  playLevelUpStinger() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    const notes = [261.63, 329.63, 392.0, 523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      this.blip(b, b.now + i * 0.07, {
        type: 'sine',
        freq: freq * v,
        dur: 0.25,
        gain: 0.06,
      });
    });
    const tailTime = notes.length * 0.07;
    this.noiseBurst(b, b.now + tailTime, {
      dur: 0.8,
      gain: 0.05,
      from: 3000,
      to: 6000,
    });
    for (let i = 0; i < 5; i++) {
      this.blip(b, b.now + tailTime + i * 0.1, {
        type: 'sine',
        freq: (2000 + i * 500) * this.vary(0.1),
        dur: 0.2,
        gain: 0.03,
      });
    }
  }

  playVictoryFanfare() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    const notes = [261.63, 329.63, 392.0, 523.25];
    notes.forEach((freq, i) => {
      this.blip(b, b.now + i * 0.1, {
        type: 'sawtooth',
        freq: freq * v,
        dur: 0.4,
        gain: 0.06,
      });
      this.blip(b, b.now + i * 0.1, {
        type: 'sine',
        freq: freq * v,
        dur: 0.4,
        gain: 0.04,
      });
    });
    const chordTime = notes.length * 0.1;
    notes.forEach((freq) => {
      this.blip(b, b.now + chordTime, {
        type: 'triangle',
        freq: freq * v,
        dur: 0.8,
        gain: 0.06,
      });
    });
  }

  playDefeatMotif() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    const notes = [311.13, 261.63, 246.94, 196.0];
    notes.forEach((freq, i) => {
      this.blip(b, b.now + i * 0.15, {
        type: 'sawtooth',
        freq: freq * v,
        dur: 0.3,
        gain: 0.08,
      });
      this.blip(b, b.now + i * 0.15, {
        type: 'sine',
        freq: freq * 0.5 * v,
        dur: 0.35,
        gain: 0.06,
      });
    });
  }
}

/** Shared singleton — import and use anywhere. */
export const gameAudio = new GameAudio();

// ============================================================================
// GENERAL UTILITIES & MATH HELPERS
// ============================================================================

export const clamp = (value: number, min: number, max: number): number => {
  return Math.max(min, Math.min(max, value));
};

export const shuffle = <T,>(items: T[]): T[] => {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

export const formatTime = (seconds: number): string => {
  const clamped = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(clamped / 60);
  const remaining = clamped % 60;
  return `${minutes}:${remaining.toString().padStart(2, '0')}`;
};

export const prepareCanvas = (
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
): void => {
  const scale = window.devicePixelRatio || 1;
  const displayWidth = Math.floor(width * scale);
  const displayHeight = Math.floor(height * scale);

  if (
    ctx.canvas.width !== displayWidth ||
    ctx.canvas.height !== displayHeight
  ) {
    ctx.canvas.width = displayWidth;
    ctx.canvas.height = displayHeight;
  }

  ctx.setTransform(scale, 0, 0, scale, 0, 0);
};

export const createFixedStepper = (stepMs: number, maxSubSteps = 5) => {
  let lastTime = 0;
  let accumulator = 0;

  return (time: number, onStep: (deltaSeconds: number) => void): void => {
    if (lastTime === 0) {
      lastTime = time;
      return;
    }

    const frameMs = Math.min(time - lastTime, stepMs * maxSubSteps);
    lastTime = time;
    accumulator += frameMs;

    let steps = 0;
    while (accumulator >= stepMs && steps < maxSubSteps) {
      onStep(stepMs / 1000);
      accumulator -= stepMs;
      steps += 1;
    }
  };
};

/**
 * A 2D coordinate representing a position in the game world.
 */
export interface Position {
  x: number;
  y: number;
}

/**
 * An entity within the game.
 */
export interface Entity extends Position {
  id: string;
  type: string;
  width: number;
  height: number;
  vx: number;
  vy: number;
  [key: string]: any; // Allow flexible properties
}

/**
 * The current phase of the game.
 */
export type GamePhase =
  | 'START'
  | 'PLAYING'
  | 'PAUSED'
  | 'GAME_OVER'
  | 'VICTORY'
  | 'LEVEL_COMPLETE';

/**
 * The overall state of the game.
 */
export interface GameState {
  status: GamePhase;
  score: number;
  level: number;
  timer?: number;
  moves?: number;
  lives?: number;
  [key: string]: any; // Allow flexible properties
}

/**
 * The music track to be used in the game.
 */
export interface MusicTrack {
  name: string;
  url: string;
  description: string;
}

declare global {
  interface Window {
    PlaygroundSDK: any;
  }
}

/**
 * Configuration for a sprite sheet.
 */
export interface SpriteConfig {
  url: string;
  frameWidth?: number;
  frameHeight?: number;
  frameCount?: number;
}

/**
 * Preloads all assets defined in the manifest.
 * Returns a dictionary of loaded images (keyed by manifest ID) and a loading state.
 *
 * WARNING: Generated sprites already have transparent backgrounds removed server-side.
 * Do not run client-side `ctx.getImageData()` loops to strip backgrounds. If you ever
 * call `ctx.getImageData()`, wrap it in `try / catch` and fall back to raw `ctx.drawImage()`
 * in case an external asset fell back to `no-cors` loading.
 */
export function useAssets(manifest: Record<string, string>) {
  const [assets, setAssets] = useState<Record<string, HTMLImageElement | null>>(
    {},
  );
  const [isReady, setIsReady] = useState(false);

  // Stringify the manifest to prevent infinite re-renders if an inline object is passed
  const manifestStr = JSON.stringify(manifest);

  useEffect(() => {
    const currentManifest = JSON.parse(manifestStr) as Record<string, string>;
    const urls = Object.entries(currentManifest);
    if (urls.length === 0) {
      setIsReady(true);
      return;
    }

    let loadedCount = 0;
    const loadedAssets: Record<string, HTMLImageElement | null> = {};

    urls.forEach(([id, url]) => {
      const img = new Image();
      let retriedWithoutCors = false;
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        loadedAssets[id] = img; // Keyed by manifest ID for easy lookup
        loadedCount++;
        if (loadedCount === urls.length) {
          setAssets(loadedAssets);
          setIsReady(true);
        }
      };
      img.onerror = () => {
        if (!retriedWithoutCors) {
          retriedWithoutCors = true;
          img.removeAttribute('crossorigin');
          img.src = url;
          return;
        }
        console.warn(`[AssetPreloader] Failed to load asset: ${id} at ${url}`);
        loadedAssets[id] = null;
        loadedCount++;
        if (loadedCount === urls.length) {
          setAssets(loadedAssets);
          setIsReady(true);
        }
      };
      img.src = url;
    });
  }, [manifestStr]);

  return {assets, isReady};
}

/**
 * Safely draws an entire image asset on the canvas. If the asset failed to load,
 * falls back to rendering a primitive geometric shape to prevent crashing.
 *
 * Note: Draws from top-left (consistent with standard Canvas drawImage).
 *
 * WARNING: This draws the WHOLE source image (5-arg drawImage) and does not support
 * frame extraction. For animated spritesheets, use the `html-sprite-renderer` skill
 * (`SpriteRenderer` class) instead.
 */
export function drawAsset(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null | undefined,
  x: number,
  y: number,
  w: number,
  h: number,
  fallbackDraw: (ctx: CanvasRenderingContext2D) => void,
) {
  if (img && img.complete && img.naturalWidth > 0) {
    ctx.drawImage(img, x, y, w, h);
  } else {
    fallbackDraw(ctx);
  }
}

/**
 * Robust background drawing function.
 * If a background image is provided, it draws it covering the full canvas width and height.
 * If camera coordinates are provided, it can optionally do parallax scrolling.
 * If the image fails to load, it falls back to a solid color.
 */
export function drawBackground(
  ctx: CanvasRenderingContext2D,
  bgImg: HTMLImageElement | null | undefined,
  canvasWidth: number,
  canvasHeight: number,
  fallbackColor = '#222222',
  camX = 0,
  camY = 0,
) {
  if (bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
    // Parallax logic: scroll the background slightly slower than the camera
    const parallaxFactor = 0.5;
    const bgX = (camX * parallaxFactor) % canvasWidth;
    const bgY = (camY * parallaxFactor) % canvasHeight;

    // Draw a 2x2 grid of the background image to ensure the whole screen is covered during scrolling
    ctx.drawImage(bgImg, -bgX, -bgY, canvasWidth, canvasHeight);
    ctx.drawImage(bgImg, -bgX + canvasWidth, -bgY, canvasWidth, canvasHeight);
    ctx.drawImage(bgImg, -bgX, -bgY + canvasHeight, canvasWidth, canvasHeight);
    ctx.drawImage(
      bgImg,
      -bgX + canvasWidth,
      -bgY + canvasHeight,
      canvasWidth,
      canvasHeight,
    );
  } else {
    // Fallback to solid color
    ctx.fillStyle = fallbackColor;
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);
  }
}

const MOBILE_MAX_WIDTH_PX = 768;
const MOBILE_LANDSCAPE_MAX_WIDTH_PX = 960;
const MOBILE_LANDSCAPE_MAX_HEIGHT_PX = 540;

function computeIsMobile(): boolean {
  if (typeof window === 'undefined') return false;
  const ua =
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
      navigator.userAgent,
    );
  const isIpadOs =
    /Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1;
  const coarsePointer =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  const hasTouch =
    (navigator.maxTouchPoints ?? 0) > 0 || 'ontouchstart' in window;
  const touchPhoneLandscape =
    hasTouch &&
    window.innerWidth <= MOBILE_LANDSCAPE_MAX_WIDTH_PX &&
    window.innerHeight <= MOBILE_LANDSCAPE_MAX_HEIGHT_PX;
  const small = window.innerWidth < MOBILE_MAX_WIDTH_PX;
  return ua || isIpadOs || coarsePointer || touchPhoneLandscape || small;
}

/**
 * Detects mobile/touch devices, including landscape phone viewports in
 * Chrome DevTools touch emulation without activating on full-size touch
 * laptops. Reacts to viewport resize, orientation changes, and DevTools
 * touch-emulation media query changes.
 */
export function useIsMobile(): boolean {
  const [isMobile, setIsMobile] = useState(computeIsMobile);

  useEffect(() => {
    const update = () => {
      setIsMobile(computeIsMobile());
    };
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    const mql =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(pointer: coarse)')
        : null;
    mql?.addEventListener?.('change', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      mql?.removeEventListener?.('change', update);
    };
  }, []);

  return isMobile;
}
