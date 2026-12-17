export type RosterTableKey =
  | 'proHitters'
  | 'proPitchers'
  | 'minorsHitters'
  | 'minorsPitchers';

export type RosterColumnAlign = 'center' | 'right';

export interface RosterColumnMeta {
  id: string;
  label: string;
  fullName: string;
  align: RosterColumnAlign;
}

export interface RosterTableColumnPrefs {
  order: string[];
  hidden: string[];
}

export type RosterColumnsConfig = Record<
  RosterTableKey,
  RosterTableColumnPrefs
>;

const LEGACY_ROSTER_COLUMNS_STORAGE_KEY_V1 = 'diamond_ledger_roster_cols_v1';
const LEGACY_ROSTER_COLUMNS_STORAGE_KEY_V2 = 'diamond_ledger_roster_cols_v2';
const LEGACY_ROSTER_COLUMNS_STORAGE_KEY_V3 = 'diamond_ledger_roster_cols_v3';
const LEGACY_ROSTER_COLUMNS_STORAGE_KEY_V4 = 'diamond_ledger_roster_cols_v4';
const LEGACY_ROSTER_COLUMNS_STORAGE_KEY_V5 = 'diamond_ledger_roster_cols_v5';
const LEGACY_ROSTER_COLUMNS_STORAGE_KEY_V6 = 'diamond_ledger_roster_cols_v6';
const LEGACY_ROSTER_COLUMNS_STORAGE_KEY_V7 = 'diamond_ledger_roster_cols_v7';
export const ROSTER_COLUMNS_STORAGE_KEY = 'diamond_ledger_roster_cols_v8';

export const ROSTER_TABLE_TITLES: Record<RosterTableKey, string> = {
  proHitters: 'Pro Hitters — Column Order',
  proPitchers: 'Pro Pitchers — Column Order',
  minorsHitters: 'Minors Hitters — Column Order',
  minorsPitchers: 'Minors Pitchers — Column Order',
};

export const ROSTER_COLUMN_DEFAULTS: Record<
  RosterTableKey,
  readonly RosterColumnMeta[]
