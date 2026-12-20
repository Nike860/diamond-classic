import {
  Activity,
  Clock,
  Info,
  Shield,
  Sparkles,
  Star,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import React, {useEffect, useMemo, useState} from 'react';
import {velocityToMph} from '../baseballEngine';
import type {
  CareerStats,
  Player,
  SeasonState,
  Team,
} from '../baseballTypes';
import {
  getContrastText,
  resolveTeamPalette,
  THEME,
  TRADE_DEADLINE_DAY,
} from '../constants';
import {getSafePlayerDefense} from '../defenseEngine';
import {getProspectScoutingView} from '../draftAndMinorsEngine';
import {
  computePlayerContractDemand,
  formatCreditsM,
  formatSalaryM,
  getPlayerAverageRemainingSalaryM,
  getPlayerContractYearsRemaining,
  getPlayerCurrentSeasonSalaryM,
  getPlayerFutureExtensionSummary,
  round1,
} from '../franchiseEngine';
import {getCombinedCareerStats} from '../historyAndRecordsEngine';
import {
  computeHitterWar,
  computeLeagueBaseline,
  computePitcherWar,
  LeagueBaseline,
} from '../mvpVoterEngine';
import {
  getScoutedPlayerView,
  hashString32,
  isPlayerInjured,
} from '../staffEngine';
import {
  getPlayerTradeLockLabel,
  isPlayerTradeLocked,
  isTradeWindowOpen,
} from '../tradeEngine';
import {
  getSafeFanSentiment,
  getSafePlayerMorale,
} from '../utils/fanSentiment';
import {gameAudio} from '../utils/helper';
import {
  careerStatsToBattingStats,
  computeHitterStats,
  formatRate,
  formatRC,
  formatSbPct,
  formatWAR,
} from '../utils/hitterStats';
import {getPlayerParkRunFactor} from '../utils/parkWar';
import {
  careerStatsToPitchingStats,
  computePitcherStats,
  formatBAA,
  formatERA,
  formatFIP,
  formatIP,
  formatPitcherWAR,
  formatRate2,
} from '../utils/pitcherStats';
import {FanSentimentIconBadge} from './FanSentimentBadge';
import {PlayerPortrait} from './PlayerPortrait';

// ============================================================================
// CATALOG, SEARCH & SENSIBLE COMPARABLE HELPERS
// ============================================================================

export type CompareSourceFilter =
  | 'MY_ROSTER'
  | 'ALL_PLB'
  | 'RIVALS'
  | 'FREE_AGENTS'
  | 'DRAFT_PROSPECTS';

export type ComparePositionFilter =
  | 'ALL'
  | 'C'
  | '1B'
  | '2B'
  | '3B'
  | 'SS'
  | 'LF'
  | 'CF'
  | 'RF'
  | 'DH'
  | 'SP'
  | 'RP';

export interface CompareCatalogEntry {
  player: Player;
  team: Team | null;
  source: Exclude<CompareSourceFilter, 'ALL_PLB'>;
}

const COMPARE_POSITIONS: readonly ComparePositionFilter[] = [
  'ALL',
  'C',
  '1B',
  '2B',
  '3B',
  'SS',
  'LF',
  'CF',
  'RF',
  'DH',
  'SP',
  'RP',
] as const;

export function isPitcherPositionOrRole(p: Player): boolean {
  return (
    p.role === 'SP' ||
    p.role === 'RP' ||
    p.role === 'CL' ||
    p.position === 'SP' ||
    p.position === 'RP' ||
    p.position === 'CL'
  );
}

export function buildCompareCatalog(season: SeasonState): CompareCatalogEntry[] {
  const entries: CompareCatalogEntry[] = [];
  const seen = new Set<string>();

  const pushUnique = (entry: CompareCatalogEntry) => {
    if (seen.has(entry.player.id)) return;
    seen.add(entry.player.id);
    entries.push(entry);
  };

  // 1. User's Roster (PLB first, then MiLB)
  const userTeam = season.teams[season.userTeamId];
  if (userTeam) {
    for (const p of userTeam.roster) {
      pushUnique({player: p, team: userTeam, source: 'MY_ROSTER'});
    }
    for (const mp of userTeam.minorRoster ?? []) {
      pushUnique({player: mp, team: userTeam, source: 'MY_ROSTER'});
    }
  }

  // 2. Rival PLB Clubs (PLB then MiLB)
  for (const tid of season.teamOrder) {
    if (tid === season.userTeamId) continue;
    const team = season.teams[tid];
    if (!team) continue;
    for (const p of team.roster) {
      pushUnique({player: p, team, source: 'RIVALS'});
    }
    for (const mp of team.minorRoster ?? []) {
      pushUnique({player: mp, team, source: 'RIVALS'});
    }
  }

  // 3. Free Agents
  for (const fa of season.freeAgents ?? []) {
    pushUnique({player: fa, team: null, source: 'FREE_AGENTS'});
  }

  // 4. Draft Prospects (when Day 40+ class is active)
  if (
    season.draft?.prospectsPopulated &&
    Array.isArray(season.draft.prospects) &&
    season.draft.prospects.length > 0
  ) {
    for (const pr of season.draft.prospects) {
      pushUnique({player: pr, team: null, source: 'DRAFT_PROSPECTS'});
    }
  }

  return entries;
}

function getUserOrgPlayers(season: SeasonState): {
  pro: Player[];
  minors: Player[];
  all: Player[];
} {
  const userTeam = season.teams[season.userTeamId];
  if (!userTeam) return {pro: [], minors: [], all: []};
  const seen = new Set<string>();
  const pro: Player[] = [];
  const minors: Player[] = [];
  for (const p of userTeam.roster) {
    if (!seen.has(p.id)) {
      seen.add(p.id);
      pro.push(p);
    }
  }
  for (const mp of userTeam.minorRoster ?? []) {
    if (!seen.has(mp.id)) {
      seen.add(mp.id);
      minors.push(mp);
    }
  }
  return {pro, minors, all: [...pro, ...minors]};
}

export function isPlayerOnUserOrg(season: SeasonState, player: Player): boolean {
  const userTeam = season.teams[season.userTeamId];
  if (!userTeam) return false;
  if (
    userTeam.roster.some((p) => p.id === player.id) ||
    (userTeam.minorRoster ?? []).some((p) => p.id === player.id)
  ) {
    return true;
  }
  return player.teamId === season.userTeamId;
}

export function pickDefaultUserPlayerA(season: SeasonState): Player | null {
  const {pro, minors} = getUserOrgPlayers(season);
  const sortByOvr = (list: Player[]) =>
    [...list].sort((a, b) => {
      if (b.overall !== a.overall) return b.overall - a.overall;
      const aStarter = a.lineupSlot !== null || a.rotationSlot !== null ? 1 : 0;
      const bStarter = b.lineupSlot !== null || b.rotationSlot !== null ? 1 : 0;
      if (bStarter !== aStarter) return bStarter - aStarter;
      return a.name.localeCompare(b.name);
    });
  if (pro.length > 0) return sortByOvr(pro)[0] ?? null;
  if (minors.length > 0) return sortByOvr(minors)[0] ?? null;
  return null;
}

/**
 * Picks a sensible default counterpart strictly from the user's own organization roster:
 * - Same-position player across Pros + Minors sorted by OVR (Pro preferred on tie)
 * - Fallback to next highest-OVR same-role (batter vs. pitcher) player (Pros then Minors)
 * - Fallback to any distinct player on the user's organization roster (Pros then Minors)
 */
export function pickSensibleComparablePlayerId(
  season: SeasonState,
  referencePlayer: Player,
): string | null {
  const {pro, minors, all} = getUserOrgPlayers(season);
  const refIsPitcher = isPitcherPositionOrRole(referencePlayer);

  const samePos = (cand: Player) => {
    if (referencePlayer.position === 'CL' || referencePlayer.position === 'RP') {
      return cand.position === 'CL' || cand.position === 'RP';
    }
    return cand.position === referencePlayer.position;
  };

  const proIdSet = new Set(pro.map((p) => p.id));
  const sortOrgByOvr = (list: Player[]) =>
    [...list].sort((a, b) => {
      if (b.overall !== a.overall) return b.overall - a.overall;
      const aIsPro = proIdSet.has(a.id) ? 1 : 0;
      const bIsPro = proIdSet.has(b.id) ? 1 : 0;
      if (bIsPro !== aIsPro) return bIsPro - aIsPro;
      return a.name.localeCompare(b.name);
    });

  const userCandidates = all.filter((p) => p.id !== referencePlayer.id);
  if (userCandidates.length > 0) {
    // 1. Same-position teammate/counterpart across Pros + Minors sorted by OVR
    const exactMatches = sortOrgByOvr(userCandidates.filter(samePos));
    if (exactMatches[0]) return exactMatches[0].id;

    // 2. Same-role (batter vs. pitcher) runner-up on user's org roster (Pros then Minors)
    const proSameRole = sortOrgByOvr(
      pro.filter(
        (p) =>
          p.id !== referencePlayer.id &&
          isPitcherPositionOrRole(p) === refIsPitcher,
      ),
    );
    if (proSameRole[0]) return proSameRole[0].id;

    const minorSameRole = sortOrgByOvr(
      minors.filter(
        (p) =>
          p.id !== referencePlayer.id &&
          isPitcherPositionOrRole(p) === refIsPitcher,
      ),
    );
    if (minorSameRole[0]) return minorSameRole[0].id;

    // 3. Any distinct player on user's org roster (Pros then Minors)
    const proAny = sortOrgByOvr(pro.filter((p) => p.id !== referencePlayer.id));
    if (proAny[0]) return proAny[0].id;

    const minorAny = sortOrgByOvr(
      minors.filter((p) => p.id !== referencePlayer.id),
    );
    if (minorAny[0]) return minorAny[0].id;
  }

  // Last-resort fallback only if user's organization has fewer than 2 players
  const catalog = buildCompareCatalog(season);
  return (
    catalog.find((e) => e.player.id !== referencePlayer.id)?.player.id ?? null
  );
}

/**
 * Resolves initial Player A & Player B IDs for all comparison launch cases:
 * - Case D (both explicit players provided): keeps playerA in A and playerB in B intact.
 * - Case B (single user-org player): keeps player in A, picks distinct user-org teammate for B.
 * - Case C (single external player — Rival/FA/Prospect): loads external player in B,
 *   defaults A to matching-position / same-role player on user's own roster.
 * - Case A (no explicit players): initializes A & B to two distinct players from user's own org.
 */
export function resolveInitialComparePair(
  season: SeasonState,
  seedPlayer?: Player | null,
  explicitPlayerB?: Player | null,
): {playerAId: string | null; playerBId: string | null} {
  if (seedPlayer && explicitPlayerB && seedPlayer.id !== explicitPlayerB.id) {
    return {
      playerAId: seedPlayer.id,
      playerBId: explicitPlayerB.id,
    };
  }

  if (seedPlayer) {
    if (isPlayerOnUserOrg(season, seedPlayer)) {
      return {
        playerAId: seedPlayer.id,
        playerBId: pickSensibleComparablePlayerId(season, seedPlayer),
      };
    }
    const userMatchId = pickSensibleComparablePlayerId(season, seedPlayer);
    if (userMatchId && userMatchId !== seedPlayer.id) {
      return {
        playerAId: userMatchId,
        playerBId: seedPlayer.id,
      };
    }
    return {
      playerAId: seedPlayer.id,
      playerBId: null,
    };
  }

  if (!seedPlayer && explicitPlayerB) {
    const userMatchId = pickSensibleComparablePlayerId(season, explicitPlayerB);
    if (userMatchId && userMatchId !== explicitPlayerB.id) {
      return {
        playerAId: userMatchId,
        playerBId: explicitPlayerB.id,
      };
    }
    return {
      playerAId: explicitPlayerB.id,
      playerBId: null,
    };
  }

  const defaultA = pickDefaultUserPlayerA(season);
  if (defaultA) {
    return {
      playerAId: defaultA.id,
      playerBId: pickSensibleComparablePlayerId(season, defaultA),
    };
  }

  const catalog = buildCompareCatalog(season);
  return {
    playerAId: catalog[0]?.player.id ?? null,
    playerBId: catalog[1]?.player.id ?? null,
  };
}

// ============================================================================
// SCOUTING, PERSONALITY, POTENTIAL STARS, ATTRIBUTES & CONTRACT SURPLUS
// ============================================================================

interface PersonalitySpec {
  label:
    | 'Clubhouse Leader'
    | 'Team-First'
    | 'Workhorse'
    | 'Clutch Gamer'
    | 'Sparkplug'
    | 'High-Ego'
    | 'Mercenary';
  color: string;
  bg: string;
  border: string;
}

function getPlayerPersonality(player: Player): PersonalitySpec {
  const h = hashString32(`pers_${player.id || player.name}`);
  const morale = getSafePlayerMorale(player);
  const sentiment = getSafeFanSentiment(player);
  const salary = player.contract?.salary ?? 1.0;

  if (player.badContractFlag || (salary >= 14 && sentiment < 42)) {
    return {
      label: 'Mercenary',
      color: '#F87171',
      bg: 'rgba(248, 113, 113, 0.14)',
      border: 'rgba(248, 113, 113, 0.38)',
    };
  }
  if (player.overall >= 80 && sentiment < 50 && h % 2 === 0) {
    return {
      label: 'High-Ego',
      color: '#FB923C',
      bg: 'rgba(251, 146, 60, 0.14)',
      border: 'rgba(251, 146, 60, 0.38)',
    };
  }
  if ((sentiment >= 80 && morale >= 65) || (player.age >= 30 && morale >= 74)) {
    return {
      label: 'Clubhouse Leader',
      color: '#34D399',
      bg: 'rgba(16, 185, 129, 0.15)',
      border: 'rgba(16, 185, 129, 0.38)',
    };
  }
  if (player.stamina >= 82 || (player.role === 'SP' && player.stamina >= 76)) {
    return {
      label: 'Workhorse',
      color: '#38BDF8',
      bg: 'rgba(56, 189, 248, 0.14)',
      border: 'rgba(56, 189, 248, 0.36)',
    };
  }
  if (player.isAllStar || (player.overall >= 79 && h % 3 !== 0)) {
    return {
      label: 'Clutch Gamer',
      color: '#F59E0B',
      bg: 'rgba(245, 158, 11, 0.15)',
      border: 'rgba(245, 158, 11, 0.40)',
    };
  }
  if (player.speed >= 72 || (player.age <= 24 && h % 2 === 0)) {
    return {
      label: 'Sparkplug',
      color: '#2DD4BF',
      bg: 'rgba(45, 212, 191, 0.14)',
      border: 'rgba(45, 212, 191, 0.36)',
    };
  }

  const fallbackPool: PersonalitySpec[] = [
    {
      label: 'Team-First',
      color: '#34D399',
      bg: 'rgba(16, 185, 129, 0.14)',
      border: 'rgba(16, 185, 129, 0.36)',
    },
    {
      label: 'Workhorse',
      color: '#38BDF8',
      bg: 'rgba(56, 189, 248, 0.14)',
      border: 'rgba(56, 189, 248, 0.36)',
    },
    {
      label: 'Clutch Gamer',
      color: '#F59E0B',
      bg: 'rgba(245, 158, 11, 0.15)',
      border: 'rgba(245, 158, 11, 0.38)',
    },
    {
      label: 'Sparkplug',
      color: '#2DD4BF',
      bg: 'rgba(45, 212, 191, 0.14)',
      border: 'rgba(45, 212, 191, 0.36)',
    },
    {
      label: 'High-Ego',
      color: '#FB923C',
      bg: 'rgba(251, 146, 60, 0.14)',
      border: 'rgba(251, 146, 60, 0.38)',
    },
  ];
  return fallbackPool[h % fallbackPool.length];
}

function getPotentialStars(potential: number): number {
  const clamped = Math.max(55, Math.min(99, potential));
  const raw = 1.0 + ((clamped - 55) / 42) * 4.0;
  return Math.max(1.0, Math.min(5.0, Math.round(raw * 2) / 2));
}

function PotentialStarsRow({
  stars,
  idPrefix,
}: {
  stars: number;
  idPrefix: string;
}) {
  return (
    <span
      className="inline-flex items-center gap-[1px]"
      aria-label={`${stars.toFixed(1)} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((idx) => {
        const isFull = stars >= idx;
        const isHalf = !isFull && stars >= idx - 0.5;
        const gradId = `${idPrefix}_star_${idx}`;
        return (
          <svg
            key={idx}
            width="11"
            height="11"
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="shrink-0">
            {isHalf && (
              <defs>
                <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="50%" stopColor={THEME.gold} />
                  <stop offset="50%" stopColor="rgba(148, 163, 184, 0.25)" />
                </linearGradient>
              </defs>
            )}
            <path
              d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"
              fill={
                isFull
                  ? THEME.gold
                  : isHalf
                    ? `url(#${gradId})`
                    : 'rgba(148, 163, 184, 0.22)'
              }
              stroke={isFull || isHalf ? THEME.gold : 'rgba(148, 163, 184, 0.45)'}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </svg>
        );
      })}
    </span>
  );
}

