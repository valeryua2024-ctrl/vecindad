"use client";

import { useState } from "react";
import { useApp } from "../AppContext";
import Sticker from "../ui/Sticker";
import { copyText } from "@/lib/clipboard";

/** Configuración de la sala o panel dedicado para compartir la invitación. */
export default function RoomSettings({ mode = "manage" }: { mode?: "manage" | "share" }) {
  const { s, renameSharedRoom, startAnotherRoom, toast } = useApp();
  const [room, setRoom] = useState(s.room);
  const [saving, setSaving] = useState(false);
  const inviteUrl = typeof window !== "undefined" && s.cloudRoomCode ? `${window.location.origin}?sala=${s.cloudRoomCode}` : "";
  const msg = s.cloudReady && s.cloudRoomCode
    ? `Mija, la invito a nuestro calendario de adviento. Entre a la sala "${s.room}" aquí: ${inviteUrl}. No se aceptan excusas.`
    : `Mija, la invito a nuestro calendario de adviento. Entre a la sala "${s.room}" con el código VECI-27. No se aceptan excusas.`;
  const saveRoomName = async () => {
    setSaving(true);
    try {
      await renameSharedRoom(room);
      toast("Nombre actualizado");
    } catch (error) {
      toast(error instanceof Error ? error.message : "No se pudo guardar el nombre");
    } finally {
      setSaving(false);
    }
  };
  if (mode === "share") return (
    <div className="card room-share-card">
      <h3>Invita a tus vecinas</h3>
      <p>Al abrir este enlace entran directamente a <b>{s.room}</b>.</p>
      {s.cloudRoomCode && <p><b>Código de la sala: </b><code>{s.cloudRoomCode}</code></p>}
      <div className="capbox">{msg}</div>
      <div className="row">
        {inviteUrl && <button className="btn alt sm" type="button" onClick={() => copyText(inviteUrl, toast)}>Copiar enlace</button>}
        <button className="btn sm" type="button" onClick={() => copyText(msg, toast)}>Copiar invitación</button>
        <a className="btn alt sm" href={"https://wa.me/?text=" + encodeURIComponent(msg)} target="_blank" rel="noopener noreferrer">Enviar por WhatsApp</a>
      </div>
    </div>
  );
  return (
    <div className="card">
      <div className="ahead">
        <Sticker name="bus" a="#FFC918" b="#D81E27" />
        <div><small>Solo lo ve la dueña del aviso</small><h2>Atendido por su propietaria</h2></div>
      </div>
      <div>
        <label htmlFor="room-name" className="note">Nombre de la sala</label>
        <div className="row">
          <input type="text" id="room-name" value={room} onChange={(e) => setRoom(e.target.value)} />
          <button className="btn sm" type="button" disabled={saving} onClick={() => void saveRoomName()}>{saving ? "Guardando…" : "Guardar"}</button>
        </div>
      </div>
      <p><b>Encuentro: </b>entre el 24 y el 31 de diciembre. La fecha se vota el día 3 y la dueña la anuncia el día 4.</p>
      <p><b>Dinámicas: </b>las 24 son fijas para todas las salas. Aquí no hay chat: para conversar está el grupo de WhatsApp.</p>
      {s.cloudReady && <button className="btn alt sm" type="button" onClick={() => {
        if (window.confirm("La sala actual seguirá guardada. Para volver a ella necesitará su enlace de invitación. ¿Quiere empezar otra sala?")) startAnotherRoom();
      }}>Crear otra sala</button>}
    </div>
  );
}
