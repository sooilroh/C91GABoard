/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarRange,
  LogOut,
  Menu,
  Plus,
  Scale,
  Settings,
  TableProperties,
  Trophy,
  X,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ClubProvider, useClub } from './context/ClubContext';
import { AuthGate } from './components/AuthGate';
import { OverviewView } from './components/OverviewView';
import { HandicapView } from './components/HandicapView';
import { YearlyStatsView } from './components/YearlyStatsView';
import { ScoreSheetView } from './components/ScoreSheetView';
import { ChampionsView } from './components/ChampionsView';
import { SettingsView } from './components/SettingsView';
import { RoundModal } from './components/RoundModal';
import {
  computeRecentWindow,
  computeYearlySummaries,
} from './lib/analytics';
import { DashboardTab, GolfRound } from './types/golf';

const NAV_ITEMS: {
  id: DashboardTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'overview', label: '대시보드 요약', icon: BarChart3 },
  { id: 'handicap', label: '최근 9게임 & 핸디', icon: Scale },
  { id: 'yearly', label: '연도별 통계 & 목표', icon: CalendarRange },
  { id: 'sheet', label: '라운딩 스코어 시트', icon: TableProperties },
  { id: 'champions', label: '챔피언 명예의 전당', icon: Trophy },
  { id: 'settings', label: '멤버 & 공유 설정', icon: Settings },
];

function DashboardShell() {
  const {
    user,
    authLoading,
    clubLoading,
    club,
    rounds,
    goalsByYear,
    needsClubSetup,
    signOut,
  } = useClub();

  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRound, setEditingRound] = useState<GolfRound | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const yearlySummaries = useMemo(
    () => computeYearlySummaries(rounds, goalsByYear),
    [rounds, goalsByYear]
  );

  const recentWindow = useMemo(
    () => computeRecentWindow(rounds, 9),
    [rounds]
  );

  if (authLoading || !user || needsClubSetup || (clubLoading && !club)) {
    return <AuthGate />;
  }

  const openNewRoundModal = () => {
    setEditingRound(null);
    setModalOpen(true);
  };

  const openEditRoundModal = (round: GolfRound) => {
    setEditingRound(round);
    setModalOpen(true);
  };

  const activeNavLabel =
    NAV_ITEMS.find((item) => item.id === activeTab)?.label || '';

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:shrink-0 bg-[var(--bg-sidebar)] text-white border-r border-[#1f3d2b]">
        <div className="px-6 py-6 border-b border-white/10">
          <div className="font-display text-2xl font-semibold tracking-tight text-white whitespace-nowrap">
            {club?.name || 'C91GA'}
          </div>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-white/12 text-white'
                    : 'text-white/70 hover:text-white hover:bg-white/6'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="px-5 py-4 border-t border-white/10 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-medium text-white truncate">
              {user.displayName || '멤버'}
            </div>
            <div className="text-[11px] text-white/55 truncate">
              {user.email}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            aria-label="로그아웃"
            title="로그아웃"
            className="p-2 rounded-lg text-white/65 hover:text-white hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-full bg-[var(--bg-sidebar)] text-white flex flex-col z-10">
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
              <span className="font-display text-xl font-semibold">
                {club?.name || 'C91GA'}
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="메뉴 닫기"
                className="p-1.5 rounded-lg text-white/75 hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-white/12 text-white'
                        : 'text-white/70 hover:text-white hover:bg-white/6'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-white/10 flex items-center justify-between">
              <span className="text-xs text-white/75 truncate">{user.email}</span>
              <button
                type="button"
                onClick={() => void signOut()}
                className="text-xs text-white/80 hover:text-white underline shrink-0"
              >
                로그아웃
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb on left, 1 primary CTA on right */}
        <header className="bg-[var(--bg-surface)] border-b border-[var(--border-hairline)] px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="메뉴 열기"
              className="lg:hidden p-2 rounded-lg border border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-medium text-[var(--text-muted)] whitespace-nowrap">
                {club?.name || 'C91GA'}
              </span>
              <span aria-hidden="true" className="text-[var(--text-muted)]">
                /
              </span>
              <h1 className="font-semibold text-[var(--text-primary)] truncate">
                {activeNavLabel}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={openNewRoundModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--accent-green)] text-white text-xs font-medium hover:bg-[var(--accent-green-hover)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            라운드 기록
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-[1360px] w-full mx-auto">
          {activeTab === 'overview' && (
            <OverviewView
              rounds={rounds}
              yearlySummaries={yearlySummaries}
              recentWindow={recentWindow}
              onOpenNewRound={openNewRoundModal}
              onEditRound={openEditRoundModal}
              onNavigateTab={setActiveTab}
            />
          )}

          {activeTab === 'handicap' && <HandicapView rounds={rounds} />}

          {activeTab === 'yearly' && (
            <YearlyStatsView
              yearlySummaries={yearlySummaries}
              goalsByYear={goalsByYear}
            />
          )}

          {activeTab === 'sheet' && (
            <ScoreSheetView
              rounds={rounds}
              recentWindow={recentWindow}
              onOpenNewRound={openNewRoundModal}
              onEditRound={openEditRoundModal}
            />
          )}

          {activeTab === 'champions' && (
            <ChampionsView
              rounds={rounds}
              yearlySummaries={yearlySummaries}
            />
          )}

          {activeTab === 'settings' && <SettingsView />}
        </main>
      </div>

      <RoundModal
        open={modalOpen}
        editingRound={editingRound}
        onClose={() => setModalOpen(false)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ClubProvider>
        <DashboardShell />
      </ClubProvider>
    </ErrorBoundary>
  );
}
