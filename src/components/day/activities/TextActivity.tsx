"use client";

import { useState } from "react";
import { useApp } from "../../AppContext";
import type { Day } from "@/data/days";
import { isDone } from "@/lib/rules";

/** Responder con texto (emojis, recuerdos, recetas, cartas…) */
export default function TextActivity({ d }: { d: Day }) {
  const { s, get, answer, toast } = useApp();
  const saved = s.r[d.n];
  const initialText = typeof saved === "string" ? saved : saved && typeof saved === "object" && !Array.isArray(saved) && "message" in saved ? saved.message : d.n === 6 && Array.isArray(saved) ? saved.join(", ") : "";
  const [text, setText] = useState(initialText);
  const save = () => {
    const was = isDone(get(), d), v = text.trim();
    answer(d, v || undefined);
    if (was || !v) toast(v ? "Quedó actualizado" : "Escriba algo primero, no sea así");
  };
  return (
    <>
      <textarea id={"resp-" + d.n} placeholder="Escriba aquí, sin pena…" aria-label="Su respuesta" value={text} onChange={(e) => setText(e.target.value)} />
      <div className="row"><button className="btn" type="button" onClick={save}>{saved ? "Actualizar" : "Guardar respuesta"}</button></div>
    </>
  );
}
