import type {
  AllStarState,
  DraftState,
  Player,
  SeasonState,
  Team,
} from './baseballTypes';
import {
  ALL_STAR_DAY_INDEX,
  DivisionName,
  DRAFT_DAY_INDEX,
  DRAFT_PROSPECTS_RELEASE_DAY_INDEX,
  DRAFT_ROUNDS,
  FRANCHISE_BLUEPRINTS,
  getFranchiseBlueprintById,
  getTeamPaletteById,
  LeagueId,
  lookupBallparkFactors,
  resolveTeamPalette,
  SEASON_YEAR,
  STORAGE_KEY,
  TRADE_DEADLINE_DAY_INDEX,
} from './constants';
import {hydrateSeasonAiManager} from './aiManagerEngine';
import {
  hydrateSeasonDefense,
  syncTeamDefensiveAssignments,
} from './defenseEngine';
import {hydrateSeasonDilemmaState} from './dilemmaEngine';
import {
  activateDraftIfReady,
  createMinorClubName,
  hydrateDraftProspectScouting,
} from './draftAndMinorsEngine';
import {
  createInitialBallparkState,
  createInitialFranchisePulse,
  createInitialTeamFinances,
  hydrateBallparkState,
  hydratePlayerContractSchedule,
} from './franchiseEngine';
import {hydrateSeasonGMProfile} from './gmCareerEngine';
import {hydrateSeasonHistoryAndRecords} from './historyAndRecordsEngine';
import {
  expireStaleIncomingTradeOffers,
  hydrateSeasonLeagueWire,
} from './leagueWireEngine';
import {hydrateSeasonMVPVoterPanel} from './mvpVoterEngine';
import {hydrateSeasonStaffAndInjuries} from './staffEngine';
import {hydrateStaffInsights} from './staffInsightsEngine';
import {hydrateSeasonTradesAndPicks} from './tradeEngine';
import {hydrateLeagueAwards} from './utils/leagueAwardsEngine';
import {hydrateWeeklyDevReports} from './utils/weeklyDevReportEngine';
import {
  hydrateBullpenStaminaOnPlayer,
  hydrateSeasonBullpenFatigue,
} from './utils/bullpenFatigue';
import {hydrateSeasonFanSentiment} from './utils/fanSentiment';
import {hydrateSeasonHitterStats} from './utils/hitterStats';
import {
  hashStringToZeroMeanOffset,
  LEAGUE_AVG_MOVEMENT,
} from './utils/pitcherRatings';
import {hydrateSeasonPitcherStats} from './utils/pitcherStats';
import {hydratePlayerPlayoffsAndAwards} from './utils/playerAccolades';
import {
  isPitcherPlayerSafe,
  normalizeLegacyRotationOrder,
} from './utils/rosterLegality';

export const USE_INDEXEDDB_PRIMARY = true;

export type SaveSlotId = 1 | 2 | 3 | 4 | 5;

export const SCHEMA_VERSION = 12;
export const SAVE_SLOT_IDS: SaveSlotId[] = [1, 2, 3, 4, 5];
export const BROWSER_QUICK_SLOT_IDS: SaveSlotId[] = [1, 2, 3];
export const SLOT_INDEX_STORAGE_KEY = 'diamond_ledger_save_slots_index_v1';
export const LEGACY_MIGRATED_FLAG_KEY = 'diamond_ledger_legacy_idb_migrated_v1';
export const CLIPBOARD_SIZE_WARN_BYTES = 256_000; // ~250 KB safe mobile clipboard threshold
export const DLZ1_PREFIX = 'DLZ1:';
export const CHUNK_CHAR_LIMIT = 25_000;
export const DB_NAME = 'diamond_ledger_db';
export const STORE_NAME = 'browser_save_slots';
export const DB_VERSION = 1;
export const PRIMARY_SLOT_KEY_PREFIX = 'primary_slot_';
export const ADAPTIVE_COMPRESSION_BUDGET_MS = 300;

export const QUOTA_EXCEEDED_MESSAGE =
  'Browser storage is full! Export a JSON backup or delete an unused save slot.';
export const STORAGE_UNAVAILABLE_MESSAGE =
  'Browser storage is unavailable in this session. Export a JSON backup to keep your franchise safe.';
export const SERIALIZE_ERROR_MESSAGE =
  'Could not serialize franchise save data. Try exporting a JSON backup.';

const LEGACY_STORAGE_KEYS = [
  STORAGE_KEY,
  'diamond_ledger_franchise_v3',
  'diamond_ledger_franchise_v2',
  'diamond_ledger_franchise_v1',
];

export type SaveStorageErrorCode =
  | 'quota_exceeded'
  | 'unavailable'
  | 'serialize_error';

export interface SaveSlotMetadata {
  slotId: SaveSlotId;
  saveName: string;
  teamId: string;
  teamName: string;
  teamAbbr: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor?: string;
  badgeBg?: string;
  badgeText?: string;
  monogram?: string;
  seasonYear: number;
  currentDateLabel: string;
  phaseLabel: string;
  wins: number;
  losses: number;
  championships: number;
  schemaVersion?: number;
  lastSavedAt: string; // ISO string
  storageBackend?: 'indexeddb' | 'localstorage';
  migrated?: boolean;
}

export type SaveSlotIndex = Record<SaveSlotId, SaveSlotMetadata | null>;
export type CorruptedSlotMap = Record<SaveSlotId, boolean>;

export interface SaveOperationResult {
  ok: boolean;
  savedAt?: number;
  savedAtIso?: string;
  index: SaveSlotIndex;
  meta?: SaveSlotMetadata;
  storageBackend?: 'indexeddb' | 'localstorage';
  usedLocalFallback?: boolean;
  noticeMessage?: string;
  errorCode?: SaveStorageErrorCode;
  errorMessage?: string;
}

export type SaveSeasonResult = SaveOperationResult;

export interface LoadSlotResult {
  ok: boolean;
  season: SeasonState | null;
  migrated: boolean;
  corrupted: boolean;
  schemaVersionBefore?: number;
  storageBackend?: 'indexeddb' | 'localstorage';
  restoredFromLocalFallback?: boolean;
  noticeMessage?: string;
  errorMessage?: string;
}

export type LoadSeasonResult = LoadSlotResult;

export interface HydrateFranchiseResult {
  season: SeasonState | null;
  migrated: boolean;
  schemaVersionBefore?: number;
  extractedSaveName?: string;
  errorMessage?: string;
}

export interface DiamondLedgerBackupEnvelope {
  app: 'DiamondLedger';
  schemaVersion: number;
  exportedAt: string;
  compact?: boolean;
  slotMeta: {
    name: string;
    clubName: string;
    year: number;
    record: string;
  };
  state: SeasonState;
}

// ============================================================================
// SAFE LOCALSTORAGE & JSON WRAPPERS (100% TRY/CATCH PROTECTED)
// ============================================================================

export function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as {
    name?: string;
    code?: number;
    message?: string;
  };
  if (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    e.code === 1014
  ) {
    return true;
  }
  if (typeof e.message === 'string' && /quota/i.test(e.message)) {
    return true;
  }
  return false;
}

function classifyStorageError(err: unknown): {
  errorCode: SaveStorageErrorCode;
  errorMessage: string;
} {
  if (isQuotaExceededError(err)) {
    return {
      errorCode: 'quota_exceeded',
      errorMessage: QUOTA_EXCEEDED_MESSAGE,
    };
  }
  return {
    errorCode: 'unavailable',
    errorMessage: STORAGE_UNAVAILABLE_MESSAGE,
  };
}

export function safeStorageGet(key: string): {
  ok: boolean;
  value: string | null;
  errorCode?: SaveStorageErrorCode;
} {
  if (typeof window === 'undefined') {
    return {ok: false, value: null, errorCode: 'unavailable'};
  }
  try {
    const val = window.localStorage.getItem(key);
    return {ok: true, value: val};
  } catch (err) {
    const classified = classifyStorageError(err);
    return {ok: false, value: null, errorCode: classified.errorCode};
  }
}

export function safeStorageSet(
  key: string,
  value: string,
): {
  ok: boolean;
  errorCode?: SaveStorageErrorCode;
  errorMessage?: string;
} {
  if (typeof window === 'undefined') {
    return {
      ok: false,
      errorCode: 'unavailable',
      errorMessage: STORAGE_UNAVAILABLE_MESSAGE,
    };
  }
  try {
    window.localStorage.setItem(key, value);
    return {ok: true};
  } catch (err) {
    const classified = classifyStorageError(err);
    return {
      ok: false,
      errorCode: classified.errorCode,
      errorMessage: classified.errorMessage,
    };
  }
}

