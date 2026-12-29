"use client";

import { useApp, type View } from "../AppContext";
import { dayOf } from "@/data/days";
import { hasWatchedGift, isBoss, isDone, videoLocked } from "@/lib/rules";

/* El regalo se abre desde el día 24 para cada integrante. */
export default function Nav() {
  const { s, view, toast } = useApp();
  const locked = videoLocked(s) || !isDone(s, dayOf(24));
  const link = (v: View, label: string) => (
    <a
      href={"#" + v}
      aria-current={view === v ? "page" : undefined}
      className={v === "recuerdo" && locked ? "locked" : undefined}
      aria-disabled={v === "recuerdo" && locked ? true : undefined}
      onClick={(e) => {
        if (v === "recuerdo" && locked) { e.preventDefault(); toast("El videíto se abre el 24 de diciembre, con la última ventanita"); }
      }}
    >
      {label}
    </a>
  );
  return (
    <nav className="app-nav" data-role={s.role} aria-label="Secciones">
      {link("calendario", "Calendario")}
      {link("encuentro", "Nuestro encuentro")}
      {!locked && (isBoss(s) || hasWatchedGift(s)) && link("recuerdo", "El videíto")}
    </nav>
  );
}
