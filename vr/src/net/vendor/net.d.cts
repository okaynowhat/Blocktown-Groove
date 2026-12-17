// Types for net.cjs, the 2D game's online module (SHA-256, BIP-340 Schnorr signing and a Nostr
// client), kept here as an exact copy of the 2D net.js (renamed .cjs because
// this package is an ES module package). Only the cryptography is used by VR:
// see src/net/crypto.ts. test/unit/nostr.test.ts checks the copy still equals the 2D file.
export interface NetEvent {
  id: string;
  pubkey: string;
  created_at: number;
  kind: number;
  tags: string[][];
  content: string;
  sig: string;
}

declare const api: {
  sha256(bytes: number[]): number[];
  utf8(s: string): number[];
  toHex(bytes: number[]): string;
  fromHex(hex: string): number[];
  pubKey(skHex: string): string;
  schnorrSign(msg: number[], skHex: string, aux?: number[]): number[];
  schnorrVerify(msg: number[], pubHex: string, sig: number[]): boolean;
  verifyEvent(ev: NetEvent): boolean;
  validShape(ev: unknown): boolean;
  randomKeyHex(): string;
  makeEvent(skHex: string, kind: number, tags: string[][], content: string, createdAt?: number): NetEvent;
};
export = api;
