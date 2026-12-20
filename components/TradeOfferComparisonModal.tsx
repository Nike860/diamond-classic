import {ArrowLeft, Info, X} from 'lucide-react';
import React, {useEffect, useMemo, useState} from 'react';
import {velocityToMph} from '../baseballEngine';
import type {
  IncomingTradeAssetSnapshot,
  IncomingTradeOffer,
  Player,
  PlayerRole,
  Position,
  SeasonState,
  Team,
} from '../baseballTypes';
import {resolveTeamPalette, THEME} from '../constants';
import {getSafePlayerDefense} from '../defenseEngine';
import {
  formatCreditsM,
  formatSalaryM,
  getPlayerContractYearsRemaining,
  getPlayerCurrentSeasonSalaryM,
  getPlayerTotalRemainingValueM,
} from '../franchiseEngine';
import {computeLeagueBaseline} from '../mvpVoterEngine';
import {getScoutedPlayerView, hashString32, isPlayerInjured} from '../staffEngine';
import {getSafeFanSentiment, getSafePlayerMorale} from '../utils/fanSentiment';
import {gameAudio} from '../utils/helper';
import {
  computeHitterStats,
  formatRate,
  formatWAR,
} from '../utils/hitterStats';
import {getPlayerParkRunFactor} from '../utils/parkWar';
import {
  computePitcherStats,
  formatERA,
  formatIP,
  formatPitcherWAR,
  formatRate2,
} from '../utils/pitcherStats';
import {FanSentimentIconBadge} from './FanSentimentBadge';
import {PlayerPortrait} from './PlayerPortrait';

// ============================================================================
// SHARED TRADE OFFER PLAYER RESOLUTION & COMPARISON HELPERS
// ============================================================================

export interface ResolvedTradeOfferPlayer {
  asset: IncomingTradeAssetSnapshot;
  player: Player;
  team: Team | null;
  teamId?: string;
}

function isPitcherPositionOrRole(p: Player): boolean {
  return (
    p.role === 'SP' ||
    p.role === 'RP' ||
    p.role === 'CL' ||
    p.position === 'SP' ||
    p.position === 'RP' ||
    p.position === 'CL'
  );
}

