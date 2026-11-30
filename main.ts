// Entry point: solves every cube under /input/<id>/cube.txt and writes
// /output/<id>/solution.txt. Deterministic: solver.mjs budgets its search by
// node counts only (no clock, no randomness). Local run on the practice set:
//   MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { applyMoves, cubeFromFacelets, initTables, isSolved, moveName, solveBest, solveCube } from './solver.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Deterministic per-cube node budgets (split across the cube and its inverse).
const BUDGET_EACH = 30000000;

initTables();
for (const id of readdirSync(I).sort()) {
  const cube = cubeFromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  let { moves } = solveBest(cube, BUDGET_EACH);
  if (moves === null || !isSolved(applyMoves(cube, moves))) {
    // Safety net (never expected): retry with a much larger budget.
    moves = solveCube(cube, 60000000).moves;
  }
  if (moves === null) throw new Error(`no solution found for ${id}`);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), moves.map(moveName).join(' ') + '\n');
}
