"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { useApp } from "../../AppContext";
import type { Day } from "@/data/days";
import { PMAX, PMIN, PRESETS, budgetMax, isDone, money, thousands } from "@/lib/rules";

export default function PriceActivity({ d }: { d: Day }) {
  const { s, get, answer, toast } = useApp();
  const saved = Array.isArray(s.r[d.n]) ? (s.r[d.n] as unknown as [number, number]) : null;
  const savedKey = saved ? `${saved[0]}:${saved[1]}` : "";
  const [lo, setLo] = useState(saved ? saved[0] : 10000);
  const [hi, setHi] = useState(saved ? saved[1] : 40000);
  const [loTxt, setLoTxt] = useState(thousands(lo));
  const [hiTxt, setHiTxt] = useState(thousands(hi));
  const pct = (v: number) => ((v - PMIN) / (PMAX - PMIN)) * 100;
  const num = (v: string) => parseInt(v.replace(/\D/g, ""), 10) || 0;

  useEffect(() => {
    if (!saved) return;
    setLo(saved[0]); setHi(saved[1]); setLoTxt(thousands(saved[0])); setHiTxt(thousands(saved[1]));
  }, [d.n, savedKey]);

  const setDraftRange = (lower: number, upper: number) => {
    lower = Math.max(PMIN, Math.min(PMAX, lower));
    upper = Math.max(PMIN, Math.min(PMAX, upper));
    if (lower > upper) [lower, upper] = [upper, lower];
    setLo(lower); setHi(upper); setLoTxt(thousands(lower)); setHiTxt(thousands(upper));
  };

  const commit = () => {
    const lower = Math.max(PMIN, Math.min(PMAX, num(loTxt) || PMIN));
    const upper = Math.max(PMIN, Math.min(PMAX, num(hiTxt) || PMAX));
    const [finalLo, finalHi] = lower <= upper ? [lower, upper] : [upper, lower];
    setDraftRange(finalLo, finalHi);
    const was = isDone(get(), d);
    answer(d, [finalLo, finalHi]);
    if (was) toast(`Rango enviado: ${money(finalLo)} a ${money(finalHi)}`);
  };

  const moveLo = (value: number) => {
    if (value > hi) setDraftRange(hi, value);
    else setDraftRange(value, hi);
  };
  const moveHi = (value: number) => {
    if (value < lo) setDraftRange(value, lo);
    else setDraftRange(lo, value);
  };
  const groupBudget = budgetMax(s);

  return (
    <>
      <div className="chips">
        {PRESETS.map(([l, m, label]) => (
          <button key={label} className="chip" type="button" aria-pressed={lo === l && hi === m} onClick={() => setDraftRange(l, m)}>{label}</button>
        ))}
      </div>
      <div>
        <div className="dual">
          <i className="track" />
          <i className="fill" style={{ left: pct(lo) + "%", width: pct(hi) - pct(lo) + "%" } as CSSProperties} />
          <input type="range" min={PMIN} max={PMAX} step={1000} aria-label="Mínimo" value={lo}
            onChange={(e) => moveLo(+e.target.value)} />
          <input type="range" min={PMIN} max={PMAX} step={1000} aria-label="Máximo" value={hi}
            onChange={(e) => moveHi(+e.target.value)} />
        </div>
        <div className="ends"><span>{money(PMIN)}</span><span>{money(PMAX)}</span></div>
      </div>
      <div className="pr-in">
        <label className="money"><span>$</span><input type="text" inputMode="numeric" id="pmin" aria-label="Mínimo en pesos" placeholder="Mínimo" value={loTxt} onChange={(e) => setLoTxt(e.target.value)} /></label>
        <span className="muted">a</span>
        <label className="money"><span>$</span><input type="text" inputMode="numeric" id="pmax" aria-label="Máximo en pesos" placeholder="Máximo" value={hiTxt} onChange={(e) => setHiTxt(e.target.value)} /></label>
        <button className="btn" type="button" onClick={commit}>{saved ? "Enviar actualización" : "Enviar rango"}</button>
      </div>
      <p className="note">{saved ? groupBudget == null ? "Tu respuesta quedó guardada. Aún faltan respuestas para calcular el tope del grupo." : `Así va el grupo: hasta ${money(groupBudget)} por persona. Nadie ve cuánto marca cada una.` : "Ajusta el rango y toca «Enviar rango» para guardar tu respuesta."}</p>
    </>
  );
}
