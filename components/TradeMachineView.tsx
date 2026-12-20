import {
  ArrowLeft,
  Clock,
  Info,
  RotateCw,
  Shield,
  Sparkles,
  X,
} from 'lucide-react';
import React, {useEffect, useMemo, useState} from 'react';
import {formatDateReadable} from '../baseballEngine';
import type {
  DraftPickAsset,
  Player,
  Position,
  SeasonState,
  Team,
} from '../baseballTypes';
import {
  MIN_PRO_HITTERS,
  MIN_PRO_PITCHERS,
  resolveTeamPalette,
  THEME,
  TRADE_DEADLINE_DAY,
} from '../constants';
import {
  formatCreditsM,
  formatSalaryM,
  getPlayerContractYearsRemaining,
  getPlayerCurrentSeasonSalaryM,
  getTeamPayroll,
} from '../franchiseEngine';
import {getScoutedPlayerView, isPlayerInjured} from '../staffEngine';
import {
  ClubDirection,
  computeClubTradeProfile,
  evaluateDraftPickTradeValue,
  evaluateTradeProposal,
  getPlayerTradeLockLabel,
  getTradableDraftPicksForTeam,
  getTradeDeadlineStatus,
  getTradeGradeBadgeStyle,
  isPlayerTradeLocked,
  MAX_ASSETS_PER_SIDE,
  suggestTradeCounter,
  TRADE_DEADLINE_PASSED_MESSAGE,
  TradeExecutionResult,
  TradeProposalInput,
  TradeVerdict,
} from '../tradeEngine';
import {
  getProRosterCounts,
  isPitcherPlayerSafe,
} from '../utils/rosterLegality';
import {FanSentimentIconBadge} from './FanSentimentBadge';
import {PlayerPortrait} from './PlayerPortrait';
import {HeadScoutBanner} from './StaffPanel';

type AssetTab = 'PLB' | 'MINORS' | 'PICKS';
type PosFilter = 'ALL' | 'C' | 'IF' | 'OF' | 'SP' | 'RP';

function matchesPosFilter(pos: Position, filter: PosFilter): boolean {
  if (filter === 'ALL') return true;
  if (filter === 'C') return pos === 'C';
  if (filter === 'IF')
    return pos === '1B' || pos === '2B' || pos === '3B' || pos === 'SS';
  if (filter === 'OF')
    return pos === 'LF' || pos === 'CF' || pos === 'RF' || pos === 'DH';
  if (filter === 'SP') return pos === 'SP';
  if (filter === 'RP') return pos === 'RP' || pos === 'CL';
  return true;
}

function directionBadgeStyle(dir: ClubDirection): React.CSSProperties {
  if (dir === 'Contender') {
    return {
      backgroundColor: THEME.emeraldSoft,
      color: THEME.emerald,
      borderColor: THEME.emeraldBorder,
    };
  }
  if (dir === 'Rebuilding') {
    return {
      backgroundColor: THEME.infoBg,
      color: THEME.infoText,
      borderColor: THEME.infoBorder,
    };
  }
  return {
    backgroundColor: THEME.goldSoft,
    color: THEME.gold,
    borderColor: THEME.goldBorder,
  };
}

function verdictStyle(verdict: TradeVerdict): {
  bg: string;
  border: string;
  text: string;
  bar: string;
} {
  switch (verdict) {
    case 'Strong Offer':
    case 'Likely Accept':
      return {
        bg: THEME.emeraldSoft,
        border: THEME.emeraldBorder,
        text: THEME.emerald,
        bar: THEME.emerald,
      };
    case 'Close':
      return {
        bg: THEME.goldSoft,
        border: THEME.goldBorder,
        text: THEME.gold,
        bar: THEME.gold,
      };
    case 'Needs Sweetener':
      return {
        bg: 'rgba(251, 146, 60, 0.14)',
        border: 'rgba(251, 146, 60, 0.36)',
        text: '#FB923C',
        bar: '#FB923C',
      };
    case 'Not Close':
    default:
      return {
        bg: THEME.crimsonSoft,
        border: THEME.crimsonBorder,
        text: THEME.crimson,
        bar: THEME.crimson,
      };
  }
}

export interface TradePrefillTarget {
  partnerTeamId: string;
  partnerPlayerId?: string;
  userPlayerId?: string;
  partnerPlayerIds?: string[];
  partnerPickIds?: string[];
  userPlayerIds?: string[];
  userPickIds?: string[];
  bannerText?: string;
  nonce: number;
}

