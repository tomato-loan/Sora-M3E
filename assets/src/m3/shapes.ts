// M3 Expressive shape library, approximated as polar curves.
// Every shape is sampled at the same number of points, so any two clip-path polygons can be
// interpolated by the browser: a CSS transition on clip-path is a real shape morph.

const N = 72;

type Polar = (t: number) => number;

const cookie =
  (n: number, depth: number): Polar =>
  (t) =>
    1 - depth + depth * Math.cos(n * t);

const scallop =
  (n: number, depth: number, sharp = 1): Polar =>
  (t) =>
    1 - depth * Math.pow(Math.abs(Math.sin((n * t) / 2)), sharp);

const ellipse =
  (a: number, b: number): Polar =>
  (t) =>
    1 / Math.sqrt(Math.pow(Math.cos(t) / a, 2) + Math.pow(Math.sin(t) / b, 2));

const squircle =
  (p: number, a = 1, b = 1): Polar =>
  (t) =>
    Math.pow(Math.pow(Math.abs(Math.cos(t) / a), p) + Math.pow(Math.abs(Math.sin(t) / b), p), -1 / p);

const polygon =
  (n: number): Polar =>
  (t) => {
    const seg = (Math.PI * 2) / n;
    const u = (((t + Math.PI / 2) % seg) + seg) % seg;
    return Math.cos(Math.PI / n) / Math.cos(u - seg / 2);
  };

// Shapes with sharp corners are listed with a smoothing window (in samples) that rounds them.
export const SMOOTH: Partial<Record<string, number>> = { pentagon: 5, triangle: 6, gem: 4, square: 0, diamond: 5 };

export const SHAPES = {
  circle: () => 1,
  square: squircle(5),
  softSquare: squircle(3.2),
  slanted: (t: number) => squircle(4)(t + 0.18) * (1 + 0.06 * Math.sin(2 * t)),
  arch: (t: number) => (Math.sin(t) > 0 ? squircle(6)(t) : 1),
  oval: ellipse(1, 0.72),
  pill: squircle(2.4, 1, 0.6),
  pentagon: polygon(5),
  triangle: polygon(3),
  gem: polygon(6),
  diamond: (t: number) => polygon(4)(t + Math.PI / 4),
  sunny: cookie(8, 0.09),
  verySunny: scallop(8, 0.22, 0.7),
  cookie4: cookie(4, 0.12),
  cookie6: cookie(6, 0.1),
  cookie7: cookie(7, 0.09),
  cookie9: cookie(9, 0.08),
  cookie12: cookie(12, 0.06),
  clover4: scallop(4, 0.42, 3),
  clover8: scallop(8, 0.22, 2.6),
  burst: scallop(12, 0.26, 0.6),
  softBurst: cookie(10, 0.1),
  flower: scallop(6, 0.32, 3),
  puffy: cookie(5, 0.08),
  ghostish: (t: number) => (Math.sin(t) > 0 ? cookie(10, 0.07)(t) * squircle(3)(t) : 1),
} satisfies Record<string, Polar>;

export type ShapeName = keyof typeof SHAPES;

const cache: Partial<Record<string, string>> = {};

// clip-path polygon() for a shape, rotated by `turn` (0..1). Fills its box.
export const shapePolygon = (name: ShapeName, turn = 0): string => {
  const key = name + ":" + turn;
  const hit = cache[key];
  if (hit) return hit;
  const f = SHAPES[name] as Polar;
  const raw: [number, number][] = [];
  let max = 0;
  const M = N * 4;
  let rs: number[] = [];
  for (let i = 0; i < M; i++) rs.push(f((i / M) * Math.PI * 2 - Math.PI / 2));
  const w = (SMOOTH[name] ?? 0) * 4;
  if (w > 0) {
    const sm: number[] = [];
    for (let i = 0; i < M; i++) {
      let acc = 0;
      for (let k = -w; k <= w; k++) acc += rs[(i + k + M) % M];
      sm.push(acc / (2 * w + 1));
    }
    rs = sm;
  }
  for (let i = 0; i < N; i++) {
    const t = (i / N) * Math.PI * 2 - Math.PI / 2;
    const r = rs[i * 4];
    const a = t + turn * Math.PI * 2;
    const x = r * Math.cos(a);
    const y = r * Math.sin(a);
    max = Math.max(max, Math.abs(x), Math.abs(y));
    raw.push([x, y]);
  }
  const pts = raw.map(([x, y]) => `${(50 + (50 * x) / max).toFixed(2)}% ${(50 + (50 * y) / max).toFixed(2)}%`);
  return (cache[key] = `polygon(${pts.join(",")})`);
};

// The loading indicator's morph sequence (M3 Expressive LoadingIndicator).
export const LOADING_SEQUENCE: ShapeName[] = ["softBurst", "cookie9", "pentagon", "pill", "sunny", "cookie4", "oval"];
