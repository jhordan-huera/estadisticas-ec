// Radiografía de la fecha: qué equipo protagoniza la mejor historia y por qué.
// Cada equipo junta sus motivos (rachas, subidas en la tabla, rachas que cortó, goleadas…) y se
// queda con el de más puntaje. Gana el mejor equipo que no haya salido en las últimas
// radiografías: ni un récord salta esa rotación (si no, una racha histórica acapararía meses).

import type { TableRules } from '../core/config.ts';
import { matchdays, type Matchday } from './matchday.ts';
import { leagueMatches, seasonTables, tableMovement } from './season.ts';
import { teamProfile, type Streaks } from './team.ts';
import { byKickoff, isFinished, outcomeFor, type Outcome, type SeasonData, type StatMatch } from './types.ts';

export type SpotlightKind =
  | 'racha-victorias'
  | 'invicto'
  | 'racha-derrotas'
  | 'sin-ganar'
  | 'valla-invicta'
  | 'goleando'
  | 'subida'
  | 'caida'
  | 'corto-racha'
  | 'nuevo-lider'
  | 'goleada';

export interface SpotlightReason {
  kind: SpotlightKind;
  /** Partidos de la racha, puestos que se movió, goles de diferencia… según el tipo. */
  value: number;
  /** Rival del partido que originó el motivo (racha cortada, goleada). */
  opponentId?: number;
  /** Marcador de ese partido, desde el punto de vista del equipo ("4-0"). */
  score?: string;
  /** En una racha cortada: qué racha tenía el rival. */
  brokenStreak?: 'victorias' | 'invicto';
  /** Tabla en la que pasó (líder de un grupo). */
  table?: string;
  /** Ningún otro equipo tuvo una racha así de larga en la temporada. */
  record?: boolean;
}

export interface SpotlightCandidate {
  teamId: number;
  reason: SpotlightReason;
  score: number;
}

/** Cuántas radiografías anteriores bloquean repetir equipo. */
export const SPOTLIGHT_ROTATION = 3;

/** Rachas: desde cuántos partidos cuentan, cuánto vale cada partido y el tope del puntaje. */
const STREAK_RULES: { kind: SpotlightKind; key: keyof Streaks; min: number; weight: number; cap?: number }[] = [
  { kind: 'racha-victorias', key: 'wins', min: 3, weight: 3 },
  { kind: 'invicto', key: 'unbeaten', min: 5, weight: 2 },
  { kind: 'racha-derrotas', key: 'losses', min: 3, weight: 2.5 },
  { kind: 'sin-ganar', key: 'winless', min: 5, weight: 1.5 },
  { kind: 'valla-invicta', key: 'cleanSheets', min: 3, weight: 3 },
  // Marcar en cada partido es habitual y la racha crece sin parar: puntúa poco y con tope.
  { kind: 'goleando', key: 'scoring', min: 8, weight: 1, cap: 14 },
];
const RECORD_BONUS = 1.25;
/** Un récord solo cuenta con una racha larga (el mínimo de su tipo más esto). */
const RECORD_EXTRA = 2;
const MOVE_MIN = 3;
/** Partidos jugados antes de que los movimientos de la tabla digan algo. */
const TABLE_MIN_PLAYED = 4;
const NEW_LEADER_SCORE = 20;
const ROUT_MIN_MARGIN = 3;
/** Rachas del rival que vale la pena contar como cortadas. */
const BROKEN_MIN = { victorias: 4, invicto: 6 } as const;

/** Todos los motivos de todos los equipos tras la fecha `day` (datos hasta su cierre). */
export function spotlightCandidates(data: SeasonData, rules: TableRules, day: Matchday): SpotlightCandidate[] {
  const league = leagueMatches(data);
  const out: SpotlightCandidate[] = [];
  const add = (teamId: number, reason: SpotlightReason, score: number) => out.push({ teamId, reason, score });

  const current = seasonTables(data, rules).current;
  const teamIds = current.flatMap((t) => t.rows.map((r) => r.teamId));
  const longest = longestRuns(league);
  const played = new Map(current.flatMap((t) => t.rows.map((r) => [r.teamId, r.played] as const)));

  // Rachas vigentes
  for (const teamId of teamIds) {
    const streaks = teamProfile(teamId, league).streaks;
    for (const rule of STREAK_RULES) {
      const n = streaks[rule.key];
      if (n < rule.min) continue;
      const others = [...(longest.get(rule.key) ?? new Map<number, number>())].filter(([id]) => id !== teamId).map(([, run]) => run);
      const record = n >= rule.min + RECORD_EXTRA && n > Math.max(0, ...others);
      const score = Math.min(n * rule.weight, rule.cap ?? Infinity) * (record ? RECORD_BONUS : 1);
      add(teamId, { kind: rule.kind, value: n, ...(record ? { record } : {}) }, score);
    }
  }

  // Movimientos en la tabla durante la fecha y nuevo líder (con algunas fechas ya jugadas)
  const movement = tableMovement(data, rules, day.firstKickoff);
  for (const [teamId, delta] of movement) {
    if ((played.get(teamId) ?? 0) < TABLE_MIN_PLAYED) continue;
    if (delta >= MOVE_MIN) add(teamId, { kind: 'subida', value: delta }, delta * 3);
    if (delta <= -MOVE_MIN) add(teamId, { kind: 'caida', value: -delta }, -delta * 2.5);
  }
  const before = seasonTables(data, rules, { until: day.firstKickoff }).current;
  for (const table of current) {
    const leader = table.rows[0];
    const previous = before.find((t) => t.label === table.label)?.rows[0];
    if (leader && previous && leader.teamId !== previous.teamId && leader.played >= TABLE_MIN_PLAYED) {
      add(leader.teamId, { kind: 'nuevo-lider', value: 1, table: current.length > 1 ? table.label : undefined }, NEW_LEADER_SCORE);
    }
  }

  // Partidos de la fecha: rachas cortadas y goleadas
  for (const m of day.matches.filter(isFinished)) {
    const result = winnerOf(m);
    if (!result) continue;
    const { winner, loser, margin, score } = result;
    const loserBefore = teamProfile(loser, league, { until: m.kickoffUtc }).streaks;
    if (loserBefore.wins >= BROKEN_MIN.victorias) {
      add(winner, { kind: 'corto-racha', value: loserBefore.wins, brokenStreak: 'victorias', opponentId: loser, score }, loserBefore.wins * 3);
    } else if (loserBefore.unbeaten >= BROKEN_MIN.invicto) {
      add(winner, { kind: 'corto-racha', value: loserBefore.unbeaten, brokenStreak: 'invicto', opponentId: loser, score }, loserBefore.unbeaten * 2);
    }
    if (margin >= ROUT_MIN_MARGIN) add(winner, { kind: 'goleada', value: margin, opponentId: loser, score }, margin * 4);
  }
  return out;
}

