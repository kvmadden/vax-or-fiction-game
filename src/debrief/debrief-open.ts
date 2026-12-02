import { create } from 'zustand';

/** Whether the host has the facilitator debrief open over the closing screen. Local to the host tab, never sent. */
export const useDebriefOpen = create<{ open: boolean; setOpen: (open: boolean) => void }>((set) => ({
  open: false,
  setOpen: (open) => set({ open }),
}));
