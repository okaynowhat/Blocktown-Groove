// The Web Worker that signs and checks signatures for online play (see src/net/signer.ts). It has
// no network code: it only answers the page that started it. It is the only place the secret key is
// used, and it is ended when online play goes off, so net.js's key cache goes with it.
import { publicKey, signEvent, verifyEvent, type NostrEvent } from './crypto';
import type { WorkerAnswer, WorkerAsk } from './signer';

const scope = self as unknown as { onmessage: ((m: MessageEvent<WorkerAsk>) => void) | null; postMessage(a: WorkerAnswer): void };

scope.onmessage = (m) => {
  const a = m.data;
  if (a.op === 'sign') {
    let ev: NostrEvent | null = null;
    try {
      ev = signEvent(a.sk, a.e);
    } catch {
      ev = null;
    }
    scope.postMessage({ id: a.id, ev });
  } else if (a.op === 'pub') {
    let pk: string | null = null;
    try {
      pk = publicKey(a.sk);
    } catch {
      pk = null;
    }
    scope.postMessage({ id: a.id, pk });
  } else {
    scope.postMessage({ id: a.id, ok: verifyEvent(a.ev) });
  }
};
