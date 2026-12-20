import {
  Activity,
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
  MVPAwardBallotResult,
  Player,
  SeasonState,
  VoterBallot,
} from '../baseballTypes';
import {getContrastText, resolveTeamPalette, THEME} from '../constants';
import {
  getPhilosophyCounts,
  getSeasonMVPBallotDisplay,
  VOTER_PHILOSOPHY_META,
} from '../mvpVoterEngine';
import {SquareClubBadge} from './ClubBadges';
import {PlayerPortrait} from './PlayerPortrait';

function findLivePlayerInSeason(
  season: SeasonState,
  playerId: string,
  teamId?: string,
): {player: Player; teamId?: string} | null {
  if (teamId && season.teams[teamId]) {
    const found = season.teams[teamId].roster.find((p) => p.id === playerId);
    if (found) return {player: found, teamId};
  }
  for (const t of Object.values(season.teams)) {
    const found = t.roster.find((p) => p.id === playerId);
    if (found) return {player: found, teamId: t.id};
    const foundMinor = (t.minorRoster ?? []).find((p) => p.id === playerId);
    if (foundMinor) return {player: foundMinor, teamId: t.id};
  }
  const fa = (season.freeAgents ?? []).find((p) => p.id === playerId);
  if (fa) return {player: fa, teamId: undefined};
  return null;
}

