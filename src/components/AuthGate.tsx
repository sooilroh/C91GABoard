import React, { useState } from 'react';
import { LogIn, Users, PlusCircle, LogOut } from 'lucide-react';
import { useClub } from '../context/ClubContext';

export function AuthGate() {
  const {
    user,
    authLoading,
    clubLoading,
    needsClubSetup,
    actionError,
    signInWithGoogle,
    signOut,
    joinClubByInvite,
    createOwnClub,
  } = useClub();

  const [mode, setMode] = useState<'join' | 'create'>('join');
  const [clubIdInput, setClubIdInput] = useState('c91ga');
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [newClubName, setNewClubName] = useState('C91GA');
  const [seedInitial, setSeedInitial] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  if (authLoading || clubLoading) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-xl p-8">
          <div className="h-6 w-32 bg-[var(--bg-surface-muted)] rounded mb-4" />
          <div className="h-4 w-64 bg-[var(--bg-surface-muted)] rounded mb-6" />
          <div className="h-11 w-full bg-[var(--bg-surface-muted)] rounded-lg" />
        </div>
      </div>
    );
  }

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      await joinClubByInvite(clubIdInput, inviteCodeInput);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : '클럽 합류에 실패했습니다.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      await createOwnClub(newClubName, seedInitial);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : '새 클럽 생성에 실패했습니다.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] flex items-center justify-center p-6">
        <div className="w-full max-w-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-xl p-10">
          <div className="mb-8">
            <p className="text-xs font-medium text-[var(--accent-green)] tracking-wide mb-2">
              CLUBHOUSE SCOREBOARD & ANALYTICS
            </p>
            <h1 className="font-display text-3xl font-semibold text-[var(--text-primary)] tracking-tight mb-3">
              C91GA 골프 클럽 대시보드
            </h1>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              매년 친구들과 함께한 라운딩 스코어, 연도별 일취월장·평균·편차·목표,
              그리고 연간 챔피언 기록을 클라우드에 저장하고 함께 확인하세요.
            </p>
          </div>

          <div className="border-t border-[var(--border-hairline)] pt-6 mb-6 space-y-2.5 text-sm text-[var(--text-secondary)]">
            <div className="flex items-center justify-between py-1">
              <span>기록 멤버</span>
              <span className="font-medium text-[var(--text-primary)]">
                김대욱 외 7인 (총 8명)
              </span>
            </div>
            <div className="flex items-center justify-between py-1">
              <span>기본 탑재 시즌</span>
              <span className="font-num text-[var(--text-primary)]">
                2021 — 2026 (56 라운드)
              </span>
            </div>
            <div className="flex items-center justify-between py-1">
              <span>제공 지표</span>
              <span className="font-medium text-[var(--text-primary)]">
                일취월장 · 평균 · 편차 · 목표대비 · 챔피언
              </span>
            </div>
          </div>

          {actionError && (
            <div className="mb-4 p-3 rounded-lg bg-[var(--accent-red-soft)] border border-red-200 text-xs text-[var(--accent-red)]">
              {actionError}
            </div>
          )}

          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3 rounded-lg bg-[var(--accent-green)] text-white text-sm font-medium hover:bg-[var(--accent-green-hover)] transition-colors cursor-pointer"
          >
            <LogIn className="w-4 h-4 shrink-0" />
            Google 계정으로 클럽하우스 입장
          </button>
        </div>
      </div>
    );
  }

  if (needsClubSetup) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] flex items-center justify-center p-6">
        <div className="w-full max-w-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-xl p-8">
          <div className="flex items-start justify-between gap-4 mb-6">
            <div>
              <h1 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                클럽 워크스페이스 연결
              </h1>
              <p className="text-sm text-[var(--text-secondary)] mt-1">
                {user.email} 계정으로 로그인되었습니다.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              로그아웃
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 bg-[var(--bg-surface-muted)] rounded-lg mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('join');
                setFormError(null);
              }}
              className={`py-2 px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'join'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              초대 코드로 합류
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('create');
                setFormError(null);
              }}
              className={`py-2 px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'create'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              새 클럽 만들기
            </button>
          </div>

          {(formError || actionError) && (
            <div className="mb-4 p-3 rounded-lg bg-[var(--accent-red-soft)] border border-red-200 text-xs text-[var(--accent-red)]">
              {formError || actionError}
            </div>
          )}

          {mode === 'join' ? (
            <form onSubmit={(e) => void handleJoin(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  클럽 ID
                </label>
                <input
                  type="text"
                  value={clubIdInput}
                  onChange={(e) => setClubIdInput(e.target.value)}
                  placeholder="c91ga"
                  required
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-green)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  초대 코드
                </label>
                <input
                  type="text"
                  value={inviteCodeInput}
                  onChange={(e) => setInviteCodeInput(e.target.value.toUpperCase())}
                  placeholder="예: C91GA-2026"
                  required
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm font-num text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-green)]"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[var(--accent-green)] text-white text-sm font-medium hover:bg-[var(--accent-green-hover)] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <Users className="w-4 h-4" />
                {submitting ? '확인 중...' : '클럽 합류하기'}
              </button>
            </form>
          ) : (
            <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  새 클럽 이름
                </label>
                <input
                  type="text"
                  value={newClubName}
                  onChange={(e) => setNewClubName(e.target.value)}
                  placeholder="C91GA"
                  required
                  maxLength={60}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-green)]"
                />
              </div>
              <label className="flex items-start gap-2.5 p-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={seedInitial}
                  onChange={(e) => setSeedInitial(e.target.checked)}
                  className="mt-0.5 accent-[var(--accent-green)]"
                />
                <span className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  기존 C91GA 2021~2026년 56개 라운딩 기록과 목표 데이터를 함께
                  불러오기
                </span>
              </label>
              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[var(--accent-green)] text-white text-sm font-medium hover:bg-[var(--accent-green-hover)] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <PlusCircle className="w-4 h-4" />
                {submitting ? '생성 중...' : '새 클럽 시작하기'}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  return null;
}