> = {
  proHitters: [
    {id: 'ovr', label: 'OVR', fullName: 'Overall Rating', align: 'center'},
    {id: 'g', label: 'G', fullName: 'Games Played', align: 'right'},
    {id: 'ab', label: 'AB', fullName: 'At-Bats', align: 'right'},
    {id: 'h', label: 'H', fullName: 'Hits', align: 'right'},
    {id: 'avg', label: 'AVG', fullName: 'Batting Average', align: 'right'},
    {id: 'r', label: 'R', fullName: 'Runs Scored', align: 'right'},
    {id: 'rbi', label: 'RBI', fullName: 'Runs Batted In', align: 'right'},
    {id: 'hr', label: 'HR', fullName: 'Home Runs', align: 'right'},
    {id: 'bb', label: 'BB', fullName: 'Walks', align: 'right'},
    {id: 'k', label: 'K', fullName: 'Strikeouts', align: 'right'},
    {
      id: 'woba',
      label: 'wOBA',
      fullName: 'Weighted On-Base Average',
      align: 'right',
    },
    {id: 'obp', label: 'OBP', fullName: 'On-Base Percentage', align: 'right'},
    {id: 'slg', label: 'SLG', fullName: 'Slugging Percentage', align: 'right'},
    {id: 'ops', label: 'OPS', fullName: 'On-Base Plus Slugging', align: 'right'},
    {id: 'rc', label: 'RC', fullName: 'Runs Created', align: 'right'},
    {id: 'war', label: 'WAR', fullName: 'Wins Above Replacement', align: 'right'},
    {id: '1b', label: '1B', fullName: 'Singles', align: 'right'},
    {id: '2b', label: '2B', fullName: 'Doubles', align: 'right'},
    {id: '3b', label: '3B', fullName: 'Triples', align: 'right'},
    {id: 'sf', label: 'SF', fullName: 'Sacrifice Flies', align: 'right'},
    {id: 'sb', label: 'SB', fullName: 'Stolen Bases', align: 'right'},
    {id: 'sba', label: 'SBA', fullName: 'Stolen Base Attempts', align: 'right'},
    {
      id: 'sbPct',
      label: 'SB%',
      fullName: 'Stolen Base Percentage',
      align: 'right',
    },
    {id: 'tb', label: 'TB', fullName: 'Total Bases', align: 'right'},
    {id: 'pa', label: 'PA', fullName: 'Plate Appearances', align: 'right'},
    {id: 'e', label: 'E', fullName: 'Fielding Errors', align: 'right'},
    {
      id: 'hrPct',
      label: 'HR%',
      fullName: 'Home Run Rate (HR / PA)',
      align: 'right',
    },
    {
      id: 'kPct',
      label: 'K%',
      fullName: 'Strikeout Rate (K / PA)',
      align: 'right',
    },
    {
      id: 'bbPct',
      label: 'BB%',
      fullName: 'Walk Rate (BB / PA)',
      align: 'right',
    },
    {id: 'fan', label: 'FAN', fullName: 'Fan Sentiment', align: 'center'},
    {id: 'con', label: 'CON', fullName: 'Contact', align: 'center'},
    {id: 'pwr', label: 'PWR', fullName: 'Power', align: 'center'},
    {id: 'spd', label: 'SPD', fullName: 'Speed', align: 'center'},
    {id: 'def', label: 'DEF', fullName: 'Defense', align: 'center'},
    {
      id: 'contract',
      label: 'CONTRACT',
      fullName: 'Contract Salary & Years',
      align: 'right',
    },
  ],
  proPitchers: [
    {id: 'ovr', label: 'OVR', fullName: 'Overall Rating', align: 'center'},
    {id: 'w', label: 'W', fullName: 'Wins', align: 'right'},
    {id: 'l', label: 'L', fullName: 'Losses', align: 'right'},
    {id: 'ip', label: 'IP', fullName: 'Innings Pitched', align: 'right'},
    {id: 'era', label: 'ERA', fullName: 'Earned Run Average', align: 'right'},
    {id: 'h', label: 'H', fullName: 'Hits Allowed', align: 'right'},
    {id: 'so', label: 'SO', fullName: 'Strikeouts', align: 'right'},
    {id: 'bb', label: 'BB', fullName: 'Walks Allowed', align: 'right'},
    {
      id: 'whip',
      label: 'WHIP',
      fullName: 'Walks & Hits per IP',
      align: 'right',
    },
    {
      id: 'baa',
      label: 'BAA',
      fullName: 'Batting Average Against',
      align: 'right',
    },
    {id: 'k9', label: 'K/9', fullName: 'Strikeouts per 9 IP', align: 'right'},
    {id: 'bb9', label: 'BB/9', fullName: 'Walks per 9 IP', align: 'right'},
    {id: 'sv', label: 'SV', fullName: 'Saves', align: 'right'},
    {id: 'bs', label: 'BS', fullName: 'Blown Saves', align: 'right'},
    {id: 'qs', label: 'QS', fullName: 'Quality Starts', align: 'right'},
    {id: 'war', label: 'WAR', fullName: 'Wins Above Replacement', align: 'right'},
    {
      id: 'fip',
      label: 'FIP',
      fullName: 'Fielding Independent Pitching',
      align: 'right',
    },
    {id: 'g', label: 'G', fullName: 'Games Pitched', align: 'right'},
    {id: 'gs', label: 'GS', fullName: 'Games Started', align: 'right'},
    {id: 'cg', label: 'CG', fullName: 'Complete Games', align: 'right'},
    {id: 'sho', label: 'SHO', fullName: 'Shutouts', align: 'right'},
    {id: 'r', label: 'R', fullName: 'Runs Allowed', align: 'right'},
    {id: 'er', label: 'ER', fullName: 'Earned Runs Allowed', align: 'right'},
    {id: 'e', label: 'E', fullName: 'Fielding Errors', align: 'right'},
    {id: 'fan', label: 'FAN', fullName: 'Fan Sentiment', align: 'center'},
    {id: 'velo', label: 'VELO', fullName: 'Velocity Rating', align: 'center'},
    {id: 'ctrl', label: 'CTRL', fullName: 'Control Rating', align: 'center'},
    {id: 'mov', label: 'MOV', fullName: 'Movement Rating', align: 'center'},
    {
      id: 'mph',
      label: 'MPH',
      fullName: 'Fastball Velocity (MPH)',
      align: 'center',
    },
    {id: 'stam', label: 'STAM', fullName: 'Stamina', align: 'center'},
    {id: 'def', label: 'DEF', fullName: 'Defense Rating', align: 'center'},
    {
      id: 'contract',
      label: 'CONTRACT',
      fullName: 'Contract Salary & Years',
      align: 'right',
    },
  ],
  minorsHitters: [
    {id: 'ovr', label: 'OVR', fullName: 'Overall Rating', align: 'center'},
    {id: 'pot', label: 'POT', fullName: 'Potential Rating', align: 'center'},
    {id: 'g', label: 'G', fullName: 'Games Played', align: 'right'},
    {id: 'ab', label: 'AB', fullName: 'At-Bats', align: 'right'},
    {id: 'h', label: 'H', fullName: 'Hits', align: 'right'},
    {id: 'avg', label: 'AVG', fullName: 'Batting Average', align: 'right'},
    {id: 'r', label: 'R', fullName: 'Runs Scored', align: 'right'},
    {id: 'rbi', label: 'RBI', fullName: 'Runs Batted In', align: 'right'},
    {id: 'hr', label: 'HR', fullName: 'Home Runs', align: 'right'},
    {id: 'bb', label: 'BB', fullName: 'Walks', align: 'right'},
    {id: 'k', label: 'K', fullName: 'Strikeouts', align: 'right'},
    {
      id: 'woba',
      label: 'wOBA',
      fullName: 'Weighted On-Base Average',
      align: 'right',
    },
    {id: 'obp', label: 'OBP', fullName: 'On-Base Percentage', align: 'right'},
    {id: 'slg', label: 'SLG', fullName: 'Slugging Percentage', align: 'right'},
    {id: 'ops', label: 'OPS', fullName: 'On-Base Plus Slugging', align: 'right'},
    {id: 'rc', label: 'RC', fullName: 'Runs Created', align: 'right'},
    {id: 'war', label: 'WAR', fullName: 'Wins Above Replacement', align: 'right'},
    {id: '1b', label: '1B', fullName: 'Singles', align: 'right'},
    {id: '2b', label: '2B', fullName: 'Doubles', align: 'right'},
    {id: '3b', label: '3B', fullName: 'Triples', align: 'right'},
    {id: 'sf', label: 'SF', fullName: 'Sacrifice Flies', align: 'right'},
    {id: 'sb', label: 'SB', fullName: 'Stolen Bases', align: 'right'},
    {id: 'sba', label: 'SBA', fullName: 'Stolen Base Attempts', align: 'right'},
    {
      id: 'sbPct',
      label: 'SB%',
      fullName: 'Stolen Base Percentage',
      align: 'right',
    },
    {id: 'tb', label: 'TB', fullName: 'Total Bases', align: 'right'},
    {id: 'pa', label: 'PA', fullName: 'Plate Appearances', align: 'right'},
    {id: 'e', label: 'E', fullName: 'Fielding Errors', align: 'right'},
    {
      id: 'hrPct',
      label: 'HR%',
      fullName: 'Home Run Rate (HR / PA)',
      align: 'right',
    },
    {
      id: 'kPct',
      label: 'K%',
      fullName: 'Strikeout Rate (K / PA)',
      align: 'right',
    },
    {
      id: 'bbPct',
      label: 'BB%',
      fullName: 'Walk Rate (BB / PA)',
      align: 'right',
    },
    {id: 'fan', label: 'FAN', fullName: 'Fan Sentiment', align: 'center'},
    {id: 'con', label: 'CON', fullName: 'Contact', align: 'center'},
    {id: 'pwr', label: 'PWR', fullName: 'Power', align: 'center'},
    {id: 'spd', label: 'SPD', fullName: 'Speed', align: 'center'},
    {id: 'def', label: 'DEF', fullName: 'Defense', align: 'center'},
  ],
  minorsPitchers: [
    {id: 'ovr', label: 'OVR', fullName: 'Overall Rating', align: 'center'},
    {id: 'pot', label: 'POT', fullName: 'Potential Rating', align: 'center'},
    {id: 'w', label: 'W', fullName: 'Wins', align: 'right'},
    {id: 'l', label: 'L', fullName: 'Losses', align: 'right'},
    {id: 'ip', label: 'IP', fullName: 'Innings Pitched', align: 'right'},
    {id: 'era', label: 'ERA', fullName: 'Earned Run Average', align: 'right'},
    {id: 'h', label: 'H', fullName: 'Hits Allowed', align: 'right'},
    {id: 'so', label: 'SO', fullName: 'Strikeouts', align: 'right'},
    {id: 'bb', label: 'BB', fullName: 'Walks Allowed', align: 'right'},
    {
      id: 'whip',
      label: 'WHIP',
      fullName: 'Walks & Hits per IP',
      align: 'right',
    },
    {
      id: 'baa',
      label: 'BAA',
      fullName: 'Batting Average Against',
      align: 'right',
    },
    {id: 'k9', label: 'K/9', fullName: 'Strikeouts per 9 IP', align: 'right'},
    {id: 'bb9', label: 'BB/9', fullName: 'Walks per 9 IP', align: 'right'},
    {id: 'sv', label: 'SV', fullName: 'Saves', align: 'right'},
    {id: 'bs', label: 'BS', fullName: 'Blown Saves', align: 'right'},
    {id: 'qs', label: 'QS', fullName: 'Quality Starts', align: 'right'},
    {id: 'war', label: 'WAR', fullName: 'Wins Above Replacement', align: 'right'},
    {
      id: 'fip',
      label: 'FIP',
      fullName: 'Fielding Independent Pitching',
      align: 'right',
    },
    {id: 'g', label: 'G', fullName: 'Games Pitched', align: 'right'},
    {id: 'gs', label: 'GS', fullName: 'Games Started', align: 'right'},
    {id: 'cg', label: 'CG', fullName: 'Complete Games', align: 'right'},
    {id: 'sho', label: 'SHO', fullName: 'Shutouts', align: 'right'},
    {id: 'r', label: 'R', fullName: 'Runs Allowed', align: 'right'},
    {id: 'er', label: 'ER', fullName: 'Earned Runs Allowed', align: 'right'},
    {id: 'e', label: 'E', fullName: 'Fielding Errors', align: 'right'},
    {id: 'fan', label: 'FAN', fullName: 'Fan Sentiment', align: 'center'},
    {id: 'velo', label: 'VELO', fullName: 'Velocity Rating', align: 'center'},
    {id: 'ctrl', label: 'CTRL', fullName: 'Control Rating', align: 'center'},
    {id: 'mov', label: 'MOV', fullName: 'Movement Rating', align: 'center'},
    {
      id: 'mph',
      label: 'MPH',
      fullName: 'Fastball Velocity (MPH)',
      align: 'center',
    },
    {id: 'stam', label: 'STAM', fullName: 'Stamina', align: 'center'},
    {id: 'def', label: 'DEF', fullName: 'Defense Rating', align: 'center'},
    {
      id: 'contract',
      label: 'CONTRACT',
      fullName: 'Contract Salary & Years',
      align: 'right',
    },
    {
      id: 'actions',
      label: 'ACTIONS',
      fullName: 'Roster Actions (Call Up)',
      align: 'right',
    },
  ],
};

