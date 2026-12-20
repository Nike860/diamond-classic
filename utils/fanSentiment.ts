import type {
  Player,
  SeasonState,
  StaffMember,
  StaffRole,
  Team,
} from '../baseballTypes';

export type FanSentimentTierId =
  | 'BELOVED'
  | 'LIKED'
  | 'DIVISIVE'
  | 'PUBLIC_ENEMY';

export interface FanSentimentTierSpec {
  id: FanSentimentTierId;
  label: string;
  shortLabel: string;
  color: string;
  accentColor: string;
  bg: string;
  border: string;
  barColor: string;
}

export function clampFanSentiment(val: number): number {
  if (!Number.isFinite(val)) return 60;
  return Math.round(Math.max(0, Math.min(100, val)));
}

export function getFanSentimentTier(score: number): FanSentimentTierSpec {
  const s = clampFanSentiment(score);
  if (s >= 80) {
    return {
      id: 'BELOVED',
      label: 'Fan Favorite / Beloved',
      shortLabel: 'Fan Favorite',
      color: '#34D399',
      accentColor: '#FDA4AF',
      bg: 'rgba(16, 185, 129, 0.16)',
      border: 'rgba(253, 164, 175, 0.55)',
      barColor: '#10B981',
    };
  }
  if (s >= 55) {
    return {
      id: 'LIKED',
      label: 'Liked / Supported',
      shortLabel: 'Liked',
      color: '#38BDF8',
      accentColor: '#7DD3FC',
      bg: 'rgba(56, 189, 248, 0.15)',
      border: 'rgba(56, 189, 248, 0.42)',
      barColor: '#38BDF8',
    };
  }
  if (s >= 30) {
    return {
      id: 'DIVISIVE',
      label: 'Divisive / On Thin Ice',
      shortLabel: 'Divisive',
      color: '#F59E0B',
      accentColor: '#FCD34D',
      bg: 'rgba(245, 158, 11, 0.15)',
      border: 'rgba(245, 158, 11, 0.42)',
      barColor: '#F59E0B',
    };
  }
  return {
    id: 'PUBLIC_ENEMY',
    label: 'Public Enemy / Booed at Home',
    shortLabel: 'Booed at Home',
    color: '#F87171',
    accentColor: '#FCA5A5',
    bg: 'rgba(248, 113, 113, 0.18)',
    border: 'rgba(248, 113, 113, 0.48)',
    barColor: '#F87171',
  };
}

function deterministicHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Computes a realistic starting Fan Sentiment (0..100) for a single player
 * based on age, homegrown status, production/OVR vs salary (CR), and accolades.
 */
export function computeStartingPlayerFanSentiment(player: Player): number {
  const hash = deterministicHash(player.id || player.name);
  const jitter = (hash % 11) - 5; // -5..+5
  const salary = player.contract?.salary ?? 1.0;

  let score = 62 + jitter;

  if (player.level === 'DRAFT') {
    return clampFanSentiment(60 + Math.round((player.potential - 70) * 0.6));
  }

  if (player.level === 'MILB') {
    score = 66 + Math.round((player.potential - 72) * 0.55) + jitter;
    if (player.age <= 22) score += 4;
    return clampFanSentiment(score);
  }

  // Youth / homegrown excitement
  if (player.isHomegrown || player.age <= 24) {
    score += 10;
    if (player.potential >= 80) score += 6;
  }

  // Talent & star appeal
  if (player.overall >= 84) score += 16;
  else if (player.overall >= 78) score += 9;
  else if (player.overall >= 72) score += 3;
  else if (player.overall <= 62) score -= 5;

  if (player.isAllStar) score += 8;

  // Salary vs. rating expectations (aging overpaid veterans draw scrutiny)
  if (player.age >= 31 && salary >= 9.0 && player.overall <= 72) {
    score -= 22;
  } else if (player.age >= 30 && salary >= 6.5 && player.overall <= 68) {
    score -= 16;
  } else if (salary <= 2.2 && player.overall >= 65) {
    score += 7;
  }

  if (player.badContractFlag) {
    score -= 18;
  }

  return clampFanSentiment(score);
}

export function getSafeFanSentiment(player: Player | null | undefined): number {
  if (!player) return 60;
  if (
    typeof player.fanSentiment === 'number' &&
    Number.isFinite(player.fanSentiment)
  ) {
    return clampFanSentiment(player.fanSentiment);
  }
  return computeStartingPlayerFanSentiment(player);
}

export function getSafePlayerMorale(player: Player | null | undefined): number {
  if (!player) return 65;
  if (typeof player.morale === 'number' && Number.isFinite(player.morale)) {
    return Math.round(Math.max(0, Math.min(100, player.morale)));
  }
  const hash = deterministicHash(`mor_${player.id || player.name}`);
  return 58 + (hash % 18); // 58..75
}

export function isFanFavoritePlayer(player: Player | null | undefined): boolean {
  return getSafeFanSentiment(player) >= 80;
}

export function isPublicEnemyPlayer(player: Player | null | undefined): boolean {
  return getSafeFanSentiment(player) < 30;
}

export function applyPlayerFanSentimentDelta(
  player: Player | null | undefined,
  delta: number,
): number {
  if (!player || delta === 0) return 0;
  const before = getSafeFanSentiment(player);
  const after = clampFanSentiment(before + delta);
  player.fanSentiment = after;
  return after - before;
}

export function getPlayerFanSentimentContextNote(player: Player): string {
  const score = getSafeFanSentiment(player);
  const salary = player.contract?.salary ?? 1.0;

  if (score >= 80) {
    if (player.isHomegrown || player.age <= 25) {
      return 'Beloved homegrown Fan Favorite — boosts home ticket & merch sales.';
    }
    return 'Beloved by hometown fans — drives home attendance & merch revenue.';
  }
  if (score >= 55) {
    if (player.age <= 24) {
      return 'Promising young favorite — fans rally behind his upside.';
    }
    return 'Well-supported by home fans — steady positive reception at the ballpark.';
  }
  if (score >= 30) {
    if (player.badContractFlag || (salary >= 8.5 && player.age >= 30)) {
      return 'Divisive veteran contract — fans expect far more production for his CR salary.';
    }
    return 'Divisive in the stands — needs clutch hits or clean outings to win back trust.';
  }
  if (player.badContractFlag || salary >= 8.0) {
    return 'Booed at home — overpaid slump has turned the hometown crowd hostile.';
  }
  return 'Public enemy at home — home fans jeer his plate appearances & strikeouts.';
}

