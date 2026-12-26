export type Quality = 'low' | 'medium' | 'high';
export interface HudState {
  status: 'loading' | 'ready' | 'error';
  message: string;
  area: string;
  objective: string;
  prompt: string;
  dialogue: { speaker: string; kn: string; hi: string; en: string } | null;
  paused: boolean;
  thirdPerson: boolean;
  quality: Quality;
  sensitivity: number;
  master: number;
  ambient: number;
  backend: string;
  map: boolean;
  at: [number, number];
}
let state: HudState = {
  status: 'loading', message: 'Loading station…', area: '', objective: '', prompt: '', dialogue: null, paused: true,
  thirdPerson: false, quality: 'high', sensitivity: 1, master: 0.8, ambient: 0.6, backend: '', map: false, at: [0, 0],
};
const listeners = new Set<() => void>();
export const store = {
  get: () => state,
  set(patch: Partial<HudState>) {
    if (Object.entries(patch).every(([k, v]) => state[k as keyof HudState] === v)) return;
    state = { ...state, ...patch };
    listeners.forEach((l) => l());
  },
  subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; },
};
