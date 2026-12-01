import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, Save } from 'lucide-react';
import { useClub } from '../context/ClubContext';
import { CLUB_PLAYERS } from '../types/golf';

export function SettingsView() {
  const {
    user,
    club,
    members,
    rounds,
    goalsByYear,
    updateClubSettings,
  } = useClub();

  const [clubName, setClubName] = useState(club?.name || 'C91GA');
  const [inviteCode, setInviteCode] = useState(club?.inviteCode || 'C91GA-2026');
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (club) {
      setClubName(club.name);
      setInviteCode(club.inviteCode);
    }
  }, [club]);

  if (!club) return null;

  const isClubOwner = user?.uid === club.ownerUid || user?.email === 'sooil.roh@gmail.com';

  const handleCopyInvite = async () => {
    const shareText = `클럽 ID: ${club.id} / 초대 코드: ${club.inviteCode}`;
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setStatusMsg(shareText);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    setSaving(true);
    try {
      await updateClubSettings({ name: clubName, inviteCode });
      setStatusMsg('클럽 설정이 저장되었습니다.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : '설정을 저장하지 못했습니다.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadJsonBackup = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      club: { id: club.id, name: club.name },
      players: CLUB_PLAYERS,
      rounds,
      goalsByYear,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${club.id}_backup.json`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Share & Invite Card */}
      <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
          <div>
            <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
              친구 초대 및 데이터 공유
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              함께 라운딩하는 친구들이 Google 계정으로 로그인한 뒤 아래 클럽 ID와 초대 코드를 입력하면 동일한 시트를 실시간으로 공유합니다.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyInvite()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--accent-green)] text-white text-xs font-medium hover:bg-[var(--accent-green-hover)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5" />
                복사됨
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                초대 정보 복사
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)]">
          <div>
            <div className="text-xs text-[var(--text-muted)] mb-1">클럽 ID</div>
            <div className="font-num text-sm font-semibold text-[var(--text-primary)]">
              {club.id}
            </div>
          </div>
          <div>
            <div className="text-xs text-[var(--text-muted)] mb-1">초대 코드</div>
            <div className="font-num text-sm font-semibold text-[var(--accent-green)]">
              {club.inviteCode}
            </div>
          </div>
        </div>
      </section>

      {/* Club Management */}
      {isClubOwner && (
        <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-xl p-6">
          <h3 className="font-display text-lg font-semibold text-[var(--text-primary)] mb-4">
            클럽 기본 설정
          </h3>

          {statusMsg && (
            <div className="mb-4 p-3 rounded-lg bg-[var(--accent-green-soft)] text-xs text-[var(--accent-green)]">
              {statusMsg}
            </div>
          )}
          {errorMsg && (
            <div className="mb-4 p-3 rounded-lg bg-[var(--accent-red-soft)] text-xs text-[var(--accent-red)]">
              {errorMsg}
            </div>
          )}

          <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  클럽 이름
                </label>
                <input
                  type="text"
                  value={clubName}
                  onChange={(e) => setClubName(e.target.value)}
                  maxLength={60}
                  required
                  className="w-full px-3.5 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-green)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  초대 코드 (영문 대문자/숫자/-)
                </label>
                <input
                  type="text"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  maxLength={24}
                  required
                  className="w-full px-3.5 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm font-num text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-green)]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--accent-green)] text-white text-xs font-medium hover:bg-[var(--accent-green-hover)] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? '저장 중...' : '변경사항 저장'}
            </button>
          </form>
        </section>
      )}

      {/* Joined Accounts & Backup */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-xl p-6">
          <h3 className="font-display text-lg font-semibold text-[var(--text-primary)] mb-3">
            접속 중인 클럽 계정 ({members.length})
          </h3>
          <div className="divide-y divide-[var(--border-hairline)]">
            {members.map((m) => (
              <div
                key={m.uid}
                className="py-2.5 flex items-center justify-between text-sm"
              >
                <span className="font-medium text-[var(--text-primary)]">
                  {m.displayName}
                </span>
                <span className="text-xs text-[var(--text-muted)]">
                  {m.role === 'admin' ? '관리자' : '멤버 편집자'}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-xl p-6 flex flex-col justify-between">
          <div>
            <h3 className="font-display text-lg font-semibold text-[var(--text-primary)] mb-2">
              전체 기록 JSON 백업
            </h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed mb-4">
              현재까지 누적된 {rounds.length}개 라운딩 스코어, +/- 포인트, 특이사항 및 연도별 목표 데이터를 JSON 파일로 내려받을 수 있습니다.
            </p>
          </div>
          <div>
            <button
              type="button"
              onClick={handleDownloadJsonBackup}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              전체 백업 다운로드 (.json)
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
