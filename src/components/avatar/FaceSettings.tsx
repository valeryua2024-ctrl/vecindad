"use client";

import { useState } from "react";
import { useApp } from "../AppContext";
import FacePhotoPicker from "./FacePhotoPicker";
import { CHARACTER_TEMPLATES } from "@/data/character-templates";
import { cloudConfigured, cloudErrorMessage, saveCloudFace } from "@/lib/cloud";
import AvatarCanvas from "../ui/AvatarCanvas";
import type { FaceCrop } from "@/lib/state";

export default function FaceSettings() {
  const { s, update, toast } = useApp();
  const [saving, setSaving] = useState(false);
  const [stage, setStage] = useState<HTMLDivElement | null>(null);
  const face = s.face;
  const assigned = CHARACTER_TEMPLATES.find((item) => item.id === (s.characterId || s.av.templateId));
  const setFaceCrop = (value: string, source: string, crop: FaceCrop, dimensions: { w: number; h: number }) => {
    update((x) => { x.face = value; x.faceSrc = source; x.fc = crop; x.fd = dimensions; });
  };
  const save = async () => {
    if (!face) return toast("Suba una foto de su cara para el video");
    setSaving(true);
    try {
      if (!cloudConfigured) throw new Error("La base de datos de la vecindad no está configurada; no guardé la foto en el navegador.");
      if (!s.cloudReady || !s.cloudRoomId) throw new Error("La sala todavía no se conectó. Recargue la página y vuelva a guardar la foto.");
      await saveCloudFace(s.cloudRoomId, face);
      update((x) => { x.face = face; x.setupStep = null; });
      toast("Su personaje quedó guardado en la base de datos de la vecindad");
    } catch (error) {
      toast(`No se pudo guardar la foto: ${cloudErrorMessage(error, "inténtelo de nuevo")}`);
    } finally { setSaving(false); }
  };
  return <div className="face-settings-content">
    <div className="character-preview" ref={setStage}>
      <AvatarCanvas look={{ ...s.av, templateId: s.characterId || s.av.templateId, face }} px={220} />
    </div>
    <FacePhotoPicker face={face} faceSrc={s.faceSrc || null} crop={s.fc || null} dimensions={s.fd || null} faceWindow={assigned?.face} stage={stage} onFace={setFaceCrop} onError={toast} />
    <button className="btn" type="button" disabled={saving || !face} onClick={() => void save()}>{saving ? "Guardando…" : "Guardar mi foto"}</button>
  </div>;
}

