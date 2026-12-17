import {lazy, type ComponentProps, type LazyExoticComponent} from 'react';
import type {DraftView} from './components/DraftView';
import type {NegotiationModal} from './components/FranchiseShared';
import type {BallparkView, FrontOfficeView} from './components/FranchiseViews';
import type {HistoryView} from './components/HistoryView';
import type {LeagueWireModal} from './components/LeagueWireView';

export type DraftViewComponent = typeof DraftView;
export type HistoryViewComponent = typeof HistoryView;
export type LeagueWireModalComponent = typeof LeagueWireModal;
export type FrontOfficeViewComponent = typeof FrontOfficeView;
export type BallparkViewComponent = typeof BallparkView;
export type NegotiationModalComponent = typeof NegotiationModal;
export type DraftViewProps = ComponentProps<DraftViewComponent>;
export type HistoryViewProps = ComponentProps<HistoryViewComponent>;
export type LeagueWireModalProps = ComponentProps<LeagueWireModalComponent>;
export type FrontOfficeViewProps = ComponentProps<FrontOfficeViewComponent>;
export type BallparkViewProps = ComponentProps<BallparkViewComponent>;
export type NegotiationModalProps = ComponentProps<NegotiationModalComponent>;

export const loadDraftView = () =>
  import('./components/DraftView').then((m) => ({default: m.DraftView}));

export const loadHistoryView = () =>
  import('./components/HistoryView').then((m) => ({default: m.HistoryView}));

export const loadLeagueWireModal = () =>
  import('./components/LeagueWireView').then((m) => ({
    default: m.LeagueWireModal,
  }));

export const loadFrontOfficeView = () =>
  import('./components/FranchiseViews').then((m) => ({
    default: m.FrontOfficeView,
  }));

export const loadBallparkView = () =>
  import('./components/FranchiseViews').then((m) => ({
    default: m.BallparkView,
  }));

export const loadNegotiationModal = () =>
  import('./components/FranchiseShared').then((m) => ({
    default: m.NegotiationModal,
  }));

export const DraftViewLazy = lazy(loadDraftView);

export const HistoryViewLazy = lazy(loadHistoryView);

export const LeagueWireModalLazy = lazy(loadLeagueWireModal);

export const FrontOfficeViewLazy = lazy(loadFrontOfficeView);

export const BallparkViewLazy = lazy(loadBallparkView);

export const NegotiationModalLazy = lazy(loadNegotiationModal);

const draftViewRetryCache = new Map<
  number,
  LazyExoticComponent<DraftViewComponent>
>();

const historyViewRetryCache = new Map<
  number,
  LazyExoticComponent<HistoryViewComponent>
>();

const leagueWireModalRetryCache = new Map<
  number,
  LazyExoticComponent<LeagueWireModalComponent>
>();

const frontOfficeViewRetryCache = new Map<
  number,
  LazyExoticComponent<FrontOfficeViewComponent>
>();

const ballparkViewRetryCache = new Map<
  number,
  LazyExoticComponent<BallparkViewComponent>
>();

const negotiationModalRetryCache = new Map<
  number,
  LazyExoticComponent<NegotiationModalComponent>
>();

export const createRetryableDraftViewLazy = () => lazy(loadDraftView);

export const createRetryableHistoryViewLazy = () => lazy(loadHistoryView);

export const createRetryableLeagueWireModalLazy = () =>
  lazy(loadLeagueWireModal);

export const createRetryableFrontOfficeViewLazy = () =>
  lazy(loadFrontOfficeView);

export const createRetryableBallparkViewLazy = () => lazy(loadBallparkView);

export const createRetryableNegotiationModalLazy = () =>
  lazy(loadNegotiationModal);

/**
 * Returns the module-level lazy component on attempt 0, and a cached fresh
 * `React.lazy(loader)` instance for each retry attempt > 0 so clicking Retry
 * in `ErrorBoundary` re-invokes the dynamic `import()` instead of re-throwing
 * React's cached rejected promise.
 */
export function getDraftViewLazy(
  attempt = 0,
): LazyExoticComponent<DraftViewComponent> {
  if (attempt <= 0) return DraftViewLazy;
  let cached = draftViewRetryCache.get(attempt);
  if (!cached) {
    cached = createRetryableDraftViewLazy();
    draftViewRetryCache.set(attempt, cached);
  }
  return cached;
}

export function getHistoryViewLazy(
  attempt = 0,
): LazyExoticComponent<HistoryViewComponent> {
  if (attempt <= 0) return HistoryViewLazy;
  let cached = historyViewRetryCache.get(attempt);
  if (!cached) {
    cached = createRetryableHistoryViewLazy();
    historyViewRetryCache.set(attempt, cached);
  }
  return cached;
}

export function getLeagueWireModalLazy(
  attempt = 0,
): LazyExoticComponent<LeagueWireModalComponent> {
  if (attempt <= 0) return LeagueWireModalLazy;
  let cached = leagueWireModalRetryCache.get(attempt);
  if (!cached) {
    cached = createRetryableLeagueWireModalLazy();
    leagueWireModalRetryCache.set(attempt, cached);
  }
  return cached;
}

export function getFrontOfficeViewLazy(
  attempt = 0,
): LazyExoticComponent<FrontOfficeViewComponent> {
  if (attempt <= 0) return FrontOfficeViewLazy;
  let cached = frontOfficeViewRetryCache.get(attempt);
  if (!cached) {
    cached = createRetryableFrontOfficeViewLazy();
    frontOfficeViewRetryCache.set(attempt, cached);
  }
  return cached;
}

export function getBallparkViewLazy(
  attempt = 0,
): LazyExoticComponent<BallparkViewComponent> {
  if (attempt <= 0) return BallparkViewLazy;
  let cached = ballparkViewRetryCache.get(attempt);
  if (!cached) {
    cached = createRetryableBallparkViewLazy();
    ballparkViewRetryCache.set(attempt, cached);
  }
  return cached;
}

export function getNegotiationModalLazy(
  attempt = 0,
): LazyExoticComponent<NegotiationModalComponent> {
  if (attempt <= 0) return NegotiationModalLazy;
  let cached = negotiationModalRetryCache.get(attempt);
  if (!cached) {
    cached = createRetryableNegotiationModalLazy();
    negotiationModalRetryCache.set(attempt, cached);
  }
  return cached;
}

export function preloadLazyViews(): void {
  void loadDraftView().catch(() => {});
  void loadHistoryView().catch(() => {});
  void loadLeagueWireModal().catch(() => {});
  void loadFrontOfficeView().catch(() => {});
  void loadBallparkView().catch(() => {});
  void loadNegotiationModal().catch(() => {});
}

/*
 * Instant static-import revert block:
 * Comment out the React.lazy exports above and uncomment the lines below:
 *
 * export { DraftView as DraftViewLazy } from './components/DraftView';
 * export { HistoryView as HistoryViewLazy } from './components/HistoryView';
 * export { LeagueWireModal as LeagueWireModalLazy } from './components/LeagueWireView';
 * export { FrontOfficeView as FrontOfficeViewLazy } from './components/FranchiseViews';
 * export { BallparkView as BallparkViewLazy } from './components/FranchiseViews';
 * export { NegotiationModal as NegotiationModalLazy } from './components/FranchiseShared';
 */
