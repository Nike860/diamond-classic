import {
  ArrowLeft,
  Info,
  Shield,
  Star,
  Trophy,
  X,
} from 'lucide-react';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {formatDateReadable} from '../baseballEngine';
import type {
  DilemmaDeltaPill,
  ExpiringContractsNotification,
  GameMomentCategory,
  IncomingTradeOffer,
  InjuryReturnNotification,
  InsiderInterview,
  LeagueWireFilter,
  LeagueWireItem,
  Player,
  PowerRankingsEdition,
  SeasonState,
  StaffInsight,
  WeeklyDevAttrDelta,
  WeeklyDevCoachSection,
  WeeklyDevPlayerEntry,
  WeeklyDevReport,
} from '../baseballTypes';
import {
  DEFAULT_OWNER_MANDATE,
  MIN_PRO_HITTERS,
  MIN_PRO_PITCHERS,
  resolveTeamPalette,
  THEME,
} from '../constants';
import {
  formatCreditsM,
  getTeamPayroll,
} from '../franchiseEngine';
import {getPerceptionTier, getPerceptionTierSpec} from '../gmCareerEngine';
import {
  getInjuryLockoutInboxId,
  getLeagueWireUnreadCounts,
  getNormalizedInterviewExchanges,
  getOwnerMandateInboxId,
  getPersonalityTraitLabel,
  getPlayerPersonalityTrait,
  getProIlPlayerInboxId,
  getProRosterLegalityInboxId,
  isHighSignalNewsWireItem,
  isPowerRankingsEditionRead,
} from '../leagueWireEngine';
import {getUserLineupInjuryLockout} from '../lineupInjuryGuard';
import {isMvpPanelUnlocked} from '../mvpVoterEngine';
import {
  getStaffLetterGrade,
  isPlayerInjured,
  STAFF_ROLE_META,
} from '../staffEngine';
import {
  formatStaffInsightRolePill,
  getActionLabelForTarget,
} from '../staffInsightsEngine';
import {isTradeWindowOpen} from '../tradeEngine';
import {
  computeFranchiseTasks,
  FranchiseTaskActionKind,
  FranchiseTaskItem,
  FranchiseTaskPriority,
  FranchiseTaskStakeholder,
} from '../utils/franchiseTasks';
import {
  getPitcherStamina,
  getRelieverFreshnessStatus,
} from '../utils/bullpenFatigue';
import {gameAudio} from '../utils/helper';
import {evaluateProRosterLegality} from '../utils/rosterLegality';
import {HexClubCrest, SquareClubBadge} from './ClubBadges';
import {deltaPillStyle} from './DilemmaModal';
import {
  interviewContextPillStyle,
  renderDeltaChip,
} from './LeagueWireShared';
import {PlayerPortrait} from './PlayerPortrait';
import {IncomingTradeOfferCard} from './TradeOfferCards';

// ============================================================================
// 3. FULL #1–#30 WEEKLY POWER RANKINGS PANEL
// ============================================================================

