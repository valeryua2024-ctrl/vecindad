"use client";

import { useRef, useState } from "react";
import { useApp } from "../AppContext";
import FacePhotoPicker from "../avatar/FacePhotoPicker";
import AvatarCanvas from "../ui/AvatarCanvas";
import { CHARACTER_TEMPLATES } from "@/data/character-templates";
import { dayOf } from "@/data/days";
import { isDone } from "@/lib/rules";
import { cloudErrorMessage } from "@/lib/cloud";
import type { FaceCrop } from "@/lib/state";

type JoinStep = 1 | 2 | 3 | 4;

/* El enlace de invitación lleva a este ingreso guiado: nombre, foto y entrada. */
export default function JoinView() {
  const { s, get, update, toast, boom, openDay, reserveSharedCharacter, joinSharedRoom } = useApp();
  const [name, setName] = useState(() => s.cloudMemberId ? s.name : "");
  const [joining, setJoining] = useState(false);
  const [preparingCharacter, setPreparingCharacter] = useState(false);
  const [face, setFace] = useState<string | null>(() => s.cloudMemberId ? s.face : null);
  const [stage, setStage] = useState<HTMLDivElement | null>(null);
  const [activeStep, setActiveStep] = useState<JoinStep>(() => s.cloudMemberId && s.face ? 3 : 1);
  const reservationPending = useRef(false);
  const hasName = Boolean(name.trim());
  const characterId = s.characterId || s.av.templateId;
  const assigned = CHARACTER_TEMPLATES.find((item) => item.id === characterId) || CHARACTER_TEMPLATES[0];
  const hasCharacter = Boolean(characterId) && (!s.inviteCode || Boolean(s.cloudMemberId));
  const canAdjustCharacter = hasName && Boolean(face) && hasCharacter && !preparingCharacter;
  const canEnter = canAdjustCharacter;

  const setFaceCrop = (value: string, source: string, crop: FaceCrop, dimensions: { w: number; h: number }) => {
    const newPhoto = source !== (s.faceSrc || null);
    setFace(value);
    update((x) => { x.face = value; x.faceSrc = source; x.fc = crop; x.fd = dimensions; });
    if (s.inviteCode && !s.cloudRoomId && !reservationPending.current) {
      reservationPending.current = true;
      setPreparingCharacter(true);
      void reserveSharedCharacter(s.inviteCode, name.trim(), value).then(() => {
        setActiveStep(3);
      }).catch((error: unknown) => {
        reservationPending.current = false;
        toast(`No se pudo asignar tu personaje: ${cloudErrorMessage(error, "inténtalo de nuevo")}`);
      }).finally(() => setPreparingCharacter(false));
      return;
    }
    if ((!s.inviteCode || s.cloudMemberId) && newPhoto) setActiveStep(3);
  };

  const enter = async () => {
    const n = name.trim();
    if (!n) {
      setActiveStep(1);
      return toast("Escriba su nombre pa' poder entrar");
    }
    if (!face || !hasCharacter) {
      setActiveStep(2);
      return toast("Primero carga tu foto y acomoda el personaje que te tocó");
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
              onBlur={() => { if (name.trim()) setActiveStep(2); }}
              onChange={(event) => {
                const value = event.target.value;
                setName(value);
                if (!value.trim()) setActiveStep(1);
              }}
            />
          </div>
        </section>

        <section {...stepProps(2, Boolean(face))}>
          <button className="join-step-heading" type="button" onClick={() => setActiveStep(2)} disabled={!hasName || preparingCharacter} aria-expanded={activeStep === 2}>
            <span className="join-step-number" aria-hidden="true">{face ? "✓" : "2"}</span>
            <span className="join-step-label">Sube aquí tu foto</span>
            {face && activeStep !== 2 && <span className="join-step-status">Foto lista</span>}
          </button>
          <div className="join-step-content">
            <div className="join-photo-slot" data-selected={Boolean(face)}>
              <span className="join-photo-icon" aria-hidden="true">
                <svg viewBox="0 0 48 48" focusable="false"><rect x="5" y="7" width="38" height="34" rx="4"/><circle cx="32" cy="17" r="4"/><path d="m8 35 11-12 8 8 5-5 8 9"/></svg>
              </span>
              <FacePhotoPicker face={face} faceSrc={s.faceSrc || null} crop={s.fc || null} dimensions={s.fd || null} disabled={!hasName || preparingCharacter} onFace={setFaceCrop} onError={toast} />
              <span className="join-photo-hint" aria-live="polite">{preparingCharacter ? "Buscando un personaje libre para ti…" : face ? "¡Listo! Tu foto quedó cargada." : "Toca para elegir una foto de tu cara"}</span>
            </div>
          </div>
        </section>

        <section {...stepProps(3, hasCharacter && Boolean(face))}>
          <button className="join-step-heading" type="button" onClick={() => setActiveStep(3)} disabled={!canAdjustCharacter} aria-expanded={activeStep === 3}>
            <span className="join-step-number" aria-hidden="true">3</span>
            <span className="join-step-label">Acomoda tu personaje</span>
            {hasCharacter && activeStep !== 3 && <span className="join-step-status">Te tocó al azar</span>}
          </button>
          <div className="join-step-content join-character-content">
            <p className="join-character-name">Te tocó: <strong>{assigned.name}</strong>. Mueve y pellizca tu foto para acomodarla.</p>
            <div className="character-preview join-character-preview" ref={setStage}>
              <AvatarCanvas look={{ ...s.av, templateId: characterId || assigned.id, face }} px={260} />
            </div>
            <FacePhotoPicker face={face} faceSrc={s.faceSrc || null} crop={s.fc || null} dimensions={s.fd || null} faceWindow={assigned.face} stage={stage} onAdjustmentComplete={() => setActiveStep(4)} onFace={setFaceCrop} onError={toast} />
          </div>
        </section>

        <section {...stepProps(4, false)}>
          <button className="join-step-heading" type="button" onClick={() => setActiveStep(4)} disabled={!canEnter} aria-expanded={activeStep === 4}>
            <span className="join-step-number" aria-hidden="true">4</span>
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
