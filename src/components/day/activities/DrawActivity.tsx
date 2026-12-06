"use client";

import { useState } from "react";
import { useApp } from "../../AppContext";
import type { Day } from "@/data/days";
import { who } from "@/data/vecinas";
import { budgetMax, derange, everyone, money } from "@/lib/rules";
import { prefersCalm } from "@/canvas/shapes";

/** Papelito del amigo secreto: se revuelven los nombres y al final se revela quién le tocó */
export default function DrawActivity({ d }: { d: Day }) {
  const { s, update, afterAnswer, drawSecretFriend, toast } = useApp();
  const [spinning, setSpinning] = useState(false);
  const [shown, setShown] = useState("¿Quién le tocó?");
  const names = everyone(s);

  const finish = async () => {
    if (s.cloudReady) {
      try {
        await drawSecretFriend();
        afterAnswer(d, false);
      } catch (error) {
        toast(error instanceof Error ? error.message : "No se pudo sacar el papelito.");
      } finally {
        setSpinning(false);
      }
      return;
    }
    update((x) => { x.drawP = x.drawP || derange(names); x.draw = x.drawP[x.name] || null; });
    afterAnswer(d, false);
  };
  const draw = () => {
    setSpinning(true);
    if (prefersCalm()) { void finish(); return; }
    let i = Math.floor(Math.random() * names.length), delay = 60;
    const spin = () => {
      setShown(names[i++ % names.length] + "…");
      delay *= 1.13;
      if (delay < 430) setTimeout(spin, delay);
      else void finish();
    };
    spin();
  };

  return (
    <>
      {s.draw ? (
        <div className="paper">Le tocó <b style={{ color: who(s.draw).c }}>{s.draw}</b><div>Que no se entere</div></div>
      ) : (
        <div className="draw">
          <div className={"bag" + (spinning ? " mix" : "")} aria-hidden="true">
            {[0, 1, 2, 3, 4].map((i) => <span key={i} style={{ "--i": i } as React.CSSProperties}>?</span>)}
          </div>
          <div className="paper" style={{ minWidth: 220 }}>{shown}</div>
          <button className="btn yellow" type="button" disabled={spinning || names.length < 2 || !s.name} onClick={draw}>Sacar mi papelito</button>
        </div>
      )}
      <p className="note">{names.length < 2 ? "El amigo secreto estará disponible cuando haya al menos dos vecinas reales en la sala." : budgetMax(s) == null ? "El presupuesto se mostrará cuando haya respuestas guardadas." : `Tope acordado: ${money(budgetMax(s)!)} por persona. El sorteo reparte los nombres de las vecinas de esta sala.`}</p>
    </>
  );
}
