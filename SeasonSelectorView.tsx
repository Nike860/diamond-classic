import {
  Clock,
  HelpCircle,
  Play,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import React, {useEffect, useMemo, useState} from 'react';
import {formatPct} from '../baseballEngine';
import {
  DivisionName,
  FRANCHISE_BLUEPRINTS,
  FranchiseBlueprint,
  getContrastText,
  LeagueId,
  resolveTeamPalette,
  SEASON_YEAR,
  THEME,
} from '../constants';
import {
  CorruptedSlotMap,
  defaultSaveNameForClub,
  formatLastSavedTimestamp,
  SAVE_SLOT_IDS,
  SaveSlotId,
  SaveSlotIndex,
  SaveSlotMetadata,
} from '../saveSlotsStorage';
import {gameAudio} from '../utils/helper';
import {HexClubCrest, SquareClubBadge} from './ClubBadges';
import {DiamondCrestSvg, SafeAssetImage} from './DashboardModals';
import {TransferArrowsSvg} from './SaveBackupModal';

interface SeasonSelectorViewProps {
  slotIndex: SaveSlotIndex;
  corruptedSlots: CorruptedSlotMap;
  loadErrorSlot: SaveSlotId | null;
  onClearLoadError: () => void;
  onContinueSlot: (slotId: SaveSlotId) => void | Promise<void>;
  onLaunchNewSeason: (
    slotId: SaveSlotId,
    clubId: string,
    saveName: string,
  ) => void;
  onRenameSlot: (slotId: SaveSlotId, newName: string) => void;
  onDeleteSlot: (slotId: SaveSlotId) => void | Promise<void>;
  onExportSlot: (slotId: SaveSlotId) => void | Promise<void>;
  onOpenImportModal: (preferredSlotId?: SaveSlotId) => void;
  onOpenHowToPlay: () => void;
}

function phaseBadgeColors(phaseLabel: string): {
  bg: string;
  text: string;
  border: string;
} {
  switch (phaseLabel) {
    case 'Postseason':
      return {
        bg: THEME.goldSoft,
        text: THEME.gold,
        border: THEME.goldBorder,
      };
    case 'All-Star Break':
      return {
        bg: THEME.goldSoft,
        text: THEME.gold,
        border: THEME.goldBorder,
      };
    case 'Draft Day':
      return {
        bg: THEME.emeraldSoft,
        text: THEME.emerald,
        border: THEME.emeraldBorder,
      };
    case 'Offseason':
      return {
        bg: THEME.infoBg,
        text: THEME.infoText,
        border: THEME.infoBorder,
      };
    case 'Regular Season':
    default:
      return {
        bg: THEME.surfaceRecessed,
        text: THEME.inkSecondary,
        border: THEME.borderHairline,
      };
  }
}

export function SeasonSelectorView({
  slotIndex,
  corruptedSlots,
  loadErrorSlot,
  onClearLoadError,
  onContinueSlot,
  onLaunchNewSeason,
  onRenameSlot,
  onDeleteSlot,
  onExportSlot,
  onOpenImportModal,
  onOpenHowToPlay,
}: SeasonSelectorViewProps) {
  const [renamingSlotId, setRenamingSlotId] = useState<SaveSlotId | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [renameError, setRenameError] = useState('');
  const [confirmDeleteSlotId, setConfirmDeleteSlotId] =
    useState<SaveSlotId | null>(null);
  const [setupSlotId, setSetupSlotId] = useState<SaveSlotId | null>(null);

  const activeCount = useMemo(
    () => SAVE_SLOT_IDS.filter((id) => slotIndex[id] !== null).length,
    [slotIndex],
  );

  const beginRename = (meta: SaveSlotMetadata) => {
    gameAudio.playCrispClick();
    setConfirmDeleteSlotId(null);
    setRenamingSlotId(meta.slotId);
    setRenameDraft(meta.saveName);
    setRenameError('');
  };

  const commitRename = (slotId: SaveSlotId) => {
    const trimmed = renameDraft.replace(/\s+/g, ' ').trim();
    if (!trimmed) {
      setRenameError('Enter a save name.');
      gameAudio.playErrorBuzz();
      return;
    }
    onRenameSlot(slotId, trimmed);
    setRenamingSlotId(null);
    setRenameDraft('');
    setRenameError('');
  };

  const cancelRename = () => {
    setRenamingSlotId(null);
    setRenameDraft('');
    setRenameError('');
  };

  return (
    <div
      data-testid="season-selector-screen"
      className="relative z-10 flex-1 min-h-0 w-full flex flex-col overflow-hidden"
      style={{backgroundColor: THEME.paperBg, color: THEME.inkPrimary}}>
      {/* Sleek Dark Single-Row Compact Header Bar */}
      <header
        className="w-full max-w-full overflow-x-hidden flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-2.5 sm:px-4 py-2 border-b backdrop-blur-md shrink-0"
        style={{
          backgroundColor: 'rgba(13, 21, 30, 0.96)',
          borderColor: THEME.borderHairline,
        }}>
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <SafeAssetImage
            src="assets/images/league_emblem.png"
            alt="Diamond Ledger"
            className="w-7 h-8 object-contain shrink-0"
            fallback={<DiamondCrestSvg size={28} />}
          />
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 min-w-0">
            <h1
              className="text-lg sm:text-xl font-extrabold uppercase tracking-tight leading-none whitespace-nowrap"
              style={{
                fontFamily: THEME.fontDisplay,
                color: THEME.inkPrimary,
              }}>
              Diamond Ledger
            </h1>
            <span
              className="text-[10px] sm:text-xs font-mono uppercase tracking-widest whitespace-nowrap max-[400px]:hidden"
              style={{color: THEME.inkSecondary}}>
              Franchise Hub · 5 Save Slots
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0 shrink-0">
          <span
            className="px-2 py-1 rounded-lg border text-[10px] sm:text-xs font-mono font-semibold tabular-nums whitespace-nowrap max-[400px]:hidden"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
              color: THEME.emerald,
            }}>
            {activeCount}/5 Saved
          </span>
          <button
            type="button"
            data-testid="selector-import-save-btn"
            onClick={() => {
              gameAudio.playCrispClick();
              onOpenImportModal();
            }}
            aria-label="Import Franchise Save Backup"
            title="Import a JSON / Text franchise backup into any slot"
            className="min-w-[36px] min-h-[36px] px-2.5 rounded-xl border flex items-center justify-center gap-1.5 text-[10px] sm:text-xs font-bold transition-colors whitespace-nowrap shrink-0 hover:brightness-110"
            style={{
              backgroundColor: THEME.infoBg,
              borderColor: THEME.infoBorder,
              color: THEME.infoText,
            }}>
            <TransferArrowsSvg size={13} />
            <span>Import Save</span>
          </button>
          <button
            type="button"
            onClick={() => {
              gameAudio.playCrispClick();
              onOpenHowToPlay();
            }}
            aria-label="How to Play"
            className="min-w-[36px] min-h-[36px] px-2 sm:px-2.5 rounded-xl border flex items-center justify-center gap-1 text-[10px] sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 hover:bg-[#1A2838]"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
              color: THEME.inkPrimary,
            }}>
            <HelpCircle size={14} />
            <span className="max-[400px]:hidden">Guide</span>
          </button>
        </div>
      </header>

      {/* Fluid Edge-to-Edge Main Content — All 5 Slots Fit Cleanly Without Letterboxing */}
      <main className="flex-1 min-h-0 w-full overflow-y-auto overflow-x-hidden touch-auto">
        <div className="w-full max-w-[1680px] mx-auto px-2.5 sm:px-4 lg:px-5 py-2.5 sm:py-3.5 space-y-2.5">
          {/* Load Error Recovery Banner */}
          {loadErrorSlot !== null && (
            <div
              role="alert"
              className="rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
              style={{
                backgroundColor: THEME.crimsonSoft,
                borderColor: THEME.crimsonBorder,
                color: THEME.crimson,
              }}>
              <div className="text-xs font-semibold">
                Slot {loadErrorSlot}&apos;s saved data could not be restored
                from browser storage. Delete the slot or start a fresh season.
              </div>
              <button
                type="button"
                onClick={onClearLoadError}
                className="px-3 min-h-[36px] rounded-lg border text-xs font-bold shrink-0"
                style={{
                  backgroundColor: THEME.cardBg,
                  borderColor: THEME.crimsonBorder,
                  color: THEME.crimson,
                }}>
                Dismiss
              </button>
            </div>
          )}

          {/* Single Bordered 5-Slot Dark Franchise Ledger Panel */}
          <section
            aria-label="5 Franchise Save Slots"
            className="rounded-2xl border shadow-xl overflow-hidden"
            style={{
              backgroundColor: THEME.cardBg,
              borderColor: THEME.borderHairline,
            }}>
            {/* Slim Panel Header Strip */}
            <div
              className="px-3.5 py-2 border-b flex items-center"
              style={{
                backgroundColor: THEME.headerBg,
                borderColor: THEME.borderHairline,
              }}>
              <span
                className="text-[10px] font-mono font-bold uppercase tracking-widest"
                style={{color: THEME.emerald}}>
                Franchise Save Ledger
              </span>
            </div>

            <div
              className="grid grid-cols-1 lg:grid-cols-2 gap-px"
              style={{backgroundColor: THEME.borderHairline}}>
              {SAVE_SLOT_IDS.map((slotId, idx) => {
                const meta = slotIndex[slotId];
                const isCorrupted = Boolean(corruptedSlots[slotId]);
                const spanFullOnLg =
                  idx === SAVE_SLOT_IDS.length - 1 ? 'lg:col-span-2' : '';

                if (isCorrupted) {
                  return (
                    <article
                      key={slotId}
                      data-testid={`save-slot-corrupted-${slotId}`}
                      className={`px-3 sm:px-4 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 ${spanFullOnLg}`}
                      style={{
                        backgroundColor: '#1E1418',
                        borderColor: THEME.crimsonBorder,
                        boxShadow: `inset 4px 0 0 ${THEME.crimson}`,
                      }}>
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-8 h-7 rounded-lg border flex items-center justify-center text-[11px] font-mono font-bold shrink-0"
                          style={{
                            borderColor: THEME.crimsonBorder,
                            color: THEME.crimson,
                            backgroundColor: THEME.crimsonSoft,
                          }}>
                          #{slotId}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className="text-sm sm:text-base font-extrabold uppercase tracking-tight"
                              style={{
                                fontFamily: THEME.fontDisplay,
                                color: THEME.crimson,
                              }}>
                              Corrupted Save
                            </span>
                            <span
                              className="text-[10px] font-mono font-bold uppercase px-1.5 py-0.5 rounded border"
                              style={{
                                backgroundColor: THEME.crimsonSoft,
                                borderColor: THEME.crimsonBorder,
                                color: THEME.crimson,
                              }}>
                              Slot #{slotId} Unreadable
                            </span>
                          </div>
                          <p
                            className="text-[11px] leading-snug mt-0.5"
                            style={{color: THEME.inkSecondary}}>
                            Browser storage data in this slot could not be
                            parsed. Other slots remain unaffected.
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                        <button
                          type="button"
                          data-testid={`import-corrupted-slot-${slotId}`}
                          onClick={() => {
                            gameAudio.playCrispClick();
                            onOpenImportModal(slotId);
                          }}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 hover:brightness-110 whitespace-nowrap"
                          style={{
                            backgroundColor: THEME.infoBg,
                            borderColor: THEME.infoBorder,
                            color: THEME.infoText,
                          }}>
                          <TransferArrowsSvg size={13} />
                          <span>Import Backup</span>
                        </button>
                        <button
                          type="button"
                          data-testid={`clear-corrupted-slot-${slotId}`}
                          onClick={() => onDeleteSlot(slotId)}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold whitespace-nowrap"
                          style={{
                            backgroundColor: THEME.crimsonSoft,
                            borderColor: THEME.crimsonBorder,
                            color: THEME.crimson,
                          }}>
                          Clear Slot
                        </button>
                      </div>
                    </article>
                  );
                }

                if (!meta) {
                  return (
                    <article
                      key={slotId}
                      data-testid={`save-slot-card-${slotId}`}
                      className={`px-3 sm:px-4 py-2.5 transition-colors hover:bg-[#16222F] flex flex-wrap items-center justify-between gap-2 ${spanFullOnLg}`}
                      style={{
                        backgroundColor: THEME.cardBg,
                        borderColor: THEME.borderHairline,
                      }}>
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-8 h-7 rounded-lg border border-dashed flex items-center justify-center text-[11px] font-mono font-bold shrink-0"
                          style={{
                            borderColor: THEME.borderStrong,
                            color: THEME.inkMuted,
                            backgroundColor: THEME.surfaceRecessed,
                          }}>
                          #{slotId}
                        </span>
                        <span
                          className="text-xs sm:text-sm font-semibold truncate"
                          style={{color: THEME.inkSecondary}}>
                          Empty Save Slot
                        </span>
                        <span
                          className="hidden sm:inline text-[11px] font-mono"
                          style={{color: THEME.inkMuted}}>
                          · Season {SEASON_YEAR} Ready
                        </span>
                      </div>

                      <button
                        type="button"
                        data-testid={`start-new-slot-${slotId}`}
                        onClick={() => {
                          gameAudio.playConfirmSelect();
                          setRenamingSlotId(null);
                          setConfirmDeleteSlotId(null);
                          setSetupSlotId(slotId);
                        }}
                        className="min-h-[40px] px-3.5 py-1.5 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-opacity hover:opacity-95 shrink-0"
                        style={{
                          backgroundColor: '#EDF4FC',
                          color: '#0A1118',
                        }}>
                        <Sparkles size={14} />
                        <span>Start New Season</span>
                      </button>
                    </article>
                  );
                }

                const isRenaming = renamingSlotId === slotId;
                const isConfirmingDelete = confirmDeleteSlotId === slotId;
                const phaseStyle = phaseBadgeColors(meta.phaseLabel);
                const pct = formatPct(meta.wins, meta.losses);
                const pal = resolveTeamPalette({
                  id: meta.teamId,
                  code: meta.teamAbbr,
                  primaryColor: meta.primaryColor,
                  secondaryColor: meta.secondaryColor,
                  accentColor: meta.accentColor,
                  badgeBg: meta.badgeBg,
                  badgeText: meta.badgeText,
                  monogram: meta.monogram,
                });

                return (
                  <article
                    key={slotId}
                    data-testid={`save-slot-card-${slotId}`}
                    className={`px-3 sm:px-4 py-2.5 transition-colors hover:bg-[#16222F] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 ${spanFullOnLg}`}
                    style={{
                      backgroundColor: THEME.cardBg,
                      borderColor: THEME.borderHairline,
                      boxShadow: `inset 4px 0 0 ${pal.badgeBg}`,
                    }}>
                    {/* Left: Slot Badge + Club Hexagonal Crest + Save Name & Compact Inline Metadata */}
                    <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
                      <div className="flex items-center gap-2 shrink-0 pt-0.5 sm:pt-0">
                        <span
                          className="w-7 h-6 rounded-md border flex items-center justify-center text-[10px] font-mono font-bold"
                          style={{
                            backgroundColor: THEME.surfaceRecessed,
                            borderColor: THEME.borderHairline,
                            color: pal.accentColor,
                          }}>
                          #{slotId}
                        </span>
                        <HexClubCrest
                          team={{
                            id: meta.teamId,
                            code: meta.teamAbbr,
                            primaryColor: pal.primaryColor,
                            secondaryColor: pal.secondaryColor,
                            accentColor: pal.accentColor,
                            badgeBg: pal.badgeBg,
                            badgeText: pal.badgeText,
                            monogram: pal.monogram,
                          }}
                          size={34}
                        />
                      </div>

                      {isRenaming ? (
                        <div className="flex-1 min-w-0 flex flex-wrap items-center gap-1.5">
                          <label
                            htmlFor={`rename-slot-input-${slotId}`}
                            className="sr-only">
                            Rename Save Slot {slotId}
                          </label>
                          <input
                            id={`rename-slot-input-${slotId}`}
                            data-testid={`rename-input-slot-${slotId}`}
                            type="text"
                            value={renameDraft}
                            maxLength={42}
                            autoFocus
                            onChange={(e) => {
                              setRenameDraft(e.target.value);
                              if (renameError) setRenameError('');
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                commitRename(slotId);
                              } else if (e.key === 'Escape') {
                                e.preventDefault();
                                cancelRename();
                              }
                            }}
                            placeholder="Enter custom save name..."
                            className="flex-1 min-w-[160px] max-w-xs min-h-[38px] px-2.5 py-1 rounded-lg border text-xs sm:text-sm font-semibold focus:outline-none"
                            style={{
                              backgroundColor: THEME.paperBg,
                              borderColor: renameError
                                ? THEME.crimson
                                : pal.accentColor,
                              color: THEME.inkPrimary,
                            }}
                          />
                          <button
                            type="button"
                            data-testid={`save-rename-slot-${slotId}`}
                            onClick={() => commitRename(slotId)}
                            className="min-h-[38px] px-3 rounded-lg text-xs font-bold shrink-0"
                            style={{
                              backgroundColor: THEME.emerald,
                              color: '#0A1118',
                            }}>
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={cancelRename}
                            className="min-h-[38px] px-2.5 rounded-lg border text-xs font-bold hover:bg-[#1A2838] shrink-0"
                            style={{
                              backgroundColor: THEME.surfaceRecessed,
                              borderColor: THEME.borderStrong,
                              color: THEME.inkPrimary,
                            }}>
                            Cancel
                          </button>
                          {renameError && (
                            <span
                              className="w-full text-[11px] font-semibold"
                              style={{color: THEME.crimson}}>
                              {renameError}
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                            <h3
                              data-testid={`slot-name-${slotId}`}
                              className="text-base sm:text-lg font-extrabold uppercase leading-tight tracking-tight truncate max-w-full"
                              title={meta.saveName}
                              style={{
                                fontFamily: THEME.fontDisplay,
                                color: THEME.inkPrimary,
                              }}>
                              {meta.saveName}
                            </h3>
                            <span
                              className="text-[10px] font-mono font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border shrink-0"
                              style={{
                                backgroundColor: phaseStyle.bg,
                                borderColor: phaseStyle.border,
                                color: phaseStyle.text,
                              }}>
                              {meta.phaseLabel}
                            </span>
                          </div>

                          <div
                            className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] sm:text-xs font-mono tabular-nums leading-snug"
                            style={{color: THEME.inkSecondary}}>
                            <span
                              className="font-sans font-bold"
                              style={{color: pal.accentColor}}>
                              {meta.teamName}
                            </span>
                            <span
                              className="font-bold"
                              style={{color: THEME.inkPrimary}}>
                              ({meta.teamAbbr})
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{meta.seasonYear}</span>
                            <span aria-hidden="true">·</span>
                            <span>{meta.currentDateLabel}</span>
                            <span aria-hidden="true">·</span>
                            <span
                              className="font-bold"
                              style={{color: THEME.inkPrimary}}>
                              {meta.wins}–{meta.losses}
                            </span>
                            <span>({pct})</span>
                            <span aria-hidden="true">·</span>
                            <span
                              className="inline-flex items-center gap-0.5 font-semibold"
                              style={{
                                color:
                                  meta.championships > 0
                                    ? THEME.gold
                                    : THEME.inkSecondary,
                              }}>
                              <Trophy
                                size={11}
                                color={
                                  meta.championships > 0
                                    ? THEME.gold
                                    : THEME.inkMuted
                                }
                              />
                              {meta.championships}{' '}
                              {meta.championships === 1 ? 'Title' : 'Titles'}
                            </span>
                            <span
                              aria-hidden="true"
                              className="hidden sm:inline">
                              ·
                            </span>
                            <span
                              className="inline-flex items-center gap-1"
                              style={{color: THEME.inkMuted}}>
                              <Clock size={10} className="shrink-0" />
                              Saved {formatLastSavedTimestamp(meta.lastSavedAt)}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Right: Inline Action Buttons / Two-Step Delete Confirmation */}
                    {!isRenaming && (
                      <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                        {isConfirmingDelete ? (
                          <div
                            className="flex flex-wrap items-center justify-end gap-1.5 rounded-xl border px-2 py-1"
                            style={{
                              backgroundColor: THEME.crimsonSoft,
                              borderColor: THEME.crimsonBorder,
                            }}>
                            <span
                              className="text-[11px] font-bold px-1 whitespace-nowrap"
                              style={{color: THEME.crimson}}>
                              Clear #{slotId}?
                            </span>
                            <button
                              type="button"
                              data-testid={`confirm-delete-slot-${slotId}`}
                              onClick={() => {
                                onDeleteSlot(slotId);
                                setConfirmDeleteSlotId(null);
                              }}
                              className="min-h-[38px] px-3 rounded-lg font-bold text-xs text-white whitespace-nowrap"
                              style={{backgroundColor: '#DC2626'}}>
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                gameAudio.playCrispClick();
                                setConfirmDeleteSlotId(null);
                              }}
                              className="min-h-[38px] px-2.5 rounded-lg border font-bold text-xs hover:bg-[#1A2838] whitespace-nowrap"
                              style={{
                                backgroundColor: THEME.cardBg,
                                borderColor: THEME.borderStrong,
                                color: THEME.inkPrimary,
                              }}>
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              data-testid={`continue-slot-${slotId}`}
                              onClick={() => onContinueSlot(slotId)}
                              className="flex-1 md:flex-none min-h-[38px] px-3.5 py-1.5 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-opacity hover:opacity-95 whitespace-nowrap"
                              style={{
                                backgroundColor: pal.badgeBg,
                                color: getContrastText(pal.badgeBg),
                              }}>
                              <Play size={13} fill="currentColor" />
                              <span>Continue</span>
                            </button>
                            <button
                              type="button"
                              data-testid={`export-slot-${slotId}`}
                              onClick={() => {
                                gameAudio.playCrispClick();
                                onExportSlot(slotId);
                              }}
                              title={`Export Slot #${slotId} as JSON Backup`}
                              className="min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1 hover:brightness-110 transition-colors whitespace-nowrap"
                              style={{
                                backgroundColor: THEME.infoBg,
                                borderColor: THEME.infoBorder,
                                color: THEME.infoText,
                              }}>
                              <TransferArrowsSvg size={12} />
                              <span>Export</span>
                            </button>
                            <button
                              type="button"
                              data-testid={`rename-slot-${slotId}`}
                              onClick={() => beginRename(meta)}
                              className="min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs font-bold hover:bg-[#1A2838] transition-colors whitespace-nowrap"
                              style={{
                                backgroundColor: THEME.surfaceRecessed,
                                borderColor: THEME.borderHairline,
                                color: THEME.inkPrimary,
                              }}>
                              Rename
                            </button>
                            <button
                              type="button"
                              data-testid={`delete-slot-${slotId}`}
                              onClick={() => {
                                gameAudio.playCrispClick();
                                setRenamingSlotId(null);
                                setConfirmDeleteSlotId(slotId);
                              }}
                              className="min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors hover:bg-[#2E171C] whitespace-nowrap"
                              style={{
                                backgroundColor: THEME.crimsonSoft,
                                borderColor: THEME.crimsonBorder,
                                color: THEME.crimson,
                              }}>
                              Delete
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        </div>
      </main>

      {/* Compact Dark New Season Setup Modal */}
      {setupSlotId !== null && (
        <NewSeasonSetupModal
          slotId={setupSlotId}
          onLaunch={(clubId, saveName) => {
            const targetSlot = setupSlotId;
            setSetupSlotId(null);
            onLaunchNewSeason(targetSlot, clubId, saveName);
          }}
          onClose={() => {
            gameAudio.playCrispClick();
            setSetupSlotId(null);
          }}
        />
      )}
    </div>
  );
}

// ============================================================================
// COMPACT DARK NEW SEASON SETUP MODAL (CUSTOM SAVE NAME + 30-CLUB DIRECTORY)
// ============================================================================

function NewSeasonSetupModal({
  slotId,
  onLaunch,
  onClose,
}: {
  slotId: SaveSlotId;
  onLaunch: (clubId: string, saveName: string) => void;
  onClose: () => void;
}) {
  const defaultClub = FRANCHISE_BLUEPRINTS[0];
  const [leagueTab, setLeagueTab] = useState<'ALL' | LeagueId>('ALL');
  const [selectedClubId, setSelectedClubId] = useState<string>(defaultClub.id);
  const [saveName, setSaveName] = useState<string>(() =>
    defaultSaveNameForClub(defaultClub.city, defaultClub.mascot),
  );
  const [hasCustomName, setHasCustomName] = useState(false);
  const [nameError, setNameError] = useState('');

  const selectedClub: FranchiseBlueprint = useMemo(
    () =>
      FRANCHISE_BLUEPRINTS.find((b) => b.id === selectedClubId) ??
      FRANCHISE_BLUEPRINTS[0],
    [selectedClubId],
  );

  const divisionSections: Array<{league: LeagueId; division: DivisionName}> =
    useMemo(() => {
      const divs: DivisionName[] = ['North', 'Central', 'South'];
      const leagues: LeagueId[] =
        leagueTab === 'ALL' ? ['East', 'West'] : [leagueTab];
      const out: Array<{league: LeagueId; division: DivisionName}> = [];
      for (const lg of leagues) {
        for (const dv of divs) {
          out.push({league: lg, division: dv});
        }
      }
      return out;
    }, [leagueTab]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSelectClub = (club: FranchiseBlueprint) => {
    gameAudio.playCrispClick();
    setSelectedClubId(club.id);
    if (!hasCustomName) {
      setSaveName(defaultSaveNameForClub(club.city, club.mascot));
      setNameError('');
    }
  };

  const handleLaunchClick = () => {
    const trimmed = saveName.replace(/\s+/g, ' ').trim();
    if (!trimmed) {
      setNameError('Please enter a save name before launching your season.');
      gameAudio.playErrorBuzz();
      return;
    }
    onLaunch(selectedClub.id, trimmed);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`New Season Setup for Slot ${slotId}`}
      data-playground-modal="true"
      data-testid="new-season-setup-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-3 bg-black/75 backdrop-blur-[2px]"
      onClick={onClose}>
      <div
        className="w-[calc(100vw-1rem)] max-w-5xl max-h-[92dvh] flex flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderStrong,
          color: THEME.inkPrimary,
        }}
        onClick={(e) => e.stopPropagation()}>
        {/* Non-Scrolling Sticky Header */}
        <div
          className="px-3.5 sm:px-4 py-2.5 border-b flex items-center justify-between gap-2 shrink-0"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <div className="flex items-center gap-2 min-w-0">
            <HexClubCrest team={selectedClub} size={28} />
            <h2
              className="text-base sm:text-lg font-extrabold uppercase tracking-tight leading-tight truncate"
              style={{fontFamily: THEME.fontDisplay}}>
              Start New Season · Slot #{slotId}
            </h2>
            <span
              className="text-[10px] font-mono font-bold uppercase px-1.5 py-0.5 rounded border shrink-0"
              style={{
                backgroundColor: THEME.emeraldSoft,
                borderColor: THEME.emeraldBorder,
                color: THEME.emerald,
              }}>
              {SEASON_YEAR}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close New Season Setup"
            className="min-w-[38px] min-h-[38px] rounded-xl border flex items-center justify-center hover:bg-[#1A2838] shrink-0"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
              color: THEME.inkPrimary,
            }}>
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Middle Body: Save Name + League Toggle + 6-Division 30-Club Grid */}
        <div className="flex-1 min-h-0 overflow-y-auto touch-auto p-2.5 sm:p-3.5 space-y-2.5">
          <div className="flex flex-col md:flex-row md:items-center gap-2">
            {/* Save Name Input */}
            <div className="flex-1 min-w-0 flex flex-col gap-0.5">
              <div className="flex items-center gap-2">
                <label
                  htmlFor="new-season-save-name"
                  className="text-[10px] font-mono font-bold uppercase tracking-widest whitespace-nowrap shrink-0"
                  style={{color: THEME.inkSecondary}}>
                  Save Name
                </label>
                <input
                  id="new-season-save-name"
                  data-testid="new-season-save-name-input"
                  type="text"
                  value={saveName}
                  maxLength={42}
                  onChange={(e) => {
                    setSaveName(e.target.value);
                    setHasCustomName(true);
                    if (nameError) setNameError('');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleLaunchClick();
                    }
                  }}
                  placeholder="e.g. Atlanta Anchors Dynasty"
                  className="flex-1 min-w-0 min-h-[40px] px-3 py-1 rounded-xl border text-xs sm:text-sm font-semibold focus:outline-none"
                  style={{
                    backgroundColor: THEME.paperBg,
                    borderColor: nameError
                      ? THEME.crimson
                      : THEME.borderStrong,
                    color: THEME.inkPrimary,
                  }}
                />
              </div>
              {nameError && (
                <p
                  className="text-[11px] font-semibold"
                  style={{color: THEME.crimson}}>
                  {nameError}
                </p>
              )}
            </div>

            {/* League Switcher Tabs */}
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {(['ALL', 'East', 'West'] as const).map((lg) => {
                const active = leagueTab === lg;
                return (
                  <button
                    key={lg}
                    type="button"
                    onClick={() => {
                      gameAudio.playCrispClick();
                      setLeagueTab(lg);
                    }}
                    className="flex-1 sm:flex-none px-2.5 sm:px-3 py-1.5 min-h-[38px] rounded-xl text-xs font-bold border transition-colors whitespace-nowrap"
                    style={{
                      backgroundColor: active
                        ? selectedClub.badgeBg
                        : THEME.surfaceRecessed,
                      color: active
                        ? getContrastText(selectedClub.badgeBg)
                        : THEME.inkSecondary,
                      borderColor: active
                        ? selectedClub.accentColor
                        : THEME.borderHairline,
                    }}>
                    {lg === 'ALL'
                      ? 'All 30'
                      : lg === 'East'
                        ? 'East League (15)'
                        : 'West League (15)'}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 30-Club Directory Expanding 1 -> 2 -> 3 Columns Across Divisions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
            {divisionSections.map(({league, division}) => {
              const divClubs = FRANCHISE_BLUEPRINTS.filter(
                (bp) => bp.league === league && bp.division === division,
              );
              return (
                <div
                  key={`${league}-${division}`}
                  className="rounded-xl border overflow-hidden"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: THEME.borderHairline,
                  }}>
                  <div
                    className="px-2.5 py-1 border-b text-[10px] font-mono font-bold uppercase tracking-widest"
                    style={{
                      backgroundColor: THEME.headerBg,
                      borderColor: THEME.borderHairline,
                      color: THEME.inkSecondary,
                    }}>
                    {league} — {division}
                  </div>
                  <div
                    className="divide-y divide-[#223142]"
                    style={{borderColor: THEME.borderHairline}}>
                    {divClubs.map((club) => {
                      const isSelected = club.id === selectedClubId;
                      return (
                        <button
                          key={club.id}
                          type="button"
                          data-testid={`setup-club-${club.id}`}
                          onClick={() => handleSelectClub(club)}
                          className="w-full text-left px-2.5 py-1.5 min-h-[40px] transition-colors flex items-center justify-between gap-2 hover:bg-[#1A2838]"
                          style={{
                            backgroundColor: isSelected
                              ? club.heroFrom
                              : THEME.cardBg,
                            borderColor: THEME.borderHairline,
                            boxShadow: isSelected
                              ? `inset 3px 0 0 ${club.accentColor}`
                              : undefined,
                          }}>
                          <div className="flex items-center gap-2 min-w-0">
                            <SquareClubBadge team={club} size="xs" />
                            <span
                              className="text-xs font-bold truncate"
                              style={{color: THEME.inkPrimary}}>
                              {club.city} {club.mascot}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0 font-mono tabular-nums">
                            <span
                              className="text-[10px] font-semibold"
                              style={{color: club.accentColor}}>
                              {club.salaryBudget}M CR
                            </span>
                            <span
                              className="text-[10px] font-bold px-1.5 py-0.5 rounded border"
                              style={{
                                backgroundColor: THEME.surfaceRecessed,
                                borderColor: isSelected
                                  ? club.accentColor
                                  : THEME.borderHairline,
                                color: THEME.inkPrimary,
                              }}>
                              {club.code}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Non-Scrolling Sticky Footer: Selected Club Summary + Cancel & Launch Season */}
        <div
          className="px-3.5 sm:px-4 py-2.5 border-t flex flex-wrap items-center justify-between gap-2 shrink-0"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <div className="flex items-center gap-2 min-w-0">
            <SquareClubBadge team={selectedClub} size="sm" />
            <div className="text-xs min-w-0 truncate">
              <strong style={{color: THEME.inkPrimary}}>
                {selectedClub.city} {selectedClub.mascot} ({selectedClub.code})
              </strong>
              <span
                className="ml-1.5 font-mono text-[11px] max-[440px]:hidden"
                style={{color: THEME.inkSecondary}}>
                · {selectedClub.league} {selectedClub.division} ·{' '}
                {selectedClub.archetype} ·{' '}
                <strong style={{color: selectedClub.accentColor}}>
                  {selectedClub.salaryBudget}M CR
                </strong>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-3.5 py-1.5 rounded-xl border text-xs font-bold hover:bg-[#1A2838]"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderStrong,
                color: THEME.inkPrimary,
              }}>
              Cancel
            </button>
            <button
              type="button"
              data-testid="launch-season-button"
              disabled={!saveName.trim()}
              onClick={handleLaunchClick}
              className="min-h-[40px] px-4 py-1.5 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-opacity disabled:opacity-45 hover:opacity-95 whitespace-nowrap"
              style={{
                backgroundColor: '#EDF4FC',
                color: '#0A1118',
              }}>
              <Play size={14} fill="currentColor" />
              <span>Launch Season</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
