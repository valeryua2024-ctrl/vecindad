"use client";

import { useEffect, useRef, useState } from "react";
import { useApp } from "../../AppContext";
import type { Day } from "@/data/days";
import { meName } from "@/lib/rules";
import { shrinkPhoto } from "@/lib/media";

export default function PhotoActivity({ d }: { d: Day }) {
  const { s, answer, toast } = useApp();
  const ref = useRef<HTMLInputElement>(null);
  const savedPhoto = typeof s.r[d.n] === "string" ? (s.r[d.n] as string) : null;
  const [draftPhoto, setDraftPhoto] = useState<string | null>(null);
  const photo = draftPhoto || savedPhoto;

  useEffect(() => { setDraftPhoto(null); }, [d.n, savedPhoto]);

  const choose = () => {
    if (s.cloudReady) ref.current?.click();
    else toast("Entre a una vecindad para guardar la foto en la base de datos del grupo.");
  };
  const save = () => {
    if (!draftPhoto) return;
    answer(d, draftPhoto);
    setDraftPhoto(null);
  };

  return (
    <>
      {photo && <figure className="pola">
        <div className="ph" style={{ backgroundImage: `url(${photo})` }} />
        <figcaption>{draftPhoto ? "Foto lista para enviar" : meName(s)}</figcaption>
      </figure>}
      <input ref={ref} type="file" accept="image/*" hidden onChange={(e) => {
        const file = e.target.files?.[0];
        if (file) shrinkPhoto(file).then((value) => { setDraftPhoto(value); toast("Foto lista. Toca «Guardar foto» para enviarla a la sala."); }, () => toast("No se pudo leer esa foto, intente con otra"));
        e.target.value = "";
      }} />
      <div className="row">
        <button className="btn alt" type="button" onClick={choose}>{draftPhoto ? "Elegir otra foto" : savedPhoto ? "Cambiar mi foto" : "Subir mi foto"}</button>
        {draftPhoto && <button className="btn" type="button" onClick={save}>Guardar foto</button>}
        {!draftPhoto && savedPhoto && <button className="btn alt" type="button" onClick={() => answer(d, undefined)}>Quitar</button>}
      </div>
      <p className="note">{s.cloudReady ? draftPhoto ? "La foto se enviará a la base de datos al tocar «Guardar foto»." : "La foto se guarda en la base de datos de esta vecindad." : "Para guardar y compartir una foto, entre a una vecindad."}</p>
    </>
  );
}
