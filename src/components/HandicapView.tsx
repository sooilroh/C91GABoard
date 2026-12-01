import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Scale } from 'lucide-react';
import {
  CLUB_PLAYERS,
  GolfRound,
  PlayerDefinition,
  PlayerKey,
} from '../types/golf';
import {
  computeRecentWindow,
  computeRecentWindowByParticipation,
  formatScore,
  formatShortDate,
} from '../lib/analytics';

interface HandicapViewProps {
  rounds: GolfRound[];
}

export function HandicapView({ rounds }: HandicapViewProps) {
  const [windowSize, setWindowSize] = useState<number>(9);
  const [calcMode, setCalcMode] = useState<'club' | 'personal'>('club');
  const [sortByAvg, setSortByAvg] = useState<boolean>(false);
  const [playerAKey, setPlayerAKey] = useState<PlayerKey>('kys');
  const [playerBKey, setPlayerBKey] = useState<PlayerKey>('nsi');

  const effectiveSize = windowSize === 0 ? Math.max(1, rounds.length) : windowSize;

  const summary = useMemo(() => {
    return calcMode === 'club'
      ? computeRecentWindow(rounds, effectiveSize)
      : computeRecentWindowByParticipation(rounds, effectiveSize);
  }, [rounds, effectiveSize, calcMode]);

  const orderedPlayers = useMemo<PlayerDefinition[]>(() => {
    if (!sortByAvg) return CLUB_PLAYERS;
    return [...CLUB_PLAYERS].sort((a, b) => {
      const avgA = summary.players[a.key]?.avg ?? 999;
      const avgB = summary.players[b.key]?.avg ?? 999;
      return avgA - avgB;
    });
  }, [sortByAvg, summary]);

  const matchup = useMemo(() => {
    const pA = CLUB_PLAYERS.find((p) => p.key === playerAKey)!;
    const pB = CLUB_PLAYERS.find((p) => p.key === playerBKey)!;
    const avgA = summary.players[playerAKey]?.avg ?? null;
    const avgB = summary.players[playerBKey]?.avg ?? null;

    if (avgA === null || avgB === null) {
      return { pA, pB, avgA, avgB, diff: null as number | null };
    }

    const diff = avgA - avgB; // 양수면 A가 더 많이 침(받는 핸디), 음수면 A가 더 잘 침(주는 핸디)
    return { pA, pB, avgA, avgB, diff };
  }, [playerAKey, playerBKey, summary]);

  const windowLabel =
    windowSize === 0 ? `전체 ${rounds.length}게임` : `최근 ${summary.windowSize}게임`;

  const recentWindowRounds = useMemo(() => {
    return [...rounds]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, effectiveSize);
  }, [rounds, effectiveSize]);

  if (rounds.length === 0) {
    return (
      <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-xl p-10 text-center text-sm text-[var(--text-secondary)]">
        라운딩 기록이 추가되면 최근 9게임 평균과 멤버 간 핸디캡 매트릭스가 자동으로 계산됩니다.
      </div>
    );
  }

  const renderInterpretation = () => {
    if (
      matchup.diff === null ||
      matchup.avgA === null ||
      matchup.avgB === null
    ) {
      return '선택한 두 멤버의 최근 기록이 부족하여 핸디를 계산할 수 없습니다.';
    }

    const absDiff = Math.abs(matchup.diff);
    const roundedDiff = Math.round(absDiff * 10) / 10;

    if (roundedDiff < 0.05) {
      return `${matchup.pA.name} vs ${matchup.pB.name} 평균 동일 (스크래치 · 핸디 0타)`;
    }

    const lowerPlayer = matchup.avgA < matchup.avgB ? matchup.pA : matchup.pB;
    const higherPlayer = matchup.avgA < matchup.avgB ? matchup.pB : matchup.pA;
    const floorStrokes = Math.floor(roundedDiff);
    const ceilStrokes = Math.ceil(roundedDiff);

    if (floorStrokes === ceilStrokes) {
      return `${lowerPlayer.name} vs ${higherPlayer.name} ${roundedDiff.toFixed(1)}타 차이 ==> ${floorStrokes}타 핸디 시 무승부 기준`;
    }

    return `${lowerPlayer.name} vs ${higherPlayer.name} ${roundedDiff.toFixed(1)}개 차이 ==> ${floorStrokes}개 차이 ${higherPlayer.name} 승 / ${ceilStrokes}개 차이 ${lowerPlayer.name} 승`;
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-[var(--bg-surface-muted)] rounded-lg">
            {[
              { size: 9, label: '최근 9게임' },
              { size: 5, label: '최근 5게임' },
              { size: 12, label: '최근 12게임' },
              { size: 0, label: '전체' },
            ].map((opt) => (
              <button
                key={opt.size}
                type="button"
                onClick={() => setWindowSize(opt.size)}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  windowSize === opt.size
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 bg-[var(--bg-surface-muted)] rounded-lg">
            <button
              type="button"
              onClick={() => setCalcMode('club')}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                calcMode === 'club'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              최근 N라운드 기준
            </button>
            <button
              type="button"
              onClick={() => setCalcMode('personal')}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                calcMode === 'personal'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              개인별 최근 N출전 기준
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSortByAvg((v) => !v)}
            className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              sortByAvg
                ? 'border-[var(--accent-green)] bg-[var(--accent-green-soft)] text-[var(--accent-green)]'
                : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {sortByAvg ? '평균타수 순 정렬 중' : '기본 시트 순서'}
          </button>
        </div>
      </div>

      {/* Recent N Games Average & StdDev + 8x8 Handicap Matrix */}
      <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
              *{windowLabel} 평균 및 멤버 간 핸디 매트릭스
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              각 칸의 수치는 (행 선수 평균 - 열 선수 평균)입니다. 양수(+)는 행 선수가 받는 핸디, 음수(-)는 주는 핸디이며 칸을 클릭하면 아래에서 바로 해석됩니다.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              {/* Row 1: *최근9게임평균 (matching green highlight row from sheet) */}
              <tr className="border-b border-[var(--border-hairline)] bg-[var(--accent-green-soft)]">
                <th className="text-left font-semibold px-4 py-3 text-[var(--accent-green)] whitespace-nowrap min-w-[120px]">
                  *{windowLabel}평균
                </th>
                {orderedPlayers.map((p) => (
                  <th
                    key={p.key}
                    className="text-right font-num font-semibold px-3 py-3 text-[var(--text-primary)] whitespace-nowrap"
                  >
                    {formatScore(summary.players[p.key]?.avg)}
                  </th>
                ))}
              </tr>

              {/* Row 2: 편차 & 반영경기수 */}
              <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-muted)]">
                <th className="text-left font-medium px-4 py-2 whitespace-nowrap">
                  편차 (반영경기)
                </th>
                {orderedPlayers.map((p) => (
                  <th
                    key={p.key}
                    className="text-right font-num font-normal px-3 py-2 whitespace-nowrap"
                  >
                    {formatScore(summary.players[p.key]?.stdDev)} (
                    {summary.players[p.key]?.gamesCount ?? 0})
                  </th>
                ))}
              </tr>

              {/* Row 3: Column player names */}
              <tr className="border-b border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)]">
                <th className="text-left font-medium px-4 py-2.5 whitespace-nowrap">
                  선수 \ 상대
                </th>
                {orderedPlayers.map((p) => (
                  <th
                    key={p.key}
                    className={`text-right font-semibold px-3 py-2.5 whitespace-nowrap ${
                      p.key === playerBKey ? 'text-[var(--accent-green)]' : ''
                    }`}
                  >
                    {p.name}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-[var(--border-hairline)]">
              {orderedPlayers.map((rowPlayer) => {
                const rowAvg = summary.players[rowPlayer.key]?.avg ?? null;
                const isRowSelected = rowPlayer.key === playerAKey;

                return (
                  <tr
                    key={rowPlayer.key}
                    className="hover:bg-[var(--bg-canvas)]/60 transition-colors"
                  >
                    <td
                      className={`px-4 py-2.5 font-semibold whitespace-nowrap border-r border-[var(--border-hairline)] ${
                        isRowSelected
                          ? 'bg-[var(--accent-green-soft)]/60 text-[var(--accent-green)]'
                          : 'bg-[var(--bg-canvas)] text-[var(--text-primary)]'
                      }`}
                    >
                      {rowPlayer.name}
                    </td>

                    {orderedPlayers.map((colPlayer) => {
                      const colAvg = summary.players[colPlayer.key]?.avg ?? null;
                      const isDiagonal = rowPlayer.key === colPlayer.key;
                      const isSelectedCell =
                        rowPlayer.key === playerAKey &&
                        colPlayer.key === playerBKey;

                      let diffVal: number | null = null;
                      if (isDiagonal) {
                        diffVal = 0;
                      } else if (rowAvg !== null && colAvg !== null) {
                        diffVal = rowAvg - colAvg;
                      }

                      return (
                        <td
                          key={colPlayer.key}
                          onClick={() => {
                            if (!isDiagonal) {
                              setPlayerAKey(rowPlayer.key);
                              setPlayerBKey(colPlayer.key);
                            }
                          }}
                          className={`px-3 py-2.5 text-right font-num whitespace-nowrap transition-colors ${
                            isDiagonal
                              ? 'bg-[var(--bg-surface-muted)] text-[var(--text-muted)]'
                              : isSelectedCell
                                ? 'bg-[var(--accent-gold-soft)] text-[var(--text-primary)] font-semibold ring-1 ring-inset ring-[var(--accent-gold)] cursor-pointer'
                                : 'cursor-pointer hover:bg-[var(--bg-surface-muted)]/60'
                          } ${
                            !isDiagonal && diffVal !== null && diffVal < -0.05
                              ? 'text-[var(--accent-green)]'
                              : !isDiagonal && diffVal !== null && diffVal > 0.05
                                ? 'text-[var(--text-primary)]'
                                : ''
                          }`}
                        >
                          {diffVal !== null ? diffVal.toFixed(1) : '—'}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Interactive 1:1 Matchup Interpreter */}
      <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-[var(--accent-green)]" />
            <h3 className="font-display text-lg font-semibold text-[var(--text-primary)]">
              1:1 맞대결 핸디 해석기
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={playerAKey}
              onChange={(e) => setPlayerAKey(e.target.value as PlayerKey)}
              aria-label="첫 번째 선수 선택"
              className="px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs font-medium text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-green)]"
            >
              {CLUB_PLAYERS.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.name} ({formatScore(summary.players[p.key]?.avg)})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => {
                setPlayerAKey(playerBKey);
                setPlayerBKey(playerAKey);
              }}
              aria-label="두 선수 위치 바꾸기"
              className="p-1.5 rounded-lg border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] cursor-pointer"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
            </button>

            <select
              value={playerBKey}
              onChange={(e) => setPlayerBKey(e.target.value as PlayerKey)}
              aria-label="두 번째 선수 선택"
              className="px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs font-medium text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-green)]"
            >
              {CLUB_PLAYERS.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.name} ({formatScore(summary.players[p.key]?.avg)})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
          <div className="p-4 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)]">
            <div className="text-xs text-[var(--text-muted)] mb-1">
              {matchup.pA.name} ({windowLabel})
            </div>
            <div className="font-num text-2xl font-semibold text-[var(--text-primary)]">
              {formatScore(matchup.avgA)}타
            </div>
            <div className="text-xs text-[var(--text-secondary)] font-num mt-0.5">
              편차 {formatScore(summary.players[playerAKey]?.stdDev)} ·{' '}
              {summary.players[playerAKey]?.gamesCount ?? 0}경기
            </div>
          </div>

          <div className="p-4 rounded-lg bg-[var(--accent-gold-soft)] border border-[var(--accent-gold)]/40 flex flex-col justify-center">
            <div className="text-xs text-[var(--text-secondary)] mb-1">
              타수 차이 ({matchup.pA.name} - {matchup.pB.name})
            </div>
            <div className="font-num text-2xl font-semibold text-[var(--text-primary)]">
              {matchup.diff !== null
                ? `${matchup.diff > 0 ? '+' : ''}${matchup.diff.toFixed(1)}타`
                : '—'}
            </div>
            <div className="text-xs text-[var(--text-secondary)] mt-0.5">
              {matchup.diff === null || Math.abs(matchup.diff) < 0.05
                ? '동등 매치'
                : matchup.diff > 0
                  ? `${matchup.pA.name} 선수가 ${Math.round(Math.abs(matchup.diff))}타 받는 조건`
                  : `${matchup.pB.name} 선수가 ${Math.round(Math.abs(matchup.diff))}타 받는 조건`}
            </div>
          </div>

          <div className="p-4 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)]">
            <div className="text-xs text-[var(--text-muted)] mb-1">
              {matchup.pB.name} ({windowLabel})
            </div>
            <div className="font-num text-2xl font-semibold text-[var(--text-primary)]">
              {formatScore(matchup.avgB)}타
            </div>
            <div className="text-xs text-[var(--text-secondary)] font-num mt-0.5">
              편차 {formatScore(summary.players[playerBKey]?.stdDev)} ·{' '}
              {summary.players[playerBKey]?.gamesCount ?? 0}경기
            </div>
          </div>
        </div>

        <div className="p-4 rounded-lg bg-[var(--accent-green-soft)] border border-[var(--accent-green)]/20 text-sm font-medium text-[var(--accent-green)]">
          ** 해석예제 : {renderInterpretation()}
        </div>
      </section>

      {/* Recent Window Source Rounds */}
      {calcMode === 'club' && (
        <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-xl overflow-hidden">
          <div className="px-6 py-3.5 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              계산에 반영된 최근 {recentWindowRounds.length}경기 내역
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] text-[var(--text-secondary)]">
                  <th className="text-left font-medium px-4 py-2.5 whitespace-nowrap">
                    날짜
                  </th>
                  <th className="text-left font-medium px-4 py-2.5 whitespace-nowrap">
                    골프장
                  </th>
                  {orderedPlayers.map((p) => (
                    <th
                      key={p.key}
                      className="text-right font-medium px-2.5 py-2.5 whitespace-nowrap"
                    >
                      {p.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {recentWindowRounds.map((r) => (
                  <tr key={r.id} className="hover:bg-[var(--bg-canvas)]">
                    <td className="px-4 py-2 font-num text-[var(--text-secondary)] whitespace-nowrap">
                      {formatShortDate(r.date)}
                    </td>
                    <td className="px-4 py-2 font-medium text-[var(--text-primary)] whitespace-nowrap">
                      {r.courseName}
                    </td>
                    {orderedPlayers.map((p) => {
                      const val = r.scores[p.key];
                      return (
                        <td
                          key={p.key}
                          className="px-2.5 py-2 text-right font-num text-[var(--text-primary)]"
                        >
                          {val !== null && val !== undefined ? val : '—'}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
