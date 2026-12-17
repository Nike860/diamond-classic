import {Shield} from 'lucide-react';
import React from 'react';
import type {SeasonState} from '../baseballTypes';
import {
  DRAFT_PROSPECTS_RELEASE_DAY_INDEX,
  resolveTeamPalette,
  THEME,
} from '../constants';
import {getPerceptionTier} from '../gmCareerEngine';
import {getTradeDeadlineStatus} from '../tradeEngine';

interface ClubhouseHubCardSpec {
  id: string;
  testId: string;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  onClick: () => void;
  badgeText?: string;
  badgeTone?: 'crimson' | 'amber' | 'emerald' | 'info';
  dotOnly?: boolean;
}

function RosterIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="3.5" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a3.5 3.5 0 0 1 0 6.75" />
    </svg>
  );
}

function FrontOfficeIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true">
      <rect x="3" y="7" width="18" height="13" rx="2" />
      <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      <path d="M3 13h18" />
      <path d="M10 13v2h4v-2" />
    </svg>
  );
}

function MinorTeamIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true">
      <path d="M12 19V5" />
      <path d="m6 11 6-6 6 6" />
      <path d="M5 19h14" />
    </svg>
  );
}

function DiamondFieldIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true">
      <polygon points="12 3 21 12 12 21 3 12 12 3" />
      <circle cx="12" cy="12" r="2" />
    </svg>
  );
}

function TradeArrowsIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true">
      <path d="m17 3 4 4-4 4" />
      <path d="M3 7h18" />
      <path d="m7 21-4-4 4-4" />
      <path d="M21 17H3" />
    </svg>
  );
}

function FreeAgentsIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true">
      <path d="M15 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="8" cy="7" r="3.5" />
      <path d="M19 8v6" />
      <path d="M16 11h6" />
    </svg>
  );
}

function DraftBoardIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true">
      <rect x="4" y="4" width="16" height="17" rx="2" />
      <path d="M9 2v4" />
      <path d="M15 2v4" />
      <path d="M8 11h8" />
      <path d="M8 15h5" />
    </svg>
  );
}

function FinancesLedgerIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true">
      <path d="M3 3v18h18" />
      <rect x="7" y="12" width="3" height="5" rx="0.7" />
      <rect x="12" y="9" width="3" height="8" rx="0.7" />
      <rect x="17" y="6" width="3" height="11" rx="0.7" />
    </svg>
  );
}

function BallparkIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true">
      <path d="M3 10a9 9 0 0 1 18 0" />
      <path d="M3 10v7a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
      <path d="M7 19v-5h10v5" />
      <path d="M12 5v2" />
    </svg>
  );
}

function badgeColors(tone: ClubhouseHubCardSpec['badgeTone']): {
  bg: string;
  border: string;
  text: string;
  dot: string;
} {
  switch (tone) {
    case 'crimson':
      return {
        bg: THEME.crimsonSoft,
        border: THEME.crimsonBorder,
        text: THEME.crimson,
        dot: '#F87171',
      };
    case 'amber':
      return {
        bg: THEME.goldSoft,
        border: THEME.goldBorder,
        text: THEME.gold,
        dot: '#F59E0B',
      };
    case 'info':
      return {
        bg: THEME.infoBg,
        border: THEME.infoBorder,
        text: THEME.infoText,
        dot: '#38BDF8',
      };
    case 'emerald':
    default:
      return {
        bg: THEME.emeraldSoft,
        border: THEME.emeraldBorder,
        text: THEME.emerald,
        dot: '#10B981',
      };
  }
}

