import React, {useMemo, useState} from 'react';
import {
  computeTeamStats,
  formatEra,
  formatIp,
  formatWhip,
  TeamStatsRow,
} from '../baseballEngine';
import type {SeasonState} from '../baseballTypes';
import {getContrastText, LeagueId, resolveTeamPalette, THEME} from '../constants';
import {gameAudio} from '../utils/helper';
import {
  formatRate,
  formatRC,
  formatSbPct,
  formatWAR,
} from '../utils/hitterStats';
import {
  formatBAA,
  formatFIP,
  formatPitcherWAR,
  formatRate2,
} from '../utils/pitcherStats';
import {SquareClubBadge} from './ClubBadges';

type TeamStatsTableTab = 'BATTING' | 'PITCHING';
type SortDir = 'asc' | 'desc';

type BattingSortKey =
  | 'TEAM'
  | 'G'
  | 'AB'
  | 'AVG'
  | 'OBP'
  | 'SLG'
  | 'OPS'
  | 'wOBA'
  | 'H'
  | '1B'
  | '2B'
  | '3B'
  | 'HR'
  | 'R'
  | 'RBI'
  | 'BB'
  | 'SF'
  | 'SB'
  | 'SBA'
  | 'SB%'
  | 'RC'
  | 'WAR';

type PitchingSortKey =
  | 'TEAM'
  | 'RA'
  | 'DIFF'
  | 'ERA'
  | 'FIP'
  | 'WHIP'
  | 'BAA'
  | 'IP'
  | 'H'
  | 'BB'
  | 'SO'
  | 'K/9'
  | 'BB/9'
  | 'SV'
  | 'BS'
  | 'QS'
  | 'WAR'
  | 'DEF';

const BATTING_DEFAULT_DIR: Record<BattingSortKey, SortDir> = {
  TEAM: 'asc',
  G: 'desc',
  AB: 'desc',
  AVG: 'desc',
  OBP: 'desc',
  SLG: 'desc',
  OPS: 'desc',
  wOBA: 'desc',
  H: 'desc',
  '1B': 'desc',
  '2B': 'desc',
  '3B': 'desc',
  HR: 'desc',
  R: 'desc',
  RBI: 'desc',
  BB: 'desc',
  SF: 'desc',
  SB: 'desc',
  SBA: 'desc',
  'SB%': 'desc',
  RC: 'desc',
  WAR: 'desc',
};

const PITCHING_DEFAULT_DIR: Record<PitchingSortKey, SortDir> = {
  TEAM: 'asc',
  RA: 'asc',
  DIFF: 'desc',
  ERA: 'asc',
  FIP: 'asc',
  WHIP: 'asc',
  BAA: 'asc',
  IP: 'desc',
  H: 'asc',
  BB: 'asc',
  SO: 'desc',
  'K/9': 'desc',
  'BB/9': 'asc',
  SV: 'desc',
  BS: 'asc',
  QS: 'desc',
  WAR: 'desc',
  DEF: 'desc',
};

function defensePillStyle(val: number): React.CSSProperties {
  if (val >= 76) {
    return {
      backgroundColor: THEME.emeraldSoft,
      color: THEME.emerald,
      borderColor: THEME.emeraldBorder,
    };
  }
  if (val >= 65) {
    return {
      backgroundColor: THEME.surfaceRecessed,
      color: THEME.inkPrimary,
      borderColor: THEME.borderHairline,
    };
  }
  return {
    backgroundColor: THEME.crimsonSoft,
    color: THEME.crimson,
    borderColor: THEME.crimsonBorder,
  };
}

function formatRunDiff(diff: number): string {
  if (diff > 0) return `+${diff}`;
  return String(diff);
}

function formatAvgCount(val: number): string {
  return String(Math.round(val));
}

function compareTieBreaker(a: TeamStatsRow, b: TeamStatsRow): number {
  if (Math.abs(b.winPct - a.winPct) > 0.00001) return b.winPct - a.winPct;
  if (b.wins !== a.wins) return b.wins - a.wins;
  if (b.runDiff !== a.runDiff) return b.runDiff - a.runDiff;
  return a.team.city.localeCompare(b.team.city);
}

