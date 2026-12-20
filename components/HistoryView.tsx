import {
  Clock,
  Info,
  Shield,
  Sparkles,
  Star,
  Trophy,
  X,
} from 'lucide-react';
import React, {useMemo, useState} from 'react';
import type {
  HallOfFameInductee,
  LeagueRecordCategory,
  LeagueRecordEntry,
  SeasonAwardWinner,
  SeasonHistoryEntry,
  SeasonState,
} from '../baseballTypes';
import {getContrastText, THEME} from '../constants';
import {
  formatCareerAvg,
  formatCareerEra,
  formatCareerIp,
  getRecordQualifierLabel,
  isPitcherRole,
  normalizeDiamondClassicText,
  RECORD_CATEGORY_LIST,
} from '../historyAndRecordsEngine';
import {
  careerStatsToBattingStats,
  computeHitterStats,
  formatRate,
  formatRC,
  formatSbPct,
  formatWAR,
} from '../utils/hitterStats';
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
import {SafeAssetImage} from './DashboardModals';
import {PlayerPortrait} from './PlayerPortrait';

// Dark museum bronze accent tokens for Hall of Fame plaques
const BRONZE = {
  ink: '#E5B869',
  accent: '#D4A553',
  border: 'rgba(212, 165, 83, 0.42)',
  softBg: 'rgba(180, 126, 43, 0.14)',
  deepBg: '#1C1710',
} as const;

export type HistorySubTab = 'SEASON_HISTORY' | 'LEAGUE_RECORDS' | 'HALL_OF_FAME';

function ordinalRank(rank: number): string {
  if (rank === 1) return '1st';
  if (rank === 2) return '2nd';
  if (rank === 3) return '3rd';
  return `${rank}th`;
}

// ============================================================================
// MAIN HISTORY & ALMANAC VIEW (3 SUB-TABS)
// ============================================================================

