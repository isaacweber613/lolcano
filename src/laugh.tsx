import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

type LaughState = {
  date: string;
  streak: number;
  total: number;
};

type LaughContextValue = LaughState & {
  addReaction: () => void;
  breakStreak: () => void;
};

const STORAGE_KEY = 'lolcano-laugh-streak-v1';

function todayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function loadState(): LaughState {
  const fresh: LaughState = { date: todayKey(), streak: 0, total: 0 };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fresh;
    const parsed = JSON.parse(raw) as Partial<LaughState>;
    if (parsed.date !== fresh.date) return fresh;
    return {
      date: fresh.date,
      streak: Math.max(0, Number(parsed.streak) || 0),
      total: Math.max(0, Number(parsed.total) || 0),
    };
  } catch {
    return fresh;
  }
}

const LaughContext = createContext<LaughContextValue>({
  date: todayKey(),
  streak: 0,
  total: 0,
  addReaction: () => {},
  breakStreak: () => {},
});

export function LaughProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<LaughState>(() => loadState());

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // localStorage can be unavailable in private-ish modes; the streak still works in memory.
    }
  }, [state]);

  const addReaction = useCallback(() => {
    setState((prev) => {
      const today = todayKey();
      const base = prev.date === today ? prev : { date: today, streak: 0, total: 0 };
      return { date: today, streak: base.streak + 1, total: base.total + 1 };
    });
  }, []);

  const breakStreak = useCallback(() => {
    setState((prev) => (prev.streak === 0 ? prev : { ...prev, streak: 0 }));
  }, []);

  const value = useMemo(() => ({ ...state, addReaction, breakStreak }), [state, addReaction, breakStreak]);

  return <LaughContext.Provider value={value}>{children}</LaughContext.Provider>;
}

export function useLaugh(): LaughContextValue {
  return useContext(LaughContext);
}