const DEFAULT_HIDDEN_COLUMNS: Partial<
  Record<RosterTableKey, readonly string[]>
> = {};

const ALL_TABLE_KEYS: readonly RosterTableKey[] = [
  'proHitters',
  'proPitchers',
  'minorsHitters',
  'minorsPitchers',
];

export function getDefaultTablePrefs(
  tableKey: RosterTableKey,
): RosterTableColumnPrefs {
  return {
    order: ROSTER_COLUMN_DEFAULTS[tableKey].map((col) => col.id),
    hidden: [...(DEFAULT_HIDDEN_COLUMNS[tableKey] ?? [])],
  };
}

export function getDefaultRosterColumnsConfig(): RosterColumnsConfig {
  return {
    proHitters: getDefaultTablePrefs('proHitters'),
    proPitchers: getDefaultTablePrefs('proPitchers'),
    minorsHitters: getDefaultTablePrefs('minorsHitters'),
    minorsPitchers: getDefaultTablePrefs('minorsPitchers'),
  };
}

export function hydrateTablePrefs(
  tableKey: RosterTableKey,
  raw: unknown,
): RosterTableColumnPrefs {
  const defaults = ROSTER_COLUMN_DEFAULTS[tableKey];
  const validIds = new Set(defaults.map((c) => c.id));
  const defaultOrder = defaults.map((c) => c.id);
  const defaultHiddenSet = new Set(DEFAULT_HIDDEN_COLUMNS[tableKey] ?? []);

  if (!raw || typeof raw !== 'object') {
    return {order: defaultOrder, hidden: Array.from(defaultHiddenSet)};
  }

  const record = raw as {order?: unknown; hidden?: unknown};
  const savedOrder = Array.isArray(record.order) ? record.order : [];
  const seen = new Set<string>();
  const hydratedOrder: string[] = [];

  for (const item of savedOrder) {
    if (typeof item === 'string' && validIds.has(item) && !seen.has(item)) {
      seen.add(item);
      hydratedOrder.push(item);
    }
  }

  const savedHidden = Array.isArray(record.hidden) ? record.hidden : [];
  const hiddenSet = new Set<string>();
  for (const item of savedHidden) {
    if (typeof item === 'string' && validIds.has(item)) {
      hiddenSet.add(item);
    }
  }

  // Append any newly introduced columns that weren't in saved storage
  for (const id of defaultOrder) {
    if (!seen.has(id)) {
      seen.add(id);
      hydratedOrder.push(id);
      if (defaultHiddenSet.has(id)) {
        hiddenSet.add(id);
      }
    }
  }

  // Guarantee at least 1 stat column always remains visible
  if (hiddenSet.size >= defaultOrder.length) {
    hiddenSet.clear();
  }

  return {
    order: hydratedOrder,
    hidden: Array.from(hiddenSet),
  };
}