export function getPlayerMoraleContextNote(player: Player): string {
  const m = getSafePlayerMorale(player);
  if (m >= 80) return 'Thrilled with his role, pay & clubhouse standing.';
  if (m >= 60) return 'Content in the locker room and focused on competing.';
  if (m >= 40) return 'Restless — sensitive to playing time, fines & contract talks.';
  return 'Frustrated with front-office decisions — clubhouse tension risk.';
}

/**
 * Assigns authentic starting Fan Sentiment across a club's active 25-man & minor
 * league rosters, guaranteeing live contrast across all 4 tiers (at least 1–2
 * Beloved Fan Favorites >= 80%, Liked call-ups 58–75%, Divisive vets 32–52%,
 * and 1–2 struggling high-salary veterans around 22–28% Booed at Home).
 */
export function initializeTeamFanSentiment(
  team: Team,
  isUserRebuild = false,
): void {
  const roster = team.roster ?? [];

  for (const p of roster) {
    if (typeof p.isHomegrown !== 'boolean') {
      p.isHomegrown = p.age <= 24 || (p.seasonsPlayed ?? 0) <= 2;
    }
    if (typeof p.morale !== 'number' || !Number.isFinite(p.morale)) {
      const h = deterministicHash(`m_${p.id}`);
      p.morale = 56 + (h % 20); // 56..75 personal morale, independent of fans
    }
    if (
      typeof p.fanSentiment !== 'number' ||
      !Number.isFinite(p.fanSentiment)
    ) {
      p.fanSentiment = computeStartingPlayerFanSentiment(p);
    }
  }

  for (const mp of team.minorRoster ?? []) {
    if (typeof mp.isHomegrown !== 'boolean') mp.isHomegrown = true;
    if (typeof mp.morale !== 'number' || !Number.isFinite(mp.morale)) {
      mp.morale = 64 + (deterministicHash(`mm_${mp.id}`) % 16);
    }
    if (
      typeof mp.fanSentiment !== 'number' ||
      !Number.isFinite(mp.fanSentiment)
    ) {
      mp.fanSentiment = computeStartingPlayerFanSentiment(mp);
    }
  }

  // Guarantee authentic 4-tier contrast on the active 25-man roster
  if (roster.length >= 10) {
    // 1. Ensure 2 Beloved Fan Favorites (>= 80%): pick top young/homegrown or star starters
    const favorites = roster.filter((p) => (p.fanSentiment ?? 0) >= 80);
    if (favorites.length < 2) {
      const favCandidates = [...roster]
        .filter((p) => (p.fanSentiment ?? 0) < 80)
        .sort((a, b) => {
          const scoreA =
            (a.lineupSlot !== null || a.role === 'SP' ? 20 : 0) +
            (a.age <= 25 ? 18 : 0) +
            a.potential * 0.4 +
            a.overall * 0.4 -
            (a.contract?.salary ?? 1) * 1.1;
          const scoreB =
            (b.lineupSlot !== null || b.role === 'SP' ? 20 : 0) +
            (b.age <= 25 ? 18 : 0) +
            b.potential * 0.4 +
            b.overall * 0.4 -
            (b.contract?.salary ?? 1) * 1.1;
          return scoreB - scoreA;
        });
      const needed = 2 - favorites.length;
      for (let i = 0; i < Math.min(needed, favCandidates.length); i++) {
        const c = favCandidates[i];
        c.isHomegrown = true;
        c.fanSentiment = 82 + (deterministicHash(c.id) % 7); // 82..88
      }
    }

    // 2. Ensure 1–2 Public Enemy / Booed at Home (< 30%) high-salary aging veterans
    const enemies = roster.filter((p) => (p.fanSentiment ?? 60) < 30);
    if (enemies.length === 0) {
      const vetCandidates = [...roster]
        .filter((p) => (p.fanSentiment ?? 60) < 80)
        .sort((a, b) => {
          const scoreA =
            (a.contract?.salary ?? 1) * 3.2 +
            (a.age >= 31 ? 18 : a.age >= 28 ? 6 : -10) -
            a.overall * 0.65 +
            (a.lineupSlot !== null ? 8 : 0);
          const scoreB =
            (b.contract?.salary ?? 1) * 3.2 +
            (b.age >= 31 ? 18 : b.age >= 28 ? 6 : -10) -
            b.overall * 0.65 +
            (b.lineupSlot !== null ? 8 : 0);
          return scoreB - scoreA;
        });
      const count = isUserRebuild ? 2 : 1;
      for (let i = 0; i < Math.min(count, vetCandidates.length); i++) {
        const v = vetCandidates[i];
        v.fanSentiment = 22 + (deterministicHash(`pe_${v.id}`) % 7); // 22..28
        if ((v.contract?.salary ?? 0) >= 6.5 && v.age >= 30) {
          v.badContractFlag = true;
        }
        // Keep personal morale decoupled from crowd hostility (paid veteran is still okay personally)
        if ((v.morale ?? 65) < 55) {
          v.morale = 64;
        }
      }
    }

    // 3. Ensure at least 2 Divisive / On Thin Ice (30..54%) veterans for balanced contrast
    const divisive = roster.filter(
      (p) => (p.fanSentiment ?? 60) >= 30 && (p.fanSentiment ?? 60) <= 54,
    );
    if (divisive.length < 2) {
      const divCandidates = [...roster]
        .filter(
          (p) => (p.fanSentiment ?? 60) >= 55 && (p.fanSentiment ?? 60) < 80,
        )
        .sort((a, b) => {
          const scoreA = (a.contract?.salary ?? 1) * 2 + a.age - a.overall * 0.4;
          const scoreB = (b.contract?.salary ?? 1) * 2 + b.age - b.overall * 0.4;
          return scoreB - scoreA;
        });
      const needed = 2 - divisive.length;
      for (let i = 0; i < Math.min(needed, divCandidates.length); i++) {
        const d = divCandidates[i];
        d.fanSentiment = 36 + (deterministicHash(`dv_${d.id}`) % 15); // 36..50
      }
    }
  }
}

export function initializeFreeAgentsFanSentiment(freeAgents: Player[]): void {
  for (const fa of freeAgents) {
    if (typeof fa.morale !== 'number' || !Number.isFinite(fa.morale)) {
      fa.morale = 62 + (deterministicHash(`fam_${fa.id}`) % 14);
    }
    if (
      typeof fa.fanSentiment !== 'number' ||
      !Number.isFinite(fa.fanSentiment)
    ) {
      fa.fanSentiment = computeStartingPlayerFanSentiment(fa);
    }
  }
}

