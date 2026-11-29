"use client";

import { useState } from "react";
import { useApp } from "../AppContext";
import FacePhotoPicker from "../avatar/FacePhotoPicker";
import { dayOf } from "@/data/days";
import { isDone } from "@/lib/rules";
import { cloudErrorMessage } from "@/lib/cloud";
import type { FaceCrop } from "@/lib/state";

type JoinStep = 1 | 2 | 3;

/* El enlace de invitación lleva a este ingreso guiado: nombre, foto y entrada. */
export default function JoinView() {
  const { s, get, update, toast, boom, openDay, joinSharedRoom } = useApp();
  const [name, setName] = useState("");
  const [joining, setJoining] = useState(false);
  const [face, setFace] = useState<string | null>(null);
  const [activeStep, setActiveStep] = useState<JoinStep>(1);
  const hasName = Boolean(name.trim());
  const canEnter = hasName && Boolean(face);

  const setFaceCrop = (value: string, source: string, crop: FaceCrop, dimensions: { w: number; h: number }) => {
    setFace(value);
    update((x) => { x.face = value; x.faceSrc = source; x.fc = crop; x.fd = dimensions; });
    setActiveStep(3);
  };

  const enter = async () => {
    const n = name.trim();
    if (!n) {
      setActiveStep(1);
      return toast("Escriba su nombre pa' poder entrar");
    }
    if (!face) {
      setActiveStep(2);
      return toast("Suba una foto de su cara para el personaje");
    }
    if (s.inviteCode) {
      setJoining(true);
      try {
        await joinSharedRoom(s.inviteCode, n, face);
      } catch (error) {
        toast(`No se pudo guardar su foto y entrar: ${cloudErrorMessage(error, "inténtelo de nuevo")}`);
        setJoining(false);
        return;
      }
    } else {
      update((x) => { x.name = n; x.role = "amiga"; x.sel = x.sim; x.face = face; });
    }
    boom();
    toast(n + " entró a " + s.room);
    setTimeout(() => {
      const cur = get();
      if (cur.unboxed && !isDone(cur, dayOf(cur.sim))) openDay(cur.sim);
    }, 900);
  };

  const stepProps = (step: JoinStep, complete: boolean) => ({
    className: "join-step",
    "data-active": activeStep === step,
    "data-complete": complete,
    "aria-current": activeStep === step ? "step" as const : undefined,
  });

  return (
    <main className="join-flow" aria-labelledby="join-title">
      <header className="join-heading">
        <p className="join-kicker">Adviento entre amigas · 2026</p>
        <h1 id="join-title">La Vecindad</h1>
        <p className="join-tagline">¡Sigamos compartiendo juntas!</p>
      </header>

      <div className="join-steps" aria-label="Pasos para entrar a la vecindad">
        <section {...stepProps(1, hasName)}>
          <button className="join-step-heading" type="button" onClick={() => setActiveStep(1)} aria-expanded={activeStep === 1}>
            <span className="join-step-number" aria-hidden="true">{hasName ? "✓" : "1"}</span>
            <span className="join-step-label">Escribe tu nombre</span>
            {hasName && activeStep !== 1 && <span className="join-step-status">{name.trim()}</span>}
          </button>
          <div className="join-step-content">
            <label className="visually-hidden" htmlFor="j-name">Escribe tu nombre o apodo</label>
            <input
              type="text"
              id="j-name"
              autoComplete="name"
              placeholder="Tu nombre o apodo"
              value={name}
              maxLength={48}
              onFocus={() => setActiveStep(1)}
              onChange={(event) => {
                const value = event.target.value;
                setName(value);
                setActiveStep(value.trim() ? 2 : 1);
              }}
            />
          </div>
        </section>

        <section {...stepProps(2, Boolean(face))}>
          <button className="join-step-heading" type="button" onClick={() => setActiveStep(2)} aria-expanded={activeStep === 2}>
            <span className="join-step-number" aria-hidden="true">{face ? "✓" : "2"}</span>
            <span className="join-step-label">Sube aquí tu foto</span>
            {face && activeStep !== 2 && <span className="join-step-status">Foto lista</span>}
          </button>
          <div className="join-step-content">
            <div className="join-photo-slot" data-selected={Boolean(face)}>
              <span className="join-photo-icon" aria-hidden="true">
                <svg viewBox="0 0 48 48" focusable="false"><rect x="5" y="7" width="38" height="34" rx="4"/><circle cx="32" cy="17" r="4"/><path d="m8 35 11-12 8 8 5-5 8 9"/></svg>
              </span>
              <FacePhotoPicker face={face} faceSrc={s.faceSrc || null} crop={s.fc || null} dimensions={s.fd || null} onFace={setFaceCrop} onError={toast} />
              <span className="join-photo-hint" aria-live="polite">{face ? "¡Listo! Tu foto quedó cargada." : "Toca para elegir una foto de tu cara"}</span>
            </div>
          </div>
        </section>

        <section {...stepProps(3, canEnter)}>
          <button className="join-step-heading" type="button" onClick={() => setActiveStep(3)} aria-expanded={activeStep === 3}>
            <span className="join-step-number" aria-hidden="true">3</span>
            <span className="join-step-label">Entra a la vecindad</span>
          </button>
          <div className="join-step-content join-entry-content">
            <button className="join-enter" type="button" disabled={!canEnter || joining} onClick={enter}>
              <svg className="join-lock" viewBox="0 0 32 36" aria-hidden="true" focusable="false">
                <path className="join-lock-shackle" d={canEnter ? "M9 15V10a7 7 0 0 1 13-3" : "M9 15V10a7 7 0 0 1 14 0v5"} />
                <rect x="5" y="14" width="22" height="18" rx="4" />
                <circle cx="16" cy="22" r="2" />
                <path d="M16 24v3" />
              </svg>
              <span>{joining ? "Entrando…" : "Entrar"}</span>
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
