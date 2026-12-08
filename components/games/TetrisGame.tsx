"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { saveBest, readBest } from "@/lib/games";

const COLS = 10;
const ROWS = 18;
const CELL = 20;

const SHAPES: number[][][] = [
  [[1, 1, 1, 1]],
  [
    [1, 1],
    [1, 1],
  ],
  [
    [0, 1, 0],
    [1, 1, 1],
  ],
  [
    [0, 1, 1],
    [1, 1, 0],
  ],
  [
    [1, 1, 0],
    [0, 1, 1],
  ],
  [
    [1, 0, 0],
    [1, 1, 1],
  ],
  [
    [0, 0, 1],
    [1, 1, 1],
  ],
];
const COLORS = ["#38bdf8", "#facc15", "#a78bfa", "#4ade80", "#f472b6", "#60a5fa", "#fb923c"];

type Board = (number | 0)[][];
type Piece = { shape: number[][]; color: number; x: number; y: number };

function emptyBoard(): Board {
  return Array.from({ length: ROWS }, () => Array<number | 0>(COLS).fill(0));
}

function makePiece(): Piece {
  const index = Math.floor(Math.random() * SHAPES.length);
  const shape = SHAPES[index].map((row) => [...row]);
  return { shape, color: index + 1, x: Math.floor((COLS - shape[0].length) / 2), y: 0 };
}

