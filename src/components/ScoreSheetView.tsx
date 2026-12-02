import React, { useMemo, useState } from 'react';
import { Download, Plus, RefreshCw, Search } from 'lucide-react';
import {
  CLUB_PLAYERS,
  GolfRound,
  PlayerKey,
  RecentWindowSummary,
} from '../types/golf';
import {
  computeAutoCourseAvg,
  formatScore,
  formatShortDate,
  getRoundWinners,
} from '../lib/analytics';
import { useClub } from '../context/ClubContext';

interface ScoreSheetViewProps {
  rounds: GolfRound[];
  recentWindow: RecentWindowSummary;
  onOpenNewRound: () => void;
  onEditRound: (round: GolfRound) => void;
}

export function ScoreSheetView({
  rounds,
  recentWindow,
  onOpenNewRound,
  onEditRound,
}: ScoreSheetViewProps) {
  const { recalculatePoints } = useClub();
  const [yearFilter, setYearFilter] = useState<number | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sheetMode, setSheetMode] = useState<'scores' | 'points'>('scores');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [confirmRecalc, setConfirmRecalc] = useState(false);
  const [recalculating, setRecalculating] = useState(false);
  const [recalcNotice, setRecalcNotice] = useState<string | null>(null);

  const availableYears = useMemo(() => {
    const set = new Set<number>();
    for (const r of rounds) set.add(r.seasonYear);
    return Array.from(set).sort((a, b) => b - a);
  }, [rounds]);

  const filteredRounds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = rounds.filter((r) => {
      if (yearFilter !== 'all' && r.seasonYear !== yearFilter) return false;
      if (q) {
        const courseMatch = r.courseName.toLowerCase().includes(q);
        const noteMatch = (r.note || '').toLowerCase().includes(q);
        const dateMatch = r.date.includes(q);
        if (!courseMatch && !noteMatch && !dateMatch) return false;
      }
      return true;
    });

    return [...list].sort((a, b) =>
      sortOrder === 'desc'
        ? b.date.localeCompare(a.date)
        : a.date.localeCompare(b.date)
    );
  }, [rounds, yearFilter, searchQuery, sortOrder]);

  const handleExportCSV = () => {
    const headers = [
      '날짜',
      '시즌',
      '골프장',
      ...CLUB_PLAYERS.map((p) => p.name),
      '코스평균',
      ...CLUB_PLAYERS.map((p) => `${p.name}(+/-)`),
      '특이사항',
    ];
    const rows = filteredRounds.map((r) => {
      const avg = r.courseAvg ?? computeAutoCourseAvg(r.scores);
      return [
        r.date,
        String(r.seasonYear),
        `"${(r.courseName || '').replace(/"/g, '""')}"`,
        ...CLUB_PLAYERS.map((p) =>
          r.scores[p.key] !== null && r.scores[p.key] !== undefined
            ? String(r.scores[p.key])
            : ''
        ),
        avg !== null ? avg.toFixed(1) : '',
        ...CLUB_PLAYERS.map((p) =>
          r.points?.[p.key] !== null && r.points?.[p.key] !== undefined
            ? String(r.points[p.key])
            : ''
        ),
        `"${(r.note || '').replace(/"/g, '""')}"`,
      ].join(',');
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `C91GA_scores_${yearFilter}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const pointTotals = useMemo(() => {
    const sums = {} as Record<PlayerKey, number>;
    for (const p of CLUB_PLAYERS) {
      sums[p.key] = filteredRounds.reduce((acc, r) => {
        const pt = r.points?.[p.key];
        return acc + (typeof pt === 'number' && !Number.isNaN(pt) ? pt : 0);
      }, 0);
    }
    return sums;
  }, [filteredRounds]);

  const handleRecalculatePoints = async () => {
    setRecalculating(true);
    setRecalcNotice(null);
    try {
      const updatedCount = await recalculatePoints(yearFilter);
      setConfirmRecalc(false);
      setRecalcNotice(
        updatedCount > 0
          ? `${updatedCount}개 라운드의 포인트를 새 등수 규칙으로 업데이트했습니다.`
          : '이미 모든 포인트가 새 등수 규칙과 일치합니다.'
      );
    } catch (err) {
      setRecalcNotice(
        err instanceof Error ? err.message : '포인트 재계산 중 오류가 발생했습니다.'
      );
    } finally {
      setRecalculating(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="골프장 또는 특이사항 검색..."
              className="pl-8 pr-3 py-1.5 w-56 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-green)]"
            />
          </div>

          <select
            value={yearFilter}
            onChange={(e) =>
              setYearFilter(
                e.target.value === 'all' ? 'all' : Number(e.target.value)
              )
            }
            aria-label="연도 필터"
            className="px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs font-num text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-green)]"
          >
            <option value="all">전체 연도 ({rounds.length})</option>
            {availableYears.map((y) => (
              <option key={y} value={y}>
                {y} 시즌
              </option>
            ))}
          </select>

          <select
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as 'desc' | 'asc')}
            aria-label="정렬 순서"
            className="px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-green)]"
          >
            <option value="desc">최신순</option>
            <option value="asc">오래된순 (시트 순서)</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-[var(--bg-surface-muted)] rounded-lg">
            <button
              type="button"
              onClick={() => setSheetMode('scores')}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                sheetMode === 'scores'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              스코어 시트
            </button>
            <button
              type="button"
              onClick={() => setSheetMode('points')}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                sheetMode === 'points'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              +/- 포인트 시트
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            CSV 내보내기
          </button>
        </div>
      </div>

      {/* Main Sheet Table */}
      {filteredRounds.length === 0 ? (
        <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-xl p-10 text-center">
          <p className="text-sm text-[var(--text-secondary)] mb-4">
            조건에 일치하는 라운딩 기록이 없습니다.
          </p>
          <button
            type="button"
            onClick={onOpenNewRound}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--accent-green)] text-white text-xs font-medium hover:bg-[var(--accent-green-hover)] transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            라운딩 추가
          </button>
        </div>
      ) : (
        <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-xl overflow-hidden">
          <div className="px-5 py-2.5 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
            <span>
              총 <strong className="font-num text-[var(--text-primary)]">{filteredRounds.length}</strong>경기 표시 중 · 행을 클릭하면 수정/삭제할 수 있습니다
            </span>
            {sheetMode === 'scores' ? (
              <span className="text-[var(--accent-gold)] font-medium">
                금색 강조: 해당 라운드 1등 (최저타)
              </span>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <span>
                  1등·향상 <strong className="text-[var(--accent-green)]">0</strong> · 유지{' '}
                  <strong className="text-[var(--accent-gold)]">-5</strong> · 하락·결장{' '}
                  <strong className="text-[var(--accent-red)]">-10</strong>
                </span>
                {confirmRecalc ? (
                  <span className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={recalculating}
                      onClick={() => void handleRecalculatePoints()}
                      className="px-2.5 py-1 rounded bg-[var(--accent-green)] text-white text-[11px] font-medium hover:bg-[var(--accent-green-hover)] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                    >
                      {recalculating
                        ? '적용 중...'
                        : `${yearFilter === 'all' ? '전체' : `${yearFilter} 시즌`} 덮어쓰기 확인`}
                    </button>
                    <button
                      type="button"
                      disabled={recalculating}
                      onClick={() => setConfirmRecalc(false)}
                      className="px-2 py-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[11px] text-[var(--text-secondary)] cursor-pointer"
                    >
                      취소
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setRecalcNotice(null);
                      setConfirmRecalc(true);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className="w-3 h-3 text-[var(--accent-green)]" />
                    등수 규칙 일괄 적용
                  </button>
                )}
              </div>
            )}
          </div>

          {recalcNotice && sheetMode === 'points' && (
            <div className="px-5 py-2 border-b border-[var(--border-hairline)] bg-[var(--accent-green-soft)] text-xs text-[var(--accent-green)] flex items-center justify-between gap-2">
              <span>{recalcNotice}</span>
              <button
                type="button"
                onClick={() => setRecalcNotice(null)}
                className="text-[11px] underline cursor-pointer"
              >
                닫기
              </button>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]">
                  <th className="text-left font-medium px-3 py-2.5 whitespace-nowrap">
                    날짜
                  </th>
                  <th className="text-left font-medium px-3 py-2.5 whitespace-nowrap">
                    골프장
                  </th>
                  {CLUB_PLAYERS.map((p) => (
                    <th
                      key={p.key}
                      className="text-right font-medium px-2.5 py-2.5 whitespace-nowrap"
                    >
                      {p.name}
                    </th>
                  ))}
                  {sheetMode === 'scores' && (
                    <th className="text-right font-medium px-3 py-2.5 whitespace-nowrap">
                      코스평균
                    </th>
                  )}
                  <th className="text-left font-medium px-3 py-2.5 whitespace-nowrap min-w-[140px]">
                    특이사항
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-[var(--border-hairline)]">
                {filteredRounds.map((round) => {
                  const { winners } = getRoundWinners(round.scores);
                  const courseAvg =
                    round.courseAvg ?? computeAutoCourseAvg(round.scores);

                  return (
                    <tr
                      key={round.id}
                      onClick={() => onEditRound(round)}
                      className="hover:bg-[var(--bg-canvas)] transition-colors cursor-pointer"
                    >
                      <td className="px-3 py-2.5 font-num text-[var(--text-secondary)] whitespace-nowrap">
                        {formatShortDate(round.date)}
                        {round.seasonYear !== Number(round.date.slice(0, 4)) && (
                          <span className="ml-1 text-[10px] text-[var(--text-muted)]">
                            ({round.seasonYear})
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-medium text-[var(--text-primary)] whitespace-nowrap">
                        {round.courseName}
                      </td>

                      {CLUB_PLAYERS.map((p) => {
                        if (sheetMode === 'scores') {
                          const val = round.scores[p.key];
                          const isWin = winners.includes(p.key);
                          return (
                            <td
                              key={p.key}
                              className={`px-2.5 py-2.5 text-right font-num whitespace-nowrap ${
                                isWin
                                  ? 'bg-[var(--accent-gold-soft)] text-[var(--text-primary)] font-semibold'
                                  : val !== null && val !== undefined
                                    ? 'text-[var(--text-primary)]'
                                    : 'text-[var(--text-muted)]'
                              }`}
                            >
                              {val !== null && val !== undefined ? val : ''}
                            </td>
                          );
                        }

                        const pt = round.points?.[p.key];
                        return (
                          <td
                            key={p.key}
                            className={`px-2.5 py-2.5 text-right font-num whitespace-nowrap ${
                              pt !== null && pt !== undefined && pt >= 0
                                ? 'text-[var(--accent-green)] font-medium'
                                : pt === -5
                                  ? 'text-[var(--accent-gold)] font-medium'
                                  : pt !== null && pt !== undefined && pt < 0
                                    ? 'text-[var(--accent-red)]'
                                    : 'text-[var(--text-muted)]'
                            }`}
                          >
                            {pt !== null && pt !== undefined
                              ? pt > 0
                                ? `+${pt}`
                                : pt
                              : ''}
                          </td>
                        );
                      })}

                      {sheetMode === 'scores' && (
                        <td className="px-3 py-2.5 text-right font-num font-medium text-[var(--text-primary)] whitespace-nowrap bg-[var(--bg-canvas)]">
                          {formatScore(courseAvg)}
                        </td>
                      )}

                      <td className="px-3 py-2.5 text-[var(--text-secondary)] max-w-[220px] truncate">
                        {round.note || ''}
                      </td>
                    </tr>
                  );
                })}
              </tbody>

              {sheetMode === 'scores' ? (
                <tfoot className="border-t-2 border-[var(--border-strong)] bg-[var(--bg-canvas)]">
                  <tr>
                    <td
                      colSpan={2}
                      className="px-3 py-2.5 font-medium text-[var(--text-primary)] whitespace-nowrap"
                    >
                      *최근{recentWindow.windowSize}게임평균
                    </td>
                    {CLUB_PLAYERS.map((p) => (
                      <td
                        key={p.key}
                        className="px-2.5 py-2.5 text-right font-num font-semibold text-[var(--text-primary)]"
                      >
                        {formatScore(recentWindow.players[p.key]?.avg)}
                      </td>
                    ))}
                    <td className="px-3 py-2.5 text-right font-num font-semibold text-[var(--text-primary)]">
                      {formatScore(recentWindow.overallAvg)}
                    </td>
                    <td />
                  </tr>
                  <tr className="border-t border-[var(--border-hairline)]">
                    <td
                      colSpan={2}
                      className="px-3 py-2.5 font-medium text-[var(--text-secondary)] whitespace-nowrap"
                    >
                      *최근{recentWindow.windowSize}게임편차
                    </td>
                    {CLUB_PLAYERS.map((p) => (
                      <td
                        key={p.key}
                        className="px-2.5 py-2.5 text-right font-num text-[var(--text-secondary)]"
                      >
                        {formatScore(recentWindow.players[p.key]?.stdDev)}
                      </td>
                    ))}
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              ) : (
                <tfoot className="border-t-2 border-[var(--border-strong)] bg-[var(--bg-canvas)]">
                  <tr>
                    <td
                      colSpan={2}
                      className="px-3 py-2.5 font-medium text-[var(--text-primary)] whitespace-nowrap"
                    >
                      표시된 경기 포인트 합계
                    </td>
                    {CLUB_PLAYERS.map((p) => {
                      const total = pointTotals[p.key];
                      return (
                        <td
                          key={p.key}
                          className={`px-2.5 py-2.5 text-right font-num font-semibold ${
                            total > 0
                              ? 'text-[var(--accent-green)]'
                              : total < 0
                                ? 'text-[var(--accent-red)]'
                                : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {total > 0 ? `+${total}` : total}
                        </td>
                      );
                    })}
                    <td />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
