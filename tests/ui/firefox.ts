// Pilote de Firefox sans affichage par WebDriver BiDi (WebSocket de Node, sans autre dependance).

import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

interface Reply {
  id?: number;
  type?: string;
  result?: unknown;
  message?: string;
}

export interface Point {
  x: number;
  y: number;
}

/** Touche de modification, codee comme le veut WebDriver. */
export const KEYS = { shift: '\uE008', control: '\uE009', escape: '\uE00C' } as const;

export class Page {
  private readonly send: (method: string, params: object) => Promise<unknown>;
  private readonly tab: string;
  readonly close: () => Promise<void>;

  private constructor(send: Page['send'], tab: string, close: () => Promise<void>) {
    this.send = send;
    this.tab = tab;
    this.close = close;
  }

  static async open(url: string, width = 1500, height = 830): Promise<Page> {
    const profile = mkdtempSync(join(tmpdir(), 'mailleur-ami-'));
    const firefox = spawn('firefox', ['--headless', '--no-remote', '--profile', profile, '--remote-debugging-port=0', 'about:blank'],
      { stdio: ['ignore', 'ignore', 'pipe'] });
    const ended = new Promise<void>((done) => firefox.once('exit', () => done()));
    const stop = async (): Promise<void> => {
      firefox.kill();
      await ended;
      rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
    };
    try {
      const address = await new Promise<string>((done, fail) => {
        let log = '';
        const timer = setTimeout(() => fail(new Error(`Firefox ne repond pas : ${log}`)), 30_000);
        firefox.once('error', fail);
        firefox.stderr.on('data', (d: Buffer) => {
          log += d.toString();
          const m = /WebDriver BiDi listening on (ws:\S+)/.exec(log);
          if (!m) return;
          clearTimeout(timer);
          done(m[1] as string);
        });
      });
      const ws = new WebSocket(`${address}/session`);
      await new Promise((done, fail) => {
        ws.onopen = done;
        ws.onerror = () => fail(new Error('connexion refusee'));
      });
      const waiting = new Map<number, (r: Reply) => void>();
      ws.onmessage = (e) => {
        const r = JSON.parse(String(e.data)) as Reply;
        if (r.id !== undefined) waiting.get(r.id)?.(r);
      };
      let last = 0;
      const send = (method: string, params: object): Promise<unknown> => new Promise((done, fail) => {
        const id = ++last;
        waiting.set(id, (r) => (r.type === 'error' ? fail(new Error(`${method} : ${r.message}`)) : done(r.result)));
        ws.send(JSON.stringify({ id, method, params }));
      });
      await send('session.new', { capabilities: {} });
      const tree = await send('browsingContext.getTree', {}) as { contexts: { context: string }[] };
      const context = tree.contexts[0]?.context as string;
      await send('browsingContext.setViewport', { context, viewport: { width, height } });
      await send('browsingContext.navigate', { context, url, wait: 'complete' });
      const page = new Page(send, context, async () => {
        ws.close();
        await stop();
      });
      await page.started();
      return page;
    } catch (e) {
      await stop();
      throw e;
    }
  }

  /** La page relit d'abord les ouvrages gardes : elle est prete quand ses volets sont en place. */
  private async started(): Promise<void> {
    for (let i = 0; i < 100 && !(await this.eval<boolean>('!!document.body.dataset.panel')); i++) await new Promise((r) => setTimeout(r, 50));
  }

  /** Valeur (JSON) d'une expression evaluee dans la page. */
  async eval<T>(expression: string): Promise<T> {
    const r = await this.send('script.evaluate', { expression: `(async () => JSON.stringify(await (${expression})))()`,
      target: { context: this.tab }, awaitPromise: true }) as
      { type: string; result?: { value?: string }; exceptionDetails?: { text: string } };
    if (r.type !== 'success') throw new Error(r.exceptionDetails?.text ?? 'erreur dans la page');
    return JSON.parse(r.result?.value ?? 'null') as T;
  }

  /** Appuie en `from`, glisse jusqu'a `to` s'il est donne, relache ; touche de modification tenue pendant le geste. */
  async press(from: Point, to?: Point, key?: string): Promise<void> {
    const move = (p: Point): object => ({ type: 'pointerMove', x: Math.round(p.x), y: Math.round(p.y) });
    const pointer = [move(from), { type: 'pointerDown', button: 0 }, ...(to ? [move({ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }),
      move(to)] : []), { type: 'pointerUp', button: 0 }];
    if (key !== undefined) await this.keys([{ type: 'keyDown', value: key }]);
    await this.send('input.performActions', { context: this.tab, actions: [{ type: 'pointer', id: 'souris', actions: pointer }] });
    if (key !== undefined) await this.keys([{ type: 'keyUp', value: key }]);
  }

  /** Gestes au doigt, un trajet par doigt : poses ensemble, deplaces ensemble, leves ensemble. */
  async touch(...paths: Point[][]): Promise<void> {
    const at = (p: Point): object => ({ type: 'pointerMove', x: Math.round(p.x), y: Math.round(p.y), duration: 30 });
    await this.send('input.performActions', { context: this.tab, actions: paths.map((path, i) => ({ type: 'pointer', id: `doigt${i}`,
      parameters: { pointerType: 'touch' }, actions: [at(path[0]!), { type: 'pointerDown', button: 0 }, ...path.slice(1).map(at), { type: 'pointerUp', button: 0 }] })) });
  }

  async keys(actions: object[]): Promise<void> {
    await this.send('input.performActions', { context: this.tab, actions: [{ type: 'key', id: 'clavier', actions }] });
  }

  async resize(width: number, height: number): Promise<void> {
    await this.send('browsingContext.setViewport', { context: this.tab, viewport: { width, height } });
  }

  async reload(): Promise<void> {
    await this.send('browsingContext.reload', { context: this.tab, wait: 'complete' });
    await this.started();
  }

  async screenshot(file: string): Promise<void> {
    const r = await this.send('browsingContext.captureScreenshot', { context: this.tab }) as { data: string };
    writeFileSync(file, Buffer.from(r.data, 'base64'));
  }
}
