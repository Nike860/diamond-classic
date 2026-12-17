import type {Player} from '../baseballTypes';

// ============================================================================
// SHARED LEAF HELPERS (TYPE-ONLY IMPORTS — ZERO RUNTIME DEPENDENCIES)
// ============================================================================

export function safeNonNegInt(v: unknown): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return 0;
  return Math.max(0, Math.round(v));
}

export function clampLocal(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function round1Local(v: number): number {
  return Math.round(v * 10) / 10;
}

/**
 * Role-only pitcher check (`'SP' | 'RP' | 'CL'`).
 * Kept strictly separate from `isPitcherPlayer`.
 */
export function isPitcherRole(role: Player['role']): boolean {
  return role === 'SP' || role === 'RP' || role === 'CL';
}

/**
 * Null-safe player pitcher check: returns `true` when either `role` or `position`
 * is `'SP' | 'RP' | 'CL'`; returns `false` for `null | undefined`.
 * Kept strictly separate from role-only `isPitcherRole`.
 */
export function isPitcherPlayer(
  p: Partial<Pick<Player, 'role' | 'position'>> | null | undefined,
): boolean {
  if (!p) return false;
  return (
    p.role === 'SP' ||
    p.role === 'RP' ||
    p.role === 'CL' ||
    p.position === 'SP' ||
    p.position === 'RP' ||
    p.position === 'CL'
  );
}
