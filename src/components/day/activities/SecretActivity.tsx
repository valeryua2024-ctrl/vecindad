"use client";

import { useEffect, useState } from "react";
import { useApp } from "../../AppContext";
import TextActivity from "./TextActivity";
import type { Day } from "@/data/days";

/** Día 11: escribirle a la amiga del papelito. Le llega el 24, sin firma. */
export default function SecretActivity({ d }: { d: Day }) {
  const { s, openDay, drawSecretFriend, toast } = useApp();
  const [attempted, setAttempted] = useState(false);
  const [failure, setFailure] = useState("");
  useEffect(() => {
    if (!s.cloudReady || s.secretRecipientId || attempted) return;
    setAttempted(true);
    void drawSecretFriend().catch((error: unknown) => {
      const message = error instanceof Error ? error.message : "No se pudo cargar su amiga secreta.";
      setFailure(message); toast(message);
    });
  }, [s.cloudReady, s.secretRecipientId, attempted, drawSecretFriend, toast]);
  if (s.cloudReady && !s.secretRecipientId) return (
    <div className="meta"><i /><span>{failure || "Buscando su papelito para mostrarle a quién le escribe…"}</span>
      {failure && <button className="btn alt sm" type="button" onClick={() => { setFailure(""); setAttempted(false); }}>Intentar de nuevo</button>}
    </div>
  );
  if (!s.draw)
    return (
      <>
        <p className="meta"><i /><span>Primero saque su papelito en el día 10 para saber a quién le escribe.</span></p>
        <div className="row"><button className="btn" type="button" onClick={() => openDay(10)}>Ir al día 10</button></div>
      </>
    );
  return <TextActivity d={d} />;
}