export function loadRosterColumnsConfig(): RosterColumnsConfig {
  const defaults = getDefaultRosterColumnsConfig();
  if (typeof window === 'undefined') return defaults;
  try {
    const rawStr = window.localStorage.getItem(ROSTER_COLUMNS_STORAGE_KEY);
    if (rawStr) {
      const parsed: unknown = JSON.parse(rawStr);
      if (!parsed || typeof parsed !== 'object') return defaults;
      const obj = parsed as Record<string, unknown>;
      const hydrated = {...defaults};
      for (const key of ALL_TABLE_KEYS) {
        hydrated[key] = hydrateTablePrefs(key, obj[key]);
      }
      return hydrated;
    }

    // Migrate legacy v7 storage: adopt ONLY the updated Pros Pitchers & Minors
    // Pitchers default column layouts (inserting MOV directly next to VELO & CTRL)
    // while leaving Pros Batters and Minors Batters user configs 100% intact.
    const legacyV7Str = window.localStorage.getItem(
      LEGACY_ROSTER_COLUMNS_STORAGE_KEY_V7,
    );
    if (legacyV7Str) {
      const parsedV7: unknown = JSON.parse(legacyV7Str);
      if (parsedV7 && typeof parsedV7 === 'object') {
        const obj = parsedV7 as Record<string, unknown>;
        const migrated: RosterColumnsConfig = {
          proHitters: hydrateTablePrefs('proHitters', obj.proHitters),
          proPitchers: defaults.proPitchers,
          minorsHitters: hydrateTablePrefs('minorsHitters', obj.minorsHitters),
          minorsPitchers: defaults.minorsPitchers,
        };
        saveRosterColumnsConfig(migrated);
        return migrated;
      }
    }

    // Migrate legacy v6 storage: adopt updated Pros Pitchers & Minors Pitchers
    // defaults while leaving Pros Batters and Minors Batters 100% intact.
    const legacyV6Str = window.localStorage.getItem(
      LEGACY_ROSTER_COLUMNS_STORAGE_KEY_V6,
    );
    if (legacyV6Str) {
      const parsedV6: unknown = JSON.parse(legacyV6Str);
      if (parsedV6 && typeof parsedV6 === 'object') {
        const obj = parsedV6 as Record<string, unknown>;
        const migrated: RosterColumnsConfig = {
          proHitters: hydrateTablePrefs('proHitters', obj.proHitters),
          proPitchers: defaults.proPitchers,
          minorsHitters: hydrateTablePrefs('minorsHitters', obj.minorsHitters),
          minorsPitchers: defaults.minorsPitchers,
        };
        saveRosterColumnsConfig(migrated);
        return migrated;
      }
    }

    // Migrate legacy v5 storage: adopt updated Pitchers & Minors defaults while
    // leaving Pros Batters (proHitters) user customizations 100% intact.
    const legacyV5Str = window.localStorage.getItem(
      LEGACY_ROSTER_COLUMNS_STORAGE_KEY_V5,
    );
    if (legacyV5Str) {
      const parsedV5: unknown = JSON.parse(legacyV5Str);
      if (parsedV5 && typeof parsedV5 === 'object') {
        const obj = parsedV5 as Record<string, unknown>;
        const migrated: RosterColumnsConfig = {
          proHitters: hydrateTablePrefs('proHitters', obj.proHitters),
          proPitchers: defaults.proPitchers,
          minorsHitters: defaults.minorsHitters,
          minorsPitchers: defaults.minorsPitchers,
        };
        saveRosterColumnsConfig(migrated);
        return migrated;
      }
    }

    // Migrate legacy v4 / v3 storage: adopt updated proPitchers, minorsHitters,
    // and minorsPitchers defaults while preserving proHitters customizations.
    const legacyV4OrV3Str =
      window.localStorage.getItem(LEGACY_ROSTER_COLUMNS_STORAGE_KEY_V4) ??
      window.localStorage.getItem(LEGACY_ROSTER_COLUMNS_STORAGE_KEY_V3);
    if (legacyV4OrV3Str) {
      const parsedPrev: unknown = JSON.parse(legacyV4OrV3Str);
      if (parsedPrev && typeof parsedPrev === 'object') {
        const obj = parsedPrev as Record<string, unknown>;
        const migrated: RosterColumnsConfig = {
          proHitters: hydrateTablePrefs('proHitters', obj.proHitters),
          proPitchers: defaults.proPitchers,
          minorsHitters: defaults.minorsHitters,
          minorsPitchers: defaults.minorsPitchers,
        };
        saveRosterColumnsConfig(migrated);
        return migrated;
      }
    }

    // Migrate legacy v2 / v1 storage: adopt all updated defaults cleanly.
    const legacyStr =
      window.localStorage.getItem(LEGACY_ROSTER_COLUMNS_STORAGE_KEY_V2) ??
      window.localStorage.getItem(LEGACY_ROSTER_COLUMNS_STORAGE_KEY_V1);
    if (legacyStr) {
      saveRosterColumnsConfig(defaults);
      return defaults;
    }

    return defaults;
  } catch {
    return defaults;
  }
}

