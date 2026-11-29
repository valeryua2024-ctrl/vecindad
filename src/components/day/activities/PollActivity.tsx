"use client";

import { useEffect, useRef, useState } from "react";
import { useApp } from "../../AppContext";
import type { Day } from "@/data/days";
import { isDone, tally } from "@/lib/rules";

/** Las selecciones se preparan aquí; solo se envían al tocar el botón de confirmación. */
export default function PollActivity({ d }: { d: Day }) {
  const { s, get, update, answer, toast, celebrate } = useApp();
  const [proposal, setProposal] = useState("");
  const [extraOptions, setExtraOptions] = useState<string[]>([]);
  const mine = Array.isArray(s.r[d.n]) ? (s.r[d.n] as string[]) : [];
  const savedKey = JSON.stringify(mine);
  const [draft, setDraft] = useState<string[]>(mine);
  const dirty = useRef(false);
  const t = tally(s, d.n);
  const options = [...new Set([...Object.keys(t), ...extraOptions, ...draft])];
  const total = Math.max(1, ...Object.values(t).map((a) => a.length));
  const showTotals = !!d.enc;
  const disbeliefSelected = d.n === 23 && draft.some((o) => o.toLowerCase().startsWith("yo no creo en eso"));
  const otherAgüeroSelected = draft.some((o) => !o.toLowerCase().startsWith("yo no creo en eso"));
  const needsAnotherAgüero = disbeliefSelected && !otherAgüeroSelected;

  useEffect(() => {
    if (!dirty.current) setDraft(mine);
  }, [d.n, savedKey]);

  const toggle = (option: string) => {
    dirty.current = true;
    const selected = draft.includes(option);
    setDraft(selected ? draft.filter((item) => item !== option) : d.multi ? [...draft, option] : [option]);
  };

  const propose = () => {
    const value = proposal.trim();
    if (!value || !d.add || options.some((option) => option.toLocaleLowerCase() === value.toLocaleLowerCase())) return;
    dirty.current = true;
    setExtraOptions((items) => [...items, value]);
    setDraft(d.multi ? [...draft, value] : [value]);
    setProposal("");
  };

  const submit = () => {
    if (!draft.length || needsAnotherAgüero) return;
    const wasDone = isDone(get(), d);
    if (d.add && extraOptions.length) {
      const key = d.add.key;
      update((state) => {
        state[key] = [...new Set([...(state[key] || []), ...extraOptions])];
      });
    }
    dirty.current = false;
    answer(d, draft);
    if (d.multi) celebrate(d);
    else if (wasDone) toast("Respuesta enviada");
  };

  return (
    <>
      <div className="opts">
        {options.map((option) => (
          <button key={option} className="opt" type="button" aria-pressed={draft.includes(option)} onClick={() => toggle(option)}>
            {showTotals && <i className="bar" style={{ transform: `scaleX(${((t[option]?.length || 0) / total).toFixed(3)})` }} />}
            <span><b>{option}</b>{showTotals && <b>{t[option]?.length || 0}</b>}</span>
          </button>
        ))}
      </div>
      {d.add && (
        <div className="row">
          <input type="text" id={"add-" + d.n} placeholder={d.add.ph} aria-label={d.add.ph} value={proposal} onChange={(e) => setProposal(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); propose(); } }} />
          <button className="btn alt" type="button" onClick={propose}>Agregar</button>
        </div>
      )}
      <div className="row"><button className="btn" type="button" disabled={!draft.length || needsAnotherAgüero} onClick={submit}>{d.multi ? "Listo, enviar" : "Enviar respuesta"}</button></div>
      <p className="note">
        {needsAnotherAgüero ? "Si marca «Yo no creo en eso», también debe elegir otro agüero."
          : d.anon ? "Voto anónimo: solo se ven los totales, nunca quién eligió qué. Envíe su respuesta cuando termine."
          : d.multi ? "Puede marcar varias. Sus selecciones se envían al tocar «Listo, enviar»."
          : showTotals ? "Toque una opción y luego envíe su respuesta."
          : "Toque una opción y luego envíe su respuesta. Quién ganó se revela en el videíto."}
      </p>
    </>
  );
}
