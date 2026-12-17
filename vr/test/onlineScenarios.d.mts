// Types for onlineScenarios.mjs.
import type { Online2d } from './parity2d.mjs';

export interface SenderCase { ni: number; look: { skin: number; hair: number; hairc: number; shirt: number; pants: number } }
export const SENDERS: SenderCase[];
export const SCORES: [string, number][];
export const ROOM_STATES: { h: 0 | 1; g: number; st: 'lobby' | 'play' | 'done'; c: number; s: number; m: number; t: number; e: number; ec: number }[];
export const PARSE_CASES: [string, string][];
export const SCORE_DECODE_CASES: [string, number | string][];
export const BUILD_CASES: [string, Record<string, unknown>][];
export const ROOM_STEPS: [string, string, number, Record<string, unknown>][];
export const TEAM_CASES: [string, number | 'max', [string, number | 'max'][]][];
export const MEDAL_CASES: [string, [string, number], [string, number, number][]][];
export function keyHex(k: string): string;
export const T0: number;
export interface Online2dRun {
  consts: Online2d['consts'];
  charts: string[];
  maxScores: Record<string, number>;
  encode: { sender: SenderCase; sent: { tags: string[][]; content: string }[] }[];
  parse: { name: string; ok: boolean; n: number | null; l: number[] | null; p: number | null }[];
  scoreDecode: { id: string; s: unknown; ok: boolean }[];
  build: { name: string; ok: boolean }[];
  room: { desc: string; members: number; host: string; twoHosts: boolean; g: number; c: number; m: number; t: number; st: string; starts: number }[];
  team: { desc: string; coins: number; note: string; paid: number }[];
  medals: { desc: string; rows: { s: number; medal: number }[] }[];
}
export function run2dOnline(o: Online2d): Online2dRun;