export function saveRosterColumnsConfig(config: RosterColumnsConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      ROSTER_COLUMNS_STORAGE_KEY,
      JSON.stringify(config),
    );
  } catch {
    // Ignore storage quota or private-mode errors safely
  }
}

export function getOrderedColumnsForTable(
  tableKey: RosterTableKey,
  prefs: RosterTableColumnPrefs,
): RosterColumnMeta[] {
  const defaults = ROSTER_COLUMN_DEFAULTS[tableKey];
  const byId = new Map(defaults.map((col) => [col.id, col]));
  const result: RosterColumnMeta[] = [];
  const seen = new Set<string>();

  for (const id of prefs.order) {
    const col = byId.get(id);
    if (col && !seen.has(id)) {
      seen.add(id);
      result.push(col);
    }
  }

  for (const col of defaults) {
    if (!seen.has(col.id)) {
      seen.add(col.id);
      result.push(col);
    }
  }

  return result;
}

export function getVisibleColumnsForTable(
  tableKey: RosterTableKey,
  prefs: RosterTableColumnPrefs,
): RosterColumnMeta[] {
  const ordered = getOrderedColumnsForTable(tableKey, prefs);
  const hiddenSet = new Set(prefs.hidden);
  const visible = ordered.filter((col) => !hiddenSet.has(col.id));
  return visible.length > 0 ? visible : ordered.slice(0, 1);
}

