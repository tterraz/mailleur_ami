import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Body, mannequin, measures, type P3, PART } from '../src/render/mannequin.ts';

const SIZES = [
  ['adulte', 168, 92],
  ['enfant', 110, 58],
  ['bebe', 62, 42],
] as const;

/** Tour de la section du corps par le plan de u et v autour d'un point interieur, au premier passage de la peau. */
function girth(body: Body, [cx, cy, cz]: P3, u: P3, v: P3, parts?: number): number {
  const around: P3[] = [];
  for (let i = 0; i < 180; i++) {
    const [c, s] = [Math.cos((i * Math.PI) / 90), Math.sin((i * Math.PI) / 90)];
    const at = (r: number): P3 => [cx + r * (c * u[0] + s * v[0]), cy + r * (c * u[1] + s * v[1]), cz + r * (c * u[2] + s * v[2])];
    let out = 0.1;
    while (out < 60 && body.distance(...at(out), parts) < 0) out += 0.1;
    let low = out - 0.1;
    for (let k = 0; k < 12; k++) {
      const mid = (low + out) / 2;
      if (body.distance(...at(mid), parts) < 0) low = mid;
      else out = mid;
    }
    around.push(at(out));
  }
  return around.reduce((sum, p, i) => {
    const q = around[(i + 1) % around.length]!;
    return sum + Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  }, 0);
}

const X: P3 = [1, 0, 0];
const Z: P3 = [0, 0, 1];
const between = (a: P3, b: P3, t: number): P3 => [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])];

for (const [name, height, chest] of SIZES) {
  const m = measures(height, chest);
  const body = mannequin(m);
  const { at } = body;

  test(`mannequin ${name} : les tours sont ceux demandes`, (t) => {
    const near = (what: string, got: number, wanted: number): void => {
      t.diagnostic(`${what} : ${got.toFixed(1)} pour ${wanted.toFixed(1)}`);
      assert.ok(Math.abs(got / wanted - 1) < 0.04, `${what} : ${got} au lieu de ${wanted}`);
    };
    // La poitrine est le plus grand tour entre la taille et l'aisselle.
    let bust = 0;
    for (let y = at.waist; y < at.armpit - 0.012 * height; y += 0.004 * height) bust = Math.max(bust, girth(body, [0, y, 0], X, Z));
    near('poitrine', bust, m.chest);
    near('taille', girth(body, [0, at.waist, 0], X, Z), m.waist);
    near('hanches', girth(body, [0, at.hips, 0], X, Z), m.hips);
    near('front', girth(body, at.brow, X, Z), m.head);
    near('cou', girth(body, at.neck, X, Z), m.neck);
    const [s, w] = [at.shoulderLeft, at.wristLeft];
    const across: P3 = [(s[1] - w[1]) / m.arm, (w[0] - s[0]) / m.arm, 0];
    near('haut du bras', girth(body, between(s, w, 0.3), across, Z), m.upperArm);
    const arm = [0.3, 0.4, 0.5, 0.6, 0.7, 0.8].map((q) => girth(body, between(s, w, q), across, Z));
    assert.ok(arm.every((g, i) => i === 0 || g < arm[i - 1]!), `le bras s'affine jusqu'au poignet : ${arm}`);
    near('poignet', girth(body, w, across, Z), m.wrist);
    near('cheville', girth(body, at.ankleLeft, X, Z), m.ankle);
    near('longueur du bras', Math.hypot(w[0] - s[0], w[1] - s[1], w[2] - s[2]), m.arm);
    near('longueur du pied', Math.hypot(at.toeLeft[0] - at.heelLeft[0], at.toeLeft[2] - at.heelLeft[2]), m.foot);
  });

  test(`mannequin ${name} : reperes dedans, sur la peau, dehors`, () => {
    for (const p of [at.brow, at.neck, at.shoulderLeft, at.shoulderRight, at.wristLeft, at.wristRight, at.ankleLeft, at.ankleRight, at.thumbBaseLeft]) {
      assert.ok(body.distance(...p) < -0.2, `dedans : ${p}`);
    }
    for (const p of [at.crown, at.chin, at.handLeft, at.handRight, at.thumbLeft, at.thumbRight, at.heelLeft, at.heelRight, at.toeLeft, at.toeRight]) {
      assert.ok(Math.abs(body.distance(...p)) < 0.006 * height, `sur la peau : ${p}, ${body.distance(...p)}`);
    }
    assert.ok(body.distance(0, height + 5, 0) > 3);
    assert.ok(body.distance(0, -1, 0) > 0);
    // On passe entre les jambes sous l'entrejambe, et entre le bras et le torse sous l'aisselle.
    assert.ok(body.distance(0, 0.8 * at.ankleLeft[1] + 0.3 * at.hips, 0) > 0);
    assert.ok(at.hips < at.waist && at.waist < at.armpit && at.armpit < at.shoulderLeft[1]);
    let gap = -Infinity;
    for (let x = 0; x < at.wristLeft[0]; x += 0.1) gap = Math.max(gap, body.distance(x, at.armpit - 0.03 * height, at.shoulderLeft[2]));
    assert.ok(gap > 0 && gap < 0.1 * height);
  });
}

const adult = mannequin(measures(168, 92));

test('mannequin : une partie du corps a la fois', () => {
  const { at, distance } = adult;
  const [x, y, z] = between(at.shoulderLeft, at.wristLeft, 0.6);
  assert.ok(distance(x, y, z) < 0);
  assert.equal(distance(x, y, z, PART.armLeft), distance(-x, y, z, PART.armRight));
  assert.ok(distance(x, y, z, PART.armLeft) < 0);
  assert.ok(distance(x, y, z, PART.armRight) > 20);
  assert.ok(distance(x, y, z, PART.torso | PART.head | PART.legLeft | PART.handRight) > 2);
  assert.ok(distance(...at.thumbBaseLeft, PART.thumbLeft) < 0);
  assert.ok(distance(...at.thumbLeft, PART.handLeft) > 1);
  assert.ok(distance(...between(at.wristLeft, at.handLeft, 0.5), PART.handLeft) < 0);
  assert.equal(distance(0, 0, 0, 0), Infinity);
  // Toutes les parties : le meme corps que sans masque.
  const all = Object.values(PART).reduce((sum, p) => sum + p, 0);
  for (const p of [at.chin, at.wristRight, at.toeLeft]) assert.equal(distance(...p, all), distance(...p));
});

test('mannequin : mesures donnees, vitesse', (t) => {
  assert.equal(measures(168, 92, { wrist: 15 }).wrist, 15);
  assert.ok(measures(168, 120).waist > measures(168, 92).waist);
  const start = performance.now();
  const calls = 200_000;
  let sum = 0;
  for (let i = 0; i < calls; i++) sum += adult.distance((i % 80) - 40, 60 + (i % 97), (i % 31) - 15);
  const each = ((performance.now() - start) / calls) * 1000;
  t.diagnostic(`distance : ${each.toFixed(2)} us`);
  assert.ok(Number.isFinite(sum) && each < 5); // larges : la machine peut etre chargee
});