interface ContractValueAnalysis {
  annualSalaryM: number;
  salaryDisplay: string;
  yearsDisplay: string;
  fairValueM: number;
  surplusM: number;
  tierLabel:
    | 'Elite Bargain'
    | 'Great Value'
    | 'Fair Value'
    | 'Overpaid'
    | 'Albatross';
  tierColor: string;
  tierBg: string;
  tierBorder: string;
}

function clampVal(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function computeContractValueAnalysis(
  player: Player,
  season: SeasonState,
  seasonWar: number,
  displayOvr: number,
  displayPot: number,
): ContractValueAnalysis {
  const userTeam = season.teams[season.userTeamId];
  const isFa = player.level === 'FA' || player.teamId === 'FA';
  const isDraft = player.level === 'DRAFT' || player.teamId === 'DRAFT';
  const isMinor = player.level === 'MILB';
  const isPitcher = isPitcherPositionOrRole(player);

  const currentYearSalM = getPlayerCurrentSeasonSalaryM(player);
  const remainingYrs = Math.max(1, getPlayerContractYearsRemaining(player));
  const futureExt = getPlayerFutureExtensionSummary(player, season.year);
  let annualSalaryM = getPlayerAverageRemainingSalaryM(player);
  let salaryDisplay = futureExt
    ? `${formatCreditsM(currentYearSalM)} (+${futureExt.extensionYears}y @ ${formatCreditsM(futureExt.extensionSalaryM)})`
    : formatCreditsM(currentYearSalM);
  let yearsDisplay = `${remainingYrs} ${remainingYrs === 1 ? 'yr' : 'yrs'}`;

  if (isFa && userTeam) {
    const demand = computePlayerContractDemand(
      player,
      userTeam,
      season.pulse,
      true,
    );
    annualSalaryM = demand.askedSalary;
    salaryDisplay = `Ask: ${formatCreditsM(annualSalaryM)}`;
    yearsDisplay = `FA (${demand.askedYears}y ask)`;
  } else if (isDraft) {
    annualSalaryM = 0.8;
    salaryDisplay = 'Rookie Scale (800K CR)';
    yearsDisplay = 'Draft (4y)';
  } else if (isMinor) {
    yearsDisplay = `${remainingYrs}y (MiLB)`;
  }

  // Fair Market Value from OVR + Role + Age
  const ovrDelta = Math.max(0, displayOvr - 54);
  let baseM = 0.8 + Math.pow(ovrDelta / 10.2, 2.28) * 1.15;
  if (player.role === 'SP') baseM *= 1.15;
  else if (player.role === 'CL') baseM *= 0.92;
  else if (player.role === 'RP') baseM *= 0.68;
  else if (!isPitcher) baseM *= 1.04;

  // Age curve: younger players carry higher long-term surplus value
  if (player.age <= 24) baseM *= 1.12;
  else if (player.age <= 29) baseM *= 1.08;
  else if (player.age <= 32) baseM *= 0.94;
  else baseM *= 0.8;

  let fairValueM = clampVal(baseM, 0.8, 36.0);

  if (isDraft) {
    // Draft prospects: value incorporates ceiling upside vs rookie-scale 0.8M CR
    fairValueM = clampVal(
      0.8 +
        Math.max(0, displayPot - 64) * 0.16 +
        Math.max(0, displayOvr - 54) * 0.14,
      0.8,
      14.0,
    );
  } else {
    const club = player.teamId ? season.teams[player.teamId] : undefined;
    const teamGames = club ? club.wins + club.losses : 0;
    const hasLiveSample = !isPitcher
      ? (player.batting.pa || player.batting.ab + player.batting.bb) >= 30
      : player.pitching.outs >= 24;
    if (hasLiveSample && teamGames >= 10) {
      const projectedWar = seasonWar * (162 / Math.max(24, teamGames));
      const warMarketM = clampVal(0.8 + projectedWar * 3.8, 0.7, 36.0);
      const sampleWeight = clampVal(teamGames / 105, 0.12, 0.55);
      fairValueM = baseM * (1 - sampleWeight) + warMarketM * sampleWeight;
    }
  }

  fairValueM = round1(clampVal(fairValueM, 0.8, 36.0));
  const surplusM = round1(fairValueM - annualSalaryM);

  if (surplusM >= 6.0) {
    return {
      annualSalaryM,
      salaryDisplay,
      yearsDisplay,
      fairValueM,
      surplusM,
      tierLabel: 'Elite Bargain',
      tierColor: '#34D399',
      tierBg: 'rgba(16, 185, 129, 0.18)',
      tierBorder: 'rgba(245, 158, 11, 0.50)',
    };
  }
  if (surplusM >= 2.0) {
    return {
      annualSalaryM,
      salaryDisplay,
      yearsDisplay,
      fairValueM,
      surplusM,
      tierLabel: 'Great Value',
      tierColor: THEME.emerald,
      tierBg: THEME.emeraldSoft,
      tierBorder: THEME.emeraldBorder,
    };
  }
  if (surplusM >= -2.0) {
    return {
      annualSalaryM,
      salaryDisplay,
      yearsDisplay,
      fairValueM,
      surplusM,
      tierLabel: 'Fair Value',
      tierColor: THEME.infoText,
      tierBg: THEME.infoBg,
      tierBorder: THEME.infoBorder,
    };
  }
  if (surplusM >= -6.5) {
    return {
      annualSalaryM,
      salaryDisplay,
      yearsDisplay,
      fairValueM,
      surplusM,
      tierLabel: 'Overpaid',
      tierColor: THEME.gold,
      tierBg: THEME.goldSoft,
      tierBorder: THEME.goldBorder,
    };
  }
  return {
    annualSalaryM,
    salaryDisplay,
    yearsDisplay,
    fairValueM,
    surplusM,
    tierLabel: 'Albatross',
    tierColor: THEME.crimson,
    tierBg: THEME.crimsonSoft,
    tierBorder: THEME.crimsonBorder,
  };
}

interface ResolvedPlayerProfile {
  entry: CompareCatalogEntry;
  player: Player;
  team: Team | null;
  isPitcher: boolean;
  isDraft: boolean;
  isUnscoutedDraft: boolean;
  displayOvr: number;
  displayPot: number;
  ovrLabel: string;
  potStars: number;
  personality: PersonalitySpec;
  morale: number;
  fanSentiment: number;
  // Core Hitter Tools (20-99, null when unscouted draft prospect)
  contact: number | null;
  power: number | null;
  eye: number | null;
  speed: number | null;
  fielding: number | null;
  clutch: number | null;
  // Core Pitcher Tools (20-99, null when unscouted draft prospect)
  velocity: number | null;
  control: number | null;
  movement: number | null;
  stamina: number | null;
  holdRunners: number | null;
  // WAR & Contract
  seasonWar: number;
  careerWar: number;
  careerStats: CareerStats;
  contract: ContractValueAnalysis;
}

function computeCareerWarFromCombined(
  player: Player,
  c: CareerStats,
  base: LeagueBaseline,
): number {
  const isPitcher = isPitcherPositionOrRole(player);
  if (!isPitcher) {
    return computeHitterStats(careerStatsToBattingStats(c), {
      defenseRating: getSafePlayerDefense(player),
      position: player.position,
      lgWoba: base.lgWoba,
      isCareer: true,
    }).war;
  }
  return computePitcherStats(careerStatsToPitchingStats(c), {
    role: player.role,
    lgEra: base.lgEra,
    isCareer: true,
  }).war;
}

function buildResolvedProfile(
  entry: CompareCatalogEntry,
  season: SeasonState,
  baseline: LeagueBaseline,
): ResolvedPlayerProfile {
  const {player, team} = entry;
  const userHeadScout = season.teams[season.userTeamId]?.staff?.headScout;
  const isPitcher = isPitcherPositionOrRole(player);
  const isDraft = player.level === 'DRAFT' || player.teamId === 'DRAFT';
  const isUserOrg = Boolean(team && team.id === season.userTeamId);

  let displayOvr = player.overall;
  let displayPot = player.potential;
  let ovrLabel = String(player.overall);
  let isUnscoutedDraft = false;

  let con: number | null = player.contact;
  let pwr: number | null = player.power;
  let spd: number | null = player.speed;
  let fld: number | null = getSafePlayerDefense(player);
  let vel: number | null = player.velocity;
  let ctl: number | null =
    typeof player.control === 'number' && Number.isFinite(player.control)
      ? player.control
      : player.velocity;
  let mov: number | null = null;
  let stam: number | null = player.stamina;

  if (isDraft) {
    const pv = getProspectScoutingView(player, userHeadScout);
    displayOvr = pv.ovrMid;
    displayPot = pv.potMid;
    ovrLabel = pv.ovrDisplay;
    isUnscoutedDraft = !pv.isRevealed;
    con = pv.contact;
    pwr = pv.power;
    spd = pv.speed;
    fld = pv.defense;
    vel = pv.velocity;
    ctl = pv.control;
    mov = pv.movement;
    stam = pv.stamina;
  } else {
    const scope: 'OWN_PLB' | 'OWN_MILB' | 'EXTERNAL' =
      isUserOrg && player.level === 'PLB'
        ? 'OWN_PLB'
        : isUserOrg && player.level === 'MILB'
          ? 'OWN_MILB'
          : 'EXTERNAL';
    const sc = getScoutedPlayerView(player, userHeadScout, scope);
    displayOvr = sc.overall.displayed;
    displayPot = sc.potential.displayed;
    ovrLabel = String(sc.overall.displayed);
    con = sc.contact.displayed;
    pwr = sc.power.displayed;
    spd = sc.speed.displayed;
    fld = sc.defense.displayed;
    vel = sc.velocity.displayed;
    ctl = sc.control.displayed;
    mov = sc.movement.displayed;
    stam = player.stamina;
  }

  const morale = getSafePlayerMorale(player);
  const fanSentiment = getSafeFanSentiment(player);
  const h1 = hashString32(`eye_${player.id}`);
  const h2 = hashString32(`clt_${player.id}`);
  const h4 = hashString32(`hld_${player.id}`);

  const eye =
    con !== null && pwr !== null
      ? Math.round(
          clampVal(
            con * 0.62 +
              pwr * 0.2 +
              clampVal((player.age - 23) * 1.15, -5, 9) +
              ((h1 % 13) - 6) +
              8,
            20,
            99,
          ),
        )
      : null;

  const clutch =
    con !== null
      ? Math.round(
          clampVal(
            displayOvr * 0.56 +
              con * 0.24 +
              (morale - 60) * 0.16 +
              ((h2 % 15) - 7) +
              12,
            20,
            99,
          ),
        )
      : null;

  const movement = mov;

  const holdRunners =
    fld !== null && ctl !== null
      ? Math.round(
          clampVal(
            fld * 0.48 +
              ctl * 0.34 +
              clampVal((player.age - 22) * 0.9, -4, 7) +
              ((h4 % 13) - 6) +
              10,
            20,
            99,
          ),
        )
      : null;

  const parkRunFactor = getPlayerParkRunFactor(player, season.teams);
  const seasonWar = isPitcher
    ? computePitcherWar(player, baseline, parkRunFactor)
    : computeHitterWar(player, baseline, parkRunFactor);
  const careerStats = getCombinedCareerStats(player);
  const careerWar = computeCareerWarFromCombined(player, careerStats, baseline);
  const contract = computeContractValueAnalysis(
    player,
    season,
    seasonWar,
    displayOvr,
    displayPot,
  );

  return {
    entry,
    player,
    team,
    isPitcher,
    isDraft,
    isUnscoutedDraft,
    displayOvr,
    displayPot,
    ovrLabel,
    potStars: getPotentialStars(displayPot),
    personality: getPlayerPersonality(player),
    morale,
    fanSentiment,
    contact: con,
    power: pwr,
    eye,
    speed: spd,
    fielding: fld,
    clutch,
    velocity: vel,
    control: ctl,
    movement,
    stamina: stam,
    holdRunners,
    seasonWar,
    careerWar,
    careerStats,
    contract,
  };
}

// ============================================================================
// 2-SENTENCE FRONT OFFICE COMPARISON VERDICT BUILDER (STRICTLY M CR / K CR)
// ============================================================================

function buildFrontOfficeVerdict(
  a: ResolvedPlayerProfile,
  b: ResolvedPlayerProfile,
): string {
  const nameA = a.player.name;
  const nameB = b.player.name;

  // 1. Right-now edge (OVR + WAR) & Long-term upside (Age + Potential Stars)
  const aNowScore = a.displayOvr + a.seasonWar * 2.2;
  const bNowScore = b.displayOvr + b.seasonWar * 2.2;
  let nowClause = '';
  if (Math.abs(aNowScore - bNowScore) < 1.2) {
    nowClause = `${nameA} (${a.ovrLabel} OVR, ${a.seasonWar.toFixed(1)} WAR) and ${nameB} (${b.ovrLabel} OVR, ${b.seasonWar.toFixed(1)} WAR) grade out virtually dead-even right now`;
  } else {
    const winNow = aNowScore > bNowScore ? a : b;
    const loseNow = aNowScore > bNowScore ? b : a;
    const ovrDiff = Math.abs(winNow.displayOvr - loseNow.displayOvr);
    nowClause = `${winNow.player.name} is the stronger win-now option (${winNow.ovrLabel} vs ${loseNow.ovrLabel} OVR${ovrDiff > 0 ? `, +${ovrDiff}` : ''}; ${winNow.seasonWar.toFixed(1)} vs ${loseNow.seasonWar.toFixed(1)} WAR)`;
  }

  const aUpsideScore = a.potStars * 10 + (32 - a.player.age) * 1.4;
  const bUpsideScore = b.potStars * 10 + (32 - b.player.age) * 1.4;
  let upsideClause = '';
  if (Math.abs(aUpsideScore - bUpsideScore) < 2.5) {
    upsideClause = `with comparable long-term upside (${a.potStars.toFixed(1)}★ at age ${a.player.age} vs ${b.potStars.toFixed(1)}★ at age ${b.player.age})`;
  } else {
    const upWin = aUpsideScore > bUpsideScore ? a : b;
    const upLose = aUpsideScore > bUpsideScore ? b : a;
    upsideClause =
      upWin.player.id === (aNowScore >= bNowScore ? a.player.id : b.player.id)
        ? `and also holds higher long-term upside at age ${upWin.player.age} (${upWin.potStars.toFixed(1)}★ ceiling)`
        : `while ${upWin.player.name} offers superior long-term upside at age ${upWin.player.age} (${upWin.potStars.toFixed(1)}★ vs ${upLose.potStars.toFixed(1)}★)`;
  }

  const sentence1 = `${nowClause}, ${upsideClause}.`;

  // 2. Payroll value (Contract Surplus in M CR / K CR) + Fan Sentiment & Morale edge
  const valWin = a.contract.surplusM >= b.contract.surplusM ? a : b;
  const valLose = valWin === a ? b : a;
  const surplusWinStr = formatCreditsM(valWin.contract.surplusM, true);
  const surplusLoseStr = formatCreditsM(valLose.contract.surplusM, true);

  const fanDiff = a.fanSentiment - b.fanSentiment;
  const fanLeader = fanDiff >= 0 ? a : b;
  let clubToneClause = '';
  if (Math.abs(fanDiff) >= 12) {
    clubToneClause = `, and ${fanLeader.player.name} commands a stronger clubhouse & crowd pulse (${fanLeader.fanSentiment}% Fans, ${fanLeader.morale}% Morale)`;
  } else {
    const morLeader = a.morale >= b.morale ? a : b;
    clubToneClause = `, with ${morLeader.player.name} carrying steady locker-room chemistry (${morLeader.morale}% Morale, ${morLeader.fanSentiment}% Fans)`;
  }

  const sentence2 =
    Math.abs(a.contract.surplusM - b.contract.surplusM) < 0.6
      ? `On the ledger, both deliver similar payroll value (${nameA} ${formatCreditsM(a.contract.surplusM, true)} ${a.contract.tierLabel} vs ${nameB} ${formatCreditsM(b.contract.surplusM, true)} ${b.contract.tierLabel})${clubToneClause}.`
      : `On the payroll ledger, ${valWin.player.name} delivers better value at ${surplusWinStr} surplus (${valWin.contract.tierLabel}) compared to ${valLose.player.name}'s ${surplusLoseStr} (${valLose.contract.tierLabel})${clubToneClause}.`;

  return `${sentence1} ${sentence2}`;
}

// ============================================================================
// MAIN SIDE-BY-SIDE PLAYER COMPARISON VIEW
// ============================================================================

export function PlayerComparisonView({
  season,
  playerAId,
  playerBId,
  onChangeSlot,
  onSwapSlots,
  onOpenPlayerCard,
  onProposeTrade,
  onMakeFreeAgentOffer,
  onOpenDraftRoom,
  onSwapInLineup,
}: {
  season: SeasonState;
  playerAId: string | null;
  playerBId: string | null;
  onChangeSlot: (
    slot: 'A' | 'B',
    playerId: string,
    otherResolvedId: string,
  ) => void;
  onSwapSlots: (currentAId: string, currentBId: string) => void;
  onOpenPlayerCard: (player: Player, teamId?: string) => void;
  onProposeTrade: (
    targetPlayer: Player,
    partnerTeamId: string,
    outgoingUserPlayerId?: string,
  ) => void;
  onMakeFreeAgentOffer: (player: Player) => void;
  onOpenDraftRoom: () => void;
  onSwapInLineup: (
    playerAId: string,
    playerBId: string,
  ) => {ok: boolean; message: string};
}) {
  const userTeam = season.teams[season.userTeamId];
  const userPal = resolveTeamPalette(userTeam);

  const catalog = useMemo(() => buildCompareCatalog(season), [season]);
  const catalogById = useMemo(() => {
    const m = new Map<string, CompareCatalogEntry>();
    for (const e of catalog) m.set(e.player.id, e);
    return m;
  }, [catalog]);

  const leagueBaseline = useMemo(
    () => computeLeagueBaseline(season.teams),
    [season.teams],
  );

  // Resolve active Player A & Player B cleanly with safe fallbacks (defaulting both to user's own org)
  const resolvedEntryA = useMemo(() => {
    if (playerAId && catalogById.has(playerAId)) {
      return catalogById.get(playerAId)!;
    }
    if (playerBId && catalogById.has(playerBId)) {
      const entryB = catalogById.get(playerBId)!;
      const sensibleAId = pickSensibleComparablePlayerId(season, entryB.player);
      if (
        sensibleAId &&
        sensibleAId !== playerBId &&
        catalogById.has(sensibleAId)
      ) {
        return catalogById.get(sensibleAId)!;
      }
    }
    const defaultA = pickDefaultUserPlayerA(season);
    if (defaultA && catalogById.has(defaultA.id)) {
      return catalogById.get(defaultA.id)!;
    }
    return catalog[0] ?? null;
  }, [playerAId, playerBId, catalogById, season, catalog]);

  const resolvedEntryB = useMemo(() => {
    if (
      playerBId &&
      catalogById.has(playerBId) &&
      playerBId !== resolvedEntryA?.player.id
    ) {
      return catalogById.get(playerBId)!;
    }
    if (resolvedEntryA) {
      const sensibleId = pickSensibleComparablePlayerId(
        season,
        resolvedEntryA.player,
      );
      if (
        sensibleId &&
        sensibleId !== resolvedEntryA.player.id &&
        catalogById.has(sensibleId)
      ) {
        return catalogById.get(sensibleId)!;
      }
    }
    return (
      catalog.find((e) => e.player.id !== resolvedEntryA?.player.id) ??
      catalog[0] ??
      null
    );
  }, [playerBId, catalogById, resolvedEntryA, season, catalog]);

  const profileA = useMemo(
    () =>
      resolvedEntryA
        ? buildResolvedProfile(resolvedEntryA, season, leagueBaseline)
        : null,
    [resolvedEntryA, season, leagueBaseline],
  );
  const profileB = useMemo(
    () =>
      resolvedEntryB
        ? buildResolvedProfile(resolvedEntryB, season, leagueBaseline)
        : null,
    [resolvedEntryB, season, leagueBaseline],
  );

  const isMixedRoles = Boolean(
    profileA && profileB && profileA.isPitcher !== profileB.isPitcher,
  );
  const [toolViewMode, setToolViewMode] = useState<'HITTER' | 'PITCHER'>(() =>
    profileA?.isPitcher ? 'PITCHER' : 'HITTER',
  );
  const [statScope, setStatScope] = useState<'SEASON' | 'CAREER'>('SEASON');
  const [actionToast, setActionToast] = useState<{
    tone: 'emerald' | 'crimson';
    text: string;
  } | null>(null);

  // Selector Modal State
  const [selectingSlot, setSelectingSlot] = useState<'A' | 'B' | null>(null);
  const [sourceFilter, setSourceFilter] =
    useState<CompareSourceFilter>('MY_ROSTER');
  const [posFilter, setPosFilter] = useState<ComparePositionFilter>('ALL');
  const [teamFilter, setTeamFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Reset scope tab cleanly to My Roster whenever the comparison resets to a new initial player
  useEffect(() => {
    setSourceFilter('MY_ROSTER');
    setTeamFilter('ALL');
  }, [playerAId]);

  // Keep tool view synced when both players share a role, or default to Player A's role on change
  useEffect(() => {
    if (!profileA || !profileB) return;
    if (profileA.isPitcher && profileB.isPitcher) {
      setToolViewMode('PITCHER');
    } else if (!profileA.isPitcher && !profileB.isPitcher) {
      setToolViewMode('HITTER');
    } else {
      setToolViewMode(profileA.isPitcher ? 'PITCHER' : 'HITTER');
    }
  }, [profileA?.player.id, profileB?.player.id, profileA?.isPitcher, profileB?.isPitcher]);

  useEffect(() => {
    if (!actionToast) return;
    const t = window.setTimeout(() => setActionToast(null), 4200);
    return () => window.clearTimeout(t);
  }, [actionToast]);

  const draftProspectsActive = Boolean(
    season.draft?.prospectsPopulated &&
      (season.draft?.prospects?.length ?? 0) > 0,
  );

  const sortedTeams = useMemo(
    () =>
      season.teamOrder
        .map((tid) => season.teams[tid])
        .filter((t): t is Team => Boolean(t))
        .sort((a, b) => a.city.localeCompare(b.city)),
    [season.teamOrder, season.teams],
  );

  const filteredCandidates = useMemo(() => {
    if (!selectingSlot) return [];
    const q = searchQuery.trim().toLowerCase();
    const otherId =
      selectingSlot === 'A' ? profileB?.player.id : profileA?.player.id;

    return catalog
      .filter((entry) => {
        if (entry.player.id === otherId) return false;
        if (sourceFilter === 'MY_ROSTER' && entry.source !== 'MY_ROSTER') {
          return false;
        }
        if (sourceFilter === 'RIVALS' && entry.source !== 'RIVALS') {
          return false;
        }
        if (sourceFilter === 'FREE_AGENTS' && entry.source !== 'FREE_AGENTS') {
          return false;
        }
        if (
          sourceFilter === 'DRAFT_PROSPECTS' &&
          entry.source !== 'DRAFT_PROSPECTS'
        ) {
          return false;
        }
        if (
          sourceFilter === 'ALL_PLB' &&
          (entry.source === 'FREE_AGENTS' || entry.source === 'DRAFT_PROSPECTS')
        ) {
          // Include all PLB + MiLB clubs under All PLB
          return false;
        }

        if (teamFilter !== 'ALL') {
          if (!entry.team || entry.team.id !== teamFilter) return false;
        }

        if (posFilter !== 'ALL') {
          if (posFilter === 'RP') {
            if (entry.player.position !== 'RP' && entry.player.position !== 'CL') {
              return false;
            }
          } else if (entry.player.position !== posFilter) {
            return false;
          }
        }

        if (q) {
          const hay = [
            entry.player.name,
            entry.player.position,
            entry.team?.city ?? '',
            entry.team?.mascot ?? '',
            entry.team?.code ?? '',
            entry.source === 'FREE_AGENTS' ? 'free agent fa' : '',
            entry.source === 'DRAFT_PROSPECTS' ? 'draft prospect' : '',
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        // User team & PLB first when same OVR, otherwise highest OVR/POT
        const scoreA =
          a.source === 'DRAFT_PROSPECTS'
            ? getProspectScoutingView(
                a.player,
                season.teams[season.userTeamId]?.staff?.headScout,
              ).potMid
            : a.player.overall;
        const scoreB =
          b.source === 'DRAFT_PROSPECTS'
            ? getProspectScoutingView(
                b.player,
                season.teams[season.userTeamId]?.staff?.headScout,
              ).potMid
            : b.player.overall;
        if (scoreB !== scoreA) return scoreB - scoreA;
        return a.player.name.localeCompare(b.player.name);
      })
      .slice(0, 120);
  }, [
    selectingSlot,
    catalog,
    sourceFilter,
    posFilter,
    teamFilter,
    searchQuery,
    profileA?.player.id,
    profileB?.player.id,
    season.teams,
    season.userTeamId,
  ]);

  const openSelector = (slot: 'A' | 'B') => {
    gameAudio.playCrispClick();
    setSelectingSlot(slot);
    setSearchQuery('');
    setTeamFilter('ALL');
    setPosFilter('ALL');
    setSourceFilter('MY_ROSTER');
  };

  if (!profileA || !profileB) {
    return (
      <div
        className="rounded-2xl border p-6 text-center text-sm"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderHairline,
          color: THEME.inkSecondary,
        }}>
        No players available to compare yet.
      </div>
    );
  }

  const activeToolMode: 'HITTER' | 'PITCHER' = isMixedRoles
    ? toolViewMode
    : profileA.isPitcher
      ? 'PITCHER'
      : 'HITTER';

  const verdictText = buildFrontOfficeVerdict(profileA, profileB);

  // Determine available Direct Quick Actions
  const bothOnUserRoster =
    profileA.entry.source === 'MY_ROSTER' &&
    profileB.entry.source === 'MY_ROSTER';
  const canSwapInLineup = (() => {
    if (!bothOnUserRoster) return false;
    const pA = profileA.player;
    const pB = profileB.player;
    // One PLB + one MiLB -> valid roster Call-Up/Option swap
    if (
      (pA.level === 'PLB' && pB.level === 'MILB') ||
      (pA.level === 'MILB' && pB.level === 'PLB')
    ) {
      return true;
    }
    // Both PLB hitters (at least one in starting lineup)
    if (
      pA.level === 'PLB' &&
      pB.level === 'PLB' &&
      !profileA.isPitcher &&
      !profileB.isPitcher &&
      (pA.lineupSlot !== null || pB.lineupSlot !== null)
    ) {
      return true;
    }
    // Both PLB pitchers (either both SP, one SP + one RP/CL, or CL + RP)
    if (
      pA.level === 'PLB' &&
      pB.level === 'PLB' &&
      profileA.isPitcher &&
      profileB.isPitcher &&
      (pA.role === 'SP' ||
        pB.role === 'SP' ||
        pA.role === 'CL' ||
        pB.role === 'CL')
    ) {
      return true;
    }
    return false;
  })();

  const swapButtonLabel = (() => {
    if (!canSwapInLineup) return 'Swap in Lineup';
    const pA = profileA.player;
    const pB = profileB.player;
    if (pA.level !== pB.level) return 'Swap PLB ↔ Minors';
    if (profileA.isPitcher && profileB.isPitcher) {
      return pA.role === 'SP' && pB.role === 'SP'
        ? 'Swap Rotation Slots'
        : 'Swap Pitching Roles';
    }
    return 'Swap in Lineup';
  })();

  // Attribute comparison rows
  const attributeRows: Array<{
    key: string;
    label: string;
    valA: number | null;
    valB: number | null;
    subA?: string;
    subB?: string;
  }> =
    activeToolMode === 'HITTER'
      ? [
          {
            key: 'contact',
            label: 'Contact',
            valA: profileA.contact,
            valB: profileB.contact,
          },
          {
            key: 'power',
            label: 'Power',
            valA: profileA.power,
            valB: profileB.power,
          },
          {
            key: 'eye',
            label: 'Eye / Disc.',
            valA: profileA.eye,
            valB: profileB.eye,
          },
          {
            key: 'speed',
            label: 'Speed',
            valA: profileA.speed,
            valB: profileB.speed,
          },
          {
            key: 'fielding',
            label: 'Fielding',
            valA: profileA.fielding,
            valB: profileB.fielding,
          },
          {
            key: 'clutch',
            label: 'Clutch',
            valA: profileA.clutch,
            valB: profileB.clutch,
          },
        ]
      : [
          {
            key: 'velocity',
            label: 'Velo / Stuff',
            valA: profileA.velocity,
            valB: profileB.velocity,
            subA:
              profileA.velocity !== null
                ? `${velocityToMph(profileA.velocity)} mph`
                : undefined,
            subB:
              profileB.velocity !== null
                ? `${velocityToMph(profileB.velocity)} mph`
                : undefined,
          },
          {
            key: 'control',
            label: 'Control',
            valA: profileA.control,
            valB: profileB.control,
          },
          {
            key: 'movement',
            label: 'Movement',
            valA: profileA.movement,
            valB: profileB.movement,
          },
          {
            key: 'stamina',
            label: 'Stamina',
            valA: profileA.stamina,
            valB: profileB.stamina,
          },
          {
            key: 'hold',
            label: 'Hold Runners',
            valA: profileA.holdRunners,
            valB: profileB.holdRunners,
          },
        ];

  // Stat comparison rows (Season vs Career)
  interface StatCompareRow {
    key: string;
    label: string;
    dispA: string;
    dispB: string;
    numA: number | null;
    numB: number | null;
    lowerIsBetter?: boolean;
  }

  const statRows: StatCompareRow[] = (() => {
    const pA = profileA.player;
    const pB = profileB.player;
    if (activeToolMode === 'HITTER') {
      const isCareer = statScope === 'CAREER';
      const hsA = computeHitterStats(
        isCareer ? careerStatsToBattingStats(profileA.careerStats) : pA.batting,
        {
          defenseRating: getSafePlayerDefense(pA),
          position: pA.position,
          lgWoba: leagueBaseline.lgWoba,
          isCareer,
          ...(isCareer
            ? {}
            : {parkRunFactor: getPlayerParkRunFactor(pA, season.teams)}),
        },
      );
      const hsB = computeHitterStats(
        isCareer ? careerStatsToBattingStats(profileB.careerStats) : pB.batting,
        {
          defenseRating: getSafePlayerDefense(pB),
          position: pB.position,
          lgWoba: leagueBaseline.lgWoba,
          isCareer,
          ...(isCareer
            ? {}
            : {parkRunFactor: getPlayerParkRunFactor(pB, season.teams)}),
        },
      );
      const hasA = hsA.ab > 0 || hsA.pa > 0 || hsA.g > 0;
      const hasB = hsB.ab > 0 || hsB.pa > 0 || hsB.g > 0;
      const fmtInt = (val: number) =>
        isCareer ? val.toLocaleString('en-US') : String(val);

      return [
        {
          key: 'G',
          label: 'G',
          dispA: hasA ? fmtInt(hsA.g) : '—',
          dispB: hasB ? fmtInt(hsB.g) : '—',
          numA: hasA ? hsA.g : null,
          numB: hasB ? hsB.g : null,
        },
        {
          key: 'AB',
          label: 'AB',
          dispA: hasA ? fmtInt(hsA.ab) : '—',
          dispB: hasB ? fmtInt(hsB.ab) : '—',
          numA: hasA ? hsA.ab : null,
          numB: hasB ? hsB.ab : null,
        },
        {
          key: 'AVG',
          label: 'AVG',
          dispA: hsA.ab > 0 ? formatRate(hsA.avg) : '—',
          dispB: hsB.ab > 0 ? formatRate(hsB.avg) : '—',
          numA: hsA.ab > 0 ? hsA.avg : null,
          numB: hsB.ab > 0 ? hsB.avg : null,
        },
        {
          key: 'OBP',
          label: 'OBP',
          dispA: hsA.pa > 0 ? formatRate(hsA.obp) : '—',
          dispB: hsB.pa > 0 ? formatRate(hsB.obp) : '—',
          numA: hsA.pa > 0 ? hsA.obp : null,
          numB: hsB.pa > 0 ? hsB.obp : null,
        },
        {
          key: 'SLG',
          label: 'SLG',
          dispA: hsA.ab > 0 ? formatRate(hsA.slg) : '—',
          dispB: hsB.ab > 0 ? formatRate(hsB.slg) : '—',
          numA: hsA.ab > 0 ? hsA.slg : null,
          numB: hsB.ab > 0 ? hsB.slg : null,
        },
        {
          key: 'OPS',
          label: 'OPS',
          dispA: hsA.pa > 0 ? formatRate(hsA.ops) : '—',
          dispB: hsB.pa > 0 ? formatRate(hsB.ops) : '—',
          numA: hsA.pa > 0 ? hsA.ops : null,
          numB: hsB.pa > 0 ? hsB.ops : null,
        },
        {
          key: 'wOBA',
          label: 'wOBA',
          dispA: hsA.pa > 0 ? formatRate(hsA.woba) : '—',
          dispB: hsB.pa > 0 ? formatRate(hsB.woba) : '—',
          numA: hsA.pa > 0 ? hsA.woba : null,
          numB: hsB.pa > 0 ? hsB.woba : null,
        },
        {
          key: '1B',
          label: '1B',
          dispA: hasA ? fmtInt(hsA.singles) : '—',
          dispB: hasB ? fmtInt(hsB.singles) : '—',
          numA: hasA ? hsA.singles : null,
          numB: hasB ? hsB.singles : null,
        },
        {
          key: '2B',
          label: '2B',
          dispA: hasA ? fmtInt(hsA.doubles) : '—',
          dispB: hasB ? fmtInt(hsB.doubles) : '—',
          numA: hasA ? hsA.doubles : null,
          numB: hasB ? hsB.doubles : null,
        },
        {
          key: '3B',
          label: '3B',
          dispA: hasA ? fmtInt(hsA.triples) : '—',
          dispB: hasB ? fmtInt(hsB.triples) : '—',
          numA: hasA ? hsA.triples : null,
          numB: hasB ? hsB.triples : null,
        },
        {
          key: 'HR',
          label: 'HR',
          dispA: hasA ? fmtInt(hsA.hr) : '—',
          dispB: hasB ? fmtInt(hsB.hr) : '—',
          numA: hasA ? hsA.hr : null,
          numB: hasB ? hsB.hr : null,
        },
        {
          key: 'RBI',
          label: 'RBI',
          dispA: hasA ? fmtInt(hsA.rbi) : '—',
          dispB: hasB ? fmtInt(hsB.rbi) : '—',
          numA: hasA ? hsA.rbi : null,
          numB: hasB ? hsB.rbi : null,
        },
        {
          key: 'BB',
          label: 'BB',
          dispA: hasA ? fmtInt(hsA.bb) : '—',
          dispB: hasB ? fmtInt(hsB.bb) : '—',
          numA: hasA ? hsA.bb : null,
          numB: hasB ? hsB.bb : null,
        },
        {
          key: 'SF',
          label: 'SF',
          dispA: hasA ? fmtInt(hsA.sf) : '—',
          dispB: hasB ? fmtInt(hsB.sf) : '—',
          numA: hasA ? hsA.sf : null,
          numB: hasB ? hsB.sf : null,
        },
        {
          key: 'SB',
          label: 'SB',
          dispA: hasA ? fmtInt(hsA.sb) : '—',
          dispB: hasB ? fmtInt(hsB.sb) : '—',
          numA: hasA ? hsA.sb : null,
          numB: hasB ? hsB.sb : null,
        },
        {
          key: 'SBA',
          label: 'SBA',
          dispA: hasA ? fmtInt(hsA.sba) : '—',
          dispB: hasB ? fmtInt(hsB.sba) : '—',
          numA: hasA ? hsA.sba : null,
          numB: hasB ? hsB.sba : null,
        },
        {
          key: 'SB%',
          label: 'SB%',
          dispA: formatSbPct(hsA.sbPct),
          dispB: formatSbPct(hsB.sbPct),
          numA: hsA.sbPct,
          numB: hsB.sbPct,
        },
        {
          key: 'RC',
          label: 'RC',
          dispA: hasA ? formatRC(hsA.rc) : '—',
          dispB: hasB ? formatRC(hsB.rc) : '—',
          numA: hasA ? hsA.rc : null,
          numB: hasB ? hsB.rc : null,
        },
        {
          key: 'WAR',
          label: 'WAR',
          dispA: hasA ? formatWAR(hsA.war) : '—',
          dispB: hasB ? formatWAR(hsB.war) : '—',
          numA: hasA ? hsA.war : null,
          numB: hasB ? hsB.war : null,
        },
      ];
    }

    // Pitcher Stats (Unified Season & Career via computePitcherStats)
    const isCareer = statScope === 'CAREER';
    const psA = computePitcherStats(
      isCareer ? careerStatsToPitchingStats(profileA.careerStats) : pA.pitching,
      {
        role: pA.role,
        lgEra: leagueBaseline.lgEra,
        isCareer,
        ...(isCareer
          ? {}
          : {parkRunFactor: getPlayerParkRunFactor(pA, season.teams)}),
      },
    );
    const psB = computePitcherStats(
      isCareer ? careerStatsToPitchingStats(profileB.careerStats) : pB.pitching,
      {
        role: pB.role,
        lgEra: leagueBaseline.lgEra,
        isCareer,
        ...(isCareer
          ? {}
          : {parkRunFactor: getPlayerParkRunFactor(pB, season.teams)}),
      },
    );
    const hasA = psA.outs > 0 || psA.g > 0;
    const hasB = psB.outs > 0 || psB.g > 0;
    const hasIpA = psA.outs > 0;
    const hasIpB = psB.outs > 0;
    const fmtInt = (val: number) =>
      isCareer ? val.toLocaleString('en-US') : String(val);

    return [
      {
        key: 'ERA',
        label: 'ERA',
        dispA: hasIpA ? formatERA(psA.era, psA.outs) : '—',
        dispB: hasIpB ? formatERA(psB.era, psB.outs) : '—',
        numA: hasIpA ? psA.era : null,
        numB: hasIpB ? psB.era : null,
        lowerIsBetter: true,
      },
      {
        key: 'FIP',
        label: 'FIP',
        dispA: formatFIP(psA.fip),
        dispB: formatFIP(psB.fip),
        numA: psA.fip,
        numB: psB.fip,
        lowerIsBetter: true,
      },
      {
        key: 'WHIP',
        label: 'WHIP',
        dispA: hasIpA ? formatRate2(psA.whip) : '—',
        dispB: hasIpB ? formatRate2(psB.whip) : '—',
        numA: hasIpA ? psA.whip : null,
        numB: hasIpB ? psB.whip : null,
        lowerIsBetter: true,
      },
      {
        key: 'BAA',
        label: 'BAA',
        dispA: hasIpA && psA.abAllowed > 0 ? formatBAA(psA.baa) : '—',
        dispB: hasIpB && psB.abAllowed > 0 ? formatBAA(psB.baa) : '—',
        numA: hasIpA && psA.abAllowed > 0 ? psA.baa : null,
        numB: hasIpB && psB.abAllowed > 0 ? psB.baa : null,
        lowerIsBetter: true,
      },
      {
        key: 'K9',
        label: 'K/9',
        dispA: hasIpA ? formatRate2(psA.k9) : '—',
        dispB: hasIpB ? formatRate2(psB.k9) : '—',
        numA: hasIpA ? psA.k9 : null,
        numB: hasIpB ? psB.k9 : null,
      },
      {
        key: 'BB9',
        label: 'BB/9',
        dispA: hasIpA ? formatRate2(psA.bb9) : '—',
        dispB: hasIpB ? formatRate2(psB.bb9) : '—',
        numA: hasIpA ? psA.bb9 : null,
        numB: hasIpB ? psB.bb9 : null,
        lowerIsBetter: true,
      },
      {
        key: 'WL',
        label: 'W-L',
        dispA: hasA ? `${psA.w}-${psA.l}` : '—',
        dispB: hasB ? `${psB.w}-${psB.l}` : '—',
        numA: hasA ? psA.w - psA.l * 0.25 : null,
        numB: hasB ? psB.w - psB.l * 0.25 : null,
      },
      {
        key: 'SV',
        label: 'SV',
        dispA: hasA ? fmtInt(psA.sv) : '—',
        dispB: hasB ? fmtInt(psB.sv) : '—',
        numA: hasA ? psA.sv : null,
        numB: hasB ? psB.sv : null,
      },
      {
        key: 'BS',
        label: 'BS',
        dispA: hasA ? fmtInt(psA.bs) : '—',
        dispB: hasB ? fmtInt(psB.bs) : '—',
        numA: hasA ? psA.bs : null,
        numB: hasB ? psB.bs : null,
        lowerIsBetter: true,
      },
      {
        key: 'QS',
        label: 'QS',
        dispA: hasA ? fmtInt(psA.qs) : '—',
        dispB: hasB ? fmtInt(psB.qs) : '—',
        numA: hasA ? psA.qs : null,
        numB: hasB ? psB.qs : null,
      },
      {
        key: 'IP',
        label: 'IP',
        dispA: hasA ? formatIP(psA.outs) : '—',
        dispB: hasB ? formatIP(psB.outs) : '—',
        numA: hasA ? psA.outs : null,
        numB: hasB ? psB.outs : null,
      },
      {
        key: 'H',
        label: 'H',
        dispA: hasA ? fmtInt(psA.h) : '—',
        dispB: hasB ? fmtInt(psB.h) : '—',
        numA: hasA ? psA.h : null,
        numB: hasB ? psB.h : null,
        lowerIsBetter: true,
      },
      {
        key: 'BB',
        label: 'BB',
        dispA: hasA ? fmtInt(psA.bb) : '—',
        dispB: hasB ? fmtInt(psB.bb) : '—',
        numA: hasA ? psA.bb : null,
        numB: hasB ? psB.bb : null,
        lowerIsBetter: true,
      },
      {
        key: 'SO',
        label: 'SO',
        dispA: hasA ? fmtInt(psA.so) : '—',
        dispB: hasB ? fmtInt(psB.so) : '—',
        numA: hasA ? psA.so : null,
        numB: hasB ? psB.so : null,
      },
      {
        key: 'WAR',
        label: 'WAR',
        dispA: hasIpA ? formatPitcherWAR(psA.war) : '—',
        dispB: hasIpB ? formatPitcherWAR(psB.war) : '—',
        numA: hasIpA ? psA.war : null,
        numB: hasIpB ? psB.war : null,
      },
    ];
  })();

  const renderTeamPill = (profile: ResolvedPlayerProfile) => {
    if (profile.team) {
      const pal = resolveTeamPalette(profile.team);
      return (
        <span
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9.5px] font-mono font-bold whitespace-nowrap max-w-full"
          style={{
            backgroundColor: THEME.surfaceRecessed,
            borderColor: `${pal.accentColor}55`,
            color: THEME.inkPrimary,
          }}>
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{backgroundColor: pal.badgeBg}}
          />
          <span className="truncate">{profile.team.code}</span>
          {profile.player.level === 'MILB' && (
            <span
              className="text-[8.5px] px-1 rounded"
              style={{
                backgroundColor: THEME.infoBg,
                color: THEME.infoText,
              }}>
              MiLB
            </span>
          )}
        </span>
      );
    }
    if (profile.isDraft) {
      return (
        <span
          className="inline-flex items-center px-1.5 py-0.5 rounded border text-[9.5px] font-mono font-bold uppercase whitespace-nowrap"
          style={{
            backgroundColor: THEME.emeraldSoft,
            borderColor: THEME.emeraldBorder,
            color: THEME.emerald,
          }}>
          PROSPECT
        </span>
      );
    }
    return (
      <span
        className="inline-flex items-center px-1.5 py-0.5 rounded border text-[9.5px] font-mono font-bold uppercase whitespace-nowrap"
        style={{
          backgroundColor: THEME.goldSoft,
          borderColor: THEME.goldBorder,
          color: THEME.gold,
        }}>
        FREE AGENT
      </span>
    );
  };

  const renderBioCard = (
    profile: ResolvedPlayerProfile,
    other: ResolvedPlayerProfile,
    side: 'A' | 'B',
  ) => {
    const pal = profile.team ? resolveTeamPalette(profile.team) : null;
    const primaryColor = pal?.primaryColor ?? '#334860';
    const secondaryColor = pal?.secondaryColor ?? '#F59E0B';
    const higherOvr =
      !profile.isUnscoutedDraft &&
      !other.isUnscoutedDraft &&
      profile.displayOvr > other.displayOvr;
    const lowerOvr =
      !profile.isUnscoutedDraft &&
      !other.isUnscoutedDraft &&
      profile.displayOvr < other.displayOvr;
    const moraleColor =
      profile.morale >= 75
        ? THEME.emerald
        : profile.morale >= 50
          ? '#38BDF8'
          : profile.morale >= 35
            ? THEME.gold
            : THEME.crimson;
    const injured = isPlayerInjured(profile.player);

    return (
      <div
        data-testid={`compare-bio-card-${side.toLowerCase()}`}
        className="rounded-xl border p-2.5 sm:p-3 flex flex-col gap-2 min-w-0"
        style={{
          backgroundColor: THEME.surfaceRecessed,
          borderColor: higherOvr ? THEME.emeraldBorder : THEME.borderHairline,
        }}>
        {/* Top Row: Portrait + Name + Team/Pos */}
        <div className="flex items-start gap-2 min-w-0">
          <button
            type="button"
            onClick={() => onOpenPlayerCard(profile.player, profile.team?.id)}
            className="shrink-0 focus:outline-none"
            title={`Open ${profile.player.name} Player Card`}>
            <PlayerPortrait
              id={profile.player.id}
              name={profile.player.name}
              ethnicity={profile.player.ethnicity}
              age={profile.player.age}
              position={profile.player.position}
              jerseyNumber={profile.player.jerseyNumber}
              portraitSeed={profile.player.portraitSeed}
              primaryColor={primaryColor}
              secondaryColor={secondaryColor}
              accentColor={pal?.accentColor}
              teamMonogram={pal?.monogram}
              size="md"
              showJerseyBadge
            />
          </button>

          <div className="min-w-0 flex-1 space-y-1">
            <button
              type="button"
              data-testid={`compare-name-link-${side.toLowerCase()}`}
              onClick={() => onOpenPlayerCard(profile.player, profile.team?.id)}
              className="block w-full text-left font-extrabold text-xs sm:text-sm uppercase tracking-tight leading-tight truncate hover:underline"
              style={{
                fontFamily: THEME.fontDisplay,
                color: THEME.inkPrimary,
              }}>
              {profile.player.name}
            </button>
            <div className="flex flex-wrap items-center gap-1">
              {renderTeamPill(profile)}
              <span
                className="px-1.5 py-0.5 rounded border font-mono text-[9.5px] font-bold"
                style={{
                  backgroundColor: THEME.cardBg,
                  borderColor: THEME.borderHairline,
                  color: THEME.inkPrimary,
                }}>
                {profile.player.position}
              </span>
              <span
                className="text-[10px] font-mono tabular-nums"
                style={{color: THEME.inkSecondary}}>
                Age {profile.player.age}
              </span>
              {injured && profile.player.injury && (
                <span
                  className="px-1 py-0.5 rounded font-mono text-[8.5px] font-bold"
                  style={{
                    backgroundColor: THEME.crimsonSoft,
                    color: THEME.crimson,
                  }}>
                  IL {profile.player.injury.daysRemaining}d
                </span>
              )}
            </div>
          </div>
        </div>

        {/* OVR + Potential Stars Row */}
        <div
          className="rounded-lg border px-2 py-1.5 flex flex-wrap items-center justify-between gap-1.5"
          style={{
            backgroundColor: THEME.cardBg,
            borderColor: higherOvr ? THEME.emeraldBorder : THEME.borderHairline,
          }}>
          <div className="flex items-baseline gap-1 min-w-0">
            <span
              className="text-[9.5px] font-mono font-bold uppercase"
              style={{color: THEME.inkMuted}}>
              OVR
            </span>
            <span
              data-testid={`compare-ovr-${side.toLowerCase()}`}
              className="font-mono text-base sm:text-lg font-extrabold tabular-nums leading-none"
              style={{
                color: higherOvr
                  ? '#34D399'
                  : lowerOvr
                    ? '#94A3B8'
                    : THEME.inkPrimary,
              }}>
              {profile.ovrLabel}
            </span>
          </div>

          <div
            className="flex items-center gap-1 min-w-0"
            title={`Potential: ${profile.potStars.toFixed(1)} Stars`}>
            <PotentialStarsRow
              stars={profile.potStars}
              idPrefix={`cmp_${side}_${profile.player.id}`}
            />
            <span
              className="text-[9.5px] font-mono font-bold tabular-nums shrink-0"
              style={{color: THEME.gold}}>
              {profile.potStars.toFixed(1)}★
            </span>
          </div>
        </div>

        {/* Personality, Morale % & Fan Sentiment % Pills */}
        <div className="flex flex-wrap items-center gap-1">
          <span
            data-testid={`compare-personality-${side.toLowerCase()}`}
            className="px-1.5 py-0.5 rounded border text-[9.5px] font-mono font-bold leading-none truncate max-w-full"
            style={{
              backgroundColor: profile.personality.bg,
              borderColor: profile.personality.border,
              color: profile.personality.color,
            }}>
            {profile.personality.label}
          </span>

          <span
            data-testid={`compare-morale-${side.toLowerCase()}`}
            className="px-1.5 py-0.5 rounded border text-[9.5px] font-mono font-bold tabular-nums leading-none whitespace-nowrap"
            style={{
              backgroundColor: THEME.cardBg,
              borderColor: THEME.borderHairline,
              color: moraleColor,
            }}>
            MOR {profile.morale}%
          </span>

          <FanSentimentIconBadge
            player={profile.player}
            size="xs"
            showPct
          />
        </div>
      </div>
    );
  };

  const surplusWinner: 'A' | 'B' | 'TIE' =
    Math.abs(profileA.contract.surplusM - profileB.contract.surplusM) < 0.05
      ? 'TIE'
      : profileA.contract.surplusM > profileB.contract.surplusM
        ? 'A'
        : 'B';

  const renderQuickActionsForSide = (
    profile: ResolvedPlayerProfile,
    other: ResolvedPlayerProfile,
  ) => {
    const p = profile.player;
    const isRival = profile.entry.source === 'RIVALS' && Boolean(profile.team);
    const isFa = profile.entry.source === 'FREE_AGENTS';
    const isDraft = profile.entry.source === 'DRAFT_PROSPECTS';

    if (isRival && profile.team) {
      const tradeWindowOpen = isTradeWindowOpen(season);
      const locked = isPlayerTradeLocked(p, season.year);
      const lockLabel = getPlayerTradeLockLabel(p, season.year);
      const disabled = locked || !tradeWindowOpen;
      const outgoingUserId =
        other.entry.source === 'MY_ROSTER' &&
        !isPlayerTradeLocked(other.player, season.year)
          ? other.player.id
          : undefined;
      return (
        <button
          key={`trade-${p.id}`}
          type="button"
          data-testid={`compare-action-trade-${p.id}`}
          disabled={disabled}
          title={
            !tradeWindowOpen
              ? `Trade Deadline passed after Day ${TRADE_DEADLINE_DAY}`
              : lockLabel ??
                (outgoingUserId
                  ? `Open Trade Machine proposing ${other.player.name} for ${p.name}`
                  : `Open Trade Machine targeting ${p.name}`)
          }
          onClick={() => {
            if (disabled) return;
            gameAudio.playConfirmSelect();
            onProposeTrade(p, profile.team!.id, outgoingUserId);
          }}
          className="min-h-[42px] px-3.5 py-2 rounded-xl font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-opacity hover:opacity-95 disabled:opacity-55 disabled:cursor-not-allowed"
          style={{
            backgroundColor: disabled ? THEME.crimsonSoft : THEME.emerald,
            color: disabled ? THEME.crimson : '#0A1118',
            border: disabled ? `1px solid ${THEME.crimsonBorder}` : undefined,
          }}>
          {disabled ? <Clock size={14} /> : <Shield size={14} />}
          <span className="truncate">
            {!tradeWindowOpen
              ? 'Deadline Passed'
              : locked
                ? `${p.name} (${lockLabel})`
                : `Propose Trade for ${p.name}`}
          </span>
        </button>
      );
    }

    if (isFa) {
      return (
        <button
          key={`fa-${p.id}`}
          type="button"
          data-testid={`compare-action-offer-${p.id}`}
          onClick={() => {
            gameAudio.playConfirmSelect();
            onMakeFreeAgentOffer(p);
          }}
          className="min-h-[42px] px-3.5 py-2 rounded-xl font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-opacity hover:opacity-95"
          style={{
            backgroundColor: '#EDF4FC',
            color: '#0A1118',
          }}>
          <Sparkles size={14} />
          <span className="truncate">Make Offer to {p.name}</span>
        </button>
      );
    }

    if (isDraft) {
      return (
        <button
          key={`draft-${p.id}`}
          type="button"
          data-testid={`compare-action-draft-${p.id}`}
          onClick={() => {
            gameAudio.playConfirmSelect();
            onOpenDraftRoom();
          }}
          className="min-h-[42px] px-3.5 py-2 rounded-xl border font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors hover:opacity-95"
          style={{
            backgroundColor: THEME.goldSoft,
            borderColor: THEME.goldBorder,
            color: THEME.gold,
          }}>
          <Star size={14} />
          <span className="truncate">Open {p.name} in Draft Room</span>
        </button>
      );
    }

    return null;
  };

  return (
    <div
      data-testid="player-comparison-view"
      className="space-y-3 max-w-5xl mx-auto">
      {/* =====================================================================
          1. TOP TWO-TAP SELECTOR BAR (PLAYER A | ⇄ SWAP | PLAYER B)
          ===================================================================== */}
      <section
        className="rounded-2xl border p-2.5 sm:p-3.5 shadow-lg space-y-2.5"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderHairline,
        }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2
              className="text-lg sm:text-2xl font-extrabold uppercase tracking-tight leading-none"
              style={{fontFamily: THEME.fontDisplay}}>
              Side-by-Side Player Comparison
            </h2>
            <p
              className="text-[11px] sm:text-xs mt-0.5"
              style={{color: THEME.inkSecondary}}>
              Tap either slot to scout and compare any PLB player, Rival, Free
              Agent, or Prospect in Franchise Credits (CR).
            </p>
          </div>
          {isMixedRoles && (
            <div
              role="group"
              aria-label="Attribute Comparison Mode"
              className="inline-flex items-center p-0.5 rounded-xl border shrink-0"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
              }}>
              {(['HITTER', 'PITCHER'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setToolViewMode(m);
                  }}
                  className="px-2.5 py-1 min-h-[32px] rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap"
                  style={{
                    backgroundColor:
                      activeToolMode === m ? userPal.badgeBg : 'transparent',
                    color:
                      activeToolMode === m
                        ? getContrastText(userPal.badgeBg)
                        : THEME.inkSecondary,
                  }}>
                  {m === 'HITTER' ? 'Hitter Tools' : 'Pitcher Tools'}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Clickable Slot A | ⇄ Swap | Clickable Slot B */}
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5 sm:gap-2.5">
          <button
            type="button"
            data-testid="compare-slot-a-btn"
            onClick={() => openSelector('A')}
            className="min-h-[44px] px-2.5 sm:px-3 py-1.5 rounded-xl border text-left flex items-center justify-between gap-1.5 hover:bg-[#1A2838] transition-colors min-w-0"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderStrong,
            }}>
            <div className="min-w-0">
              <div
                className="text-[9px] font-mono font-bold uppercase tracking-wider"
                style={{color: THEME.emerald}}>
                Player A · Tap to Pick
              </div>
              <div className="text-xs sm:text-sm font-bold truncate">
                {profileA.player.name}
              </div>
            </div>
            <span
              className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border shrink-0"
              style={{
                backgroundColor: THEME.cardBg,
                borderColor: THEME.borderHairline,
                color: THEME.inkSecondary,
              }}>
              {profileA.team?.code ?? (profileA.isDraft ? 'DRF' : 'FA')}
            </span>
          </button>

          <button
            type="button"
            data-testid="compare-swap-btn"
            onClick={() => {
              gameAudio.playCrispClick();
              onSwapSlots(profileA.player.id, profileB.player.id);
            }}
            aria-label="Swap Player A and Player B"
            title="Swap sides"
            className="min-w-[44px] min-h-[44px] px-2.5 rounded-xl border font-mono text-sm font-extrabold flex items-center justify-center hover:bg-[#1C2C3D] transition-colors shrink-0"
            style={{
              backgroundColor: THEME.headerBg,
              borderColor: THEME.borderStrong,
              color: userPal.accentColor,
            }}>
            ⇄
          </button>

          <button
            type="button"
            data-testid="compare-slot-b-btn"
            onClick={() => openSelector('B')}
            className="min-h-[44px] px-2.5 sm:px-3 py-1.5 rounded-xl border text-left flex items-center justify-between gap-1.5 hover:bg-[#1A2838] transition-colors min-w-0"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderStrong,
            }}>
            <div className="min-w-0">
              <div
                className="text-[9px] font-mono font-bold uppercase tracking-wider"
                style={{color: THEME.infoText}}>
                Player B · Tap to Pick
              </div>
              <div className="text-xs sm:text-sm font-bold truncate">
                {profileB.player.name}
              </div>
            </div>
            <span
              className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border shrink-0"
              style={{
                backgroundColor: THEME.cardBg,
                borderColor: THEME.borderHairline,
                color: THEME.inkSecondary,
              }}>
              {profileB.team?.code ?? (profileB.isDraft ? 'DRF' : 'FA')}
            </span>
          </button>
        </div>
      </section>

      {/* =====================================================================
          2. HEADER & BIO IDENTITY CARDS (SIDE-BY-SIDE PORTRAIT-FIRST)
          ===================================================================== */}
      <section
        className="grid grid-cols-2 gap-2 sm:gap-3"
        data-testid="compare-bio-section">
        {renderBioCard(profileA, profileB, 'A')}
        {renderBioCard(profileB, profileA, 'B')}
      </section>

      {/* =====================================================================
          3. CONTRACT & VALUE / SURPLUS SECTION (STRICTLY M CR / K CR)
          ===================================================================== */}
      <section
        data-testid="compare-contract-section"
        className="rounded-2xl border overflow-hidden shadow-lg"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderHairline,
        }}>
        <div
          className="px-3 sm:px-4 py-2 border-b flex flex-wrap items-center justify-between gap-1.5"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <span className="text-xs font-extrabold uppercase tracking-wider">
            Contract &amp; Surplus Value (CR)
          </span>
          <span
            className="text-[10px] font-mono"
            style={{color: THEME.inkMuted}}>
            Fair Value (OVR · Age · WAR) vs Salary
          </span>
        </div>

        <div className="divide-y divide-[#223142] text-xs font-mono tabular-nums">
          {/* Annual Salary Row */}
          <div className="grid grid-cols-[minmax(0,1fr)_82px_minmax(0,1fr)] sm:grid-cols-[minmax(0,1fr)_116px_minmax(0,1fr)] items-center px-2.5 sm:px-4 py-2 gap-1.5">
            <div className="text-right font-bold min-w-0 truncate">
              {profileA.contract.salaryDisplay}
            </div>
            <div
              className="text-center text-[10px] uppercase tracking-wider font-bold"
              style={{color: THEME.inkMuted}}>
              Salary
            </div>
            <div className="text-left font-bold min-w-0 truncate">
              {profileB.contract.salaryDisplay}
            </div>
          </div>

          {/* Years Remaining Row */}
          <div className="grid grid-cols-[minmax(0,1fr)_82px_minmax(0,1fr)] sm:grid-cols-[minmax(0,1fr)_116px_minmax(0,1fr)] items-center px-2.5 sm:px-4 py-2 gap-1.5">
            <div
              className="text-right font-semibold min-w-0 truncate"
              style={{color: THEME.inkSecondary}}>
              {profileA.contract.yearsDisplay}
            </div>
            <div
              className="text-center text-[10px] uppercase tracking-wider font-bold"
              style={{color: THEME.inkMuted}}>
              Term
            </div>
            <div
              className="text-left font-semibold min-w-0 truncate"
              style={{color: THEME.inkSecondary}}>
              {profileB.contract.yearsDisplay}
            </div>
          </div>

          {/* Contract Value / Surplus Row */}
          <div className="grid grid-cols-[minmax(0,1fr)_82px_minmax(0,1fr)] sm:grid-cols-[minmax(0,1fr)_116px_minmax(0,1fr)] items-center px-2.5 sm:px-4 py-2.5 gap-1.5">
            <div className="flex flex-col items-end gap-1 min-w-0">
              <span
                data-testid="compare-surplus-a"
                className="font-extrabold text-xs sm:text-sm"
                style={{
                  color:
                    profileA.contract.surplusM > 0.05
                      ? '#34D399'
                      : profileA.contract.surplusM < -0.05
                        ? THEME.crimson
                        : THEME.inkPrimary,
                  textDecoration:
                    surplusWinner === 'A' ? 'underline' : undefined,
                  textUnderlineOffset: '3px',
                }}>
                {formatCreditsM(profileA.contract.surplusM, true)}
              </span>
              <span
                className="px-1.5 py-0.5 rounded border text-[9.5px] font-bold leading-none whitespace-nowrap"
                style={{
                  backgroundColor: profileA.contract.tierBg,
                  borderColor: profileA.contract.tierBorder,
                  color: profileA.contract.tierColor,
                }}>
                {profileA.contract.tierLabel}
              </span>
            </div>

            <div className="text-center">
              <div
                className="text-[10px] uppercase tracking-wider font-bold leading-tight"
                style={{color: THEME.inkMuted}}>
                Surplus
              </div>
              <div
                className="text-[9px] font-normal mt-0.5"
                style={{color: THEME.inkMuted}}>
                Value
              </div>
            </div>

            <div className="flex flex-col items-start gap-1 min-w-0">
              <span
                data-testid="compare-surplus-b"
                className="font-extrabold text-xs sm:text-sm"
                style={{
                  color:
                    profileB.contract.surplusM > 0.05
                      ? '#34D399'
                      : profileB.contract.surplusM < -0.05
                        ? THEME.crimson
                        : THEME.inkPrimary,
                  textDecoration:
                    surplusWinner === 'B' ? 'underline' : undefined,
                  textUnderlineOffset: '3px',
                }}>
                {formatCreditsM(profileB.contract.surplusM, true)}
              </span>
              <span
                className="px-1.5 py-0.5 rounded border text-[9.5px] font-bold leading-none whitespace-nowrap"
                style={{
                  backgroundColor: profileB.contract.tierBg,
                  borderColor: profileB.contract.tierBorder,
                  color: profileB.contract.tierColor,
                }}>
                {profileB.contract.tierLabel}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          4. CORE ATTRIBUTES (MIRROR BARS + EXACT +/- DELTA)
          ===================================================================== */}
      <section
        data-testid="compare-attributes-section"
        className="rounded-2xl border overflow-hidden shadow-lg"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderHairline,
        }}>
        <div
          className="px-3 sm:px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <span className="text-xs font-extrabold uppercase tracking-wider">
            Core {activeToolMode === 'HITTER' ? 'Hitter' : 'Pitcher'} Attributes
          </span>
          <span
            className="text-[10px] font-mono"
            style={{color: THEME.inkMuted}}>
            Emerald = Edge · Slate = Trailing
          </span>
        </div>

        {(profileA.isUnscoutedDraft || profileB.isUnscoutedDraft) && (
          <div
            className="px-3 py-1.5 border-b text-[11px] flex items-center gap-1.5"
            style={{
              backgroundColor: THEME.infoBg,
              borderColor: THEME.infoBorder,
              color: THEME.infoText,
            }}>
            <Info size={13} className="shrink-0" />
            <span>
              Unscouted Draft Prospects hide exact tools — scout or interview in
              the Draft Room to unlock full ratings.
            </span>
          </div>
        )}

        <div className="p-2.5 sm:p-3.5 space-y-2.5">
          {attributeRows.map((row) => {
            const bothKnown = row.valA !== null && row.valB !== null;
            const diff = bothKnown ? row.valA! - row.valB! : 0;
            const aWins = bothKnown && diff > 0;
            const bWins = bothKnown && diff < 0;
            const isTie = bothKnown && diff === 0;

            const pctA =
              row.valA !== null
                ? Math.max(8, Math.min(100, Math.round(row.valA)))
                : 0;
            const pctB =
              row.valB !== null
                ? Math.max(8, Math.min(100, Math.round(row.valB)))
                : 0;

            return (
              <div
                key={row.key}
                data-testid={`compare-attr-${row.key}`}
                className="grid grid-cols-[minmax(0,1fr)_82px_minmax(0,1fr)] sm:grid-cols-[minmax(0,1fr)_116px_minmax(0,1fr)] items-center gap-1.5 sm:gap-2.5">
                {/* Player A (Left side, mirror bar growing inward toward center) */}
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center justify-end gap-1.5 font-mono text-xs tabular-nums">
                    {aWins && (
                      <span
                        className="px-1 py-[1px] rounded text-[9.5px] font-extrabold leading-none"
                        style={{
                          backgroundColor: THEME.emeraldSoft,
                          color: '#34D399',
                        }}>
                        +{diff}
                      </span>
                    )}
                    {row.subA && (
                      <span
                        className="hidden sm:inline text-[10px]"
                        style={{color: THEME.inkMuted}}>
                        {row.subA}
                      </span>
                    )}
                    <span
                      className={`font-extrabold ${
                        aWins
                          ? 'text-emerald-300'
                          : bWins
                            ? 'text-slate-400'
                            : 'text-slate-200'
                      }`}>
                      {row.valA !== null ? row.valA : '??'}
                    </span>
                  </div>
                  <div
                    className="w-full h-2.5 rounded-full overflow-hidden flex justify-end"
                    style={{backgroundColor: '#0E1722'}}>
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${pctA}%`,
                        background: aWins
                          ? 'linear-gradient(90deg, #F59E0B 0%, #10B981 100%)'
                          : bWins
                            ? 'rgba(100, 116, 139, 0.55)'
                            : '#64748B',
                      }}
                    />
                  </div>
                </div>

                {/* Center Attribute Label */}
                <div className="text-center min-w-0">
                  <div
                    className="text-[10px] sm:text-[11px] font-mono font-bold uppercase tracking-tight leading-tight truncate"
                    style={{color: THEME.inkSecondary}}>
                    {row.label}
                  </div>
                  {isTie && (
                    <div
                      className="text-[8.5px] font-mono font-bold uppercase"
                      style={{color: THEME.inkMuted}}>
                      TIE
                    </div>
                  )}
                </div>

                {/* Player B (Right side, mirror bar growing outward from center) */}
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center justify-start gap-1.5 font-mono text-xs tabular-nums">
                    <span
                      className={`font-extrabold ${
                        bWins
                          ? 'text-emerald-300'
                          : aWins
                            ? 'text-slate-400'
                            : 'text-slate-200'
                      }`}>
                      {row.valB !== null ? row.valB : '??'}
                    </span>
                    {row.subB && (
                      <span
                        className="hidden sm:inline text-[10px]"
                        style={{color: THEME.inkMuted}}>
                        {row.subB}
                      </span>
                    )}
                    {bWins && (
                      <span
                        className="px-1 py-[1px] rounded text-[9.5px] font-extrabold leading-none"
                        style={{
                          backgroundColor: THEME.emeraldSoft,
                          color: '#34D399',
                        }}>
                        +{Math.abs(diff)}
                      </span>
                    )}
                  </div>
                  <div
                    className="w-full h-2.5 rounded-full overflow-hidden flex justify-start"
                    style={{backgroundColor: '#0E1722'}}>
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${pctB}%`,
                        background: bWins
                          ? 'linear-gradient(90deg, #10B981 0%, #F59E0B 100%)'
                          : aWins
                            ? 'rgba(100, 116, 139, 0.55)'
                            : '#64748B',
                      }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* =====================================================================
          5. SEASON & CAREER STATS COMPARISON TOGGLE
          ===================================================================== */}
      <section
        data-testid="compare-stats-section"
        className="rounded-2xl border overflow-hidden shadow-lg"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderHairline,
        }}>
        <div
          className="px-3 sm:px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <span className="text-xs font-extrabold uppercase tracking-wider">
            {activeToolMode === 'HITTER' ? 'Batting' : 'Pitching'} Production
          </span>

          <div
            role="tablist"
            aria-label="Season vs Career Stats"
            className="inline-flex items-center p-0.5 rounded-xl border"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
            }}>
            {(
              [
                {id: 'SEASON', label: 'Current Season Stats'},
                {id: 'CAREER', label: 'Career Stats'},
              ] as const
            ).map((tab) => {
              const active = statScope === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`compare-stats-toggle-${tab.id.toLowerCase()}`}
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setStatScope(tab.id);
                  }}
                  className="px-2.5 py-1 min-h-[32px] rounded-lg text-[10.5px] sm:text-xs font-bold transition-colors whitespace-nowrap"
                  style={{
                    backgroundColor: active ? userPal.badgeBg : 'transparent',
                    color: active
                      ? getContrastText(userPal.badgeBg)
                      : THEME.inkSecondary,
                  }}>
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="divide-y divide-[#223142] font-mono text-xs sm:text-sm tabular-nums">
          {statRows.map((row) => {
            const bothHave = row.numA !== null && row.numB !== null;
            let aLeads = false;
            let bLeads = false;
            if (bothHave && Math.abs(row.numA! - row.numB!) > 0.0005) {
              if (row.lowerIsBetter) {
                aLeads = row.numA! < row.numB!;
                bLeads = row.numB! < row.numA!;
              } else {
                aLeads = row.numA! > row.numB!;
                bLeads = row.numB! > row.numA!;
              }
            }

            return (
              <div
                key={row.key}
                data-testid={`compare-stat-${row.key.toLowerCase()}`}
                className="grid grid-cols-[minmax(0,1fr)_82px_minmax(0,1fr)] sm:grid-cols-[minmax(0,1fr)_116px_minmax(0,1fr)] items-center px-3 sm:px-4 py-2 gap-1.5">
                <div
                  className={`text-right font-bold truncate ${
                    aLeads
                      ? 'text-emerald-300'
                      : bLeads
                        ? 'text-slate-400'
                        : 'text-slate-200'
                  }`}>
                  {aLeads && (
                    <span
                      className="inline-block w-1.5 h-1.5 rounded-full mr-1.5 align-middle"
                      style={{backgroundColor: THEME.gold}}
                    />
                  )}
                  {row.dispA}
                </div>

                <div className="text-center">
                  <span
                    className="text-[10.5px] font-bold uppercase tracking-wider"
                    style={{color: THEME.inkMuted}}>
                    {row.label}
                  </span>
                </div>

                <div
                  className={`text-left font-bold truncate ${
                    bLeads
                      ? 'text-emerald-300'
                      : aLeads
                        ? 'text-slate-400'
                        : 'text-slate-200'
                  }`}>
                  {row.dispB}
                  {bLeads && (
                    <span
                      className="inline-block w-1.5 h-1.5 rounded-full ml-1.5 align-middle"
                      style={{backgroundColor: THEME.gold}}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* =====================================================================
          6. FRONT OFFICE COMPARISON VERDICT & DIRECT QUICK ACTIONS
          ===================================================================== */}
      <section
        data-testid="front-office-comparison-verdict"
        className="rounded-2xl border p-3.5 sm:p-4 shadow-lg space-y-3"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.goldBorder,
        }}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Trophy size={15} color={THEME.gold} className="shrink-0" />
            <h3
              className="text-sm sm:text-base font-extrabold uppercase tracking-wider truncate"
              style={{
                fontFamily: THEME.fontDisplay,
                color: THEME.gold,
              }}>
              FRONT OFFICE COMPARISON VERDICT
            </h3>
          </div>
          <span
            className="text-[10px] font-mono font-bold px-2 py-0.5 rounded border shrink-0"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
              color: THEME.inkSecondary,
            }}>
            Scouting Desk
          </span>
        </div>

        <p
          data-testid="comparison-verdict-text"
          className="text-xs sm:text-sm leading-relaxed"
          style={{color: THEME.inkPrimary}}>
          {verdictText}
        </p>

        {actionToast && (
          <div
            data-testid="compare-action-toast"
            className="rounded-xl border px-3 py-2 text-xs font-bold flex items-center justify-between gap-2"
            style={{
              backgroundColor:
                actionToast.tone === 'emerald'
                  ? THEME.emeraldSoft
                  : THEME.crimsonSoft,
              borderColor:
                actionToast.tone === 'emerald'
                  ? THEME.emeraldBorder
                  : THEME.crimsonBorder,
              color:
                actionToast.tone === 'emerald' ? THEME.emerald : THEME.crimson,
            }}>
            <span>{actionToast.text}</span>
            <button
              type="button"
              onClick={() => setActionToast(null)}
              aria-label="Dismiss notification"
              className="p-0.5">
              <X size={13} />
            </button>
          </div>
        )}

        {/* Direct Quick-Action Buttons */}
        <div className="pt-1 flex flex-wrap items-center gap-2">
          {canSwapInLineup && (
            <button
              type="button"
              data-testid="compare-action-swap-lineup"
              onClick={() => {
                const res = onSwapInLineup(
                  profileA.player.id,
                  profileB.player.id,
                );
                setActionToast({
                  tone: res.ok ? 'emerald' : 'crimson',
                  text: res.message,
                });
              }}
              className="min-h-[42px] px-3.5 py-2 rounded-xl font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-opacity hover:opacity-95"
              style={{
                backgroundColor: THEME.emerald,
                color: '#0A1118',
              }}>
              <Zap size={14} />
              <span>{swapButtonLabel}</span>
            </button>
          )}

          {renderQuickActionsForSide(profileA, profileB)}
          {renderQuickActionsForSide(profileB, profileA)}

          {/* Always allow inspecting full cards or picking another player */}
          <button
            type="button"
            onClick={() => openSelector('B')}
            className="min-h-[42px] px-3 py-2 rounded-xl border text-xs font-bold hover:bg-[#1C2C3D] transition-colors flex items-center justify-center gap-1.5"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderStrong,
              color: THEME.inkPrimary,
            }}>
            <Activity size={13} />
            <span>Pick Player B</span>
          </button>
        </div>
      </section>

      {/* =====================================================================
          7. FAST TWO-TAP PLAYER SELECTOR MODAL (PORTRAIT & SHORT-LANDSCAPE SAFE)
          ===================================================================== */}
      {selectingSlot && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Select Player ${selectingSlot}`}
          data-playground-modal="true"
          data-testid="compare-player-selector-modal"
          className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-[2px]"
          onClick={() => setSelectingSlot(null)}>
          <div
            className="w-[calc(100vw-1rem)] max-w-xl max-h-[85dvh] flex flex-col overflow-hidden rounded-2xl border shadow-2xl"
            style={{
              backgroundColor: THEME.cardBg,
              borderColor: THEME.borderStrong,
              color: THEME.inkPrimary,
            }}
            onClick={(e) => e.stopPropagation()}>
            {/* Modal Header */}
            <div
              className="px-3.5 py-2.5 border-b flex items-center justify-between gap-2 shrink-0"
              style={{
                backgroundColor: THEME.headerBg,
                borderColor: THEME.borderHairline,
              }}>
              <div className="min-w-0">
                <h3
                  className="text-base sm:text-lg font-extrabold uppercase tracking-tight leading-none"
                  style={{fontFamily: THEME.fontDisplay}}>
                  Select Player {selectingSlot}
                </h3>
                <p
                  className="text-[11px] font-mono mt-0.5 truncate"
                  style={{color: THEME.inkSecondary}}>
                  Tap any player to assign immediately
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectingSlot(null)}
                aria-label="Close Player Selector"
                className="min-w-[40px] min-h-[40px] rounded-xl border flex items-center justify-center hover:bg-[#1C2C3D] shrink-0"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderHairline,
                  color: THEME.inkPrimary,
                }}>
                <X size={18} />
              </button>
            </div>

            {/* Source Filter Pills + Search + Position + Team Dropdown */}
            <div
              className="px-3 py-2.5 border-b space-y-2 shrink-0"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
              }}>
              {/* Source Filter Pills */}
              <div className="flex items-center gap-1 overflow-x-auto overscroll-x-contain touch-auto pb-0.5">
                {(
                  [
                    {id: 'MY_ROSTER', label: 'My Roster'},
                    {id: 'ALL_PLB', label: 'All PLB'},
                    {id: 'RIVALS', label: 'Rivals / Trade Block'},
                    {id: 'FREE_AGENTS', label: 'Free Agents'},
                    ...(draftProspectsActive
                      ? [
                          {
                            id: 'DRAFT_PROSPECTS' as CompareSourceFilter,
                            label: 'Draft Prospects',
                          },
                        ]
                      : []),
                  ] as Array<{id: CompareSourceFilter; label: string}>
                ).map((src) => {
                  const active = sourceFilter === src.id;
                  return (
                    <button
                      key={src.id}
                      type="button"
                      data-testid={`compare-source-${src.id.toLowerCase()}`}
                      onClick={() => {
                        gameAudio.playCrispClick();
                        setSourceFilter(src.id);
                        if (
                          src.id === 'FREE_AGENTS' ||
                          src.id === 'DRAFT_PROSPECTS' ||
                          src.id === 'MY_ROSTER'
                        ) {
                          setTeamFilter('ALL');
                        }
                      }}
                      className="px-2.5 py-1.5 min-h-[34px] rounded-lg border text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors"
                      style={{
                        backgroundColor: active
                          ? userPal.badgeBg
                          : THEME.cardBg,
                        color: active
                          ? getContrastText(userPal.badgeBg)
                          : THEME.inkSecondary,
                        borderColor: active
                          ? userPal.accentColor
                          : THEME.borderHairline,
                      }}>
                      {src.label}
                    </button>
                  );
                })}
              </div>

              {/* Search Input + Team Dropdown */}
              <div
                className={`grid grid-cols-1 ${
                  sourceFilter === 'ALL_PLB' || sourceFilter === 'RIVALS'
                    ? 'sm:grid-cols-[minmax(0,1fr)_175px]'
                    : ''
                } gap-1.5`}>
                <input
                  type="text"
                  data-testid="compare-search-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search player name or team..."
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border text-xs sm:text-sm font-medium focus:outline-none"
                  style={{
                    backgroundColor: THEME.cardBg,
                    borderColor: THEME.borderStrong,
                    color: THEME.inkPrimary,
                  }}
                />
                {(sourceFilter === 'ALL_PLB' || sourceFilter === 'RIVALS') && (
                  <select
                    aria-label="Filter by PLB Club"
                    data-testid="compare-team-filter"
                    value={teamFilter}
                    onChange={(e) => setTeamFilter(e.target.value)}
                    className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-bold focus:outline-none"
                    style={{
                      backgroundColor: THEME.cardBg,
                      borderColor: THEME.borderStrong,
                      color: THEME.inkPrimary,
                    }}>
                    <option value="ALL">All 30 PLB Clubs</option>
                    {sortedTeams
                      .filter(
                        (t) =>
                          sourceFilter !== 'RIVALS' ||
                          t.id !== season.userTeamId,
                      )
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.code} — {t.city} {t.mascot}
                        </option>
                      ))}
                  </select>
                )}
              </div>

              {/* Position Filter Pills */}
              <div className="flex items-center gap-1 overflow-x-auto overscroll-x-contain touch-auto pb-0.5">
                {COMPARE_POSITIONS.map((pos) => {
                  const active = posFilter === pos;
                  return (
                    <button
                      key={pos}
                      type="button"
                      data-testid={`compare-pos-${pos.toLowerCase()}`}
                      onClick={() => {
                        gameAudio.playCrispClick();
                        setPosFilter(pos);
                      }}
                      className="px-2 py-1 min-h-[30px] rounded-md border text-[10px] font-mono font-bold whitespace-nowrap shrink-0 transition-colors"
                      style={{
                        backgroundColor: active ? THEME.emerald : THEME.cardBg,
                        color: active ? '#0A1118' : THEME.inkSecondary,
                        borderColor: active
                          ? THEME.emerald
                          : THEME.borderHairline,
                      }}>
                      {pos}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Scrollable Candidate List */}
            <div className="flex-1 min-h-0 overflow-y-auto touch-auto divide-y divide-[#223142]">
              {filteredCandidates.length === 0 ? (
                <div
                  className="p-6 text-center text-xs"
                  style={{color: THEME.inkMuted}}>
                  No players match your current filters.
                </div>
              ) : (
                filteredCandidates.map((cand) => {
                  const p = cand.player;
                  const t = cand.team;
                  const pal = t ? resolveTeamPalette(t) : null;
                  const isDraft = cand.source === 'DRAFT_PROSPECTS';
                  const isFa = cand.source === 'FREE_AGENTS';
                  const headScout =
                    season.teams[season.userTeamId]?.staff?.headScout;
                  const ovrText = isDraft
                    ? getProspectScoutingView(p, headScout).ovrDisplay
                    : String(
                        getScoutedPlayerView(
                          p,
                          headScout,
                          cand.source === 'MY_ROSTER' && p.level === 'PLB'
                            ? 'OWN_PLB'
                            : cand.source === 'MY_ROSTER'
                              ? 'OWN_MILB'
                              : 'EXTERNAL',
                        ).overall.displayed,
                      );
                  const salaryText = isDraft
                    ? '0.8M CR'
                    : formatSalaryM(p.contract?.salary ?? 0.8);

                  return (
                    <button
                      key={p.id}
                      type="button"
                      data-testid={`compare-candidate-${p.id}`}
                      onClick={() => {
                        gameAudio.playConfirmSelect();
                        onChangeSlot(
                          selectingSlot,
                          p.id,
                          selectingSlot === 'A'
                            ? profileB.player.id
                            : profileA.player.id,
                        );
                        setSelectingSlot(null);
                      }}
                      className="w-full px-3 py-2 text-left flex items-center justify-between gap-2 hover:bg-[#182636] transition-colors">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        {/* Team / FA / DRAFT Badge */}
                        <span
                          className="min-w-[44px] px-1.5 py-1 rounded-md border text-[10px] font-mono font-bold text-center shrink-0 inline-flex items-center justify-center gap-1"
                          style={{
                            backgroundColor: isDraft
                              ? THEME.emeraldSoft
                              : isFa
                                ? THEME.goldSoft
                                : THEME.surfaceRecessed,
                            borderColor: isDraft
                              ? THEME.emeraldBorder
                              : isFa
                                ? THEME.goldBorder
                                : pal
                                  ? `${pal.accentColor}55`
                                  : THEME.borderHairline,
                            color: isDraft
                              ? THEME.emerald
                              : isFa
                                ? THEME.gold
                                : THEME.inkPrimary,
                          }}>
                          {pal && (
                            <span
                              className="w-1.5 h-1.5 rounded-full shrink-0"
                              style={{backgroundColor: pal.badgeBg}}
                            />
                          )}
                          <span>{t ? t.code : isDraft ? 'DRAFT' : 'FA'}</span>
                        </span>

                        <span
                          className="w-7 text-center text-[10px] font-mono font-bold shrink-0"
                          style={{color: THEME.inkSecondary}}>
                          {p.position}
                        </span>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-bold text-xs sm:text-sm truncate">
                              {p.name}
                            </span>
                            {p.level === 'MILB' && (
                              <span
                                className="px-1 py-0.5 rounded text-[8.5px] font-mono font-bold shrink-0"
                                style={{
                                  backgroundColor: THEME.infoBg,
                                  color: THEME.infoText,
                                }}>
                                MiLB
                              </span>
                            )}
                          </div>
                          <div
                            className="text-[10px] font-mono tabular-nums flex items-center gap-2"
                            style={{color: THEME.inkMuted}}>
                            <span>Age {p.age}</span>
                            <span>{salaryText}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <FanSentimentIconBadge player={p} size="xs" />
                        <span
                          className="min-w-[38px] text-center px-1.5 py-0.5 rounded border font-mono text-xs font-extrabold tabular-nums"
                          style={{
                            backgroundColor: THEME.surfaceRecessed,
                            borderColor: THEME.borderStrong,
                            color: THEME.inkPrimary,
                          }}>
                          {ovrText}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
