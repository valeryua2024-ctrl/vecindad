"use client";

import { useState } from "react";
import { useApp } from "../AppContext";
import { Q17, type Day } from "@/data/days";
import { who } from "@/data/vecinas";
import { FEATURED, everyone, featOf, featOptions, responded, votes, weekday, winner } from "@/lib/rules";

/* Recuadro que solo ve la dueña del aviso: quién respondió, recordatorios, cerrar votaciones,
   anunciar la fecha (días 3 y 4), cambiar la frase del 17 y elegir qué sale en el videíto. */
export default function BossBox({ d }: { d: Day }) {
  const { s, update, toast } = useApp();
  const [q17, setQ17] = useState(s.q17 || Q17);
  const liveAnswersForDay = s.cloudReady ? s.cloudAnswers.filter((answer) => answer.day_n === d.n) : [];
  const yes = responded(s, d);
  const groupNames = everyone(s);
  const no = groupNames.filter((n) => !yes.includes(n));
  const w = winner(s);
  const announce = w == null ? "" : `Vecinas, ya hay fecha: nos vemos el ${weekday(w)} ${w} de diciembre (ganó con ${votes(s, 3)} votos). El plan y el lugar los votamos en las próximas ventanitas.`;
  const feat = FEATURED[d.n], opts = featOptions(s, d.n), cur = featOf(s, d.n), chosen = opts.includes(s.feat[d.n]);
  const closed = !!s.closed[d.n];
  const liveAnswers = s.cloudReady && s.cloudRole === "owner"
    ? liveAnswersForDay
        .map((answer) => ({ memberId: answer.member_id, name: s.cloudMembers.find((member) => member.user_id === answer.member_id)?.display_name, value: answer.value }))
        .filter((answer): answer is { memberId: string; name: string; value: typeof answer.value } => !!answer.name)
    : [];

  return (
    <div className="boss">
      <h3>Solo lo ve la dueña del aviso</h3>
      <div className="row">
        <div className="avs">{yes.map((n) => <span key={n} className="av" style={{ background: who(n).c }} title={n}>{n[0]}</span>)}</div>
        <span>{!groupNames.length ? "Todavía no hay vecinas en esta sala." : !yes.length ? "Aún nadie responde." : no.length ? `Respondieron ${yes.join(", ")}. Faltan ${no.join(" y ")}.` : "Respondieron todas."}</span>
      </div>

      {s.cloudReady && s.cloudRole === "owner" && (
        <div className="note" style={{ marginTop: 10 }}>
          <b>{d.n === 11 ? "Mensajes privados" : "Respuestas de la sala"}</b>
          {d.n === 11 ? <p>Por privacidad, la dueña no puede ver lo que escribió cada vecina.</p> : liveAnswers.length ? (
            <div className="boss-answers">
              {liveAnswers.map(({ memberId, name, value }) => {
                const image = typeof value === "string" && /^data:image\//i.test(value);
                const content = image ? null : Array.isArray(value) ? value.join(", ") : typeof value === "boolean" ? (value ? "Sí" : "No") : String(value);
                return (
                  <article key={memberId} className="boss-answer">
                    <b>{name}</b>
                    {image ? <img src={value} alt={`Foto enviada por ${name}`} loading="lazy" /> : <p>{content}</p>}
                  </article>
                );
              })}
            </div>
          ) : <p>Aún no han respondido este día.</p>}
        </div>
      )}

      {d.n === 17 && (
        <div>
          <div className="note">Usted puede cambiar la frase por una que de verdad haya dicho alguna de la sala:</div>
          <div className="row">
            <input type="text" id="q17" aria-label="Frase del día 17" value={q17} onChange={(e) => setQ17(e.target.value)} />
            <button className="btn sm" type="button" onClick={() => { update((x) => { x.q17 = q17.trim(); }); toast("Frase actualizada"); }}>Guardar frase</button>
          </div>
        </div>
      )}

      {(d.n === 3 || d.n === 4) && (
        <div>
          <div className="note">{w == null ? "Aún no hay votos guardados para elegir una fecha." : d.n === 3 ? `Mañana, en el día 4, le toca anunciar en el grupo la fecha ganadora. Por ahora va ganando el ${weekday(w)} ${w}.` : `Hoy le toca anunciar en el grupo la fecha ganadora: ${weekday(w)} ${w} de diciembre.`}</div>
          {w != null && <div className="row" style={{ marginTop: 8 }}><a className="btn sm" href={"https://wa.me/?text=" + encodeURIComponent(announce)} target="_blank" rel="noopener noreferrer">Anunciar la fecha en WhatsApp</a></div>}
        </div>
      )}

      {feat && (
        <div>
          <div className="note">{opts.length ? `¿Cuál sale en el videíto? Elija ${feat} que más le gustó${chosen ? "" : `. Por ahora sale la de ${cur}`}` : "Todavía no hay respuestas reales para incluir en el videíto."}</div>
          <div className="chips" style={{ marginTop: 8 }}>
            {opts.map((n) => (
              <button key={n} className="chip" type="button" aria-pressed={chosen && cur === n} onClick={() => { update((x) => { x.feat[d.n] = n; }); toast(`En el videíto sale ${feat} de ${n}`); }}>{n}</button>
            ))}
          </div>
        </div>
      )}

      {(no.length > 0 || (d.enc && d.type === "poll")) && (
        <div className="row">
          {no.length > 0 && <button className="btn alt sm" type="button" onClick={() => toast(`Recordatorio pa' ${no.join(" y ")} (simulado)`)}>Enviar recordatorio</button>}
          {d.enc && d.type === "poll" && (
            <button className={"btn sm " + (closed ? "alt" : "yellow")} type="button" onClick={() => { update((x) => { x.closed[d.n] = !closed; }); toast(closed ? "Votación reabierta" : "Se cerró la votación, no más ruegos"); }}>
              {closed ? "Reabrir votación" : "Cerrar votación"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

