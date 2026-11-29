"use client";

import { useEffect, useRef, useState } from "react";
import { useApp } from "../../AppContext";
import type { Day } from "@/data/days";
import { clearGozo, gozo, setGozo } from "@/lib/media";

export default function VideoActivity({ d }: { d: Day }) {
  const { s, answer, toast } = useApp();
  const ref = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const name = typeof s.r[d.n] === "string" ? (s.r[d.n] as string) : null;

  useEffect(() => {
    if (!draft) { setPreview(null); return; }
    const url = URL.createObjectURL(draft);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [draft]);

  const submit = () => {
    if (!draft) return;
    setGozo(draft);
    answer(d, draft.name || "video");
    setDraft(null);
  };

  return (
    <>
      {preview && <video src={preview} controls playsInline style={{ width: "100%", maxWidth: 320, border: "3px solid var(--ink)", background: "#000" }} />}
      {!preview && name && gozo.url && <video src={gozo.url} controls playsInline style={{ width: "100%", maxWidth: 320, border: "3px solid var(--ink)", background: "#000" }} />}
      {!preview && name && !gozo.url && <p className="meta"><i className="ok" /><span>Video enviado: {name}</span></p>}
      <input ref={ref} type="file" accept="video/*" hidden onChange={(e) => {
        const file = e.target.files?.[0];
        if (file) { setDraft(file); toast("Video listo. Toca «Enviar video» cuando quieras mandarlo."); }
        e.target.value = "";
      }} />
      <div className="row">
        <button className="btn alt" type="button" onClick={() => ref.current?.click()}>{draft ? "Elegir otro video" : name ? "Cambiar mi video" : "Grabar o subir mi video"}</button>
        {draft && <button className="btn" type="button" onClick={submit}>Enviar video</button>}
        {!draft && name && <button className="btn alt" type="button" onClick={() => { clearGozo(); answer(d, undefined); }}>Quitar</button>}
      </div>
      <p className="note">Con 10 o 15 segundos basta. El video se envía a la sala al tocar «Enviar video».</p>
    </>
  );
}
