export interface Session {
  player: string; language: string; difficulty: string; quality: 'low' | 'medium' | 'high' | null; sensitivity: number;
  master: number; ambient: number; thirdPerson: boolean; reducedMotion: boolean; zone: 'city' | 'station';
  cityReturn: { x: number; z: number; heading: number } | null;
}
export const ZONES: { city: string; station: string };
export function load(): Session;
export function save(patch: Partial<Session>): void;
export function goToZone(zone: 'city' | 'station', label: string): Promise<void>;