export function safeStorageRemove(key: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export function safeJsonParse<T = unknown>(
  raw: string,
): {ok: boolean; data?: T; errorMessage?: string} {
  try {
    const parsed = JSON.parse(raw) as T;
    return {ok: true, data: parsed};
  } catch {
    return {
      ok: false,
      errorMessage: 'Backup data is not valid JSON.',
    };
  }
}

export function safeJsonStringify(
  value: unknown,
  space?: number,
): {
  ok: boolean;
  json?: string;
  errorCode?: SaveStorageErrorCode;
  errorMessage?: string;
} {
  try {
    const json = JSON.stringify(value, null, space);
    if (typeof json !== 'string') {
      return {
        ok: false,
        errorCode: 'serialize_error',
        errorMessage: SERIALIZE_ERROR_MESSAGE,
      };
    }
    return {ok: true, json};
  } catch {
    return {
      ok: false,
      errorCode: 'serialize_error',
      errorMessage: SERIALIZE_ERROR_MESSAGE,
    };
  }
}

/**
 * Safely serializes any Schema v12 franchise save payload to JSON using a
 * WeakSet ancestor-tracked replacer so circular object references are skipped
 * cleanly without ever throwing `TypeError: Converting circular structure to JSON`,
 * while legitimate non-circular shared references remain intact.
 */
export function safeSerializeSchemaV12Json(payload: unknown): string {
  try {
    const seen = new WeakSet<object>();
    const stack: object[] = [];
    const json = JSON.stringify(
      payload,
      function (this: unknown, _key: string, value: unknown): unknown {
        if (value !== null && typeof value === 'object') {
          while (stack.length > 0 && stack[stack.length - 1] !== this) {
            const popped = stack.pop();
            if (popped) seen.delete(popped);
          }
          if (seen.has(value)) {
            return undefined;
          }
          seen.add(value);
          stack.push(value);
        }
        return value;
      },
    );
    return typeof json === 'string' ? json : '{}';
  } catch {
    return '{}';
  }
}

/**
 * Copies text to the system clipboard reliably across desktop, Android Chrome,
 * mobile webviews, and localhost:
 *  1. Attempts `navigator.clipboard.writeText(text)` when available.
 *  2. Automatically falls back to a hidden read-only `<textarea>` +
 *     `document.execCommand('copy')` and cleans up the DOM element immediately.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;

  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === 'function'
  ) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through cleanly to hidden <textarea> execCommand('copy') fallback
    }
  }

  if (typeof document === 'undefined' || !document.body) {
    return false;
  }

  let textarea: HTMLTextAreaElement | null = null;
  const previousActive =
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;

  try {
    textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.readOnly = true;
    textarea.setAttribute('aria-hidden', 'true');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    textarea.style.top = '0';
    textarea.style.left = '0';
    textarea.style.width = '1px';
    textarea.style.height = '1px';
    textarea.style.padding = '0';
    textarea.style.border = 'none';
    textarea.style.outline = 'none';
    textarea.style.boxShadow = 'none';
    textarea.style.background = 'transparent';

    document.body.appendChild(textarea);
    textarea.focus({preventScroll: true});
    textarea.select();
    textarea.setSelectionRange(0, text.length);

    const copied =
      typeof document.execCommand === 'function'
        ? document.execCommand('copy')
        : false;
    return Boolean(copied);
  } catch {
    return false;
  } finally {
    if (textarea && textarea.parentNode) {
      textarea.parentNode.removeChild(textarea);
    }
    if (previousActive && previousActive.isConnected) {
      try {
        previousActive.focus({preventScroll: true});
      } catch {
        // Ignore focus restoration error
      }
    }
  }
}

export function getSlotStorageKey(slotId: SaveSlotId): string {
  return `diamond_ledger_slot_${slotId}`;
}

export function createEmptySlotIndex(): SaveSlotIndex {
  return {
    1: null,
    2: null,
    3: null,
    4: null,
    5: null,
  };
}

export function createEmptyCorruptedMap(): CorruptedSlotMap {
  return {
    1: false,
    2: false,
    3: false,
    4: false,
    5: false,
  };
}

export function sanitizeSaveName(
  raw: string,
  fallback = 'Franchise Save',
): string {
  const trimmed = (raw || '').replace(/\s+/g, ' ').trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, 42);
}

export function defaultSaveNameForClub(city: string, mascot: string): string {
  return sanitizeSaveName(`${city} ${mascot} Franchise`);
}

function safeCloneUnknown<T>(value: T): T | null {
  try {
    if (typeof structuredClone === 'function') {
      return structuredClone(value);
    }
  } catch {
    // Fallback to JSON round-trip below
  }
  const strRes = safeJsonStringify(value);
  if (!strRes.ok || !strRes.json) return null;
  const parseRes = safeJsonParse<T>(strRes.json);
  return parseRes.ok && parseRes.data !== undefined ? parseRes.data : null;
}

// ============================================================================
// LEGACY NORMALIZATION & COMPREHENSIVE BACKWARD-COMPATIBLE SCHEMA MIGRATION
// ============================================================================

export function normalizeLegacyMinorLeagueData(state: SeasonState): SeasonState {
  const teamEntries = Object.values(state.teams);
  teamEntries.forEach((team, idx) => {
    const legacyTeam = team as unknown as Record<string, unknown>;
    if (typeof team.minorClubName !== 'string' || !team.minorClubName) {
      team.minorClubName = createMinorClubName(team.city, idx);
    }

    if (
      typeof team.minorWins !== 'number' ||
      !Number.isFinite(team.minorWins) ||
      typeof team.minorLosses !== 'number' ||
      !Number.isFinite(team.minorLosses)
    ) {
      let wins = 0;
      let losses = 0;
      const legacyAffs = legacyTeam.affiliates as
        | Record<string, {wins?: number; losses?: number}>
        | undefined;
      if (legacyAffs && typeof legacyAffs === 'object') {
        for (const rec of Object.values(legacyAffs)) {
          wins += typeof rec?.wins === 'number' ? rec.wins : 0;
          losses += typeof rec?.losses === 'number' ? rec.losses : 0;
        }
      }
      team.minorWins =
        typeof team.minorWins === 'number' && Number.isFinite(team.minorWins)
          ? team.minorWins
          : wins;
      team.minorLosses =
        typeof team.minorLosses === 'number' && Number.isFinite(team.minorLosses)
          ? team.minorLosses
          : losses;
    }

    if ('affiliates' in legacyTeam) {
      delete legacyTeam.affiliates;
    }

    if (Array.isArray(team.minorRoster)) {
      for (const p of team.minorRoster) {
        if (p.level !== 'MILB') {
          p.level = 'MILB';
        }
      }
    }
    if (Array.isArray(team.roster)) {
      for (const p of team.roster) {
        if (p.level !== 'PLB') {
          p.level = 'PLB';
        }
      }
    }
  });

  if (state.draft && Array.isArray(state.draft.picks)) {
    for (const pk of state.draft.picks) {
      if (pk.assignedLevel !== 'MILB') {
        pk.assignedLevel = 'MILB';
      }
    }
  }

  return state;
}

function parseIsoDateLocal(dateStr: string): Date {
  const parts = dateStr.split('-').map(Number);
  return new Date(parts[0] || 2026, (parts[1] || 4) - 1, parts[2] || 1);
}

function formatIsoDateLocal(dt: Date): string {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function migrateLegacyDraftDay(state: SeasonState): SeasonState {
  if (
    !state.draft ||
    state.draft.status !== 'UPCOMING' ||
    !Array.isArray(state.calendarDays) ||
    state.calendarDays.length === 0
  ) {
    return state;
  }

  if (
    typeof state.lastSimSummary === 'string' &&
    state.lastSimSummary.includes('Day 81')
  ) {
    state.lastSimSummary = state.lastSimSummary.replace(/Day 81/g, 'Day 110');
  }

  if (state.phase !== 'REGULAR') {
    state.draftDayIndex = DRAFT_DAY_INDEX;
    state.draft.dayIndex = DRAFT_DAY_INDEX;
    return state;
  }

  const alreadyAtTarget =
    state.draftDayIndex === DRAFT_DAY_INDEX &&
    Boolean(state.calendarDays[DRAFT_DAY_INDEX]?.isDraftDay);

  if (alreadyAtTarget) {
    state.draft.dayIndex = DRAFT_DAY_INDEX;
    state.draft.dateStr = state.calendarDays[DRAFT_DAY_INDEX].dateStr;
    if (state.currentDayIndex >= DRAFT_DAY_INDEX) {
      activateDraftIfReady(state);
    }
    return state;
  }

  const oldIdx = state.calendarDays.findIndex((d) => Boolean(d.isDraftDay));

  if (state.currentDayIndex > DRAFT_DAY_INDEX) {
    if (oldIdx >= 0 && state.calendarDays[oldIdx]) {
      state.calendarDays[oldIdx].isDraftDay = false;
      if (
        state.calendarDays[oldIdx].gameIds.length === 0 &&
        !state.calendarDays[oldIdx].isAllStarDay
      ) {
        state.calendarDays[oldIdx].isOffDay = true;
      }
    }
    state.draftDayIndex = DRAFT_DAY_INDEX;
    state.draft.dayIndex = DRAFT_DAY_INDEX;
    state.draft.dateStr =
      state.calendarDays[DRAFT_DAY_INDEX]?.dateStr ?? state.draft.dateStr;
    activateDraftIfReady(state);
    return state;
  }

  let removedOldEmptySlot = false;
  if (
    oldIdx >= state.currentDayIndex &&
    oldIdx < state.calendarDays.length &&
    state.calendarDays[oldIdx].gameIds.length === 0
  ) {
    state.calendarDays.splice(oldIdx, 1);
    removedOldEmptySlot = true;
  } else if (oldIdx >= 0 && oldIdx < state.calendarDays.length) {
    state.calendarDays[oldIdx].isDraftDay = false;
    if (
      state.calendarDays[oldIdx].gameIds.length === 0 &&
      !state.calendarDays[oldIdx].isAllStarDay
    ) {
      state.calendarDays[oldIdx].isOffDay = true;
    }
  }

  let targetIdx = Math.min(DRAFT_DAY_INDEX, state.calendarDays.length);
  if (targetIdx < state.currentDayIndex) {
    targetIdx = state.currentDayIndex;
  }
  while (
    targetIdx < state.calendarDays.length &&
    (state.calendarDays[targetIdx]?.isAllStarBreak ||
      state.calendarDays[targetIdx]?.isAllStarDay)
  ) {
    targetIdx++;
  }

  state.calendarDays.splice(targetIdx, 0, {
    dayIndex: targetIdx,
    dateStr: '',
    month: 6,
    dayOfMonth: 19,
    dayOfWeek: 0,
    isOffDay: false,
    isPostseason: false,
    isDraftDay: true,
    gameIds: [],
  });

  const baseDate = parseIsoDateLocal(
    state.calendarDays[0]?.dateStr ?? `${state.year || 2026}-04-01`,
  );
  const startReindex = removedOldEmptySlot
    ? Math.min(oldIdx, targetIdx)
    : targetIdx;

  for (let idx = startReindex; idx < state.calendarDays.length; idx++) {
    const day = state.calendarDays[idx];
    const dt = new Date(
      baseDate.getFullYear(),
      baseDate.getMonth(),
      baseDate.getDate() + idx,
    );
    const dateStr = formatIsoDateLocal(dt);
    day.dayIndex = idx;
    day.dateStr = dateStr;
    day.month = dt.getMonth();
    day.dayOfMonth = dt.getDate();
    day.dayOfWeek = dt.getDay();

    for (const gId of day.gameIds) {
      const g = state.games[gId];
      if (g) {
        g.dayIndex = idx;
        g.dateStr = dateStr;
      }
    }
  }

  const newAllStarIdx = state.calendarDays.findIndex((d) =>
    Boolean(d.isAllStarDay),
  );
  if (newAllStarIdx >= 0) {
    state.allStarDayIndex = newAllStarIdx;
    if (state.allStar) {
      state.allStar.dayIndex = newAllStarIdx;
      state.allStar.dateStr = state.calendarDays[newAllStarIdx].dateStr;
    }
  }

  state.draftDayIndex = targetIdx;
  state.draft.dayIndex = targetIdx;
  state.draft.dateStr = state.calendarDays[targetIdx].dateStr;

  if (state.currentDayIndex >= targetIdx) {
    activateDraftIfReady(state);
  }

  return state;
}

/**
 * Backward-compatible migration moving legacy All-Star dates onto Day 90 (dayIndex 89)
 * for saves prior to Day 90 without losing a single regular-season game, and stamping
 * the Day 100 Trade Deadline marker cleanly for all saves.
 */
export function migrateLegacyAllStarAndTradeDeadline(
  state: SeasonState,
): SeasonState {
  if (!Array.isArray(state.calendarDays) || state.calendarDays.length === 0) {
    return state;
  }

  // Always stamp Day 100 (index 99) Trade Deadline marker on the calendar
  for (const d of state.calendarDays) {
    if (d.isTradeDeadlineDay) d.isTradeDeadlineDay = false;
  }

  const oldAsIdx = state.calendarDays.findIndex((d) => Boolean(d.isAllStarDay));
  const alreadyAtDay90 =
    oldAsIdx === ALL_STAR_DAY_INDEX &&
    state.allStarDayIndex === ALL_STAR_DAY_INDEX;

  if (
    !alreadyAtDay90 &&
    state.phase === 'REGULAR' &&
    !state.allStar?.played &&
    state.currentDayIndex < ALL_STAR_DAY_INDEX &&
    oldAsIdx > state.currentDayIndex
  ) {
    // Remove old unplayed empty All-Star Game day (preserving every regular-season game!)
    let removedIdx = -1;
    if (
      oldAsIdx >= 0 &&
      oldAsIdx < state.calendarDays.length &&
      state.calendarDays[oldAsIdx].gameIds.length === 0
    ) {
      state.calendarDays.splice(oldAsIdx, 1);
      removedIdx = oldAsIdx;
    } else if (oldAsIdx >= 0 && state.calendarDays[oldAsIdx]) {
      state.calendarDays[oldAsIdx].isAllStarDay = false;
      state.calendarDays[oldAsIdx].isAllStarBreak = false;
    }

    // Convert any leftover legacy break off-days to regular travel off-days
    for (const d of state.calendarDays) {
      if (d.isAllStarBreak && !d.isAllStarDay) {
        d.isAllStarBreak = false;
      }
    }

    // Insert Day 90 (index 89) All-Star Game cleanly with zero regular-season games
    const targetIdx = Math.min(ALL_STAR_DAY_INDEX, state.calendarDays.length);
    state.calendarDays.splice(targetIdx, 0, {
      dayIndex: targetIdx,
      dateStr: '',
      month: 5,
      dayOfMonth: 29,
      dayOfWeek: 1,
      isOffDay: false,
      isPostseason: false,
      isAllStarBreak: true,
      isAllStarDay: true,
      gameIds: [],
    });

    const baseDate = parseIsoDateLocal(
      state.calendarDays[0]?.dateStr ?? `${state.year || 2026}-04-01`,
    );
    const startReindex =
      removedIdx >= 0 ? Math.min(removedIdx, targetIdx) : targetIdx;

    for (let idx = startReindex; idx < state.calendarDays.length; idx++) {
      const day = state.calendarDays[idx];
      const dt = new Date(
        baseDate.getFullYear(),
        baseDate.getMonth(),
        baseDate.getDate() + idx,
      );
      const dateStr = formatIsoDateLocal(dt);
      day.dayIndex = idx;
      day.dateStr = dateStr;
      day.month = dt.getMonth();
      day.dayOfMonth = dt.getDate();
      day.dayOfWeek = dt.getDay();

      for (const gId of day.gameIds) {
        const g = state.games[gId];
        if (g) {
          g.dayIndex = idx;
          g.dateStr = dateStr;
        }
      }
    }

    state.allStarDayIndex = targetIdx;
    if (state.allStar) {
      state.allStar.dayIndex = targetIdx;
      state.allStar.dateStr =
        state.calendarDays[targetIdx]?.dateStr ?? state.allStar.dateStr;
    }

    const newDraftIdx = state.calendarDays.findIndex((d) =>
      Boolean(d.isDraftDay),
    );
    if (newDraftIdx >= 0) {
      state.draftDayIndex = newDraftIdx;
      if (state.draft) {
        state.draft.dayIndex = newDraftIdx;
        state.draft.dateStr = state.calendarDays[newDraftIdx].dateStr;
      }
    }
  } else if (oldAsIdx >= 0) {
    // Keep existing played or post-Day-90 save calendar intact and consistent
    state.allStarDayIndex = oldAsIdx;
    if (state.allStar) {
      state.allStar.dayIndex = oldAsIdx;
      state.allStar.dateStr =
        state.calendarDays[oldAsIdx]?.dateStr ?? state.allStar.dateStr;
    }
  }

  const tdlIdx = Math.min(
    TRADE_DEADLINE_DAY_INDEX,
    Math.max(0, state.calendarDays.length - 1),
  );
  if (state.calendarDays[tdlIdx]) {
    state.calendarDays[tdlIdx].isTradeDeadlineDay = true;
  }

  // If saved after Day 100 (Day 101+), make sure no pending incoming offers remain open
  if (
    state.phase !== 'OFFSEASON' &&
    (state.currentDayIndex > TRADE_DEADLINE_DAY_INDEX ||
      state.phase !== 'REGULAR')
  ) {
    expireStaleIncomingTradeOffers(state);
  }

  return state;
}

function safeFiniteNum(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function isPitcherLike(p: Partial<Player>): boolean {
  return (
    p.role === 'SP' ||
    p.role === 'RP' ||
    p.role === 'CL' ||
    p.position === 'SP' ||
    p.position === 'RP' ||
    p.position === 'CL'
  );
}

/**
 * Deterministic, idempotent legacy-save backfill for pitcher `movement` (20-99).
 * - Preserves any existing finite `p.movement` completely unchanged.
 * - Never backfills `movement` on hitters (`!isPitcherPlayerSafe(p)`).
 * - Never recomputes `p.overall` during hydration for existing saves.
 */
function hydratePitcherMovementOnPlayer(p: Player): boolean {
  if (!isPitcherPlayerSafe(p)) return false;
  if (typeof p.movement === 'number' && Number.isFinite(p.movement)) {
    return false;
  }
  const v = Number.isFinite(p.velocity) ? p.velocity : LEAGUE_AVG_MOVEMENT;
  const c = Number.isFinite(p.control) ? p.control : LEAGUE_AVG_MOVEMENT;
  const offset = hashStringToZeroMeanOffset(String(p.id ?? ''), 6);
  p.movement = Math.max(
    20,
    Math.min(99, Math.round(0.45 * v + 0.55 * c + offset)),
  );
  return true;
}

function backfillPlayerFields(
  p: Player,
  defaultTeamId: string,
  defaultLevel: Player['level'],
  seasonYear: number,
  currentDayIndex = 0,
): boolean {
  let touched = false;
  const legacy = p as unknown as Record<string, unknown>;

  // Normalize legacy 'MLB' -> 'PLB' and legacy minor labels -> 'MILB'
  const rawLevel = p.level as string | undefined;
  if (rawLevel === 'MLB') {
    p.level = 'PLB';
    touched = true;
  } else if (
    rawLevel === 'AAA' ||
    rawLevel === 'AA' ||
    rawLevel === 'A' ||
    rawLevel === 'MiLB'
  ) {
    p.level = 'MILB';
    touched = true;
  } else if (
    rawLevel !== 'PLB' &&
    rawLevel !== 'MILB' &&
    rawLevel !== 'FA' &&
    rawLevel !== 'DRAFT'
  ) {
    p.level = defaultLevel;
    touched = true;
  }

  if (!p.teamId) {
    p.teamId = defaultTeamId;
    touched = true;
  }

  // Backfill tradeBlock / onTradeBlock
  if (typeof p.onTradeBlock !== 'boolean') {
    p.onTradeBlock = Boolean(legacy.tradeBlock);
    touched = true;
  }
  if ('tradeBlock' in legacy) {
    delete legacy.tradeBlock;
  }

  if (typeof p.isHomegrown !== 'boolean') {
    p.isHomegrown = (p.age ?? 26) <= 24 || (p.seasonsPlayed ?? 0) <= 2;
    touched = true;
  }
  if (typeof p.badContractFlag !== 'boolean') {
    p.badContractFlag = false;
  }

  // Numeric attribute & stamina zero-NaN guards
  p.age = Math.max(18, Math.min(48, Math.round(safeFiniteNum(p.age, 26))));
  p.jerseyNumber = Math.max(
    0,
    Math.min(99, Math.round(safeFiniteNum(p.jerseyNumber, 12))),
  );
  p.portraitSeed = Math.round(safeFiniteNum(p.portraitSeed, 101));
  p.contact = Math.max(20, Math.min(99, Math.round(safeFiniteNum(p.contact, 60))));
  p.power = Math.max(20, Math.min(99, Math.round(safeFiniteNum(p.power, 58))));
  p.speed = Math.max(20, Math.min(99, Math.round(safeFiniteNum(p.speed, 56))));
  p.velocity = Math.max(
    20,
    Math.min(99, Math.round(safeFiniteNum(p.velocity, 55))),
  );
  p.control = Math.max(20, Math.min(99, Math.round(safeFiniteNum(p.control, 58))));
  p.overall = Math.max(40, Math.min(99, Math.round(safeFiniteNum(p.overall, 65))));
  p.potential = Math.max(
    p.overall,
    Math.min(99, Math.round(safeFiniteNum(p.potential, Math.max(68, p.overall)))),
  );
  p.restDays = Math.max(0, Math.min(7, Math.round(safeFiniteNum(p.restDays, 4))));

  if (isPitcherLike(p)) {
    if (p.role === 'SP' && (typeof p.stamina !== 'number' || !Number.isFinite(p.stamina))) {
      p.stamina = 74;
      touched = true;
    }
    if (hydrateBullpenStaminaOnPlayer(p, currentDayIndex)) {
      touched = true;
    }
  } else if (typeof p.stamina !== 'number' || !Number.isFinite(p.stamina)) {
    p.stamina = 100;
    touched = true;
  }

  if (!p.ethnicity) {
    p.ethnicity = 'white';
  }
  if (p.bats !== 'R' && p.bats !== 'L' && p.bats !== 'S') {
    p.bats = 'R';
  }
  if (p.throws !== 'R' && p.throws !== 'L') {
    p.throws = 'R';
  }

  if (!p.contract || typeof p.contract !== 'object') {
    p.contract = {
      salary: 1.5,
      yearsRemaining: p.level === 'FA' ? 0 : 2,
      signedSeason: seasonYear,
    };
    touched = true;
  } else {
    p.contract.salary = Math.max(
      0.5,
      Math.round(safeFiniteNum(p.contract.salary, 1.2) * 10) / 10,
    );
    p.contract.yearsRemaining = Math.max(
      0,
      Math.min(18, Math.round(safeFiniteNum(p.contract.yearsRemaining, 1))),
    );
    p.contract.signedSeason = Math.round(
      safeFiniteNum(p.contract.signedSeason, seasonYear),
    );
  }
  if (hydratePlayerContractSchedule(p, seasonYear)) {
    touched = true;
  }

  const emptyMinorBat = {
    g: 0,
    pa: 0,
    ab: 0,
    r: 0,
    h: 0,
    singles: 0,
    doubles: 0,
    triples: 0,
    hr: 0,
    tb: 0,
    rbi: 0,
    bb: 0,
    hbp: 0,
    so: 0,
    sf: 0,
    sh: 0,
    sb: 0,
    cs: 0,
    errors: 0,
  };
  const emptyMinorPitch = {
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
    cg: 0,
    sho: 0,
    errors: 0,
  };
  if (!p.minorStats || typeof p.minorStats !== 'object') {
    p.minorStats = {
      batting: {...emptyMinorBat},
      pitching: {...emptyMinorPitch},
    };
    touched = true;
  } else {
    if (!p.minorStats.batting || typeof p.minorStats.batting !== 'object') {
      p.minorStats.batting = {...emptyMinorBat};
      touched = true;
    }
    if (!p.minorStats.pitching || typeof p.minorStats.pitching !== 'object') {
      p.minorStats.pitching = {...emptyMinorPitch};
      touched = true;
    }
  }

  if (!p.careerPlayoffs) {
    touched = true;
  }
  hydratePlayerPlayoffsAndAwards(p);

  p.potgAwards = Math.max(0, Math.round(safeFiniteNum(p.potgAwards, 0)));
  p.careerPotgAwards = Math.max(
    p.potgAwards,
    Math.round(safeFiniteNum(p.careerPotgAwards, 0)),
  );

  // Preserve prospect call-up Fan Confidence boost tracking cleanly across save/load
  if (p.lastCallupBoostSeason !== undefined) {
    p.lastCallupBoostSeason =
      typeof p.lastCallupBoostSeason === 'number' &&
      Number.isFinite(p.lastCallupBoostSeason)
        ? Math.round(p.lastCallupBoostSeason)
        : undefined;
  }
  if (p.callupBoostDay !== undefined) {
    p.callupBoostDay =
      typeof p.callupBoostDay === 'number' && Number.isFinite(p.callupBoostDay)
        ? Math.max(0, Math.round(p.callupBoostDay))
        : undefined;
  }
  if (p.callupBoostAmount !== undefined) {
    p.callupBoostAmount =
      typeof p.callupBoostAmount === 'number' &&
      Number.isFinite(p.callupBoostAmount) &&
      p.callupBoostAmount >= 0
        ? Math.round(p.callupBoostAmount)
        : undefined;
  }
  if (p.callupBoostMoraleAmount !== undefined) {
    p.callupBoostMoraleAmount =
      typeof p.callupBoostMoraleAmount === 'number' &&
      Number.isFinite(p.callupBoostMoraleAmount) &&
      p.callupBoostMoraleAmount >= 0
        ? Math.round(p.callupBoostMoraleAmount)
        : undefined;
  }
  if (p.callupBoostOwnerAmount !== undefined) {
    p.callupBoostOwnerAmount =
      typeof p.callupBoostOwnerAmount === 'number' &&
      Number.isFinite(p.callupBoostOwnerAmount) &&
      p.callupBoostOwnerAmount >= 0
        ? Math.round(p.callupBoostOwnerAmount)
        : undefined;
  }

  return touched;
}

function ensureTeamLineupAndRotation(team: Team): boolean {
  let touched = false;
  const roster = team.roster ?? [];
  if (roster.length === 0) return false;

  // Ensure 9 starting batters (lineupSlot 1..9)
  const hitters = roster.filter((p) => !isPitcherLike(p));
  const assignedStarters = hitters
    .filter(
      (p) =>
        typeof p.lineupSlot === 'number' &&
        Number.isFinite(p.lineupSlot) &&
        p.lineupSlot >= 1 &&
        p.lineupSlot <= 9,
    )
    .sort((a, b) => (a.lineupSlot ?? 99) - (b.lineupSlot ?? 99));

  const seenSlots = new Set<number>();
  const validStarters: Player[] = [];
  for (const s of assignedStarters) {
    const slot = Math.round(s.lineupSlot!);
    if (!seenSlots.has(slot)) {
      s.lineupSlot = slot;
      s.role = 'STARTER';
      seenSlots.add(slot);
      validStarters.push(s);
    } else {
      s.lineupSlot = null;
      s.role = 'BENCH';
      touched = true;
    }
  }

  if (validStarters.length < Math.min(9, hitters.length)) {
    const usedIds = new Set(validStarters.map((p) => p.id));
    const healthyBench = hitters
      .filter((p) => !usedIds.has(p.id) && !(p.injury && p.injury.daysRemaining > 0))
      .sort((a, b) => b.overall - a.overall);
    const injuredBench = hitters
      .filter((p) => !usedIds.has(p.id) && Boolean(p.injury && p.injury.daysRemaining > 0))
      .sort((a, b) => b.overall - a.overall);
    const fillPool = [...healthyBench, ...injuredBench];

    for (let slot = 1; slot <= 9; slot++) {
      if (seenSlots.has(slot)) continue;
      const next = fillPool.shift();
      if (!next) break;
      next.lineupSlot = slot;
      next.role = 'STARTER';
      seenSlots.add(slot);
      touched = true;
    }
  }

  // Ensure SP rotation slots 1..5 and rotate any legacy rotationIndex > 0 forward onto SP1 (NEXT)
  if (normalizeLegacyRotationOrder(team)) {
    touched = true;
  }

  return touched;
}

function unwrapBackupPayload(rawInput: unknown): {
  rawState: Record<string, unknown> | null;
  envelopeSchemaVersion?: number;
  extractedSaveName?: string;
} {
  if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) {
    return {rawState: null};
  }
  const obj = rawInput as Record<string, unknown>;

  // Wrapped DiamondLedgerBackupEnvelope
  if (
    obj.state &&
    typeof obj.state === 'object' &&
    !Array.isArray(obj.state)
  ) {
    const slotMeta =
      obj.slotMeta && typeof obj.slotMeta === 'object'
        ? (obj.slotMeta as Record<string, unknown>)
        : undefined;
    return {
      rawState: obj.state as Record<string, unknown>,
      envelopeSchemaVersion:
        typeof obj.schemaVersion === 'number' ? obj.schemaVersion : undefined,
      extractedSaveName:
        typeof slotMeta?.name === 'string' && slotMeta.name.trim()
          ? sanitizeSaveName(slotMeta.name)
          : undefined,
    };
  }

  return {rawState: obj};
}

function isMinimumValidFranchiseObject(
  obj: Record<string, unknown> | null,
): obj is Record<string, unknown> {
  if (!obj) return false;
  if (!obj.teams || typeof obj.teams !== 'object' || Array.isArray(obj.teams)) {
    return false;
  }
  const teamKeys = Object.keys(obj.teams as Record<string, unknown>);
  if (teamKeys.length === 0) return false;
  if (!Array.isArray(obj.calendarDays) || obj.calendarDays.length === 0) {
    return false;
  }
  if (!obj.games || typeof obj.games !== 'object' || Array.isArray(obj.games)) {
    return false;
  }
  // Ensure at least one valid team entry has a roster array
  const firstTeam = (obj.teams as Record<string, unknown>)[
    typeof obj.userTeamId === 'string' &&
    (obj.teams as Record<string, unknown>)[obj.userTeamId]
      ? obj.userTeamId
      : teamKeys[0]
  ] as Record<string, unknown> | undefined;
  if (!firstTeam || typeof firstTeam !== 'object') return false;
  if (!Array.isArray(firstTeam.roster)) return false;
  return true;
}

/**
 * Full backward-compatible schema migration & default backfiller for any saved
 * or imported Diamond Ledger franchise (v1..v6, unversioned, partial, or
 * wrapped in a DiamondLedgerBackupEnvelope).
 */
export function hydrateFranchiseState(
  rawInput: unknown,
): HydrateFranchiseResult {
  const {rawState, envelopeSchemaVersion, extractedSaveName} =
    unwrapBackupPayload(rawInput);

  if (!isMinimumValidFranchiseObject(rawState)) {
    return {
      season: null,
      migrated: false,
      errorMessage:
        'Invalid save format: missing core franchise teams, schedule, or roster data.',
    };
  }

  const cloned = safeCloneUnknown(rawState);
  if (!cloned) {
    return {
      season: null,
      migrated: false,
      errorMessage: 'Failed to clone imported save payload.',
    };
  }

  const candidate = cloned as unknown as SeasonState;
  const schemaVersionBefore =
    typeof candidate.schemaVersion === 'number' &&
    Number.isFinite(candidate.schemaVersion)
      ? candidate.schemaVersion
      : envelopeSchemaVersion;

  let migrated =
    schemaVersionBefore === undefined || schemaVersionBefore < SCHEMA_VERSION;

  // Detect missing modern subsystems before hydration
  const hasLegacyInterviewsWithoutExchanges = Boolean(
    Array.isArray(candidate.leagueWire?.interviews) &&
      candidate.leagueWire.interviews.some(
        (intv) =>
          !Array.isArray(intv?.exchanges) || intv.exchanges.length === 0,
      ),
  );
  if (
    !candidate.dilemmaState ||
    !candidate.leagueWire ||
    !candidate.mvpVoterPanel ||
    !candidate.aiManagerState ||
    !candidate.gmProfile ||
    !Array.isArray(candidate.draftPicks) ||
    !Array.isArray(candidate.staffInsights) ||
    !Array.isArray(candidate.acknowledgedScoutingAlertKeys) ||
    !Array.isArray(candidate.weeklyDevReports) ||
    !candidate.weeklyDevSnapshots ||
    !candidate.weeklyAwardSnapshots ||
    !candidate.monthlyAwardSnapshots ||
    !Array.isArray(candidate.awardedMonthsThisSeason) ||
    hasLegacyInterviewsWithoutExchanges
  ) {
    migrated = true;
  }

  // Core top-level defaults
  const teamIds = Object.keys(candidate.teams);
  if (!candidate.userTeamId || !candidate.teams[candidate.userTeamId]) {
    candidate.userTeamId = teamIds[0];
    migrated = true;
  }
  if (!Array.isArray(candidate.teamOrder) || candidate.teamOrder.length === 0) {
    candidate.teamOrder = teamIds;
    migrated = true;
  }
  candidate.year = Math.round(safeFiniteNum(candidate.year, SEASON_YEAR));
  candidate.seasonId =
    typeof candidate.seasonId === 'string' && candidate.seasonId
      ? candidate.seasonId
      : `season_${candidate.year}_${candidate.userTeamId}`;
  candidate.currentDayIndex = Math.max(
    0,
    Math.min(
      candidate.calendarDays.length - 1,
      Math.round(safeFiniteNum(candidate.currentDayIndex, 0)),
    ),
  );
  if ((candidate.phase as string) === 'offseason') {
    candidate.phase = 'OFFSEASON';
    migrated = true;
  }
  if (
    candidate.phase !== 'REGULAR' &&
    candidate.phase !== 'POSTSEASON' &&
    candidate.phase !== 'COMPLETED' &&
    candidate.phase !== 'OFFSEASON'
  ) {
    candidate.phase = 'REGULAR';
    migrated = true;
  }
  if (candidate.phase === 'OFFSEASON') {
    const rawDay = safeFiniteNum(candidate.offseasonDay, 1);
    candidate.offseasonDay = Math.max(1, Math.min(56, Math.round(rawDay)));
    candidate.offseasonWeek = Math.min(
      8,
      Math.max(1, Math.ceil(candidate.offseasonDay / 7)),
    );
    if (
      typeof candidate.offseasonStartedForYear !== 'number' ||
      !Number.isFinite(candidate.offseasonStartedForYear)
    ) {
      candidate.offseasonStartedForYear = candidate.year;
    }
    if (!Array.isArray(candidate.offseasonLog)) {
      candidate.offseasonLog = [];
    }
  }
  if (!Array.isArray(candidate.freeAgents)) {
    candidate.freeAgents = [];
    migrated = true;
  }
  if (!Array.isArray(candidate.staffMarket)) {
    candidate.staffMarket = [];
    migrated = true;
  }
  if (typeof candidate.ledgerScore !== 'number' || !Number.isFinite(candidate.ledgerScore)) {
    candidate.ledgerScore = 0;
  }
  if (typeof candidate.divisionTitlesAwarded !== 'boolean') {
    candidate.divisionTitlesAwarded = false;
  }
  if (typeof candidate.saveDefaultLineup !== 'boolean') {
    candidate.saveDefaultLineup = true;
  }
  if (typeof candidate.lastSimSummary !== 'string') {
    candidate.lastSimSummary = 'Season loaded cleanly.';
  }

  const userClub = candidate.teams[candidate.userTeamId];
  const userClubCanon = getFranchiseBlueprintById(candidate.userTeamId);
  if (!candidate.pulse || typeof candidate.pulse !== 'object') {
    const resolvedClubName = userClub?.city && userClub?.mascot
      ? `${userClub.city} ${userClub.mascot}`
      : userClubCanon
        ? `${userClubCanon.city} ${userClubCanon.mascot}`
        : undefined;
    candidate.pulse = createInitialFranchisePulse(resolvedClubName);
    migrated = true;
  } else {
    candidate.pulse.fanApproval = Math.max(
      0,
      Math.min(100, Math.round(safeFiniteNum(candidate.pulse.fanApproval, 50))),
    );
    candidate.pulse.teamMorale = Math.max(
      0,
      Math.min(100, Math.round(safeFiniteNum(candidate.pulse.teamMorale, 60))),
    );
    candidate.pulse.ownerApproval = Math.max(
      0,
      Math.min(100, Math.round(safeFiniteNum(candidate.pulse.ownerApproval, 55))),
    );
    candidate.pulse.fanTrend = safeFiniteNum(candidate.pulse.fanTrend, 0);
    candidate.pulse.moraleTrend = safeFiniteNum(candidate.pulse.moraleTrend, 0);
    candidate.pulse.ownerTrend = safeFiniteNum(candidate.pulse.ownerTrend, 0);
    if (!Array.isArray(candidate.pulse.recentEvents)) {
      candidate.pulse.recentEvents = [];
    }
  }

  if (
    typeof candidate.draftDayIndex !== 'number' ||
    !Number.isFinite(candidate.draftDayIndex)
  ) {
    candidate.draftDayIndex = Math.min(
      DRAFT_DAY_INDEX,
      candidate.calendarDays.length - 1,
    );
    migrated = true;
  }
  if (!candidate.draft || typeof candidate.draft !== 'object') {
    const releaseIdx = Math.min(
      DRAFT_PROSPECTS_RELEASE_DAY_INDEX,
      candidate.calendarDays.length - 1,
    );
    const defaultDraft: DraftState = {
      year: candidate.year,
      dayIndex: candidate.draftDayIndex,
      dateStr:
        candidate.calendarDays[candidate.draftDayIndex]?.dateStr ??
        `${candidate.year}-07-19`,
      totalRounds: DRAFT_ROUNDS,
      status:
        candidate.currentDayIndex > candidate.draftDayIndex
          ? 'COMPLETED'
          : 'UPCOMING',
      prospectsPopulated: false,
      prospectsReleaseDayIndex: releaseIdx,
      prospectsReleaseDateStr:
        candidate.calendarDays[releaseIdx]?.dateStr ?? `${candidate.year}-05-10`,
      draftOrder: [...candidate.teamOrder],
      currentPickIndex: 0,
      prospects: [],
      scoutingQueue: [],
      picks: [],
    };
    candidate.draft = defaultDraft;
    migrated = true;
  } else {
    if (!Array.isArray(candidate.draft.prospects)) {
      candidate.draft.prospects = [];
      migrated = true;
    }
    if (!Array.isArray(candidate.draft.picks)) {
      candidate.draft.picks = [];
    }
    if (!Array.isArray(candidate.draft.draftOrder)) {
      candidate.draft.draftOrder = [...candidate.teamOrder];
    }
  }

  if (
    typeof candidate.allStarDayIndex !== 'number' ||
    !Number.isFinite(candidate.allStarDayIndex)
  ) {
    const foundAs = candidate.calendarDays.findIndex((d) =>
      Boolean(d.isAllStarDay),
    );
    candidate.allStarDayIndex =
      foundAs >= 0
        ? foundAs
        : Math.min(ALL_STAR_DAY_INDEX, candidate.calendarDays.length - 1);
    migrated = true;
  }
  if (!candidate.allStar || typeof candidate.allStar !== 'object') {
    const hostTeam = candidate.teams[candidate.userTeamId];
    const hostCanon = getFranchiseBlueprintById(
      hostTeam?.id ?? candidate.userTeamId,
    );
    const defaultAs: AllStarState = {
      dayIndex: candidate.allStarDayIndex,
      dateStr:
        candidate.calendarDays[candidate.allStarDayIndex]?.dateStr ??
        `${candidate.year}-06-29`,
      hostTeamId: hostTeam?.id ?? candidate.userTeamId,
      hostBallpark: hostTeam?.ballpark ?? hostCanon?.ballpark ?? 'All-Star Park',
      rostersSelected: false,
      played: candidate.currentDayIndex > candidate.allStarDayIndex,
      eastSelections: [],
      westSelections: [],
      game: null,
    };
    candidate.allStar = defaultAs;
    migrated = true;
  }

  const migrateLeagueVal = (raw: unknown): LeagueId => {
    if (raw === 'West' || raw === 'AL' || raw === 'American') return 'West';
    return 'East';
  };
  const migrateDivisionVal = (raw: unknown): DivisionName => {
    if (raw === 'North' || raw === 'East') return 'North';
    if (raw === 'South' || raw === 'West') return 'South';
    return 'Central';
  };
  const migrateLegacyCode = (code?: string): string | undefined => {
    if (!code) return code;
    if (code === 'NYN') return 'NYE';
    if (code === 'NYA') return 'NYW';
    if (code === 'CHN') return 'CHE';
    if (code === 'CHA') return 'CHW';
    if (code === 'LAN') return 'LA';
    if (code === 'NL') return 'EAST';
    if (code === 'AL') return 'WEST';
    return code;
  };
  const migrateLegacySeriesId = (id?: string): string | undefined => {
    if (!id) return id;
    const map: Record<string, string> = {
      nl_wc_1: 'east_wc_1',
      nl_wc_2: 'east_wc_2',
      al_wc_1: 'west_wc_1',
      al_wc_2: 'west_wc_2',
      nl_ds_1: 'east_ds_1',
      nl_ds_2: 'east_ds_2',
      al_ds_1: 'west_ds_1',
      al_ds_2: 'west_ds_2',
      nl_cs: 'east_cs',
      al_cs: 'west_cs',
    };
    return map[id] ?? id;
  };
  const migrateLegacyLeagueText = (text?: string): string | undefined => {
    if (typeof text !== 'string') return text;
    return text
      .replace(/\bNational League\b/g, 'East League')
      .replace(/\bAmerican League\b/g, 'West League')
      .replace(/\bNational All-Stars\b/g, 'East All-Stars')
      .replace(/\bAmerican All-Stars\b/g, 'West All-Stars')
      .replace(/\bNL & AL\b/g, 'East & West')
      .replace(/\bNL\b/g, 'East')
      .replace(/\bAL\b/g, 'West')
      .replace(/\bMLB\b/g, 'PLB')
      .replace(/\bMajor League\b/g, 'Pro League')
      .replace(/\bMajor Leagues\b/g, 'Pro Leagues')
      .replace(/\bMajor-League\b/g, 'Pro-League')
      .replace(/\bMajors\b/g, 'Pros')
      .replace(/\bmajor trade\b/gi, 'blockbuster trade')
      .replace(/\bmajor tear\b/gi, 'serious tear')
      .replace(/\bmajor jump\b/gi, 'huge jump')
      .replace(/\bmajor collapse\b/gi, 'steep collapse')
      .replace(/\bMajor\b/g, 'Pro')
      .replace(/\bNYN\b/g, 'NYE')
      .replace(/\bNYA\b/g, 'NYW')
      .replace(/\bCHN\b/g, 'CHE')
      .replace(/\bCHA\b/g, 'CHW')
      .replace(/\bLAN\b/g, 'LA');
  };

  // Sync canonical league/division/city/palette and backfill missing finances, ballpark, rosters & lineups
  for (const team of Object.values(candidate.teams)) {
    if (!team || typeof team !== 'object') continue;
    const canon = getFranchiseBlueprintById(team.id) ?? FRANCHISE_BLUEPRINTS[0];
    const exactCanon = getFranchiseBlueprintById(team.id);
    const oldCity = team.city;

    if (exactCanon) {
      team.city = exactCanon.city;
      if (!team.mascot) {
        team.mascot = exactCanon.mascot;
      }
      team.code = exactCanon.code;
      team.league = exactCanon.league;
      team.division = exactCanon.division;
      if (!team.archetype) {
        team.archetype = exactCanon.archetype;
      }
      team.ballpark = exactCanon.ballpark;
      if (
        typeof team.minorClubName === 'string' &&
        oldCity &&
        oldCity !== exactCanon.city &&
        team.minorClubName.startsWith(`${oldCity} `)
      ) {
        team.minorClubName = `${exactCanon.city}${team.minorClubName.slice(oldCity.length)}`;
      }
    } else {
      team.league = migrateLeagueVal(team.league);
      team.division = migrateDivisionVal(team.division);
      team.code = migrateLegacyCode(team.code) ?? team.code;
    }

    if (!team.finances || typeof team.finances !== 'object') {
      team.finances = createInitialTeamFinances(canon);
      migrated = true;
    } else {
      team.finances.salaryBudget = safeFiniteNum(
        team.finances.salaryBudget,
        canon.salaryBudget,
      );
      team.finances.cashReserve = safeFiniteNum(
        team.finances.cashReserve,
        canon.startingCash,
      );
      team.finances.gateRevenue = safeFiniteNum(team.finances.gateRevenue, 0);
      team.finances.concessionsRevenue = safeFiniteNum(
        team.finances.concessionsRevenue,
        0,
      );
      team.finances.payrollExpense = safeFiniteNum(
        team.finances.payrollExpense,
        0,
      );
      team.finances.facilityUpkeep = safeFiniteNum(
        team.finances.facilityUpkeep,
        0,
      );
      team.finances.upgradeSpend = safeFiniteNum(team.finances.upgradeSpend, 0);
      team.finances.scoutingSpend = safeFiniteNum(
        team.finances.scoutingSpend,
        0,
      );
      team.finances.netProfit = safeFiniteNum(team.finances.netProfit, 0);
      if (!team.finances.marketTier) {
        team.finances.marketTier = canon.marketTier;
      }
    }

    if (!team.ballparkState || typeof team.ballparkState !== 'object') {
      team.ballparkState = createInitialBallparkState(
        canon,
        team.id === candidate.userTeamId,
      );
      migrated = true;
    } else {
      if (exactCanon) {
        team.ballparkState.name = exactCanon.ballpark;
      }
      if (!Array.isArray(team.ballparkState.recentHomeGames)) {
        team.ballparkState.recentHomeGames = [];
      }
      team.ballparkState.homeGamesPlayed = Math.max(
        0,
        Math.round(safeFiniteNum(team.ballparkState.homeGamesPlayed, 0)),
      );
      team.ballparkState.totalAttendance = Math.max(
        0,
        Math.round(safeFiniteNum(team.ballparkState.totalAttendance, 0)),
      );
      team.ballparkState.ticketPrice = Math.max(
        15,
        Math.min(
          95,
          Math.round(safeFiniteNum(team.ballparkState.ticketPrice, 34)),
        ),
      );
    }

    // Idempotent legacy-save hydration for ballpark HR & BABIP parkFactors:
    // preserve valid saved factors unchanged; backfill missing/incomplete factors
    // from the normalized 30-park lookup table (defaulting to { hr: 1.0, babip: 1.0 }).
    const hasValidParkFactors =
      typeof team.parkFactors?.hr === 'number' &&
      Number.isFinite(team.parkFactors.hr) &&
      typeof team.parkFactors?.babip === 'number' &&
      Number.isFinite(team.parkFactors.babip);
    if (!hasValidParkFactors) {
      const legacyTeamObj = team as unknown as Record<string, unknown>;
      const rawBp = team.ballpark as unknown;
      const bpName =
        (typeof rawBp === 'string' && rawBp.trim() ? rawBp : undefined) ??
        (rawBp &&
        typeof rawBp === 'object' &&
        typeof (rawBp as {name?: unknown}).name === 'string' &&
        (rawBp as {name: string}).name.trim()
          ? (rawBp as {name: string}).name
          : undefined) ??
        (typeof team.ballparkState?.name === 'string' &&
        team.ballparkState.name.trim()
          ? team.ballparkState.name
          : undefined) ??
        (typeof legacyTeamObj.stadiumName === 'string' &&
        legacyTeamObj.stadiumName.trim()
          ? legacyTeamObj.stadiumName
          : undefined);
      team.parkFactors = lookupBallparkFactors(bpName);
      migrated = true;
    }

    if (!Array.isArray(team.roster)) {
      team.roster = [];
      migrated = true;
    }
    if (!Array.isArray(team.minorRoster)) {
      team.minorRoster = [];
      migrated = true;
    }
    if (!Array.isArray(team.recentResults)) {
      team.recentResults = [];
    }
    team.wins = Math.max(0, Math.round(safeFiniteNum(team.wins, 0)));
    team.losses = Math.max(0, Math.round(safeFiniteNum(team.losses, 0)));
    team.runsScored = Math.max(
      0,
      Math.round(safeFiniteNum(team.runsScored, 0)),
    );
    team.runsAllowed = Math.max(
      0,
      Math.round(safeFiniteNum(team.runsAllowed, 0)),
    );
    team.streakCount = Math.max(
      0,
      Math.round(safeFiniteNum(team.streakCount, 0)),
    );

    const pal = getTeamPaletteById(team.id);
    team.primaryColor = pal.primaryColor;
    team.secondaryColor = pal.secondaryColor;
    team.accentColor = pal.accentColor;
    team.heroFrom = pal.heroFrom;
    team.heroTo = pal.heroTo;
    team.badgeBg = pal.badgeBg;
    team.badgeText = pal.badgeText;
    team.monogram = pal.monogram;

    for (const p of team.roster) {
      if (
        backfillPlayerFields(
          p,
          team.id,
          'PLB',
          candidate.year,
          candidate.currentDayIndex,
        )
      ) {
        migrated = true;
      }
      if (p.draftInfo?.draftedTeamId) {
        const draftBp = getFranchiseBlueprintById(p.draftInfo.draftedTeamId);
        if (draftBp) p.draftInfo.draftedBy = draftBp.code;
      }
    }
    for (const mp of team.minorRoster) {
      if (
        backfillPlayerFields(
          mp,
          team.id,
          'MILB',
          candidate.year,
          candidate.currentDayIndex,
        )
      ) {
        migrated = true;
      }
      if (mp.draftInfo?.draftedTeamId) {
        const draftBp = getFranchiseBlueprintById(mp.draftInfo.draftedTeamId);
        if (draftBp) mp.draftInfo.draftedBy = draftBp.code;
      }
    }

    if (ensureTeamLineupAndRotation(team)) {
      migrated = true;
    }
    if (!team.defensiveAssignments) {
      migrated = true;
    }
  }

  for (const fa of candidate.freeAgents) {
    if (
      backfillPlayerFields(
        fa,
        'FA',
        'FA',
        candidate.year,
        candidate.currentDayIndex,
      )
    ) {
      migrated = true;
    }
  }
  for (const pr of candidate.draft.prospects) {
    if (
      backfillPlayerFields(
        pr,
        'DRAFT',
        'DRAFT',
        candidate.year,
        candidate.currentDayIndex,
      )
    ) {
      migrated = true;
    }
  }

  // Migrate legacy All-Star fields
  if (candidate.allStar) {
    const asLegacy = candidate.allStar as unknown as Record<string, unknown>;
    if (!Array.isArray(candidate.allStar.eastSelections)) {
      candidate.allStar.eastSelections = Array.isArray(asLegacy.nlSelections)
        ? (asLegacy.nlSelections as typeof candidate.allStar.eastSelections)
        : [];
      migrated = true;
    }
    if (!Array.isArray(candidate.allStar.westSelections)) {
      candidate.allStar.westSelections = Array.isArray(asLegacy.alSelections)
        ? (asLegacy.alSelections as typeof candidate.allStar.westSelections)
        : [];
      migrated = true;
    }
    delete asLegacy.nlSelections;
    delete asLegacy.alSelections;

    const hostBp = getFranchiseBlueprintById(candidate.allStar.hostTeamId);
    if (hostBp) {
      candidate.allStar.hostBallpark = hostBp.ballpark;
    }
    for (const entry of [
      ...candidate.allStar.eastSelections,
      ...candidate.allStar.westSelections,
    ]) {
      const entryBp = getFranchiseBlueprintById(entry.teamId);
      if (entryBp) entry.teamCode = entryBp.code;
      else if (entry.teamCode) {
        entry.teamCode = migrateLegacyCode(entry.teamCode) ?? entry.teamCode;
      }
    }
    if (candidate.allStar.mvpTeamCode) {
      candidate.allStar.mvpTeamCode =
        migrateLegacyCode(candidate.allStar.mvpTeamCode) ??
        candidate.allStar.mvpTeamCode;
    }
    if (candidate.allStar.game) {
      if (candidate.allStar.game.awayTeamId === 'as_al') {
        candidate.allStar.game.awayTeamId = 'as_west';
      } else if (candidate.allStar.game.awayTeamId === 'as_nl') {
        candidate.allStar.game.awayTeamId = 'as_east';
      }
      if (candidate.allStar.game.homeTeamId === 'as_nl') {
        candidate.allStar.game.homeTeamId = 'as_east';
      } else if (candidate.allStar.game.homeTeamId === 'as_al') {
        candidate.allStar.game.homeTeamId = 'as_west';
      }
      if (candidate.allStar.game.boxScore) {
        const box = candidate.allStar.game.boxScore;
        box.scoringPlays = (box.scoringPlays ?? []).map(
          (pl) => migrateLegacyLeagueText(pl) ?? pl,
        );
        for (const bl of [
          ...(box.awayBatting ?? []),
          ...(box.homeBatting ?? []),
        ]) {
          if (bl.teamCode) bl.teamCode = migrateLegacyCode(bl.teamCode);
        }
        for (const pl of [
          ...(box.awayPitching ?? []),
          ...(box.homePitching ?? []),
        ]) {
          if (pl.teamCode) pl.teamCode = migrateLegacyCode(pl.teamCode);
        }
      }
    }
  }

  // Migrate legacy Postseason bracket fields
  if (candidate.postseason) {
    const psLegacy = candidate.postseason as unknown as Record<string, unknown>;
    if (!Array.isArray(candidate.postseason.eastSeeds)) {
      candidate.postseason.eastSeeds = Array.isArray(psLegacy.nlSeeds)
        ? (psLegacy.nlSeeds as string[])
        : [];
      migrated = true;
    }
    if (!Array.isArray(candidate.postseason.westSeeds)) {
      candidate.postseason.westSeeds = Array.isArray(psLegacy.alSeeds)
        ? (psLegacy.alSeeds as string[])
        : [];
      migrated = true;
    }
    delete psLegacy.nlSeeds;
    delete psLegacy.alSeeds;

    if (Array.isArray(candidate.postseason.series)) {
      for (const s of candidate.postseason.series) {
        s.id = migrateLegacySeriesId(s.id) ?? s.id;
        const rawLg = s.league as string;
        if (rawLg === 'MLB' || rawLg === 'PLB') {
          s.league = 'PLB';
        } else {
          s.league = migrateLeagueVal(s.league);
        }
        s.label = migrateLegacyLeagueText(s.label) ?? s.label;
      }
    }
  }

  // Migrate postseason series IDs/labels on scheduled games
  if (candidate.games) {
    for (const g of Object.values(candidate.games)) {
      if (!g) continue;
      if (g.seriesId) g.seriesId = migrateLegacySeriesId(g.seriesId);
      if (g.seriesLabel) {
        g.seriesLabel = migrateLegacyLeagueText(g.seriesLabel);
      }
    }
  }

  if (Array.isArray(candidate.draft?.picks)) {
    for (const pk of candidate.draft.picks) {
      const pickBp = getFranchiseBlueprintById(pk.teamId);
      if (pickBp) pk.teamCode = pickBp.code;
      if (pk.originalTeamId) {
        const origBp = getFranchiseBlueprintById(pk.originalTeamId);
        if (origBp) pk.originalTeamCode = origBp.code;
      }
    }
  }

  if (Array.isArray(candidate.completedTrades)) {
    for (const tr of candidate.completedTrades) {
      const uBp = getFranchiseBlueprintById(tr.userTeamId);
      if (uBp) tr.userTeamCode = uBp.code;
      const pBp = getFranchiseBlueprintById(tr.partnerTeamId);
      if (pBp) tr.partnerTeamCode = pBp.code;
      for (const asset of [
        ...(tr.userSent ?? []),
        ...(tr.userReceived ?? []),
      ]) {
        if (asset.label) {
          asset.label = migrateLegacyLeagueText(asset.label) ?? asset.label;
        }
        if ((asset.level as string) === 'MLB') {
          asset.level = 'PLB';
          migrated = true;
        }
      }
      if (tr.gmQuote) {
        tr.gmQuote = migrateLegacyLeagueText(tr.gmQuote) ?? tr.gmQuote;
      }
    }
  }

  if (Array.isArray(candidate.seasonHistory)) {
    for (const h of candidate.seasonHistory) {
      const hLegacy = h as unknown as Record<string, unknown>;
      if (!h.eastMvp && hLegacy.nlMvp) {
        h.eastMvp = hLegacy.nlMvp as typeof h.eastMvp;
        migrated = true;
      }
      if (!h.westMvp && hLegacy.alMvp) {
        h.westMvp = hLegacy.alMvp as typeof h.westMvp;
        migrated = true;
      }
      if (!h.eastCyYoung && hLegacy.nlCyYoung) {
        h.eastCyYoung = hLegacy.nlCyYoung as typeof h.eastCyYoung;
        migrated = true;
      }
      if (!h.westCyYoung && hLegacy.alCyYoung) {
        h.westCyYoung = hLegacy.alCyYoung as typeof h.westCyYoung;
        migrated = true;
      }
      delete hLegacy.nlMvp;
      delete hLegacy.alMvp;
      delete hLegacy.nlCyYoung;
      delete hLegacy.alCyYoung;

      const champBp = getFranchiseBlueprintById(h.champion?.teamId);
      if (champBp && h.champion) {
        h.champion.teamName = `${champBp.city} ${champBp.mascot}`;
        h.champion.abbr = champBp.code;
      }
      const runBp = getFranchiseBlueprintById(h.runnerUp?.teamId);
      if (runBp && h.runnerUp) {
        h.runnerUp.teamName = `${runBp.city} ${runBp.mascot}`;
        h.runnerUp.abbr = runBp.code;
      }
      const userBp = getFranchiseBlueprintById(h.userFinish?.teamId);
      if (h.userFinish) {
        if (userBp) {
          h.userFinish.teamName = `${userBp.city} ${userBp.mascot}`;
          h.userFinish.abbr = userBp.code;
          h.userFinish.league = userBp.league;
          h.userFinish.division = userBp.division;
        } else {
          h.userFinish.league = migrateLeagueVal(h.userFinish.league);
          h.userFinish.division = migrateDivisionVal(h.userFinish.division);
        }
      }
      for (const award of [
        h.eastMvp,
        h.westMvp,
        h.eastCyYoung,
        h.westCyYoung,
      ]) {
        const aBp = getFranchiseBlueprintById(award?.teamId);
        if (aBp && award) award.teamAbbr = aBp.code;
      }
      for (const st of h.statTitles ?? []) {
        const sBp = getFranchiseBlueprintById(st.teamId);
        if (sBp) st.teamAbbr = sBp.code;
      }
    }
  }

  if (candidate.lastSimSummary) {
    candidate.lastSimSummary =
      migrateLegacyLeagueText(candidate.lastSimSummary) ??
      candidate.lastSimSummary;
  }
  if (Array.isArray(candidate.pulse?.recentEvents)) {
    for (const ev of candidate.pulse.recentEvents) {
      if (ev.summary) {
        ev.summary = migrateLegacyLeagueText(ev.summary) ?? ev.summary;
      }
    }
  }

  if (candidate.leagueRecords) {
    for (const scope of [
      candidate.leagueRecords.singleSeason,
      candidate.leagueRecords.career,
    ]) {
      if (!scope) continue;
      for (const list of Object.values(scope)) {
        if (!Array.isArray(list)) continue;
        for (const rec of list) {
          const rBp = getFranchiseBlueprintById(rec.teamId);
          if (rBp) rec.teamAbbr = rBp.code;
        }
      }
    }
  }

  if (Array.isArray(candidate.hallOfFame)) {
    for (const ind of candidate.hallOfFame) {
      const hBp = getFranchiseBlueprintById(ind.primaryTeamId);
      if (hBp) {
        ind.primaryTeamName = `${hBp.city} ${hBp.mascot}`;
        ind.primaryTeamAbbr = hBp.code;
      }
    }
  }

  // Run full subsystem hydration pipeline cleanly inside try/catch guards
  try {
    let hydrated = normalizeLegacyMinorLeagueData(candidate);
    hydrated = hydrateSeasonStaffAndInjuries(hydrated);

    // Deterministic idempotent backfill of `movement` on legacy-save pitchers ONLY
    // (never touches hitters, never recomputes `overall`, never breaks Schema v12).
    for (const team of Object.values(hydrated.teams ?? {})) {
      if (!team) continue;
      for (const p of team.roster ?? []) {
        if (hydratePitcherMovementOnPlayer(p)) migrated = true;
      }
      for (const mp of team.minorRoster ?? []) {
        if (hydratePitcherMovementOnPlayer(mp)) migrated = true;
      }
    }
    for (const fa of hydrated.freeAgents ?? []) {
      if (hydratePitcherMovementOnPlayer(fa)) migrated = true;
    }
    for (const pr of hydrated.draft?.prospects ?? []) {
      if (hydratePitcherMovementOnPlayer(pr)) migrated = true;
    }

    hydrated = hydrateSeasonHistoryAndRecords(hydrated);
    hydrated = hydrateSeasonDefense(hydrated);
    hydrated = migrateLegacyDraftDay(hydrated);
    hydrated = hydrateDraftProspectScouting(hydrated);
    hydrated = hydrateSeasonTradesAndPicks(hydrated);
    hydrated = hydrateBallparkState(hydrated);
    const gmHydrateMeta: {healed?: boolean} = {};
    hydrated = hydrateSeasonGMProfile(hydrated, gmHydrateMeta);
    if (gmHydrateMeta.healed) {
      migrated = true;
    }
    hydrated = hydrateSeasonDilemmaState(hydrated);
    hydrated = hydrateSeasonMVPVoterPanel(hydrated);
    hydrated = hydrateSeasonFanSentiment(hydrated);
    hydrated = hydrateSeasonHitterStats(hydrated);
    hydrated = hydrateSeasonPitcherStats(hydrated);
    hydrated = hydrateSeasonLeagueWire(hydrated);
    hydrated = migrateLegacyAllStarAndTradeDeadline(hydrated);
    hydrated = hydrateSeasonAiManager(hydrated);
    hydrated = hydrateSeasonBullpenFatigue(hydrated);
    hydrated = hydrateStaffInsights(hydrated);
    hydrated = hydrateWeeklyDevReports(hydrated);
    hydrated = hydrateLeagueAwards(hydrated);

    // Final defensive & rotation sync pass for all clubs
    for (const team of Object.values(hydrated.teams ?? {})) {
      if (team?.roster?.length) {
        if (normalizeLegacyRotationOrder(team)) {
          migrated = true;
        }
        syncTeamDefensiveAssignments(team);
      }
    }

    hydrated.schemaVersion = SCHEMA_VERSION;

    return {
      season: hydrated,
      migrated,
      schemaVersionBefore,
      extractedSaveName,
    };
  } catch {
    return {
      season: null,
      migrated: false,
      errorMessage:
        'Save data could not be migrated safely because required fields were corrupted.',
    };
  }
}

export function validateAndHydrateSeason(parsed: unknown): SeasonState | null {
  return hydrateFranchiseState(parsed).season;
}

export const hydrateLeagueState = hydrateFranchiseState;

// ============================================================================
// SLOT METADATA, FORMATTING & STORAGE OPERATIONS
// ============================================================================

export function formatShortDateLabel(dateStr?: string): string {
  if (!dateStr) return 'Apr 1';
  const parts = dateStr.split('-').map(Number);
  const y = parts[0] || 2026;
  const m = (parts[1] || 4) - 1;
  const d = parts[2] || 1;
  const dt = new Date(y, m, d);
  if (Number.isNaN(dt.getTime())) return dateStr;
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function formatClockTime(msOrIso?: number | string | null): string {
  if (msOrIso === null || msOrIso === undefined) return 'Not saved yet';
  try {
    const dt =
      typeof msOrIso === 'number' ? new Date(msOrIso) : new Date(msOrIso);
    if (Number.isNaN(dt.getTime())) return 'Recently';
    return dt.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return 'Recently';
  }
}

export function computeSeasonPhaseLabel(state: SeasonState): string {
  if (state.phase === 'OFFSEASON') {
    const wk = Math.min(
      8,
      Math.max(1, state.offseasonWeek ?? Math.ceil((state.offseasonDay ?? 1) / 7)),
    );
    return `Off-Season · Wk ${wk}/8`;
  }
  if (state.phase === 'COMPLETED') {
    return 'Season Final';
  }
  if (state.phase === 'POSTSEASON') {
    return 'Postseason';
  }
  const activeDay =
    state.calendarDays[state.currentDayIndex] ??
    state.calendarDays[state.calendarDays.length - 1];
  if (activeDay?.isAllStarDay || activeDay?.isAllStarBreak) {
    return 'All-Star Break';
  }
  if (activeDay?.isDraftDay || state.draft?.status === 'ACTIVE') {
    return 'Draft Day';
  }
  return 'Regular Season';
}

export function countUserChampionships(state: SeasonState): number {
  const gmSeasons = state.gmProfile?.careerSeasons;
  if (Array.isArray(gmSeasons) && gmSeasons.length > 0) {
    return gmSeasons.filter((s) => s.wonChampionship).length;
  }
  const archived = Array.isArray(state.seasonHistory) ? state.seasonHistory : [];
  let titles = archived.filter(
    (entry) => entry?.champion?.teamId === state.userTeamId,
  ).length;
  if (
    state.phase === 'COMPLETED' &&
    state.seasonArchivedYear !== state.year &&
    state.postseason?.championTeamId === state.userTeamId
  ) {
    titles += 1;
  }
  return titles;
}

export function buildSlotMetadata(
  slotId: SaveSlotId,
  state: SeasonState,
  saveName: string,
  lastSavedAt = new Date().toISOString(),
  options?: {
    storageBackend?: 'indexeddb' | 'localstorage';
    migrated?: boolean;
  },
): SaveSlotMetadata {
  const team = state.teams[state.userTeamId] ?? Object.values(state.teams)[0];
  const activeDay =
    state.calendarDays[state.currentDayIndex] ??
    state.calendarDays[state.calendarDays.length - 1];
  const teamName = team ? `${team.city} ${team.mascot}` : 'Unknown Club';

  const pal = resolveTeamPalette(team);
  return {
    slotId,
    saveName: sanitizeSaveName(
      saveName,
      team ? defaultSaveNameForClub(team.city, team.mascot) : `Slot ${slotId}`,
    ),
    teamId: team?.id ?? state.userTeamId,
    teamName,
    teamAbbr: team?.code ?? 'PLB',
    primaryColor: pal.primaryColor,
    secondaryColor: pal.secondaryColor,
    accentColor: pal.accentColor,
    badgeBg: pal.badgeBg,
    badgeText: pal.badgeText,
    monogram: pal.monogram,
    seasonYear: typeof state.year === 'number' ? state.year : SEASON_YEAR,
    currentDateLabel: formatShortDateLabel(activeDay?.dateStr),
    phaseLabel: computeSeasonPhaseLabel(state),
    wins: team?.wins ?? 0,
    losses: team?.losses ?? 0,
    championships: countUserChampionships(state),
    schemaVersion: SCHEMA_VERSION,
    lastSavedAt,
    ...(options?.storageBackend ? {storageBackend: options.storageBackend} : {}),
    ...(typeof options?.migrated === 'boolean'
      ? {migrated: options.migrated}
      : {}),
  };
}

function writeIndexToStorage(index: SaveSlotIndex): {
  ok: boolean;
  errorCode?: SaveStorageErrorCode;
  errorMessage?: string;
} {
  const str = safeJsonStringify(index);
  if (!str.ok || !str.json) {
    return {
      ok: false,
      errorCode: 'serialize_error',
      errorMessage: SERIALIZE_ERROR_MESSAGE,
    };
  }
  return safeStorageSet(SLOT_INDEX_STORAGE_KEY, str.json);
}

function writeSeasonPayloadWithFallback(
  slotId: SaveSlotId,
  state: SeasonState,
): {
  ok: boolean;
  errorCode?: SaveStorageErrorCode;
  errorMessage?: string;
} {
  const key = getSlotStorageKey(slotId);
  const stamped: SeasonState = {
    ...state,
    schemaVersion: SCHEMA_VERSION,
  };

  // Pass 0: Full fidelity save
  const fullJson = safeJsonStringify(stamped);
  if (!fullJson.ok || !fullJson.json) {
    return {
      ok: false,
      errorCode: 'serialize_error',
      errorMessage: SERIALIZE_ERROR_MESSAGE,
    };
  }
  const pass0 = safeStorageSet(key, fullJson.json);
  if (pass0.ok) return {ok: true};
  if (pass0.errorCode !== 'quota_exceeded') return pass0;

  // Pass 1: Trim non-user, non-postseason box scores when storage is tight
  const lean = safeCloneUnknown(stamped);
  if (lean) {
    Object.values(lean.games ?? {}).forEach((g) => {
      if (
        g.boxScore &&
        !g.isPostseason &&
        g.awayTeamId !== lean.userTeamId &&
        g.homeTeamId !== lean.userTeamId
      ) {
        delete g.boxScore;
      }
    });
    const leanJson = safeJsonStringify(lean);
    if (leanJson.ok && leanJson.json) {
      const pass1 = safeStorageSet(key, leanJson.json);
      if (pass1.ok) return {ok: true};
      if (pass1.errorCode !== 'quota_exceeded') return pass1;
    }
  }

  // Pass 2: Trim older box scores & bulky recent event logs
  const ultraLean = safeCloneUnknown(stamped);
  if (ultraLean) {
    const cutoff = Math.max(0, ultraLean.currentDayIndex - 3);
    Object.values(ultraLean.games ?? {}).forEach((g) => {
      if (g.boxScore && !g.isPostseason && g.dayIndex < cutoff) {
        delete g.boxScore;
      }
    });
    if (ultraLean.pulse && Array.isArray(ultraLean.pulse.recentEvents)) {
      ultraLean.pulse.recentEvents = ultraLean.pulse.recentEvents.slice(0, 25);
    }
    if (ultraLean.leagueWire) {
      ultraLean.leagueWire.items = ultraLean.leagueWire.items.slice(0, 30);
      ultraLean.leagueWire.powerRankingsHistory =
        ultraLean.leagueWire.powerRankingsHistory.slice(0, 4);
    }
    if (Array.isArray(ultraLean.weeklyDevReports)) {
      ultraLean.weeklyDevReports = ultraLean.weeklyDevReports.slice(0, 6);
    }
    Object.values(ultraLean.teams ?? {}).forEach((t) => {
      if (
        t.ballparkState &&
        Array.isArray(t.ballparkState.recentHomeGames) &&
        t.id !== ultraLean.userTeamId
      ) {
        t.ballparkState.recentHomeGames =
          t.ballparkState.recentHomeGames.slice(0, 5);
      }
    });
    const ultraJson = safeJsonStringify(ultraLean);
    if (ultraJson.ok && ultraJson.json) {
      const pass2 = safeStorageSet(key, ultraJson.json);
      if (pass2.ok) return {ok: true};
      return pass2;
    }
  }

  return {
    ok: false,
    errorCode: 'quota_exceeded',
    errorMessage: QUOTA_EXCEEDED_MESSAGE,
  };
}

function isValidSlotMetadata(
  raw: unknown,
  expectedId: SaveSlotId,
): raw is SaveSlotMetadata {
  if (!raw || typeof raw !== 'object') return false;
  const m = raw as Partial<SaveSlotMetadata>;
  return (
    typeof m.saveName === 'string' &&
    typeof m.teamId === 'string' &&
    typeof m.teamName === 'string' &&
    typeof m.teamAbbr === 'string' &&
    typeof m.seasonYear === 'number' &&
    typeof m.wins === 'number' &&
    typeof m.losses === 'number' &&
    (m.slotId === expectedId || m.slotId === undefined)
  );
}

function inspectSingleSlotPayloadHealth(slotId: SaveSlotId): {
  status: 'empty' | 'ok' | 'corrupted';
  parsed?: unknown;
} {
  const read = safeStorageGet(getSlotStorageKey(slotId));
  if (!read.ok || read.value === null) {
    return {status: 'empty'};
  }
  const parsedRes = safeJsonParse(read.value);
  if (!parsedRes.ok) {
    return {status: 'corrupted'};
  }
  const {rawState} = unwrapBackupPayload(parsedRes.data);
  if (!isMinimumValidFranchiseObject(rawState)) {
    return {status: 'corrupted'};
  }
  return {status: 'ok', parsed: parsedRes.data};
}

/**
 * Inspects all 5 save slots safely inside try/catch to detect any unreadable or
 * corrupted raw JSON entries without ever crashing or blocking healthy slots.
 */
export function inspectSaveSlotHealth(
  index?: SaveSlotIndex,
): CorruptedSlotMap {
  const corrupted = createEmptyCorruptedMap();
  for (const id of SAVE_SLOT_IDS) {
    // When IndexedDB is primary, trust IndexedDB-backed index entries synchronously;
    // async startup health verification (`verifyIndexedDBSlotsHealthAsync`) validates their payloads.
    if (USE_INDEXEDDB_PRIMARY && index?.[id]?.storageBackend === 'indexeddb') {
      continue;
    }
    const check = inspectSingleSlotPayloadHealth(id);
    if (check.status === 'corrupted') {
      corrupted[id] = true;
    } else if (check.status === 'empty' && index && index[id] !== null) {
      // Metadata points to a missing localStorage slot payload -> mark corrupted so user can clear or import backup
      corrupted[id] = true;
    }
  }
  return corrupted;
}

function normalizeSlotMetadataEntry(
  entry: SaveSlotMetadata,
  id: SaveSlotId,
): SaveSlotMetadata {
  const canon = getFranchiseBlueprintById(entry.teamId);
  const pal = getTeamPaletteById(entry.teamId);
  return {
    ...entry,
    slotId: id,
    teamName: canon ? `${canon.city} ${canon.mascot}` : entry.teamName,
    teamAbbr: canon
      ? canon.code
      : entry.teamAbbr === 'MLB'
        ? 'PLB'
        : entry.teamAbbr,
    primaryColor: pal.primaryColor,
    secondaryColor: pal.secondaryColor,
    accentColor: pal.accentColor,
    badgeBg: pal.badgeBg,
    badgeText: pal.badgeText,
    monogram: pal.monogram,
    currentDateLabel: entry.currentDateLabel || 'Apr 1',
    phaseLabel: entry.phaseLabel || 'Regular Season',
    championships:
      typeof entry.championships === 'number' ? entry.championships : 0,
    lastSavedAt: entry.lastSavedAt || new Date().toISOString(),
  };
}

/**
 * Loads the 5-slot metadata index AND per-slot corruption health map safely (synchronously).
 * When `USE_INDEXEDDB_PRIMARY` is true, slots marked `storageBackend: 'indexeddb'` trust
 * their index metadata synchronously and are validated asynchronously by
 * `verifyIndexedDBSlotsHealthAsync()` so startup is instant and never false-flags IDB-only slots.
 * Never throws even if browser storage is restricted or raw JSON is corrupted.
 */
export function loadSaveSlotIndexWithHealth(): {
  index: SaveSlotIndex;
  corruptedSlots: CorruptedSlotMap;
} {
  const empty = createEmptySlotIndex();
  const corruptedSlots = createEmptyCorruptedMap();

  const rawIndexRead = safeStorageGet(SLOT_INDEX_STORAGE_KEY);
  if (!rawIndexRead.ok) {
    return {index: empty, corruptedSlots};
  }

  if (rawIndexRead.value !== null) {
    const parsedIndexRes = safeJsonParse<Record<string, unknown>>(
      rawIndexRead.value,
    );
    const result = createEmptySlotIndex();

    if (
      parsedIndexRes.ok &&
      parsedIndexRes.data &&
      typeof parsedIndexRes.data === 'object'
    ) {
      for (const id of SAVE_SLOT_IDS) {
        const entry = parsedIndexRes.data[String(id)];

        // IndexedDB-primary slots trust their localStorage index entry synchronously;
        // full integrity verification runs asynchronously via `verifyIndexedDBSlotsHealthAsync`.
        if (
          USE_INDEXEDDB_PRIMARY &&
          isValidSlotMetadata(entry, id) &&
          entry.storageBackend === 'indexeddb'
        ) {
          result[id] = normalizeSlotMetadataEntry(entry, id);
          continue;
        }

        const health = inspectSingleSlotPayloadHealth(id);

        if (health.status === 'corrupted') {
          corruptedSlots[id] = true;
          result[id] = null;
          continue;
        }

        if (isValidSlotMetadata(entry, id)) {
          if (health.status === 'empty') {
            corruptedSlots[id] = true;
            result[id] = null;
            continue;
          }
          result[id] = normalizeSlotMetadataEntry(entry, id);
        } else if (health.status === 'ok' && health.parsed) {
          // Recover orphaned valid localStorage slot payload cleanly
          const hydrated = hydrateFranchiseState(health.parsed);
          if (hydrated.season) {
            const team = hydrated.season.teams[hydrated.season.userTeamId];
            result[id] = buildSlotMetadata(
              id,
              hydrated.season,
              hydrated.extractedSaveName ??
                (team
                  ? defaultSaveNameForClub(team.city, team.mascot)
                  : `Slot ${id}`),
              undefined,
              {storageBackend: 'localstorage'},
            );
          } else {
            corruptedSlots[id] = true;
          }
        }
      }
      return {index: result, corruptedSlots};
    }

    // Index JSON itself was corrupted: rebuild gracefully by scanning localStorage slots 1..5 individually
    for (const id of SAVE_SLOT_IDS) {
      const health = inspectSingleSlotPayloadHealth(id);
      if (health.status === 'corrupted') {
        corruptedSlots[id] = true;
      } else if (health.status === 'ok' && health.parsed) {
        const hydrated = hydrateFranchiseState(health.parsed);
        if (hydrated.season) {
          const team = hydrated.season.teams[hydrated.season.userTeamId];
          result[id] = buildSlotMetadata(
            id,
            hydrated.season,
            hydrated.extractedSaveName ??
              (team
                ? defaultSaveNameForClub(team.city, team.mascot)
                : `Slot ${id}`),
            undefined,
            {storageBackend: 'localstorage'},
          );
        } else {
          corruptedSlots[id] = true;
        }
      }
    }
    writeIndexToStorage(result);
    return {index: result, corruptedSlots};
  }

  // No 5-slot index yet — check if any individual localStorage slot keys exist
  let foundAnyDirect = false;
  const recovered = createEmptySlotIndex();
  for (const id of SAVE_SLOT_IDS) {
    const health = inspectSingleSlotPayloadHealth(id);
    if (health.status === 'corrupted') {
      corruptedSlots[id] = true;
      foundAnyDirect = true;
    } else if (health.status === 'ok' && health.parsed) {
      const hydrated = hydrateFranchiseState(health.parsed);
      if (hydrated.season) {
        const team = hydrated.season.teams[hydrated.season.userTeamId];
        recovered[id] = buildSlotMetadata(
          id,
          hydrated.season,
          hydrated.extractedSaveName ??
            (team
              ? defaultSaveNameForClub(team.city, team.mascot)
              : `Slot ${id}`),
          undefined,
          {storageBackend: 'localstorage'},
        );
        foundAnyDirect = true;
      } else {
        corruptedSlots[id] = true;
        foundAnyDirect = true;
      }
    }
  }
  if (foundAnyDirect) {
    writeIndexToStorage(recovered);
    return {index: recovered, corruptedSlots};
  }

  // Legacy single-save migration:
  // When `USE_INDEXEDDB_PRIMARY` is true, do NOT write full payloads synchronously into localStorage;
  // `migrateLocalStorageSlotsToIndexedDBAsync()` migrates legacy single-slot saves directly into IndexedDB.
  if (!USE_INDEXEDDB_PRIMARY) {
    for (const legacyKey of LEGACY_STORAGE_KEYS) {
      const legacyRead = safeStorageGet(legacyKey);
      if (!legacyRead.ok || !legacyRead.value) continue;
      const parsedLegacy = safeJsonParse(legacyRead.value);
      if (!parsedLegacy.ok) continue;
      const hydratedRes = hydrateFranchiseState(parsedLegacy.data);
      if (hydratedRes.season) {
        const team = hydratedRes.season.teams[hydratedRes.season.userTeamId];
        const defaultName = team
          ? defaultSaveNameForClub(team.city, team.mascot)
          : 'Migrated Franchise';
        const migratedMeta = buildSlotMetadata(
          1,
          hydratedRes.season,
          defaultName,
          undefined,
          {storageBackend: 'localstorage'},
        );
        const written = writeSeasonPayloadWithFallback(1, hydratedRes.season);
        if (written.ok) {
          const migratedIndex: SaveSlotIndex = {
            ...empty,
            1: migratedMeta,
          };
          writeIndexToStorage(migratedIndex);
          return {index: migratedIndex, corruptedSlots};
        }
      }
    }
  }

  writeIndexToStorage(empty);
  return {index: empty, corruptedSlots};
}

export function loadSaveSlotIndex(): SaveSlotIndex {
  return loadSaveSlotIndexWithHealth().index;
}

/**
 * @deprecated Synchronous `localStorage`-only fallback/legacy wrapper.
 * NEVER invoke for IndexedDB-backed slots when `USE_INDEXEDDB_PRIMARY === true` —
 * use `loadSeasonSlotSafeAsync(slotId)` instead.
 */
export function loadSeasonSlotSafe(slotId: SaveSlotId): LoadSlotResult {
  const read = safeStorageGet(getSlotStorageKey(slotId));
  if (!read.ok) {
    return {
      ok: false,
      season: null,
      migrated: false,
      corrupted: false,
      storageBackend: 'localstorage',
      errorMessage: STORAGE_UNAVAILABLE_MESSAGE,
    };
  }
  if (read.value === null) {
    return {
      ok: false,
      season: null,
      migrated: false,
      corrupted: true,
      storageBackend: 'localstorage',
      errorMessage: `Save data in Slot #${slotId} is missing or unreadable.`,
    };
  }
  const parsedRes = safeJsonParse(read.value);
  if (!parsedRes.ok) {
    return {
      ok: false,
      season: null,
      migrated: false,
      corrupted: true,
      storageBackend: 'localstorage',
      errorMessage: `Slot #${slotId} contains corrupted JSON data.`,
    };
  }
  const hydrated = hydrateFranchiseState(parsedRes.data);
  if (!hydrated.season) {
    return {
      ok: false,
      season: null,
      migrated: false,
      corrupted: true,
      storageBackend: 'localstorage',
      errorMessage:
        hydrated.errorMessage ??
        `Slot #${slotId} could not be restored cleanly.`,
    };
  }
  return {
    ok: true,
    season: hydrated.season,
    migrated: hydrated.migrated,
    corrupted: false,
    schemaVersionBefore: hydrated.schemaVersionBefore,
    storageBackend: 'localstorage',
  };
}

/**
 * @deprecated Synchronous `localStorage`-only legacy wrapper.
 * Use `loadSeasonSlotSafeAsync(slotId)` instead.
 */
export function loadSeasonFromSlot(slotId: SaveSlotId): SeasonState | null {
  return loadSeasonSlotSafe(slotId).season;
}

/**
 * @deprecated Synchronous `localStorage`-only fallback/legacy wrapper.
 * NEVER invoke for IndexedDB-backed slots when `USE_INDEXEDDB_PRIMARY === true` —
 * use `saveSeasonToSlotAsync(slotId, state, saveName)` instead.
 */
export function saveSeasonToSlot(
  slotId: SaveSlotId,
  state: SeasonState,
  saveName: string,
): SaveOperationResult {
  const currentIndex = loadSaveSlotIndex();
  const savedAt = Date.now();
  const savedAtIso = new Date(savedAt).toISOString();
  const meta = buildSlotMetadata(slotId, state, saveName, savedAtIso, {
    storageBackend: 'localstorage',
  });

  const payloadWrite = writeSeasonPayloadWithFallback(slotId, state);
  if (!payloadWrite.ok) {
    return {
      ok: false,
      index: currentIndex,
      storageBackend: 'localstorage',
      errorCode: payloadWrite.errorCode ?? 'unavailable',
      errorMessage: payloadWrite.errorMessage ?? STORAGE_UNAVAILABLE_MESSAGE,
    };
  }

  const nextIndex: SaveSlotIndex = {
    ...currentIndex,
    [slotId]: meta,
  };
  const indexWrite = writeIndexToStorage(nextIndex);
  if (!indexWrite.ok) {
    return {
      ok: false,
      index: currentIndex,
      storageBackend: 'localstorage',
      errorCode: indexWrite.errorCode ?? 'unavailable',
      errorMessage: indexWrite.errorMessage ?? STORAGE_UNAVAILABLE_MESSAGE,
    };
  }

  return {
    ok: true,
    savedAt,
    savedAtIso,
    index: nextIndex,
    meta,
    storageBackend: 'localstorage',
  };
}

export function renameSaveSlot(
  slotId: SaveSlotId,
  newName: string,
): SaveSlotIndex {
  const index = loadSaveSlotIndex();
  const existing = index[slotId];
  if (!existing) return index;
  const cleaned = sanitizeSaveName(newName, existing.saveName);
  const nextIndex: SaveSlotIndex = {
    ...index,
    [slotId]: {
      ...existing,
      saveName: cleaned,
    },
  };
  writeIndexToStorage(nextIndex);
  return nextIndex;
}

export function deleteSaveSlot(slotId: SaveSlotId): SaveSlotIndex {
  safeStorageRemove(getSlotStorageKey(slotId));
  const index = loadSaveSlotIndex();
  const nextIndex: SaveSlotIndex = {
    ...index,
    [slotId]: null,
  };
  writeIndexToStorage(nextIndex);
  return nextIndex;
}

// ============================================================================
// JSON / TEXT EXPORT & IMPORT BACKUP HELPERS
// ============================================================================

export function getUtf8ByteLength(text: string): number {
  if (!text) return 0;
  try {
    if (typeof Blob !== 'undefined') {
      return new Blob([text]).size;
    }
  } catch {
    // Fall through to TextEncoder / string length
  }
  try {
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(text).length;
    }
  } catch {
    // Fall through to string length
  }
  return text.length;
}

export function formatBackupByteSize(bytes: number): string {
  const safe = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  if (safe >= 1024 * 1024) {
    return `${(safe / (1024 * 1024)).toFixed(1)} MB`;
  }
  if (safe >= 1024) {
    return `${Math.max(1, Math.round(safe / 1024))} KB`;
  }
  return `${Math.round(safe)} B`;
}

/**
 * Produces a Schema v12-compatible Compact Backup snapshot that trims bulky
 * non-essential logs (archived game box scores, inning/scoring play logs, old
 * wire/news/inbox/front-office feed history) while preserving 100% of core
 * franchise state (all 30 clubs, rosters, minors, player season/career/playoff
 * stats, contracts, staff, ballpark, finances, standings, schedule, postseason,
 * draft, GM career, season history, league records, and Hall of Fame).
 */
export function buildCompactSeasonState(state: SeasonState): SeasonState {
  const cloned = safeCloneUnknown(state);
  if (!cloned) {
    return {
      ...state,
      schemaVersion: SCHEMA_VERSION,
    };
  }

  const userTeamId = cloned.userTeamId;
  const recentUserBoxCutoff = Math.max(0, (cloned.currentDayIndex ?? 0) - 3);

  // 1. Trim archived game box scores & play-by-play / scoring logs while preserving every ScheduledGame record
  if (cloned.games && typeof cloned.games === 'object') {
    for (const game of Object.values(cloned.games)) {
      if (!game) continue;
      const legacyGame = game as unknown as Record<string, unknown>;
      if ('playByPlay' in legacyGame) delete legacyGame.playByPlay;
      if ('playLog' in legacyGame) delete legacyGame.playLog;

      const isUserGame =
        game.awayTeamId === userTeamId || game.homeTeamId === userTeamId;
      const keepBoxScore =
        Boolean(game.isPostseason) ||
        Boolean(game.isAllStar) ||
        (isUserGame && game.dayIndex >= recentUserBoxCutoff);

      if (!keepBoxScore && game.boxScore) {
        delete game.boxScore;
      } else if (
        game.boxScore &&
        !game.isPostseason &&
        !game.isAllStar &&
        Array.isArray(game.boxScore.scoringPlays) &&
        game.boxScore.scoringPlays.length > 6
      ) {
        game.boxScore.scoringPlays = game.boxScore.scoringPlays.slice(0, 6);
      }
    }
  }

  // 2. Trim verbose Front Office Log history beyond recent entries
  if (cloned.pulse && Array.isArray(cloned.pulse.recentEvents)) {
    cloned.pulse.recentEvents = cloned.pulse.recentEvents.slice(0, 20);
  }

  // 3. Trim archived League Wire / News Feed / Inbox history while preserving active/pending items
  if (cloned.leagueWire) {
    if (Array.isArray(cloned.leagueWire.items)) {
      cloned.leagueWire.items = cloned.leagueWire.items.slice(0, 20);
    }
    if (Array.isArray(cloned.leagueWire.powerRankingsHistory)) {
      cloned.leagueWire.powerRankingsHistory =
        cloned.leagueWire.powerRankingsHistory.slice(0, 2);
    }
    if (Array.isArray(cloned.leagueWire.incomingOffers)) {
      const pending = cloned.leagueWire.incomingOffers.filter(
        (o) =>
          o.status === 'PENDING' ||
          o.id === cloned.leagueWire?.activeUrgentOfferId,
      );
      const archived = cloned.leagueWire.incomingOffers
        .filter(
          (o) =>
            o.status !== 'PENDING' &&
            o.id !== cloned.leagueWire?.activeUrgentOfferId,
        )
        .slice(0, 5);
      cloned.leagueWire.incomingOffers = [...pending, ...archived];
    }
    if (Array.isArray(cloned.leagueWire.interviews)) {
      const activeOrPending = cloned.leagueWire.interviews.filter(
        (intv) =>
          intv.status === 'PENDING' ||
          intv.id === cloned.leagueWire?.activeInterviewId,
      );
      const completed = cloned.leagueWire.interviews
        .filter(
          (intv) =>
            intv.status !== 'PENDING' &&
            intv.id !== cloned.leagueWire?.activeInterviewId,
        )
        .slice(0, 5);
      cloned.leagueWire.interviews = [...activeOrPending, ...completed];
    }
    if (Array.isArray(cloned.leagueWire.injuryReturnNotifications)) {
      const activeUnread = cloned.leagueWire.injuryReturnNotifications.filter(
        (n) => !n.dismissed && !n.read,
      );
      const rest = cloned.leagueWire.injuryReturnNotifications
        .filter((n) => n.dismissed || n.read)
        .slice(0, 6);
      cloned.leagueWire.injuryReturnNotifications = [...activeUnread, ...rest];
    }
    if (Array.isArray(cloned.leagueWire.expiringContractsNotifications)) {
      cloned.leagueWire.expiringContractsNotifications =
        cloned.leagueWire.expiringContractsNotifications.slice(0, 4);
    }
  }

  // 4. Trim older coach insights & weekly dev reports while keeping unread/recent entries
  if (Array.isArray(cloned.staffInsights)) {
    const unreadActive = cloned.staffInsights.filter(
      (ins) => !ins.dismissed && !ins.read,
    );
    const otherInsights = cloned.staffInsights
      .filter((ins) => ins.dismissed || ins.read)
      .slice(0, 8);
    cloned.staffInsights = [...unreadActive, ...otherInsights];
  }
  if (Array.isArray(cloned.weeklyDevReports)) {
    cloned.weeklyDevReports = cloned.weeklyDevReports.slice(0, 4);
  }

  // 5. Trim old resolved dilemma log history (preserving active dilemma, follow-ups & reputation counters)
  if (cloned.dilemmaState && Array.isArray(cloned.dilemmaState.history)) {
    cloned.dilemmaState.history = cloned.dilemmaState.history.slice(0, 12);
  }

  // 6. Trim verbose per-team recent home attendance logs (keeping all totals, facilities & ballpark state intact)
  if (cloned.teams && typeof cloned.teams === 'object') {
    for (const team of Object.values(cloned.teams)) {
      if (
        team?.ballparkState &&
        Array.isArray(team.ballparkState.recentHomeGames)
      ) {
        team.ballparkState.recentHomeGames =
          team.ballparkState.recentHomeGames.slice(
            0,
            team.id === userTeamId ? 10 : 3,
          );
      }
    }
  }

  // 7. Trim verbose GM perception log entries (preserving full contract, score & careerSeasons history)
  if (cloned.gmProfile && Array.isArray(cloned.gmProfile.perceptionLog)) {
    cloned.gmProfile.perceptionLog = cloned.gmProfile.perceptionLog.slice(
      0,
      20,
    );
  }

  cloned.schemaVersion = SCHEMA_VERSION;
  return cloned;
}

/**
 * Export sanitizer that clones state and strips ONLY redundant static or
 * recomputable metadata that hydrateFranchiseState automatically restores on
 * load:
 *  - Static club identity & color palette fields defined in FRANCHISE_BLUEPRINTS
 *    (city, mascot, code, league, division, archetype, ballpark, ballparkState.name,
 *    finances.marketTier, and the 8 palette/monogram fields)
 *  - Bulky play-by-play arrays (playByPlay / playLog) on completed games & boxScores
 * Preserves 100% of scores, standings, line scores, box scores, player season &
 * career stats, contracts, rosters, minors, staff, ballpark facilities, finances,
 * draft, GM career, history, records, Hall of Fame, and Schema v12.
 */
export function sanitizeSeasonStateForExport(
  state: SeasonState,
  options?: {compact?: boolean},
): SeasonState {
  const base = options?.compact
    ? buildCompactSeasonState(state)
    : safeCloneUnknown(state);

  if (!base) {
    return {
      ...state,
      schemaVersion: SCHEMA_VERSION,
    };
  }

  // 1. Strip static club identity & color palette descriptors restored from FRANCHISE_BLUEPRINTS
  if (base.teams && typeof base.teams === 'object') {
    for (const team of Object.values(base.teams)) {
      if (!team || typeof team !== 'object') continue;
      const exactCanon = getFranchiseBlueprintById(team.id);
      if (!exactCanon) continue;

      const mutableTeam = team as unknown as Record<string, unknown>;
      delete mutableTeam.primaryColor;
      delete mutableTeam.secondaryColor;
      delete mutableTeam.accentColor;
      delete mutableTeam.heroFrom;
      delete mutableTeam.heroTo;
      delete mutableTeam.badgeBg;
      delete mutableTeam.badgeText;
      delete mutableTeam.monogram;
      delete mutableTeam.city;
      delete mutableTeam.mascot;
      delete mutableTeam.code;
      delete mutableTeam.league;
      delete mutableTeam.division;
      delete mutableTeam.archetype;
      delete mutableTeam.ballpark;

      if (team.ballparkState && typeof team.ballparkState === 'object') {
        const mutablePark = team.ballparkState as unknown as Record<
          string,
          unknown
        >;
        delete mutablePark.name;
      }
      if (team.finances && typeof team.finances === 'object') {
        const mutableFin = team.finances as unknown as Record<string, unknown>;
        delete mutableFin.marketTier;
      }
    }
  }

  // 2. Strip bulky game-by-game play-by-play arrays from completed games & boxScores
  const stripPlayByPlayFromGame = (game: unknown) => {
    if (!game || typeof game !== 'object') return;
    const g = game as Record<string, unknown>;
    if ('playByPlay' in g) delete g.playByPlay;
    if ('playLog' in g) delete g.playLog;
    if (g.boxScore && typeof g.boxScore === 'object') {
      const box = g.boxScore as Record<string, unknown>;
      if ('playByPlay' in box) delete box.playByPlay;
      if ('playLog' in box) delete box.playLog;
    }
  };

  if (base.games && typeof base.games === 'object') {
    for (const game of Object.values(base.games)) {
      stripPlayByPlayFromGame(game);
    }
  }
  if (base.allStar?.game) {
    stripPlayByPlayFromGame(base.allStar.game);
  }

  base.schemaVersion = SCHEMA_VERSION;
  return base;
}

export function buildBackupFilename(
  clubOrSaveName: string,
  year: number,
  compact = false,
): string {
  const sanitized =
    (clubOrSaveName || 'Diamond_Ledger')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 36) || 'Diamond_Ledger';
  const safeYear = Number.isFinite(year) ? Math.round(year) : SEASON_YEAR;
  return `${sanitized}_${safeYear}${compact ? '_compact' : ''}_v${SCHEMA_VERSION}.json`;
}