export function TeamStatsSection({
  season,
  leagueFilter,
  onInspectRoster,
}: {
  season: SeasonState;
  leagueFilter: 'ALL' | LeagueId;
  onInspectRoster: (teamId: string) => void;
}) {
  const [tableTab, setTableTab] = useState<TeamStatsTableTab>('BATTING');
  const [batSortKey, setBatSortKey] = useState<BattingSortKey>('OPS');
  const [batSortDir, setBatSortDir] = useState<SortDir>('desc');
  const [pitchSortKey, setPitchSortKey] = useState<PitchingSortKey>('ERA');
  const [pitchSortDir, setPitchSortDir] = useState<SortDir>('asc');
  const userPal = resolveTeamPalette(season.teams[season.userTeamId]);

  const summary = useMemo(
    () => computeTeamStats(season.teams, leagueFilter),
    [season.teams, leagueFilter],
  );

  const {rows, leagueAverage, hasGamesPlayed} = summary;

  const sortedBattingRows = useMemo(() => {
    const anyAb = rows.some((r) => r.batting.ab > 0);
    return [...rows].sort((a, b) => {
      if (batSortKey === 'TEAM') {
        const cmp = `${a.team.city} ${a.team.mascot}`.localeCompare(
          `${b.team.city} ${b.team.mascot}`,
        );
        return batSortDir === 'asc' ? cmp : -cmp;
      }
      if (
        anyAb &&
        (batSortKey === 'AVG' ||
          batSortKey === 'OBP' ||
          batSortKey === 'SLG' ||
          batSortKey === 'OPS' ||
          batSortKey === 'wOBA')
      ) {
        const aHas = a.batting.ab > 0;
        const bHas = b.batting.ab > 0;
        if (aHas !== bHas) return aHas ? -1 : 1;
      }
      if (batSortKey === 'SB%') {
        const aHas = a.sba > 0;
        const bHas = b.sba > 0;
        if (aHas !== bHas) return aHas ? -1 : 1;
      }

      const val = (r: TeamStatsRow): number => {
        switch (batSortKey) {
          case 'G':
            return r.games;
          case 'AB':
            return r.batting.ab;
          case 'AVG':
            return r.avg;
          case 'OBP':
            return r.obp;
          case 'SLG':
            return r.slg;
          case 'OPS':
            return r.ops;
          case 'wOBA':
            return r.woba;
          case 'H':
            return r.batting.h;
          case '1B':
            return r.singles;
          case '2B':
            return r.batting.doubles;
          case '3B':
            return r.batting.triples;
          case 'HR':
            return r.batting.hr;
          case 'R':
            return r.runsScored;
          case 'RBI':
            return r.batting.rbi;
          case 'BB':
            return r.batting.bb;
          case 'SF':
            return r.sf;
          case 'SB':
            return r.batting.sb;
          case 'SBA':
            return r.sba;
          case 'SB%':
            return r.sbPct ?? -1;
          case 'RC':
            return r.rc;
          case 'WAR':
            return r.battingWar;
          default:
            return r.ops;
        }
      };

      const va = val(a);
      const vb = val(b);
      if (Math.abs(va - vb) > 0.000001) {
        return batSortDir === 'asc' ? va - vb : vb - va;
      }
      if (!hasGamesPlayed) {
        return (
          b.team.teamOverall - a.team.teamOverall ||
          a.team.city.localeCompare(b.team.city)
        );
      }
      return compareTieBreaker(a, b);
    });
  }, [rows, batSortKey, batSortDir, hasGamesPlayed]);

  const sortedPitchingRows = useMemo(() => {
    const anyOuts = rows.some((r) => r.pitching.outs > 0);
    return [...rows].sort((a, b) => {
      if (pitchSortKey === 'TEAM') {
        const cmp = `${a.team.city} ${a.team.mascot}`.localeCompare(
          `${b.team.city} ${b.team.mascot}`,
        );
        return pitchSortDir === 'asc' ? cmp : -cmp;
      }
      if (
        anyOuts &&
        (pitchSortKey === 'ERA' ||
          pitchSortKey === 'FIP' ||
          pitchSortKey === 'WHIP' ||
          pitchSortKey === 'BAA' ||
          pitchSortKey === 'K/9' ||
          pitchSortKey === 'BB/9')
      ) {
        const aHas = a.pitching.outs > 0;
        const bHas = b.pitching.outs > 0;
        if (aHas !== bHas) return aHas ? -1 : 1;
      }

      const val = (r: TeamStatsRow): number => {
        switch (pitchSortKey) {
          case 'RA':
            return r.runsAllowed;
          case 'DIFF':
            return r.runDiff;
          case 'FIP':
            return r.fip ?? 99.99;
          case 'WHIP':
            return r.whip;
          case 'BAA':
            return r.baa;
          case 'IP':
            return r.pitching.outs;
          case 'H':
            return r.pitching.h;
          case 'BB':
            return r.pitching.bb;
          case 'SO':
            return r.pitching.so;
          case 'K/9':
            return r.k9;
          case 'BB/9':
            return r.bb9;
          case 'SV':
            return r.pitching.sv;
          case 'BS':
            return r.bs;
          case 'QS':
            return r.qs;
          case 'WAR':
            return r.pitchingWar;
          case 'DEF':
            return r.defense;
          case 'ERA':
          default:
            return r.era;
        }
      };

      const va = val(a);
      const vb = val(b);
      if (Math.abs(va - vb) > 0.000001) {
        return pitchSortDir === 'asc' ? va - vb : vb - va;
      }
      if (!hasGamesPlayed && pitchSortKey !== 'DEF') {
        return (
          b.team.teamPitching - a.team.teamPitching ||
          a.team.city.localeCompare(b.team.city)
        );
      }
      return compareTieBreaker(a, b);
    });
  }, [rows, pitchSortKey, pitchSortDir, hasGamesPlayed]);

  const handleSortBatting = (key: BattingSortKey) => {
    gameAudio.playCrispClick();
    if (batSortKey === key) {
      setBatSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setBatSortKey(key);
      setBatSortDir(BATTING_DEFAULT_DIR[key]);
    }
  };

  const handleSortPitching = (key: PitchingSortKey) => {
    gameAudio.playCrispClick();
    if (pitchSortKey === key) {
      setPitchSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setPitchSortKey(key);
      setPitchSortDir(PITCHING_DEFAULT_DIR[key]);
    }
  };

  const leagueScopeLabel =
    leagueFilter === 'ALL'
      ? 'PLB'
      : leagueFilter === 'East'
        ? 'East League'
        : 'West League';

  const renderSortHeader = (
    label: string,
    isActive: boolean,
    dir: SortDir,
    align: 'left' | 'right' | 'center',
    onClick: () => void,
    extraClass = '',
  ) => (
    <th
      className={`py-2 font-semibold select-none ${extraClass}`}
      aria-sort={
        isActive ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'
      }>
      <button
        type="button"
        onClick={onClick}
        className={`w-full inline-flex items-center gap-0.5 hover:text-white transition-colors ${
          align === 'right'
            ? 'justify-end'
            : align === 'center'
              ? 'justify-center'
              : 'justify-start'
        }`}
        style={{
          color: isActive ? userPal.accentColor : THEME.inkMuted,
          fontWeight: isActive ? 700 : 600,
        }}>
        <span>{label}</span>
        <span
          className="text-[9px] leading-none"
          style={{opacity: isActive ? 1 : 0.35}}>
          {isActive ? (dir === 'asc' ? '▲' : '▼') : '⇅'}
        </span>
      </button>
    </th>
  );

  const avgDiffRounded = Number(leagueAverage.avgRunDiff.toFixed(1));
  const avgDiffDisplay =
    Math.abs(avgDiffRounded) < 0.05
      ? '0.0'
      : avgDiffRounded > 0
        ? `+${avgDiffRounded.toFixed(1)}`
        : avgDiffRounded.toFixed(1);

  return (
    <div className="space-y-3" data-testid="team-stats-section">
      {/* SORTABLE TEAM STATS ALMANAC TABLE */}
      <div
        className="rounded-2xl border overflow-hidden shadow-lg"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderHairline,
        }}>
        <div
          className="px-3 sm:px-4 py-2 border-b flex flex-wrap items-center gap-1.5"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <button
            type="button"
            onClick={() => {
              gameAudio.playCrispClick();
              setTableTab('BATTING');
            }}
            data-testid="team-stats-tab-batting"
            className="px-3 py-1.5 min-h-[38px] rounded-xl text-xs font-bold border transition-colors"
            style={{
              backgroundColor:
                tableTab === 'BATTING'
                  ? userPal.badgeBg
                  : THEME.surfaceRecessed,
              color:
                tableTab === 'BATTING'
                  ? getContrastText(userPal.badgeBg)
                  : THEME.inkSecondary,
              borderColor:
                tableTab === 'BATTING'
                  ? userPal.accentColor
                  : THEME.borderHairline,
            }}>
            Team Batting
          </button>
          <button
            type="button"
            onClick={() => {
              gameAudio.playCrispClick();
              setTableTab('PITCHING');
            }}
            data-testid="team-stats-tab-pitching"
            className="px-3 py-1.5 min-h-[38px] rounded-xl text-xs font-bold border transition-colors"
            style={{
              backgroundColor:
                tableTab === 'PITCHING'
                  ? userPal.badgeBg
                  : THEME.surfaceRecessed,
              color:
                tableTab === 'PITCHING'
                  ? getContrastText(userPal.badgeBg)
                  : THEME.inkSecondary,
              borderColor:
                tableTab === 'PITCHING'
                  ? userPal.accentColor
                  : THEME.borderHairline,
            }}>
            Team Pitching &amp; Defense
          </button>
        </div>

        <div className="w-full max-w-full overflow-x-auto overscroll-x-contain rounded-lg touch-auto">
          {tableTab === 'BATTING' ? (
            <table
              className="w-full text-xs tabular-nums whitespace-nowrap"
              data-testid="team-batting-table">
              <thead>
                <tr
                  className="border-b"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: THEME.borderHairline,
                    color: THEME.inkMuted,
                  }}>
                  <th className="py-1.5 px-2 text-center font-semibold w-9">RK</th>
                  {renderSortHeader(
                    'TEAM',
                    batSortKey === 'TEAM',
                    batSortDir,
                    'left',
                    () => handleSortBatting('TEAM'),
                    'sticky left-0 z-10 px-2.5 bg-[#16222F]',
                  )}
                  {(
                    [
                      ['G', 'px-1.5'],
                      ['AB', 'px-1.5'],
                      ['AVG', 'px-2'],
                      ['OBP', 'px-2'],
                      ['SLG', 'px-2'],
                      ['OPS', 'px-2'],
                      ['wOBA', 'px-2'],
                      ['H', 'px-1.5'],
                      ['1B', 'px-1.5'],
                      ['2B', 'px-1.5'],
                      ['3B', 'px-1.5'],
                      ['HR', 'px-1.5'],
                      ['R', 'px-1.5'],
                      ['RBI', 'px-1.5'],
                      ['BB', 'px-1.5'],
                      ['SF', 'px-1.5'],
                      ['SB', 'px-1.5'],
                      ['SBA', 'px-1.5'],
                      ['SB%', 'px-2'],
                      ['RC', 'px-2'],
                      ['WAR', 'px-2.5'],
                    ] as Array<[BattingSortKey, string]>
                  ).map(([colKey, pad]) =>
                    renderSortHeader(
                      colKey,
                      batSortKey === colKey,
                      batSortDir,
                      'right',
                      () => handleSortBatting(colKey),
                      pad,
                    ),
                  )}
                </tr>
              </thead>

              <tbody style={{fontFamily: THEME.fontMono}}>
                {sortedBattingRows.map((row, idx) => {
                  const isUser = row.team.id === season.userTeamId;
                  const b = row.batting;
                  const cellEmphasis = (key: BattingSortKey): React.CSSProperties =>
                    batSortKey === key
                      ? {
                          fontWeight: 700,
                          color:
                            idx === 0 && hasGamesPlayed
                              ? THEME.emerald
                              : THEME.inkPrimary,
                        }
                      : {};

                  return (
                    <tr
                      key={row.team.id}
                      onClick={() => onInspectRoster(row.team.id)}
                      className="border-b last:border-b-0 cursor-pointer hover:bg-[#182636] transition-colors"
                      style={{
                        borderColor: THEME.borderHairline,
                        backgroundColor: isUser ? userPal.heroTo : THEME.cardBg,
                        boxShadow: isUser
                          ? `inset 3px 0 0 ${userPal.accentColor}`
                          : undefined,
                      }}>
                      <td
                        className="py-2 px-2 text-center font-bold"
                        style={{
                          color:
                            idx === 0 && hasGamesPlayed
                              ? THEME.emerald
                              : THEME.inkMuted,
                        }}>
                        {idx + 1}
                      </td>
                      <td
                        className="sticky left-0 z-10 py-1.5 px-2.5 whitespace-nowrap"
                        style={{
                          fontFamily: THEME.fontSans,
                          backgroundColor: isUser
                            ? userPal.heroTo
                            : THEME.cardBg,
                        }}>
                        <div className="flex items-center gap-2">
                          <SquareClubBadge team={row.team} size="xs" />
                          <span className="font-semibold">
                            {row.team.city} {row.team.mascot}
                          </span>
                          <span
                            className="text-[10px] font-mono"
                            style={{color: THEME.inkMuted}}>
                            {row.team.code}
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
                      <td
                        className="py-2 px-1.5 text-right"
                        style={cellEmphasis('G')}>
                        {row.games}
                      </td>
                      <td
                        className="py-2 px-1.5 text-right"
                        style={cellEmphasis('AB')}>
                        {b.ab}
                      </td>
                      <td
                        className="py-2 px-2 text-right font-semibold"
                        style={cellEmphasis('AVG')}>
                        {formatRate(row.avg)}
                      </td>
                      <td
                        className="py-2 px-2 text-right"
                        style={cellEmphasis('OBP')}>
                        {formatRate(row.obp)}
                      </td>
                      <td
                        className="py-2 px-2 text-right"
                        style={cellEmphasis('SLG')}>
                        {formatRate(row.slg)}
                      </td>
                      <td
                        className="py-2 px-2 text-right font-semibold"
                        style={cellEmphasis('OPS')}>
                        {formatRate(row.ops)}
                      </td>
                      <td
                        className="py-2 px-2 text-right"
                        style={cellEmphasis('wOBA')}>
                        {formatRate(row.woba)}
                      </td>
                      <td
                        className="py-2 px-1.5 text-right"
                        style={cellEmphasis('H')}>
                        {b.h}
                      </td>
                      <td
                        className="py-2 px-1.5 text-right"
                        style={cellEmphasis('1B')}>
                        {row.singles}
                      </td>
                      <td
                        className="py-2 px-1.5 text-right"
                        style={cellEmphasis('2B')}>
                        {b.doubles}
                      </td>
                      <td
                        className="py-2 px-1.5 text-right"
                        style={cellEmphasis('3B')}>
                        {b.triples}
                      </td>
                      <td
                        className="py-2 px-1.5 text-right font-semibold"
                        style={cellEmphasis('HR')}>
                        {b.hr}
                      </td>
                      <td
                        className="py-2 px-1.5 text-right font-semibold"
                        style={cellEmphasis('R')}>
                        {row.runsScored}
                      </td>
                      <td
                        className="py-2 px-1.5 text-right"
                        style={cellEmphasis('RBI')}>
                        {b.rbi}
                      </td>
                      <td
                        className="py-2 px-1.5 text-right"
                        style={cellEmphasis('BB')}>
                        {b.bb}
                      </td>
                      <td
                        className="py-2 px-1.5 text-right"
                        style={cellEmphasis('SF')}>
                        {row.sf}
                      </td>
                      <td
                        className="py-2 px-1.5 text-right"
                        style={cellEmphasis('SB')}>
                        {b.sb}
                      </td>
                      <td
                        className="py-2 px-1.5 text-right"
                        style={cellEmphasis('SBA')}>
                        {row.sba}
                      </td>
                      <td
                        className="py-2 px-2 text-right"
                        style={cellEmphasis('SB%')}>
                        {formatSbPct(row.sbPct)}
                      </td>
                      <td
                        className="py-2 px-2 text-right"
                        style={cellEmphasis('RC')}>
                        {formatRC(row.rc)}
                      </td>
                      <td
                        className="py-2 px-2.5 text-right font-semibold"
                        style={cellEmphasis('WAR')}>
                        {formatWAR(row.battingWar)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>

              <tfoot style={{fontFamily: THEME.fontMono}}>
                <tr
                  className="border-t-2 font-bold"
                  style={{
                    borderColor: THEME.borderStrong,
                    backgroundColor: THEME.headerBg,
                    color: THEME.inkPrimary,
                  }}>
                  <td
                    className="py-2.5 px-2 text-center text-[10px]"
                    style={{color: THEME.inkMuted}}>
                    AVG
                  </td>
                  <td
                    className="sticky left-0 z-10 py-2 px-2.5 whitespace-nowrap text-xs"
                    style={{
                      fontFamily: THEME.fontSans,
                      backgroundColor: THEME.headerBg,
                    }}>
                    {leagueScopeLabel} Average
                  </td>
                  <td className="py-2.5 px-1.5 text-right">
                    {formatAvgCount(leagueAverage.avgGames)}
                  </td>
                  <td className="py-2.5 px-1.5 text-right">
                    {formatAvgCount(leagueAverage.avgAb)}
                  </td>
                  <td className="py-2.5 px-2 text-right">
                    {formatRate(leagueAverage.avg)}
                  </td>
                  <td className="py-2.5 px-2 text-right">
                    {formatRate(leagueAverage.obp)}
                  </td>
                  <td className="py-2.5 px-2 text-right">
                    {formatRate(leagueAverage.slg)}
                  </td>
                  <td
                    className="py-2.5 px-2 text-right"
                    style={{color: THEME.emerald}}>
                    {formatRate(leagueAverage.ops)}
                  </td>
                  <td className="py-2.5 px-2 text-right">
                    {formatRate(leagueAverage.woba)}
                  </td>
                  <td className="py-2.5 px-1.5 text-right">
                    {formatAvgCount(leagueAverage.avgHits)}
                  </td>
                  <td className="py-2.5 px-1.5 text-right">
                    {formatAvgCount(leagueAverage.avgSingles)}
                  </td>
                  <td className="py-2.5 px-1.5 text-right">
                    {formatAvgCount(leagueAverage.avgDoubles)}
                  </td>
                  <td className="py-2.5 px-1.5 text-right">
                    {formatAvgCount(leagueAverage.avgTriples)}
                  </td>
                  <td className="py-2.5 px-1.5 text-right">
                    {formatAvgCount(leagueAverage.avgHr)}
                  </td>
                  <td className="py-2.5 px-1.5 text-right">
                    {formatAvgCount(leagueAverage.avgRunsScored)}
                  </td>
                  <td className="py-2.5 px-1.5 text-right">
                    {formatAvgCount(leagueAverage.avgRbi)}
                  </td>
                  <td className="py-2.5 px-1.5 text-right">
                    {formatAvgCount(leagueAverage.avgBatBb)}
                  </td>
                  <td className="py-2.5 px-1.5 text-right">
                    {formatAvgCount(leagueAverage.avgBatSf)}
                  </td>
                  <td className="py-2.5 px-1.5 text-right">
                    {formatAvgCount(leagueAverage.avgSb)}
                  </td>
                  <td className="py-2.5 px-1.5 text-right">
                    {formatAvgCount(leagueAverage.avgSba)}
                  </td>
                  <td className="py-2.5 px-2 text-right">
                    {formatSbPct(leagueAverage.sbPct)}
                  </td>
                  <td className="py-2.5 px-2 text-right">
                    {formatRC(leagueAverage.avgRc)}
                  </td>
                  <td className="py-2.5 px-2.5 text-right">
                    {formatWAR(leagueAverage.avgBattingWar)}
                  </td>
                </tr>
              </tfoot>
            </table>
          ) : (
            <table
              className="w-full text-xs tabular-nums whitespace-nowrap"
              data-testid="team-pitching-table">
              <thead>
                <tr
                  className="border-b"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: THEME.borderHairline,
                    color: THEME.inkMuted,
                  }}>
                  <th className="py-1.5 px-2 text-center font-semibold w-9">RK</th>
                  {renderSortHeader(
                    'TEAM',
                    pitchSortKey === 'TEAM',
                    pitchSortDir,
                    'left',
                    () => handleSortPitching('TEAM'),
                    'sticky left-0 z-10 px-2.5 bg-[#16222F]',
                  )}
                  {(
                    [
                      ['RA', 'px-1.5'],
                      ['DIFF', 'px-1.5'],
                      ['ERA', 'px-2'],
                      ['FIP', 'px-2'],
                      ['WHIP', 'px-2'],
                      ['BAA', 'px-2'],
                      ['IP', 'px-2'],
                      ['H', 'px-1.5'],
                      ['BB', 'px-1.5'],
                      ['SO', 'px-1.5'],
                      ['K/9', 'px-2'],
                      ['BB/9', 'px-2'],
                      ['SV', 'px-1.5'],
                      ['BS', 'px-1.5'],
                      ['QS', 'px-1.5'],
                      ['WAR', 'px-2'],
                    ] as Array<[PitchingSortKey, string]>
                  ).map(([colKey, pad]) =>
                    renderSortHeader(
                      colKey,
                      pitchSortKey === colKey,
                      pitchSortDir,
                      'right',
                      () => handleSortPitching(colKey),
                      pad,
                    ),
                  )}
                  {renderSortHeader(
                    'DEF',
                    pitchSortKey === 'DEF',
                    pitchSortDir,
                    'center',
                    () => handleSortPitching('DEF'),
                    'px-2.5',
                  )}
                </tr>
              </thead>

              <tbody style={{fontFamily: THEME.fontMono}}>
                {sortedPitchingRows.map((row, idx) => {
                  const isUser = row.team.id === season.userTeamId;
                  const pt = row.pitching;
                  const cellEmphasis = (
                    key: PitchingSortKey,
                  ): React.CSSProperties =>
                    pitchSortKey === key
                      ? {
                          fontWeight: 700,
                          color:
                            idx === 0 && (hasGamesPlayed || key === 'DEF')
                              ? THEME.emerald
                              : THEME.inkPrimary,
                        }
                      : {};

                  return (
                    <tr
                      key={row.team.id}
                      onClick={() => onInspectRoster(row.team.id)}
                      className="border-b last:border-b-0 cursor-pointer hover:bg-[#182636] transition-colors"
                      style={{
                        borderColor: THEME.borderHairline,
                        backgroundColor: isUser ? userPal.heroTo : THEME.cardBg,
                        boxShadow: isUser
                          ? `inset 3px 0 0 ${userPal.accentColor}`
                          : undefined,
                      }}>
                      <td
                        className="py-2 px-2 text-center font-bold"
                        style={{
                          color:
                            idx === 0 &&
                            (hasGamesPlayed || pitchSortKey === 'DEF')
                              ? THEME.emerald
                              : THEME.inkMuted,
                        }}>
                        {idx + 1}
                      </td>
                      <td
                        className="sticky left-0 z-10 py-1.5 px-2.5 whitespace-nowrap"
                        style={{
                          fontFamily: THEME.fontSans,
                          backgroundColor: isUser
                            ? userPal.heroTo
                            : THEME.cardBg,
                        }}>
                        <div className="flex items-center gap-2">
                          <SquareClubBadge team={row.team} size="xs" />
                          <span className="font-semibold">
                            {row.team.city} {row.team.mascot}
                          </span>
                          <span
                            className="text-[10px] font-mono"
                            style={{color: THEME.inkMuted}}>
                            {row.team.code}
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
                      <td
                        className="py-1.5 px-1.5 text-right"
                        style={cellEmphasis('RA')}>
                        {row.runsAllowed}
                      </td>
                      <td
                        className="py-2 px-1.5 text-right font-semibold"
                        style={{
                          color:
                            row.runDiff > 0
                              ? THEME.emerald
                              : row.runDiff < 0
                                ? THEME.crimson
                                : THEME.inkMuted,
                          fontWeight: pitchSortKey === 'DIFF' ? 700 : 600,
                        }}>
                        {formatRunDiff(row.runDiff)}
                      </td>
                      <td
                        className="py-2 px-2 text-right font-semibold"
                        style={cellEmphasis('ERA')}>
                        {formatEra(pt)}
                      </td>
                      <td
                        className="py-2 px-2 text-right"
                        style={cellEmphasis('FIP')}>
                        {formatFIP(row.fip)}
                      </td>
                      <td
                        className="py-2 px-2 text-right"
                        style={cellEmphasis('WHIP')}>
                        {formatWhip(pt)}
                      </td>
                      <td
                        className="py-2 px-2 text-right"
                        style={cellEmphasis('BAA')}>
                        {formatBAA(row.baa)}
                      </td>
                      <td
                        className="py-2 px-2 text-right"
                        style={cellEmphasis('IP')}>
                        {formatIp(pt.outs)}
                      </td>
                      <td
                        className="py-2 px-1.5 text-right"
                        style={cellEmphasis('H')}>
                        {pt.h}
                      </td>
                      <td
                        className="py-2 px-1.5 text-right"
                        style={cellEmphasis('BB')}>
                        {pt.bb}
                      </td>
                      <td
                        className="py-2 px-1.5 text-right font-semibold"
                        style={cellEmphasis('SO')}>
                        {pt.so}
                      </td>
                      <td
                        className="py-2 px-2 text-right"
                        style={cellEmphasis('K/9')}>
                        {formatRate2(row.k9)}
                      </td>
                      <td
                        className="py-2 px-2 text-right"
                        style={cellEmphasis('BB/9')}>
                        {formatRate2(row.bb9)}
                      </td>
                      <td
                        className="py-2 px-1.5 text-right"
                        style={cellEmphasis('SV')}>
                        {pt.sv}
                      </td>
                      <td
                        className="py-2 px-1.5 text-right"
                        style={cellEmphasis('BS')}>
                        {row.bs}
                      </td>
                      <td
                        className="py-2 px-1.5 text-right"
                        style={cellEmphasis('QS')}>
                        {row.qs}
                      </td>
                      <td
                        className="py-2 px-2 text-right font-semibold"
                        style={cellEmphasis('WAR')}>
                        {formatPitcherWAR(row.pitchingWar)}
                      </td>
                      <td className="py-1.5 px-2.5 text-center whitespace-nowrap">
                        <span
                          title={
                            row.penalizedDefCount > 0
                              ? `Effective Team Defense (${row.penalizedDefCount} out-of-position fielder${row.penalizedDefCount === 1 ? '' : 's'})`
                              : 'Effective Team Defense from Field assignments'
                          }
                          className="inline-flex items-center gap-1 min-w-[30px] justify-center px-1.5 py-0.5 rounded border font-bold text-[11px]"
                          style={defensePillStyle(row.defense)}>
                          <span>{row.defense}</span>
                          {row.penalizedDefCount > 0 && (
                            <span className="text-[9px] leading-none">!</span>
                          )}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>

              <tfoot style={{fontFamily: THEME.fontMono}}>
                <tr
                  className="border-t-2 font-bold"
                  style={{
                    borderColor: THEME.borderStrong,
                    backgroundColor: THEME.headerBg,
                    color: THEME.inkPrimary,
                  }}>
                  <td
                    className="py-2.5 px-2 text-center text-[10px]"
                    style={{color: THEME.inkMuted}}>
                    AVG
                  </td>
                  <td
                    className="sticky left-0 z-10 py-2 px-2.5 whitespace-nowrap text-xs"
                    style={{
                      fontFamily: THEME.fontSans,
                      backgroundColor: THEME.headerBg,
                    }}>
                    {leagueScopeLabel} Average
                  </td>
                  <td className="py-2 px-1.5 text-right">
                    {formatAvgCount(leagueAverage.avgRunsAllowed)}
                  </td>
                  <td
                    className="py-2.5 px-1.5 text-right"
                    style={{
                      color:
                        avgDiffRounded > 0
                          ? THEME.emerald
                          : avgDiffRounded < 0
                            ? THEME.crimson
                            : THEME.inkMuted,
                    }}>
                    {avgDiffDisplay}
                  </td>
                  <td
                    className="py-2.5 px-2 text-right"
                    style={{color: THEME.emerald}}>
                    {formatEra(leagueAverage.pooledPitching)}
                  </td>
                  <td className="py-2.5 px-2 text-right">
                    {formatFIP(leagueAverage.fip)}
                  </td>
                  <td className="py-2.5 px-2 text-right">
                    {formatWhip(leagueAverage.pooledPitching)}
                  </td>
                  <td className="py-2.5 px-2 text-right">
                    {formatBAA(leagueAverage.baa)}
                  </td>
                  <td className="py-2.5 px-2 text-right">
                    {formatIp(leagueAverage.avgOuts)}
                  </td>
                  <td className="py-2.5 px-1.5 text-right">
                    {formatAvgCount(leagueAverage.avgPitchH)}
                  </td>
                  <td className="py-2.5 px-1.5 text-right">
                    {formatAvgCount(leagueAverage.avgPitchBb)}
                  </td>
                  <td className="py-2.5 px-1.5 text-right">
                    {formatAvgCount(leagueAverage.avgPitchSo)}
                  </td>
                  <td className="py-2.5 px-2 text-right">
                    {formatRate2(leagueAverage.k9)}
                  </td>
                  <td className="py-2.5 px-2 text-right">
                    {formatRate2(leagueAverage.bb9)}
                  </td>
                  <td className="py-2.5 px-1.5 text-right">
                    {formatAvgCount(leagueAverage.avgSaves)}
                  </td>
                  <td className="py-2.5 px-1.5 text-right">
                    {formatAvgCount(leagueAverage.avgBs)}
                  </td>
                  <td className="py-2.5 px-1.5 text-right">
                    {formatAvgCount(leagueAverage.avgQs)}
                  </td>
                  <td className="py-2.5 px-2 text-right">
                    {formatPitcherWAR(leagueAverage.avgPitchingWar)}
                  </td>
                  <td className="py-2.5 px-2.5 text-center">
                    <span
                      className="inline-block min-w-[30px] px-1.5 py-0.5 rounded border font-bold text-[11px]"
                      style={defensePillStyle(leagueAverage.avgDefense)}>
                      {leagueAverage.avgDefense}
                    </span>
                  </td>
                </tr>
              </tfoot>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
