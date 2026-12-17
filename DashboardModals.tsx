import {
  Activity,
  Clock,
  HelpCircle,
  Home,
  Play,
  RotateCw,
  Shield,
  Sparkles,
  Star,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import React, {useEffect, useMemo, useState} from 'react';
import {
  formatAvg,
  formatDateReadable,
  formatEra,
  formatIp,
  formatOps,
  formatPct,
  formatWhip,
  getRoundDisplayName,
} from '../baseballEngine';
import type {
  AllStarRosterEntry,
  GameHighlightTag,
  Player,
  ScheduledGame,
  SeasonState,
  Team,
} from '../baseballTypes';
import {
  ALL_STAR_DAY,
  BACKGROUND_MUSIC_ASSET,
  DEFAULT_OWNER_MANDATE,
  DivisionName,
  getContrastText,
  LeagueId,
  MIN_PRO_HITTERS,
  MIN_PRO_PITCHERS,
  resolveTeamPalette,
  THEME,
  TRADE_DEADLINE_DAY,
} from '../constants';
import {selectPlayerOfTheGame} from '../utils/potgEngine';
import {
  evaluateProRosterLegality,
  isPitcherPlayerSafe,
  validateManualProRosterChange,
} from '../utils/rosterLegality';
import {
  computeProspectCallupBoost,
  formatMinorQuickLine,
  hasActiveCallupBoostReversalWindow,
  isEligibleForCallupBoost,
} from '../draftAndMinorsEngine';
import {
  formatGmSalaryCr,
  getPerceptionTier,
  INITIAL_GM_SALARY_CR,
  INITIAL_GM_YEARS,
} from '../gmCareerEngine';
import {
  createNeutralStaff,
  getExpiredUserStaff,
  getVacantUserStaff,
} from '../staffEngine';
import {HexClubCrest, SquareClubBadge} from './ClubBadges';
import {GMContractOffersPanel} from './GMContractOffersPanel';
import {PlayerPortrait} from './PlayerPortrait';
import {SaveDiskSvg, TransferArrowsSvg} from './SaveBackupModal';

// ============================================================================
// SHARED SAFE IMAGE HELPER (NON-BLOCKING WITH FALLBACK)
// ============================================================================

export function SafeAssetImage({
  src,
  alt,
  className,
  style,
  fallback,
}: {
  src: string;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
  fallback: React.ReactNode;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) return <>{fallback}</>;
  return (
    <img
      src={src}
      alt={alt}
      className={className}
      style={style}
      onError={() => setFailed(true)}
    />
  );
}

export function DiamondCrestSvg({size = 24}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="shrink-0">
      <path
        d="M16 2L29 15L16 30L3 15L16 2Z"
        fill="#0D9488"
        stroke="#F59E0B"
        strokeWidth="2"
      />
      <path
        d="M16 7L24 15L16 23L8 15L16 7Z"
        stroke="#F3F7FB"
        strokeWidth="1.5"
        fill="none"
      />
      <circle cx="16" cy="15" r="2.2" fill="#F3F7FB" />
    </svg>
  );
}

export function BgmNoteIcon({
  enabled,
  size = 14,
}: {
  enabled: boolean;
  size?: number;
}) {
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
      <path d="M9 18V5l12-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="16" r="3" />
      {!enabled && <line x1="3" y1="3" x2="21" y2="21" />}
    </svg>
  );
}