export function HistoryView({
  season,
  initialSubTab = 'SEASON_HISTORY',
  activeSubTab,
  onChangeSubTab,
  hideSubTabBar = false,
}: {
  season: SeasonState;
  initialSubTab?: HistorySubTab;
  activeSubTab?: HistorySubTab;
  onChangeSubTab?: (tab: HistorySubTab) => void;
  hideSubTabBar?: boolean;
}) {
  const [internalSubTab, setInternalSubTab] =
    useState<HistorySubTab>(initialSubTab);
  const subTab = activeSubTab ?? internalSubTab;
  const setSubTab = (tab: HistorySubTab) => {
    setInternalSubTab(tab);
    onChangeSubTab?.(tab);
  };
  const [selectedInductee, setSelectedInductee] =
    useState<HallOfFameInductee | null>(null);

  const historyList = season.seasonHistory ?? [];
  const hofList = season.hallOfFame ?? [];
  const recordBook = season.leagueRecords;

  const newRecordCount = useMemo(() => {
    if (!recordBook) return 0;
    let count = 0;
    for (const meta of RECORD_CATEGORY_LIST) {
      if (recordBook.singleSeason[meta.key]?.[0]?.isNewRecord) count++;
      if (recordBook.career[meta.key]?.[0]?.isNewRecord) count++;
    }
    return count;
  }, [recordBook]);

  return (
    <div className="space-y-4">
      {/* Almanac Header & Sub-Tab Switcher */}
      <div
        className="rounded-xl border p-3.5 sm:p-4 shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-3"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderHairline,
        }}>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2
              className="text-xl sm:text-2xl font-bold uppercase tracking-wide"
              style={{
                fontFamily: THEME.fontDisplay,
                color: THEME.inkPrimary,
              }}>
              Diamond Ledger Almanac &amp; Archives
            </h2>
            <span
              className="px-2 py-0.5 rounded border text-[10px] font-mono font-bold uppercase tracking-wider"
              style={{
                backgroundColor: BRONZE.softBg,
                borderColor: BRONZE.border,
                color: BRONZE.ink,
              }}>
              {historyList.length}{' '}
              {historyList.length === 1 ? 'Season' : 'Seasons'} Archived ·{' '}
              {hofList.length}{' '}
              {hofList.length === 1 ? 'Hall of Famer' : 'Hall of Famers'}
            </span>
          </div>
          <p className="text-xs mt-0.5" style={{color: THEME.inkSecondary}}>
            Permanent championship archives, Single-Season &amp; All-Time Career
            record books, and bronze Hall of Fame plaques across your multi-season
            franchise.
          </p>
        </div>

        {/* 3 Crisp Sub-Tabs (omitted when unified workspace sub-tab bar controls History) */}
        {!hideSubTabBar && (
          <div
            className="w-full md:w-auto flex items-center flex-nowrap gap-1.5 sm:gap-2 min-w-0 shrink-0"
            role="tablist"
            aria-label="Almanac History Sections">
            {(
              [
                {
                  id: 'SEASON_HISTORY',
                  label: 'History',
                  badge:
                    historyList.length > 0
                      ? String(historyList.length)
                      : undefined,
                },
                {
                  id: 'LEAGUE_RECORDS',
                  label: 'Records',
                  badge:
                    newRecordCount > 0 ? `${newRecordCount} NEW` : undefined,
                },
                {
                  id: 'HALL_OF_FAME',
                  label: 'HoF',
                  badge: String(hofList.length),
                },
              ] as Array<{id: HistorySubTab; label: string; badge?: string}>
            ).map((tab) => {
              const active = subTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`history-subtab-${tab.id.toLowerCase()}`}
                  onClick={() => setSubTab(tab.id)}
                  className="flex-auto md:flex-none justify-center px-2.5 sm:px-3 py-1.5 min-h-[40px] rounded-lg text-xs sm:text-sm font-bold border transition-colors flex items-center gap-1 sm:gap-1.5 whitespace-nowrap min-w-0"
                  style={{
                    backgroundColor: active
                      ? tab.id === 'HALL_OF_FAME'
                        ? BRONZE.accent
                        : '#EDF4FC'
                      : THEME.surfaceRecessed,
                    color: active ? '#0A1118' : THEME.inkPrimary,
                    borderColor: active
                      ? tab.id === 'HALL_OF_FAME'
                        ? BRONZE.accent
                        : '#EDF4FC'
                      : THEME.borderHairline,
                  }}>
                  {tab.id === 'SEASON_HISTORY' && (
                    <Trophy size={14} className="shrink-0" />
                  )}
                  {tab.id === 'LEAGUE_RECORDS' && (
                    <Sparkles size={14} className="shrink-0" />
                  )}
                  {tab.id === 'HALL_OF_FAME' && (
                    <Star size={14} className="shrink-0" />
                  )}
                  <span>{tab.label}</span>
                  {tab.badge && (
                    <span
                      className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold shrink-0"
                      style={{
                        backgroundColor: active
                          ? 'rgba(10, 17, 24, 0.16)'
                          : tab.id === 'LEAGUE_RECORDS' && newRecordCount > 0
                            ? THEME.emeraldSoft
                            : THEME.cardBg,
                        color: active
                          ? '#0A1118'
                          : tab.id === 'LEAGUE_RECORDS' && newRecordCount > 0
                            ? THEME.emerald
                            : THEME.inkSecondary,
                      }}>
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Sub-Tab Content */}
      {subTab === 'SEASON_HISTORY' && (
        <SeasonHistorySubTab
          season={season}
          historyList={historyList}
          onSwitchSubTab={setSubTab}
        />
      )}

      {subTab === 'LEAGUE_RECORDS' && recordBook && (
        <LeagueRecordsSubTab season={season} />
      )}

      {subTab === 'HALL_OF_FAME' && (
        <HallOfFameSubTab
          season={season}
          inductees={hofList}
          onSelectInductee={setSelectedInductee}
        />
      )}

      {/* Museum Inductee Modal */}
      {selectedInductee && (
        <HallOfFameInducteeModal
          inductee={selectedInductee}
          onClose={() => setSelectedInductee(null)}
        />
      )}
    </div>
  );
}

// ============================================================================
// SUB-TAB 1: SEASON HISTORY ALMANAC
// ============================================================================

function AwardWinnerCard({
  awardTitle,
  accentColor,
  winner,
}: {
  awardTitle: string;
  accentColor: string;
  winner: SeasonAwardWinner;
}) {
  return (
    <div
      className="rounded-lg border p-2.5 flex items-center gap-2.5 min-w-0"
      style={{
        backgroundColor: THEME.surfaceRecessed,
        borderColor: THEME.borderHairline,
      }}>
      <PlayerPortrait
        id={winner.playerId}
        name={winner.name}
        ethnicity={winner.ethnicity}
        age={winner.age}
        position={winner.position}
        jerseyNumber={winner.jerseyNumber}
        portraitSeed={winner.portraitSeed}
        primaryColor={winner.primaryColor}
        secondaryColor={winner.secondaryColor}
        teamMonogram={winner.teamAbbr.slice(0, 2)}
        size="md"
        showJerseyBadge
      />
      <div className="min-w-0 flex-1">
        <div
          className="text-[10px] font-mono font-bold uppercase tracking-wider"
          style={{color: accentColor}}>
          {awardTitle}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
          <span
            className="text-sm font-bold truncate"
            style={{color: THEME.inkPrimary}}>
            {winner.name}
          </span>
          <span
            className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold shrink-0"
            style={{
              backgroundColor: winner.primaryColor,
              color: getContrastText(winner.primaryColor),
            }}>
            {winner.teamAbbr}
          </span>
          <span
            className="text-[10px] font-mono"
            style={{color: THEME.inkMuted}}>
            {winner.position}
          </span>
        </div>
        <div
          className="text-[11px] font-mono tabular-nums truncate mt-0.5"
          style={{color: THEME.inkSecondary}}>
          {winner.statLine}
        </div>
      </div>
    </div>
  );
}

function SeasonHistorySubTab({
  season,
  historyList,
  onSwitchSubTab,
}: {
  season: SeasonState;
  historyList: SeasonHistoryEntry[];
  onSwitchSubTab: (t: HistorySubTab) => void;
}) {
  const [expandedYears, setExpandedYears] = useState<Record<number, boolean>>(
    () => (historyList[0] ? {[historyList[0].year]: true} : {}),
  );

  const userTeam = season.teams[season.userTeamId];

  const toggleYear = (yr: number) => {
    setExpandedYears((prev) => ({...prev, [yr]: !prev[yr]}));
  };

  if (historyList.length === 0) {
    return (
      <div
        className="rounded-xl border p-6 text-center space-y-4 shadow-sm"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderHairline,
        }}>
        <div
          className="w-14 h-14 mx-auto rounded-full border flex items-center justify-center"
          style={{
            backgroundColor: THEME.goldSoft,
            borderColor: THEME.goldBorder,
          }}>
          <SafeAssetImage
            src="assets/images/championship_trophy.png"
            alt="Championship Trophy"
            className="h-10 w-auto object-contain"
            fallback={<Trophy size={26} color={THEME.gold} />}
          />
        </div>
        <div className="max-w-xl mx-auto space-y-1.5">
          <h3
            className="text-xl sm:text-2xl font-bold uppercase tracking-wide"
            style={{
              fontFamily: THEME.fontDisplay,
              color: THEME.inkPrimary,
            }}>
            {season.year} Season In Progress — Archive Ready
          </h3>
          <p
            className="text-xs sm:text-sm leading-relaxed"
            style={{color: THEME.inkSecondary}}>
            Once the {season.year} Diamond Classic concludes, Diamond Ledger
            will permanently archive the{' '}
            <strong style={{color: THEME.inkPrimary}}>
              Diamond Classic Champion &amp; Runner-Up
            </strong>
            ,{' '}
            <strong style={{color: THEME.inkPrimary}}>
              East &amp; West MVPs
            </strong>
            ,{' '}
            <strong style={{color: THEME.inkPrimary}}>Cy Young Winners</strong>,
            all{' '}
            <strong style={{color: THEME.inkPrimary}}>
              8 League Statistical Titles
            </strong>
            , and{' '}
            <strong style={{color: THEME.inkPrimary}}>
              {userTeam
                ? `${userTeam.city} ${userTeam.mascot}'s`
                : 'your club’s'}
            </strong>{' '}
            final record &amp; playoff finish right here.
          </p>
        </div>

        {userTeam && (
          <div
            className="inline-flex flex-wrap items-center justify-center gap-2 px-3.5 py-2 rounded-lg border text-xs font-mono tabular-nums"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
              color: THEME.inkPrimary,
            }}>
            <span
              className="w-2.5 h-2.5 rounded-full"
              style={{
                backgroundColor: userTeam.badgeBg ?? userTeam.primaryColor,
              }}
            />
            <strong>
              {userTeam.city} {userTeam.mascot}
            </strong>
            <span style={{color: THEME.inkSecondary}}>
              {userTeam.wins}-{userTeam.losses} ({season.year})
            </span>
            <span style={{color: THEME.inkMuted}}>·</span>
            <span style={{color: THEME.emerald}}>
              {season.phase === 'POSTSEASON'
                ? 'Postseason Underway'
                : `Day ${season.currentDayIndex + 1} of ${season.calendarDays.length}`}
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => onSwitchSubTab('LEAGUE_RECORDS')}
            className="px-4 py-2.5 min-h-[44px] rounded-lg border text-xs sm:text-sm font-bold bg-[#16222F] hover:bg-[#1E2E40] transition-colors"
            style={{
              borderColor: THEME.borderStrong,
              color: THEME.inkPrimary,
            }}>
            Browse League Record Book →
          </button>
          <button
            type="button"
            onClick={() => onSwitchSubTab('HALL_OF_FAME')}
            className="px-4 py-2.5 min-h-[44px] rounded-lg text-xs sm:text-sm font-bold hover:opacity-95 transition-opacity"
            style={{
              backgroundColor: BRONZE.accent,
              color: '#0A1118',
            }}>
            Visit Hall of Fame Gallery →
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      {historyList.map((entry, idx) => {
        const isExpanded = expandedYears[entry.year] ?? idx === 0;
        const finishLabel = normalizeDiamondClassicText(
          entry.userFinish.playoffFinishLabel,
        );
        const userWonTitle = finishLabel === 'Diamond Classic Champion';
        const userMissed = finishLabel === 'Missed Playoffs';

        return (
          <article
            key={entry.year}
            data-testid={`season-history-card-${entry.year}`}
            className="rounded-xl border overflow-hidden shadow-sm"
            style={{
              backgroundColor: THEME.cardBg,
              borderColor: userWonTitle
                ? THEME.goldBorder
                : THEME.borderHairline,
            }}>
            {/* Season Summary Header (Always Visible, Click to Expand/Collapse) */}
            <button
              type="button"
              onClick={() => toggleYear(entry.year)}
              className="w-full text-left px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2.5 transition-colors hover:bg-[#182534]"
              style={{
                backgroundColor: userWonTitle ? THEME.goldSoft : THEME.headerBg,
                borderColor: isExpanded ? THEME.borderHairline : 'transparent',
              }}>
              <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                <span
                  className="text-xl sm:text-2xl font-bold font-mono tabular-nums"
                  style={{color: THEME.inkPrimary}}>
                  {entry.year}
                </span>
                <div
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-bold"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: THEME.borderHairline,
                    color: THEME.inkPrimary,
                  }}>
                  <Trophy size={13} color={THEME.gold} />
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{backgroundColor: entry.champion.primaryColor}}
                  />
                  <span>{entry.champion.teamName}</span>
                  <span
                    className="font-mono text-[11px]"
                    style={{color: THEME.inkSecondary}}>
                    ({entry.champion.seriesScore} vs {entry.runnerUp.abbr})
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <span
                  className="px-2.5 py-1 rounded-md border text-[11px] font-mono font-bold"
                  style={{
                    backgroundColor: userWonTitle
                      ? THEME.emeraldSoft
                      : userMissed
                        ? THEME.crimsonSoft
                        : THEME.surfaceRecessed,
                    borderColor: userWonTitle
                      ? THEME.emeraldBorder
                      : userMissed
                        ? THEME.crimsonBorder
                        : THEME.borderHairline,
                    color: userWonTitle
                      ? THEME.emerald
                      : userMissed
                        ? THEME.crimson
                        : THEME.inkPrimary,
                  }}>
                  My Club ({entry.userFinish.abbr}): {entry.userFinish.wins}-
                  {entry.userFinish.losses} · {finishLabel}
                </span>
                <span
                  className="text-xs font-mono font-bold px-1.5"
                  style={{color: THEME.inkMuted}}>
                  {isExpanded ? '▴' : '▾'}
                </span>
              </div>
            </button>

            {isExpanded && (
              <div className="p-4 space-y-4">
                {/* Row 1: Diamond Classic Matchup & My Franchise Ledger */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                  {/* Diamond Classic Champion & Runner-Up */}
                  <div
                    className="lg:col-span-7 rounded-lg border p-3.5 space-y-2.5"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.goldBorder,
                    }}>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="text-[11px] font-mono font-bold uppercase tracking-wider flex items-center gap-1.5"
                        style={{color: THEME.gold}}>
                        <Trophy size={13} color={THEME.gold} />
                        {entry.year} Diamond Classic Final
                      </span>
                      <span
                        className="px-2 py-0.5 rounded border font-mono text-[11px] font-bold"
                        style={{
                          backgroundColor: THEME.cardBg,
                          borderColor: THEME.goldBorder,
                          color: THEME.gold,
                        }}>
                        Series {entry.champion.seriesScore}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div
                        className="rounded-lg border p-2.5 flex items-center gap-2.5"
                        style={{
                          backgroundColor: THEME.cardBg,
                          borderColor: THEME.goldBorder,
                        }}>
                        <span
                          className="w-3 h-10 rounded-sm shrink-0"
                          style={{backgroundColor: entry.champion.primaryColor}}
                        />
                        <div className="min-w-0">
                          <div
                            className="text-[10px] font-mono font-bold uppercase"
                            style={{color: THEME.emerald}}>
                            Diamond Classic Champion
                          </div>
                          <div
                            className="text-sm font-bold truncate"
                            style={{color: THEME.inkPrimary}}>
                            {entry.champion.teamName}
                          </div>
                          <div
                            className="text-xs font-mono tabular-nums"
                            style={{color: THEME.inkSecondary}}>
                            {entry.champion.abbr} · Regular Season{' '}
                            {entry.champion.wins}-{entry.champion.losses}
                          </div>
                        </div>
                      </div>

                      <div
                        className="rounded-lg border p-2.5 flex items-center gap-2.5"
                        style={{
                          backgroundColor: THEME.cardBg,
                          borderColor: THEME.borderHairline,
                        }}>
                        <span
                          className="w-3 h-10 rounded-sm shrink-0"
                          style={{backgroundColor: entry.runnerUp.primaryColor}}
                        />
                        <div className="min-w-0">
                          <div
                            className="text-[10px] font-mono font-bold uppercase"
                            style={{color: THEME.inkMuted}}>
                            Diamond Classic Runner-Up
                          </div>
                          <div
                            className="text-sm font-bold truncate"
                            style={{color: THEME.inkPrimary}}>
                            {entry.runnerUp.teamName}
                          </div>
                          <div
                            className="text-xs font-mono tabular-nums"
                            style={{color: THEME.inkSecondary}}>
                            {entry.runnerUp.abbr} · Regular Season{' '}
                            {entry.runnerUp.wins}-{entry.runnerUp.losses}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* My Team's Final Record & Playoff Finish */}
                  <div
                    className="lg:col-span-5 rounded-lg border p-3.5 flex flex-col justify-between gap-2"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderHairline,
                    }}>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="text-[11px] font-mono font-bold uppercase tracking-wider"
                        style={{color: THEME.inkMuted}}>
                        My Franchise Finish
                      </span>
                      <span
                        className="px-2 py-0.5 rounded border font-mono text-[10px] font-bold"
                        style={{
                          backgroundColor: userWonTitle
                            ? THEME.emeraldSoft
                            : userMissed
                              ? THEME.crimsonSoft
                              : THEME.goldSoft,
                          borderColor: userWonTitle
                            ? THEME.emeraldBorder
                            : userMissed
                              ? THEME.crimsonBorder
                              : THEME.goldBorder,
                          color: userWonTitle
                            ? THEME.emerald
                            : userMissed
                              ? THEME.crimson
                              : THEME.gold,
                        }}>
                        {finishLabel}
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-3 h-10 rounded-sm shrink-0"
                        style={{backgroundColor: entry.userFinish.primaryColor}}
                      />
                      <div className="min-w-0">
                        <div
                          className="text-base font-bold truncate"
                          style={{color: THEME.inkPrimary}}>
                          {entry.userFinish.teamName}
                        </div>
                        <div
                          className="text-xs font-mono tabular-nums"
                          style={{color: THEME.inkSecondary}}>
                          Record:{' '}
                          <strong style={{color: THEME.inkPrimary}}>
                            {entry.userFinish.wins}-{entry.userFinish.losses}
                          </strong>{' '}
                          ({entry.userFinish.pct}) ·{' '}
                          {ordinalRank(entry.userFinish.divisionRank)}{' '}
                          {entry.userFinish.league} {entry.userFinish.division}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Row 2: Pro League Awards (East/West MVP & Cy Young + 10-Voter Panel MVPs) */}
                <div className="space-y-2">
                  <h4
                    className="text-xs font-bold uppercase tracking-wider"
                    style={{color: THEME.inkSecondary}}>
                    Pro League Individual Honors
                  </h4>
                  {(entry.panelHitterMvp || entry.panelPitcherMvp) && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {entry.panelHitterMvp && (
                        <AwardWinnerCard
                          awardTitle={`League Hitter MVP · ${entry.panelHitterMvp.isUnanimous ? 'UNANIMOUS 100 PTS' : `${entry.panelHitterMvp.points ?? 0} PTS`}`}
                          accentColor={THEME.gold}
                          winner={entry.panelHitterMvp}
                        />
                      )}
                      {entry.panelPitcherMvp && (
                        <AwardWinnerCard
                          awardTitle={`League Pitcher MVP · ${entry.panelPitcherMvp.isUnanimous ? 'UNANIMOUS 100 PTS' : `${entry.panelPitcherMvp.points ?? 0} PTS`}`}
                          accentColor={THEME.emerald}
                          winner={entry.panelPitcherMvp}
                        />
                      )}
                    </div>
                  )}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    <AwardWinnerCard
                      awardTitle="East League MVP"
                      accentColor={THEME.infoText}
                      winner={entry.eastMvp}
                    />
                    <AwardWinnerCard
                      awardTitle="West League MVP"
                      accentColor={THEME.crimson}
                      winner={entry.westMvp}
                    />
                    <AwardWinnerCard
                      awardTitle="East League Cy Young"
                      accentColor={THEME.emerald}
                      winner={entry.eastCyYoung}
                    />
                    <AwardWinnerCard
                      awardTitle="West League Cy Young"
                      accentColor={BRONZE.ink}
                      winner={entry.westCyYoung}
                    />
                  </div>
                </div>

                {/* Row 3: All 8 League Statistical Titles */}
                <div className="space-y-2">
                  <h4
                    className="text-xs font-bold uppercase tracking-wider"
                    style={{color: THEME.inkSecondary}}>
                    8 League Statistical Titles ({entry.year})
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {entry.statTitles.map((st) => (
                      <div
                        key={st.key}
                        className="rounded-lg border p-2.5 space-y-1"
                        style={{
                          backgroundColor: THEME.surfaceRecessed,
                          borderColor: THEME.borderHairline,
                        }}>
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className="text-[10px] font-mono font-bold uppercase tracking-wider truncate"
                            style={{
                              color:
                                st.group === 'BATTING'
                                  ? THEME.emerald
                                  : THEME.infoText,
                            }}>
                            {st.label}
                          </span>
                        </div>
                        <div
                          className="text-base font-mono font-bold tabular-nums"
                          style={{color: THEME.inkPrimary}}>
                          {st.valueDisplay}
                        </div>
                        <div className="flex items-center gap-1.5 text-xs min-w-0">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{backgroundColor: st.teamColor}}
                          />
                          <span
                            className="font-semibold truncate"
                            style={{color: THEME.inkPrimary}}>
                            {st.playerName}
                          </span>
                          <span
                            className="text-[10px] font-mono shrink-0"
                            style={{color: THEME.inkMuted}}>
                            {st.teamAbbr}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Optional: Records Broken That Year */}
                {entry.notableRecordsBroken.length > 0 && (
                  <div
                    className="rounded-lg border px-3 py-2.5 space-y-1"
                    style={{
                      backgroundColor: THEME.emeraldSoft,
                      borderColor: THEME.emeraldBorder,
                    }}>
                    <div
                      className="text-[10px] font-mono font-bold uppercase tracking-wider flex items-center gap-1.5"
                      style={{color: THEME.emerald}}>
                      <Sparkles size={12} />
                      League Records Set in {entry.year}
                    </div>
                    <ul
                      className="space-y-0.5 text-xs"
                      style={{color: THEME.inkPrimary}}>
                      {entry.notableRecordsBroken.map((note, nIdx) => (
                        <li key={nIdx} className="font-medium">
                          • {normalizeDiamondClassicText(note)}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}

// ============================================================================
// SUB-TAB 2: LEAGUE RECORDS (SINGLE-SEASON & ALL-TIME CAREER)
// ============================================================================

function LeagueRecordsSubTab({season}: {season: SeasonState}) {
  const [scope, setScope] = useState<'SINGLE_SEASON' | 'CAREER'>(
    'SINGLE_SEASON',
  );
  const [groupFilter, setGroupFilter] = useState<
    'ALL' | 'BATTING' | 'PITCHING' | LeagueRecordCategory
  >('ALL');

  const visibleCategories = useMemo(() => {
    if (groupFilter === 'ALL') return RECORD_CATEGORY_LIST;
    if (groupFilter === 'BATTING') {
      return RECORD_CATEGORY_LIST.filter((c) => c.group === 'BATTING');
    }
    if (groupFilter === 'PITCHING') {
      return RECORD_CATEGORY_LIST.filter((c) => c.group === 'PITCHING');
    }
    return RECORD_CATEGORY_LIST.filter((c) => c.key === groupFilter);
  }, [groupFilter]);

  const book = season.leagueRecords;
  if (!book) return null;

  const activeMap =
    scope === 'SINGLE_SEASON' ? book.singleSeason : book.career;

  return (
    <div className="space-y-4">
      {/* Scope Toggle (Single-Season vs All-Time Career) + Group Filter */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div
          className="inline-flex rounded-lg border p-1 gap-1 shadow-sm"
          style={{
            backgroundColor: THEME.cardBg,
            borderColor: THEME.borderHairline,
          }}>
          {(
            [
              {id: 'SINGLE_SEASON', label: 'Single-Season Records'},
              {id: 'CAREER', label: 'All-Time Career Records'},
            ] as const
          ).map((opt) => {
            const active = scope === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                data-testid={`records-scope-${opt.id.toLowerCase()}`}
                onClick={() => setScope(opt.id)}
                className="px-3.5 py-2 min-h-[40px] rounded-md text-xs sm:text-sm font-bold transition-colors whitespace-nowrap"
                style={{
                  backgroundColor: active ? THEME.emerald : 'transparent',
                  color: active ? '#0A1118' : THEME.inkSecondary,
                }}>
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              {id: 'ALL', label: 'All 8 Categories'},
              {id: 'BATTING', label: 'Batting (4)'},
              {id: 'PITCHING', label: 'Pitching (4)'},
            ] as const
          ).map((f) => {
            const active = groupFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setGroupFilter(f.id)}
                className="px-2.5 py-1.5 min-h-[38px] rounded-md text-xs font-bold border transition-colors"
                style={{
                  backgroundColor: active ? '#EDF4FC' : THEME.surfaceRecessed,
                  color: active ? '#0A1118' : THEME.inkSecondary,
                  borderColor: active ? '#EDF4FC' : THEME.borderHairline,
                }}>
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* #1 Record Holders Headline Grid (All 8 Categories at a Glance) */}
      <section className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3
            className="text-sm font-bold uppercase tracking-wider"
            style={{color: THEME.inkSecondary}}>
            #1 {scope === 'SINGLE_SEASON' ? 'Single-Season' : 'All-Time Career'}{' '}
            Record Holders
          </h3>
          <span
            className="text-[11px] font-mono"
            style={{color: THEME.inkMuted}}>
            Updated dynamically during daily simulation · Tap any card to focus
            Top 10
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {RECORD_CATEGORY_LIST.map((meta) => {
            const top: LeagueRecordEntry | undefined = activeMap[meta.key]?.[0];
            const focused = groupFilter === meta.key;
            const isFresh = Boolean(top?.isNewRecord);
            return (
              <button
                key={meta.key}
                type="button"
                onClick={() =>
                  setGroupFilter((prev) =>
                    prev === meta.key ? 'ALL' : meta.key,
                  )
                }
                className="text-left rounded-xl border p-3 shadow-sm transition-all hover:bg-[#182534] flex flex-col justify-between gap-1.5"
                style={{
                  backgroundColor: THEME.cardBg,
                  borderColor: focused
                    ? '#EDF4FC'
                    : isFresh
                      ? THEME.emerald
                      : THEME.borderHairline,
                  boxShadow: isFresh
                    ? `inset 0 3px 0 ${THEME.emerald}`
                    : undefined,
                }}>
                <div className="flex items-center justify-between gap-1">
                  <span
                    className="text-[10px] font-mono font-bold uppercase tracking-wider"
                    style={{
                      color:
                        meta.group === 'BATTING'
                          ? THEME.emerald
                          : THEME.infoText,
                    }}>
                    {meta.label}
                  </span>
                  {isFresh ? (
                    <span
                      className="px-1.5 py-0.5 rounded border text-[9px] font-mono font-bold whitespace-nowrap"
                      style={{
                        backgroundColor: THEME.emeraldSoft,
                        borderColor: THEME.emeraldBorder,
                        color: THEME.emerald,
                      }}>
                      NEW · {top?.yearNumber}
                    </span>
                  ) : (
                    <span
                      className="text-[10px] font-mono"
                      style={{color: THEME.inkMuted}}>
                      #1
                    </span>
                  )}
                </div>

                <div className="flex items-baseline justify-between gap-2">
                  <span
                    className="text-2xl font-mono font-bold tabular-nums tracking-tight"
                    style={{color: top ? THEME.inkPrimary : THEME.inkMuted}}>
                    {top?.displayValue ?? '—'}
                  </span>
                  <span
                    className="text-[10px] font-mono"
                    style={{color: THEME.inkMuted}}>
                    {top?.yearLabel ?? ''}
                  </span>
                </div>

                {top ? (
                  <div className="flex items-center gap-1.5 text-xs min-w-0">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{backgroundColor: top.teamColor}}
                    />
                    <span
                      className="font-bold truncate"
                      style={{color: THEME.inkPrimary}}>
                      {top.playerName}
                    </span>
                    <span
                      className="text-[10px] font-mono shrink-0"
                      style={{color: THEME.inkSecondary}}>
                      {top.teamAbbr}
                    </span>
                  </div>
                ) : (
                  <div
                    className="text-[11px] font-mono italic"
                    style={{color: THEME.inkMuted}}>
                    No record set yet
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Full Top-10 Ranked Tables */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        {visibleCategories.map((meta) => {
          const rows = activeMap[meta.key] ?? [];
          const qualNote = getRecordQualifierLabel(season, scope, meta.key);
          return (
            <div
              key={meta.key}
              className="rounded-xl border overflow-hidden shadow-sm"
              style={{
                backgroundColor: THEME.cardBg,
                borderColor: THEME.borderHairline,
              }}>
              <div
                className="px-3.5 py-2.5 border-b flex items-center justify-between gap-2"
                style={{
                  backgroundColor: THEME.headerBg,
                  borderColor: THEME.borderHairline,
                }}>
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold shrink-0"
                    style={{
                      backgroundColor:
                        meta.group === 'BATTING'
                          ? THEME.emerald
                          : THEME.infoText,
                      color: '#0A1118',
                    }}>
                    {meta.shortLabel}
                  </span>
                  <h4
                    className="text-sm font-bold truncate"
                    style={{color: THEME.inkPrimary}}>
                    Top 10{' '}
                    {scope === 'SINGLE_SEASON' ? 'Single-Season' : 'All-Time'}{' '}
                    {meta.label}
                  </h4>
                </div>
                <span
                  className="text-[10px] font-mono shrink-0"
                  style={{color: THEME.inkMuted}}>
                  {qualNote}
                </span>
              </div>

              <div className="w-full max-w-full overflow-x-auto overscroll-x-contain rounded-lg touch-auto">
                <table className="w-full text-xs tabular-nums whitespace-nowrap">
                  <thead>
                    <tr
                      className="border-b"
                      style={{
                        backgroundColor: THEME.headerBg,
                        borderColor: THEME.borderHairline,
                        color: THEME.inkMuted,
                      }}>
                      <th className="py-1.5 px-2 text-center font-semibold w-9">
                        RK
                      </th>
                      <th
                        className="sticky left-0 z-10 py-1.5 px-2 text-left font-semibold"
                        style={{backgroundColor: THEME.headerBg}}>
                        PLAYER
                      </th>
                      <th className="py-1.5 px-2 text-center font-semibold">
                        CLUB
                      </th>
                      <th className="py-1.5 px-2 text-right font-semibold">
                        {scope === 'SINGLE_SEASON' ? 'YEAR' : 'SPAN'}
                      </th>
                      <th className="py-1.5 px-3 text-right font-semibold">
                        {meta.shortLabel}
                      </th>
                    </tr>
                  </thead>
                  <tbody style={{fontFamily: THEME.fontMono}}>
                    {rows.length === 0 ? (
                      <tr data-testid={`records-empty-${meta.key.toLowerCase()}`}>
                        <td
                          colSpan={5}
                          className="py-6 px-3 text-center text-xs"
                          style={{
                            fontFamily: THEME.fontSans,
                            color: THEME.inkMuted,
                          }}>
                          <div
                            className="font-semibold"
                            style={{color: THEME.inkSecondary}}>
                            No record set yet
                          </div>
                          <div className="text-[11px] mt-0.5">
                            {meta.key === 'AVG' || meta.key === 'ERA'
                              ? `Populates once players reach qualifying ${meta.key === 'AVG' ? 'at-bats' : 'innings pitched'} (${qualNote}).`
                              : 'Simulate games to establish the inaugural Top 10 leaderboard.'}
                          </div>
                        </td>
                      </tr>
                    ) : (
                      rows.map((entry, idx) => {
                        const isFirst = idx === 0;
                        const isUserClub = entry.teamId === season.userTeamId;
                        return (
                          <tr
                            key={`${entry.id}_${idx}`}
                            className="border-b last:border-b-0 hover:bg-[#182534] transition-colors"
                            style={{
                              borderColor: THEME.borderHairline,
                              backgroundColor: isFirst
                                ? entry.isNewRecord
                                  ? THEME.emeraldSoft
                                  : THEME.goldSoft
                                : isUserClub
                                  ? 'rgba(56, 189, 248, 0.06)'
                                  : THEME.cardBg,
                            }}>
                            <td className="py-2 px-2.5 text-center font-bold">
                              <span
                                style={{
                                  color: isFirst
                                    ? entry.isNewRecord
                                      ? THEME.emerald
                                      : THEME.gold
                                    : THEME.inkMuted,
                                }}>
                                {idx + 1}
                              </span>
                            </td>
                            <td
                              className="sticky left-0 z-10 py-1.5 px-2 whitespace-nowrap"
                              style={{
                                fontFamily: THEME.fontSans,
                                color: THEME.inkPrimary,
                                backgroundColor: isFirst
                                  ? entry.isNewRecord
                                    ? '#112922'
                                    : '#242014'
                                  : isUserClub
                                    ? '#13212D'
                                    : THEME.cardBg,
                              }}>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={
                                    isFirst ? 'font-bold' : 'font-semibold'
                                  }>
                                  {entry.playerName}
                                </span>
                                <span
                                  className="text-[10px] font-mono"
                                  style={{color: THEME.inkMuted}}>
                                  {entry.position}
                                </span>
                                {entry.isNewRecord && isFirst && (
                                  <span
                                    className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold"
                                    style={{
                                      backgroundColor: THEME.emerald,
                                      color: '#0A1118',
                                    }}>
                                    NEW RECORD · {entry.yearNumber}
                                  </span>
                                )}
                                {entry.isActivePlayer && !entry.isNewRecord && (
                                  <span
                                    className="px-1 py-0.5 rounded border text-[9px] font-mono font-bold"
                                    style={{
                                      backgroundColor: THEME.goldSoft,
                                      borderColor: THEME.goldBorder,
                                      color: THEME.gold,
                                    }}>
                                    ACTIVE
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2 px-2 text-center whitespace-nowrap">
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-bold"
                                style={{
                                  backgroundColor: THEME.surfaceRecessed,
                                  borderColor: THEME.borderHairline,
                                  color: THEME.inkPrimary,
                                }}>
                                <span
                                  className="w-1.5 h-1.5 rounded-full"
                                  style={{backgroundColor: entry.teamColor}}
                                />
                                {entry.teamAbbr}
                              </span>
                            </td>
                            <td
                              className="py-2 px-2 text-right whitespace-nowrap text-[11px]"
                              style={{color: THEME.inkSecondary}}>
                              {entry.yearLabel}
                            </td>
                            <td
                              className="py-2 px-3 text-right font-bold whitespace-nowrap"
                              style={{
                                color: isFirst
                                  ? entry.isNewRecord
                                    ? THEME.emerald
                                    : THEME.gold
                                  : THEME.inkPrimary,
                              }}>
                              {entry.displayValue}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}

// ============================================================================
// SUB-TAB 3: HALL OF FAME GALLERY (BRONZE PLAQUES + RETIREMENT LOG)
// ============================================================================

function HallOfFameSubTab({
  season,
  inductees,
  onSelectInductee,
}: {
  season: SeasonState;
  inductees: HallOfFameInductee[];
  onSelectInductee: (ind: HallOfFameInductee) => void;
}) {
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'HITTERS' | 'PITCHERS'>(
    'ALL',
  );
  const [sortBy, setSortBy] = useState<'YEAR' | 'VOTE'>('YEAR');

  const filtered = useMemo(() => {
    const list = inductees.filter((ind) => {
      const pitch = isPitcherRole(ind.role);
      if (roleFilter === 'HITTERS') return !pitch;
      if (roleFilter === 'PITCHERS') return pitch;
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'VOTE') {
        return b.votePct - a.votePct || b.inductionYear - a.inductionYear;
      }
      return b.inductionYear - a.inductionYear || b.votePct - a.votePct;
    });
  }, [inductees, roleFilter, sortBy]);

  const hitterCount = inductees.filter((i) => !isPitcherRole(i.role)).length;
  const pitcherCount = inductees.length - hitterCount;
  const recentRetirees = (season.retiredPlayers ?? []).slice(0, 12);

  return (
    <div className="space-y-4">
      {/* Museum Header & Criteria Strip */}
      <div
        className="rounded-xl border p-4 shadow-sm space-y-3"
        style={{
          backgroundColor: BRONZE.deepBg,
          borderColor: BRONZE.border,
        }}>
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="space-y-1">
            <div
              className="text-[11px] font-mono font-bold uppercase tracking-widest flex items-center gap-1.5"
              style={{color: BRONZE.ink}}>
              <Star size={13} fill={BRONZE.accent} color={BRONZE.accent} />
              Diamond Ledger Hall of Fame Gallery
            </div>
            <h3
              className="text-xl sm:text-2xl font-bold uppercase tracking-wide"
              style={{fontFamily: THEME.fontDisplay, color: THEME.inkPrimary}}>
              Immortals of the Diamond ({inductees.length}{' '}
              {inductees.length === 1 ? 'Inductee' : 'Inductees'})
            </h3>
            <p
              className="text-xs leading-relaxed"
              style={{color: THEME.inkSecondary}}>
              Every offseason, retiring veterans across all 30 clubs are
              automatically evaluated on lifetime career totals (Hits, HR, RBI,
              AVG / Wins, K, ERA, Saves) plus MVPs, Cy Youngs, All-Stars, Stat
              Titles &amp; Championships.
              {inductees.length > 0
                ? ' Tap any bronze plaque to inspect the full career citation.'
                : ' Bronze plaques appear automatically once legends retire and earn enshrinement.'}
            </p>
          </div>

          {/* Filter & Sort Controls */}
          {inductees.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div
                className="flex items-center gap-1 p-1 rounded-lg border"
                style={{
                  backgroundColor: THEME.cardBg,
                  borderColor: BRONZE.border,
                }}>
                {(
                  [
                    {id: 'ALL', label: `All (${inductees.length})`},
                    {id: 'HITTERS', label: `Hitters (${hitterCount})`},
                    {id: 'PITCHERS', label: `Pitchers (${pitcherCount})`},
                  ] as const
                ).map((f) => {
                  const active = roleFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setRoleFilter(f.id)}
                      className="px-2.5 py-1.5 min-h-[38px] rounded-md text-xs font-bold transition-colors whitespace-nowrap"
                      style={{
                        backgroundColor: active ? BRONZE.accent : 'transparent',
                        color: active ? '#0A1118' : THEME.inkSecondary,
                      }}>
                      {f.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() =>
                  setSortBy((prev) => (prev === 'YEAR' ? 'VOTE' : 'YEAR'))
                }
                className="px-3 py-2 min-h-[40px] rounded-lg border text-xs font-mono font-bold hover:bg-[#182534] whitespace-nowrap transition-colors"
                style={{
                  backgroundColor: THEME.cardBg,
                  borderColor: BRONZE.border,
                  color: BRONZE.ink,
                }}>
                Sort: {sortBy === 'YEAR' ? 'Induction Year ▾' : 'Vote % ▾'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Empty State or Bronze Plaque Grid */}
      {inductees.length === 0 ? (
        <div
          data-testid="hof-empty-state"
          className="rounded-xl border p-6 text-center space-y-3.5 shadow-sm"
          style={{
            backgroundColor: THEME.cardBg,
            borderColor: BRONZE.border,
          }}>
          <div
            className="w-14 h-14 mx-auto rounded-full border flex items-center justify-center"
            style={{
              backgroundColor: BRONZE.softBg,
              borderColor: BRONZE.border,
            }}>
            <Star size={26} color={BRONZE.accent} />
          </div>
          <div className="max-w-xl mx-auto space-y-1.5">
            <h4
              className="text-xl sm:text-2xl font-bold uppercase tracking-wide"
              style={{fontFamily: THEME.fontDisplay, color: THEME.inkPrimary}}>
              No Players Inducted Yet
            </h4>
            <p
              className="text-xs sm:text-sm leading-relaxed"
              style={{color: THEME.inkSecondary}}>
              The Hall of Fame starts completely blank in {season.year}. At the
              end of every season, retiring veterans across all 30 franchises
              are automatically evaluated on their career statistics, MVPs, Cy
              Youngs, All-Star selections, statistical titles, and Diamond
              Classic championships to earn bronze enshrinement here.
            </p>
          </div>
          <div
            className="inline-flex flex-wrap items-center justify-center gap-2 px-3.5 py-2 rounded-lg border text-xs font-mono"
            style={{
              backgroundColor: BRONZE.softBg,
              borderColor: BRONZE.border,
              color: BRONZE.ink,
            }}>
            <span>Season {season.year}</span>
            <span>·</span>
            <span>Automatic Offseason Evaluation · 75%+ Ballot Enshrinement</span>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div
          className="rounded-xl border p-6 text-center text-xs sm:text-sm"
          style={{
            backgroundColor: THEME.cardBg,
            borderColor: BRONZE.border,
            color: THEME.inkSecondary,
          }}>
          No {roleFilter === 'HITTERS' ? 'hitters' : 'pitchers'} have been
          inducted into the Hall of Fame yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
          {filtered.map((ind) => {
            const pitch = isPitcherRole(ind.role);
            const c = ind.careerStats;
            const a = ind.awards;
            const isCloser = ind.role === 'CL' || c.SV >= 150;

            const statCells = !pitch
              ? [
                  {label: 'H', val: c.H.toLocaleString('en-US')},
                  {label: 'HR', val: String(c.HR)},
                  {label: 'RBI', val: c.RBI.toLocaleString('en-US')},
                  {label: 'AVG', val: formatCareerAvg(c.H, c.AB)},
                ]
              : isCloser
                ? [
                    {label: 'SV', val: String(c.SV)},
                    {label: 'ERA', val: formatCareerEra(c.ER, c.outsPitched)},
                    {label: 'K', val: c.pitcherSO.toLocaleString('en-US')},
                    {label: 'W-L', val: `${c.W}-${c.L}`},
                  ]
                : [
                    {label: 'W-L', val: `${c.W}-${c.L}`},
                    {label: 'ERA', val: formatCareerEra(c.ER, c.outsPitched)},
                    {label: 'K', val: c.pitcherSO.toLocaleString('en-US')},
                    {label: 'IP', val: formatCareerIp(c.outsPitched)},
                  ];

            const awardPills: string[] = [];
            if (a.mvps > 0) awardPills.push(`${a.mvps}x MVP`);
            if (a.cyYoungs > 0) awardPills.push(`${a.cyYoungs}x Cy Young`);
            if (a.championships > 0)
              awardPills.push(`${a.championships}x Diamond Classic`);
            if (a.allStars > 0) awardPills.push(`${a.allStars}x AS`);
            if (a.titles > 0) awardPills.push(`${a.titles}x Title`);

            return (
              <button
                key={ind.playerId}
                type="button"
                data-testid={`hof-plaque-${ind.playerId}`}
                onClick={() => onSelectInductee(ind)}
                className="text-left rounded-xl border overflow-hidden shadow-sm transition-all hover:shadow-md hover:-translate-y-[1px] flex flex-col justify-between"
                style={{
                  backgroundColor: THEME.cardBg,
                  borderColor: BRONZE.border,
                  boxShadow: `inset 0 4px 0 ${BRONZE.accent}`,
                }}>
                <div className="p-4 space-y-3">
                  {/* Top Meta Row: Class Year & Vote Share */}
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono font-bold uppercase tracking-wider">
                    <span
                      className="px-2 py-0.5 rounded border"
                      style={{
                        backgroundColor: BRONZE.softBg,
                        borderColor: BRONZE.border,
                        color: BRONZE.ink,
                      }}>
                      Class of {ind.inductionYear}
                    </span>
                    <span style={{color: THEME.emerald}}>
                      {ind.votePct.toFixed(1)}% Ballot
                    </span>
                  </div>

                  {/* Portrait + Identity + Primary Team */}
                  <div className="flex items-center gap-3.5">
                    <PlayerPortrait
                      id={ind.playerId}
                      name={ind.name}
                      ethnicity={ind.ethnicity}
                      age={ind.retirementAge}
                      position={ind.position}
                      jerseyNumber={ind.jerseyNumber}
                      portraitSeed={ind.portraitSeed}
                      primaryColor={ind.primaryColor}
                      secondaryColor={ind.secondaryColor}
                      teamMonogram={ind.primaryTeamAbbr.slice(0, 2)}
                      size="lg"
                      showJerseyBadge
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <h4
                        className="text-lg font-bold leading-tight truncate uppercase tracking-wide"
                        style={{
                          fontFamily: THEME.fontDisplay,
                          color: THEME.inkPrimary,
                        }}>
                        {ind.name}
                      </h4>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span
                          className="px-1.5 py-0.5 rounded font-mono text-[10px] font-bold"
                          style={{
                            backgroundColor: ind.primaryColor,
                            color: getContrastText(ind.primaryColor),
                          }}>
                          {ind.primaryTeamAbbr}
                        </span>
                        <span
                          className="font-semibold truncate"
                          style={{color: THEME.inkSecondary}}>
                          {ind.primaryTeamName}
                        </span>
                      </div>
                      <div
                        className="text-[11px] font-mono tabular-nums"
                        style={{color: THEME.inkMuted}}>
                        {ind.position} · {ind.careerSpan} ({ind.seasonsPlayed}{' '}
                        yrs)
                      </div>
                    </div>
                  </div>

                  {/* Headline Career Stats Grid */}
                  <div className="grid grid-cols-4 gap-1.5 text-center font-mono tabular-nums">
                    {statCells.map((cell) => (
                      <div
                        key={cell.label}
                        className="rounded-lg border py-1.5 px-1"
                        style={{
                          backgroundColor: THEME.surfaceRecessed,
                          borderColor: BRONZE.border,
                        }}>
                        <div
                          className="text-[9px] font-bold"
                          style={{color: BRONZE.ink}}>
                          {cell.label}
                        </div>
                        <div
                          className="text-xs sm:text-sm font-bold mt-0.5"
                          style={{color: THEME.inkPrimary}}>
                          {cell.val}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Awards Pills */}
                  {awardPills.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {awardPills.map((pill) => (
                        <span
                          key={pill}
                          className="px-2 py-0.5 rounded border text-[10px] font-mono font-bold"
                          style={{
                            backgroundColor: THEME.goldSoft,
                            borderColor: THEME.goldBorder,
                            color: THEME.gold,
                          }}>
                          {pill}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div
                  className="px-4 py-2 border-t flex items-center justify-between text-[11px] font-semibold"
                  style={{
                    backgroundColor: BRONZE.deepBg,
                    borderColor: BRONZE.border,
                    color: BRONZE.ink,
                  }}>
                  <span>View Bronze Plaque &amp; Career Line</span>
                  <span className="font-mono">→</span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Recent League Retirements Log (Populated After Season Rollovers) */}
      {recentRetirees.length > 0 && (
        <section
          className="rounded-xl border overflow-hidden shadow-sm"
          style={{
            backgroundColor: THEME.cardBg,
            borderColor: THEME.borderHairline,
          }}>
          <div
            className="px-4 py-2.5 border-b flex items-center justify-between gap-2"
            style={{
              backgroundColor: THEME.headerBg,
              borderColor: THEME.borderHairline,
            }}>
            <h4
              className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5"
              style={{color: THEME.inkPrimary}}>
              <Clock size={13} color={THEME.inkSecondary} />
              Recent League Retirements
            </h4>
            <span
              className="text-[10px] font-mono"
              style={{color: THEME.inkMuted}}>
              Latest {recentRetirees.length} retirees
            </span>
          </div>
          <div className="divide-y divide-[#223142]">
            {recentRetirees.map((ret) => (
              <div
                key={`${ret.playerId}_${ret.retiredYear}`}
                className="px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{backgroundColor: ret.primaryColor}}
                  />
                  <span
                    className="font-bold"
                    style={{color: THEME.inkPrimary}}>
                    {ret.name}
                  </span>
                  <span
                    className="font-mono text-[11px]"
                    style={{color: THEME.inkMuted}}>
                    {ret.position} · {ret.primaryTeamAbbr} · Age{' '}
                    {ret.retirementAge} ({ret.retiredYear})
                  </span>
                  {ret.inductedHof && (
                    <span
                      className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold border"
                      style={{
                        backgroundColor: BRONZE.softBg,
                        borderColor: BRONZE.border,
                        color: BRONZE.ink,
                      }}>
                      ★ HALL OF FAME
                    </span>
                  )}
                </div>
                <span
                  className="font-mono text-[11px] tabular-nums"
                  style={{color: THEME.inkSecondary}}>
                  {ret.headlineStats}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

// ============================================================================
// HALL OF FAME INDUCTEE MUSEUM MODAL
// ============================================================================

export function HallOfFameInducteeModal({
  inductee,
  onClose,
}: {
  inductee: HallOfFameInductee;
  onClose: () => void;
}) {
  const pitch = isPitcherRole(inductee.role);
  const c = inductee.careerStats;
  const a = inductee.awards;
  const hofBatStats = !pitch
    ? computeHitterStats(careerStatsToBattingStats(c), {
        defenseRating: 65,
        position: inductee.position,
        isCareer: true,
      })
    : null;
  const hofPitStats = pitch
    ? computePitcherStats(careerStatsToPitchingStats(c), {
        role: inductee.role,
        isCareer: true,
      })
    : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Hall of Fame Plaque: ${inductee.name}`}
      data-playground-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-[2px]"
      onClick={onClose}>
      <div
        className="w-[calc(100vw-1rem)] max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden rounded-xl border shadow-2xl"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: BRONZE.border,
          color: THEME.inkPrimary,
        }}
        onClick={(e) => e.stopPropagation()}>
        {/* Non-Scrolling Bronze Museum Header */}
        <div
          className="px-3.5 sm:px-4 py-2.5 border-b flex items-center justify-between gap-2 shrink-0"
          style={{
            backgroundColor: BRONZE.deepBg,
            borderColor: BRONZE.border,
          }}>
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className="w-9 h-9 rounded-lg border flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: BRONZE.softBg,
                  borderColor: BRONZE.border,
                }}>
                <Star size={18} color={BRONZE.accent} fill={BRONZE.accent} />
              </div>
              <div className="min-w-0">
                <div
                  className="text-[10px] font-mono font-bold uppercase tracking-widest"
                  style={{color: BRONZE.ink}}>
                  Hall of Fame · Class of {inductee.inductionYear} ·{' '}
                  {inductee.votePct.toFixed(1)}% Ballot
                </div>
                <h2
                  className="text-xl sm:text-2xl font-bold leading-tight truncate uppercase tracking-wide"
                  style={{
                    fontFamily: THEME.fontDisplay,
                    color: THEME.inkPrimary,
                  }}>
                  {inductee.name}
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Hall of Fame Plaque"
              className="min-w-[44px] min-h-[44px] rounded-lg border flex items-center justify-center hover:bg-[#1E2E40] shrink-0 transition-colors"
              style={{
                backgroundColor: THEME.cardBg,
                borderColor: BRONZE.border,
                color: THEME.inkPrimary,
              }}>
              <X size={20} />
            </button>
          </div>

        {/* Scrollable Middle Body */}
        <div className="flex-1 min-h-0 overflow-y-auto touch-auto p-3.5 sm:p-4 space-y-3.5">
            {/* Hero Plaque Block */}
            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4">
              <PlayerPortrait
                id={inductee.playerId}
                name={inductee.name}
                ethnicity={inductee.ethnicity}
                age={inductee.retirementAge}
                position={inductee.position}
                jerseyNumber={inductee.jerseyNumber}
                portraitSeed={inductee.portraitSeed}
                primaryColor={inductee.primaryColor}
                secondaryColor={inductee.secondaryColor}
                teamMonogram={inductee.primaryTeamAbbr.slice(0, 2)}
                size="xl"
                showJerseyBadge
                eager
              />

              <div className="flex-1 w-full space-y-2.5">
                <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono">
                  <span
                    className="px-2 py-0.5 rounded font-bold"
                    style={{
                      backgroundColor: inductee.primaryColor,
                      color: getContrastText(inductee.primaryColor),
                    }}>
                    Primary Club: {inductee.primaryTeamName} (
                    {inductee.primaryTeamAbbr})
                  </span>
                  <span
                    className="px-2 py-0.5 rounded border font-bold"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderHairline,
                      color: THEME.inkPrimary,
                    }}>
                    {inductee.position}
                  </span>
                  <span
                    className="px-2 py-0.5 rounded border"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderHairline,
                      color: THEME.inkSecondary,
                    }}>
                    {inductee.careerSpan} ({inductee.seasonsPlayed} Seasons)
                  </span>
                  <span
                    className="px-2 py-0.5 rounded border"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderHairline,
                      color: THEME.inkSecondary,
                    }}>
                    Retired Age {inductee.retirementAge}
                  </span>
                </div>

                {/* Bronze Plaque Citation */}
                <div
                  className="rounded-lg border p-3 text-xs sm:text-sm leading-relaxed italic"
                  style={{
                    backgroundColor: BRONZE.deepBg,
                    borderColor: BRONZE.border,
                    color: THEME.inkPrimary,
                  }}>
                  &ldquo;{normalizeDiamondClassicText(inductee.plaqueSummary)}
                  &rdquo;
                </div>

                {/* Awards Breakdown */}
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5 text-center font-mono tabular-nums">
                  {[
                    {label: 'MVPs', val: a.mvps},
                    {label: 'Cy Young', val: a.cyYoungs},
                    {label: 'All-Star', val: a.allStars},
                    {label: 'Titles', val: a.titles},
                    {label: 'Diamond Classic', val: a.championships},
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-lg border py-1.5 px-1"
                      style={{
                        backgroundColor:
                          item.val > 0
                            ? THEME.goldSoft
                            : THEME.surfaceRecessed,
                        borderColor:
                          item.val > 0
                            ? THEME.goldBorder
                            : THEME.borderHairline,
                      }}>
                      <div
                        className="text-[9px] font-bold uppercase leading-tight"
                        style={{color: THEME.inkMuted}}>
                        {item.label}
                      </div>
                      <div
                        className="text-sm font-bold"
                        style={{
                          color: item.val > 0 ? THEME.gold : THEME.inkMuted,
                        }}>
                        {item.val}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Complete Lifetime Career Statistics Table */}
            <div
              className="rounded-lg border overflow-hidden"
              style={{borderColor: THEME.borderHairline}}>
              <div
                className="px-3 py-2 border-b flex items-center justify-between text-xs font-bold uppercase tracking-wider"
                style={{
                  backgroundColor: THEME.headerBg,
                  borderColor: THEME.borderHairline,
                  color: THEME.inkPrimary,
                }}>
                <span className="flex items-center gap-1.5">
                  <Shield size={13} color={BRONZE.accent} />
                  Lifetime Pro League Statistics
                </span>
                <span
                  className="font-mono text-[10px]"
                  style={{color: THEME.inkMuted}}>
                  HOF Score: {inductee.hofScore}
                </span>
              </div>
              <div className="w-full max-w-full overflow-x-auto overscroll-x-contain touch-auto p-2">
                {!pitch && hofBatStats ? (
                  <table
                    className="w-full text-xs tabular-nums text-right whitespace-nowrap"
                    style={{fontFamily: THEME.fontMono}}>
                    <thead>
                      <tr style={{color: THEME.inkMuted}}>
                        <th className="px-1.5 py-1">G</th>
                        <th className="px-1.5 py-1">AB</th>
                        <th className="px-1.5 py-1">AVG</th>
                        <th className="px-1.5 py-1">OBP</th>
                        <th className="px-1.5 py-1">SLG</th>
                        <th className="px-1.5 py-1">OPS</th>
                        <th className="px-1.5 py-1">wOBA</th>
                        <th className="px-1.5 py-1">H</th>
                        <th className="px-1.5 py-1">1B</th>
                        <th className="px-1.5 py-1">2B</th>
                        <th className="px-1.5 py-1">3B</th>
                        <th className="px-1.5 py-1">HR</th>
                        <th className="px-1.5 py-1">R</th>
                        <th className="px-1.5 py-1">RBI</th>
                        <th className="px-1.5 py-1">BB</th>
                        <th className="px-1.5 py-1">SF</th>
                        <th className="px-1.5 py-1">SB</th>
                        <th className="px-1.5 py-1">SBA</th>
                        <th className="px-1.5 py-1">SB%</th>
                        <th className="px-1.5 py-1">RC</th>
                        <th className="px-1.5 py-1">WAR</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr
                        className="font-bold"
                        style={{color: THEME.inkPrimary}}>
                        <td className="px-1.5 py-1.5">
                          {hofBatStats.g.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-1.5">
                          {hofBatStats.ab.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-1.5">
                          {formatRate(hofBatStats.avg)}
                        </td>
                        <td className="px-1.5 py-1.5">
                          {formatRate(hofBatStats.obp)}
                        </td>
                        <td className="px-1.5 py-1.5">
                          {formatRate(hofBatStats.slg)}
                        </td>
                        <td className="px-1.5 py-1.5">
                          {formatRate(hofBatStats.ops)}
                        </td>
                        <td className="px-1.5 py-1.5">
                          {formatRate(hofBatStats.woba)}
                        </td>
                        <td
                          className="px-1.5 py-1.5"
                          style={{color: THEME.emerald}}>
                          {hofBatStats.h.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-1.5">
                          {hofBatStats.singles.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-1.5">
                          {hofBatStats.doubles.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-1.5">
                          {hofBatStats.triples.toLocaleString('en-US')}
                        </td>
                        <td
                          className="px-1.5 py-1.5"
                          style={{color: THEME.emerald}}>
                          {hofBatStats.hr.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-1.5">
                          {hofBatStats.r.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-1.5">
                          {hofBatStats.rbi.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-1.5">
                          {hofBatStats.bb.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-1.5">
                          {hofBatStats.sf.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-1.5">
                          {hofBatStats.sb.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-1.5">
                          {hofBatStats.sba.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-1.5">
                          {formatSbPct(hofBatStats.sbPct)}
                        </td>
                        <td className="px-1.5 py-1.5">
                          {formatRC(hofBatStats.rc)}
                        </td>
                        <td
                          className="px-1.5 py-1.5"
                          style={{color: THEME.emerald}}>
                          {formatWAR(hofBatStats.war)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                ) : (
                  hofPitStats && (
                    <table
                      className="w-full text-xs tabular-nums text-right whitespace-nowrap"
                      style={{fontFamily: THEME.fontMono}}>
                      <thead>
                        <tr style={{color: THEME.inkMuted}}>
                          <th className="px-1.5 py-1">G</th>
                          <th className="px-1.5 py-1">GS</th>
                          <th className="px-1.5 py-1">W</th>
                          <th className="px-1.5 py-1">L</th>
                          <th className="px-1.5 py-1">ERA</th>
                          <th className="px-1.5 py-1">FIP</th>
                          <th className="px-1.5 py-1">WHIP</th>
                          <th className="px-1.5 py-1">BAA</th>
                          <th className="px-1.5 py-1">IP</th>
                          <th className="px-1.5 py-1">H</th>
                          <th className="px-1.5 py-1">ER</th>
                          <th className="px-1.5 py-1">BB</th>
                          <th className="px-1.5 py-1">SO</th>
                          <th className="px-1.5 py-1">K/9</th>
                          <th className="px-1.5 py-1">BB/9</th>
                          <th className="px-1.5 py-1">SV</th>
                          <th className="px-1.5 py-1">BS</th>
                          <th className="px-1.5 py-1">QS</th>
                          <th className="px-1.5 py-1">WAR</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr
                          className="font-bold"
                          style={{color: THEME.inkPrimary}}>
                          <td className="px-1.5 py-1.5">
                            {hofPitStats.g.toLocaleString('en-US')}
                          </td>
                          <td className="px-1.5 py-1.5">
                            {hofPitStats.gs.toLocaleString('en-US')}
                          </td>
                          <td
                            className="px-1.5 py-1.5"
                            style={{color: THEME.emerald}}>
                            {hofPitStats.w.toLocaleString('en-US')}
                          </td>
                          <td className="px-1.5 py-1.5">
                            {hofPitStats.l.toLocaleString('en-US')}
                          </td>
                          <td className="px-1.5 py-1.5">
                            {formatERA(hofPitStats.era, hofPitStats.outs)}
                          </td>
                          <td className="px-1.5 py-1.5">
                            {formatFIP(hofPitStats.fip)}
                          </td>
                          <td className="px-1.5 py-1.5">
                            {formatRate2(hofPitStats.whip)}
                          </td>
                          <td className="px-1.5 py-1.5">
                            {formatBAA(hofPitStats.baa)}
                          </td>
                          <td className="px-1.5 py-1.5">
                            {formatIP(hofPitStats.outs)}
                          </td>
                          <td className="px-1.5 py-1.5">
                            {hofPitStats.h.toLocaleString('en-US')}
                          </td>
                          <td className="px-1.5 py-1.5">
                            {hofPitStats.er.toLocaleString('en-US')}
                          </td>
                          <td className="px-1.5 py-1.5">
                            {hofPitStats.bb.toLocaleString('en-US')}
                          </td>
                          <td
                            className="px-1.5 py-1.5"
                            style={{color: THEME.emerald}}>
                            {hofPitStats.so.toLocaleString('en-US')}
                          </td>
                          <td className="px-1.5 py-1.5">
                            {formatRate2(hofPitStats.k9)}
                          </td>
                          <td className="px-1.5 py-1.5">
                            {formatRate2(hofPitStats.bb9)}
                          </td>
                          <td
                            className="px-1.5 py-1.5"
                            style={{color: THEME.emerald}}>
                            {hofPitStats.sv.toLocaleString('en-US')}
                          </td>
                          <td className="px-1.5 py-1.5">
                            {hofPitStats.bs.toLocaleString('en-US')}
                          </td>
                          <td className="px-1.5 py-1.5">
                            {hofPitStats.qs.toLocaleString('en-US')}
                          </td>
                          <td
                            className="px-1.5 py-1.5"
                            style={{color: THEME.emerald}}>
                            {formatPitcherWAR(hofPitStats.war)}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  )
                )}
              </div>
            </div>

        </div>

        {/* Non-Scrolling Sticky Footer */}
        <div
          className="px-3.5 sm:px-4 py-2.5 border-t flex flex-wrap items-center justify-between gap-2 shrink-0"
          style={{
            backgroundColor: BRONZE.deepBg,
            borderColor: BRONZE.border,
          }}>
          <span
            className="text-[11px] flex items-center gap-1"
            style={{color: THEME.inkMuted}}>
            <Info size={13} />
            Diamond Ledger Hall of Fame
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 min-h-[40px] rounded-lg font-bold text-xs sm:text-sm hover:opacity-95 transition-opacity ml-auto"
            style={{
              backgroundColor: BRONZE.accent,
              color: '#0A1118',
            }}>
            Close Plaque
          </button>
        </div>
      </div>
    </div>
  );
}