/**
 * Non-destructively hydrates `fanSentiment` and `morale` onto all players in an
 * existing `localStorage` save so ZERO saved franchises break.
 */
export function hydrateSeasonFanSentiment(state: SeasonState): SeasonState {
  for (const team of Object.values(state.teams ?? {})) {
    if (!team) continue;
    const missingAny = (team.roster ?? []).some(
      (p) =>
        typeof p.fanSentiment !== 'number' || !Number.isFinite(p.fanSentiment),
    );
    if (missingAny) {
      initializeTeamFanSentiment(team, team.id === state.userTeamId);
    } else {
      for (const p of [...(team.roster ?? []), ...(team.minorRoster ?? [])]) {
        if (typeof p.morale !== 'number' || !Number.isFinite(p.morale)) {
          p.morale = getSafePlayerMorale(p);
        }
        p.fanSentiment = clampFanSentiment(p.fanSentiment ?? 60);
      }
    }
  }
  if (Array.isArray(state.freeAgents)) {
    initializeFreeAgentsFanSentiment(state.freeAgents);
  }
  if (Array.isArray(state.draft?.prospects)) {
    for (const pr of state.draft.prospects) {
      if (
        typeof pr.fanSentiment !== 'number' ||
        !Number.isFinite(pr.fanSentiment)
      ) {
        pr.fanSentiment = computeStartingPlayerFanSentiment(pr);
      }
    }
  }

  hydrateSeasonStaffFanSentiment(state);
  return state;
}

// ============================================================================
// DYNAMIC IN-SEASON, GAME HEROICS & OFF-SEASON FAN SENTIMENT UPDATES
// ============================================================================

export function updateFanSentimentAfterGame(args: {
  team: Team;
  batLines: Array<{
    playerId: string;
    ab: number;
    h: number;
    hr: number;
    rbi: number;
    so: number;
  }>;
  pitchLines: Array<{
    playerId: string;
    outs: number;
    er: number;
    so: number;
    decision: 'W' | 'L' | 'SV' | '';
  }>;
  teamWon: boolean;
  isWalkOff: boolean;
  isShutout: boolean;
  isPostseason: boolean;
}): void {
  const {team, batLines, pitchLines, teamWon, isWalkOff, isShutout, isPostseason} =
    args;
  const byId = new Map(team.roster.map((p) => [p.id, p]));
  const psMult = isPostseason ? 1.5 : 1.0;

  for (const bl of batLines) {
    const p = byId.get(bl.playerId);
    if (!p) continue;
    let delta = 0;

    if (bl.hr >= 2) delta += 5;
    else if (bl.hr === 1 && bl.rbi >= 3) delta += 3;
    else if (bl.h >= 3) delta += 3;
    else if (bl.rbi >= 4) delta += 4;

    if (isWalkOff && teamWon && (bl.rbi >= 1 || bl.hr >= 1)) {
      delta += 4;
    }

    // Rough slump night for high-salary or bad-contract batters draws groans
    const highPay = (p.contract?.salary ?? 0) >= 8.5 || Boolean(p.badContractFlag);
    if (bl.ab >= 4 && bl.h === 0 && bl.so >= 3) {
      delta -= highPay ? 3 : 1;
    }

    if (delta !== 0) {
      applyPlayerFanSentimentDelta(p, Math.round(delta * psMult));
    }
  }

  for (const pl of pitchLines) {
    const p = byId.get(pl.playerId);
    if (!p) continue;
    let delta = 0;

    if (pl.outs >= 21 && pl.er <= 1) {
      delta += isShutout && teamWon ? 6 : 4;
    } else if (pl.so >= 10) {
      delta += 4;
    } else if (pl.decision === 'SV' && pl.er === 0) {
      delta += 2;
    }

    const highPay = (p.contract?.salary ?? 0) >= 8.5 || Boolean(p.badContractFlag);
    if (pl.er >= 5) {
      delta -= highPay ? 4 : 2;
    } else if (pl.decision === 'L' && pl.outs <= 6 && pl.er >= 3) {
      delta -= highPay ? 3 : 2;
    }

    if (delta !== 0) {
      applyPlayerFanSentimentDelta(p, Math.round(delta * psMult));
    }
  }
}

/**
 * Weekly performance-vs-salary (CR) Fan Sentiment sweep across all 30 clubs.
 * Bargain producers climb steadily; high-paid veterans (>= 10M CR/yr or
 * Bad Contract flagged) who slump (OPS < .660 or ERA > 5.00) steadily bleed
 * into Divisive and Public Enemy / Booed at Home.
 */
export function processWeeklyPlayerFanSentiment(state: SeasonState): void {
  if (state.phase !== 'REGULAR') return;
  if (state.currentDayIndex <= 0 || state.currentDayIndex % 7 !== 0) return;

  for (const tid of state.teamOrder) {
    const team = state.teams[tid];
    if (!team) continue;

    for (const p of team.roster) {
      const salary = p.contract?.salary ?? 1.0;
      const isPitcher =
        p.role === 'SP' || p.role === 'RP' || p.role === 'CL';
      let delta = 0;

      if (!isPitcher) {
        const b = p.batting;
        const pa = b.pa > 0 ? b.pa : b.ab + b.bb;
        if (pa >= 25 && b.ab > 0) {
          const singles = Math.max(0, b.h - b.doubles - b.triples - b.hr);
          const slg =
            (singles + 2 * b.doubles + 3 * b.triples + 4 * b.hr) / b.ab;
          const obp = (b.h + b.bb) / Math.max(1, pa);
          const ops = obp + slg;

          if (ops >= 0.88) {
            delta += salary <= 4.0 ? 4 : 3;
          } else if (ops >= 0.78 && salary <= 4.0) {
            delta += 2;
          } else if (ops < 0.66) {
            if (salary >= 10.0 || p.badContractFlag) {
              delta -= p.badContractFlag ? 5 : 4;
            } else if (salary >= 6.5 && p.age >= 30) {
              delta -= 3;
            } else if (ops < 0.59) {
              delta -= 2;
            }
          }
        }
      } else {
        const pt = p.pitching;
        if (pt.outs >= 24) {
          const era = (pt.er * 27) / pt.outs;
          if (era <= 2.95) {
            delta += salary <= 4.0 ? 4 : 3;
          } else if (era <= 3.55 && salary <= 4.0) {
            delta += 2;
          } else if (era > 5.0) {
            if (salary >= 10.0 || p.badContractFlag) {
              delta -= p.badContractFlag ? 5 : 4;
            } else if (salary >= 6.5 && p.age >= 30) {
              delta -= 3;
            } else if (era > 5.85) {
              delta -= 2;
            }
          }
        }
      }

      if (delta !== 0) {
        applyPlayerFanSentimentDelta(p, delta);
      }
    }
  }
}

