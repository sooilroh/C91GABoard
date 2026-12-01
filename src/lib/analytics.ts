import {
  CLUB_PLAYERS,
  GolfRound,
  PlayerKey,
  PlayerYearlyMetric,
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
