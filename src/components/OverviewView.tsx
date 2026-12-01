import React, { useMemo, useState } from 'react';
import { Trophy, Plus, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import {
  CLUB_PLAYERS,
  DashboardTab,
  GolfRound,
  PlayerKey,
  RecentWindowSummary,
  YearlySummary,
} from '../types/golf';
import {
  computeAutoCourseAvg,
  formatScore,
  formatShortDate,
  formatSigned,
  getRoundWinners,
} from '../lib/analytics';

interface OverviewViewProps {
  rounds: GolfRound[];
  yearlySummaries: YearlySummary[];
  recentWindow: RecentWindowSummary;
  onOpenNewRound: () => void;
  onEditRound: (round: GolfRound) => void;
  onNavigateTab: (tab: DashboardTab) => void;
}

const PLAYER_COLORS: Record<PlayerKey, string> = {
  kdw: '#14532d',
  ksi: '#1d4ed8',
  kys: '#b48a3e',
  jch: '#7c3aed',
  csh: '#0f766e',
  cjh: '#be123c',
  nsi: '#4b5563',
  kis: '#c2410c',
};

export function OverviewView({
  rounds,
  yearlySummaries,
  recentWindow,
  onOpenNewRound,
  onEditRound,
  onNavigateTab,
}: OverviewViewProps) {
  const [focusedPlayer, setFocusedPlayer] = useState<PlayerKey | 'all'>('all');

  const yearsAsc = useMemo(
    () => [...yearlySummaries].sort((a, b) => a.year - b.year),
    [yearlySummaries]
  );

  const latestYear = yearlySummaries[0] || null;
  const prevYear = yearlySummaries[1] || null;

  const clubAvgDelta = useMemo(() => {
    if (
      latestYear?.clubCourseAvg !== null &&
      latestYear?.clubCourseAvg !== undefined &&
      prevYear?.clubCourseAvg !== null &&
      prevYear?.clubCourseAvg !== undefined
    ) {
      return latestYear.clubCourseAvg - prevYear.clubCourseAvg;
    }
    return null;
  }, [latestYear, prevYear]);

  const bestRecentPlayer = useMemo(() => {
    let bestKey: PlayerKey | null = null;
    let bestAvg: number | null = null;
    for (const p of CLUB_PLAYERS) {
      const avg = recentWindow.players[p.key]?.avg;
      if (avg === null || avg === undefined) continue;
      if (bestAvg === null || avg < bestAvg) {
        bestAvg = avg;
        bestKey = p.key;
      }
    }
    return bestKey
      ? {
          name: CLUB_PLAYERS.find((p) => p.key === bestKey)?.name || '',
          avg: bestAvg,
        }
      : null;
  }, [recentWindow]);

  // SVG Chart bounds
  const chartBounds = useMemo(() => {
    let minVal = Infinity;
    let maxVal = -Infinity;
    for (const y of yearsAsc) {
      for (const p of CLUB_PLAYERS) {
        const avg = y.players[p.key]?.avg;
        if (avg !== null && avg !== undefined) {
          if (avg < minVal) minVal = avg;
          if (avg > maxVal) maxVal = avg;
        }
      }
    }
    if (!Number.isFinite(minVal) || !Number.isFinite(maxVal)) {
      return { min: 75, max: 110 };
    }
    return {
      min: Math.floor(minVal - 2),
      max: Math.ceil(maxVal + 2),
    };
  }, [yearsAsc]);

  if (rounds.length === 0) {
    return (
      <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-xl p-12 text-center">
        <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)] mb-2">
          아직 기록된 라운딩이 없습니다
        </h2>
        <p className="text-sm text-[var(--text-secondary)] max-w-md mx-auto mb-6">
          첫 라운딩 날짜와 골프장, 8명 멤버의 스코어를 입력하면 연도별 통계와
          일취월장, 챔피언 기록이 자동으로 계산됩니다.
        </p>
        <button
          type="button"
          onClick={onOpenNewRound}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[var(--accent-green)] text-white text-sm font-medium hover:bg-[var(--accent-green-hover)] transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          첫 라운딩 기록하기
        </button>
      </div>
    );
  }

  const latestChampNames =
    latestYear?.mostWinsChampionKeys
      .map((k) => CLUB_PLAYERS.find((p) => p.key === k)?.name)
      .filter(Boolean)
      .join(', ') || '—';

  const latestLowAvgNames =
    latestYear?.lowestAvgChampionKeys
      .map((k) => CLUB_PLAYERS.find((p) => p.key === k)?.name)
      .filter(Boolean)
      .join(', ') || '—';

  const svgWidth = 760;
  const svgHeight = 280;
  const padLeft = 44;
  const padRight = 24;
  const padTop = 20;
  const padBottom = 34;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;

  const getX = (idx: number) => {
    if (yearsAsc.length <= 1) return padLeft + plotW / 2;
    return padLeft + (idx / (yearsAsc.length - 1)) * plotW;
  };
  const getY = (val: number) => {
    const span = Math.max(1, chartBounds.max - chartBounds.min);
    // Higher score at top or lower score at top? Standard score chart: lower value at bottom, higher at top
    const norm = (val - chartBounds.min) / span;
    return padTop + plotH - norm * plotH;
  };

  const yTicks = 4;
  const tickValues = Array.from({ length: yTicks + 1 }, (_, i) => {
    const val =
      chartBounds.min + ((chartBounds.max - chartBounds.min) * i) / yTicks;
    return Math.round(val);
  });

  const recentRounds = rounds.slice(0, 6);

  return (
    <div className="space-y-8">
      {/* 4-Column KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-xl p-5">
          <div className="text-xs font-medium text-[var(--text-muted)] mb-2">
            누적 라운딩
          </div>
          <div className="font-num text-3xl font-semibold text-[var(--text-primary)] mb-1">
            {rounds.length}경기
          </div>
          <div className="text-xs text-[var(--text-secondary)]">
            {yearsAsc[0]?.year}년 ~ {yearsAsc[yearsAsc.length - 1]?.year}년 ·{' '}
            {yearsAsc.length}개 시즌
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-xl p-5">
          <div className="text-xs font-medium text-[var(--text-muted)] mb-2">
            {latestYear?.year} 시즌 코스평균
          </div>
          <div className="font-num text-3xl font-semibold text-[var(--text-primary)] mb-1">
            {formatScore(latestYear?.clubCourseAvg)}
          </div>
          <div className="flex items-center gap-1 text-xs">
            {clubAvgDelta !== null ? (
              <span
                className={
                  clubAvgDelta <= 0
                    ? 'text-[var(--accent-green)] font-medium inline-flex items-center gap-0.5'
                    : 'text-[var(--accent-red)] font-medium inline-flex items-center gap-0.5'
                }
              >
                {clubAvgDelta <= 0 ? (
                  <ArrowDownRight className="w-3.5 h-3.5" />
                ) : (
                  <ArrowUpRight className="w-3.5 h-3.5" />
                )}
                전년 대비 {formatSigned(clubAvgDelta)}타
              </span>
            ) : (
              <span className="text-[var(--text-secondary)]">
                {latestYear?.roundCount || 0}경기 진행
              </span>
            )}
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-xl p-5">
          <div className="text-xs font-medium text-[var(--text-muted)] mb-2">
            {latestYear?.year} 다승왕 · 평균 1위
          </div>
          <div className="text-xl font-semibold text-[var(--text-primary)] truncate mb-1">
            {latestChampNames}
          </div>
          <div className="text-xs text-[var(--text-secondary)] font-num">
            {latestYear?.mostWinsCount || 0}승 · 최저평균 {latestLowAvgNames} (
            {formatScore(latestYear?.lowestAvgValue)})
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-xl p-5">
          <div className="text-xs font-medium text-[var(--text-muted)] mb-2">
            최근 {recentWindow.windowSize}게임 최저 평균
          </div>
          <div className="text-xl font-semibold text-[var(--text-primary)] mb-1">
            {bestRecentPlayer ? bestRecentPlayer.name : '—'}
          </div>
          <div className="text-xs text-[var(--text-secondary)] font-num">
            평균 {formatScore(bestRecentPlayer?.avg)}타 · 전체{' '}
            {formatScore(recentWindow.overallAvg)}타
          </div>
        </div>
      </section>

      {/* Multi-year Player Average Trend Chart */}
      <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
              연도별 멤버 평균타수 추이
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              멤버 이름을 클릭하면 해당 선수의 연도별 변화 추세를 집중해서 볼 수 있습니다.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFocusedPlayer('all')}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                focusedPlayer === 'all'
                  ? 'bg-[var(--accent-green)] text-white'
                  : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              전체
            </button>
            {CLUB_PLAYERS.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() =>
                  setFocusedPlayer((prev) => (prev === p.key ? 'all' : p.key))
                }
                className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  focusedPlayer === p.key
                    ? 'text-white'
                    : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
                style={
                  focusedPlayer === p.key
                    ? { backgroundColor: PLAYER_COLORS[p.key] }
                    : undefined
                }
              >
                {p.name}
              </button>
            ))}
          </div>
        </div>

        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            className="w-full min-w-[540px] h-auto"
            role="img"
            aria-label="연도별 멤버 평균타수 변화 차트"
          >
            {tickValues.map((val) => {
              const y = getY(val);
              return (
                <g key={val}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={svgWidth - padRight}
                    y2={y}
                    stroke="#e4e0d5"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={padLeft - 8}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-[#768378] text-[11px] font-num"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            {yearsAsc.map((yr, idx) => (
              <text
                key={yr.year}
                x={getX(idx)}
                y={svgHeight - 8}
                textAnchor="middle"
                className="fill-[#4e5d52] text-[11px] font-num font-medium"
              >
                {yr.year}
              </text>
            ))}

            {CLUB_PLAYERS.map((p) => {
              const isDimmed =
                focusedPlayer !== 'all' && focusedPlayer !== p.key;
              const points = yearsAsc
                .map((yr, idx) => {
                  const val = yr.players[p.key]?.avg;
                  if (val === null || val === undefined) return null;
                  return { x: getX(idx), y: getY(val), val, year: yr.year };
                })
                .filter(
                  (pt): pt is { x: number; y: number; val: number; year: number } =>
                    pt !== null
                );

              if (points.length === 0) return null;

              const pathD = points
                .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`)
                .join(' ');

              return (
                <g
                  key={p.key}
                  opacity={isDimmed ? 0.16 : 1}
                  className="transition-opacity duration-150"
                >
                  <path
                    d={pathD}
                    fill="none"
                    stroke={PLAYER_COLORS[p.key]}
                    strokeWidth={focusedPlayer === p.key ? 2.75 : 1.75}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {points.map((pt) => (
                    <g key={`${p.key}-${pt.year}`}>
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={focusedPlayer === p.key ? 4.5 : 3}
                        fill="#ffffff"
                        stroke={PLAYER_COLORS[p.key]}
                        strokeWidth={2}
                      />
                      {focusedPlayer === p.key && (
                        <text
                          x={pt.x}
                          y={pt.y - 10}
                          textAnchor="middle"
                          className="fill-[#17231b] text-[11px] font-num font-semibold"
                        >
                          {pt.val.toFixed(1)}
                        </text>
                      )}
                    </g>
                  ))}
                </g>
              );
            })}
          </svg>
        </div>
      </section>

      {/* Recent 9 Games Summary Table (matching rows 59-60 of C91GA sheet) */}
      <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-[var(--border-hairline)]">
          <div>
            <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
              최근 {recentWindow.windowSize}게임 컨디션 요약
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              가장 최근 {recentWindow.windowSize}개 라운드 기준 평균 및 편차입니다.
            </p>
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => onNavigateTab('handicap')}
              className="text-xs font-medium text-[var(--accent-green)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              핸디 매트릭스 보기 →
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('yearly')}
              className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--accent-green)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              연도별 통계 전체 보기 →
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs text-[var(--text-secondary)]">
                <th className="text-left font-medium px-5 py-3 whitespace-nowrap">
                  구분
                </th>
                {CLUB_PLAYERS.map((p) => (
                  <th
                    key={p.key}
                    className="text-right font-medium px-3 py-3 whitespace-nowrap"
                  >
                    {p.name}
                  </th>
                ))}
                <th className="text-right font-medium px-5 py-3 whitespace-nowrap">
                  전체
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              <tr className="hover:bg-[var(--bg-canvas)] transition-colors">
                <td className="px-5 py-3 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap">
                  최근 {recentWindow.windowSize}게임 평균
                </td>
                {CLUB_PLAYERS.map((p) => (
                  <td
                    key={p.key}
                    className="px-3 py-3 text-right font-num text-[var(--text-primary)]"
                  >
                    {formatScore(recentWindow.players[p.key]?.avg)}
                  </td>
                ))}
                <td className="px-5 py-3 text-right font-num font-semibold text-[var(--text-primary)]">
                  {formatScore(recentWindow.overallAvg)}
                </td>
              </tr>
              <tr className="hover:bg-[var(--bg-canvas)] transition-colors">
                <td className="px-5 py-3 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap">
                  최근 {recentWindow.windowSize}게임 편차
                </td>
                {CLUB_PLAYERS.map((p) => (
                  <td
                    key={p.key}
                    className="px-3 py-3 text-right font-num text-[var(--text-secondary)]"
                  >
                    {formatScore(recentWindow.players[p.key]?.stdDev)}
                  </td>
                ))}
                <td className="px-5 py-3 text-right font-num text-[var(--text-muted)]">
                  —
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Recent Rounds Feed */}
      <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-hairline)]">
          <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
            최근 라운딩 & 특이사항
          </h2>
          <button
            type="button"
            onClick={() => onNavigateTab('sheet')}
            className="text-xs font-medium text-[var(--accent-green)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            전체 스코어 시트 →
          </button>
        </div>

        <div className="divide-y divide-[var(--border-hairline)]">
          {recentRounds.map((round) => {
            const { winners, bestScore } = getRoundWinners(round.scores);
            const winnerNames = winners
              .map((k) => CLUB_PLAYERS.find((p) => p.key === k)?.name)
              .filter(Boolean)
              .join(', ');
            const avg = round.courseAvg ?? computeAutoCourseAvg(round.scores);

            return (
              <button
                key={round.id}
                type="button"
                onClick={() => onEditRound(round)}
                className="w-full text-left px-6 py-3.5 hover:bg-[var(--bg-canvas)] transition-colors flex flex-wrap items-center justify-between gap-4 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm font-medium text-[var(--text-primary)]">
                    <span className="font-num text-xs text-[var(--text-muted)]">
                      {formatShortDate(round.date)}
                    </span>
                    <span aria-hidden="true" className="text-[var(--text-muted)]">
                      ·
                    </span>
                    <span className="truncate">{round.courseName}</span>
                    {round.note && (
                      <>
                        <span aria-hidden="true" className="text-[var(--text-muted)]">
                          ·
                        </span>
                        <span className="text-xs text-[var(--text-secondary)] truncate max-w-xs">
                          {round.note}
                        </span>
                      </>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-4 text-xs shrink-0">
                  <span className="inline-flex items-center gap-1 text-[var(--accent-gold)] font-medium">
                    <Trophy className="w-3.5 h-3.5" />
                    {winnerNames || '—'} ({bestScore ?? '—'}타)
                  </span>
                  <span className="text-[var(--text-muted)] font-num">
                    코스평균 {formatScore(avg)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