export function MvpPanelView({
  season,
  onOpenPlayerCard,
}: {
  season: SeasonState;
  onOpenPlayerCard: (player: Player, teamId?: string) => void;
}) {
  const [awardTab, setAwardTab] = useState<'HITTER' | 'PITCHER'>('HITTER');
  const [inspectYear, setInspectYear] = useState<number>(season.year);
  const [selectedVoterId, setSelectedVoterId] = useState<string | null>(null);
  const [turnoverExpanded, setTurnoverExpanded] = useState<boolean>(false);

  const panel = season.mvpVoterPanel;
  const userTeam = season.teams[season.userTeamId];
  const userPal = resolveTeamPalette(userTeam);

  const archivedYears = useMemo(() => {
    const map = panel?.finalBallotsByYear ?? {};
    const yrs = Object.keys(map)
      .map(Number)
      .filter((n) => Number.isFinite(n));
    if (!yrs.includes(season.year)) yrs.push(season.year);
    return yrs.sort((a, b) => b - a);
  }, [panel?.finalBallotsByYear, season.year]);

  const effectiveYear = archivedYears.includes(inspectYear)
    ? inspectYear
    : season.year;

  const ballotDisplay = useMemo(
    () => getSeasonMVPBallotDisplay(season, effectiveYear),
    [season, effectiveYear],
  );

  const activeAward: MVPAwardBallotResult =
    awardTab === 'HITTER'
      ? ballotDisplay.hitterMvp
      : ballotDisplay.pitcherMvp;
  const isFinal = activeAward.isFinal;

  // Derive composition from the actual ballots of the inspected year (so historical archives match that year's panel!)
  const compositionCounts = useMemo(() => {
    const votersForYear = activeAward.ballots.map((b) => ({
      id: b.voterId,
      name: b.voterName,
      age: b.voterAge,
      yearsOnPanel: b.yearsOnPanel,
      joinedYear: effectiveYear - (b.yearsOnPanel - 1),
      philosophy: b.philosophy,
    }));
    return getPhilosophyCounts(
      votersForYear.length > 0 ? votersForYear : (panel?.voters ?? []),
    );
  }, [activeAward.ballots, panel?.voters, effectiveYear]);

  const turnoverLog = panel?.turnoverLog ?? [];

  const winnerStanding = activeAward.standings[0] ?? null;
  const winnerLiveRef = useMemo(
    () =>
      winnerStanding
        ? findLivePlayerInSeason(
            season,
            winnerStanding.playerId,
            winnerStanding.teamId,
          )
        : null,
    [season, winnerStanding],
  );

  const selectedHitterBallot = useMemo(
    () =>
      selectedVoterId
        ? ballotDisplay.hitterMvp.ballots.find(
            (b) => b.voterId === selectedVoterId,
          ) ?? null
        : null,
    [selectedVoterId, ballotDisplay.hitterMvp.ballots],
  );
  const selectedPitcherBallot = useMemo(
    () =>
      selectedVoterId
        ? ballotDisplay.pitcherMvp.ballots.find(
            (b) => b.voterId === selectedVoterId,
          ) ?? null
        : null,
    [selectedVoterId, ballotDisplay.pitcherMvp.ballots],
  );

  const handleRowClick = (playerId: string, teamId?: string) => {
    const found = findLivePlayerInSeason(season, playerId, teamId);
    if (found) {
      onOpenPlayerCard(found.player, found.teamId);
    }
  };

  return (
    <div className="space-y-4" data-testid="mvp-voter-panel-view">
      {/* =====================================================================
          TOP HEADER CARD: MODE BADGE, YEAR SWITCHER & HITTER / PITCHER TOGGLE
          ===================================================================== */}
      <div
        className="rounded-xl border p-3.5 sm:p-4 shadow-sm flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: isFinal ? THEME.goldBorder : THEME.borderHairline,
        }}>
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="px-2 py-0.5 rounded border text-[10px] font-mono font-bold uppercase tracking-wider flex items-center gap-1"
              style={
                isFinal
                  ? {
                      backgroundColor: THEME.goldSoft,
                      borderColor: THEME.goldBorder,
                      color: THEME.gold,
                    }
                  : {
                      backgroundColor: THEME.emeraldSoft,
                      borderColor: THEME.emeraldBorder,
                      color: THEME.emerald,
                    }
              }>
              {isFinal ? (
                <>
                  <Trophy size={11} />
                  Official Final Vote
                </>
              ) : (
                <>
                  <Activity size={11} />
                  Mid-Season Straw Poll
                </>
              )}
            </span>
            <span
              className="px-2 py-0.5 rounded border text-[10px] font-mono font-bold uppercase tracking-wider"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: THEME.inkSecondary,
              }}>
              10-Member League Media Panel · 10-7-5-3-1
            </span>
            {archivedYears.length > 1 && (
              <select
                aria-label="Select MVP Vote Season Year"
                value={effectiveYear}
                onChange={(e) => setInspectYear(Number(e.target.value))}
                className="px-2 py-0.5 rounded border text-[11px] font-mono font-bold focus:outline-none"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderStrong,
                  color: THEME.inkPrimary,
                }}>
                {archivedYears.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}{' '}
                    {panel?.finalBallotsByYear[yr] ? '(Final)' : '(Live Poll)'}
                  </option>
                ))}
              </select>
            )}
          </div>

          <h2
            className="text-xl sm:text-2xl font-extrabold uppercase tracking-tight leading-tight"
            style={{
              fontFamily: THEME.fontDisplay,
              color: THEME.inkPrimary,
            }}>
            {effectiveYear} MVP Race &amp; Voter Panel
          </h2>
          <p className="text-xs leading-snug" style={{color: THEME.inkSecondary}}>
            {isFinal
              ? 'Official regular-season ballots are locked in. Tap any of the 10 writers below to inspect their 1st–5th ranked ballot and metric reasoning.'
              : 'Live post-All-Star projections across our persistent 10-writer League Media Panel. Scout each voter’s philosophy and tap any writer to preview their Top-5 ballot.'}
          </p>
        </div>

        {/* Hitter MVP / Pitcher MVP Segmented Toggle */}
        <div
          className="inline-flex rounded-xl border p-1 gap-1 shrink-0 self-start lg:self-center"
          role="tablist"
          aria-label="MVP Award Category"
          style={{
            backgroundColor: THEME.surfaceRecessed,
            borderColor: THEME.borderHairline,
          }}>
          {(
            [
              {id: 'HITTER', label: 'Hitter MVP'},
              {id: 'PITCHER', label: 'Pitcher MVP'},
            ] as const
          ).map((tab) => {
            const active = awardTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`mvp-award-toggle-${tab.id.toLowerCase()}`}
                onClick={() => setAwardTab(tab.id)}
                className="px-4 py-2 min-h-[42px] rounded-lg text-xs sm:text-sm font-extrabold transition-colors flex items-center gap-1.5 whitespace-nowrap"
                style={{
                  backgroundColor: active
                    ? isFinal
                      ? THEME.gold
                      : userPal.badgeBg
                    : 'transparent',
                  color: active
                    ? isFinal
                      ? '#0A1118'
                      : getContrastText(userPal.badgeBg)
                    : THEME.inkSecondary,
                }}>
                {tab.id === 'HITTER' ? (
                  <Sparkles size={14} />
                ) : (
                  <Shield size={14} />
                )}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* =====================================================================
          CELEBRATORY FINAL OFFICIAL MVP WINNER BANNER (END-OF-SEASON ONLY)
          ===================================================================== */}
      {isFinal && winnerStanding && (
        <section
          data-testid="mvp-official-winner-banner"
          className="rounded-2xl border p-4 sm:p-5 shadow-lg relative overflow-hidden"
          style={{
            background: `linear-gradient(135deg, rgba(245, 158, 11, 0.18) 0%, ${THEME.cardBg} 55%, ${THEME.surfaceRecessed} 100%)`,
            borderColor: THEME.goldBorder,
          }}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              {winnerLiveRef ? (
                <PlayerPortrait
                  id={winnerLiveRef.player.id}
                  name={winnerLiveRef.player.name}
                  ethnicity={winnerLiveRef.player.ethnicity}
                  age={winnerLiveRef.player.age}
                  position={winnerLiveRef.player.position}
                  jerseyNumber={winnerLiveRef.player.jerseyNumber}
                  portraitSeed={winnerLiveRef.player.portraitSeed}
                  primaryColor={
                    season.teams[winnerStanding.teamId]?.primaryColor ??
                    winnerStanding.teamColor
                  }
                  secondaryColor={
                    season.teams[winnerStanding.teamId]?.secondaryColor ??
                    THEME.gold
                  }
                  accentColor={
                    season.teams[winnerStanding.teamId]
                      ? resolveTeamPalette(season.teams[winnerStanding.teamId]).accentColor
                      : undefined
                  }
                  teamMonogram={
                    season.teams[winnerStanding.teamId]
                      ? resolveTeamPalette(season.teams[winnerStanding.teamId]).monogram
                      : winnerStanding.teamCode.slice(0, 2)
                  }
                  size="lg"
                  showJerseyBadge
                  eager
                />
              ) : (
                <div
                  className="w-14 h-14 rounded-xl border flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: THEME.goldSoft,
                    borderColor: THEME.goldBorder,
                  }}>
                  <Trophy size={28} color={THEME.gold} />
                </div>
              )}

              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className="text-[10px] font-mono font-bold uppercase tracking-widest flex items-center gap-1"
                    style={{color: THEME.gold}}>
                    <Trophy size={12} />
                    {effectiveYear} Official{' '}
                    {awardTab === 'HITTER' ? 'Hitter MVP' : 'Pitcher MVP'}
                  </span>
                  {activeAward.isUnanimous && (
                    <span
                      data-testid="mvp-unanimous-badge"
                      className="px-2 py-0.5 rounded-md font-mono text-[10px] font-extrabold uppercase tracking-wider"
                      style={{
                        backgroundColor: THEME.gold,
                        color: '#0A1118',
                      }}>
                      ★ UNANIMOUS MVP (100 PTS)
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleRowClick(
                        winnerStanding.playerId,
                        winnerStanding.teamId,
                      )
                    }
                    className="text-2xl sm:text-3xl font-extrabold uppercase tracking-tight leading-none text-left hover:underline"
                    style={{
                      fontFamily: THEME.fontDisplay,
                      color: THEME.inkPrimary,
                    }}>
                    {winnerStanding.playerName}
                  </button>
                  <span
                    className="px-2 py-0.5 rounded-md font-mono text-xs font-extrabold"
                    style={{
                      backgroundColor: winnerStanding.teamColor,
                      color: getContrastText(winnerStanding.teamColor),
                    }}>
                    {winnerStanding.teamCode} · {winnerStanding.position}
                  </span>
                </div>

                <div
                  className="text-xs sm:text-sm font-mono tabular-nums"
                  style={{color: THEME.inkSecondary}}>
                  {winnerStanding.statLine} · Team {winnerStanding.teamWins}-
                  {winnerStanding.teamLosses}
                </div>
              </div>
            </div>

            <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-1.5 shrink-0 border-t sm:border-t-0 pt-3 sm:pt-0 border-[#223142]">
              <div
                className="text-3xl sm:text-4xl font-extrabold font-mono tabular-nums leading-none"
                style={{color: THEME.gold}}>
                {activeAward.winnerPoints}
                <span
                  className="text-sm font-bold ml-1"
                  style={{color: THEME.inkSecondary}}>
                  / 100 PTS
                </span>
              </div>
              <div
                className="text-xs font-mono font-bold"
                style={{color: THEME.emerald}}>
                {activeAward.winnerFirstPlaceVotes} of 10 First-Place Votes
              </div>
            </div>
          </div>
        </section>
      )}

      {/* =====================================================================
          LIVE STRAW-POLL / FINAL POINT TOTALS LEADERBOARD TABLE
          ===================================================================== */}
      <section
        className="rounded-xl border overflow-hidden shadow-sm"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderHairline,
        }}>
        <div
          className="px-3.5 sm:px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <div className="flex items-center gap-2 min-w-0">
            <Trophy
              size={15}
              color={isFinal ? THEME.gold : THEME.emerald}
              className="shrink-0"
            />
            <h3
              className="text-sm sm:text-base font-extrabold uppercase tracking-wide truncate"
              style={{
                fontFamily: THEME.fontDisplay,
                color: THEME.inkPrimary,
              }}>
              {isFinal
                ? `${effectiveYear} Official ${awardTab === 'HITTER' ? 'Hitter MVP' : 'Pitcher MVP'} Vote Totals`
                : `Live ${awardTab === 'HITTER' ? 'Hitter MVP' : 'Pitcher MVP'} Straw-Poll Standings`}
            </h3>
          </div>
          <span
            className="text-[10px] sm:text-[11px] font-mono"
            style={{color: THEME.inkMuted}}>
            1st=10 · 2nd=7 · 3rd=5 · 4th=3 · 5th=1 · Tap row for Almanac
          </span>
        </div>

        <div className="w-full max-w-full overflow-x-auto overscroll-x-contain touch-auto">
          <table className="w-full text-xs tabular-nums whitespace-nowrap">
            <thead>
              <tr
                className="border-b"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderHairline,
                  color: THEME.inkMuted,
                }}>
                <th className="py-2 px-2 text-center font-semibold w-9">#</th>
                <th
                  className="sticky left-0 z-10 py-2 px-2.5 text-left font-semibold"
                  style={{backgroundColor: THEME.surfaceRecessed}}>
                  PLAYER
                </th>
                <th className="py-2 px-2 text-right font-semibold">WAR</th>
                {awardTab === 'HITTER' ? (
                  <>
                    <th className="py-2 px-2 text-right font-semibold">AVG</th>
                    <th className="py-2 px-2 text-right font-semibold">OPS</th>
                    <th className="py-2 px-2 text-right font-semibold">HR</th>
                    <th className="py-2 px-2 text-right font-semibold">RBI</th>
                    <th className="py-2 px-2 text-right font-semibold">R</th>
                    <th className="py-2 px-2 text-right font-semibold">H</th>
                    <th className="py-2 px-2 text-right font-semibold">G</th>
                  </>
                ) : (
                  <>
                    <th className="py-2 px-2 text-right font-semibold">ERA</th>
                    <th className="py-2 px-2 text-right font-semibold">WHIP</th>
                    <th className="py-2 px-2 text-right font-semibold">K</th>
                    <th className="py-2 px-2 text-right font-semibold">W-L</th>
                    <th className="py-2 px-2 text-right font-semibold">SV</th>
                    <th className="py-2 px-2 text-right font-semibold">IP</th>
                    <th className="py-2 px-2 text-right font-semibold">QS</th>
                  </>
                )}
                <th className="py-2 px-2 text-right font-semibold">1st</th>
                {isFinal && (
                  <>
                    <th className="py-2 px-1.5 text-right font-semibold">2nd</th>
                    <th className="py-2 px-1.5 text-right font-semibold">3rd</th>
                    <th className="py-2 px-1.5 text-right font-semibold">4th</th>
                    <th className="py-2 px-1.5 text-right font-semibold">5th</th>
                  </>
                )}
                <th
                  className="py-2 px-3 text-right font-bold"
                  style={{color: isFinal ? THEME.gold : THEME.emerald}}>
                  PTS
                </th>
              </tr>
            </thead>
            <tbody style={{fontFamily: THEME.fontMono}}>
              {activeAward.standings.length === 0 ? (
                <tr>
                  <td
                    colSpan={isFinal ? 16 : 12}
                    className="py-6 px-4 text-center text-xs"
                    style={{
                      fontFamily: THEME.fontSans,
                      color: THEME.inkMuted,
                    }}>
                    No qualifying candidates tabulated yet.
                  </td>
                </tr>
              ) : (
                activeAward.standings.slice(0, 15).map((row, idx) => {
                  const isLeader = idx === 0;
                  const isUserClub = row.teamId === season.userTeamId;
                  const clubObj = season.teams[row.teamId];
                  const rowBg = isLeader
                    ? isFinal
                      ? 'rgba(245, 158, 11, 0.12)'
                      : 'rgba(16, 185, 129, 0.1)'
                    : isUserClub
                      ? 'rgba(56, 189, 248, 0.08)'
                      : THEME.cardBg;
                  const stickyBg = isLeader
                    ? isFinal
                      ? '#252113'
                      : '#112822'
                    : isUserClub
                      ? '#13222F'
                      : THEME.cardBg;

                  return (
                    <tr
                      key={row.playerId}
                      onClick={() => handleRowClick(row.playerId, row.teamId)}
                      className="border-b last:border-b-0 cursor-pointer hover:bg-[#192838] transition-colors"
                      style={{
                        borderColor: THEME.borderHairline,
                        backgroundColor: rowBg,
                      }}>
                      <td className="py-2 px-2 text-center font-bold">
                        <span
                          style={{
                            color: isLeader
                              ? isFinal
                                ? THEME.gold
                                : THEME.emerald
                              : THEME.inkMuted,
                          }}>
                          {idx + 1}
                        </span>
                      </td>
                      <td
                        className="sticky left-0 z-10 py-2 px-2.5 whitespace-nowrap"
                        style={{
                          fontFamily: THEME.fontSans,
                          backgroundColor: stickyBg,
                        }}>
                        <div className="flex items-center gap-2">
                          {clubObj ? (
                            <SquareClubBadge team={clubObj} size="xs" />
                          ) : (
                            <span
                              className="w-5 h-5 rounded text-[9px] font-mono font-extrabold inline-flex items-center justify-center shrink-0"
                              style={{
                                backgroundColor: row.teamColor,
                                color: getContrastText(row.teamColor),
                              }}>
                              {row.teamCode.slice(0, 2)}
                            </span>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={
                                  isLeader
                                    ? 'font-extrabold text-[#F3F7FB]'
                                    : 'font-semibold text-[#F3F7FB]'
                                }>
                                {row.playerName}
                              </span>
                              <span
                                className="text-[10px] font-mono font-bold"
                                style={{color: THEME.inkMuted}}>
                                {row.position} · {row.teamCode}
                              </span>
                              {isUserClub && (
                                <span
                                  className="px-1 py-0.5 rounded text-[9px] font-mono font-bold"
                                  style={{
                                    backgroundColor: THEME.goldSoft,
                                    color: THEME.gold,
                                  }}>
                                  YOU
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td
                        className="py-2 px-2 text-right font-bold"
                        style={{color: '#38BDF8'}}>
                        {row.war.toFixed(1)}
                      </td>
                      {awardTab === 'HITTER' ? (
                        <>
                          <td className="py-2 px-2 text-right">{row.avg}</td>
                          <td className="py-2 px-2 text-right font-semibold">
                            {row.ops}
                          </td>
                          <td className="py-2 px-2 text-right">{row.hr}</td>
                          <td className="py-2 px-2 text-right">{row.rbi}</td>
                          <td className="py-2 px-2 text-right">{row.r}</td>
                          <td className="py-2 px-2 text-right">{row.h}</td>
                          <td className="py-2 px-2 text-right">{row.g}</td>
                        </>
                      ) : (
                        <>
                          <td className="py-2 px-2 text-right font-semibold">
                            {row.era}
                          </td>
                          <td className="py-2 px-2 text-right">{row.whip}</td>
                          <td className="py-2 px-2 text-right">{row.so}</td>
                          <td className="py-2 px-2 text-right">
                            {row.w}-{row.l}
                          </td>
                          <td className="py-2 px-2 text-right">{row.sv}</td>
                          <td className="py-2 px-2 text-right">{row.ip}</td>
                          <td className="py-2 px-2 text-right">{row.qs}</td>
                        </>
                      )}
                      <td
                        className="py-2 px-2 text-right font-bold"
                        style={{
                          color:
                            row.firstPlaceVotes > 0
                              ? THEME.gold
                              : THEME.inkMuted,
                        }}>
                        {row.firstPlaceVotes}
                      </td>
                      {isFinal && (
                        <>
                          <td
                            className="py-2 px-1.5 text-right"
                            style={{color: THEME.inkSecondary}}>
                            {row.placeCounts[1]}
                          </td>
                          <td
                            className="py-2 px-1.5 text-right"
                            style={{color: THEME.inkSecondary}}>
                            {row.placeCounts[2]}
                          </td>
                          <td
                            className="py-2 px-1.5 text-right"
                            style={{color: THEME.inkSecondary}}>
                            {row.placeCounts[3]}
                          </td>
                          <td
                            className="py-2 px-1.5 text-right"
                            style={{color: THEME.inkSecondary}}>
                            {row.placeCounts[4]}
                          </td>
                        </>
                      )}
                      <td
                        className="py-2 px-3 text-right font-extrabold text-sm"
                        style={{
                          color: isLeader
                            ? isFinal
                              ? THEME.gold
                              : THEME.emerald
                            : THEME.inkPrimary,
                        }}>
                        {row.totalPoints}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* =====================================================================
          PANEL PHILOSOPHY COMPOSITION BAR (10-VOTER BREAKDOWN)
          ===================================================================== */}
      <section
        className="rounded-xl border p-3.5 sm:p-4 space-y-2.5 shadow-sm"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderHairline,
        }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Star size={14} color={THEME.gold} />
            <h3
              className="text-xs sm:text-sm font-extrabold uppercase tracking-wider"
              style={{color: THEME.inkPrimary}}>
              {effectiveYear} League Media Panel Composition (10 Writers)
            </h3>
          </div>
          <span
            className="text-[11px] font-mono"
            style={{color: THEME.inkMuted}}>
            Shifts organically across seasons as writers retire &amp; new voices join
          </span>
        </div>

        {/* Stacked Proportional Bar */}
        <div
          className="w-full h-3 rounded-full overflow-hidden flex border"
          style={{
            backgroundColor: THEME.surfaceRecessed,
            borderColor: THEME.borderHairline,
          }}>
          {compositionCounts
            .filter((item) => item.count > 0)
            .map((item) => {
              const meta = VOTER_PHILOSOPHY_META[item.philosophy];
              return (
                <div
                  key={item.philosophy}
                  title={`${item.count} ${item.philosophy}`}
                  style={{
                    width: `${(item.count / 10) * 100}%`,
                    backgroundColor: meta.accentColor,
                  }}
                />
              );
            })}
        </div>

        {/* Philosophy Pills */}
        <div className="flex flex-wrap gap-1.5">
          {compositionCounts.map((item) => {
            const meta = VOTER_PHILOSOPHY_META[item.philosophy];
            return (
              <span
                key={item.philosophy}
                className="px-2 py-1 rounded-lg border text-[11px] font-mono font-bold flex items-center gap-1.5"
                style={{
                  backgroundColor:
                    item.count > 0 ? meta.softBg : THEME.surfaceRecessed,
                  borderColor:
                    item.count > 0 ? meta.borderColor : THEME.borderHairline,
                  color:
                    item.count > 0 ? meta.accentColor : THEME.inkMuted,
                }}>
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{
                    backgroundColor:
                      item.count > 0 ? meta.accentColor : THEME.inkMuted,
                  }}
                />
                <span>
                  {item.count} {meta.shortLabel}
                </span>
              </span>
            );
          })}
        </div>
      </section>

      {/* =====================================================================
          10-MEMBER VOTER PANEL SCOUTING GRID (TAP ANY WRITER FOR TOP-5 BALLOT)
          ===================================================================== */}
      <section className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3
            className="text-sm sm:text-base font-extrabold uppercase tracking-wide"
            style={{
              fontFamily: THEME.fontDisplay,
              color: THEME.inkPrimary,
            }}>
            10-Member Voter Panel — Tap Any Writer to Inspect Top-5 Ballot
          </h3>
          <span
            className="text-[11px] font-mono"
            style={{color: THEME.inkSecondary}}>
            Showing {awardTab === 'HITTER' ? 'Hitter MVP' : 'Pitcher MVP'}{' '}
            {isFinal ? 'Official #1 Votes' : 'Projected #1 Picks'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {activeAward.ballots.map((ballot, idx) => {
            const meta = VOTER_PHILOSOPHY_META[ballot.philosophy];
            const topPick = ballot.entries[0];
            const metricLine =
              awardTab === 'HITTER' ? meta.hitterSummary : meta.pitcherSummary;
            const pickClub = topPick ? season.teams[topPick.teamId] : undefined;

            return (
              <button
                key={ballot.voterId}
                type="button"
                data-testid={`mvp-voter-card-${idx + 1}`}
                onClick={() => setSelectedVoterId(ballot.voterId)}
                className="text-left rounded-xl border p-3.5 transition-all hover:bg-[#172433] hover:border-[#3A516B] flex flex-col justify-between gap-2.5 shadow-sm"
                style={{
                  backgroundColor: THEME.cardBg,
                  borderColor: THEME.borderHairline,
                }}>
                {/* Top Voter Identity & Philosophy Badge */}
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className="text-sm sm:text-base font-extrabold truncate"
                          style={{color: THEME.inkPrimary}}>
                          {ballot.voterName}
                        </span>
                        <span
                          className="text-[10px] font-mono px-1.5 py-0.5 rounded border shrink-0"
                          style={{
                            backgroundColor: THEME.surfaceRecessed,
                            borderColor: THEME.borderHairline,
                            color: THEME.inkSecondary,
                          }}>
                          Age {ballot.voterAge} · Yr {ballot.yearsOnPanel}
                        </span>
                      </div>
                    </div>

                    <span
                      className="px-2 py-0.5 rounded-md border text-[10px] font-mono font-extrabold whitespace-nowrap shrink-0"
                      style={{
                        backgroundColor: meta.softBg,
                        borderColor: meta.borderColor,
                        color: meta.accentColor,
                      }}>
                      {ballot.philosophy}
                    </span>
                  </div>

                  {/* Assigned Philosophy Metric Summary */}
                  <div
                    className="text-[11px] leading-snug"
                    style={{color: THEME.inkSecondary}}>
                    <span
                      className="font-mono font-bold uppercase text-[10px] mr-1"
                      style={{color: meta.accentColor}}>
                      {awardTab === 'HITTER' ? 'Hitter Metric:' : 'Pitcher Metric:'}
                    </span>
                    {metricLine}
                  </div>
                </div>

                {/* #1 Pick Preview Box */}
                {topPick && (
                  <div
                    className="rounded-lg border px-3 py-2 space-y-1"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderHairline,
                    }}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="px-1.5 py-0.5 rounded text-[10px] font-mono font-extrabold shrink-0"
                          style={{
                            backgroundColor: isFinal
                              ? THEME.goldSoft
                              : THEME.emeraldSoft,
                            color: isFinal ? THEME.gold : THEME.emerald,
                          }}>
                          #1 · 10 PTS
                        </span>
                        {pickClub ? (
                          <SquareClubBadge team={pickClub} size="xs" />
                        ) : (
                          <span
                            className="w-5 h-5 rounded text-[9px] font-mono font-bold inline-flex items-center justify-center shrink-0"
                            style={{
                              backgroundColor: topPick.teamColor,
                              color: getContrastText(topPick.teamColor),
                            }}>
                            {topPick.teamCode.slice(0, 2)}
                          </span>
                        )}
                        <span
                          className="text-xs sm:text-sm font-bold truncate"
                          style={{color: THEME.inkPrimary}}>
                          {topPick.playerName}
                        </span>
                        <span
                          className="text-[10px] font-mono shrink-0"
                          style={{color: THEME.inkMuted}}>
                          {topPick.position} · {topPick.teamCode}
                        </span>
                      </div>
                    </div>
                    <p
                      className="text-[11px] leading-snug line-clamp-2"
                      style={{color: THEME.inkSecondary}}>
                      {topPick.reason}
                    </p>
                  </div>
                )}

                <div className="flex items-center justify-between text-[11px] font-mono font-bold">
                  <span style={{color: THEME.inkMuted}}>
                    {isFinal ? 'Official 10-7-5-3-1 Ballot' : 'Projected Top-5 Ballot'}
                  </span>
                  <span style={{color: meta.accentColor}}>
                    Inspect Top-5 Ballot →
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* =====================================================================
          PANEL TURNOVER & OFF-SEASON NEWS LOG (COLLAPSIBLE COMPACT CARD)
          ===================================================================== */}
      <section
        className="rounded-xl border overflow-hidden shadow-sm"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderHairline,
        }}>
        <button
          type="button"
          data-testid="mvp-turnover-log-toggle"
          onClick={() => setTurnoverExpanded((prev) => !prev)}
          className="w-full px-3.5 sm:px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-[#172433] transition-colors"
          style={{
            backgroundColor: THEME.headerBg,
          }}>
          <div className="flex items-center gap-2 min-w-0">
            <Clock size={14} color={THEME.inkSecondary} className="shrink-0" />
            <span
              className="text-xs sm:text-sm font-extrabold uppercase tracking-wider truncate"
              style={{color: THEME.inkPrimary}}>
              Panel Turnover &amp; Off-Season Appointments ({turnoverLog.length})
            </span>
          </div>
          <span
            className="text-xs font-mono font-bold shrink-0"
            style={{color: THEME.inkSecondary}}>
            {turnoverExpanded ? 'Hide ▴' : 'Show ▾'}
          </span>
        </button>

        {turnoverExpanded && (
          <div
            className="border-t divide-y divide-[#223142]"
            style={{borderColor: THEME.borderHairline}}>
            {turnoverLog.length === 0 ? (
              <div
                className="p-4 text-xs leading-relaxed"
                style={{color: THEME.inkSecondary}}>
                All 10 inaugural League Media Panel writers remain active in{' '}
                {season.year}. Each offseason, voters age 1 year (mandatory
                retirement at 75, rising odds from 60–74, plus occasional career
                departures) and are replaced by young 26–35 writers with newly
                drawn philosophies.
              </div>
            ) : (
              turnoverLog.map((item) => {
                const repMeta =
                  VOTER_PHILOSOPHY_META[item.replacementPhilosophy];
                return (
                  <div
                    key={item.id}
                    className="px-3.5 sm:px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className="px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold"
                          style={{
                            backgroundColor: THEME.surfaceRecessed,
                            borderColor: THEME.borderHairline,
                            color: THEME.inkSecondary,
                          }}>
                          {item.year} Offseason
                        </span>
                        <span
                          className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold uppercase"
                          style={{
                            backgroundColor:
                              item.reason === 'retired'
                                ? THEME.goldSoft
                                : THEME.infoBg,
                            color:
                              item.reason === 'retired'
                                ? THEME.gold
                                : THEME.infoText,
                          }}>
                          {item.reason === 'retired' ? 'Retired' : 'Departed'}
                        </span>
                        <span
                          className="px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold"
                          style={{
                            backgroundColor: repMeta.softBg,
                            borderColor: repMeta.borderColor,
                            color: repMeta.accentColor,
                          }}>
                          + {repMeta.shortLabel}
                        </span>
                      </div>
                      <p
                        className="leading-snug"
                        style={{color: THEME.inkPrimary}}>
                        {item.headline}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </section>

      {/* =====================================================================
          INTERACTIVE VOTER TOP-5 BALLOT MODAL (10-7-5-3-1 BREAKDOWN)
          ===================================================================== */}
      {selectedHitterBallot && selectedPitcherBallot && (
        <VoterBallotModal
          season={season}
          year={effectiveYear}
          isFinal={isFinal}
          initialAward={awardTab}
          hitterBallot={selectedHitterBallot}
          pitcherBallot={selectedPitcherBallot}
          onInspectPlayer={(pid, tid) => {
            setSelectedVoterId(null);
            handleRowClick(pid, tid);
          }}
          onClose={() => setSelectedVoterId(null)}
        />
      )}
    </div>
  );
}

function VoterBallotModal({
  season,
  year,
  isFinal,
  initialAward,
  hitterBallot,
  pitcherBallot,
  onInspectPlayer,
  onClose,
}: {
  season: SeasonState;
  year: number;
  isFinal: boolean;
  initialAward: 'HITTER' | 'PITCHER';
  hitterBallot: VoterBallot;
  pitcherBallot: VoterBallot;
  onInspectPlayer: (playerId: string, teamId?: string) => void;
  onClose: () => void;
}) {
  const [modalAward, setModalAward] = useState<'HITTER' | 'PITCHER'>(
    initialAward,
  );
  const ballot = modalAward === 'HITTER' ? hitterBallot : pitcherBallot;
  const meta = VOTER_PHILOSOPHY_META[ballot.philosophy];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${ballot.voterName} MVP Ballot`}
      data-playground-modal="true"
      data-testid="mvp-voter-ballot-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-[2px]"
      onClick={onClose}>
      <div
        className="w-[calc(100vw-1rem)] max-w-2xl max-h-[calc(100dvh-16px)] flex flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: meta.borderColor,
          color: THEME.inkPrimary,
        }}
        onClick={(e) => e.stopPropagation()}>
        {/* Sticky Non-Scrolling Header */}
        <div
          className="px-3.5 sm:px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className="px-2 py-0.5 rounded border text-[10px] font-mono font-extrabold"
                style={{
                  backgroundColor: meta.softBg,
                  borderColor: meta.borderColor,
                  color: meta.accentColor,
                }}>
                {ballot.philosophy}
              </span>
              <span
                className="text-[11px] font-mono"
                style={{color: THEME.inkSecondary}}>
                Age {ballot.voterAge} · Year {ballot.yearsOnPanel} on Panel
              </span>
            </div>
            <h2
              className="text-lg sm:text-2xl font-extrabold uppercase tracking-tight leading-tight truncate"
              style={{fontFamily: THEME.fontDisplay}}>
              {ballot.voterName} — {year}{' '}
              {isFinal ? 'Official Ballot' : 'Straw-Poll Ballot'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Voter Ballot"
            className="min-w-[40px] min-h-[40px] rounded-xl border flex items-center justify-center hover:bg-[#1C2C3D] shrink-0"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
              color: THEME.inkPrimary,
            }}>
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Middle Body */}
        <div className="flex-1 min-h-0 overflow-y-auto touch-auto p-3.5 sm:p-4 space-y-3">
          {/* Philosophy Criteria + Hitter/Pitcher Switcher */}
          <div
            className="rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
            }}>
            <div className="min-w-0 space-y-0.5 text-xs">
              <div
                className="font-mono font-bold uppercase text-[10px]"
                style={{color: meta.accentColor}}>
                Assigned Voting Metric ({modalAward === 'HITTER' ? 'Hitter' : 'Pitcher'})
              </div>
              <div className="font-semibold" style={{color: THEME.inkPrimary}}>
                {modalAward === 'HITTER'
                  ? meta.hitterSummary
                  : meta.pitcherSummary}
              </div>
              <div className="text-[11px]" style={{color: THEME.inkSecondary}}>
                {meta.blurb}
              </div>
            </div>

            <div
              className="inline-flex rounded-lg border p-0.5 gap-1 shrink-0 self-start sm:self-center"
              style={{
                backgroundColor: THEME.cardBg,
                borderColor: THEME.borderHairline,
              }}>
              {(['HITTER', 'PITCHER'] as const).map((aw) => {
                const active = modalAward === aw;
                return (
                  <button
                    key={aw}
                    type="button"
                    onClick={() => setModalAward(aw)}
                    className="px-3 py-1.5 min-h-[36px] rounded-md text-xs font-bold transition-colors whitespace-nowrap"
                    style={{
                      backgroundColor: active ? meta.accentColor : 'transparent',
                      color: active ? '#0A1118' : THEME.inkSecondary,
                    }}>
                    {aw === 'HITTER' ? 'Hitter MVP' : 'Pitcher MVP'}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Ranked 1st–5th Ballot (10-7-5-3-1) */}
          <div className="space-y-2">
            {ballot.entries.map((entry) => {
              const club = season.teams[entry.teamId];
              const isFirst = entry.rank === 1;
              return (
                <div
                  key={`${entry.rank}_${entry.playerId}`}
                  className="rounded-xl border p-3 space-y-1.5"
                  style={{
                    backgroundColor: isFirst
                      ? meta.softBg
                      : THEME.surfaceRecessed,
                    borderColor: isFirst
                      ? meta.borderColor
                      : THEME.borderHairline,
                  }}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="px-2 py-0.5 rounded-md font-mono text-xs font-extrabold shrink-0"
                        style={{
                          backgroundColor: isFirst
                            ? meta.accentColor
                            : THEME.cardBg,
                          color: isFirst ? '#0A1118' : THEME.inkPrimary,
                        }}>
                        #{entry.rank} · {entry.points}{' '}
                        {entry.points === 1 ? 'PT' : 'PTS'}
                      </span>
                      {club ? (
                        <SquareClubBadge team={club} size="xs" />
                      ) : (
                        <span
                          className="w-5 h-5 rounded text-[9px] font-mono font-bold inline-flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: entry.teamColor,
                            color: getContrastText(entry.teamColor),
                          }}>
                          {entry.teamCode.slice(0, 2)}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onInspectPlayer(entry.playerId, entry.teamId)
                        }
                        className="text-sm font-extrabold truncate hover:underline text-left"
                        style={{color: THEME.inkPrimary}}>
                        {entry.playerName}
                      </button>
                      <span
                        className="text-[11px] font-mono shrink-0"
                        style={{color: THEME.inkMuted}}>
                        {entry.position} · {entry.teamCode}
                      </span>
                    </div>
                  </div>

                  <div
                    className="text-[11px] font-mono tabular-nums"
                    style={{color: THEME.inkSecondary}}>
                    {entry.statSummary}
                  </div>
                  <div
                    className="text-xs leading-snug font-medium"
                    style={{color: THEME.inkPrimary}}>
                    &ldquo;{entry.reason}&rdquo;
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Sticky Footer */}
        <div
          className="px-3.5 sm:px-4 py-2.5 border-t flex items-center justify-between gap-2 shrink-0"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <span
            className="text-[11px] flex items-center gap-1"
            style={{color: THEME.inkMuted}}>
            <Info size={13} />
            League Media Panel · 10-7-5-3-1 Ballot
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 min-h-[40px] rounded-xl font-extrabold text-xs"
            style={{backgroundColor: '#EDF4FC', color: '#0A1118'}}>
            Close Ballot
          </button>
        </div>
      </div>
    </div>
  );
}
