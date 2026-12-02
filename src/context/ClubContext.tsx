import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  CLUB_PLAYERS,
  ClubInfo,
  ClubMember,
  GolfRound,
  PlayerKey,
  PointMap,
  ScoreMap,
  YearGoal,
} from '../types/golf';
import { C91GA_SEED_GOALS, C91GA_SEED_ROUNDS } from '../data/c91gaSeed';
import {
  arePointMapsEqual,
  computeAutoRoundPoints,
  sortRoundsChronological,
} from '../lib/analytics';

export interface RoundFormPayload {
  date: string;
  seasonYear: number;
  courseName: string;
  scores: ScoreMap;
  courseAvg: number | null;
  points: PointMap;
  note: string;
}

interface ClubContextValue {
  user: User | null;
  authLoading: boolean;
  clubLoading: boolean;
  club: ClubInfo | null;
  members: ClubMember[];
  rounds: GolfRound[];
  goalsByYear: Record<number, YearGoal>;
  needsClubSetup: boolean;
  actionError: string | null;
  clearActionError: () => void;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  joinClubByInvite: (clubId: string, inviteCode: string) => Promise<void>;
  createOwnClub: (clubName: string, seedWithC91GA: boolean) => Promise<void>;
  addRound: (payload: RoundFormPayload) => Promise<void>;
  updateRound: (roundId: string, payload: RoundFormPayload) => Promise<void>;
  deleteRound: (roundId: string) => Promise<void>;
  recalculatePoints: (yearFilter: number | 'all') => Promise<number>;
  saveYearGoal: (year: number, targets: ScoreMap) => Promise<void>;
  updateClubSettings: (updates: {
    name: string;
    inviteCode: string;
  }) => Promise<void>;
}

const ClubContext = createContext<ClubContextValue | undefined>(undefined);

const DEFAULT_CLUB_ID = 'c91ga';
const DEFAULT_INVITE_CODE = 'C91GA-2026';
const ADMIN_EMAIL = 'sooil.roh@gmail.com';

function sanitizeScores(scores: ScoreMap): ScoreMap {
  const result = {} as ScoreMap;
  for (const p of CLUB_PLAYERS) {
    const val = scores[p.key];
    result[p.key] =
      typeof val === 'number' && !Number.isNaN(val)
        ? Math.min(200, Math.max(40, Math.round(val * 10) / 10))
        : null;
  }
  return result;
}

function sanitizePoints(points: PointMap): PointMap {
  const result = {} as PointMap;
  for (const p of CLUB_PLAYERS) {
    const val = points[p.key];
    result[p.key] =
      typeof val === 'number' && !Number.isNaN(val)
        ? Math.min(500, Math.max(-500, val))
        : null;
  }
  return result;
}