export function applyAllStarFanSentimentBoost(
  state: SeasonState,
  selectedIds: Set<string>,
): void {
  for (const team of Object.values(state.teams)) {
    for (const p of team.roster) {
      if (selectedIds.has(p.id)) {
        applyPlayerFanSentimentDelta(p, 8);
      }
    }
  }
}

export function applyOffseasonFanSentimentAdjustment(player: Player): void {
  const cur = getSafeFanSentiment(player);
  const anchor = player.badContractFlag ? 38 : player.isHomegrown ? 65 : 58;
  player.fanSentiment = clampFanSentiment(Math.round(cur * 0.85 + anchor * 0.15));
}

// ============================================================================
// HOME ATTENDANCE & MERCHANDISE (CR) ECONOMICS FROM FAN SENTIMENT
// ============================================================================

export interface TeamFanSentimentEconomics {
  fanFavoriteCount: number;
  fanFavoriteNames: string[];
  publicEnemyCount: number;
  publicEnemyNames: string[];
  attendanceDemandBonusPct: number; // e.g. +8 (% points added to fill)
  merchPerFanCr: number; // e.g. +6.0 CR per fan added to concessions/merch
}

export function computeTeamFanSentimentEconomics(
  team: Team,
): TeamFanSentimentEconomics {
  const fanFavorites = team.roster.filter((p) => isFanFavoritePlayer(p));
  const publicEnemiesInActiveRole = team.roster.filter(
    (p) =>
      isPublicEnemyPlayer(p) &&
      (p.lineupSlot !== null || p.role === 'SP' || p.role === 'CL'),
  );

  const favAttendancePct = Math.min(16, fanFavorites.length * 4);
  const enemyAttendanceDragPct = Math.min(
    7.5,
    publicEnemiesInActiveRole.length * 2.5,
  );
  const attendanceDemandBonusPct =
    Math.round((favAttendancePct - enemyAttendanceDragPct) * 10) / 10;

  const favMerchCr = Math.min(12, fanFavorites.length * 3);
  const enemyMerchDragCr = Math.min(3, publicEnemiesInActiveRole.length * 1);
  const merchPerFanCr = Math.round((favMerchCr - enemyMerchDragCr) * 10) / 10;

  return {
    fanFavoriteCount: fanFavorites.length,
    fanFavoriteNames: fanFavorites.map((p) => p.name),
    publicEnemyCount: publicEnemiesInActiveRole.length,
    publicEnemyNames: publicEnemiesInActiveRole.map((p) => p.name),
    attendanceDemandBonusPct,
    merchPerFanCr,
  };
}

// ============================================================================
// COACHING & FRONT OFFICE STAFF FAN SENTIMENT (0–100%) & UNIT-BASED PULSE
// ============================================================================

export type StaffFanSentimentTierId =
  | 'BELOVED_GENIUS'
  | 'TRUSTED_SOLID'
  | 'HOT_SEAT'
  | 'SCAPEGOAT';

export interface StaffFanSentimentTierSpec {
  id: StaffFanSentimentTierId;
  label: string;
  shortLabel: string;
  color: string;
  accentColor: string;
  bg: string;
  border: string;
  barColor: string;
}

export function getStaffFanSentimentTier(
  score: number,
): StaffFanSentimentTierSpec {
  const s = clampFanSentiment(score);
  if (s >= 80) {
    return {
      id: 'BELOVED_GENIUS',
      label: 'Beloved / Genius',
      shortLabel: 'Beloved / Genius',
      color: '#34D399',
      accentColor: '#F59E0B',
      bg: 'rgba(16, 185, 129, 0.16)',
      border: 'rgba(245, 158, 11, 0.52)',
      barColor: '#10B981',
    };
  }
  if (s >= 55) {
    return {
      id: 'TRUSTED_SOLID',
      label: 'Trusted / Solid',
      shortLabel: 'Trusted / Solid',
      color: '#38BDF8',
      accentColor: '#7DD3FC',
      bg: 'rgba(56, 189, 248, 0.15)',
      border: 'rgba(56, 189, 248, 0.42)',
      barColor: '#38BDF8',
    };
  }
  if (s >= 30) {
    return {
      id: 'HOT_SEAT',
      label: 'On the Hot Seat',
      shortLabel: 'On the Hot Seat',
      color: '#F59E0B',
      accentColor: '#FCD34D',
      bg: 'rgba(245, 158, 11, 0.16)',
      border: 'rgba(245, 158, 11, 0.45)',
      barColor: '#F59E0B',
    };
  }
  return {
    id: 'SCAPEGOAT',
    label: 'Public Scapegoat / Fire Him!',
    shortLabel: 'Public Scapegoat',
    color: '#F87171',
    accentColor: '#FCA5A5',
    bg: 'rgba(248, 113, 113, 0.18)',
    border: 'rgba(248, 113, 113, 0.48)',
    barColor: '#F87171',
  };
}

export function getSafeStaffFanSentiment(
  member: StaffMember | null | undefined,
): number {
  if (!member) return 55;
  if (member.vacant) return 35;
  if (
    typeof member.fanSentiment === 'number' &&
    Number.isFinite(member.fanSentiment)
  ) {
    return clampFanSentiment(member.fanSentiment);
  }
  const h = deterministicHash(`st_fs_${member.id || member.name}`);
  return clampFanSentiment(42 + Math.round((member.grade - 40) * 0.45) + (h % 9) - 4);
}

export function getSafeStaffMorale(
  member: StaffMember | null | undefined,
): number {
  if (!member) return 65;
  if (member.vacant) return 50;
  if (typeof member.morale === 'number' && Number.isFinite(member.morale)) {
    return clampFanSentiment(member.morale);
  }
  const h = deterministicHash(`st_mor_${member.id || member.name}`);
  return 60 + (h % 13); // 60..72
}

export function applyStaffFanSentimentDelta(
  member: StaffMember | null | undefined,
  delta: number,
): number {
  if (!member || member.vacant || delta === 0) return 0;
  const before = getSafeStaffFanSentiment(member);
  const after = clampFanSentiment(before + delta);
  member.fanSentiment = after;
  return after - before;
}

