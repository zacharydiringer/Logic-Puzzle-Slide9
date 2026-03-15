"""
Slide Nine Puzzle Generator
============================
Grid layout (3 rows x 3 cols), 0-indexed flat array:
  [0][1][2]   → row 0: goal [1, 2, 3]
  [3][4][5]   → row 1: goal [4, 5, 6]
  [6][7][8]   → row 2: goal [7, 8, 9*]

  * Cell 8 is intentionally blank in the goal state (represented as 0).
    The blank can start anywhere; 0 represents the empty cell.

Goal state: (1, 2, 3, 4, 5, 6, 7, 8, 0)

Moves: slide a tile INTO the blank cell. Equivalent to swapping
the blank with any of its grid-adjacent neighbours (no diagonals).

Solvability: exactly half of the 9! = 362,880 permutations are
reachable from the goal. BFS from goal labels all reachable states,
so unsolvable states are naturally excluded.
"""

import sqlite3
import json
import time
from collections import deque
from datetime import date, timedelta

# ── Constants ──────────────────────────────────────────────────────────────
GOAL      = (1, 2, 3, 4, 5, 6, 7, 8, 0)
MIN_MOVES = 5
GRID_COLS = 3
GRID_ROWS = 3

# Precompute neighbours for each cell index (blank can slide to any neighbour)
def build_neighbours():
    nbrs = {}
    for i in range(9):
        row, col = divmod(i, GRID_COLS)
        adj = []
        if row > 0: adj.append(i - GRID_COLS)  # up
        if row < GRID_ROWS - 1: adj.append(i + GRID_COLS)  # down
        if col > 0: adj.append(i - 1)           # left
        if col < GRID_COLS - 1: adj.append(i + 1)  # right
        nbrs[i] = adj
    return nbrs

NEIGHBOURS = build_neighbours()

# ── BFS from goal — labels every reachable state in one pass ───────────────
def bfs_all_from_goal() -> dict:
    """
    Single BFS outward from GOAL.
    Returns {state_tuple: min_moves} for every reachable permutation.
    This is O(9!/2) — roughly 181,440 states — and runs in well under
    a second, far faster than 362,880 individual BFS calls.
    """
    print("  Running single BFS from goal state...", flush=True)
    t0 = time.time()
    distances = {GOAL: 0}
    queue = deque([GOAL])
    visited = 0

    while queue:
        state = queue.popleft()
        blank = state.index(0)
        d     = distances[state]
        visited += 1

        if visited % 20000 == 0:
            print(f"    BFS progress: {visited:,} states explored, "
                  f"queue size: {len(queue):,}", flush=True)

        for nbr_idx in NEIGHBOURS[blank]:
            lst         = list(state)
            lst[blank], lst[nbr_idx] = lst[nbr_idx], lst[blank]
            neighbour   = tuple(lst)
            if neighbour not in distances:
                distances[neighbour] = d + 1
                queue.append(neighbour)

    elapsed = time.time() - t0
    print(f"  BFS complete: {len(distances):,} reachable states in {elapsed:.2f}s",
          flush=True)
    return distances

# ── Filter and build puzzle list ───────────────────────────────────────────
def build_puzzles(distances: dict) -> list[dict]:
    print(f"\nFiltering puzzles (minimum {MIN_MOVES} moves)...", flush=True)
    puzzles = []
    skipped_easy   = 0
    skipped_goal   = 0

    for state, moves in distances.items():
        if state == GOAL:
            skipped_goal += 1
            continue
        if moves < MIN_MOVES:
            skipped_easy += 1
            continue
        puzzles.append({"board": list(state), "min_moves": moves})

    puzzles.sort(key=lambda x: x["min_moves"])

    print(f"  Total reachable states  : {len(distances):,}")
    print(f"  Skipped (goal state)    : {skipped_goal}")
    print(f"  Skipped (< {MIN_MOVES} moves)  : {skipped_easy:,}")
    print(f"  Valid puzzles           : {len(puzzles):,}", flush=True)
    return puzzles