function clampVal(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function createFallbackPlayerFromSnapshot(
  asset: IncomingTradeAssetSnapshot,
  preferredTeamId: string | undefined,
  seasonYear: number,
): Player {
  const pos: Position = asset.position ?? 'CF';
  const role: PlayerRole =
    pos === 'SP'
      ? 'SP'
      : pos === 'CL'
        ? 'CL'
        : pos === 'RP'
          ? 'RP'
          : 'STARTER';
  const ovr = typeof asset.overall === 'number' ? asset.overall : 70;
  const pot =
    typeof asset.potential === 'number'
      ? asset.potential
      : Math.max(ovr, Math.min(95, ovr + 5));
  const seed = hashString32(`fallback_${asset.id}_${asset.name}`);
  const emptyBatting = {
    g: 0,
    pa: 0,
    ab: 0,
    r: 0,
    h: 0,
    singles: 0,
    doubles: 0,
    triples: 0,
    hr: 0,
    rbi: 0,
    bb: 0,
    so: 0,
    sf: 0,
    sb: 0,
    cs: 0,
  };
  const emptyPitching = {
    g: 0,
    gs: 0,
    w: 0,
    l: 0,
    sv: 0,
    bs: 0,
    outs: 0,
    h: 0,
    r: 0,
    er: 0,
    bb: 0,
    so: 0,
    hr: 0,
    abAllowed: 0,
    pitchesThrown: 0,
    qualityStarts: 0,
  };

  return {
    id: asset.id,
    teamId: preferredTeamId ?? 'FA',
    name: asset.name,
    position: pos,
    role,
    age: typeof asset.age === 'number' ? asset.age : 26,
    ethnicity: 'white',
    jerseyNumber: (seed % 88) + 1,
    portraitSeed: seed,
    bats: 'R',
    throws: 'R',
    contact: ovr,
    power: ovr,
    speed: ovr,
    defense: ovr,
    velocity: ovr,
    control: ovr,
    ...(role === 'SP' || role === 'RP' || role === 'CL' ? {movement: ovr} : {}),
    stamina: role === 'SP' ? 75 : 58,
    overall: ovr,
    potential: pot,
    level: asset.level ?? 'PLB',
    lineupSlot: null,
    rotationSlot: null,
    restDays: 4,
    morale: 65,
    fanSentiment:
      typeof asset.fanSentiment === 'number' ? asset.fanSentiment : 60,
    contract: {
      salary: typeof asset.salaryM === 'number' ? asset.salaryM : 0.8,
      yearsRemaining: 1,
      signedSeason: seasonYear,
    },
    batting: {...emptyBatting},
    pitching: {...emptyPitching},
    minorStats: {
      batting: {...emptyBatting},
      pitching: {...emptyPitching},
    },
  };
}

/**
 * Looks up a live Player object across both clubs' PLB/Minor rosters (and the
 * rest of the league / Free Agents / Draft pool if they moved), falling back
 * safely to a synthesized snapshot Player so tapping never fails.
 */
export function resolveTradeOfferPlayer(
  season: SeasonState,
  asset: IncomingTradeAssetSnapshot,
  preferredTeamId?: string,
): ResolvedTradeOfferPlayer {
  const findInTeam = (tid?: string): ResolvedTradeOfferPlayer | null => {
    if (!tid) return null;
    const team = season.teams[tid];
    if (!team) return null;
    const plb = team.roster.find((p) => p.id === asset.id);
    if (plb) return {asset, player: plb, team, teamId: team.id};
    const milb = (team.minorRoster ?? []).find((p) => p.id === asset.id);
    if (milb) return {asset, player: milb, team, teamId: team.id};
    return null;
  };

  // 1. Check preferred club first
  const preferredHit = findInTeam(preferredTeamId);
  if (preferredHit) return preferredHit;

  // 2. Scan all 30 PLB clubs & their Minor League affiliates
  for (const tid of season.teamOrder) {
    if (tid === preferredTeamId) continue;
    const hit = findInTeam(tid);
    if (hit) return hit;
  }

  // 3. Check Free Agents & Draft Prospects
  const fa = (season.freeAgents ?? []).find((p) => p.id === asset.id);
  if (fa) return {asset, player: fa, team: null, teamId: undefined};

  const prospect = (season.draft?.prospects ?? []).find(
    (p) => p.id === asset.id,
  );
  if (prospect) return {asset, player: prospect, team: null, teamId: undefined};

  // 4. Safe fallback from snapshot
  const fallbackTeam = preferredTeamId
    ? (season.teams[preferredTeamId] ?? null)
    : null;
  return {
    asset,
    player: createFallbackPlayerFromSnapshot(
      asset,
      preferredTeamId,
      season.year,
    ),
    team: fallbackTeam,
    teamId: fallbackTeam?.id,
  };
}

export function canCompareTradeOffer(offer: IncomingTradeOffer): boolean {
  const hasOfferedPlayer = offer.offeredAssets.some((a) => a.kind === 'PLAYER');
  const hasRequestedPlayer = offer.requestedAssets.some(
    (a) => a.kind === 'PLAYER',
  );
  return hasOfferedPlayer && hasRequestedPlayer;
}

// ============================================================================
// RESOLVED COMPARISON PROFILE
// ============================================================================

interface TradePlayerMetrics {
  resolved: ResolvedTradeOfferPlayer;
  player: Player;
  team: Team | null;
  isPitcher: boolean;
  displayOvr: number;
  displayPot: number;
  contact: number;
  power: number;
  eye: number;
  speed: number;
  fielding: number;
  velocity: number;
  control: number;
  movement: number;
  stamina: number;
  morale: number;
  fanSentiment: number;
  salaryM: number;
  yearsRemaining: number;
  totalRemainingM: number;
  usingMinorStats: boolean;
  hitterStats: ReturnType<typeof computeHitterStats>;
  pitcherStats: ReturnType<typeof computePitcherStats>;
  hasHitterSample: boolean;
  hasPitcherSample: boolean;
}

function buildTradePlayerMetrics(
  resolved: ResolvedTradeOfferPlayer,
  season: SeasonState,
  lgWoba: number,
  lgEra: number,
): TradePlayerMetrics {
  const {player, team} = resolved;
  const userHeadScout = season.teams[season.userTeamId]?.staff?.headScout;
  const isUserOrg = Boolean(team && team.id === season.userTeamId);
  const scope: 'OWN_PLB' | 'OWN_MILB' | 'EXTERNAL' =
    isUserOrg && player.level === 'PLB'
      ? 'OWN_PLB'
      : isUserOrg && player.level === 'MILB'
        ? 'OWN_MILB'
        : 'EXTERNAL';
  const sc = getScoutedPlayerView(player, userHeadScout, scope);
  const isPitcher = isPitcherPositionOrRole(player);

  const displayOvr = sc.overall.displayed;
  const displayPot = sc.potential.displayed;
  const contact = sc.contact.displayed;
  const power = sc.power.displayed;
  const speed = sc.speed.displayed;
  const fielding = sc.defense.displayed;
  const velocity = sc.velocity.displayed;
  const control = sc.control.displayed;
  const movement = sc.movement.displayed;
  const stamina = player.stamina;

  const h1 = hashString32(`eye_${player.id}`);
  const eye = Math.round(
    clampVal(
      contact * 0.62 +
        power * 0.2 +
        clampVal((player.age - 23) * 1.15, -5, 9) +
        ((h1 % 13) - 6) +
        8,
      20,
      99,
    ),
  );

  const morale = getSafePlayerMorale(player);
  const fanSentiment = getSafeFanSentiment(player);
  const salaryM =
    player.contract !== undefined
      ? getPlayerCurrentSeasonSalaryM(player)
      : (resolved.asset.salaryM ?? 0.8);
  const yearsRemaining = Math.max(
    1,
    getPlayerContractYearsRemaining(player) || 1,
  );
  const scheduleTotal = getPlayerTotalRemainingValueM(player);
  const totalRemainingM =
    scheduleTotal > 0
      ? scheduleTotal
      : Math.round(salaryM * yearsRemaining * 10) / 10;

  const plbBatHasSample =
    (player.batting?.pa ?? 0) > 0 || (player.batting?.g ?? 0) > 0;
  const plbPitHasSample =
    (player.pitching?.outs ?? 0) > 0 || (player.pitching?.g ?? 0) > 0;
  const minorBatHasSample =
    (player.minorStats?.batting?.pa ?? 0) > 0 ||
    (player.minorStats?.batting?.g ?? 0) > 0;
  const minorPitHasSample =
    (player.minorStats?.pitching?.outs ?? 0) > 0 ||
    (player.minorStats?.pitching?.g ?? 0) > 0;

  const usingMinorStats =
    player.level === 'MILB' &&
    (isPitcher
      ? !plbPitHasSample && minorPitHasSample
      : !plbBatHasSample && minorBatHasSample);

  const rawBat = usingMinorStats ? player.minorStats?.batting : player.batting;
  const rawPit = usingMinorStats
    ? player.minorStats?.pitching
    : player.pitching;

  const parkRunFactor = usingMinorStats
    ? undefined
    : getPlayerParkRunFactor(player, season.teams);
  const hitterStats = computeHitterStats(rawBat, {
    defenseRating: getSafePlayerDefense(player),
    position: player.position,
    lgWoba,
    parkRunFactor,
  });
  const pitcherStats = computePitcherStats(rawPit, {
    role: player.role,
    lgEra,
    parkRunFactor,
  });

  return {
    resolved,
    player,
    team,
    isPitcher,
    displayOvr,
    displayPot,
    contact,
    power,
    eye,
    speed,
    fielding,
    velocity,
    control,
    movement,
    stamina,
    morale,
    fanSentiment,
    salaryM,
    yearsRemaining,
    totalRemainingM,
    usingMinorStats,
    hitterStats,
    pitcherStats,
    hasHitterSample:
      hitterStats.g > 0 || hitterStats.ab > 0 || hitterStats.pa > 0,
    hasPitcherSample: pitcherStats.g > 0 || pitcherStats.outs > 0,
  };
}

function getShortPillName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1) return fullName;
  return `${parts[0][0]}. ${parts.slice(1).join(' ')}`;
}

// ============================================================================
// TRADE OFFER SIDE-BY-SIDE COMPARISON MODAL (LAYERED OVER TRADE OFFER)
// ============================================================================

