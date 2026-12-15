// Types for academyScenarios.mjs (scripted Block Academy sessions).
export interface AcademyStep {
  act: 'open' | 'next' | 'opt' | 'fee' | 'scam' | 'diff';
  c?: number;
  i?: number;
  arg?: number;
  rand?: number[];
}
export function academySteps(courses: readonly { L: readonly { r: number; mini: string | null }[] }[], scams: readonly number[]): AcademyStep[];
export function run2dAcademy(sim: unknown): unknown[];
