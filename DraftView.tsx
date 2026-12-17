import {
  ArrowLeft,
  Clock,
  Play,
  Sparkles,
  Star,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import React, {useEffect, useMemo, useState} from 'react';
import {createPortal} from 'react-dom';
import {formatDateReadable, velocityToMph} from '../baseballEngine';
import type {Player, Position, SeasonState} from '../baseballTypes';
import {
  DRAFT_DAY_INDEX,
  DRAFT_INTERVIEW_COST_M,
  DRAFT_PROSPECTS_RELEASE_DAY_INDEX,
  resolveTeamPalette,
  THEME,
} from '../constants';
import {
  computeCompletedReportSpread,
  computeProspectScoutingDays,
  computeReverseStandingsDraftOrder,
  estimateScoutingWindowCapacity,
  formatMinorQuickLine,
  getCurrentDraftSlot,
  getProspectScoutingView,
  getScoutingDurationRange,
  getScoutingQueueSummary,
  ProspectScoutingView,
  ScoutingQueueItemMetrics,
} from '../draftAndMinorsEngine';
import {formatCreditsM} from '../franchiseEngine';
import {gameAudio} from '../utils/helper';
import {PlayerPortrait} from './PlayerPortrait';

type PosFilter = 'ALL' | 'C' | 'IF' | 'OF' | 'SP' | 'RP';
type StatusFilter = 'ALL' | 'UNSCOUTED' | 'SCOUTING' | 'COMPLETED';
type SortKey =
  | 'RANK'
  | 'POT'
  | 'OVR'
  | 'CON'
  | 'PWR'
  | 'SPD'
  | 'DEF'
  | 'VELO'
  | 'MOV';

function matchesPositionFilter(pos: Position, filter: PosFilter): boolean {
  if (filter === 'ALL') return true;
  if (filter === 'C') return pos === 'C';
  if (filter === 'IF')
    return pos === '1B' || pos === '2B' || pos === '3B' || pos === 'SS';
  if (filter === 'OF') return pos === 'LF' || pos === 'CF' || pos === 'RF';
  if (filter === 'SP') return pos === 'SP';
  if (filter === 'RP') return pos === 'RP' || pos === 'CL';
  return true;
}

function gradeBadgeStyle(grade?: string | null): React.CSSProperties {
  if (!grade) {
    return {
      backgroundColor: THEME.surfaceRecessed,
      color: THEME.inkMuted,
      borderColor: THEME.borderHairline,
    };
  }
  if (grade === 'A+' || grade === 'A' || grade === 'A-') {
    return {
      backgroundColor: THEME.emeraldSoft,
      color: THEME.emerald,
      borderColor: THEME.emeraldBorder,
    };
  }
  if (grade === 'B+' || grade === 'B' || grade === 'B-') {
    return {
      backgroundColor: THEME.goldSoft,
      color: THEME.gold,
      borderColor: THEME.goldBorder,
    };
  }
  return {
    backgroundColor: THEME.surfaceRecessed,
    color: THEME.inkSecondary,
    borderColor: THEME.borderStrong,
  };
}

function statusPillInfo(
  view: ProspectScoutingView,
  queueMeta?: ScoutingQueueItemMetrics,
): {
  label: string;
  style: React.CSSProperties;
} {
  switch (view.status) {
    case 'interviewed':
      return {
        label: '★ Interviewed',
        style: {
          backgroundColor: THEME.goldSoft,
          color: THEME.gold,
          borderColor: THEME.goldBorder,
        },
      };
    case 'scouted':
      return {
        label: `Scouted ±${view.spread}`,
        style: {
          backgroundColor: THEME.emeraldSoft,
          color: THEME.emerald,
          borderColor: THEME.emeraldBorder,
        },
      };
    case 'scouting':
      if (queueMeta?.isActive) {
        return {
          label: `Active #1 · ${queueMeta.daysRemaining}d left`,
          style: {
            backgroundColor: THEME.infoText,
            color: '#0A1118',
            borderColor: THEME.infoText,
          },
        };
      }
      if (queueMeta) {
        return {
          label: `Queue #${queueMeta.position} · ETA ${queueMeta.cumulativeEtaDays}d`,
          style: {
            backgroundColor: THEME.infoBg,
            color: THEME.infoText,
            borderColor: THEME.infoBorder,
          },
        };
      }
      return {
        label: `Queued · ${view.daysRemaining}d`,
        style: {
          backgroundColor: THEME.infoBg,
          color: THEME.infoText,
          borderColor: THEME.infoBorder,
        },
      };
    case 'unscouted':
    default:
      return {
        label: 'Unscouted',
        style: {
          backgroundColor: THEME.surfaceRecessed,
          color: THEME.inkMuted,
          borderColor: THEME.borderHairline,
        },
      };
  }
}

export function DraftView({
  season,
  showEmbargoGuide = false,
  onCloseEmbargoGuide,
  onSimToDraft,
  onScoutProspects,
  onCancelScouting,
  onMoveQueueItem,
  onClearScoutingQueue,
  onInterviewProspect,
  onDraftProspect,
  onAutoPickUser,
  onSimToMyPick,
  onAutoSimRestOfDraft,
  onOpenPlayerCard,
  onInspectMyMinors,
  onManageHeadScout,
}: {
  season: SeasonState;
  showEmbargoGuide?: boolean;
  onCloseEmbargoGuide?: () => void;
  onSimToProspectRelease?: () => void | Promise<void>;
  onSimToDraft?: () => void | Promise<void>;
  onScoutProspects: (prospectIds: string[]) => void;
  onCancelScouting: (prospectId: string) => void;
  onMoveQueueItem: (prospectId: string, mode: 'UP' | 'TOP') => void;
  onClearScoutingQueue: () => void;
  onInterviewProspect: (prospectId: string) => void;
  onDraftProspect: (prospectId: string) => void;
  onAutoPickUser: () => void;
  onSimToMyPick: () => void;
  onAutoSimRestOfDraft: () => void;
  onOpenPlayerCard: (player: Player, teamId?: string) => void;
  onInspectMyMinors: () => void;
  onManageHeadScout?: () => void;
}) {
  const [posFilter, setPosFilter] = useState<PosFilter>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [sortKey, setSortKey] = useState<SortKey>('RANK');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProspectId, setSelectedProspectId] = useState<string | null>(
    null,
  );
  const [checkedScoutIds, setCheckedScoutIds] = useState<string[]>([]);
  const [recapRoundFilter, setRecapRoundFilter] = useState<number | 'ALL'>(
    'ALL',
  );

  useEffect(() => {
    if (!showEmbargoGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        gameAudio.playCrispClick();
        onCloseEmbargoGuide?.();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [showEmbargoGuide, onCloseEmbargoGuide]);

  const draft = season.draft;
  const userTeam = season.teams[season.userTeamId];
  const userHeadScout = userTeam?.staff?.headScout;
  const userCash = userTeam?.finances?.cashReserve ?? 0;
  const canAffordInterview = userCash >= DRAFT_INTERVIEW_COST_M;
  const interviewCostLabel = formatCreditsM(DRAFT_INTERVIEW_COST_M);
  const headScoutGrade = userHeadScout?.grade ?? 50;
  const scoutDurationRange = getScoutingDurationRange(headScoutGrade);
  const completedReportSpread = computeCompletedReportSpread(headScoutGrade);

  const releaseDayIndex =
    draft?.prospectsReleaseDayIndex ?? DRAFT_PROSPECTS_RELEASE_DAY_INDEX;
  const releaseDateStr =
    draft?.prospectsReleaseDateStr ??
    season.calendarDays[releaseDayIndex]?.dateStr ??
    `${season.year}-05-10`;
  const daysUntilRelease = Math.max(0, releaseDayIndex - season.currentDayIndex);
  const daysUntilDraft = Math.max(
    0,
    (draft?.dayIndex ?? DRAFT_DAY_INDEX) - season.currentDayIndex,
  );
  const fullWindowDays = Math.max(
    1,
    (draft?.dayIndex ?? DRAFT_DAY_INDEX) - releaseDayIndex,
  );
  const estRemainingCapacity = estimateScoutingWindowCapacity(
    Math.min(daysUntilDraft, fullWindowDays),
    headScoutGrade,
  );
  const prospectsLocked =
    draft?.status === 'UPCOMING' &&
    (!draft.prospectsPopulated || season.currentDayIndex < releaseDayIndex);

  const currentSlot = useMemo(
    () => (draft ? getCurrentDraftSlot(draft, season.draftPicks) : null),
    [draft, season.draftPicks],
  );
  const isUserOnClock = Boolean(
    draft?.status === 'ACTIVE' && currentSlot?.teamId === season.userTeamId,
  );
  const onClockTeam = currentSlot ? season.teams[currentSlot.teamId] : null;
  const onClockOrigTeam =
    currentSlot?.isTraded && currentSlot.originalTeamId
      ? season.teams[currentSlot.originalTeamId]
      : null;

  const projectedOrder = useMemo(() => {
    if (draft?.draftOrder?.length > 0) return draft.draftOrder;
    return computeReverseStandingsDraftOrder(season.teams);
  }, [draft?.draftOrder, season.teams]);

  // Resolve current-year Round 1 owner for each slot in projectedOrder
  const round1OwnerMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const pk of season.draftPicks ?? []) {
      if (pk.year === draft?.year && pk.round === 1) {
        map.set(pk.originalTeamId, pk.ownerTeamId);
      }
    }
    return map;
  }, [season.draftPicks, draft?.year]);

  // All current-year Draft Picks owned by the user (across all 4 rounds, including traded picks!)
  const userOwnedCurrentYearPicks = useMemo(() => {
    if (!draft) return [];
    const list = (season.draftPicks ?? []).filter(
      (pk) => pk.year === draft.year && pk.ownerTeamId === season.userTeamId,
    );
    return [...list].sort(
      (a, b) =>
        a.round - b.round ||
        projectedOrder.indexOf(a.originalTeamId) -
          projectedOrder.indexOf(b.originalTeamId),
    );
  }, [season.draftPicks, draft, season.userTeamId, projectedOrder]);

  const userDraftSlotNumber = projectedOrder.indexOf(season.userTeamId) + 1;
  const userTotalCurrentPicks =
    userOwnedCurrentYearPicks.length > 0
      ? userOwnedCurrentYearPicks.length
      : draft?.totalRounds ?? 4;

  // Map every prospect to its current visible scouting view
  const prospectViews = useMemo(() => {
    const map = new Map<string, ProspectScoutingView>();
    if (!draft?.prospects) return map;
    for (const p of draft.prospects) {
      map.set(p.id, getProspectScoutingView(p, userHeadScout));
    }
    return map;
  }, [draft?.prospects, userHeadScout]);

  // Scouting status counts
  const scoutingCounts = useMemo(() => {
    let unscouted = 0;
    let scouting = 0;
    let completed = 0;
    for (const p of draft?.prospects ?? []) {
      const st = p.scoutingStatus ?? 'unscouted';
      if (st === 'unscouted') unscouted++;
      else if (st === 'scouting') scouting++;
      else completed++;
    }
    return {
      all: draft?.prospects?.length ?? 0,
      unscouted,
      scouting,
      completed,
    };
  }, [draft?.prospects]);

  // Ordered sequential Head Scout scouting queue & cumulative ETAs
  const queueSummary = useMemo(
    () => getScoutingQueueSummary(draft, daysUntilDraft),
    [draft, daysUntilDraft],
  );
  const activeAssignments = queueSummary.orderedProspects;

  // Keep checked IDs clean (only valid currently unscouted prospects)
  const validCheckedIds = useMemo(() => {
    if (!draft?.prospects?.length || checkedScoutIds.length === 0) return [];
    const unscoutedSet = new Set(
      draft.prospects
        .filter((p) => (p.scoutingStatus ?? 'unscouted') === 'unscouted')
        .map((p) => p.id),
    );
    return checkedScoutIds.filter((id) => unscoutedSet.has(id));
  }, [draft?.prospects, checkedScoutIds]);

  const validCheckedSet = useMemo(
    () => new Set(validCheckedIds),
    [validCheckedIds],
  );

  // Filter & sort prospects strictly by currently VISIBLE displayed estimates
  const filteredProspects = useMemo(() => {
    if (!draft || prospectsLocked) return [];
    const q = searchQuery.trim().toLowerCase();
    const list = draft.prospects.filter((p) => {
      if (!matchesPositionFilter(p.position, posFilter)) return false;
      const st = p.scoutingStatus ?? 'unscouted';
      if (statusFilter === 'UNSCOUTED' && st !== 'unscouted') return false;
      if (statusFilter === 'SCOUTING' && st !== 'scouting') return false;
      if (
        statusFilter === 'COMPLETED' &&
        st !== 'scouted' &&
        st !== 'interviewed'
      ) {
        return false;
      }
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !p.position.toLowerCase().includes(q) &&
        !(p.origin ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    const getView = (p: Player) =>
      prospectViews.get(p.id) ?? getProspectScoutingView(p, userHeadScout);

    const visibleToolScore = (val: number | null) =>
      val === null ? -1 : val;

    return [...list].sort((a, b) => {
      const va = getView(a);
      const vb = getView(b);
      switch (sortKey) {
        case 'POT':
          return vb.potMid - va.potMid || vb.ovrMid - va.ovrMid;
        case 'OVR':
          return vb.ovrMid - va.ovrMid || vb.potMid - va.potMid;
        case 'CON':
          return (
            visibleToolScore(vb.contact) - visibleToolScore(va.contact) ||
            vb.potMid - va.potMid
          );
        case 'PWR':
          return (
            visibleToolScore(vb.power) - visibleToolScore(va.power) ||
            vb.potMid - va.potMid
          );
        case 'SPD':
          return (
            visibleToolScore(vb.speed) - visibleToolScore(va.speed) ||
            vb.potMid - va.potMid
          );
        case 'DEF':
          return (
            visibleToolScore(vb.defense) - visibleToolScore(va.defense) ||
            vb.potMid - va.potMid
          );
        case 'VELO':
          return (
            visibleToolScore(vb.velocity) - visibleToolScore(va.velocity) ||
            vb.potMid - va.potMid
          );
        case 'MOV':
          return (
            visibleToolScore(vb.movement) - visibleToolScore(va.movement) ||
            vb.potMid - va.potMid
          );
        case 'RANK':
        default:
          return (
            vb.potMid * 0.68 +
            vb.ovrMid * 0.32 -
            (va.potMid * 0.68 + va.ovrMid * 0.32)
          );
      }
    });
  }, [
    draft,
    prospectsLocked,
    posFilter,
    statusFilter,
    sortKey,
    searchQuery,
    prospectViews,
    userHeadScout,
  ]);

  const visibleRows = filteredProspects;

  const visibleUnscoutedIds = useMemo(
    () =>
      visibleRows
        .filter((p) => (p.scoutingStatus ?? 'unscouted') === 'unscouted')
        .map((p) => p.id),
    [visibleRows],
  );

  const allVisibleUnscoutedChecked =
    visibleUnscoutedIds.length > 0 &&
    visibleUnscoutedIds.every((id) => validCheckedSet.has(id));

  // Preserve board order for checked prospects & compute true cumulative sequential estimate
  const batchSelectionEstimate = useMemo(() => {
    if (!draft?.prospects?.length || validCheckedIds.length === 0) {
      return {
        orderedIds: [] as string[],
        selectedDays: 0,
        combinedDays: queueSummary.totalQueuedDays,
        selectedCompletingBeforeDraft: 0,
        exceedsDeadline: false,
      };
    }
    const checkedSet = new Set(validCheckedIds);
    const orderedProspects: Player[] = [];
    const seen = new Set<string>();
    for (const p of filteredProspects) {
      if (checkedSet.has(p.id) && !seen.has(p.id)) {
        seen.add(p.id);
        orderedProspects.push(p);
      }
    }
    for (const p of draft.prospects) {
      if (checkedSet.has(p.id) && !seen.has(p.id)) {
        seen.add(p.id);
        orderedProspects.push(p);
      }
    }

    let selectedDays = 0;
    let runningDays = queueSummary.totalQueuedDays;
    let selectedCompletingBeforeDraft = 0;
    const canFinishBeforeDraft =
      draft.status === 'UPCOMING' && daysUntilDraft > 0;

    for (const p of orderedProspects) {
      const d = computeProspectScoutingDays(p, headScoutGrade);
      selectedDays += d;
      runningDays += d;
      if (canFinishBeforeDraft && runningDays <= daysUntilDraft) {
        selectedCompletingBeforeDraft++;
      }
    }

    return {
      orderedIds: orderedProspects.map((p) => p.id),
      selectedDays,
      combinedDays: runningDays,
      selectedCompletingBeforeDraft,
      exceedsDeadline:
        draft.status === 'UPCOMING' && runningDays > daysUntilDraft,
    };
  }, [
    draft?.prospects,
    draft?.status,
    validCheckedIds,
    filteredProspects,
    queueSummary.totalQueuedDays,
    daysUntilDraft,
    headScoutGrade,
  ]);

  const toggleCheckProspect = (id: string) => {
    setCheckedScoutIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const toggleCheckAllVisible = () => {
    if (allVisibleUnscoutedChecked) {
      const visibleSet = new Set(visibleUnscoutedIds);
      setCheckedScoutIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setCheckedScoutIds((prev) =>
        Array.from(new Set([...prev, ...visibleUnscoutedIds])),
      );
    }
  };

  const handleDispatchBatchScout = () => {
    if (batchSelectionEstimate.orderedIds.length === 0) return;
    onScoutProspects(batchSelectionEstimate.orderedIds);
    setCheckedScoutIds([]);
  };

  const spotlightProspect = useMemo(() => {
    if (!draft || prospectsLocked || draft.prospects.length === 0) return null;
    if (selectedProspectId) {
      const found = draft.prospects.find((p) => p.id === selectedProspectId);
      if (found) return found;
    }
    return filteredProspects[0] ?? draft.prospects[0] ?? null;
  }, [draft, prospectsLocked, selectedProspectId, filteredProspects]);

  const userDraftPicks = useMemo(
    () => (draft?.picks ?? []).filter((pk) => pk.teamId === season.userTeamId),
    [draft?.picks, season.userTeamId],
  );

  if (!draft || !userTeam) return null;

  const totalPicks =
    draft.totalRounds * Math.max(30, draft.draftOrder.length || 30);

  return (
    <div className="space-y-4">
      {/* =====================================================================
          TOP DRAFT COMMAND HEADER (EMBARGO / SCOUTING OPEN / LIVE CLOCK / DONE)
          ===================================================================== */}
      <div
        className="rounded-xl border p-3.5 sm:p-4 shadow-sm"
        style={{
          borderColor: isUserOnClock
            ? THEME.emerald
            : draft.status === 'ACTIVE'
              ? THEME.goldBorder
              : THEME.borderHairline,
          backgroundColor: isUserOnClock ? '#0F241D' : THEME.cardBg,
        }}>
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className="w-11 h-11 rounded-lg border flex items-center justify-center shrink-0"
              style={{
                backgroundColor:
                  draft.status === 'ACTIVE'
                    ? THEME.emeraldSoft
                    : THEME.goldSoft,
                borderColor:
                  draft.status === 'ACTIVE'
                    ? THEME.emeraldBorder
                    : THEME.goldBorder,
                color: draft.status === 'ACTIVE' ? THEME.emerald : THEME.gold,
              }}>
              {prospectsLocked ? <Clock size={21} /> : <Sparkles size={22} />}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="px-2 py-0.5 rounded border text-[10px] font-mono font-bold uppercase tracking-wider"
                  style={{
                    backgroundColor:
                      draft.status === 'ACTIVE'
                        ? isUserOnClock
                          ? THEME.emerald
                          : THEME.goldSoft
                        : draft.status === 'COMPLETED'
                          ? THEME.surfaceElevated
                          : prospectsLocked
                            ? THEME.infoBg
                            : THEME.goldSoft,
                    borderColor:
                      draft.status === 'ACTIVE'
                        ? isUserOnClock
                          ? THEME.emerald
                          : THEME.goldBorder
                        : draft.status === 'COMPLETED'
                          ? THEME.goldBorder
                          : prospectsLocked
                            ? THEME.infoBorder
                            : THEME.goldBorder,
                    color:
                      draft.status === 'ACTIVE'
                        ? isUserOnClock
                          ? '#0A1118'
                          : THEME.gold
                        : draft.status === 'COMPLETED'
                          ? THEME.gold
                          : prospectsLocked
                            ? THEME.infoText
                            : THEME.gold,
                  }}>
                  {draft.status === 'UPCOMING'
                    ? prospectsLocked
                      ? `Prospects Locked · Unlocks Day 40 (${daysUntilRelease}d)`
                      : `Scouting Open · Draft Day 110 (${daysUntilDraft}d)`
                    : draft.status === 'ACTIVE'
                      ? isUserOnClock
                        ? `★ YOUR CLUB IS ON THE CLOCK · RD ${currentSlot?.round} PICK #${currentSlot?.overallPick}${onClockOrigTeam ? ` (via ${onClockOrigTeam.code})` : ''}`
                        : `LIVE DRAFT · RD ${currentSlot?.round} OF ${draft.totalRounds} · PICK #${currentSlot?.overallPick}/${totalPicks}`
                      : `${draft.year} Draft Complete (${draft.picks.length} Picks)`}
                </span>

                <span
                  className="text-xs font-mono tabular-nums"
                  style={{color: THEME.inkSecondary}}>
                  {userTeam.code} Owned Picks: {userTotalCurrentPicks} (Base
                  Slot #{userDraftSlotNumber})
                </span>
              </div>

              <h2
                className="text-xl sm:text-2xl font-bold mt-1 leading-tight uppercase tracking-wide"
                style={{
                  fontFamily: THEME.fontDisplay,
                  color: THEME.inkPrimary,
                }}>
                {draft.year} First-Year Player Draft Room
              </h2>

              <p
                className="text-xs mt-0.5"
                style={{color: THEME.inkSecondary}}>
                {prospectsLocked
                  ? `Draft prospects remain embargoed until Day 40 (${formatDateReadable(releaseDateStr)}). Advance to Day 40 to dispatch scouts ahead of Day 110 Draft Day.`
                  : draft.status === 'UPCOMING'
                    ? `Day 110 Draft (${formatDateReadable(draft.dateStr)}) · 4 Rounds × 30 Clubs = 120 picks. Select SCOUT on prospects for multi-day reports or pay ${interviewCostLabel} for an instant 1-on-1 Interview.`
                    : draft.status === 'ACTIVE' && onClockTeam
                      ? isUserOnClock
                        ? `Select any prospect below for ${userTeam.city} ${userTeam.mascot}${onClockOrigTeam ? ` (via ${onClockOrigTeam.code})` : ''}. Drafted players join your Minor League roster (trade-locked until ${draft.year + 1}).`
                        : `On the Clock: ${onClockTeam.city} ${onClockTeam.mascot}${onClockOrigTeam ? ` (via ${onClockOrigTeam.code})` : ''} (${onClockTeam.wins}-${onClockTeam.losses}). Sim to your pick or watch picks roll in.`
                      : `All 120 prospects have been assigned to their clubs' Minor League rosters and are accumulating live MiLB statistics.`}
              </p>
            </div>
          </div>

          {/* Draft Action Controls (Live Draft Day 110 & Post-Draft Only) */}
          {(draft.status === 'ACTIVE' ||
            draft.status === 'COMPLETED' ||
            (draft.status === 'UPCOMING' &&
              season.phase === 'REGULAR' &&
              daysUntilDraft === 0 &&
              Boolean(onSimToDraft))) && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {draft.status === 'UPCOMING' &&
                season.phase === 'REGULAR' &&
                daysUntilDraft === 0 &&
                onSimToDraft && (
                  <button
                    type="button"
                    onClick={onSimToDraft}
                    data-testid="start-draft-now-button"
                    className="px-4 py-2.5 min-h-[44px] rounded-lg font-bold text-sm flex items-center gap-2 shadow-sm transition-opacity hover:opacity-95"
                    style={{
                      backgroundColor: THEME.emerald,
                      color: '#0A1118',
                    }}>
                    <Play size={15} fill="currentColor" />
                    Start Draft Now
                  </button>
                )}

              {draft.status === 'ACTIVE' && (
                <>
                  {isUserOnClock ? (
                    <>
                      {spotlightProspect && (
                        <button
                          type="button"
                          onClick={() => onDraftProspect(spotlightProspect.id)}
                          data-testid="draft-selected-prospect"
                          className="px-4 py-2.5 min-h-[44px] rounded-lg font-bold text-sm flex items-center gap-1.5 shadow-sm transition-opacity hover:opacity-95"
                          style={{
                            backgroundColor: THEME.emerald,
                            color: '#0A1118',
                          }}>
                          <Sparkles size={15} />
                          Draft {spotlightProspect.name}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={onAutoPickUser}
                        className="px-3.5 py-2.5 min-h-[44px] rounded-lg border font-bold text-xs sm:text-sm bg-[#16222F] hover:bg-[#1E2E40] transition-colors"
                        style={{
                          borderColor: THEME.borderStrong,
                          color: THEME.inkPrimary,
                        }}>
                        Auto-Pick Best
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={onSimToMyPick}
                      data-testid="sim-to-my-pick-button"
                      className="px-4 py-2.5 min-h-[44px] rounded-lg font-bold text-sm flex items-center gap-1.5 shadow-sm transition-opacity hover:opacity-95"
                      style={{
                        backgroundColor: THEME.emerald,
                        color: '#0A1118',
                      }}>
                      <Play size={15} fill="currentColor" />
                      Sim to My Pick
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={onAutoSimRestOfDraft}
                    className="px-3.5 py-2.5 min-h-[44px] rounded-lg border font-semibold text-xs sm:text-sm bg-[#16222F] hover:bg-[#1E2E40] flex items-center gap-1 transition-colors"
                    style={{
                      borderColor: THEME.borderHairline,
                      color: THEME.inkSecondary,
                    }}>
                    <Zap size={14} />
                    Auto-Sim Rest
                  </button>
                </>
              )}

              {draft.status === 'COMPLETED' && (
                <button
                  type="button"
                  onClick={onInspectMyMinors}
                  className="px-4 py-2.5 min-h-[44px] rounded-lg font-bold text-sm flex items-center gap-1.5 transition-opacity hover:opacity-95"
                  style={{
                    backgroundColor: THEME.emerald,
                    color: '#0A1118',
                  }}>
                  <Trophy size={15} />
                  View My Minor League Roster
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Head Scout & Sequential Scouting Operations Summary Strip */}
      <div
        data-testid="draft-head-scout-banner"
        className="rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
        style={{
          backgroundColor: THEME.surfaceRecessed,
          borderColor: THEME.borderHairline,
          color: THEME.inkPrimary,
        }}>
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <Sparkles size={14} color={THEME.emerald} className="shrink-0" />
          <span className="font-bold">
            Head Scout: {userHeadScout?.name ?? 'Club Scout'} (Grade{' '}
            {headScoutGrade})
          </span>
          <span
            className="px-2 py-0.5 rounded border font-mono text-[11px] font-bold"
            style={{
              backgroundColor: THEME.cardBg,
              borderColor: THEME.emeraldBorder,
              color: THEME.emerald,
            }}>
            Scouting Speed: {scoutDurationRange.rangeLabel} · Est. Capacity: ~
            {prospectsLocked
              ? scoutDurationRange.est70DayCapacity
              : estRemainingCapacity}{' '}
            before Day 110
          </span>
          <span
            className="px-2 py-0.5 rounded border font-mono text-[11px] font-semibold"
            style={{
              backgroundColor: THEME.cardBg,
              borderColor: THEME.borderHairline,
              color: THEME.inkSecondary,
            }}>
            Spread: ±{completedReportSpread}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
          <span style={{color: THEME.inkSecondary}}>
            1-on-1 Interview:{' '}
            <strong style={{color: THEME.gold}}>{interviewCostLabel}</strong>{' '}
            (Bypasses Queue · ±0)
          </span>
          <span
            className="px-2 py-0.5 rounded border font-bold"
            style={{
              backgroundColor: THEME.cardBg,
              borderColor: canAffordInterview
                ? THEME.emeraldBorder
                : THEME.crimsonBorder,
              color: canAffordInterview ? THEME.emerald : THEME.crimson,
            }}>
            Cash: {formatCreditsM(userCash)}
          </span>
          {onManageHeadScout && (
            <button
              type="button"
              data-testid="draft-manage-head-scout-btn"
              onClick={onManageHeadScout}
              className="px-2.5 py-1 min-h-[30px] rounded-md border font-sans font-bold text-[11px] transition-opacity hover:opacity-90"
              style={{
                backgroundColor: THEME.emeraldSoft,
                borderColor: THEME.emeraldBorder,
                color: THEME.emerald,
              }}>
              Manage Head Scout →
            </button>
          )}
        </div>
      </div>

      {/* =====================================================================
          STATE A: PRE-DAY 40 PROJECTED ROUND 1 ORDER (EMBARGO GUIDE IN ? VIEW)
          ===================================================================== */}
      {prospectsLocked ? (
        <section
          data-testid="draft-projected-order-panel"
          className="rounded-xl border overflow-hidden shadow-sm"
          style={{
            backgroundColor: THEME.cardBg,
            borderColor: THEME.borderHairline,
          }}>
          <div
            className="px-3.5 py-2 border-b flex items-center justify-between"
            style={{
              backgroundColor: THEME.headerBg,
              borderColor: THEME.borderHairline,
            }}>
            <span
              className="text-xs font-bold uppercase tracking-wider"
              style={{color: THEME.inkPrimary}}>
              Projected Round 1 Order
            </span>
            <span
              className="text-[10px] font-mono"
              style={{color: THEME.inkMuted}}>
              Reverse Standings
            </span>
          </div>
          <div className="divide-y divide-[#223142] max-h-[560px] overflow-y-auto touch-auto">
            {projectedOrder.map((origTid, idx) => {
              const origClub = season.teams[origTid];
              const ownerTid = round1OwnerMap.get(origTid) ?? origTid;
              const ownerClub = season.teams[ownerTid] ?? origClub;
              if (!ownerClub || !origClub) return null;
              const isUser = ownerClub.id === season.userTeamId;
              const isTraded = ownerClub.id !== origClub.id;
              return (
                <div
                  key={origTid}
                  className="px-3 py-1.5 flex items-center justify-between gap-2 text-xs"
                  style={{
                    backgroundColor: isUser ? THEME.goldSoft : THEME.cardBg,
                  }}>
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-6 font-mono font-bold shrink-0"
                      style={{color: THEME.inkMuted}}>
                      #{idx + 1}
                    </span>
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{
                        backgroundColor:
                          ownerClub.badgeBg ?? ownerClub.primaryColor,
                      }}
                    />
                    <span
                      className="font-semibold truncate"
                      style={{color: THEME.inkPrimary}}>
                      {ownerClub.city} {ownerClub.mascot}
                    </span>
                    {isTraded && (
                      <span
                        className="px-1 py-0.5 rounded font-mono text-[9px] font-bold shrink-0"
                        style={{
                          backgroundColor: THEME.infoBg,
                          color: THEME.infoText,
                        }}>
                        via {origClub.code}
                      </span>
                    )}
                  </div>
                  <span
                    className="font-mono text-[11px] tabular-nums shrink-0"
                    style={{color: THEME.inkSecondary}}>
                    {origClub.wins}-{origClub.losses}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      ) : draft.status === 'COMPLETED' ? (
        /* =====================================================================
           STATE B: COMPLETED DRAFT RECAP VIEW
           ===================================================================== */
        <div className="space-y-4">
          {/* Your Draft Class Cards */}
          <section
            className="rounded-xl border overflow-hidden shadow-sm"
            style={{
              backgroundColor: THEME.cardBg,
              borderColor: THEME.goldBorder,
            }}>
            <div
              className="px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2"
              style={{
                backgroundColor: THEME.goldSoft,
                borderColor: THEME.goldBorder,
              }}>
              <h3
                className="text-lg font-bold uppercase tracking-wide"
                style={{fontFamily: THEME.fontDisplay, color: THEME.gold}}>
                {userTeam.city} {userTeam.mascot} — {draft.year} Draft Class (
                {userDraftPicks.length} Selections)
              </h3>
              <span className="text-xs font-mono" style={{color: THEME.gold}}>
                Tap any prospect for full Almanac Card
              </span>
            </div>
            <div className="p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {userDraftPicks.map((pk) => {
                const livePlayer =
                  userTeam.minorRoster.find((p) => p.id === pk.playerId) ??
                  userTeam.roster.find((p) => p.id === pk.playerId);
                return (
                  <button
                    key={pk.playerId}
                    type="button"
                    onClick={() => {
                      if (livePlayer) onOpenPlayerCard(livePlayer, userTeam.id);
                    }}
                    className="rounded-xl border p-3 text-left bg-[#16222F] hover:bg-[#1C2B3B] transition-colors flex flex-col gap-2.5"
                    style={{borderColor: THEME.borderHairline}}>
                    <div className="flex items-center gap-2.5">
                      <PlayerPortrait
                        id={pk.playerId}
                        name={pk.playerName}
                        ethnicity={pk.ethnicity}
                        age={pk.age}
                        position={pk.position}
                        jerseyNumber={pk.jerseyNumber}
                        portraitSeed={pk.portraitSeed}
                        primaryColor={userTeam.primaryColor}
                        secondaryColor={userTeam.secondaryColor}
                        accentColor={resolveTeamPalette(userTeam).accentColor}
                        teamMonogram={resolveTeamPalette(userTeam).monogram}
                        size="md"
                        showJerseyBadge
                      />
                      <div className="min-w-0">
                        <div
                          className="text-[10px] font-mono font-bold"
                          style={{color: THEME.emerald}}>
                          RD {pk.round} · PICK #{pk.overallPick}
                          {pk.originalTeamCode &&
                          pk.originalTeamCode !== pk.teamCode
                            ? ` (via ${pk.originalTeamCode})`
                            : ''}{' '}
                          · {livePlayer?.level === 'PLB' ? 'PLB' : 'MiLB'}
                        </div>
                        <div
                          className="text-sm font-bold truncate"
                          style={{color: THEME.inkPrimary}}>
                          {pk.playerName}
                        </div>
                        <div
                          className="text-[11px] font-mono"
                          style={{color: THEME.inkSecondary}}>
                          {pk.position} · Age {pk.age} · OVR{' '}
                          {livePlayer?.overall ?? pk.overall} / POT{' '}
                          {pk.potential}
                        </div>
                      </div>
                    </div>
                    {livePlayer && (
                      <div
                        className="text-[11px] font-mono pt-1.5 border-t border-[#223142] truncate"
                        style={{color: THEME.inkSecondary}}>
                        {formatMinorQuickLine(livePlayer)}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Full 4-Round Draft Board Recap */}
          <section
            className="rounded-xl border overflow-hidden shadow-sm"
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
              <h3
                className="text-xs font-bold uppercase tracking-wider"
                style={{color: THEME.inkPrimary}}>
                Full {draft.year} Draft Ledger ({draft.picks.length} Picks)
              </h3>
              <div className="flex items-center gap-1">
                {(['ALL', 1, 2, 3, 4] as const).map((rd) => (
                  <button
                    key={String(rd)}
                    type="button"
                    onClick={() => setRecapRoundFilter(rd)}
                    className="px-2.5 py-1 rounded text-xs font-mono font-bold border transition-colors"
                    style={{
                      backgroundColor:
                        recapRoundFilter === rd
                          ? '#EDF4FC'
                          : THEME.surfaceRecessed,
                      color:
                        recapRoundFilter === rd
                          ? '#0A1118'
                          : THEME.inkSecondary,
                      borderColor:
                        recapRoundFilter === rd
                          ? '#EDF4FC'
                          : THEME.borderHairline,
                    }}>
                    {rd === 'ALL' ? 'All 4 Rds' : `Rd ${rd}`}
                  </button>
                ))}
              </div>
            </div>
            <div className="w-full max-w-full overflow-x-auto overscroll-x-contain rounded-lg touch-auto max-h-[480px] overflow-y-auto">
              <table className="w-full text-xs tabular-nums whitespace-nowrap">
                <thead>
                  <tr
                    className="border-b sticky top-0 z-20"
                    style={{
                      backgroundColor: THEME.headerBg,
                      borderColor: THEME.borderHairline,
                      color: THEME.inkMuted,
                    }}>
                    <th className="py-1.5 px-2.5 text-center font-semibold">PICK</th>
                    <th className="py-1.5 px-2 text-left font-semibold">CLUB</th>
                    <th
                      className="sticky left-0 z-10 py-1.5 px-2.5 text-left font-semibold"
                      style={{backgroundColor: THEME.headerBg}}>
                      PROSPECT
                    </th>
                    <th className="py-2 px-1.5 text-center font-semibold">
                      POS
                    </th>
                    <th className="py-2 px-1.5 text-center font-semibold">
                      AGE
                    </th>
                    <th className="py-2 px-1.5 text-center font-semibold">
                      OVR
                    </th>
                    <th className="py-2 px-1.5 text-center font-semibold">
                      POT
                    </th>
                    <th className="py-2 px-2 text-center font-semibold">
                      GRADE
                    </th>
                    <th className="py-2 px-2.5 text-center font-semibold">
                      ROSTER
                    </th>
                  </tr>
                </thead>
                <tbody style={{fontFamily: THEME.fontMono}}>
                  {draft.picks
                    .filter(
                      (pk) =>
                        recapRoundFilter === 'ALL' ||
                        pk.round === recapRoundFilter,
                    )
                    .map((pk) => {
                      const club = season.teams[pk.teamId];
                      const isUser = pk.teamId === season.userTeamId;
                      const liveP =
                        club?.minorRoster.find((p) => p.id === pk.playerId) ??
                        club?.roster.find((p) => p.id === pk.playerId);
                      return (
                        <tr
                          key={pk.overallPick}
                          onClick={() => {
                            if (liveP) onOpenPlayerCard(liveP, pk.teamId);
                          }}
                          className="border-b last:border-b-0 cursor-pointer hover:bg-[#182534] transition-colors"
                          style={{
                            borderColor: THEME.borderHairline,
                            backgroundColor: isUser
                              ? THEME.goldSoft
                              : THEME.cardBg,
                          }}>
                          <td
                            className="py-2 px-3 text-center font-bold"
                            style={{color: THEME.inkPrimary}}>
                            #{pk.overallPick}{' '}
                            <span
                              className="text-[10px] font-normal"
                              style={{color: THEME.inkMuted}}>
                              (R{pk.round})
                            </span>
                          </td>
                          <td
                            className="py-2 px-2 whitespace-nowrap font-bold"
                            style={{color: THEME.inkPrimary}}>
                            <span
                              className="inline-block w-2 h-2 rounded-full mr-1.5"
                              style={{
                                backgroundColor:
                                  club?.badgeBg ?? pk.teamColor,
                              }}
                            />
                            {pk.teamCode}
                            {pk.originalTeamCode &&
                              pk.originalTeamCode !== pk.teamCode && (
                                <span
                                  className="ml-1 text-[10px] font-normal"
                                  style={{color: THEME.inkMuted}}>
                                  (via {pk.originalTeamCode})
                                </span>
                              )}
                          </td>
                          <td
                            className="sticky left-0 z-10 py-1.5 px-2.5 whitespace-nowrap"
                            style={{
                              fontFamily: THEME.fontSans,
                              color: THEME.inkPrimary,
                              backgroundColor: isUser
                                ? '#231F14'
                                : THEME.cardBg,
                            }}>
                            <div className="flex items-center gap-2">
                              <PlayerPortrait
                                id={pk.playerId}
                                name={pk.playerName}
                                ethnicity={pk.ethnicity}
                                age={pk.age}
                                position={pk.position}
                                jerseyNumber={pk.jerseyNumber}
                                portraitSeed={pk.portraitSeed}
                                primaryColor={club?.primaryColor}
                                secondaryColor={club?.secondaryColor}
                                accentColor={club ? resolveTeamPalette(club).accentColor : undefined}
                                teamMonogram={club ? resolveTeamPalette(club).monogram : undefined}
                                size="xs"
                              />
                              <span className="font-semibold">
                                {pk.playerName}
                              </span>
                            </div>
                          </td>
                          <td
                            className="py-2 px-1.5 text-center"
                            style={{color: THEME.inkSecondary}}>
                            {pk.position}
                          </td>
                          <td
                            className="py-2 px-1.5 text-center"
                            style={{color: THEME.inkSecondary}}>
                            {pk.age}
                          </td>
                          <td
                            className="py-2 px-1.5 text-center font-bold"
                            style={{color: THEME.inkPrimary}}>
                            {pk.overall}
                          </td>
                          <td
                            className="py-2 px-1.5 text-center font-bold"
                            style={{color: THEME.emerald}}>
                            {pk.potential}
                          </td>
                          <td className="py-2 px-2 text-center">
                            <span
                              className="px-1.5 py-0.5 rounded border text-[10px] font-bold"
                              style={gradeBadgeStyle(pk.scoutingGrade)}>
                              {pk.scoutingGrade}
                            </span>
                          </td>
                          <td
                            className="py-2 px-2.5 text-center font-bold"
                            style={{color: THEME.inkPrimary}}>
                            {liveP?.level === 'PLB' ? 'PLB' : 'MiLB'}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : (
        /* =====================================================================
           STATE C: DAY 40+ PROSPECT SCOUTING BOARD & LIVE 4-ROUND DRAFT ROOM
           2-COLUMN LANDSCAPE SPLIT: lg:col-span-8 BOARD | lg:col-span-4 QUEUE + SPOTLIGHT
           ===================================================================== */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
            {/* LEFT: FILTERABLE & SORTABLE PROSPECT BOARD */}
            <section
              className="lg:col-span-8 rounded-xl border overflow-hidden shadow-sm min-w-0"
              style={{
                backgroundColor: THEME.cardBg,
                borderColor: THEME.borderHairline,
              }}>
              {/* Board Controls */}
              <div
                className="p-3 border-b space-y-2.5"
                style={{
                  backgroundColor: THEME.headerBg,
                  borderColor: THEME.borderHairline,
                }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3
                      className="text-sm font-bold uppercase tracking-wider"
                      style={{color: THEME.inkPrimary}}>
                      Prospect Big Board ({filteredProspects.length} Shown)
                    </h3>
                    <p
                      className="text-[11px]"
                      style={{color: THEME.inkSecondary}}>
                      Check prospects to add to your sequential Head Scout queue
                      ({scoutDurationRange.rangeLabel}), or pay{' '}
                      {interviewCostLabel} to bypass the queue instantly
                    </p>
                  </div>

                  {/* Search Input */}
                  <div className="relative min-w-[180px] flex-1 sm:flex-initial">
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke={THEME.inkMuted}
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                      <circle cx="11" cy="11" r="8" />
                      <path d="m21 21-4.3-4.3" />
                    </svg>
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search name, pos, school..."
                      aria-label="Search Draft Prospects"
                      className="w-full pl-8 pr-3 py-1.5 min-h-[36px] rounded-lg border text-xs bg-[#16222F] text-[#F3F7FB] placeholder:text-[#64798F] focus:outline-none focus:border-[#38BDF8]"
                      style={{borderColor: THEME.borderStrong}}
                    />
                  </div>
                </div>

                {/* Scouting Status Filter Bar */}
                <div
                  className="flex flex-wrap items-center gap-1.5"
                  role="group"
                  aria-label="Filter by Scouting Status">
                  {(
                    [
                      {id: 'ALL', label: `All (${scoutingCounts.all})`},
                      {
                        id: 'UNSCOUTED',
                        label: `Unscouted (${scoutingCounts.unscouted})`,
                      },
                      {
                        id: 'SCOUTING',
                        label: `Scouting (${scoutingCounts.scouting})`,
                      },
                      {
                        id: 'COMPLETED',
                        label: `Completed Reports (${scoutingCounts.completed})`,
                      },
                    ] as Array<{id: StatusFilter; label: string}>
                  ).map((sf) => {
                    const active = statusFilter === sf.id;
                    return (
                      <button
                        key={sf.id}
                        type="button"
                        data-testid={`draft-status-filter-${sf.id.toLowerCase()}`}
                        onClick={() => setStatusFilter(sf.id)}
                        className="px-2.5 py-1 min-h-[34px] rounded-md text-[11px] font-bold border transition-colors"
                        style={{
                          backgroundColor: active
                            ? THEME.infoText
                            : THEME.surfaceRecessed,
                          color: active ? '#0A1118' : THEME.inkSecondary,
                          borderColor: active
                            ? THEME.infoText
                            : THEME.borderHairline,
                        }}>
                        {sf.label}
                      </button>
                    );
                  })}
                </div>

                {/* Position Filters + Sort Selector */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1">
                    {(['ALL', 'C', 'IF', 'OF', 'SP', 'RP'] as PosFilter[]).map(
                      (pf) => (
                        <button
                          key={pf}
                          type="button"
                          onClick={() => setPosFilter(pf)}
                          className="px-2.5 py-1 min-h-[32px] rounded-md text-[11px] font-mono font-bold border transition-colors"
                          style={{
                            backgroundColor:
                              posFilter === pf
                                ? '#EDF4FC'
                                : THEME.surfaceRecessed,
                            color:
                              posFilter === pf
                                ? '#0A1118'
                                : THEME.inkSecondary,
                            borderColor:
                              posFilter === pf
                                ? '#EDF4FC'
                                : THEME.borderHairline,
                          }}>
                          {pf}
                        </button>
                      ),
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1 text-[11px] font-mono">
                    <span style={{color: THEME.inkMuted}}>Sort:</span>
                    {(
                      [
                        'RANK',
                        'POT',
                        'OVR',
                        'CON',
                        'PWR',
                        'SPD',
                        'DEF',
                        'VELO',
                        'MOV',
                      ] as SortKey[]
                    ).map((sk) => (
                      <button
                        key={sk}
                        type="button"
                        onClick={() => setSortKey(sk)}
                        className="px-2 py-1 rounded border text-[10px] font-bold transition-colors"
                        style={{
                          backgroundColor:
                            sortKey === sk
                              ? THEME.emerald
                              : THEME.surfaceRecessed,
                          color:
                            sortKey === sk ? '#0A1118' : THEME.inkSecondary,
                          borderColor:
                            sortKey === sk
                              ? THEME.emerald
                              : THEME.borderHairline,
                        }}>
                        {sk}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Batch Multi-Select Action Bar (True Cumulative Sequential Estimate & Deadline Warning) */}
                {validCheckedIds.length > 0 && (
                  <div
                    data-testid="batch-scout-bar"
                    className="rounded-lg border px-3 py-2.5 space-y-1.5"
                    style={{
                      backgroundColor: batchSelectionEstimate.exceedsDeadline
                        ? THEME.crimsonSoft
                        : THEME.emeraldSoft,
                      borderColor: batchSelectionEstimate.exceedsDeadline
                        ? THEME.crimsonBorder
                        : THEME.emeraldBorder,
                    }}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <div
                          className="text-xs font-bold"
                          style={{
                            color: batchSelectionEstimate.exceedsDeadline
                              ? THEME.crimson
                              : THEME.emerald,
                          }}>
                          {validCheckedIds.length}{' '}
                          {validCheckedIds.length === 1
                            ? 'prospect'
                            : 'prospects'}{' '}
                          selected · Est.{' '}
                          <span className="font-mono tabular-nums">
                            {batchSelectionEstimate.selectedDays}d
                          </span>{' '}
                          sequential total
                          {queueSummary.totalQueuedDays > 0
                            ? ` (+${queueSummary.totalQueuedDays}d queued = ${batchSelectionEstimate.combinedDays}d)`
                            : ''}
                        </div>
                        {batchSelectionEstimate.exceedsDeadline && (
                          <div
                            data-testid="batch-deadline-warning"
                            className="text-[11px] font-bold"
                            style={{color: THEME.crimson}}>
                            ⚠ Only ~
                            {
                              batchSelectionEstimate.selectedCompletingBeforeDraft
                            }{' '}
                            of {validCheckedIds.length} will complete before
                            Draft ({daysUntilDraft}d left)
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          data-testid="scout-selected-button"
                          onClick={handleDispatchBatchScout}
                          className="px-3.5 py-1.5 min-h-[36px] rounded-md font-bold text-xs shadow-sm hover:opacity-95"
                          style={{
                            backgroundColor:
                              batchSelectionEstimate.exceedsDeadline
                                ? THEME.crimson
                                : THEME.emerald,
                            color: '#0A1118',
                          }}>
                          Scout Selected ({validCheckedIds.length}) · Est.{' '}
                          {batchSelectionEstimate.selectedDays}d total
                        </button>
                        <button
                          type="button"
                          onClick={() => setCheckedScoutIds([])}
                          className="px-2.5 py-1.5 min-h-[36px] rounded-md border text-xs font-bold bg-[#16222F] hover:bg-[#1E2E40]"
                          style={{
                            borderColor: batchSelectionEstimate.exceedsDeadline
                              ? THEME.crimsonBorder
                              : THEME.emeraldBorder,
                            color: THEME.inkSecondary,
                          }}>
                          Clear Selection
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Prospects Table (Horizontal Scroll + Sticky Prospect Column) */}
              <div className="w-full max-w-full overflow-x-auto overscroll-x-contain rounded-lg touch-auto max-h-[560px] lg:max-h-[calc(100dvh-280px)] overflow-y-auto">
                <table className="w-full text-xs tabular-nums whitespace-nowrap">
                  <thead>
                    <tr
                      className="border-b sticky top-0 z-20"
                      style={{
                        backgroundColor: THEME.headerBg,
                        borderColor: THEME.borderHairline,
                        color: THEME.inkMuted,
                      }}>
                      <th className="py-1.5 pl-2 pr-1 text-center w-8">
                        <input
                          type="checkbox"
                          checked={allVisibleUnscoutedChecked}
                          disabled={visibleUnscoutedIds.length === 0}
                          onChange={toggleCheckAllVisible}
                          aria-label="Select all visible unscouted prospects"
                          className="w-4 h-4 accent-[#10B981] cursor-pointer align-middle"
                        />
                      </th>
                      <th
                        className="sticky left-0 z-10 py-1.5 px-2 text-left font-semibold"
                        style={{backgroundColor: THEME.headerBg}}>
                        PROSPECT
                      </th>
                      <th className="py-2 px-1.5 text-center font-semibold">
                        POS
                      </th>
                      <th className="py-2 px-1.5 text-center font-semibold">
                        AGE
                      </th>
                      <th className="py-2 px-1.5 text-center font-semibold">
                        GRD
                      </th>
                      <th className="py-2 px-1.5 text-center font-semibold">
                        OVR
                      </th>
                      <th className="py-2 px-1.5 text-center font-semibold">
                        POT
                      </th>
                      <th className="py-2 px-1 text-center font-semibold">
                        CON
                      </th>
                      <th className="py-2 px-1 text-center font-semibold">
                        PWR
                      </th>
                      <th className="py-2 px-1 text-center font-semibold">
                        SPD
                      </th>
                      <th className="py-2 px-1 text-center font-semibold">
                        DEF
                      </th>
                      <th className="py-2 px-1 text-center font-semibold">
                        VEL
                      </th>
                      <th className="py-2 px-1 text-center font-semibold">
                        CTL
                      </th>
                      <th className="py-2 px-1 text-center font-semibold">
                        MOV
                      </th>
                      <th className="py-2 px-2.5 text-right font-semibold">
                        ACTIONS
                      </th>
                    </tr>
                  </thead>
                  <tbody style={{fontFamily: THEME.fontMono}}>
                    {visibleRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={15}
                          className="py-8 px-4 text-center text-xs"
                          style={{
                            color: THEME.inkMuted,
                            fontFamily: THEME.fontSans,
                          }}>
                          No prospects match the active scouting &amp; position
                          filters.
                        </td>
                      </tr>
                    ) : (
                      visibleRows.map((p) => {
                        const isSelected = spotlightProspect?.id === p.id;
                        const isPitcher =
                          p.role === 'SP' || p.role === 'RP' || p.role === 'CL';
                        const view =
                          prospectViews.get(p.id) ??
                          getProspectScoutingView(p, userHeadScout);
                        const qMeta = queueSummary.itemMap.get(p.id);
                        const pill = statusPillInfo(view, qMeta);
                        const isUnscouted = view.status === 'unscouted';
                        const rowScoutDays = isUnscouted
                          ? computeProspectScoutingDays(p, headScoutGrade)
                          : (qMeta?.daysRemaining ?? 0);
                        const rowAfterDraft = Boolean(
                          qMeta &&
                            draft.status === 'UPCOMING' &&
                            !qMeta.finishesBeforeDraft,
                        );
                        const isChecked = validCheckedSet.has(p.id);

                        return (
                          <tr
                            key={p.id}
                            onClick={() => setSelectedProspectId(p.id)}
                            className="border-b last:border-b-0 cursor-pointer hover:bg-[#182534] transition-colors"
                            style={{
                              borderColor: THEME.borderHairline,
                              backgroundColor: isSelected
                                ? THEME.goldSoft
                                : view.status === 'interviewed'
                                  ? 'rgba(245, 158, 11, 0.06)'
                                  : THEME.cardBg,
                              boxShadow: isSelected
                                ? `inset 3px 0 0 ${THEME.gold}`
                                : undefined,
                            }}>
                            <td
                              className="py-2 pl-2.5 pr-1 text-center"
                              onClick={(e) => e.stopPropagation()}>
                              {isUnscouted ? (
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => toggleCheckProspect(p.id)}
                                  aria-label={`Select ${p.name} to scout`}
                                  className="w-4 h-4 accent-[#10B981] cursor-pointer align-middle"
                                />
                              ) : (
                                <span
                                  className="text-[10px]"
                                  style={{
                                    color:
                                      view.status === 'interviewed'
                                        ? THEME.gold
                                        : view.status === 'scouted'
                                          ? THEME.emerald
                                          : THEME.infoText,
                                  }}>
                                  {view.status === 'interviewed'
                                    ? '★'
                                    : view.status === 'scouted'
                                      ? '✓'
                                      : '◷'}
                                </span>
                              )}
                            </td>
                            <td
                              className="sticky left-0 z-10 py-1.5 px-2 whitespace-nowrap"
                              style={{
                                fontFamily: THEME.fontSans,
                                backgroundColor: isSelected
                                  ? '#252013'
                                  : view.status === 'interviewed'
                                    ? '#191C1F'
                                    : THEME.cardBg,
                              }}>
                              <div className="flex items-center gap-2">
                                <PlayerPortrait
                                  id={p.id}
                                  name={p.name}
                                  ethnicity={p.ethnicity}
                                  age={p.age}
                                  position={p.position}
                                  jerseyNumber={p.jerseyNumber}
                                  portraitSeed={p.portraitSeed}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onOpenPlayerCard(p);
                                      }}
                                      className="font-bold hover:underline text-left block truncate max-w-[138px]"
                                      style={{color: THEME.inkPrimary}}>
                                      {p.name}
                                    </button>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-1 mt-0.5">
                                    <span
                                      className="px-1.5 py-[1px] rounded border text-[9px] font-mono font-bold leading-tight"
                                      style={pill.style}>
                                      {pill.label}
                                    </span>
                                    {rowAfterDraft && (
                                      <span
                                        className="px-1 py-[1px] rounded text-[9px] font-mono font-bold leading-tight"
                                        style={{
                                          backgroundColor: THEME.crimson,
                                          color: '#0A1118',
                                        }}>
                                        After Draft
                                      </span>
                                    )}
                                    <span
                                      className="text-[10px] truncate max-w-[105px]"
                                      style={{color: THEME.inkMuted}}>
                                      {p.origin}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td
                              className="py-2 px-1.5 text-center font-bold"
                              style={{color: THEME.inkPrimary}}>
                              {p.position}
                            </td>
                            <td
                              className="py-2 px-1.5 text-center"
                              style={{color: THEME.inkSecondary}}>
                              {p.age}
                            </td>
                            <td className="py-2 px-1.5 text-center">
                              <span
                                className="px-1.5 py-0.5 rounded border text-[10px] font-bold"
                                style={gradeBadgeStyle(view.scoutingGrade)}>
                                {view.scoutingGrade ?? '?'}
                              </span>
                            </td>
                            <td
                              className="py-2 px-1.5 text-center font-bold whitespace-nowrap"
                              style={{color: THEME.inkPrimary}}>
                              {view.isRevealed ? (
                                <>
                                  {view.ovrDisplay}
                                  {view.spread > 0 && (
                                    <span
                                      className="text-[9px] font-normal ml-0.5"
                                      style={{color: THEME.inkMuted}}>
                                      ±{view.spread}
                                    </span>
                                  )}
                                </>
                              ) : (
                                <span
                                  className="text-[11px] font-semibold"
                                  style={{color: THEME.inkMuted}}>
                                  {view.ovrDisplay}
                                </span>
                              )}
                            </td>
                            <td
                              className="py-2 px-1.5 text-center font-bold whitespace-nowrap"
                              style={{
                                color: !view.isRevealed
                                  ? THEME.inkMuted
                                  : view.potMid >= 85
                                    ? THEME.emerald
                                    : THEME.inkPrimary,
                              }}>
                              {view.isRevealed ? (
                                <>
                                  {view.potDisplay}
                                  {view.spread > 0 && (
                                    <span
                                      className="text-[9px] font-normal ml-0.5"
                                      style={{color: THEME.inkMuted}}>
                                      ±{view.spread}
                                    </span>
                                  )}
                                </>
                              ) : (
                                <span className="text-[11px] font-semibold">
                                  {view.potDisplay}
                                </span>
                              )}
                            </td>
                            <td
                              className="py-2 px-1 text-center"
                              style={{
                                color: view.isRevealed
                                  ? THEME.inkPrimary
                                  : THEME.inkMuted,
                              }}>
                              {isPitcher ? '—' : (view.contact ?? '?')}
                            </td>
                            <td
                              className="py-2 px-1 text-center"
                              style={{
                                color: view.isRevealed
                                  ? THEME.inkPrimary
                                  : THEME.inkMuted,
                              }}>
                              {isPitcher ? '—' : (view.power ?? '?')}
                            </td>
                            <td
                              className="py-2 px-1 text-center"
                              style={{
                                color: view.isRevealed
                                  ? THEME.inkPrimary
                                  : THEME.inkMuted,
                              }}>
                              {isPitcher ? '—' : (view.speed ?? '?')}
                            </td>
                            <td
                              className="py-2 px-1 text-center"
                              style={{
                                color: view.isRevealed
                                  ? THEME.inkPrimary
                                  : THEME.inkMuted,
                              }}>
                              {view.defense ?? '?'}
                            </td>
                            <td
                              className="py-2 px-1 text-center"
                              style={{
                                color:
                                  isPitcher && view.isRevealed
                                    ? (view.velocity ?? 0) >= 80
                                      ? THEME.emerald
                                      : THEME.inkPrimary
                                    : THEME.inkMuted,
                              }}>
                              {isPitcher ? (view.velocity ?? '?') : '—'}
                            </td>
                            <td
                              className="py-2 px-1 text-center"
                              style={{
                                color:
                                  isPitcher && view.isRevealed
                                    ? (view.control ?? 0) >= 80
                                      ? THEME.emerald
                                      : THEME.inkPrimary
                                    : THEME.inkMuted,
                              }}>
                              {isPitcher ? (view.control ?? '?') : '—'}
                            </td>
                            <td
                              data-testid={`draft-row-mov-${p.id}`}
                              className="py-2 px-1 text-center"
                              style={{
                                color:
                                  isPitcher && view.isRevealed
                                    ? (view.movement ?? 0) >= 80
                                      ? THEME.emerald
                                      : THEME.inkPrimary
                                    : THEME.inkMuted,
                              }}>
                              {isPitcher ? (view.movement ?? '?') : '—'}
                            </td>
                            <td
                              className="py-1.5 px-2.5 text-right whitespace-nowrap"
                              onClick={(e) => e.stopPropagation()}>
                              <div className="inline-flex items-center gap-1">
                                {isUserOnClock && (
                                  <button
                                    type="button"
                                    onClick={() => onDraftProspect(p.id)}
                                    className="px-2.5 py-1.5 min-h-[32px] rounded-md text-[11px] font-bold"
                                    style={{
                                      backgroundColor: THEME.emerald,
                                      color: '#0A1118',
                                    }}>
                                    Draft
                                  </button>
                                )}
                                {view.status === 'unscouted' && (
                                  <button
                                    type="button"
                                    data-testid="scout-prospect-btn"
                                    onClick={() => onScoutProspects([p.id])}
                                    title={
                                      queueSummary.totalQueuedDays > 0
                                        ? `Queue ${p.name}: ${rowScoutDays}d (+${queueSummary.totalQueuedDays}d ahead in queue = ETA ${queueSummary.totalQueuedDays + rowScoutDays}d)`
                                        : `Scout ${p.name}: ${rowScoutDays}d`
                                    }
                                    className="px-2 py-1.5 min-h-[32px] rounded-md text-[10px] font-bold flex items-center gap-1 hover:opacity-90"
                                    style={{
                                      backgroundColor: THEME.infoText,
                                      color: '#0A1118',
                                    }}>
                                    <span>SCOUT</span>
                                    <span className="font-mono opacity-90">
                                      ~{rowScoutDays}d
                                      {queueSummary.totalQueuedDays > 0
                                        ? ` (+${queueSummary.totalQueuedDays}d q)`
                                        : ''}
                                    </span>
                                  </button>
                                )}
                                {view.status === 'scouting' && (
                                  <button
                                    type="button"
                                    onClick={() => onCancelScouting(p.id)}
                                    title="Cancel scouting report"
                                    className="px-1.5 py-1.5 min-h-[32px] rounded-md border text-[10px] font-bold bg-[#16222F] hover:bg-[#2A181C] hover:text-[#F87171]"
                                    style={{
                                      borderColor: THEME.borderHairline,
                                      color: THEME.inkSecondary,
                                    }}>
                                    <X size={12} />
                                  </button>
                                )}
                                {view.status !== 'interviewed' ? (
                                  <button
                                    type="button"
                                    disabled={!canAffordInterview}
                                    onClick={() => onInterviewProspect(p.id)}
                                    title={
                                      canAffordInterview
                                        ? `1-on-1 Interview (${interviewCostLabel}) — Instant exact ±0 profile + Makeup report`
                                        : `Need ${interviewCostLabel} in Operating Cash Reserve`
                                    }
                                    className="px-2 py-1.5 min-h-[32px] rounded-md border text-[10px] font-bold transition-colors disabled:opacity-40 hover:opacity-90"
                                    style={{
                                      backgroundColor: THEME.goldSoft,
                                      borderColor: THEME.goldBorder,
                                      color: THEME.gold,
                                    }}>
                                    Interview
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => onOpenPlayerCard(p)}
                                    className="px-2 py-1.5 min-h-[32px] rounded-md border text-[10px] font-bold hover:opacity-90"
                                    style={{
                                      backgroundColor: THEME.emeraldSoft,
                                      borderColor: THEME.emeraldBorder,
                                      color: THEME.emerald,
                                    }}>
                                    Full Profile
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            {/* RIGHT (lg:col-span-4): HEAD SCOUT QUEUE + SPOTLIGHT + YOUR DRAFT CLASS + TICKER */}
            <div className="lg:col-span-4 space-y-2.5 min-w-0">
              {/* Compact Sequential Head Scout Queue Panel */}
              <section
                data-testid="active-scouting-assignments"
                className="rounded-xl border overflow-hidden shadow-sm"
                style={{
                  backgroundColor: THEME.cardBg,
                  borderColor:
                    queueSummary.afterDraftCount > 0 &&
                    draft.status === 'UPCOMING'
                      ? THEME.crimsonBorder
                      : activeAssignments.length > 0
                        ? THEME.infoBorder
                        : THEME.borderHairline,
                }}>
                <div
                  className="px-3 py-2 border-b flex flex-wrap items-center justify-between gap-1.5"
                  style={{
                    backgroundColor:
                      activeAssignments.length > 0
                        ? THEME.infoBg
                        : THEME.headerBg,
                    borderColor:
                      activeAssignments.length > 0
                        ? THEME.infoBorder
                        : THEME.borderHairline,
                  }}>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Clock
                      size={13}
                      color={
                        activeAssignments.length > 0
                          ? THEME.infoText
                          : THEME.inkMuted
                      }
                      className="shrink-0"
                    />
                    <span
                      className="text-xs font-bold uppercase tracking-wider truncate"
                      style={{
                        color:
                          activeAssignments.length > 0
                            ? THEME.infoText
                            : THEME.inkPrimary,
                      }}>
                      Head Scout Queue
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <span
                      data-testid="scouting-queue-totals"
                      className="px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold tabular-nums"
                      style={{
                        backgroundColor: THEME.cardBg,
                        borderColor:
                          queueSummary.afterDraftCount > 0 &&
                          draft.status === 'UPCOMING'
                            ? THEME.crimsonBorder
                            : THEME.infoBorder,
                        color:
                          queueSummary.afterDraftCount > 0 &&
                          draft.status === 'UPCOMING'
                            ? THEME.crimson
                            : THEME.infoText,
                      }}>
                      Queued: {queueSummary.totalQueuedCount} (
                      {queueSummary.totalQueuedDays}d)
                    </span>
                    {activeAssignments.length > 0 && (
                      <button
                        type="button"
                        data-testid="clear-scouting-queue-btn"
                        onClick={onClearScoutingQueue}
                        className="px-2 py-0.5 min-h-[28px] rounded border text-[10px] font-bold transition-colors hover:opacity-90"
                        style={{
                          backgroundColor: THEME.crimsonSoft,
                          borderColor: THEME.crimsonBorder,
                          color: THEME.crimson,
                        }}>
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                {draft.status === 'UPCOMING' &&
                  queueSummary.afterDraftCount > 0 && (
                    <div
                      data-testid="queue-deadline-warning"
                      className="px-3 py-1.5 border-b text-[11px] font-bold"
                      style={{
                        backgroundColor: THEME.crimsonSoft,
                        borderColor: THEME.crimsonBorder,
                        color: THEME.crimson,
                      }}>
                      ⚠ Only {queueSummary.completesBeforeDraftCount}/
                      {queueSummary.totalQueuedCount} queued complete before
                      Draft ({daysUntilDraft}d left).
                    </div>
                  )}

                {activeAssignments.length === 0 ? (
                  <div
                    className="px-3 py-2 text-[11px] leading-snug"
                    style={{color: THEME.inkSecondary}}>
                    Head Scout is idle ({scoutDurationRange.rangeLabel} · ~
                    {estRemainingCapacity} fit before Day 110). Select{' '}
                    <strong style={{color: THEME.infoText}}>SCOUT</strong> on
                    any prospect to queue reports sequentially, or{' '}
                    {onManageHeadScout ? (
                      <button
                        type="button"
                        onClick={onManageHeadScout}
                        className="font-bold underline underline-offset-2"
                        style={{color: THEME.emerald}}>
                        upgrade Head Scout
                      </button>
                    ) : (
                      <strong>upgrade Head Scout</strong>
                    )}
                    .
                  </div>
                ) : (
                  <div className="p-2.5 space-y-2">
                    {(() => {
                      const front = activeAssignments[0];
                      const meta = queueSummary.itemMap.get(front.id);
                      const total =
                        meta?.daysTotal ??
                        Math.max(1, front.scoutingDaysTotal ?? 1);
                      const rem =
                        meta?.daysRemaining ??
                        Math.max(1, front.scoutingDaysRemaining ?? 1);
                      const worked = Math.max(0, total - rem);
                      const pct = Math.min(
                        100,
                        Math.round((worked / total) * 100),
                      );
                      const afterDraft =
                        draft.status === 'UPCOMING' &&
                        !meta?.finishesBeforeDraft;

                      return (
                        <div
                          data-testid="active-queue-front-card"
                          onClick={() => setSelectedProspectId(front.id)}
                          className="rounded-lg border p-2.5 cursor-pointer transition-colors hover:bg-[#192D42] space-y-2"
                          style={{
                            backgroundColor: '#132436',
                            borderColor: afterDraft
                              ? THEME.crimsonBorder
                              : THEME.infoBorder,
                          }}>
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold uppercase shrink-0"
                              style={{
                                backgroundColor: THEME.infoText,
                                color: '#0A1118',
                              }}>
                              #1
                            </span>
                            <PlayerPortrait
                              id={front.id}
                              name={front.name}
                              ethnicity={front.ethnicity}
                              age={front.age}
                              position={front.position}
                              jerseyNumber={front.jerseyNumber}
                              portraitSeed={front.portraitSeed}
                              size="xs"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className="text-xs font-bold truncate"
                                  style={{color: THEME.inkPrimary}}>
                                  {front.name}
                                </span>
                                <span
                                  className="text-[10px] font-mono shrink-0"
                                  style={{color: THEME.inkSecondary}}>
                                  {front.position}
                                </span>
                              </div>
                              <div className="mt-1 flex items-center gap-1.5">
                                <div className="flex-1 h-1.5 rounded-full bg-[#223142] overflow-hidden">
                                  <div
                                    className="h-full rounded-full transition-all duration-300"
                                    style={{
                                      width: `${Math.max(10, pct)}%`,
                                      backgroundColor: THEME.infoText,
                                    }}
                                  />
                                </div>
                                <span
                                  className="text-[10px] font-mono font-bold tabular-nums shrink-0"
                                  style={{color: THEME.infoText}}>
                                  {rem}d left
                                </span>
                              </div>
                            </div>
                          </div>

                          <div
                            className="flex flex-wrap items-center gap-1.5"
                            onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              disabled={!canAffordInterview}
                              onClick={() => onInterviewProspect(front.id)}
                              className="flex-1 px-2 py-1 min-h-[32px] rounded-md border text-[10px] font-bold transition-colors disabled:opacity-45"
                              style={{
                                backgroundColor: canAffordInterview
                                  ? THEME.goldSoft
                                  : THEME.surfaceRecessed,
                                borderColor: canAffordInterview
                                  ? THEME.goldBorder
                                  : THEME.borderHairline,
                                color: canAffordInterview
                                  ? THEME.gold
                                  : THEME.inkMuted,
                              }}>
                              ★ Interview ({interviewCostLabel})
                            </button>
                            <button
                              type="button"
                              onClick={() => onCancelScouting(front.id)}
                              title={`Remove ${front.name} from queue`}
                              aria-label={`Remove ${front.name} from queue`}
                              className="px-2 py-1 min-h-[32px] rounded-md border text-[10px] font-bold bg-[#16222F] hover:bg-[#2A181C] hover:text-[#F87171] transition-colors"
                              style={{
                                borderColor: THEME.borderHairline,
                                color: THEME.inkSecondary,
                              }}>
                              × Remove
                            </button>
                          </div>
                        </div>
                      );
                    })()}

                    {activeAssignments.length > 1 && (
                      <div
                        className="rounded-lg border divide-y divide-[#223142] max-h-[160px] overflow-y-auto touch-auto"
                        style={{borderColor: THEME.borderHairline}}>
                        {activeAssignments.slice(1).map((p) => {
                          const meta = queueSummary.itemMap.get(p.id);
                          const pos = meta?.position ?? 2;
                          const rem =
                            meta?.daysRemaining ??
                            Math.max(1, p.scoutingDaysRemaining ?? 1);
                          const eta = meta?.cumulativeEtaDays ?? rem;
                          const afterDraft =
                            draft.status === 'UPCOMING' &&
                            !meta?.finishesBeforeDraft;

                          return (
                            <div
                              key={p.id}
                              onClick={() => setSelectedProspectId(p.id)}
                              className="px-2 py-1.5 flex items-center justify-between gap-1.5 text-xs hover:bg-[#182534] cursor-pointer transition-colors"
                              style={{
                                backgroundColor: afterDraft
                                  ? 'rgba(248, 113, 113, 0.08)'
                                  : THEME.cardBg,
                              }}>
                              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                <span
                                  className="w-6 text-center font-mono font-bold text-[10px] shrink-0"
                                  style={{
                                    color: afterDraft
                                      ? THEME.crimson
                                      : THEME.inkMuted,
                                  }}>
                                  #{pos}
                                </span>
                                <div className="min-w-0 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                  <span
                                    className="font-bold truncate max-w-[110px]"
                                    style={{color: THEME.inkPrimary}}>
                                    {p.name}
                                  </span>
                                  <span
                                    className="px-1 py-0.5 rounded border text-[9px] font-mono font-bold tabular-nums"
                                    style={{
                                      backgroundColor: afterDraft
                                        ? THEME.crimsonSoft
                                        : THEME.infoBg,
                                      borderColor: afterDraft
                                        ? THEME.crimsonBorder
                                        : THEME.infoBorder,
                                      color: afterDraft
                                        ? THEME.crimson
                                        : THEME.infoText,
                                    }}>
                                    ETA {eta}d
                                  </span>
                                  {afterDraft && (
                                    <span
                                      data-testid="queue-after-draft-pill"
                                      className="px-1 py-0.5 rounded text-[9px] font-mono font-bold"
                                      style={{
                                        backgroundColor: THEME.crimson,
                                        color: '#0A1118',
                                      }}>
                                      Late
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div
                                className="flex items-center gap-1 shrink-0"
                                onClick={(e) => e.stopPropagation()}>
                                <button
                                  type="button"
                                  onClick={() => onMoveQueueItem(p.id, 'UP')}
                                  title={`Move ${p.name} up in queue`}
                                  aria-label={`Move ${p.name} up in queue`}
                                  className="px-1.5 py-0.5 min-h-[28px] min-w-[26px] rounded border text-[10px] font-bold bg-[#16222F] hover:bg-[#1E2E40]"
                                  style={{
                                    borderColor: THEME.borderHairline,
                                    color: THEME.inkPrimary,
                                  }}>
                                  ↑
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onMoveQueueItem(p.id, 'TOP')}
                                  title={`Move ${p.name} to #1 Active`}
                                  aria-label={`Move ${p.name} to top of queue`}
                                  className="px-1.5 py-0.5 min-h-[28px] rounded border text-[9px] font-mono font-bold hover:opacity-90"
                                  style={{
                                    backgroundColor: THEME.infoBg,
                                    borderColor: THEME.infoBorder,
                                    color: THEME.infoText,
                                  }}>
                                  Top
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onCancelScouting(p.id)}
                                  title={`Remove ${p.name} from queue`}
                                  aria-label={`Remove ${p.name} from queue`}
                                  className="px-1.5 py-0.5 min-h-[28px] min-w-[26px] rounded border text-[10px] font-bold bg-[#16222F] hover:bg-[#2A181C] hover:text-[#F87171]"
                                  style={{
                                    borderColor: THEME.borderHairline,
                                    color: THEME.inkMuted,
                                  }}>
                                  ×
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </section>

              {/* Selected Prospect Spotlight Card */}
              {spotlightProspect &&
                (() => {
                  const spotView =
                    prospectViews.get(spotlightProspect.id) ??
                    getProspectScoutingView(spotlightProspect, userHeadScout);
                  const spotQueueMeta = queueSummary.itemMap.get(
                    spotlightProspect.id,
                  );
                  const spotDays = computeProspectScoutingDays(
                    spotlightProspect,
                    headScoutGrade,
                  );
                  const pill = statusPillInfo(spotView, spotQueueMeta);
                  const isPitcher =
                    spotlightProspect.role === 'SP' ||
                    spotlightProspect.role === 'RP' ||
                    spotlightProspect.role === 'CL';
                  const spotAfterDraft = Boolean(
                    spotQueueMeta &&
                      draft.status === 'UPCOMING' &&
                      !spotQueueMeta.finishesBeforeDraft,
                  );
                  const scoutProgressPct =
                    spotView.status === 'scouting' && spotView.daysTotal > 0
                      ? Math.round(
                          ((spotView.daysTotal - spotView.daysRemaining) /
                            spotView.daysTotal) *
                            100,
                        )
                      : 0;

                  return (
                    <section
                      data-testid="prospect-spotlight-card"
                      className="rounded-xl border p-4 shadow-sm space-y-3"
                      style={{
                        backgroundColor: THEME.cardBg,
                        borderColor: isUserOnClock
                          ? THEME.emerald
                          : spotView.status === 'interviewed'
                            ? THEME.goldBorder
                            : THEME.borderHairline,
                      }}>
                      <div className="flex items-start gap-3">
                        <PlayerPortrait
                          id={spotlightProspect.id}
                          name={spotlightProspect.name}
                          ethnicity={spotlightProspect.ethnicity}
                          age={spotlightProspect.age}
                          position={spotlightProspect.position}
                          jerseyNumber={spotlightProspect.jerseyNumber}
                          portraitSeed={spotlightProspect.portraitSeed}
                          primaryColor={
                            isUserOnClock ? userTeam.primaryColor : undefined
                          }
                          secondaryColor={
                            isUserOnClock ? userTeam.secondaryColor : undefined
                          }
                          accentColor={
                            isUserOnClock
                              ? resolveTeamPalette(userTeam).accentColor
                              : undefined
                          }
                          teamMonogram={
                            isUserOnClock
                              ? resolveTeamPalette(userTeam).monogram
                              : undefined
                          }
                          size="lg"
                          showJerseyBadge
                          eager
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className="px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold"
                              style={pill.style}>
                              {pill.label}
                            </span>
                            {spotView.scoutingGrade && (
                              <span
                                className="px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold"
                                style={gradeBadgeStyle(spotView.scoutingGrade)}>
                                Grade {spotView.scoutingGrade}
                              </span>
                            )}
                            <span
                              className="text-[11px] font-mono font-bold"
                              style={{color: THEME.inkPrimary}}>
                              {spotlightProspect.position} · Age{' '}
                              {spotlightProspect.age}
                            </span>
                          </div>
                          <h3
                            className="text-lg sm:text-xl font-bold leading-tight mt-1 truncate uppercase tracking-wide"
                            style={{
                              fontFamily: THEME.fontDisplay,
                              color: THEME.inkPrimary,
                            }}>
                            {spotlightProspect.name}
                          </h3>
                          <div
                            className="text-[11px] font-mono truncate"
                            style={{color: THEME.inkSecondary}}>
                            {spotlightProspect.origin} · B/T{' '}
                            {spotlightProspect.bats}/{spotlightProspect.throws}
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 font-mono text-xs">
                            <span
                              className="px-1.5 py-0.5 rounded border font-bold"
                              style={{
                                backgroundColor: THEME.surfaceElevated,
                                borderColor: THEME.borderStrong,
                                color: THEME.inkPrimary,
                              }}>
                              OVR{' '}
                              {spotView.isRevealed
                                ? `${spotView.ovrDisplay}${spotView.spread > 0 ? ` ±${spotView.spread}` : ''}`
                                : spotView.ovrDisplay}
                            </span>
                            <span
                              className="px-1.5 py-0.5 rounded border font-bold"
                              style={{
                                backgroundColor: spotView.isRevealed
                                  ? THEME.emeraldSoft
                                  : THEME.surfaceRecessed,
                                borderColor: spotView.isRevealed
                                  ? THEME.emeraldBorder
                                  : THEME.borderHairline,
                                color: spotView.isRevealed
                                  ? THEME.emerald
                                  : THEME.inkSecondary,
                              }}>
                              POT{' '}
                              {spotView.isRevealed
                                ? `${spotView.potDisplay}${spotView.spread > 0 ? ` ±${spotView.spread}` : ''}`
                                : spotView.potDisplay}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* State-Specific Scouting Report Block */}
                      {!spotView.isRevealed ? (
                        <div
                          className="rounded-lg border p-3 space-y-2.5"
                          style={{
                            backgroundColor:
                              spotView.status === 'scouting'
                                ? THEME.infoBg
                                : THEME.surfaceRecessed,
                            borderColor:
                              spotView.status === 'scouting'
                                ? THEME.infoBorder
                                : THEME.borderHairline,
                          }}>
                          {spotView.status === 'scouting' ? (
                            <>
                              <div className="flex flex-wrap items-center justify-between gap-1 text-xs font-mono">
                                <span
                                  className="font-bold"
                                  style={{color: THEME.infoText}}>
                                  {spotQueueMeta?.isActive
                                    ? '#1 Active Assignment'
                                    : `Queued #${spotQueueMeta?.position ?? 2} in Line`}
                                </span>
                                <span
                                  className="font-bold tabular-nums"
                                  style={{color: THEME.inkPrimary}}>
                                  {spotQueueMeta?.isActive
                                    ? `${spotView.daysRemaining}d left`
                                    : `ETA ${spotQueueMeta?.cumulativeEtaDays ?? spotView.daysRemaining}d`}
                                </span>
                              </div>
                              <div className="w-full h-2 rounded-full bg-[#223142] overflow-hidden">
                                <div
                                  className="h-full rounded-full transition-all"
                                  style={{
                                    width: `${spotQueueMeta?.isActive ? Math.max(10, scoutProgressPct) : 4}%`,
                                    backgroundColor: THEME.infoText,
                                  }}
                                />
                              </div>
                              <p
                                className="text-[11px] leading-snug"
                                style={{
                                  color: spotAfterDraft
                                    ? THEME.crimson
                                    : THEME.inkSecondary,
                                }}>
                                {spotAfterDraft
                                  ? `⚠ Cumulative ETA (${spotQueueMeta?.cumulativeEtaDays}d) exceeds the ${daysUntilDraft}d remaining before Day 110 Draft. Move to Top or conduct a 1-on-1 Interview.`
                                  : spotQueueMeta?.isActive
                                    ? `${spotView.daysRemaining} of ${spotView.daysTotal} days remaining until accurate ±${completedReportSpread} ratings and tool grades unlock.`
                                    : `Waiting behind ${Math.max(1, (spotQueueMeta?.position ?? 2) - 1)} prospect(s). Requires ${spotView.daysRemaining}d once active (cumulative ETA ${spotQueueMeta?.cumulativeEtaDays}d).`}
                              </p>
                            </>
                          ) : (
                            <>
                              <div
                                className="text-xs font-bold"
                                style={{color: THEME.inkPrimary}}>
                                Rough Public Estimate (~{spotView.ovrMid} OVR /
                                ~{spotView.potMid} POT · ±{spotView.spread})
                              </div>
                              <p
                                className="text-[11px] leading-snug"
                                style={{color: THEME.inkSecondary}}>
                                Select{' '}
                                <strong style={{color: THEME.infoText}}>
                                  SCOUT
                                </strong>{' '}
                                to queue a{' '}
                                <strong style={{color: THEME.inkPrimary}}>
                                  {spotDays}-day
                                </strong>{' '}
                                sequential Head Scout report
                                {queueSummary.totalQueuedDays > 0
                                  ? ` (+${queueSummary.totalQueuedDays}d ahead in queue = ETA ${queueSummary.totalQueuedDays + spotDays}d)`
                                  : ''}
                                , or pay{' '}
                                <strong style={{color: THEME.gold}}>
                                  {interviewCostLabel}
                                </strong>{' '}
                                to bypass the queue for an instant ±0 profile.
                              </p>
                            </>
                          )}
                        </div>
                      ) : (
                        <>
                          {/* Revealed Scouting Tools Row */}
                          <div
                            className={
                              isPitcher
                                ? 'grid grid-cols-3 sm:grid-cols-5 gap-1.5 text-center font-mono text-xs tabular-nums'
                                : 'grid grid-cols-4 gap-1.5 text-center font-mono text-xs tabular-nums'
                            }>
                            {isPitcher ? (
                              <>
                                <div className="rounded border p-1.5 bg-[#16222F] border-[#223142]">
                                  <div className="text-[9px] text-[#64798F]">
                                    VELO
                                  </div>
                                  <div
                                    className="font-bold"
                                    style={{
                                      color:
                                        (spotView.velocity ?? 0) >= 80
                                          ? THEME.emerald
                                          : THEME.inkPrimary,
                                    }}>
                                    {spotView.velocity}
                                  </div>
                                </div>
                                <div className="rounded border p-1.5 bg-[#16222F] border-[#223142]">
                                  <div className="text-[9px] text-[#64798F]">
                                    CTRL
                                  </div>
                                  <div
                                    className="font-bold"
                                    style={{
                                      color:
                                        (spotView.control ?? 0) >= 80
                                          ? THEME.emerald
                                          : THEME.inkPrimary,
                                    }}>
                                    {spotView.control}
                                  </div>
                                </div>
                                <div
                                  data-testid="spotlight-pitcher-mov"
                                  className="rounded border p-1.5 bg-[#16222F] border-[#223142]">
                                  <div className="text-[9px] text-[#64798F]">
                                    MOV
                                  </div>
                                  <div
                                    className="font-bold"
                                    style={{
                                      color:
                                        (spotView.movement ?? 0) >= 80
                                          ? THEME.emerald
                                          : THEME.inkPrimary,
                                    }}>
                                    {spotView.movement}
                                  </div>
                                </div>
                                <div className="rounded border p-1.5 bg-[#16222F] border-[#223142]">
                                  <div className="text-[9px] text-[#64798F]">
                                    DEF
                                  </div>
                                  <div
                                    className="font-bold"
                                    style={{
                                      color:
                                        (spotView.defense ?? 0) >= 80
                                          ? THEME.emerald
                                          : THEME.inkPrimary,
                                    }}>
                                    {spotView.defense}
                                  </div>
                                </div>
                                <div className="rounded border p-1.5 bg-[#16222F] border-[#223142]">
                                  <div className="text-[9px] text-[#64798F]">
                                    MPH
                                  </div>
                                  <div
                                    className="font-bold"
                                    style={{color: THEME.inkPrimary}}>
                                    {velocityToMph(spotView.velocity ?? 60)}
                                  </div>
                                </div>
                              </>
                            ) : (
                              <>
                                <div className="rounded border p-1.5 bg-[#16222F] border-[#223142]">
                                  <div className="text-[9px] text-[#64798F]">
                                    CON
                                  </div>
                                  <div
                                    className="font-bold"
                                    style={{color: THEME.inkPrimary}}>
                                    {spotView.contact}
                                  </div>
                                </div>
                                <div className="rounded border p-1.5 bg-[#16222F] border-[#223142]">
                                  <div className="text-[9px] text-[#64798F]">
                                    PWR
                                  </div>
                                  <div
                                    className="font-bold"
                                    style={{color: THEME.inkPrimary}}>
                                    {spotView.power}
                                  </div>
                                </div>
                                <div className="rounded border p-1.5 bg-[#16222F] border-[#223142]">
                                  <div className="text-[9px] text-[#64798F]">
                                    SPD
                                  </div>
                                  <div
                                    className="font-bold"
                                    style={{color: THEME.inkPrimary}}>
                                    {spotView.speed}
                                  </div>
                                </div>
                                <div className="rounded border p-1.5 bg-[#16222F] border-[#223142]">
                                  <div className="text-[9px] text-[#64798F]">
                                    DEF
                                  </div>
                                  <div
                                    className="font-bold"
                                    style={{
                                      color:
                                        (spotView.defense ?? 0) >= 80
                                          ? THEME.emerald
                                          : THEME.inkPrimary,
                                    }}>
                                    {spotView.defense}
                                  </div>
                                </div>
                              </>
                            )}
                          </div>

                          {spotView.scoutBlurb && (
                            <p
                              className="text-xs italic leading-snug rounded-lg p-2.5 border"
                              style={{
                                backgroundColor: THEME.surfaceRecessed,
                                borderColor: THEME.borderHairline,
                                color: THEME.inkSecondary,
                              }}>
                              &ldquo;{spotView.scoutBlurb}&rdquo;
                            </p>
                          )}

                          {/* Exclusive 1-on-1 Interview Makeup & Intangibles Report */}
                          {spotView.status === 'interviewed' &&
                            spotView.interviewMakeupTrait && (
                              <div
                                data-testid="spotlight-interview-report"
                                className="rounded-lg border p-2.5 space-y-1"
                                style={{
                                  backgroundColor: THEME.goldSoft,
                                  borderColor: THEME.goldBorder,
                                }}>
                                <div className="flex items-center justify-between gap-1.5">
                                  <span
                                    className="text-[10px] font-mono font-bold uppercase tracking-wider flex items-center gap-1"
                                    style={{color: THEME.gold}}>
                                    <Star
                                      size={11}
                                      color={THEME.gold}
                                      fill={THEME.gold}
                                    />
                                    1-on-1 Makeup &amp; Intangibles (±0 Exact)
                                  </span>
                                </div>
                                <div
                                  className="text-xs font-bold"
                                  style={{color: THEME.inkPrimary}}>
                                  {spotView.interviewMakeupTrait}
                                </div>
                                {spotView.interviewNote && (
                                  <p
                                    className="text-[11px] leading-snug"
                                    style={{color: THEME.inkSecondary}}>
                                    {spotView.interviewNote}
                                  </p>
                                )}
                              </div>
                            )}
                        </>
                      )}

                      {/* Spotlight Action Buttons */}
                      <div className="flex flex-col gap-2">
                        {spotView.status === 'unscouted' && (
                          <button
                            type="button"
                            onClick={() =>
                              onScoutProspects([spotlightProspect.id])
                            }
                            className="w-full min-h-[42px] rounded-lg font-bold text-xs sm:text-sm shadow-sm hover:opacity-95"
                            style={{
                              backgroundColor: THEME.infoText,
                              color: '#0A1118',
                            }}>
                            SCOUT {spotlightProspect.name} ({spotDays}d
                            {queueSummary.totalQueuedDays > 0
                              ? ` · ETA ${queueSummary.totalQueuedDays + spotDays}d`
                              : ''}
                            )
                          </button>
                        )}

                        {spotView.status === 'scouting' && (
                          <div className="flex items-center gap-2">
                            {spotQueueMeta && !spotQueueMeta.isActive && (
                              <button
                                type="button"
                                onClick={() =>
                                  onMoveQueueItem(spotlightProspect.id, 'TOP')
                                }
                                className="flex-1 min-h-[38px] rounded-lg font-bold text-xs hover:opacity-95"
                                style={{
                                  backgroundColor: THEME.infoText,
                                  color: '#0A1118',
                                }}>
                                Move to Front (#1)
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                onCancelScouting(spotlightProspect.id)
                              }
                              className="flex-1 min-h-[38px] rounded-lg border font-bold text-xs bg-[#16222F] hover:bg-[#2A181C] hover:text-[#F87171] transition-colors"
                              style={{
                                borderColor: THEME.borderStrong,
                                color: THEME.inkSecondary,
                              }}>
                              Remove from Queue
                            </button>
                          </div>
                        )}

                        {spotView.status !== 'interviewed' && (
                          <button
                            type="button"
                            data-testid="spotlight-interview-btn"
                            disabled={!canAffordInterview}
                            onClick={() =>
                              onInterviewProspect(spotlightProspect.id)
                            }
                            className="w-full min-h-[42px] rounded-lg border font-bold text-xs sm:text-sm transition-colors disabled:opacity-45 flex items-center justify-center gap-1.5 hover:opacity-90"
                            style={{
                              backgroundColor: canAffordInterview
                                ? THEME.goldSoft
                                : THEME.surfaceRecessed,
                              borderColor: canAffordInterview
                                ? THEME.goldBorder
                                : THEME.borderHairline,
                              color: canAffordInterview
                                ? THEME.gold
                                : THEME.inkMuted,
                            }}>
                            <Star size={14} />
                            <span>
                              {canAffordInterview
                                ? `1-on-1 Interview (${interviewCostLabel} · Instant ±0)`
                                : `1-on-1 Interview (${interviewCostLabel} · Insufficient CR)`}
                            </span>
                          </button>
                        )}

                        {isUserOnClock && (
                          <button
                            type="button"
                            onClick={() =>
                              onDraftProspect(spotlightProspect.id)
                            }
                            className="w-full min-h-[44px] rounded-lg font-bold text-sm shadow-sm transition-opacity hover:opacity-95"
                            style={{
                              backgroundColor: THEME.emerald,
                              color: '#0A1118',
                            }}>
                            Draft {spotlightProspect.name} (#
                            {currentSlot?.overallPick})
                          </button>
                        )}
                      </div>
                    </section>
                  );
                })()}

              {/* Your Draft Class Panel */}
              <section
                className="rounded-xl border overflow-hidden shadow-sm"
                style={{
                  backgroundColor: THEME.cardBg,
                  borderColor: THEME.goldBorder,
                }}>
                <div
                  className="px-3.5 py-2 border-b flex items-center justify-between"
                  style={{
                    backgroundColor: THEME.goldSoft,
                    borderColor: THEME.goldBorder,
                  }}>
                  <span
                    className="text-xs font-bold uppercase tracking-wider"
                    style={{color: THEME.gold}}>
                    Your Draft Picks ({userDraftPicks.length}/
                    {userTotalCurrentPicks})
                  </span>
                  <span
                    className="text-[10px] font-mono font-bold"
                    style={{color: THEME.gold}}>
                    {userTeam.code}
                  </span>
                </div>
                {userOwnedCurrentYearPicks.length > 0 && (
                  <div
                    className="px-3 py-2 border-b flex flex-wrap items-center gap-1"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderHairline,
                    }}>
                    {userOwnedCurrentYearPicks.map((pk) => {
                      const origCode =
                        season.teams[pk.originalTeamId]?.code ??
                        pk.originalTeamId.toUpperCase();
                      const slotPos =
                        projectedOrder.indexOf(pk.originalTeamId) + 1;
                      const overallNum =
                        (pk.round - 1) * projectedOrder.length +
                        Math.max(1, slotPos);
                      const alreadyUsed = draft.picks.some(
                        (d) =>
                          d.round === pk.round &&
                          (d.originalTeamId ?? d.teamId) === pk.originalTeamId,
                      );
                      return (
                        <span
                          key={pk.id}
                          className="px-1.5 py-0.5 rounded border font-mono text-[10px] font-bold"
                          style={{
                            backgroundColor: alreadyUsed
                              ? THEME.emeraldSoft
                              : THEME.cardBg,
                            borderColor: alreadyUsed
                              ? THEME.emeraldBorder
                              : THEME.goldBorder,
                            color: alreadyUsed ? THEME.emerald : THEME.gold,
                          }}>
                          R{pk.round} #{overallNum}
                          {pk.originalTeamId !== season.userTeamId
                            ? ` (via ${origCode})`
                            : ''}
                          {alreadyUsed ? ' ✓' : ''}
                        </span>
                      );
                    })}
                  </div>
                )}
                {userDraftPicks.length === 0 ? (
                  <div
                    className="p-3.5 text-xs text-center"
                    style={{color: THEME.inkMuted}}>
                    {userTotalCurrentPicks === 0
                      ? `${userTeam.code} has traded away all ${draft.year} Draft Picks. Trade for picks in Clubhouse → Trade!`
                      : `No picks made yet. Your ${userTeam.code} selections will appear here in club colors immediately upon drafting!`}
                  </div>
                ) : (
                  <div className="divide-y divide-[#223142]">
                    {userDraftPicks.map((pk) => {
                      const liveP = userTeam.minorRoster.find(
                        (p) => p.id === pk.playerId,
                      );
                      return (
                        <button
                          key={pk.playerId}
                          type="button"
                          onClick={() => {
                            if (liveP) onOpenPlayerCard(liveP, userTeam.id);
                          }}
                          className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-[#182534] transition-colors">
                          <div className="flex items-center gap-2 min-w-0">
                            <PlayerPortrait
                              id={pk.playerId}
                              name={pk.playerName}
                              ethnicity={pk.ethnicity}
                              age={pk.age}
                              position={pk.position}
                              jerseyNumber={pk.jerseyNumber}
                              portraitSeed={pk.portraitSeed}
                              primaryColor={userTeam.primaryColor}
                              secondaryColor={userTeam.secondaryColor}
                              accentColor={resolveTeamPalette(userTeam).accentColor}
                              teamMonogram={resolveTeamPalette(userTeam).monogram}
                              size="sm"
                              showJerseyBadge
                            />
                            <div className="min-w-0">
                              <div
                                className="text-xs font-bold truncate"
                                style={{color: THEME.inkPrimary}}>
                                {pk.playerName}
                              </div>
                              <div
                                className="text-[10px] font-mono"
                                style={{color: THEME.inkSecondary}}>
                                Rd {pk.round} (#{pk.overallPick}
                                {pk.originalTeamCode &&
                                pk.originalTeamCode !== pk.teamCode
                                  ? ` via ${pk.originalTeamCode}`
                                  : ''}
                                ) · {pk.position} · POT {pk.potential}
                              </div>
                            </div>
                          </div>
                          <span
                            className="px-1.5 py-0.5 rounded border font-mono text-[10px] font-bold shrink-0"
                            style={{
                              backgroundColor: THEME.emeraldSoft,
                              borderColor: THEME.emeraldBorder,
                              color: THEME.emerald,
                            }}>
                            MiLB
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Live Pick-by-Pick Draft Ticker OR Projected Round 1 Order */}
              <section
                className="rounded-xl border overflow-hidden shadow-sm"
                style={{
                  backgroundColor: THEME.cardBg,
                  borderColor: THEME.borderHairline,
                }}>
                <div
                  className="px-3.5 py-2 border-b flex items-center justify-between"
                  style={{
                    backgroundColor: THEME.headerBg,
                    borderColor: THEME.borderHairline,
                  }}>
                  <span
                    className="text-xs font-bold uppercase tracking-wider"
                    style={{color: THEME.inkPrimary}}>
                    {draft.status === 'UPCOMING'
                      ? 'Projected Round 1 Order'
                      : `Pick-by-Pick Ticker (${draft.picks.length}/${totalPicks})`}
                  </span>
                  <span
                    className="text-[10px] font-mono"
                    style={{color: THEME.inkMuted}}>
                    Reverse Standings
                  </span>
                </div>

                <div className="divide-y divide-[#223142] max-h-[260px] overflow-y-auto touch-auto">
                  {draft.status === 'UPCOMING' ? (
                    projectedOrder.map((origTid, idx) => {
                      const origClub = season.teams[origTid];
                      const ownerTid = round1OwnerMap.get(origTid) ?? origTid;
                      const ownerClub = season.teams[ownerTid] ?? origClub;
                      if (!ownerClub || !origClub) return null;
                      const isUser = ownerClub.id === season.userTeamId;
                      const isTraded = ownerClub.id !== origClub.id;
                      return (
                        <div
                          key={origTid}
                          className="px-3 py-1.5 flex items-center justify-between gap-2 text-xs"
                          style={{
                            backgroundColor: isUser
                              ? THEME.goldSoft
                              : THEME.cardBg,
                          }}>
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-6 font-mono font-bold shrink-0"
                              style={{color: THEME.inkMuted}}>
                              #{idx + 1}
                            </span>
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{
                                backgroundColor:
                                  ownerClub.badgeBg ?? ownerClub.primaryColor,
                              }}
                            />
                            <span
                              className="font-semibold truncate"
                              style={{color: THEME.inkPrimary}}>
                              {ownerClub.city} {ownerClub.mascot}
                            </span>
                            {isTraded && (
                              <span
                                className="px-1 py-0.5 rounded font-mono text-[9px] font-bold shrink-0"
                                style={{
                                  backgroundColor: THEME.infoBg,
                                  color: THEME.infoText,
                                }}>
                                via {origClub.code}
                              </span>
                            )}
                          </div>
                          <span
                            className="font-mono text-[11px] tabular-nums shrink-0"
                            style={{color: THEME.inkSecondary}}>
                            {origClub.wins}-{origClub.losses}
                          </span>
                        </div>
                      );
                    })
                  ) : draft.picks.length === 0 ? (
                    <div
                      className="p-4 text-xs text-center"
                      style={{color: THEME.inkMuted}}>
                      Draft is live! Click{' '}
                      <strong style={{color: THEME.inkPrimary}}>
                        {isUserOnClock ? 'Draft' : 'Sim to My Pick'}
                      </strong>{' '}
                      to begin Round 1.
                    </div>
                  ) : (
                    [...draft.picks].reverse().map((pk) => {
                      const club = season.teams[pk.teamId];
                      const isUser = pk.teamId === season.userTeamId;
                      return (
                        <div
                          key={pk.overallPick}
                          className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                          style={{
                            backgroundColor: isUser
                              ? THEME.goldSoft
                              : THEME.cardBg,
                          }}>
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="font-mono font-bold text-[10px] w-7 shrink-0"
                              style={{color: THEME.inkMuted}}>
                              #{pk.overallPick}
                            </span>
                            <PlayerPortrait
                              id={pk.playerId}
                              name={pk.playerName}
                              ethnicity={pk.ethnicity}
                              age={pk.age}
                              position={pk.position}
                              jerseyNumber={pk.jerseyNumber}
                              portraitSeed={pk.portraitSeed}
                              primaryColor={club?.primaryColor}
                              secondaryColor={club?.secondaryColor}
                              accentColor={club ? resolveTeamPalette(club).accentColor : undefined}
                              teamMonogram={club ? resolveTeamPalette(club).monogram : undefined}
                              size="xs"
                            />
                            <div className="min-w-0">
                              <div
                                className="font-bold truncate"
                                style={{color: THEME.inkPrimary}}>
                                {pk.playerName}{' '}
                                <span
                                  className="font-mono font-normal text-[10px]"
                                  style={{color: THEME.inkMuted}}>
                                  {pk.position}
                                </span>
                              </div>
                              <div
                                className="text-[10px] font-mono"
                                style={{color: THEME.inkSecondary}}>
                                {pk.teamCode}
                                {pk.originalTeamCode &&
                                pk.originalTeamCode !== pk.teamCode
                                  ? ` (via ${pk.originalTeamCode})`
                                  : ''}{' '}
                                · OVR {pk.overall} / POT {pk.potential} → Minors
                              </div>
                            </div>
                          </div>
                          <span
                            className="px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold shrink-0"
                            style={gradeBadgeStyle(pk.scoutingGrade)}>
                            {pk.scoutingGrade}
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>
              </section>
            </div>
        </div>
      )}

      {/* =====================================================================
          FULL-SCREEN DRAFT CLASS EMBARGO VIEW (PORTALED TO BODY ABOVE ALL CHROME)
          ===================================================================== */}
      {showEmbargoGuide &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Draft Class Embargo"
            data-playground-modal="true"
            data-testid="draft-embargo-fullscreen-view"
            className="fixed inset-0 z-[80] flex flex-col h-[100dvh] w-screen overflow-hidden bg-[#0A1118]"
            style={{
              backgroundColor: THEME.paperBg,
              color: THEME.inkPrimary,
              fontFamily: THEME.fontSans,
            }}>
            {/* Dedicated Isolated Top Header (ONLY Back + DRAFT CLASS EMBARGO) */}
            <div
              className="shrink-0 border-b px-3 sm:px-4 pb-3 flex items-center gap-2.5"
              style={{
                backgroundColor: THEME.headerBg,
                borderColor: THEME.borderHairline,
                paddingTop: 'max(0.75rem, env(safe-area-inset-top, 0px))',
              }}>
              <button
                type="button"
                data-testid="draft-embargo-back-button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  onCloseEmbargoGuide?.();
                }}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#1C2C3D] transition-colors shrink-0"
                style={{
                  backgroundColor: THEME.cardBg,
                  borderColor: THEME.borderStrong,
                  color: THEME.inkPrimary,
                }}>
                <ArrowLeft size={14} className="shrink-0" />
                <span>Back</span>
              </button>
              <h2
                className="text-lg sm:text-xl font-bold uppercase tracking-wide truncate"
                style={{
                  fontFamily: THEME.fontDisplay,
                  color: THEME.inkPrimary,
                }}>
                DRAFT CLASS EMBARGO
              </h2>
            </div>

            {/* Scrollable Body */}
            <div
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-auto pb-24"
              style={{
                paddingBottom: 'calc(6rem + env(safe-area-inset-bottom, 0px))',
              }}>
              <div className="w-full max-w-4xl mx-auto px-3 sm:px-4 pt-4">
                <section
                  data-testid="draft-embargo-panel"
                  className="rounded-xl border overflow-hidden shadow-sm"
                  style={{
                    backgroundColor: THEME.cardBg,
                    borderColor: prospectsLocked
                      ? THEME.infoBorder
                      : THEME.emeraldBorder,
                  }}>
                  <div
                    className="px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2"
                    style={{
                      backgroundColor: prospectsLocked
                        ? THEME.infoBg
                        : THEME.emeraldSoft,
                      borderColor: prospectsLocked
                        ? THEME.infoBorder
                        : THEME.emeraldBorder,
                    }}>
                    <div className="flex items-center gap-2">
                      <Clock
                        size={16}
                        color={prospectsLocked ? THEME.infoText : THEME.emerald}
                      />
                      <span
                        className="text-xs font-mono font-bold uppercase tracking-wider"
                        style={{
                          color: prospectsLocked ? THEME.infoText : THEME.emerald,
                        }}>
                        Draft Class Embargo · Upcoming Prospect Release
                      </span>
                    </div>
                    <span
                      className="px-2 py-0.5 rounded border font-mono text-[11px] font-bold tabular-nums"
                      style={{
                        backgroundColor: THEME.cardBg,
                        borderColor: prospectsLocked
                          ? THEME.infoBorder
                          : THEME.emeraldBorder,
                        color: prospectsLocked ? THEME.infoText : THEME.emerald,
                      }}>
                      {prospectsLocked
                        ? `Day ${season.currentDayIndex + 1} of 40 · ${daysUntilRelease} ${daysUntilRelease === 1 ? 'Day' : 'Days'} Until Release`
                        : `Unlocked · Day ${season.currentDayIndex + 1}`}
                    </span>
                  </div>

                  <div className="p-5 sm:p-6 space-y-4">
                    <div className="space-y-1.5">
                      <h3
                        className="text-xl sm:text-2xl font-bold leading-tight uppercase tracking-wide"
                        style={{
                          fontFamily: THEME.fontDisplay,
                          color: THEME.inkPrimary,
                        }}>
                        {draft.year} Draft Prospects Become Viewable on Day 40
                      </h3>
                      <p
                        className="text-xs sm:text-sm leading-relaxed"
                        style={{color: THEME.inkSecondary}}>
                        Amateur scouting boards are officially embargoed until{' '}
                        <strong style={{color: THEME.inkPrimary}}>
                          Day 40 ({formatDateReadable(releaseDateStr)})
                        </strong>
                        . Once the class opens, 148 fictional college and prep
                        prospects will populate the board—unscouted until you
                        manually dispatch scouts or schedule paid 1-on-1
                        interviews.
                      </p>
                    </div>

                    {/* Countdown Progress Bar */}
                    <div
                      className="rounded-lg border p-3.5 space-y-2"
                      style={{
                        backgroundColor: THEME.surfaceRecessed,
                        borderColor: THEME.borderHairline,
                      }}>
                      <div className="flex items-center justify-between gap-2 text-xs font-mono">
                        <span style={{color: THEME.inkSecondary}}>
                          Embargo Countdown (Opening Day → Day 40)
                        </span>
                        <span
                          className="font-bold tabular-nums shrink-0"
                          style={{
                            color: prospectsLocked
                              ? THEME.infoText
                              : THEME.emerald,
                          }}>
                          {prospectsLocked
                            ? `${daysUntilRelease} days left`
                            : `Unlocked · Day ${season.currentDayIndex + 1}`}
                        </span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-[#223142] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: prospectsLocked
                              ? `${Math.min(100, Math.round((season.currentDayIndex / Math.max(1, releaseDayIndex)) * 100))}%`
                              : '100%',
                            backgroundColor: prospectsLocked
                              ? THEME.infoText
                              : THEME.emerald,
                          }}
                        />
                      </div>
                      <div
                        className="flex items-center justify-between gap-2 text-[10px] font-mono"
                        style={{color: THEME.inkMuted}}>
                        <span>Day 1 · Opening Day</span>
                        <span>Day 40 · Prospects Unlock</span>
                        <span>Day 110 · 4-Round Draft</span>
                      </div>
                    </div>

                    {/* 3-Step Scouting Briefing */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                      <div
                        className="rounded-lg border p-3 space-y-1"
                        style={{
                          backgroundColor: THEME.surfaceRecessed,
                          borderColor: THEME.borderHairline,
                        }}>
                        <div
                          className="text-[10px] font-mono font-bold uppercase tracking-wider"
                          style={{color: THEME.infoText}}>
                          1. Day 40 Release
                        </div>
                        <p
                          className="leading-snug"
                          style={{color: THEME.inkSecondary}}>
                          148 prospects unlock with public bio info and wide rough
                          estimate ranges. No ratings are scouted automatically.
                        </p>
                      </div>
                      <div
                        className="rounded-lg border p-3 space-y-1"
                        style={{
                          backgroundColor: THEME.surfaceRecessed,
                          borderColor: THEME.borderHairline,
                        }}>
                        <div
                          className="text-[10px] font-mono font-bold uppercase tracking-wider"
                          style={{color: THEME.emerald}}>
                          2. Head Scout Queue ({scoutDurationRange.rangeLabel})
                        </div>
                        <p
                          className="leading-snug"
                          style={{color: THEME.inkSecondary}}>
                          Your Head Scout evaluates prospects sequentially one at
                          a time (~{scoutDurationRange.est70DayCapacity} fit in
                          70d) to unlock ±{completedReportSpread} grades and full
                          tools.
                        </p>
                      </div>
                      <div
                        className="rounded-lg border p-3 space-y-1"
                        style={{
                          backgroundColor: THEME.surfaceRecessed,
                          borderColor: THEME.borderHairline,
                        }}>
                        <div
                          className="text-[10px] font-mono font-bold uppercase tracking-wider"
                          style={{color: THEME.gold}}>
                          3. 1-on-1 Interview ({interviewCostLabel})
                        </div>
                        <p
                          className="leading-snug"
                          style={{color: THEME.inkSecondary}}>
                          Invest {interviewCostLabel} from Operating Cash to
                          instantly unlock a pinpoint ±0 profile and exclusive
                          Makeup report.
                        </p>
                      </div>
                    </div>
                  </div>
                </section>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
