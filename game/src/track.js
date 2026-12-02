// Ember Ridge GP — track geometry.
// A closed loop built from control points with a Catmull-Rom spline.
// Pure math: no DOM, testable in Node.

export const WORLD_W = 2600;
export const WORLD_H = 1700;
export const TRACK_HALF = 58; // half-width of the asphalt in px
export const GATE_COUNT = 8;

// Control points of the Ember Ridge Circuit: a loop with a hairpin,
// an S-bend and a long back straight. Coordinates in world space.
const CONTROL = [
  [420, 1210],
  [390, 690],
  [640, 410],
  [1160, 310],
  [1640, 370],
  [2140, 310],
  [2320, 690],
  [2100, 950],
  [2240, 1330],
  [1760, 1470],
  [1400, 1270],
  [1240, 1470],
  [880, 1450],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Sample the closed spline into N evenly-ish points with heading per point.
export function buildTrack(samples = 480) {
  const n = CONTROL.length;
  const pts = [];
  const per = samples / n;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    const count = Math.round(per);
    for (let j = 0; j < count; j++) {
      pts.push(catmullRom(p0, p1, p2, p3, j / count));
    }
  }
  // Heading per sample (from neighbours).
  const out = pts.map((p, i) => {
    const a = pts[(i - 1 + pts.length) % pts.length];
    const b = pts[(i + 1) % pts.length];
    return { x: p[0], y: p[1], angle: Math.atan2(b[1] - a[1], b[0] - a[0]) };
  });
  return out;
}

// Nearest sample index to (x, y) — brute force is fine at 480 samples.
export function nearestIndex(track, x, y) {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < track.length; i++) {
    const dx = track[i].x - x;
    const dy = track[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

export function onTrack(track, x, y) {
  return nearestIndex(track, x, y).dist <= TRACK_HALF;
}

// Gate positions: evenly spaced sample indices around the loop.
// Gate 0 is the start/finish line.
export function gateIndices(track) {
  const gates = [];
  for (let g = 0; g < GATE_COUNT; g++) {
    gates.push(Math.floor((g * track.length) / GATE_COUNT));
  }
  return gates;
}

// Signed progress along the loop between two sample indices.
export function progressDelta(track, from, to) {
  const n = track.length;
  let d = (to - from) % n;
  if (d < 0) d += n;
  if (d > n / 2) d -= n;
  return d;
}
