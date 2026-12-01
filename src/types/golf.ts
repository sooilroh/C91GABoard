export type PlayerKey = 'kdw' | 'ksi' | 'kys' | 'jch' | 'csh' | 'cjh' | 'nsi' | 'kis';

export interface PlayerDefinition {
  key: PlayerKey;
  name: string;
}

export const CLUB_PLAYERS: PlayerDefinition[] = [
  { key: 'kdw', name: '김대욱' },
  { key: 'ksi', name: '김성일' },
  { key: 'kys', name: '김윤삼' },
  { key: 'jch', name: '전창흥' },
  { key: 'csh', name: '최상호' },
  { key: 'cjh', name: '최정훈' },
  { key: 'nsi', name: '노수일' },
  { key: 'kis', name: '김인수' },
];

export type ScoreMap = Record<PlayerKey, number | null>;
export type PointMap = Record<PlayerKey, number | null>;

export interface GolfRound {
  id: string;
  date: string; // YYYY-MM-DD
  seasonYear: number;
  courseName: string;
  scores: ScoreMap;
  courseAvg: number | null;
  points: PointMap;
  note: string;
  createdBy: string;
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface YearGoal {
  year: number;
  targets: ScoreMap;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface ClubInfo {
  id: string;
  name: string;
  ownerUid: string;
  inviteCode: string;
  playerNames: string[];
  seeded: boolean;
}

export interface ClubMember {
  uid: string;
  displayName: string;
  role: 'admin' | 'editor';
  joinedAt?: unknown;
}

export interface PlayerYearlyMetric {
  key: PlayerKey;
  name: string;
  gamesPlayed: number;
  avg: number | null;
  stdDev: number | null;
  improvement: number | null; // 올해 평균 - 전년도 평균
  target: number | null;
  vsTarget: number | null; // 올해 평균 - 목표
  pointsSum: number;
  wins: number; // 해당 연도 라운딩 1등 횟수
}

export interface YearlySummary {
  year: number;
  roundCount: number;
  clubCourseAvg: number | null;
  players: Record<PlayerKey, PlayerYearlyMetric>;
  bestAvgKeys: PlayerKey[];
  bestStdDevKeys: PlayerKey[];
  bestImprovementKeys: PlayerKey[];
  bestVsTargetKeys: PlayerKey[];
  mostWinsChampionKeys: PlayerKey[];
  mostWinsCount: number;
  lowestAvgChampionKeys: PlayerKey[];
  lowestAvgValue: number | null;
}

export interface RecentWindowSummary {
  windowSize: number;
  players: Record<
    PlayerKey,
    {
      avg: number | null;
      stdDev: number | null;
      gamesCount: number;
    }
  >;
  overallAvg: number | null;
}

export type DashboardTab =
  | 'overview'
  | 'handicap'
  | 'yearly'
  | 'sheet'
  | 'champions'
  | 'settings';