export function moveColumnInPrefs(
  prefs: RosterTableColumnPrefs,
  colId: string,
  direction: -1 | 1,
): RosterTableColumnPrefs {
  const idx = prefs.order.indexOf(colId);
  if (idx < 0) return prefs;
  const nextIdx = idx + direction;
  if (nextIdx < 0 || nextIdx >= prefs.order.length) return prefs;
  const nextOrder = [...prefs.order];
  const tmp = nextOrder[idx];
  nextOrder[idx] = nextOrder[nextIdx];
  nextOrder[nextIdx] = tmp;
  return {
    ...prefs,
    order: nextOrder,
  };
}

export function swapColumnsInPrefs(
  prefs: RosterTableColumnPrefs,
  colAId: string,
  colBId: string,
): RosterTableColumnPrefs {
  if (colAId === colBId) return prefs;
  const idxA = prefs.order.indexOf(colAId);
  const idxB = prefs.order.indexOf(colBId);
  if (idxA < 0 || idxB < 0) return prefs;
  const nextOrder = [...prefs.order];
  nextOrder[idxA] = colBId;
  nextOrder[idxB] = colAId;
  return {
    ...prefs,
    order: nextOrder,
  };
}

export function toggleColumnVisibilityInPrefs(
  prefs: RosterTableColumnPrefs,
  colId: string,
): RosterTableColumnPrefs {
  const hiddenSet = new Set(prefs.hidden);
  if (hiddenSet.has(colId)) {
    hiddenSet.delete(colId);
    return {
      ...prefs,
      hidden: Array.from(hiddenSet),
    };
  }
  const visibleCount = prefs.order.filter((id) => !hiddenSet.has(id)).length;
  if (visibleCount <= 1) {
    return prefs;
  }
  hiddenSet.add(colId);
  return {
    ...prefs,
    hidden: Array.from(hiddenSet),
  };
}

export function isTableCustomized(
  tableKey: RosterTableKey,
  prefs: RosterTableColumnPrefs,
): boolean {
  const defaults = ROSTER_COLUMN_DEFAULTS[tableKey];
  const defaultHidden = new Set(DEFAULT_HIDDEN_COLUMNS[tableKey] ?? []);
  const currentHidden = new Set(prefs.hidden);
  if (currentHidden.size !== defaultHidden.size) return true;
  for (const id of defaultHidden) {
    if (!currentHidden.has(id)) return true;
  }
  if (prefs.order.length !== defaults.length) return true;
  for (let i = 0; i < defaults.length; i++) {
    if (prefs.order[i] !== defaults[i].id) return true;
  }
  return false;
}
