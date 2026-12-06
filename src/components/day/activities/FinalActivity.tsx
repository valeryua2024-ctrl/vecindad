"use client";

import { useEffect, useState } from "react";
import { useApp } from "../../AppContext";
import TextActivity from "./TextActivity";
import type { Day } from "@/data/days";
import { secretGiver } from "@/lib/rules";
import { getMyCloudSecretDedication } from "@/lib/cloud";

/** Día 24: llega el mensaje de la amiga secreta, se escribe lo del año viejo y sale el resumen del encuentro */
export default function FinalActivity({ d }: { d: Day }) {
  const { s, toast } = useApp();
  const [cloudMessage, setCloudMessage] = useState<string | null>(null);
  useEffect(() => {
    if (!s.cloudReady || !s.cloudRoomId) return;
    let active = true;
    void getMyCloudSecretDedication(s.cloudRoomId).then((message) => { if (active) setCloudMessage(message); }).catch((error: unknown) => {
      if (active) toast(error instanceof Error ? `No se pudo cargar su dedicatoria: ${error.message}` : "No se pudo cargar su dedicatoria.");
    });
    return () => { active = false; };
  }, [s.cloudReady, s.cloudRoomId, s.cloudAnswers, toast]);
  const giver = secretGiver(s);
  const sender = giver && s.cloudMembers.find((member) => member.display_name === giver);
  const ownAnswer = sender && s.cloudAnswers.find((answer) => answer.day_n === 11 && answer.member_id === sender.user_id)?.value;
  const actualMessage = s.cloudReady ? cloudMessage : ownAnswer;
  const messageText = actualMessage && typeof actualMessage === "object" && !Array.isArray(actualMessage) && "message" in actualMessage
    ? actualMessage.message
    : Array.isArray(actualMessage) ? actualMessage.join(", ") : actualMessage == null ? "" : String(actualMessage);
  return (
    <>
      {(s.cloudReady ? !!messageText : !!giver && !!messageText) ? (
        <div className="ui">
          <h3>Su amiga secreta le escribió</h3>
          <div className="paper">{messageText}</div>
          <p className="note">Quién se lo escribió se descubre en el encuentro.</p>
        </div>
      ) : (
        <p className="meta"><i /><span>El mensaje aparecerá aquí cuando su amiga secreta lo haya enviado y quede guardado en la sala.</span></p>
      )}
      <TextActivity d={d} />

    </>
  );
}
