import React, { useEffect, useMemo, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { CLUB_PLAYERS, GolfRound, PlayerKey, PointMap, ScoreMap } from '../types/golf';
import {
  arePointMapsEqual,
  computeAutoCourseAvg,
  computeAutoRoundPoints,
  getRoundWinners,
  isPointMapEmpty,
  sortRoundsChronological,
} from '../lib/analytics';
import { RoundFormPayload, useClub } from '../context/ClubContext';

interface RoundModalProps {
  open: boolean;
  editingRound: GolfRound | null;
  onClose: () => void;
}

function emptyScoreMap(): ScoreMap {
  return {
    kdw: null,
    ksi: null,
    kys: null,
    jch: null,
    csh: null,
    cjh: null,
    nsi: null,
    kis: null,
  };
}

function emptyPointMap(): PointMap {
  return {
    kdw: null,
    ksi: null,
    kys: null,
    jch: null,
    csh: null,
    cjh: null,
    nsi: null,
    kis: null,
  };
}

export function RoundModal({ open, editingRound, onClose }: RoundModalProps) {
  const { rounds, addRound, updateRound, deleteRound } = useClub();

  const [date, setDate] = useState('2026-11-30');
  const [seasonYear, setSeasonYear] = useState(2026);
  const [courseName, setCourseName] = useState('');
  const [scoreInputs, setScoreInputs] = useState<Record<PlayerKey, string>>({
    kdw: '',
    ksi: '',
    kys: '',
    jch: '',
    csh: '',
    cjh: '',
    nsi: '',
    kis: '',
  });
  const [pointInputs, setPointInputs] = useState<Record<PlayerKey, string>>({
    kdw: '',
    ksi: '',
    kys: '',
    jch: '',
    csh: '',
    cjh: '',
    nsi: '',
    kis: '',
  });
  const [manualCourseAvg, setManualCourseAvg] = useState('');
  const [useAutoAvg, setUseAutoAvg] = useState(true);
  const [useAutoPoints, setUseAutoPoints] = useState(true);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setConfirmDelete(false);
    if (editingRound) {
      setDate(editingRound.date);
      setSeasonYear(editingRound.seasonYear);
      setCourseName(editingRound.courseName);
      const sMap = {} as Record<PlayerKey, string>;
      const pMap = {} as Record<PlayerKey, string>;
      for (const p of CLUB_PLAYERS) {
        const sv = editingRound.scores[p.key];
        sMap[p.key] = sv !== null && sv !== undefined ? String(sv) : '';
        const pv = editingRound.points?.[p.key];
        pMap[p.key] = pv !== null && pv !== undefined ? String(pv) : '';
      }
      setScoreInputs(sMap);
      setPointInputs(pMap);

      const auto = computeAutoCourseAvg(editingRound.scores);
      if (
        editingRound.courseAvg !== null &&
        auto !== null &&
        Math.abs(editingRound.courseAvg - auto) < 0.05
      ) {
        setUseAutoAvg(true);
        setManualCourseAvg(String(editingRound.courseAvg));
      } else if (editingRound.courseAvg !== null) {
        setUseAutoAvg(false);
        setManualCourseAvg(String(editingRound.courseAvg));
      } else {
        setUseAutoAvg(true);
        setManualCourseAvg('');
      }

      const prevAsc = sortRoundsChronological(rounds).filter((r) => {
        if (r.id === editingRound.id) return false;
        if (r.date < editingRound.date) return true;
        if (r.date === editingRound.date) {
          return r.id.localeCompare(editingRound.id) < 0;
        }
        return false;
      });
      const autoPts = computeAutoRoundPoints(editingRound.scores, prevAsc);
      const shouldAutoPoints =
        isPointMapEmpty(editingRound.points) ||
        arePointMapsEqual(editingRound.points, autoPts.points);
      setUseAutoPoints(shouldAutoPoints);

      setNote(editingRound.note || '');
    } else {
      const today = new Date().toISOString().slice(0, 10);
      setDate(today);
      setSeasonYear(Number(today.slice(0, 4)));
      setCourseName('');
      setScoreInputs({
        kdw: '',
        ksi: '',
        kys: '',
        jch: '',
        csh: '',
        cjh: '',
        nsi: '',
        kis: '',
      });
      setPointInputs({
        kdw: '',
        ksi: '',
        kys: '',
        jch: '',
        csh: '',
        cjh: '',
        nsi: '',
        kis: '',
      });
      setUseAutoAvg(true);
      setManualCourseAvg('');
      setUseAutoPoints(true);
      setNote('');
    }
  }, [open, editingRound, rounds]);

  const parsedScores = useMemo<ScoreMap>(() => {
    const out = emptyScoreMap();
    for (const p of CLUB_PLAYERS) {
      const raw = scoreInputs[p.key].trim();
      if (!raw) {
        out[p.key] = null;
      } else {
        const num = Number(raw);
        out[p.key] = Number.isFinite(num) ? num : null;
      }
    }
    return out;
  }, [scoreInputs]);

  const previousRoundsAsc = useMemo(() => {
    const sorted = sortRoundsChronological(rounds);
    return sorted.filter((r) => {
      if (editingRound && r.id === editingRound.id) return false;
      if (r.date < date) return true;
      if (r.date === date) {
        if (!editingRound) return true;
        return r.id.localeCompare(editingRound.id) < 0;
      }
      return false;
    });
  }, [rounds, date, editingRound]);

  const autoPointsResult = useMemo(
    () => computeAutoRoundPoints(parsedScores, previousRoundsAsc),
    [parsedScores, previousRoundsAsc]
  );

  const autoCourseAvg = useMemo(() => computeAutoCourseAvg(parsedScores), [parsedScores]);
  const { winners } = useMemo(() => getRoundWinners(parsedScores), [parsedScores]);

  if (!open) return null;

  const handleDateChange = (nextDate: string) => {
    setDate(nextDate);
    if (!editingRound && /^\d{4}-\d{2}-\d{2}$/.test(nextDate)) {
      setSeasonYear(Number(nextDate.slice(0, 4)));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setErrorMsg('날짜를 올바르게 선택해 주세요.');
      return;
    }
    if (!courseName.trim()) {
      setErrorMsg('골프장 이름을 입력해 주세요.');
      return;
    }

    for (const p of CLUB_PLAYERS) {
      const raw = scoreInputs[p.key].trim();
      if (raw) {
        const n = Number(raw);
        if (!Number.isFinite(n) || n < 40 || n > 200) {
          setErrorMsg(`${p.name} 스코어는 40~200 사이 숫자로 입력해 주세요.`);
          return;
        }
      }
    }

    let finalPoints = emptyPointMap();
    if (useAutoPoints) {
      finalPoints = autoPointsResult.points;
    } else {
      for (const p of CLUB_PLAYERS) {
        const raw = pointInputs[p.key].trim();
        if (raw) {
          const n = Number(raw);
          if (!Number.isFinite(n) || n < -500 || n > 500) {
            setErrorMsg(`${p.name} +/- 포인트는 -500~500 사이여야 합니다.`);
            return;
          }
          finalPoints[p.key] = n;
        }
      }
    }

    let finalCourseAvg: number | null = autoCourseAvg;
    if (!useAutoAvg) {
      const rawAvg = manualCourseAvg.trim();
      if (!rawAvg) {
        finalCourseAvg = null;
      } else {
        const parsedAvg = Number(rawAvg);
        if (!Number.isFinite(parsedAvg) || parsedAvg < 40 || parsedAvg > 200) {
          setErrorMsg('코스평균은 40~200 사이의 숫자로 입력해 주세요.');
          return;
        }
        finalCourseAvg = Math.round(parsedAvg * 10) / 10;
      }
    }

    const payload: RoundFormPayload = {
      date,
      seasonYear,
      courseName: courseName.trim(),
      scores: parsedScores,
      courseAvg: finalCourseAvg,
      points: finalPoints,
      note: note.trim(),
    };

    setSaving(true);
    try {
      if (editingRound) {
        await updateRound(editingRound.id, payload);
      } else {
        await addRound(payload);
      }
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : '저장 중 오류가 발생했습니다.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editingRound) return;
    setSaving(true);
    try {
      await deleteRound(editingRound.id);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : '삭제 중 오류가 발생했습니다.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="round-modal-title"
    >
      <div className="w-full max-w-3xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-xl my-8">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-hairline)]">
          <div>
            <h2
              id="round-modal-title"
              className="font-display text-xl font-semibold text-[var(--text-primary)]"
            >
              {editingRound ? '라운딩 기록 수정' : '새 라운딩 기록'}
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              미참석 멤버는 빈칸으로 남겨두면 평균 및 편차 계산에서 제외됩니다.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="p-2 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-6">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-[var(--accent-red-soft)] border border-red-200 text-xs text-[var(--accent-red)]">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                라운딩 날짜
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => handleDateChange(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm font-num text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-green)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                적용 시즌 연도
              </label>
              <input
                type="number"
                value={seasonYear}
                min={2000}
                max={2100}
                onChange={(e) => setSeasonYear(Number(e.target.value))}
                required
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm font-num text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-green)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                골프장 이름
              </label>
              <input
                type="text"
                value={courseName}
                onChange={(e) => setCourseName(e.target.value)}
                placeholder="예: 캐슬파인"
                required
                maxLength={80}
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-green)]"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                멤버별 스코어 (타수)
              </span>
              {winners.length > 0 && (
                <span className="text-xs text-[var(--accent-gold)] font-medium">
                  현재 1등: {winners.map((k) => CLUB_PLAYERS.find((p) => p.key === k)?.name).join(', ')}
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {CLUB_PLAYERS.map((player) => {
                const isWinner = winners.includes(player.key);
                const currRank = autoPointsResult.currentRanks[player.key];
                const isAbsent = autoPointsResult.isAbsent[player.key];
                const effScore = autoPointsResult.effectiveScores[player.key];
                return (
                  <div
                    key={player.key}
                    className={`p-2.5 rounded-lg border transition-colors ${
                      isWinner
                        ? 'border-[var(--accent-gold)] bg-[var(--accent-gold-soft)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <label className="text-xs font-medium text-[var(--text-secondary)]">
                        {player.name}
                      </label>
                      {currRank !== null && (
                        <span className="text-[11px] font-num font-medium text-[var(--text-muted)] truncate">
                          {isAbsent && effScore !== null
                            ? `9평 ${effScore.toFixed(1)} · ${currRank}등`
                            : `${currRank}등`}
                        </span>
                      )}
                    </div>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={40}
                      max={200}
                      placeholder="미참석"
                      value={scoreInputs[player.key]}
                      onChange={(e) =>
                        setScoreInputs((prev) => ({
                          ...prev,
                          [player.key]: e.target.value,
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm font-num text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-green)]"
                    />
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start pt-2 border-t border-[var(--border-hairline)]">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  코스평균
                </label>
                <div className="flex items-center gap-1 p-0.5 rounded bg-[var(--bg-surface-muted)]">
                  <button
                    type="button"
                    onClick={() => setUseAutoAvg(true)}
                    className={`px-2 py-0.5 rounded text-xs cursor-pointer ${
                      useAutoAvg
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-medium'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    자동계산
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUseAutoAvg(false);
                      if (!manualCourseAvg && autoCourseAvg !== null) {
                        setManualCourseAvg(String(autoCourseAvg));
                      }
                    }}
                    className={`px-2 py-0.5 rounded text-xs cursor-pointer ${
                      !useAutoAvg
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-medium'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    직접입력
                  </button>
                </div>
              </div>
              {useAutoAvg ? (
                <div className="px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-sm font-num text-[var(--text-primary)]">
                  {autoCourseAvg !== null ? autoCourseAvg.toFixed(1) : '—'}
                </div>
              ) : (
                <input
                  type="number"
                  step="0.1"
                  min={40}
                  max={200}
                  value={manualCourseAvg}
                  onChange={(e) => setManualCourseAvg(e.target.value)}
                  placeholder="예: 92.5"
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm font-num text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-green)]"
                />
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                특이사항 메모
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={300}
                placeholder="예: 우천 중단, 게스트 스코어 등"
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-green)]"
              />
            </div>
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div>
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  멤버별 +/- 포인트 기록
                </span>
                <span className="ml-2 text-[11px] text-[var(--text-muted)]">
                  1등·향상 0 / 유지 -5 / 하락·결장 -10 (결장자는 최근 9게임 평균으로 전체 등수 산정)
                </span>
              </div>
              <div className="flex items-center gap-1 p-0.5 rounded bg-[var(--bg-surface-muted)]">
                <button
                  type="button"
                  onClick={() => setUseAutoPoints(true)}
                  className={`px-2 py-0.5 rounded text-xs cursor-pointer ${
                    useAutoPoints
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-medium'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  자동계산
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (useAutoPoints) {
                      const nextInputs = {} as Record<PlayerKey, string>;
                      for (const p of CLUB_PLAYERS) {
                        const v = autoPointsResult.points[p.key];
                        nextInputs[p.key] =
                          v !== null && v !== undefined ? String(v) : '';
                      }
                      setPointInputs(nextInputs);
                    }
                    setUseAutoPoints(false);
                  }}
                  className={`px-2 py-0.5 rounded text-xs cursor-pointer ${
                    !useAutoPoints
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-medium'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  직접입력
                </button>
              </div>
            </div>

            <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
              {CLUB_PLAYERS.map((player) => {
                const autoVal = autoPointsResult.points[player.key];
                const currRank = autoPointsResult.currentRanks[player.key];
                const prevRank = autoPointsResult.previousRanks[player.key];
                const isAbsent = autoPointsResult.isAbsent[player.key];

                let rankNote = '대기';
                if (autoVal !== null && autoVal !== undefined) {
                  if (isAbsent) {
                    rankNote = currRank !== null ? `결장 (${currRank}등)` : '결장';
                  } else if (currRank === 1) {
                    rankNote = '1등 (0)';
                  } else if (prevRank === null) {
                    rankNote = `${currRank}등 (첫기록)`;
                  } else {
                    rankNote = `${prevRank}→${currRank}등`;
                  }
                }

                return (
                  <div key={player.key}>
                    <label className="block text-[11px] text-[var(--text-muted)] mb-1 truncate">
                      {player.name}
                    </label>
                    {useAutoPoints ? (
                      <div className="px-2 py-1.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-center">
                        <div
                          className={`text-xs font-num font-semibold ${
                            autoVal === 0
                              ? 'text-[var(--accent-green)]'
                              : autoVal === -5
                                ? 'text-[var(--accent-gold)]'
                                : autoVal === -10
                                  ? 'text-[var(--accent-red)]'
                                  : 'text-[var(--text-muted)]'
                          }`}
                        >
                          {autoVal !== null && autoVal !== undefined
                            ? autoVal
                            : '—'}
                        </div>
                        <div className="text-[10px] font-num text-[var(--text-muted)] truncate mt-0.5">
                          {rankNote}
                        </div>
                      </div>
                    ) : (
                      <input
                        type="number"
                        min={-500}
                        max={500}
                        placeholder="0"
                        value={pointInputs[player.key]}
                        onChange={(e) =>
                          setPointInputs((prev) => ({
                            ...prev,
                            [player.key]: e.target.value,
                          }))
                        }
                        className="w-full px-2 py-1.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-num text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-green)]"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--border-hairline)]">
            {editingRound ? (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleDelete()}
                    className="px-3 py-2 rounded-lg bg-[var(--accent-red)] text-white text-xs font-medium hover:opacity-90 cursor-pointer"
                  >
                    정말 삭제하기
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-3 py-2 rounded-lg border border-[var(--border-hairline)] text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] cursor-pointer"
                  >
                    취소
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 text-xs font-medium text-[var(--accent-red)] hover:bg-[var(--accent-red-soft)] transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  라운딩 삭제
                </button>
              )
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-[var(--border-hairline)] text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-lg bg-[var(--accent-green)] text-white text-sm font-medium hover:bg-[var(--accent-green-hover)] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {saving ? '저장 중...' : editingRound ? '수정 저장' : '라운드 저장'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
