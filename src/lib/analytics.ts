import {
  CLUB_PLAYERS,
  GolfRound,
  PlayerKey,
  PlayerYearlyMetric,
  PointMap,
  RecentWindowSummary,
  ScoreMap,
  YearlySummary,
  YearGoal,
} from '../types/golf';

export function computeMean(values: number[]): number | null {
  if (values.length === 0) return null;
  const sum = values.reduce((acc, v) => acc + v, 0);
  return sum / values.length;
}

// Sample standard deviation (STDEV.S) matching Google Sheets STDEV
export function computeStdDev(values: number[]): number | null {
  if (values.length < 2) return null;
  const mean = values.reduce((acc, v) => acc + v, 0) / values.length;
  const variance =
    values.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / (values.length - 1);
  return Math.sqrt(variance);
}

export function computeAutoCourseAvg(scores: ScoreMap): number | null {
  const valid = CLUB_PLAYERS.map((p) => scores[p.key]).filter(
    (v): v is number => typeof v === 'number' && !Number.isNaN(v)
  );
  if (valid.length === 0) return null;
  const mean = valid.reduce((a, b) => a + b, 0) / valid.length;
  return Math.round(mean * 10) / 10;
}

export function getRoundWinners(scores: ScoreMap): {
  winners: PlayerKey[];
  bestScore: number | null;
} {
  let bestScore: number | null = null;
  let winners: PlayerKey[] = [];

  for (const player of CLUB_PLAYERS) {
    const score = scores[player.key];
    if (typeof score !== 'number' || Number.isNaN(score)) continue;
    if (bestScore === null || score < bestScore) {
      bestScore = score;
      winners = [player.key];
    } else if (score === bestScore) {
      winners.push(player.key);
    }
  }

  return { winners, bestScore };
}

export function sortRoundsChronological(rounds: GolfRound[]): GolfRound[] {
  return [...rounds].sort((a, b) => {
    const dateDiff = a.date.localeCompare(b.date);
    if (dateDiff !== 0) return dateDiff;
    return a.id.localeCompare(b.id);
  });
}

// Standard competition ranking (1, 2, 3, 3, 5, 6, 7, 8) ascending (lower golf score = better rank)
export function computeRoundRanks(
  scores: ScoreMap
): Record<PlayerKey, number | null> {
  const ranks = {} as Record<PlayerKey, number | null>;
  const validScores = CLUB_PLAYERS.map((p) => scores[p.key]).filter(
    (v): v is number => typeof v === 'number' && !Number.isNaN(v)
  );

  for (const player of CLUB_PLAYERS) {
    const score = scores[player.key];
    if (typeof score !== 'number' || Number.isNaN(score)) {
      ranks[player.key] = null;
      continue;
    }
    const betterCount = validScores.filter((s) => s < score).length;
    ranks[player.key] = 1 + betterCount;
  }

  return ranks;
}

export interface AutoRoundPointsResult {
  points: PointMap;
  currentRanks: Record<PlayerKey, number | null>;
  previousRanks: Record<PlayerKey, number | null>;
  effectiveScores: ScoreMap;
  isAbsent: Record<PlayerKey, boolean>;
}

/**
 * Computes effective scores for ranking a round:
 * - Attended player => actual score
 * - Absent player => recent 9-game average from prior rounds (club's last 9 rounds, or player's last 9 if missed all 9)
 */
export function computeEffectiveScoresForRound(
  scores: ScoreMap,
  previousRoundsAsc: GolfRound[]
): { effectiveScores: ScoreMap; isAbsent: Record<PlayerKey, boolean> } {
  const effectiveScores = {} as ScoreMap;
  const isAbsent = {} as Record<PlayerKey, boolean>;
  const recentClub9 = previousRoundsAsc.slice(-9);

  for (const player of CLUB_PLAYERS) {
    const actual = scores[player.key];
    if (typeof actual === 'number' && !Number.isNaN(actual)) {
      effectiveScores[player.key] = actual;
      isAbsent[player.key] = false;
      continue;
    }

    isAbsent[player.key] = true;
    const clubWindowScores = recentClub9
      .map((r) => r.scores[player.key])
      .filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));

    if (clubWindowScores.length > 0) {
      effectiveScores[player.key] = computeMean(clubWindowScores);
    } else {
      const playerRecent9 = previousRoundsAsc
        .map((r) => r.scores[player.key])
        .filter((v): v is number => typeof v === 'number' && !Number.isNaN(v))
        .slice(-9);
      effectiveScores[player.key] = computeMean(playerRecent9);
    }
  }

  return { effectiveScores, isAbsent };
}

/**
 * Computes +/- points for a round:
 * - Absent player => always -10, and their effective score is recent 9-game average for full ranking
 * - Attended 1st place (rank === 1) => 0
 * - Attended with no prior rank => 0
 * - Attended rank improved (currRank < prevRank) => 0
 * - Attended rank unchanged (currRank === prevRank) => -5
 * - Attended rank dropped (currRank > prevRank) => -10
 */