export function buildBackupEnvelope(
  state: SeasonState,
  saveName: string,
  options?: {compact?: boolean},
): DiamondLedgerBackupEnvelope {
  const isCompact = Boolean(options?.compact);
  const team = state.teams[state.userTeamId] ?? Object.values(state.teams)[0];
  const canon = getFranchiseBlueprintById(team?.id ?? state.userTeamId);
  const city = team?.city || canon?.city || 'PLB';
  const mascot = team?.mascot || canon?.mascot || 'Franchise';
  const clubName = team || canon ? `${city} ${mascot}` : 'PLB Franchise';
  const cleanName = sanitizeSaveName(
    saveName,
    team || canon ? defaultSaveNameForClub(city, mascot) : 'Diamond Ledger Save',
  );
  const record = team ? `${team.wins}-${team.losses}` : '0-0';
  const sanitizedState = sanitizeSeasonStateForExport(state, {
    compact: isCompact,
  });
  return {
    app: 'DiamondLedger',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    ...(isCompact ? {compact: true} : {}),
    slotMeta: {
      name: cleanName,
      clubName,
      year: typeof state.year === 'number' ? state.year : SEASON_YEAR,
      record,
    },
    state: sanitizedState,
  };
}

export interface SerializedBackupResult {
  ok: boolean;
  json?: string;
  filename?: string;
  byteSize?: number;
  formattedSize?: string;
  sizeKb?: number;
  compact?: boolean;
  envelope?: DiamondLedgerBackupEnvelope;
  errorMessage?: string;
}

