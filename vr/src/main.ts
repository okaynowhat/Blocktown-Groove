import { Game } from './app/game';
import { debugAllowed, debugLocal, debugShownAtStart } from './app/debug';
import { detectLang } from './i18n/i18n';
import { SaveStore, type KeyValueStorage } from './save/store';

declare const __VERSION__: string;

function storage(): KeyValueStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function boot(): void {
  const canvas = document.getElementById('scene') as HTMLCanvasElement | null;
  const startRoot = document.getElementById('start');
  const hudRoot = document.getElementById('hud');
  const dialogRoot = document.getElementById('dialogs');
  if (!canvas || !startRoot || !hudRoot || !dialogRoot) throw new Error('page is missing its containers');
  const store = new SaveStore(storage());
  const load = store.load(detectLang(navigator.languages ?? [navigator.language]));
  const game = new Game({ canvas, startRoot, hudRoot, dialogRoot, version: __VERSION__, load, store });
  game.core.debugVisible = debugShownAtStart(location);
  if (debugAllowed(location)) {
    // Test hook for automated checks; never exposed on a normal public URL.
    (window as unknown as { __btg: unknown }).__btg = game.hook(debugLocal(location));
  }
}

boot();