export function computeAutoRoundPoints(
  currentScores: ScoreMap,
  previousRoundsAsc: GolfRound[]
): AutoRoundPointsResult {
  const hasAnyScore = CLUB_PLAYERS.some((p) => {
    const v = currentScores[p.key];
    return typeof v === 'number' && !Number.isNaN(v);
  });

  if (!hasAnyScore) {
    const emptyRanks = {} as Record<PlayerKey, number | null>;
    const emptyPoints = {} as PointMap;
    const emptyScores = {} as ScoreMap;
    const emptyAbsent = {} as Record<PlayerKey, boolean>;
    for (const p of CLUB_PLAYERS) {
      emptyRanks[p.key] = null;
      emptyPoints[p.key] = null;
      emptyScores[p.key] = null;
      emptyAbsent[p.key] = true;
    }
    return {
      points: emptyPoints,
      currentRanks: emptyRanks,
      previousRanks: emptyRanks,
      effectiveScores: emptyScores,
      isAbsent: emptyAbsent,
    };
  }

  const { effectiveScores, isAbsent } = computeEffectiveScoresForRound(
    currentScores,
    previousRoundsAsc
  );
  const currentRanks = computeRoundRanks(effectiveScores);
  const previousRanks = {} as Record<PlayerKey, number | null>;
  const points = {} as PointMap;

  let prevRanksMap: Record<PlayerKey, number | null> | null = null;
  if (previousRoundsAsc.length > 0) {
    const lastIdx = previousRoundsAsc.length - 1;
    const lastRound = previousRoundsAsc[lastIdx];
    const { effectiveScores: prevEff } = computeEffectiveScoresForRound(
      lastRound.scores,
      previousRoundsAsc.slice(0, lastIdx)
    );
    prevRanksMap = computeRoundRanks(prevEff);
  }

  for (const player of CLUB_PLAYERS) {
    const currRank = currentRanks[player.key];
    const prevRank = prevRanksMap ? prevRanksMap[player.key] : null;
    previousRanks[player.key] = prevRank;

    if (isAbsent[player.key]) {
      points[player.key] = -10;
    } else if (currRank === 1) {
      points[player.key] = 0;
    } else if (prevRank === null || currRank === null) {
      points[player.key] = 0;
    } else if (currRank < prevRank) {
      points[player.key] = 0;
    } else if (currRank === prevRank) {
      points[player.key] = -5;
    } else {
      points[player.key] = -10;
    }
  }

  return { points, currentRanks, previousRanks, effectiveScores, isAbsent };
}

export function arePointMapsEqual(a: PointMap, b: PointMap): boolean {
  for (const p of CLUB_PLAYERS) {
    const va = a?.[p.key] ?? null;
    const vb = b?.[p.key] ?? null;
    if (va !== vb) return false;
  }
  return true;
}

export function isPointMapEmpty(m: PointMap | undefined): boolean {
  if (!m) return true;
  return CLUB_PLAYERS.every((p) => m[p.key] === null || m[p.key] === undefined);
}

export function formatScore(val: number | null | undefined, digits = 1): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  return val.toFixed(digits);
}

export function formatSigned(val: number | null | undefined, digits = 1): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  const fixed = val.toFixed(digits);
  if (val > 0) return `+${fixed}`;
  return fixed;
}

export function formatShortDate(isoDate: string): string {
  if (!isoDate || isoDate.length < 10) return isoDate;
  return `${isoDate.slice(2, 4)}/${isoDate.slice(5, 7)}/${isoDate.slice(8, 10)}`;
}

