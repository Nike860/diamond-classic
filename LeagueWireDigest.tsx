import {Activity} from 'lucide-react';
import React, {useMemo} from 'react';
import {formatDateReadable} from '../baseballEngine';
import type {
  LeagueWireFilter,
  LeagueWireItem,
  SeasonState,
} from '../baseballTypes';
import {resolveTeamPalette, THEME} from '../constants';
import {
  getLeagueWireUnreadCounts,
  isHighSignalNewsWireItem,
} from '../leagueWireEngine';

// ============================================================================
// 3. HOME (SEASON) TAB LIVE "LEAGUE WIRE & WEEKLY DIGEST" CARD (NEWS-ONLY)
// ============================================================================

export function SeasonLeagueWireDigestCard({
  season,
  onOpenLeagueWire,
}: {
  season: SeasonState;
  onOpenLeagueWire: (
    filter: LeagueWireFilter,
    openPowerRankings?: boolean,
  ) => void;
}) {
  const userTeam = season.teams[season.userTeamId];
  const pal = resolveTeamPalette(userTeam);
  const counts = getLeagueWireUnreadCounts(season);
  const items = useMemo(
    () =>
      (season.leagueWire?.items ?? []).filter(
        (it) =>
          it.kind === 'INTERVIEW' ||
          isHighSignalNewsWireItem(it, season.userTeamId),
      ),
    [season.leagueWire?.items, season.userTeamId],
  );

  const badgeColorForItem = (item: LeagueWireItem) => {
    switch (item.kind) {
      case 'LEAGUE_AWARDS':
        return {
          bg: THEME.goldSoft,
          border: THEME.goldBorder,
          color: THEME.gold,
          label:
            item.awardMeta?.periodType === 'MONTHLY' ? 'MO AWARD' : 'WK AWARD',
        };
      case 'BLOCKBUSTER_TRADE':
        return {
          bg: THEME.goldSoft,
          border: THEME.goldBorder,
          color: THEME.gold,
          label: 'TRADE',
        };
      case 'RIVAL_INJURY':
        return {
          bg: THEME.crimsonSoft,
          border: THEME.crimsonBorder,
          color: THEME.crimson,
          label: 'STAR IL',
        };
      case 'INTERVIEW':
        return {
          bg: THEME.emeraldSoft,
          border: THEME.emeraldBorder,
          color: THEME.emerald,
          label: 'Q&A',
        };
      case 'GAME_MOMENT': {
        const cat = item.momentMeta?.category;
        const shortLabel =
          cat === 'MANAGER_EJECTION'
            ? 'EJECTION'
            : cat === 'WALK_OFF'
              ? 'WALK-OFF'
              : cat === 'PITCHING_GEM'
                ? 'GEM'
                : cat === 'SLUGGER_NIGHT'
                  ? '3-HR'
                  : cat === 'EXTRA_INNINGS'
                    ? 'EXTRAS'
                    : cat === 'DIVISION_SHOWDOWN'
                      ? 'DIVISION SHOWDOWN'
                      : cat === 'REVENGE_GAME'
                        ? 'REVENGE GAME'
                        : cat === 'SERIES_SWEEP'
                          ? 'SERIES SWEEP'
                          : cat === 'PLAYOFF_REMATCH'
                            ? 'PLAYOFF REMATCH'
                            : cat === 'MILESTONE_WATCH'
                              ? 'MILESTONE WATCH'
                              : 'MILESTONE';
        if (cat === 'MANAGER_EJECTION' || cat === 'REVENGE_GAME') {
          return {
            bg: THEME.crimsonSoft,
            border: THEME.crimsonBorder,
            color: THEME.crimson,
            label: shortLabel,
          };
        }
        if (cat === 'PITCHING_GEM' || cat === 'SERIES_SWEEP') {
          return {
            bg: THEME.emeraldSoft,
            border: THEME.emeraldBorder,
            color: THEME.emerald,
            label: shortLabel,
          };
        }
        if (cat === 'EXTRA_INNINGS' || cat === 'DIVISION_SHOWDOWN') {
          return {
            bg: THEME.infoBg,
            border: THEME.infoBorder,
            color: THEME.infoText,
            label: shortLabel,
          };
        }
        return {
          bg: THEME.goldSoft,
          border: THEME.goldBorder,
          color: THEME.gold,
          label: shortLabel,
        };
      }
      case 'CLUB_ALERT': {
        const up = item.headline.toUpperCase();
        if (up.includes('TRADE DEADLINE')) {
          return {
            bg: THEME.crimsonSoft,
            border: THEME.crimsonBorder,
            color: THEME.crimson,
            label: 'DEADLINE',
          };
        }
        if (up.includes('ALL-STAR')) {
          return {
            bg: THEME.goldSoft,
            border: THEME.goldBorder,
            color: THEME.gold,
            label: 'ALL-STAR',
          };
        }
        if (up.includes('CHAMPION')) {
          return {
            bg: THEME.goldSoft,
            border: THEME.goldBorder,
            color: THEME.gold,
            label: 'CHAMPS',
          };
        }
        if (up.includes('POSTSEASON') || up.includes('PLAYOFF')) {
          return {
            bg: THEME.emeraldSoft,
            border: THEME.emeraldBorder,
            color: THEME.emerald,
            label: 'PLAYOFFS',
          };
        }
        if (up.includes('AWARDS') || up.includes('MVP')) {
          return {
            bg: THEME.goldSoft,
            border: THEME.goldBorder,
            color: THEME.gold,
            label: 'AWARDS',
          };
        }
        if (up.includes('DRAFT')) {
          return {
            bg: THEME.emeraldSoft,
            border: THEME.emeraldBorder,
            color: THEME.emerald,
            label: 'DRAFT',
          };
        }
        if (up.includes('FREE AGENCY')) {
          return {
            bg: THEME.emeraldSoft,
            border: THEME.emeraldBorder,
            color: THEME.emerald,
            label: 'SIGNING',
          };
        }
        return {
          bg: THEME.infoBg,
          border: THEME.infoBorder,
          color: THEME.infoText,
          label: 'NEWS',
        };
      }
      default:
        return {
          bg: THEME.surfaceRecessed,
          border: THEME.borderHairline,
          color: pal.accentColor,
          label: 'WIRE',
        };
    }
  };

  return (
    <section
      data-testid="season-league-wire-digest-card"
      onClick={() => onOpenLeagueWire('NEWS', false)}
      className="lg:col-span-12 rounded-2xl border overflow-hidden shadow-lg min-w-0 cursor-pointer transition-colors hover:border-white/25"
      style={{
        backgroundColor: THEME.cardBg,
        borderColor:
          counts.pendingInterviewsCount > 0
            ? THEME.emeraldBorder
            : counts.newsUnreadCount > 0
              ? `${pal.accentColor}55`
              : THEME.borderHairline,
      }}>
      {/* Header */}
      <div
        className="px-3.5 sm:px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2"
        style={{
          backgroundColor: THEME.headerBg,
          borderColor: THEME.borderHairline,
        }}>
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <Activity size={14} color={pal.accentColor} className="shrink-0" />
          <h2
            className="text-sm sm:text-base font-extrabold uppercase tracking-wider leading-none"
            style={{fontFamily: THEME.fontDisplay, color: THEME.inkPrimary}}>
            LEAGUE WIRE &amp; WEEKLY DIGEST
          </h2>
          {counts.newsUnreadCount > 0 && (
            <span
              data-testid="season-digest-unread-pill"
              className="px-2 py-0.5 rounded-full text-[9.5px] font-mono font-extrabold"
              style={{backgroundColor: THEME.emerald, color: '#0A1118'}}>
              {counts.newsUnreadCount} UNREAD
            </span>
          )}
        </div>

        {counts.pendingInterviewsCount > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenLeagueWire('NEWS', false);
              }}
              className="px-2 py-0.5 rounded-md border text-[10px] font-mono font-extrabold uppercase"
              style={{
                backgroundColor: THEME.emeraldSoft,
                borderColor: THEME.emeraldBorder,
                color: THEME.emerald,
              }}>
              New Interview
            </button>
          </div>
        )}
      </div>

      {/* Body: News-Focused Description + Latest News Headlines + Dedicated News CTA */}
      <div className="p-2.5 sm:p-3 space-y-2.5">
        <p
          data-testid="season-digest-description"
          className="text-xs leading-snug px-0.5"
          style={{color: THEME.inkSecondary}}>
          League headlines, weekly &amp; monthly PLB awards, blockbuster trades,
          standout moments, and insider player interviews.
        </p>

        {items.length > 0 && (
          <div className="space-y-1.5">
            {items.slice(0, 3).map((it) => {
              const badge = badgeColorForItem(it);
              return (
                <button
                  key={it.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenLeagueWire('NEWS', false);
                  }}
                  className="w-full text-left rounded-xl border px-3 py-2 flex items-center justify-between gap-2 transition-colors hover:bg-[#182636]"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: !it.read
                      ? `${badge.color}55`
                      : THEME.borderHairline,
                  }}>
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="px-1.5 py-0.5 rounded border text-[9px] font-mono font-extrabold uppercase shrink-0"
                      style={{
                        backgroundColor: badge.bg,
                        borderColor: badge.border,
                        color: badge.color,
                      }}>
                      {badge.label}
                    </span>
                    <span className="text-xs font-bold text-[#F3F7FB] truncate">
                      {it.headline}
                    </span>
                  </div>
                  <span
                    className="text-[10px] font-mono shrink-0"
                    style={{color: THEME.inkMuted}}>
                    D{it.dayIndex + 1} · {formatDateReadable(it.dateStr)}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Dedicated News CTA (Wire & Interviews Only — No Inbox or Tasks Tabs Here) */}
        <div data-testid="season-digest-category-row" className="pt-0.5">
          <button
            type="button"
            data-testid="digest-open-news"
            onClick={(e) => {
              e.stopPropagation();
              onOpenLeagueWire('NEWS', false);
            }}
            className="w-full px-3.5 py-2.5 min-h-[42px] rounded-xl border text-xs sm:text-sm font-extrabold flex items-center justify-between gap-2 transition-colors hover:bg-[#1C2C3D] active:scale-[0.99]"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor:
                counts.pendingInterviewsCount > 0
                  ? THEME.emerald
                  : THEME.borderStrong,
              color: THEME.inkPrimary,
            }}>
            <span className="inline-flex items-center gap-2 min-w-0">
              <span>News</span>
              <span
                className="text-[10px] font-mono font-semibold uppercase tracking-wider truncate"
                style={{color: THEME.inkSecondary}}>
                Wire &amp; Interviews
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5 shrink-0">
              {counts.newsUnreadCount > 0 && (
                <span
                  data-testid="digest-badge-news"
                  className="px-1.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold leading-none tabular-nums"
                  style={{
                    backgroundColor:
                      counts.pendingInterviewsCount > 0
                        ? THEME.emerald
                        : THEME.emeraldSoft,
                    color:
                      counts.pendingInterviewsCount > 0
                        ? '#0A1118'
                        : THEME.emerald,
                  }}>
                  {counts.newsUnreadCount > 99
                    ? '99+'
                    : counts.newsUnreadCount}
                </span>
              )}
              <span
                aria-hidden="true"
                className="text-xs font-mono font-bold"
                style={{color: pal.accentColor}}>
                →
              </span>
            </span>
          </button>
        </div>
      </div>
    </section>
  );
}
