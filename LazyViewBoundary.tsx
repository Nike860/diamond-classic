import {RotateCw, Shield, X} from 'lucide-react';
import React from 'react';
import {THEME} from '../constants';
import {gameAudio} from '../utils/helper';

export interface ErrorBoundaryProps {
  viewName?: string;
  asModal?: boolean;
  onRetry?: (nextAttempt: number) => void;
  onClose?: () => void;
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  retryCount: number;
}

/**
 * Reusable React ErrorBoundary for lazily loaded dashboard views.
 * Catches render and dynamic-import failures and renders a dark-slate THEME
 * error card inside the existing workspace layout with a working Retry action.
 */
export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {hasError: false, retryCount: 0};
  }

  static getDerivedStateFromError(): Partial<ErrorBoundaryState> {
    return {hasError: true};
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error(
      `[LazyViewBoundary] Failed to render ${this.props.viewName ?? 'view'}:`,
      error,
      info.componentStack,
    );
  }

  private handleRetry = (): void => {
    gameAudio.playCrispClick();
    const nextAttempt = this.state.retryCount + 1;
    this.props.onRetry?.(nextAttempt);
    this.setState({hasError: false, retryCount: nextAttempt});
  };

  private handleClose = (): void => {
    gameAudio.playCrispClick();
    this.props.onClose?.();
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const title = this.props.viewName
      ? `Could not load ${this.props.viewName}`
      : 'Could not load view';

    if (this.props.asModal) {
      return (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          data-playground-modal="true"
          data-testid="lazy-modal-error-overlay"
          className="fixed inset-0 z-50 overflow-y-auto touch-auto bg-black/75 backdrop-blur-[2px]"
          onClick={this.props.onClose ? this.handleClose : undefined}>
          <div className="min-h-full flex flex-col items-center p-4">
            <div
              role="alert"
              data-testid="lazy-view-error-card"
              className="m-auto w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto rounded-2xl border p-5 [@media(max-height:450px)]:p-3 shadow-2xl flex flex-col items-center text-center gap-3 [@media(max-height:450px)]:gap-2"
              style={{
                backgroundColor: THEME.cardBg,
                borderColor: THEME.crimsonBorder,
                color: THEME.inkPrimary,
              }}
              onClick={(e) => e.stopPropagation()}>
              {this.props.onClose && (
                <div className="w-full flex justify-end -mb-2">
                  <button
                    type="button"
                    data-testid="lazy-modal-error-close-x"
                    onClick={this.handleClose}
                    aria-label={`Close ${this.props.viewName ?? 'modal'}`}
                    className="min-w-[38px] min-h-[38px] rounded-xl border flex items-center justify-center hover:bg-[#1C2C3D]"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderHairline,
                      color: THEME.inkPrimary,
                    }}>
                    <X size={16} />
                  </button>
                </div>
              )}

              <div
                className="w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 [@media(max-height:450px)]:hidden"
                style={{
                  backgroundColor: THEME.crimsonSoft,
                  borderColor: THEME.crimsonBorder,
                  color: THEME.crimson,
                }}>
                <Shield size={20} />
              </div>

              <div className="max-w-sm space-y-1">
                <div
                  className="text-[10px] font-mono font-extrabold uppercase tracking-[0.18em]"
                  style={{color: THEME.crimson}}>
                  VIEW LOAD ERROR
                </div>
                <h3
                  className="text-xl sm:text-2xl [@media(max-height:450px)]:text-lg font-extrabold uppercase tracking-wide leading-tight"
                  style={{
                    fontFamily: THEME.fontDisplay,
                    color: THEME.inkPrimary,
                  }}>
                  {title}
                </h3>
                <p
                  className="text-xs sm:text-sm leading-relaxed"
                  style={{color: THEME.inkSecondary}}>
                  The module failed to load. Check your connection and tap Retry
                  to try again.
                </p>
              </div>

              <div className="w-full grid grid-cols-1 [@media(max-height:450px)]:grid-cols-2 sm:grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  data-testid="lazy-view-retry-button"
                  onClick={this.handleRetry}
                  className="w-full px-4 py-2.5 min-h-[48px] [@media(max-height:450px)]:min-h-[44px] rounded-xl font-extrabold text-xs sm:text-sm uppercase tracking-wider inline-flex items-center justify-center gap-2 shadow-sm transition-opacity hover:opacity-95 active:scale-[0.98]"
                  style={{
                    backgroundColor: THEME.emerald,
                    color: '#0A1118',
                  }}>
                  <RotateCw size={15} className="shrink-0" />
                  <span>Retry</span>
                </button>
                {this.props.onClose && (
                  <button
                    type="button"
                    data-testid="lazy-modal-error-close-button"
                    onClick={this.handleClose}
                    className="w-full px-4 py-2.5 min-h-[48px] [@media(max-height:450px)]:min-h-[44px] rounded-xl border font-bold text-xs sm:text-sm uppercase tracking-wider inline-flex items-center justify-center hover:bg-[#1C2C3D] transition-colors"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderStrong,
                      color: THEME.inkPrimary,
                    }}>
                    Close
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      );
    }

    return (
      <section
        role="alert"
        data-testid="lazy-view-error-card"
        className="rounded-2xl border p-6 sm:p-8 shadow-lg flex flex-col items-center justify-center text-center gap-4 min-h-[240px]"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.crimsonBorder,
          color: THEME.inkPrimary,
        }}>
        <div
          className="w-12 h-12 rounded-xl border flex items-center justify-center shrink-0"
          style={{
            backgroundColor: THEME.crimsonSoft,
            borderColor: THEME.crimsonBorder,
            color: THEME.crimson,
          }}>
          <Shield size={22} />
        </div>

        <div className="max-w-md space-y-1.5">
          <div
            className="text-[10px] font-mono font-extrabold uppercase tracking-[0.18em]"
            style={{color: THEME.crimson}}>
            VIEW LOAD ERROR
          </div>
          <h3
            className="text-xl sm:text-2xl font-extrabold uppercase tracking-wide leading-tight"
            style={{
              fontFamily: THEME.fontDisplay,
              color: THEME.inkPrimary,
            }}>
            {title}
          </h3>
          <p
            className="text-xs sm:text-sm leading-relaxed"
            style={{color: THEME.inkSecondary}}>
            The module failed to load. Check your connection and tap Retry to
            try loading this section again.
          </p>
        </div>

        <button
          type="button"
          data-testid="lazy-view-retry-button"
          onClick={this.handleRetry}
          className="px-5 py-2.5 min-h-[44px] rounded-xl font-extrabold text-xs sm:text-sm uppercase tracking-wider inline-flex items-center justify-center gap-2 shadow-sm transition-opacity hover:opacity-95 active:scale-[0.98]"
          style={{
            backgroundColor: THEME.emerald,
            color: '#0A1118',
          }}>
          <RotateCw size={15} className="shrink-0" />
          <span>Retry</span>
        </button>
      </section>
    );
  }
}

