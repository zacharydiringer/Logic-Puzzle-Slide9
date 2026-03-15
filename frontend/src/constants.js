export const GOAL = [1, 2, 3, 4, 5, 6, 7, 8, 0]; // 0 = blank cell

export const GRID_SIZE = 3;

// Precompute valid slide targets for each cell index.
// A tile can slide INTO the blank if it is orthogonally adjacent to it.
// Equivalently: blank can swap with any orthogonal neighbour.
export const NEIGHBOURS = (() => {
  const nbrs = {};
  for (let i = 0; i < 9; i++) {
    const row = Math.floor(i / GRID_SIZE);
    const col = i % GRID_SIZE;
    const adj = [];
    if (row > 0)                adj.push(i - GRID_SIZE); // up
    if (row < GRID_SIZE - 1)    adj.push(i + GRID_SIZE); // down
    if (col > 0)                adj.push(i - 1);         // left
    if (col < GRID_SIZE - 1)    adj.push(i + 1);         // right
    nbrs[i] = adj;
  }
  return nbrs;
})();

export const DAYS = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];