function collides(board: Board, piece: Piece, dx = 0, dy = 0, shape = piece.shape) {
  for (let y = 0; y < shape.length; y += 1) {
    for (let x = 0; x < shape[y].length; x += 1) {
      if (!shape[y][x]) continue;
      const nx = piece.x + x + dx;
      const ny = piece.y + y + dy;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function rotate(shape: number[][]) {
  const h = shape.length;
  const w = shape[0].length;
  const out = Array.from({ length: w }, () => Array(h).fill(0));
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) out[x][h - 1 - y] = shape[y][x];
  }
  return out;
}

export default function TetrisGame() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const boardRef = useRef<Board>(emptyBoard());
  const pieceRef = useRef<Piece>(makePiece());
  const [score, setScore] = useState(0);
  const [lines, setLines] = useState(0);
  const [over, setOver] = useState(false);
  const [best, setBest] = useState(0);
  const scoreRef = useRef(0);
  const overRef = useRef(false);

  useEffect(() => {
    setBest(readBest("tetris"));
  }, []);

  const restart = useCallback(() => {
    boardRef.current = emptyBoard();
    pieceRef.current = makePiece();
    scoreRef.current = 0;
    overRef.current = false;
    setScore(0);
    setLines(0);
    setOver(false);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = COLS * CELL * dpr;
    canvas.height = ROWS * CELL * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let raf = 0;
    let last = performance.now();
    let acc = 0;

    const tick = () => {
      const piece = pieceRef.current;
      if (!overRef.current && !collides(boardRef.current, piece, 0, 1)) {
        piece.y += 1;
        return;
      }
      if (overRef.current) return;
      // 고정
      piece.shape.forEach((row, y) => {
        row.forEach((value, x) => {
          if (!value) return;
          const ny = piece.y + y;
          const nx = piece.x + x;
          if (ny >= 0) boardRef.current[ny][nx] = piece.color;
        });
      });
      // 줄 제거
      let cleared = 0;
      for (let y = ROWS - 1; y >= 0; y -= 1) {
        if (boardRef.current[y].every((cell) => cell !== 0)) {
          boardRef.current.splice(y, 1);
          boardRef.current.unshift(Array<number | 0>(COLS).fill(0));
          cleared += 1;
          y += 1;
        }
      }
      if (cleared > 0) {
        const gain = [0, 100, 300, 500, 800][cleared] ?? 800;
        scoreRef.current += gain;
        setScore(scoreRef.current);
        setLines((value) => value + cleared);
      }
      const next = makePiece();
      if (collides(boardRef.current, next)) {
        overRef.current = true;
        setOver(true);
        setBest(saveBest("tetris", scoreRef.current));
        return;
      }
      pieceRef.current = next;
    };

    const draw = () => {
      ctx.fillStyle = "#0b1220";
      ctx.fillRect(0, 0, COLS * CELL, ROWS * CELL);
      for (let y = 0; y < ROWS; y += 1) {
        for (let x = 0; x < COLS; x += 1) {
          const value = boardRef.current[y][x];
          if (!value) continue;
          ctx.fillStyle = COLORS[(value - 1) % COLORS.length];
          ctx.fillRect(x * CELL + 1, y * CELL + 1, CELL - 2, CELL - 2);
        }
      }
      const piece = pieceRef.current;
      // 예상 낙하 위치(고스트) — 바닥에 닿을 때까지 내려본다.
      const ghost: Piece = { ...piece };
      while (!collides(boardRef.current, ghost, 0, 1)) ghost.y += 1;
      if (ghost.y !== piece.y) {
        ghost.shape.forEach((row, y) => {
          row.forEach((value, x) => {
            if (!value) return;
            const py = (ghost.y + y) * CELL;
            const px = (ghost.x + x) * CELL;
            if (py < 0) return;
            ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
            ctx.fillRect(px + 1, py + 1, CELL - 2, CELL - 2);
            ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
            ctx.lineWidth = 1.5;
            ctx.strokeRect(px + 2, py + 2, CELL - 4, CELL - 4);
          });
        });
      }

      ctx.fillStyle = COLORS[(piece.color - 1) % COLORS.length];
      piece.shape.forEach((row, y) => {
        row.forEach((value, x) => {
          if (!value) return;
          const py = (piece.y + y) * CELL;
          const px = (piece.x + x) * CELL;
          if (py >= 0) ctx.fillRect(px + 1, py + 1, CELL - 2, CELL - 2);
        });
      });
      if (overRef.current) {
        ctx.fillStyle = "rgba(5, 8, 16, 0.72)";
        ctx.fillRect(0, 0, COLS * CELL, ROWS * CELL);
        ctx.fillStyle = "#ffffff";
        ctx.font = "800 20px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("GAME OVER", (COLS * CELL) / 2, ROWS * CELL / 2);
        ctx.font = "600 12px system-ui, sans-serif";
        ctx.fillText("R 키 또는 다시 시작", (COLS * CELL) / 2, ROWS * CELL / 2 + 24);
      }
    };

    const loop = (time: number) => {
      const dt = time - last;
      last = time;
      acc += dt;
      const interval = Math.max(120, 600 - lines * 20);
      if (acc >= interval) {
        acc = 0;
        tick();
      }
      draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const onKey = (event: KeyboardEvent) => {
      const key = event.key;
      if (["ArrowLeft", "ArrowRight", "ArrowDown", "ArrowUp", " "].includes(key)) event.preventDefault();
      if (overRef.current) {
        if (key.toLowerCase() === "r") restart();
        return;
      }
      const piece = pieceRef.current;
      if (key === "ArrowLeft" && !collides(boardRef.current, piece, -1, 0)) piece.x -= 1;
      else if (key === "ArrowRight" && !collides(boardRef.current, piece, 1, 0)) piece.x += 1;
      else if (key === "ArrowDown" && !collides(boardRef.current, piece, 0, 1)) piece.y += 1;
      else if (key === "ArrowUp") {
        // 벽에 붙어 있어도 회전되도록 킥(좌우·위)을 시도한다.
        const rotated = rotate(piece.shape);
        const kicks: [number, number][] = [
          [0, 0],
          [-1, 0],
          [1, 0],
          [-2, 0],
          [2, 0],
          [0, -1],
        ];
        for (const [dx, dy] of kicks) {
          if (!collides(boardRef.current, { ...piece, shape: rotated }, dx, dy)) {
            piece.shape = rotated;
            piece.x += dx;
            piece.y += dy;
            break;
          }
        }
      } else if (key === " ") {
        while (!collides(boardRef.current, piece, 0, 1)) piece.y += 1;
        tick();
      } else if (key.toLowerCase() === "r") restart();
    };
    window.addEventListener("keydown", onKey);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKey);
    };
  }, [lines, restart]);

  return (
    <div className="mg-stage">
      <div className="mg-hud">
        <span>점수 <b>{score}</b></span>
        <span>줄 <b>{lines}</b></span>
        <span>최고 <b>{best || "-"}</b></span>
      </div>
      <canvas ref={canvasRef} className="mg-canvas" style={{ width: COLS * CELL, height: ROWS * CELL }} />
      <button className="mt-btn" onClick={restart}>
        다시 시작
      </button>
    </div>
  );
}
