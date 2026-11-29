"use client";

import { useApp } from "../../AppContext";
import TextActivity from "./TextActivity";
import type { Day } from "@/data/days";
import { secretGiver } from "@/lib/rules";

/** Día 24: llega el mensaje de la amiga secreta, se escribe lo del año viejo y sale el resumen del encuentro */
export default function FinalActivity({ d }: { d: Day }) {
  const { s } = useApp();
  const giver = secretGiver(s);
  const sender = giver && s.cloudMembers.find((member) => member.display_name === giver);
  const actualMessage = sender && s.cloudAnswers.find((answer) => answer.day_n === 11 && answer.member_id === sender.user_id)?.value;
  return (
    <>
      {giver && actualMessage ? (
        <div className="ui">
          <h3>Su amiga secreta le escribió</h3>
          <div className="paper">{Array.isArray(actualMessage) ? actualMessage.join(", ") : String(actualMessage)}</div>
          <p className="note">Quién se lo escribió se descubre en el encuentro.</p>
        </div>
      ) : (
        <p className="meta"><i /><span>El mensaje aparecerá aquí cuando su amiga secreta lo haya enviado y quede guardado en la sala.</span></p>
      )}
      <TextActivity d={d} />

    </>
  );
}