export function ClubhouseHubView({
  season,
  staffAlertCount,
  outOfPosCount,
  onOpenRoster,
  onOpenFrontOfficeStaff,
  onOpenMinorTeam,
  onOpenFieldDefense,
  onOpenTrade,
  onOpenFreeAgents,
  onOpenDraft,
  onOpenFinances,
  onOpenBallpark,
  onOpenGMProfile,
}: {
  season: SeasonState;
  staffAlertCount: number;
  outOfPosCount: number;
  onOpenRoster: () => void;
  onOpenFrontOfficeStaff: () => void;
  onOpenMinorTeam: () => void;
  onOpenFieldDefense: () => void;
  onOpenTrade: () => void;
  onOpenFreeAgents: () => void;
  onOpenDraft: () => void;
  onOpenFinances: () => void;
  onOpenBallpark: () => void;
  onOpenGMProfile: () => void;
}) {
  const userTeam = season.teams[season.userTeamId];
  const pal = resolveTeamPalette(userTeam);
  const teamMorale = Math.round(season.pulse?.teamMorale ?? 72);
  const gm = season.gmProfile;
  const gmPerception = gm?.perception ?? 8;
  const gmTier = getPerceptionTier(gmPerception);
  const gmHasPendingOffers =
    season.phase === 'COMPLETED' &&
    ((gm?.pendingOffseasonOffers?.length ?? 0) > 0 ||
      Boolean(gm?.pendingCurrentClubExtension) ||
      Boolean(gm?.pendingInterimOffer) ||
      Boolean(gm?.lowPerceptionNoOffers) ||
      Boolean(gm?.firedOrNotRenewed));

  const tradeDeadline = getTradeDeadlineStatus(season);
  const tradeBadgeText = !tradeDeadline.isOpen
    ? 'Closed'
    : tradeDeadline.isOffseason
      ? 'Off-Season'
      : tradeDeadline.isFinalDay
        ? 'Final Day!'
        : tradeDeadline.isUrgentStretch
          ? `${tradeDeadline.daysRemaining}d · D100`
          : 'Open · D100';
  const tradeBadgeTone: ClubhouseHubCardSpec['badgeTone'] =
    !tradeDeadline.isOpen || tradeDeadline.isFinalDay
      ? 'crimson'
      : tradeDeadline.isUrgentStretch
        ? 'amber'
        : 'emerald';

  const isDraftLive = season.draft?.status === 'ACTIVE';
  const releaseIdx =
    season.draft?.prospectsReleaseDayIndex ?? DRAFT_PROSPECTS_RELEASE_DAY_INDEX;
  const isScoutingOpen =
    !isDraftLive &&
    season.draft?.status === 'UPCOMING' &&
    Boolean(season.draft?.prospectsPopulated) &&
    season.currentDayIndex >= releaseIdx;

  const sections: Array<{
    key: string;
    heading: string;
    cards: ClubhouseHubCardSpec[];
  }> = [
    {
      key: 'team',
      heading: 'TEAM',
      cards: [
        {
          id: 'roster',
          testId: 'clubhouse-card-roster',
          title: 'Roster',
          subtitle: 'Lineup and positions',
          icon: <RosterIcon />,
          onClick: onOpenRoster,
        },
        {
          id: 'front-office',
          testId: 'clubhouse-card-front-office',
          title: 'Front Office',
          subtitle: 'Manager and staff',
          icon: <FrontOfficeIcon />,
          onClick: onOpenFrontOfficeStaff,
          badgeText: staffAlertCount > 0 ? `${staffAlertCount}` : undefined,
          badgeTone: staffAlertCount > 0 ? 'crimson' : undefined,
        },
        {
          id: 'minor-team',
          testId: 'clubhouse-card-minor-team',
          title: 'Minor Team',
          subtitle: 'Prospects and call-ups',
          icon: <MinorTeamIcon />,
          onClick: onOpenMinorTeam,
        },
        {
          id: 'field-defense',
          testId: 'clubhouse-card-field-defense',
          title: 'Field & Defense',
          subtitle: 'Overhead diamond & roles',
          icon: <DiamondFieldIcon />,
          onClick: onOpenFieldDefense,
          badgeText: outOfPosCount > 0 ? `${outOfPosCount} OOP` : undefined,
          badgeTone: outOfPosCount > 0 ? 'amber' : undefined,
          dotOnly: outOfPosCount > 0,
        },
      ],
    },
    {
      key: 'transactions',
      heading: 'TRANSACTIONS',
      cards: [
        {
          id: 'trade',
          testId: 'clubhouse-card-trade',
          title: 'Trade',
          subtitle: tradeDeadline.isOpen
            ? 'Explore deals'
            : 'Locked until next season',
          icon: <TradeArrowsIcon />,
          onClick: onOpenTrade,
          badgeText: tradeBadgeText,
          badgeTone: tradeBadgeTone,
        },
        {
          id: 'free-agents',
          testId: 'clubhouse-card-free-agents',
          title: 'Free Agents',
          subtitle: 'Sign available players',
          icon: <FreeAgentsIcon />,
          onClick: onOpenFreeAgents,
        },
        {
          id: 'draft',
          testId: 'clubhouse-card-draft',
          title: 'Draft',
          subtitle: 'Annual prospect draft',
          icon: <DraftBoardIcon />,
          onClick: onOpenDraft,
          badgeText: isDraftLive
            ? 'LIVE'
            : isScoutingOpen
              ? 'SCOUT'
              : undefined,
          badgeTone: isDraftLive
            ? 'emerald'
            : isScoutingOpen
              ? 'info'
              : undefined,
        },
        {
          id: 'finances',
          testId: 'clubhouse-card-finances',
          title: 'Finances',
          subtitle: 'Payroll & CR budgets',
          icon: <FinancesLedgerIcon />,
          onClick: onOpenFinances,
        },
      ],
    },
    {
      key: 'club',
      heading: 'CLUB',
      cards: [
        {
          id: 'gm-profile',
          testId: 'clubhouse-card-gm-profile',
          title: 'GM Profile',
          subtitle: `${gmTier} • ${gmPerception}/100`,
          icon: <Shield size={20} />,
          onClick: onOpenGMProfile,
          badgeText: gmHasPendingOffers
            ? 'OFFERS'
            : gm?.isContractBreaker
              ? 'BREAKER'
              : gm?.contract
                ? `${gm.contract.yearsRemaining}y`
                : '5y',
          badgeTone: gmHasPendingOffers
            ? 'amber'
            : gm?.isContractBreaker
              ? 'crimson'
              : 'info',
        },
        {
          id: 'ballpark',
          testId: 'clubhouse-card-ballpark',
          title: 'Ball Park',
          subtitle: 'Upgrades and finances',
          icon: <BallparkIcon />,
          onClick: onOpenBallpark,
        },
      ],
    },
  ];

  return (
    <div
      data-testid="clubhouse-category-hub"
      className="space-y-4 lg:space-y-5">
      {/* =====================================================================
          CLUBHOUSE TOP ROW: THE CLUB / CLUBHOUSE + CHEMISTRY PILL BADGE
          ===================================================================== */}
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <div
            className="text-[10px] sm:text-[11px] font-mono font-bold uppercase tracking-[0.16em]"
            style={{color: `var(--team-accent, ${pal.accentColor})`}}>
            THE CLUB
          </div>
          <h1
            className="text-2xl sm:text-3xl font-extrabold uppercase tracking-tight leading-none mt-0.5"
            style={{
              fontFamily: THEME.fontDisplay,
              color: THEME.inkPrimary,
            }}>
            CLUBHOUSE
          </h1>
        </div>

        <div
          data-testid="clubhouse-chemistry-badge"
          className="px-3 py-1.5 rounded-full border font-mono text-[11px] sm:text-xs font-bold uppercase tracking-wider tabular-nums inline-flex items-center gap-1.5 shrink-0"
          style={{
            backgroundColor: THEME.emeraldSoft,
            borderColor: THEME.emeraldBorder,
            color: THEME.emerald,
          }}>
          <span
            aria-hidden="true"
            className="w-1.5 h-1.5 rounded-full shrink-0"
            style={{backgroundColor: THEME.emerald}}
          />
          <span>CHEMISTRY {teamMorale}/100</span>
        </div>
      </div>

      {/* =====================================================================
          3 CATEGORIZED SECTIONS: TEAM | TRANSACTIONS | CLUB
          Portrait (< md): 2-col cards stacked by section
          Short/Mid Landscape (md..<lg): 4-col cards per section
          Desktop Landscape (lg+): 3 sections side-by-side fitting 1 screen
          ===================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-4 items-start">
        {sections.map((section) => (
          <section
            key={section.key}
            data-testid={`clubhouse-section-${section.key}`}
            className="space-y-2 min-w-0">
            <h2
              className="text-[11px] font-mono font-bold uppercase tracking-[0.14em] px-0.5"
              style={{color: THEME.inkSecondary}}>
              {section.heading}
            </h2>

            <div
              className={`grid grid-cols-2 ${
                section.cards.length <= 2 ? 'md:grid-cols-2' : 'md:grid-cols-4'
              } lg:grid-cols-1 gap-2.5`}>
              {section.cards.map((card) => {
                const badgePalette = card.badgeTone
                  ? badgeColors(card.badgeTone)
                  : null;
                return (
                  <button
                    key={card.id}
                    type="button"
                    data-testid={card.testId}
                    onClick={card.onClick}
                    className="relative group bg-[#121C27] border border-[#223142] hover:border-[var(--team-accent)]/60 hover:bg-[#16222F] rounded-2xl p-3 min-h-[72px] text-left flex items-center gap-3 transition-all active:scale-[0.985] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--team-accent)] min-w-0 shadow-md">
                    {/* Icon Tile */}
                    <div
                      className="w-10 h-10 rounded-xl bg-[#16222F] border border-[#223142] flex items-center justify-center shrink-0 transition-transform group-hover:scale-105"
                      style={{
                        color: `var(--team-accent, ${pal.accentColor})`,
                      }}>
                      {card.icon}
                    </div>

                    {/* Title & Subtitle */}
                    <div className="min-w-0 flex-1 pr-1">
                      <div className="text-[13px] sm:text-sm font-bold text-[#F3F7FB] leading-tight truncate">
                        {card.title}
                      </div>
                      <div className="text-[11px] sm:text-xs text-[#8BA0B5] leading-snug line-clamp-2 sm:line-clamp-1 mt-0.5">
                        {card.subtitle}
                      </div>
                    </div>

                    {/* Optional Alert / Status Badge */}
                    {badgePalette && (card.badgeText || card.dotOnly) && (
                      card.dotOnly ? (
                        <span
                          aria-label={card.badgeText}
                          title={card.badgeText}
                          className="absolute top-2.5 right-2.5 flex items-center gap-1">
                          <span
                            className="w-2.5 h-2.5 rounded-full ring-2 ring-[#121C27]"
                            style={{backgroundColor: badgePalette.dot}}
                          />
                        </span>
                      ) : (
                        <span
                          className="absolute top-2 right-2 px-1.5 py-0.5 rounded-md border font-mono text-[9px] font-bold uppercase tracking-wider leading-none"
                          style={{
                            backgroundColor: badgePalette.bg,
                            borderColor: badgePalette.border,
                            color: badgePalette.text,
                          }}>
                          {card.badgeText}
                        </span>
                      )
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
