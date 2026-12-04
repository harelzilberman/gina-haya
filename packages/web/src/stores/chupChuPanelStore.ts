import { create } from 'zustand';
import type { ChupChuTaskContext } from '@gina-haya/shared';

interface ChupChuPanelState {
  isOpen: boolean;
  initialMessage: string;
  /** A calendar task to send with the next message ("ask Chupchu about this task"). */
  taskContext: ChupChuTaskContext | null;
  open: (initialMessage?: string, taskContext?: ChupChuTaskContext | null) => void;
  clearTaskContext: () => void;
  close: () => void;
  clearInitialMessage: () => void;
}

export const useChupChuPanelStore = create<ChupChuPanelState>((set) => ({
  isOpen: false,
  initialMessage: '',
  taskContext: null,
  open: (initialMessage = '', taskContext = null) => set({ isOpen: true, initialMessage, taskContext }),
  close: () => set({ isOpen: false, initialMessage: '', taskContext: null }),
  clearTaskContext: () => set({ taskContext: null }),
  clearInitialMessage: () => set({ initialMessage: '' }),
}));
