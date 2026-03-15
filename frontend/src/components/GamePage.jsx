import { useState, useEffect, useRef, useCallback } from "react";
import { s, C } from "../styles/theme";
import { fmtTime, formatDisplayDate, todayStr } from "../utils/dateUtils";
import { canSlide, slideInto, isSolved, blankIndex, calcEfficiency } from "../utils/gameUtils";
import { saveState } from "../utils/storage";

// Determine swipe direction from delta
const getSwipeDir = (dx, dy) => {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 10) return null; // too small
  return Math.abs(dx) > Math.abs(dy)
    ? dx > 0 ? "right" : "left"
    : dy > 0 ? "down"  : "up";
};

// Given a swipe direction on a tile, return the index the tile would move to
// A tile slides in the swipe direction — valid only if that destination is blank
const dirToOffset = { up: -3, down: 3, left: -1, right: 1 };

const getTargetIdx = (idx, dir) => {
  const offset = dirToOffset[dir];
  if (offset === undefined) return null;
  const target = idx + offset;
  if (target < 0 || target > 8) return null;
  // Prevent row-wrap for left/right
  if (dir === "left"  && idx % 3 === 0) return null;
  if (dir === "right" && idx % 3 === 2) return null;
  return target;
};

export default function GamePage({ puzzle, gameState, setGameState }) {
  const [dragIdx,    setDragIdx]    = useState(null);  // tile being dragged
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [flashIdx,   setFlashIdx]   = useState(null);
  const [invalidIdx, setInvalidIdx] = useState(null);
  const dragStart                   = useRef(null);
  const timerRef                    = useRef(null);
  const boardRef                    = useRef(null);

  const { board, moves, elapsed, solved } = gameState;
  const today = todayStr();
  const blank = blankIndex(board);

  // ── Timer ────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (solved) { clearInterval(timerRef.current); return; }
    timerRef.current = setInterval(() => {
      setGameState((prev) => {
        if (prev.solved) { clearInterval(timerRef.current); return prev; }
        const next = { ...prev, elapsed: prev.elapsed + 1 };
        saveState(today, next);
        return next;
      });
    }, 1000);
    return () => clearInterval(timerRef.current);
  }, [solved]);

  // ── Commit a slide ───────────────────────────────────────────────────────
  const commitSlide = useCallback((tileIdx) => {
    if (solved || !canSlide(board, tileIdx)) return false;
    const newBoard  = slideInto(board, tileIdx);
    const newMoves  = moves + 1;
    const newSolved = isSolved(newBoard);
    setFlashIdx(tileIdx);
    setTimeout(() => setFlashIdx(null), 250);
    const next = { board: newBoard, moves: newMoves, elapsed, solved: newSolved };
    setGameState(next);
    saveState(today, next);
    return true;
  }, [board, moves, elapsed, solved, today]);

  // ── Pointer down ─────────────────────────────────────────────────────────
  const onPointerDown = useCallback((e, idx) => {
    if (solved || board[idx] === 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStart.current = { x: e.clientX, y: e.clientY, idx };
    setDragIdx(idx);
    setDragOffset({ x: 0, y: 0 });
  }, [solved, board]);

  // ── Pointer move ─────────────────────────────────────────────────────────
  const onPointerMove = useCallback((e, idx) => {
    if (dragIdx !== idx || !dragStart.current) return;
    const dx = e.clientX - dragStart.current.x;
    const dy = e.clientY - dragStart.current.y;

    // Constrain drag to valid direction only
    const dir = getSwipeDir(dx, dy);
    const target = dir ? getTargetIdx(idx, dir) : null;
    const validDir = target !== null && target === blank;

    if (validDir) {
      // Allow movement only along the valid axis, capped at ~cell size
      const cellSize = boardRef.current
        ? boardRef.current.offsetWidth / 3 - 8
        : 80;
      const cap = cellSize * 0.85;
      setDragOffset({
        x: Math.abs(dx) > Math.abs(dy) ? Math.max(-cap, Math.min(cap, dx)) : 0,
        y: Math.abs(dy) > Math.abs(dx) ? Math.max(-cap, Math.min(cap, dy)) : 0,
      });
    } else {
      setDragOffset({ x: 0, y: 0 });
    }
  }, [dragIdx, blank]);

  // ── Pointer up ───────────────────────────────────────────────────────────
  const onPointerUp = useCallback((e, idx) => {
    if (dragIdx !== idx || !dragStart.current) return;
    const dx  = e.clientX - dragStart.current.x;
    const dy  = e.clientY - dragStart.current.y;
    const dir = getSwipeDir(dx, dy);

    setDragIdx(null);
    setDragOffset({ x: 0, y: 0 });
    dragStart.current = null;

    if (!dir) {
      // Tiny movement — treat as tap fallback
      if (canSlide(board, idx)) {
        commitSlide(idx);
      } else {
        setInvalidIdx(idx);
        setTimeout(() => setInvalidIdx(null), 350);
      }
      return;
    }

    const target = getTargetIdx(idx, dir);
    if (target !== null && target === blank) {
      commitSlide(idx);
    } else {
      setInvalidIdx(idx);
      setTimeout(() => setInvalidIdx(null), 350);
    }
  }, [dragIdx, board, blank, commitSlide]);

  if (!puzzle) return (
    <div style={s.page}>
      <div style={{ ...s.card, textAlign: "center" }}>
        <p style={s.p}>No puzzle available for today.</p>
      </div>
    </div>
  );

  const efficiency = calcEfficiency(moves, puzzle.min_moves);

  return (
    <div style={s.page}>
      <div style={s.card}>

        {/* ── Header ───────────────────────────────────────────────────── */}
        <div style={{
          display: "flex", justifyContent: "space-between",
          alignItems: "flex-start", marginBottom: 20,
        }}>
          <div>
            <h2 style={{ ...s.h2, marginBottom: 4 }}>Today's Puzzle</h2>
            <span style={s.chip("blue")}>
              {formatDisplayDate(puzzle.date)} · Par {puzzle.min_moves}
            </span>
          </div>
          <Timer elapsed={elapsed} solved={solved} />
        </div>

        {/* ── Board ────────────────────────────────────────────────────── */}
        <div
          ref={boardRef}
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, 1fr)",
            gap: 8, padding: 16,
            background: C.bg, borderRadius: 12,
            border: `1px solid ${C.border}`,
            marginBottom: 20,
            touchAction: "none", // prevent scroll interference
            userSelect: "none",
          }}
        >
          {board.map((num, idx) => (
            <Tile
              key={idx}
              num={num}
              idx={idx}
              blank={blank}
              board={board}
              solved={solved}
              isDragging={dragIdx === idx}
              dragOffset={dragIdx === idx ? dragOffset : { x: 0, y: 0 }}
              flashIdx={flashIdx}
              invalidIdx={invalidIdx}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
            />
          ))}
        </div>

        {/* ── Move counter ─────────────────────────────────────────────── */}
        <MoveBar moves={moves} par={puzzle.min_moves} />

        {/* ── Hint ─────────────────────────────────────────────────────── */}
        {!solved && (
          <p style={{ fontSize: 13, textAlign: "center", margin: "12px 0 0", color: C.muted }}>
            Drag a tile toward the blank space to slide it
          </p>
        )}

        {/* ── Solved banner ─────────────────────────────────────────────── */}
        {solved && (
          <SolvedBanner
            elapsed={elapsed}
            moves={moves}
            par={puzzle.min_moves}
            efficiency={efficiency}
            date={puzzle.date}
          />
        )}
      </div>
    </div>
  );
}