export function serializeBackupEnvelope(
  state: SeasonState,
  saveName: string,
  options?: {compact?: boolean},
): SerializedBackupResult {
  const isCompact = Boolean(options?.compact);
  const envelope = buildBackupEnvelope(state, saveName, {compact: isCompact});
  const res = safeJsonStringify(envelope);
  if (!res.ok || !res.json) {
    return {
      ok: false,
      errorMessage: res.errorMessage ?? SERIALIZE_ERROR_MESSAGE,
    };
  }
  const byteSize = getUtf8ByteLength(res.json);
  const sizeKb = Math.max(1, Math.round((byteSize / 1024) * 10) / 10);
  return {
    ok: true,
    json: res.json,
    filename: buildBackupFilename(
      envelope.slotMeta.clubName || envelope.slotMeta.name,
      envelope.slotMeta.year,
      isCompact,
    ),
    byteSize,
    formattedSize: formatBackupByteSize(byteSize),
    sizeKb,
    compact: isCompact,
    envelope,
  };
}

/**
 * Builds the complete, unstripped Schema v12 franchise save object (including
 * envelope metadata, teams/rosters, stats, staff, ballpark, history, records,
 * Hall of Fame, GM career, finances, draft, schedule, etc.) without performing
 * an unsafe deep clone, ready for `safeSerializeSchemaV12Json`.
 */