async function seedClubWithC91GAData(clubId: string, uid: string): Promise<void> {
  const batch = writeBatch(db);

  for (const r of C91GA_SEED_ROUNDS) {
    const roundRef = doc(db, 'clubs', clubId, 'rounds', r.id);
    batch.set(roundRef, {
      date: r.date,
      seasonYear: r.seasonYear,
      courseName: r.courseName,
      scores: r.scores,
      courseAvg: r.courseAvg,
      points: r.points,
      note: r.note,
      createdBy: uid,
      updatedBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const g of C91GA_SEED_GOALS) {
    const goalRef = doc(db, 'clubs', clubId, 'goals', String(g.year));
    batch.set(goalRef, {
      year: g.year,
      targets: g.targets,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  }

  const clubRef = doc(db, 'clubs', clubId);
  batch.update(clubRef, {
    seeded: true,
    updatedAt: serverTimestamp(),
  });

  await batch.commit();
}

export function ClubProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [clubLoading, setClubLoading] = useState(false);
  const [activeClubId, setActiveClubId] = useState<string | null>(null);
  const [needsClubSetup, setNeedsClubSetup] = useState(false);

  const [club, setClub] = useState<ClubInfo | null>(null);
  const [members, setMembers] = useState<ClubMember[]>([]);
  const [rounds, setRounds] = useState<GolfRound[]>([]);
  const [goalsByYear, setGoalsByYear] = useState<Record<number, YearGoal>>({});
  const [actionError, setActionError] = useState<string | null>(null);

  const clearActionError = useCallback(() => setActionError(null), []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthLoading(false);
      if (!firebaseUser) {
        setActiveClubId(null);
        setClub(null);
        setMembers([]);
        setRounds([]);
        setGoalsByYear({});
        setNeedsClubSetup(false);
      }
    });
    return () => unsubscribe();
  }, []);

  // Resolve activeClubId for signed-in user
  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    async function resolveUserClub(currentUser: User) {
      setClubLoading(true);
      setActionError(null);
      try {
        const userRef = doc(db, 'users', currentUser.uid);
        let userSnap;
        try {
          userSnap = await getDoc(userRef);
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `users/${currentUser.uid}`);
        }

        if (userSnap.exists()) {
          const data = userSnap.data();
          if (typeof data.activeClubId === 'string' && data.activeClubId.length > 0) {
            if (!cancelled) {
              setActiveClubId(data.activeClubId);
              setNeedsClubSetup(false);
            }
            return;
          }
        }

        // First-time user: if bootstrapped admin, auto-provision or join C91GA
        if (currentUser.email === ADMIN_EMAIL && currentUser.emailVerified) {
          const c91gaRef = doc(db, 'clubs', DEFAULT_CLUB_ID);
          let c91gaSnap;
          try {
            c91gaSnap = await getDoc(c91gaRef);
          } catch (err) {
            handleFirestoreError(err, OperationType.GET, `clubs/${DEFAULT_CLUB_ID}`);
          }

          if (!c91gaSnap.exists()) {
            const displayName = (currentUser.displayName || '클럽 관리자').slice(0, 80);
            try {
              await setDoc(c91gaRef, {
                name: 'C91GA',
                ownerUid: currentUser.uid,
                inviteCode: DEFAULT_INVITE_CODE,
                playerNames: CLUB_PLAYERS.map((p) => p.name),
                seeded: false,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              await setDoc(doc(db, 'clubs', DEFAULT_CLUB_ID, 'members', currentUser.uid), {
                uid: currentUser.uid,
                displayName,
                role: 'admin',
                joinedAt: serverTimestamp(),
              });
              await seedClubWithC91GAData(DEFAULT_CLUB_ID, currentUser.uid);
            } catch (err) {
              handleFirestoreError(err, OperationType.CREATE, `clubs/${DEFAULT_CLUB_ID}`);
            }
          } else {
            const memberRef = doc(db, 'clubs', DEFAULT_CLUB_ID, 'members', currentUser.uid);
            const memberSnap = await getDoc(memberRef);
            if (!memberSnap.exists()) {
              await setDoc(memberRef, {
                uid: currentUser.uid,
                displayName: (currentUser.displayName || '클럽 관리자').slice(0, 80),
                role: 'admin',
                joinedAt: serverTimestamp(),
              });
            }
            if (!c91gaSnap.data()?.seeded) {
              await seedClubWithC91GAData(DEFAULT_CLUB_ID, currentUser.uid);
            }
          }

          try {
            await setDoc(userRef, {
              uid: currentUser.uid,
              email: currentUser.email || '',
              displayName: (currentUser.displayName || '멤버').slice(0, 80),
              activeClubId: DEFAULT_CLUB_ID,
              updatedAt: serverTimestamp(),
            });
          } catch (err) {
            handleFirestoreError(err, OperationType.WRITE, `users/${currentUser.uid}`);
          }

          if (!cancelled) {
            setActiveClubId(DEFAULT_CLUB_ID);
            setNeedsClubSetup(false);
          }
        } else {
          if (!cancelled) {
            setNeedsClubSetup(true);
            setClubLoading(false);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setActionError(err instanceof Error ? err.message : '클럽 정보를 불러오지 못했습니다.');
          setClubLoading(false);
        }
      }
    }

    void resolveUserClub(user);
    return () => {
      cancelled = true;
    };
  }, [user]);

  // Real-time listeners for activeClubId
  useEffect(() => {
    if (!user || !activeClubId) return;

    setClubLoading(true);
    const clubPath = `clubs/${activeClubId}`;
    const roundsPath = `clubs/${activeClubId}/rounds`;
    const goalsPath = `clubs/${activeClubId}/goals`;
    const membersPath = `clubs/${activeClubId}/members`;

    const unsubClub = onSnapshot(
      doc(db, 'clubs', activeClubId),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          const canonicalNames = CLUB_PLAYERS.map((p) => p.name);
          const storedNames = Array.isArray(d.playerNames)
            ? (d.playerNames as string[])
            : canonicalNames;
          if (
            storedNames.includes('전창흥') &&
            (d.ownerUid === user.uid ||
              (user.email === ADMIN_EMAIL && user.emailVerified))
          ) {
            void updateDoc(doc(db, 'clubs', activeClubId), {
              playerNames: canonicalNames,
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }
          setClub({
            id: snap.id,
            name: d.name || 'C91GA',
            ownerUid: d.ownerUid,
            inviteCode: d.inviteCode,
            playerNames: canonicalNames,
            seeded: Boolean(d.seeded),
          });
        } else {
          setNeedsClubSetup(true);
        }
        setClubLoading(false);
      },
      (err) => {
        setClubLoading(false);
        handleFirestoreError(err, OperationType.GET, clubPath);
      }
    );

    const roundsQuery = query(
      collection(db, 'clubs', activeClubId, 'rounds'),
      orderBy('date', 'desc')
    );
    const unsubRounds = onSnapshot(
      roundsQuery,
      (snap) => {
        const list: GolfRound[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            date: d.date,
            seasonYear: Number(d.seasonYear),
            courseName: d.courseName,
            scores: d.scores,
            courseAvg: d.courseAvg ?? null,
            points: d.points || ({} as PointMap),
            note: d.note || '',
            createdBy: d.createdBy,
            updatedBy: d.updatedBy,
            createdAt: d.createdAt,
            updatedAt: d.updatedAt,
          };
        });
        setRounds(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, roundsPath)
    );

    const unsubGoals = onSnapshot(
      collection(db, 'clubs', activeClubId, 'goals'),
      (snap) => {
        const map: Record<number, YearGoal> = {};
        for (const docSnap of snap.docs) {
          const d = docSnap.data();
          const yearNum = Number(d.year || docSnap.id);
          map[yearNum] = {
            year: yearNum,
            targets: d.targets,
            updatedBy: d.updatedBy,
            updatedAt: d.updatedAt,
          };
        }
        setGoalsByYear(map);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, goalsPath)
    );

    const unsubMembers = onSnapshot(
      collection(db, 'clubs', activeClubId, 'members'),
      (snap) => {
        const list: ClubMember[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            uid: docSnap.id,
            displayName: d.displayName || '멤버',
            role: d.role === 'admin' ? 'admin' : 'editor',
            joinedAt: d.joinedAt,
          };
        });
        setMembers(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, membersPath)
    );

    return () => {
      unsubClub();
      unsubRounds();
      unsubGoals();
      unsubMembers();
    };
  }, [user, activeClubId]);

  const signInWithGoogle = useCallback(async () => {
    setActionError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Google 로그인 중 오류가 발생했습니다.'
      );
    }
  }, []);

  const signOut = useCallback(async () => {
    setActionError(null);
    await firebaseSignOut(auth);
  }, []);

  const joinClubByInvite = useCallback(
    async (clubIdInput: string, inviteCodeInput: string) => {
      if (!user) return;
      const cleanClubId = clubIdInput.trim().toLowerCase();
      const cleanCode = inviteCodeInput.trim().toUpperCase();

      if (!/^[a-zA-Z0-9_-]+$/.test(cleanClubId)) {
        throw new Error('클럽 ID는 영문, 숫자, 하이픈(-), 밑줄(_)만 사용할 수 있습니다.');
      }
      if (!/^[A-Z0-9-]+$/.test(cleanCode)) {
        throw new Error('올바른 초대 코드 형식을 입력해 주세요.');
      }

      const memberPath = `clubs/${cleanClubId}/members/${user.uid}`;
      try {
        await setDoc(doc(db, 'clubs', cleanClubId, 'members', user.uid), {
          uid: user.uid,
          displayName: (user.displayName || user.email?.split('@')[0] || '멤버').slice(0, 80),
          role: 'editor',
          inviteCodeUsed: cleanCode,
          joinedAt: serverTimestamp(),
        });

        await setDoc(doc(db, 'users', user.uid), {
          uid: user.uid,
          email: user.email || '',
          displayName: (user.displayName || '멤버').slice(0, 80),
          activeClubId: cleanClubId,
          updatedAt: serverTimestamp(),
        });

        setActiveClubId(cleanClubId);
        setNeedsClubSetup(false);
      } catch (err) {
        setActionError('클럽 ID 또는 초대 코드가 일치하지 않거나 권한이 없습니다.');
        handleFirestoreError(err, OperationType.CREATE, memberPath);
      }
    },
    [user]
  );

  const createOwnClub = useCallback(
    async (clubNameInput: string, seedWithC91GA: boolean) => {
      if (!user) return;
      const cleanName = clubNameInput.trim().slice(0, 60);
      if (!cleanName) {
        throw new Error('클럽 이름을 입력해 주세요.');
      }
      const newClubId = `club-${user.uid.slice(0, 8).toLowerCase()}-${Date.now().toString(36)}`;
      const inviteCode = `C91-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

      try {
        await setDoc(doc(db, 'clubs', newClubId), {
          name: cleanName,
          ownerUid: user.uid,
          inviteCode,
          playerNames: CLUB_PLAYERS.map((p) => p.name),
          seeded: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        await setDoc(doc(db, 'clubs', newClubId, 'members', user.uid), {
          uid: user.uid,
          displayName: (user.displayName || '클럽 관리자').slice(0, 80),
          role: 'admin',
          joinedAt: serverTimestamp(),
        });

        if (seedWithC91GA) {
          await seedClubWithC91GAData(newClubId, user.uid);
        }

        await setDoc(doc(db, 'users', user.uid), {
          uid: user.uid,
          email: user.email || '',
          displayName: (user.displayName || '멤버').slice(0, 80),
          activeClubId: newClubId,
          updatedAt: serverTimestamp(),
        });

        setActiveClubId(newClubId);
        setNeedsClubSetup(false);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `clubs/${newClubId}`);
      }
    },
    [user]
  );

  const cascadeAutoPoints = useCallback(
    async (
      prevRounds: GolfRound[],
      nextRounds: GolfRound[],
      excludeId?: string
    ) => {
      if (!user || !activeClubId) return;
      const prevSorted = sortRoundsChronological(prevRounds);
      const wasAuto = new Map<string, boolean>();
      for (let i = 0; i < prevSorted.length; i++) {
        const r = prevSorted[i];
        const auto = computeAutoRoundPoints(
          r.scores,
          prevSorted.slice(0, i)
        ).points;
        wasAuto.set(r.id, arePointMapsEqual(r.points, auto));
      }

      const nextSorted = sortRoundsChronological(nextRounds);
      const updates: { id: string; points: PointMap }[] = [];

      for (let i = 0; i < nextSorted.length; i++) {
        const r = nextSorted[i];
        if (r.id === excludeId) continue;
        if (!wasAuto.get(r.id)) continue;
        const recomputed = computeAutoRoundPoints(
          r.scores,
          nextSorted.slice(0, i)
        ).points;
        if (!arePointMapsEqual(r.points, recomputed)) {
          r.points = recomputed;
          updates.push({ id: r.id, points: recomputed });
        }
      }

      for (let start = 0; start < updates.length; start += 400) {
        const batch = writeBatch(db);
        const chunk = updates.slice(start, start + 400);
        for (const item of chunk) {
          batch.update(doc(db, 'clubs', activeClubId, 'rounds', item.id), {
            points: sanitizePoints(item.points),
            updatedBy: user.uid,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
    },
    [user, activeClubId]
  );

  const addRound = useCallback(
    async (payload: RoundFormPayload) => {
      if (!user || !activeClubId) return;
      const roundId = `r_${payload.date.replace(/-/g, '')}_${Date.now().toString(36)}`;
      const path = `clubs/${activeClubId}/rounds/${roundId}`;

      const sanitizedScores = sanitizeScores(payload.scores);
      const sanitizedCourseAvg =
        typeof payload.courseAvg === 'number' && !Number.isNaN(payload.courseAvg)
          ? Math.round(payload.courseAvg * 10) / 10
          : null;
      const sanitizedPoints = sanitizePoints(payload.points);
      const cleanCourseName = payload.courseName.trim().slice(0, 80);
      const cleanNote = payload.note.trim().slice(0, 300);

      try {
        await setDoc(doc(db, 'clubs', activeClubId, 'rounds', roundId), {
          date: payload.date,
          seasonYear: Math.trunc(payload.seasonYear),
          courseName: cleanCourseName,
          scores: sanitizedScores,
          courseAvg: sanitizedCourseAvg,
          points: sanitizedPoints,
          note: cleanNote,
          createdBy: user.uid,
          updatedBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const newRoundObj: GolfRound = {
          id: roundId,
          date: payload.date,
          seasonYear: Math.trunc(payload.seasonYear),
          courseName: cleanCourseName,
          scores: sanitizedScores,
          courseAvg: sanitizedCourseAvg,
          points: sanitizedPoints,
          note: cleanNote,
          createdBy: user.uid,
          updatedBy: user.uid,
        };
        await cascadeAutoPoints(rounds, [...rounds, newRoundObj], roundId);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user, activeClubId, rounds, cascadeAutoPoints]
  );

  const updateRound = useCallback(
    async (roundId: string, payload: RoundFormPayload) => {
      if (!user || !activeClubId) return;
      const path = `clubs/${activeClubId}/rounds/${roundId}`;

      const sanitizedScores = sanitizeScores(payload.scores);
      const sanitizedCourseAvg =
        typeof payload.courseAvg === 'number' && !Number.isNaN(payload.courseAvg)
          ? Math.round(payload.courseAvg * 10) / 10
          : null;
      const sanitizedPoints = sanitizePoints(payload.points);
      const cleanCourseName = payload.courseName.trim().slice(0, 80);
      const cleanNote = payload.note.trim().slice(0, 300);

      try {
        await updateDoc(doc(db, 'clubs', activeClubId, 'rounds', roundId), {
          date: payload.date,
          seasonYear: Math.trunc(payload.seasonYear),
          courseName: cleanCourseName,
          scores: sanitizedScores,
          courseAvg: sanitizedCourseAvg,
          points: sanitizedPoints,
          note: cleanNote,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });

        const nextRounds = rounds.map((r) =>
          r.id === roundId
            ? {
                ...r,
                date: payload.date,
                seasonYear: Math.trunc(payload.seasonYear),
                courseName: cleanCourseName,
                scores: sanitizedScores,
                courseAvg: sanitizedCourseAvg,
                points: sanitizedPoints,
                note: cleanNote,
                updatedBy: user.uid,
              }
            : r
        );
        await cascadeAutoPoints(rounds, nextRounds, roundId);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user, activeClubId, rounds, cascadeAutoPoints]
  );

  const deleteRound = useCallback(
    async (roundId: string) => {
      if (!user || !activeClubId) return;
      const path = `clubs/${activeClubId}/rounds/${roundId}`;

      try {
        await deleteDoc(doc(db, 'clubs', activeClubId, 'rounds', roundId));
        const nextRounds = rounds.filter((r) => r.id !== roundId);
        await cascadeAutoPoints(rounds, nextRounds);
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user, activeClubId, rounds, cascadeAutoPoints]
  );

  const recalculatePoints = useCallback(
    async (yearFilter: number | 'all'): Promise<number> => {
      if (!user || !activeClubId) return 0;
      const sorted = sortRoundsChronological(rounds);
      const updates: { id: string; points: PointMap }[] = [];

      for (let i = 0; i < sorted.length; i++) {
        const r = sorted[i];
        if (yearFilter !== 'all' && r.seasonYear !== yearFilter) continue;
        const autoPoints = computeAutoRoundPoints(
          r.scores,
          sorted.slice(0, i)
        ).points;
        if (!arePointMapsEqual(r.points, autoPoints)) {
          updates.push({ id: r.id, points: autoPoints });
        }
      }

      try {
        for (let start = 0; start < updates.length; start += 400) {
          const batch = writeBatch(db);
          const chunk = updates.slice(start, start + 400);
          for (const item of chunk) {
            batch.update(doc(db, 'clubs', activeClubId, 'rounds', item.id), {
              points: sanitizePoints(item.points),
              updatedBy: user.uid,
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        }
        return updates.length;
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.UPDATE,
          `clubs/${activeClubId}/rounds`
        );
      }
    },
    [user, activeClubId, rounds]
  );

  const saveYearGoal = useCallback(
    async (year: number, targets: ScoreMap) => {
      if (!user || !activeClubId) return;
      const yearStr = String(year);
      const path = `clubs/${activeClubId}/goals/${yearStr}`;
      const existing = goalsByYear[year];
      const sanitized = sanitizeScores(targets);

      try {
        if (existing) {
          await updateDoc(doc(db, 'clubs', activeClubId, 'goals', yearStr), {
            targets: sanitized,
            updatedBy: user.uid,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'clubs', activeClubId, 'goals', yearStr), {
            year: Math.trunc(year),
            targets: sanitized,
            updatedBy: user.uid,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(
          err,
          existing ? OperationType.UPDATE : OperationType.CREATE,
          path
        );
      }
    },
    [user, activeClubId, goalsByYear]
  );

  const updateClubSettings = useCallback(
    async (updates: { name: string; inviteCode: string }) => {
      if (!user || !activeClubId || !club) return;
      const cleanName = updates.name.trim().slice(0, 60);
      const cleanCode = updates.inviteCode.trim().toUpperCase().slice(0, 24);
      if (!cleanName || !/^[A-Z0-9-]+$/.test(cleanCode) || cleanCode.length < 4) {
        throw new Error('유효한 클럽 이름과 초대 코드(영문 대문자/숫자/-, 4자 이상)를 입력하세요.');
      }

      const path = `clubs/${activeClubId}`;
      try {
        await updateDoc(doc(db, 'clubs', activeClubId), {
          name: cleanName,
          inviteCode: cleanCode,
          playerNames: club.playerNames,
          seeded: club.seeded,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user, activeClubId, club]
  );

  const value = useMemo<ClubContextValue>(
    () => ({
      user,
      authLoading,
      clubLoading,
      club,
      members,
      rounds,
      goalsByYear,
      needsClubSetup,
      actionError,
      clearActionError,
      signInWithGoogle,
      signOut,
      joinClubByInvite,
      createOwnClub,
      addRound,
      updateRound,
      deleteRound,
      recalculatePoints,
      saveYearGoal,
      updateClubSettings,
    }),
    [
      user,
      authLoading,
      clubLoading,
      club,
      members,
      rounds,
      goalsByYear,
      needsClubSetup,
      actionError,
      clearActionError,
      signInWithGoogle,
      signOut,
      joinClubByInvite,
      createOwnClub,
      addRound,
      updateRound,
      deleteRound,
      recalculatePoints,
      saveYearGoal,
      updateClubSettings,
    ]
  );

  return <ClubContext.Provider value={value}>{children}</ClubContext.Provider>;
}

export function useClub(): ClubContextValue {
  const ctx = useContext(ClubContext);
  if (!ctx) throw new Error('useClub must be used inside ClubProvider');
  return ctx;
}