/**
 * El mejor motivo de cada equipo y, entre ellos, el ganador. Los equipos de `recent` (las
 * últimas radiografías) quedan fuera. Empate: el mejor ubicado en la tabla.
 */
export function pickSpotlight(candidates: SpotlightCandidate[], recent: number[], positions: Map<number, number>): SpotlightCandidate | undefined {
  const bestPerTeam = new Map<number, SpotlightCandidate>();
  for (const c of candidates) {
    const prev = bestPerTeam.get(c.teamId);
    if (!prev || c.score > prev.score) bestPerTeam.set(c.teamId, c);
  }
  const blocked = new Set(recent.slice(0, SPOTLIGHT_ROTATION));
  const eligible = [...bestPerTeam.values()].filter((c) => !blocked.has(c.teamId));
  eligible.sort((a, b) => b.score - a.score || (positions.get(a.teamId) ?? 99) - (positions.get(b.teamId) ?? 99) || a.teamId - b.teamId);
  return eligible[0];
}

export function tablePositions(data: SeasonData, rules: TableRules): Map<number, number> {
  const positions = new Map<number, number>();
  for (const t of seasonTables(data, rules).current) for (const r of t.rows) positions.set(r.teamId, r.position);
  return positions;
}

/**
 * Simula la elección fecha por fecha, con la rotación, sobre las fechas de liga ya completas:
 * en cada una se usan solo los partidos jugados hasta su cierre.
 */
export function spotlightHistory(data: SeasonData, rules: TableRules): { day: Matchday; pick: SpotlightCandidate | undefined }[] {
  const leagueStages = new Set(data.stages.filter((s) => s.kind !== 'knockout').map((s) => s.id));
  const days = matchdays(data)
    .filter((d) => leagueStages.has(d.stageId) && d.complete)
    .sort((a, b) => a.lastKickoff.localeCompare(b.lastKickoff));
  const recent: number[] = [];
  return days.map((day) => {
    const cut: SeasonData = { ...data, matches: data.matches.filter((m) => m.kickoffUtc <= day.lastKickoff) };
    const pick = pickSpotlight(spotlightCandidates(cut, rules, day), recent, tablePositions(cut, rules));
    if (pick) recent.unshift(pick.teamId);
    return { day, pick };
  });
}

/** Racha más larga de cada tipo que tuvo cada equipo en la temporada. */
function longestRuns(league: StatMatch[]): Map<keyof Streaks, Map<number, number>> {
  const byTeam = new Map<number, { outcome: Outcome; gf: number; ga: number }[]>();
  for (const m of league.filter(isFinished).sort(byKickoff)) {
    for (const teamId of [m.homeTeamId, m.awayTeamId]) {
      const home = teamId === m.homeTeamId;
      const gf = home ? m.homeScore : m.awayScore;
      const ga = home ? m.awayScore : m.homeScore;
      const list = byTeam.get(teamId) ?? [];
      list.push({ outcome: outcomeFor(m, teamId), gf, ga });
      byTeam.set(teamId, list);
    }
  }
  const tests: Record<keyof Streaks, (e: { outcome: Outcome; gf: number; ga: number }) => boolean> = {
    wins: (e) => e.outcome === 'W',
    unbeaten: (e) => e.outcome !== 'L',
    losses: (e) => e.outcome === 'L',
    winless: (e) => e.outcome !== 'W',
    draws: (e) => e.outcome === 'D',
    cleanSheets: (e) => e.ga === 0,
    scoring: (e) => e.gf > 0,
  };
  const result = new Map<keyof Streaks, Map<number, number>>();
  for (const [key, test] of Object.entries(tests) as [keyof Streaks, (typeof tests)[keyof Streaks]][]) {
    const perTeam = new Map<number, number>();
    for (const [teamId, games] of byTeam) {
      let run = 0;
      let best = 0;
      for (const g of games) {
        run = test(g) ? run + 1 : 0;
        best = Math.max(best, run);
      }
      perTeam.set(teamId, best);
    }
    result.set(key, perTeam);
  }
  return result;
}

function winnerOf(m: StatMatch): { winner: number; loser: number; margin: number; score: string } | undefined {
  if (m.homeScore === null || m.awayScore === null || m.homeScore === m.awayScore) return undefined;
  const homeWon = m.homeScore > m.awayScore;
  const [w, l] = homeWon ? [m.homeScore, m.awayScore] : [m.awayScore, m.homeScore];
  return { winner: homeWon ? m.homeTeamId : m.awayTeamId, loser: homeWon ? m.awayTeamId : m.homeTeamId, margin: w - l, score: `${w}-${l}` };
}