export function buildFullSchemaV12SavePayload(
  state: SeasonState,
  saveName: string,
): DiamondLedgerBackupEnvelope {
  const team = state.teams[state.userTeamId] ?? Object.values(state.teams)[0];
  const canon = getFranchiseBlueprintById(team?.id ?? state.userTeamId);
  const city = team?.city || canon?.city || 'PLB';
  const mascot = team?.mascot || canon?.mascot || 'Franchise';
  const clubName = team || canon ? `${city} ${mascot}` : 'PLB Franchise';
  const cleanName = sanitizeSaveName(
    saveName,
    team || canon ? defaultSaveNameForClub(city, mascot) : 'Diamond Ledger Save',
  );
  const record = team ? `${team.wins}-${team.losses}` : '0-0';
  const stampedState: SeasonState =
    state.schemaVersion === SCHEMA_VERSION
      ? state
      : {
          ...state,
          schemaVersion: SCHEMA_VERSION,
        };

  return {
    app: 'DiamondLedger',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    slotMeta: {
      name: cleanName,
      clubName,
      year: typeof state.year === 'number' ? state.year : SEASON_YEAR,
      record,
    },
    state: stampedState,
  };
}

/**
 * Serializes the full Schema v12 franchise save object cleanly using circular-
 * reference-safe `WeakSet` serialization.
 */
export function serializeFullSchemaV12SaveJson(
  state: SeasonState,
  saveName: string,
): string {
  const payload = buildFullSchemaV12SavePayload(state, saveName);
  return safeSerializeSchemaV12Json(payload);
}

// ============================================================================
// BROWSER-NATIVE GZIP + BASE64 (DLZ1:) COMPRESSION & AUTO-DETECT DECOMPRESSION
// ============================================================================

/**
 * Converts a Uint8Array to Base64 using a chunked loop (32,768 bytes per chunk)
 * so large buffers never overflow the JavaScript call stack.
 */
export function uint8ArrayToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000; // 32768
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const end = Math.min(i + chunkSize, bytes.length);
    let chunkStr = '';
    for (let j = i; j < end; j++) {
      chunkStr += String.fromCharCode(bytes[j]);
    }
    chunks.push(chunkStr);
  }
  return btoa(chunks.join(''));
}

/**
 * Decodes a Base64 string (ignoring whitespace/newlines from mobile copy-paste)
 * into a Uint8Array backed by a concrete ArrayBuffer.
 */
export function base64ToUint8Array(base64: string): Uint8Array {
  const normalized = (base64 || '').replace(/\s+/g, '');
  const binary = atob(normalized);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Compresses a raw JSON string using browser-native CompressionStream('gzip')
 * and chunked Base64 encoding, returning `DLZ1:<base64>`.
 * Gracefully falls back to `rawJson` if CompressionStream is unavailable.
 */
export async function compressBackupPayload(rawJson: string): Promise<string> {
  if (
    typeof CompressionStream === 'undefined' ||
    typeof Blob === 'undefined' ||
    typeof Response === 'undefined'
  ) {
    return rawJson;
  }
  try {
    const compressedStream = new Blob([rawJson])
      .stream()
      .pipeThrough(new CompressionStream('gzip'));
    const arrayBuffer = await new Response(compressedStream).arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);
    return `${DLZ1_PREFIX}${uint8ArrayToBase64(bytes)}`;
  } catch {
    return rawJson;
  }
}

/**
 * Wraps a compressed `DLZ1:` string into a valid, compact `.json` payload:
 *   { format: 'DLZ1', version: 12, team, year, payload: '<compressed_string>' }
 * If CompressionStream was unavailable (payload is raw JSON), returns raw JSON.
 */
export function buildCompressedDownloadJson(
  payload: string,
  meta?: {team?: string; year?: number; version?: number},
): string {
  if (payload.startsWith(DLZ1_PREFIX)) {
    return JSON.stringify({
      format: 'DLZ1',
      version: meta?.version ?? SCHEMA_VERSION,
      team: meta?.team ?? 'PLB Franchise',
      year:
        typeof meta?.year === 'number' && Number.isFinite(meta.year)
          ? Math.round(meta.year)
          : SEASON_YEAR,
      payload,
    });
  }
  return payload;
}

/**
 * Auto-detecting decompressor supporting all save backup formats seamlessly:
 *  1. New wrapper: `{ format: 'DLZ1', version: 12, team, year, payload: '<compressed>' }`
 *     (handling `payload` whether prefixed with `DLZ1:` or plain Base64 gzip)
 *  2. Previous wrapper: `{ format: 'DLZ1', schemaVersion, data: 'DLZ1:...' }`
 *  3. Raw `DLZ1:<base64>` gzip strings
 *  4. Raw legacy uncompressed JSON saves `{...}`
 */
export async function decompressBackupPayload(
  rawInput: string,
): Promise<string> {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) {
    throw new Error('Selected backup file is empty. Choose a valid Diamond Ledger .json save file.');
  }

  // Case A: Raw `DLZ1:<base64>` string
  if (trimmed.startsWith(DLZ1_PREFIX)) {
    const base64Body = trimmed.slice(DLZ1_PREFIX.length).trim();
    if (!base64Body) {
      throw new Error(
        'Compressed backup data (DLZ1) is empty or incomplete. Choose a valid Diamond Ledger .json save file.',
      );
    }
    if (
      typeof DecompressionStream === 'undefined' ||
      typeof Blob === 'undefined' ||
      typeof Response === 'undefined'
    ) {
      throw new Error(
        'This browser does not support compressed DLZ1 backups (DecompressionStream unavailable). Try a newer browser or an uncompressed JSON backup.',
      );
    }
    let bytes: Uint8Array;
    try {
      bytes = base64ToUint8Array(base64Body);
    } catch {
      throw new Error(
        'Compressed backup file (DLZ1) is truncated or contains invalid Base64 data.',
      );
    }
    try {
      const decompressedStream = new Blob([bytes.buffer as ArrayBuffer])
        .stream()
        .pipeThrough(new DecompressionStream('gzip'));
      const jsonText = await new Response(decompressedStream).text();
      if (!jsonText.trim()) {
        throw new Error('empty');
      }
      return jsonText;
    } catch {
      throw new Error(
        'Compressed backup data (DLZ1) is corrupted or truncated. Verify the .json save file is complete.',
      );
    }
  }

  // Case B: Starts with '{' -> check for DLZ1 JSON wrapper (`payload` or legacy `data`) or raw JSON
  if (trimmed.startsWith('{')) {
    const parsed = safeJsonParse<Record<string, unknown>>(trimmed);
    if (
      parsed.ok &&
      parsed.data &&
      typeof parsed.data === 'object' &&
      !Array.isArray(parsed.data) &&
      parsed.data.format === 'DLZ1'
    ) {
      const wrappedRaw =
        typeof parsed.data.payload === 'string'
          ? parsed.data.payload.trim()
          : typeof parsed.data.data === 'string'
            ? parsed.data.data.trim()
            : null;
      if (wrappedRaw !== null) {
        if (!wrappedRaw) {
          throw new Error(
            'Compressed backup file (DLZ1) has an empty payload. Choose a valid Diamond Ledger .json save file.',
          );
        }
        if (wrappedRaw.startsWith('{')) {
          return wrappedRaw;
        }
        const normalizedDlz1 = wrappedRaw.startsWith(DLZ1_PREFIX)
          ? wrappedRaw
          : `${DLZ1_PREFIX}${wrappedRaw}`;
        return decompressBackupPayload(normalizedDlz1);
      }
    }
    return trimmed;
  }

  throw new Error(
    'Unrecognized backup format. Select a valid Diamond Ledger .json franchise save file.',
  );
}

export interface CompressedBackupResult {
  ok: boolean;
  rawJson?: string;
  rawByteSize?: number;
  rawFormattedSize?: string;
  dlz1String?: string;
  isCompressed?: boolean;
  compressedByteSize?: number;
  compressedFormattedSize?: string;
  downloadJson?: string;
  downloadByteSize?: number;
  downloadFormattedSize?: string;
  filename?: string;
  compact?: boolean;
  envelope?: DiamondLedgerBackupEnvelope;
  errorMessage?: string;
}

export async function serializeCompressedBackup(
  state: SeasonState,
  saveName: string,
  options?: {compact?: boolean},
): Promise<CompressedBackupResult> {
  const isCompact = Boolean(options?.compact);
  // Measure uncompressed baseline before stripping/compression for accurate reduction display
  const rawEnvelopeRes = safeJsonStringify(state);
  const baseUncompressedBytes =
    rawEnvelopeRes.ok && rawEnvelopeRes.json
      ? getUtf8ByteLength(rawEnvelopeRes.json)
      : 0;

  const serialized = serializeBackupEnvelope(state, saveName, {
    compact: isCompact,
  });
  if (!serialized.ok || !serialized.json || !serialized.envelope) {
    return {
      ok: false,
      errorMessage: serialized.errorMessage ?? SERIALIZE_ERROR_MESSAGE,
    };
  }

  const sanitizedByteSize =
    serialized.byteSize ?? getUtf8ByteLength(serialized.json);
  const rawByteSize = Math.max(baseUncompressedBytes, sanitizedByteSize);
  const dlz1String = await compressBackupPayload(serialized.json);
  const isCompressed = dlz1String.startsWith(DLZ1_PREFIX);
  const compressedByteSize = getUtf8ByteLength(dlz1String);
  const downloadJson = buildCompressedDownloadJson(dlz1String, {
    team: serialized.envelope.slotMeta.clubName,
    year: serialized.envelope.slotMeta.year,
    version: SCHEMA_VERSION,
  });
  const downloadByteSize = getUtf8ByteLength(downloadJson);

  return {
    ok: true,
    rawJson: serialized.json,
    rawByteSize,
    rawFormattedSize: formatBackupByteSize(rawByteSize),
    dlz1String,
    isCompressed,
    compressedByteSize,
    compressedFormattedSize: formatBackupByteSize(compressedByteSize),
    downloadJson,
    downloadByteSize,
    downloadFormattedSize: formatBackupByteSize(downloadByteSize),
    filename: serialized.filename,
    compact: isCompact,
    envelope: serialized.envelope,
  };
}

export function importSaveSlotFromJson(rawJson: string): HydrateFranchiseResult {
  const trimmed = (rawJson || '').trim();
  if (!trimmed) {
    return {
      season: null,
      migrated: false,
      errorMessage:
        'Paste a DLZ1: backup string, backup JSON text, or upload a .json / .txt file first.',
    };
  }
  const parsed = safeJsonParse(trimmed);
  if (!parsed.ok) {
    return {
      season: null,
      migrated: false,
      errorMessage:
        'Could not parse backup file. Make sure you pasted the complete Diamond Ledger backup text.',
    };
  }
  return hydrateFranchiseState(parsed.data);
}

export function parseAndHydrateBackupText(
  rawText: string,
): HydrateFranchiseResult {
  return importSaveSlotFromJson(rawText);
}

/**
 * Async import pipeline: auto-detects & decompresses `DLZ1:` strings or
 * `{ format: 'DLZ1', data }` `.json` files (or passes raw JSON straight through)
 * before validating and hydrating into Schema v12.
 */
export async function parseAndHydrateBackupInput(
  rawInput: string,
): Promise<HydrateFranchiseResult> {
  let rawJson: string;
  try {
    rawJson = await decompressBackupPayload(rawInput);
  } catch (err) {
    const message =
      err instanceof Error && err.message
        ? err.message
        : 'Could not decompress backup payload. Verify the backup string or file is complete.';
    return {
      season: null,
      migrated: false,
      errorMessage: message,
    };
  }
  return importSaveSlotFromJson(rawJson);
}

export function formatLastSavedTimestamp(isoString: string): string {
  try {
    const dt = new Date(isoString);
    if (Number.isNaN(dt.getTime())) return 'Recently';
    const now = new Date();
    const sameDay =
      dt.getFullYear() === now.getFullYear() &&
      dt.getMonth() === now.getMonth() &&
      dt.getDate() === now.getDate();
    const timeStr = dt.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    });
    if (sameDay) {
      return `Today, ${timeStr}`;
    }
    const dateStr = dt.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
    return `${dateStr}, ${timeStr}`;
  } catch {
    return 'Recently';
  }
}

export function findMostRecentSavedSlot(
  index: SaveSlotIndex,
): SaveSlotMetadata | null {
  let latest: SaveSlotMetadata | null = null;
  let latestMs = -1;
  for (const id of SAVE_SLOT_IDS) {
    const meta = index[id];
    if (!meta) continue;
    const ms = Date.parse(meta.lastSavedAt || '');
    const score = Number.isFinite(ms) ? ms : 0;
    if (!latest || score > latestMs) {
      latest = meta;
      latestMs = score;
    }
  }
  return latest;
}

// ============================================================================
// NUMBERED CRC-VERIFIED CHUNKED COPY/PASTE EXPORT & IMPORT HELPERS
// ============================================================================

export interface BackupChunk {
  index: number; // 1-based (1..total)
  total: number;
  crc: string; // 4-char uppercase hex CRC-16/CCITT-FALSE
  payload: string;
  formatted: string;
}

export interface ParsedBackupChunk {
  index: number;
  total: number;
  crc: string;
  payload: string;
}

export interface ParseBackupChunksResult {
  hasChunkMarkers: boolean;
  chunks: ParsedBackupChunk[];
  total: number | null;
  errorMessage?: string;
}

/**
 * Deterministic 16-bit CRC (CRC-16/CCITT-FALSE: poly 0x1021, init 0xFFFF)
 * formatted as a 4-character uppercase hex string (e.g., "A3F9").
 */