# ── Assign dates by equal 1/7 percentile buckets ──────────────────────────
# Day of week: 0=Mon ... 6=Sun, Monday easiest → Sunday hardest
def assign_dates(puzzles: list[dict]) -> list[dict]:
    print("\nAssigning dates by difficulty percentile...", flush=True)
    n           = len(puzzles)
    bucket_size = n // 7
    remainder   = n % 7  # distribute leftover to harder days

    # Build 7 equal (or near-equal) buckets, already sorted by min_moves
    buckets = []
    idx = 0
    for b in range(7):
        extra = 1 if b >= (7 - remainder) else 0
        size  = bucket_size + extra
        buckets.append(puzzles[idx: idx + size])
        idx += size

    days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    print(f"\n  {'Day':<6} {'Count':>7} {'Min Moves':>10} {'Max Moves':>10}")
    print(f"  {'-'*37}")
    for day in range(7):
        b = buckets[day]
        print(f"  {days[day]:<6} {len(b):>7,} "
              f"{b[0]['min_moves']:>10} {b[-1]['min_moves']:>10}", flush=True)

    # Assign dates starting from today, cycling Mon→Sun
    today        = date.today()
    assigned     = []
    day_counters = {i: 0 for i in range(7)}
    current_date = today

    print("\n  Assigning calendar dates...", flush=True)
    while True:
        weekday = current_date.weekday()  # 0=Mon ... 6=Sun
        bucket  = buckets[weekday]
        i       = day_counters[weekday]
        if i >= len(bucket):
            break
        puzzle = bucket[i].copy()
        puzzle["date"]    = current_date.isoformat()  # YYYY-MM-DD
        puzzle["weekday"] = weekday
        assigned.append(puzzle)
        day_counters[weekday] += 1
        current_date += timedelta(days=1)

    total_weeks = len(assigned) // 7
    print(f"  Total puzzles assigned  : {len(assigned):,}")
    print(f"  Coverage                : ~{total_weeks} weeks "
          f"({total_weeks / 52:.1f} years)", flush=True)
    return assigned

# ── SQLite ─────────────────────────────────────────────────────────────────
def init_db(conn: sqlite3.Connection):
    conn.execute("""
        CREATE TABLE IF NOT EXISTS puzzles (
            id        INTEGER PRIMARY KEY AUTOINCREMENT,
            date      TEXT    UNIQUE NOT NULL,
            weekday   INTEGER NOT NULL,
            min_moves INTEGER NOT NULL,
            cell_0    INTEGER NOT NULL,
            cell_1    INTEGER NOT NULL,
            cell_2    INTEGER NOT NULL,
            cell_3    INTEGER NOT NULL,
            cell_4    INTEGER NOT NULL,
            cell_5    INTEGER NOT NULL,
            cell_6    INTEGER NOT NULL,
            cell_7    INTEGER NOT NULL,
            cell_8    INTEGER NOT NULL
        )
    """)
    conn.commit()

def insert_puzzles(conn: sqlite3.Connection, puzzles: list[dict]):
    rows = [
        (p["date"], p["weekday"], p["min_moves"], *p["board"])
        for p in puzzles
    ]
    conn.executemany("""
        INSERT OR IGNORE INTO puzzles
        (date, weekday, min_moves,
         cell_0, cell_1, cell_2, cell_3, cell_4,
         cell_5, cell_6, cell_7, cell_8)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, rows)
    conn.commit()

# ── Main ───────────────────────────────────────────────────────────────────
def main():
    print("=" * 50)
    print("  Slide Nine — Puzzle Generator")
    print("=" * 50, flush=True)
    t_total = time.time()

    # 1. BFS from goal to label all reachable states
    print("\n[1/4] BFS traversal", flush=True)
    distances = bfs_all_from_goal()

    # 2. Filter by minimum move threshold
    print("\n[2/4] Building puzzle pool", flush=True)
    puzzles = build_puzzles(distances)

    # 3. Assign dates by percentile difficulty
    print("\n[3/4] Date assignment", flush=True)
    puzzles_with_dates = assign_dates(puzzles)

    # 4. Persist to SQLite + JSON
    print("\n[4/4] Writing output files", flush=True)

    # SQLite
    db_path = "slide9.db"
    print(f"  Writing {db_path}...", flush=True)
    conn = sqlite3.connect(db_path)
    init_db(conn)
    insert_puzzles(conn, puzzles_with_dates)

    # Sanity check query
    cursor = conn.execute("""
        SELECT weekday, COUNT(*), MIN(min_moves), MAX(min_moves), ROUND(AVG(min_moves),1)
        FROM puzzles
        GROUP BY weekday
        ORDER BY weekday
    """)
    days = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"]
    print(f"\n  DB summary:")
    print(f"  {'Day':<6} {'Count':>7} {'Min':>6} {'Max':>6} {'Avg':>6}")
    print(f"  {'-'*33}")
    for row in cursor.fetchall():
        wd, cnt, mn, mx, avg = row
        print(f"  {days[wd]:<6} {cnt:>7,} {mn:>6} {mx:>6} {avg:>6}", flush=True)
    conn.close()

    # JSON
    json_path = "slide9.json"
    print(f"\n  Writing {json_path}...", flush=True)
    json_output = [
        {
            "date":      p["date"],       # YYYY-MM-DD
            "min_moves": p["min_moves"],
            "board":     p["board"],      # 9 elements, 0 = blank cell
        }
        for p in puzzles_with_dates
    ]
    with open(json_path, "w") as f:
        json.dump(json_output, f, indent=2)
    print(f"  {json_path} written ({len(json_output):,} puzzles)", flush=True)

    print(f"\n{'='*50}")
    print(f"  Done in {time.time() - t_total:.2f}s")
    print(f"  slide9.db and slide9.json are ready.")
    print(f"{'='*50}", flush=True)

if __name__ == "__main__":
    main()