export function computeYearlySummaries(
  rounds: GolfRound[],
  goalsByYear: Record<number, YearGoal>
): YearlySummary[] {
  const yearSet = new Set<number>();
  for (const r of rounds) {
    yearSet.add(r.seasonYear);
  }
  for (const y of Object.keys(goalsByYear)) {
    yearSet.add(Number(y));
  }

  const yearsAsc = Array.from(yearSet).sort((a, b) => a - b);
  const summaryByYear: Record<number, YearlySummary> = {};

  for (const year of yearsAsc) {
    const yearRounds = rounds.filter((r) => r.seasonYear === year);
    const prevYearSummary = summaryByYear[year - 1];

    const winCounts: Record<PlayerKey, number> = {
      kdw: 0,
      ksi: 0,
      kys: 0,
      jch: 0,
      csh: 0,
      cjh: 0,
      nsi: 0,
      kis: 0,
    };

    for (const round of yearRounds) {
      const { winners } = getRoundWinners(round.scores);
      for (const w of winners) {
        winCounts[w] += 1;
      }
    }

    const courseAvgs = yearRounds
      .map((r) => r.courseAvg ?? computeAutoCourseAvg(r.scores))
      .filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));
    const clubCourseAvg = computeMean(courseAvgs);

    const goalForYear = goalsByYear[year];
    const players = {} as Record<PlayerKey, PlayerYearlyMetric>;

    for (const player of CLUB_PLAYERS) {
      const playerScores = yearRounds
        .map((r) => r.scores[player.key])
        .filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));

      const avg = computeMean(playerScores);
      const stdDev = computeStdDev(playerScores);
      const prevAvg = prevYearSummary?.players[player.key]?.avg ?? null;
      const improvement = avg !== null && prevAvg !== null ? avg - prevAvg : null;
      const target = goalForYear?.targets?.[player.key] ?? null;
      const vsTarget = avg !== null && target !== null ? avg - target : null;
      const pointsSum = yearRounds.reduce((sum, r) => {
        const pt = r.points?.[player.key];
        return sum + (typeof pt === 'number' && !Number.isNaN(pt) ? pt : 0);
      }, 0);

      players[player.key] = {
        key: player.key,
        name: player.name,
        gamesPlayed: playerScores.length,
        avg,
        stdDev,
        improvement,
        target,
        vsTarget,
        pointsSum,
        wins: winCounts[player.key],
      };
    }

    const findMinKeys = (
      selector: (m: PlayerYearlyMetric) => number | null
    ): { keys: PlayerKey[]; value: number | null } => {
      let best: number | null = null;
      let keys: PlayerKey[] = [];
      for (const p of CLUB_PLAYERS) {
        const val = selector(players[p.key]);
        if (val === null || Number.isNaN(val)) continue;
        const rounded = Math.round(val * 100) / 100;
        if (best === null || rounded < best) {
          best = rounded;
          keys = [p.key];
        } else if (rounded === best) {
          keys.push(p.key);
        }
      }
      return { keys, value: best };
    };

    const bestAvg = findMinKeys((m) => m.avg);
    const bestStdDev = findMinKeys((m) => m.stdDev);
    const bestImp = findMinKeys((m) => m.improvement);
    const bestVsTarget = findMinKeys((m) => m.vsTarget);

    let maxWins = 0;
    let mostWinsChampionKeys: PlayerKey[] = [];
    if (yearRounds.length > 0) {
      for (const p of CLUB_PLAYERS) {
        const w = players[p.key].wins;
        if (w > maxWins) {
          maxWins = w;
          mostWinsChampionKeys = [p.key];
        } else if (w === maxWins && w > 0) {
          mostWinsChampionKeys.push(p.key);
        }
      }
    }

    summaryByYear[year] = {
      year,
      roundCount: yearRounds.length,
      clubCourseAvg,
      players,
      bestAvgKeys: bestAvg.keys,
      bestStdDevKeys: bestStdDev.keys,
      bestImprovementKeys: bestImp.keys,
      bestVsTargetKeys: bestVsTarget.keys,
      mostWinsChampionKeys,
      mostWinsCount: maxWins,
      lowestAvgChampionKeys: bestAvg.keys,
      lowestAvgValue: bestAvg.value,
    };
  }

  return yearsAsc.reverse().map((y) => summaryByYear[y]);
}

export function computeRecentWindow(
  rounds: GolfRound[],
  windowSize = 9
): RecentWindowSummary {
  const sortedDesc = [...rounds].sort((a, b) => b.date.localeCompare(a.date));
  const slice = sortedDesc.slice(0, windowSize);

  const players = {} as RecentWindowSummary['players'];
  const allAvgs: number[] = [];

  for (const player of CLUB_PLAYERS) {
    const scores = slice
      .map((r) => r.scores[player.key])
      .filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));
    const avg = computeMean(scores);
    const stdDev = computeStdDev(scores);
    if (avg !== null) allAvgs.push(avg);
    players[player.key] = {
      avg,
      stdDev,
      gamesCount: scores.length,
    };
  }

  const courseAvgs = slice
    .map((r) => r.courseAvg ?? computeAutoCourseAvg(r.scores))
    .filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));

  return {
    windowSize: slice.length,
    players,
    overallAvg: computeMean(courseAvgs),
  };
}

export function computeRecentWindowByParticipation(
  rounds: GolfRound[],
  windowSize = 9
): RecentWindowSummary {
  const sortedDesc = [...rounds].sort((a, b) => b.date.localeCompare(a.date));
  const players = {} as RecentWindowSummary['players'];
  const playerAvgs: number[] = [];

  for (const player of CLUB_PLAYERS) {
    const playedScores = sortedDesc
      .map((r) => r.scores[player.key])
      .filter((v): v is number => typeof v === 'number' && !Number.isNaN(v))
      .slice(0, windowSize);
    const avg = computeMean(playedScores);
    const stdDev = computeStdDev(playedScores);
    if (avg !== null) playerAvgs.push(avg);
    players[player.key] = {
      avg,
      stdDev,
      gamesCount: playedScores.length,
    };
  }

  return {
    windowSize,
    players,
    overallAvg: computeMean(playerAvgs),
  };
}