export function computeChunkCrc(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    const code = payload.charCodeAt(i);
    if (code <= 0xff) {
      crc ^= code << 8;
      for (let bit = 0; bit < 8; bit++) {
        crc =
          (crc & 0x8000) !== 0
            ? ((crc << 1) ^ 0x1021) & 0xffff
            : (crc << 1) & 0xffff;
      }
    } else {
      const hi = (code >> 8) & 0xff;
      const lo = code & 0xff;
      crc ^= hi << 8;
      for (let bit = 0; bit < 8; bit++) {
        crc =
          (crc & 0x8000) !== 0
            ? ((crc << 1) ^ 0x1021) & 0xffff
            : (crc << 1) & 0xffff;
      }
      crc ^= lo << 8;
      for (let bit = 0; bit < 8; bit++) {
        crc =
          (crc & 0x8000) !== 0
            ? ((crc << 1) ^ 0x1021) & 0xffff
            : (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/**
 * Splits a serialized & compressed backup string (`DLZ1:...` or raw JSON fallback)
 * into bounded numbered pieces wrapped with unambiguous CRC-verified start/end markers:
 *   --- DL_SAVE_CHUNK i/N | CRC:XXXX ---
 *   <chunk payload>
 *   --- END_CHUNK i/N ---
 */
export function splitBackupIntoChunks(
  payload: string,
  chunkSize = CHUNK_CHAR_LIMIT,
): BackupChunk[] {
  if (!payload) return [];
  const safeSize = Math.max(1, Math.floor(chunkSize || CHUNK_CHAR_LIMIT));
  const total = Math.max(1, Math.ceil(payload.length / safeSize));
  const chunks: BackupChunk[] = [];

  for (let i = 0; i < total; i++) {
    const index = i + 1;
    const slice = payload.slice(i * safeSize, (i + 1) * safeSize);
    const crc = computeChunkCrc(slice);
    const formatted =
      `--- DL_SAVE_CHUNK ${index}/${total} | CRC:${crc} ---\n` +
      `${slice}\n` +
      `--- END_CHUNK ${index}/${total} ---`;
    chunks.push({
      index,
      total,
      crc,
      payload: slice,
      formatted,
    });
  }

  return chunks;
}

export function hasBackupChunkMarkers(rawText: string): boolean {
  return /DL_SAVE_CHUNK|END_CHUNK/i.test(rawText || '');
}

/**
 * Strict chunk parser & validator supporting pasting a single chunk OR multiple
 * chunks in any order. Immediately detects truncated pastes (missing header or
 * END_CHUNK footer), mismatched i/N markers, conflicting total counts, and
 * CRC-16 checksum mismatches without corrupting previously collected chunks.
 */
export function parseBackupChunks(rawText: string): ParseBackupChunksResult {
  const input = rawText || '';
  if (!hasBackupChunkMarkers(input)) {
    return {
      hasChunkMarkers: false,
      chunks: [],
      total: null,
    };
  }

  const markerRegex =
    /---\s*DL_SAVE_CHUNK\s+(\d+)\s*\/\s*(\d+)\s*\|\s*CRC\s*:\s*([0-9A-Fa-f]{4})\s*---|---\s*END_CHUNK\s+(\d+)\s*\/\s*(\d+)\s*---/g;

  type MarkerToken =
    | {
        kind: 'START';
        index: number;
        total: number;
        crc: string;
        matchStart: number;
        matchEnd: number;
      }
    | {
        kind: 'END';
        index: number;
        total: number;
        matchStart: number;
        matchEnd: number;
      };

  const tokens: MarkerToken[] = [];
  let match: RegExpExecArray | null = null;
  while ((match = markerRegex.exec(input)) !== null) {
    if (match[1] !== undefined) {
      tokens.push({
        kind: 'START',
        index: Number(match[1]),
        total: Number(match[2]),
        crc: match[3].toUpperCase(),
        matchStart: match.index,
        matchEnd: match.index + match[0].length,
      });
    } else if (match[4] !== undefined) {
      tokens.push({
        kind: 'END',
        index: Number(match[4]),
        total: Number(match[5]),
        matchStart: match.index,
        matchEnd: match.index + match[0].length,
      });
    }
  }

  if (tokens.length === 0) {
    const partialStart = input.match(/DL_SAVE_CHUNK\s+(\d+)\s*\/\s*(\d+)/i);
    if (partialStart) {
      return {
        hasChunkMarkers: true,
        chunks: [],
        total: null,
        errorMessage: `Chunk ${partialStart[1]}/${partialStart[2]} header was truncated during copy/paste. Re-copy Chunk ${partialStart[1]} cleanly and paste again.`,
      };
    }
    const partialEnd = input.match(/END_CHUNK\s+(\d+)\s*\/\s*(\d+)/i);
    if (partialEnd) {
      return {
        hasChunkMarkers: true,
        chunks: [],
        total: null,
        errorMessage: `Chunk ${partialEnd[1]}/${partialEnd[2]} is missing its opening DL_SAVE_CHUNK header (paste appears cut off). Re-copy Chunk ${partialEnd[1]} and paste again.`,
      };
    }
    return {
      hasChunkMarkers: true,
      chunks: [],
      total: null,
      errorMessage:
        'Chunk header or footer marker was incomplete or malformed. Re-copy the full chunk and paste again.',
    };
  }

  const parsedByIndex = new Map<number, ParsedBackupChunk>();
  let expectedTotal: number | null = null;

  let cursor = 0;
  while (cursor < tokens.length) {
    const startTok = tokens[cursor];

    if (startTok.kind === 'END') {
      return {
        hasChunkMarkers: true,
        chunks: [],
        total: expectedTotal,
        errorMessage: `Chunk ${startTok.index}/${startTok.total} is missing its opening DL_SAVE_CHUNK header (top of paste was cut off). Re-copy Chunk ${startTok.index} and paste again.`,
      };
    }

    if (
      !Number.isInteger(startTok.index) ||
      !Number.isInteger(startTok.total) ||
      startTok.index < 1 ||
      startTok.total < 1 ||
      startTok.index > startTok.total
    ) {
      return {
        hasChunkMarkers: true,
        chunks: [],
        total: expectedTotal,
        errorMessage: `Chunk ${startTok.index}/${startTok.total} has invalid chunk numbering. Re-copy the chunk and paste again.`,
      };
    }

    const nextTok = tokens[cursor + 1];
    if (!nextTok || nextTok.kind !== 'END') {
      return {
        hasChunkMarkers: true,
        chunks: [],
        total: expectedTotal,
        errorMessage: `Chunk ${startTok.index}/${startTok.total} was truncated during copy/paste (missing END_CHUNK footer). Re-copy Chunk ${startTok.index} and paste again.`,
      };
    }

    if (
      nextTok.index !== startTok.index ||
      nextTok.total !== startTok.total
    ) {
      return {
        hasChunkMarkers: true,
        chunks: [],
        total: expectedTotal,
        errorMessage: `Chunk ${startTok.index}/${startTok.total} header does not match footer END_CHUNK ${nextTok.index}/${nextTok.total}. Re-copy Chunk ${startTok.index} cleanly and paste again.`,
      };
    }

    if (expectedTotal !== null && startTok.total !== expectedTotal) {
      return {
        hasChunkMarkers: true,
        chunks: [],
        total: expectedTotal,
        errorMessage: `Chunk ${startTok.index}/${startTok.total} expects ${startTok.total} total chunks, which conflicts with the ${expectedTotal}-chunk backup in this paste.`,
      };
    }
    expectedTotal = startTok.total;

    const rawBody = input.slice(startTok.matchEnd, nextTok.matchStart);
    const cleanNoWs = rawBody.replace(/\s+/g, '');
    const cleanNoNewlines = rawBody.replace(/[\x0d\x0a]+/g, '');

    if (!cleanNoWs && !cleanNoNewlines) {
      return {
        hasChunkMarkers: true,
        chunks: [],
        total: expectedTotal,
        errorMessage: `Chunk ${startTok.index}/${startTok.total} has an empty payload. Re-copy Chunk ${startTok.index} and paste again.`,
      };
    }

    const crcNoWs = computeChunkCrc(cleanNoWs);
    let verifiedPayload: string | null = null;
    if (crcNoWs === startTok.crc) {
      verifiedPayload = cleanNoWs;
    } else if (
      cleanNoNewlines !== cleanNoWs &&
      computeChunkCrc(cleanNoNewlines) === startTok.crc
    ) {
      verifiedPayload = cleanNoNewlines;
    }

    if (verifiedPayload === null) {
      return {
        hasChunkMarkers: true,
        chunks: [],
        total: expectedTotal,
        errorMessage: `Chunk ${startTok.index}/${startTok.total} checksum mismatch (expected ${startTok.crc}, got ${crcNoWs}) — paste appears incomplete or corrupted.`,
      };
    }

    parsedByIndex.set(startTok.index, {
      index: startTok.index,
      total: startTok.total,
      crc: startTok.crc,
      payload: verifiedPayload,
    });

    cursor += 2;
  }

  // Also ensure no trailing partial DL_SAVE_CHUNK header after the last matched END_CHUNK
  const lastToken = tokens[tokens.length - 1];
  const trailing = input.slice(lastToken.matchEnd);
  if (/DL_SAVE_CHUNK/i.test(trailing)) {
    const partialTrail = trailing.match(/DL_SAVE_CHUNK\s+(\d+)\s*\/\s*(\d+)/i);
    const label = partialTrail
      ? `Chunk ${partialTrail[1]}/${partialTrail[2]}`
      : 'The final chunk';
    return {
      hasChunkMarkers: true,
      chunks: [],
      total: expectedTotal,
      errorMessage: `${label} was truncated during copy/paste (missing END_CHUNK footer). Re-copy that chunk and paste again.`,
    };
  }

  const chunks = Array.from(parsedByIndex.values()).sort(
    (a, b) => a.index - b.index,
  );

  return {
    hasChunkMarkers: true,
    chunks,
    total: expectedTotal,
  };
}

/**
 * Joins validated chunks 1..total in exact numerical order into the original
 * `DLZ1:...` (or raw JSON) backup payload ready for `decompressBackupPayload`.
 */
export function reassembleBackupChunks(
  chunksMap: Record<number, string>,
  total: number,
): string {
  if (!Number.isInteger(total) || total < 1) {
    throw new Error('Invalid total chunk count.');
  }
  const parts: string[] = [];
  const missing: number[] = [];
  for (let i = 1; i <= total; i++) {
    const piece = chunksMap[i];
    if (typeof piece !== 'string' || piece.length === 0) {
      missing.push(i);
    } else {
      parts.push(piece);
    }
  }
  if (missing.length > 0) {
    throw new Error(
      `Missing chunk${missing.length === 1 ? '' : 's'}: ${missing.join(', ')}. Paste all ${total} chunks to import.`,
    );
  }
  return parts.join('');
}

// ============================================================================
// LOCAL BROWSER SAVE SLOTS (INDEXEDDB PREFERRED + LOCALSTORAGE FALLBACK)
// ============================================================================

export interface BrowserSaveSlotMeta {
  slotId: SaveSlotId;
  saveName: string;
  teamId: string;
  teamName: string;
  teamAbbr: string;
  seasonYear: number;
  currentDay: number; // 1-based day number
  currentDateLabel: string;
  phaseLabel: string;
  wins: number;
  losses: number;
  updatedAt: string; // ISO string
  sizeBytes: number;
  storageBackend: 'indexeddb' | 'localstorage';
}

export interface BrowserSaveSlotRecord extends BrowserSaveSlotMeta {
  schemaVersion: number;
  state: SeasonState;
}

export interface BrowserSlotSaveResult {
  ok: boolean;
  backend: 'indexeddb' | 'localstorage';
  meta?: BrowserSaveSlotMeta;
  localIndex?: SaveSlotIndex;
  errorMessage?: string;
}

export interface BrowserSlotLoadResult {
  ok: boolean;
  season: SeasonState | null;
  saveName?: string;
  migrated: boolean;
  backend?: 'indexeddb' | 'localstorage';
  updatedAt?: string;
  errorMessage?: string;
}

export interface BrowserSlotListResult {
  slots: Record<SaveSlotId, BrowserSaveSlotMeta | null>;
  indexedDBAvailable: boolean;
}

function openBrowserSlotsDB(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = (db: IDBDatabase | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timerId);
      resolve(db);
    };

    const timerId = window.setTimeout(() => finish(null), 2500);

    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        try {
          const db = request.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, {keyPath: 'slotId'});
          }
        } catch {
          // Handled by onerror
        }
      };
      request.onsuccess = () => {
        finish(request.result);
      };
      request.onerror = () => {
        finish(null);
      };
      request.onblocked = () => {
        finish(null);
      };
    } catch {
      finish(null);
    }
  });
}

function buildBrowserSlotRecord(
  slotId: SaveSlotId,
  state: SeasonState,
  saveName: string,
  storageBackend: 'indexeddb' | 'localstorage',
  updatedAt = new Date().toISOString(),
): BrowserSaveSlotRecord {
  const team = state.teams[state.userTeamId] ?? Object.values(state.teams)[0];
  const canon = getFranchiseBlueprintById(team?.id ?? state.userTeamId);
  const activeDay =
    state.calendarDays[state.currentDayIndex] ??
    state.calendarDays[state.calendarDays.length - 1];
  const city = team?.city || canon?.city || 'PLB';
  const mascot = team?.mascot || canon?.mascot || 'Franchise';
  const teamName = team || canon ? `${city} ${mascot}` : 'Unknown Club';
  const teamAbbr = team?.code || canon?.code || 'PLB';
  const cleanName = sanitizeSaveName(
    saveName,
    team || canon
      ? defaultSaveNameForClub(city, mascot)
      : `Franchise Slot ${slotId}`,
  );
  const stampedState: SeasonState = {
    ...(safeCloneUnknown(state) ?? state),
    schemaVersion: SCHEMA_VERSION,
  };
  const jsonRes = safeJsonStringify(stampedState);
  const sizeBytes =
    jsonRes.ok && jsonRes.json ? getUtf8ByteLength(jsonRes.json) : 0;

  return {
    slotId,
    saveName: cleanName,
    teamId: team?.id ?? state.userTeamId,
    teamName,
    teamAbbr,
    seasonYear: typeof state.year === 'number' ? state.year : SEASON_YEAR,
    currentDay: Math.max(1, Math.round((state.currentDayIndex ?? 0) + 1)),
    currentDateLabel: formatShortDateLabel(activeDay?.dateStr),
    phaseLabel: computeSeasonPhaseLabel(state),
    wins: team?.wins ?? 0,
    losses: team?.losses ?? 0,
    updatedAt,
    sizeBytes,
    storageBackend,
    schemaVersion: SCHEMA_VERSION,
    state: stampedState,
  };
}

function stripStateFromRecord(
  rec: BrowserSaveSlotRecord,
): BrowserSaveSlotMeta {
  return {
    slotId: rec.slotId,
    saveName: rec.saveName,
    teamId: rec.teamId,
    teamName: rec.teamName,
    teamAbbr: rec.teamAbbr,
    seasonYear: rec.seasonYear,
    currentDay:
      typeof rec.currentDay === 'number' && Number.isFinite(rec.currentDay)
        ? Math.max(1, Math.round(rec.currentDay))
        : 1,
    currentDateLabel: rec.currentDateLabel || 'Apr 1',
    phaseLabel: rec.phaseLabel || 'Regular Season',
    wins: typeof rec.wins === 'number' ? rec.wins : 0,
    losses: typeof rec.losses === 'number' ? rec.losses : 0,
    updatedAt: rec.updatedAt || new Date().toISOString(),
    sizeBytes: typeof rec.sizeBytes === 'number' ? rec.sizeBytes : 0,
    storageBackend: rec.storageBackend || 'indexeddb',
  };
}

function buildFallbackMetaFromLocalStorage(
  slotId: SaveSlotId,
  lsMeta: SaveSlotMetadata,
): BrowserSaveSlotMeta | null {
  const rawRead = safeStorageGet(getSlotStorageKey(slotId));
  if (!rawRead.ok || rawRead.value === null) return null;
  const sizeBytes = getUtf8ByteLength(rawRead.value);
  const dayMatch = rawRead.value.match(/"currentDayIndex"\s*:\s*(\d+)/);
  const currentDay = dayMatch ? Math.max(1, Number(dayMatch[1]) + 1) : 1;

  return {
    slotId,
    saveName: lsMeta.saveName,
    teamId: lsMeta.teamId,
    teamName: lsMeta.teamName,
    teamAbbr: lsMeta.teamAbbr,
    seasonYear: lsMeta.seasonYear,
    currentDay,
    currentDateLabel: lsMeta.currentDateLabel || 'Apr 1',
    phaseLabel: lsMeta.phaseLabel || 'Regular Season',
    wins: lsMeta.wins,
    losses: lsMeta.losses,
    updatedAt: lsMeta.lastSavedAt || new Date().toISOString(),
    sizeBytes,
    storageBackend: 'localstorage',
  };
}

// ============================================================================
// INDEXEDDB PRIMARY 5-SLOT STORAGE, ADAPTIVE COMPRESSION, QUEUE & MIGRATION
// ============================================================================

export type StoredPayloadFormat = 'dlz1' | 'json';

export interface PrimarySlotIndexedDBRecord {
  slotId: string; // 'primary_slot_1'..'primary_slot_5' (non-colliding keyPath in STORE_NAME)
  numericSlotId: SaveSlotId;
  recordKind: 'primary_slot';
  format: StoredPayloadFormat;
  payload: string; // `DLZ1:<base64>` or raw JSON string
  byteLength: number; // UTF-8 byte length of stored `payload`
  rawByteLength: number; // UTF-8 byte length of uncompressed JSON
  crc32: string; // Checksum computed via existing `computeChunkCrc(payload)`
  updatedAt: string; // ISO string
  schemaVersion: number;
  saveName: string;
  currentDay?: number;
}

export interface IndexedDBHealthCheckResult {
  corruptedSlots: CorruptedSlotMap;
  checkedSlots: SaveSlotId[];
  indexedDBAvailable: boolean;
}

export interface SlotMigrationDetail {
  slotId: SaveSlotId;
  format: StoredPayloadFormat;
  rawBytes: number;
  storedBytes: number;
  crc: string;
  durationMs: number;
}

export interface LocalStorageMigrationResult {
  skipped: boolean;
  indexedDBAvailable: boolean;
  migratedSlots: SaveSlotId[];
  failedSlots: SaveSlotId[];
  details: SlotMigrationDetail[];
  totalDurationMs: number;
  updatedIndex: SaveSlotIndex;
}

export interface BrowserStorageEstimate {
  supported: boolean;
  usageBytes: number;
  quotaBytes: number;
  usagePercent: number;
  persisted: boolean | null;
}

export function getPrimarySlotIdbKey(slotId: SaveSlotId): string {
  return `${PRIMARY_SLOT_KEY_PREFIX}${slotId}`;
}

function nowPerfMs(): number {
  return typeof performance !== 'undefined' &&
    typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

/**
 * Verifies BOTH `CompressionStream` AND `DecompressionStream` exist in the
 * current browser so DLZ1 payloads are never written where they cannot be read back.
 */
export function canUseGzipCompression(): boolean {
  return (
    typeof CompressionStream !== 'undefined' &&
    typeof DecompressionStream !== 'undefined' &&
    typeof Blob !== 'undefined' &&
    typeof Response !== 'undefined'
  );
}

let slowCompressionFlaggedThisSession = false;

async function encodePayloadForIndexedDB(rawJson: string): Promise<{
  format: StoredPayloadFormat;
  payload: string;
  byteLength: number;
  rawByteLength: number;
  compressMs: number;
}> {
  const rawByteLength = getUtf8ByteLength(rawJson);
  if (!canUseGzipCompression() || slowCompressionFlaggedThisSession) {
    return {
      format: 'json',
      payload: rawJson,
      byteLength: rawByteLength,
      rawByteLength,
      compressMs: 0,
    };
  }

  const t0 = nowPerfMs();
  try {
    const compressed = await compressBackupPayload(rawJson);
    const compressMs = nowPerfMs() - t0;
    if (
      compressed.startsWith(DLZ1_PREFIX) &&
      compressMs < ADAPTIVE_COMPRESSION_BUDGET_MS
    ) {
      return {
        format: 'dlz1',
        payload: compressed,
        byteLength: getUtf8ByteLength(compressed),
        rawByteLength,
        compressMs,
      };
    }
    if (compressMs >= ADAPTIVE_COMPRESSION_BUDGET_MS) {
      slowCompressionFlaggedThisSession = true;
      console.debug(
        `[DiamondLedger:IDB] Adaptive compression took ${compressMs.toFixed(1)}ms (>= ${ADAPTIVE_COMPRESSION_BUDGET_MS}ms); switching to raw JSON for this session.`,
      );
    }
  } catch {
    // Fall back cleanly to raw JSON
  }

  return {
    format: 'json',
    payload: rawJson,
    byteLength: rawByteLength,
    rawByteLength,
    compressMs: nowPerfMs() - t0,
  };
}

function isPrimarySlotRecord(
  val: unknown,
): val is PrimarySlotIndexedDBRecord {
  if (!val || typeof val !== 'object') return false;
  const r = val as Partial<PrimarySlotIndexedDBRecord>;
  return (
    typeof r.slotId === 'string' &&
    r.slotId.startsWith(PRIMARY_SLOT_KEY_PREFIX) &&
    typeof r.payload === 'string'
  );
}

async function readPrimaryRecordFromDB(
  db: IDBDatabase,
  slotId: SaveSlotId,
): Promise<unknown | null> {
  const key = getPrimarySlotIdbKey(slotId);
  return new Promise<unknown | null>((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        resolve(req.result !== undefined ? req.result : null);
      };
      req.onerror = () =>
        reject(req.error ?? new Error('IndexedDB primary slot read failed'));
    } catch (err) {
      reject(err);
    }
  });
}

async function writePrimaryRecordToDB(
  db: IDBDatabase,
  record: PrimarySlotIndexedDBRecord,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(tx.error ?? new Error('IndexedDB primary slot write failed'));
      tx.onabort = () =>
        reject(tx.error ?? new Error('IndexedDB primary slot write aborted'));
    } catch (err) {
      reject(err);
    }
  });
}

async function deleteKeyFromDB(
  db: IDBDatabase,
  key: string | number,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(tx.error ?? new Error('IndexedDB delete failed'));
      tx.onabort = () =>
        reject(tx.error ?? new Error('IndexedDB delete aborted'));
    } catch (err) {
      reject(err);
    }
  });
}

function verifyPrimaryRecordIntegrity(
  rawRecord: unknown,
  expectedByteLength?: number,
  expectedCrc?: string,
): {
  valid: boolean;
  record: PrimarySlotIndexedDBRecord | null;
  computedByteLength: number;
  computedCrc: string;
} {
  if (!isPrimarySlotRecord(rawRecord)) {
    return {
      valid: false,
      record: null,
      computedByteLength: -1,
      computedCrc: '',
    };
  }
  const computedByteLength = getUtf8ByteLength(rawRecord.payload);
  const computedCrc = computeChunkCrc(rawRecord.payload);
  const storedLenOk =
    typeof rawRecord.byteLength !== 'number' ||
    rawRecord.byteLength === computedByteLength;
  const storedCrcOk =
    typeof rawRecord.crc32 !== 'string' ||
    rawRecord.crc32.length === 0 ||
    rawRecord.crc32 === computedCrc;
  const expectedLenOk =
    expectedByteLength === undefined ||
    (computedByteLength === expectedByteLength &&
      rawRecord.byteLength === expectedByteLength);
  const expectedCrcOk =
    expectedCrc === undefined ||
    (computedCrc === expectedCrc && rawRecord.crc32 === expectedCrc);

  return {
    valid: storedLenOk && storedCrcOk && expectedLenOk && expectedCrcOk,
    record: rawRecord,
    computedByteLength,
    computedCrc,
  };
}

