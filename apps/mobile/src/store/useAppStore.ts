import AsyncStorage from '@react-native-async-storage/async-storage';
import type { DisplayVisibilitySettings, JlptCode, UserPlan, UserRole } from '@sakura/shared';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export interface UserProfile {
  id: number;
  email: string;
  displayName: string;
  avatarUrl?: string | null;
  role: UserRole;
  plan: UserPlan;
  planExpiresAt?: string | null;
  targetJlpt: JlptCode;
  xp: number;
  streakDays: number;
  chibiCharacter: string;
  chibiOutfit: string;
  chibiAccessory: string;
}

export interface AppSettings extends DisplayVisibilitySettings {
  themeMode: 'light' | 'dark' | 'system';
  enableSakuraAnimation: boolean;
  audioSpeed: number;
  audioVoiceId: string | null;
  dailyGoalMinutes: number;
  reminderEnabled: boolean;
  reminderTime: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  themeMode: 'light',
  enableSakuraAnimation: true,
  showKanji: true,
  showHiragana: true,
  showKatakana: true,
  showRomaji: false,
  showHanViet: true,
  showMeaningVi: true,
  showAudio: true,
  showExample: true,
  audioSpeed: 1.0,
  audioVoiceId: null,
  dailyGoalMinutes: 20,
  reminderEnabled: true,
  reminderTime: '20:00',
};

interface AppState {
  hydrated: boolean;
  hasCompletedOnboarding: boolean;
  accessToken: string | null;
  refreshToken: string | null;
  deviceUid: string | null;
  user: UserProfile | null;
  settings: AppSettings;
  isOfflineMode: boolean;
  completedLessonIds: number[];
  completedSentenceIds: number[];
  completedTopicLessonIds: number[];

  setHydrated: (v: boolean) => void;
  completeOnboarding: () => void;
  markLessonCompleted: (lessonId: number) => void;
  markSentenceCompleted: (sentenceId: number) => void;
  markTopicLessonCompleted: (lessonId: number) => void;
  setSession: (payload: {
    accessToken: string;
    refreshToken: string;
    deviceUid?: string;
    user: UserProfile;
    settings?: Partial<AppSettings> | null;
  }) => void;
  updateUser: (patch: Partial<UserProfile>) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  setOfflineMode: (v: boolean) => void;
  logout: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      hydrated: false,
      hasCompletedOnboarding: false,
      accessToken: null,
      refreshToken: null,
      deviceUid: null,
      user: null,
      settings: DEFAULT_SETTINGS,
      isOfflineMode: false,
      completedLessonIds: [],
      completedSentenceIds: [],
      completedTopicLessonIds: [],

      setHydrated: (v) => set({ hydrated: v }),
      completeOnboarding: () => set({ hasCompletedOnboarding: true }),
      markLessonCompleted: (lessonId) =>
        set((state) => ({
          completedLessonIds: state.completedLessonIds.includes(lessonId)
            ? state.completedLessonIds
            : [...state.completedLessonIds, lessonId],
        })),
      markSentenceCompleted: (sentenceId) =>
        set((state) => ({
          completedSentenceIds: state.completedSentenceIds.includes(sentenceId)
            ? state.completedSentenceIds
            : [...state.completedSentenceIds, sentenceId],
        })),
      markTopicLessonCompleted: (lessonId) =>
        set((state) => ({
          completedTopicLessonIds: state.completedTopicLessonIds.includes(lessonId)
            ? state.completedTopicLessonIds
            : [...state.completedTopicLessonIds, lessonId],
        })),
      setSession: (payload) =>
        set((state) => ({
          accessToken: payload.accessToken,
          refreshToken: payload.refreshToken,
          deviceUid: payload.deviceUid ?? state.deviceUid,
          user: payload.user,
          settings: payload.settings ? { ...state.settings, ...payload.settings } : state.settings,
          hasCompletedOnboarding: true,
        })),
      updateUser: (patch) =>
        set((state) => ({
          user: state.user ? { ...state.user, ...patch } : null,
        })),
      updateSettings: (patch) =>
        set((state) => ({
          settings: { ...state.settings, ...patch },
        })),
      setOfflineMode: (v) => set({ isOfflineMode: v }),
      logout: () =>
        set({
          accessToken: null,
          refreshToken: null,
          user: null,
        }),
    }),
    {
      name: 'sakura-japanese-store-v1',
      storage: createJSONStorage(() => AsyncStorage),
      onRehydrateStorage: () => (state) => {
        state?.setHydrated(true);
      },
    }
  )
);
