import {Clock, Sparkles, X} from 'lucide-react';
import React from 'react';
import {formatDateReadable} from '../baseballEngine';
import type {SeasonState} from '../baseballTypes';
import {
  DEFAULT_OWNER_MANDATE,
  getContrastText,
  resolveTeamPalette,
  THEME,
} from '../constants';
import {isMvpPanelUnlocked} from '../mvpVoterEngine';

export interface BadgeClubLike {
  id?: string;
  city?: string;
  code?: string;
  primaryColor?: string;
  secondaryColor?: string;
  accentColor?: string;
  heroFrom?: string;
  heroTo?: string;
  badgeBg?: string;
  badgeText?: string;
  monogram?: string;
}

/**
 * Crisp inline SVG hexagonal club crest displaying the club's 1-2 letter
 * monogram in high-contrast team colors (signature top-header & slot emblem).
 */
export function HexClubCrest({
  team,
  size = 38,
  className = '',
}: {
  team?: BadgeClubLike | null;
  size?: number;
  className?: string;
}) {
  const pal = resolveTeamPalette(team);
  const bg = pal.badgeBg;
  const fg = pal.badgeText || getContrastText(bg);
  const mono = pal.monogram;
  const fontSize = mono.length >= 2 ? 14 : 18;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}>
      <polygon
        points="20,2 36,11 36,29 20,38 4,29 4,11"
        fill={bg}
        stroke="rgba(255,255,255,0.28)"
        strokeWidth="1.5"
      />
      <polygon
        points="20,4.8 33.4,12.4 33.4,27.6 20,35.2 6.6,27.6 6.6,12.4"
        fill="none"
        stroke={pal.secondaryColor}
        strokeOpacity="0.45"
        strokeWidth="1"
      />
      <text
        x="20"
        y="25.5"
        textAnchor="middle"
        fill={fg}
        fontSize={fontSize}
        fontWeight="800"
        fontFamily={THEME.fontDisplay}
        letterSpacing="0.03em">
        {mono}
      </text>
    </svg>
  );
}

/**
 * Rounded-square team-colored monogram badge used on Matchup ("UP NEXT") cards,
 * Daily Scoreboard, Standings, and Club Picker directories.
 */
export function SquareClubBadge({
  team,
  size = 'md',
  className = '',
}: {
  team?: BadgeClubLike | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const pal = resolveTeamPalette(team);
  const bg = pal.badgeBg;
  const fg = pal.badgeText || getContrastText(bg);
  const dim =
    size === 'xs'
      ? 'w-5 h-5 rounded text-[10px]'
      : size === 'sm'
        ? 'w-7 h-7 rounded-lg text-xs'
        : size === 'lg'
          ? 'w-11 h-11 sm:w-12 sm:h-12 rounded-xl text-lg sm:text-xl'
          : 'w-9 h-9 rounded-xl text-sm';

  return (
    <span
      aria-hidden="true"
      className={`inline-flex items-center justify-center font-extrabold uppercase tracking-tight shrink-0 select-none shadow-sm ${dim} ${className}`}
      style={{
        backgroundColor: bg,
        color: fg,
        fontFamily: THEME.fontDisplay,
        border: '1px solid rgba(255,255,255,0.2)',
        boxShadow: `inset 0 1px 0 rgba(255,255,255,0.22), 0 4px 12px rgba(0,0,0,0.28)`,
      }}>
      {pal.monogram}
    </span>
  );
}

/**
 * Subtle translucent geometric baseball diamond linework SVG anchored on the
 * right side of the team-colored Clubhouse Hero Banner.
 */
export function HeroDiamondArtwork({accent = '#FFFFFF'}: {accent?: string}) {
  return (
    <svg
      viewBox="0 0 260 200"
      fill="none"
      aria-hidden="true"
      className="pointer-events-none select-none w-48 sm:w-64 h-auto opacity-[0.18]">
      {/* Outfield wall arc */}
      <path
        d="M 24 118 A 118 118 0 0 1 236 118"
        stroke={accent}
        strokeWidth="1.5"
        strokeDasharray="4 4"
      />
      <path
        d="M 40 124 A 102 102 0 0 1 220 124"
        stroke="#FFFFFF"
        strokeWidth="1.2"
        strokeOpacity="0.65"
      />
      {/* Foul lines */}
      <line
        x1="130"
        y1="176"
        x2="24"
        y2="70"
        stroke="#FFFFFF"
        strokeWidth="1.5"
        strokeOpacity="0.7"
      />
      <line
        x1="130"
        y1="176"
        x2="236"
        y2="70"
        stroke="#FFFFFF"
        strokeWidth="1.5"
        strokeOpacity="0.7"
      />
      {/* Infield diamond */}
      <polygon
        points="130,74 182,126 130,178 78,126"
        stroke="#FFFFFF"
        strokeWidth="2"
        fill="rgba(255,255,255,0.05)"
      />
      {/* Inner grass diamond */}
      <polygon
        points="130,90 166,126 130,162 94,126"
        stroke={accent}
        strokeWidth="1.2"
        strokeOpacity="0.85"
      />
      {/* Pitcher's mound */}
      <circle
        cx="130"
        cy="126"
        r="11"
        stroke="#FFFFFF"
        strokeWidth="1.4"
        fill="rgba(255,255,255,0.08)"
      />
      <rect x="125" y="125" width="10" height="2" rx="1" fill="#FFFFFF" />
      {/* Bases */}
      <rect
        x="126"
        y="70"
        width="8"
        height="8"
        transform="rotate(45 130 74)"
        fill="#FFFFFF"
      />
      <rect
        x="178"
        y="122"
        width="8"
        height="8"
        transform="rotate(45 182 126)"
        fill="#FFFFFF"
      />
      <rect
        x="74"
        y="122"
        width="8"
        height="8"
        transform="rotate(45 78 126)"
        fill="#FFFFFF"
      />
      <polygon points="126,173 134,173 134,177 130,181 126,177" fill="#FFFFFF" />
    </svg>
  );
}

/**
 * Crisp inline SVG Bell icon for the Clubhouse Inbox / Events header button.
 */
export function BellSvg({size = 16}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0">
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </svg>
  );
}