async function decodeStoredRecordToRawData(rawRecord: unknown): Promise<{
  ok: boolean;
  data?: unknown;
  format: StoredPayloadFormat | 'legacy';
  rawBytes: number;
  storedBytes: number;
  crcOk: boolean;
  updatedAt?: string;
  saveName?: string;
  errorMessage?: string;
}> {
  if (rawRecord === null || rawRecord === undefined) {
    return {
      ok: false,
      format: 'legacy',
      rawBytes: 0,
      storedBytes: 0,
      crcOk: false,
      errorMessage: 'Record missing from IndexedDB.',
    };
  }

  // Case 1: PrimarySlotIndexedDBRecord (`format: 'dlz1' | 'json'`)
  if (isPrimarySlotRecord(rawRecord)) {
    const check = verifyPrimaryRecordIntegrity(rawRecord);
    if (!check.valid) {
      return {
        ok: false,
        format: rawRecord.format === 'dlz1' ? 'dlz1' : 'json',
        rawBytes: rawRecord.rawByteLength ?? 0,
        storedBytes: check.computedByteLength,
        crcOk: false,
        updatedAt: rawRecord.updatedAt,
        saveName: rawRecord.saveName,
        errorMessage: 'IndexedDB record failed CRC or byte-length verification.',
      };
    }

    let jsonText = rawRecord.payload;
    const isDlz1 =
      rawRecord.format === 'dlz1' || rawRecord.payload.startsWith(DLZ1_PREFIX);
    if (isDlz1) {
      try {
        jsonText = await decompressBackupPayload(rawRecord.payload);
      } catch (err) {
        return {
          ok: false,
          format: 'dlz1',
          rawBytes: rawRecord.rawByteLength ?? 0,
          storedBytes: check.computedByteLength,
          crcOk: true,
          updatedAt: rawRecord.updatedAt,
          saveName: rawRecord.saveName,
          errorMessage:
            err instanceof Error && err.message
              ? err.message
              : 'Failed to decompress DLZ1 IndexedDB save payload.',
        };
      }
    }

    const parsed = safeJsonParse(jsonText);
    if (!parsed.ok) {
      return {
        ok: false,
        format: isDlz1 ? 'dlz1' : 'json',
        rawBytes: getUtf8ByteLength(jsonText),
        storedBytes: check.computedByteLength,
        crcOk: true,
        updatedAt: rawRecord.updatedAt,
        saveName: rawRecord.saveName,
        errorMessage: 'IndexedDB payload contains invalid JSON.',
      };
    }

    return {
      ok: true,
      data: parsed.data,
      format: isDlz1 ? 'dlz1' : 'json',
      rawBytes: getUtf8ByteLength(jsonText),
      storedBytes: check.computedByteLength,
      crcOk: true,
      updatedAt: rawRecord.updatedAt,
      saveName: rawRecord.saveName,
    };
  }

  // Case 2: Legacy raw JSON string stored directly
  if (typeof rawRecord === 'string') {
    const storedBytes = getUtf8ByteLength(rawRecord);
    let jsonText = rawRecord;
    if (rawRecord.trim().startsWith(DLZ1_PREFIX)) {
      try {
        jsonText = await decompressBackupPayload(rawRecord);
      } catch {
        return {
          ok: false,
          format: 'dlz1',
          rawBytes: 0,
          storedBytes,
          crcOk: false,
          errorMessage: 'Failed to decompress legacy DLZ1 string.',
        };
      }
    }
    const parsed = safeJsonParse(jsonText);
    if (!parsed.ok) {
      return {
        ok: false,
        format: 'legacy',
        rawBytes: getUtf8ByteLength(jsonText),
        storedBytes,
        crcOk: false,
        errorMessage: 'Legacy string record is not valid JSON.',
      };
    }
    return {
      ok: true,
      data: parsed.data,
      format: 'legacy',
      rawBytes: getUtf8ByteLength(jsonText),
      storedBytes,
      crcOk: true,
    };
  }

  // Case 3: Legacy object record with `.state` (e.g. BrowserSaveSlotRecord)
  if (typeof rawRecord === 'object' && 'state' in rawRecord) {
    const legacyRec = rawRecord as Partial<BrowserSaveSlotRecord>;
    return {
      ok: true,
      data: legacyRec.state,
      format: 'legacy',
      rawBytes: legacyRec.sizeBytes ?? 0,
      storedBytes: legacyRec.sizeBytes ?? 0,
      crcOk: true,
      updatedAt: legacyRec.updatedAt,
      saveName: legacyRec.saveName,
    };
  }

  return {
    ok: false,
    format: 'legacy',
    rawBytes: 0,
    storedBytes: 0,
    crcOk: false,
    errorMessage: 'Unrecognized IndexedDB record format.',
  };
}

// --- Per-Slot Serialized Write Queue (Last-Call-Wins Coalescing) ---

interface PendingSlotWrite {
  state: SeasonState;
  saveName: string;
  resolvers: Array<(result: SaveSeasonResult) => void>;
}

interface SlotQueueEntry {
  inFlight: Promise<void> | null;
  pending: PendingSlotWrite | null;
}

const slotWriteQueues = new Map<number, SlotQueueEntry>();

function getOrCreateSlotQueue(slotId: SaveSlotId): SlotQueueEntry {
  let entry = slotWriteQueues.get(slotId);
  if (!entry) {
    entry = {inFlight: null, pending: null};
    slotWriteQueues.set(slotId, entry);
  }
  return entry;
}

async function executePrimarySlotSave(
  slotId: SaveSlotId,
  state: SeasonState,
  saveName: string,
): Promise<SaveSeasonResult> {
  const tStart = nowPerfMs();
  const savedAt = Date.now();
  const savedAtIso = new Date(savedAt).toISOString();
  const stamped: SeasonState = {
    ...state,
    schemaVersion: SCHEMA_VERSION,
  };
  const team =
    stamped.teams[stamped.userTeamId] ?? Object.values(stamped.teams)[0];
  const resolvedName = sanitizeSaveName(
    saveName,
    team
      ? defaultSaveNameForClub(team.city, team.mascot)
      : `Franchise Slot ${slotId}`,
  );

  const jsonRes = safeJsonStringify(stamped);
  if (!jsonRes.ok || !jsonRes.json) {
    return {
      ok: false,
      index: loadSaveSlotIndex(),
      errorCode: 'serialize_error',
      errorMessage: jsonRes.errorMessage ?? SERIALIZE_ERROR_MESSAGE,
    };
  }

  const encoded = await encodePayloadForIndexedDB(jsonRes.json);
  const crc32 = computeChunkCrc(encoded.payload);
  const record: PrimarySlotIndexedDBRecord = {
    slotId: getPrimarySlotIdbKey(slotId),
    numericSlotId: slotId,
    recordKind: 'primary_slot',
    format: encoded.format,
    payload: encoded.payload,
    byteLength: encoded.byteLength,
    rawByteLength: encoded.rawByteLength,
    crc32,
    updatedAt: savedAtIso,
    schemaVersion: SCHEMA_VERSION,
    saveName: resolvedName,
    currentDay: Math.max(1, Math.round((stamped.currentDayIndex ?? 0) + 1)),
  };

  let idbSucceeded = false;
  let fallbackReason =
    'Saved to browser fallback storage (IndexedDB unavailable).';
  let db: IDBDatabase | null = null;

  try {
    db = await openBrowserSlotsDB();
    if (db) {
      // Step 1: Write payload to IndexedDB and wait strictly for `tx.oncomplete`
      await writePrimaryRecordToDB(db, record);

      // Step 2: Read back in the SAME session and verify BOTH byteLength AND computeChunkCrc
      const readBackRaw = await readPrimaryRecordFromDB(db, slotId);
      const verification = verifyPrimaryRecordIntegrity(
        readBackRaw,
        encoded.byteLength,
        crc32,
      );
      const totalMs = nowPerfMs() - tStart;
      console.debug(
        `[DiamondLedger:IDB] save slot=${slotId} format=${encoded.format} rawBytes=${encoded.rawByteLength} storedBytes=${encoded.byteLength} crcMatch=${verification.valid} crc=${crc32} compressMs=${encoded.compressMs.toFixed(1)} totalMs=${totalMs.toFixed(1)}`,
      );

      if (verification.valid) {
        idbSucceeded = true;
      } else {
        fallbackReason =
          'Saved to browser fallback storage (IndexedDB read-back verification failed).';
        console.debug(
          `[DiamondLedger:IDB] save slot=${slotId} read-back mismatch (expected bytes=${encoded.byteLength} crc=${crc32}, got bytes=${verification.computedByteLength} crc=${verification.computedCrc}); falling back to localStorage.`,
        );
      }
    } else {
      console.debug(
        `[DiamondLedger:IDB] save slot=${slotId} IndexedDB unavailable/timed out; falling back to localStorage.`,
      );
    }
  } catch (err) {
    fallbackReason =
      'Saved to browser fallback storage (IndexedDB write failed).';
    console.debug(
      `[DiamondLedger:IDB] save slot=${slotId} IndexedDB error; falling back to localStorage:`,
      err,
    );
  } finally {
    try {
      db?.close();
    } catch {
      // Ignore close errors
    }
  }

  // Step 3: Update localStorage INDEX ONLY AFTER IndexedDB oncomplete + verification pass!
  if (idbSucceeded) {
    const currentIndex = loadSaveSlotIndex();
    const meta = buildSlotMetadata(slotId, stamped, resolvedName, savedAtIso, {
      storageBackend: 'indexeddb',
      migrated: currentIndex[slotId]?.migrated,
    });
    const nextIndex: SaveSlotIndex = {
      ...currentIndex,
      [slotId]: meta,
    };
    const indexWrite = writeIndexToStorage(nextIndex);
    if (!indexWrite.ok) {
      return {
        ok: false,
        index: currentIndex,
        storageBackend: 'indexeddb',
        errorCode: indexWrite.errorCode ?? 'unavailable',
        errorMessage: indexWrite.errorMessage ?? STORAGE_UNAVAILABLE_MESSAGE,
      };
    }
    return {
      ok: true,
      savedAt,
      savedAtIso,
      index: nextIndex,
      meta,
      storageBackend: 'indexeddb',
    };
  }

  // Safety Net: Automatic write fallback to localStorage so zero saves are ever lost
  const currentIndex = loadSaveSlotIndex();
  const payloadWrite = writeSeasonPayloadWithFallback(slotId, stamped);
  if (!payloadWrite.ok) {
    return {
      ok: false,
      index: currentIndex,
      storageBackend: 'localstorage',
      errorCode: payloadWrite.errorCode ?? 'unavailable',
      errorMessage: payloadWrite.errorMessage ?? STORAGE_UNAVAILABLE_MESSAGE,
    };
  }

  const fallbackMeta = buildSlotMetadata(
    slotId,
    stamped,
    resolvedName,
    savedAtIso,
    {
      storageBackend: 'localstorage',
      migrated: false,
    },
  );
  const fallbackIndex: SaveSlotIndex = {
    ...currentIndex,
    [slotId]: fallbackMeta,
  };
  const indexWrite = writeIndexToStorage(fallbackIndex);
  if (!indexWrite.ok) {
    return {
      ok: false,
      index: currentIndex,
      storageBackend: 'localstorage',
      errorCode: indexWrite.errorCode ?? 'unavailable',
      errorMessage: indexWrite.errorMessage ?? STORAGE_UNAVAILABLE_MESSAGE,
    };
  }

  return {
    ok: true,
    savedAt,
    savedAtIso,
    index: fallbackIndex,
    meta: fallbackMeta,
    storageBackend: 'localstorage',
    usedLocalFallback: true,
    noticeMessage: fallbackReason,
  };
}

/**
 * Primary async save API for all 5 franchise slots (`1..5`).
 * - When `USE_INDEXEDDB_PRIMARY === false`, delegates directly to synchronous `saveSeasonToSlot`.
 * - When `USE_INDEXEDDB_PRIMARY === true`, serializes writes per slot with last-call-wins
 *   coalescing, adaptive DLZ1/JSON compression, `tx.oncomplete` ordering, read-back CRC +
 *   byte-length verification (`computeChunkCrc`), and automatic `localStorage` fallback.
 */
export function saveSeasonToSlotAsync(
  slotId: SaveSlotId,
  state: SeasonState,
  customSaveName = '',
): Promise<SaveSeasonResult> {
  if (!USE_INDEXEDDB_PRIMARY) {
    return Promise.resolve(saveSeasonToSlot(slotId, state, customSaveName));
  }

  const queue = getOrCreateSlotQueue(slotId);

  return new Promise<SaveSeasonResult>((resolve) => {
    if (queue.inFlight) {
      if (queue.pending) {
        queue.pending.state = state;
        queue.pending.saveName = customSaveName;
        queue.pending.resolvers.push(resolve);
      } else {
        queue.pending = {
          state,
          saveName: customSaveName,
          resolvers: [resolve],
        };
      }
      return;
    }

    const drain = async (
      initialState: SeasonState,
      initialSaveName: string,
      initialResolvers: Array<(res: SaveSeasonResult) => void>,
    ) => {
      let curState = initialState;
      let curSaveName = initialSaveName;
      let curResolvers = initialResolvers;

      // eslint-disable-next-line no-constant-condition
      while (true) {
        let res: SaveSeasonResult;
        try {
          res = await executePrimarySlotSave(slotId, curState, curSaveName);
        } catch (err) {
          res = {
            ok: false,
            index: loadSaveSlotIndex(),
            errorCode: 'unavailable',
            errorMessage:
              err instanceof Error && err.message
                ? err.message
                : STORAGE_UNAVAILABLE_MESSAGE,
          };
        }
        for (const r of curResolvers) {
          r(res);
        }

        if (queue.pending) {
          const next = queue.pending;
          queue.pending = null;
          curState = next.state;
          curSaveName = next.saveName;
          curResolvers = next.resolvers;
        } else {
          break;
        }
      }

      queue.inFlight = null;
    };

    queue.inFlight = drain(state, customSaveName, [resolve]);
  });
}

/**
 * Primary async load API for all 5 franchise slots (`1..5`).
 * - When `USE_INDEXEDDB_PRIMARY === false`, delegates directly to synchronous `loadSeasonSlotSafe`.
 * - When `USE_INDEXEDDB_PRIMARY === true`, compares timestamps and prefers the newer of
 *   IndexedDB vs. `localStorage`, verifying CRC + byte-length on IndexedDB reads and falling
 *   back cleanly to `localStorage` with a clear notice whenever IndexedDB is unavailable or corrupt.
 */
export async function loadSeasonSlotSafeAsync(
  slotId: SaveSlotId,
): Promise<LoadSeasonResult> {
  if (!USE_INDEXEDDB_PRIMARY) {
    return loadSeasonSlotSafe(slotId);
  }

  const tStart = nowPerfMs();
  const lsIndex = loadSaveSlotIndex();
  const lsMeta = lsIndex[slotId];
  const lsRawRead = safeStorageGet(getSlotStorageKey(slotId));
  const hasLocalPayload = lsRawRead.ok && lsRawRead.value !== null;

  // Wait for any in-flight write to this slot so we never read stale/partial data
  const queue = slotWriteQueues.get(slotId);
  if (queue?.inFlight) {
    try {
      await queue.inFlight;
    } catch {
      // Ignore write error; proceed with read
    }
  }

  let db: IDBDatabase | null = null;
  let idbRaw: unknown | null = null;
  let idbReadErrored = false;

  try {
    db = await openBrowserSlotsDB();
    if (db) {
      idbRaw = await readPrimaryRecordFromDB(db, slotId);
    } else {
      idbReadErrored = true;
    }
  } catch {
    idbRaw = null;
    idbReadErrored = true;
  } finally {
    try {
      db?.close();
    } catch {
      // Ignore close errors
    }
  }

  const idbUpdatedAt = isPrimarySlotRecord(idbRaw)
    ? idbRaw.updatedAt
    : idbRaw &&
        typeof idbRaw === 'object' &&
        'updatedAt' in idbRaw &&
        typeof (idbRaw as {updatedAt?: unknown}).updatedAt === 'string'
      ? (idbRaw as {updatedAt: string}).updatedAt
      : undefined;
  const idbMs = idbUpdatedAt ? Date.parse(idbUpdatedAt) : -1;
  const lsMetaMs = lsMeta?.lastSavedAt ? Date.parse(lsMeta.lastSavedAt) : -1;

  // When index says `storageBackend === 'localstorage'` (fallback write or pre-migration),
  // `lsMetaMs` reflects the localStorage payload timestamp; prefer localStorage if it is strictly newer.
  const localPayloadIsNewer =
    hasLocalPayload &&
    lsMeta?.storageBackend !== 'indexeddb' &&
    Number.isFinite(lsMetaMs) &&
    lsMetaMs > 0 &&
    (!Number.isFinite(idbMs) || idbMs < 0 || lsMetaMs > idbMs);

  const tryDecodeIndexedDB = async (): Promise<LoadSeasonResult | null> => {
    if (idbRaw === null) return null;
    const decoded = await decodeStoredRecordToRawData(idbRaw);
    if (!decoded.ok || decoded.data === undefined) {
      console.debug(
        `[DiamondLedger:IDB] load slot=${slotId} backend=indexeddb format=${decoded.format} rawBytes=${decoded.rawBytes} storedBytes=${decoded.storedBytes} crcMatch=${decoded.crcOk} failed="${decoded.errorMessage ?? 'invalid'}" totalMs=${(nowPerfMs() - tStart).toFixed(1)}`,
      );
      return null;
    }
    const hydrated = hydrateFranchiseState(decoded.data);
    if (!hydrated.season) {
      return null;
    }
    console.debug(
      `[DiamondLedger:IDB] load slot=${slotId} backend=indexeddb format=${decoded.format} rawBytes=${decoded.rawBytes} storedBytes=${decoded.storedBytes} crcMatch=${decoded.crcOk} totalMs=${(nowPerfMs() - tStart).toFixed(1)}`,
    );
    return {
      ok: true,
      season: hydrated.season,
      migrated: hydrated.migrated,
      corrupted: false,
      schemaVersionBefore: hydrated.schemaVersionBefore,
      storageBackend: 'indexeddb',
    };
  };

  const tryDecodeLocal = (isFallback: boolean): LoadSeasonResult | null => {
    if (!hasLocalPayload || lsRawRead.value === null) return null;
    const parsed = safeJsonParse(lsRawRead.value);
    if (!parsed.ok) return null;
    const hydrated = hydrateFranchiseState(parsed.data);
    if (!hydrated.season) return null;
    const lsBytes = getUtf8ByteLength(lsRawRead.value);
    console.debug(
      `[DiamondLedger:IDB] load slot=${slotId} backend=localstorage fallback=${isFallback} format=json rawBytes=${lsBytes} storedBytes=${lsBytes} crcMatch=n/a totalMs=${(nowPerfMs() - tStart).toFixed(1)}`,
    );
    return {
      ok: true,
      season: hydrated.season,
      migrated: hydrated.migrated,
      corrupted: false,
      schemaVersionBefore: hydrated.schemaVersionBefore,
      storageBackend: 'localstorage',
      ...(isFallback
        ? {
            restoredFromLocalFallback: true,
            noticeMessage:
              'Restored backup copy from local storage — primary IndexedDB copy was unavailable.',
          }
        : {}),
    };
  };

  if (localPayloadIsNewer) {
    const fromLocal = tryDecodeLocal(false);
    if (fromLocal) return fromLocal;
    const fromIdb = await tryDecodeIndexedDB();
    if (fromIdb) return fromIdb;
  } else {
    const fromIdb = await tryDecodeIndexedDB();
    if (fromIdb) return fromIdb;
    const idbExpected =
      lsMeta?.storageBackend === 'indexeddb' ||
      idbRaw !== null ||
      idbReadErrored;
    const fromLocal = tryDecodeLocal(idbExpected);
    if (fromLocal) return fromLocal;
  }

  return {
    ok: false,
    season: null,
    migrated: false,
    corrupted: true,
    errorMessage: `Save data in Slot #${slotId} is missing or unreadable.`,
  };
}

/**
 * Removes a save slot from BOTH IndexedDB (`primary_slot_${slotId}` and legacy quick slot if any)
 * AND `localStorage` (both payload key AND index entry).
 * When `USE_INDEXEDDB_PRIMARY === false`, restores previous localStorage-only behavior.
 */
export async function deleteSaveSlotAsync(
  slotId: SaveSlotId,
): Promise<SaveSlotIndex> {
  if (!USE_INDEXEDDB_PRIMARY) {
    return deleteSaveSlot(slotId);
  }

  // Cancel any pending coalesced write and wait for any in-flight write to settle first
  const queue = slotWriteQueues.get(slotId);
  if (queue) {
    if (queue.pending) {
      const cancelled = queue.pending;
      queue.pending = null;
      const curIdx = loadSaveSlotIndex();
      for (const resolve of cancelled.resolvers) {
        resolve({
          ok: false,
          index: curIdx,
          errorCode: 'unavailable',
          errorMessage: 'Save cancelled because slot was deleted.',
        });
      }
    }
    if (queue.inFlight) {
      try {
        await queue.inFlight;
      } catch {
        // Proceed with deletion
      }
    }
  }

  let db: IDBDatabase | null = null;
  try {
    db = await openBrowserSlotsDB();
    if (db) {
      await deleteKeyFromDB(db, getPrimarySlotIdbKey(slotId));
    }
  } catch {
    // Continue to clear localStorage regardless
  } finally {
    try {
      db?.close();
    } catch {
      // Ignore close errors
    }
  }

  return deleteSaveSlot(slotId);
}

let startupMigrationPromise: Promise<LocalStorageMigrationResult> | null = null;

/**
 * Idempotent, non-blocking first-load migration from `localStorage` into IndexedDB.
 * - Iterates ONLY over slots present in the `localStorage` index (`1..5`) so previously
 *   deleted slots can NEVER be resurrected.
 * - Also migrates legacy single-save keys (v1..v4) into IndexedDB Slot 1 ONLY when all
 *   5 slots are empty and legacy migration has not already run.
 * - Copies each eligible slot via adaptive compression (`DLZ1` < 300ms else raw JSON),
 *   waits strictly for `tx.oncomplete`, reads back in the same session, and verifies BOTH
 *   byte length AND `computeChunkCrc` checksum.
 * - Keeps `localStorage` payloads intact as a safety backup in this release.
 */
