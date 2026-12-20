import type React from 'react';
import {useCallback, useEffect, useRef, useState} from 'react';
import {gameAudio} from '../utils/helper';

export interface FloatingDragRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface DropIndicatorState {
  left: number;
  top: number;
  width: number;
  edge: 'top' | 'bottom';
  targetIndex: number;
}

export interface LineupDragState {
  isDragging: boolean;
  fromIndex: number;
  itemId: string;
  targetIndex: number;
  floatingRect: FloatingDragRect;
  dropIndicator: DropIndicatorState | null;
}

interface PendingDragSession {
  pointerId: number;
  pointerType: string;
  fromIndex: number;
  itemId: string;
  startX: number;
  startY: number;
  clientX: number;
  clientY: number;
  active: boolean;
  holdTimer: number | null;
  cardLeft: number;
  cardWidth: number;
  cardHeight: number;
  grabOffsetY: number;
  scrollContainer: HTMLElement | null;
}

const TOUCH_HOLD_MS = 175;
const MOUSE_HOLD_MS = 160;
const TOUCH_CANCEL_MOVE_PX = 8;
const MOUSE_ACTIVATE_MOVE_PX = 5;
const EDGE_SCROLL_ZONE_PX = 64;
const EDGE_SCROLL_MIN_PX = 4;
const EDGE_SCROLL_MAX_PX = 10;

function findNearestScrollParent(el: HTMLElement | null): HTMLElement | null {
  let cur: HTMLElement | null = el?.parentElement ?? null;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    const style = window.getComputedStyle(cur);
    const overflowY = style.overflowY;
    if (
      (overflowY === 'auto' || overflowY === 'scroll') &&
      cur.scrollHeight > cur.clientHeight + 4
    ) {
      return cur;
    }
    cur = cur.parentElement;
  }
  return null;
}

export interface UseLineupPointerDragOptions {
  itemIds: string[];
  enabled: boolean;
  /** Selector matching interactive controls that should NEVER start a drag. */
  ignoreSelector?: string;
  /** Optional container ref used to clamp the floating card width & left edge cleanly. */
  listContainerRef?: React.RefObject<HTMLElement | null>;
  onReorder: (fromPlayerId: string, toPlayerId: string) => void;
  onDragStart?: (itemId: string, fromIndex: number) => void;
}

/**
 * Unified Pointer Events Press-and-Hold Drag-and-Drop Engine for #1-#9 lineups.
 * - Touch/Pen: 175ms press-and-hold; cancels immediately on >8px move so native
 *   portrait vertical scrolling works naturally without accidental drags.
 * - Mouse: activates smoothly after >5px drag movement or 160ms hold while still
 *   allowing crisp normal clicks.
 * - Dynamically hit-tests row bounding rects, computes exact splice insertion
 *   targetIndex + glowing drop line, and runs gentle edge auto-scrolling.
 */
