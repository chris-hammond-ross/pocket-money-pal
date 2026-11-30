import type { SurpriseRun } from '@pmp/shared';
import { useQuery } from '@tanstack/react-query';
import { createContext, useContext } from 'react';
import { api, ApiError } from '../../lib/api';
import { canQueue } from '../../lib/offline';

export interface Banner {
  icon: string;
  title: string;
  body?: string;
  tone?: 'error';
  onClick?: () => void;
}

/** What the phone's tabs share: the in-app banner, the editor, and the tray. */
export interface ParentUi {
  notify: (banner: Banner) => void;
  openQuest: (choreId: number) => void;
  /** Opens the new-quest picker, with a one-off tile for `oneOffOn` (today or later). */
  newQuest: (options: { oneOffOn: string | null; childId?: number }) => void;
  openTray: () => void;
  /** The surprise panel (spec 006): a new one, or a scheduled one to change. */
  newSurprise: (scheduled?: SurpriseRun) => void;
  /** A SURPRISES TODAY row's sheet. */
  openSurprise: (runId: number) => void;
  /** The row of a surprise just sent flashes. */
  flashSurprise: (runId: number) => void;
}

export const ParentUiContext = createContext<ParentUi | null>(null);

export function useParentUi(): ParentUi {
  const ui = useContext(ParentUiContext);
  if (!ui) throw new Error('useParentUi must be used inside the parent shell');
  return ui;
}

/** A day's plan (`'today'` or a date), and how far this phone's clock is from the server's. */
export function useDay(date: string) {
  return useQuery({
    queryKey: ['day', date],
    queryFn: async () => {
      const sent = Date.now();
      const plan = await api.day(date);
      return { ...plan, clockOffsetMs: plan.serverNow - (sent + Date.now()) / 2 };
    },
  });
}

export function useTray() {
  return useQuery({ queryKey: ['claimed'], queryFn: api.claimed });
}

/** Today's surprise runs (spec 006, SURPRISES TODAY). */
export function useSurprises() {
  return useQuery({ queryKey: ['surprises', 'today'], queryFn: api.surprisesToday });
}

/** The saved surprise quests. */
export function useSurpriseTasks() {
  return useQuery({ queryKey: ['surprise-tasks'], queryFn: api.surpriseTasks });
}

/** The player cards (sick days, for the surprise panel's "who"). */
export function usePlayers() {
  return useQuery({ queryKey: ['players'], queryFn: api.players });
}

/** A failed call, in words for the banner. */
export function problemText(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 401) return 'This phone isn’t paired any more.';
    if (err.status === 409) return 'Someone else got there first. The list has been refreshed.';
    if (err.status === 400) return 'That doesn’t look right. Check it and try again.';
    if (err.status === 0 && canQueue()) {
      return 'This needs the family device to be on. Quests and holidays can be planned offline.';
    }
  }
  return 'Can’t reach the family device. Check it’s on, and that this phone is online.';
}
