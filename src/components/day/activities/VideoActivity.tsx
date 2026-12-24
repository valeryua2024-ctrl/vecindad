"use client";

import { useEffect, useRef, useState } from "react";
import { useApp } from "../../AppContext";
import type { Day } from "@/data/days";
import { clearGozo, gozo, setGozo } from "@/lib/media";
import { deleteCloudGozo, getCloudGozoUrl, getLocalVideoDuration, uploadCloudGozo } from "@/lib/cloud";
import type { GozoUploadAnswer } from "@/lib/state";

/** Guardar el video del gozo (día 16) para incluirlo en el videíto final de la vecindad. */
export default function VideoActivity({ d }: { d: Day }) {
  const { s, answer, toast } = useApp();
  const ref = useRef<HTMLInputElement>(null);
  const value = s.r[d.n];
  const uploaded = value && typeof value === "object" && !Array.isArray(value) && "kind" in value && value.kind === "gozo" ? value as GozoUploadAnswer : null;
  const name = typeof value === "string" ? value : uploaded?.filename || null;
  const [sharedUrl, setSharedUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!uploaded?.storage_path) { setSharedUrl(null); return; }
    let active = true;
    void getCloudGozoUrl(uploaded.storage_path).then((url) => { if (active) setSharedUrl(url); })
      .catch((error: unknown) => { if (active) toast(error instanceof Error ? `No se pudo abrir el video: ${error.message}` : "No se pudo abrir el video."); });
    return () => { active = false; };
  }, [uploaded?.storage_path, toast]);
  return (
    <>
      {name && (gozo.url || sharedUrl) && <video src={gozo.url || sharedUrl || undefined} controls playsInline style={{ width: "100%", maxWidth: 320, border: "3px solid var(--ink)", background: "#000" }} />}
      {name && !gozo.url && !sharedUrl && <p className="meta"><i className="ok" /><span>Video guardado en la sala: {name}</span></p>}
      <input
        ref={ref} type="file" accept="video/*" hidden disabled={saving}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            setSaving(true);
            void (async () => {
              try {
                if (s.cloudReady && s.cloudRoomId && s.cloudMemberId) {
                  const duration = await getLocalVideoDuration(f);
                  const saved = await uploadCloudGozo(s.cloudRoomId, s.cloudMemberId, f, duration, uploaded?.storage_path);
                  setGozo(f);
                  answer(d, saved);
                  toast("El gozo quedó guardado para la vecindad.");
                } else {
                  setGozo(f);
                  answer(d, f.name || "video");
                }
              } catch (error) {
                toast(error instanceof Error ? `No se pudo guardar el video: ${error.message}` : "No se pudo guardar el video.");
              } finally { setSaving(false); }
            })();
          }
          e.target.value = "";
        }}
      />
      <div className="row">
        <button className="btn" type="button" disabled={saving} onClick={() => ref.current?.click()}>{saving ? "Guardando video…" : name ? "Cambiar mi video" : "Grabar o subir mi video"}</button>
        {name && <button className="btn alt" type="button" disabled={saving} onClick={() => {
          setSaving(true);
          void (async () => {
            try {
              if (uploaded?.storage_path) await deleteCloudGozo(uploaded.storage_path);
              clearGozo(); answer(d, undefined); setSharedUrl(null);
            } catch (error) {
              toast(error instanceof Error ? `No se pudo quitar el video: ${error.message}` : "No se pudo quitar el video.");
            } finally { setSaving(false); }
          })();
        }}>Quitar</button>}
      </div>
      <p className="note">{s.cloudReady ? "Con 10 o 15 segundos basta. El video queda guardado en la sala y la dueña lo puede incluir en el videíto del encuentro." : "Con 10 o 15 segundos basta. Cuando entre a una sala compartida, su video quedará guardado para el videíto del encuentro."}</p>
    </>
  );
}
