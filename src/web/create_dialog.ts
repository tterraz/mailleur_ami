// Fenetre « Nouveau… » : rectangle, ou patron de base calcule d'apres un echantillon et des mesures.

import { knitting, yardage } from '../app/index.ts';
import { BASES, BORDERS, JERSEY, PLAIN, RIBS, TEXTURES, basePattern, newPattern } from '../base/index.ts';
import type { Base, Gauge, Style, Texture, Values } from '../base/index.ts';
import { EditRefused } from '../edit/index.ts';
import { assemble } from '../model/index.ts';
import type { Fabric, Pattern } from '../model/index.ts';
import { byId, h } from './dom.ts';
import { clearPreview, drawPreview } from './preview.ts';
import { ROUGHLY, yarnNeeds } from './yarn_text.ts';

/** Attente avant de dessiner, pour ne pas le faire a chaque chiffre tape (ms). */
const PAUSE = 150;
/** Echantillon d'un rectangle, qui n'en demande pas. */
const USUAL: Gauge = { sts: 22, rows: 30 };

/** Taille proposee a l'ouverture, au milieu de la liste. */
const middle = (base: Base): number => Math.floor(base.sizes.length / 2);

/** Ouvrages ranges par familles. */
const families = (): HTMLOptGroupElement[] => [...new Set(BASES.map((b) => b.family))].map((label) =>
  h('optgroup', { label }, ...BASES.filter((b) => b.family === label).map((b) => h('option', { textContent: b.title, value: b.id }))));

function yarnNeeded(p: Pattern, fabrics: readonly Fabric[], gauge: { sts: number; rows: number }): string {
  const { times, pair } = knitting(p, fabrics);
  const metres = yardage(fabrics, gauge, times);
  const each = yarnNeeds(metres, p).map(({ name, length }) => (metres.size > 1 ? `${name} ${length}` : length));
  return `Fil${pair ? ' pour la paire' : ''} : environ ${each.join(', ')}. Estimation d'après l'échantillon, ${ROUGHLY}.`;
}

export class CreateDialog {
  private readonly dialog = byId('create') as HTMLDialogElement;
  private readonly form = byId('create-form') as HTMLFormElement;
  private readonly base = this.control<HTMLSelectElement>('base');
  private readonly size = this.control<HTMLSelectElement>('size');
  private readonly texture = this.control<HTMLSelectElement>('texture');
  private readonly rib = this.control<HTMLSelectElement>('rib');
  private readonly plain = byId('create-plain') as HTMLFieldSetElement;
  private readonly made = byId('create-base') as HTMLFieldSetElement;
  private readonly facts = byId('create-facts');
  private readonly yarn = byId('create-yarn');
  private readonly preview = byId('create-preview') as HTMLCanvasElement;
  private fields = new Map<string, HTMLInputElement>();
  private variants: HTMLSelectElement[] = [];
  /** Mesures de la taille et des choix montres, avant toute correction. */
  private proposed: Values = {};
  private waiting: ReturnType<typeof setTimeout> | undefined;
  private readonly done: (p: Pattern) => void;

