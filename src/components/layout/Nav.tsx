"use client";

import { useApp, type View } from "../AppContext";
import { isBoss, videoLocked } from "@/lib/rules";

/* La dueña puede abrir el videíto en cualquier momento; las invitadas no tienen acceso. */
export default function Nav() {
  const { s, view, toast } = useApp();
  const locked = !isBoss(s) && videoLocked(s);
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
      {isBoss(s) && link("recuerdo", "El videíto")}
    </nav>
  );
}
