import type { DialogModel } from './dialog';

/** Desktop rendering of a dialog: real HTML buttons, so it works with keyboard and screen readers. */
export class HtmlDialog {
  private readonly root: HTMLElement;
  private onAction: (id: string) => void = () => {};

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'dialog';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.hidden = true;
    parent.appendChild(this.root);
    this.root.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest('button');
      const id = t?.dataset['id'];
      if (id) this.onAction(id);
    });
  }

  get open(): boolean {
    return !this.root.hidden;
  }

  show(d: DialogModel, onAction: (id: string) => void): void {
    this.onAction = onAction;
    this.root.replaceChildren();
    const box = el('div', 'dialog-box');
    const h = el('h2', '', d.title);
    h.id = 'dialog-title';
    this.root.setAttribute('aria-labelledby', h.id);
    box.appendChild(h);
    for (const line of d.lines) box.appendChild(el('p', '', line));
    for (const row of d.rows) {
      const group = el('div', 'row');
      group.setAttribute('role', 'group');
      group.setAttribute('aria-label', row.label);
      group.appendChild(el('span', 'row-label', row.label));
      const opts = el('div', 'opts');
      for (const o of row.options) {
        const b = button(o.id, o.label, 'option');
        b.setAttribute('aria-pressed', String(o.selected));
        if (o.swatch) {
          b.style.background = o.swatch;
          b.style.minWidth = '120px';
        }
        if (o.disabled) {
          b.disabled = true;
          // Shown as greyed out, unless it only displays a value (the creator's name and colours).
          if (!o.id.endsWith(':show')) b.classList.add('off');
        }
        if (!o.label) b.setAttribute('aria-label', row.label);
        opts.appendChild(b);
      }
      group.appendChild(opts);
      box.appendChild(group);
    }
    const actions = el('div', 'actions');
    for (const b of d.buttons) actions.appendChild(button(b.id, b.label, b.primary ? 'primary' : ''));
    box.appendChild(actions);
    this.root.appendChild(box);
    this.root.hidden = false;
    const focus = this.root.querySelector<HTMLButtonElement>('.actions button');
    focus?.focus();
  }

  hide(): void {
    this.root.hidden = true;
    this.root.replaceChildren();
  }
}

function el(tag: string, cls: string, text?: string): HTMLElement {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function button(id: string, label: string, cls: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.dataset['id'] = id;
  b.textContent = label;
  if (cls) b.className = cls;
  return b;
}