export function BaseballBadgeSvg({size = 18}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0">
      <circle
        cx="12"
        cy="12"
        r="10"
        fill="#16222F"
        stroke="#F3F7FB"
        strokeWidth="1.5"
      />
      <path
        d="M7.5 5.5C10 8.5 10 15.5 7.5 18.5M16.5 5.5C14 8.5 14 15.5 16.5 18.5"
        stroke="#F87171"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function highlightBadgeStyle(tag: GameHighlightTag): React.CSSProperties {
  switch (tag) {
    case 'ALL-STAR':
    case 'WALK-OFF':
      return {
        backgroundColor: THEME.goldSoft,
        color: THEME.gold,
        borderColor: THEME.goldBorder,
      };
    case 'SHUTOUT':
      return {
        backgroundColor: THEME.emeraldSoft,
        color: THEME.emerald,
        borderColor: THEME.emeraldBorder,
      };
    case '10+ K GEM':
      return {
        backgroundColor: THEME.infoBg,
        color: THEME.infoText,
        borderColor: THEME.infoBorder,
      };
    case 'POSTSEASON':
      return {
        backgroundColor: 'rgba(245, 158, 11, 0.22)',
        color: '#FDE68A',
        borderColor: THEME.goldBorder,
      };
    case 'SLUGFEST':
      return {
        backgroundColor: THEME.crimsonSoft,
        color: THEME.crimson,
        borderColor: THEME.crimsonBorder,
      };
    case 'EXTRAS':
    default:
      return {
        backgroundColor: THEME.surfaceRecessed,
        color: THEME.inkSecondary,
        borderColor: THEME.borderHairline,
      };
  }
}

function resolveDisplayTeam(
  teamId: string,
  teams: Record<string, Team>,
  hostBallpark?: string,
): Team | null {
  if (teams[teamId]) return teams[teamId];
  if (
    teamId === 'as_east' ||
    teamId === 'as_west' ||
    teamId === 'as_nl' ||
    teamId === 'as_al'
  ) {
    const isEast = teamId === 'as_east' || teamId === 'as_nl';
    return {
      id: isEast ? 'as_east' : 'as_west',
      city: isEast ? 'East' : 'West',
      mascot: 'All-Stars',
      code: isEast ? 'EAST' : 'WEST',
      league: isEast ? 'East' : 'West',
      division: 'North',
      primaryColor: isEast ? '#1D4ED8' : '#BE123C',
      secondaryColor: '#F59E0B',
      accentColor: isEast ? '#60A5FA' : '#FB7185',
      heroFrom: isEast ? '#172E5C' : '#581523',
      heroTo: isEast ? '#0F1B38' : '#2A0F18',
      badgeBg: isEast ? '#2563EB' : '#E11D48',
      badgeText: '#F8FAFC',
      monogram: isEast ? 'EL' : 'WL',
      archetype: 'Balanced',
      ballpark: hostBallpark ?? 'All-Star Park',
      ballparkState: {
        name: hostBallpark ?? 'All-Star Park',
        baseCapacity: 20000,
        ticketPrice: 55,
        facilities: {
          seating: 4,
          scoreboard: 4,
          training: 4,
          concessions: 4,
          medical: 4,
        },
        homeGamesPlayed: 0,
        totalAttendance: 0,
        recentHomeGames: [],
      },
      finances: {
        marketTier: 'Large',
        salaryBudget: 200,
        cashReserve: 40,
        gateRevenue: 0,
        concessionsRevenue: 0,
        payrollExpense: 0,
        facilityUpkeep: 0,
        upgradeSpend: 0,
        netProfit: 0,
      },
      staff: createNeutralStaff(isEast ? 'as_east' : 'as_west'),
      wins: 0,
      losses: 0,
      runsScored: 0,
      runsAllowed: 0,
      recentResults: [],
      streakType: null,
      streakCount: 0,
      rotationIndex: 0,
      roster: [],
      minorRoster: [],
      minorClubName: `${isEast ? 'East' : 'West'} Minors`,
      minorWins: 0,
      minorLosses: 0,
      teamContact: 82,
      teamPower: 82,
      teamSpeed: 76,
      teamPitching: 84,
      teamOverall: 83,
    };
  }
  return null;
}

// ============================================================================
// BOX SCORE MODAL (DARK SLATE)
// ============================================================================

function resolveDefaultBoxScoreSide(
  game: ScheduledGame,
  userTeamId?: string,
): 'away' | 'home' {
  if (userTeamId && game.homeTeamId === userTeamId) {
    return 'home';
  }
  if (userTeamId && game.awayTeamId === userTeamId) {
    return 'away';
  }
  return 'away';
}

function findBoxScorePlayer(
  teams: Record<string, Team>,
  playerId: string,
  preferredTeamId?: string,
): {player: Player; team: Team} | null {
  const searchTeam = (t?: Team): Player | undefined =>
    t?.roster.find((p) => p.id === playerId) ??
    t?.minorRoster?.find((p) => p.id === playerId);
  if (preferredTeamId && teams[preferredTeamId]) {
    const direct = searchTeam(teams[preferredTeamId]);
    if (direct) return {player: direct, team: teams[preferredTeamId]};
  }
  for (const club of Object.values(teams)) {
    const match = searchTeam(club);
    if (match) return {player: match, team: club};
  }
  return null;
}

export function BoxScoreModal({
  game,
  teams,
  userTeamId,
  allStarHostBallpark,
  onOpenPlayerCard,
  onClose,
}: {
  game: ScheduledGame;
  teams: Record<string, Team>;
  userTeamId?: string;
  allStarHostBallpark?: string;
  onOpenPlayerCard?: (player: Player, teamId?: string) => void;
  onClose: () => void;
}) {
  const [activeSide, setActiveSide] = useState<'away' | 'home'>(() =>
    resolveDefaultBoxScoreSide(game, userTeamId),
  );

  useEffect(() => {
    setActiveSide(resolveDefaultBoxScoreSide(game, userTeamId));
  }, [game.id, game.awayTeamId, game.homeTeamId, userTeamId]);

  const potg = useMemo(
    () =>
      game.playerOfTheGame ??
      game.boxScore?.playerOfTheGame ??
      selectPlayerOfTheGame(game, teams),
    [game, teams],
  );

  const potgResolved = useMemo(
    () =>
      potg ? findBoxScorePlayer(teams, potg.playerId, potg.teamId) : null,
    [potg, teams],
  );

  const away = resolveDisplayTeam(game.awayTeamId, teams, allStarHostBallpark);
  const home = resolveDisplayTeam(game.homeTeamId, teams, allStarHostBallpark);
  if (!away || !home) return null;

  const awayPal = resolveTeamPalette(away);
  const homePal = resolveTeamPalette(home);
  const box = game.boxScore;
  const awayWon = game.awayScore > game.homeScore;
  const homeWon = game.homeScore > game.awayScore;
  const inningCount = box
    ? Math.max(9, box.awayInnings.length, box.homeInnings.length)
    : Math.max(9, game.innings);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Game Box Score"
      data-playground-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-[2px]"
      onClick={onClose}>
      <div
        className="w-[calc(100vw-1rem)] max-w-4xl max-h-[92dvh] flex flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderStrong,
          color: THEME.inkPrimary,
        }}
        onClick={(e) => e.stopPropagation()}>
        {/* Non-Scrolling Sticky Header */}
        <div
          className="flex items-center justify-between gap-2 px-3.5 sm:px-4 py-2.5 border-b shrink-0"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
            <div className="flex items-center gap-2.5 min-w-0">
              {game.isAllStar ? (
                <Star size={20} color={THEME.gold} className="shrink-0" />
              ) : (
                <BaseballBadgeSvg size={22} />
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2
                    className="text-lg sm:text-xl font-extrabold uppercase tracking-tight truncate"
                    style={{fontFamily: THEME.fontDisplay}}>
                    {away.city} {away.mascot} at {home.city} {home.mascot}
                  </h2>
                  {game.seriesLabel && (
                    <span
                      className="px-2 py-0.5 text-[10px] font-mono font-bold uppercase tracking-wider rounded border"
                      style={{
                        backgroundColor: THEME.goldSoft,
                        color: THEME.gold,
                        borderColor: THEME.goldBorder,
                      }}>
                      {game.seriesLabel}
                      {game.gameNumberInSeries
                        ? ` · G${game.gameNumberInSeries}`
                        : ''}
                    </span>
                  )}
                </div>
                <p className="text-xs" style={{color: THEME.inkSecondary}}>
                  {formatDateReadable(game.dateStr)} · {home.ballpark} ·{' '}
                  {game.innings > 9 ? `Final / ${game.innings}` : 'Final'}
                  {game.isAllStar ? ' · Exhibition (Stats Separate)' : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Box Score"
              className="min-w-[40px] min-h-[40px] rounded-xl border flex items-center justify-center hover:bg-[#1C2C3D] transition-colors shrink-0"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: THEME.inkPrimary,
              }}>
              <X size={18} />
            </button>
          </div>

        <div className="flex-1 min-h-0 overflow-y-auto touch-auto p-3 sm:p-4 space-y-3.5">
            {/* Final Score Banner + Highlights */}
            <div
              className="rounded-xl border p-3.5 sm:p-4"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
              }}>
              <div className="grid grid-cols-3 items-center gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <SquareClubBadge team={away} size="md" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm sm:text-base font-bold truncate">
                        {away.city}
                      </span>
                      {away.id === userTeamId && (
                        <span
                          className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border"
                          style={{
                            backgroundColor: THEME.goldSoft,
                            borderColor: THEME.goldBorder,
                            color: THEME.gold,
                          }}>
                          YOU
                        </span>
                      )}
                    </div>
                    <div
                      className="text-xs font-mono tabular-nums"
                      style={{color: THEME.inkSecondary}}>
                      {away.code}
                      {!game.isAllStar && ` (${away.wins}-${away.losses})`}
                    </div>
                  </div>
                </div>

                <div className="text-center">
                  <div
                    className="text-3xl sm:text-4xl font-extrabold tabular-nums tracking-tight"
                    style={{fontFamily: THEME.fontDisplay}}>
                    <span
                      style={{
                        color: awayWon ? THEME.emerald : THEME.inkSecondary,
                      }}>
                      {game.awayScore}
                    </span>
                    <span
                      className="mx-2 text-xl"
                      style={{color: THEME.inkMuted}}>
                      –
                    </span>
                    <span
                      style={{
                        color: homeWon ? THEME.emerald : THEME.inkSecondary,
                      }}>
                      {game.homeScore}
                    </span>
                  </div>
                  <div
                    className="text-[11px] font-mono font-semibold uppercase tracking-wider"
                    style={{color: THEME.inkMuted}}>
                    {game.innings > 9 ? `Final (${game.innings} Inn)` : 'Final'}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2.5 min-w-0 text-right">
                  <div className="min-w-0">
                    <div className="flex items-center justify-end gap-1.5">
                      {home.id === userTeamId && (
                        <span
                          className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border"
                          style={{
                            backgroundColor: THEME.goldSoft,
                            borderColor: THEME.goldBorder,
                            color: THEME.gold,
                          }}>
                          YOU
                        </span>
                      )}
                      <span className="text-sm sm:text-base font-bold truncate">
                        {home.city}
                      </span>
                    </div>
                    <div
                      className="text-xs font-mono tabular-nums"
                      style={{color: THEME.inkSecondary}}>
                      {home.code}
                      {!game.isAllStar && ` (${home.wins}-${home.losses})`}
                    </div>
                  </div>
                  <SquareClubBadge team={home} size="md" />
                </div>
              </div>

              <div
                className="mt-3 pt-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-xs"
                style={{borderColor: THEME.borderHairline}}>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono tabular-nums">
                  {game.winningPitcher && (
                    <span>
                      <strong style={{color: THEME.emerald}}>W:</strong>{' '}
                      {game.winningPitcher}
                    </span>
                  )}
                  {game.losingPitcher && (
                    <span>
                      <strong style={{color: THEME.crimson}}>L:</strong>{' '}
                      {game.losingPitcher}
                    </span>
                  )}
                  {game.savePitcher && (
                    <span>
                      <strong style={{color: THEME.gold}}>SV:</strong>{' '}
                      {game.savePitcher}
                    </span>
                  )}
                </div>
                {game.highlights.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {game.highlights.map((tag) => (
                      <span
                        key={tag}
                        className="px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase rounded border"
                        style={highlightBadgeStyle(tag)}>
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {box ? (
              <>
                {/* Inning-by-Inning Line Score */}
                <div
                  className="w-full max-w-full rounded-xl border overflow-x-auto overscroll-x-contain touch-auto"
                  style={{borderColor: THEME.borderHairline}}>
                  <table
                    className="w-full text-xs sm:text-sm tabular-nums whitespace-nowrap"
                    style={{fontFamily: THEME.fontMono}}>
                    <thead>
                      <tr
                        className="border-b"
                        style={{
                          backgroundColor: THEME.surfaceRecessed,
                          borderColor: THEME.borderHairline,
                          color: THEME.inkSecondary,
                        }}>
                        <th className="py-2 px-3 text-left font-semibold">
                          CLUB
                        </th>
                        {Array.from({length: inningCount}, (_, idx) => (
                          <th
                            key={idx}
                            className="py-2 px-2 text-center font-medium w-7">
                            {idx + 1}
                          </th>
                        ))}
                        <th
                          className="py-2 px-2.5 text-center font-bold border-l"
                          style={{
                            borderColor: THEME.borderHairline,
                            color: THEME.inkPrimary,
                          }}>
                          R
                        </th>
                        <th className="py-2 px-2.5 text-center font-semibold">
                          H
                        </th>
                        <th className="py-2 px-2.5 text-center font-semibold">
                          E
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr
                        className="border-b"
                        style={{
                          borderColor: THEME.borderHairline,
                          backgroundColor:
                            away.id === userTeamId
                              ? awayPal.heroTo
                              : THEME.cardBg,
                        }}>
                        <td className="py-2 px-3 font-bold whitespace-nowrap">
                          <span
                            className="inline-block w-2 h-2 rounded-full mr-2"
                            style={{backgroundColor: awayPal.badgeBg}}
                          />
                          {away.code}
                        </td>
                        {Array.from({length: inningCount}, (_, idx) => {
                          const val = box.awayInnings[idx];
                          return (
                            <td key={idx} className="py-2 px-2 text-center">
                              {val === undefined ? '' : val}
                            </td>
                          );
                        })}
                        <td
                          className="py-2 px-2.5 text-center font-bold border-l"
                          style={{
                            borderColor: THEME.borderHairline,
                            color: awayWon ? THEME.emerald : THEME.inkPrimary,
                          }}>
                          {box.awayRuns}
                        </td>
                        <td className="py-2 px-2.5 text-center">
                          {box.awayHits}
                        </td>
                        <td className="py-2 px-2.5 text-center">
                          {box.awayErrors}
                        </td>
                      </tr>
                      <tr
                        style={{
                          backgroundColor:
                            home.id === userTeamId
                              ? homePal.heroTo
                              : THEME.cardBg,
                        }}>
                        <td className="py-2 px-3 font-bold whitespace-nowrap">
                          <span
                            className="inline-block w-2 h-2 rounded-full mr-2"
                            style={{backgroundColor: homePal.badgeBg}}
                          />
                          {home.code}
                        </td>
                        {Array.from({length: inningCount}, (_, idx) => {
                          const val = box.homeInnings[idx];
                          return (
                            <td key={idx} className="py-2 px-2 text-center">
                              {val === undefined
                                ? ''
                                : val < 0
                                  ? 'X'
                                  : val}
                            </td>
                          );
                        })}
                        <td
                          className="py-2 px-2.5 text-center font-bold border-l"
                          style={{
                            borderColor: THEME.borderHairline,
                            color: homeWon ? THEME.emerald : THEME.inkPrimary,
                          }}>
                          {box.homeRuns}
                        </td>
                        <td className="py-2 px-2.5 text-center">
                          {box.homeHits}
                        </td>
                        <td className="py-2 px-2.5 text-center">
                          {box.homeErrors}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Compact High-Density Player of the Game Banner Card */}
                {potg && (() => {
                  const potgTeam =
                    potgResolved?.team ??
                    (potg.teamId === away.id
                      ? away
                      : potg.teamId === home.id
                        ? home
                        : null);
                  const potgPal = potgTeam ? resolveTeamPalette(potgTeam) : null;
                  const canInspectPotg = Boolean(
                    onOpenPlayerCard && potgResolved,
                  );
                  return (
                    <div
                      data-testid="box-score-potg-card"
                      className="rounded-xl border py-2 px-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5"
                      style={{
                        background:
                          'linear-gradient(135deg, rgba(245, 158, 11, 0.13) 0%, #121C27 52%, rgba(16, 185, 129, 0.11) 100%)',
                        borderColor: 'rgba(245, 158, 11, 0.42)',
                        boxShadow: 'inset 3px 0 0 #F59E0B',
                      }}>
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        {potgResolved && potgPal && (
                          <PlayerPortrait
                            id={potgResolved.player.id}
                            name={potgResolved.player.name}
                            ethnicity={potgResolved.player.ethnicity}
                            age={potgResolved.player.age}
                            position={potgResolved.player.position}
                            jerseyNumber={potgResolved.player.jerseyNumber}
                            portraitSeed={potgResolved.player.portraitSeed}
                            primaryColor={potgPal.primaryColor}
                            secondaryColor={potgPal.secondaryColor}
                            accentColor={potgPal.accentColor}
                            teamMonogram={potgPal.monogram}
                            size="xs"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              data-testid="box-score-potg-badge"
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9.5px] font-mono font-extrabold uppercase tracking-wider leading-none shrink-0"
                              style={{
                                background:
                                  'linear-gradient(90deg, rgba(245, 158, 11, 0.22), rgba(16, 185, 129, 0.18))',
                                borderColor: 'rgba(245, 158, 11, 0.5)',
                                color: '#FBBF24',
                              }}>
                              ★ PLAYER OF THE GAME
                            </span>
                            {potg.clutchTag && (
                              <span
                                data-testid="box-score-potg-clutch-tag"
                                className="px-1.5 py-0.5 rounded border text-[9.5px] font-mono font-extrabold uppercase tracking-wider leading-none shrink-0"
                                style={{
                                  backgroundColor:
                                    potg.clutchTag === 'WALK-OFF'
                                      ? THEME.goldSoft
                                      : THEME.emeraldSoft,
                                  borderColor:
                                    potg.clutchTag === 'WALK-OFF'
                                      ? THEME.goldBorder
                                      : THEME.emeraldBorder,
                                  color:
                                    potg.clutchTag === 'WALK-OFF'
                                      ? THEME.gold
                                      : THEME.emerald,
                                }}>
                                {potg.clutchTag}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 mt-0.5 min-w-0">
                            {canInspectPotg ? (
                              <button
                                type="button"
                                data-testid="box-score-potg-player-btn"
                                onClick={() =>
                                  onOpenPlayerCard!(
                                    potgResolved!.player,
                                    potgResolved!.team.id,
                                  )
                                }
                                title={`Open ${potg.playerName}'s Player Profile Card`}
                                className="text-sm sm:text-[15px] font-extrabold tracking-tight hover:underline text-left truncate"
                                style={{color: THEME.inkPrimary}}>
                                {potg.playerName}
                              </button>
                            ) : (
                              <span
                                data-testid="box-score-potg-player-name"
                                className="text-sm sm:text-[15px] font-extrabold tracking-tight truncate"
                                style={{color: THEME.inkPrimary}}>
                                {potg.playerName}
                              </span>
                            )}
                            <span
                              className="text-[11px] font-mono font-semibold shrink-0"
                              style={{color: THEME.inkSecondary}}>
                              ({potg.position} · {potg.teamCode})
                            </span>
                          </div>
                        </div>
                      </div>
                      <div
                        data-testid="box-score-potg-statline"
                        className="font-mono text-xs sm:text-[13px] font-bold tabular-nums px-2 py-1 rounded-lg border shrink-0 max-w-full truncate"
                        style={{
                          backgroundColor: 'rgba(10, 17, 24, 0.65)',
                          borderColor: 'rgba(245, 158, 11, 0.3)',
                          color: '#F3F7FB',
                        }}>
                        {potg.statLine}
                      </div>
                    </div>
                  );
                })()}

                {/* Team Filter Tabs (2-Club Toggle: Away vs Home) */}
                <div
                  role="tablist"
                  aria-label="Select Club Box Score"
                  data-testid="box-score-team-tabs"
                  className="grid grid-cols-2 sm:inline-grid gap-1.5 sm:gap-2 w-full sm:w-auto">
                  {(['away', 'home'] as const).map((side) => {
                    const team = side === 'away' ? away : home;
                    const pal = side === 'away' ? awayPal : homePal;
                    const isUserClub = Boolean(
                      userTeamId && team.id === userTeamId,
                    );
                    const hasPotg = Boolean(potg && potg.teamId === team.id);
                    const active = activeSide === side;
                    const activeText = getContrastText(pal.badgeBg);
                    return (
                      <button
                        key={side}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        data-testid={`box-score-tab-${side}`}
                        onClick={() => setActiveSide(side)}
                        className="px-3.5 py-2 min-h-[40px] rounded-xl text-xs sm:text-sm font-bold border transition-all flex items-center justify-center gap-2 min-w-0"
                        style={{
                          backgroundColor: active
                            ? pal.badgeBg
                            : THEME.surfaceRecessed,
                          color: active ? activeText : THEME.inkSecondary,
                          borderColor: active
                            ? pal.accentColor
                            : THEME.borderHairline,
                          boxShadow: active
                            ? `0 0 0 1px ${pal.accentColor}40`
                            : undefined,
                        }}>
                        <span
                          aria-hidden="true"
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{
                            backgroundColor: active
                              ? activeText
                              : pal.badgeBg,
                            opacity: active ? 0.85 : 0.9,
                          }}
                        />
                        <span className="truncate">
                          {team.city} ({team.code})
                        </span>
                        {hasPotg && (
                          <span
                            title="Includes Player of the Game"
                            aria-hidden="true"
                            className="text-[11px] leading-none shrink-0"
                            style={{color: active ? activeText : '#FBBF24'}}>
                            ★
                          </span>
                        )}
                        {isUserClub && (
                          <span
                            className="text-[9px] font-mono font-extrabold px-1 py-0.5 rounded shrink-0"
                            style={{
                              backgroundColor: active
                                ? 'rgba(0, 0, 0, 0.22)'
                                : THEME.goldSoft,
                              color: active ? activeText : THEME.gold,
                            }}>
                            YOU
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Selected Club Batting & Pitching Stat Tables */}
                <div className="space-y-4">
                  {activeSide === 'away' ? (
                    <TeamBoxSection
                      team={away}
                      teams={teams}
                      batting={box.awayBatting}
                      pitching={box.awayPitching}
                      isUser={away.id === userTeamId}
                      potgPlayerId={potg?.playerId}
                      onOpenPlayerCard={onOpenPlayerCard}
                    />
                  ) : (
                    <TeamBoxSection
                      team={home}
                      teams={teams}
                      batting={box.homeBatting}
                      pitching={box.homePitching}
                      isUser={home.id === userTeamId}
                      potgPlayerId={potg?.playerId}
                      onOpenPlayerCard={onOpenPlayerCard}
                    />
                  )}
                </div>

                {/* Key Scoring Plays */}
                {box.scoringPlays.length > 0 && (
                  <div
                    className="rounded-xl border p-3"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderHairline,
                    }}>
                    <h3
                      className="text-xs font-bold uppercase tracking-wider mb-2"
                      style={{color: THEME.inkSecondary}}>
                      Scoring Summary
                    </h3>
                    <ul className="space-y-1 text-xs sm:text-sm">
                      {box.scoringPlays.map((play, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2 leading-snug">
                          <span
                            className="font-mono text-[11px] font-bold shrink-0 mt-0.5"
                            style={{
                              color: play.startsWith('WALK-OFF')
                                ? THEME.crimson
                                : THEME.emerald,
                            }}>
                            •
                          </span>
                          <span>{play}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            ) : (
              <div className="space-y-3">
                {potg && (
                  <div
                    data-testid="box-score-potg-card"
                    className="rounded-xl border py-2 px-3 flex flex-wrap items-center justify-between gap-2"
                    style={{
                      background:
                        'linear-gradient(135deg, rgba(245, 158, 11, 0.13) 0%, #121C27 52%, rgba(16, 185, 129, 0.11) 100%)',
                      borderColor: 'rgba(245, 158, 11, 0.42)',
                      boxShadow: 'inset 3px 0 0 #F59E0B',
                    }}>
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span
                        className="px-1.5 py-0.5 rounded border text-[9.5px] font-mono font-extrabold uppercase tracking-wider leading-none"
                        style={{
                          backgroundColor: THEME.goldSoft,
                          borderColor: THEME.goldBorder,
                          color: '#FBBF24',
                        }}>
                        ★ PLAYER OF THE GAME
                      </span>
                      <span className="text-sm font-extrabold">
                        {potg.playerName}
                      </span>
                      <span
                        className="text-[11px] font-mono"
                        style={{color: THEME.inkSecondary}}>
                        ({potg.position} · {potg.teamCode})
                      </span>
                    </div>
                    <span className="font-mono text-xs font-bold tabular-nums">
                      {potg.statLine}
                    </span>
                  </div>
                )}
                <div
                  className="rounded-xl border p-5 text-center text-sm"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: THEME.borderHairline,
                    color: THEME.inkSecondary,
                  }}>
                  Detailed play-by-play box score archived for this earlier
                  non-user matchup. Final score and pitching decisions are
                  preserved above.
                </div>
              </div>
            )}
        </div>
      </div>
    </div>
  );
}

function TeamBoxSection({
  team,
  teams,
  batting,
  pitching,
  isUser,
  potgPlayerId,
  onOpenPlayerCard,
}: {
  team: Team;
  teams: Record<string, Team>;
  batting: NonNullable<ScheduledGame['boxScore']>['awayBatting'];
  pitching: NonNullable<ScheduledGame['boxScore']>['awayPitching'];
  isUser: boolean;
  potgPlayerId?: string;
  onOpenPlayerCard?: (player: Player, teamId?: string) => void;
}) {
  const pal = resolveTeamPalette(team);
  const handleInspect = (playerId: string) => {
    if (!onOpenPlayerCard) return;
    const found = findBoxScorePlayer(teams, playerId, team.id);
    if (found) onOpenPlayerCard(found.player, found.team.id);
  };
  return (
    <div
      className="rounded-xl border overflow-hidden"
      style={{
        backgroundColor: THEME.cardBg,
        borderColor: isUser ? pal.accentColor : THEME.borderHairline,
      }}>
      <div
        className="px-3 py-2 border-b flex items-center justify-between"
        style={{
          borderColor: THEME.borderHairline,
          backgroundColor: isUser ? pal.heroTo : THEME.headerBg,
        }}>
        <div className="flex items-center gap-2">
          <SquareClubBadge team={team} size="xs" />
          <h4 className="text-sm font-bold">
            {team.city} {team.mascot}
          </h4>
        </div>
        <span
          className="text-[11px] font-mono uppercase tracking-wider"
          style={{color: THEME.inkSecondary}}>
          Batting &amp; Pitching
        </span>
      </div>

      {/* Batting Table */}
      <div className="w-full max-w-full overflow-x-auto overscroll-x-contain rounded-lg touch-auto">
        <table className="w-full text-xs tabular-nums whitespace-nowrap">
          <thead>
            <tr
              className="border-b text-left"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: THEME.inkMuted,
              }}>
              <th
                className="sticky left-0 z-10 py-1.5 px-2.5 font-semibold"
                style={{backgroundColor: THEME.surfaceRecessed}}>
                BATTER
              </th>
              <th className="py-1.5 px-1.5 text-center font-semibold">POS</th>
              <th className="py-1.5 px-1.5 text-right font-semibold">AB</th>
              <th className="py-1.5 px-1.5 text-right font-semibold">R</th>
              <th className="py-1.5 px-1.5 text-right font-semibold">H</th>
              <th className="py-1.5 px-1.5 text-right font-semibold">RBI</th>
              <th className="py-1.5 px-1.5 text-right font-semibold">BB</th>
              <th className="py-1.5 px-1.5 text-right font-semibold">SO</th>
              <th className="py-1.5 px-1.5 text-right font-semibold">HR</th>
              <th className="py-1.5 px-1.5 text-right font-semibold">SB</th>
              <th className="py-1.5 px-3 text-right font-semibold">AVG</th>
            </tr>
          </thead>
          <tbody style={{fontFamily: THEME.fontMono}}>
            {batting.map((b) => {
              const isPotg = Boolean(potgPlayerId && b.playerId === potgPlayerId);
              return (
              <tr
                key={b.playerId}
                data-potg-row={isPotg ? 'true' : undefined}
                className="border-b last:border-b-0 hover:bg-[#182636]"
                style={{
                  borderColor: THEME.borderHairline,
                  backgroundColor: isPotg
                    ? 'rgba(245, 158, 11, 0.11)'
                    : undefined,
                  boxShadow: isPotg ? 'inset 3px 0 0 #F59E0B' : undefined,
                }}>
                <td
                  className="sticky left-0 z-10 py-1.5 px-2.5 font-medium whitespace-nowrap"
                  style={{
                    fontFamily: THEME.fontSans,
                    backgroundColor: isPotg ? '#21221E' : THEME.cardBg,
                    boxShadow: isPotg ? 'inset 3px 0 0 #F59E0B' : undefined,
                  }}>
                  {onOpenPlayerCard ? (
                    <button
                      type="button"
                      onClick={() => handleInspect(b.playerId)}
                      className="hover:underline text-left font-semibold">
                      {b.name}
                    </button>
                  ) : (
                    b.name
                  )}
                  {isPotg && (
                    <span
                      data-testid="box-score-potg-row-badge"
                      className="ml-1.5 inline-flex items-center gap-0.5 text-[9.5px] font-mono font-extrabold px-1.5 py-0.5 rounded border align-middle leading-none"
                      style={{
                        background:
                          'linear-gradient(90deg, rgba(245, 158, 11, 0.22), rgba(16, 185, 129, 0.18))',
                        borderColor: 'rgba(245, 158, 11, 0.5)',
                        color: '#FBBF24',
                      }}>
                      ★ POTG
                    </span>
                  )}
                  {b.teamCode && (
                    <span
                      className="ml-1.5 text-[10px] font-mono"
                      style={{color: THEME.inkMuted}}>
                      ({b.teamCode})
                    </span>
                  )}
                  {b.hr > 0 && (
                    <span
                      className="ml-1.5 text-[10px] font-mono font-bold px-1 rounded"
                      style={{
                        backgroundColor: THEME.emeraldSoft,
                        color: THEME.emerald,
                      }}>
                      {b.hr > 1 ? `${b.hr} HR` : 'HR'}
                    </span>
                  )}
                </td>
                <td
                  className="py-1.5 px-1.5 text-center text-[11px]"
                  style={{color: THEME.inkMuted}}>
                  {b.position}
                </td>
                <td className="py-1.5 px-1.5 text-right">{b.ab}</td>
                <td className="py-1.5 px-1.5 text-right">{b.r}</td>
                <td className="py-1.5 px-1.5 text-right font-semibold">
                  {b.h}
                </td>
                <td className="py-1.5 px-1.5 text-right">{b.rbi}</td>
                <td className="py-1.5 px-1.5 text-right">{b.bb}</td>
                <td className="py-1.5 px-1.5 text-right">{b.so}</td>
                <td className="py-1.5 px-1.5 text-right">{b.hr}</td>
                <td className="py-1.5 px-1.5 text-right">{b.sb}</td>
                <td
                  className="py-1.5 px-3 text-right"
                  style={{color: THEME.inkSecondary}}>
                  {b.seasonAvg}
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Pitching Table */}
      <div
        className="w-full max-w-full overflow-x-auto overscroll-x-contain touch-auto border-t"
        style={{borderColor: THEME.borderHairline}}>
        <table className="w-full text-xs tabular-nums whitespace-nowrap">
          <thead>
            <tr
              className="border-b text-left"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: THEME.inkMuted,
              }}>
              <th
                className="sticky left-0 z-10 py-1.5 px-2.5 font-semibold"
                style={{backgroundColor: THEME.surfaceRecessed}}>
                PITCHER
              </th>
              <th className="py-1.5 px-1.5 text-center font-semibold">DEC</th>
              <th className="py-1.5 px-1.5 text-right font-semibold">IP</th>
              <th className="py-1.5 px-1.5 text-right font-semibold">H</th>
              <th className="py-1.5 px-1.5 text-right font-semibold">R</th>
              <th className="py-1.5 px-1.5 text-right font-semibold">ER</th>
              <th className="py-1.5 px-1.5 text-right font-semibold">BB</th>
              <th className="py-1.5 px-1.5 text-right font-semibold">SO</th>
              <th className="py-1.5 px-1.5 text-right font-semibold">HR</th>
              <th
                className="py-1.5 px-1.5 text-right font-semibold"
                title="Inherited Runners - Inherited Runners Scored (charged to responsible pitcher)">
                IR-S
              </th>
              <th
                className="py-1.5 px-1.5 text-right font-semibold"
                title="Pitches-Strikes">
                P-S
              </th>
              <th className="py-1.5 px-3 text-right font-semibold">ERA</th>
            </tr>
          </thead>
          <tbody style={{fontFamily: THEME.fontMono}}>
            {pitching.map((p, idx) => {
              const isQs =
                p.qualityStart ?? (idx === 0 && p.outs >= 18 && p.er <= 3);
              const isBs = Boolean(p.blownSave);
              const isPotg = Boolean(potgPlayerId && p.playerId === potgPlayerId);
              return (
                <tr
                  key={p.playerId}
                  data-potg-row={isPotg ? 'true' : undefined}
                  className="border-b last:border-b-0 hover:bg-[#182636]"
                  style={{
                    borderColor: THEME.borderHairline,
                    backgroundColor: isPotg
                      ? 'rgba(245, 158, 11, 0.11)'
                      : undefined,
                    boxShadow: isPotg ? 'inset 3px 0 0 #F59E0B' : undefined,
                  }}>
                  <td
                    className="sticky left-0 z-10 py-1.5 px-2.5 font-medium whitespace-nowrap"
                    style={{
                      fontFamily: THEME.fontSans,
                      backgroundColor: isPotg ? '#21221E' : THEME.cardBg,
                      boxShadow: isPotg ? 'inset 3px 0 0 #F59E0B' : undefined,
                    }}>
                    {onOpenPlayerCard ? (
                      <button
                        type="button"
                        onClick={() => handleInspect(p.playerId)}
                        className="hover:underline text-left font-semibold">
                        {p.name}
                      </button>
                    ) : (
                      p.name
                    )}{' '}
                    <span
                      className="text-[10px] font-mono"
                      style={{color: THEME.inkMuted}}>
                      ({p.teamCode ? `${p.teamCode} · ${p.role}` : p.role})
                    </span>
                    {isPotg && (
                      <span
                        data-testid="box-score-potg-row-badge"
                        className="ml-1.5 inline-flex items-center gap-0.5 text-[9.5px] font-mono font-extrabold px-1.5 py-0.5 rounded border align-middle leading-none"
                        style={{
                          background:
                            'linear-gradient(90deg, rgba(245, 158, 11, 0.22), rgba(16, 185, 129, 0.18))',
                          borderColor: 'rgba(245, 158, 11, 0.5)',
                          color: '#FBBF24',
                        }}>
                        ★ POTG
                      </span>
                    )}
                  </td>
                  <td className="py-1.5 px-1.5 text-center whitespace-nowrap">
                    <div className="inline-flex items-center justify-center gap-1">
                      {p.decision && (
                        <span
                          className="px-1.5 py-0.5 rounded text-[10px] font-bold"
                          style={{
                            backgroundColor:
                              p.decision === 'W'
                                ? THEME.emeraldSoft
                                : p.decision === 'L'
                                  ? THEME.crimsonSoft
                                  : THEME.goldSoft,
                            color:
                              p.decision === 'W'
                                ? THEME.emerald
                                : p.decision === 'L'
                                  ? THEME.crimson
                                  : THEME.gold,
                          }}>
                          {p.decision}
                        </span>
                      )}
                      {isBs && (
                        <span
                          title="Blown Save"
                          className="px-1.5 py-0.5 rounded text-[10px] font-bold"
                          style={{
                            backgroundColor: THEME.crimsonSoft,
                            color: THEME.crimson,
                          }}>
                          BS
                        </span>
                      )}
                      {isQs && (
                        <span
                          title="Quality Start (6.0+ IP, <= 3 ER)"
                          className="px-1.5 py-0.5 rounded text-[10px] font-bold"
                          style={{
                            backgroundColor: THEME.infoBg,
                            color: THEME.infoText,
                          }}>
                          QS
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-1.5 px-1.5 text-right font-semibold">
                    {formatIp(p.outs)}
                  </td>
                  <td className="py-1.5 px-1.5 text-right">{p.h}</td>
                  <td className="py-1.5 px-1.5 text-right">{p.r}</td>
                  <td className="py-1.5 px-1.5 text-right">{p.er}</td>
                  <td className="py-1.5 px-1.5 text-right">{p.bb}</td>
                  <td className="py-1.5 px-1.5 text-right font-semibold">
                    {p.so}
                  </td>
                  <td className="py-1.5 px-1.5 text-right">{p.hr ?? 0}</td>
                  <td
                    className="py-1.5 px-1.5 text-right"
                    data-testid={`box-pitcher-irs-${p.playerId}`}
                    title={
                      (p.inheritedRunners ?? 0) > 0
                        ? `Inherited ${p.inheritedRunners} runner${p.inheritedRunners === 1 ? '' : 's'}, ${p.inheritedRunnersScored ?? 0} scored (charged to responsible pitcher)`
                        : 'No inherited runners'
                    }
                    style={{
                      color:
                        (p.inheritedRunnersScored ?? 0) > 0
                          ? THEME.gold
                          : (p.inheritedRunners ?? 0) > 0
                            ? THEME.emerald
                            : THEME.inkMuted,
                    }}>
                    {(p.inheritedRunners ?? 0) > 0
                      ? `${p.inheritedRunners}-${p.inheritedRunnersScored ?? 0}`
                      : '—'}
                  </td>
                  <td
                    className="py-1.5 px-1.5 text-right"
                    title={
                      typeof p.strikes === 'number'
                        ? `${p.pitchesThrown ?? 0} pitches, ${Math.min(p.pitchesThrown ?? 0, Math.max(0, p.strikes))} strikes`
                        : `${p.pitchesThrown ?? 0} pitches`
                    }>
                    {typeof p.strikes === 'number'
                      ? `${p.pitchesThrown ?? 0}-${Math.min(p.pitchesThrown ?? 0, Math.max(0, p.strikes))}`
                      : (p.pitchesThrown ?? 0)}
                  </td>
                  <td
                    className="py-1.5 px-3 text-right"
                    style={{color: THEME.inkSecondary}}>
                    {p.seasonEra}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ============================================================================
// MID-SEASON ALL-STAR GAME SHOWCASE MODAL (DARK SLATE)
// ============================================================================

export function AllStarModal({
  season,
  onSimToAllStar,
  onWatchGameDay,
  onSimulateAllStar,
  onOpenBoxScore,
  onClose,
}: {
  season: SeasonState;
  onSimToAllStar: () => void | Promise<void>;
  onWatchGameDay: () => void;
  onSimulateAllStar: () => void;
  onOpenBoxScore: (game: ScheduledGame) => void;
  onClose: () => void;
}) {
  const [rosterTab, setRosterTab] = useState<LeagueId>('East');
  const allStar = season.allStar;
  if (!allStar) return null;

  const userPal = resolveTeamPalette(season.teams[season.userTeamId]);
  const reachedBreak = season.currentDayIndex >= allStar.dayIndex;
  const activeList =
    rosterTab === 'East' ? allStar.eastSelections : allStar.westSelections;
  const hitters = activeList.filter(
    (e) => e.role === 'STARTER' || e.role === 'BENCH',
  );
  const pitchers = activeList.filter(
    (e) => e.role === 'SP' || e.role === 'RP' || e.role === 'CL',
  );

  const renderRosterRows = (entries: AllStarRosterEntry[]) => (
    <div
      className="divide-y divide-[#223142]"
      style={{borderColor: THEME.borderHairline}}>
      {entries.map((entry) => {
        const isUserClub = entry.teamId === season.userTeamId;
        return (
          <div
            key={entry.playerId}
            className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
            style={{
              backgroundColor: isUserClub ? userPal.heroTo : THEME.cardBg,
              borderColor: THEME.borderHairline,
              boxShadow: isUserClub
                ? `inset 3px 0 0 ${userPal.accentColor}`
                : undefined,
            }}>
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-7 text-center py-0.5 rounded text-[10px] font-mono font-bold shrink-0"
                style={{
                  backgroundColor: entry.isStarter
                    ? THEME.emeraldSoft
                    : THEME.surfaceRecessed,
                  color: entry.isStarter ? THEME.emerald : THEME.inkSecondary,
                }}>
                {entry.position}
              </span>
              <PlayerPortrait
                id={entry.playerId}
                name={entry.name}
                ethnicity={entry.ethnicity}
                age={entry.age}
                position={entry.position}
                jerseyNumber={entry.jerseyNumber}
                portraitSeed={entry.portraitSeed}
                primaryColor={entry.teamColor}
                secondaryColor={entry.teamSecondaryColor}
                teamMonogram={entry.teamCode.slice(0, 2)}
                size="xs"
              />
              <div className="min-w-0">
                <div className="font-bold truncate flex items-center gap-1.5">
                  <span>{entry.name}</span>
                  <span
                    className="text-[10px] font-mono font-semibold"
                    style={{color: THEME.inkMuted}}>
                    {entry.teamCode}
                  </span>
                  {entry.isStarter && (
                    <span
                      className="text-[9px] font-mono font-bold px-1 rounded border"
                      style={{
                        backgroundColor: THEME.goldSoft,
                        borderColor: THEME.goldBorder,
                        color: THEME.gold,
                      }}>
                      STARTER
                    </span>
                  )}
                </div>
                <div
                  className="text-[11px] font-mono tabular-nums truncate"
                  style={{color: THEME.inkSecondary}}>
                  {entry.selectionStatLine}
                </div>
              </div>
            </div>
            <span
              className="font-mono font-bold text-xs shrink-0"
              style={{color: THEME.inkPrimary}}>
              {entry.overall}
            </span>
          </div>
        );
      })}
    </div>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Mid-Season All-Star Game"
      data-playground-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-[2px]"
      onClick={onClose}>
      <div
        className="w-[calc(100vw-1rem)] max-w-4xl max-h-[92dvh] flex flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.goldBorder,
          color: THEME.inkPrimary,
        }}
        onClick={(e) => e.stopPropagation()}>
        {/* Non-Scrolling Header */}
        <div
          className="px-3.5 sm:px-4 py-2.5 border-b flex items-center justify-between gap-2 shrink-0"
          style={{
            backgroundColor: '#1E1B11',
            borderColor: THEME.goldBorder,
          }}>
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className="w-9 h-9 rounded-xl border flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: THEME.goldSoft,
                  borderColor: THEME.goldBorder,
                }}>
                <Star size={18} color={THEME.gold} fill={THEME.gold} />
              </div>
              <div className="min-w-0">
                <h2
                  className="text-lg sm:text-xl font-extrabold uppercase tracking-tight leading-tight truncate"
                  style={{fontFamily: THEME.fontDisplay}}>
                  {season.year} All-Star Game (Day {ALL_STAR_DAY})
                </h2>
                <p
                  className="text-xs font-mono"
                  style={{color: THEME.gold}}>
                  Day {allStar.dayIndex + 1} · {formatDateReadable(allStar.dateStr)} ·{' '}
                  {allStar.hostBallpark} · West All-Stars at East All-Stars
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close All-Star Modal"
              className="min-w-[40px] min-h-[40px] rounded-xl border flex items-center justify-center hover:bg-[#1C2C3D] shrink-0"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.goldBorder,
                color: THEME.inkPrimary,
              }}>
              <X size={18} />
            </button>
          </div>

        <div className="flex-1 min-h-0 overflow-y-auto touch-auto p-3.5 sm:p-4 space-y-3.5">
            {/* Result / Action Banner */}
            <div
              className="rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
              }}>
              <div className="space-y-1 min-w-0">
                {allStar.played && allStar.game ? (
                  <>
                    <div
                      className="text-xs font-mono font-bold uppercase tracking-wider"
                      style={{color: THEME.emerald}}>
                      Exhibition Final · Regular-Season Records Unaffected
                    </div>
                    <div
                      className="text-xl font-bold font-mono tabular-nums"
                      style={{color: THEME.inkPrimary}}>
                      West All-Stars {allStar.game.awayScore} – East All-Stars{' '}
                      {allStar.game.homeScore}
                    </div>
                    {allStar.mvpPlayerName && (
                      <div className="text-xs sm:text-sm font-semibold flex flex-wrap items-center gap-1.5">
                        <Trophy size={14} color={THEME.gold} />
                        <span>
                          All-Star MVP:{' '}
                          <strong>{allStar.mvpPlayerName}</strong> (
                          {allStar.mvpTeamCode}) — {allStar.mvpStatLine}
                        </span>
                      </div>
                    )}
                  </>
                ) : allStar.rostersSelected ? (
                  <>
                    <div
                      className="text-xs font-mono font-bold uppercase tracking-wider"
                      style={{color: THEME.gold}}>
                      Official Rosters Selected From First-Half Stats
                    </div>
                    <p className="text-sm font-semibold">
                      Every one of the 30 franchises is represented across the
                      20-man East League and West League squads.
                    </p>
                  </>
                ) : (
                  <>
                    <div
                      className="text-xs font-mono font-bold uppercase tracking-wider"
                      style={{color: THEME.inkMuted}}>
                      Awaiting Day {ALL_STAR_DAY} All-Star Game
                    </div>
                    <p className="text-sm" style={{color: THEME.inkSecondary}}>
                      Rosters are dynamically selected from first-half season
                      statistics when the schedule reaches{' '}
                      <strong style={{color: THEME.inkPrimary}}>
                        Day {allStar.dayIndex + 1} ({formatDateReadable(allStar.dateStr)})
                      </strong>
                      .
                    </p>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {allStar.played && allStar.game ? (
                  <button
                    type="button"
                    onClick={() => onOpenBoxScore(allStar.game!)}
                    className="px-4 py-2.5 min-h-[44px] rounded-xl font-bold text-sm flex items-center gap-2"
                    style={{backgroundColor: THEME.emerald, color: '#0A1118'}}>
                    <Trophy size={16} />
                    All-Star Box Score
                  </button>
                ) : reachedBreak && allStar.rostersSelected ? (
                  <>
                    <button
                      type="button"
                      onClick={onWatchGameDay}
                      className="px-4 py-2.5 min-h-[44px] rounded-xl font-bold text-sm flex items-center gap-1.5"
                      style={{backgroundColor: '#EDF4FC', color: '#0A1118'}}>
                      <Activity size={16} />
                      Watch Game Day
                    </button>
                    <button
                      type="button"
                      onClick={onSimulateAllStar}
                      className="px-4 py-2.5 min-h-[44px] rounded-xl border font-bold text-sm hover:bg-[#1C2C3D]"
                      style={{
                        backgroundColor: THEME.cardBg,
                        borderColor: THEME.borderStrong,
                        color: THEME.inkPrimary,
                      }}>
                      Simulate All-Star
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={onSimToAllStar}
                    className="px-4 py-2.5 min-h-[44px] rounded-xl font-bold text-sm flex items-center gap-1.5"
                    style={{backgroundColor: THEME.gold, color: '#0A1118'}}>
                    <Play size={15} fill="currentColor" />
                    Sim to All-Star Break
                  </button>
                )}
              </div>
            </div>

            {allStar.rostersSelected && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {(['East', 'West'] as const).map((lg) => (
                      <button
                        key={lg}
                        type="button"
                        onClick={() => setRosterTab(lg)}
                        className="px-3.5 py-2 min-h-[40px] rounded-xl text-xs sm:text-sm font-bold border transition-colors"
                        style={{
                          backgroundColor:
                            rosterTab === lg
                              ? lg === 'East'
                                ? '#2563EB'
                                : '#E11D48'
                              : THEME.surfaceRecessed,
                          color:
                            rosterTab === lg ? '#FFFFFF' : THEME.inkSecondary,
                          borderColor:
                            rosterTab === lg
                              ? 'transparent'
                              : THEME.borderHairline,
                        }}>
                        {lg === 'East'
                          ? `East All-Stars (${allStar.eastSelections.length})`
                          : `West All-Stars (${allStar.westSelections.length})`}
                      </button>
                    ))}
                  </div>
                  <span
                    className="text-xs font-mono"
                    style={{color: THEME.inkMuted}}>
                    Highlighted = your franchise&apos;s All-Stars
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div
                    className="rounded-xl border overflow-hidden"
                    style={{borderColor: THEME.borderHairline}}>
                    <div
                      className="px-3 py-2 border-b text-xs font-bold uppercase tracking-wider"
                      style={{
                        backgroundColor: THEME.headerBg,
                        borderColor: THEME.borderHairline,
                      }}>
                      {rosterTab} Position Players ({hitters.length})
                    </div>
                    {renderRosterRows(hitters)}
                  </div>

                  <div
                    className="rounded-xl border overflow-hidden"
                    style={{borderColor: THEME.borderHairline}}>
                    <div
                      className="px-3 py-2 border-b text-xs font-bold uppercase tracking-wider"
                      style={{
                        backgroundColor: THEME.headerBg,
                        borderColor: THEME.borderHairline,
                      }}>
                      {rosterTab} Pitching Staff ({pitchers.length})
                    </div>
                    {renderRosterRows(pitchers)}
                  </div>
                </div>
              </div>
            )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// CLUB SWITCHER / NEW SEASON FRANCHISE PICKER MODAL (DARK SLATE)
// ============================================================================

export function ClubSwitcherModal({
  season,
  onSelectSwitchClub,
  onStartNewSeasonWithClub,
  onClose,
}: {
  season: SeasonState;
  onSelectSwitchClub: (teamId: string) => void;
  onStartNewSeasonWithClub: (teamId: string) => void;
  onClose: () => void;
}) {
  const [leagueTab, setLeagueTab] = useState<LeagueId>(
    season.teams[season.userTeamId]?.league ?? 'East',
  );
  const [selectedId, setSelectedId] = useState<string>(season.userTeamId);

  const divisions: DivisionName[] = ['North', 'Central', 'South'];
  const selectedTeam = season.teams[selectedId];
  const selectedPal = resolveTeamPalette(selectedTeam);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Franchise Selector"
      data-playground-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-[2px]"
      onClick={onClose}>
      <div
        className="w-[calc(100vw-1rem)] max-w-5xl max-h-[92dvh] flex flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderStrong,
          color: THEME.inkPrimary,
        }}
        onClick={(e) => e.stopPropagation()}>
        <div
          className="px-3.5 sm:px-4 py-2.5 border-b flex items-center justify-between gap-2 shrink-0"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
            <div className="flex items-center gap-2.5 min-w-0">
              <HexClubCrest team={selectedTeam} size={32} />
              <div className="min-w-0">
                <h2
                  className="text-lg sm:text-xl font-extrabold uppercase tracking-tight leading-tight truncate"
                  style={{fontFamily: THEME.fontDisplay}}>
                  30-Club Franchise Directory
                </h2>
                <p className="text-xs" style={{color: THEME.inkSecondary}}>
                  Take over any club immediately (instantly themes your
                  clubhouse) or launch a fresh 162-game season.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Franchise Selector"
              className="min-w-[40px] min-h-[40px] rounded-xl border flex items-center justify-center hover:bg-[#1C2C3D] shrink-0"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: THEME.inkPrimary,
              }}>
              <X size={18} />
            </button>
          </div>

        <div className="flex-1 min-h-0 overflow-y-auto touch-auto p-3 sm:p-4 space-y-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {(['East', 'West'] as LeagueId[]).map((lg) => (
              <button
                key={lg}
                type="button"
                onClick={() => setLeagueTab(lg)}
                className="px-3 py-1.5 min-h-[38px] rounded-xl text-xs sm:text-sm font-bold border transition-colors"
                style={{
                  backgroundColor:
                    leagueTab === lg
                      ? selectedPal.badgeBg
                      : THEME.surfaceRecessed,
                  color:
                    leagueTab === lg
                      ? getContrastText(selectedPal.badgeBg)
                      : THEME.inkSecondary,
                  borderColor:
                    leagueTab === lg
                      ? selectedPal.accentColor
                      : THEME.borderHairline,
                }}>
                {lg === 'East' ? 'East League (15)' : 'West League (15)'}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
              {divisions.map((div) => {
                const divTeams = Object.values(season.teams).filter(
                  (t) => t.league === leagueTab && t.division === div,
                );
                return (
                  <div
                    key={div}
                    className="rounded-xl border overflow-hidden"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderHairline,
                    }}>
                    <div
                      className="px-3 py-1.5 border-b text-xs font-mono font-bold uppercase tracking-wider"
                      style={{
                        backgroundColor: THEME.headerBg,
                        borderColor: THEME.borderHairline,
                        color: THEME.inkSecondary,
                      }}>
                      {leagueTab} — {div}
                    </div>
                    <div
                      className="divide-y divide-[#223142]"
                      style={{borderColor: THEME.borderHairline}}>
                      {divTeams.map((team) => {
                        const pal = resolveTeamPalette(team);
                        const isSelected = team.id === selectedId;
                        const isCurrent = team.id === season.userTeamId;
                        return (
                          <button
                            key={team.id}
                            type="button"
                            onClick={() => setSelectedId(team.id)}
                            className="w-full text-left px-3 py-2.5 min-h-[48px] transition-colors flex flex-col gap-1 hover:bg-[#1A2838]"
                            style={{
                              backgroundColor: isSelected
                                ? pal.heroFrom
                                : THEME.cardBg,
                              borderColor: THEME.borderHairline,
                              boxShadow: isSelected
                                ? `inset 3px 0 0 ${pal.accentColor}`
                                : undefined,
                            }}>
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <SquareClubBadge team={team} size="xs" />
                                <span className="text-sm font-bold truncate">
                                  {team.city} {team.mascot}
                                </span>
                                {isCurrent && (
                                  <span
                                    className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded"
                                    style={{
                                      backgroundColor: THEME.emeraldSoft,
                                      color: THEME.emerald,
                                    }}>
                                    ACTIVE
                                  </span>
                                )}
                              </div>
                              <span
                                className="text-xs font-mono font-semibold tabular-nums shrink-0"
                                style={{color: THEME.inkSecondary}}>
                                {team.wins}-{team.losses}
                              </span>
                            </div>
                            <div
                              className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums"
                              style={{color: THEME.inkSecondary}}>
                              <span>
                                {team.finances?.marketTier ?? 'Mid'} ·{' '}
                                {team.finances?.salaryBudget ?? 145}M CR
                              </span>
                              <span>
                                CON {team.teamContact} · PWR {team.teamPower} ·
                                PIT {team.teamPitching}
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

        {/* Non-Scrolling Sticky Footer */}
        {selectedTeam && (
          <div
            className="px-3.5 sm:px-4 py-2.5 border-t flex flex-wrap items-center justify-between gap-2 shrink-0"
            style={{
              backgroundColor: THEME.headerBg,
              borderColor: THEME.borderHairline,
            }}>
            <div className="flex items-center gap-2 min-w-0">
              <SquareClubBadge team={selectedTeam} size="sm" />
              <span className="text-xs sm:text-sm font-bold truncate">
                {selectedTeam.city} {selectedTeam.mascot} ({selectedTeam.code})
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 ml-auto">
              <button
                type="button"
                onClick={() => onSelectSwitchClub(selectedTeam.id)}
                className="px-3 py-2 min-h-[40px] rounded-xl text-xs sm:text-sm font-bold border transition-colors hover:bg-[#1C2C3D]"
                style={{
                  borderColor: selectedPal.accentColor,
                  color: selectedPal.accentColor,
                  backgroundColor: THEME.surfaceRecessed,
                }}>
                Manage {selectedTeam.code}
              </button>
              <button
                type="button"
                onClick={() => onStartNewSeasonWithClub(selectedTeam.id)}
                className="px-3.5 py-2 min-h-[40px] rounded-xl text-xs sm:text-sm font-bold transition-opacity hover:opacity-95"
                style={{
                  backgroundColor: '#EDF4FC',
                  color: '#0A1118',
                }}>
                New Season ({selectedTeam.code})
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// GAME MENU MODAL (DARK SLATE — COMPACT FOR SHORT LANDSCAPE 800x360)
// ============================================================================

export function GameMenuModal({
  sfxMuted,
  musicEnabled,
  assistOn,
  lastSavedTimeLabel,
  onResume,
  onSaveFranchise,
  onOpenSaveBackup,
  onReturnToSeasonSelector,
  onOpenClubSwitcher,
  onOpenHowToPlay,
  onToggleSfx,
  onToggleMusic,
  onToggleAssist,
}: {
  sfxMuted: boolean;
  musicEnabled: boolean;
  assistOn: boolean;
  lastSavedTimeLabel?: string;
  onResume: () => void;
  onSaveFranchise: () => void;
  onOpenSaveBackup: () => void;
  onReturnToSeasonSelector: () => void;
  onOpenClubSwitcher: () => void;
  onOpenHowToPlay: () => void;
  onToggleSfx: () => void;
  onToggleMusic: () => void;
  onToggleAssist: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Game Menu"
      data-playground-modal="true"
      className="fixed inset-0 z-50 overflow-y-auto touch-auto bg-black/75 backdrop-blur-[2px]"
      onClick={onResume}>
      <div className="min-h-full flex flex-col items-center p-4">
        <div
          className="m-auto w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto rounded-2xl border p-5 [@media(max-height:450px)]:p-3 flex flex-col gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl"
          style={{
            backgroundColor: THEME.cardBg,
            borderColor: THEME.borderStrong,
            color: THEME.inkPrimary,
          }}
          onClick={(e) => e.stopPropagation()}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <SafeAssetImage
                src="assets/images/league_emblem.png"
                alt="Diamond Ledger"
                className="w-6 h-7 object-contain [@media(max-height:450px)]:hidden"
                fallback={<DiamondCrestSvg size={24} />}
              />
              <h2
                className="text-xl sm:text-2xl font-extrabold uppercase tracking-tight leading-tight"
                style={{fontFamily: THEME.fontDisplay}}>
                Diamond Ledger
              </h2>
            </div>
            <span
              className="text-xs font-mono uppercase tracking-wider px-2 py-0.5 rounded-lg border"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: THEME.inkSecondary,
              }}>
              Menu
            </span>
          </div>

          <button
            type="button"
            autoFocus
            onClick={onResume}
            className="w-full min-h-[48px] rounded-xl font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 transition-opacity hover:opacity-95"
            style={{backgroundColor: '#EDF4FC', color: '#0A1118'}}>
            <Play size={18} fill="currentColor" />
            Resume Dashboard
          </button>

          <div className="w-full grid grid-cols-2 gap-2 [@media(max-height:450px)]:gap-1.5">
            <button
              type="button"
              data-testid="menu-save-franchise"
              onClick={onSaveFranchise}
              title="Manually save current franchise progress"
              className="min-h-[48px] px-2.5 py-1.5 rounded-xl border font-bold text-xs sm:text-sm flex flex-col items-center justify-center leading-tight transition-colors hover:brightness-110"
              style={{
                backgroundColor: THEME.emeraldSoft,
                borderColor: THEME.emeraldBorder,
                color: THEME.emerald,
              }}>
              <span className="flex items-center justify-center gap-1.5">
                <SaveDiskSvg size={14} />
                <span>Save Franchise</span>
              </span>
              {lastSavedTimeLabel && (
                <span
                  className="text-[10px] font-mono font-semibold opacity-85 mt-0.5 [@media(max-height:450px)]:hidden"
                  style={{color: THEME.inkPrimary}}>
                  Last saved: {lastSavedTimeLabel}
                </span>
              )}
            </button>
            <button
              type="button"
              data-testid="menu-export-import-save"
              onClick={onOpenSaveBackup}
              title="Export JSON backup or Import a saved franchise"
              className="min-h-[48px] px-2.5 py-1.5 rounded-xl border font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors hover:brightness-110"
              style={{
                backgroundColor: THEME.infoBg,
                borderColor: THEME.infoBorder,
                color: THEME.infoText,
              }}>
              <TransferArrowsSvg size={14} />
              <span>Export / Import</span>
            </button>
            <button
              type="button"
              data-testid="menu-return-season-selector"
              onClick={onReturnToSeasonSelector}
              title="Save & Return to Season Selector"
              className="min-h-[48px] px-3 rounded-xl border font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors hover:bg-[#2A2212]"
              style={{
                backgroundColor: THEME.goldSoft,
                borderColor: THEME.goldBorder,
                color: THEME.gold,
              }}>
              <Home size={16} />
              Season Selector
            </button>
            <button
              type="button"
              onClick={onOpenClubSwitcher}
              className="min-h-[48px] px-3 rounded-xl border font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 hover:bg-[#1C2C3D] transition-colors"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: THEME.inkPrimary,
              }}>
              <Shield size={16} />
              Switch Club
            </button>
            <button
              type="button"
              data-testid="menu-sfx-toggle"
              onClick={onToggleSfx}
              aria-pressed={!sfxMuted}
              title={
                sfxMuted
                  ? 'Unmute Baseball Sound Effects'
                  : 'Mute Baseball Sound Effects'
              }
              className="min-h-[48px] px-3 rounded-xl border font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors"
              style={{
                borderColor: !sfxMuted
                  ? THEME.emeraldBorder
                  : THEME.borderHairline,
                backgroundColor: !sfxMuted
                  ? THEME.emeraldSoft
                  : THEME.surfaceRecessed,
                color: !sfxMuted ? THEME.emerald : THEME.inkSecondary,
              }}>
              {sfxMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
              {sfxMuted ? 'SFX Muted' : 'SFX On'}
            </button>
            <button
              type="button"
              data-testid="menu-bgm-toggle"
              onClick={onToggleMusic}
              title={
                musicEnabled
                  ? `Mute Music: ${BACKGROUND_MUSIC_ASSET.title}`
                  : `Play Music: ${BACKGROUND_MUSIC_ASSET.title}`
              }
              aria-pressed={musicEnabled}
              className="min-h-[48px] px-3 rounded-xl border font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors"
              style={{
                borderColor: musicEnabled
                  ? THEME.emeraldBorder
                  : THEME.borderHairline,
                backgroundColor: musicEnabled
                  ? THEME.emeraldSoft
                  : THEME.surfaceRecessed,
                color: musicEnabled ? THEME.emerald : THEME.inkPrimary,
              }}>
              <BgmNoteIcon enabled={musicEnabled} size={15} />
              Music: {musicEnabled ? 'On' : 'Off'}
            </button>
            <button
              type="button"
              onClick={onToggleAssist}
              className="min-h-[48px] px-3 rounded-xl border font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors"
              style={{
                borderColor: assistOn
                  ? THEME.emeraldBorder
                  : THEME.borderHairline,
                backgroundColor: assistOn
                  ? THEME.emeraldSoft
                  : THEME.surfaceRecessed,
                color: assistOn ? THEME.emerald : THEME.inkPrimary,
              }}>
              <Sparkles size={16} />
              Assist: {assistOn ? 'On' : 'Off'}
            </button>
            <button
              type="button"
              onClick={onOpenHowToPlay}
              className="min-h-[48px] px-3 rounded-xl border font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 hover:bg-[#1C2C3D] transition-colors"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: THEME.inkPrimary,
              }}>
              <HelpCircle size={16} />
              How to Play
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// HOW TO PLAY MODAL (DARK SLATE)
// ============================================================================

export function HowToPlayModal({onClose}: {onClose: () => void}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="How to Play Diamond Ledger"
      data-playground-modal="true"
      className="fixed inset-0 z-50 overflow-y-auto touch-auto bg-black/75 backdrop-blur-[2px]"
      onClick={onClose}>
      <div className="min-h-full flex flex-col items-center p-4">
        <div
          className="m-auto w-full max-w-lg max-h-[calc(100dvh-16px)] overflow-y-auto rounded-2xl border p-5 [@media(max-height:450px)]:p-3 flex flex-col gap-3 shadow-2xl"
          style={{
            backgroundColor: THEME.cardBg,
            borderColor: THEME.borderStrong,
            color: THEME.inkPrimary,
          }}
          onClick={(e) => e.stopPropagation()}>
          <div className="flex items-center justify-between gap-2">
            <h2
              className="text-xl sm:text-2xl font-extrabold uppercase tracking-tight"
              style={{fontFamily: THEME.fontDisplay}}>
              Manager&apos;s Almanac Guide
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Guide"
              className="min-w-[40px] min-h-[40px] rounded-xl border flex items-center justify-center hover:bg-[#1C2C3D]"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: THEME.inkPrimary,
              }}>
              <X size={18} />
            </button>
          </div>

          <div
            className="space-y-2.5 text-xs sm:text-sm leading-relaxed"
            style={{color: THEME.inkSecondary}}>
            <p>
              <strong style={{color: THEME.inkPrimary}}>
                1. Clubhouse &amp; Full 162-Game Schedule:
              </strong>{' '}
              Run your franchise from <strong>Season → Clubhouse</strong> and
              open <strong>Season → Schedule</strong> for the full monthly
              calendar &amp; daily 15-game scoreboard across all 30 clubs,
              headlined by the <strong>Day {ALL_STAR_DAY} All-Star Game</strong>{' '}
              where East and West All-Star squads are selected dynamically from
              live season stats.
            </p>
            <p>
              <strong style={{color: THEME.inkPrimary}}>
                2. Game Day Overhead Field:
              </strong>{' '}
              Tap <strong>PLAY GAME</strong> to watch and manage your
              club&apos;s game (or the All-Star &amp; Postseason games)
              play-by-play on the overhead field. Track baserunners, pitcher
              pitch counts &amp; fatigue, and make <strong>Bullpen</strong>{' '}
              pitching changes before stamina runs dry.
            </p>
            <p>
              <strong style={{color: THEME.inkPrimary}}>
                3. League Leaders &amp; Box Scores:
              </strong>{' '}
              Inspect qualified Top-15 batting (AVG, HR, RBI, OPS, SB) and
              pitching (ERA, W, SO, SV, WHIP) leaderboards across All Leagues,
              East League, or West League, and tap any completed game for full
              inning-by-inning box scores.
            </p>
            <p>
              <strong style={{color: THEME.inkPrimary}}>
                4. Front Office &amp; Staff, Training &amp; Contracts:
              </strong>{' '}
              Hire, inspect Almanac profiles, and train your 5 key staff roles (
              <strong>Manager</strong>, <strong>Hitting Coach</strong>,{' '}
              <strong>Pitching Coach</strong>,{' '}
              <strong>Head Medical Trainer</strong>,{' '}
              <strong>Head Scout</strong>) via <strong>Invest / Upgrade</strong>{' '}
              to boost grades up to 100 (raising their future contract ask). At
              season&apos;s end, negotiate extensions for expiring staff or let
              them walk before continuing into the next season — strictly in{' '}
              <strong>Franchise Credits (CR)</strong>.
            </p>
            <p>
              <strong style={{color: THEME.inkPrimary}}>
                5. Trade Machine &amp; Draft Pick Trading:
              </strong>{' '}
              Open <strong>Clubhouse → Trade</strong> (or click{' '}
              <strong>Trade For</strong> on any rival player&apos;s Almanac
              Card) to swap PLB players, Minor Leaguers, and current or future{' '}
              <strong>Draft Picks</strong> (which directly transfer Day-110
              Draft room ownership). Trades remain open through{' '}
              <strong>Day {TRADE_DEADLINE_DAY} (Trade Deadline)</strong> — starting
              Day {TRADE_DEADLINE_DAY + 1}, trades lock league-wide until next
              season. Players drafted during the current season are trade-locked
              until the following season.
            </p>
            <p>
              <strong style={{color: THEME.inkPrimary}}>
                6. Day 40 Prospect Release, Head Scout Queue &amp; Day 110 Draft:
              </strong>{' '}
              Draft prospects remain locked until <strong>Day 40</strong>. Once
              open, queue targets for your Head Scout to evaluate{' '}
              <strong>sequentially one prospect at a time</strong> (1–6 days
              each based on Head Scout grade) to reveal accurate ratings and
              tool grades, prioritize your queue before Day 110, or invest{' '}
              <strong>750K CR</strong> for an instant pinpoint{' '}
              <strong>1-on-1 Interview</strong> that bypasses the queue. On{' '}
              <strong>Day 110</strong>, enter the <strong>Draft Room</strong>{' '}
              for the 4-round First-Year Player Draft feeding your unified Minor
              League club.
            </p>
            <p>
              <strong style={{color: THEME.inkPrimary}}>
                7. 10-Member MVP Voter Panel (Post-All-Star · Day {ALL_STAR_DAY}+):
              </strong>{' '}
              Once the Day {ALL_STAR_DAY} All-Star Game finishes,{' '}
              <strong>League → MVP Race &amp; Voter Panel</strong> unlocks live
              Hitter MVP &amp; Pitcher MVP straw-poll projections across a
              persistent 10-writer League Media Panel (6 distinct voting
              philosophies, 10-7-5-3-1 ballots). Tap any writer to inspect their
              Top-5 ballot and watch the panel evolve across seasons as older
              writers retire and new voices join.
            </p>
            <p>
              <strong style={{color: THEME.inkPrimary}}>
                8. Almanac History, League Records &amp; Hall of Fame:
              </strong>{' '}
              Open the <strong>History</strong> tab to inspect archived Season
              Champions, MVPs, Cy Youngs, and all 8 Stat Titles, track live
              Single-Season &amp; All-Time Career Records across 8 stats, and
              visit the bronze Hall of Fame Gallery where retiring legends are
              automatically inducted each offseason.
            </p>
            <p className="text-xs font-mono">
              Shortcuts: Space = Sim Day / Next Play · 1–4 = Switch Tabs
              (Season, Clubhouse, League, History) · Esc = Menu / Close
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[48px] rounded-xl font-extrabold text-sm"
            style={{backgroundColor: '#EDF4FC', color: '#0A1118'}}>
            Back to Dashboard
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// SEASON FINALE / CHAMPIONSHIP MODAL (DARK SLATE — SHORT-LANDSCAPE SAFE)
// ============================================================================

export function SeasonFinaleModal({
  season,
  onReviewDashboard,
  onContinueFranchise,
  onHonorContractAndAdvance,
  onAcceptGMOfferAndAdvance,
  onReturnToSeasonSelector,
  onReviewExpiringStaff,
  onOpenHistory,
  onOpenMvpPanel,
  onOpenGMProfile,
  onStartNewSeason,
  onOpenClubSwitcher,
}: {
  season: SeasonState;
  onReviewDashboard: () => void;
  onContinueFranchise: () => void;
  onHonorContractAndAdvance?: () => void;
  onAcceptGMOfferAndAdvance?: (offerId: string) => void;
  onReturnToSeasonSelector?: () => void;
  onReviewExpiringStaff?: () => void;
  onOpenHistory?: () => void;
  onOpenMvpPanel?: () => void;
  onOpenGMProfile?: () => void;
  onStartNewSeason: () => void;
  onOpenClubSwitcher: () => void;
}) {
  const userTeam = season.teams[season.userTeamId];
  if (!userTeam) return null;

  const gm = season.gmProfile;
  const hasPendingGmOffers = Boolean(
    gm &&
      ((gm.pendingOffseasonOffers?.length ?? 0) > 0 ||
        gm.pendingCurrentClubExtension ||
        gm.pendingInterimOffer ||
        gm.lowPerceptionNoOffers ||
        gm.firedOrNotRenewed ||
        gm.isYearOneGraceRetention ||
        (gm.perception < 25 && gm.offseasonDecisionMadeForYear !== season.year)),
  );
  const isUnemployedNoOffers = Boolean(
    gm &&
      gm.firedOrNotRenewed &&
      (gm.pendingOffseasonOffers?.length ?? 0) === 0 &&
      !gm.pendingCurrentClubExtension,
  );
  const gmTier = gm ? getPerceptionTier(gm.perception) : 'Unknown';
  const latestGmSeason = gm?.careerSeasons?.find((s) => s.year === season.year);

  const latestArchive = season.seasonHistory?.find(
    (h) => h.year === season.year,
  );
  const finalMvpBallots = season.mvpVoterPanel?.finalBallotsByYear?.[season.year];
  const champId =
    latestArchive?.champion.teamId ?? season.postseason?.championTeamId;
  const isChamp = champId === userTeam.id;
  const champTeam = champId ? season.teams[champId] : null;
  const expiredStaff = getExpiredUserStaff(season);
  const vacantStaff = getVacantUserStaff(season);
  const staffAttentionCount = expiredStaff.length + vacantStaff.length;

  const topBatter = [...userTeam.roster]
    .filter((p) => p.role === 'STARTER' || p.role === 'BENCH')
    .sort(
      (a, b) =>
        b.batting.hr * 3 + b.batting.rbi - (a.batting.hr * 3 + a.batting.rbi),
    )[0];
  const topPitcher = [...userTeam.roster]
    .filter((p) => p.role === 'SP' || p.role === 'RP' || p.role === 'CL')
    .sort(
      (a, b) =>
        b.pitching.w * 20 + b.pitching.so - (a.pitching.w * 20 + a.pitching.so),
    )[0];

  const finalRoundText = latestArchive?.userFinish.playoffFinishLabel
    ? isChamp
      ? `${season.year} Diamond Classic Champions`
      : latestArchive.userFinish.playoffFinishLabel
    : season.postseason?.userQualified
      ? isChamp
        ? `${season.year} Diamond Classic Champions`
        : `Eliminated in ${getRoundDisplayName(season.postseason.round)}`
      : 'Missed Playoffs';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Season Summary"
      data-playground-modal="true"
      className="fixed inset-0 z-50 overflow-y-auto touch-auto bg-black/75 backdrop-blur-[2px]">
      <div className="min-h-full flex flex-col items-center p-4">
        <div
          className="m-auto w-full max-w-2xl max-h-[calc(100dvh-16px)] overflow-y-auto rounded-2xl border p-5 [@media(max-height:450px)]:p-3 flex flex-col items-center text-center gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl"
          style={{
            backgroundColor: THEME.cardBg,
            borderColor: isChamp ? THEME.goldBorder : THEME.borderStrong,
            color: THEME.inkPrimary,
          }}>
          <div className="[@media(max-height:450px)]:hidden">
            {isChamp ? (
              <SafeAssetImage
                src="assets/images/championship_trophy.png"
                alt="Championship Trophy"
                className="h-24 w-auto object-contain mx-auto"
                fallback={
                  <div
                    className="w-16 h-16 rounded-full border flex items-center justify-center mx-auto"
                    style={{
                      backgroundColor: THEME.goldSoft,
                      borderColor: THEME.goldBorder,
                    }}>
                    <Trophy size={32} color={THEME.gold} />
                  </div>
                }
              />
            ) : (
              <div
                className="w-12 h-12 rounded-full border flex items-center justify-center mx-auto"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderHairline,
                }}>
                <Trophy size={24} color={THEME.inkSecondary} />
              </div>
            )}
          </div>

          <div>
            <div
              className="text-xs font-mono font-bold uppercase tracking-widest"
              style={{color: isChamp ? THEME.gold : THEME.crimson}}>
              {finalRoundText}
            </div>
            <h2
              className="text-2xl sm:text-3xl [@media(max-height:450px)]:text-2xl font-extrabold uppercase tracking-tight leading-tight mt-0.5"
              style={{fontFamily: THEME.fontDisplay}}>
              {isChamp
                ? `${userTeam.city} ${userTeam.mascot} Win It All!`
                : `${season.year} Season Complete`}
            </h2>
            <p
              className="text-xs sm:text-sm mt-1"
              style={{color: THEME.inkSecondary}}>
              {userTeam.city} {userTeam.mascot}:{' '}
              <strong
                className="font-mono tabular-nums"
                style={{color: THEME.inkPrimary}}>
                {userTeam.wins}-{userTeam.losses} (
                {formatPct(userTeam.wins, userTeam.losses)})
              </strong>
              {champTeam && !isChamp
                ? ` · Diamond Classic: ${champTeam.city} ${champTeam.mascot}${latestArchive?.champion.seriesScore ? ` (${latestArchive.champion.seriesScore})` : ''}`
                : ''}
            </p>
          </div>

          {finalMvpBallots && (
            <div
              data-testid="finale-mvp-results-banner"
              className="w-full rounded-xl border p-2.5 text-left space-y-1.5 [@media(max-height:450px)]:hidden"
              style={{
                backgroundColor: THEME.emeraldSoft,
                borderColor: THEME.emeraldBorder,
              }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className="text-[10px] font-mono font-bold uppercase tracking-wider flex items-center gap-1"
                  style={{color: THEME.emerald}}>
                  <Trophy size={11} color={THEME.emerald} />
                  {season.year} Final MVP Vote Results (10-Voter Panel)
                </span>
                {onOpenMvpPanel && (
                  <button
                    type="button"
                    data-testid="finale-inspect-mvp-ballots-btn"
                    onClick={onOpenMvpPanel}
                    className="px-2.5 py-1 rounded-lg font-mono text-[10px] font-extrabold transition-opacity hover:opacity-95"
                    style={{backgroundColor: THEME.emerald, color: '#0A1118'}}>
                    Inspect 10-Voter Ballots →
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] font-mono">
                <div
                  className="rounded-lg border px-2.5 py-1.5 truncate"
                  style={{
                    backgroundColor: THEME.cardBg,
                    borderColor: THEME.borderHairline,
                  }}>
                  <span style={{color: THEME.inkSecondary}}>Hitter MVP:</span>{' '}
                  <strong style={{color: THEME.inkPrimary}}>
                    {finalMvpBallots.hitterMvp.winnerName}
                  </strong>{' '}
                  ({finalMvpBallots.hitterMvp.winnerTeamCode}) ·{' '}
                  <span style={{color: THEME.gold}}>
                    {finalMvpBallots.hitterMvp.isUnanimous
                      ? 'UNANIMOUS 100'
                      : `${finalMvpBallots.hitterMvp.winnerPoints} pts`}
                  </span>
                </div>
                <div
                  className="rounded-lg border px-2.5 py-1.5 truncate"
                  style={{
                    backgroundColor: THEME.cardBg,
                    borderColor: THEME.borderHairline,
                  }}>
                  <span style={{color: THEME.inkSecondary}}>Pitcher MVP:</span>{' '}
                  <strong style={{color: THEME.inkPrimary}}>
                    {finalMvpBallots.pitcherMvp.winnerName}
                  </strong>{' '}
                  ({finalMvpBallots.pitcherMvp.winnerTeamCode}) ·{' '}
                  <span style={{color: THEME.gold}}>
                    {finalMvpBallots.pitcherMvp.isUnanimous
                      ? 'UNANIMOUS 100'
                      : `${finalMvpBallots.pitcherMvp.winnerPoints} pts`}
                  </span>
                </div>
              </div>
            </div>
          )}

          {latestArchive && (
            <div
              className="w-full rounded-xl border p-2.5 text-left space-y-1.5 [@media(max-height:450px)]:hidden"
              style={{
                backgroundColor: THEME.goldSoft,
                borderColor: THEME.goldBorder,
              }}>
              <div className="flex items-center justify-between gap-2">
                <span
                  className="text-[10px] font-mono font-bold uppercase tracking-wider flex items-center gap-1"
                  style={{color: THEME.gold}}>
                  <Star size={11} color={THEME.gold} fill={THEME.gold} />
                  {season.year} Almanac Honors Archived
                </span>
                {onOpenHistory && (
                  <button
                    type="button"
                    onClick={onOpenHistory}
                    className="text-[10px] font-mono font-bold underline"
                    style={{color: THEME.emerald}}>
                    Full Almanac →
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] font-mono">
                <div className="truncate">
                  <span style={{color: THEME.inkSecondary}}>East MVP:</span>{' '}
                  <strong>{latestArchive.eastMvp.name}</strong> (
                  {latestArchive.eastMvp.teamAbbr})
                </div>
                <div className="truncate">
                  <span style={{color: THEME.inkSecondary}}>West MVP:</span>{' '}
                  <strong>{latestArchive.westMvp.name}</strong> (
                  {latestArchive.westMvp.teamAbbr})
                </div>
                <div className="truncate">
                  <span style={{color: THEME.inkSecondary}}>East CY:</span>{' '}
                  <strong>{latestArchive.eastCyYoung.name}</strong> (
                  {latestArchive.eastCyYoung.teamAbbr})
                </div>
                <div className="truncate">
                  <span style={{color: THEME.inkSecondary}}>West CY:</span>{' '}
                  <strong>{latestArchive.westCyYoung.name}</strong> (
                  {latestArchive.westCyYoung.teamAbbr})
                </div>
              </div>
              {latestArchive.notableRecordsBroken.length > 0 && (
                <div
                  className="text-[10px] font-mono font-bold truncate pt-0.5"
                  style={{color: THEME.emerald}}>
                  ★ {latestArchive.notableRecordsBroken[0]}
                </div>
              )}
            </div>
          )}

          <div className="w-full grid grid-cols-2 gap-2 text-left [@media(max-height:450px)]:hidden">
            {topBatter && (
              <div
                className="rounded-xl border p-2.5"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderHairline,
                }}>
                <div
                  className="text-[10px] font-bold uppercase tracking-wider"
                  style={{color: THEME.inkMuted}}>
                  Club Top Bat
                </div>
                <div className="text-sm font-bold truncate mt-0.5">
                  {topBatter.name}
                </div>
                <div
                  className="text-xs font-mono tabular-nums"
                  style={{color: THEME.inkSecondary}}>
                  {formatAvg(topBatter.batting.h, topBatter.batting.ab)} ·{' '}
                  {topBatter.batting.hr} HR · {topBatter.batting.rbi} RBI ·{' '}
                  {formatOps(topBatter.batting)} OPS
                </div>
              </div>
            )}
            {topPitcher && (
              <div
                className="rounded-xl border p-2.5"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderHairline,
                }}>
                <div
                  className="text-[10px] font-bold uppercase tracking-wider"
                  style={{color: THEME.inkMuted}}>
                  Club Top Arm
                </div>
                <div className="text-sm font-bold truncate mt-0.5">
                  {topPitcher.name}
                </div>
                <div
                  className="text-xs font-mono tabular-nums"
                  style={{color: THEME.inkSecondary}}>
                  {topPitcher.pitching.w}-{topPitcher.pitching.l} ·{' '}
                  {formatEra(topPitcher.pitching)} ERA · {topPitcher.pitching.so}{' '}
                  K · {formatWhip(topPitcher.pitching)} WHIP
                </div>
              </div>
            )}
          </div>

          {staffAttentionCount > 0 && onReviewExpiringStaff && (
            <div
              className="w-full rounded-xl border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-left text-xs"
              style={{
                backgroundColor: THEME.crimsonSoft,
                borderColor: THEME.crimsonBorder,
                color: THEME.crimson,
              }}>
              <span className="font-bold flex items-center gap-1.5">
                <Clock size={14} className="shrink-0" />
                {expiredStaff.length > 0
                  ? `${expiredStaff.length} Staff ${expiredStaff.length === 1 ? 'Contract Expired' : 'Contracts Expired'}`
                  : `${vacantStaff.length} Vacant Staff Role`}
              </span>
              <button
                type="button"
                onClick={onReviewExpiringStaff}
                className="px-2.5 py-1 min-h-[34px] rounded-lg font-bold text-[11px] text-white"
                style={{backgroundColor: '#DC2626'}}>
                Review Contracts →
              </button>
            </div>
          )}

          {/* GM Career Perception Update & Off-Season Rival Contract Offers */}
          {gm && (
            <div
              className="w-full rounded-xl border p-3 space-y-2.5 text-left"
              style={{
                backgroundColor: THEME.headerBg,
                borderColor: THEME.borderStrong,
              }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Shield size={14} color={THEME.gold} />
                  <span className="text-xs font-extrabold uppercase tracking-wider text-[#F3F7FB]">
                    GM Career &amp; Off-Season Contract Offers
                  </span>
                </div>
                <div className="flex items-center gap-1.5 font-mono text-[11px]">
                  <span style={{color: THEME.inkSecondary}}>
                    {gmTier} ({gm.perception}/100)
                  </span>
                  {latestGmSeason && latestGmSeason.perceptionDelta !== 0 && (
                    <span
                      className="px-1.5 py-0.5 rounded font-bold"
                      style={{
                        backgroundColor:
                          latestGmSeason.perceptionDelta > 0
                            ? THEME.emeraldSoft
                            : THEME.crimsonSoft,
                        color:
                          latestGmSeason.perceptionDelta > 0
                            ? THEME.emerald
                            : THEME.crimson,
                      }}>
                      {latestGmSeason.perceptionDelta > 0
                        ? `+${latestGmSeason.perceptionDelta}`
                        : latestGmSeason.perceptionDelta}
                    </span>
                  )}
                  {onOpenGMProfile && (
                    <button
                      type="button"
                      onClick={onOpenGMProfile}
                      className="text-[10px] font-bold underline ml-1"
                      style={{color: THEME.emerald}}>
                      GM Profile →
                    </button>
                  )}
                </div>
              </div>

              {hasPendingGmOffers &&
              onHonorContractAndAdvance &&
              onAcceptGMOfferAndAdvance ? (
                <GMContractOffersPanel
                  season={season}
                  onHonorContractAndAdvance={onHonorContractAndAdvance}
                  onAcceptOfferAndAdvance={onAcceptGMOfferAndAdvance}
                  onReturnToSeasonSelector={onReturnToSeasonSelector}
                  compact
                />
              ) : (
                <div
                  className="text-xs font-mono"
                  style={{color: THEME.inkSecondary}}>
                  Active Contract: {formatGmSalaryCr(gm.contract.salary, true)}{' '}
                  · {gm.contract.yearsRemaining}/{gm.contract.yearsTotal} yrs
                  remaining
                </div>
              )}
            </div>
          )}

          <div className="w-full flex flex-col gap-2">
            <div className="w-full grid grid-cols-1 [@media(max-height:450px)]:grid-cols-2 gap-2">
              {!isUnemployedNoOffers && (
                <button
                  type="button"
                  autoFocus
                  onClick={
                    hasPendingGmOffers &&
                    gm &&
                    gm.contract.yearsRemaining > 0 &&
                    onHonorContractAndAdvance
                      ? onHonorContractAndAdvance
                      : onContinueFranchise
                  }
                  data-testid="continue-next-season-button"
                  className="w-full min-h-[48px] px-3 rounded-xl font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5"
                  style={{backgroundColor: '#EDF4FC', color: '#0A1118'}}>
                  <Play size={15} fill="currentColor" />
                  {gm?.isYearOneGraceRetention && gm.contract.yearsRemaining > 0
                    ? `Continue into Year 2 Off-Season with ${userTeam.city} ${userTeam.mascot}`
                    : `Enter ${season.year + 1} Off-Season (8 Weeks)`}
                </button>
              )}
              <button
                type="button"
                onClick={onStartNewSeason}
                data-testid="start-button"
                className="w-full min-h-[48px] px-3 rounded-xl border font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 hover:bg-[#1C2C3D]"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderStrong,
                  color: THEME.inkPrimary,
                }}>
                <RotateCw size={15} />
                New Franchise
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {onOpenHistory ? (
                <button
                  type="button"
                  onClick={onOpenHistory}
                  className="min-h-[48px] px-3 rounded-xl border font-semibold text-xs sm:text-sm"
                  style={{
                    backgroundColor: THEME.goldSoft,
                    borderColor: THEME.goldBorder,
                    color: THEME.gold,
                  }}>
                  View Almanac
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenClubSwitcher}
                  className="min-h-[48px] px-3 rounded-xl border font-semibold text-xs sm:text-sm hover:bg-[#1C2C3D]"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: THEME.borderHairline,
                    color: THEME.inkPrimary,
                  }}>
                  Pick Club
                </button>
              )}
              <button
                type="button"
                onClick={onReviewDashboard}
                className="min-h-[48px] px-3 rounded-xl border font-semibold text-xs sm:text-sm hover:bg-[#1C2C3D]"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderHairline,
                  color: THEME.inkPrimary,
                }}>
                Review Stats
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// ROSTER MOVE MODAL: CALL UP & OPTION DOWN (DARK SLATE)
// ============================================================================

export function RosterSwapModal({
  season,
  mode,
  subjectPlayer,
  onConfirmSwap,
  onDirectSendDown,
  onDirectCallUp,
  onDirectRelease,
  onClose,
}: {
  season: SeasonState;
  mode: 'CALL_UP' | 'SEND_DOWN';
  subjectPlayer: Player;
  onConfirmSwap: (callUpMinorId: string, sendDownMlbId: string) => void;
  onDirectSendDown?: (sendDownMlbId: string) => void;
  onDirectCallUp?: (callUpMinorId: string) => void;
  onDirectRelease?: (releaseMlbId: string) => void;
  onClose: () => void;
}) {
  const team = season.teams[season.userTeamId];
  const pal = resolveTeamPalette(team);
  const isSubjectPitcher = isPitcherPlayerSafe(subjectPlayer);
  const legality = useMemo(() => evaluateProRosterLegality(team), [team]);

  const directRemoveCheck = useMemo(() => {
    if (!team || mode !== 'SEND_DOWN') return {ok: true};
    return validateManualProRosterChange(team, subjectPlayer, null);
  }, [team, mode, subjectPlayer]);

  const canDirectCallUp = mode === 'CALL_UP' && Boolean(onDirectCallUp);

  const [moveType, setMoveType] = useState<'DIRECT' | 'SWAP' | 'RELEASE'>(() => {
    if (mode === 'SEND_DOWN') {
      return directRemoveCheck.ok ? 'DIRECT' : 'SWAP';
    }
    return canDirectCallUp ? 'DIRECT' : 'SWAP';
  });

  const candidates = useMemo(() => {
    if (!team) return [];
    const pool = mode === 'CALL_UP' ? team.roster : team.minorRoster ?? [];
    return [...pool]
      .map((cand) => {
        const check =
          mode === 'CALL_UP'
            ? validateManualProRosterChange(team, cand, subjectPlayer)
            : validateManualProRosterChange(team, subjectPlayer, cand);
        return {cand, legal: check.ok, reason: check.reason};
      })
      .sort((a, b) => {
        if (a.legal !== b.legal) return a.legal ? -1 : 1;
        const aPitch = isPitcherPlayerSafe(a.cand);
        const bPitch = isPitcherPlayerSafe(b.cand);
        const aMatch = aPitch === isSubjectPitcher ? 0 : 1;
        const bMatch = bPitch === isSubjectPitcher ? 0 : 1;
        if (aMatch !== bMatch) return aMatch - bMatch;
        return mode === 'CALL_UP'
          ? a.cand.overall - b.cand.overall
          : b.cand.overall - a.cand.overall ||
              b.cand.potential - a.cand.potential;
      });
  }, [team, mode, isSubjectPitcher, subjectPlayer]);

  const [selectedCounterpartId, setSelectedCounterpartId] = useState<string>(
    () => candidates.find((c) => c.legal)?.cand.id ?? candidates[0]?.cand.id ?? '',
  );

  if (!team) return null;

  const selectedEntry = candidates.find(
    (c) => c.cand.id === selectedCounterpartId,
  );
  const selectedCounterpart = selectedEntry?.cand;

  const canConfirm =
    moveType === 'DIRECT'
      ? mode === 'SEND_DOWN'
        ? directRemoveCheck.ok && Boolean(onDirectSendDown)
        : canDirectCallUp
      : moveType === 'RELEASE'
        ? mode === 'SEND_DOWN' &&
          directRemoveCheck.ok &&
          Boolean(onDirectRelease)
        : Boolean(selectedCounterpart && selectedEntry?.legal);

  const handleConfirm = () => {
    if (!canConfirm) return;
    if (moveType === 'DIRECT') {
      if (mode === 'SEND_DOWN' && onDirectSendDown) {
        onDirectSendDown(subjectPlayer.id);
      } else if (mode === 'CALL_UP' && onDirectCallUp) {
        onDirectCallUp(subjectPlayer.id);
      }
      onClose();
      return;
    }
    if (moveType === 'RELEASE' && mode === 'SEND_DOWN' && onDirectRelease) {
      onDirectRelease(subjectPlayer.id);
      onClose();
      return;
    }
    if (!selectedCounterpart) return;
    if (mode === 'CALL_UP') {
      onConfirmSwap(subjectPlayer.id, selectedCounterpart.id);
    } else {
      onConfirmSwap(selectedCounterpart.id, subjectPlayer.id);
    }
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Roster Move: Call Up, Option Down, or Release"
      data-playground-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-[2px]"
      onClick={onClose}>
      <div
        className="w-[calc(100vw-1rem)] max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderStrong,
          color: THEME.inkPrimary,
        }}
        onClick={(e) => e.stopPropagation()}>
        {/* Non-Scrolling Header */}
        <div
          className="px-3.5 sm:px-4 py-2.5 border-b flex items-center justify-between gap-2 shrink-0"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="w-8 h-8 rounded-xl flex items-center justify-center font-mono font-bold text-base shrink-0"
                style={{
                  backgroundColor:
                    mode === 'CALL_UP' ? THEME.emeraldSoft : THEME.crimsonSoft,
                  color: mode === 'CALL_UP' ? THEME.emerald : THEME.crimson,
                }}>
                {mode === 'CALL_UP' ? '↑' : '↓'}
              </span>
              <div className="min-w-0">
                <h2
                  className="text-lg sm:text-xl font-extrabold uppercase tracking-tight truncate"
                  style={{fontFamily: THEME.fontDisplay}}>
                  {mode === 'CALL_UP'
                    ? canDirectCallUp
                      ? 'Roster Move: Call Up to Pro Roster'
                      : 'Roster Move: Call Up & Option Down'
                    : 'Roster Move: Option Down or Release'}
                </h2>
                <p
                  className="text-xs font-mono"
                  style={{color: THEME.inkSecondary}}>
                  {legality.total} PRO · {legality.hitters}H /{' '}
                  {legality.pitchers}P (Min {MIN_PRO_HITTERS}H / {MIN_PRO_PITCHERS}P)
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Roster Move Modal"
              className="min-w-[40px] min-h-[40px] rounded-xl border flex items-center justify-center hover:bg-[#1C2C3D] shrink-0"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: THEME.inkPrimary,
              }}>
              <X size={18} />
            </button>
          </div>

        <div className="flex-1 min-h-0 overflow-y-auto touch-auto p-3.5 sm:p-4 space-y-3">
            {/* Subject Player Card */}
            <div
              className="rounded-xl border p-3 flex items-center justify-between gap-3"
              style={{
                backgroundColor:
                  mode === 'CALL_UP' ? THEME.emeraldSoft : THEME.goldSoft,
                borderColor:
                  mode === 'CALL_UP' ? THEME.emeraldBorder : THEME.goldBorder,
              }}>
              <div className="flex items-center gap-3 min-w-0">
                <PlayerPortrait
                  id={subjectPlayer.id}
                  name={subjectPlayer.name}
                  ethnicity={subjectPlayer.ethnicity}
                  age={subjectPlayer.age}
                  position={subjectPlayer.position}
                  jerseyNumber={subjectPlayer.jerseyNumber}
                  portraitSeed={subjectPlayer.portraitSeed}
                  primaryColor={team.primaryColor}
                  secondaryColor={team.secondaryColor}
                  accentColor={pal.accentColor}
                  teamMonogram={pal.monogram}
                  size="md"
                  showJerseyBadge
                  eager
                />
                <div className="min-w-0">
                  <div
                    className="text-[10px] font-mono font-bold uppercase tracking-wider"
                    style={{
                      color: mode === 'CALL_UP' ? THEME.emerald : THEME.gold,
                    }}>
                    {mode === 'CALL_UP'
                      ? 'Promoting Minor League → Pro'
                      : moveType === 'RELEASE'
                        ? 'Releasing Pro → Free Agency'
                        : 'Optioning Pro → Minors'}
                  </div>
                  <div className="text-sm sm:text-base font-bold truncate">
                    {subjectPlayer.name} ({subjectPlayer.position})
                  </div>
                  <div
                    className="text-xs font-mono"
                    style={{color: THEME.inkSecondary}}>
                    Age {subjectPlayer.age} · OVR {subjectPlayer.overall} · POT{' '}
                    {subjectPlayer.potential}
                  </div>
                </div>
              </div>
              <span
                className="px-2 py-1 rounded-lg border font-mono text-[11px] font-bold shrink-0"
                style={{
                  backgroundColor: THEME.cardBg,
                  borderColor: THEME.borderHairline,
                }}>
                {(() => {
                  if (mode === 'CALL_UP') {
                    const eligible = isEligibleForCallupBoost(
                      subjectPlayer,
                      season.year,
                    );
                    const boost = computeProspectCallupBoost(subjectPlayer);
                    if (eligible && boost.fan > 0) {
                      return `+${boost.fan} Fan Buzz`;
                    }
                    return 'Prospect Recall';
                  }
                  if (
                    hasActiveCallupBoostReversalWindow(
                      subjectPlayer,
                      season.year,
                      season.currentDayIndex,
                    )
                  ) {
                    return 'Reverts Call-Up Buzz';
                  }
                  return subjectPlayer.overall >= 76 || subjectPlayer.isAllStar
                    ? '-3 Morale Risk'
                    : 'Option to Minors';
                })()}
              </span>
            </div>

            {/* Action Mode Selector Pills */}
            {mode === 'SEND_DOWN' && (
              <div className="flex flex-wrap items-center gap-1.5">
                {onDirectSendDown && (
                  <button
                    type="button"
                    data-testid="roster-move-mode-direct-option"
                    onClick={() => setMoveType('DIRECT')}
                    className="px-3 py-1.5 min-h-[36px] rounded-xl border text-xs font-bold transition-colors"
                    style={{
                      backgroundColor:
                        moveType === 'DIRECT'
                          ? pal.badgeBg
                          : THEME.surfaceRecessed,
                      color:
                        moveType === 'DIRECT'
                          ? getContrastText(pal.badgeBg)
                          : THEME.inkSecondary,
                      borderColor:
                        moveType === 'DIRECT'
                          ? pal.accentColor
                          : THEME.borderHairline,
                    }}>
                    Option Directly to Minors
                  </button>
                )}
                <button
                  type="button"
                  data-testid="roster-move-mode-swap"
                  onClick={() => setMoveType('SWAP')}
                  className="px-3 py-1.5 min-h-[36px] rounded-xl border text-xs font-bold transition-colors"
                  style={{
                    backgroundColor:
                      moveType === 'SWAP'
                        ? pal.badgeBg
                        : THEME.surfaceRecessed,
                    color:
                      moveType === 'SWAP'
                        ? getContrastText(pal.badgeBg)
                        : THEME.inkSecondary,
                    borderColor:
                      moveType === 'SWAP'
                        ? pal.accentColor
                        : THEME.borderHairline,
                  }}>
                  Option &amp; Recall (1-for-1 Swap)
                </button>
                {onDirectRelease && (
                  <button
                    type="button"
                    data-testid="roster-move-mode-release"
                    onClick={() => setMoveType('RELEASE')}
                    className="px-3 py-1.5 min-h-[36px] rounded-xl border text-xs font-bold transition-colors"
                    style={{
                      backgroundColor:
                        moveType === 'RELEASE'
                          ? THEME.crimsonSoft
                          : THEME.surfaceRecessed,
                      color:
                        moveType === 'RELEASE'
                          ? THEME.crimson
                          : THEME.inkSecondary,
                      borderColor:
                        moveType === 'RELEASE'
                          ? THEME.crimsonBorder
                          : THEME.borderHairline,
                    }}>
                    Release to Free Agency
                  </button>
                )}
              </div>
            )}

            {mode === 'CALL_UP' && canDirectCallUp && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  data-testid="roster-move-mode-direct-callup"
                  onClick={() => setMoveType('DIRECT')}
                  className="px-3 py-1.5 min-h-[36px] rounded-xl border text-xs font-bold transition-colors"
                  style={{
                    backgroundColor:
                      moveType === 'DIRECT'
                        ? THEME.emerald
                        : THEME.surfaceRecessed,
                    color:
                      moveType === 'DIRECT' ? '#0A1118' : THEME.inkSecondary,
                    borderColor:
                      moveType === 'DIRECT'
                        ? THEME.emerald
                        : THEME.borderHairline,
                  }}>
                  Call Up Directly ({legality.total} → {legality.total + 1} PRO)
                </button>
                <button
                  type="button"
                  data-testid="roster-move-mode-swap"
                  onClick={() => setMoveType('SWAP')}
                  className="px-3 py-1.5 min-h-[36px] rounded-xl border text-xs font-bold transition-colors"
                  style={{
                    backgroundColor:
                      moveType === 'SWAP'
                        ? pal.badgeBg
                        : THEME.surfaceRecessed,
                    color:
                      moveType === 'SWAP'
                        ? getContrastText(pal.badgeBg)
                        : THEME.inkSecondary,
                    borderColor:
                      moveType === 'SWAP'
                        ? pal.accentColor
                        : THEME.borderHairline,
                  }}>
                  1-for-1 Swap with Pro Player
                </button>
              </div>
            )}

            {/* Direct Move / Release Summary or Validation Warning */}
            {(moveType === 'DIRECT' || moveType === 'RELEASE') && (
              <div
                data-testid="roster-move-direct-panel"
                className="rounded-xl border p-3.5 text-xs space-y-1.5"
                style={{
                  backgroundColor:
                    mode === 'SEND_DOWN' && !directRemoveCheck.ok
                      ? THEME.crimsonSoft
                      : THEME.surfaceRecessed,
                  borderColor:
                    mode === 'SEND_DOWN' && !directRemoveCheck.ok
                      ? THEME.crimsonBorder
                      : THEME.borderHairline,
                }}>
                {mode === 'SEND_DOWN' && !directRemoveCheck.ok ? (
                  <>
                    <div
                      className="font-bold uppercase tracking-wider"
                      style={{color: THEME.crimson}}>
                      Move Blocked — Minimum Pro Roster Floor
                    </div>
                    <p style={{color: THEME.inkPrimary}}>
                      {directRemoveCheck.reason}
                    </p>
                    <p style={{color: THEME.inkSecondary}}>
                      Switch to &quot;Option &amp; Recall (1-for-1 Swap)&quot; and
                      recall a Minor League{' '}
                      {isSubjectPitcher ? 'pitcher' : 'hitter'} to maintain at
                      least {MIN_PRO_HITTERS} hitters and {MIN_PRO_PITCHERS}{' '}
                      pitchers.
                    </p>
                  </>
                ) : mode === 'SEND_DOWN' ? (
                  <>
                    <div className="font-bold" style={{color: THEME.inkPrimary}}>
                      {moveType === 'RELEASE'
                        ? `Release ${subjectPlayer.name} (${subjectPlayer.position}) to Free Agency`
                        : `Option ${subjectPlayer.name} (${subjectPlayer.position}) directly to Minor League`}
                    </div>
                    <p style={{color: THEME.inkSecondary}}>
                      Pro roster changes from {legality.total} PRO →{' '}
                      {legality.total - 1} PRO (
                      {legality.hitters - (isSubjectPitcher ? 0 : 1)}H /{' '}
                      {legality.pitchers - (isSubjectPitcher ? 1 : 0)}P).
                      {moveType === 'RELEASE'
                        ? ' Releases contract and clears salary immediately.'
                        : ' Separate PLB & MiLB stats are preserved.'}
                    </p>
                  </>
                ) : (
                  <>
                    <div className="font-bold" style={{color: THEME.emerald}}>
                      Promote {subjectPlayer.name} ({subjectPlayer.position})
                      directly to Pro Roster
                    </div>
                    <p style={{color: THEME.inkSecondary}}>
                      Pro roster moves from {legality.total} PRO →{' '}
                      {legality.total + 1} PRO (
                      {legality.hitters + (isSubjectPitcher ? 0 : 1)}H /{' '}
                      {legality.pitchers + (isSubjectPitcher ? 1 : 0)}P).
                    </p>
                  </>
                )}
              </div>
            )}

            {/* Candidate Selection List (1-for-1 Swap Mode) */}
            {moveType === 'SWAP' && (
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider mb-1.5">
                  {mode === 'CALL_UP'
                    ? `Select an Active Pro Player to Option Down to Minor League (Min ${MIN_PRO_HITTERS}H / ${MIN_PRO_PITCHERS}P)`
                    : `Select a Minor League Player to Call Up to Pro Roster (Min ${MIN_PRO_HITTERS}H / ${MIN_PRO_PITCHERS}P)`}
                </h3>
                <div
                  className="rounded-xl border divide-y divide-[#223142] max-h-[270px] overflow-y-auto touch-auto"
                  style={{
                    borderColor: THEME.borderHairline,
                    backgroundColor: THEME.surfaceRecessed,
                  }}>
                  {candidates.length === 0 ? (
                    <div
                      className="p-4 text-center text-xs"
                      style={{color: THEME.inkMuted}}>
                      No eligible swap candidates found.
                    </div>
                  ) : (
                    candidates.map(({cand, legal}) => {
                      const selected = cand.id === selectedCounterpartId;
                      const isPitch = isPitcherPlayerSafe(cand);
                      const sameSide = isPitch === isSubjectPitcher;
                      return (
                        <button
                          key={cand.id}
                          type="button"
                          disabled={!legal}
                          onClick={() => setSelectedCounterpartId(cand.id)}
                          className="w-full px-3 py-2 text-left flex items-center justify-between gap-2 text-xs transition-colors hover:bg-[#1C2C3D] disabled:opacity-45 disabled:cursor-not-allowed"
                          style={{
                            backgroundColor: selected
                              ? pal.heroFrom
                              : THEME.cardBg,
                            borderColor: THEME.borderHairline,
                            boxShadow: selected
                              ? `inset 3px 0 0 ${pal.accentColor}`
                              : undefined,
                          }}>
                          <div className="flex items-center gap-2.5 min-w-0">
                            <PlayerPortrait
                              id={cand.id}
                              name={cand.name}
                              ethnicity={cand.ethnicity}
                              age={cand.age}
                              position={cand.position}
                              jerseyNumber={cand.jerseyNumber}
                              portraitSeed={cand.portraitSeed}
                              primaryColor={team.primaryColor}
                              secondaryColor={team.secondaryColor}
                              accentColor={pal.accentColor}
                              teamMonogram={pal.monogram}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="font-bold flex flex-wrap items-center gap-1.5">
                                <span className="truncate">{cand.name}</span>
                                <span
                                  className="px-1 py-0.5 rounded border font-mono text-[10px]"
                                  style={{
                                    backgroundColor: THEME.surfaceRecessed,
                                    borderColor: THEME.borderHairline,
                                  }}>
                                  {cand.position}
                                </span>
                                {mode === 'SEND_DOWN' && (
                                  <span
                                    className="px-1 py-0.5 rounded font-mono text-[10px]"
                                    style={{
                                      backgroundColor: THEME.emeraldSoft,
                                      color: THEME.emerald,
                                    }}>
                                    MiLB
                                  </span>
                                )}
                                {sameSide && legal && (
                                  <span
                                    className="text-[9px] font-mono font-bold"
                                    style={{color: THEME.emerald}}>
                                    Role Match
                                  </span>
                                )}
                                {!legal && (
                                  <span
                                    className="text-[9px] font-mono font-bold"
                                    style={{color: THEME.crimson}}>
                                    Min {MIN_PRO_HITTERS}H/{MIN_PRO_PITCHERS}P
                                  </span>
                                )}
                              </div>
                              <div
                                className="text-[11px] font-mono truncate"
                                style={{color: THEME.inkSecondary}}>
                                Age {cand.age} · OVR {cand.overall} · POT{' '}
                                {cand.potential}
                                {mode === 'SEND_DOWN'
                                  ? ` · ${formatMinorQuickLine(cand)}`
                                  : !isPitch
                                    ? ` · ${formatAvg(cand.batting.h, cand.batting.ab)} AVG, ${cand.batting.hr} HR`
                                    : ` · ${formatEra(cand.pitching)} ERA, ${cand.pitching.so} SO`}
                              </div>
                            </div>
                          </div>
                          <span
                            className="font-mono text-[11px] font-bold shrink-0"
                            style={{
                              color: !legal
                                ? THEME.crimson
                                : selected
                                  ? pal.accentColor
                                  : THEME.inkMuted,
                            }}>
                            {!legal
                              ? 'Blocked'
                              : selected
                                ? 'Selected ✓'
                                : 'Select'}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}

        </div>

        {/* Non-Scrolling Sticky Footer */}
        <div
          className="px-3.5 sm:px-4 py-2.5 border-t flex flex-wrap items-center justify-end gap-2 shrink-0"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 min-h-[42px] rounded-xl border text-xs sm:text-sm font-bold hover:bg-[#1C2C3D]"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderStrong,
              color: THEME.inkPrimary,
            }}>
            Cancel
          </button>
          <button
            type="button"
            data-testid="roster-move-confirm-btn"
            disabled={!canConfirm}
            onClick={handleConfirm}
            className="px-4 py-2 min-h-[42px] rounded-xl text-xs sm:text-sm font-extrabold disabled:opacity-45"
            style={{
              backgroundColor:
                moveType === 'RELEASE' ? THEME.crimson : '#EDF4FC',
              color: '#0A1118',
            }}>
            {moveType === 'RELEASE'
              ? 'Confirm Release'
              : moveType === 'DIRECT'
                ? mode === 'SEND_DOWN'
                  ? 'Option to Minors'
                  : 'Call Up to Pro'
                : 'Confirm Roster Swap'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// FRANCHISE TAKEOVER INTRO STORY: "FRONT OFFICE BRIEFING" MODAL (SKIPPABLE)
// ============================================================================

export function FrontOfficeBriefingModal({
  season,
  onDismiss,
}: {
  season: SeasonState;
  onDismiss: () => void;
}) {
  const userTeam = season.teams[season.userTeamId];
  if (!userTeam) return null;

  const pal = resolveTeamPalette(userTeam);
  const ownerPatience = Math.round(season.pulse?.ownerApproval ?? 35);
  const ownerMandate = season.pulse?.ownerMandate || DEFAULT_OWNER_MANDATE;
  const gmContract = season.gmProfile?.contract;
  const gmSalaryLabel = formatGmSalaryCr(
    gmContract?.salary ?? INITIAL_GM_SALARY_CR,
    true,
  );
  const gmYears = gmContract?.yearsTotal ?? INITIAL_GM_YEARS;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Front Office Briefing"
      data-playground-modal="true"
      data-testid="front-office-briefing-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-[3px]">
      <div
        className="w-[calc(100vw-1rem)] max-w-2xl max-h-[calc(100dvh-16px)] flex flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: pal.accentColor,
          color: THEME.inkPrimary,
          boxShadow: `0 24px 60px rgba(0,0,0,0.65), 0 0 0 1px ${pal.accentColor}38`,
        }}
        onClick={(e) => e.stopPropagation()}>
        {/* Sticky Non-Scrolling Top Header with Clean Skip Button */}
        <div
          className="px-3.5 sm:px-5 py-3 [@media(max-height:450px)]:py-2 border-b flex items-center justify-between gap-2.5 shrink-0"
          style={{
            background: `linear-gradient(135deg, ${pal.heroFrom} 0%, ${THEME.headerBg} 100%)`,
            borderColor: THEME.borderHairline,
          }}>
          <div className="flex items-center gap-3 min-w-0">
            <HexClubCrest team={userTeam} size={40} />
            <div className="min-w-0">
              <div
                className="text-[10px] sm:text-[11px] font-mono font-bold uppercase tracking-[0.18em]"
                style={{color: pal.accentColor}}>
                FRONT OFFICE BRIEFING · SEASON {season.year}
              </div>
              <h2
                className="text-lg sm:text-2xl [@media(max-height:450px)]:text-lg font-extrabold uppercase tracking-tight leading-tight truncate text-white"
                style={{fontFamily: THEME.fontDisplay}}>
                {userTeam.city} {userTeam.mascot} — Franchise Takeover
              </h2>
            </div>
          </div>

          <button
            type="button"
            data-testid="briefing-skip-button"
            onClick={onDismiss}
            className="px-3 py-1.5 min-h-[38px] rounded-xl border text-xs font-bold transition-colors hover:bg-[#1C2C3D] shrink-0"
            style={{
              backgroundColor: 'rgba(10, 17, 24, 0.72)',
              borderColor: THEME.borderStrong,
              color: THEME.inkPrimary,
            }}>
            Skip
          </button>
        </div>

        {/* Scrollable Middle Content — Guaranteed Zero Clipping on 9:16 Portrait & Short Landscape */}
        <div className="flex-1 min-h-0 overflow-y-auto touch-auto p-3.5 sm:p-5 [@media(max-height:450px)]:p-3 space-y-3 [@media(max-height:450px)]:space-y-2">
          {/* Narrative Story Block */}
          <div
            className="rounded-xl border p-3.5 [@media(max-height:450px)]:p-2.5 space-y-2 text-xs sm:text-sm leading-relaxed"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
              color: THEME.inkSecondary,
            }}>
            <p style={{color: THEME.inkPrimary}}>
              Welcome to the General Manager&apos;s chair. Ownership has brought
              you in to rescue the struggling, bottom-tier{' '}
              <strong style={{color: pal.accentColor}}>
                {userTeam.city} {userTeam.mascot}
              </strong>{' '}
              after years of cellar finishes and empty seats at{' '}
              <strong>{userTeam.ballpark}</strong>.
            </p>
            <p>
              You inherit an aging, underperforming veteran roster paired with
              raw young prospects, a{' '}
              <strong style={{color: THEME.crimson}}>
                subpar coaching &amp; scouting staff
              </strong>
              , an outdated single-deck bleacher park, skeptical fans, and an
              impatient owner demanding a disciplined turnaround. Ownership has
              offered you a{' '}
              <strong style={{color: THEME.emerald}}>
                {gmYears}-Year GM Contract at {gmSalaryLabel}
              </strong>{' '}
              to rebuild the roster and earn league-wide respect.
            </p>
          </div>

          {/* Official Owner Mandate Card (with Rebuild Era Pill & Owner Patience %) */}
          <div
            data-testid="briefing-owner-mandate-card"
            className="rounded-xl border px-3.5 py-3 [@media(max-height:450px)]:py-2 space-y-2"
            style={{
              backgroundColor: THEME.goldSoft,
              borderColor: THEME.goldBorder,
            }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className="text-[10px] font-mono font-bold uppercase tracking-widest"
                style={{color: THEME.gold}}>
                OFFICIAL OWNER MANDATE
              </span>
              <span
                className="px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold uppercase shrink-0"
                style={{
                  backgroundColor: THEME.cardBg,
                  borderColor: THEME.goldBorder,
                  color: THEME.gold,
                }}>
                REBUILD ERA
              </span>
            </div>
            <div
              className="text-xs sm:text-sm font-bold leading-snug"
              style={{color: THEME.inkPrimary}}>
              &ldquo;{ownerMandate}&rdquo;
            </div>
            <div
              className="pt-2 border-t flex items-center justify-between gap-3"
              style={{borderColor: 'rgba(245, 158, 11, 0.24)'}}>
              <span
                className="text-[10px] font-mono font-bold uppercase tracking-wider shrink-0"
                style={{color: THEME.inkSecondary}}>
                OWNER PATIENCE
              </span>
              <div className="flex items-center gap-2 min-w-0 flex-1 max-w-[190px]">
                <div
                  className="flex-1 h-1.5 rounded-full overflow-hidden"
                  style={{backgroundColor: 'rgba(10, 17, 24, 0.55)'}}>
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.max(0, Math.min(100, ownerPatience))}%`,
                      backgroundColor: THEME.gold,
                    }}
                  />
                </div>
                <span
                  data-testid="briefing-owner-patience-value"
                  className="px-2 py-0.5 rounded-md border font-mono text-xs font-extrabold tabular-nums shrink-0"
                  style={{
                    backgroundColor: THEME.cardBg,
                    borderColor: THEME.goldBorder,
                    color: THEME.gold,
                  }}>
                  {ownerPatience}%
                </span>
              </div>
            </div>
          </div>

          {/* Initial GM Contract Card */}
          <div
            data-testid="briefing-gm-contract-card"
            className="rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 min-w-0"
            style={{
              backgroundColor: THEME.headerBg,
              borderColor: THEME.borderHairline,
            }}>
            <span
              className="text-[10px] font-mono font-bold uppercase tracking-wider"
              style={{color: THEME.inkMuted}}>
              Initial GM Contract
            </span>
            <span
              className="px-2.5 py-0.5 rounded-md border font-mono text-xs font-extrabold tabular-nums shrink-0"
              style={{
                backgroundColor: THEME.emeraldSoft,
                borderColor: THEME.emeraldBorder,
                color: THEME.emerald,
              }}>
              {gmYears} Yrs · {gmSalaryLabel}
            </span>
          </div>
        </div>

        {/* Sticky Non-Scrolling Bottom Action Bar */}
        <div
          className="px-3.5 sm:px-5 py-3 [@media(max-height:450px)]:py-2 border-t flex items-center justify-end shrink-0"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <button
            type="button"
            autoFocus
            data-testid="briefing-accept-button"
            onClick={onDismiss}
            className="w-full sm:w-auto px-5 py-2.5 min-h-[48px] rounded-xl font-extrabold text-xs sm:text-sm uppercase tracking-wider flex items-center justify-center gap-2 transition-opacity hover:opacity-95 shadow-lg"
            style={{
              backgroundColor: THEME.emerald,
              color: '#0A1118',
            }}>
            <Play size={15} fill="currentColor" />
            <span>
              Accept {gmYears}-Year GM Contract &amp; Begin Rebuild
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
