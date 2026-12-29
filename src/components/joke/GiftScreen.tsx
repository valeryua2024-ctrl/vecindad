"use client";

import { useEffect, useState } from "react";
import { useApp } from "../AppContext";
import { getCloudGiftMissing } from "@/lib/cloud";
import { missingActivities } from "@/lib/rules";

export default function GiftScreen() {
  const { s, closeJoke, openDay, go } = useApp();
  const [step, setStep] = useState<"intro" | "gift">(() =>
    typeof window !== "undefined" && sessionStorage.getItem("vecindad:gift-return") === "1" ? "gift" : "intro");
  const [missing, setMissing] = useState<number[] | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => { sessionStorage.removeItem("vecindad:gift-return"); }, []);

  useEffect(() => {
    let active = true;
    if (!s.cloudReady || !s.cloudRoomId) {
      setMissing(missingActivities(s));
      return;
    }
    setMissing(null);
    setError(false);
    void getCloudGiftMissing(s.cloudRoomId).then((days) => {
      if (active) setMissing(days);
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
    // Se consulta de nuevo cada vez que se abre el regalo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.cloudReady, s.cloudRoomId, attempt]);

  const next = missing?.[0];
  const openPending = () => {
    if (next == null) return;
    sessionStorage.setItem("vecindad:gift-day", String(next));
    closeJoke(false);
    openDay(next);
  };
  const openVideo = () => {
    sessionStorage.removeItem("vecindad:gift-day");
    closeJoke(false);
    sessionStorage.setItem("vecindad:autoplay-video", "1");
    go("recuerdo");
  };

  return (
    <div className="joke-screen gift-screen" role="dialog" aria-modal="true" aria-labelledby="gift-title" style={{ "--jc": "#c31625", "--fs": "clamp(2.6rem,11vw,5.5rem)" } as React.CSSProperties}>
      <div className="jk-body">
        <p className="jk-label">Día 24 · La Vecindad</p>
        <h2 className="jk" id="gift-title">
          {step === "intro" ? <>¡Pst, pst! Tienes un <span className="hl">regalo</span> debajo de tu arbolito. Ven y destápalo.</>
            : missing === null ? "Revisando tus ventanitas…"
            : next != null ? <>Primero termina tus <span className="hl">dinámicas diarias</span></>
            : <>¡Terminaste todas tus actividades! Aquí tienes tu <span className="hl">regalo</span></>}
        </h2>
        <div className="jk-wait">
          {step === "intro" ? <button className="jk-go jk-final-action" type="button" onClick={() => setStep("gift")}>Destapar mi regalo</button>
            : error ? <><p className="jk-s">No pudimos revisar tus actividades. Intenta de nuevo.</p><button className="jk-go jk-final-action" type="button" onClick={() => setAttempt((n) => n + 1)}>Intentar de nuevo</button></>
            : missing === null ? <p className="jk-s" role="status">Un momentico…</p>
            : next != null ? <><p className="jk-w">Te falta el día {next}</p><button className="jk-go jk-final-action" type="button" onClick={openPending}>Ir al día {next} →</button></>
            : <button className="jk-go jk-final-action" type="button" onClick={openVideo}>Ver mi video →</button>}
        </div>
        <button className="jk-link" type="button" onClick={() => { sessionStorage.removeItem("vecindad:gift-day"); closeJoke(true); go("calendario"); }}>Volver al calendario</button>
      </div>
    </div>
  );
}