export function migrateLocalStorageSlotsToIndexedDBAsync(): Promise<LocalStorageMigrationResult> {
  if (!USE_INDEXEDDB_PRIMARY) {
    return Promise.resolve({
      skipped: true,
      indexedDBAvailable: false,
      migratedSlots: [],
      failedSlots: [],
      details: [],
      totalDurationMs: 0,
      updatedIndex: loadSaveSlotIndex(),
    });
  }

  if (startupMigrationPromise) {
    return startupMigrationPromise;
  }

  startupMigrationPromise = (async (): Promise<LocalStorageMigrationResult> => {
    const tTotalStart = nowPerfMs();
    const migratedSlots: SaveSlotId[] = [];
    const failedSlots: SaveSlotId[] = [];
    const details: SlotMigrationDetail[] = [];
    const index = loadSaveSlotIndex();

    let db: IDBDatabase | null = null;
    try {
      db = await openBrowserSlotsDB();
      if (!db) {
        return {
          skipped: false,
          indexedDBAvailable: false,
          migratedSlots,
          failedSlots,
          details,
          totalDurationMs: nowPerfMs() - tTotalStart,
          updatedIndex: index,
        };
      }

      // 1. Handle legacy single-save keys (v1..v4) into IndexedDB Slot 1 ONLY if all 5 slots are empty
      //    and legacy migration hasn't already run (prevents resurrecting deleted Slot 1).
      const allSlotsEmpty = SAVE_SLOT_IDS.every((id) => index[id] === null);
      const legacyFlagRead = safeStorageGet(LEGACY_MIGRATED_FLAG_KEY);
      if (allSlotsEmpty && legacyFlagRead.value !== '1') {
        for (const legacyKey of LEGACY_STORAGE_KEYS) {
          const legacyRead = safeStorageGet(legacyKey);
          if (!legacyRead.ok || !legacyRead.value) continue;
          const parsedLegacy = safeJsonParse(legacyRead.value);
          if (!parsedLegacy.ok) continue;
          const hydratedRes = hydrateFranchiseState(parsedLegacy.data);
          if (!hydratedRes.season) continue;

          const tSlotStart = nowPerfMs();
          try {
            const stamped: SeasonState = {
              ...hydratedRes.season,
              schemaVersion: SCHEMA_VERSION,
            };
            const jsonRes = safeJsonStringify(stamped);
            if (!jsonRes.ok || !jsonRes.json) continue;
            const encoded = await encodePayloadForIndexedDB(jsonRes.json);
            const crc32 = computeChunkCrc(encoded.payload);
            const updatedAt = new Date().toISOString();
            const team = stamped.teams[stamped.userTeamId];
            const saveName = team
              ? defaultSaveNameForClub(team.city, team.mascot)
              : 'Migrated Franchise';

            const rec: PrimarySlotIndexedDBRecord = {
              slotId: getPrimarySlotIdbKey(1),
              numericSlotId: 1,
              recordKind: 'primary_slot',
              format: encoded.format,
              payload: encoded.payload,
              byteLength: encoded.byteLength,
              rawByteLength: encoded.rawByteLength,
              crc32,
              updatedAt,
              schemaVersion: SCHEMA_VERSION,
              saveName,
            };
            await writePrimaryRecordToDB(db, rec);
            const readBack = await readPrimaryRecordFromDB(db, 1);
            const verified = verifyPrimaryRecordIntegrity(
              readBack,
              encoded.byteLength,
              crc32,
            );
            if (verified.valid) {
              index[1] = buildSlotMetadata(1, stamped, saveName, updatedAt, {
                storageBackend: 'indexeddb',
                migrated: true,
              });
              writeIndexToStorage(index);
              safeStorageSet(LEGACY_MIGRATED_FLAG_KEY, '1');
              migratedSlots.push(1);
              details.push({
                slotId: 1,
                format: encoded.format,
                rawBytes: encoded.rawByteLength,
                storedBytes: encoded.byteLength,
                crc: crc32,
                durationMs: nowPerfMs() - tSlotStart,
              });
            } else {
              failedSlots.push(1);
            }
          } catch {
            failedSlots.push(1);
          }
          break;
        }
      }

      // 2. Iterate ONLY over slots currently in the localStorage index (1..5)
      for (const slotId of SAVE_SLOT_IDS) {
        const meta = index[slotId];
        if (!meta) continue; // Never resurrect deleted slots

        // Skip if a live save is already in progress for this slot
        if (slotWriteQueues.get(slotId)?.inFlight) continue;

        const lsRead = safeStorageGet(getSlotStorageKey(slotId));
        if (!lsRead.ok || lsRead.value === null) continue;

        const parsedLs = safeJsonParse(lsRead.value);
        if (!parsedLs.ok) continue;
        const {rawState} = unwrapBackupPayload(parsedLs.data);
        if (!isMinimumValidFranchiseObject(rawState)) continue;

        let existingRaw: unknown | null = null;
        try {
          existingRaw = await readPrimaryRecordFromDB(db, slotId);
        } catch {
          existingRaw = null;
        }

        const existingValid =
          existingRaw !== null &&
          verifyPrimaryRecordIntegrity(existingRaw).valid;
        const existingIdbMs =
          existingValid && isPrimarySlotRecord(existingRaw)
            ? Date.parse(existingRaw.updatedAt || '')
            : -1;
        const lsMs = meta.lastSavedAt ? Date.parse(meta.lastSavedAt) : -1;

        const needsMigration =
          !existingValid ||
          (meta.storageBackend !== 'indexeddb' &&
            Number.isFinite(lsMs) &&
            lsMs > 0 &&
            (!Number.isFinite(existingIdbMs) || existingIdbMs < lsMs));

        if (!needsMigration) {
          if (meta.storageBackend !== 'indexeddb' || meta.migrated !== true) {
            index[slotId] = {
              ...meta,
              storageBackend: 'indexeddb',
              migrated: true,
            };
            writeIndexToStorage(index);
          }
          continue;
        }

        const tSlotStart = nowPerfMs();
        try {
          const encoded = await encodePayloadForIndexedDB(lsRead.value);
          const crc32 = computeChunkCrc(encoded.payload);
          const updatedAt = meta.lastSavedAt || new Date().toISOString();
          const record: PrimarySlotIndexedDBRecord = {
            slotId: getPrimarySlotIdbKey(slotId),
            numericSlotId: slotId,
            recordKind: 'primary_slot',
            format: encoded.format,
            payload: encoded.payload,
            byteLength: encoded.byteLength,
            rawByteLength: encoded.rawByteLength,
            crc32,
            updatedAt,
            schemaVersion: meta.schemaVersion ?? SCHEMA_VERSION,
            saveName: meta.saveName,
          };

          await writePrimaryRecordToDB(db, record);

          // Read back in the same session and verify BOTH byte length AND computeChunkCrc
          const readBack = await readPrimaryRecordFromDB(db, slotId);
          const verified = verifyPrimaryRecordIntegrity(
            readBack,
            encoded.byteLength,
            crc32,
          );
          if (!verified.valid) {
            console.debug(
              `[DiamondLedger:IDB] migration slot=${slotId} read-back verification FAILED (expected bytes=${encoded.byteLength} crc=${crc32}, got bytes=${verified.computedByteLength} crc=${verified.computedCrc}); keeping localStorage copy.`,
            );
            failedSlots.push(slotId);
            continue;
          }

          // Re-read latest index before committing so we don't clobber concurrent metadata updates
          const latestIndex = loadSaveSlotIndex();
          const latestMeta = latestIndex[slotId] ?? meta;
          index[slotId] = {
            ...latestMeta,
            storageBackend: 'indexeddb',
            migrated: true,
          };
          latestIndex[slotId] = index[slotId];
          writeIndexToStorage(latestIndex);

          const slotDurationMs = nowPerfMs() - tSlotStart;
          migratedSlots.push(slotId);
          details.push({
            slotId,
            format: encoded.format,
            rawBytes: encoded.rawByteLength,
            storedBytes: encoded.byteLength,
            crc: crc32,
            durationMs: slotDurationMs,
          });
        } catch (err) {
          console.debug(
            `[DiamondLedger:IDB] migration slot=${slotId} failed (continuing remaining slots):`,
            err,
          );
          failedSlots.push(slotId);
        }
      }

      const totalDurationMs = nowPerfMs() - tTotalStart;
      if (details.length > 0 || failedSlots.length > 0) {
        const perSlotLog = details
          .map(
            (d) =>
              `slot#${d.slotId}[${d.format} raw=${d.rawBytes}B stored=${d.storedBytes}B crc=${d.crc} ${d.durationMs.toFixed(1)}ms]`,
          )
          .join(', ');
        console.debug(
          `[DiamondLedger:IDB] migration complete: migrated=${migratedSlots.length} failed=${failedSlots.length} totalMs=${totalDurationMs.toFixed(1)} ${perSlotLog}`,
        );
      }

      return {
        skipped: false,
        indexedDBAvailable: true,
        migratedSlots,
        failedSlots,
        details,
        totalDurationMs,
        updatedIndex: loadSaveSlotIndex(),
      };
    } catch (err) {
      console.debug('[DiamondLedger:IDB] migration error:', err);
      return {
        skipped: false,
        indexedDBAvailable: false,
        migratedSlots,
        failedSlots,
        details,
        totalDurationMs: nowPerfMs() - tTotalStart,
        updatedIndex: loadSaveSlotIndex(),
      };
    } finally {
      try {
        db?.close();
      } catch {
        // Ignore close errors
      }
    }
  })();

  return startupMigrationPromise;
}

/**
 * Asynchronous startup health check for all 5 franchise slots.
 * Verifies every IndexedDB-backed slot exists, passes CRC/byte-length verification,
 * decompresses (if DLZ1), and parses cleanly as a valid franchise save.
 * If an IndexedDB record is missing/corrupt but a valid `localStorage` backup exists,
 * the slot remains healthy because `loadSeasonSlotSafeAsync` restores the backup cleanly.
 */
export async function verifyIndexedDBSlotsHealthAsync(
  indexOverride?: SaveSlotIndex,
): Promise<IndexedDBHealthCheckResult> {
  const index = indexOverride ?? loadSaveSlotIndex();
  if (!USE_INDEXEDDB_PRIMARY) {
    return {
      corruptedSlots: inspectSaveSlotHealth(index),
      checkedSlots: [],
      indexedDBAvailable: false,
    };
  }

  const corruptedSlots = createEmptyCorruptedMap();
  const checkedSlots: SaveSlotId[] = [];
  let db: IDBDatabase | null = null;
  let indexedDBAvailable = false;

  try {
    db = await openBrowserSlotsDB();
    indexedDBAvailable = db !== null;

    for (const slotId of SAVE_SLOT_IDS) {
      const meta = index[slotId];
      if (!meta) continue;

      if (meta.storageBackend === 'indexeddb') {
        checkedSlots.push(slotId);
        const localBackupOk =
          inspectSingleSlotPayloadHealth(slotId).status === 'ok';

        if (!db) {
          // IndexedDB unavailable right now — do not flag as corrupted if it may be a transient open issue
          corruptedSlots[slotId] = false;
          continue;
        }

        try {
          const rawRec = await readPrimaryRecordFromDB(db, slotId);
          const decoded = await decodeStoredRecordToRawData(rawRec);
          const {rawState} =
            decoded.ok && decoded.data !== undefined
              ? unwrapBackupPayload(decoded.data)
              : {rawState: null};
          const idbValid = decoded.ok && isMinimumValidFranchiseObject(rawState);
          if (!idbValid && !localBackupOk) {
            corruptedSlots[slotId] = true;
          }
        } catch {
          if (!localBackupOk) {
            corruptedSlots[slotId] = true;
          }
        }
      } else {
        const localCheck = inspectSingleSlotPayloadHealth(slotId);
        if (localCheck.status !== 'ok') {
          corruptedSlots[slotId] = true;
        }
      }
    }
  } catch {
    indexedDBAvailable = false;
  } finally {
    try {
      db?.close();
    } catch {
      // Ignore close errors
    }
  }

  return {
    corruptedSlots,
    checkedSlots,
    indexedDBAvailable,
  };
}

// --- Persistent Storage Request & Quota Estimate Readout ---

let persistRequestedOnce = false;

/**
 * Best-effort request for persistent browser storage (`navigator.storage.persist()`),
 * invoked once on startup. Never throws or blocks.
 */
export async function requestPersistentBrowserStorage(): Promise<boolean> {
  if (persistRequestedOnce) return false;
  persistRequestedOnce = true;
  try {
    if (
      typeof navigator !== 'undefined' &&
      navigator.storage &&
      typeof navigator.storage.persist === 'function'
    ) {
      const granted = await navigator.storage.persist();
      console.debug(
        `[DiamondLedger:Storage] navigator.storage.persist() => ${granted}`,
      );
      return Boolean(granted);
    }
  } catch {
    // Best-effort only
  }
  return false;
}

/**
 * Best-effort browser storage usage & quota readout via `navigator.storage.estimate()`.
 */
export async function getBrowserStorageEstimate(): Promise<BrowserStorageEstimate> {
  try {
    if (
      typeof navigator !== 'undefined' &&
      navigator.storage &&
      typeof navigator.storage.estimate === 'function'
    ) {
      const [estimate, persisted] = await Promise.all([
        navigator.storage.estimate(),
        typeof navigator.storage.persisted === 'function'
          ? navigator.storage.persisted().catch(() => null)
          : Promise.resolve(null),
      ]);
      const usageBytes =
        typeof estimate?.usage === 'number' && Number.isFinite(estimate.usage)
          ? Math.max(0, estimate.usage)
          : 0;
      const quotaBytes =
        typeof estimate?.quota === 'number' && Number.isFinite(estimate.quota)
          ? Math.max(0, estimate.quota)
          : 0;
      const usagePercent =
        quotaBytes > 0 ? Math.min(100, (usageBytes / quotaBytes) * 100) : 0;
      return {
        supported: true,
        usageBytes,
        quotaBytes,
        usagePercent,
        persisted: typeof persisted === 'boolean' ? persisted : null,
      };
    }
  } catch {
    // Best-effort only
  }
  return {
    supported: false,
    usageBytes: 0,
    quotaBytes: 0,
    usagePercent: 0,
    persisted: null,
  };
}

export function formatStorageQuotaBytes(bytes: number): string {
  const safe = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  if (safe >= 1024 * 1024 * 1024) {
    return `${(safe / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  }
  if (safe >= 1024 * 1024) {
    const mb = safe / (1024 * 1024);
    return mb >= 100 ? `${Math.round(mb)} MB` : `${mb.toFixed(1)} MB`;
  }
  if (safe >= 1024) {
    return `${Math.max(1, Math.round(safe / 1024))} KB`;
  }
  return `${Math.round(safe)} B`;
}

// --- Existing Browser Quick-Slot Helpers (SaveBackupModal Quick Slots 1-3) ---
// Keyed by numeric `slotId` (1..3) inside `STORE_NAME` so they NEVER collide with
// primary 5-slot payloads keyed by `'primary_slot_1'..'primary_slot_5'`.

/**
 * Saves a franchise to a Browser Quick Slot (1–3) in IndexedDB.
 * - When `USE_INDEXEDDB_PRIMARY === true`, writes ONLY to IndexedDB (no redundant
 *   best-effort full-payload write to `localStorage`), falling back to `saveSeasonToSlotAsync`
 *   only if IndexedDB is unavailable.
 * - When `USE_INDEXEDDB_PRIMARY === false`, preserves the exact previous behavior.
 */
export async function saveSlotToIndexedDB(
  slotId: SaveSlotId,
  state: SeasonState,
  saveName = '',
): Promise<BrowserSlotSaveResult> {
  const updatedAt = new Date().toISOString();
  const record = buildBrowserSlotRecord(
    slotId,
    state,
    saveName,
    'indexeddb',
    updatedAt,
  );

  let db: IDBDatabase | null = null;
  try {
    db = await openBrowserSlotsDB();
    if (db) {
      await new Promise<void>((resolve, reject) => {
        const tx = db!.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write failed'));
        tx.onabort = () => reject(tx.error ?? new Error('IndexedDB write aborted'));
      });

      // Only mirror to localStorage when USE_INDEXEDDB_PRIMARY is disabled (revert parity)
      let localIndex: SaveSlotIndex | undefined;
      if (!USE_INDEXEDDB_PRIMARY) {
        try {
          const lsRes = saveSeasonToSlot(slotId, state, record.saveName);
          if (lsRes.ok) {
            localIndex = lsRes.index;
          }
        } catch {
          // Ignore localStorage quota failures — IndexedDB already persisted the full franchise!
        }
      }

      return {
        ok: true,
        backend: 'indexeddb',
        meta: stripStateFromRecord(record),
        localIndex,
      };
    }
  } catch {
    // Fall through cleanly to fallback below
  } finally {
    try {
      db?.close();
    } catch {
      // Ignore close errors
    }
  }

  // Automatic fallback to localStorage when IndexedDB is blocked or unavailable
  const fallbackRes = USE_INDEXEDDB_PRIMARY
    ? await saveSeasonToSlotAsync(slotId, state, record.saveName)
    : saveSeasonToSlot(slotId, state, record.saveName);
  if (fallbackRes.ok && fallbackRes.meta) {
    return {
      ok: true,
      backend: fallbackRes.storageBackend ?? 'localstorage',
      meta: {
        ...stripStateFromRecord(record),
        updatedAt: fallbackRes.savedAtIso ?? updatedAt,
        storageBackend: fallbackRes.storageBackend ?? 'localstorage',
      },
      localIndex: fallbackRes.index,
    };
  }

  return {
    ok: false,
    backend: 'localstorage',
    errorMessage:
      fallbackRes.errorMessage ??
      'Could not save to browser storage (IndexedDB unavailable and localStorage is full). Use Download / Share Save (.json) instead.',
  };
}

/**
 * Loads a franchise from Browser Quick Slot (1–3) in IndexedDB, with fallback to
 * the primary slot store (`loadSeasonSlotSafeAsync` when `USE_INDEXEDDB_PRIMARY === true`,
 * or `localStorage` when `USE_INDEXEDDB_PRIMARY === false`).
 */
export async function loadSlotFromIndexedDB(
  slotId: SaveSlotId,
): Promise<BrowserSlotLoadResult> {
  let db: IDBDatabase | null = null;
  let idbRecord: BrowserSaveSlotRecord | null = null;

  try {
    db = await openBrowserSlotsDB();
    if (db) {
      idbRecord = await new Promise<BrowserSaveSlotRecord | null>(
        (resolve, reject) => {
          const tx = db!.transaction(STORE_NAME, 'readonly');
          const store = tx.objectStore(STORE_NAME);
          const req = store.get(slotId);
          req.onsuccess = () => {
            const val = req.result as BrowserSaveSlotRecord | undefined;
            resolve(val && typeof val === 'object' ? val : null);
          };
          req.onerror = () => reject(req.error ?? new Error('IndexedDB read failed'));
        },
      );
    }
  } catch {
    idbRecord = null;
  } finally {
    try {
      db?.close();
    } catch {
      // Ignore close errors
    }
  }

  const lsIndex = loadSaveSlotIndex();
  const lsMeta = lsIndex[slotId];
  const idbMs = idbRecord?.updatedAt ? Date.parse(idbRecord.updatedAt) : -1;
  const lsMs = lsMeta?.lastSavedAt ? Date.parse(lsMeta.lastSavedAt) : -1;

  const tryLoadQuickIdb = (): BrowserSlotLoadResult | null => {
    if (!idbRecord?.state) return null;
    const hydrated = hydrateLeagueState(idbRecord.state);
    if (!hydrated.season) return null;
    return {
      ok: true,
      season: hydrated.season,
      saveName: idbRecord.saveName || hydrated.extractedSaveName,
      migrated: hydrated.migrated,
      backend: 'indexeddb',
      updatedAt: idbRecord.updatedAt,
    };
  };

  const tryLoadPrimaryOrLocal = async (): Promise<BrowserSlotLoadResult | null> => {
    const loaded = USE_INDEXEDDB_PRIMARY
      ? await loadSeasonSlotSafeAsync(slotId)
      : loadSeasonSlotSafe(slotId);
    if (!loaded.ok || !loaded.season) return null;
    return {
      ok: true,
      season: loaded.season,
      saveName: lsMeta?.saveName,
      migrated: loaded.migrated,
      backend: loaded.storageBackend ?? 'localstorage',
      updatedAt: lsMeta?.lastSavedAt,
    };
  };

  if (idbRecord && (!lsMeta || idbMs >= lsMs - 1000)) {
    const fromIdb = tryLoadQuickIdb();
    if (fromIdb) return fromIdb;
    const fromOther = await tryLoadPrimaryOrLocal();
    if (fromOther) return fromOther;
  } else {
    const fromOther = await tryLoadPrimaryOrLocal();
    if (fromOther) return fromOther;
    const fromIdb = tryLoadQuickIdb();
    if (fromIdb) return fromIdb;
  }

  return {
    ok: false,
    season: null,
    migrated: false,
    errorMessage: `Browser Slot #${slotId} is empty or could not be restored cleanly.`,
  };
}

/**
 * Reads a stored IndexedDB (or localStorage fallback) browser save slot and
 * serializes its full Schema v12 franchise save JSON safely (with circular-
 * reference handling) without loading or modifying the active game session.
 */
export async function exportBrowserSlotRawJson(
  slotId: SaveSlotId | number,
): Promise<string | null> {
  if (!SAVE_SLOT_IDS.includes(slotId as SaveSlotId)) {
    return null;
  }
  const loaded = await loadSlotFromIndexedDB(slotId as SaveSlotId);
  if (!loaded.ok || !loaded.season) {
    return null;
  }
  const team =
    loaded.season.teams[loaded.season.userTeamId] ??
    Object.values(loaded.season.teams)[0];
  const fallbackName = team
    ? defaultSaveNameForClub(team.city, team.mascot)
    : `Franchise Slot ${slotId}`;
  const resolvedName = sanitizeSaveName(
    loaded.saveName || fallbackName,
    fallbackName,
  );
  return serializeFullSchemaV12SaveJson(loaded.season, resolvedName);
}

/**
 * Lists metadata for Browser Save Slots from IndexedDB, seamlessly merging
 * primary slot entries (`primary_slot_1..5`) and `localStorage` fallback slots.
 */
export async function listIndexedDBSlots(
  slotIds: SaveSlotId[] = SAVE_SLOT_IDS,
): Promise<BrowserSlotListResult> {
  const slots: Record<SaveSlotId, BrowserSaveSlotMeta | null> = {
    1: null,
    2: null,
    3: null,
    4: null,
    5: null,
  };
  const primaryRecordsById = new Map<SaveSlotId, PrimarySlotIndexedDBRecord>();
  let indexedDBAvailable = false;
  let db: IDBDatabase | null = null;

  try {
    db = await openBrowserSlotsDB();
    if (db) {
      indexedDBAvailable = true;
      const records = await new Promise<unknown[]>((resolve, reject) => {
        const tx = db!.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => {
          resolve(Array.isArray(req.result) ? req.result : []);
        };
        req.onerror = () =>
          reject(req.error ?? new Error('IndexedDB list failed'));
      });

      for (const rec of records) {
        if (!rec || typeof rec !== 'object') continue;
        if (isPrimarySlotRecord(rec)) {
          if (slotIds.includes(rec.numericSlotId)) {
            primaryRecordsById.set(rec.numericSlotId, rec);
          }
          continue;
        }
        const quickRec = rec as BrowserSaveSlotRecord;
        if (
          typeof quickRec.slotId === 'number' &&
          slotIds.includes(quickRec.slotId as SaveSlotId)
        ) {
          slots[quickRec.slotId as SaveSlotId] = stripStateFromRecord({
            ...quickRec,
            storageBackend: 'indexeddb',
          });
        }
      }
    }
  } catch {
    indexedDBAvailable = false;
  } finally {
    try {
      db?.close();
    } catch {
      // Ignore close errors
    }
  }

  // Merge primary IndexedDB slots & existing localStorage slots (preferring the newer timestamp)
  try {
    const lsIndex = loadSaveSlotIndex();
    for (const id of slotIds) {
      const lsMeta = lsIndex[id];
      if (!lsMeta) continue;

      let candidateMeta: BrowserSaveSlotMeta | null = null;
      const primaryRec = primaryRecordsById.get(id);
      if (USE_INDEXEDDB_PRIMARY && primaryRec) {
        candidateMeta = {
          slotId: id,
          saveName: lsMeta.saveName || primaryRec.saveName,
          teamId: lsMeta.teamId,
          teamName: lsMeta.teamName,
          teamAbbr: lsMeta.teamAbbr,
          seasonYear: lsMeta.seasonYear,
          currentDay:
            typeof primaryRec.currentDay === 'number' &&
            Number.isFinite(primaryRec.currentDay)
              ? Math.max(1, Math.round(primaryRec.currentDay))
              : 1,
          currentDateLabel: lsMeta.currentDateLabel || 'Apr 1',
          phaseLabel: lsMeta.phaseLabel || 'Regular Season',
          wins: lsMeta.wins,
          losses: lsMeta.losses,
          updatedAt: primaryRec.updatedAt || lsMeta.lastSavedAt,
          sizeBytes: primaryRec.byteLength || primaryRec.rawByteLength || 0,
          storageBackend: 'indexeddb',
        };
      } else {
        candidateMeta = buildFallbackMetaFromLocalStorage(id, lsMeta);
      }

      if (!candidateMeta) continue;

      const existingQuick = slots[id];
      if (!existingQuick) {
        slots[id] = candidateMeta;
      } else {
        const quickMs = Date.parse(existingQuick.updatedAt || '');
        const candMs = Date.parse(candidateMeta.updatedAt || '');
        if (
          Number.isFinite(candMs) &&
          (!Number.isFinite(quickMs) || candMs > quickMs + 1000)
        ) {
          slots[id] = candidateMeta;
        }
      }
    }
  } catch {
    // Ignore localStorage read errors
  }

  return {
    slots,
    indexedDBAvailable,
  };
}

/**
 * Deletes a save slot from IndexedDB (quick slot + primary slot when enabled)
 * and removes its `localStorage` entry.
 */
export async function deleteSlotFromIndexedDB(
  slotId: SaveSlotId,
): Promise<{ok: boolean; localIndex?: SaveSlotIndex}> {
  let db: IDBDatabase | null = null;
  try {
    db = await openBrowserSlotsDB();
    if (db) {
      await deleteKeyFromDB(db, slotId);
    }
  } catch {
    // Continue to clean primary / localStorage entries
  } finally {
    try {
      db?.close();
    } catch {
      // Ignore close errors
    }
  }

  let localIndex: SaveSlotIndex | undefined;
  try {
    localIndex = USE_INDEXEDDB_PRIMARY
      ? await deleteSaveSlotAsync(slotId)
      : deleteSaveSlot(slotId);
  } catch {
    // Ignore localStorage errors
  }

  return {ok: true, localIndex};
}
