import { create } from 'zustand';

export type SakuraAlertTone = 'info' | 'success' | 'warning' | 'error' | 'confirm';

export interface SakuraAlertOptions {
  tone?: SakuraAlertTone;
  title: string;
  message: string;
  badge?: string;
  details?: string[];
  primaryLabel?: string;
  secondaryLabel?: string;
  destructive?: boolean;
  dismissible?: boolean;
  onConfirm?: () => void | Promise<void>;
  onCancel?: () => void;
}

export interface SakuraAlertEntry extends SakuraAlertOptions {
  id: number;
  tone: SakuraAlertTone;
  dismissible: boolean;
}

interface AlertStoreState {
  current: SakuraAlertEntry | null;
  queue: SakuraAlertEntry[];
  show: (options: SakuraAlertOptions) => void;
  close: () => void;
  clearAll: () => void;
}

let nextAlertId = 1;

export const useAlertStore = create<AlertStoreState>((set) => ({
  current: null,
  queue: [],
  show: (options) =>
    set((state) => {
      const entry: SakuraAlertEntry = {
        ...options,
        id: nextAlertId++,
        tone: options.tone ?? 'info',
        dismissible: options.dismissible ?? true,
      };
      if (!state.current) {
        return { current: entry };
      }
      return { queue: [...state.queue, entry] };
    }),
  close: () =>
    set((state) => {
      if (state.queue.length === 0) {
        return { current: null };
      }
      const [next, ...rest] = state.queue;
      return { current: next ?? null, queue: rest };
    }),
  clearAll: () => set({ current: null, queue: [] }),
}));

export const sakuraAlert = {
  show: (options: SakuraAlertOptions) => useAlertStore.getState().show(options),
  info: (title: string, message: string, options?: Omit<SakuraAlertOptions, 'tone' | 'title' | 'message'>) =>
    useAlertStore.getState().show({ tone: 'info', title, message, ...options }),
  success: (title: string, message: string, options?: Omit<SakuraAlertOptions, 'tone' | 'title' | 'message'>) =>
    useAlertStore.getState().show({ tone: 'success', title, message, ...options }),
  warning: (title: string, message: string, options?: Omit<SakuraAlertOptions, 'tone' | 'title' | 'message'>) =>
    useAlertStore.getState().show({ tone: 'warning', title, message, ...options }),
  error: (title: string, message: string, options?: Omit<SakuraAlertOptions, 'tone' | 'title' | 'message'>) =>
    useAlertStore.getState().show({ tone: 'error', title, message, ...options }),
  confirm: (
    title: string,
    message: string,
    onConfirm: () => void | Promise<void>,
    options?: Omit<SakuraAlertOptions, 'tone' | 'title' | 'message' | 'onConfirm'>
  ) =>
    useAlertStore.getState().show({
      tone: 'confirm',
      title,
      message,
      primaryLabel: options?.primaryLabel ?? 'Xác nhận',
      secondaryLabel: options?.secondaryLabel ?? 'Hủy',
      onConfirm,
      ...options,
    }),
  close: () => useAlertStore.getState().close(),
};