export function useLineupPointerDrag({
  itemIds,
  enabled,
  ignoreSelector = 'button, a, input, select, [data-no-drag="true"]',
  listContainerRef,
  onReorder,
  onDragStart,
}: UseLineupPointerDragOptions) {
  const [dragState, setDragState] = useState<LineupDragState | null>(null);

  const rowElsRef = useRef<Array<HTMLElement | null>>([]);
  const sessionRef = useRef<PendingDragSession | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastDragEndedAtRef = useRef<number>(0);

  const itemIdsRef = useRef(itemIds);
  itemIdsRef.current = itemIds;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const onReorderRef = useRef(onReorder);
  onReorderRef.current = onReorder;
  const onDragStartRef = useRef(onDragStart);
  onDragStartRef.current = onDragStart;

  const computeHitTarget = useCallback(
    (
      clientY: number,
      fromIndex: number,
    ): {
      targetIndex: number;
      dropIndicator: DropIndicatorState | null;
    } => {
      const count = itemIdsRef.current.length;
      if (count === 0) return {targetIndex: fromIndex, dropIndicator: null};

      const rects: Array<{idx: number; rect: DOMRect}> = [];
      for (let i = 0; i < count; i++) {
        const el = rowElsRef.current[i];
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (r.height > 0) rects.push({idx: i, rect: r});
      }
      if (rects.length === 0) {
        return {targetIndex: fromIndex, dropIndicator: null};
      }

      // Compute exact insertion gap (0..count) by comparing pointer Y to each row midpoint
      let gap = 0;
      for (const entry of rects) {
        const midY = (entry.rect.top + entry.rect.bottom) / 2;
        if (clientY > midY) {
          gap = entry.idx + 1;
        }
      }

      // Map gap -> exact post-splice targetIndex (0..count-1)
      let targetIndex = fromIndex;
      if (gap < fromIndex) {
        targetIndex = gap;
      } else if (gap > fromIndex + 1) {
        targetIndex = Math.min(count - 1, gap - 1);
      }

      if (targetIndex === fromIndex) {
        return {targetIndex, dropIndicator: null};
      }

      const targetEl = rowElsRef.current[targetIndex];
      const targetRect = targetEl?.getBoundingClientRect();
      if (!targetRect) return {targetIndex, dropIndicator: null};

      const containerRect = listContainerRef?.current?.getBoundingClientRect();
      const left = containerRect
        ? Math.max(4, containerRect.left)
        : Math.max(4, targetRect.left);
      const width = containerRect
        ? Math.min(window.innerWidth - 8, containerRect.width)
        : Math.min(window.innerWidth - 8, targetRect.width);

      const edge: 'top' | 'bottom' = targetIndex < fromIndex ? 'top' : 'bottom';
      const top = edge === 'top' ? targetRect.top : targetRect.bottom;

      return {
        targetIndex,
        dropIndicator: {
          left,
          top,
          width,
          edge,
          targetIndex,
        },
      };
    },
    [listContainerRef],
  );

  const updateDragVisuals = useCallback(
    (session: PendingDragSession) => {
      const {targetIndex, dropIndicator} = computeHitTarget(
        session.clientY,
        session.fromIndex,
      );
      const clampedTop = Math.max(
        8,
        Math.min(
          window.innerHeight - Math.max(44, session.cardHeight) - 8,
          session.clientY - session.grabOffsetY,
        ),
      );
      setDragState({
        isDragging: true,
        fromIndex: session.fromIndex,
        itemId: session.itemId,
        targetIndex,
        floatingRect: {
          left: session.cardLeft,
          top: clampedTop,
          width: session.cardWidth,
          height: session.cardHeight,
        },
        dropIndicator,
      });
    },
    [computeHitTarget],
  );

  const stopAutoScrollLoop = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const cleanupListenersRef = useRef<(() => void) | null>(null);

  const teardownSession = useCallback(
    (commit: boolean) => {
      const session = sessionRef.current;
      stopAutoScrollLoop();
      if (cleanupListenersRef.current) {
        cleanupListenersRef.current();
        cleanupListenersRef.current = null;
      }
      if (!session) return;

      if (session.holdTimer !== null) {
        window.clearTimeout(session.holdTimer);
        session.holdTimer = null;
      }

      const wasActive = session.active;
      sessionRef.current = null;

      if (wasActive) {
        lastDragEndedAtRef.current = performance.now();
        if (commit) {
          const {targetIndex} = computeHitTarget(
            session.clientY,
            session.fromIndex,
          );
          const ids = itemIdsRef.current;
          if (
            targetIndex !== session.fromIndex &&
            targetIndex >= 0 &&
            targetIndex < ids.length
          ) {
            const toId = ids[targetIndex];
            if (toId && toId !== session.itemId) {
              onReorderRef.current(session.itemId, toId);
            }
          }
        }
        setDragState(null);
      }
    },
    [computeHitTarget, stopAutoScrollLoop],
  );

  // Clean up on unmount or disable
  useEffect(() => {
    if (!enabled && sessionRef.current) {
      teardownSession(false);
    }
  }, [enabled, teardownSession]);

  useEffect(() => {
    return () => {
      teardownSession(false);
    };
  }, [teardownSession]);

  const startAutoScrollLoop = useCallback(() => {
    stopAutoScrollLoop();
    const tick = () => {
      const session = sessionRef.current;
      if (!session || !session.active) {
        rafRef.current = null;
        return;
      }

      const container = session.scrollContainer;
      const isNarrowViewport = window.innerWidth < 768;
      const bottomDockReserve = isNarrowViewport ? 56 : 0;

      let scrolled = false;
      if (container && container.isConnected) {
        const rect = container.getBoundingClientRect();
        const visibleTop = Math.max(0, rect.top);
        const visibleBottom = Math.min(
          window.innerHeight - bottomDockReserve,
          rect.bottom,
        );
        const distTop = session.clientY - visibleTop;
        const distBottom = visibleBottom - session.clientY;

        if (distTop < EDGE_SCROLL_ZONE_PX && container.scrollTop > 0) {
          const ratio = Math.max(
            0,
            Math.min(1, (EDGE_SCROLL_ZONE_PX - distTop) / EDGE_SCROLL_ZONE_PX),
          );
          const delta =
            EDGE_SCROLL_MIN_PX +
            ratio * (EDGE_SCROLL_MAX_PX - EDGE_SCROLL_MIN_PX);
          const prev = container.scrollTop;
          container.scrollTop = Math.max(0, container.scrollTop - delta);
          scrolled = container.scrollTop !== prev;
        } else if (
          distBottom < EDGE_SCROLL_ZONE_PX &&
          container.scrollTop + container.clientHeight < container.scrollHeight
        ) {
          const ratio = Math.max(
            0,
            Math.min(
              1,
              (EDGE_SCROLL_ZONE_PX - distBottom) / EDGE_SCROLL_ZONE_PX,
            ),
          );
          const delta =
            EDGE_SCROLL_MIN_PX +
            ratio * (EDGE_SCROLL_MAX_PX - EDGE_SCROLL_MIN_PX);
          const prev = container.scrollTop;
          container.scrollTop = Math.min(
            container.scrollHeight - container.clientHeight,
            container.scrollTop + delta,
          );
          scrolled = container.scrollTop !== prev;
        }
      } else {
        // Fallback to window scroll if no inner scroll container exists
        const distTop = session.clientY;
        const distBottom =
          window.innerHeight - bottomDockReserve - session.clientY;
        if (distTop < EDGE_SCROLL_ZONE_PX && window.scrollY > 0) {
          const ratio = Math.max(
            0,
            Math.min(1, (EDGE_SCROLL_ZONE_PX - distTop) / EDGE_SCROLL_ZONE_PX),
          );
          const delta =
            EDGE_SCROLL_MIN_PX +
            ratio * (EDGE_SCROLL_MAX_PX - EDGE_SCROLL_MIN_PX);
          const prev = window.scrollY;
          window.scrollBy(0, -delta);
          scrolled = window.scrollY !== prev;
        } else if (distBottom < EDGE_SCROLL_ZONE_PX) {
          const ratio = Math.max(
            0,
            Math.min(
              1,
              (EDGE_SCROLL_ZONE_PX - distBottom) / EDGE_SCROLL_ZONE_PX,
            ),
          );
          const delta =
            EDGE_SCROLL_MIN_PX +
            ratio * (EDGE_SCROLL_MAX_PX - EDGE_SCROLL_MIN_PX);
          const prev = window.scrollY;
          window.scrollBy(0, delta);
          scrolled = window.scrollY !== prev;
        }
      }

      if (scrolled) {
        updateDragVisuals(session);
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };
    rafRef.current = window.requestAnimationFrame(tick);
  }, [stopAutoScrollLoop, updateDragVisuals]);

  const registerRowRef = useCallback(
    (index: number) => (el: HTMLElement | null) => {
      rowElsRef.current[index] = el;
    },
    [],
  );

  const consumeJustDragged = useCallback((): boolean => {
    return performance.now() - lastDragEndedAtRef.current < 260;
  }, []);

  const handleRowPointerDown = useCallback(
    (
      e: React.PointerEvent<HTMLElement>,
      index: number,
      itemId: string,
    ) => {
      if (!enabledRef.current) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      const target = e.target as HTMLElement | null;
      if (ignoreSelector && target?.closest(ignoreSelector)) {
        return;
      }

      // Cancel any stale session cleanly
      if (sessionRef.current) {
        teardownSession(false);
      }

      const rowEl = rowElsRef.current[index] ?? e.currentTarget;
      const rowRect = rowEl.getBoundingClientRect();
      const containerRect = listContainerRef?.current?.getBoundingClientRect();
      const cardLeft = containerRect
        ? Math.max(6, containerRect.left)
        : Math.max(6, rowRect.left);
      const cardWidth = containerRect
        ? Math.min(window.innerWidth - 12, containerRect.width)
        : Math.min(window.innerWidth - 12, rowRect.width);
      const cardHeight = Math.max(46, Math.min(84, rowRect.height));

      const session: PendingDragSession = {
        pointerId: e.pointerId,
        pointerType: e.pointerType || 'mouse',
        fromIndex: index,
        itemId,
        startX: e.clientX,
        startY: e.clientY,
        clientX: e.clientX,
        clientY: e.clientY,
        active: false,
        holdTimer: null,
        cardLeft,
        cardWidth,
        cardHeight,
        grabOffsetY: Math.max(
          16,
          Math.min(cardHeight - 16, e.clientY - rowRect.top),
        ),
        scrollContainer: findNearestScrollParent(rowEl),
      };
      sessionRef.current = session;

      const onTouchMoveNonPassive = (te: TouchEvent) => {
        if (sessionRef.current?.active) {
          te.preventDefault();
        }
      };

      const activateDrag = () => {
        const cur = sessionRef.current;
        if (!cur || cur !== session || cur.active) return;
        cur.active = true;
        if (cur.holdTimer !== null) {
          window.clearTimeout(cur.holdTimer);
          cur.holdTimer = null;
        }
        // Refresh card dimensions in case layout shifted
        const liveRow = rowElsRef.current[cur.fromIndex];
        if (liveRow) {
          const r = liveRow.getBoundingClientRect();
          const cRect = listContainerRef?.current?.getBoundingClientRect();
          cur.cardLeft = cRect
            ? Math.max(6, cRect.left)
            : Math.max(6, r.left);
          cur.cardWidth = cRect
            ? Math.min(window.innerWidth - 12, cRect.width)
            : Math.min(window.innerWidth - 12, r.width);
          cur.cardHeight = Math.max(46, Math.min(84, r.height));
          cur.grabOffsetY = cur.cardHeight / 2;
        }

        if (cur.pointerType === 'touch' || cur.pointerType === 'pen') {
          try {
            navigator.vibrate?.(12);
          } catch {
            // Ignore vibration API errors
          }
          window.addEventListener('touchmove', onTouchMoveNonPassive, {
            passive: false,
          });
        }
        gameAudio.playCrispClick();
        onDragStartRef.current?.(cur.itemId, cur.fromIndex);
        updateDragVisuals(cur);
        startAutoScrollLoop();
      };

      const onPointerMove = (pe: PointerEvent) => {
        const cur = sessionRef.current;
        if (!cur || cur !== session || pe.pointerId !== cur.pointerId) return;
        cur.clientX = pe.clientX;
        cur.clientY = pe.clientY;

        if (!cur.active) {
          const dist = Math.hypot(
            pe.clientX - cur.startX,
            pe.clientY - cur.startY,
          );
          const isTouchLike =
            cur.pointerType === 'touch' || cur.pointerType === 'pen';
          if (isTouchLike) {
            // Cancel long-press immediately if finger moved >8px so scrolling stays 100% smooth
            if (dist > TOUCH_CANCEL_MOVE_PX) {
              teardownSession(false);
            }
          } else {
            // Desktop mouse: activate immediately once moved >5px while held
            if (dist > MOUSE_ACTIVATE_MOVE_PX) {
              activateDrag();
            }
          }
          return;
        }

        if (pe.cancelable) {
          pe.preventDefault();
        }
        updateDragVisuals(cur);
      };

      const onPointerUp = (pe: PointerEvent) => {
        const cur = sessionRef.current;
        if (!cur || cur !== session || pe.pointerId !== cur.pointerId) return;
        cur.clientX = pe.clientX;
        cur.clientY = pe.clientY;
        teardownSession(true);
      };

      const onPointerCancel = (pe: PointerEvent) => {
        const cur = sessionRef.current;
        if (!cur || cur !== session || pe.pointerId !== cur.pointerId) return;
        teardownSession(false);
      };

      const onWindowBlur = () => {
        teardownSession(false);
      };

      window.addEventListener('pointermove', onPointerMove, {passive: false});
      window.addEventListener('pointerup', onPointerUp, true);
      window.addEventListener('pointercancel', onPointerCancel, true);
      window.addEventListener('blur', onWindowBlur);

      cleanupListenersRef.current = () => {
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp, true);
        window.removeEventListener('pointercancel', onPointerCancel, true);
        window.removeEventListener('blur', onWindowBlur);
        window.removeEventListener('touchmove', onTouchMoveNonPassive);
      };

      const isTouchLike =
        session.pointerType === 'touch' || session.pointerType === 'pen';
      session.holdTimer = window.setTimeout(
        activateDrag,
        isTouchLike ? TOUCH_HOLD_MS : MOUSE_HOLD_MS,
      );
    },
    [
      ignoreSelector,
      listContainerRef,
      startAutoScrollLoop,
      teardownSession,
      updateDragVisuals,
    ],
  );

  return {
    dragState,
    registerRowRef,
    handleRowPointerDown,
    consumeJustDragged,
  };
}