// ── Sub-components ──────────────────────────────────────────────────────────

function Tile({ num, idx, blank, board, solved, isDragging, dragOffset,
                flashIdx, invalidIdx, onPointerDown, onPointerMove, onPointerUp }) {
  const isBlank   = num === 0;
  const slideable = !isBlank && canSlide(board, idx);
  const isFlash   = flashIdx   === idx;
  const isInvalid = invalidIdx === idx;

  const bg = isBlank   ? C.tileBlank
           : solved    ? C.tileGoal
           : isFlash   ? "#cce0ff"
           : isInvalid ? "#fde8e8"
           : isDragging ? C.tileSel
           : slideable ? C.tileHov
           : C.tileBase;

  const border = isBlank            ? `1.5px dashed ${C.border}`
               : isDragging         ? `2px solid ${C.primary}`
               : slideable && !solved ? `1.5px solid ${C.primary}`
               : `1.5px solid ${C.border}`;

  const transform = isDragging
    ? `translate(${dragOffset.x}px, ${dragOffset.y}px) scale(1.08)`
    : isFlash
    ? "scale(0.94)"
    : "scale(1)";

  return (
    <div
      onPointerDown={(e) => onPointerDown(e, idx)}
      onPointerMove={(e) => onPointerMove(e, idx)}
      onPointerUp={(e)   => onPointerUp(e, idx)}
      style={{
        height: 72, borderRadius: 10,
        display: "flex", alignItems: "center", justifyContent: "center",
        fontSize: 28, fontWeight: 700,
        cursor: isBlank || solved ? "default"
              : slideable         ? "grab"
              : "default",
        userSelect: "none",
        touchAction: "none",
        transition: isDragging ? "none" : "background 0.15s, transform 0.12s",
        border, background: bg,
        color: solved && !isBlank ? C.accent : C.text,
        transform,
        zIndex: isDragging ? 10 : 1,
        position: "relative",
        boxShadow: isDragging
          ? "0 8px 24px rgba(10,102,194,0.22)"
          : slideable && !solved
          ? "0 2px 6px rgba(10,102,194,0.12)"
          : "none",
      }}
    >
      {isBlank ? "" : num}
    </div>
  );
}

