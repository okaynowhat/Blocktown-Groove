import { Group, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import type { StringKey } from '../i18n/strings';
import { Panel } from '../ui/panel';
import { PANEL_SIZES } from '../ui/panelSizes';
import { UI } from '../ui/theme';
import type { Judgement } from './judge';

type T = (key: StringKey, ...args: (string | number)[]) => string;

/** The board: 1.5 m by 0.8 m at 700 px per metre. Child parts are placed in its local metres. */
export const HUD_W = PANEL_SIZES.battle.widthM;
export const HUD_H = PANEL_SIZES.battle.heightM;
const PPM = PANEL_SIZES.battle.pxPerM;
const FRONT = 0.003;
const METER_LEFT = -0.29;
const METER_W = 0.98;
const METER_Y = 0.18;
const METER_H = 0.06;

/**
 * The battle score board. The background and labels are drawn once; only the small score
 * and combo textures are redrawn when they change. The groove meter is plain meshes, and the
 * feedback words and the hint are drawn once and switched on and off, so a hit uploads a
 * few hundred kilobytes at most instead of the whole board.
 */
export class BattleHud {
  readonly group = new Group();
  /** The board itself; it also shows the result with its Continue button. */
  readonly board = new Panel(HUD_W, HUD_H, PPM);
  private readonly score = new Panel(0.58, 0.1, PPM);
  private readonly combo = new Panel(0.52, 0.1, PPM);
  private readonly words: Record<'perfect' | 'good' | 'miss', Panel> = {
    perfect: new Panel(1.3, 0.24, PPM), good: new Panel(1.3, 0.24, PPM), miss: new Panel(1.3, 0.24, PPM),
  };
  private readonly hint = new Panel(1.3, 0.42, PPM);
  private readonly meterParts = new Group();
  private readonly fillMat = new MeshBasicMaterial({ color: UI.good, fog: false, toneMapped: false });
  private readonly fill: Mesh;
  private shownScore = -1;
  private shownCombo = -1;
  private shownWord: Judgement | '' | null = null;

  constructor() {
    this.group.add(this.board.mesh);
    this.place(this.score.mesh, -0.42, 0.3);
    this.place(this.combo.mesh, 0.45, 0.3);
    for (const w of Object.values(this.words)) this.place(w.mesh, 0, -0.06);
    this.place(this.hint.mesh, 0, -0.12);
    const track = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ color: '#0b0916', fog: false, toneMapped: false }));
    track.scale.set(METER_W, METER_H, 1);
    track.position.set(METER_LEFT + METER_W / 2, METER_Y, FRONT);
    const geo = new PlaneGeometry(1, 1);
    geo.translate(0.5, 0, 0);
    this.fill = new Mesh(geo, this.fillMat);
    this.fill.position.set(METER_LEFT, METER_Y, FRONT * 2);
    this.fill.scale.set(METER_W / 2, METER_H, 1);
    const mark = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ color: '#ffffff', fog: false, toneMapped: false }));
    mark.scale.set(0.006, METER_H + 0.03, 1);
    mark.position.set(METER_LEFT + METER_W / 2, METER_Y, FRONT * 3);
    this.meterParts.add(track, this.fill, mark);
    this.board.mesh.add(this.meterParts);
  }

  private place(m: Mesh, x: number, y: number): void {
    m.position.set(x, y, FRONT);
    this.board.mesh.add(m);
  }

  /** Total texture uploads by the board and its parts (for the upload-budget test). */
  get uploads(): number {
    return this.board.uploads + this.score.uploads + this.combo.uploads + this.hint.uploads
      + Object.values(this.words).reduce((n, w) => n + w.uploads, 0);
  }

  /** Draws the static parts in the current language. Called at the start and on a language change. */
  prepare(t: T, xr: boolean, twists: readonly StringKey[] = []): void {
    this.board.draw((p) => {
      p.background();
      p.text(t('groove'), 40, 130, 44, UI.soft);
    });
    const word = (w: Panel, key: StringKey, color: string) => w.draw((p) => {
      p.ctx.fillStyle = UI.bg;
      p.ctx.fillRect(0, 0, p.w, p.h);
      p.text(t(key), p.w / 2, 18, 120, color, 'center');
    });
    word(this.words.perfect, 'perfect', UI.accent);
    word(this.words.good, 'good', UI.good);
    word(this.words.miss, 'miss', UI.bad);
    this.hint.draw((p) => {
      p.ctx.fillStyle = UI.bg;
      p.ctx.fillRect(0, 0, p.w, p.h);
      let y = p.text(t(xr ? 'battleHintVr' : 'battleHintDesktop'), p.w / 2, 14, twists.length ? 40 : 48, UI.text, 'center', p.w - 40);
      // This rival's twists (double arrows, snow, faster arrows), as the 2D hints before the first arrow.
      for (const k of twists) y = p.text(t(k), p.w / 2, y + 4, 34, UI.accent, 'center', p.w - 40);
    });
    this.shownScore = -1;
    this.shownCombo = -1;
    this.shownWord = null;
    this.setPlaying(true);
  }

  /** Updates only what changed. word is the feedback to show, '' for none. */
  update(t: T, score: number, combo: number, meter: number, word: Judgement | '', hint: boolean): void {
    if (score !== this.shownScore) {
      this.shownScore = score;
      this.score.draw((p) => {
        p.ctx.fillStyle = UI.bg;
        p.ctx.fillRect(0, 0, p.w, p.h);
        p.text(t('score', score), 0, 4, 58);
      });
    }
    const c = combo > 1 ? combo : 0;
    if (c !== this.shownCombo) {
      this.shownCombo = c;
      this.combo.draw((p) => {
        p.ctx.fillStyle = UI.bg;
        p.ctx.fillRect(0, 0, p.w, p.h);
        if (c) p.text(t('combo', c), p.w, 4, 58, UI.accent, 'right');
      });
    }
    this.fill.scale.x = Math.max(0.001, METER_W * Math.min(1, Math.max(0, meter)));
    this.fillMat.color.set(meter >= 0.5 ? UI.good : UI.bad);
    if (word !== this.shownWord) {
      this.shownWord = word;
      this.words.perfect.visible = word === 'perfect';
      this.words.good.visible = word === 'good';
      this.words.miss.visible = word === 'miss';
    }
    this.hint.visible = hint && !word;
  }

  /** Swaps the board between the playing view and the result view. */
  setPlaying(on: boolean): void {
    this.score.visible = on;
    this.combo.visible = on;
    this.meterParts.visible = on;
    this.hint.visible = on;
    for (const w of Object.values(this.words)) w.visible = false;
  }
}