export function TradeOfferComparisonModal({
  season,
  offer,
  onOpenPlayerCard,
  onClose,
}: {
  season: SeasonState;
  offer: IncomingTradeOffer;
  onOpenPlayerCard: (player: Player, teamId?: string) => void;
  onClose: () => void;
}) {
  const userTeam = season.teams[season.userTeamId];
  const rivalTeam = season.teams[offer.rivalTeamId];
  const userCode = userTeam?.code ?? 'YOU';
  const rivalCode = offer.rivalTeamCode || rivalTeam?.code || 'RIV';

  const leagueBaseline = useMemo(
    () => computeLeagueBaseline(season.teams),
    [season.teams],
  );

  const offeredPlayers = useMemo(
    () =>
      offer.offeredAssets
        .filter((a) => a.kind === 'PLAYER')
        .map((a) => resolveTradeOfferPlayer(season, a, offer.rivalTeamId)),
    [offer.offeredAssets, offer.rivalTeamId, season],
  );

  const requestedPlayers = useMemo(
    () =>
      offer.requestedAssets
        .filter((a) => a.kind === 'PLAYER')
        .map((a) => resolveTradeOfferPlayer(season, a, season.userTeamId)),
    [offer.requestedAssets, season],
  );

  const offeredPicks = useMemo(
    () => offer.offeredAssets.filter((a) => a.kind === 'PICK'),
    [offer.offeredAssets],
  );

  const requestedPicks = useMemo(
    () => offer.requestedAssets.filter((a) => a.kind === 'PICK'),
    [offer.requestedAssets],
  );

  const [selectedOfferedIdx, setSelectedOfferedIdx] = useState(0);
  const [selectedRequestedIdx, setSelectedRequestedIdx] = useState(0);

  useEffect(() => {
    setSelectedOfferedIdx(0);
    setSelectedRequestedIdx(0);
  }, [offer.id]);

  const safeOfferedIdx = Math.min(
    selectedOfferedIdx,
    Math.max(0, offeredPlayers.length - 1),
  );
  const safeRequestedIdx = Math.min(
    selectedRequestedIdx,
    Math.max(0, requestedPlayers.length - 1),
  );

  const offeredMetricsList = useMemo(
    () =>
      offeredPlayers.map((rp) =>
        buildTradePlayerMetrics(
          rp,
          season,
          leagueBaseline.lgWoba,
          leagueBaseline.lgEra,
        ),
      ),
    [offeredPlayers, season, leagueBaseline.lgWoba, leagueBaseline.lgEra],
  );

  const requestedMetricsList = useMemo(
    () =>
      requestedPlayers.map((rp) =>
        buildTradePlayerMetrics(
          rp,
          season,
          leagueBaseline.lgWoba,
          leagueBaseline.lgEra,
        ),
      ),
    [requestedPlayers, season, leagueBaseline.lgWoba, leagueBaseline.lgEra],
  );

  const activeA = offeredMetricsList[safeOfferedIdx] ?? null;
  const activeB = requestedMetricsList[safeRequestedIdx] ?? null;

  if (!activeA || !activeB) {
    return null;
  }

  // Package totals
  const offeredOvrSum = offeredMetricsList.reduce(
    (acc, m) => acc + m.displayOvr,
    0,
  );
  const requestedOvrSum = requestedMetricsList.reduce(
    (acc, m) => acc + m.displayOvr,
    0,
  );
  const offeredOvrAvg = Math.round(
    offeredOvrSum / Math.max(1, offeredMetricsList.length),
  );
  const requestedOvrAvg = Math.round(
    requestedOvrSum / Math.max(1, requestedMetricsList.length),
  );
  const offeredTotalSal =
    Math.round(
      offeredMetricsList.reduce((acc, m) => acc + m.salaryM, 0) * 10,
    ) / 10;
  const requestedTotalSal =
    Math.round(
      requestedMetricsList.reduce((acc, m) => acc + m.salaryM, 0) * 10,
    ) / 10;
  const netPayrollDeltaM =
    Math.round((offeredTotalSal - requestedTotalSal) * 10) / 10;

  const isMultiPackage =
    offeredPlayers.length > 1 ||
    requestedPlayers.length > 1 ||
    offeredPicks.length > 0 ||
    requestedPicks.length > 0;
  const isMixedRoles = activeA.isPitcher !== activeB.isPitcher;
  const bothPitchers = activeA.isPitcher && activeB.isPitcher;

  // Shared core pulse/overall rows
  const sharedRows: Array<{
    key: string;
    label: string;
    valA: number;
    valB: number;
    suffix?: string;
  }> = [
    {
      key: 'ovr',
      label: 'OVR',
      valA: activeA.displayOvr,
      valB: activeB.displayOvr,
    },
    {
      key: 'pot',
      label: 'POT',
      valA: activeA.displayPot,
      valB: activeB.displayPot,
    },
    {
      key: 'fan',
      label: 'Fan Sent.',
      valA: activeA.fanSentiment,
      valB: activeB.fanSentiment,
      suffix: '%',
    },
    {
      key: 'mor',
      label: 'Morale',
      valA: activeA.morale,
      valB: activeB.morale,
      suffix: '%',
    },
  ];

  // Role-specific attribute mirror rows (when both share Hitter or Pitcher role)
  const roleAttrRows: Array<{
    key: string;
    label: string;
    valA: number;
    valB: number;
    subA?: string;
    subB?: string;
  }> = bothPitchers
    ? [
        {
          key: 'velo',
          label: 'Velo / Stuff',
          valA: activeA.velocity,
          valB: activeB.velocity,
          subA: `${velocityToMph(activeA.velocity)} mph`,
          subB: `${velocityToMph(activeB.velocity)} mph`,
        },
        {
          key: 'ctrl',
          label: 'Control',
          valA: activeA.control,
          valB: activeB.control,
        },
        {
          key: 'mov',
          label: 'Movement',
          valA: activeA.movement,
          valB: activeB.movement,
        },
        {
          key: 'stam',
          label: 'Stamina',
          valA: activeA.stamina,
          valB: activeB.stamina,
        },
      ]
    : [
        {
          key: 'con',
          label: 'Contact',
          valA: activeA.contact,
          valB: activeB.contact,
        },
        {
          key: 'pwr',
          label: 'Power',
          valA: activeA.power,
          valB: activeB.power,
        },
        {
          key: 'eye',
          label: 'Eye / Disc.',
          valA: activeA.eye,
          valB: activeB.eye,
        },
        {
          key: 'spd',
          label: 'Speed',
          valA: activeA.speed,
          valB: activeB.speed,
        },
        {
          key: 'fld',
          label: 'Fielding',
          valA: activeA.fielding,
          valB: activeB.fielding,
        },
      ];

  const renderMirrorRow = (row: {
    key: string;
    label: string;
    valA: number;
    valB: number;
    suffix?: string;
    subA?: string;
    subB?: string;
  }) => {
    const diff = row.valA - row.valB;
    const aWins = diff > 0;
    const bWins = diff < 0;
    const pctA = clampVal(Math.round(row.valA), 8, 100);
    const pctB = clampVal(Math.round(row.valB), 8, 100);

    return (
      <div
        key={row.key}
        className="grid grid-cols-[minmax(0,1fr)_76px_minmax(0,1fr)] sm:grid-cols-[minmax(0,1fr)_104px_minmax(0,1fr)] items-center gap-1.5 sm:gap-2.5">
        {/* Left (Offered) */}
        <div className="min-w-0 space-y-1">
          <div className="flex items-center justify-end gap-1 font-mono text-xs tabular-nums">
            {aWins && (
              <span
                className="px-1 py-[1px] rounded text-[9px] font-extrabold leading-none"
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
              {row.valA}
              {row.suffix ?? ''}
            </span>
          </div>
          <div
            className="w-full h-2 rounded-full overflow-hidden flex justify-end"
            style={{backgroundColor: '#0E1722'}}>
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${pctA}%`,
                background: aWins
                  ? 'linear-gradient(90deg, #F59E0B 0%, #10B981 100%)'
                  : bWins
                    ? 'rgba(100, 116, 139, 0.5)'
                    : '#64748B',
              }}
            />
          </div>
        </div>

        {/* Center Label */}
        <div className="text-center min-w-0">
          <div
            className="text-[10px] sm:text-[11px] font-mono font-bold uppercase tracking-tight leading-tight truncate"
            style={{color: THEME.inkSecondary}}>
            {row.label}
          </div>
        </div>

        {/* Right (Requested) */}
        <div className="min-w-0 space-y-1">
          <div className="flex items-center justify-start gap-1 font-mono text-xs tabular-nums">
            <span
              className={`font-extrabold ${
                bWins
                  ? 'text-emerald-300'
                  : aWins
                    ? 'text-slate-400'
                    : 'text-slate-200'
              }`}>
              {row.valB}
              {row.suffix ?? ''}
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
                className="px-1 py-[1px] rounded text-[9px] font-extrabold leading-none"
                style={{
                  backgroundColor: THEME.emeraldSoft,
                  color: '#34D399',
                }}>
                +{Math.abs(diff)}
              </span>
            )}
          </div>
          <div
            className="w-full h-2 rounded-full overflow-hidden flex justify-start"
            style={{backgroundColor: '#0E1722'}}>
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${pctB}%`,
                background: bWins
                  ? 'linear-gradient(90deg, #10B981 0%, #F59E0B 100%)'
                  : aWins
                    ? 'rgba(100, 116, 139, 0.5)'
                    : '#64748B',
              }}
            />
          </div>
        </div>
      </div>
    );
  };

  const renderSingleRoleToolsCard = (
    m: TradePlayerMetrics,
    sideLabel: string,
    accentColor: string,
  ) => {
    const items = m.isPitcher
      ? [
          {
            label: 'Velo / Stuff',
            val: m.velocity,
            sub: `${velocityToMph(m.velocity)} mph`,
          },
          {label: 'Control', val: m.control},
          {label: 'Movement', val: m.movement},
          {label: 'Stamina', val: m.stamina},
        ]
      : [
          {label: 'Contact', val: m.contact},
          {label: 'Power', val: m.power},
          {label: 'Eye / Disc.', val: m.eye},
          {label: 'Speed', val: m.speed},
          {label: 'Fielding', val: m.fielding},
        ];

    return (
      <div
        className="rounded-xl border p-2.5 space-y-2 min-w-0"
        style={{
          backgroundColor: THEME.surfaceRecessed,
          borderColor: THEME.borderHairline,
        }}>
        <div className="flex items-center justify-between gap-1">
          <span
            className="text-[9.5px] font-mono font-bold uppercase tracking-wider truncate"
            style={{color: accentColor}}>
            {sideLabel} · {m.isPitcher ? 'Pitcher' : 'Hitter'}
          </span>
        </div>
        <div className="space-y-1.5">
          {items.map((it) => (
            <div key={it.label} className="space-y-0.5">
              <div className="flex items-center justify-between gap-1 font-mono text-[11px] tabular-nums">
                <span style={{color: THEME.inkSecondary}}>{it.label}</span>
                <span className="flex items-center gap-1">
                  {it.sub && (
                    <span
                      className="text-[9.5px] hidden sm:inline"
                      style={{color: THEME.inkMuted}}>
                      {it.sub}
                    </span>
                  )}
                  <strong
                    style={{
                      color: it.val >= 80 ? THEME.emerald : THEME.inkPrimary,
                    }}>
                    {it.val}
                  </strong>
                </span>
              </div>
              <div
                className="w-full h-1.5 rounded-full overflow-hidden"
                style={{backgroundColor: '#0E1722'}}>
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${clampVal(it.val, 8, 100)}%`,
                    backgroundColor:
                      it.val >= 80
                        ? THEME.emerald
                        : it.val >= 65
                          ? THEME.infoText
                          : '#64748B',
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderSingleRoleStatsCard = (
    m: TradePlayerMetrics,
    sideLabel: string,
    accentColor: string,
  ) => {
    const rows: Array<{label: string; value: string}> = m.isPitcher
      ? [
          {
            label: 'W-L',
            value: m.hasPitcherSample
              ? `${m.pitcherStats.w}-${m.pitcherStats.l}`
              : '—',
          },
          {
            label: 'ERA',
            value:
              m.pitcherStats.outs > 0
                ? formatERA(m.pitcherStats.era, m.pitcherStats.outs)
                : '—',
          },
          {
            label: 'IP',
            value: m.hasPitcherSample ? formatIP(m.pitcherStats.outs) : '—',
          },
          {
            label: 'K',
            value: m.hasPitcherSample ? String(m.pitcherStats.so) : '—',
          },
          {
            label: 'WHIP',
            value:
              m.pitcherStats.outs > 0
                ? formatRate2(m.pitcherStats.whip)
                : '—',
          },
          {
            label: 'SV',
            value: m.hasPitcherSample ? String(m.pitcherStats.sv) : '—',
          },
          {
            label: 'WAR',
            value:
              m.pitcherStats.outs > 0
                ? formatPitcherWAR(m.pitcherStats.war)
                : '—',
          },
        ]
      : [
          {
            label: 'G',
            value: m.hasHitterSample ? String(m.hitterStats.g) : '—',
          },
          {
            label: 'AVG',
            value:
              m.hitterStats.ab > 0 ? formatRate(m.hitterStats.avg) : '—',
          },
          {
            label: 'HR',
            value: m.hasHitterSample ? String(m.hitterStats.hr) : '—',
          },
          {
            label: 'RBI',
            value: m.hasHitterSample ? String(m.hitterStats.rbi) : '—',
          },
          {
            label: 'OPS',
            value:
              m.hitterStats.pa > 0 ? formatRate(m.hitterStats.ops) : '—',
          },
          {
            label: 'K',
            value: m.hasHitterSample ? String(m.hitterStats.so) : '—',
          },
          {
            label: 'WAR',
            value: m.hasHitterSample ? formatWAR(m.hitterStats.war) : '—',
          },
        ];

    return (
      <div
        className="rounded-xl border overflow-hidden min-w-0"
        style={{
          backgroundColor: THEME.surfaceRecessed,
          borderColor: THEME.borderHairline,
        }}>
        <div
          className="px-2.5 py-1.5 border-b flex items-center justify-between gap-1 text-[9.5px] font-mono font-bold uppercase"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
            color: accentColor,
          }}>
          <span className="truncate">
            {sideLabel} · {m.isPitcher ? 'Pitching' : 'Batting'}
          </span>
          {m.usingMinorStats && (
            <span
              className="px-1 rounded text-[8.5px]"
              style={{backgroundColor: THEME.infoBg, color: THEME.infoText}}>
              MiLB
            </span>
          )}
        </div>
        <div className="divide-y divide-[#223142] font-mono text-xs tabular-nums">
          {rows.map((r) => (
            <div
              key={r.label}
              className="px-2.5 py-1.5 flex items-center justify-between gap-2">
              <span
                className="text-[10.5px] font-bold"
                style={{color: THEME.inkMuted}}>
                {r.label}
              </span>
              <span className="font-bold text-[#F3F7FB]">{r.value}</span>
            </div>
          ))}
        </div>
      </div>
    );
  };

  // Same-role aligned stat rows
  const alignedStatRows: Array<{
    key: string;
    label: string;
    dispA: string;
    dispB: string;
    numA: number | null;
    numB: number | null;
    lowerIsBetter?: boolean;
    neutral?: boolean;
  }> = isMixedRoles
    ? []
    : bothPitchers
      ? [
          {
            key: 'wl',
            label: 'W-L',
            dispA: activeA.hasPitcherSample
              ? `${activeA.pitcherStats.w}-${activeA.pitcherStats.l}`
              : '—',
            dispB: activeB.hasPitcherSample
              ? `${activeB.pitcherStats.w}-${activeB.pitcherStats.l}`
              : '—',
            numA: activeA.hasPitcherSample
              ? activeA.pitcherStats.w - activeA.pitcherStats.l * 0.25
              : null,
            numB: activeB.hasPitcherSample
              ? activeB.pitcherStats.w - activeB.pitcherStats.l * 0.25
              : null,
          },
          {
            key: 'era',
            label: 'ERA',
            dispA:
              activeA.pitcherStats.outs > 0
                ? formatERA(activeA.pitcherStats.era, activeA.pitcherStats.outs)
                : '—',
            dispB:
              activeB.pitcherStats.outs > 0
                ? formatERA(activeB.pitcherStats.era, activeB.pitcherStats.outs)
                : '—',
            numA:
              activeA.pitcherStats.outs > 0 ? activeA.pitcherStats.era : null,
            numB:
              activeB.pitcherStats.outs > 0 ? activeB.pitcherStats.era : null,
            lowerIsBetter: true,
          },
          {
            key: 'ip',
            label: 'IP',
            dispA: activeA.hasPitcherSample
              ? formatIP(activeA.pitcherStats.outs)
              : '—',
            dispB: activeB.hasPitcherSample
              ? formatIP(activeB.pitcherStats.outs)
              : '—',
            numA: activeA.hasPitcherSample ? activeA.pitcherStats.outs : null,
            numB: activeB.hasPitcherSample ? activeB.pitcherStats.outs : null,
          },
          {
            key: 'k',
            label: 'K',
            dispA: activeA.hasPitcherSample
              ? String(activeA.pitcherStats.so)
              : '—',
            dispB: activeB.hasPitcherSample
              ? String(activeB.pitcherStats.so)
              : '—',
            numA: activeA.hasPitcherSample ? activeA.pitcherStats.so : null,
            numB: activeB.hasPitcherSample ? activeB.pitcherStats.so : null,
          },
          {
            key: 'whip',
            label: 'WHIP',
            dispA:
              activeA.pitcherStats.outs > 0
                ? formatRate2(activeA.pitcherStats.whip)
                : '—',
            dispB:
              activeB.pitcherStats.outs > 0
                ? formatRate2(activeB.pitcherStats.whip)
                : '—',
            numA:
              activeA.pitcherStats.outs > 0 ? activeA.pitcherStats.whip : null,
            numB:
              activeB.pitcherStats.outs > 0 ? activeB.pitcherStats.whip : null,
            lowerIsBetter: true,
          },
          {
            key: 'sv',
            label: 'SV',
            dispA: activeA.hasPitcherSample
              ? String(activeA.pitcherStats.sv)
              : '—',
            dispB: activeB.hasPitcherSample
              ? String(activeB.pitcherStats.sv)
              : '—',
            numA: activeA.hasPitcherSample ? activeA.pitcherStats.sv : null,
            numB: activeB.hasPitcherSample ? activeB.pitcherStats.sv : null,
          },
          {
            key: 'war',
            label: 'WAR',
            dispA:
              activeA.pitcherStats.outs > 0
                ? formatPitcherWAR(activeA.pitcherStats.war)
                : '—',
            dispB:
              activeB.pitcherStats.outs > 0
                ? formatPitcherWAR(activeB.pitcherStats.war)
                : '—',
            numA:
              activeA.pitcherStats.outs > 0 ? activeA.pitcherStats.war : null,
            numB:
              activeB.pitcherStats.outs > 0 ? activeB.pitcherStats.war : null,
          },
        ]
      : [
          {
            key: 'avg',
            label: 'AVG',
            dispA:
              activeA.hitterStats.ab > 0
                ? formatRate(activeA.hitterStats.avg)
                : '—',
            dispB:
              activeB.hitterStats.ab > 0
                ? formatRate(activeB.hitterStats.avg)
                : '—',
            numA: activeA.hitterStats.ab > 0 ? activeA.hitterStats.avg : null,
            numB: activeB.hitterStats.ab > 0 ? activeB.hitterStats.avg : null,
          },
          {
            key: 'hr',
            label: 'HR',
            dispA: activeA.hasHitterSample
              ? String(activeA.hitterStats.hr)
              : '—',
            dispB: activeB.hasHitterSample
              ? String(activeB.hitterStats.hr)
              : '—',
            numA: activeA.hasHitterSample ? activeA.hitterStats.hr : null,
            numB: activeB.hasHitterSample ? activeB.hitterStats.hr : null,
          },
          {
            key: 'rbi',
            label: 'RBI',
            dispA: activeA.hasHitterSample
              ? String(activeA.hitterStats.rbi)
              : '—',
            dispB: activeB.hasHitterSample
              ? String(activeB.hitterStats.rbi)
              : '—',
            numA: activeA.hasHitterSample ? activeA.hitterStats.rbi : null,
            numB: activeB.hasHitterSample ? activeB.hitterStats.rbi : null,
          },
          {
            key: 'ops',
            label: 'OPS',
            dispA:
              activeA.hitterStats.pa > 0
                ? formatRate(activeA.hitterStats.ops)
                : '—',
            dispB:
              activeB.hitterStats.pa > 0
                ? formatRate(activeB.hitterStats.ops)
                : '—',
            numA: activeA.hitterStats.pa > 0 ? activeA.hitterStats.ops : null,
            numB: activeB.hitterStats.pa > 0 ? activeB.hitterStats.ops : null,
          },
          {
            key: 'k',
            label: 'K',
            dispA: activeA.hasHitterSample
              ? String(activeA.hitterStats.so)
              : '—',
            dispB: activeB.hasHitterSample
              ? String(activeB.hitterStats.so)
              : '—',
            numA: activeA.hasHitterSample ? activeA.hitterStats.so : null,
            numB: activeB.hasHitterSample ? activeB.hitterStats.so : null,
            neutral: true,
          },
          {
            key: 'war',
            label: 'WAR',
            dispA: activeA.hasHitterSample
              ? formatWAR(activeA.hitterStats.war)
              : '—',
            dispB: activeB.hasHitterSample
              ? formatWAR(activeB.hitterStats.war)
              : '—',
            numA: activeA.hasHitterSample ? activeA.hitterStats.war : null,
            numB: activeB.hasHitterSample ? activeB.hitterStats.war : null,
          },
        ];

  const renderPlayerHeaderCard = (
    m: TradePlayerMetrics,
    other: TradePlayerMetrics,
    side: 'OFFERED' | 'REQUESTED',
  ) => {
    const pal = m.team ? resolveTeamPalette(m.team) : null;
    const isOffered = side === 'OFFERED';
    const sideAccent = isOffered ? THEME.emerald : THEME.gold;
    const clubCode = m.team?.code ?? (isOffered ? rivalCode : userCode);
    const higherOvr = m.displayOvr > other.displayOvr;
    const injured = isPlayerInjured(m.player);

    return (
      <button
        type="button"
        data-testid={`trade-compare-header-${side.toLowerCase()}`}
        onClick={() => onOpenPlayerCard(m.player, m.resolved.teamId)}
        title={`Open ${m.player.name} Player Profile Card`}
        className="group w-full text-left rounded-xl border p-2.5 sm:p-3 flex flex-col gap-2 min-w-0 hover:border-[var(--team-accent)] hover:bg-[#1A2A3B] active:scale-[0.99] transition cursor-pointer"
        style={{
          backgroundColor: THEME.surfaceRecessed,
          borderColor: higherOvr ? THEME.emeraldBorder : THEME.borderHairline,
        }}>
        <div className="flex items-center justify-between gap-1 w-full">
          <span
            className="text-[9px] font-mono font-extrabold uppercase tracking-wider truncate"
            style={{color: sideAccent}}>
            {isOffered ? `They Offer (${rivalCode})` : `Your Club (${userCode})`}
          </span>
          <span
            className="inline-flex items-center gap-0.5 text-[9.5px] font-mono shrink-0 opacity-75 group-hover:opacity-100"
            style={{color: THEME.infoText}}>
            <Info size={11} />
            <span className="hidden sm:inline">Card</span>
            <span aria-hidden="true">›</span>
          </span>
        </div>

        <div className="flex items-start gap-2 min-w-0 w-full">
          <PlayerPortrait
            id={m.player.id}
            name={m.player.name}
            ethnicity={m.player.ethnicity}
            age={m.player.age}
            position={m.player.position}
            jerseyNumber={m.player.jerseyNumber}
            portraitSeed={m.player.portraitSeed}
            primaryColor={pal?.primaryColor}
            secondaryColor={pal?.secondaryColor}
            accentColor={pal?.accentColor}
            teamMonogram={pal?.monogram}
            size="sm"
            showJerseyBadge
          />
          <div className="min-w-0 flex-1 space-y-1">
            <div
              className="font-extrabold text-xs sm:text-sm uppercase tracking-tight leading-tight truncate group-hover:underline"
              style={{
                fontFamily: THEME.fontDisplay,
                color: THEME.inkPrimary,
              }}>
              {m.player.name}
            </div>
            <div className="flex flex-wrap items-center gap-1 text-[9.5px] font-mono">
              <span
                className="px-1 py-0.5 rounded border font-bold"
                style={{
                  backgroundColor: THEME.cardBg,
                  borderColor: pal ? `${pal.accentColor}55` : THEME.borderHairline,
                  color: THEME.inkPrimary,
                }}>
                {clubCode}
              </span>
              <span
                className="px-1 py-0.5 rounded border font-bold"
                style={{
                  backgroundColor: THEME.cardBg,
                  borderColor: THEME.borderHairline,
                  color: THEME.inkPrimary,
                }}>
                {m.player.position}
              </span>
              {m.player.level === 'MILB' && (
                <span
                  className="px-1 py-0.5 rounded font-bold"
                  style={{
                    backgroundColor: THEME.infoBg,
                    color: THEME.infoText,
                  }}>
                  MiLB
                </span>
              )}
              {injured && m.player.injury && (
                <span
                  className="px-1 py-0.5 rounded font-bold"
                  style={{
                    backgroundColor: THEME.crimsonSoft,
                    color: THEME.crimson,
                  }}>
                  IL {m.player.injury.daysRemaining}d
                </span>
              )}
            </div>
          </div>
        </div>

        <div
          className="w-full rounded-lg border px-2 py-1.5 flex flex-wrap items-center justify-between gap-1 text-[10px] font-mono tabular-nums"
          style={{
            backgroundColor: THEME.cardBg,
            borderColor: THEME.borderHairline,
          }}>
          <div className="flex items-center gap-1.5" style={{color: THEME.inkSecondary}}>
            <span>Age {m.player.age}</span>
            <span>·</span>
            <span>
              {m.player.bats}/{m.player.throws}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <FanSentimentIconBadge player={m.player} size="xs" />
            <span
              className="px-1.5 py-0.5 rounded font-extrabold text-xs leading-none"
              style={{
                backgroundColor: higherOvr
                  ? THEME.emeraldSoft
                  : THEME.surfaceRecessed,
                color: higherOvr ? '#34D399' : THEME.inkPrimary,
              }}>
              OVR {m.displayOvr}
            </span>
          </div>
        </div>
      </button>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Trade Offer Comparison: ${offer.rivalTeamName} vs ${userTeam?.city ?? 'Your Club'}`}
      data-testid="trade-offer-comparison-modal"
      data-playground-modal="true"
      className="fixed inset-0 z-[65] flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-[2px]"
      onClick={onClose}>
      <div
        className="w-[calc(100vw-1rem)] max-w-2xl max-h-[calc(100dvh-16px)] sm:max-h-[92dvh] flex flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.infoBorder,
          color: THEME.inkPrimary,
        }}
        onClick={(e) => e.stopPropagation()}>
        {/* Sticky Header */}
        <div
          className="px-3 sm:px-4 py-2.5 border-b flex items-center justify-between gap-2 shrink-0"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <div className="min-w-0">
            <h2
              className="text-base sm:text-lg font-extrabold uppercase tracking-wider leading-tight truncate flex items-center gap-1.5"
              style={{fontFamily: THEME.fontDisplay, color: THEME.infoText}}>
              <span aria-hidden="true">⇄</span>
              <span>Trade Offer Comparison</span>
            </h2>
            <p
              className="text-[10.5px] font-mono truncate"
              style={{color: THEME.inkSecondary}}>
              {offer.rivalTeamName} ({rivalCode}) vs {userCode} · Tap either
              player header for full card
            </p>
          </div>
          <button
            type="button"
            data-testid="trade-compare-close-x"
            onClick={onClose}
            aria-label="Close Trade Offer Comparison"
            className="min-w-[38px] min-h-[38px] rounded-xl border flex items-center justify-center hover:bg-[#1C2C3D] shrink-0"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
              color: THEME.inkPrimary,
            }}>
            <X size={17} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto touch-auto p-2.5 sm:p-4 space-y-3">
          {/* Compact Package Summary (Multi-Player / Picks / Combined OVR & CR) */}
          {isMultiPackage && (
            <section
              data-testid="trade-compare-package-summary"
              className="rounded-xl border p-2.5 space-y-2"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
              }}>
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span
                  className="text-[10px] font-mono font-extrabold uppercase tracking-wider"
                  style={{color: THEME.inkSecondary}}>
                  Package Totals
                </span>
                <span
                  className="px-2 py-0.5 rounded border text-[10px] font-mono font-bold tabular-nums"
                  style={{
                    backgroundColor:
                      netPayrollDeltaM <= 0
                        ? THEME.emeraldSoft
                        : THEME.goldSoft,
                    borderColor:
                      netPayrollDeltaM <= 0
                        ? THEME.emeraldBorder
                        : THEME.goldBorder,
                    color: netPayrollDeltaM <= 0 ? THEME.emerald : THEME.gold,
                  }}>
                  Payroll Δ:{' '}
                  {Math.abs(netPayrollDeltaM) < 0.05
                    ? 'Even CR'
                    : formatCreditsM(netPayrollDeltaM, true)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px] font-mono tabular-nums">
                <div
                  className="rounded-lg border p-2 space-y-1 min-w-0"
                  style={{
                    backgroundColor: THEME.cardBg,
                    borderColor: THEME.borderHairline,
                  }}>
                  <div
                    className="text-[9.5px] font-bold uppercase"
                    style={{color: THEME.emerald}}>
                    {rivalCode} Sends ({offeredPlayers.length}P
                    {offeredPicks.length > 0 ? ` + ${offeredPicks.length} Pk` : ''})
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[#F3F7FB] font-bold">
                    <span>
                      OVR {offeredOvrSum}
                      {offeredPlayers.length > 1 ? ` (Avg ${offeredOvrAvg})` : ''}
                    </span>
                    <span>{formatSalaryM(offeredTotalSal)}</span>
                  </div>
                  {offeredPicks.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {offeredPicks.map((pk) => (
                        <span
                          key={pk.id}
                          className="px-1.5 py-0.5 rounded border text-[9px] font-bold"
                          style={{
                            backgroundColor: THEME.goldSoft,
                            borderColor: THEME.goldBorder,
                            color: THEME.gold,
                          }}>
                          {pk.name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div
                  className="rounded-lg border p-2 space-y-1 min-w-0"
                  style={{
                    backgroundColor: THEME.cardBg,
                    borderColor: THEME.borderHairline,
                  }}>
                  <div
                    className="text-[9.5px] font-bold uppercase"
                    style={{color: THEME.gold}}>
                    {userCode} Sends ({requestedPlayers.length}P
                    {requestedPicks.length > 0
                      ? ` + ${requestedPicks.length} Pk`
                      : ''}
                    )
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[#F3F7FB] font-bold">
                    <span>
                      OVR {requestedOvrSum}
                      {requestedPlayers.length > 1
                        ? ` (Avg ${requestedOvrAvg})`
                        : ''}
                    </span>
                    <span>{formatSalaryM(requestedTotalSal)}</span>
                  </div>
                  {requestedPicks.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {requestedPicks.map((pk) => (
                        <span
                          key={pk.id}
                          className="px-1.5 py-0.5 rounded border text-[9px] font-bold"
                          style={{
                            backgroundColor: THEME.goldSoft,
                            borderColor: THEME.goldBorder,
                            color: THEME.gold,
                          }}>
                          {pk.name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* Multi-Player Switcher Pills (When Either Side Has 2+ Players) */}
          {(offeredPlayers.length > 1 || requestedPlayers.length > 1) && (
            <div
              data-testid="trade-compare-multi-switcher"
              className="grid grid-cols-2 gap-2">
              <div className="flex flex-wrap gap-1 min-w-0">
                {offeredMetricsList.map((m, idx) => {
                  const active = idx === safeOfferedIdx;
                  return (
                    <button
                      key={m.player.id}
                      type="button"
                      data-testid={`trade-compare-pick-offered-${idx}`}
                      onClick={() => {
                        gameAudio.playCrispClick();
                        setSelectedOfferedIdx(idx);
                      }}
                      className="px-2 py-1 min-h-[32px] rounded-lg border text-[10.5px] font-mono font-bold transition-colors truncate max-w-full"
                      style={{
                        backgroundColor: active
                          ? THEME.emeraldSoft
                          : THEME.surfaceRecessed,
                        borderColor: active
                          ? THEME.emerald
                          : THEME.borderHairline,
                        color: active ? THEME.emerald : THEME.inkSecondary,
                      }}>
                      {getShortPillName(m.player.name)} · {m.player.position} (
                      {m.displayOvr})
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap gap-1 min-w-0">
                {requestedMetricsList.map((m, idx) => {
                  const active = idx === safeRequestedIdx;
                  return (
                    <button
                      key={m.player.id}
                      type="button"
                      data-testid={`trade-compare-pick-requested-${idx}`}
                      onClick={() => {
                        gameAudio.playCrispClick();
                        setSelectedRequestedIdx(idx);
                      }}
                      className="px-2 py-1 min-h-[32px] rounded-lg border text-[10.5px] font-mono font-bold transition-colors truncate max-w-full"
                      style={{
                        backgroundColor: active
                          ? THEME.goldSoft
                          : THEME.surfaceRecessed,
                        borderColor: active ? THEME.gold : THEME.borderHairline,
                        color: active ? THEME.gold : THEME.inkSecondary,
                      }}>
                      {getShortPillName(m.player.name)} · {m.player.position} (
                      {m.displayOvr})
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 1. Player Identity Headers (Clickable to Open Full Player Card) */}
          <div className="grid grid-cols-2 gap-2 sm:gap-3">
            {renderPlayerHeaderCard(activeA, activeB, 'OFFERED')}
            {renderPlayerHeaderCard(activeB, activeA, 'REQUESTED')}
          </div>

          {/* 2. Contract (Franchise Credits ONLY — ZERO $) */}
          <section
            data-testid="trade-compare-contract-section"
            className="rounded-xl border overflow-hidden"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
            }}>
            <div
              className="px-3 py-1.5 border-b flex items-center justify-between gap-2 text-[10.5px] font-mono font-extrabold uppercase tracking-wider"
              style={{
                backgroundColor: THEME.headerBg,
                borderColor: THEME.borderHairline,
                color: THEME.inkPrimary,
              }}>
              <span>Contract (CR)</span>
              <span style={{color: THEME.inkMuted}}>Franchise Credits</span>
            </div>
            <div className="divide-y divide-[#223142] font-mono text-xs tabular-nums">
              <div className="grid grid-cols-[minmax(0,1fr)_76px_minmax(0,1fr)] sm:grid-cols-[minmax(0,1fr)_104px_minmax(0,1fr)] items-center px-2.5 sm:px-3.5 py-2 gap-1.5">
                <div className="text-right font-bold text-[#F3F7FB] truncate">
                  {formatSalaryM(activeA.salaryM)}
                </div>
                <div
                  className="text-center text-[10px] font-bold uppercase"
                  style={{color: THEME.inkMuted}}>
                  Annual
                </div>
                <div className="text-left font-bold text-[#F3F7FB] truncate">
                  {formatSalaryM(activeB.salaryM)}
                </div>
              </div>

              <div className="grid grid-cols-[minmax(0,1fr)_76px_minmax(0,1fr)] sm:grid-cols-[minmax(0,1fr)_104px_minmax(0,1fr)] items-center px-2.5 sm:px-3.5 py-2 gap-1.5">
                <div
                  className="text-right font-semibold truncate"
                  style={{color: THEME.inkSecondary}}>
                  {activeA.yearsRemaining}y{' '}
                  {activeA.player.level === 'MILB' ? '(MiLB)' : 'left'}
                </div>
                <div
                  className="text-center text-[10px] font-bold uppercase"
                  style={{color: THEME.inkMuted}}>
                  Term
                </div>
                <div
                  className="text-left font-semibold truncate"
                  style={{color: THEME.inkSecondary}}>
                  {activeB.yearsRemaining}y{' '}
                  {activeB.player.level === 'MILB' ? '(MiLB)' : 'left'}
                </div>
              </div>

              <div className="grid grid-cols-[minmax(0,1fr)_76px_minmax(0,1fr)] sm:grid-cols-[minmax(0,1fr)_104px_minmax(0,1fr)] items-center px-2.5 sm:px-3.5 py-2 gap-1.5">
                <div
                  className="text-right font-semibold truncate"
                  style={{color: THEME.inkSecondary}}>
                  {formatCreditsM(activeA.totalRemainingM)}
                </div>
                <div
                  className="text-center text-[10px] font-bold uppercase"
                  style={{color: THEME.inkMuted}}>
                  Total Left
                </div>
                <div
                  className="text-left font-semibold truncate"
                  style={{color: THEME.inkSecondary}}>
                  {formatCreditsM(activeB.totalRemainingM)}
                </div>
              </div>
            </div>
          </section>

          {/* 3. Key Attributes (Mirrored for Same Role, Split Role Cards for Hitter vs Pitcher) */}
          <section
            data-testid="trade-compare-attributes-section"
            className="rounded-xl border overflow-hidden"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
            }}>
            <div
              className="px-3 py-1.5 border-b flex items-center justify-between gap-2 text-[10.5px] font-mono font-extrabold uppercase tracking-wider"
              style={{
                backgroundColor: THEME.headerBg,
                borderColor: THEME.borderHairline,
                color: THEME.inkPrimary,
              }}>
              <span>Key Attributes &amp; Pulse</span>
              <span className="text-[9.5px]" style={{color: THEME.inkMuted}}>
                {isMixedRoles
                  ? 'Hitter vs Pitcher'
                  : bothPitchers
                    ? 'Pitcher Tools'
                    : 'Hitter Tools'}
              </span>
            </div>

            <div className="p-2.5 sm:p-3 space-y-2.5">
              {/* Shared Ratings: OVR, POT, Fan Sentiment, Morale */}
              <div className="space-y-2">{sharedRows.map(renderMirrorRow)}</div>

              <div
                className="border-t pt-2.5"
                style={{borderColor: THEME.borderHairline}}>
                {isMixedRoles ? (
                  <div className="grid grid-cols-2 gap-2">
                    {renderSingleRoleToolsCard(activeA, rivalCode, THEME.emerald)}
                    {renderSingleRoleToolsCard(activeB, userCode, THEME.gold)}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {roleAttrRows.map(renderMirrorRow)}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* 4. Season Stats Side-by-Side */}
          <section
            data-testid="trade-compare-stats-section"
            className="rounded-xl border overflow-hidden"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
            }}>
            <div
              className="px-3 py-1.5 border-b flex items-center justify-between gap-2 text-[10.5px] font-mono font-extrabold uppercase tracking-wider"
              style={{
                backgroundColor: THEME.headerBg,
                borderColor: THEME.borderHairline,
                color: THEME.inkPrimary,
              }}>
              <span>{season.year} Season Stats</span>
              <span className="text-[9.5px]" style={{color: THEME.inkMuted}}>
                {isMixedRoles
                  ? 'Role-Specific Lines'
                  : bothPitchers
                    ? 'Pitching'
                    : 'Batting'}
              </span>
            </div>

            {isMixedRoles ? (
              <div className="p-2.5 grid grid-cols-2 gap-2">
                {renderSingleRoleStatsCard(activeA, rivalCode, THEME.emerald)}
                {renderSingleRoleStatsCard(activeB, userCode, THEME.gold)}
              </div>
            ) : (
              <div className="divide-y divide-[#223142] font-mono text-xs tabular-nums">
                {(activeA.usingMinorStats || activeB.usingMinorStats) && (
                  <div
                    className="px-3 py-1.5 text-[10px] flex items-center justify-between"
                    style={{
                      backgroundColor: THEME.infoBg,
                      color: THEME.infoText,
                    }}>
                    <span>
                      {activeA.usingMinorStats ? `${rivalCode}: MiLB stats` : `${rivalCode}: PLB stats`}
                    </span>
                    <span>
                      {activeB.usingMinorStats ? `${userCode}: MiLB stats` : `${userCode}: PLB stats`}
                    </span>
                  </div>
                )}
                {alignedStatRows.map((row) => {
                  const bothHave =
                    !row.neutral && row.numA !== null && row.numB !== null;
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
                      className="grid grid-cols-[minmax(0,1fr)_76px_minmax(0,1fr)] sm:grid-cols-[minmax(0,1fr)_104px_minmax(0,1fr)] items-center px-3 py-1.5 gap-1.5">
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
                      <div
                        className="text-center text-[10px] font-bold uppercase"
                        style={{color: THEME.inkMuted}}>
                        {row.label}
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
            )}
          </section>
        </div>

        {/* Sticky Footer */}
        <div
          className="px-3 sm:px-4 py-2.5 border-t flex items-center justify-between gap-2 shrink-0"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <span
            className="hidden sm:inline text-[11px] font-mono"
            style={{color: THEME.inkMuted}}>
            Closing returns directly to the trade offer
          </span>
          <button
            type="button"
            data-testid="trade-compare-back-btn"
            onClick={onClose}
            className="w-full sm:w-auto px-4 py-2 min-h-[40px] rounded-xl font-extrabold text-xs uppercase tracking-wider inline-flex items-center justify-center gap-1.5 transition-opacity hover:opacity-95 ml-auto"
            style={{backgroundColor: '#EDF4FC', color: '#0A1118'}}>
            <ArrowLeft size={14} />
            <span>Back to Trade Offer</span>
          </button>
        </div>
      </div>
    </div>
  );
}
