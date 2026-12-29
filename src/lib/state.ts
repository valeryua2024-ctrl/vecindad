import { DEFAULT_LOOK, type AvatarLook } from "@/data/avatar-options";
import { CHARACTER_TEMPLATES } from "@/data/character-templates";

/* Estado de la sala y de quien la está usando. Las respuestas y preferencias se conservan
   en localStorage; los datos de imagen se mantienen en memoria y se guardan en la base de datos. */

export type Role = "creadora" | "amiga" | "invitada";
export interface SecretMessageAnswer { recipient_id: string; message: string }
export interface GozoUploadAnswer { kind: "gozo"; storage_path: string; filename: string; content_type: string; duration_seconds?: number }
export interface SharedGozoVideo { memberId: string; name: string; url: string; duration?: number }
export interface VideoDedication { recipient_id: string; recipient_name: string; message: string }
export interface RoomGift {
  missing: number[];
  answers?: RoomAnswer[];
  tallies?: Record<number, Record<string, number>>;
  dedication?: string | null;
}
export type Answer = string | string[] | number[] | boolean | SecretMessageAnswer | GozoUploadAnswer;
export interface FaceCrop { cx: number; cy: number; w: number; rotation?: number }
export interface RoomMember { room_id: string; user_id: string; display_name: string; role: "owner" | "member"; character_id: string; face_data: string | null }
export interface RoomAnswer { room_id: string; member_id: string; day_n: number; value: Answer; updated_at: string }

export interface AppState {
  /** Día simulado ("hoy es") del prototipo */
  sim: number;
  /** Ventanita abierta en pantalla */
  sel: number;
  role: Role;
  name: string;
  room: string;
  /** Lo que la dueña eligió para el videíto en cada día */
  feat: Record<number, string>;
  /** Versión de las opciones locales del personaje. */
  avatarVersion?: number;
  sound: boolean;
  /** Ya se soltó el lazo de la caja */
  unboxed: boolean;
  av: AvatarLook;
  face: string | null;
  faceSrc?: string | null;
  fc?: FaceCrop | null;
  fd?: { w: number; h: number } | null;
  /** Lugares propuestos (día 15) y planes propuestos (día 12) */
  extra: string[];
  ext12: string[];
  closed: Record<number, boolean>;
  /** Respuestas propias, por número de día */
  r: Record<number, Answer>;
  /** A quién le tocó en el amigo secreto, y el reparto completo */
  draw: string | null;
  drawP?: Record<string, string> | null;
  /** Frase editable del día 17 */
  q17?: string;
  /** Conexión de sala compartida; vacía en modo prototipo local. */
  cloudRoomId?: string | null;
  cloudRoomCode?: string | null;
  cloudMemberId?: string | null;
  watchedGiftFor?: string;
  characterId?: string | null;
  cloudRole?: "owner" | "member" | null;
  cloudReady?: boolean;
  cloudMembers: RoomMember[];
  cloudAnswers: RoomAnswer[];
  recapTallies?: Record<number, Record<string, number>>;
  secretRecipientId?: string | null;
  inviteCode?: string | null;
  /** Paso pendiente de configuración inicial para la dueña de una sala nueva. */
  setupStep?: "character" | null;
}

export const DEFAULT_STATE: AppState = {
  sim: 12,
  sel: 12,
  role: "creadora",
  name: "",
  room: "La Vecindad",
  feat: {},
  avatarVersion: 4,
  sound: true,
  unboxed: false,
  av: { ...DEFAULT_LOOK },
  face: null,
  characterId: null,
  extra: [],
  ext12: [],
  closed: {},
  r: {},
  draw: null,
  cloudRoomId: null,
  cloudRoomCode: null,
  cloudMemberId: null,
  cloudRole: null,
  cloudReady: false,
  cloudMembers: [],
  cloudAnswers: [],
  inviteCode: null,
  setupStep: null,
};

export interface RoomRepository {
  load(): AppState;
  save(state: AppState): void;
}