function formatTrendTag(delta: number): string {
  return delta > 0 ? `+${delta}` : `${delta}`;
}

/**
 * Dark-slate Inbox & Franchise Events Drawer/Modal opened from the top-right
 * Bell icon or the "Around The Club -> Inbox / Events" tile.
 */
export function EventsInboxModal({
  season,
  staffAlertCount,
  onOpenStaffReview,
  onOpenDraftRoom,
  onOpenFinances,
  onOpenMvpPanel,
  onClose,
}: {
  season: SeasonState;
  staffAlertCount: number;
  onOpenStaffReview: () => void;
  onOpenDraftRoom: () => void;
  onOpenFinances: () => void;
  onOpenMvpPanel?: () => void;
  onClose: () => void;
}) {
  const userTeam = season.teams[season.userTeamId];
  const pal = resolveTeamPalette(userTeam);
  const events = season.pulse?.recentEvents ?? [];
  const isDraftActive = season.draft?.status === 'ACTIVE';
  const mvpUnlocked = isMvpPanelUnlocked(season);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Clubhouse Inbox & Franchise Events"
      data-playground-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/70 backdrop-blur-[2px]"
      onClick={onClose}>
      <div
        className="w-[calc(100vw-1rem)] max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderStrong,
          color: THEME.inkPrimary,
        }}
        onClick={(e) => e.stopPropagation()}>
        {/* Sticky Non-Scrolling Header */}
        <div
          className="px-3.5 sm:px-4 py-2.5 border-b flex items-center justify-between gap-2 shrink-0"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <div className="flex items-center gap-2.5 min-w-0">
            <HexClubCrest team={userTeam} size={30} />
            <div className="min-w-0">
              <div
                className="text-[10px] font-mono font-bold uppercase tracking-widest"
                style={{color: pal.accentColor}}>
                Clubhouse Wire &amp; Alerts
              </div>
              <h2
                className="text-base sm:text-xl font-extrabold uppercase tracking-tight leading-tight truncate"
                style={{fontFamily: THEME.fontDisplay}}>
                Inbox &amp; Recent Events ({events.length})
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Inbox"
            className="min-w-[40px] min-h-[40px] rounded-xl border flex items-center justify-center transition-colors hover:bg-[#1A2838] shrink-0"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
              color: THEME.inkPrimary,
            }}>
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Middle Body */}
        <div className="flex-1 min-h-0 overflow-y-auto touch-auto p-3 sm:p-4 space-y-3">
          {/* Active Owner Mandate Summary */}
          <div
            className="rounded-xl border px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
            style={{
              backgroundColor: THEME.goldSoft,
              borderColor: THEME.goldBorder,
            }}>
            <div className="min-w-0">
              <div
                className="text-[10px] font-mono font-bold uppercase tracking-widest"
                style={{color: THEME.gold}}>
                Owner Mandate
              </div>
              <div
                className="font-bold leading-snug mt-0.5"
                style={{color: THEME.inkPrimary}}>
                &ldquo;{season.pulse?.ownerMandate || DEFAULT_OWNER_MANDATE}&rdquo;
              </div>
            </div>
            <div
              className="font-mono text-[11px] font-bold shrink-0 flex items-center gap-2"
              style={{color: THEME.inkSecondary}}>
              <span>Fans {Math.round(season.pulse?.fanApproval ?? 25)}%</span>
              <span>·</span>
              <span>Owner {Math.round(season.pulse?.ownerApproval ?? 35)}%</span>
            </div>
          </div>

          {/* Actionable Priority Alerts */}
          {(staffAlertCount > 0 || isDraftActive) && (
            <div className="space-y-2">
              {staffAlertCount > 0 && (
                <div
                  className="rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2"
                  style={{
                    backgroundColor: THEME.crimsonSoft,
                    borderColor: THEME.crimsonBorder,
                  }}>
                  <div className="flex items-center gap-2 min-w-0 text-xs font-bold">
                    <Clock size={15} color={THEME.crimson} className="shrink-0" />
                    <span style={{color: THEME.crimson}}>
                      {staffAlertCount} Front Office Staff{' '}
                      {staffAlertCount === 1 ? 'Contract' : 'Contracts'} require
                      your decision.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenStaffReview();
                    }}
                    className="px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-bold text-white shrink-0"
                    style={{backgroundColor: '#DC2626'}}>
                    Review Staff →
                  </button>
                </div>
              )}

              {isDraftActive && (
                <div
                  className="rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2"
                  style={{
                    backgroundColor: THEME.emeraldSoft,
                    borderColor: THEME.emeraldBorder,
                  }}>
                  <div className="flex items-center gap-2 min-w-0 text-xs font-bold">
                    <Sparkles
                      size={15}
                      color={THEME.emerald}
                      className="shrink-0"
                    />
                    <span style={{color: THEME.emerald}}>
                      {season.year} First-Year Player Draft is LIVE!
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenDraftRoom();
                    }}
                    className="px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-bold text-[#0A1118] shrink-0"
                    style={{backgroundColor: THEME.emerald}}>
                    Draft Room →
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Recent Events Feed */}
          <div
            className="rounded-xl border overflow-hidden divide-y divide-[#223142]"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
            }}>
            {events.length === 0 ? (
              <div
                className="p-6 text-center text-xs"
                style={{color: THEME.inkSecondary}}>
                No clubhouse notifications yet. Simulate games, complete trades,
                or scout prospects to populate the wire.
              </div>
            ) : (
              events.slice(0, 24).map((ev) => (
                <div
                  key={ev.id}
                  className="px-3 py-2 flex items-start justify-between gap-2 text-xs"
                  style={{borderColor: THEME.borderHairline}}>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                      <span
                        className="text-[9px] font-mono font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border"
                        style={{
                          backgroundColor: THEME.cardBg,
                          borderColor: THEME.borderHairline,
                          color: pal.accentColor,
                        }}>
                        {ev.category}
                      </span>
                      <span
                        className="text-[10px] font-mono"
                        style={{color: THEME.inkMuted}}>
                        {formatDateReadable(ev.dateStr)}
                      </span>
                    </div>
                    <p
                      className="leading-snug"
                      style={{color: THEME.inkPrimary}}>
                      {ev.summary}
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-end gap-1 shrink-0 font-mono text-[10px] font-bold">
                    {ev.fanDelta !== 0 && (
                      <span
                        className="px-1.5 py-0.5 rounded"
                        style={{
                          backgroundColor:
                            ev.fanDelta > 0
                              ? THEME.emeraldSoft
                              : THEME.crimsonSoft,
                          color:
                            ev.fanDelta > 0 ? THEME.emerald : THEME.crimson,
                        }}>
                        FAN {formatTrendTag(ev.fanDelta)}
                      </span>
                    )}
                    {ev.moraleDelta !== 0 && (
                      <span
                        className="px-1.5 py-0.5 rounded"
                        style={{
                          backgroundColor:
                            ev.moraleDelta > 0
                              ? THEME.emeraldSoft
                              : THEME.crimsonSoft,
                          color:
                            ev.moraleDelta > 0 ? THEME.emerald : THEME.crimson,
                        }}>
                        MOR {formatTrendTag(ev.moraleDelta)}
                      </span>
                    )}
                    {ev.ownerDelta !== 0 && (
                      <span
                        className="px-1.5 py-0.5 rounded"
                        style={{
                          backgroundColor:
                            ev.ownerDelta > 0
                              ? THEME.emeraldSoft
                              : THEME.crimsonSoft,
                          color:
                            ev.ownerDelta > 0 ? THEME.emerald : THEME.crimson,
                        }}>
                        OWN {formatTrendTag(ev.ownerDelta)}
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Sticky Non-Scrolling Footer */}
        <div
          className="px-3.5 sm:px-4 py-2.5 border-t flex flex-wrap items-center justify-between gap-2 shrink-0"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFinances();
              }}
              className="px-3 py-2 min-h-[40px] rounded-xl border text-xs font-bold transition-colors hover:bg-[#1A2838]"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: THEME.inkSecondary,
              }}>
              Finances →
            </button>
            {mvpUnlocked && onOpenMvpPanel && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenMvpPanel();
                }}
                className="px-3 py-2 min-h-[40px] rounded-xl border text-xs font-bold transition-colors hover:bg-[#1A2838]"
                style={{
                  backgroundColor: THEME.emeraldSoft,
                  borderColor: THEME.emeraldBorder,
                  color: THEME.emerald,
                }}>
                MVP Voter Panel →
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 min-h-[40px] rounded-xl font-bold text-xs transition-opacity hover:opacity-95 ml-auto"
            style={{
              backgroundColor: '#EDF4FC',
              color: '#0A1118',
            }}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