export function applyStaffMoraleDeltaValue(
  member: StaffMember | null | undefined,
  delta: number,
): number {
  if (!member || member.vacant || delta === 0) return 0;
  const before = getSafeStaffMorale(member);
  const after = clampFanSentiment(Math.max(5, Math.min(100, before + delta)));
  member.morale = after;
  return after - before;
}

export function getStaffMoraleContextNote(member: StaffMember): string {
  if (member.vacant) {
    return 'Interim placeholder coverage until a full-time hire is signed.';
  }
  const m = getSafeStaffMorale(member);
  if (m >= 80) return 'Deeply loyal to the front office and energized in daily prep.';
  if (m >= 60) return 'Steady and committed to executing the club plan.';
  if (m >= 40) return 'Feeling the pressure — wary of public criticism or overrides.';
  return 'Strained relationship with leadership — morale is near a breaking point.';
}

export interface TeamUnitMetrics {
  games: number;
  wins: number;
  losses: number;
  winPct: number;
  l10Wins: number;
  l10Losses: number;
  streakType: 'W' | 'L' | null;
  streakCount: number;
  divRank: number;
  totalAb: number;
  teamAvg: number;
  teamOps: number;
  runsPerGame: number;
  avgStr: string;
  opsStr: string;
  totalOuts: number;
  teamEra: number;
  teamWhip: number;
  totalSaves: number;
  bullpenEra: number;
  eraStr: string;
  whipStr: string;
  activeIlCount: number;
  plbIlCount: number;
  minorIlCount: number;
  youthCount: number;
  breakoutYouthCount: number;
  scoutedProspectsCount: number;
}

function fmtAvg3(val: number): string {
  if (!Number.isFinite(val) || val <= 0) return '.000';
  if (val >= 1) return '1.000';
  return val.toFixed(3).replace(/^0/, '');
}

function fmtOps3(val: number): string {
  if (!Number.isFinite(val) || val <= 0) return '.000';
  if (val >= 1) return val.toFixed(3);
  return val.toFixed(3).replace(/^0/, '');
}

export function computeTeamUnitMetrics(
  team: Team,
  state?: SeasonState,
): TeamUnitMetrics {
  const wins = team.wins ?? 0;
  const losses = team.losses ?? 0;
  const games = wins + losses;
  const winPct = games > 0 ? wins / games : 0.5;
  const recent = team.recentResults ?? [];
  const l10Wins = recent.filter((r) => r === 'W').length;
  const l10Losses = recent.filter((r) => r === 'L').length;

  // Division rank (1..5)
  let divRank = 3;
  if (state?.teams) {
    const divTeams = Object.values(state.teams).filter(
      (t) => t.league === team.league && t.division === team.division,
    );
    const sorted = [...divTeams].sort((a, b) => {
      const pA = a.wins + a.losses > 0 ? a.wins / (a.wins + a.losses) : 0.5;
      const pB = b.wins + b.losses > 0 ? b.wins / (b.wins + b.losses) : 0.5;
      if (Math.abs(pB - pA) > 0.0001) return pB - pA;
      return b.wins - a.wins;
    });
    const idx = sorted.findIndex((t) => t.id === team.id);
    if (idx >= 0) divRank = idx + 1;
  }

  let totalAb = 0;
  let totalPa = 0;
  let totalH = 0;
  let total2B = 0;
  let total3B = 0;
  let totalHR = 0;
  let totalBatBB = 0;

  let totalOuts = 0;
  let totalER = 0;
  let totalPH = 0;
  let totalPBB = 0;
  let totalSaves = 0;
  let bpOuts = 0;
  let bpER = 0;

  let plbIlCount = 0;
  let minorIlCount = 0;
  let youthCount = 0;
  let breakoutYouthCount = 0;

  for (const p of team.roster ?? []) {
    if (p.injury && p.injury.daysRemaining > 0) plbIlCount++;
    const b = p.batting;
    if (b) {
      const pa = b.pa > 0 ? b.pa : b.ab + b.bb;
      totalPa += pa;
      totalAb += b.ab;
      totalH += b.h;
      total2B += b.doubles;
      total3B += b.triples;
      totalHR += b.hr;
      totalBatBB += b.bb;
    }
    const pt = p.pitching;
    if (pt) {
      totalOuts += pt.outs;
      totalER += pt.er;
      totalPH += pt.h;
      totalPBB += pt.bb;
      totalSaves += pt.sv;
      if (p.role === 'RP' || p.role === 'CL') {
        bpOuts += pt.outs;
        bpER += pt.er;
      }
    }
    if (p.age <= 24) {
      youthCount++;
      const isPitcher = p.role === 'SP' || p.role === 'RP' || p.role === 'CL';
      if (!isPitcher && b && b.ab >= 20) {
        const singles = Math.max(0, b.h - b.doubles - b.triples - b.hr);
        const slg = (singles + 2 * b.doubles + 3 * b.triples + 4 * b.hr) / b.ab;
        const obp = (b.h + b.bb) / Math.max(1, b.pa > 0 ? b.pa : b.ab + b.bb);
        if (obp + slg >= 0.74 || p.overall >= 72) breakoutYouthCount++;
      } else if (isPitcher && pt && pt.outs >= 24) {
        const era = (pt.er * 27) / pt.outs;
        if (era <= 3.75 || p.overall >= 72) breakoutYouthCount++;
      } else if (p.overall >= 70 || p.potential >= 82) {
        breakoutYouthCount++;
      }
    }
  }

  for (const mp of team.minorRoster ?? []) {
    if (mp.injury && mp.injury.daysRemaining > 0) minorIlCount++;
    if (mp.age <= 24) {
      youthCount++;
      if (mp.overall >= 65 || mp.potential >= 84) breakoutYouthCount++;
    }
  }

  const teamAvg = totalAb > 0 ? totalH / totalAb : 0.25;
  const singles = Math.max(0, totalH - total2B - total3B - totalHR);
  const slg =
    totalAb > 0
      ? (singles + 2 * total2B + 3 * total3B + 4 * totalHR) / totalAb
      : 0.4;
  const obp = totalPa > 0 ? (totalH + totalBatBB) / totalPa : 0.315;
  const teamOps = totalAb > 0 ? obp + slg : 0.715;
  const runsPerGame = games > 0 ? (team.runsScored ?? 0) / games : 4.2;

  const teamEra = totalOuts > 0 ? (totalER * 27) / totalOuts : 4.15;
  const teamWhip = totalOuts > 0 ? ((totalPBB + totalPH) * 3) / totalOuts : 1.3;
  const bullpenEra = bpOuts > 0 ? (bpER * 27) / bpOuts : teamEra;

  const isUserTeam = Boolean(state && team.id === state.userTeamId);
  const scoutedProspectsCount = isUserTeam
    ? (state?.draft?.prospects ?? []).filter(
        (pr) =>
          pr.scoutingStatus === 'scouted' ||
          pr.scoutingStatus === 'interviewed',
      ).length
    : 0;

  return {
    games,
    wins,
    losses,
    winPct,
    l10Wins,
    l10Losses,
    streakType: team.streakType ?? null,
    streakCount: team.streakCount ?? 0,
    divRank,
    totalAb,
    teamAvg,
    teamOps,
    runsPerGame,
    avgStr: fmtAvg3(teamAvg),
    opsStr: fmtOps3(teamOps),
    totalOuts,
    teamEra,
    teamWhip,
    totalSaves,
    bullpenEra,
    eraStr: teamEra.toFixed(2),
    whipStr: teamWhip.toFixed(2),
    activeIlCount: plbIlCount + minorIlCount,
    plbIlCount,
    minorIlCount,
    youthCount,
    breakoutYouthCount,
    scoutedProspectsCount,
  };
}