const STORAGE_KEY = "adviento-vecindad-v1";
const localRandomCharacter = () => CHARACTER_TEMPLATES[5 + Math.floor(Math.random() * (CHARACTER_TEMPLATES.length - 5))].id;
/** Never persist photo data in browser storage; the shared room database is the source of truth. */
function withoutStoredPhotos(state: AppState): AppState {
  const clean = structuredClone(state);
  const prototypeAnswers: Record<number, Answer> = {
    1: "🌱 💼 💛",
    3: ["28 de diciembre", "29 de diciembre"],
    4: ["Dani"],
    5: "Volver a reunirnos después de tanto tiempo.",
    6: ["Medias"],
    9: [10000, 30000],
  };
  for (const [day, value] of Object.entries(prototypeAnswers)) {
    if (JSON.stringify(clean.r[Number(day)]) === JSON.stringify(value)) delete clean.r[Number(day)];
  }
  const prototypeNames = new Set(["Caro", "Pauli", "Vero", "Dani", "Lore", "YO"]);
  if (!clean.cloudRoomId && clean.name === "Juli") clean.name = "";
  if (clean.drawP && Object.keys(clean.drawP).some((name) => prototypeNames.has(name) || prototypeNames.has(clean.drawP![name]))) {
    clean.drawP = null;
    clean.draw = null;
  }
  for (const [day, name] of Object.entries(clean.feat || {})) {
    if (prototypeNames.has(name)) delete clean.feat[Number(day)];
  }
  clean.face = null;
  clean.faceSrc = null;
  for (const [day, answer] of Object.entries(clean.r)) {
    if (typeof answer === "string" && /^data:image\//i.test(answer)) delete clean.r[Number(day)];
  }
  return clean;
}
export const freshState = (): AppState => {
  const state = structuredClone(DEFAULT_STATE);
  const characterId = localRandomCharacter();
  state.characterId = characterId;
  state.av.templateId = characterId;
  return state;
};

export const localRepository: RoomRepository = {
  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const stored = raw ? (JSON.parse(raw) as AppState) : null;
      if (stored && stored.r && stored.role) {
        const s = withoutStoredPhotos(stored);
        if (stored.face || stored.faceSrc || Object.values(stored.r).some((value) => typeof value === "string" && /^data:image\//i.test(value))) {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
        }
        const savedAvatarVersion = s.avatarVersion || 0;
        const av = { ...(s.av || DEFAULT_LOOK) };
        if (savedAvatarVersion < 2 && s.av) {
          const skinMap = [0, 2, 1, 5, 6];
          av.skin = skinMap[av.skin] ?? av.skin;
        }
        if (savedAvatarVersion < 3) Object.assign(av, DEFAULT_LOOK, { skin: av.skin ?? DEFAULT_LOOK.skin });
        const fallbackCharacter = localRandomCharacter();
        const characterId = savedAvatarVersion < 4 ? fallbackCharacter : (av.templateId || fallbackCharacter);
        av.templateId = characterId;
        const joined = { ...freshState(), ...s, avatarVersion: 4, av, characterId, feat: s.feat || {} };
        const inviteCode = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("sala");
        if (inviteCode) {
          const normalizedCode = inviteCode.trim().toUpperCase();
          if (joined.cloudRoomId && joined.cloudRoomCode?.toUpperCase() === normalizedCode && (
            joined.cloudReady || (joined.role === "invitada" && Boolean(joined.cloudMemberId))
          )) return joined;
          return { ...freshState(), role: "invitada", inviteCode: normalizedCode };
        }
        return joined;
      }
    } catch {
      /* sin almacenamiento disponible: se arranca con el estado de ejemplo */
    }
    const inviteCode = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("sala");
    return inviteCode ? { ...freshState(), role: "invitada", inviteCode: inviteCode.trim().toUpperCase() } : freshState();
  },
  save(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(withoutStoredPhotos(state)));
    } catch {
      /* navegador en modo privado o sin espacio: se sigue sin guardar */
    }
  },
};

