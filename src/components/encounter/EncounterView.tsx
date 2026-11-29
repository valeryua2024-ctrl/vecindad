"use client";

import type { ReactNode } from "react";
import { useApp } from "../AppContext";
import AvatarCanvas from "../ui/AvatarCanvas";
import { dayOf } from "@/data/days";
import { budgetMax, currentSim, dateKnown, isBoss, money, myLook, responded, topOf, votes, weekday, winner } from "@/lib/rules";

/* Nuestro encuentro: lo que ya acordamos y lo que aún estamos cuadrando. */
export default function EncounterView() {
  const { s } = useApp();
  const w = winner(s), known = dateKnown(s), budget = budgetMax(s);
  const sim = currentSim(s);

  const rowValue = (day: number, value: ReactNode) =>
    isBoss(s) || sim >= day ? value : <span className="enc-pending">Se define el {day} de diciembre</span>;

  const detailRow = (label: string, day: number, value: ReactNode, detail: ReactNode) => (
    <details className="enc-row enc-disclosure">
      <summary>
        <span className="enc-label">{label}</span>
        <span className="enc-value">{rowValue(day, value)}</span>
        <svg className="enc-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m8 5 7 7-7 7" /></svg>
      </summary>
      <div className="enc-detail">{detail}</div>
    </details>
  );

  const staticRow = (label: string, value: ReactNode, detail?: ReactNode) => (
    <div className="enc-row">
      <span className="enc-label">{label}</span>
      <div className="enc-value">{value}{detail && <small>{detail}</small>}</div>
    </div>
  );

  return (
    <section className="encounter-page" aria-labelledby="encounter-title">
      <div className="card encounter-card">
        <h1 className="encounter-title" id="encounter-title">La Vecindad</h1>
        <div className="encounter-intro">
          <div className="encounter-character" aria-label="Su personaje completo en La Vecindad">
            <AvatarCanvas look={myLook(s)} px={200} />
          </div>
          <div className="encounter-copy">
            <h2>¡En La Vecindad todas somos parte de la magia!</h2>
          </div>
        </div>

        <div className="encounter-list">
          {detailRow(
            "Fecha",
            3,
            known && w != null ? `${weekday(w)} ${w} de diciembre` : w == null ? "Aún sin votos" : "Votación abierta",
            known
              ? w == null ? "La fecha aparecerá cuando haya votos guardados." : "La dueña del aviso la anunció en el grupo de WhatsApp el día 4."
              : w == null ? "La fecha se define con las respuestas reales del día 3." : `Va ganando el ${weekday(w)} ${w} de diciembre, con ${votes(s, 3)} votos guardados. La dueña la anuncia en el grupo de WhatsApp el día 4.`,
          )}
          {detailRow(
            "Presupuesto",
            9,
            <>{budget == null ? "Aún sin respuestas" : <>Hasta {money(budget)} por persona</>}</>,
            "Es el máximo más bajo que alguien marcó, para que nadie quede por fuera. Nadie ve cuánto marcó cada una.",
          )}
          {detailRow("Plan", 12, topOf(s, 12) || "Aún sin respuestas", "Lo elegimos entre todas con las respuestas de la dinámica del 12 de diciembre.")}
          {detailRow("Lugar", 15, topOf(s, 15) || "Aún sin respuestas", "El lugar se decide entre todas con la votación del 15 de diciembre.")}
          {detailRow("Qué llevamos", 18, "Se cuadra en el grupo de WhatsApp", "En el grupo contamos qué nos gustaría llevar y qué no podemos comer.")}
          {staticRow("Amigo secreto", s.draw ? "Ya sacó su papelito" : "Falta que saque su papelito")}
          {detailRow(
            "Playlist",
            13,
            <>{responded(s, dayOf(13)).length} canciones de diciembre anotadas</>,
            "Con las canciones que compartimos entre todas armamos la playlist del encuentro.",
          )}
        </div>

        <p className="encounter-notice">Prohibido cancelar a última hora</p>
      </div>
    </section>
  );
}
