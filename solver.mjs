// Two-phase Rubik's Cube solver (Kociemba's algorithm), written from scratch for
// rubiks-cube-solver-01. Deterministic: the search is budgeted by node counts only.
// It never reads the clock, the environment, or any randomness.
//
// Cube model: corners URF UFL ULB UBR DFR DLF DBL DRB (0..7), edges
// UR UF UL UB DR DF DL DB FR FL BL BR (0..11). A state is cp/co/ep/eo arrays.
// Move m = face*3 + power, faces U R F D L B = 0..5, power 0/1/2 = quarter/half/counter-quarter.
//
// Coordinates:
//   phase 1: twist (2187), flip (2048), slice (495: positions of the FR FL BL BR edges)
//   phase 2: cornerPerm (40320), udEdgePerm (40320), slicePerm (24)
// Pruning tables (BFS distances): slice x twist, slice x flip, slicePerm x cornerPerm,
// slicePerm x udEdgePerm. All tables are generated at startup; nothing is shipped as data.

export const FACE_NAMES = 'URFDLB';
export const moveName = (m) => FACE_NAMES[(m / 3) | 0] + ['', '2', "'"][m % 3];

// The six clockwise quarter turns as cubie permutations. Applying move X to state S:
//   newCp[i] = S.cp[X.cp[i]], newCo[i] = (S.co[X.cp[i]] + X.co[i]) % 3, likewise for edges.
const BASIC = [
  // U
  { cp: [3, 0, 1, 2, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // R
  { cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2], ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // F
  { cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0], ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  // D
  { cp: [0, 1, 2, 3, 5, 6, 7, 4], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // L
  { cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 1, 2, 0, 0, 2, 1, 0], ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // B
  { cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 1, 2, 0, 0, 2, 1], ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
];

// Full 18 moves as composed cubie perms (quarter applied 1, 2 or 3 times).
const MOVES18 = [];
for (let f = 0; f < 6; f++) {
  let cur = { cp: [0, 1, 2, 3, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
  for (let p = 0; p < 3; p++) {
    cur = multiply(cur, BASIC[f]);
    MOVES18.push(cur);
  }
}

function multiply(a, b) {
  const cp = new Array(8), co = new Array(8), ep = new Array(12), eo = new Array(12);
  for (let i = 0; i < 8; i++) { const s = b.cp[i]; cp[i] = a.cp[s]; co[i] = (a.co[s] + b.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { const s = b.ep[i]; ep[i] = a.ep[s]; eo[i] = (a.eo[s] + b.eo[i]) % 2; }
  return { cp, co, ep, eo };
}

export function solvedCube() {
  return { cp: [0, 1, 2, 3, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
}

export function applyMoves(cube, moves) {
  let c = { cp: cube.cp.slice(), co: cube.co.slice(), ep: cube.ep.slice(), eo: cube.eo.slice() };
  for (const m of moves) c = multiply(c, MOVES18[m]);
  return c;
}

export function isSolved(c) {
  for (let i = 0; i < 8; i++) if (c.cp[i] !== i || c.co[i] !== 0) return false;
  for (let i = 0; i < 12; i++) if (c.ep[i] !== i || c.eo[i] !== 0) return false;
  return true;
}

export function invertCube(c) {
  const cp = new Array(8), co = new Array(8), ep = new Array(12), eo = new Array(12);
  for (let i = 0; i < 8; i++) { cp[c.cp[i]] = i; co[c.cp[i]] = (3 - c.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { ep[c.ep[i]] = i; eo[c.ep[i]] = c.eo[i]; }
  return { cp, co, ep, eo };
}

export function invertMoves(moves) {
  const out = [];
  for (let i = moves.length - 1; i >= 0; i--) {
    const m = moves[i];
    out.push(((m / 3) | 0) * 3 + (2 - (m % 3)));
  }
  return out;
}

// ---------------------------------------------------------------- facelet strings
// Facelet index = face*9 + position (0..8, row by row as the face is seen from outside,
// faces in the order U R F D L B). Corner/edge positions list their facelets with the
// U/D facelet first (corners) resp. the primary facelet first (edges).

const CORNER_FACELET = [
  [8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11],
  [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51],
];
const EDGE_FACELET = [
  [5, 10], [7, 19], [3, 37], [1, 46],
  [32, 16], [28, 25], [30, 43], [34, 52],
  [23, 12], [21, 41], [50, 39], [48, 14],
];
const CORNER_COLORS = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLORS = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

export function cubeFromFacelets(s) {
  if (typeof s !== 'string' || s.length !== 54) return null;
  const c = solvedCube();
  const seenC = new Set(), seenE = new Set();
  for (let i = 0; i < 8; i++) {
    const f = CORNER_FACELET[i];
    let ori = 0;
    while (ori < 3 && s[f[ori]] !== 'U' && s[f[ori]] !== 'D') ori++;
    if (ori === 3) return null;
    const key = s[f[ori]] + s[f[(ori + 1) % 3]] + s[f[(ori + 2) % 3]];
    const j = CORNER_COLORS.indexOf(key);
    if (j < 0 || seenC.has(j)) return null;
    seenC.add(j);
    c.cp[i] = j;
    c.co[i] = ori;
  }
  for (let i = 0; i < 12; i++) {
    const f = EDGE_FACELET[i];
    let j = EDGE_COLORS.indexOf(s[f[0]] + s[f[1]]);
    let o = 0;
    if (j < 0) { j = EDGE_COLORS.indexOf(s[f[1]] + s[f[0]]); o = 1; }
    if (j < 0 || seenE.has(j)) return null;
    seenE.add(j);
    c.ep[i] = j;
    c.eo[i] = o;
  }
  return c;
}

export function cubeToFacelets(c) {
  const out = new Array(54);
  for (let i = 0; i < 6; i++) out[9 * i + 4] = FACE_NAMES[i];
  for (let i = 0; i < 8; i++) for (let n = 0; n < 3; n++) out[CORNER_FACELET[i][(n + c.co[i]) % 3]] = CORNER_COLORS[c.cp[i]][n];
  for (let i = 0; i < 12; i++) for (let n = 0; n < 2; n++) out[EDGE_FACELET[i][(n + c.eo[i]) % 2]] = EDGE_COLORS[c.ep[i]][n];
  return out.join('');
}

// ---------------------------------------------------------------- coordinates

const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320, 362880, 3628800, 39916800, 479001600];
const CNK = [];
for (let n = 0; n <= 12; n++) { CNK.push([]); for (let k = 0; k <= 12; k++) CNK[n].push(k > n ? 0 : FACT[n] / (FACT[k] * FACT[n - k])); }

function twistGet(co) { let v = 0; for (let i = 0; i < 7; i++) v = v * 3 + co[i]; return v; }
function twistSet(v, co) {
  let sum = 0;
  for (let i = 6; i >= 0; i--) { co[i] = v % 3; sum += co[i]; v = (v / 3) | 0; }
  co[7] = (3 - (sum % 3)) % 3;
}
function flipGet(eo) { let v = 0; for (let i = 0; i < 11; i++) v = v * 2 + eo[i]; return v; }
function flipSet(v, eo) {
  let sum = 0;
  for (let i = 10; i >= 0; i--) { eo[i] = v % 2; sum += eo[i]; v = (v / 2) | 0; }
  eo[11] = (2 - (sum % 2)) % 2;
}
// Slice coordinate: which 4 of the 12 edge positions hold the slice edges (8..11).
// Encoded so the solved position (8,9,10,11) is 0.
function sliceGet(ep) {
  let s = 0, k = 0;
  for (let i = 0; i < 12; i++) if (ep[i] >= 8) { s += CNK[i][k + 1]; k++; }
  return 494 - s;
}
function slicePositions(idx) {
  let s = 494 - idx;
  const pos = [0, 0, 0, 0];
  for (let k = 4; k >= 1; k--) {
    let p = k - 1;
    while (CNK[p + 1][k] <= s) p++;
    pos[k - 1] = p;
    s -= CNK[p][k];
  }
  return pos;
}
function sliceSet(idx, ep) {
  const pos = slicePositions(idx);
  const inSlice = new Array(12).fill(false);
  for (const p of pos) inSlice[p] = true;
  let a = 0, b = 8;
  for (let i = 0; i < 12; i++) ep[i] = inSlice[i] ? b++ : a++;
}
function permGetRange(p, start, n, sub) {
  let v = 0;
  for (let i = 0; i < n; i++) {
    let cnt = 0;
    const pi = p[start + i] - sub;
    for (let j = i + 1; j < n; j++) if (p[start + j] - sub < pi) cnt++;
    v += cnt * FACT[n - 1 - i];
  }
  return v;
}
function permGet(p, n) {
  let v = 0;
  for (let i = 0; i < n; i++) {
    let cnt = 0;
    for (let j = i + 1; j < n; j++) if (p[j] < p[i]) cnt++;
    v += cnt * FACT[n - 1 - i];
  }
  return v;
}
function permSet(v, n, out) {
  const avail = [];
  for (let i = 0; i < n; i++) avail.push(i);
  for (let i = 0; i < n; i++) {
    const f = FACT[n - 1 - i];
    const k = (v / f) | 0;
    v -= k * f;
    out[i] = avail.splice(k, 1)[0];
  }
}

// Phase-2 moves (the subgroup <U, D, R2, F2, L2, B2>), as move numbers.
const PHASE2_MOVES = [0, 1, 2, 9, 10, 11, 4, 7, 13, 16];

// Allowed next moves after a move of face `last` (6 = none yet): never the same face
// twice, and opposite faces only in the order U D, R L, F B (they commute).
function nextMoves(last, pool) {
  const out = [];
  for (const m of pool) {
    const f = (m / 3) | 0;
    if (last !== 6 && (f === last || f === last - 3)) continue;
    out.push(m);
  }
  return out;
}
const ALL18 = Array.from({ length: 18 }, (_, i) => i);
const NEXT1 = [];
const NEXT2 = []; // lists of indices into PHASE2_MOVES
for (let last = 0; last <= 6; last++) {
  NEXT1.push(nextMoves(last, ALL18));
  NEXT2.push(nextMoves(last, PHASE2_MOVES).map((m) => PHASE2_MOVES.indexOf(m)));
}

// ---------------------------------------------------------------- tables

const N_TWIST = 2187, N_FLIP = 2048, N_SLICE = 495, N_PERM8 = 40320, N_PERM4 = 24;
let twistMove, flipMove, sliceMove, cornerMove, udEdgeMove, slicePermMove;
let pruneSliceTwist, pruneSliceFlip, pruneCorner, pruneEdge;
let tablesReady = false;

function bfs(size, neighbors) {
  const dist = new Uint8Array(size).fill(255);
  const queue = new Int32Array(size);
  dist[0] = 0;
  queue[0] = 0;
  let head = 0, tail = 1;
  while (head < tail) {
    const cur = queue[head++];
    const d = dist[cur] + 1;
    neighbors(cur, (nxt) => {
      if (dist[nxt] === 255) { dist[nxt] = d; queue[tail++] = nxt; }
    });
  }
  return dist;
}

export function initTables() {
  if (tablesReady) return;
  // Phase-1 move tables.
  twistMove = new Int32Array(N_TWIST * 18);
  flipMove = new Int32Array(N_FLIP * 18);
  sliceMove = new Int32Array(N_SLICE * 18);
  {
    const co = new Array(8), eo = new Array(12), ep = new Array(12);
    const co2 = new Array(8), eo2 = new Array(12), ep2 = new Array(12);
    for (let v = 0; v < N_TWIST; v++) {
      twistSet(v, co);
      for (let m = 0; m < 18; m++) {
        const mv = MOVES18[m];
        for (let i = 0; i < 8; i++) co2[i] = (co[mv.cp[i]] + mv.co[i]) % 3;
        twistMove[v * 18 + m] = twistGet(co2);
      }
    }
    for (let v = 0; v < N_FLIP; v++) {
      flipSet(v, eo);
      for (let m = 0; m < 18; m++) {
        const mv = MOVES18[m];
        for (let i = 0; i < 12; i++) eo2[i] = (eo[mv.ep[i]] + mv.eo[i]) % 2;
        flipMove[v * 18 + m] = flipGet(eo2);
      }
    }
    for (let v = 0; v < N_SLICE; v++) {
      sliceSet(v, ep);
      for (let m = 0; m < 18; m++) {
        const mv = MOVES18[m];
        for (let i = 0; i < 12; i++) ep2[i] = ep[mv.ep[i]];
        sliceMove[v * 18 + m] = sliceGet(ep2);
      }
    }
  }
  // Phase-2 move tables (10 moves each, indexed by position in PHASE2_MOVES).
  cornerMove = new Uint16Array(N_PERM8 * 10);
  udEdgeMove = new Uint16Array(N_PERM8 * 10);
  slicePermMove = new Uint8Array(N_PERM4 * 10);
  {
    const p = new Array(8), q = new Array(8);
    for (let v = 0; v < N_PERM8; v++) {
      permSet(v, 8, p);
      for (let k = 0; k < 10; k++) {
        const mv = MOVES18[PHASE2_MOVES[k]];
        for (let i = 0; i < 8; i++) q[i] = p[mv.cp[i]];
        cornerMove[v * 10 + k] = permGet(q, 8);
        for (let i = 0; i < 8; i++) q[i] = p[mv.ep[i]];
        udEdgeMove[v * 10 + k] = permGet(q, 8);
      }
    }
    const p4 = new Array(4), q4 = new Array(4);
    for (let v = 0; v < N_PERM4; v++) {
      permSet(v, 4, p4);
      for (let k = 0; k < 10; k++) {
        const mv = MOVES18[PHASE2_MOVES[k]];
        for (let i = 0; i < 4; i++) q4[i] = p4[mv.ep[8 + i] - 8];
        slicePermMove[v * 10 + k] = permGet(q4, 4);
      }
    }
  }
  // Pruning tables.
  pruneSliceTwist = bfs(N_TWIST * N_SLICE, (cur, emit) => {
    const twist = (cur / N_SLICE) | 0, slice = cur % N_SLICE;
    for (let m = 0; m < 18; m++) emit(twistMove[twist * 18 + m] * N_SLICE + sliceMove[slice * 18 + m]);
  });
  pruneSliceFlip = bfs(N_FLIP * N_SLICE, (cur, emit) => {
    const flip = (cur / N_SLICE) | 0, slice = cur % N_SLICE;
    for (let m = 0; m < 18; m++) emit(flipMove[flip * 18 + m] * N_SLICE + sliceMove[slice * 18 + m]);
  });
  pruneCorner = bfs(N_PERM8 * N_PERM4, (cur, emit) => {
    const cp = (cur / N_PERM4) | 0, sp = cur % N_PERM4;
    for (let k = 0; k < 10; k++) emit(cornerMove[cp * 10 + k] * N_PERM4 + slicePermMove[sp * 10 + k]);
  });
  pruneEdge = bfs(N_PERM8 * N_PERM4, (cur, emit) => {
    const ep = (cur / N_PERM4) | 0, sp = cur % N_PERM4;
    for (let k = 0; k < 10; k++) emit(udEdgeMove[ep * 10 + k] * N_PERM4 + slicePermMove[sp * 10 + k]);
  });
  tablesReady = true;
}

// ---------------------------------------------------------------- search

function simplify(moves) {
  // Merge adjacent turns of the same face (quarter units 1,2,3 mod 4), repeatedly.
  let cur = moves.slice();
  for (;;) {
    const out = [];
    let changed = false;
    for (const m of cur) {
      const f = (m / 3) | 0, u = (m % 3) + 1;
      if (out.length > 0 && ((out[out.length - 1] / 3) | 0) === f) {
        const prevU = (out[out.length - 1] % 3) + 1;
        const sum = (prevU + u) % 4;
        out.pop();
        if (sum !== 0) out.push(f * 3 + (sum - 1));
        changed = true;
      } else {
        out.push(m);
      }
    }
    cur = out;
    if (!changed) return cur;
  }
}

/**
 * Solve `cube` with a deterministic node budget. Returns {moves, nodes} where moves is
 * the shortest solution found within the budget (null if none was found).
 *
 * Phase 1 is iterative deepening over the depth at which the cube enters the subgroup
 * <U, D, R2, F2, L2, B2>; every entry immediately gets an optimal phase-2 attempt
 * (iterative deepening from its lower bound, with a transposition table memoising
 * proven failures). The incumbent length prunes both phases.
 */
export function solveCube(cube, nodeBudget, maxD1 = 12, bestLenInit = 31) {
  initTables();
  if (isSolved(cube)) return { moves: [], nodes: 0 };
  const flip0 = flipGet(cube.eo), twist0 = twistGet(cube.co), slice0 = sliceGet(cube.ep);
  const lb1 = Math.max(pruneSliceFlip[flip0 * N_SLICE + slice0], pruneSliceTwist[twist0 * N_SLICE + slice0]);

  let nodes = 0;
  let aborted = false;
  let best = null;
  let bestLen = bestLenInit; // only solutions strictly shorter than this are kept
  const path1 = new Int8Array(24);
  const path2 = new Int8Array(24);
  const memo2 = new Map(); // phase-2 transpositions: state+last -> largest togo proven unsolvable

  const dist2 = (cp, ep, sp) => Math.max(pruneCorner[cp * N_PERM4 + sp], pruneEdge[ep * N_PERM4 + sp]);

  let solLen2 = 0;
  function phase2(depth, togo, cp, ep, sp, last) {
    if (++nodes > nodeBudget) { aborted = true; return false; }
    if (cp === 0 && ep === 0 && sp === 0) { solLen2 = depth; return true; }
    if (togo === 0) return false;
    if (dist2(cp, ep, sp) > togo) return false;
    const key = ((cp * N_PERM8 + ep) * N_PERM4 + sp) * 7 + last;
    const failed = memo2.get(key);
    if (failed !== undefined && failed >= togo) return false;
    const next = NEXT2[last];
    for (let i = 0; i < next.length; i++) {
      const k = next[i];
      const m = PHASE2_MOVES[k];
      path2[depth] = m;
      if (phase2(depth + 1, togo - 1, cornerMove[cp * 10 + k], udEdgeMove[ep * 10 + k], slicePermMove[sp * 10 + k], (m / 3) | 0)) return true;
      if (aborted) return false;
    }
    if (memo2.size > 4000000) memo2.clear();
    if (failed === undefined || togo > failed) memo2.set(key, togo);
    return false;
  }

  // Preallocated cubie levels for reconstructing the state after a phase-1 prefix.
  const levels = [];
  for (let d = 0; d <= 24; d++) levels.push({ cp: new Array(8), co: new Array(8), ep: new Array(12), eo: new Array(12) });
  levels[0].cp = cube.cp.slice(); levels[0].co = cube.co.slice(); levels[0].ep = cube.ep.slice(); levels[0].eo = cube.eo.slice();
  function applyInto(src, mv, dst) {
    for (let i = 0; i < 8; i++) { const s2 = mv.cp[i]; dst.cp[i] = src.cp[s2]; dst.co[i] = (src.co[s2] + mv.co[i]) % 3; }
    for (let i = 0; i < 12; i++) { const s2 = mv.ep[i]; dst.ep[i] = src.ep[s2]; dst.eo[i] = (src.eo[s2] + mv.eo[i]) % 2; }
  }

  function tryPhase2(d1) {
    // Reconstruct the cubie state after the phase-1 prefix and read phase-2 coordinates.
    let c = levels[0];
    for (let i = 0; i < d1; i++) { applyInto(c, MOVES18[path1[i]], levels[i + 1]); c = levels[i + 1]; }
    const cp = permGet(c.cp, 8);
    const ep = permGetRange(c.ep, 0, 8, 0);
    const sp = permGetRange(c.ep, 8, 4, 8);
    const lb2 = dist2(cp, ep, sp);
    for (let d2 = lb2; d1 + d2 < bestLen; d2++) {
      if (phase2(0, d2, cp, ep, sp, 6)) {
        const sol = simplify([...path1.subarray(0, d1), ...path2.subarray(0, solLen2)]);
        if (sol.length < bestLen) { best = sol; bestLen = sol.length; }
        return;
      }
      if (aborted) return;
    }
  }

  function phase1(depth, togo, flip, twist, slice, last) {
    if (++nodes > nodeBudget) { aborted = true; return; }
    if (togo === 0) {
      if (flip === 0 && twist === 0 && slice === 0) tryPhase2(depth);
      return;
    }
    if (Math.max(pruneSliceFlip[flip * N_SLICE + slice], pruneSliceTwist[twist * N_SLICE + slice]) > togo) return;
    const next = NEXT1[last];
    for (let i = 0; i < next.length; i++) {
      const m = next[i];
      path1[depth] = m;
      phase1(depth + 1, togo - 1, flipMove[flip * 18 + m], twistMove[twist * 18 + m], sliceMove[slice * 18 + m], (m / 3) | 0);
      if (aborted) return;
    }
  }

  for (let d1 = lb1; d1 <= maxD1 && d1 < bestLen && !aborted; d1++) {
    phase1(0, d1, flip0, twist0, slice0, 6);
  }
  return { moves: best, nodes };
}

/** Solve the cube and its inverse, keeping the shorter result. The second attempt
 * only keeps solutions shorter than the first one's. */
export function solveBest(cube, budgetEach, maxD1 = 12) {
  const a = solveCube(cube, budgetEach, maxD1, 31);
  let best = a.moves;
  let nodes = a.nodes;
  const b = solveCube(invertCube(cube), budgetEach, maxD1, best === null ? 31 : best.length);
  nodes += b.nodes;
  if (b.moves !== null) {
    const cand = invertMoves(b.moves);
    if (best === null || cand.length < best.length) best = cand;
  }
  return { moves: best, nodes };
}