/**
 * Generates a concrete, punchy 1-line crowd pulse summary driven directly by
 * each staff member's live unit performance and current Fan Sentiment tier.
 */
export function buildStaffFanPulse(
  member: StaffMember,
  team?: Team | null,
  state?: SeasonState,
): string {
  if (member.vacant) {
    return 'Fans await a permanent front-office hire for this role.';
  }
  const sentiment = getSafeStaffFanSentiment(member);
  if (!team) {
    if (member.grade >= 82) {
      return 'Fans across the league view him as a premier coaching hire.';
    }
    if (member.grade >= 65) {
      return 'Respected external candidate with steady league-wide reputation.';
    }
    return 'Budget candidate who would have to win over a skeptical fanbase.';
  }

  const m = computeTeamUnitMetrics(team, state);
  const hasStats = m.games >= 3;

  switch (member.role) {
    case 'MANAGER': {
      if (!hasStats) {
        if (sentiment >= 80) {
          return 'Fans trust his dugout leadership entering Opening Day.';
        }
        if (sentiment >= 55) {
          return 'Fans expect steady dugout management from first pitch.';
        }
        if (sentiment >= 30) {
          return 'Fans are skeptical of his dugout resume entering the rebuild.';
        }
        return 'Restless fans already question whether he can lead this club.';
      }
      const rec = `${m.wins}–${m.losses}`;
      if (sentiment >= 80) {
        return `Fans love his winning clubhouse culture (${rec}, L10: ${m.l10Wins}–${m.l10Losses}).`;
      }
      if (sentiment >= 55) {
        return `Fans back his steady dugout leadership (${rec}).`;
      }
      if (sentiment >= 30) {
        return `Fans question his late-game moves during a ${rec} stretch.`;
      }
      return `Fans demand a dugout change over the club's ${rec} slide!`;
    }

    case 'HITTING_COACH': {
      if (!hasStats || m.totalAb < 30) {
        if (sentiment >= 80) {
          return 'Fans expect fireworks from his proven hitting approach.';
        }
        if (sentiment >= 55) {
          return 'Fans look forward to sharper plate discipline this season.';
        }
        if (sentiment >= 30) {
          return 'Fans doubt his batting-cage plan can wake up this lineup.';
        }
        return 'Fans are already calling for a new voice in the batting cage.';
      }
      if (sentiment >= 80) {
        return `Fans rave about the offense's ${m.opsStr} OPS surge (${m.runsPerGame.toFixed(1)} R/G).`;
      }
      if (sentiment >= 55) {
        return `Fans like the lineup's steady ${m.opsStr} OPS (${m.avgStr} AVG).`;
      }
      if (sentiment >= 30) {
        return `Fans want answers for the lineup's ${m.opsStr} OPS slump.`;
      }
      return `Fans want him fired over the offense's dismal ${m.opsStr} OPS!`;
    }

    case 'PITCHING_COACH': {
      if (!hasStats || m.totalOuts < 30) {
        if (sentiment >= 80) {
          return 'Fans hail his reputation for building dominant pitching staffs.';
        }
        if (sentiment >= 55) {
          return 'Fans trust him to keep the rotation and bullpen sharp.';
        }
        if (sentiment >= 30) {
          return 'Fans are uneasy about this pitching staff entering the year.';
        }
        return 'Fans already fear a long season on the mound under his watch.';
      }
      if (sentiment >= 80) {
        return `Fans hail the pitching lab behind a ${m.eraStr} team ERA (${m.whipStr} WHIP).`;
      }
      if (sentiment >= 55) {
        return `Fans trust his mound plan with a solid ${m.eraStr} ERA (${m.totalSaves} SV).`;
      }
      if (sentiment >= 30) {
        return `Fans grow restless watching a shaky ${m.eraStr} staff ERA.`;
      }
      return `Fans want him fired over the pitching staff's ${m.eraStr} ERA!`;
    }

    case 'MEDICAL_TRAINER': {
      if (!hasStats) {
        if (sentiment >= 80) {
          return 'Fans trust his elite conditioning room to keep stars healthy.';
        }
        if (sentiment >= 55) {
          return 'Fans feel confident in the training room entering spring.';
        }
        if (sentiment >= 30) {
          return 'Fans worry the dated training room will invite nagging injuries.';
        }
        return 'Fans have zero faith in the club training staff keeping players healthy.';
      }
      const ilLabel = m.plbIlCount === 1 ? '1 PLB player' : `${m.plbIlCount} PLB players`;
      if (sentiment >= 80) {
        return `Fans appreciate a healthy, durable roster (${m.plbIlCount} on PLB IL).`;
      }
      if (sentiment >= 55) {
        return `Fans feel steady about roster health (${m.plbIlCount} on PLB IL).`;
      }
      if (sentiment >= 30) {
        return `Fans question durability prep with ${ilLabel} on the IL.`;
      }
      return `Fans blame the training room with ${ilLabel} sidelined on the IL!`;
    }

    case 'HEAD_SCOUT':
    default: {
      const youthTag = `${m.breakoutYouthCount} rising youth`;
      if (!hasStats) {
        if (sentiment >= 80) {
          return `Fans celebrate his keen eye for farm talent (${youthTag}).`;
        }
        if (sentiment >= 55) {
          return `Fans trust his scouting desk to build the pipeline (${youthTag}).`;
        }
        if (sentiment >= 30) {
          return `Fans are impatient for his scouting pipeline to produce impact talent.`;
        }
        return 'Fans blast his scouting track record and demand a new talent evaluator.';
      }
      if (sentiment >= 80) {
        return `Fans celebrate his eye for breakout youth in the pipeline (${youthTag}).`;
      }
      if (sentiment >= 55) {
        return `Fans see steady farm progress (${youthTag}${m.scoutedProspectsCount > 0 ? `, ${m.scoutedProspectsCount} scouted` : ''}).`;
      }
      if (sentiment >= 30) {
        return `Fans grow impatient waiting for prospects to break through (${m.youthCount} under 25).`;
      }
      return `Fans slam the scouting desk as young prospects stall (${m.breakoutYouthCount} breakouts).`;
    }
  }
}

