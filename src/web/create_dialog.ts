// Fenetre « Nouveau… » : rectangle de jersey, ou patron de base calcule d'apres un echantillon et des mesures.

import { BASES, basePattern } from '../base/index.ts';
import type { Base, Values } from '../base/index.ts';
import { EditRefused, newPattern } from '../edit/index.ts';
import type { Pattern } from '../model/index.ts';
import { byId, h } from './dom.ts';

/** Taille proposee a l'ouverture, au milieu de la liste. */
const middle = (base: Base): number => Math.floor(base.sizes.length / 2);

export class CreateDialog {
  private readonly dialog = byId('create') as HTMLDialogElement;
  private readonly form = byId('create-form') as HTMLFormElement;
  private readonly base = this.control<HTMLSelectElement>('base');
  private readonly size = this.control<HTMLSelectElement>('size');
  private readonly plain = byId('create-plain') as HTMLFieldSetElement;
  private readonly made = byId('create-base') as HTMLFieldSetElement;
  private readonly facts = byId('create-facts');
  private fields = new Map<string, HTMLInputElement>();
  private readonly done: (p: Pattern) => void;

  constructor(done: (p: Pattern) => void) {
    this.done = done;
    this.base.append(h('option', { textContent: 'Rectangle de jersey', value: '' }), ...BASES.map((b) => h('option', { textContent: b.title, value: b.id })));
    this.base.onchange = () => this.showBase();
    this.size.onchange = () => this.showSize();
    this.made.oninput = () => this.check();
    byId('create-cancel').onclick = () => this.dialog.close();
    this.form.onsubmit = (e) => {
      e.preventDefault(); // un refus laisse la fenetre ouverte
      const p = this.attempt();
      if (!p) return;
      this.dialog.close();
      this.done(p);
    };
  }

  open(): void {
    this.check();
    this.dialog.showModal();
  }

  private control<T extends HTMLElement>(name: string): T {
    return this.form.elements.namedItem(name) as unknown as T;
  }

  private number(name: string): number {
    return this.control<HTMLInputElement>(name).valueAsNumber;
  }

  private chosen(): Base | undefined {
    return BASES.find((b) => b.id === this.base.value);
  }

  private showBase(): void {
    const b = this.chosen();
    this.plain.hidden = this.plain.disabled = b !== undefined;
    this.made.hidden = this.made.disabled = b === undefined;
    if (!b) return;
    this.control<HTMLInputElement>('title').placeholder = b.title;
    this.size.replaceChildren(...b.sizes.map((s, i) => h('option', { textContent: s.name, value: String(i) })));
    this.size.value = String(middle(b));
    this.fields = new Map(b.fields.map((f) => [f.key, h('input', { type: 'number', name: `base-${f.key}`, min: String(f.min), max: String(f.max), step: 'any', required: true })]));
    byId('create-fields').replaceChildren(...b.fields.map((f) => h('label', { textContent: `${f.label} ` }, this.fields.get(f.key) as HTMLInputElement)));
    this.showSize();
  }

  private showSize(): void {
    const values = this.chosen()?.sizes[Number(this.size.value)]?.values ?? {};
    for (const [key, input] of this.fields) input.value = String(values[key] ?? '');
    this.check();
  }

  /** Dimensions de l'ouvrage, ou ce qui l'empeche. */
  private check(): void {
    this.facts.textContent = '';
    if (this.chosen()) this.attempt();
  }

  private attempt(): Pattern | undefined {
    try {
      const p = this.pattern();
      this.facts.classList.remove('refused');
      this.facts.textContent = p.notes?.split('\n').slice(2).join(' ') ?? '';
      return p;
    } catch (x) {
      if (!(x instanceof EditRefused)) throw x;
      this.facts.classList.add('refused');
      this.facts.textContent = x.message;
      return undefined;
    }
  }

  private pattern(): Pattern {
    const b = this.chosen();
    const title = this.control<HTMLInputElement>('title').value.trim();
    if (!b) return newPattern(title || 'Sans titre', this.number('stitches'), this.number('rows'), this.control<HTMLSelectElement>('construction').value === 'round' ? 'round' : 'flat');
    const values: Values = Object.fromEntries([...this.fields].map(([k, x]) => [k, x.valueAsNumber]));
    const size = b.sizes[Number(this.size.value)];
    const same = size !== undefined && b.fields.every((f) => size.values[f.key] === values[f.key]);
    return basePattern(b, values, { sts: this.number('gauge-sts'), rows: this.number('gauge-rows') }, title || b.title, size && `${size.name}${same ? '' : ' modifiée'}`);
  }
}
