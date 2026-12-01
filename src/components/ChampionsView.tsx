import React, { useMemo } from 'react';
import { Award, Trophy } from 'lucide-react';
import { CLUB_PLAYERS, GolfRound, PlayerKey, YearlySummary } from '../types/golf';
import { formatScore, formatShortDate, getRoundWinners } from '../lib/analytics';

interface ChampionsViewProps {
  rounds: GolfRound[];
  yearlySummaries: YearlySummary[];
}

export function ChampionsView({ rounds, yearlySummaries }: ChampionsViewProps) {
  const yearsAsc = useMemo(
    () => [...yearlySummaries].sort((a, b) => a.year - b.year),
    [yearlySummaries]
  );

  const playerCareerStats = useMemo(() => {
    const stats: Record<
      PlayerKey,
      {
        key: PlayerKey;
        name: string;
        winKingTitles: number;
        avgKingTitles: number;
        totalRoundWins: number;
        totalGames: number;
        bestSingleScore: number | null;
        bestSingleCourse: string;
        bestSingleDate: string;
      }
    > = {} as never;

    for (const p of CLUB_PLAYERS) {
      stats[p.key] = {
        key: p.key,
        name: p.name,
        winKingTitles: 0,
        avgKingTitles: 0,
        totalRoundWins: 0,
        totalGames: 0,
        bestSingleScore: null,
        bestSingleCourse: '',
        bestSingleDate: '',
      };
    }

    for (const ys of yearsAsc) {
      for (const k of ys.mostWinsChampionKeys) {
        stats[k].winKingTitles += 1;
      }
      for (const k of ys.lowestAvgChampionKeys) {
        stats[k].avgKingTitles += 1;
      }
    }

    for (const round of rounds) {
      const { winners } = getRoundWinners(round.scores);
      for (const w of winners) {
        stats[w].totalRoundWins += 1;
      }
      for (const p of CLUB_PLAYERS) {
        const sc = round.scores[p.key];
        if (typeof sc !== 'number' || Number.isNaN(sc)) continue;
        stats[p.key].totalGames += 1;
        if (
          stats[p.key].bestSingleScore === null ||
          sc < stats[p.key].bestSingleScore!
        ) {
          stats[p.key].bestSingleScore = sc;
          stats[p.key].bestSingleCourse = round.courseName;
          stats[p.key].bestSingleDate = round.date;
        }
      }
    }

    return Object.values(stats).sort((a, b) => {
      const titleDiff =
        b.winKingTitles + b.avgKingTitles - (a.winKingTitles + a.avgKingTitles);
      if (titleDiff !== 0) return titleDiff;
      return b.totalRoundWins - a.totalRoundWins;
    });
  }, [rounds, yearsAsc]);

  if (yearsAsc.length === 0) {
    return (
      <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-xl p-10 text-center text-sm text-[var(--text-secondary)]">
        라운딩 기록이 추가되면 연도별 다승왕과 평균타수 1등 챔피언 테이블이 생성됩니다.
      </div>
    );
  }

  const getPlayerNames = (keys: PlayerKey[]) =>
    keys
      .map((k) => CLUB_PLAYERS.find((p) => p.key === k)?.name)
      .filter(Boolean)
      .join(', ') || '—';

  return (
    <div className="space-y-8">
      {/* Yearly Champion Matrix (matching bottom-right table of C91GA sheet) */}
      <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
          <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
            연도별 시즌 챔피언 명예의 전당
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            다승왕은 각 라운딩 1등(최저타) 횟수 최다자이며, 평균타수는 해당 연도 연평균 최저타수 1등입니다.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs text-[var(--text-secondary)]">
                <th className="text-left font-medium px-6 py-3.5 whitespace-nowrap w-40">
                  타이틀 구분
                </th>
                {yearsAsc.map((ys) => (
                  <th
                    key={ys.year}
                    className="text-center font-num font-semibold px-4 py-3.5 whitespace-nowrap"
                  >
                    {ys.year}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              <tr>
                <td className="px-6 py-4 whitespace-nowrap">
                  <div className="flex items-center gap-2 font-semibold text-[var(--text-primary)] text-xs">
                    <Trophy className="w-4 h-4 text-[var(--accent-gold)] shrink-0" />
                    다승왕
                  </div>
                </td>
                {yearsAsc.map((ys) => (
                  <td
                    key={ys.year}
                    className="px-4 py-4 text-center whitespace-nowrap bg-[var(--accent-gold-soft)]/50"
                  >
                    <div className="font-semibold text-[var(--text-primary)]">
                      {getPlayerNames(ys.mostWinsChampionKeys)}
                    </div>
                    <div className="font-num text-[11px] text-[var(--text-secondary)] mt-0.5">
                      {ys.mostWinsCount > 0 ? `${ys.mostWinsCount}승` : '—'}
                    </div>
                  </td>
                ))}
              </tr>
              <tr>
                <td className="px-6 py-4 whitespace-nowrap">
                  <div className="flex items-center gap-2 font-semibold text-[var(--text-primary)] text-xs">
                    <Award className="w-4 h-4 text-[var(--accent-green)] shrink-0" />
                    평균타수 1등
                  </div>
                </td>
                {yearsAsc.map((ys) => (
                  <td
                    key={ys.year}
                    className="px-4 py-4 text-center whitespace-nowrap bg-[var(--accent-green-soft)]/40"
                  >
                    <div className="font-semibold text-[var(--text-primary)]">
                      {getPlayerNames(ys.lowestAvgChampionKeys)}
                    </div>
                    <div className="font-num text-[11px] text-[var(--text-secondary)] mt-0.5">
                      {ys.lowestAvgValue !== null
                        ? `${formatScore(ys.lowestAvgValue)}타`
                        : '—'}
                    </div>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Yearly Win Counts Breakdown per Player */}
      <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--border-hairline)]">
          <h3 className="font-display text-lg font-semibold text-[var(--text-primary)]">
            연도별 개인 라운딩 1등 횟수
          </h3>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            공동 최저타 발생 시 공동 1등으로 모두에게 승수가 반영됩니다.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs text-[var(--text-secondary)]">
                <th className="text-left font-medium px-6 py-3 whitespace-nowrap">
                  연도
                </th>
                <th className="text-right font-medium px-3 py-3 whitespace-nowrap">
                  경기 수
                </th>
                {CLUB_PLAYERS.map((p) => (
                  <th
                    key={p.key}
                    className="text-right font-medium px-3 py-3 whitespace-nowrap"
                  >
                    {p.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {yearlySummaries.map((ys) => (
                <tr
                  key={ys.year}
                  className="hover:bg-[var(--bg-canvas)] transition-colors"
                >
                  <td className="px-6 py-3 font-num font-semibold text-[var(--text-primary)]">
                    {ys.year}
                  </td>
                  <td className="px-3 py-3 text-right font-num text-xs text-[var(--text-muted)]">
                    {ys.roundCount}
                  </td>
                  {CLUB_PLAYERS.map((p) => {
                    const wins = ys.players[p.key].wins;
                    const isChamp = ys.mostWinsChampionKeys.includes(p.key);
                    return (
                      <td
                        key={p.key}
                        className={`px-3 py-3 text-right font-num text-xs ${
                          isChamp
                            ? 'bg-[var(--accent-gold-soft)] text-[var(--text-primary)] font-semibold'
                            : wins > 0
                              ? 'text-[var(--text-primary)]'
                              : 'text-[var(--text-muted)]'
                        }`}
                      >
                        {wins}승
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* All-Time Hall of Fame Leaderboard */}
      <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--border-hairline)]">
          <h3 className="font-display text-lg font-semibold text-[var(--text-primary)]">
            통산 누적 챔피언 리더보드
          </h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs text-[var(--text-secondary)]">
                <th className="text-left font-medium px-6 py-3 whitespace-nowrap">
                  멤버
                </th>
                <th className="text-right font-medium px-4 py-3 whitespace-nowrap">
                  연간 다승왕
                </th>
                <th className="text-right font-medium px-4 py-3 whitespace-nowrap">
                  연간 평균타수 1위
                </th>
                <th className="text-right font-medium px-4 py-3 whitespace-nowrap">
                  통산 라운딩 1등
                </th>
                <th className="text-right font-medium px-4 py-3 whitespace-nowrap">
                  출전 경기
                </th>
                <th className="text-right font-medium px-6 py-3 whitespace-nowrap">
                  생애 베스트 스코어
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {playerCareerStats.map((st) => (
                <tr
                  key={st.key}
                  className="hover:bg-[var(--bg-canvas)] transition-colors"
                >
                  <td className="px-6 py-3 font-medium text-[var(--text-primary)] whitespace-nowrap">
                    {st.name}
                  </td>
                  <td className="px-4 py-3 text-right font-num font-semibold text-[var(--accent-gold)]">
                    {st.winKingTitles}회
                  </td>
                  <td className="px-4 py-3 text-right font-num font-semibold text-[var(--accent-green)]">
                    {st.avgKingTitles}회
                  </td>
                  <td className="px-4 py-3 text-right font-num text-[var(--text-primary)]">
                    {st.totalRoundWins}승
                  </td>
                  <td className="px-4 py-3 text-right font-num text-[var(--text-secondary)]">
                    {st.totalGames}경기
                  </td>
                  <td className="px-6 py-3 text-right font-num text-xs text-[var(--text-secondary)] whitespace-nowrap">
                    {st.bestSingleScore !== null ? (
                      <>
                        <span className="font-semibold text-sm text-[var(--text-primary)]">
                          {st.bestSingleScore}타
                        </span>
                        <span className="ml-2 text-[var(--text-muted)]">
                          ({formatShortDate(st.bestSingleDate)} · {st.bestSingleCourse})
                        </span>
                      </>
                    ) : (
                      '—'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