  constructor(done: (p: Pattern) => void) {
    this.done = done;
    this.base.append(h('option', { textContent: 'Rectangle', value: '' }), ...families());
    for (const [select, list] of [[this.texture, TEXTURES], [this.rib, RIBS]] as const) select.append(...list.map((t) => h('option', { textContent: t.title, value: t.id })));
    this.base.onchange = () => this.showBase();
    this.size.onchange = () => this.showSize();
    byId('create-choices').oninput = () => this.check();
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
    this.dialog.showModal(); // d'abord : l'apercu se dessine a la largeur de la fenetre
    this.check();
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

  private chosenTexture(): Texture {
    return TEXTURES.find((t) => t.id === this.texture.value) ?? JERSEY;
  }

  /** Teinte du second fil d'un tricot double ; undefined : une seule epaisseur. */
  private double(): string | undefined {
    const b = this.chosen();
    return (!b || b.reversible) && this.control<HTMLSelectElement>('layers').value !== '' ? this.control<HTMLInputElement>('double-color').value : undefined;
  }

  private style(): Style {
    const double = this.double();
    if (double !== undefined) return { ...PLAIN, double };
    return { texture: this.chosenTexture(), rib: RIBS.find((t) => t.id === this.rib.value) ?? PLAIN.rib,
      ...(this.striped() ? { stripes: { rows: this.number('stripe-rows'), color: this.control<HTMLInputElement>('stripe-color').value } } : {}) };
  }

  private striped(): boolean {
    return this.control<HTMLSelectElement>('stripes').value !== '';
  }

  private gauge(): Gauge {
    return this.chosen() ? { sts: this.number('gauge-sts'), rows: this.number('gauge-rows') } : USUAL;
  }

  private showBase(): void {
    const b = this.chosen();
    this.plain.hidden = this.plain.disabled = b !== undefined;
    this.made.hidden = this.made.disabled = b === undefined;
    this.control<HTMLInputElement>('title').placeholder = b?.title ?? 'Sans titre';
    if (!b) {
      this.check();
      return;
    }
    this.size.replaceChildren(...b.sizes.map((s, i) => h('option', { textContent: s.name, value: String(i) })));
    this.size.value = String(middle(b));
    this.fields = new Map(b.fields.map((f) => [f.key, h('input', { type: 'number', name: `base-${f.key}`, min: String(f.min), max: String(f.max), step: 'any', required: true })]));
    byId('create-fields').replaceChildren(...b.fields.map((f) => h('label', { textContent: `${f.label} ` }, this.fields.get(f.key) as HTMLInputElement)));
    this.variants = (b.variants ?? []).map((v) => h('select', { name: `variant-${v.key}`, onchange: () => this.showVariant() },
      ...v.options.map((o, i) => h('option', { textContent: o.title, value: String(i) }))));
    byId('create-variants').replaceChildren(...(b.variants ?? []).map((v, i) => h('label', { textContent: `${v.label} ` }, this.variants[i] as HTMLSelectElement)));
    this.showSize();
  }

  /** Mesures de la taille choisie, changees par la longueur des manches et le col. */
  private measures(): Values {
    const b = this.chosen();
    const start = b?.sizes[Number(this.size.value)]?.values ?? {};
    return (b?.variants ?? []).reduce((v, x, i) => x.options[Number(this.variants[i]?.value)]?.change(v) ?? v, start);
  }

  private showSize(): void {
    this.proposed = this.measures();
    for (const [key, input] of this.fields) input.value = String(this.proposed[key] ?? '');
    this.check();
  }

  /** Ne touche que les mesures que le choix change : les corrections des autres restent. */
  private showVariant(): void {
    const next = this.measures();
    for (const [key, input] of this.fields) if (next[key] !== this.proposed[key]) input.value = String(next[key] ?? '');
    this.proposed = next;
    this.check();
  }

  /** Dimensions de l'ouvrage, ou ce qui l'empeche ; l'apercu et la longueur de fil suivent un instant apres. */
  private check(): void {
    const b = this.chosen();
    const double = this.double() !== undefined;
    byId('create-double').hidden = b !== undefined && !b.reversible;
    byId('create-second').hidden = !double;
    for (const id of ['create-texture', 'create-stripes']) byId(id).hidden = double;
    byId('create-rib').hidden = double || !b?.ribbed;
    for (const [key, input] of this.fields) (input.closest('label') as HTMLElement).hidden = double && BORDERS.has(key);
    for (const x of this.made.querySelectorAll<HTMLElement>('.striped')) x.hidden = double || !this.striped();
    // en attendant le nouveau dessin, l'ancien s'efface a demi
    this.facts.textContent = this.yarn.textContent = '';
    this.preview.classList.add('stale');
    clearTimeout(this.waiting);
    const p = this.attempt();
    if (p) this.waiting = setTimeout(() => this.show(p), PAUSE);
    else clearPreview(this.preview);
  }

  private show(p: Pattern): void {
    if (!this.dialog.open) return;
    const { fabrics } = assemble(p);
    drawPreview(this.preview, fabrics, p.yarns, this.gauge());
    this.preview.classList.remove('stale');
    this.yarn.textContent = this.chosen() ? yarnNeeded(p, fabrics, this.gauge()) : '';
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
    if (!b) return newPattern(title || 'Sans titre', this.number('stitches'), this.number('rows'), this.control<HTMLSelectElement>('construction').value === 'round' ? 'round' : 'flat', this.double() === undefined ? this.chosenTexture() : JERSEY, this.double());
    const values: Values = Object.fromEntries([...this.fields].map(([k, x]) => [k, x.valueAsNumber]));
    const size = b.sizes[Number(this.size.value)];
    const same = b.fields.every((f) => this.proposed[f.key] === values[f.key]);
    return basePattern(b, values, this.gauge(), { title: title || b.title, ...(size ? { size: `${size.name}${same ? '' : ' modifiée'}` } : {}) }, this.style());
  }
}