function PowerRankingsFullView({
  season,
  editions,
  initialEditionId,
  onInspectTeam,
  onBack,
}: {
  season: SeasonState;
  editions: PowerRankingsEdition[];
  initialEditionId?: string | null;
  onInspectTeam?: (teamId: string) => void;
  onBack?: () => void;
}) {
  const [selectedId, setSelectedId] = useState<string>(
    () => initialEditionId || editions[0]?.id || '',
  );

  useEffect(() => {
    if (initialEditionId && editions.some((e) => e.id === initialEditionId)) {
      setSelectedId(initialEditionId);
    } else if (editions[0] && !editions.some((e) => e.id === selectedId)) {
      setSelectedId(editions[0].id);
    }
  }, [initialEditionId, editions, selectedId]);

  const edition =
    editions.find((e) => e.id === selectedId) ?? editions[0] ?? null;

  if (!edition) {
    return (
      <div
        className="rounded-xl border p-6 text-center space-y-2 text-xs"
        style={{
          backgroundColor: THEME.surfaceRecessed,
          borderColor: THEME.borderHairline,
          color: THEME.inkSecondary,
        }}>
        <Trophy size={24} color={THEME.gold} className="mx-auto" />
        <p className="font-bold text-[#F3F7FB]">
          No Weekly Power Rankings Published Yet
        </p>
        <p>
          Simulate 7 games to publish the first #1–#30 PLB Weekly Power Rankings
          edition with rank deltas and analyst blurbs.
        </p>
      </div>
    );
  }

  const userTeam = season.teams[season.userTeamId];
  const userPal = resolveTeamPalette(userTeam);
  const ue = edition.userEntry;

  return (
    <div data-testid="power-rankings-full-view" className="space-y-3">
      {/* Header & Edition Selector */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="px-2.5 py-1.5 min-h-[34px] rounded-lg border text-xs font-bold inline-flex items-center gap-1 hover:bg-[#1C2C3D]"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: THEME.inkPrimary,
              }}>
              <ArrowLeft size={13} />
              <span>Feed</span>
            </button>
          )}
          <div>
            <h3
              className="text-base sm:text-lg font-extrabold uppercase tracking-tight leading-none"
              style={{fontFamily: THEME.fontDisplay}}>
              Week {edition.weekNumber} PLB Power Rankings (#1–#30)
            </h3>
            <div
              className="text-[10.5px] font-mono mt-0.5"
              style={{color: THEME.inkMuted}}>
              Published Day {edition.dayIndex + 1} ·{' '}
              {formatDateReadable(edition.dateStr)} · Weighted Win%, L10/Streak,
              Run Diff &amp; OVR
            </div>
          </div>
        </div>

        {editions.length > 1 && (
          <select
            aria-label="Select Power Rankings Week"
            value={edition.id}
            onChange={(e) => setSelectedId(e.target.value)}
            className="min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-mono font-bold"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderStrong,
              color: THEME.inkPrimary,
            }}>
            {editions.map((ed) => (
              <option key={ed.id} value={ed.id}>
                Week {ed.weekNumber} ({formatDateReadable(ed.dateStr)})
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Pinned Your Franchise Highlight Banner */}
      <div
        data-testid="power-rankings-user-highlight"
        className="rounded-xl border p-3 sm:p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
        style={{
          background: `linear-gradient(135deg, ${userPal.heroFrom} 0%, ${userPal.heroTo} 100%)`,
          borderColor: `${userPal.accentColor}66`,
        }}>
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="px-2.5 py-1.5 rounded-xl border text-center shrink-0"
            style={{
              backgroundColor: 'rgba(10, 17, 24, 0.55)',
              borderColor: `${userPal.accentColor}55`,
            }}>
            <div className="text-[9px] font-mono font-bold uppercase text-white/70">
              YOUR RANK
            </div>
            <div
              className="text-xl font-extrabold tabular-nums leading-none text-white"
              style={{fontFamily: THEME.fontDisplay}}>
              #{ue.rank}
              <span className="text-xs font-normal text-white/65">/30</span>
            </div>
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-white/75">
                Your Franchise Highlight
              </span>
              {renderDeltaChip(ue.delta)}
            </div>
            <div className="text-sm sm:text-base font-extrabold text-white truncate">
              {ue.teamName} ({ue.wins}–{ue.losses} · {ue.streak} · RD{' '}
              {ue.runDiff >= 0 ? `+${ue.runDiff}` : ue.runDiff})
            </div>
            <p className="text-xs text-white/85 leading-snug mt-0.5">
              {ue.blurb}
            </p>
          </div>
        </div>
      </div>

      {/* Full #1-#30 Table */}
      <div
        className="rounded-xl border overflow-hidden"
        style={{
          backgroundColor: THEME.surfaceRecessed,
          borderColor: THEME.borderHairline,
        }}>
        <div className="w-full max-w-full overflow-x-auto overscroll-x-contain touch-auto">
          <table className="w-full text-xs tabular-nums">
            <thead>
              <tr
                className="border-b text-[10px] font-mono uppercase"
                style={{
                  backgroundColor: THEME.headerBg,
                  borderColor: THEME.borderHairline,
                  color: THEME.inkMuted,
                }}>
                <th className="py-2 px-2 text-center w-10">RK</th>
                <th className="py-2 px-1.5 text-center w-14">Δ</th>
                <th className="py-2 px-2 text-left whitespace-nowrap">CLUB</th>
                <th className="py-2 px-2 text-right whitespace-nowrap">W–L</th>
                <th className="py-2 px-1.5 text-right whitespace-nowrap">L10</th>
                <th className="py-2 px-1.5 text-right whitespace-nowrap">STRK</th>
                <th className="py-2 px-1.5 text-right whitespace-nowrap">DIFF</th>
                <th className="py-2 px-1.5 text-right whitespace-nowrap">OVR</th>
                <th className="py-2 px-2.5 text-left min-w-[200px]">
                  WEEKLY BLURB
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#223142]">
              {edition.entries.map((entry) => {
                const isUser = entry.teamId === season.userTeamId;
                const club = season.teams[entry.teamId];
                return (
                  <tr
                    key={entry.teamId}
                    onClick={() => onInspectTeam?.(entry.teamId)}
                    className={
                      onInspectTeam
                        ? 'cursor-pointer hover:bg-[#1A293B] transition-colors'
                        : ''
                    }
                    style={{
                      backgroundColor: isUser ? userPal.heroTo : undefined,
                      boxShadow: isUser
                        ? `inset 3px 0 0 ${userPal.accentColor}`
                        : undefined,
                    }}>
                    <td
                      className="py-2 px-2 text-center font-mono font-extrabold"
                      style={{
                        color:
                          entry.rank <= 3
                            ? THEME.gold
                            : isUser
                              ? userPal.accentColor
                              : THEME.inkPrimary,
                      }}>
                      #{entry.rank}
                    </td>
                    <td className="py-2 px-1.5 text-center">
                      {renderDeltaChip(entry.delta)}
                    </td>
                    <td className="py-2 px-2 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <SquareClubBadge
                          team={
                            club ?? {
                              id: entry.teamId,
                              code: entry.teamCode,
                              primaryColor: entry.primaryColor,
                            }
                          }
                          size="xs"
                        />
                        <span className="font-bold text-[#F3F7FB]">
                          {entry.teamCode}
                        </span>
                        <span
                          className="hidden sm:inline text-[11px]"
                          style={{color: THEME.inkSecondary}}>
                          {entry.teamName}
                        </span>
                        {isUser && (
                          <span
                            className="px-1 py-0.5 rounded text-[9px] font-mono font-bold"
                            style={{
                              backgroundColor: THEME.emeraldSoft,
                              color: THEME.emerald,
                            }}>
                            YOU
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2 px-2 text-right font-mono font-bold whitespace-nowrap">
                      {entry.wins}–{entry.losses}
                    </td>
                    <td
                      className="py-2 px-1.5 text-right font-mono whitespace-nowrap"
                      style={{color: THEME.inkSecondary}}>
                      {entry.l10}
                    </td>
                    <td
                      className="py-2 px-1.5 text-right font-mono font-bold whitespace-nowrap"
                      style={{
                        color: entry.streak.startsWith('W')
                          ? THEME.emerald
                          : entry.streak.startsWith('L')
                            ? THEME.crimson
                            : THEME.inkMuted,
                      }}>
                      {entry.streak}
                    </td>
                    <td
                      className="py-2 px-1.5 text-right font-mono font-semibold whitespace-nowrap"
                      style={{
                        color:
                          entry.runDiff > 0
                            ? THEME.emerald
                            : entry.runDiff < 0
                              ? THEME.crimson
                              : THEME.inkMuted,
                      }}>
                      {entry.runDiff > 0 ? `+${entry.runDiff}` : entry.runDiff}
                    </td>
                    <td className="py-2 px-1.5 text-right font-mono font-bold">
                      {entry.avgOvr}
                    </td>
                    <td
                      className="py-2 px-2.5 text-[11px] leading-snug"
                      style={{color: THEME.inkSecondary}}>
                      {entry.blurb}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// TASK STAKEHOLDER & PRIORITY STYLE HELPERS
// ============================================================================

function stakeholderBadgeStyle(
  stakeholder: FranchiseTaskStakeholder,
): React.CSSProperties {
  switch (stakeholder) {
    case 'OWNER':
      return {
        backgroundColor: THEME.goldSoft,
        borderColor: THEME.goldBorder,
        color: THEME.gold,
      };
    case 'PLAYER':
      return {
        backgroundColor: THEME.crimsonSoft,
        borderColor: THEME.crimsonBorder,
        color: THEME.crimson,
      };
    case 'TEAM':
      return {
        backgroundColor: THEME.infoBg,
        borderColor: THEME.infoBorder,
        color: THEME.infoText,
      };
    case 'COACH':
      return {
        backgroundColor: 'rgba(167, 139, 250, 0.16)',
        borderColor: 'rgba(167, 139, 250, 0.42)',
        color: '#C4B5FD',
      };
    case 'FAN':
    default:
      return {
        backgroundColor: THEME.emeraldSoft,
        borderColor: THEME.emeraldBorder,
        color: THEME.emerald,
      };
  }
}

function taskPriorityBadgeStyle(
  priority: FranchiseTaskPriority,
): React.CSSProperties {
  switch (priority) {
    case 'URGENT':
      return {
        backgroundColor: '#DC2626',
        borderColor: '#EF4444',
        color: '#FFFFFF',
      };
    case 'ACTION':
      return {
        backgroundColor: THEME.goldSoft,
        borderColor: THEME.goldBorder,
        color: THEME.gold,
      };
    case 'COMPLETE':
      return {
        backgroundColor: THEME.emeraldSoft,
        borderColor: THEME.emeraldBorder,
        color: THEME.emerald,
      };
    case 'GOAL':
    default:
      return {
        backgroundColor: THEME.cardBg,
        borderColor: THEME.borderHairline,
        color: THEME.inkSecondary,
      };
  }
}

type NewsSubFilter =
  | 'ALL'
  | 'MY_TEAM'
  | 'TRADES_AWARDS'
  | 'WIRE'
  | 'INTERVIEWS';
type TasksStakeholderFilter = 'ALL' | FranchiseTaskStakeholder;

type UnifiedInboxCategory =
  | 'EXPIRING_CONTRACTS'
  | 'TRADE_OFFER'
  | 'INJURY_RETURN'
  | 'COACHING_MEMO'
  | 'DEV_REPORT'
  | 'POWER_RANKINGS'
  | 'OWNER_MANDATE'
  | 'INJURY_ALERT';

interface UnifiedInboxBadgeSpec {
  label: string;
  accent: string;
  color: string;
  bg: string;
  border: string;
}

const INBOX_CATEGORY_BADGES: Record<
  UnifiedInboxCategory,
  UnifiedInboxBadgeSpec
> = {
  EXPIRING_CONTRACTS: {
    label: 'EXPIRING CONTRACTS',
    accent: '#F59E0B',
    color: '#FCD34D',
    bg: 'rgba(245, 158, 11, 0.22)',
    border: 'rgba(251, 191, 36, 0.56)',
  },
  TRADE_OFFER: {
    label: 'TRADE OFFER',
    accent: '#F59E0B',
    color: '#FBBF24',
    bg: 'rgba(245, 158, 11, 0.16)',
    border: 'rgba(245, 158, 11, 0.44)',
  },
  INJURY_RETURN: {
    label: 'INJURY RETURN',
    accent: '#10B981',
    color: '#34D399',
    bg: 'rgba(16, 185, 129, 0.18)',
    border: 'rgba(52, 211, 153, 0.5)',
  },
  COACHING_MEMO: {
    label: 'COACHING MEMO',
    accent: '#06B6D4',
    color: '#22D3EE',
    bg: 'rgba(6, 182, 212, 0.15)',
    border: 'rgba(34, 211, 238, 0.42)',
  },
  DEV_REPORT: {
    label: 'DEV REPORT',
    accent: '#14B8A6',
    color: '#2DD4BF',
    bg: 'rgba(20, 184, 166, 0.15)',
    border: 'rgba(45, 212, 191, 0.42)',
  },
  POWER_RANKINGS: {
    label: 'POWER RANKINGS',
    accent: '#8B5CF6',
    color: '#A78BFA',
    bg: 'rgba(139, 92, 246, 0.16)',
    border: 'rgba(167, 139, 250, 0.44)',
  },
  OWNER_MANDATE: {
    label: 'OWNER MANDATE',
    accent: '#10B981',
    color: '#34D399',
    bg: 'rgba(16, 185, 129, 0.16)',
    border: 'rgba(52, 211, 153, 0.44)',
  },
  INJURY_ALERT: {
    label: 'INJURY / ROSTER ALERT',
    accent: '#F43F5E',
    color: '#FB7185',
    bg: 'rgba(244, 63, 94, 0.16)',
    border: 'rgba(251, 113, 133, 0.44)',
  },
};

type UnifiedInboxPayload =
  | {type: 'EXPIRING_CONTRACTS'; notice: ExpiringContractsNotification}
  | {type: 'TRADE_OFFER'; offer: IncomingTradeOffer}
  | {type: 'INJURY_RETURN'; notice: InjuryReturnNotification}
  | {type: 'DEV_REPORT'; report: WeeklyDevReport}
  | {type: 'COACHING_MEMO'; insight: StaffInsight}
  | {type: 'POWER_RANKINGS'; edition: PowerRankingsEdition}
  | {type: 'OWNER_MANDATE'}
  | {
      type: 'ROSTER_LEGALITY';
      legality: ReturnType<typeof evaluateProRosterLegality>;
    }
  | {
      type: 'INJURY_LOCKOUT';
      lockout: ReturnType<typeof getUserLineupInjuryLockout>;
    }
  | {type: 'PLAYER_IL'; player: Player};

interface UnifiedInboxItem {
  id: string;
  category: UnifiedInboxCategory;
  dayIndex: number;
  sortPriority: number;
  timestampLabel: string;
  dateStr: string;
  headline: string;
  preview: string;
  read: boolean;
  statusTag?: {
    label: string;
    bg: string;
    border: string;
    color: string;
  };
  payload: UnifiedInboxPayload;
}

function resolveWirePlayerById(
  season: SeasonState,
  playerId: string,
  preferredTeamId?: string,
): {player: Player; teamId?: string} | null {
  if (preferredTeamId) {
    const pref = season.teams[preferredTeamId];
    if (pref) {
      const hit =
        pref.roster.find((p) => p.id === playerId) ??
        (pref.minorRoster ?? []).find((p) => p.id === playerId);
      if (hit) return {player: hit, teamId: pref.id};
    }
  }
  for (const tid of season.teamOrder ?? Object.keys(season.teams ?? {})) {
    if (tid === preferredTeamId) continue;
    const club = season.teams[tid];
    if (!club) continue;
    const hit =
      club.roster.find((p) => p.id === playerId) ??
      (club.minorRoster ?? []).find((p) => p.id === playerId);
    if (hit) return {player: hit, teamId: club.id};
  }
  const fa = (season.freeAgents ?? []).find((p) => p.id === playerId);
  if (fa) return {player: fa, teamId: undefined};
  return null;
}

function wireItemMatchesMyTeam(
  item: LeagueWireItem,
  season: SeasonState,
): boolean {
  const uid = season.userTeamId;
  const uTeam = season.teams[uid];
  if (item.kind === 'LEAGUE_AWARDS') {
    return Boolean(item.awardMeta?.winners?.some((w) => w.teamId === uid));
  }
  if (item.kind === 'BLOCKBUSTER_TRADE') {
    return (
      item.tradeSideA?.teamId === uid || item.tradeSideB?.teamId === uid
    );
  }
  if (item.kind === 'RIVAL_INJURY') {
    return item.injuryMeta?.teamId === uid;
  }
  if (item.kind === 'GAME_MOMENT') {
    return (
      item.momentMeta?.teamId === uid ||
      item.momentMeta?.secondaryTeamId === uid ||
      Boolean(item.involvedTeamIds?.includes(uid)) ||
      (Boolean(uTeam?.code) && item.momentMeta?.opponentCode === uTeam?.code)
    );
  }
  if (item.kind === 'CLUB_ALERT') {
    if (!uTeam) return false;
    const blob = `${item.headline} ${item.subheadline} ${item.analystTake ?? ''}`;
    return (
      blob.includes(uTeam.mascot) ||
      blob.includes(`(${uTeam.code})`) ||
      blob.includes(`${uTeam.code} `) ||
      blob.toLowerCase().includes('your club')
    );
  }
  return false;
}

function wireItemMatchesTradesAndAwards(item: LeagueWireItem): boolean {
  if (item.kind === 'LEAGUE_AWARDS' || item.kind === 'BLOCKBUSTER_TRADE') {
    return true;
  }
  if (item.kind === 'CLUB_ALERT') {
    const up = item.headline.toUpperCase();
    return (
      up.includes('AWARD') ||
      up.includes('MVP') ||
      up.includes('ALL-STAR') ||
      up.includes('TRADE') ||
      up.includes('DEADLINE') ||
      up.includes('FREE AGENCY') ||
      up.includes('DRAFT') ||
      up.includes('CHAMPION') ||
      up.includes('RECORD')
    );
  }
  return false;
}

// ============================================================================
// 3B. WEEKLY PLAYER DEVELOPMENT SUMMARY REPORT MEMO CARD (INBOX)
// ============================================================================

function resolveWeeklyDevPlayer(
  season: SeasonState,
  playerId: string,
): {player: Player; teamId?: string} | null {
  const userTeam = season.teams[season.userTeamId];
  if (userTeam) {
    const proHit = userTeam.roster.find((p) => p.id === playerId);
    if (proHit) return {player: proHit, teamId: userTeam.id};
    const minHit = (userTeam.minorRoster ?? []).find((p) => p.id === playerId);
    if (minHit) return {player: minHit, teamId: userTeam.id};
  }
  for (const tid of season.teamOrder ?? []) {
    if (tid === season.userTeamId) continue;
    const club = season.teams[tid];
    if (!club) continue;
    const p =
      club.roster.find((x) => x.id === playerId) ??
      (club.minorRoster ?? []).find((x) => x.id === playerId);
    if (p) return {player: p, teamId: club.id};
  }
  const fa = (season.freeAgents ?? []).find((p) => p.id === playerId);
  if (fa) return {player: fa, teamId: undefined};
  return null;
}

function WeeklyDevDeltaPill({delta}: {delta: WeeklyDevAttrDelta}) {
  const isGain = delta.delta > 0;
  const isOvr = delta.attrCode === 'OVR';
  const signStr = isGain ? `+${delta.delta}` : `${delta.delta}`;
  return (
    <span
      data-testid={`dev-delta-pill-${delta.attrCode.toLowerCase()}`}
      className="px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold tabular-nums whitespace-nowrap leading-tight"
      style={{
        backgroundColor: isGain
          ? isOvr
            ? 'rgba(16, 185, 129, 0.24)'
            : 'rgba(16, 185, 129, 0.14)'
          : isOvr
            ? 'rgba(244, 63, 94, 0.24)'
            : 'rgba(244, 63, 94, 0.14)',
        borderColor: isGain
          ? isOvr
            ? 'rgba(52, 211, 153, 0.65)'
            : 'rgba(16, 185, 129, 0.38)'
          : isOvr
            ? 'rgba(251, 113, 133, 0.65)'
            : 'rgba(244, 63, 94, 0.38)',
        color: isGain ? '#34D399' : '#FB7185',
      }}>
      {isGain ? '▲' : '▼'} {delta.attrCode} {delta.before} → {delta.after} (
      {signStr})
    </span>
  );
}

function WeeklyDevCoachSectionBlock({
  season,
  section,
  reportId,
  accentColor,
  primaryColor,
  secondaryColor,
  monogram,
  onOpenPlayerCard,
  onMarkReadIfUnread,
}: {
  season: SeasonState;
  section: WeeklyDevCoachSection;
  reportId: string;
  accentColor: string;
  primaryColor?: string;
  secondaryColor?: string;
  monogram?: string;
  onOpenPlayerCard?: (player: Player, teamId?: string) => void;
  onMarkReadIfUnread?: () => void;
}) {
  const isHitting = section.role === 'HITTING_COACH';
  const roleLabel = isHitting ? 'HITTING COACH' : 'PITCHING COACH';
  const gradeLetter = getStaffLetterGrade(section.coachGrade);

  return (
    <div
      data-testid={`weekly-dev-section-${section.role.toLowerCase()}-${reportId}`}
      className="rounded-xl border overflow-hidden"
      style={{
        backgroundColor: THEME.cardBg,
        borderColor: THEME.borderHairline,
      }}>
      {/* Compact Coach Sub-Header */}
      <div
        className="px-2.5 py-1.5 border-b flex items-center justify-between gap-2 min-w-0"
        style={{
          backgroundColor: THEME.headerBg,
          borderColor: THEME.borderHairline,
        }}>
        <div className="flex items-center gap-2 min-w-0">
          <PlayerPortrait
            id={section.coachId}
            name={section.coachName}
            ethnicity={section.coachEthnicity ?? 'white'}
            age={section.coachAge}
            portraitSeed={section.coachPortraitSeed ?? 1}
            primaryColor={primaryColor}
            secondaryColor={secondaryColor}
            accentColor={accentColor}
            teamMonogram={monogram}
            isCoach
            staffRole={section.role}
            size="xs"
          />
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <span className="text-xs font-extrabold text-[#F3F7FB] truncate">
              {section.coachName}
            </span>
            <span
              className="px-1.5 py-0.5 rounded border text-[9px] font-mono font-extrabold uppercase tracking-wider whitespace-nowrap"
              style={
                isHitting
                  ? {
                      backgroundColor: 'rgba(16, 185, 129, 0.14)',
                      borderColor: 'rgba(16, 185, 129, 0.36)',
                      color: '#34D399',
                    }
                  : {
                      backgroundColor: THEME.infoBg,
                      borderColor: THEME.infoBorder,
                      color: THEME.infoText,
                    }
              }>
              {roleLabel}
            </span>
          </div>
        </div>

        <span
          className="px-1.5 py-0.5 rounded border text-[9.5px] font-mono font-extrabold tabular-nums whitespace-nowrap shrink-0"
          style={{
            backgroundColor: THEME.surfaceRecessed,
            borderColor: THEME.borderHairline,
            color:
              section.coachGrade >= 80
                ? THEME.emerald
                : section.coachGrade >= 60
                  ? THEME.gold
                  : THEME.inkSecondary,
          }}>
          {gradeLetter} · {section.coachGrade}
        </span>
      </div>

      {/* Tight, Scannable Player Rows */}
      <div className="divide-y divide-[#223142]/80">
        {section.players.map((entry: WeeklyDevPlayerEntry) => {
          const resolved = resolveWeeklyDevPlayer(season, entry.playerId);
          const posOrRole = isHitting
            ? entry.position
            : entry.role === 'SP' || entry.role === 'RP' || entry.role === 'CL'
              ? entry.role
              : entry.position;
          const isPro = entry.level === 'PRO';

          return (
            <div
              key={`${section.role}_${entry.playerId}`}
              data-testid={`weekly-dev-player-row-${entry.playerId}`}
              className="px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 min-w-0">
              {/* Left Identity Cluster: Tappable Name + Pos/Role + PRO/MIN Pill */}
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                {resolved && onOpenPlayerCard ? (
                  <button
                    type="button"
                    data-testid={`weekly-dev-player-btn-${entry.playerId}`}
                    title={`Open ${entry.playerName} Player Profile Card`}
                    onClick={() => {
                      onMarkReadIfUnread?.();
                      onOpenPlayerCard(resolved.player, resolved.teamId);
                    }}
                    className="group text-left text-xs font-extrabold text-[#F3F7FB] hover:text-[#38BDF8] active:opacity-80 transition-colors inline-flex items-center gap-0.5 min-w-0 cursor-pointer">
                    <span className="truncate group-hover:underline">
                      {entry.playerName}
                    </span>
                    <span
                      aria-hidden="true"
                      className="text-[11px] leading-none opacity-65 group-hover:opacity-100 shrink-0"
                      style={{color: THEME.infoText}}>
                      ›
                    </span>
                  </button>
                ) : (
                  <span className="text-xs font-extrabold text-[#F3F7FB] truncate">
                    {entry.playerName}
                  </span>
                )}

                <span
                  className="px-1 py-0.5 rounded border text-[9px] font-mono font-bold uppercase whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: THEME.borderHairline,
                    color: THEME.inkSecondary,
                  }}>
                  {posOrRole}
                </span>

                <span
                  className="px-1.5 py-0.5 rounded border text-[9px] font-mono font-extrabold uppercase tracking-wider whitespace-nowrap shrink-0"
                  style={
                    isPro
                      ? {
                          backgroundColor: 'rgba(148, 163, 184, 0.14)',
                          borderColor: `${accentColor}66`,
                          color: accentColor,
                        }
                      : {
                          backgroundColor: 'rgba(99, 102, 241, 0.16)',
                          borderColor: 'rgba(129, 140, 248, 0.42)',
                          color: '#A5B4FC',
                        }
                  }>
                  {entry.level}
                </span>
              </div>

              {/* Inline Wrapping Color-Coded Attribute Delta Pills */}
              <div className="flex flex-wrap items-center gap-1 min-w-0">
                {entry.changes.map((chg) => (
                  <WeeklyDevDeltaPill
                    key={`${entry.playerId}_${chg.attrCode}`}
                    delta={chg}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function WeeklyDevReportCard({
  season,
  report,
  onToggleRead,
  onDismiss,
  onOpenPlayerCard,
}: {
  season: SeasonState;
  report: WeeklyDevReport;
  onToggleRead?: (reportId: string) => void;
  onDismiss?: (reportId: string) => void;
  onOpenPlayerCard?: (player: Player, teamId?: string) => void;
}) {
  const userTeam = season.teams[season.userTeamId];
  const pal = resolveTeamPalette(userTeam);
  const hitCount = report.hittingSection?.players.length ?? 0;
  const pitCount = report.pitchingSection?.players.length ?? 0;

  if (hitCount === 0 && pitCount === 0) return null;

  const summaryParts: string[] = [];
  if (hitCount > 0) {
    summaryParts.push(`${hitCount} ${hitCount === 1 ? 'Hitter' : 'Hitters'}`);
  }
  if (pitCount > 0) {
    summaryParts.push(`${pitCount} ${pitCount === 1 ? 'Pitcher' : 'Pitchers'}`);
  }
  const summaryLabel = summaryParts.join(' · ');

  const markReadIfUnread = () => {
    if (!report.read && onToggleRead) {
      onToggleRead(report.id);
    }
  };

  return (
    <article
      data-testid={`weekly-dev-report-card-${report.id}`}
      className="rounded-xl border p-2.5 sm:p-3 space-y-2 min-w-0"
      style={{
        backgroundColor: THEME.surfaceRecessed,
        borderColor: !report.read
          ? 'rgba(52, 211, 153, 0.5)'
          : THEME.borderHairline,
      }}>
      {/* Compact Consolidated Memo Header */}
      <div className="flex flex-wrap items-start justify-between gap-2 min-w-0">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            {!report.read && (
              <span
                data-testid={`weekly-dev-unread-dot-${report.id}`}
                aria-label="Unread report"
                className="w-2 h-2 rounded-full shrink-0"
                style={{backgroundColor: THEME.emerald}}
              />
            )}
            <h4
              className="text-sm sm:text-[15px] font-extrabold uppercase tracking-wide leading-none text-[#F3F7FB]"
              style={{fontFamily: THEME.fontDisplay}}>
              WEEKLY DEVELOPMENT REPORT
            </h4>
            <span
              className="px-1.5 py-0.5 rounded border text-[9.5px] font-mono font-extrabold uppercase tabular-nums whitespace-nowrap"
              style={{
                backgroundColor: THEME.cardBg,
                borderColor: `${pal.accentColor}55`,
                color: pal.accentColor,
              }}>
              Week {report.weekNumber} · Day {report.day}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-mono">
            <span
              className="font-bold tabular-nums"
              style={{color: THEME.inkPrimary}}>
              {summaryLabel}
            </span>
            <span style={{color: THEME.inkMuted}}>·</span>
            <span style={{color: THEME.inkMuted}}>
              {formatDateReadable(report.dateStr)}
            </span>
          </div>
        </div>

        {/* Compact Read Toggle & Dismiss Controls */}
        <div className="flex items-center gap-1 shrink-0">
          {onToggleRead && (
            <button
              type="button"
              data-testid={`weekly-dev-toggle-read-${report.id}`}
              onClick={() => onToggleRead(report.id)}
              title={report.read ? 'Mark report unread' : 'Mark report read'}
              className="px-2 py-1 min-h-[28px] rounded-lg border text-[10px] font-bold hover:bg-[#1C2C3D] whitespace-nowrap transition-colors"
              style={{
                backgroundColor: THEME.cardBg,
                borderColor: !report.read
                  ? THEME.emeraldBorder
                  : THEME.borderHairline,
                color: !report.read ? THEME.emerald : THEME.inkMuted,
              }}>
              {report.read ? 'Unread' : '✓ Mark Read'}
            </button>
          )}
          {onDismiss && (
            <button
              type="button"
              data-testid={`weekly-dev-dismiss-${report.id}`}
              onClick={() => onDismiss(report.id)}
              aria-label="Dismiss weekly development report"
              title="Dismiss report"
              className="min-w-[28px] min-h-[28px] rounded-lg border flex items-center justify-center hover:bg-[#1C2C3D] transition-colors"
              style={{
                backgroundColor: THEME.cardBg,
                borderColor: THEME.borderHairline,
                color: THEME.inkMuted,
              }}>
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Section 1: Hitting Coach Report (strictly omitted when vacant or 0 hitter changes) */}
      {report.hittingSection && report.hittingSection.players.length > 0 && (
        <WeeklyDevCoachSectionBlock
          season={season}
          section={report.hittingSection}
          reportId={report.id}
          accentColor={pal.accentColor}
          primaryColor={userTeam?.primaryColor}
          secondaryColor={userTeam?.secondaryColor}
          monogram={pal.monogram}
          onOpenPlayerCard={onOpenPlayerCard}
          onMarkReadIfUnread={markReadIfUnread}
        />
      )}

      {/* Section 2: Pitching Coach Report (strictly omitted when vacant or 0 pitcher changes) */}
      {report.pitchingSection && report.pitchingSection.players.length > 0 && (
        <WeeklyDevCoachSectionBlock
          season={season}
          section={report.pitchingSection}
          reportId={report.id}
          accentColor={pal.accentColor}
          primaryColor={userTeam?.primaryColor}
          secondaryColor={userTeam?.secondaryColor}
          monogram={pal.monogram}
          onOpenPlayerCard={onOpenPlayerCard}
          onMarkReadIfUnread={markReadIfUnread}
        />
      )}
    </article>
  );
}

// ============================================================================
// 4. CENTRALIZED INBOX, TASKS & NEWS FRONT OFFICE HUB MODAL
// ============================================================================

export type FocusedWirePanelMode = 'inbox' | 'tasks' | 'news';

export function LeagueWireModal({
  season,
  mode,
  initialFilter = 'INBOX',
  initialShowPowerRankings = false,
  onAcceptOffer,
  onCounterOffer,
  onDeclineOffer,
  onOpenPlayerCard,
  onCompareOffer,
  onOpenInterview,
  onAcknowledgeInterview,
  onMarkInboxItemRead,
  onMarkAllRead,
  hasHigherModalOpen = false,
  onMarkStaffInsightRead,
  onDismissStaffInsight,
  onDismissInjuryReturn,
  onDismissExpiringContracts,
  onNegotiatePlayer,
  onToggleWeeklyDevReportRead,
  onDismissWeeklyDevReport,
  onOpenRoster,
  onOpenMinors,
  onOpenField,
  onOpenStaff,
  onOpenTrade,
  onOpenContracts,
  onOpenDraftRoom,
  onOpenBallpark,
  onOpenFinances,
  onOpenGMProfile,
  onOpenGMOffers,
  onOpenPostseason,
  onOpenMvpPanel,
  onInspectRoster,
  onClose,
}: {
  season: SeasonState;
  mode?: FocusedWirePanelMode;
  initialFilter?: LeagueWireFilter;
  initialShowPowerRankings?: boolean;
  onAcceptOffer: (offerId: string) => void;
  onCounterOffer: (offerId: string) => void;
  onDeclineOffer: (offerId: string) => void;
  onOpenPlayerCard?: (player: Player, teamId?: string) => void;
  onCompareOffer?: (offer: IncomingTradeOffer) => void;
  onOpenInterview?: (interviewId: string) => void;
  onAcknowledgeInterview: (interviewId: string) => void;
  onMarkInboxItemRead?: (unifiedItemId: string) => void;
  onMarkAllRead: (scope?: 'INBOX' | 'NEWS' | 'ALL') => void;
  hasHigherModalOpen?: boolean;
  onMarkStaffInsightRead?: (insightId: string) => void;
  onDismissStaffInsight?: (insightId: string) => void;
  onDismissInjuryReturn?: (noticeId: string) => void;
  onDismissExpiringContracts?: (noticeId: string) => void;
  onNegotiatePlayer?: (playerId: string, isFreeAgent: boolean) => void;
  onToggleWeeklyDevReportRead?: (reportId: string) => void;
  onDismissWeeklyDevReport?: (reportId: string) => void;
  onOpenRoster?: (proSection?: 'BATTERS' | 'PITCHERS') => void;
  onOpenMinors?: () => void;
  onOpenField?: () => void;
  onOpenStaff?: () => void;
  onOpenTrade?: () => void;
  onOpenContracts?: () => void;
  onOpenDraftRoom: () => void;
  onOpenBallpark?: () => void;
  onOpenFinances: () => void;
  onOpenGMProfile?: () => void;
  onOpenGMOffers?: () => void;
  onOpenPostseason?: () => void;
  onOpenMvpPanel?: () => void;
  onInspectRoster?: (teamId: string) => void;
  onClose: () => void;
}) {
  const activeMode: LeagueWireFilter =
    mode === 'inbox'
      ? 'INBOX'
      : mode === 'tasks'
        ? 'TASKS'
        : mode === 'news'
          ? 'NEWS'
          : initialFilter;

  const [selectedInboxItemId, setSelectedInboxItemId] = useState<string | null>(
    () =>
      activeMode === 'INBOX' &&
      initialShowPowerRankings &&
      season.leagueWire?.powerRankingsHistory?.[0]
        ? `inbox_pr_${season.leagueWire.powerRankingsHistory[0].id}`
        : null,
  );
  const inboxScrollRef = useRef<HTMLDivElement | null>(null);
  const [newsSubFilter, setNewsSubFilter] = useState<NewsSubFilter>('ALL');
  const [taskStakeholderFilter, setTaskStakeholderFilter] =
    useState<TasksStakeholderFilter>('ALL');
  const [expandedInterviewIds, setExpandedInterviewIds] = useState<
    Record<string, boolean>
  >({});

  const userTeam = season.teams[season.userTeamId];
  const pal = resolveTeamPalette(userTeam);
  const lw = season.leagueWire;
  const counts = getLeagueWireUnreadCounts(season);
  const taskSummary = useMemo(() => computeFranchiseTasks(season), [season]);
  const mvpUnlocked = isMvpPanelUnlocked(season);
  const seasonNum = (season.seasonHistory?.length ?? 0) + 1;

  const incomingOffers = lw?.incomingOffers ?? [];
  const injuryReturnNotifications = useMemo(
    () => (lw?.injuryReturnNotifications ?? []).filter((n) => !n.dismissed),
    [lw?.injuryReturnNotifications],
  );
  const expiringContractsNotifications = useMemo(
    () => (lw?.expiringContractsNotifications ?? []).filter((n) => !n.dismissed),
    [lw?.expiringContractsNotifications],
  );
  const interviews = lw?.interviews ?? [];
  const pendingInterviews = useMemo(
    () =>
      interviews.filter(
        (i) => !i.resolved && !i.effectsApplied && i.status !== 'COMPLETED',
      ),
    [interviews],
  );
  const completedInterviews = useMemo(
    () =>
      interviews.filter(
        (i) => Boolean(i.resolved || i.effectsApplied || i.status === 'COMPLETED'),
      ),
    [interviews],
  );
  const powerRankingsHistory = lw?.powerRankingsHistory ?? [];
  const wireItems = lw?.items ?? [];
  const pulseEvents = season.pulse?.recentEvents ?? [];
  const activeCoachingMemos = useMemo(
    () =>
      (season.staffInsights ?? []).filter(
        (ins) => !ins.dismissed && ins.category === 'inbox',
      ),
    [season.staffInsights],
  );
  const activeWeeklyDevReports = useMemo(
    () =>
      (season.weeklyDevReports ?? []).filter(
        (r) =>
          !r.dismissed &&
          (Boolean(r.hittingSection?.players?.length) ||
            Boolean(r.pitchingSection?.players?.length)),
      ),
    [season.weeklyDevReports],
  );

  // Build Single Unified Chronological Inbox Feed (Newest First, Zero Category Tabs)
  const unifiedInboxItems = useMemo<UnifiedInboxItem[]>(() => {
    const items: UnifiedInboxItem[] = [];
    const readSyntheticSet = new Set(lw?.readInboxAlertIds ?? []);
    const tradeWindowOpen = isTradeWindowOpen(season);
    const activeDateStr =
      season.calendarDays[season.currentDayIndex]?.dateStr ??
      season.calendarDays[0]?.dateStr ??
      `${season.year}-04-01`;
    const openingDateStr =
      season.calendarDays[0]?.dateStr ?? `${season.year}-04-01`;

    // 0. High-Priority Off-Season Expiring Contracts Alerts
    for (const notice of expiringContractsNotifications) {
      const stillExpiring = notice.expiringPlayers.filter((ep) => {
        const live =
          userTeam?.roster.find((p) => p.id === ep.id) ??
          userTeam?.minorRoster?.find((p) => p.id === ep.id);
        return live ? (live.contract?.yearsRemaining ?? 0) <= 0 : false;
      }).length;
      items.push({
        id: `inbox_expiring_${notice.id}`,
        category: 'EXPIRING_CONTRACTS',
        dayIndex: Math.max(season.currentDayIndex, notice.dayIndex),
        sortPriority: -1,
        timestampLabel: `${notice.seasonYear} Off-Season · Wk 1`,
        dateStr: notice.dateStr,
        headline: notice.headline,
        preview: notice.body,
        read: Boolean(notice.read),
        statusTag:
          stillExpiring > 0
            ? {
                label: `URGENT · ${stillExpiring} PENDING`,
                bg: 'rgba(245, 158, 11, 0.22)',
                border: 'rgba(251, 191, 36, 0.56)',
                color: '#FCD34D',
              }
            : {
                label: 'ALL EXTENDED',
                bg: THEME.emeraldSoft,
                border: THEME.emeraldBorder,
                color: THEME.emerald,
              },
        payload: {type: 'EXPIRING_CONTRACTS', notice},
      });
    }

    // 1. Trade Offers (pending & recent)
    for (const offer of incomingOffers) {
      const isPending = offer.status === 'PENDING' && tradeWindowOpen;
      const effectiveStatus =
        offer.status === 'PENDING' && !tradeWindowOpen ? 'EXPIRED' : offer.status;
      const daysLeft = Math.max(0, offer.expiresDayIndex - season.currentDayIndex);
      const reqSummary = offer.requestedAssets
        .slice(0, 2)
        .map((a) => a.name)
        .join(', ');
      const offSummary = offer.offeredAssets
        .slice(0, 2)
        .map((a) => a.name)
        .join(', ');

      items.push({
        id: `inbox_offer_${offer.id}`,
        category: 'TRADE_OFFER',
        dayIndex: offer.dayIndex,
        sortPriority: isPending ? 1 : 5,
        timestampLabel: `S${seasonNum} · Day ${offer.dayIndex + 1}`,
        dateStr: offer.dateStr,
        headline: reqSummary
          ? `${offer.rivalTeamName} Offer for ${reqSummary}`
          : `Trade Proposal from ${offer.rivalTeamName}`,
        preview: `${offer.rivalTeamCode} offer ${offSummary || 'package'} (${offer.fairness}${isPending ? ` · ${daysLeft}d left` : ` · ${effectiveStatus}`}). "${offer.gmPitch}"`,
        read: Boolean(offer.read),
        statusTag: isPending
          ? {
              label: `PENDING · ${daysLeft}d`,
              bg: THEME.goldSoft,
              border: THEME.goldBorder,
              color: THEME.gold,
            }
          : {
              label: effectiveStatus,
              bg:
                effectiveStatus === 'ACCEPTED'
                  ? THEME.emeraldSoft
                  : THEME.surfaceRecessed,
              border:
                effectiveStatus === 'ACCEPTED'
                  ? THEME.emeraldBorder
                  : THEME.borderHairline,
              color:
                effectiveStatus === 'ACCEPTED'
                  ? THEME.emerald
                  : THEME.inkMuted,
            },
        payload: {type: 'TRADE_OFFER', offer},
      });
    }

    // 1B. Injury Return Notifications (Pro & Minor League medical clearances)
    for (const notice of injuryReturnNotifications) {
      items.push({
        id: `inbox_injret_${notice.id}`,
        category: 'INJURY_RETURN',
        dayIndex: notice.dayIndex,
        sortPriority: 0,
        timestampLabel: `S${seasonNum} · Day ${notice.dayIndex + 1}`,
        dateStr: notice.dateStr,
        headline: notice.headline,
        preview: notice.body,
        read: Boolean(notice.read),
        statusTag: {
          label: notice.level === 'PLB' ? 'CLEARED · PRO' : 'CLEARED · MINORS',
          bg: THEME.emeraldSoft,
          border: THEME.emeraldBorder,
          color: THEME.emerald,
        },
        payload: {type: 'INJURY_RETURN', notice},
      });
    }

    // 2. Weekly Player Development Reports
    for (const report of activeWeeklyDevReports) {
      const hitPlayers = report.hittingSection?.players ?? [];
      const pitPlayers = report.pitchingSection?.players ?? [];
      const countParts: string[] = [];
      if (hitPlayers.length > 0) {
        countParts.push(
          `${hitPlayers.length} ${hitPlayers.length === 1 ? 'Hitter' : 'Hitters'}`,
        );
      }
      if (pitPlayers.length > 0) {
        countParts.push(
          `${pitPlayers.length} ${pitPlayers.length === 1 ? 'Pitcher' : 'Pitchers'}`,
        );
      }
      const highlights = [...hitPlayers, ...pitPlayers]
        .slice(0, 3)
        .map((entry) => {
          const topChg =
            entry.changes.find((c) => c.attrCode === 'OVR') ?? entry.changes[0];
          const deltaStr = topChg
            ? `${topChg.delta > 0 ? `+${topChg.delta}` : topChg.delta} ${topChg.attrCode}`
            : '';
          return `${entry.playerName}${deltaStr ? ` (${deltaStr})` : ''}`;
        })
        .join(', ');

      items.push({
        id: `inbox_dev_${report.id}`,
        category: 'DEV_REPORT',
        dayIndex: report.dayIndex,
        sortPriority: 2,
        timestampLabel: `Week ${report.weekNumber} · Day ${report.day}`,
        dateStr: report.dateStr,
        headline: `Weekly Player Development Report — Week ${report.weekNumber}`,
        preview: `${countParts.join(' · ')} shifted ratings${highlights ? `: ${highlights}` : ''}. Tap to review Pro & Minor League attribute deltas.`,
        read: Boolean(report.read),
        payload: {type: 'DEV_REPORT', report},
      });
    }

    // 3. Coaching Memos (with Medical IL rehab memos classified as INJURY_ALERT)
    for (const ins of activeCoachingMemos) {
      const isInjuryMemo =
        ins.topicKey === 'medical_il_update' ||
        ins.topicKey.includes('injury') ||
        ins.topicKey.includes('_il');
      const roleTitle = STAFF_ROLE_META[ins.role]?.title ?? ins.role;
      items.push({
        id: `inbox_memo_${ins.id}`,
        category: isInjuryMemo ? 'INJURY_ALERT' : 'COACHING_MEMO',
        dayIndex: ins.dayIndex,
        sortPriority: isInjuryMemo ? 0 : 4,
        timestampLabel: `S${seasonNum} · Day ${ins.day}`,
        dateStr: ins.dateStr,
        headline: ins.headline,
        preview: `${roleTitle} ${ins.coachName}: ${ins.body}`,
        read: Boolean(ins.read),
        payload: {type: 'COACHING_MEMO', insight: ins},
      });
    }

    // 4. Weekly #1–#30 Power Rankings Editions
    for (const edition of powerRankingsHistory) {
      const ue = edition.userEntry;
      const topClub = edition.entries[0];
      const deltaText =
        ue.delta === null
          ? 'Debut'
          : ue.delta > 0
            ? `▲ +${ue.delta}`
            : ue.delta < 0
              ? `▼ ${ue.delta}`
              : 'Steady';
      items.push({
        id: `inbox_pr_${edition.id}`,
        category: 'POWER_RANKINGS',
        dayIndex: edition.dayIndex,
        sortPriority: 3,
        timestampLabel: `Week ${edition.weekNumber} · Day ${edition.dayIndex + 1}`,
        dateStr: edition.dateStr,
        headline: `Week ${edition.weekNumber} PLB Power Rankings: ${topClub?.teamName ?? 'League'} #1`,
        preview: `Your ${ue.teamName} rank #${ue.rank}/30 (${deltaText} · ${ue.wins}–${ue.losses}). ${ue.blurb}`,
        read: isPowerRankingsEditionRead(season, edition.id),
        statusTag: {
          label: `YOUR CLUB #${ue.rank}`,
          bg: 'rgba(139, 92, 246, 0.14)',
          border: 'rgba(167, 139, 250, 0.36)',
          color: '#C4B5FD',
        },
        payload: {type: 'POWER_RANKINGS', edition},
      });
    }

    // 5. Active Injury / Roster Alerts (Pro Roster Minimums, Lineup Injury Lockout, Active Pro IL)
    if (
      userTeam &&
      season.phase !== 'COMPLETED' &&
      season.phase !== 'OFFSEASON'
    ) {
      const legality = evaluateProRosterLegality(userTeam);
      if (!legality.isLegal) {
        const id = getProRosterLegalityInboxId(
          season,
          legality.hitters,
          legality.pitchers,
        );
        items.push({
          id,
          category: 'INJURY_ALERT',
          dayIndex: season.currentDayIndex,
          sortPriority: 0,
          timestampLabel: `S${seasonNum} · Day ${season.currentDayIndex + 1}`,
          dateStr: activeDateStr,
          headline: `Pro Roster Below Minimum (${legality.hitters}H / ${legality.pitchers}P)`,
          preview: `${legality.blockingMessage}. Play Game and Simulation are paused until Pro roster minimums (${MIN_PRO_HITTERS}H / ${MIN_PRO_PITCHERS}P) are restored.`,
          read: readSyntheticSet.has(id),
          statusTag: {
            label: 'ACTION REQUIRED',
            bg: THEME.crimsonSoft,
            border: THEME.crimsonBorder,
            color: THEME.crimson,
          },
          payload: {type: 'ROSTER_LEGALITY', legality},
        });
      }

      const lockout = getUserLineupInjuryLockout(season);
      if (lockout.hasInjuryLockout) {
        const id = getInjuryLockoutInboxId(
          season,
          lockout.injuredStarters.map((s) => s.player.id),
          lockout.injuredStartingPitcher?.player.id,
        );
        items.push({
          id,
          category: 'INJURY_ALERT',
          dayIndex: season.currentDayIndex,
          sortPriority: 0,
          timestampLabel: `S${seasonNum} · Day ${season.currentDayIndex + 1}`,
          dateStr: activeDateStr,
          headline: `Lineup Injury Lockout — Active Starter on IL`,
          preview: `${lockout.summaryNames}. Swap in healthy bench or rotation replacements before simulating or playing today's game.`,
          read: readSyntheticSet.has(id),
          statusTag: {
            label: 'IL LOCKOUT',
            bg: THEME.crimsonSoft,
            border: THEME.crimsonBorder,
            color: THEME.crimson,
          },
          payload: {type: 'INJURY_LOCKOUT', lockout},
        });
      }

      const coveredIlPlayerIds = new Set<string>(
        activeCoachingMemos
          .filter(
            (ins) =>
              ins.topicKey === 'medical_il_update' && Boolean(ins.playerId),
          )
          .map((ins) => ins.playerId!),
      );
      for (const s of lockout.injuredStarters) {
        coveredIlPlayerIds.add(s.player.id);
      }
      if (lockout.injuredStartingPitcher) {
        coveredIlPlayerIds.add(lockout.injuredStartingPitcher.player.id);
      }

      for (const p of userTeam.roster ?? []) {
        if (isPlayerInjured(p) && p.injury && !coveredIlPlayerIds.has(p.id)) {
          const id = getProIlPlayerInboxId(
            season.year,
            p.id,
            p.injury.injuredOnDate,
          );
          const injDayIdx =
            season.calendarDays.find(
              (d) => d.dateStr === p.injury!.injuredOnDate,
            )?.dayIndex ?? season.currentDayIndex;
          items.push({
            id,
            category: 'INJURY_ALERT',
            dayIndex: injDayIdx,
            sortPriority: 0,
            timestampLabel: `S${seasonNum} · Day ${injDayIdx + 1}`,
            dateStr: p.injury.injuredOnDate || activeDateStr,
            headline: `Injured List Update: ${p.name} (${p.position})`,
            preview: `Out ${p.injury.daysRemaining} of ${p.injury.totalDays} days with ${p.injury.type}. Monitor Pro roster depth while he recovers on the IL.`,
            read: readSyntheticSet.has(id),
            statusTag: {
              label: `IL · ${p.injury.daysRemaining}d`,
              bg: THEME.crimsonSoft,
              border: THEME.crimsonBorder,
              color: THEME.crimson,
            },
            payload: {type: 'PLAYER_IL', player: p},
          });
        }
      }
    }

    // 6. Owner Mandate (Current Season Ownership Brief)
    {
      const mandateId = getOwnerMandateInboxId(season.year);
      const mandateText = season.pulse?.ownerMandate || DEFAULT_OWNER_MANDATE;
      const ownerPct = Math.round(season.pulse?.ownerApproval ?? 35);
      const fanPct = Math.round(season.pulse?.fanApproval ?? 25);
      const moralePct = Math.round(season.pulse?.teamMorale ?? 44);
      const recText = userTeam ? `${userTeam.wins}–${userTeam.losses}` : '0–0';
      items.push({
        id: mandateId,
        category: 'OWNER_MANDATE',
        dayIndex: 0,
        sortPriority: 6,
        timestampLabel: `S${seasonNum} · Day 1`,
        dateStr: openingDateStr,
        headline: `Owner Mandate: ${mandateText}`,
        preview: `Ownership expects progress across the ${season.year} campaign — Owner Patience ${ownerPct}% · Fan Confidence ${fanPct}% · Morale ${moralePct}% (${recText}).`,
        read: readSyntheticSet.has(mandateId),
        payload: {type: 'OWNER_MANDATE'},
      });
    }

    items.sort(
      (a, b) =>
        b.dayIndex - a.dayIndex ||
        a.sortPriority - b.sortPriority ||
        a.id.localeCompare(b.id),
    );
    return items;
  }, [
    season,
    lw,
    userTeam,
    seasonNum,
    incomingOffers,
    injuryReturnNotifications,
    expiringContractsNotifications,
    activeWeeklyDevReports,
    activeCoachingMemos,
    powerRankingsHistory,
  ]);

  const selectedInboxItem = useMemo(
    () =>
      selectedInboxItemId
        ? (unifiedInboxItems.find((it) => it.id === selectedInboxItemId) ?? null)
        : null,
    [selectedInboxItemId, unifiedInboxItems],
  );

  // Scroll to top smoothly when switching between Inbox List and Notification Detail views
  useEffect(() => {
    if (activeMode !== 'INBOX') return;
    inboxScrollRef.current?.scrollTo({top: 0, behavior: 'auto'});
  }, [activeMode, selectedInboxItemId]);

  // If opened directly into a Power Rankings detail view, automatically mark it read
  useEffect(() => {
    if (
      activeMode === 'INBOX' &&
      selectedInboxItem &&
      !selectedInboxItem.read
    ) {
      onMarkInboxItemRead?.(selectedInboxItem.id);
    }
  }, [activeMode, selectedInboxItem, onMarkInboxItemRead]);

  // If a selected item disappears (e.g., dismissed from inside detail view), return cleanly to list
  useEffect(() => {
    if (
      activeMode === 'INBOX' &&
      selectedInboxItemId &&
      !selectedInboxItem
    ) {
      setSelectedInboxItemId(null);
    }
  }, [activeMode, selectedInboxItemId, selectedInboxItem]);

  // Esc key steps back from Detail View -> Inbox List View first before App closes Inbox
  useEffect(() => {
    if (activeMode !== 'INBOX' || !selectedInboxItemId) return;
    const onKeyDownCapture = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (hasHigherModalOpen) return;
      const target = e.target as HTMLElement | null;
      if (
        target?.isContentEditable ||
        target?.closest('input, textarea, select')
      ) {
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      gameAudio.playCrispClick();
      setSelectedInboxItemId(null);
    };
    window.addEventListener('keydown', onKeyDownCapture, true);
    return () => window.removeEventListener('keydown', onKeyDownCapture, true);
  }, [activeMode, selectedInboxItemId, hasHigherModalOpen]);

  const handleOpenInboxItem = (item: UnifiedInboxItem) => {
    gameAudio.playCrispClick();
    if (!item.read) {
      onMarkInboxItemRead?.(item.id);
    }
    setSelectedInboxItemId(item.id);
  };

  // High-signal League News wire items only (Power Rankings live in Inbox; AI call-ups/demotions & routine AI injuries suppressed)
  const wireNewsOnly = useMemo(
    () =>
      wireItems.filter((it) =>
        isHighSignalNewsWireItem(it, season.userTeamId),
      ),
    [wireItems, season.userTeamId],
  );

  // Filtered News subsets: My Team (user-club highlights + interviews) & Trades & Awards
  const myTeamNewsEntries = useMemo(() => {
    const entries: Array<
      | {kind: 'WIRE'; dayIndex: number; id: string; item: LeagueWireItem}
      | {kind: 'INTERVIEW'; dayIndex: number; id: string; interview: InsiderInterview}
    > = [
      ...wireNewsOnly
        .filter((it) => wireItemMatchesMyTeam(it, season))
        .map((item) => ({
          kind: 'WIRE' as const,
          dayIndex: item.dayIndex,
          id: item.id,
          item,
        })),
      ...interviews.map((interview) => ({
        kind: 'INTERVIEW' as const,
        dayIndex: interview.dayIndex,
        id: interview.id,
        interview,
      })),
    ];
    entries.sort((a, b) => b.dayIndex - a.dayIndex);
    return entries;
  }, [wireNewsOnly, interviews, season]);

  const tradesAndAwardsWireItems = useMemo(
    () => wireNewsOnly.filter(wireItemMatchesTradesAndAwards),
    [wireNewsOnly],
  );

  // Merged chronological News feed (League News + Completed Interviews, newest first)
  const mergedChronologicalNews = useMemo(() => {
    const entries: Array<
      | {kind: 'WIRE'; dayIndex: number; id: string; item: LeagueWireItem}
      | {kind: 'INTERVIEW'; dayIndex: number; id: string; interview: InsiderInterview}
    > = [
      ...wireNewsOnly.map((item) => ({
        kind: 'WIRE' as const,
        dayIndex: item.dayIndex,
        id: item.id,
        item,
      })),
      ...completedInterviews.map((interview) => ({
        kind: 'INTERVIEW' as const,
        dayIndex: interview.dayIndex,
        id: interview.id,
        interview,
      })),
    ];
    entries.sort((a, b) => b.dayIndex - a.dayIndex);
    return entries;
  }, [wireNewsOnly, completedInterviews]);

  const filteredTasks = useMemo(
    () =>
      taskStakeholderFilter === 'ALL'
        ? taskSummary.tasks
        : taskSummary.tasks.filter(
            (t) => t.stakeholder === taskStakeholderFilter,
          ),
    [taskSummary.tasks, taskStakeholderFilter],
  );

  const handleNavigateStaffInsightTarget = (
    target?: StaffInsight['actionTarget'],
    insightId?: string,
  ) => {
    if (insightId && onMarkStaffInsightRead) {
      onMarkStaffInsightRead(insightId);
    }
    onClose();
    switch (target) {
      case 'field':
        onOpenField?.();
        break;
      case 'minors':
        onOpenMinors?.();
        break;
      case 'staff':
        onOpenStaff?.();
        break;
      case 'draft':
        onOpenDraftRoom();
        break;
      case 'roster':
      default:
        onOpenRoster?.();
        break;
    }
  };

  const handleTaskAction = (task: FranchiseTaskItem) => {
    const kind: FranchiseTaskActionKind | undefined = task.actionKind;
    if (!kind) return;
    if (task.coachInsight && onMarkStaffInsightRead) {
      onMarkStaffInsightRead(task.coachInsight.id);
    }
    onClose();
    switch (kind) {
      case 'OPEN_ROSTER':
        onOpenRoster?.();
        break;
      case 'OPEN_MINORS':
        onOpenMinors?.();
        break;
      case 'OPEN_FIELD':
        onOpenField?.();
        break;
      case 'OPEN_STAFF':
        onOpenStaff?.();
        break;
      case 'OPEN_TRADE':
        onOpenTrade?.();
        break;
      case 'OPEN_CONTRACTS':
        onOpenContracts?.();
        break;
      case 'OPEN_DRAFT':
        onOpenDraftRoom();
        break;
      case 'OPEN_BALLPARK':
        onOpenBallpark?.();
        break;
      case 'OPEN_FINANCES':
        onOpenFinances();
        break;
      case 'OPEN_GM_PROFILE':
        onOpenGMProfile?.();
        break;
      case 'OPEN_GM_OFFERS':
        onOpenGMOffers?.();
        break;
      case 'OPEN_POSTSEASON':
        onOpenPostseason?.();
        break;
      case 'OPEN_PLAYER_CARD':
        if (task.playerRef && onOpenPlayerCard) {
          onOpenPlayerCard(task.playerRef, season.userTeamId);
        }
        break;
      case 'RESOLVE_DILEMMA':
      default:
        // Closing LeagueWireModal exposes the active Dilemma modal cleanly
        break;
    }
  };

  const renderWireNewsCard = (item: LeagueWireItem) => {
    if (item.kind === 'LEAGUE_AWARDS' && item.awardMeta) {
      const meta = item.awardMeta;
      const isMonthly = meta.periodType === 'MONTHLY';
      const hasUserWinner = meta.winners.some(
        (w) => w.teamId === season.userTeamId,
      );

      return (
        <article
          key={item.id}
          data-testid={`wire-league-awards-${meta.periodKey}`}
          className="rounded-xl border p-2.5 sm:p-3 space-y-2 min-w-0"
          style={{
            backgroundColor: THEME.surfaceRecessed,
            borderColor: hasUserWinner
              ? THEME.gold
              : !item.read || isMonthly
                ? THEME.goldBorder
                : THEME.borderHairline,
            boxShadow: hasUserWinner
              ? `0 0 0 1px rgba(245, 158, 11, 0.35), inset 0 1px 0 rgba(245, 158, 11, 0.2)`
              : undefined,
          }}>
          {/* Compact High-Density Header */}
          <div className="flex flex-wrap items-center justify-between gap-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <span
                className="px-2 py-0.5 rounded border text-[9.5px] font-mono font-extrabold uppercase tracking-wider inline-flex items-center gap-1 whitespace-nowrap"
                style={{
                  backgroundColor: isMonthly ? THEME.gold : THEME.goldSoft,
                  borderColor: isMonthly ? THEME.gold : THEME.goldBorder,
                  color: isMonthly ? '#0A1118' : THEME.gold,
                }}>
                <Trophy size={10} className="shrink-0" />
                <span>AWARD</span>
              </span>
              <span
                className="px-1.5 py-0.5 rounded border text-[9.5px] font-mono font-extrabold uppercase tracking-wider whitespace-nowrap"
                style={{
                  backgroundColor: THEME.cardBg,
                  borderColor: isMonthly
                    ? THEME.goldBorder
                    : THEME.borderStrong,
                  color: isMonthly ? THEME.gold : THEME.inkPrimary,
                }}>
                {meta.periodBadge}
              </span>
              {hasUserWinner && (
                <span
                  data-testid={`award-your-club-badge-${meta.periodKey}`}
                  className="px-1.5 py-0.5 rounded border text-[9px] font-mono font-extrabold uppercase tracking-wider whitespace-nowrap"
                  style={{
                    backgroundColor: THEME.goldSoft,
                    borderColor: THEME.gold,
                    color: THEME.gold,
                  }}>
                  YOUR CLUB
                </span>
              )}
            </div>
            <span
              className="text-[10px] font-mono tabular-nums whitespace-nowrap shrink-0"
              style={{color: THEME.inkMuted}}>
              Day {item.dayIndex + 1} · {formatDateReadable(item.dateStr)}
            </span>
          </div>

          {/* 4-Winner Compact Scannable List (East Hitter, East Pitcher, West Hitter, West Pitcher) */}
          <div
            className="rounded-lg border overflow-hidden divide-y divide-[#223142]/80"
            style={{
              backgroundColor: THEME.cardBg,
              borderColor: THEME.borderHairline,
            }}>
            {meta.winners.map((w) => {
              const isUserWinner = w.teamId === season.userTeamId;
              const resolved = resolveWirePlayerById(
                season,
                w.playerId,
                w.teamId,
              );
              const posLabel = w.isPitcher ? w.role : w.position;
              return (
                <div
                  key={`${meta.periodKey}_${w.category}`}
                  data-testid={`award-winner-row-${meta.periodKey}-${w.category.toLowerCase()}`}
                  className="px-2.5 py-1.5 space-y-0.5 min-w-0"
                  style={{
                    backgroundColor: isUserWinner
                      ? 'rgba(245, 158, 11, 0.1)'
                      : undefined,
                    boxShadow: isUserWinner
                      ? `inset 3px 0 0 ${THEME.gold}`
                      : undefined,
                  }}>
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span
                      className="text-[9px] font-mono font-extrabold uppercase tracking-wider"
                      style={{
                        color: w.league === 'East' ? THEME.gold : THEME.infoText,
                      }}>
                      {w.awardLabel}
                    </span>
                    {isUserWinner && (
                      <span
                        className="px-1 py-0.5 rounded text-[8.5px] font-mono font-extrabold uppercase leading-none"
                        style={{
                          backgroundColor: THEME.goldSoft,
                          color: THEME.gold,
                        }}>
                        YOUR CLUB
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-xs leading-snug min-w-0">
                    <span className="inline-flex items-center gap-1 min-w-0">
                      <span
                        aria-hidden="true"
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{backgroundColor: w.teamColor}}
                      />
                      {resolved && onOpenPlayerCard ? (
                        <button
                          type="button"
                          data-testid={`award-winner-btn-${meta.periodKey}-${w.playerId}`}
                          title={`Open ${w.playerName} Player Profile Card`}
                          onClick={() =>
                            onOpenPlayerCard(resolved.player, resolved.teamId)
                          }
                          className="group text-left font-extrabold text-[#F3F7FB] hover:text-[#38BDF8] active:opacity-80 transition-colors inline-flex items-center gap-0.5 cursor-pointer">
                          <span className="group-hover:underline">
                            {w.playerName}
                          </span>
                          <span
                            aria-hidden="true"
                            className="text-[11px] leading-none opacity-65 group-hover:opacity-100"
                            style={{color: THEME.infoText}}>
                            ›
                          </span>
                        </button>
                      ) : (
                        <span className="font-extrabold text-[#F3F7FB]">
                          {w.playerName}
                        </span>
                      )}
                    </span>

                    <span
                      className="text-[10.5px] font-mono font-bold whitespace-nowrap"
                      style={{color: THEME.inkSecondary}}>
                      ({posLabel} · {w.teamCode})
                    </span>

                    <span
                      aria-hidden="true"
                      className="text-[10.5px] font-mono"
                      style={{color: THEME.inkMuted}}>
                      —
                    </span>

                    <span
                      className="text-[11px] font-mono tabular-nums font-medium"
                      style={{color: '#D5E1EE'}}>
                      {w.statLine}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </article>
      );
    }

    if (item.kind === 'BLOCKBUSTER_TRADE') {
      return (
        <article
          key={item.id}
          data-testid={`wire-blockbuster-${item.id}`}
          className="rounded-xl border p-3 space-y-2.5"
          style={{
            backgroundColor: THEME.surfaceRecessed,
            borderColor: !item.read ? THEME.goldBorder : THEME.borderHairline,
          }}>
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span
              className="px-2 py-0.5 rounded border text-[9.5px] font-mono font-extrabold uppercase tracking-wider"
              style={{
                backgroundColor: THEME.goldSoft,
                borderColor: THEME.goldBorder,
                color: THEME.gold,
              }}>
              BLOCKBUSTER TRADE
            </span>
            <span
              className="text-[10px] font-mono"
              style={{color: THEME.inkMuted}}>
              Day {item.dayIndex + 1} · {formatDateReadable(item.dateStr)}
            </span>
          </div>

          <h4 className="text-sm font-extrabold leading-snug text-[#F3F7FB]">
            {item.headline}
          </h4>

          {item.tradeSideA && item.tradeSideB && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              {[item.tradeSideA, item.tradeSideB].map((side) => (
                <div
                  key={side.teamId}
                  className="rounded-lg border p-2 space-y-1"
                  style={{
                    backgroundColor: THEME.cardBg,
                    borderColor: THEME.borderHairline,
                  }}>
                  <div className="flex items-center gap-1.5 font-bold">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{backgroundColor: side.teamColor}}
                    />
                    <span>{side.teamCode} Acquired</span>
                  </div>
                  <ul
                    className="space-y-0.5 text-[11px]"
                    style={{color: THEME.inkSecondary}}>
                    {side.acquired.map((lbl, idx) => (
                      <li key={idx}>• {lbl}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}

          {item.analystTake && (
            <p
              className="text-xs italic leading-snug"
              style={{color: THEME.inkSecondary}}>
              <strong className="not-italic text-[#F3F7FB]">
                Analyst Take:
              </strong>{' '}
              {item.analystTake}
            </p>
          )}
        </article>
      );
    }

    if (item.kind === 'RIVAL_INJURY' && item.injuryMeta) {
      const m = item.injuryMeta;
      return (
        <article
          key={item.id}
          data-testid={`wire-injury-${item.id}`}
          className="rounded-xl border p-3 space-y-2"
          style={{
            backgroundColor: THEME.surfaceRecessed,
            borderColor: !item.read ? THEME.crimsonBorder : THEME.borderHairline,
          }}>
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className="px-2 py-0.5 rounded border text-[9.5px] font-mono font-extrabold uppercase tracking-wider"
                style={{
                  backgroundColor: THEME.crimsonSoft,
                  borderColor: THEME.crimsonBorder,
                  color: THEME.crimson,
                }}>
                SUPERSTAR INJURY · {m.ilLabel}
              </span>
              <span className="inline-flex items-center gap-1 text-[10.5px] font-mono font-bold">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{backgroundColor: m.teamColor}}
                />
                {m.teamCode}
              </span>
            </div>
            <span
              className="text-[10px] font-mono"
              style={{color: THEME.inkMuted}}>
              Day {item.dayIndex + 1} · {formatDateReadable(item.dateStr)}
            </span>
          </div>

          <h4 className="text-sm font-extrabold leading-snug text-[#F3F7FB]">
            {item.headline}
          </h4>
          <div
            className="text-[11px] font-mono"
            style={{color: THEME.inkSecondary}}>
            {item.subheadline}
          </div>
          {item.analystTake && (
            <p
              className="text-xs leading-snug"
              style={{color: THEME.inkSecondary}}>
              {item.analystTake}
            </p>
          )}
        </article>
      );
    }

    if (item.kind === 'POWER_RANKINGS' && item.powerRankSummary) {
      const prs = item.powerRankSummary;
      return (
        <article
          key={item.id}
          data-testid={`wire-power-rankings-${item.id}`}
          className="rounded-xl border p-3 space-y-2.5"
          style={{
            backgroundColor: THEME.surfaceRecessed,
            borderColor: !item.read ? THEME.infoBorder : THEME.borderHairline,
          }}>
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span
              className="px-2 py-0.5 rounded border text-[9.5px] font-mono font-extrabold uppercase tracking-wider"
              style={{
                backgroundColor: THEME.infoBg,
                borderColor: THEME.infoBorder,
                color: THEME.infoText,
              }}>
              WEEKLY POWER RANKINGS · WK {prs.weekNumber}
            </span>
            <span
              className="text-[10px] font-mono"
              style={{color: THEME.inkMuted}}>
              Day {item.dayIndex + 1} · {formatDateReadable(item.dateStr)}
            </span>
          </div>

          <h4 className="text-sm font-extrabold text-[#F3F7FB]">
            {item.headline}
          </h4>

          {/* Pinned User Franchise Snapshot */}
          <div
            className="rounded-lg border px-2.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
            style={{
              backgroundColor: THEME.cardBg,
              borderColor: `${pal.accentColor}55`,
            }}>
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="font-mono font-extrabold text-sm"
                style={{color: pal.accentColor}}>
                #{prs.userRank}
              </span>
              <span className="font-bold truncate">
                Your Club ({prs.userRecord})
              </span>
              {renderDeltaChip(prs.userDelta)}
            </div>
            <button
              type="button"
              onClick={() => {
                if (item.powerRankingsId) {
                  setSelectedInboxItemId(`inbox_pr_${item.powerRankingsId}`);
                }
              }}
              className="px-2.5 py-1 min-h-[32px] rounded-lg font-bold text-[11px] shrink-0"
              style={{backgroundColor: '#EDF4FC', color: '#0A1118'}}>
              View #1–#30 →
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5 text-[11px] font-mono">
            {prs.top3.map((t) => (
              <span
                key={t.teamId}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded border"
                style={{
                  backgroundColor: THEME.cardBg,
                  borderColor: THEME.borderHairline,
                }}>
                <span style={{color: THEME.gold}}>#{t.rank}</span>
                <span
                  className="w-2 h-2 rounded-full"
                  style={{backgroundColor: t.teamColor}}
                />
                <span className="font-bold text-[#F3F7FB]">{t.teamCode}</span>
                <span style={{color: THEME.inkMuted}}>({t.record})</span>
              </span>
            ))}
          </div>
        </article>
      );
    }

    if (
      (item.kind === 'PROSPECT_CALLUP' ||
        item.kind === 'ROSTER_MOVE' ||
        item.kind === 'LINEUP_SHAKEUP') &&
      item.aiMoveMeta
    ) {
      const meta = item.aiMoveMeta;
      const tone =
        item.kind === 'PROSPECT_CALLUP'
          ? {
              bg: THEME.emeraldSoft,
              border: THEME.emeraldBorder,
              color: THEME.emerald,
            }
          : item.kind === 'LINEUP_SHAKEUP'
            ? {
                bg: THEME.goldSoft,
                border: THEME.goldBorder,
                color: THEME.gold,
              }
            : {
                bg: THEME.infoBg,
                border: THEME.infoBorder,
                color: THEME.infoText,
              };
      return (
        <article
          key={item.id}
          data-testid={`wire-ai-move-${item.id}`}
          className="rounded-xl border p-3 space-y-1.5"
          style={{
            backgroundColor: THEME.surfaceRecessed,
            borderColor: !item.read ? tone.border : THEME.borderHairline,
          }}>
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className="px-2 py-0.5 rounded border text-[9.5px] font-mono font-extrabold uppercase tracking-wider"
                style={{
                  backgroundColor: tone.bg,
                  borderColor: tone.border,
                  color: tone.color,
                }}>
                {meta.badgeLabel}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (onInspectRoster) {
                    onClose();
                    onInspectRoster(meta.teamId);
                  }
                }}
                className="inline-flex items-center gap-1 text-[10.5px] font-mono font-bold hover:underline"
                style={{color: THEME.inkPrimary}}>
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{backgroundColor: meta.teamColor}}
                />
                <span>{meta.teamCode}</span>
              </button>
            </div>
            <span
              className="text-[10px] font-mono"
              style={{color: THEME.inkMuted}}>
              Day {item.dayIndex + 1} · {formatDateReadable(item.dateStr)}
            </span>
          </div>

          <h4 className="text-sm font-extrabold leading-snug text-[#F3F7FB]">
            {item.headline}
          </h4>
          <div
            className="text-[11px] font-mono"
            style={{color: THEME.inkSecondary}}>
            {item.subheadline}
          </div>
          {item.analystTake && (
            <p
              className="text-xs leading-snug"
              style={{color: THEME.inkSecondary}}>
              {item.analystTake}
            </p>
          )}
        </article>
      );
    }

    if (item.kind === 'GAME_MOMENT' && item.momentMeta) {
      const meta = item.momentMeta;
      const momentCategoryStyles: Record<
        GameMomentCategory,
        {bg: string; border: string; color: string; fallbackLabel: string}
      > = {
        MANAGER_EJECTION: {
          bg: THEME.crimsonSoft,
          border: THEME.crimsonBorder,
          color: THEME.crimson,
          fallbackLabel: 'EJECTION',
        },
        WALK_OFF: {
          bg: THEME.goldSoft,
          border: THEME.goldBorder,
          color: THEME.gold,
          fallbackLabel: 'WALK-OFF',
        },
        EXTRA_INNINGS: {
          bg: THEME.infoBg,
          border: THEME.infoBorder,
          color: THEME.infoText,
          fallbackLabel: 'EXTRA INNINGS',
        },
        PITCHING_GEM: {
          bg: THEME.emeraldSoft,
          border: THEME.emeraldBorder,
          color: THEME.emerald,
          fallbackLabel: 'PITCHING GEM',
        },
        SLUGGER_NIGHT: {
          bg: THEME.goldSoft,
          border: THEME.goldBorder,
          color: THEME.gold,
          fallbackLabel: 'SLUGGER NIGHT',
        },
        MILESTONE: {
          bg: THEME.goldSoft,
          border: THEME.goldBorder,
          color: THEME.gold,
          fallbackLabel: 'MILESTONE',
        },
        DIVISION_SHOWDOWN: {
          bg: THEME.infoBg,
          border: THEME.infoBorder,
          color: THEME.infoText,
          fallbackLabel: 'DIVISION SHOWDOWN',
        },
        REVENGE_GAME: {
          bg: THEME.crimsonSoft,
          border: THEME.crimsonBorder,
          color: THEME.crimson,
          fallbackLabel: 'REVENGE GAME',
        },
        SERIES_SWEEP: {
          bg: THEME.emeraldSoft,
          border: THEME.emeraldBorder,
          color: THEME.emerald,
          fallbackLabel: 'SERIES SWEEP',
        },
        PLAYOFF_REMATCH: {
          bg: THEME.goldSoft,
          border: THEME.goldBorder,
          color: THEME.gold,
          fallbackLabel: 'PLAYOFF REMATCH',
        },
        MILESTONE_WATCH: {
          bg: THEME.goldSoft,
          border: THEME.goldBorder,
          color: THEME.gold,
          fallbackLabel: 'MILESTONE WATCH',
        },
      };
      const tone = momentCategoryStyles[meta.category] ?? {
        bg: THEME.infoBg,
        border: THEME.infoBorder,
        color: THEME.infoText,
        fallbackLabel: 'GAME MOMENT',
      };
      return (
        <article
          key={item.id}
          data-testid={`wire-game-moment-${item.id}`}
          className="rounded-xl border p-3 space-y-1.5"
          style={{
            backgroundColor: THEME.surfaceRecessed,
            borderColor: !item.read ? tone.border : THEME.borderHairline,
          }}>
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className="px-2 py-0.5 rounded border text-[9.5px] font-mono font-extrabold uppercase tracking-wider"
                style={{
                  backgroundColor: tone.bg,
                  borderColor: tone.border,
                  color: tone.color,
                }}>
                {meta.badgeLabel || tone.fallbackLabel}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (onInspectRoster) {
                    onClose();
                    onInspectRoster(meta.teamId);
                  }
                }}
                className="inline-flex items-center gap-1 text-[10.5px] font-mono font-bold hover:underline"
                style={{color: THEME.inkPrimary}}>
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{backgroundColor: meta.teamColor}}
                />
                <span>{meta.teamCode}</span>
              </button>
            </div>
            <span
              className="text-[10px] font-mono"
              style={{color: THEME.inkMuted}}>
              Day {item.dayIndex + 1} · {formatDateReadable(item.dateStr)}
            </span>
          </div>

          <h4 className="text-sm font-extrabold leading-snug text-[#F3F7FB]">
            {item.headline}
          </h4>
          <div
            className="text-[11px] font-mono"
            style={{color: THEME.inkSecondary}}>
            {item.subheadline}
          </div>
          {item.analystTake && (
            <p
              className="text-xs leading-snug"
              style={{color: THEME.inkSecondary}}>
              {item.analystTake}
            </p>
          )}
        </article>
      );
    }

    if (item.kind === 'CLUB_ALERT') {
      const upper = item.headline.toUpperCase();
      const isDeadline = upper.includes('TRADE DEADLINE');
      const isAllStar = upper.includes('ALL-STAR');
      const isChampionship =
        upper.includes('CHAMPIONS') || upper.includes('CHAMPIONSHIP');
      const isPostseason =
        upper.includes('POSTSEASON') || upper.includes('PLAYOFF');
      const isAwards = upper.includes('AWARDS') || upper.includes('MVP');
      const isRecord = upper.includes('RECORD');
      const isDraft = upper.includes('DRAFT');
      const isFreeAgency = upper.includes('FREE AGENCY');

      const badgeLabel = isDeadline
        ? 'TRADE DEADLINE'
        : isChampionship
          ? 'CHAMPIONSHIP'
          : isPostseason
            ? 'POSTSEASON'
            : isAllStar
              ? 'ALL-STAR GAME'
              : isAwards
                ? 'PLB AWARDS'
                : isRecord
                  ? 'NEW RECORD'
                  : isDraft
                    ? 'PLB DRAFT'
                    : isFreeAgency
                      ? 'FREE AGENCY'
                      : 'PLB HEADLINE';
      const tone = isDeadline
        ? {
            bg: THEME.crimsonSoft,
            border: THEME.crimsonBorder,
            color: THEME.crimson,
          }
        : isChampionship || isAllStar || isAwards || isRecord
          ? {
              bg: THEME.goldSoft,
              border: THEME.goldBorder,
              color: THEME.gold,
            }
          : isPostseason || isFreeAgency || isDraft
            ? {
                bg: THEME.emeraldSoft,
                border: THEME.emeraldBorder,
                color: THEME.emerald,
              }
            : {
                bg: THEME.infoBg,
                border: THEME.infoBorder,
                color: THEME.infoText,
              };
      return (
        <article
          key={item.id}
          data-testid={`wire-alert-${item.id}`}
          className="rounded-xl border p-3 space-y-1.5"
          style={{
            backgroundColor: THEME.surfaceRecessed,
            borderColor: !item.read ? tone.border : THEME.borderHairline,
          }}>
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span
              className="px-2 py-0.5 rounded border text-[9.5px] font-mono font-extrabold uppercase tracking-wider"
              style={{
                backgroundColor: tone.bg,
                borderColor: tone.border,
                color: tone.color,
              }}>
              {badgeLabel}
            </span>
            <span
              className="text-[10px] font-mono"
              style={{color: THEME.inkMuted}}>
              Day {item.dayIndex + 1} · {formatDateReadable(item.dateStr)}
            </span>
          </div>
          <h4 className="text-sm font-extrabold leading-snug text-[#F3F7FB]">
            {item.headline}
          </h4>
          <div
            className="text-[11px] font-mono"
            style={{color: THEME.inkSecondary}}>
            {item.subheadline}
          </div>
          {item.analystTake && (
            <p
              className="text-xs leading-snug"
              style={{color: THEME.inkSecondary}}>
              {item.analystTake}
            </p>
          )}
        </article>
      );
    }

    return null;
  };

  const renderInterviewCard = (intv: InsiderInterview) => {
    const isResolved =
      Boolean(intv.resolved) ||
      Boolean(intv.effectsApplied) ||
      intv.status === 'COMPLETED';
    const isPending = !isResolved;
    const livePlayer =
      userTeam?.roster.find((p) => p.id === intv.playerId) ??
      userTeam?.minorRoster?.find((p) => p.id === intv.playerId) ??
      null;
    const traitLabel =
      intv.personalityTraitLabel ||
      (intv.personalityTrait
        ? getPersonalityTraitLabel(intv.personalityTrait)
        : livePlayer
          ? getPersonalityTraitLabel(getPlayerPersonalityTrait(livePlayer))
          : 'Competitive');
    const exchanges = getNormalizedInterviewExchanges(intv, userTeam?.city);
    const totalQa = exchanges.length;
    const opening = exchanges[0];
    const hasAnyControversy = exchanges.some((ex) => ex.isControversy);
    const isExpanded = Boolean(expandedInterviewIds[intv.id]);

    const contextPill =
      intv.contextPill ||
      opening?.toneLabel ||
      `${traitLabel} · Response`;
    const impactPills: DilemmaDeltaPill[] = isResolved
      ? intv.appliedDeltas?.length
        ? intv.appliedDeltas
        : [{label: 'Steady · No Change', tone: 'neutral'}]
      : intv.previewDeltas?.length
        ? intv.previewDeltas
        : [{label: 'Steady · No Change', tone: 'neutral'}];

    return (
      <article
        key={intv.id}
        data-testid={`wire-interview-card-${intv.id}`}
        className="rounded-xl border p-3 space-y-2.5"
        style={{
          backgroundColor: THEME.surfaceRecessed,
          borderColor: isPending ? THEME.emeraldBorder : THEME.borderHairline,
        }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <PlayerPortrait
              id={intv.playerId}
              name={intv.playerName}
              ethnicity={intv.ethnicity}
              age={intv.age}
              position={intv.position}
              jerseyNumber={intv.jerseyNumber}
              portraitSeed={intv.portraitSeed}
              primaryColor={userTeam?.primaryColor}
              secondaryColor={userTeam?.secondaryColor}
              accentColor={pal.accentColor}
              teamMonogram={pal.monogram}
              size="sm"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-sm font-extrabold truncate">
                  {intv.playerName}
                </span>
                <span
                  className="px-1.5 py-0.5 rounded border text-[9.5px] font-mono font-bold"
                  style={{
                    backgroundColor: THEME.cardBg,
                    borderColor: THEME.borderHairline,
                  }}>
                  {intv.position} · OVR {intv.overall}
                </span>
                <span
                  data-testid={`wire-interview-qa-count-${intv.id}`}
                  className="px-1.5 py-0.5 rounded border text-[9.5px] font-mono font-extrabold uppercase tabular-nums"
                  style={{
                    backgroundColor: THEME.cardBg,
                    borderColor: `${pal.accentColor}66`,
                    color: pal.accentColor,
                  }}>
                  {totalQa} Q&amp;A
                </span>
                <span
                  className="px-1.5 py-0.5 rounded border text-[9.5px] font-mono font-extrabold uppercase"
                  style={
                    intv.triggerTag === 'HOT STREAK INTERVIEW'
                      ? {
                          backgroundColor: THEME.emeraldSoft,
                          borderColor: THEME.emeraldBorder,
                          color: THEME.emerald,
                        }
                      : intv.triggerTag === 'SLUMP CHECK-IN'
                        ? {
                            backgroundColor: THEME.crimsonSoft,
                            borderColor: THEME.crimsonBorder,
                            color: THEME.crimson,
                          }
                        : intv.triggerTag === 'TRADE RUMOR BUZZ' ||
                            intv.triggerTag === 'CONTRACT YEAR CHECK-IN'
                          ? {
                              backgroundColor: THEME.goldSoft,
                              borderColor: THEME.goldBorder,
                              color: THEME.gold,
                            }
                          : intv.triggerTag === 'CROWD SENTIMENT SPOTLIGHT'
                            ? {
                                backgroundColor: THEME.infoBg,
                                borderColor: THEME.infoBorder,
                                color: THEME.infoText,
                              }
                            : {
                                backgroundColor: isPending
                                  ? THEME.emeraldSoft
                                  : 'rgba(148, 163, 184, 0.14)',
                                borderColor: isPending
                                  ? THEME.emeraldBorder
                                  : 'rgba(148, 163, 184, 0.36)',
                                color: isPending ? THEME.emerald : '#CBD5E1',
                              }
                  }>
                  {intv.triggerTag}
                </span>
              </div>
              <div
                className="text-[10.5px] font-mono"
                style={{color: THEME.inkMuted}}>
                Day {intv.dayIndex + 1} · {formatDateReadable(intv.dateStr)}
                {!isPending && intv.mediaSpotlightTag
                  ? ` · ${intv.mediaSpotlightTag}`
                  : ''}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {!isPending && hasAnyControversy && (
              <span
                className="px-1.5 py-0.5 rounded-md border text-[9px] font-mono font-extrabold uppercase tracking-wider"
                style={{
                  backgroundColor: THEME.crimsonSoft,
                  borderColor: THEME.crimsonBorder,
                  color: THEME.crimson,
                }}>
                CONTROVERSY
              </span>
            )}
            <span
              data-testid={`wire-interview-context-pill-${intv.id}`}
              className="px-2 py-0.5 rounded-md border text-[9.5px] font-mono font-extrabold uppercase tracking-wider"
              style={
                isPending
                  ? {
                      backgroundColor: THEME.emeraldSoft,
                      borderColor: THEME.emeraldBorder,
                      color: THEME.emerald,
                    }
                  : interviewContextPillStyle(intv.responseTone)
              }>
              {isPending ? 'NEW INTERVIEW' : contextPill}
            </span>
          </div>
        </div>

        {/* PENDING INTERVIEW: Compact Preview Card + Single Read Interview CTA */}
        {isPending ? (
          <div
            className="rounded-lg border px-3 py-2.5 space-y-2.5 text-xs"
            style={{
              backgroundColor: THEME.cardBg,
              borderColor: THEME.borderHairline,
            }}>
            <div className="space-y-1">
              <div
                className="text-[10px] font-mono font-bold uppercase tracking-wider flex items-center justify-between gap-2"
                style={{color: pal.accentColor}}>
                <span>{opening.reporterName}</span>
                <span style={{color: THEME.inkMuted}}>
                  Opening Question · {totalQa} Q&amp;A Session
                </span>
              </div>
              <p
                className="leading-snug text-[#F3F7FB] font-medium line-clamp-2"
                style={{color: THEME.inkPrimary}}>
                &ldquo;{opening.question}&rdquo;
              </p>
            </div>

            <div className="pt-1 flex items-center justify-between gap-2">
              <span
                className="text-[10.5px] font-mono"
                style={{color: THEME.inkMuted}}>
                {traitLabel} · Autonomous player Q&amp;A
              </span>
              <button
                type="button"
                data-testid={`read-interview-btn-${intv.id}`}
                onClick={() => {
                  if (onOpenInterview) {
                    onOpenInterview(intv.id);
                  } else {
                    onAcknowledgeInterview(intv.id);
                  }
                }}
                className="px-4 py-2 min-h-[40px] rounded-xl font-extrabold text-xs uppercase tracking-wider transition-opacity hover:opacity-95 shrink-0"
                style={{backgroundColor: '#EDF4FC', color: '#0A1118'}}>
                Read Interview →
              </button>
            </div>
          </div>
        ) : (
          /* RESOLVED INTERVIEW ARCHIVE: Compact Expandable/Scrollable Multi-Q&A Transcript + Aggregated Impact */
          <div
            className="rounded-lg border px-3 py-2.5 space-y-2.5 text-xs"
            style={{
              backgroundColor: THEME.cardBg,
              borderColor: THEME.borderHairline,
            }}>
            {/* Transcript Header + Toggle when 2+ Q&A */}
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span
                className="text-[10px] font-mono font-bold uppercase tracking-wider"
                style={{color: pal.accentColor}}>
                {opening.reporterName} · {totalQa} Q&amp;A Transcript
              </span>
              <div className="flex items-center gap-1.5">
                {totalQa > 1 && (
                  <button
                    type="button"
                    data-testid={`toggle-transcript-btn-${intv.id}`}
                    onClick={() =>
                      setExpandedInterviewIds((prev) => ({
                        ...prev,
                        [intv.id]: !prev[intv.id],
                      }))
                    }
                    className="px-2 py-1 min-h-[28px] rounded-md border text-[10px] font-mono font-bold hover:bg-[#1C2C3D] transition-colors"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderStrong,
                      color: THEME.inkPrimary,
                    }}>
                    {isExpanded
                      ? 'Collapse Transcript ▲'
                      : `Read All ${totalQa} Q&A ▼`}
                  </button>
                )}
                {onOpenInterview && (
                  <button
                    type="button"
                    onClick={() => onOpenInterview(intv.id)}
                    className="px-2 py-1 min-h-[28px] rounded-md border text-[10px] font-mono font-bold hover:bg-[#1C2C3D] transition-colors"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderHairline,
                      color: THEME.inkSecondary,
                    }}>
                    Open →
                  </button>
                )}
              </div>
            </div>

            {/* Q&A List (Q1 preview when collapsed; all 2-3 Q&As in bounded scroll container when expanded) */}
            <div
              data-testid={`wire-interview-transcript-${intv.id}`}
              className={
                isExpanded
                  ? 'max-h-[260px] overflow-y-auto touch-auto pr-1 space-y-2.5 divide-y divide-[#223142]'
                  : 'space-y-2'
              }>
              {(isExpanded ? exchanges : exchanges.slice(0, 1)).map(
                (ex, exIdx) => (
                  <div
                    key={ex.id}
                    className={exIdx > 0 ? 'pt-2.5 space-y-1.5' : 'space-y-1.5'}>
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span
                        className="text-[9.5px] font-mono font-bold uppercase tracking-wider"
                        style={{color: THEME.inkMuted}}>
                        Q{exIdx + 1} · {ex.stepLabel}
                      </span>
                      <div className="flex items-center gap-1">
                        {ex.isControversy && (
                          <span
                            className="px-1.5 py-0.5 rounded border text-[9px] font-mono font-extrabold uppercase"
                            style={{
                              backgroundColor: THEME.crimsonSoft,
                              borderColor: THEME.crimsonBorder,
                              color: THEME.crimson,
                            }}>
                            PRESS CONTROVERSY
                          </span>
                        )}
                        <span
                          className="px-1.5 py-0.5 rounded border text-[9px] font-mono font-bold"
                          style={interviewContextPillStyle(ex.tone)}>
                          {ex.toneLabel}
                        </span>
                      </div>
                    </div>
                    <p
                      className="leading-snug text-xs"
                      style={{color: THEME.inkSecondary}}>
                      &ldquo;{ex.question}&rdquo;
                    </p>
                    <blockquote
                      className="text-xs sm:text-[13px] italic font-medium leading-relaxed text-[#F3F7FB] pl-2.5 border-l-2"
                      style={{
                        borderColor: ex.isControversy
                          ? THEME.crimson
                          : pal.accentColor,
                      }}>
                      {ex.quote}
                    </blockquote>
                  </div>
                ),
              )}
            </div>

            {/* Final Aggregated Cumulative Impact Pills */}
            <div
              className="pt-2 border-t flex flex-wrap items-center gap-1.5"
              style={{borderColor: THEME.borderHairline}}>
              <span
                className="text-[9.5px] font-mono font-bold uppercase tracking-wider"
                style={{color: THEME.inkMuted}}>
                {totalQa > 1 ? 'Cumulative Impact:' : 'Applied Impact:'}
              </span>
              {impactPills.map((d, dIdx) => (
                <span
                  key={`id_${dIdx}`}
                  className="px-2 py-0.5 rounded border text-[10px] font-mono font-bold tabular-nums"
                  style={deltaPillStyle(d.tone)}>
                  {d.label}
                </span>
              ))}
            </div>
          </div>
        )}
      </article>
    );
  };

  const renderTaskCard = (task: FranchiseTaskItem) => {
    const isUrgent = task.priority === 'URGENT';
    const isComplete = task.priority === 'COMPLETE';
    const ins = task.coachInsight;

    if (ins) {
      const rolePill = formatStaffInsightRolePill(ins);
      return (
        <article
          key={task.id}
          data-testid={`task-card-${task.id}`}
          className="rounded-xl border p-3 space-y-2.5"
          style={{
            backgroundColor: THEME.surfaceRecessed,
            borderColor: isUrgent
              ? THEME.crimsonBorder
              : 'rgba(167, 139, 250, 0.36)',
          }}>
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <PlayerPortrait
                id={ins.coachId}
                name={ins.coachName}
                ethnicity={ins.coachEthnicity ?? 'white'}
                age={ins.coachAge}
                portraitSeed={ins.coachPortraitSeed ?? 1}
                primaryColor={userTeam?.primaryColor}
                secondaryColor={userTeam?.secondaryColor}
                accentColor={pal.accentColor}
                teamMonogram={pal.monogram}
                isCoach
                staffRole={ins.role}
                size="sm"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className="px-1.5 py-0.5 rounded border text-[9px] font-mono font-extrabold uppercase tracking-wider"
                    style={stakeholderBadgeStyle('COACH')}>
                    {rolePill}
                  </span>
                  <span
                    className="px-1.5 py-0.5 rounded border text-[9px] font-mono font-extrabold uppercase tracking-wider"
                    style={taskPriorityBadgeStyle(task.priority)}>
                    {task.priority}
                  </span>
                </div>
                <div
                  className="text-[10.5px] font-mono mt-0.5"
                  style={{color: THEME.inkMuted}}>
                  {ins.coachName} · Day {ins.day} ·{' '}
                  {formatDateReadable(ins.dateStr)}
                </div>
              </div>
            </div>

            {onDismissStaffInsight && (
              <button
                type="button"
                data-testid={`task-dismiss-${ins.id}`}
                onClick={() => onDismissStaffInsight(ins.id)}
                title="Mark done / dismiss suggestion"
                className="px-2 py-1 min-h-[30px] rounded-lg border text-[10px] font-bold hover:bg-[#1C2C3D] whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: THEME.cardBg,
                  borderColor: THEME.borderHairline,
                  color: THEME.inkSecondary,
                }}>
                ✓ Done
              </button>
            )}
          </div>

          <div className="space-y-1">
            <h4 className="text-sm font-extrabold leading-snug text-[#F3F7FB]">
              {task.title}
            </h4>
            <p
              className="text-xs leading-snug"
              style={{color: THEME.inkSecondary}}>
              {task.detail}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-1.5 pt-0.5">
            {task.playerRef && onOpenPlayerCard && (
              <button
                type="button"
                data-testid={`task-view-player-${ins.id}`}
                onClick={() => {
                  onMarkStaffInsightRead?.(ins.id);
                  onOpenPlayerCard(task.playerRef!, season.userTeamId);
                }}
                className="px-3 py-1.5 min-h-[36px] rounded-xl border text-xs font-bold hover:bg-[#1C2C3D] whitespace-nowrap"
                style={{
                  backgroundColor: THEME.infoBg,
                  borderColor: THEME.infoBorder,
                  color: THEME.infoText,
                }}>
                View Player
              </button>
            )}
            {task.actionLabel && task.actionKind && (
              <button
                type="button"
                data-testid={`task-action-${task.id}`}
                onClick={() => handleTaskAction(task)}
                className="px-3 py-1.5 min-h-[36px] rounded-xl font-extrabold text-xs whitespace-nowrap transition-opacity hover:opacity-95"
                style={
                  isUrgent
                    ? {backgroundColor: '#DC2626', color: '#FFFFFF'}
                    : {backgroundColor: '#EDF4FC', color: '#0A1118'}
                }>
                {task.actionLabel}
              </button>
            )}
          </div>
        </article>
      );
    }

    return (
      <article
        key={task.id}
        data-testid={`task-card-${task.id}`}
        className="rounded-xl border p-3 space-y-2"
        style={{
          backgroundColor: THEME.surfaceRecessed,
          borderColor: isUrgent
            ? THEME.crimsonBorder
            : isComplete
              ? THEME.emeraldBorder
              : THEME.borderHairline,
        }}>
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className="px-2 py-0.5 rounded border text-[9.5px] font-mono font-extrabold uppercase tracking-wider"
              style={stakeholderBadgeStyle(task.stakeholder)}>
              {task.stakeholder}
            </span>
            <span
              className="px-1.5 py-0.5 rounded border text-[9px] font-mono font-extrabold uppercase tracking-wider"
              style={taskPriorityBadgeStyle(task.priority)}>
              {task.priority}
            </span>
          </div>
          <span
            className="text-[10.5px] font-mono font-bold tabular-nums"
            style={{
              color: isUrgent
                ? THEME.crimson
                : isComplete
                  ? THEME.emerald
                  : THEME.inkSecondary,
            }}>
            {task.statusText}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="min-w-0 flex-1 space-y-1">
            <h4 className="text-sm font-extrabold leading-snug text-[#F3F7FB]">
              {task.title}
            </h4>
            <p
              className="text-xs leading-snug"
              style={{color: THEME.inkSecondary}}>
              {task.detail}
            </p>
            {typeof task.progressPct === 'number' && (
              <div className="pt-1 max-w-xs">
                <div
                  className="h-1.5 w-full rounded-full overflow-hidden"
                  style={{backgroundColor: THEME.cardBg}}>
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.max(4, Math.min(100, task.progressPct))}%`,
                      backgroundColor: isComplete
                        ? THEME.emerald
                        : task.stakeholder === 'OWNER'
                          ? THEME.gold
                          : pal.accentColor,
                    }}
                  />
                </div>
              </div>
            )}
          </div>

          {task.actionLabel && task.actionKind && (
            <button
              type="button"
              data-testid={`task-action-${task.id}`}
              onClick={() => handleTaskAction(task)}
              className="px-3 py-2 min-h-[38px] rounded-xl font-extrabold text-xs whitespace-nowrap shrink-0 transition-opacity hover:opacity-95"
              style={
                isUrgent
                  ? {backgroundColor: '#DC2626', color: '#FFFFFF'}
                  : {backgroundColor: '#EDF4FC', color: '#0A1118'}
              }>
              {task.actionLabel}
            </button>
          )}
        </div>
      </article>
    );
  };

  // ==========================================================================
  // FULL-SCREEN (100vw x 100vh) UNIFIED INBOX LIST & DETAIL VIEW (MODE === 'INBOX')
  // ==========================================================================
  if (activeMode === 'INBOX') {
    const renderInboxDetailBody = (item: UnifiedInboxItem) => {
      const badge = INBOX_CATEGORY_BADGES[item.category];
      const payload = item.payload;

      if (payload.type === 'EXPIRING_CONTRACTS') {
        const notice = payload.notice;
        const rows = notice.expiringPlayers.map((ep) => {
          const livePlayer =
            userTeam?.roster.find((p) => p.id === ep.id) ??
            userTeam?.minorRoster?.find((p) => p.id === ep.id) ??
            null;
          const isStillExpiring = livePlayer
            ? (livePlayer.contract?.yearsRemaining ?? 0) <= 0
            : false;
          const isExtended = Boolean(
            livePlayer && (livePlayer.contract?.yearsRemaining ?? 0) >= 1,
          );
          return {ep, livePlayer, isStillExpiring, isExtended};
        });
        const remainingCount = rows.filter((r) => r.isStillExpiring).length;

        return (
          <article
            data-testid="inbox-detail-expiring-contracts"
            className="rounded-2xl border-2 overflow-hidden shadow-lg"
            style={{
              backgroundColor: THEME.cardBg,
              borderColor: 'rgba(251, 191, 36, 0.56)',
            }}>
            {/* Urgent Amber Header */}
            <div
              className="px-4 py-3.5 border-b flex flex-wrap items-center justify-between gap-3"
              style={{
                backgroundColor: 'rgba(245, 158, 11, 0.14)',
                borderColor: 'rgba(251, 191, 36, 0.38)',
              }}>
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded border text-[9.5px] font-mono font-extrabold uppercase tracking-wider bg-amber-500/20 text-amber-300 border-amber-400/50">
                    HIGH PRIORITY · OFF-SEASON WEEK 1
                  </span>
                  <span className="text-[11px] font-mono text-amber-200/80">
                    {remainingCount} of {rows.length} still pending extension
                  </span>
                </div>
                <h3
                  className="text-lg sm:text-xl font-extrabold uppercase tracking-tight leading-tight text-[#F3F7FB]"
                  style={{fontFamily: THEME.fontDisplay}}>
                  {notice.headline}
                </h3>
              </div>

              {onDismissExpiringContracts && (
                <button
                  type="button"
                  data-testid={`inbox-detail-dismiss-expiring-${notice.id}`}
                  onClick={() => {
                    onDismissExpiringContracts(notice.id);
                    setSelectedInboxItemId(null);
                  }}
                  className="px-3 py-1.5 min-h-[34px] rounded-xl border text-xs font-bold hover:bg-[#1C2C3D] shrink-0"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: THEME.borderHairline,
                    color: THEME.inkSecondary,
                  }}>
                  Dismiss
                </button>
              )}
            </div>

            <div className="p-4 sm:p-5 space-y-4">
              <p className="text-xs sm:text-sm leading-relaxed text-[#DCE7F3]">
                The following players on{' '}
                <strong className="text-[#F3F7FB]">
                  {userTeam?.city} {userTeam?.mascot}
                </strong>{' '}
                (Pros &amp; Minors) have{' '}
                <strong className="text-amber-300">0 years remaining</strong>{' '}
                and will automatically enter open Free Agency at the end of{' '}
                <strong className="text-amber-300">Week 8 (Day 56)</strong>{' '}
                unless extended. Tap any player to inspect their card or
                negotiate an extension directly.
              </p>

              {/* Prominent Primary Quick-Action Button */}
              {onOpenRoster && (
                <button
                  type="button"
                  data-testid="inbox-expiring-open-roster-btn"
                  onClick={() => {
                    gameAudio.playConfirmSelect();
                    onClose();
                    onOpenRoster('BATTERS');
                  }}
                  className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] rounded-xl font-extrabold text-xs sm:text-sm uppercase tracking-wider transition-opacity hover:opacity-95 shadow-md"
                  style={{backgroundColor: THEME.gold, color: '#0A1118'}}>
                  Open Roster &amp; Negotiate Extensions →
                </button>
              )}

              {/* Structured Expiring Players Table / List */}
              <div
                className="rounded-xl border overflow-hidden divide-y divide-[#223142]"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderHairline,
                }}>
                {rows.map(({ep, livePlayer, isStillExpiring, isExtended}) => (
                  <div
                    key={ep.id}
                    data-testid={`inbox-expiring-player-row-${ep.id}`}
                    className={`px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 transition-colors ${
                      isStillExpiring
                        ? 'bg-amber-500/[0.08] hover:bg-amber-500/[0.14]'
                        : 'hover:bg-[#182636]'
                    }`}>
                    <button
                      type="button"
                      disabled={!livePlayer || !onOpenPlayerCard}
                      onClick={() => {
                        if (livePlayer && onOpenPlayerCard) {
                          onOpenPlayerCard(livePlayer, season.userTeamId);
                        }
                      }}
                      className="flex-1 min-w-0 text-left flex flex-wrap items-center gap-x-2 gap-y-1 cursor-pointer disabled:cursor-default group">
                      <span className="font-extrabold text-xs sm:text-sm text-[#F3F7FB] group-hover:underline truncate">
                        {ep.name}
                      </span>
                      <span
                        className="px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold"
                        style={{
                          backgroundColor: THEME.cardBg,
                          borderColor: THEME.borderHairline,
                          color: THEME.inkPrimary,
                        }}>
                        {ep.pos}
                      </span>
                      <span
                        className="px-1.5 py-0.5 rounded border text-[9.5px] font-mono font-extrabold uppercase"
                        style={
                          ep.level === 'PRO'
                            ? {
                                backgroundColor: THEME.infoBg,
                                borderColor: THEME.infoBorder,
                                color: THEME.infoText,
                              }
                            : {
                                backgroundColor: 'rgba(99, 102, 241, 0.16)',
                                borderColor: 'rgba(129, 140, 248, 0.42)',
                                color: '#A5B4FC',
                              }
                        }>
                        {ep.level}
                      </span>
                      <span
                        className="text-[11px] font-mono tabular-nums"
                        style={{color: THEME.inkSecondary}}>
                        Age {ep.age} · OVR{' '}
                        <strong className="text-[#F3F7FB]">{ep.ovr}</strong> ·
                        Prev{' '}
                        <strong className="text-amber-300">
                          {formatCreditsM(ep.salary)}
                        </strong>
                      </span>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isExtended ? (
                        <span
                          className="px-2 py-0.5 rounded border text-[10px] font-mono font-extrabold uppercase"
                          style={{
                            backgroundColor: THEME.emeraldSoft,
                            borderColor: THEME.emeraldBorder,
                            color: THEME.emerald,
                          }}>
                          EXTENDED ✓ ({livePlayer?.contract.yearsRemaining}y)
                        </span>
                      ) : isStillExpiring ? (
                        <>
                          <span className="px-1.5 py-0.5 rounded border text-[9.5px] font-mono font-extrabold uppercase bg-amber-500/20 text-amber-300 border-amber-400/40">
                            EXPIRING
                          </span>
                          {livePlayer && onNegotiatePlayer && (
                            <button
                              type="button"
                              data-testid={`inbox-expiring-negotiate-${ep.id}`}
                              onClick={() => {
                                gameAudio.playCrispClick();
                                onNegotiatePlayer(ep.id, false);
                              }}
                              className="px-2.5 py-1 min-h-[32px] rounded-lg font-extrabold text-[11px] transition-opacity hover:opacity-95"
                              style={{
                                backgroundColor: THEME.gold,
                                color: '#0A1118',
                              }}>
                              Negotiate
                            </button>
                          )}
                        </>
                      ) : (
                        <span
                          className="px-2 py-0.5 rounded border text-[10px] font-mono font-bold uppercase"
                          style={{
                            backgroundColor: THEME.cardBg,
                            borderColor: THEME.borderHairline,
                            color: THEME.inkMuted,
                          }}>
                          DEPARTED
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </article>
        );
      }

      if (payload.type === 'TRADE_OFFER') {
        const offer = payload.offer;
        return (
          <div data-testid="inbox-detail-trade-offer" className="space-y-3">
            <IncomingTradeOfferCard
              season={season}
              offer={offer}
              onAccept={onAcceptOffer}
              onCounter={onCounterOffer}
              onDecline={onDeclineOffer}
              onOpenPlayerCard={onOpenPlayerCard}
              onCompareOffer={onCompareOffer}
              showInlineCompare
            />
          </div>
        );
      }

      if (payload.type === 'INJURY_RETURN') {
        const notice = payload.notice;
        const resolved = resolveWirePlayerById(
          season,
          notice.playerId,
          season.userTeamId,
        );
        const livePlayer = resolved?.player ?? null;
        const liveLevel: 'PLB' | 'MILB' =
          livePlayer?.level === 'MILB'
            ? 'MILB'
            : livePlayer?.level === 'PLB'
              ? 'PLB'
              : notice.level;
        const isPitcherNotice = livePlayer
          ? livePlayer.role === 'SP' ||
            livePlayer.role === 'RP' ||
            livePlayer.role === 'CL'
          : notice.isPitcher;
        const pitcherStam =
          livePlayer && isPitcherNotice ? getPitcherStamina(livePlayer) : null;
        const pitcherFresh =
          pitcherStam !== null ? getRelieverFreshnessStatus(pitcherStam) : null;
        const rosterActionLabel =
          liveLevel === 'MILB'
            ? 'Manage in Minors Roster →'
            : isPitcherNotice
              ? 'Assign to Pitching Staff →'
              : 'Assign to Lineup →';

        return (
          <article
            data-testid="inbox-detail-injury-return"
            className="rounded-2xl border overflow-hidden shadow-lg"
            style={{
              backgroundColor: THEME.cardBg,
              borderColor: THEME.emeraldBorder,
            }}>
            {/* Medical Clearance Header */}
            <div
              className="px-4 py-3.5 border-b flex flex-wrap items-center justify-between gap-3"
              style={{
                backgroundColor: THEME.headerBg,
                borderColor: THEME.borderHairline,
              }}>
              <div className="flex items-center gap-3 min-w-0">
                {livePlayer ? (
                  <PlayerPortrait
                    id={livePlayer.id}
                    name={livePlayer.name}
                    ethnicity={livePlayer.ethnicity}
                    age={livePlayer.age}
                    position={livePlayer.position}
                    jerseyNumber={livePlayer.jerseyNumber}
                    portraitSeed={livePlayer.portraitSeed}
                    primaryColor={userTeam?.primaryColor}
                    secondaryColor={userTeam?.secondaryColor}
                    accentColor={pal.accentColor}
                    teamMonogram={pal.monogram}
                    size="md"
                    showJerseyBadge
                  />
                ) : (
                  <HexClubCrest team={userTeam} size={40} />
                )}
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3
                      className="text-lg sm:text-xl font-extrabold uppercase tracking-tight leading-tight text-[#F3F7FB] truncate"
                      style={{fontFamily: THEME.fontDisplay}}>
                      {notice.headline}
                    </h3>
                  </div>
                  <div
                    className="text-xs font-mono flex flex-wrap items-center gap-1.5"
                    style={{color: THEME.inkSecondary}}>
                    <span>
                      {notice.position}
                      {livePlayer ? ` · OVR ${livePlayer.overall} · Age ${livePlayer.age}` : ''}
                    </span>
                    <span>·</span>
                    <span style={{color: THEME.emerald}}>
                      {liveLevel === 'PLB' ? 'Pro Roster' : 'Minor League Roster'}
                    </span>
                    {pitcherFresh && pitcherStam !== null && (
                      <span
                        className="px-1.5 py-0.5 rounded border text-[10px] font-mono font-extrabold tabular-nums"
                        style={{
                          backgroundColor: pitcherFresh.bg,
                          borderColor: pitcherFresh.border,
                          color: pitcherFresh.color,
                        }}>
                        {pitcherStam}% {pitcherFresh.label}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <span
                  className="px-2.5 py-1 rounded-lg border text-[10.5px] font-mono font-extrabold uppercase tracking-wider"
                  style={{
                    backgroundColor: THEME.emeraldSoft,
                    borderColor: THEME.emeraldBorder,
                    color: THEME.emerald,
                  }}>
                  CLEARED TO PLAY
                </span>
                {onDismissInjuryReturn && (
                  <button
                    type="button"
                    data-testid={`inbox-detail-dismiss-injret-${notice.id}`}
                    onClick={() => {
                      onDismissInjuryReturn(notice.id);
                      setSelectedInboxItemId(null);
                    }}
                    className="px-2.5 py-1 min-h-[34px] rounded-xl border text-xs font-bold hover:bg-[#1C2C3D]"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderHairline,
                      color: THEME.inkSecondary,
                    }}>
                    Dismiss
                  </button>
                )}
              </div>
            </div>

            {/* Full Medical Clearance Summary + Quick Actions */}
            <div className="p-4 sm:p-5 space-y-4">
              <div
                className="rounded-xl border p-3.5 sm:p-4 space-y-2"
                style={{
                  backgroundColor: THEME.emeraldSoft,
                  borderColor: THEME.emeraldBorder,
                }}>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-mono">
                  <span
                    className="font-extrabold uppercase tracking-widest"
                    style={{color: THEME.emerald}}>
                    Medical Staff Clearance · Recovered from {notice.prevInjuryName}
                  </span>
                  <span style={{color: '#CFE4DA'}}>
                    Day {notice.dayIndex + 1} · {formatDateReadable(notice.dateStr)}
                  </span>
                </div>
                <p className="text-sm sm:text-[15px] font-medium leading-relaxed text-[#F3F7FB]">
                  {notice.body}
                </p>
              </div>

              <div
                className="pt-2 border-t flex flex-wrap items-center gap-2"
                style={{borderColor: THEME.borderHairline}}>
                {livePlayer && onOpenPlayerCard && (
                  <button
                    type="button"
                    data-testid="inbox-detail-injury-return-player-card"
                    onClick={() =>
                      onOpenPlayerCard(livePlayer, resolved?.teamId ?? season.userTeamId)
                    }
                    className="px-4 py-2 min-h-[42px] rounded-xl border text-xs font-extrabold hover:bg-[#1C2C3D] transition-colors"
                    style={{
                      backgroundColor: THEME.infoBg,
                      borderColor: THEME.infoBorder,
                      color: THEME.infoText,
                    }}>
                    View Player Card →
                  </button>
                )}
                {(liveLevel === 'MILB' ? onOpenMinors : onOpenRoster) && (
                  <button
                    type="button"
                    data-testid="inbox-detail-injury-return-manage-roster"
                    onClick={() => {
                      gameAudio.playConfirmSelect();
                      onClose();
                      if (liveLevel === 'MILB') {
                        onOpenMinors?.();
                      } else {
                        onOpenRoster?.(isPitcherNotice ? 'PITCHERS' : 'BATTERS');
                      }
                    }}
                    className="px-4 py-2 min-h-[42px] rounded-xl font-extrabold text-xs uppercase tracking-wider transition-opacity hover:opacity-95"
                    style={{backgroundColor: THEME.emerald, color: '#0A1118'}}>
                    {rosterActionLabel}
                  </button>
                )}
              </div>
            </div>
          </article>
        );
      }

      if (payload.type === 'POWER_RANKINGS') {
        return (
          <div data-testid="inbox-detail-power-rankings" className="space-y-3">
            <PowerRankingsFullView
              season={season}
              editions={powerRankingsHistory}
              initialEditionId={payload.edition.id}
              onInspectTeam={
                onInspectRoster
                  ? (tid) => {
                      onClose();
                      onInspectRoster(tid);
                    }
                  : undefined
              }
            />
          </div>
        );
      }

      if (payload.type === 'DEV_REPORT') {
        return (
          <div data-testid="inbox-detail-dev-report" className="space-y-3">
            <WeeklyDevReportCard
              season={season}
              report={payload.report}
              onToggleRead={onToggleWeeklyDevReportRead}
              onDismiss={
                onDismissWeeklyDevReport
                  ? (reportId) => {
                      onDismissWeeklyDevReport(reportId);
                      setSelectedInboxItemId(null);
                    }
                  : undefined
              }
              onOpenPlayerCard={onOpenPlayerCard}
            />
          </div>
        );
      }

      if (payload.type === 'COACHING_MEMO') {
        const ins = payload.insight;
        const resolvedPlayer = ins.playerId
          ? userTeam?.roster.find((p) => p.id === ins.playerId) ??
            userTeam?.minorRoster?.find((p) => p.id === ins.playerId) ??
            null
          : null;
        const rolePill = formatStaffInsightRolePill(ins);
        return (
          <article
            data-testid="inbox-detail-coaching-memo"
            className="rounded-2xl border overflow-hidden shadow-lg"
            style={{
              backgroundColor: THEME.cardBg,
              borderColor: badge.border,
            }}>
            {/* Coach Identity Header */}
            <div
              className="px-4 py-3.5 border-b flex flex-wrap items-center justify-between gap-3"
              style={{
                backgroundColor: THEME.headerBg,
                borderColor: THEME.borderHairline,
              }}>
              <div className="flex items-center gap-3 min-w-0">
                <PlayerPortrait
                  id={ins.coachId}
                  name={ins.coachName}
                  ethnicity={ins.coachEthnicity ?? 'white'}
                  age={ins.coachAge}
                  portraitSeed={ins.coachPortraitSeed ?? 1}
                  primaryColor={userTeam?.primaryColor}
                  secondaryColor={userTeam?.secondaryColor}
                  accentColor={pal.accentColor}
                  teamMonogram={pal.monogram}
                  isCoach
                  staffRole={ins.role}
                  size="md"
                />
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-base font-extrabold text-[#F3F7FB] truncate">
                      {ins.coachName}
                    </span>
                    <span
                      className="px-2 py-0.5 rounded border text-[10px] font-mono font-extrabold uppercase tracking-wider"
                      style={{
                        backgroundColor: badge.bg,
                        borderColor: badge.border,
                        color: badge.color,
                      }}>
                      {rolePill}
                    </span>
                  </div>
                  <div
                    className="text-[11px] font-mono tabular-nums"
                    style={{color: THEME.inkMuted}}>
                    {item.timestampLabel} · {formatDateReadable(ins.dateStr)}
                  </div>
                </div>
              </div>

              {onDismissStaffInsight && (
                <button
                  type="button"
                  data-testid={`inbox-detail-dismiss-memo-${ins.id}`}
                  onClick={() => {
                    onDismissStaffInsight(ins.id);
                    setSelectedInboxItemId(null);
                  }}
                  className="px-3 py-1.5 min-h-[36px] rounded-xl border text-xs font-bold hover:bg-[#1C2C3D] shrink-0"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: THEME.borderHairline,
                    color: THEME.inkSecondary,
                  }}>
                  Dismiss Memo
                </button>
              )}
            </div>

            {/* Full Memo Body */}
            <div className="p-4 sm:p-5 space-y-4">
              <div className="space-y-2">
                <h3
                  className="text-lg sm:text-xl font-extrabold uppercase tracking-tight leading-snug text-[#F3F7FB]"
                  style={{fontFamily: THEME.fontDisplay}}>
                  {ins.headline}
                </h3>
                <p
                  className="text-sm sm:text-[15px] leading-relaxed"
                  style={{color: '#DCE7F3'}}>
                  {ins.body}
                </p>
              </div>

              {(resolvedPlayer || ins.actionTarget) && (
                <div
                  className="pt-3 border-t flex flex-wrap items-center gap-2"
                  style={{borderColor: THEME.borderHairline}}>
                  {resolvedPlayer && onOpenPlayerCard && (
                    <button
                      type="button"
                      data-testid={`inbox-detail-memo-player-${ins.id}`}
                      onClick={() =>
                        onOpenPlayerCard(resolvedPlayer, season.userTeamId)
                      }
                      className="px-3.5 py-2 min-h-[42px] rounded-xl border text-xs font-extrabold hover:bg-[#1C2C3D] transition-colors"
                      style={{
                        backgroundColor: THEME.infoBg,
                        borderColor: THEME.infoBorder,
                        color: THEME.infoText,
                      }}>
                      Inspect {resolvedPlayer.name} →
                    </button>
                  )}
                  {ins.actionTarget && (
                    <button
                      type="button"
                      data-testid={`inbox-detail-memo-action-${ins.id}`}
                      onClick={() =>
                        handleNavigateStaffInsightTarget(
                          ins.actionTarget,
                          ins.id,
                        )
                      }
                      className="px-4 py-2 min-h-[42px] rounded-xl font-extrabold text-xs uppercase tracking-wider transition-opacity hover:opacity-95"
                      style={{backgroundColor: '#EDF4FC', color: '#0A1118'}}>
                      {getActionLabelForTarget(ins.actionTarget)}
                    </button>
                  )}
                </div>
              )}
            </div>
          </article>
        );
      }

      if (payload.type === 'OWNER_MANDATE') {
        const mandateText = season.pulse?.ownerMandate || DEFAULT_OWNER_MANDATE;
        const ownerPct = Math.round(season.pulse?.ownerApproval ?? 35);
        const fanPct = Math.round(season.pulse?.fanApproval ?? 25);
        const moralePct = Math.round(season.pulse?.teamMorale ?? 44);
        const gmPerception = Math.round(season.gmProfile?.perception ?? 8);
        const gmTier = getPerceptionTier(gmPerception);
        const gmTierSpec = getPerceptionTierSpec(gmPerception);
        const payroll = userTeam ? getTeamPayroll(userTeam) : 0;
        const budget = userTeam?.finances?.salaryBudget ?? 145;
        const cash = userTeam?.finances?.cashReserve ?? 0;

        const meterRows = [
          {
            label: 'Owner Patience',
            value: ownerPct,
            color:
              ownerPct >= 65
                ? THEME.emerald
                : ownerPct >= 40
                  ? THEME.gold
                  : THEME.crimson,
          },
          {
            label: 'Fan Confidence',
            value: fanPct,
            color:
              fanPct >= 65
                ? THEME.emerald
                : fanPct >= 40
                  ? THEME.infoText
                  : THEME.crimson,
          },
          {
            label: 'Clubhouse Morale',
            value: moralePct,
            color:
              moralePct >= 65
                ? THEME.emerald
                : moralePct >= 45
                  ? THEME.gold
                  : THEME.crimson,
          },
        ];

        return (
          <article
            data-testid="inbox-detail-owner-mandate"
            className="rounded-2xl border overflow-hidden shadow-lg"
            style={{
              backgroundColor: THEME.cardBg,
              borderColor: THEME.emeraldBorder,
            }}>
            {/* Ownership Banner */}
            <div
              className="p-4 sm:p-5 border-b flex flex-wrap items-center justify-between gap-3"
              style={{
                background: `linear-gradient(135deg, ${pal.heroFrom} 0%, ${pal.heroTo} 100%)`,
                borderColor: `${pal.accentColor}44`,
              }}>
              <div className="flex items-center gap-3 min-w-0">
                <HexClubCrest team={userTeam} size={42} />
                <div className="min-w-0">
                  <div className="text-[10px] font-mono font-extrabold uppercase tracking-widest text-emerald-300">
                    Ownership Group · {season.year} Season Directive
                  </div>
                  <h3
                    className="text-xl sm:text-2xl font-extrabold uppercase tracking-tight leading-tight text-white truncate"
                    style={{fontFamily: THEME.fontDisplay}}>
                    {userTeam
                      ? `${userTeam.city} ${userTeam.mascot}`
                      : 'Franchise'}{' '}
                    Owner Mandate
                  </h3>
                </div>
              </div>
              {userTeam && (
                <div
                  className="px-3 py-1.5 rounded-xl border font-mono text-xs font-extrabold tabular-nums text-white"
                  style={{
                    backgroundColor: 'rgba(10, 17, 24, 0.55)',
                    borderColor: 'rgba(255,255,255,0.18)',
                  }}>
                  {userTeam.wins}–{userTeam.losses} · {userTeam.league}{' '}
                  {userTeam.division}
                </div>
              )}
            </div>

            <div className="p-4 sm:p-5 space-y-4">
              {/* Quoted Mandate */}
              <div
                className="rounded-xl border p-3.5 sm:p-4 space-y-1.5"
                style={{
                  backgroundColor: THEME.emeraldSoft,
                  borderColor: THEME.emeraldBorder,
                }}>
                <div
                  className="text-[10px] font-mono font-extrabold uppercase tracking-widest"
                  style={{color: THEME.emerald}}>
                  Active Franchise Mandate
                </div>
                <p className="text-base sm:text-lg font-extrabold leading-snug text-[#F3F7FB]">
                  &ldquo;{mandateText}&rdquo;
                </p>
                {season.gmProfile?.contract?.expectation && (
                  <p
                    className="text-xs leading-snug"
                    style={{color: '#CFE4DA'}}>
                    GM Contract Expectation:{' '}
                    {season.gmProfile.contract.expectation} (
                    {season.gmProfile.contract.yearsRemaining}y remaining ·{' '}
                    {formatCreditsM(
                      season.gmProfile.contract.salary / 1_000_000,
                    )}
                    /yr)
                  </p>
                )}
              </div>

              {/* Patience & Franchise Pulse Progress Indicators */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {meterRows.map((m) => (
                  <div
                    key={m.label}
                    className="rounded-xl border p-3 space-y-2"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderHairline,
                    }}>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className="font-mono text-[10.5px] font-bold uppercase"
                        style={{color: THEME.inkSecondary}}>
                        {m.label}
                      </span>
                      <span
                        className="font-mono font-extrabold tabular-nums text-sm"
                        style={{color: m.color}}>
                        {m.value}%
                      </span>
                    </div>
                    <div
                      className="h-2 w-full rounded-full overflow-hidden"
                      style={{backgroundColor: THEME.cardBg}}>
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${Math.max(4, Math.min(100, m.value))}%`,
                          backgroundColor: m.color,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Front Office Standing Snapshot */}
              <div
                className="rounded-xl border p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono tabular-nums"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderHairline,
                }}>
                <div>
                  <div
                    className="text-[10px] uppercase"
                    style={{color: THEME.inkMuted}}>
                    GM League Perception
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <span className="text-sm font-extrabold text-[#F3F7FB]">
                      {gmPerception}/100
                    </span>
                    <span
                      className="px-1.5 py-0.5 rounded border text-[9.5px] font-extrabold uppercase"
                      style={{
                        backgroundColor: gmTierSpec.bg,
                        borderColor: gmTierSpec.border,
                        color: gmTierSpec.color,
                      }}>
                      {gmTier}
                    </span>
                  </div>
                </div>

                <div>
                  <div
                    className="text-[10px] uppercase"
                    style={{color: THEME.inkMuted}}>
                    Payroll vs. Budget
                  </div>
                  <div className="mt-1 text-sm font-extrabold text-[#F3F7FB]">
                    {payroll.toFixed(1)}M / {budget}M CR
                  </div>
                </div>

                <div>
                  <div
                    className="text-[10px] uppercase"
                    style={{color: THEME.inkMuted}}>
                    Operating Cash Reserve
                  </div>
                  <div
                    className="mt-1 text-sm font-extrabold"
                    style={{
                      color: cash >= 10 ? THEME.emerald : THEME.gold,
                    }}>
                    {formatCreditsM(cash)}
                  </div>
                </div>
              </div>

              {/* Contextual Quick-Action CTAs */}
              <div
                className="pt-2 border-t flex flex-wrap items-center gap-2"
                style={{borderColor: THEME.borderHairline}}>
                {onOpenGMProfile && (
                  <button
                    type="button"
                    data-testid="inbox-detail-open-gm-profile"
                    onClick={() => {
                      onClose();
                      onOpenGMProfile();
                    }}
                    className="px-4 py-2 min-h-[42px] rounded-xl font-extrabold text-xs uppercase tracking-wider transition-opacity hover:opacity-95"
                    style={{backgroundColor: THEME.emerald, color: '#0A1118'}}>
                    Open GM Profile →
                  </button>
                )}
                {onOpenBallpark && (
                  <button
                    type="button"
                    data-testid="inbox-detail-open-ballpark"
                    onClick={() => {
                      onClose();
                      onOpenBallpark();
                    }}
                    className="px-3.5 py-2 min-h-[42px] rounded-xl border text-xs font-bold hover:bg-[#1C2C3D]"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderStrong,
                      color: THEME.inkPrimary,
                    }}>
                    Manage Ball Park →
                  </button>
                )}
              </div>
            </div>
          </article>
        );
      }

      if (payload.type === 'ROSTER_LEGALITY') {
        const leg = payload.legality;
        return (
          <article
            data-testid="inbox-detail-roster-legality"
            className="rounded-2xl border overflow-hidden shadow-lg"
            style={{
              backgroundColor: THEME.cardBg,
              borderColor: THEME.crimsonBorder,
            }}>
            <div
              className="px-4 py-3.5 border-b flex items-center justify-between gap-2"
              style={{
                backgroundColor: THEME.crimsonSoft,
                borderColor: THEME.crimsonBorder,
              }}>
              <h3
                className="text-lg sm:text-xl font-extrabold uppercase tracking-tight"
                style={{fontFamily: THEME.fontDisplay, color: THEME.crimson}}>
                Pro Roster Below PLB Minimum
              </h3>
              <span
                className="px-2 py-0.5 rounded border text-[10px] font-mono font-extrabold uppercase"
                style={{
                  backgroundColor: THEME.cardBg,
                  borderColor: THEME.crimsonBorder,
                  color: THEME.crimson,
                }}>
                ACTION REQUIRED
              </span>
            </div>
            <div className="p-4 sm:p-5 space-y-4">
              <p className="text-sm leading-relaxed text-[#F3F7FB]">
                {leg.blockingMessage}. PLB clubs carry an uncapped maximum Pro
                roster, but must maintain at least{' '}
                <strong>{MIN_PRO_HITTERS} Hitters</strong> and{' '}
                <strong>{MIN_PRO_PITCHERS} Pitchers</strong> before simulating
                or playing live games.
              </p>

              <div className="grid grid-cols-2 gap-3 font-mono tabular-nums">
                <div
                  className="rounded-xl border p-3"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: leg.isUnderHitters
                      ? THEME.crimsonBorder
                      : THEME.emeraldBorder,
                  }}>
                  <div
                    className="text-[10px] uppercase"
                    style={{color: THEME.inkMuted}}>
                    Pro Hitters
                  </div>
                  <div
                    className="text-xl font-extrabold mt-0.5"
                    style={{
                      color: leg.isUnderHitters ? THEME.crimson : THEME.emerald,
                    }}>
                    {leg.hitters} / {MIN_PRO_HITTERS} min
                  </div>
                </div>
                <div
                  className="rounded-xl border p-3"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: leg.isUnderPitchers
                      ? THEME.crimsonBorder
                      : THEME.emeraldBorder,
                  }}>
                  <div
                    className="text-[10px] uppercase"
                    style={{color: THEME.inkMuted}}>
                    Pro Pitchers
                  </div>
                  <div
                    className="text-xl font-extrabold mt-0.5"
                    style={{
                      color: leg.isUnderPitchers
                        ? THEME.crimson
                        : THEME.emerald,
                    }}>
                    {leg.pitchers} / {MIN_PRO_PITCHERS} min
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {onOpenMinors && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenMinors();
                    }}
                    className="px-4 py-2 min-h-[42px] rounded-xl font-extrabold text-xs uppercase tracking-wider"
                    style={{backgroundColor: THEME.crimson, color: '#0A1118'}}>
                    Call Up from Minors →
                  </button>
                )}
                {onOpenContracts && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenContracts();
                    }}
                    className="px-3.5 py-2 min-h-[42px] rounded-xl border text-xs font-bold hover:bg-[#1C2C3D]"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderStrong,
                      color: THEME.inkPrimary,
                    }}>
                    Sign Free Agents →
                  </button>
                )}
              </div>
            </div>
          </article>
        );
      }

      if (payload.type === 'INJURY_LOCKOUT') {
        const lock = payload.lockout;
        return (
          <article
            data-testid="inbox-detail-injury-lockout"
            className="rounded-2xl border overflow-hidden shadow-lg"
            style={{
              backgroundColor: THEME.cardBg,
              borderColor: THEME.crimsonBorder,
            }}>
            <div
              className="px-4 py-3.5 border-b flex items-center justify-between gap-2"
              style={{
                backgroundColor: THEME.crimsonSoft,
                borderColor: THEME.crimsonBorder,
              }}>
              <h3
                className="text-lg sm:text-xl font-extrabold uppercase tracking-tight"
                style={{fontFamily: THEME.fontDisplay, color: THEME.crimson}}>
                Lineup Injury Lockout
              </h3>
              <span
                className="px-2 py-0.5 rounded border text-[10px] font-mono font-extrabold uppercase"
                style={{
                  backgroundColor: THEME.cardBg,
                  borderColor: THEME.crimsonBorder,
                  color: THEME.crimson,
                }}>
                PLAY &amp; SIM PAUSED
              </span>
            </div>
            <div className="p-4 sm:p-5 space-y-4">
              <p className="text-sm leading-relaxed text-[#F3F7FB]">
                One or more active starters or your next scheduled Starting
                Pitcher is currently on the Injured List. Swap in healthy
                replacements on the Roster screen before playing or simulating.
              </p>

              <div className="space-y-2">
                {lock.injuredStarters.map((s) => (
                  <button
                    key={s.player.id}
                    type="button"
                    onClick={() =>
                      onOpenPlayerCard?.(s.player, season.userTeamId)
                    }
                    className="w-full text-left rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 hover:bg-[#1A2838] transition-colors"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.crimsonBorder,
                    }}>
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="px-1.5 py-0.5 rounded font-mono text-[10px] font-extrabold"
                        style={{
                          backgroundColor: THEME.crimsonSoft,
                          color: THEME.crimson,
                        }}>
                        #{s.slot} · {s.player.position}
                      </span>
                      <span className="font-extrabold text-sm text-[#F3F7FB] truncate">
                        {s.player.name}
                      </span>
                    </div>
                    <span
                      className="text-xs font-mono font-bold tabular-nums"
                      style={{color: THEME.crimson}}>
                      {s.injuryType} · {s.daysRemaining}d left ›
                    </span>
                  </button>
                ))}

                {lock.injuredStartingPitcher && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenPlayerCard?.(
                        lock.injuredStartingPitcher!.player,
                        season.userTeamId,
                      )
                    }
                    className="w-full text-left rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 hover:bg-[#1A2838] transition-colors"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.crimsonBorder,
                    }}>
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="px-1.5 py-0.5 rounded font-mono text-[10px] font-extrabold"
                        style={{
                          backgroundColor: THEME.crimsonSoft,
                          color: THEME.crimson,
                        }}>
                        SP{lock.injuredStartingPitcher.rotationSlot}
                      </span>
                      <span className="font-extrabold text-sm text-[#F3F7FB] truncate">
                        {lock.injuredStartingPitcher.player.name}
                      </span>
                    </div>
                    <span
                      className="text-xs font-mono font-bold tabular-nums"
                      style={{color: THEME.crimson}}>
                      {lock.injuredStartingPitcher.injuryType} ·{' '}
                      {lock.injuredStartingPitcher.daysRemaining}d left ›
                    </span>
                  </button>
                )}
              </div>

              {onOpenRoster && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenRoster();
                    }}
                    className="px-4 py-2 min-h-[42px] rounded-xl font-extrabold text-xs uppercase tracking-wider"
                    style={{backgroundColor: THEME.crimson, color: '#0A1118'}}>
                    Open Roster to Replace →
                  </button>
                </div>
              )}
            </div>
          </article>
        );
      }

      // PLAYER_IL detail view
      const injuredPlayer = payload.player;
      const inj = injuredPlayer.injury;
      const elapsedDays = inj
        ? Math.max(0, inj.totalDays - inj.daysRemaining)
        : 0;
      const recoveryPct =
        inj && inj.totalDays > 0
          ? Math.min(100, Math.round((elapsedDays / inj.totalDays) * 100))
          : 0;

      return (
        <article
          data-testid="inbox-detail-player-il"
          className="rounded-2xl border overflow-hidden shadow-lg"
          style={{
            backgroundColor: THEME.cardBg,
            borderColor: THEME.crimsonBorder,
          }}>
          <div
            className="px-4 py-3.5 border-b flex flex-wrap items-center justify-between gap-3"
            style={{
              backgroundColor: THEME.headerBg,
              borderColor: THEME.borderHairline,
            }}>
            <div className="flex items-center gap-3 min-w-0">
              <PlayerPortrait
                id={injuredPlayer.id}
                name={injuredPlayer.name}
                ethnicity={injuredPlayer.ethnicity}
                age={injuredPlayer.age}
                position={injuredPlayer.position}
                jerseyNumber={injuredPlayer.jerseyNumber}
                portraitSeed={injuredPlayer.portraitSeed}
                primaryColor={userTeam?.primaryColor}
                secondaryColor={userTeam?.secondaryColor}
                accentColor={pal.accentColor}
                teamMonogram={pal.monogram}
                size="md"
                showJerseyBadge
              />
              <div className="min-w-0">
                <h3
                  className="text-lg sm:text-xl font-extrabold uppercase tracking-tight leading-tight text-[#F3F7FB] truncate"
                  style={{fontFamily: THEME.fontDisplay}}>
                  {injuredPlayer.name}
                </h3>
                <div
                  className="text-xs font-mono"
                  style={{color: THEME.inkSecondary}}>
                  {injuredPlayer.position} · OVR {injuredPlayer.overall} · Age{' '}
                  {injuredPlayer.age}
                </div>
              </div>
            </div>
            {inj && (
              <span
                className="px-2.5 py-1 rounded-lg border text-xs font-mono font-extrabold tabular-nums"
                style={{
                  backgroundColor: THEME.crimsonSoft,
                  borderColor: THEME.crimsonBorder,
                  color: THEME.crimson,
                }}>
                IL · {inj.daysRemaining}d Remaining
              </span>
            )}
          </div>

          <div className="p-4 sm:p-5 space-y-4">
            {inj && (
              <div
                className="rounded-xl border p-3.5 space-y-2.5"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderHairline,
                }}>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-extrabold text-[#F3F7FB]">
                    Diagnosis: {inj.type}
                  </span>
                  <span
                    className="font-mono tabular-nums"
                    style={{color: THEME.inkSecondary}}>
                    Injured {formatDateReadable(inj.injuredOnDate)} ·{' '}
                    {inj.daysRemaining} of {inj.totalDays} days left
                  </span>
                </div>
                <div
                  className="h-2 w-full rounded-full overflow-hidden"
                  style={{backgroundColor: THEME.cardBg}}>
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.max(6, recoveryPct)}%`,
                      backgroundColor: THEME.crimson,
                    }}
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {onOpenPlayerCard && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenPlayerCard(injuredPlayer, season.userTeamId)
                  }
                  className="px-3.5 py-2 min-h-[42px] rounded-xl border text-xs font-extrabold hover:bg-[#1C2C3D]"
                  style={{
                    backgroundColor: THEME.infoBg,
                    borderColor: THEME.infoBorder,
                    color: THEME.infoText,
                  }}>
                  View Player Card →
                </button>
              )}
              {onOpenRoster && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenRoster();
                  }}
                  className="px-4 py-2 min-h-[42px] rounded-xl font-extrabold text-xs uppercase tracking-wider"
                  style={{backgroundColor: '#EDF4FC', color: '#0A1118'}}>
                  Open Roster →
                </button>
              )}
            </div>
          </div>
        </article>
      );
    };

    const detailBadge = selectedInboxItem
      ? INBOX_CATEGORY_BADGES[selectedInboxItem.category]
      : null;

    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={
          selectedInboxItem
            ? `Inbox Detail: ${selectedInboxItem.headline}`
            : 'PLB Front Office Inbox'
        }
        data-testid="league-wire-modal"
        data-wire-mode="inbox"
        data-inbox-view={selectedInboxItem ? 'detail' : 'list'}
        data-playground-modal="true"
        className="fixed inset-0 z-50 w-screen h-[100dvh] flex flex-col overflow-hidden"
        style={{
          backgroundColor: THEME.paperBg,
          color: THEME.inkPrimary,
        }}>
        {/* FULL-BLEED STICKY HEADER (LIST OR DETAIL) */}
        <header
          className="w-full border-b shrink-0"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
            paddingTop: 'env(safe-area-inset-top, 0px)',
          }}>
          {selectedInboxItem && detailBadge ? (
            <div
              data-testid="inbox-detail-header"
              className="w-full max-w-4xl mx-auto px-3 sm:px-5 py-2.5 [@media(max-height:450px)]:py-1.5 flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  data-testid="inbox-detail-back-btn"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setSelectedInboxItemId(null);
                  }}
                  className="px-3 py-1.5 min-h-[40px] rounded-xl border text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 hover:bg-[#1C2C3D] active:scale-[0.98] transition-all shrink-0"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: THEME.borderStrong,
                    color: THEME.inkPrimary,
                  }}>
                  <ArrowLeft size={16} className="shrink-0" />
                  <span>Back</span>
                </button>

                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span
                    className="px-2 py-0.5 rounded border text-[9.5px] sm:text-[10px] font-mono font-extrabold uppercase tracking-wider whitespace-nowrap shrink-0"
                    style={{
                      backgroundColor: detailBadge.bg,
                      borderColor: detailBadge.border,
                      color: detailBadge.color,
                    }}>
                    {detailBadge.label}
                  </span>
                  <span
                    className="text-[10.5px] sm:text-xs font-mono font-semibold tabular-nums truncate"
                    style={{color: THEME.inkSecondary}}>
                    {selectedInboxItem.timestampLabel}
                  </span>
                </div>
              </div>

              <button
                type="button"
                data-testid="inbox-detail-close-x"
                onClick={() => {
                  gameAudio.playCrispClick();
                  onClose();
                }}
                aria-label="Close Inbox"
                className="min-w-[40px] min-h-[40px] rounded-xl border flex items-center justify-center hover:bg-[#1C2C3D] shrink-0"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderHairline,
                  color: THEME.inkPrimary,
                }}>
                <X size={18} />
              </button>
            </div>
          ) : (
            <div
              data-testid="inbox-list-header"
              className="w-full max-w-4xl mx-auto px-3 sm:px-5 py-2.5 [@media(max-height:450px)]:py-1.5 flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <HexClubCrest team={userTeam} size={34} />
                <div className="min-w-0">
                  <div
                    className="text-[10px] font-mono font-bold uppercase tracking-widest truncate"
                    style={{color: pal.accentColor}}>
                    PLB Front Office Alerts
                  </div>
                  <div className="flex items-center gap-2 min-w-0">
                    <h2
                      className="text-xl sm:text-2xl font-extrabold uppercase tracking-tight leading-none truncate"
                      style={{fontFamily: THEME.fontDisplay}}>
                      Inbox
                    </h2>
                    {counts.inboxUnreadCount > 0 && (
                      <span
                        data-testid="league-wire-unread-pill"
                        className="px-2 py-0.5 rounded-full text-[10px] font-mono font-extrabold tabular-nums shrink-0"
                        style={{
                          backgroundColor:
                            counts.pendingOffersCount > 0
                              ? THEME.gold
                              : THEME.emerald,
                          color: '#0A1118',
                        }}>
                        {counts.inboxUnreadCount} UNREAD
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <button
                type="button"
                data-testid="inbox-header-close-x"
                onClick={() => {
                  gameAudio.playCrispClick();
                  onClose();
                }}
                aria-label="Close Inbox"
                className="min-w-[40px] min-h-[40px] rounded-xl border flex items-center justify-center hover:bg-[#1C2C3D] shrink-0"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderHairline,
                  color: THEME.inkPrimary,
                }}>
                <X size={18} />
              </button>
            </div>
          )}
        </header>

        {/* FULL-SCREEN SCROLLABLE BODY (LIST OR DETAIL) */}
        <div
          ref={inboxScrollRef}
          className="flex-1 min-h-0 overflow-y-auto touch-auto">
          {selectedInboxItem ? (
            <div
              data-testid="inbox-detail-panel"
              className="w-full max-w-4xl mx-auto px-3 sm:px-5 py-3.5 sm:py-5 space-y-4">
              {renderInboxDetailBody(selectedInboxItem)}
            </div>
          ) : (
            <div
              data-testid="league-wire-inbox-panel"
              className="w-full max-w-4xl mx-auto px-3 sm:px-5 py-3 sm:py-4 space-y-2">
              {unifiedInboxItems.length === 0 ? (
                <div
                  className="rounded-2xl border p-8 text-center space-y-2 text-xs sm:text-sm"
                  style={{
                    backgroundColor: THEME.cardBg,
                    borderColor: THEME.borderHairline,
                    color: THEME.inkSecondary,
                  }}>
                  <Shield
                    size={26}
                    color={pal.accentColor}
                    className="mx-auto"
                  />
                  <p className="font-extrabold text-[#F3F7FB]">
                    Inbox Clear — No Front Office Alerts Yet
                  </p>
                  <p className="max-w-md mx-auto">
                    Trade offers, coaching memos, weekly player development
                    reports, #1–#30 Power Rankings, and roster alerts will arrive
                    here chronologically.
                  </p>
                </div>
              ) : (
                <div
                  data-testid="inbox-unified-list"
                  className="space-y-2"
                  role="list"
                  aria-label="Inbox Notifications">
                  {unifiedInboxItems.map((item) => {
                    const badge = INBOX_CATEGORY_BADGES[item.category];
                    const isUnread = !item.read;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="listitem"
                        data-testid={`inbox-row-${item.id}`}
                        data-inbox-category={item.category.toLowerCase()}
                        data-inbox-unread={isUnread ? 'true' : 'false'}
                        onClick={() => handleOpenInboxItem(item)}
                        className="group w-full text-left rounded-xl border px-3.5 py-3 min-h-[76px] flex items-center justify-between gap-3 transition-colors hover:bg-[#172534] active:scale-[0.995] cursor-pointer"
                        style={{
                          backgroundColor: isUnread ? '#13202E' : '#0E1721',
                          borderColor: isUnread
                            ? `${badge.accent}55`
                            : THEME.borderHairline,
                          boxShadow: isUnread
                            ? `inset 3px 0 0 ${badge.accent}`
                            : undefined,
                        }}>
                        <div className="min-w-0 flex-1 space-y-1">
                          {/* Row 1: Unread Dot + Color-Coded Category Badge + Optional Status + Timestamp */}
                          <div className="flex items-center justify-between gap-2 min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                              {isUnread && (
                                <span
                                  data-testid={`inbox-unread-dot-${item.id}`}
                                  aria-label="Unread notification"
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{
                                    backgroundColor: badge.accent,
                                    boxShadow: `0 0 8px ${badge.accent}`,
                                  }}
                                />
                              )}
                              <span
                                className="px-1.5 py-0.5 rounded border text-[9.5px] font-mono font-extrabold uppercase tracking-wider whitespace-nowrap shrink-0"
                                style={{
                                  backgroundColor: badge.bg,
                                  borderColor: badge.border,
                                  color: badge.color,
                                }}>
                                {badge.label}
                              </span>
                              {item.statusTag && (
                                <span
                                  className="px-1.5 py-0.5 rounded border text-[9px] font-mono font-extrabold uppercase tracking-wider whitespace-nowrap shrink-0"
                                  style={{
                                    backgroundColor: item.statusTag.bg,
                                    borderColor: item.statusTag.border,
                                    color: item.statusTag.color,
                                  }}>
                                  {item.statusTag.label}
                                </span>
                              )}
                            </div>

                            <span
                              className="text-[10.5px] font-mono font-semibold tabular-nums whitespace-nowrap shrink-0"
                              style={{
                                color: isUnread
                                  ? THEME.inkSecondary
                                  : THEME.inkMuted,
                              }}>
                              {item.timestampLabel}
                            </span>
                          </div>

                          {/* Row 2: Crisp Headline */}
                          <div
                            className={`text-xs sm:text-sm leading-snug truncate ${
                              isUnread
                                ? 'font-extrabold text-[#F3F7FB]'
                                : 'font-semibold text-[#C2D0DF]'
                            }`}>
                            {item.headline}
                          </div>

                          {/* Row 3: 1-2 Line Text Preview */}
                          <p
                            className="text-[11.5px] sm:text-xs leading-snug line-clamp-2"
                            style={{color: THEME.inkSecondary}}>
                            {item.preview}
                          </p>
                        </div>

                        {/* Subtle Right Chevron Indicating Tap-to-Open */}
                        <span
                          aria-hidden="true"
                          className="text-lg sm:text-xl leading-none font-mono shrink-0 opacity-55 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all"
                          style={{
                            color: isUnread ? badge.color : THEME.inkMuted,
                          }}>
                          ›
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* FULL-BLEED STICKY FOOTER (NO FINANCES BUTTON — CLEAN MARK ALL READ & CLOSE) */}
        <footer
          className="w-full border-t shrink-0"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
            paddingBottom: 'env(safe-area-inset-bottom, 0px)',
          }}>
          <div className="w-full max-w-4xl mx-auto px-3 sm:px-5 py-2.5 [@media(max-height:450px)]:py-1.5 flex items-center justify-between gap-2">
            {selectedInboxItem ? (
              <button
                type="button"
                data-testid="inbox-detail-footer-back-btn"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setSelectedInboxItemId(null);
                }}
                className="px-3.5 py-2 min-h-[40px] rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 hover:bg-[#1C2C3D]"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderStrong,
                  color: THEME.inkPrimary,
                }}>
                <ArrowLeft size={14} className="shrink-0" />
                <span>Back to Inbox</span>
              </button>
            ) : (
              <button
                type="button"
                data-testid="league-wire-mark-all-read"
                disabled={counts.inboxUnreadCount === 0}
                onClick={() => onMarkAllRead('INBOX')}
                className="px-3.5 py-2 min-h-[40px] rounded-xl border text-xs font-bold hover:bg-[#1C2C3D] transition-colors disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor:
                    counts.inboxUnreadCount > 0
                      ? THEME.borderStrong
                      : THEME.borderHairline,
                  color:
                    counts.inboxUnreadCount > 0
                      ? THEME.inkPrimary
                      : THEME.inkMuted,
                }}>
                Mark All Read
              </button>
            )}

            <button
              type="button"
              data-testid="inbox-close-btn"
              onClick={() => {
                gameAudio.playCrispClick();
                onClose();
              }}
              className="px-5 py-2 min-h-[40px] rounded-xl font-extrabold text-xs uppercase tracking-wider transition-opacity hover:opacity-95 ml-auto"
              style={{backgroundColor: '#EDF4FC', color: '#0A1118'}}>
              Close
            </button>
          </div>
        </footer>
      </div>
    );
  }

  const modalHeaderMeta =
    activeMode === 'TASKS'
      ? {
          ariaLabel: 'PLB Front Office Tasks',
          closeAriaLabel: 'Close Tasks',
          eyebrow: 'Club Objectives & Action Items',
          title: 'Tasks',
          pillCount: taskSummary.activeCount,
          pillText: `${taskSummary.activeCount} ACTIVE`,
          pillBg:
            taskSummary.urgentCount > 0 ? '#DC2626' : THEME.gold,
          pillColor: taskSummary.urgentCount > 0 ? '#FFFFFF' : '#0A1118',
          showMarkAllRead: false,
        }
      : {
          ariaLabel: 'PLB League Wire & Weekly Digest — News',
          closeAriaLabel: 'Close League News',
          eyebrow: 'PLB League Wire & Weekly Digest',
          title: 'League News',
          pillCount: counts.newsUnreadCount,
          pillText: `${counts.newsUnreadCount} NEW`,
          pillBg: THEME.emerald,
          pillColor: '#0A1118',
          showMarkAllRead: true,
        };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={modalHeaderMeta.ariaLabel}
      data-testid="league-wire-modal"
      data-wire-mode={activeMode.toLowerCase()}
      data-playground-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-[2px]"
      onClick={onClose}>
      <div
        className="w-[calc(100vw-1rem)] max-w-4xl max-h-[calc(100dvh-16px)] flex flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderStrong,
          color: THEME.inkPrimary,
        }}
        onClick={(e) => e.stopPropagation()}>
        {/* Sticky Focused Mode Header (Zero Redundant Cross-Tabs) */}
        <div
          className="px-3.5 sm:px-4 py-2.5 [@media(max-height:450px)]:py-1.5 border-b flex items-center justify-between gap-2 shrink-0"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <div className="flex items-center gap-2.5 min-w-0">
            <HexClubCrest team={userTeam} size={32} />
            <div className="min-w-0">
              <div
                className="text-[10px] font-mono font-bold uppercase tracking-widest"
                style={{color: pal.accentColor}}>
                {modalHeaderMeta.eyebrow}
              </div>
              <div className="flex items-center gap-2">
                <h2
                  className="text-lg sm:text-xl font-extrabold uppercase tracking-tight leading-none truncate"
                  style={{fontFamily: THEME.fontDisplay}}>
                  {modalHeaderMeta.title}
                </h2>
                {modalHeaderMeta.pillCount > 0 && (
                  <span
                    data-testid="league-wire-unread-pill"
                    className="px-1.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold shrink-0"
                    style={{
                      backgroundColor: modalHeaderMeta.pillBg,
                      color: modalHeaderMeta.pillColor,
                    }}>
                    {modalHeaderMeta.pillText}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {modalHeaderMeta.showMarkAllRead && (
              <button
                type="button"
                data-testid="league-wire-mark-all-read"
                onClick={() => onMarkAllRead('NEWS')}
                className="px-2.5 py-1.5 min-h-[36px] rounded-xl border text-[11px] font-bold hover:bg-[#1C2C3D] whitespace-nowrap"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderHairline,
                  color: THEME.inkSecondary,
                }}>
                Mark All Read
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={modalHeaderMeta.closeAriaLabel}
              className="min-w-[38px] min-h-[38px] rounded-xl border flex items-center justify-center hover:bg-[#1C2C3D]"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: THEME.inkPrimary,
              }}>
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Scrollable Content Body */}
        <div className="flex-1 min-h-0 overflow-y-auto touch-auto p-3 sm:p-4 space-y-3">

          {/* ==============================================================
              MODE 2: TASKS (Owner, Player, Team, Coach & Fan Objectives)
              ============================================================== */}
          {activeMode === 'TASKS' && (
            <div data-testid="league-wire-tasks-panel" className="space-y-3">
              {/* Compact Owner Mandate & Club Pulse Header Strip */}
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
                    Active Owner Mandate
                  </div>
                  <div className="font-bold leading-snug mt-0.5 text-[#F3F7FB]">
                    &ldquo;{season.pulse?.ownerMandate || DEFAULT_OWNER_MANDATE}
                    &rdquo;
                  </div>
                </div>
                <div
                  className="font-mono text-[11px] font-bold shrink-0 flex flex-wrap items-center gap-2 tabular-nums"
                  style={{color: THEME.inkSecondary}}>
                  <span>
                    Owner {Math.round(season.pulse?.ownerApproval ?? 35)}%
                  </span>
                  <span>·</span>
                  <span>
                    Morale {Math.round(season.pulse?.teamMorale ?? 44)}%
                  </span>
                  <span>·</span>
                  <span>
                    Fans {Math.round(season.pulse?.fanApproval ?? 25)}%
                  </span>
                </div>
              </div>

              {/* Stakeholder Sub-Filter Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto overscroll-x-contain touch-auto max-w-full pb-0.5">
                {(
                  [
                    {
                      id: 'ALL' as TasksStakeholderFilter,
                      label: 'All',
                      count: taskSummary.activeCount,
                    },
                    {
                      id: 'OWNER' as TasksStakeholderFilter,
                      label: 'Owner',
                      count: taskSummary.countsByStakeholder.OWNER,
                    },
                    {
                      id: 'PLAYER' as TasksStakeholderFilter,
                      label: 'Player',
                      count: taskSummary.countsByStakeholder.PLAYER,
                    },
                    {
                      id: 'TEAM' as TasksStakeholderFilter,
                      label: 'Team',
                      count: taskSummary.countsByStakeholder.TEAM,
                    },
                    {
                      id: 'COACH' as TasksStakeholderFilter,
                      label: 'Coach',
                      count: taskSummary.countsByStakeholder.COACH,
                    },
                    {
                      id: 'FAN' as TasksStakeholderFilter,
                      label: 'Fan',
                      count: taskSummary.countsByStakeholder.FAN,
                    },
                  ] as const
                ).map((st) => {
                  const active = taskStakeholderFilter === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      data-testid={`tasks-filter-${st.id.toLowerCase()}`}
                      onClick={() => setTaskStakeholderFilter(st.id)}
                      className="px-2.5 py-1 min-h-[32px] rounded-lg border text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
                      style={{
                        backgroundColor: active
                          ? THEME.surfaceElevated
                          : THEME.surfaceRecessed,
                        borderColor: active
                          ? pal.accentColor
                          : THEME.borderHairline,
                        color: active ? THEME.inkPrimary : THEME.inkSecondary,
                      }}>
                      <span>{st.label}</span>
                      {st.count > 0 && (
                        <span
                          className="px-1 py-0.5 rounded text-[9.5px] font-mono tabular-nums"
                          style={{
                            backgroundColor: THEME.cardBg,
                            color: active ? pal.accentColor : THEME.inkMuted,
                          }}>
                          {st.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Prioritized Tasks List */}
              {filteredTasks.length === 0 ? (
                <div
                  className="rounded-xl border p-6 text-center space-y-1.5 text-xs"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: THEME.borderHairline,
                    color: THEME.inkSecondary,
                  }}>
                  <Shield size={22} color={THEME.emerald} className="mx-auto" />
                  <p className="font-bold text-[#F3F7FB]">
                    No Active Tasks in This Category
                  </p>
                  <p>
                    Your front office is caught up here — check back as roster
                    injuries, staff evaluations, and season milestones unfold.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredTasks.map(renderTaskCard)}
                </div>
              )}
            </div>
          )}

          {/* ==============================================================
              MODE 3: NEWS (League News Wire + Insider Player Interviews)
              ============================================================== */}
          {activeMode === 'NEWS' && (
            <div data-testid="league-wire-news-panel" className="space-y-3">
              {/* Compact News Sub-Filter Pills (Wire & Interviews strictly free of parenthetical counts) */}
              <div className="flex items-center gap-1.5 overflow-x-auto overscroll-x-contain touch-auto max-w-full">
                {(
                  [
                    {id: 'ALL' as NewsSubFilter, label: 'All News'},
                    {id: 'MY_TEAM' as NewsSubFilter, label: 'My Team'},
                    {
                      id: 'TRADES_AWARDS' as NewsSubFilter,
                      label: 'Trades & Awards',
                    },
                    {id: 'WIRE' as NewsSubFilter, label: 'Wire'},
                    {id: 'INTERVIEWS' as NewsSubFilter, label: 'Interviews'},
                  ] as const
                ).map((sub) => {
                  const active = newsSubFilter === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      data-testid={`news-subfilter-${sub.id.toLowerCase()}`}
                      onClick={() => setNewsSubFilter(sub.id)}
                      className="px-2.5 py-1 min-h-[32px] rounded-lg border text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors"
                      style={{
                        backgroundColor: active
                          ? THEME.surfaceElevated
                          : THEME.surfaceRecessed,
                        borderColor: active
                          ? pal.accentColor
                          : THEME.borderHairline,
                        color: active ? THEME.inkPrimary : THEME.inkSecondary,
                      }}>
                      {sub.label}
                    </button>
                  );
                })}
              </div>

              {newsSubFilter === 'MY_TEAM' ? (
                <div
                  data-testid="news-my-team-panel"
                  className="space-y-2.5">
                  {myTeamNewsEntries.length === 0 ? (
                    <div
                      className="rounded-xl border p-6 text-center space-y-1.5 text-xs"
                      style={{
                        backgroundColor: THEME.surfaceRecessed,
                        borderColor: THEME.borderHairline,
                        color: THEME.inkSecondary,
                      }}>
                      <Trophy
                        size={22}
                        color={THEME.gold}
                        className="mx-auto"
                      />
                      <p className="font-bold text-[#F3F7FB]">
                        No {userTeam?.code ?? 'Club'} Headlines Yet
                      </p>
                      <p>
                        Weekly &amp; Monthly PLB Awards won by your players,
                        user-club signings, trades, standout moments, and
                        Insider Player Interviews appear here.
                      </p>
                    </div>
                  ) : (
                    myTeamNewsEntries.map((entry) =>
                      entry.kind === 'WIRE'
                        ? renderWireNewsCard(entry.item)
                        : renderInterviewCard(entry.interview),
                    )
                  )}
                </div>
              ) : newsSubFilter === 'TRADES_AWARDS' ? (
                <div
                  data-testid="news-trades-awards-panel"
                  className="space-y-2.5">
                  {tradesAndAwardsWireItems.length === 0 ? (
                    <div
                      className="rounded-xl border p-6 text-center space-y-1.5 text-xs"
                      style={{
                        backgroundColor: THEME.surfaceRecessed,
                        borderColor: THEME.borderHairline,
                        color: THEME.inkSecondary,
                      }}>
                      <Trophy
                        size={22}
                        color={THEME.gold}
                        className="mx-auto"
                      />
                      <p className="font-bold text-[#F3F7FB]">
                        No PLB Trades or Awards Yet
                      </p>
                      <p>
                        Simulate through Day 7 for the first Weekly East &amp;
                        West Awards, end of April for Monthly Awards, plus
                        Blockbuster Trades, All-Star rosters, and MVP honors.
                      </p>
                    </div>
                  ) : (
                    tradesAndAwardsWireItems.map(renderWireNewsCard)
                  )}
                </div>
              ) : newsSubFilter === 'INTERVIEWS' ? (
                <div className="space-y-3">
                  {interviews.length === 0 ? (
                    <div
                      className="rounded-xl border p-6 text-center space-y-1.5 text-xs"
                      style={{
                        backgroundColor: THEME.surfaceRecessed,
                        borderColor: THEME.borderHairline,
                        color: THEME.inkSecondary,
                      }}>
                      <Star
                        size={22}
                        color={THEME.emerald}
                        className="mx-auto"
                      />
                      <p className="font-bold text-[#F3F7FB]">
                        No Insider Player Interviews Logged Yet
                      </p>
                      <p>
                        Beat reporters periodically catch up with your players
                        during hot streaks, slumps, contract years, trade
                        rumors, and crowd sentiment shifts — players answer on
                        their own based on morale, team record, and personality.
                      </p>
                    </div>
                  ) : (
                    interviews.map(renderInterviewCard)
                  )}
                </div>
              ) : newsSubFilter === 'WIRE' ? (
                <div className="space-y-3">
                  {wireNewsOnly.length === 0 ? (
                    <div
                      className="rounded-xl border p-6 text-center space-y-1.5 text-xs"
                      style={{
                        backgroundColor: THEME.surfaceRecessed,
                        borderColor: THEME.borderHairline,
                        color: THEME.inkSecondary,
                      }}>
                      <Info
                        size={22}
                        color={THEME.infoText}
                        className="mx-auto"
                      />
                      <p className="font-bold text-[#F3F7FB]">
                        Quiet Around the PLB Wire So Far
                      </p>
                      <p>
                        Simulate games to see Blockbuster Pro Trades, standout
                        PLB game moments, career milestones, All-Star &amp;
                        Award headlines, and Trade Deadline news roll in.
                      </p>
                    </div>
                  ) : (
                    wireNewsOnly.map(renderWireNewsCard)
                  )}
                </div>
              ) : (
                /* ALL NEWS: Unread Interviews at Top + Merged Chronological Wire & Interviews + Club Activity */
                <div className="space-y-3">
                  {pendingInterviews.length > 0 && (
                    <div className="space-y-2">
                      <div
                        className="text-[10.5px] font-mono font-extrabold uppercase tracking-widest px-0.5 flex items-center gap-1.5"
                        style={{color: THEME.emerald}}>
                        <Star size={12} />
                        New Insider Player Interviews ({pendingInterviews.length})
                      </div>
                      {pendingInterviews.map(renderInterviewCard)}
                    </div>
                  )}

                  {mergedChronologicalNews.length > 0 && (
                    <div className="space-y-2.5">
                      {mergedChronologicalNews.slice(0, 24).map((entry) =>
                        entry.kind === 'WIRE'
                          ? renderWireNewsCard(entry.item)
                          : renderInterviewCard(entry.interview),
                      )}
                    </div>
                  )}

                  {pendingInterviews.length === 0 &&
                    mergedChronologicalNews.length === 0 && (
                      <div
                        className="rounded-xl border p-6 text-center space-y-1.5 text-xs"
                        style={{
                          backgroundColor: THEME.surfaceRecessed,
                          borderColor: THEME.borderHairline,
                          color: THEME.inkSecondary,
                        }}>
                        <Info
                          size={22}
                          color={THEME.infoText}
                          className="mx-auto"
                        />
                        <p className="font-bold text-[#F3F7FB]">
                          No League News or Player Interviews Yet
                        </p>
                        <p>
                          Simulate games to follow blockbuster pro trades,
                          standout PLB game moments, milestones, awards,
                          postseason headlines, and Insider Player Interviews.
                        </p>
                      </div>
                    )}

                  {pulseEvents.length > 0 && (
                    <div
                      className="rounded-xl border overflow-hidden"
                      style={{
                        backgroundColor: THEME.surfaceRecessed,
                        borderColor: THEME.borderHairline,
                      }}>
                      <div
                        className="px-3 py-2 border-b text-[10px] font-mono font-bold uppercase tracking-wider"
                        style={{
                          backgroundColor: THEME.headerBg,
                          borderColor: THEME.borderHairline,
                          color: THEME.inkSecondary,
                        }}>
                        Clubhouse Activity Feed ({pulseEvents.length})
                      </div>
                      <div className="divide-y divide-[#223142]">
                        {pulseEvents.slice(0, 10).map((ev) => (
                          <div
                            key={ev.id}
                            className="px-3 py-2 flex items-start justify-between gap-2 text-xs">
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
                              <p className="leading-snug text-[#F3F7FB]">
                                {ev.summary}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div
          className="px-3.5 sm:px-4 py-2.5 [@media(max-height:450px)]:py-1.5 border-t flex flex-wrap items-center justify-between gap-2 shrink-0"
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
              className="px-3 py-1.5 min-h-[38px] rounded-xl border text-xs font-bold hover:bg-[#1A2838]"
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
                className="px-3 py-1.5 min-h-[38px] rounded-xl border text-xs font-bold hover:bg-[#1A2838]"
                style={{
                  backgroundColor: THEME.emeraldSoft,
                  borderColor: THEME.emeraldBorder,
                  color: THEME.emerald,
                }}>
                MVP Panel →
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 min-h-[38px] rounded-xl font-bold text-xs ml-auto"
            style={{backgroundColor: '#EDF4FC', color: '#0A1118'}}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
