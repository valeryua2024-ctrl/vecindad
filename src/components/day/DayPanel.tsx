"use client";

import { useApp } from "../AppContext";
import AvatarCanvas from "../ui/AvatarCanvas";
import Activity from "./activities";
import BossBox from "./BossBox";
import { dayOf } from "@/data/days";
import { canEdit, editNote, everyone, isBoss, isDone, myLook, resolve, unlocked } from "@/lib/rules";

/* La ventanita abierta: la muñequita hace la pregunta, abajo va la actividad del día,
   una línea con el avance y, para la dueña del aviso, su recuadro de control. */
export default function DayPanel() {
  const { s, celebrate } = useApp();
  const d = dayOf(s.sel), open = unlocked(s, d), done = isDone(s, d);
  const responseCount = s.cloudReady
    ? s.cloudAnswers.filter((answer) => answer.day_n === d.n).length
    : (done ? 1 : 0);
  const memberCount = Math.max(everyone(s).length, done ? 1 : 0);
  return (
    <div className="card pop day-panel-card" key={d.n}>
      <div className="day-panel-heading">
        <span className="day-panel-avatar"><AvatarCanvas look={myLook(s)} px={240} up={open && (d.type === "draw" || d.type === "final")} /></span>
        <small>{d.n} de diciembre</small>
        <h2>{open ? d.title : "Hoy no se abre, mañana sí"}</h2>
        <p>{open ? resolve(d.prompt, s) : `Esta ventanita se abre el ${d.n} de diciembre. No insista, mija.`}</p>
      </div>
      {!open ? (
        <>
          <p className="note">Así la ve una vecina antes de tiempo. Cambie a &quot;La dueña del aviso&quot; o mueva el día de hoy para ver su contenido.</p>
          <div className="aviso">Prohibido espiar por la rendija</div>
        </>
      ) : (
        <>
          <fieldset className="ui" disabled={!canEdit(s, d)}>
            <Activity d={d} />
          </fieldset>
          {d.n === 24 && done && <button className="btn" type="button" onClick={() => celebrate(d)}>Abrir mi regalo</button>}
          {typeof window !== "undefined" && sessionStorage.getItem("vecindad:gift-day") === String(d.n) &&
            <button className="btn alt" type="button" onClick={() => {
              sessionStorage.removeItem("vecindad:gift-day");
              sessionStorage.setItem("vecindad:gift-return", "1");
              celebrate(dayOf(24));
            }}>Volver a revisar mi regalo</button>}
          <p className="day-panel-meta">
            <i className={done ? "ok" : ""} />
            <span>{(done ? "Ya respondió · " : "") + "Van " + responseCount + " de " + memberCount + " vecinas · " + editNote(s, d)}</span>
          </p>
          {isBoss(s) && <BossBox d={d} />}
        </>
      )}
    </div>
  );
}
