// Types for placeScenarios.mjs (scripted visits to the Downtown places).
export interface PlaceStep {
  place: 'hut' | 'chest' | 'vault' | 'kiosk' | 'board' | 'cody';
  act: 'set' | 'roll' | 'bury' | 'dig' | 'give' | 'open' | 'slow' | 'finish' | 'lane' | 'fast' | 'close' | 'pick' | 'yes' | 'no';
  day: number;
  rand?: number[];
  openRand?: number[];
  coins?: number;
  height?: number;
  entry?: number[];
  keys?: number;
  note?: number;
}
export const STEPS: PlaceStep[];
export function run2d(sim: unknown): unknown[];
