import React, { useState } from 'react';
import { Check, Pencil, X } from 'lucide-react';
import {
  CLUB_PLAYERS,
  PlayerKey,
  ScoreMap,
  YearlySummary,
  YearGoal,
} from '../types/golf';
import { formatScore, formatSigned } from '../lib/analytics';
import { useClub } from '../context/ClubContext';

interface YearlyStatsViewProps {
  yearlySummaries: YearlySummary[];
  goalsByYear: Record<number, YearGoal>;
}

export function YearlyStatsView({
  yearlySummaries,
  goalsByYear,
}: YearlyStatsViewProps) {
  const { saveYearGoal } = useClub();
  const [selectedYear, setSelectedYear] = useState<number | 'all'>('all');
  const [editingYear, setEditingYear] = useState<number | null>(null);
  const [draftTargets, setDraftTargets] = useState<Record<PlayerKey, string>>({
    kdw: '',
    ksi: '',
    kys: '',
    jch: '',
    csh: '',
    cjh: '',
    nsi: '',
    kis: '',
  });
  const [savingGoal, setSavingGoal] = useState(false);
  const [goalError, setGoalError] = useState<string | null>(null);

  const visibleYears =
    selectedYear === 'all'
      ? yearlySummaries
      : yearlySummaries.filter((y) => y.year === selectedYear);

  const startEditingGoal = (year: number) => {
    setGoalError(null);
    const existing = goalsByYear[year]?.targets;
    const map = {} as Record<PlayerKey, string>;
    for (const p of CLUB_PLAYERS) {
      const val = existing?.[p.key];
      map[p.key] = val !== null && val !== undefined ? String(val) : '';
    }
    setDraftTargets(map);
    setEditingYear(year);
  };

  const handleSaveGoal = async (year: number) => {
    setGoalError(null);
    const parsed = {} as ScoreMap;
    for (const p of CLUB_PLAYERS) {
      const raw = draftTargets[p.key].trim();
      if (!raw) {
        parsed[p.key] = null;
      } else {
        const num = Number(raw);
        if (!Number.isFinite(num) || num < 40 || num > 200) {
          setGoalError(`${p.name} 목표 타수는 40~200 사이여야 합니다.`);
          return;
        }
        parsed[p.key] = Math.round(num * 10) / 10;
      }
    }

    setSavingGoal(true);
    try {
      await saveYearGoal(year, parsed);
      setEditingYear(null);
    } catch (err) {
      setGoalError(
        err instanceof Error ? err.message : '목표 저장에 실패했습니다.'
      );
    } finally {
      setSavingGoal(false);
    }
  };

  if (yearlySummaries.length === 0) {
    return (
      <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-xl p-10 text-center text-sm text-[var(--text-secondary)]">
        라운딩이 기록되면 연도별 일취월장·평균·편차·목표·목표대비 통계가 이곳에 표시됩니다.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Year filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
            연도별 성적 변화 및 목표 관리
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            일취월장(올해평균 - 전년도평균)과 목표대비(올해평균 - 목표)는 음수일수록 목표 달성 및 실력 향상을 의미합니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-[var(--bg-surface-muted)] rounded-lg">
          <button
            type="button"
            onClick={() => setSelectedYear('all')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              selectedYear === 'all'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            전체 연도
          </button>
          {yearlySummaries.map((ys) => (
            <button
              key={ys.year}
              type="button"
              onClick={() => setSelectedYear(ys.year)}
              className={`px-3 py-1.5 rounded-md text-xs font-num font-medium transition-colors whitespace-nowrap cursor-pointer ${
                selectedYear === ys.year
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {ys.year}
            </button>
          ))}
        </div>
      </div>

      {goalError && (
        <div className="p-3 rounded-lg bg-[var(--accent-red-soft)] border border-red-200 text-xs text-[var(--accent-red)]">
          {goalError}
        </div>
      )}

      {/* Yearly blocks */}
      <div className="space-y-6">
        {visibleYears.map((ys) => {
          const isEditing = editingYear === ys.year;

          return (
            <section
              key={ys.year}
              className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-xl overflow-hidden"
            >
              <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
                <div className="flex items-center gap-3">
                  <h3 className="font-display text-lg font-semibold text-[var(--text-primary)] font-num">
                    {ys.year} 시즌
                  </h3>
                  <span className="text-xs text-[var(--text-secondary)]">
                    {ys.roundCount}경기 · 코스평균{' '}
                    <span className="font-num font-medium text-[var(--text-primary)]">
                      {formatScore(ys.clubCourseAvg)}
                    </span>
                  </span>
                </div>

                {isEditing ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={savingGoal}
                      onClick={() => void handleSaveGoal(ys.year)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--accent-green)] text-white text-xs font-medium hover:bg-[var(--accent-green-hover)] disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      {savingGoal ? '저장 중...' : '목표 저장'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingYear(null);
                        setGoalError(null);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      취소
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => startEditingGoal(ys.year)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5 text-[var(--accent-green)]" />
                    {ys.year} 목표 입력·수정
                  </button>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border-hairline)] text-xs text-[var(--text-secondary)]">
                      <th className="text-left font-medium px-5 py-3 whitespace-nowrap w-36">
                        항목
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
                    {/* 일취월장 */}
                    <tr className="hover:bg-[var(--bg-canvas)] transition-colors">
                      <td className="px-5 py-2.5 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap">
                        일취월장
                      </td>
                      {CLUB_PLAYERS.map((p) => {
                        const val = ys.players[p.key].improvement;
                        const isBest = ys.bestImprovementKeys.includes(p.key);
                        return (
                          <td
                            key={p.key}
                            className={`px-3 py-2.5 text-right font-num text-xs ${
                              isBest
                                ? 'bg-[var(--accent-green-soft)] text-[var(--accent-green)] font-semibold'
                                : val !== null && val < 0
                                  ? 'text-[var(--accent-green)]'
                                  : val !== null && val > 0
                                    ? 'text-[var(--accent-red)]'
                                    : 'text-[var(--text-muted)]'
                            }`}
                          >
                            {val !== null ? formatSigned(val, 1) : '—'}
                          </td>
                        );
                      })}
                    </tr>

                    {/* 평균 */}
                    <tr className="hover:bg-[var(--bg-canvas)] transition-colors">
                      <td className="px-5 py-2.5 text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap">
                        평균
                      </td>
                      {CLUB_PLAYERS.map((p) => {
                        const val = ys.players[p.key].avg;
                        const isBest = ys.bestAvgKeys.includes(p.key);
                        return (
                          <td
                            key={p.key}
                            className={`px-3 py-2.5 text-right font-num ${
                              isBest
                                ? 'bg-[var(--accent-gold-soft)] text-[var(--text-primary)] font-semibold'
                                : 'text-[var(--text-primary)] font-medium'
                            }`}
                          >
                            {formatScore(val, 1)}
                            {isBest && (
                              <span className="ml-1 text-[10px] text-[var(--accent-gold)]">
                                1위
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>

                    {/* 편차 */}
                    <tr className="hover:bg-[var(--bg-canvas)] transition-colors">
                      <td className="px-5 py-2.5 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap">
                        편차
                      </td>
                      {CLUB_PLAYERS.map((p) => {
                        const val = ys.players[p.key].stdDev;
                        const isBest = ys.bestStdDevKeys.includes(p.key);
                        return (
                          <td
                            key={p.key}
                            className={`px-3 py-2.5 text-right font-num text-xs ${
                              isBest
                                ? 'bg-[var(--accent-green-soft)] text-[var(--accent-green)] font-semibold'
                                : 'text-[var(--text-secondary)]'
                            }`}
                          >
                            {formatScore(val, 2)}
                          </td>
                        );
                      })}
                    </tr>

                    {/* 목표 */}
                    <tr className="hover:bg-[var(--bg-canvas)] transition-colors">
                      <td className="px-5 py-2.5 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap">
                        목표
                      </td>
                      {CLUB_PLAYERS.map((p) => {
                        const val = ys.players[p.key].target;
                        return (
                          <td
                            key={p.key}
                            className="px-3 py-2 text-right font-num text-xs text-[var(--text-secondary)]"
                          >
                            {isEditing ? (
                              <input
                                type="number"
                                step="0.1"
                                min={40}
                                max={200}
                                value={draftTargets[p.key]}
                                onChange={(e) =>
                                  setDraftTargets((prev) => ({
                                    ...prev,
                                    [p.key]: e.target.value,
                                  }))
                                }
                                placeholder="—"
                                className="w-16 px-1.5 py-1 text-right rounded border border-[var(--accent-green)] bg-[var(--bg-surface)] text-xs font-num text-[var(--text-primary)] focus:outline-none"
                              />
                            ) : (
                              formatScore(val, 1)
                            )}
                          </td>
                        );
                      })}
                    </tr>

                    {/* 목표대비 */}
                    <tr className="hover:bg-[var(--bg-canvas)] transition-colors">
                      <td className="px-5 py-2.5 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap">
                        목표대비
                      </td>
                      {CLUB_PLAYERS.map((p) => {
                        const val = ys.players[p.key].vsTarget;
                        const achieved = val !== null && val <= 0;
                        return (
                          <td
                            key={p.key}
                            className={`px-3 py-2.5 text-right font-num text-xs ${
                              achieved
                                ? 'bg-[var(--accent-green-soft)] text-[var(--accent-green)] font-semibold'
                                : val !== null
                                  ? 'text-[var(--text-secondary)]'
                                  : 'text-[var(--text-muted)]'
                            }`}
                          >
                            {val !== null ? formatSigned(val, 1) : '—'}
                            {achieved && (
                              <span className="ml-1 text-[10px]">달성</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>

                    {/* 연간 +/- 포인트 합계 & 승수 */}
                    <tr className="bg-[var(--bg-canvas)]">
                      <td className="px-5 py-2.5 text-xs font-medium text-[var(--text-secondary)] whitespace-nowrap">
                        1등 횟수 · +/- 합계
                      </td>
                      {CLUB_PLAYERS.map((p) => {
                        const metric = ys.players[p.key];
                        const isChamp = ys.mostWinsChampionKeys.includes(p.key);
                        return (
                          <td
                            key={p.key}
                            className="px-3 py-2.5 text-right font-num text-xs text-[var(--text-secondary)]"
                          >
                            <span
                              className={
                                isChamp
                                  ? 'text-[var(--accent-gold)] font-semibold'
                                  : ''
                              }
                            >
                              {metric.wins}승
                            </span>
                            <span className="mx-1 text-[var(--text-muted)]">/</span>
                            <span>
                              {metric.pointsSum > 0
                                ? `+${metric.pointsSum}`
                                : metric.pointsSum}
                            </span>
                          </td>
                        );
                      })}
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
