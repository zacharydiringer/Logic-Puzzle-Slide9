import { GOAL, NEIGHBOURS } from "../constants";

/** Returns true if the board matches the goal state. */
export const isSolved = (board) => board.every((v, i) => v === GOAL[i]);

/** Returns the index of the blank cell (value 0). */
export const blankIndex = (board) => board.indexOf(0);

/**
 * Returns true if tileIdx is a valid slide target —
 * i.e. it is orthogonally adjacent to the blank cell.
 */
export const canSlide = (board, tileIdx) => {
  const blank = blankIndex(board);
  return NEIGHBOURS[blank].includes(tileIdx);
};

/**
 * Returns a new board with the tile at tileIdx slid into the blank.
 * Caller should verify canSlide first.
 */
export const slideInto = (board, tileIdx) => {
  const blank = blankIndex(board);
  const next  = [...board];
  [next[blank], next[tileIdx]] = [next[tileIdx], next[blank]];
  return next;
};

/** Efficiency: how close to par. Capped at 100%. */
export const calcEfficiency = (moves, par) =>
  moves > 0 ? Math.min(100, Math.round((par / moves) * 100)) : 100;