/**
 * Refreshes live 1-line `fanPulse` strings for all 5 coaches on a team
 * without altering their numerical sentiment scores.
 */
export function refreshTeamStaffFanPulses(
  team: Team,
  state?: SeasonState,
): void {
  if (!team?.staff) return;
  const members: StaffMember[] = [
    team.staff.manager,
    team.staff.hittingCoach,
    team.staff.pitchingCoach,
    team.staff.medicalTrainer,
    team.staff.headScout,
  ].filter(Boolean);
  for (const m of members) {
    m.fanPulse = buildStaffFanPulse(m, team, state);
  }
}

/**
 * Initializes realistic starting Staff Fan Sentiment, Morale & Fan Pulse for a
 * club's 5 coaches. On a brand-new user rebuild franchise (D/C- starting staff),
 * coaches start skeptical-to-hot-seat (32%–50%, with 1–2 struggling coaches near
 * 30%–38%) and modest morale (60%–70%).
 */
export function initializeTeamStaffFanSentiment(
  team: Team,
  isUserRebuild = false,
  state?: SeasonState,
): void {
  if (!team?.staff) return;
  const rawRoleList: Array<{role: StaffRole; member: StaffMember}> = [
    {role: 'MANAGER', member: team.staff.manager},
    {role: 'HITTING_COACH', member: team.staff.hittingCoach},
    {role: 'PITCHING_COACH', member: team.staff.pitchingCoach},
    {role: 'MEDICAL_TRAINER', member: team.staff.medicalTrainer},
    {role: 'HEAD_SCOUT', member: team.staff.headScout},
  ];
  const roleList = rawRoleList.filter((x) => Boolean(x.member));

  for (const {role, member} of roleList) {
    const h = deterministicHash(`st_init_${team.id}_${role}_${member.id}`);
    if (member.vacant) {
      member.fanSentiment = 35;
      member.morale = 50;
      member.fanPulse = buildStaffFanPulse(member, team, state);
      continue;
    }

    if (
      typeof member.morale !== 'number' ||
      !Number.isFinite(member.morale)
    ) {
      member.morale = isUserRebuild
        ? 60 + (h % 11) // 60..70
        : 62 + (h % 17); // 62..78
    }

    if (
      typeof member.fanSentiment !== 'number' ||
      !Number.isFinite(member.fanSentiment)
    ) {
      if (isUserRebuild) {
        // Skeptical-to-hot-seat starting state (31%..50%), with Pitching Coach & Manager closest to the cliff
        if (role === 'PITCHING_COACH') {
          member.fanSentiment = 31 + (h % 6); // 31..36
        } else if (role === 'MANAGER') {
          member.fanSentiment = 34 + (h % 5); // 34..38
        } else if (role === 'HITTING_COACH') {
          member.fanSentiment = 39 + (h % 6); // 39..44
        } else if (role === 'MEDICAL_TRAINER') {
          member.fanSentiment = 42 + (h % 6); // 42..47
        } else {
          member.fanSentiment = 44 + (h % 7); // 44..50
        }
      } else {
        const base =
          52 +
          Math.round(((team.teamOverall ?? 65) - 65) * 0.75) +
          Math.round((member.grade - 60) * 0.35) +
          ((h % 13) - 6);
        member.fanSentiment = clampFanSentiment(Math.max(32, Math.min(86, base)));
      }
    }

    if (!member.fanPulse) {
      member.fanPulse = buildStaffFanPulse(member, team, state);
    }
  }
}

export function initializeStaffMarketFanSentiment(
  staffMarket: StaffMember[],
): void {
  for (const cand of staffMarket) {
    const h = deterministicHash(`st_mkt_fs_${cand.id}`);
    if (
      typeof cand.fanSentiment !== 'number' ||
      !Number.isFinite(cand.fanSentiment)
    ) {
      cand.fanSentiment = clampFanSentiment(
        56 + Math.round((cand.grade - 60) * 0.35) + ((h % 9) - 4),
      );
    }
    if (typeof cand.morale !== 'number' || !Number.isFinite(cand.morale)) {
      cand.morale = 68 + (h % 11); // 68..78
    }
    if (!cand.fanPulse) {
      cand.fanPulse = buildStaffFanPulse(cand, null);
    }
  }
}

/**
 * Non-destructively hydrates Staff Fan Sentiment, Morale, Fan Pulse, and the
 * 10–15 game update cadence onto any existing or newly created SeasonState.
 */
export function hydrateSeasonStaffFanSentiment(state: SeasonState): SeasonState {
  if (
    typeof state.gamesSinceStaffSentimentUpdate !== 'number' ||
    !Number.isFinite(state.gamesSinceStaffSentimentUpdate)
  ) {
    state.gamesSinceStaffSentimentUpdate = 0;
  }
  if (
    typeof state.nextStaffSentimentGap !== 'number' ||
    state.nextStaffSentimentGap < 10 ||
    state.nextStaffSentimentGap > 15
  ) {
    state.nextStaffSentimentGap = 10 + (deterministicHash(state.seasonId || 'gap') % 6);
  }

  for (const team of Object.values(state.teams ?? {})) {
    if (!team?.staff) continue;
    const isRebuildFresh =
      team.id === state.userTeamId &&
      team.wins + team.losses === 0 &&
      team.staff.manager.grade <= 50;
    initializeTeamStaffFanSentiment(team, isRebuildFresh, state);
    refreshTeamStaffFanPulses(team, state);
  }

  if (Array.isArray(state.staffMarket)) {
    initializeStaffMarketFanSentiment(state.staffMarket);
  }
  return state;
}