function Timer({ elapsed, solved }) {
  return (
    <div style={{
      background: C.bg, border: `1px solid ${C.border}`,
      borderRadius: 10, padding: "8px 14px",
      textAlign: "center", minWidth: 72,
    }}>
      <div style={{
        fontSize: 20, fontWeight: 700,
        fontVariantNumeric: "tabular-nums",
        color: solved ? C.accent : C.text,
      }}>
        {fmtTime(elapsed)}
      </div>
      <div style={{ fontSize: 11, color: C.muted, fontWeight: 600 }}>TIME</div>
    </div>
  );
}

function MoveBar({ moves, par }) {
  const overPar = moves > par;
  const fillPct = Math.min(100, (moves / (par * 2)) * 100);
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
        <span style={{ fontSize: 13, color: C.sub, fontWeight: 600 }}>Moves Used</span>
        <span style={{ fontSize: 13, fontWeight: 700, color: overPar ? C.warn : C.text }}>
          {moves}{" "}
          <span style={{ color: C.muted, fontWeight: 400 }}>/ par {par}</span>
        </span>
      </div>
      <div style={{ height: 6, background: C.border, borderRadius: 3, overflow: "hidden" }}>
        <div style={{
          height: "100%", borderRadius: 3, transition: "width 0.3s",
          width: `${fillPct}%`,
          background: overPar ? C.warn : C.accent,
        }} />
      </div>
    </div>
  );
}

function SolvedBanner({ elapsed, moves, par, efficiency, date }) {
  const stats = [
    { label: "Time",       value: fmtTime(elapsed) },
    { label: "Moves",      value: moves },
    { label: "Par",        value: par },
    { label: "Efficiency", value: `${efficiency}%` },
  ];
  const handleShare = () => {
    const txt = `🔢 Slide Nine\n⏱ ${fmtTime(elapsed)}  👆 ${moves} moves (par ${par})\n⚡ ${efficiency}% efficient`;
    navigator.clipboard?.writeText(txt).catch(() => {});
  };
  return (
    <div style={{
      background: "#e6f4ea", border: `1.5px solid #a8d5b5`,
      borderRadius: 10, padding: 20, textAlign: "center", marginTop: 16,
    }}>
      <div style={{ fontSize: 32, marginBottom: 6 }}>🎉</div>
      <div style={{ fontWeight: 700, fontSize: 18, color: C.accent, marginBottom: 4 }}>
        Puzzle Solved!
      </div>
      <div style={{ fontSize: 14, color: C.sub, marginBottom: 16 }}>
        {formatDisplayDate(date)}
      </div>
      <div style={{ display: "flex", justifyContent: "center", gap: 24, marginBottom: 20 }}>
        {stats.map(({ label, value }) => (
          <div key={label} style={{ textAlign: "center" }}>
            <div style={{ fontSize: 18, fontWeight: 700, color: C.accent }}>{value}</div>
            <div style={{ fontSize: 11, color: C.sub }}>{label}</div>
          </div>
        ))}
      </div>
      <button style={s.btn("outline")} onClick={handleShare}>📋 Copy Result</button>
    </div>
  );
}