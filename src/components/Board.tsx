"use client";
import { useEffect, useRef, useState } from "react";
import { Chessground } from "chessground";
import type { Api } from "chessground/api";
import type { Key } from "chessground/types";
import { Chess } from "chess.js";
import "chessground/assets/chessground.base.css";
import "chessground/assets/chessground.cburnett.css";
import { legalDests, needsPromotion, type MoveInput } from "@/lib/puzzle";

interface Props {
  fen: string;
  orientation: "white" | "black";
  interactive: boolean;
  onMove?: (m: MoveInput) => void;
  lastMove?: [string, string] | null;
  highlights?: string[];
  arrows?: { from: string; to: string }[];
  resetKey?: number;
}

const PROMO: [string, string][] = [["q", "♕"], ["r", "♖"], ["b", "♗"], ["n", "♘"]];

export default function Board({ fen, orientation, interactive, onMove, lastMove, highlights, arrows, resetKey }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const cg = useRef<Api | null>(null);
  const cb = useRef(onMove);
  const fenRef = useRef(fen);
  const initial = useRef({ fen, orientation });
  const [pendingPromo, setPromo] = useState<{ from: string; to: string; fen: string; resetKey?: number } | null>(null);
  const promo = pendingPromo?.fen === fen && pendingPromo.resetKey === resetKey ? pendingPromo : null;
  // Navigation cancels a pending promotion without tearing down the board.
  if (pendingPromo && !promo) setPromo(null);
  // The tap that completes the pawn move also produces a click a moment later; clicks that
  // arrive this soon after the picker opens belong to that tap and must not act on the picker.
  const promoOpenedAt = useRef(0);
  useEffect(() => { cb.current = onMove; fenRef.current = fen; });

  useEffect(() => {
    if (!el.current) return;
    const api = Chessground(el.current, { fen: initial.current.fen.split(" ")[0], orientation: initial.current.orientation, coordinates: true, animation: { duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 180 }, highlight: { lastMove: true, check: true }, draggable: { showGhost: true } });
    cg.current = api;
    const ro = new ResizeObserver(() => api.redrawAll());
    ro.observe(el.current);
    return () => { ro.disconnect(); api.destroy(); cg.current = null; };
  }, []);

  useEffect(() => { cg.current?.cancelMove(); }, [fen, resetKey]);

  useEffect(() => {
    const api = cg.current;
    if (!api) return;
    const turn = fen.split(" ")[1] === "b" ? "black" : "white";
    let inCheck = false, dests = new Map<string, string[]>();
    try { inCheck = new Chess(fen).inCheck(); if (interactive) dests = legalDests(fen); } catch { /* unreviewed FEN: display only */ }
    api.set({
      fen: fen.split(" ")[0], orientation, turnColor: turn, check: inCheck,
      lastMove: lastMove ? (lastMove as Key[]) : undefined,
      movable: {
        free: false, color: interactive ? turn : undefined, dests: dests as Map<Key, Key[]>, showDests: true,
        events: { after: (from, to) => {
          if (needsPromotion(fenRef.current, from, to)) { promoOpenedAt.current = Date.now(); setPromo({ from, to, fen: fenRef.current, resetKey }); }
          else cb.current?.({ from, to });
        } },
      },
      drawable: { enabled: true, autoShapes: [
        ...(highlights ?? []).map((sq) => ({ orig: sq as Key, brush: "green" })),
        ...(arrows ?? []).map(a => ({ orig: a.from as Key, dest: a.to as Key, brush: "green" })),
      ] },
    });
  }, [fen, orientation, interactive, lastMove, highlights, arrows, resetKey]);

  const cancelPromo = () => { setPromo(null); cg.current?.set({ fen: fen.split(" ")[0] }); };

  return (
    <div className="board-frame relative select-none" data-testid="board" data-fen={fen}>
      <div ref={el} className="cg-wrap" />
      {promo && (
        <div className="absolute inset-0 z-10 flex items-center justify-center rounded-md bg-black/60" data-testid="promo-overlay">
          <div className="card flex flex-col items-center gap-2 p-3" role="dialog" aria-label="Choose promotion piece">
            <div className="flex gap-2">
              {PROMO.map(([p, glyph]) => (
                <button key={p} data-testid={`promo-${p}`} className="btn h-14 w-14 text-4xl leading-none text-white"
                  onClick={() => { if (Date.now() - promoOpenedAt.current <= 400) return; const m = promo; setPromo(null); cb.current?.({ from: m.from, to: m.to, promotion: p }); }}>{glyph}</button>
              ))}
            </div>
            <button className="btn btn-ghost text-xs" data-testid="promo-cancel" onClick={() => { if (Date.now() - promoOpenedAt.current > 400) cancelPromo(); }}>Cancel — take the move back</button>
          </div>
        </div>
      )}
    </div>
  );
}