/**
 * Recalculates every club's 5 Coaching & Front Office Staff Fan Sentiment scores
 * and live data-driven 1-line Fan Pulse quotes every 10–15 user games simulated,
 * strictly tied to each role's own on-field unit metrics.
 */
export function processPeriodicStaffFanSentiment(
  state: SeasonState,
  userPlayedGame: boolean,
): boolean {
  if (state.phase !== 'REGULAR') return false;
  hydrateSeasonStaffFanSentiment(state);

  if (userPlayedGame) {
    state.gamesSinceStaffSentimentUpdate =
      (state.gamesSinceStaffSentimentUpdate ?? 0) + 1;
  }

  const gap = state.nextStaffSentimentGap ?? 12;
  if ((state.gamesSinceStaffSentimentUpdate ?? 0) < gap) {
    // Keep user staff live stat quotes fresh on regular intervals without shifting score yet
    if (userPlayedGame && (state.gamesSinceStaffSentimentUpdate ?? 0) % 3 === 0) {
      const ut = state.teams[state.userTeamId];
      if (ut) refreshTeamStaffFanPulses(ut, state);
    }
    return false;
  }

  state.gamesSinceStaffSentimentUpdate = 0;
  state.nextStaffSentimentGap = 10 + Math.floor(Math.random() * 6); // 10..15 games

  for (const tid of state.teamOrder) {
    const team = state.teams[tid];
    if (!team?.staff) continue;
    const m = computeTeamUnitMetrics(team, state);
    if (m.games < 5) continue;

    // 1. MANAGER: Win-Loss record, recent 10-game surge/slide & division standing
    const mgr = team.staff.manager;
    if (mgr && !mgr.vacant) {
      const l10Bonus = (m.l10Wins - m.l10Losses) * 1.4;
      const divBonus =
        m.divRank === 1 ? 10 : m.divRank === 2 ? 4 : m.divRank >= 5 ? -8 : 0;
      const target = clampFanSentiment(
        52 + (m.winPct - 0.5) * 145 + l10Bonus + divBonus,
      );
      const cur = getSafeStaffFanSentiment(mgr);
      const step = Math.round((target - cur) * 0.42);
      const clampedStep = Math.max(-14, Math.min(14, step));
      mgr.fanSentiment = clampFanSentiment(cur + clampedStep);
      mgr.fanPulse = buildStaffFanPulse(mgr, team, state);
    }

    // 2. HITTING COACH: Team Batting OPS, Runs per game & Batting AVG
    const hit = team.staff.hittingCoach;
    if (hit && !hit.vacant && m.totalAb >= 60) {
      const opsScore = (m.teamOps - 0.72) * 320;
      const rpgScore = (m.runsPerGame - 4.3) * 8;
      const avgScore = (m.teamAvg - 0.25) * 180;
      const target = clampFanSentiment(55 + opsScore + rpgScore + avgScore);
      const cur = getSafeStaffFanSentiment(hit);
      const step = Math.max(-14, Math.min(14, Math.round((target - cur) * 0.42)));
      hit.fanSentiment = clampFanSentiment(cur + step);
      hit.fanPulse = buildStaffFanPulse(hit, team, state);
    }

    // 3. PITCHING COACH: Team ERA, WHIP & Bullpen Saves/ERA
    const pit = team.staff.pitchingCoach;
    if (pit && !pit.vacant && m.totalOuts >= 60) {
      const eraScore = (4.15 - m.teamEra) * 26;
      const whipScore = (1.3 - m.teamWhip) * 38;
      const svBonus = Math.min(8, m.totalSaves * 0.45);
      const target = clampFanSentiment(55 + eraScore + whipScore + svBonus);
      const cur = getSafeStaffFanSentiment(pit);
      const step = Math.max(-14, Math.min(14, Math.round((target - cur) * 0.42)));
      pit.fanSentiment = clampFanSentiment(cur + step);
      pit.fanPulse = buildStaffFanPulse(pit, team, state);
    }

    // 4. HEAD TRAINER: Active Injured List count & durability
    const med = team.staff.medicalTrainer;
    if (med && !med.vacant) {
      const target =
        m.plbIlCount === 0
          ? 84
          : m.plbIlCount === 1
            ? 66
            : m.plbIlCount === 2
              ? 43
              : 22;
      const gradeNudge = Math.round((med.grade - 55) * 0.14);
      const cur = getSafeStaffFanSentiment(med);
      const step = Math.max(
        -14,
        Math.min(14, Math.round((clampFanSentiment(target + gradeNudge) - cur) * 0.4)),
      );
      med.fanSentiment = clampFanSentiment(cur + step);
      med.fanPulse = buildStaffFanPulse(med, team, state);
    }

    // 5. HEAD SCOUT: Draft & young prospect (age <= 24) development + scouting progress
    const sct = team.staff.headScout;
    if (sct && !sct.vacant) {
      const youthRatio =
        m.youthCount > 0 ? m.breakoutYouthCount / m.youthCount : 0.2;
      const scoutProgressBonus = Math.min(12, m.scoutedProspectsCount * 0.8);
      const gradeFactor = (sct.grade - 55) * 0.42;
      const target = clampFanSentiment(
        46 + youthRatio * 44 + scoutProgressBonus + gradeFactor,
      );
      const cur = getSafeStaffFanSentiment(sct);
      const step = Math.max(-12, Math.min(12, Math.round((target - cur) * 0.38)));
      sct.fanSentiment = clampFanSentiment(cur + step);
      sct.fanPulse = buildStaffFanPulse(sct, team, state);
    }
  }

  return true;
}

export function applyOffseasonStaffFanSentimentAdjustment(
  member: StaffMember,
  team: Team,
  state?: SeasonState,
): void {
  if (member.vacant) {
    member.fanSentiment = 35;
    member.morale = 50;
    member.fanPulse = buildStaffFanPulse(member, team, state);
    return;
  }
  const cur = getSafeStaffFanSentiment(member);
  member.fanSentiment = clampFanSentiment(Math.round(cur * 0.8 + 56 * 0.2));
  const curMor = getSafeStaffMorale(member);
  member.morale = clampFanSentiment(Math.round(curMor * 0.75 + 68 * 0.25));
  member.fanPulse = buildStaffFanPulse(member, team, state);
}
