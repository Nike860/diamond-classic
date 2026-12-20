import {X} from 'lucide-react';
import React, {useEffect, useState} from 'react';
import {THEME} from '../constants';
import {gameAudio} from '../utils/helper';
import {
  getOrderedColumnsForTable,
  isTableCustomized,
  ROSTER_TABLE_TITLES,
  RosterTableColumnPrefs,
  RosterTableKey,
} from '../utils/rosterColumns';

function EyeIcon({visible}: {visible: boolean}) {
  if (visible) {
    return (
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true">
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
    );
  }
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true">
      <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
      <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c6.5 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
      <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3.5 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
      <line x1="2" x2="22" y1="2" y2="22" />
    </svg>
  );
}

export function ColumnsSlidersIcon({size = 13}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0">
      <line x1="4" x2="20" y1="6" y2="6" />
      <line x1="4" x2="20" y1="12" y2="12" />
      <line x1="4" x2="20" y1="18" y2="18" />
      <circle cx="9" cy="6" r="2.2" fill="currentColor" />
      <circle cx="15" cy="12" r="2.2" fill="currentColor" />
      <circle cx="10" cy="18" r="2.2" fill="currentColor" />
    </svg>
  );
}

export function RosterColumnsModal({
  tableKey,
  prefs,
  onMoveColumn,
  onSwapColumns,
  onToggleVisibility,
  onResetDefault,
  onClose,
}: {
  tableKey: RosterTableKey;
  prefs: RosterTableColumnPrefs;
  onMoveColumn: (colId: string, direction: -1 | 1) => void;
  onSwapColumns: (colAId: string, colBId: string) => void;
  onToggleVisibility: (colId: string) => void;
  onResetDefault: () => void;
  onClose: () => void;
}) {
  const [selectedSwapId, setSelectedSwapId] = useState<string | null>(null);

  useEffect(() => {
    setSelectedSwapId(null);
  }, [tableKey]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        gameAudio.playCrispClick();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  const orderedCols = getOrderedColumnsForTable(tableKey, prefs);
  const hiddenSet = new Set(prefs.hidden);
  const visibleCount = orderedCols.filter((c) => !hiddenSet.has(c.id)).length;
  const customized = isTableCustomized(tableKey, prefs);
  const selectedCol = selectedSwapId
    ? orderedCols.find((c) => c.id === selectedSwapId) ?? null
    : null;

  const handleRowTap = (colId: string) => {
    if (!selectedSwapId) {
      gameAudio.playCrispClick();
      setSelectedSwapId(colId);
      return;
    }
    if (selectedSwapId === colId) {
      gameAudio.playCrispClick();
      setSelectedSwapId(null);
      return;
    }
    onSwapColumns(selectedSwapId, colId);
    setSelectedSwapId(null);
    gameAudio.playConfirmSelect();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ROSTER_TABLE_TITLES[tableKey]}
      data-testid="roster-columns-modal"
      data-playground-modal="true"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm overflow-y-auto touch-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          gameAudio.playCrispClick();
          onClose();
        }
      }}>
      <div
        className="min-h-full flex flex-col items-center p-2.5 sm:p-4"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            gameAudio.playCrispClick();
            onClose();
          }
        }}>
        <div
          className="m-auto max-w-md w-full max-h-[82dvh] [@media(max-height:450px)]:max-h-[calc(100dvh-16px)] flex flex-col rounded-2xl border shadow-2xl overflow-hidden"
          style={{
            backgroundColor: THEME.cardBg,
            borderColor: THEME.borderStrong,
            color: THEME.inkPrimary,
          }}>
          {/* Modal Header */}
          <div
            className="shrink-0 px-3.5 sm:px-4 py-3 [@media(max-height:450px)]:py-2 border-b flex items-center justify-between gap-2"
            style={{
              backgroundColor: THEME.headerBg,
              borderColor: THEME.borderHairline,
            }}>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <ColumnsSlidersIcon size={14} />
                <h2
                  data-testid="roster-columns-modal-title"
                  className="text-sm sm:text-base font-extrabold uppercase tracking-wider truncate"
                  style={{fontFamily: THEME.fontDisplay}}>
                  {ROSTER_TABLE_TITLES[tableKey]}
                </h2>
              </div>
              <p
                className="text-[11px] mt-0.5 truncate"
                style={{color: THEME.inkSecondary}}>
                {visibleCount} of {orderedCols.length} visible · Tap two rows to
                swap or use ↑ / ↓
              </p>
            </div>
            <button
              type="button"
              data-testid="roster-columns-modal-close"
              aria-label="Close column customization"
              onClick={() => {
                gameAudio.playCrispClick();
                onClose();
              }}
              className="w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 hover:bg-[#1C2C3D] transition-colors"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: THEME.inkSecondary,
              }}>
              <X size={16} />
            </button>
          </div>

          {/* Active Tap-to-Swap Banner */}
          {selectedCol && (
            <div
              data-testid="roster-columns-swap-banner"
              className="shrink-0 px-3.5 py-2 border-b flex items-center justify-between gap-2 text-xs font-bold"
              style={{
                backgroundColor: 'var(--team-hero-to, #122334)',
                borderColor: 'var(--team-accent, #10B981)',
              }}>
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="px-1.5 py-0.5 rounded font-mono text-[10px] font-extrabold shrink-0"
                  style={{
                    backgroundColor: 'var(--team-accent, #10B981)',
                    color: '#0A1118',
                  }}>
                  {selectedCol.label}
                </span>
                <span className="truncate text-[#F3F7FB]">
                  Tap another column to swap positions
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setSelectedSwapId(null);
                }}
                className="px-2 py-1 min-h-[28px] rounded-md border text-[11px] font-bold hover:bg-[#1C2C3D] shrink-0"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderStrong,
                  color: THEME.inkPrimary,
                }}>
                Cancel
              </button>
            </div>
          )}

          {/* Scrollable Column List */}
          <div
            data-testid="roster-columns-modal-list"
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-auto p-2.5 sm:p-3 space-y-1.5">
            {orderedCols.map((col, idx) => {
              const isHidden = hiddenSet.has(col.id);
              const isSelected = selectedSwapId === col.id;
              const isLastVisible = !isHidden && visibleCount <= 1;
              const isFirst = idx === 0;
              const isLast = idx === orderedCols.length - 1;

              return (
                <div
                  key={col.id}
                  data-testid={`roster-col-row-${col.id}`}
                  className="rounded-xl border px-2.5 py-1.5 flex items-center justify-between gap-2 transition-colors"
                  style={{
                    backgroundColor: isSelected
                      ? 'var(--team-hero-to, #132535)'
                      : isHidden
                        ? '#0D151F'
                        : THEME.surfaceRecessed,
                    borderColor: isSelected
                      ? 'var(--team-accent, #10B981)'
                      : THEME.borderHairline,
                    boxShadow: isSelected
                      ? 'inset 0 0 0 1px var(--team-accent, #10B981)'
                      : undefined,
                    opacity: isHidden && !isSelected ? 0.65 : 1,
                  }}>
                  {/* Tap-to-Swap Hit Area */}
                  <button
                    type="button"
                    data-testid={`roster-col-swap-${col.id}`}
                    aria-pressed={isSelected}
                    onClick={() => handleRowTap(col.id)}
                    className="flex-1 min-w-0 min-h-[34px] flex items-center gap-2 text-left rounded-lg focus:outline-none">
                    <span
                      className="min-w-[26px] px-1 py-0.5 rounded text-[10px] font-mono font-bold tabular-nums text-center shrink-0 border"
                      style={{
                        backgroundColor: isSelected
                          ? 'var(--team-accent, #10B981)'
                          : THEME.cardBg,
                        borderColor: isSelected
                          ? 'var(--team-accent, #10B981)'
                          : THEME.borderHairline,
                        color: isSelected ? '#0A1118' : THEME.inkMuted,
                      }}>
                      #{idx + 1}
                    </span>
                    <span
                      className="min-w-[54px] px-1.5 py-0.5 rounded text-[11px] font-mono font-extrabold text-center shrink-0 border"
                      style={{
                        backgroundColor: THEME.cardBg,
                        borderColor: isSelected
                          ? 'var(--team-accent, #10B981)'
                          : THEME.borderStrong,
                        color: isHidden ? THEME.inkMuted : THEME.inkPrimary,
                      }}>
                      {col.label}
                    </span>
                    <span
                      className={`text-xs font-medium truncate ${isHidden ? 'line-through' : ''}`}
                      style={{
                        color: isHidden ? THEME.inkMuted : THEME.inkSecondary,
                      }}>
                      {col.fullName}
                    </span>
                  </button>

                  {/* Visibility & Tactile ↑ / ↓ Controls */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      data-testid={`roster-col-toggle-${col.id}`}
                      disabled={isLastVisible}
                      aria-label={
                        isHidden
                          ? `Show ${col.fullName} column`
                          : `Hide ${col.fullName} column`
                      }
                      title={
                        isLastVisible
                          ? 'At least 1 stat column must remain visible'
                          : isHidden
                            ? `Show ${col.label}`
                            : `Hide ${col.label}`
                      }
                      onClick={(e) => {
                        e.stopPropagation();
                        if (isLastVisible) {
                          gameAudio.playErrorBuzz();
                          return;
                        }
                        gameAudio.playCrispClick();
                        onToggleVisibility(col.id);
                      }}
                      className="min-h-[34px] min-w-[34px] px-1.5 rounded-lg border flex items-center justify-center transition-colors disabled:opacity-35 hover:bg-[#1C2C3D]"
                      style={{
                        backgroundColor: isHidden
                          ? '#0E1722'
                          : THEME.cardBg,
                        borderColor: isHidden
                          ? THEME.borderHairline
                          : THEME.borderStrong,
                        color: isHidden ? THEME.inkMuted : THEME.emerald,
                      }}>
                      <EyeIcon visible={!isHidden} />
                    </button>

                    <button
                      type="button"
                      data-testid={`roster-col-up-${col.id}`}
                      disabled={isFirst}
                      aria-label={`Move ${col.fullName} up`}
                      title="Move up"
                      onClick={(e) => {
                        e.stopPropagation();
                        gameAudio.playCrispClick();
                        onMoveColumn(col.id, -1);
                      }}
                      className="min-h-[34px] min-w-[34px] rounded-lg border text-xs font-extrabold flex items-center justify-center transition-colors disabled:opacity-30 hover:bg-[#1C2C3D] active:scale-95"
                      style={{
                        backgroundColor: THEME.cardBg,
                        borderColor: THEME.borderStrong,
                        color: THEME.inkPrimary,
                      }}>
                      ↑
                    </button>

                    <button
                      type="button"
                      data-testid={`roster-col-down-${col.id}`}
                      disabled={isLast}
                      aria-label={`Move ${col.fullName} down`}
                      title="Move down"
                      onClick={(e) => {
                        e.stopPropagation();
                        gameAudio.playCrispClick();
                        onMoveColumn(col.id, 1);
                      }}
                      className="min-h-[34px] min-w-[34px] rounded-lg border text-xs font-extrabold flex items-center justify-center transition-colors disabled:opacity-30 hover:bg-[#1C2C3D] active:scale-95"
                      style={{
                        backgroundColor: THEME.cardBg,
                        borderColor: THEME.borderStrong,
                        color: THEME.inkPrimary,
                      }}>
                      ↓
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Sticky Footer Actions */}
          <div
            className="shrink-0 px-3.5 sm:px-4 py-2.5 border-t flex items-center justify-between gap-2"
            style={{
              backgroundColor: THEME.headerBg,
              borderColor: THEME.borderHairline,
            }}>
            <button
              type="button"
              data-testid="roster-columns-reset-btn"
              onClick={() => {
                setSelectedSwapId(null);
                onResetDefault();
                gameAudio.playConfirmSelect();
              }}
              className="min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors hover:bg-[#1C2C3D]"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: customized
                  ? THEME.borderStrong
                  : THEME.borderHairline,
                color: customized ? THEME.inkPrimary : THEME.inkMuted,
              }}>
              Reset Default
            </button>
            <button
              type="button"
              data-testid="roster-columns-done-btn"
              onClick={() => {
                gameAudio.playConfirmSelect();
                onClose();
              }}
              className="min-h-[40px] px-5 py-1.5 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-opacity hover:opacity-95 shadow-md"
              style={{
                backgroundColor: '#EDF4FC',
                color: '#0A1118',
              }}>
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