/**
 * Dark-slate THEME-styled Suspense fallback rendered inside the existing
 * workspace layout while a lazy view chunk loads.
 */
export function LazyViewFallback({
  label = 'Loading View...',
}: {
  label?: string;
}) {
  return (
    <section
      role="status"
      aria-live="polite"
      aria-busy="true"
      data-testid="lazy-view-fallback"
      className="rounded-2xl border p-5 sm:p-6 shadow-lg space-y-4 min-h-[240px]"
      style={{
        backgroundColor: THEME.cardBg,
        borderColor: THEME.borderHairline,
        color: THEME.inkPrimary,
      }}>
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="w-5 h-5 rounded-full border-2 animate-spin shrink-0"
          style={{
            borderColor: THEME.borderStrong,
            borderTopColor: THEME.emerald,
          }}
        />
        <div className="min-w-0">
          <div
            className="text-[10px] font-mono font-bold uppercase tracking-[0.18em]"
            style={{color: THEME.inkMuted}}>
            DIAMOND LEDGER
          </div>
          <div
            className="text-sm sm:text-base font-bold tracking-tight"
            style={{color: THEME.inkPrimary}}>
            {label}
          </div>
        </div>
      </div>

      <div className="space-y-2.5 animate-pulse" aria-hidden="true">
        <div
          className="h-10 rounded-xl border"
          style={{
            backgroundColor: THEME.surfaceRecessed,
            borderColor: THEME.borderHairline,
          }}
        />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div
            className="h-24 rounded-xl border"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
            }}
          />
          <div
            className="h-24 rounded-xl border"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
            }}
          />
          <div
            className="h-24 rounded-xl border"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
            }}
          />
        </div>
      </div>
    </section>
  );
}

/**
 * Compact dark-slate THEME-styled Suspense fallback for lazily loaded modals.
 * Matches existing modal convention (`data-playground-modal="true"`, `z-50`
 * strictly below the `z-[9999]` simulation overlay).
 */
export function LazyModalFallback({
  label = 'Loading...',
  onClose,
}: {
  label?: string;
  onClose?: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-busy="true"
      aria-label={label}
      data-playground-modal="true"
      data-testid="lazy-modal-fallback"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-[2px]"
      onClick={onClose}>
      <div
        role="status"
        aria-live="polite"
        className="w-full max-w-xs max-h-[calc(100dvh-16px)] overflow-y-auto rounded-2xl border p-4 [@media(max-height:450px)]:p-3 shadow-2xl flex items-center justify-between gap-3"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderStrong,
          color: THEME.inkPrimary,
        }}
        onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 min-w-0">
          <span
            aria-hidden="true"
            className="w-5 h-5 rounded-full border-2 animate-spin shrink-0"
            style={{
              borderColor: THEME.borderStrong,
              borderTopColor: THEME.emerald,
            }}
          />
          <div className="min-w-0">
            <div
              className="text-[10px] font-mono font-bold uppercase tracking-[0.18em] truncate"
              style={{color: THEME.inkMuted}}>
              DIAMOND LEDGER
            </div>
            <div
              className="text-sm font-bold tracking-tight truncate"
              style={{color: THEME.inkPrimary}}>
              {label}
            </div>
          </div>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={() => {
              gameAudio.playCrispClick();
              onClose();
            }}
            aria-label="Cancel loading"
            className="min-w-[36px] min-h-[36px] rounded-xl border flex items-center justify-center hover:bg-[#1C2C3D] shrink-0"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
              color: THEME.inkPrimary,
            }}>
            <X size={15} />
          </button>
        )}
      </div>
    </div>
  );
}