export function TradeMachineView({
  season,
  prefillTarget,
  onConsumePrefill,
  onExecuteTrade,
  onOpenPlayerCard,
}: {
  season: SeasonState;
  prefillTarget: TradePrefillTarget | null;
  onConsumePrefill?: () => void;
  onExecuteTrade: (proposal: TradeProposalInput) => TradeExecutionResult;
  onOpenPlayerCard: (player: Player, teamId?: string) => void;
}) {
  const userTeam = season.teams[season.userTeamId];
  const partnerTeams = useMemo(
    () =>
      season.teamOrder
        .filter((tid) => tid !== season.userTeamId)
        .map((tid) => season.teams[tid])
        .filter((t): t is Team => Boolean(t))
        .sort((a, b) => a.city.localeCompare(b.city)),
    [season.teamOrder, season.teams, season.userTeamId],
  );

  const [partnerTeamId, setPartnerTeamId] = useState<string>(
    () =>
      (prefillTarget?.partnerTeamId &&
      prefillTarget.partnerTeamId !== season.userTeamId
        ? prefillTarget.partnerTeamId
        : partnerTeams[0]?.id) ?? '',
  );

  const [userPlayerIds, setUserPlayerIds] = useState<string[]>([]);
  const [userPickIds, setUserPickIds] = useState<string[]>([]);
  const [partnerPlayerIds, setPartnerPlayerIds] = useState<string[]>([]);
  const [partnerPickIds, setPartnerPickIds] = useState<string[]>([]);

  const [userAssetTab, setUserAssetTab] = useState<AssetTab>('PLB');
  const [partnerAssetTab, setPartnerAssetTab] = useState<AssetTab>('PLB');
  const [userPosFilter, setUserPosFilter] = useState<PosFilter>('ALL');
  const [partnerPosFilter, setPartnerPosFilter] = useState<PosFilter>('ALL');

  const [feedbackBanner, setFeedbackBanner] = useState<{
    tone: 'emerald' | 'crimson' | 'gold';
    text: string;
  } | null>(null);

  // Sync partner if user switches active club or prefill arrives from Player Almanac Card
  useEffect(() => {
    if (
      !partnerTeamId ||
      partnerTeamId === season.userTeamId ||
      !season.teams[partnerTeamId]
    ) {
      const next = partnerTeams[0]?.id ?? '';
      setPartnerTeamId(next);
      setUserPlayerIds([]);
      setUserPickIds([]);
      setPartnerPlayerIds([]);
      setPartnerPickIds([]);
    }
  }, [partnerTeamId, partnerTeams, season.teams, season.userTeamId]);

  useEffect(() => {
    if (!prefillTarget) return;
    if (
      prefillTarget.partnerTeamId &&
      prefillTarget.partnerTeamId !== season.userTeamId &&
      season.teams[prefillTarget.partnerTeamId]
    ) {
      const pTeam = season.teams[prefillTarget.partnerTeamId];
      const uTeam = season.teams[season.userTeamId];
      setPartnerTeamId(pTeam.id);

      const rawUserPids = prefillTarget.userPlayerIds?.length
        ? prefillTarget.userPlayerIds
        : prefillTarget.userPlayerId
          ? [prefillTarget.userPlayerId]
          : [];
      const validUPlayers: Player[] = [];
      if (uTeam) {
        for (const pid of rawUserPids) {
          const cand =
            uTeam.roster.find((p) => p.id === pid) ??
            uTeam.minorRoster?.find((p) => p.id === pid);
          if (cand && !isPlayerTradeLocked(cand, season.year)) {
            validUPlayers.push(cand);
          }
        }
      }
      setUserPlayerIds(validUPlayers.map((p) => p.id));
      if (validUPlayers[0]) {
        setUserAssetTab(validUPlayers[0].level === 'MILB' ? 'MINORS' : 'PLB');
      }

      const rawPartnerPids = prefillTarget.partnerPlayerIds?.length
        ? prefillTarget.partnerPlayerIds
        : prefillTarget.partnerPlayerId
          ? [prefillTarget.partnerPlayerId]
          : [];
      const validPPlayers: Player[] = [];
      for (const pid of rawPartnerPids) {
        const cand =
          pTeam.roster.find((p) => p.id === pid) ??
          pTeam.minorRoster?.find((p) => p.id === pid);
        if (cand && !isPlayerTradeLocked(cand, season.year)) {
          validPPlayers.push(cand);
        }
      }
      setPartnerPlayerIds(validPPlayers.map((p) => p.id));
      if (validPPlayers[0]) {
        setPartnerAssetTab(
          validPPlayers[0].level === 'MILB' ? 'MINORS' : 'PLB',
        );
      }

      const validUPickSet = new Set(
        (uTeam ? getTradableDraftPicksForTeam(season, uTeam.id) : []).map(
          (pk) => pk.id,
        ),
      );
      const validPPickSet = new Set(
        getTradableDraftPicksForTeam(season, pTeam.id).map((pk) => pk.id),
      );
      const loadedUPicks = (prefillTarget.userPickIds ?? []).filter((id) =>
        validUPickSet.has(id),
      );
      const loadedPPicks = (prefillTarget.partnerPickIds ?? []).filter((id) =>
        validPPickSet.has(id),
      );
      setUserPickIds(loadedUPicks);
      setPartnerPickIds(loadedPPicks);

      if (prefillTarget.bannerText) {
        setFeedbackBanner({tone: 'gold', text: prefillTarget.bannerText});
      } else if (validPPlayers[0]) {
        setFeedbackBanner({
          tone: 'gold',
          text: validUPlayers[0]
            ? `Loaded ${validPPlayers[0].name} (${pTeam.code}) for ${validUPlayers[0].name} (${uTeam?.code ?? 'YOU'}) into the Trade Machine. Adjust players or Draft Picks to finalize your offer.`
            : `Loaded ${validPPlayers[0].name} (${pTeam.code}) into the Trade Machine. Add outgoing players or Draft Picks to build your offer.`,
        });
      }
      onConsumePrefill?.();
    }
  }, [prefillTarget, season.teams, season.userTeamId, season.year, onConsumePrefill]);

  const partnerTeam = season.teams[partnerTeamId] ?? partnerTeams[0];

  const userProfile = useMemo(
    () => (userTeam ? computeClubTradeProfile(userTeam, season) : null),
    [userTeam, season],
  );
  const partnerProfile = useMemo(
    () => (partnerTeam ? computeClubTradeProfile(partnerTeam, season) : null),
    [partnerTeam, season],
  );

  const userTradablePicks = useMemo(
    () => (userTeam ? getTradableDraftPicksForTeam(season, userTeam.id) : []),
    [season, userTeam],
  );
  const partnerTradablePicks = useMemo(
    () =>
      partnerTeam ? getTradableDraftPicksForTeam(season, partnerTeam.id) : [],
    [season, partnerTeam],
  );

  // Strip any stale IDs if rosters/picks changed after simulating or executing trades
  const validUserPlayerIds = useMemo(() => {
    if (!userTeam) return [];
    const set = new Set([
      ...userTeam.roster.map((p) => p.id),
      ...(userTeam.minorRoster ?? []).map((p) => p.id),
    ]);
    return userPlayerIds.filter((id) => set.has(id));
  }, [userTeam, userPlayerIds]);

  const validUserPickIds = useMemo(() => {
    const set = new Set(userTradablePicks.map((pk) => pk.id));
    return userPickIds.filter((id) => set.has(id));
  }, [userTradablePicks, userPickIds]);

  const validPartnerPlayerIds = useMemo(() => {
    if (!partnerTeam) return [];
    const set = new Set([
      ...partnerTeam.roster.map((p) => p.id),
      ...(partnerTeam.minorRoster ?? []).map((p) => p.id),
    ]);
    return partnerPlayerIds.filter((id) => set.has(id));
  }, [partnerTeam, partnerPlayerIds]);

  const validPartnerPickIds = useMemo(() => {
    const set = new Set(partnerTradablePicks.map((pk) => pk.id));
    return partnerPickIds.filter((id) => set.has(id));
  }, [partnerTradablePicks, partnerPickIds]);

  const proposal: TradeProposalInput = useMemo(
    () => ({
      partnerTeamId: partnerTeam?.id ?? '',
      userPlayerIds: validUserPlayerIds,
      userPickIds: validUserPickIds,
      partnerPlayerIds: validPartnerPlayerIds,
      partnerPickIds: validPartnerPickIds,
    }),
    [
      partnerTeam?.id,
      validUserPlayerIds,
      validUserPickIds,
      validPartnerPlayerIds,
      validPartnerPickIds,
    ],
  );

  const deadline = useMemo(() => getTradeDeadlineStatus(season), [season]);
  const tradeClosed = !deadline.isOpen;

  const evaluation = useMemo(
    () => evaluateTradeProposal(season, proposal),
    [season, proposal],
  );

  if (!userTeam || !partnerTeam || !userProfile || !partnerProfile) return null;

  const userSentCount = validUserPlayerIds.length + validUserPickIds.length;
  const partnerSentCount =
    validPartnerPlayerIds.length + validPartnerPickIds.length;

  const projectedUserPro = (() => {
    const cur = getProRosterCounts(userTeam);
    let total = cur.total;
    let hitters = cur.hitters;
    let pitchers = cur.pitchers;
    for (const pid of validUserPlayerIds) {
      const p = userTeam.roster.find((x) => x.id === pid);
      if (!p) continue;
      total -= 1;
      if (isPitcherPlayerSafe(p)) pitchers -= 1;
      else hitters -= 1;
    }
    for (const pid of validPartnerPlayerIds) {
      const p = partnerTeam.roster.find((x) => x.id === pid);
      if (!p) continue;
      total += 1;
      if (isPitcherPlayerSafe(p)) pitchers += 1;
      else hitters += 1;
    }
    const underMin = hitters < MIN_PRO_HITTERS || pitchers < MIN_PRO_PITCHERS;
    return {total, hitters, pitchers, underMin};
  })();

  const handleSelectPartner = (nextId: string) => {
    if (nextId === partnerTeam.id) return;
    setPartnerTeamId(nextId);
    setPartnerPlayerIds([]);
    setPartnerPickIds([]);
    setFeedbackBanner(null);
  };

  const handleClearDeal = () => {
    setUserPlayerIds([]);
    setUserPickIds([]);
    setPartnerPlayerIds([]);
    setPartnerPickIds([]);
    setFeedbackBanner(null);
  };

  const toggleUserPlayer = (player: Player) => {
    if (tradeClosed || isPlayerTradeLocked(player, season.year)) return;
    setFeedbackBanner(null);
    setUserPlayerIds((prev) => {
      if (prev.includes(player.id)) {
        return prev.filter((id) => id !== player.id);
      }
      if (prev.length + validUserPickIds.length >= MAX_ASSETS_PER_SIDE) {
        return prev;
      }
      return [...prev, player.id];
    });
  };

  const toggleUserPick = (pick: DraftPickAsset) => {
    if (tradeClosed) return;
    setFeedbackBanner(null);
    setUserPickIds((prev) => {
      if (prev.includes(pick.id)) {
        return prev.filter((id) => id !== pick.id);
      }
      if (validUserPlayerIds.length + prev.length >= MAX_ASSETS_PER_SIDE) {
        return prev;
      }
      return [...prev, pick.id];
    });
  };

  const togglePartnerPlayer = (player: Player) => {
    if (tradeClosed || isPlayerTradeLocked(player, season.year)) return;
    setFeedbackBanner(null);
    setPartnerPlayerIds((prev) => {
      if (prev.includes(player.id)) {
        return prev.filter((id) => id !== player.id);
      }
      if (prev.length + validPartnerPickIds.length >= MAX_ASSETS_PER_SIDE) {
        return prev;
      }
      return [...prev, player.id];
    });
  };

  const togglePartnerPick = (pick: DraftPickAsset) => {
    if (tradeClosed) return;
    setFeedbackBanner(null);
    setPartnerPickIds((prev) => {
      if (prev.includes(pick.id)) {
        return prev.filter((id) => id !== pick.id);
      }
      if (validPartnerPlayerIds.length + prev.length >= MAX_ASSETS_PER_SIDE) {
        return prev;
      }
      return [...prev, pick.id];
    });
  };

  const handleProposeTrade = () => {
    if (tradeClosed) {
      setFeedbackBanner({
        tone: 'crimson',
        text: TRADE_DEADLINE_PASSED_MESSAGE,
      });
      return;
    }
    const res = onExecuteTrade(proposal);
    if (res.ok) {
      setUserPlayerIds([]);
      setUserPickIds([]);
      setPartnerPlayerIds([]);
      setPartnerPickIds([]);
      const gr = res.gradeReport;
      const gradeSummary = gr
        ? `Grade ${gr.grade} (${gr.perceptionDelta > 0 ? `+${gr.perceptionDelta}` : gr.perceptionDelta === 0 ? '±0' : `${gr.perceptionDelta}`} League Perception) — ${gr.rationale}`
        : res.message;
      setFeedbackBanner({
        tone:
          gr && (gr.grade === 'D' || gr.grade === 'F' || gr.grade === 'C-')
            ? 'crimson'
            : gr && (gr.grade === 'C' || gr.grade === 'C+' || gr.grade === 'B-')
              ? 'gold'
              : 'emerald',
        text: `Trade Completed! ${gradeSummary}`,
      });
    } else {
      setFeedbackBanner({
        tone: 'crimson',
        text: res.message,
      });
    }
  };

  const handleSuggestCounter = () => {
    if (tradeClosed) {
      setFeedbackBanner({
        tone: 'crimson',
        text: TRADE_DEADLINE_PASSED_MESSAGE,
      });
      return;
    }
    const sug = suggestTradeCounter(season, proposal);
    if (sug.ok) {
      setUserPlayerIds(sug.userPlayerIds);
      setUserPickIds(sug.userPickIds);
      setPartnerPlayerIds(sug.partnerPlayerIds);
      setPartnerPickIds(sug.partnerPickIds);
      setFeedbackBanner({
        tone: 'gold',
        text: sug.message,
      });
    } else {
      setFeedbackBanner({
        tone: 'crimson',
        text: sug.message,
      });
    }
  };

  const userHeadScout = userTeam.staff?.headScout;
  const vStyle = verdictStyle(evaluation.verdict);
  const completedTrades = season.completedTrades ?? [];

  const formatPickShort = (pk: DraftPickAsset, ownerId: string) => {
    const origCode =
      season.teams[pk.originalTeamId]?.code ?? pk.originalTeamId.toUpperCase();
    return pk.originalTeamId === ownerId
      ? `${pk.year} Rd ${pk.round}`
      : `${pk.year} Rd ${pk.round} (via ${origCode})`;
  };

  const renderAssetColumn = (side: 'USER' | 'PARTNER') => {
    const isUser = side === 'USER';
    const club = isUser ? userTeam : partnerTeam;
    const activeTab = isUser ? userAssetTab : partnerAssetTab;
    const setActiveTab = isUser ? setUserAssetTab : setPartnerAssetTab;
    const posFilter = isUser ? userPosFilter : partnerPosFilter;
    const setPosFilter = isUser ? setUserPosFilter : setPartnerPosFilter;
    const selectedPlayerIds = isUser
      ? validUserPlayerIds
      : validPartnerPlayerIds;
    const selectedPickIds = isUser ? validUserPickIds : validPartnerPickIds;
    const selectedCount = selectedPlayerIds.length + selectedPickIds.length;
    const atLimit = selectedCount >= MAX_ASSETS_PER_SIDE;
    const picksList = isUser ? userTradablePicks : partnerTradablePicks;
    const mlbList = [...club.roster]
      .filter((p) => matchesPosFilter(p.position, posFilter))
      .sort((a, b) => b.overall - a.overall);
    const minorList = [...(club.minorRoster ?? [])]
      .filter((p) => matchesPosFilter(p.position, posFilter))
      .sort((a, b) => b.potential - a.potential || b.overall - a.overall);
    const activePlayers = activeTab === 'PLB' ? mlbList : minorList;
    const lockedCount = [...club.roster, ...(club.minorRoster ?? [])].filter(
      (p) => isPlayerTradeLocked(p, season.year),
    ).length;

    return (
      <section
        data-testid={isUser ? 'trade-picker-user' : 'trade-picker-partner'}
        className="rounded-2xl border overflow-hidden shadow-lg flex flex-col"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderHairline,
        }}>
        {/* Column Header */}
        <div
          className="px-3.5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-3 h-3 rounded-full shrink-0"
              style={{backgroundColor: club.badgeBg ?? club.primaryColor}}
            />
            <div className="min-w-0">
              <h3 className="text-sm font-bold truncate leading-tight">
                {isUser ? 'Your Club' : 'Partner Club'}: {club.city}{' '}
                {club.mascot}
              </h3>
              <div
                className="text-[11px] font-mono tabular-nums"
                style={{color: THEME.inkSecondary}}>
                {club.code} ({club.wins}-{club.losses}) · Payroll{' '}
                {getTeamPayroll(club).toFixed(1)}/{club.finances.salaryBudget}M
                CR
              </div>
            </div>
          </div>
          <span
            className="px-2 py-0.5 rounded-lg border font-mono text-[11px] font-bold shrink-0"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor:
                selectedCount > 0 ? THEME.emerald : THEME.borderHairline,
              color: selectedCount > 0 ? THEME.emerald : THEME.inkMuted,
            }}>
            {selectedCount}/{MAX_ASSETS_PER_SIDE} Selected
          </span>
        </div>

        {/* Filter Pills (PLB | Minors | Draft Picks) + Position Filter */}
        <div
          className="px-3 py-2 border-b space-y-2"
          style={{
            backgroundColor: THEME.surfaceRecessed,
            borderColor: THEME.borderHairline,
          }}>
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  {id: 'PLB', label: `PLB (${club.roster.length})`},
                  {
                    id: 'MINORS',
                    label: `Minors (${club.minorRoster?.length ?? 0})`,
                  },
                  {id: 'PICKS', label: `Draft Picks (${picksList.length})`},
                ] as Array<{id: AssetTab; label: string}>
              ).map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    data-testid={`trade-${side.toLowerCase()}-tab-${tab.id.toLowerCase()}`}
                    onClick={() => setActiveTab(tab.id)}
                    className="px-2.5 py-1 min-h-[34px] rounded-lg border text-[11px] font-bold transition-colors whitespace-nowrap"
                    style={{
                      backgroundColor: active ? '#EDF4FC' : THEME.cardBg,
                      color: active ? '#0A1118' : THEME.inkSecondary,
                      borderColor: active ? '#EDF4FC' : THEME.borderHairline,
                    }}>
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {lockedCount > 0 && activeTab !== 'PICKS' && (
              <span
                className="text-[10px] font-mono px-1.5 py-0.5 rounded border"
                style={{
                  backgroundColor: THEME.crimsonSoft,
                  borderColor: THEME.crimsonBorder,
                  color: THEME.crimson,
                }}>
                {lockedCount} Draft-Locked ({season.year})
              </span>
            )}
          </div>

          {activeTab !== 'PICKS' && (
            <div className="flex flex-wrap items-center gap-1">
              {(['ALL', 'C', 'IF', 'OF', 'SP', 'RP'] as PosFilter[]).map(
                (pf) => (
                  <button
                    key={pf}
                    type="button"
                    onClick={() => setPosFilter(pf)}
                    className="px-2 py-0.5 min-h-[28px] rounded-md border text-[10px] font-mono font-bold transition-colors"
                    style={{
                      backgroundColor:
                        posFilter === pf ? THEME.emerald : THEME.cardBg,
                      color: posFilter === pf ? '#0A1118' : THEME.inkSecondary,
                      borderColor:
                        posFilter === pf ? THEME.emerald : THEME.borderHairline,
                    }}>
                    {pf}
                  </button>
                ),
              )}
            </div>
          )}

          {!isUser && activeTab !== 'PICKS' && (
            <HeadScoutBanner
              headScout={userHeadScout}
              compact
              contextLabel="Partner ratings reflect Head Scout precision"
            />
          )}
        </div>

        {/* Asset List Body (Bounded Vertical Scroll + Horizontal Scroll Safety) */}
        <div
          className="w-full max-w-full overflow-x-auto overscroll-x-contain max-h-[420px] overflow-y-auto touch-auto divide-y divide-[#223142]"
          style={{borderColor: THEME.borderHairline}}>
          {activeTab === 'PICKS' ? (
            picksList.length === 0 ? (
              <div
                className="p-6 text-center text-xs"
                style={{color: THEME.inkMuted}}>
                No tradable Draft Picks owned by {club.code}.
              </div>
            ) : (
              picksList.map((pk) => {
                const isSelected = selectedPickIds.includes(pk.id);
                const valInfo = evaluateDraftPickTradeValue(
                  pk,
                  season,
                  partnerProfile,
                  isUser ? 'PARTNER_RECEIVING' : 'PARTNER_GIVING',
                );
                const isOwn = pk.originalTeamId === club.id;
                const origClub = season.teams[pk.originalTeamId];
                return (
                  <div
                    key={pk.id}
                    data-testid={`trade-pick-row-${pk.id}`}
                    className="px-3 py-2.5 flex items-center justify-between gap-2 text-xs transition-colors hover:bg-[#182636]"
                    style={{
                      backgroundColor: isSelected
                        ? 'rgba(16, 185, 129, 0.12)'
                        : THEME.cardBg,
                      borderColor: THEME.borderHairline,
                    }}>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="px-2 py-1 rounded-lg border font-mono text-[11px] font-bold shrink-0"
                        style={{
                          backgroundColor:
                            pk.round === 1
                              ? THEME.goldSoft
                              : pk.round === 2
                                ? THEME.infoBg
                                : THEME.surfaceRecessed,
                          borderColor:
                            pk.round === 1
                              ? THEME.goldBorder
                              : pk.round === 2
                                ? THEME.infoBorder
                                : THEME.borderHairline,
                          color:
                            pk.round === 1
                              ? THEME.gold
                              : pk.round === 2
                                ? THEME.infoText
                                : THEME.inkPrimary,
                        }}>
                        {pk.year} Rd {pk.round}
                      </span>
                      <div className="min-w-0">
                        <div className="font-bold flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1">
                            {origClub && (
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{
                                  backgroundColor:
                                    origClub.badgeBg ?? origClub.primaryColor,
                                }}
                              />
                            )}
                            {isOwn
                              ? 'Own Pick'
                              : `via ${valInfo.originalTeamCode}`}
                          </span>
                          <span
                            className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded border"
                            style={{
                              backgroundColor: THEME.surfaceRecessed,
                              borderColor: THEME.borderHairline,
                              color: THEME.inkSecondary,
                            }}>
                            {valInfo.slotRangeLabel}
                          </span>
                        </div>
                        <div
                          className="text-[11px] font-mono"
                          style={{color: THEME.inkMuted}}>
                          {pk.year === season.year
                            ? `Current Season Draft (${season.draft?.status === 'ACTIVE' ? 'LIVE' : 'Day 110'})`
                            : `Future ${pk.year} Draft`}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={tradeClosed || (!isSelected && atLimit)}
                      onClick={() =>
                        isUser ? toggleUserPick(pk) : togglePartnerPick(pk)
                      }
                      className="px-3 py-1.5 min-h-[36px] rounded-lg border text-[11px] font-bold transition-colors disabled:opacity-40 shrink-0"
                      style={{
                        backgroundColor: tradeClosed
                          ? THEME.surfaceRecessed
                          : isSelected
                            ? THEME.crimsonSoft
                            : '#EDF4FC',
                        borderColor: tradeClosed
                          ? THEME.borderHairline
                          : isSelected
                            ? THEME.crimsonBorder
                            : '#EDF4FC',
                        color: tradeClosed
                          ? THEME.inkMuted
                          : isSelected
                            ? THEME.crimson
                            : '#0A1118',
                      }}>
                      {tradeClosed ? 'Locked' : isSelected ? 'Remove' : '+ Add'}
                    </button>
                  </div>
                );
              })
            )
          ) : activePlayers.length === 0 ? (
            <div
              className="p-6 text-center text-xs"
              style={{color: THEME.inkMuted}}>
              No players match this position filter.
            </div>
          ) : (
            activePlayers.map((player) => {
              const isSelected = selectedPlayerIds.includes(player.id);
              const locked = isPlayerTradeLocked(player, season.year);
              const lockLabel = getPlayerTradeLockLabel(player, season.year);
              const injured = isPlayerInjured(player);
              const scope = isUser
                ? activeTab === 'PLB'
                  ? 'OWN_PLB'
                  : 'OWN_MILB'
                : 'EXTERNAL';
              const scouted = getScoutedPlayerView(
                player,
                userHeadScout,
                scope,
              );

              return (
                <div
                  key={player.id}
                  data-testid={`trade-player-row-${player.id}`}
                  className="px-3 py-2 flex items-center justify-between gap-2 text-xs transition-colors hover:bg-[#182636]"
                  style={{
                    backgroundColor: isSelected
                      ? 'rgba(16, 185, 129, 0.12)'
                      : locked
                        ? 'rgba(248, 113, 113, 0.06)'
                        : THEME.cardBg,
                    borderColor: THEME.borderHairline,
                  }}>
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <PlayerPortrait
                      id={player.id}
                      name={player.name}
                      ethnicity={player.ethnicity}
                      age={player.age}
                      position={player.position}
                      jerseyNumber={player.jerseyNumber}
                      portraitSeed={player.portraitSeed}
                      primaryColor={club.primaryColor}
                      secondaryColor={club.secondaryColor}
                      accentColor={resolveTeamPalette(club).accentColor}
                      teamMonogram={resolveTeamPalette(club).monogram}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenPlayerCard(player, club.id)}
                          className="font-bold hover:underline text-left truncate max-w-[140px]">
                          {player.name}
                        </button>
                        <FanSentimentIconBadge player={player} size="xs" />
                        <span
                          className="px-1 py-0.5 rounded border font-mono text-[10px] font-bold"
                          style={{
                            backgroundColor: THEME.surfaceRecessed,
                            borderColor: THEME.borderHairline,
                          }}>
                          {player.position}
                        </span>
                        <span
                          className="font-mono text-[10px]"
                          style={{color: THEME.inkMuted}}>
                          Age {player.age}
                        </span>
                        {injured && (
                          <span
                            className="px-1 py-0.5 rounded font-mono text-[9px] font-bold"
                            style={{
                              backgroundColor: THEME.crimsonSoft,
                              color: THEME.crimson,
                            }}>
                            IL {player.injury?.daysRemaining}d
                          </span>
                        )}
                      </div>

                      <div
                        className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums"
                        style={{color: THEME.inkSecondary}}>
                        <span>
                          OVR{' '}
                          <strong style={{color: THEME.inkPrimary}}>
                            {scouted.overall.displayed}
                          </strong>
                          {scouted.spread > 0 ? ` ±${scouted.spread}` : ''}
                        </span>
                        <span>
                          POT{' '}
                          <strong
                            style={{
                              color:
                                scouted.potential.displayed >= 84
                                  ? THEME.emerald
                                  : THEME.inkPrimary,
                            }}>
                            {scouted.potential.displayed}
                          </strong>
                        </span>
                        <span>
                          {activeTab === 'PLB'
                            ? `${formatSalaryM(getPlayerCurrentSeasonSalaryM(player))} · ${getPlayerContractYearsRemaining(player)}y`
                            : `MiLB · ${formatSalaryM(getPlayerCurrentSeasonSalaryM(player))}`}
                        </span>
                      </div>

                      {isPitcherPlayerSafe(player) && (
                        <div
                          data-testid={`trade-pitcher-tools-${player.id}`}
                          className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-mono tabular-nums"
                          style={{color: THEME.inkMuted}}>
                          <span>
                            VEL{' '}
                            <strong
                              style={{
                                color:
                                  scouted.velocity.displayed >= 80
                                    ? THEME.emerald
                                    : scouted.velocity.displayed >= 65
                                      ? THEME.inkPrimary
                                      : THEME.inkSecondary,
                              }}>
                              {scouted.velocity.displayed}
                            </strong>
                          </span>
                          <span>
                            CTL{' '}
                            <strong
                              style={{
                                color:
                                  scouted.control.displayed >= 80
                                    ? THEME.emerald
                                    : scouted.control.displayed >= 65
                                      ? THEME.inkPrimary
                                      : THEME.inkSecondary,
                              }}>
                              {scouted.control.displayed}
                            </strong>
                          </span>
                          <span>
                            MOV{' '}
                            <strong
                              style={{
                                color:
                                  scouted.movement.displayed >= 80
                                    ? THEME.emerald
                                    : scouted.movement.displayed >= 65
                                      ? THEME.inkPrimary
                                      : THEME.inkSecondary,
                              }}>
                              {scouted.movement.displayed}
                            </strong>
                          </span>
                        </div>
                      )}

                      {locked && lockLabel && (
                        <div className="mt-1">
                          <span
                            data-testid={`trade-locked-badge-${player.id}`}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold"
                            style={{
                              backgroundColor: THEME.crimsonSoft,
                              borderColor: THEME.crimsonBorder,
                              color: THEME.crimson,
                            }}>
                            <Clock size={10} />
                            {lockLabel}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {locked ? (
                    <button
                      type="button"
                      disabled
                      title={lockLabel ?? 'Trade Locked'}
                      className="px-2.5 py-1.5 min-h-[34px] rounded-lg border text-[10px] font-mono font-bold opacity-60 cursor-not-allowed shrink-0"
                      style={{
                        backgroundColor: THEME.crimsonSoft,
                        borderColor: THEME.crimsonBorder,
                        color: THEME.crimson,
                      }}>
                      Locked
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={tradeClosed || (!isSelected && atLimit)}
                      onClick={() =>
                        isUser
                          ? toggleUserPlayer(player)
                          : togglePartnerPlayer(player)
                      }
                      className="px-3 py-1.5 min-h-[36px] rounded-lg border text-[11px] font-bold transition-colors disabled:opacity-40 shrink-0"
                      style={{
                        backgroundColor: tradeClosed
                          ? THEME.surfaceRecessed
                          : isSelected
                            ? THEME.crimsonSoft
                            : '#EDF4FC',
                        borderColor: tradeClosed
                          ? THEME.borderHairline
                          : isSelected
                            ? THEME.crimsonBorder
                            : '#EDF4FC',
                        color: tradeClosed
                          ? THEME.inkMuted
                          : isSelected
                            ? THEME.crimson
                            : '#0A1118',
                      }}>
                      {tradeClosed ? 'Locked' : isSelected ? 'Remove' : '+ Add'}
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>
    );
  };

  return (
    <div className="space-y-4" data-testid="trade-machine-view">
      {/* 0. PROMINENT TRADE DEADLINE PASSED BANNER (DAY 101+ / POSTSEASON) */}
      {tradeClosed && (
        <section
          data-testid="trade-deadline-closed-banner"
          role="alert"
          className="rounded-2xl border-2 px-4 py-3.5 shadow-lg flex flex-wrap items-center justify-between gap-3"
          style={{
            backgroundColor: 'rgba(248, 113, 113, 0.14)',
            borderColor: THEME.crimson,
          }}>
          <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
            <div
              className="w-9 h-9 rounded-xl border flex items-center justify-center shrink-0"
              style={{
                backgroundColor: THEME.crimsonSoft,
                borderColor: THEME.crimsonBorder,
              }}>
              <Clock size={18} color={THEME.crimson} />
            </div>
            <div className="min-w-0 space-y-0.5">
              <div
                className="text-sm sm:text-base font-extrabold uppercase tracking-wider leading-tight"
                style={{
                  fontFamily: THEME.fontDisplay,
                  color: THEME.crimson,
                }}>
                TRADE DEADLINE PASSED (DAY {TRADE_DEADLINE_DAY})
              </div>
              <p
                className="text-xs leading-snug"
                style={{color: THEME.inkPrimary}}>
                Trades are locked across all 30 PLB clubs until the{' '}
                {season.year + 1} season opens. You can still scout rival
                rosters and review this season&apos;s Trade Log below.
              </p>
            </div>
          </div>
          <span
            className="px-2.5 py-1 rounded-lg border font-mono text-[10px] font-extrabold uppercase tracking-wider shrink-0"
            style={{
              backgroundColor: THEME.cardBg,
              borderColor: THEME.crimsonBorder,
              color: THEME.crimson,
            }}>
            DAY {deadline.currentDay} · LOCKED
          </span>
        </section>
      )}

      {/* 1. PARTNER CLUB SELECTOR HEADER */}
      <section
        className="rounded-2xl border p-3.5 sm:p-4 shadow-lg space-y-3"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: deadline.isFinalDay
            ? THEME.crimsonBorder
            : deadline.isUrgentStretch
              ? THEME.goldBorder
              : THEME.borderHairline,
        }}>
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                className="text-xl sm:text-2xl font-extrabold uppercase tracking-tight leading-tight"
                style={{fontFamily: THEME.fontDisplay}}>
                Trade Machine
              </h2>
              <span
                data-testid="trade-deadline-status-pill"
                className="px-2 py-0.5 rounded border text-[10px] font-mono font-extrabold uppercase tracking-wider inline-flex items-center gap-1"
                style={
                  tradeClosed || deadline.isFinalDay
                    ? {
                        backgroundColor: THEME.crimsonSoft,
                        borderColor: THEME.crimsonBorder,
                        color: THEME.crimson,
                      }
                    : deadline.isUrgentStretch
                      ? {
                          backgroundColor: THEME.goldSoft,
                          borderColor: THEME.goldBorder,
                          color: THEME.gold,
                        }
                      : {
                          backgroundColor: THEME.surfaceRecessed,
                          borderColor: THEME.borderStrong,
                          color: THEME.inkSecondary,
                        }
                }>
                <Clock size={10} className="shrink-0" />
                {tradeClosed
                  ? `Trade Deadline Passed (Day ${TRADE_DEADLINE_DAY})`
                  : deadline.isOffseason
                    ? `Off-Season · Trades Open (Wk ${season.offseasonWeek ?? 1}/8)`
                    : deadline.isFinalDay
                      ? `FINAL DAY FOR TRADES — DAY ${TRADE_DEADLINE_DAY}`
                      : `Trade Deadline: Day ${TRADE_DEADLINE_DAY} · ${deadline.daysRemaining}d left`}
              </span>
              <span
                className="px-2 py-0.5 rounded border text-[10px] font-mono font-bold uppercase tracking-wider"
                style={{
                  backgroundColor: THEME.goldSoft,
                  borderColor: THEME.goldBorder,
                  color: THEME.gold,
                }}>
                Players + Draft Picks ({season.year}–{season.year + 2})
              </span>
            </div>
            <p className="text-xs mt-0.5" style={{color: THEME.inkSecondary}}>
              Swap PLB players, Minor Leaguers, and Draft Picks across all 30
              clubs in Franchise Credits (CR). Same-season drafted players are
              trade-locked until {season.year + 1}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <label
              htmlFor="trade-partner-select"
              className="text-xs font-mono font-bold uppercase tracking-wider shrink-0"
              style={{color: THEME.inkMuted}}>
              Partner Club:
            </label>
            <select
              id="trade-partner-select"
              data-testid="trade-partner-select"
              value={partnerTeam.id}
              onChange={(e) => handleSelectPartner(e.target.value)}
              className="min-h-[40px] w-full sm:w-auto max-w-full min-w-0 px-3 py-1.5 rounded-xl border text-xs sm:text-sm font-bold focus:outline-none"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderStrong,
                color: THEME.inkPrimary,
              }}>
              {partnerTeams.map((t) => {
                const prof = computeClubTradeProfile(t, season);
                return (
                  <option key={t.id} value={t.id}>
                    {t.city} {t.mascot} ({t.code}) · {t.wins}-{t.losses} ·{' '}
                    {prof.direction}
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        <div
          className="rounded-xl border px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
          style={{
            backgroundColor: THEME.surfaceRecessed,
            borderColor: THEME.borderHairline,
          }}>
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span
              className="w-3.5 h-3.5 rounded-full shrink-0"
              style={{
                backgroundColor:
                  partnerTeam.badgeBg ?? partnerTeam.primaryColor,
              }}
            />
            <span className="font-bold">
              {partnerTeam.city} {partnerTeam.mascot} ({partnerTeam.code})
            </span>
            <span
              className="font-mono font-semibold tabular-nums"
              style={{color: THEME.inkSecondary}}>
              {partnerTeam.wins}-{partnerTeam.losses}
            </span>
            <span
              data-testid="partner-direction-badge"
              className="px-2 py-0.5 rounded border text-[10px] font-mono font-bold uppercase"
              style={directionBadgeStyle(partnerProfile.direction)}>
              {partnerProfile.direction}
            </span>
            <span
              className="font-mono text-[11px] tabular-nums"
              style={{color: THEME.inkSecondary}}>
              Payroll:{' '}
              <strong style={{color: THEME.inkPrimary}}>
                {partnerProfile.payrollM.toFixed(1)}M CR
              </strong>{' '}
              / {partnerProfile.budgetM}M CR
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
            <span style={{color: THEME.inkMuted}}>Needs:</span>
            {partnerProfile.needs.map((pos) => (
              <span
                key={pos}
                className="px-1.5 py-0.5 rounded border font-bold"
                style={{
                  backgroundColor: THEME.cardBg,
                  borderColor: THEME.borderHairline,
                  color: THEME.inkPrimary,
                }}>
                {pos}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* 2. LIVE TRADE EVALUATOR */}
      <section
        data-testid="trade-evaluator-card"
        className="rounded-2xl border p-3.5 sm:p-4 shadow-lg space-y-3.5"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor:
            evaluation.valid && evaluation.accepted
              ? THEME.emeraldBorder
              : THEME.borderHairline,
        }}>
        {feedbackBanner && (
          <div
            data-testid="trade-feedback-banner"
            className="rounded-xl border px-3 py-2 text-xs font-semibold flex items-center justify-between gap-2"
            style={{
              backgroundColor:
                feedbackBanner.tone === 'emerald'
                  ? THEME.emeraldSoft
                  : feedbackBanner.tone === 'gold'
                    ? THEME.goldSoft
                    : THEME.crimsonSoft,
              borderColor:
                feedbackBanner.tone === 'emerald'
                  ? THEME.emeraldBorder
                  : feedbackBanner.tone === 'gold'
                    ? THEME.goldBorder
                    : THEME.crimsonBorder,
              color:
                feedbackBanner.tone === 'emerald'
                  ? THEME.emerald
                  : feedbackBanner.tone === 'gold'
                    ? THEME.gold
                    : THEME.crimson,
            }}>
            <span>{feedbackBanner.text}</span>
            <button
              type="button"
              onClick={() => setFeedbackBanner(null)}
              aria-label="Dismiss feedback"
              className="p-1 rounded hover:bg-white/10 shrink-0">
              <X size={14} />
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {/* You Send */}
          <div
            className="rounded-xl border p-3 space-y-2"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
            }}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{
                    backgroundColor: userTeam.badgeBg ?? userTeam.primaryColor,
                  }}
                />
                You Send ({userSentCount}/{MAX_ASSETS_PER_SIDE})
              </span>
              <span
                className="text-[11px] font-mono tabular-nums"
                style={{color: THEME.inkSecondary}}>
                PLB Out: {formatCreditsM(evaluation.userOutSalaryM)}
              </span>
            </div>

            {userSentCount === 0 ? (
              <div
                className="py-3 px-2 rounded-lg border border-dashed text-center text-xs"
                style={{
                  borderColor: THEME.borderHairline,
                  color: THEME.inkMuted,
                }}>
                Add players or Draft Picks from {userTeam.code} below
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {validUserPlayerIds.map((pid) => {
                  const p =
                    userTeam.roster.find((x) => x.id === pid) ??
                    userTeam.minorRoster?.find((x) => x.id === pid);
                  if (!p) return null;
                  return (
                    <span
                      key={pid}
                      className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-xs font-semibold"
                      style={{
                        backgroundColor: THEME.cardBg,
                        borderColor: THEME.borderStrong,
                      }}>
                      <FanSentimentIconBadge player={p} size="xs" />
                      <span>
                        {p.name}{' '}
                        <span
                          className="font-mono text-[10px]"
                          style={{color: THEME.inkMuted}}>
                          {p.position} ·{' '}
                          {p.level === 'PLB'
                            ? formatSalaryM(getPlayerCurrentSeasonSalaryM(p))
                            : 'MiLB'}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleUserPlayer(p)}
                        aria-label={`Remove ${p.name}`}
                        style={{color: THEME.inkMuted}}>
                        <X size={12} />
                      </button>
                    </span>
                  );
                })}
                {validUserPickIds.map((pkId) => {
                  const pk = userTradablePicks.find((x) => x.id === pkId);
                  if (!pk) return null;
                  return (
                    <span
                      key={pkId}
                      className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-xs font-mono font-bold"
                      style={{
                        backgroundColor: THEME.goldSoft,
                        borderColor: THEME.goldBorder,
                        color: THEME.gold,
                      }}>
                      <span>{formatPickShort(pk, userTeam.id)}</span>
                      <button
                        type="button"
                        onClick={() => toggleUserPick(pk)}
                        aria-label="Remove Draft Pick">
                        <X size={12} />
                      </button>
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          {/* You Receive */}
          <div
            className="rounded-xl border p-3 space-y-2"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
            }}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{
                    backgroundColor:
                      partnerTeam.badgeBg ?? partnerTeam.primaryColor,
                  }}
                />
                You Receive ({partnerSentCount}/{MAX_ASSETS_PER_SIDE})
              </span>
              <span
                className="text-[11px] font-mono tabular-nums"
                style={{color: THEME.inkSecondary}}>
                PLB In: {formatCreditsM(evaluation.userInSalaryM)}
              </span>
            </div>

            {partnerSentCount === 0 ? (
              <div
                className="py-3 px-2 rounded-lg border border-dashed text-center text-xs"
                style={{
                  borderColor: THEME.borderHairline,
                  color: THEME.inkMuted,
                }}>
                Add players or Draft Picks from {partnerTeam.code} below
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {validPartnerPlayerIds.map((pid) => {
                  const p =
                    partnerTeam.roster.find((x) => x.id === pid) ??
                    partnerTeam.minorRoster?.find((x) => x.id === pid);
                  if (!p) return null;
                  return (
                    <span
                      key={pid}
                      className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-xs font-semibold"
                      style={{
                        backgroundColor: THEME.cardBg,
                        borderColor: THEME.borderStrong,
                      }}>
                      <FanSentimentIconBadge player={p} size="xs" />
                      <span>
                        {p.name}{' '}
                        <span
                          className="font-mono text-[10px]"
                          style={{color: THEME.inkMuted}}>
                          {p.position} ·{' '}
                          {p.level === 'PLB'
                            ? formatSalaryM(getPlayerCurrentSeasonSalaryM(p))
                            : 'MiLB'}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => togglePartnerPlayer(p)}
                        aria-label={`Remove ${p.name}`}
                        style={{color: THEME.inkMuted}}>
                        <X size={12} />
                      </button>
                    </span>
                  );
                })}
                {validPartnerPickIds.map((pkId) => {
                  const pk = partnerTradablePicks.find((x) => x.id === pkId);
                  if (!pk) return null;
                  return (
                    <span
                      key={pkId}
                      className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-xs font-mono font-bold"
                      style={{
                        backgroundColor: THEME.goldSoft,
                        borderColor: THEME.goldBorder,
                        color: THEME.gold,
                      }}>
                      <span>{formatPickShort(pk, partnerTeam.id)}</span>
                      <button
                        type="button"
                        onClick={() => togglePartnerPick(pk)}
                        aria-label="Remove Draft Pick">
                        <X size={12} />
                      </button>
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Salary & Budget Impact Readout */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs font-mono tabular-nums">
          <div
            className="rounded-xl border px-3 py-2 flex flex-wrap items-center justify-between gap-2"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor:
                evaluation.userPostPayrollM > evaluation.userBudgetM
                  ? THEME.crimsonBorder
                  : THEME.borderHairline,
            }}>
            <div>
              <div
                className="text-[10px] uppercase font-bold"
                style={{color: THEME.inkMuted}}>
                {userTeam.code} Payroll Impact
              </div>
              <div className="mt-0.5">
                Net{' '}
                <strong
                  style={{
                    color:
                      evaluation.userNetPayrollM > 0
                        ? THEME.crimson
                        : evaluation.userNetPayrollM < 0
                          ? THEME.emerald
                          : THEME.inkPrimary,
                  }}>
                  {formatCreditsM(evaluation.userNetPayrollM, true)}
                </strong>
              </div>
            </div>
            <div className="text-right">
              <div
                className="text-[10px] uppercase"
                style={{color: THEME.inkMuted}}>
                Post-Trade / Budget
              </div>
              <div
                className="font-bold mt-0.5"
                style={{
                  color:
                    evaluation.userPostPayrollM > evaluation.userBudgetM
                      ? THEME.crimson
                      : THEME.emerald,
                }}>
                {evaluation.userPostPayrollM.toFixed(1)} /{' '}
                {evaluation.userBudgetM}M CR
              </div>
            </div>
          </div>

          <div
            className="rounded-xl border px-3 py-2 flex flex-wrap items-center justify-between gap-2"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor:
                evaluation.partnerPostPayrollM > evaluation.partnerBudgetM
                  ? THEME.crimsonBorder
                  : THEME.borderHairline,
            }}>
            <div>
              <div
                className="text-[10px] uppercase font-bold"
                style={{color: THEME.inkMuted}}>
                {partnerTeam.code} Payroll Impact
              </div>
              <div className="mt-0.5">
                Net{' '}
                <strong
                  style={{
                    color:
                      evaluation.partnerNetPayrollM > 0
                        ? THEME.crimson
                        : evaluation.partnerNetPayrollM < 0
                          ? THEME.emerald
                          : THEME.inkPrimary,
                  }}>
                  {formatCreditsM(evaluation.partnerNetPayrollM, true)}
                </strong>
              </div>
            </div>
            <div className="text-right">
              <div
                className="text-[10px] uppercase"
                style={{color: THEME.inkMuted}}>
                Post-Trade / Budget
              </div>
              <div
                className="font-bold mt-0.5"
                style={{
                  color:
                    evaluation.partnerPostPayrollM > evaluation.partnerBudgetM
                      ? THEME.crimson
                      : THEME.emerald,
                }}>
                {evaluation.partnerPostPayrollM.toFixed(1)} /{' '}
                {evaluation.partnerBudgetM}M CR
              </div>
            </div>
          </div>
        </div>

        {/* Projected Pro Roster Impact (Zero Auto-Demotions Guarantee · Uncapped Pro Roster) */}
        {(userSentCount > 0 || partnerSentCount > 0) && (
          <div
            data-testid="trade-post-roster-preview"
            className="rounded-xl border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums"
            style={{
              backgroundColor: projectedUserPro.underMin
                ? THEME.goldSoft
                : THEME.surfaceRecessed,
              borderColor: projectedUserPro.underMin
                ? THEME.goldBorder
                : THEME.borderHairline,
            }}>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="text-[10px] font-bold uppercase tracking-wider"
                style={{color: THEME.inkMuted}}>
                {userTeam.code} Post-Trade Pro:
              </span>
              <strong style={{color: THEME.inkPrimary}}>
                {projectedUserPro.total} PRO
              </strong>
              <span style={{color: THEME.inkSecondary}}>
                ({projectedUserPro.hitters}H / {projectedUserPro.pitchers}P · Min{' '}
                {MIN_PRO_HITTERS}H / {MIN_PRO_PITCHERS}P)
              </span>
            </div>
            {projectedUserPro.underMin && (
              <span
                className="font-sans text-[11px] font-semibold"
                style={{color: THEME.gold}}>
                You&apos;ll call up or sign to meet Min {MIN_PRO_HITTERS}H /{' '}
                {MIN_PRO_PITCHERS}P before your next game.
              </span>
            )}
          </div>
        )}

        {/* AI GM Interest Meter */}
        <div
          className="rounded-xl border p-3 space-y-2.5"
          style={{
            backgroundColor: THEME.surfaceRecessed,
            borderColor: THEME.borderHairline,
          }}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider">
                {partnerTeam.code} GM Interest
              </span>
              <span
                data-testid="trade-verdict-badge"
                className="px-2 py-0.5 rounded border text-[11px] font-mono font-bold"
                style={{
                  backgroundColor: evaluation.valid
                    ? vStyle.bg
                    : THEME.cardBg,
                  borderColor: evaluation.valid
                    ? vStyle.border
                    : THEME.borderHairline,
                  color: evaluation.valid ? vStyle.text : THEME.inkMuted,
                }}>
                {evaluation.valid ? evaluation.verdict : 'Awaiting Assets'}
              </span>
            </div>

            {evaluation.valid && (
              <span
                className="text-xs font-mono font-bold tabular-nums"
                style={{color: vStyle.text}}>
                {evaluation.interestScore}/100
              </span>
            )}
          </div>

          <div
            className="w-full h-2.5 rounded-full overflow-hidden"
            style={{backgroundColor: '#1E2E3F'}}>
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${evaluation.valid ? Math.max(4, evaluation.interestScore) : 0}%`,
                backgroundColor: evaluation.valid ? vStyle.bar : '#334860',
              }}
            />
          </div>

          <p
            data-testid="trade-gm-quote"
            className="text-xs sm:text-sm italic leading-snug"
            style={{color: THEME.inkSecondary}}>
            {evaluation.gmQuote}
          </p>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center justify-end gap-1.5 sm:gap-2 pt-1">
            <button
              type="button"
              data-testid="trade-clear-btn"
              disabled={userSentCount === 0 && partnerSentCount === 0}
              onClick={handleClearDeal}
              className="px-3 py-2 min-h-[40px] rounded-xl border text-xs sm:text-sm font-bold hover:bg-[#1C2C3D] disabled:opacity-40 flex items-center justify-center gap-1.5"
              style={{
                backgroundColor: THEME.cardBg,
                borderColor: THEME.borderStrong,
                color: THEME.inkPrimary,
              }}>
              <RotateCw size={14} />
              <span>Clear Deal</span>
            </button>

            <button
              type="button"
              data-testid="trade-counter-btn"
              disabled={tradeClosed || partnerSentCount === 0}
              onClick={handleSuggestCounter}
              className="px-3 py-2 min-h-[40px] rounded-xl border text-xs sm:text-sm font-bold disabled:opacity-40 flex items-center justify-center gap-1.5 transition-colors"
              style={{
                backgroundColor: THEME.goldSoft,
                borderColor: THEME.goldBorder,
                color: THEME.gold,
              }}>
              <Sparkles size={14} />
              <span>Counter</span>
            </button>

            <button
              type="button"
              data-testid="trade-propose-btn"
              disabled={tradeClosed || !evaluation.valid}
              onClick={handleProposeTrade}
              className="col-span-2 sm:col-span-1 px-4 py-2 min-h-[40px] rounded-xl text-xs sm:text-sm font-extrabold disabled:opacity-45 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 shadow-sm transition-opacity hover:opacity-95"
              style={{
                backgroundColor: tradeClosed
                  ? THEME.crimsonSoft
                  : evaluation.accepted
                    ? THEME.emerald
                    : '#EDF4FC',
                color: tradeClosed ? THEME.crimson : '#0A1118',
                border: tradeClosed
                  ? `1px solid ${THEME.crimsonBorder}`
                  : undefined,
              }}>
              {tradeClosed ? <Clock size={14} /> : <Shield size={14} />}
              <span>
                {tradeClosed ? 'Deadline Passed' : 'Propose Trade'}
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* 3. TWO-COLUMN ASSET PICKER */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-start">
        {renderAssetColumn('USER')}
        {renderAssetColumn('PARTNER')}
      </div>

      {/* 4. PERSISTENT SEASON TRADE LOG */}
      <section
        data-testid="season-trade-log"
        className="rounded-2xl border overflow-hidden shadow-lg"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderHairline,
        }}>
        <div
          className="px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <div className="flex items-center gap-2">
            <Info size={14} color={THEME.emerald} />
            <h3 className="text-xs font-bold uppercase tracking-wider">
              Season Trade Log ({completedTrades.length})
            </h3>
          </div>
          <span
            className="text-[11px] font-mono"
            style={{color: THEME.inkMuted}}>
            Persisted across seasons · Draft Picks auto-routed to Day 110 Draft
          </span>
        </div>

        {completedTrades.length === 0 ? (
          <div
            className="p-5 text-center text-xs"
            style={{color: THEME.inkMuted}}>
            No completed trades yet. Build a deal above to bolster your roster
            or stockpile Draft Picks!
          </div>
        ) : (
          <div
            className="divide-y divide-[#223142]"
            style={{borderColor: THEME.borderHairline}}>
            {completedTrades.map((tr) => {
              const gStyle = tr.gradeReport
                ? getTradeGradeBadgeStyle(tr.gradeReport.grade)
                : null;
              return (
              <div
                key={tr.id}
                className="p-3.5 space-y-2 text-xs hover:bg-[#16222F]"
                style={{borderColor: THEME.borderHairline}}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 font-bold">
                    <span
                      className="px-1.5 py-0.5 rounded border font-mono text-[10px]"
                      style={{
                        backgroundColor: THEME.surfaceRecessed,
                        borderColor: THEME.borderHairline,
                      }}>
                      {tr.seasonYear} · {formatDateReadable(tr.dateStr)}
                    </span>
                    {tr.gradeReport && gStyle && (
                      <span
                        data-testid={`trade-log-grade-${tr.id}`}
                        className="px-2 py-0.5 rounded border font-mono text-[10px] font-extrabold uppercase tracking-wider"
                        style={{
                          backgroundColor: gStyle.bg,
                          borderColor: gStyle.border,
                          color: gStyle.color,
                        }}>
                        GRADE {tr.gradeReport.grade}
                      </span>
                    )}
                    {tr.gradeReport && (
                      <span
                        className="px-1.5 py-0.5 rounded border font-mono text-[10px] font-bold tabular-nums"
                        style={{
                          backgroundColor:
                            tr.gradeReport.perceptionDelta > 0
                              ? THEME.emeraldSoft
                              : tr.gradeReport.perceptionDelta < 0
                                ? THEME.crimsonSoft
                                : THEME.surfaceRecessed,
                          borderColor:
                            tr.gradeReport.perceptionDelta > 0
                              ? THEME.emeraldBorder
                              : tr.gradeReport.perceptionDelta < 0
                                ? THEME.crimsonBorder
                                : THEME.borderHairline,
                          color:
                            tr.gradeReport.perceptionDelta > 0
                              ? THEME.emerald
                              : tr.gradeReport.perceptionDelta < 0
                                ? THEME.crimson
                                : THEME.inkSecondary,
                        }}>
                        Perception{' '}
                        {tr.gradeReport.perceptionDelta > 0
                          ? `+${tr.gradeReport.perceptionDelta}`
                          : tr.gradeReport.perceptionDelta < 0
                            ? `${tr.gradeReport.perceptionDelta}`
                            : '±0'}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{backgroundColor: tr.userTeamColor}}
                      />
                      {tr.userTeamCode}
                    </span>
                    <ArrowLeft
                      size={12}
                      className="rotate-180"
                      color={THEME.inkMuted}
                    />
                    <span className="inline-flex items-center gap-1">
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{backgroundColor: tr.partnerTeamColor}}
                      />
                      {tr.partnerTeamCode}
                    </span>
                  </div>
                  <span
                    className="font-mono text-[11px] font-bold tabular-nums"
                    style={{
                      color:
                        tr.userPayrollDeltaM <= 0
                          ? THEME.emerald
                          : THEME.inkSecondary,
                    }}>
                    {tr.userTeamCode} Payroll:{' '}
                    {formatCreditsM(tr.userPayrollDeltaM, true)}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div
                    className="rounded-lg border p-2"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderHairline,
                    }}>
                    <div
                      className="text-[10px] font-mono font-bold uppercase mb-1"
                      style={{color: THEME.inkMuted}}>
                      {tr.userTeamCode} Received
                    </div>
                    <ul className="space-y-0.5">
                      {tr.userReceived.map((a) => (
                        <li key={a.id} className="font-semibold">
                          • {a.label}{' '}
                          {a.sublabel && (
                            <span
                              className="font-mono font-normal text-[10px]"
                              style={{color: THEME.inkMuted}}>
                              ({a.sublabel})
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div
                    className="rounded-lg border p-2"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderHairline,
                    }}>
                    <div
                      className="text-[10px] font-mono font-bold uppercase mb-1"
                      style={{color: THEME.inkMuted}}>
                      {tr.partnerTeamCode} Received
                    </div>
                    <ul className="space-y-0.5">
                      {tr.userSent.map((a) => (
                        <li key={a.id} className="font-semibold">
                          • {a.label}{' '}
                          {a.sublabel && (
                            <span
                              className="font-mono font-normal text-[10px]"
                              style={{color: THEME.inkMuted}}>
                              ({a.sublabel})
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {tr.gradeReport?.rationale && (
                  <p
                    className="text-[11px] leading-snug italic px-0.5"
                    style={{color: THEME.inkSecondary}}>
                    <strong
                      className="not-italic font-mono uppercase text-[10px] mr-1"
                      style={{color: gStyle?.color ?? THEME.inkPrimary}}>
                      Scout Take:
                    </strong>
                    {tr.gradeReport.rationale}
                  </p>
                )}
              </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
