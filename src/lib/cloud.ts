import { createClient, type RealtimeChannel, type SupabaseClient } from "@supabase/supabase-js";
import type { Answer, GozoUploadAnswer, RoomAnswer, RoomGift, RoomMember, SharedGozoVideo, VideoDedication } from "./state";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const cloudConfigured = Boolean(supabaseUrl && supabaseAnonKey);
let client: SupabaseClient | null = null;

export async function getCloudGiftMissing(roomId: string): Promise<number[]> {
  const { data, error } = await getClient().rpc("room_gift_missing", { p_room_id: roomId });
  if (error) throw error;
  if (!Array.isArray(data)) throw new Error("No se pudieron revisar las actividades.");
  return data as number[];
}

export async function getCloudRoomGift(roomId: string): Promise<RoomGift> {
  const { data, error } = await getClient().rpc("get_room_gift", { p_room_id: roomId });
  if (error) throw error;
  if (!data || !Array.isArray(data.missing)) throw new Error("No se pudo revisar el regalo.");
  return data as RoomGift;
}

/** Convierte errores de Supabase (objetos, no instancias de Error) en mensajes útiles. */
export function cloudErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  if (error && typeof error === "object") {
    const value = error as { message?: unknown; details?: unknown; hint?: unknown; code?: unknown };
    const message = typeof value.message === "string" ? value.message : "";
    const detail = typeof value.details === "string" ? value.details : "";
    const hint = typeof value.hint === "string" ? value.hint : "";
    const code = typeof value.code === "string" ? ` (${value.code})` : "";
    const description = [message, detail, hint].filter(Boolean).join(" ");
    if (description) return `${description}${code}`;
  }
  return fallback;
}

function getClient(): SupabaseClient {
  if (!supabaseUrl || !supabaseAnonKey) throw new Error("Falta configurar Supabase.");
  if (!client) client = createClient(supabaseUrl, supabaseAnonKey);
  return client;
}

export async function ensureAnonymousUser(): Promise<string> {
  const db = getClient();
  const current = await db.auth.getSession();
  if (current.error) throw current.error;
  if (current.data.session?.user.id) return current.data.session.user.id;
  const created = await db.auth.signInAnonymously();
  if (created.error) {
    if (/anonymous sign-ins are disabled/i.test(created.error.message)) {
      throw new Error("Supabase todavía tiene desactivado el acceso anónimo. Active Anonymous Sign-ins en Authentication → Sign In / Providers → Anonymous y vuelva a abrir este enlace.");
    }
    throw created.error;
  }
  if (!created.data.user) throw new Error("No se pudo iniciar la sesión de la sala.");
  return created.data.user.id;
}

function roomRow(data: unknown) {
  const row = (Array.isArray(data) ? data[0] : data) as {
    room_id: string; code: string; room_name: string; member_id: string; role: "owner" | "member"; character_id: string;
  } | null;
  if (!row?.room_id || !row.member_id) throw new Error("Supabase no devolvió la sala creada.");
  return row;
}

export async function createCloudRoom(roomName: string, displayName: string) {
  await ensureAnonymousUser();
  const { data, error } = await getClient().rpc("create_room", {
    p_room_name: roomName.trim() || "La Vecindad",
    p_display_name: displayName.trim() || "La dueña",
  });
  if (error) throw error;
  return roomRow(data);
}

export async function renameCloudRoom(roomId: string, roomName: string) {
  const { error } = await getClient().from("rooms").update({ name: roomName.trim() || "La Vecindad" }).eq("id", roomId);
  if (error) throw error;
}

export async function joinCloudRoom(code: string, displayName: string, faceData: string) {
  await ensureAnonymousUser();
  const { data, error } = await getClient().rpc("join_room_random", {
    p_code: code.trim().toUpperCase(),
    p_display_name: displayName.trim(),
    p_face_data: faceData,
  });
  if (error) throw error;
  return roomRow(data);
}

export async function saveCloudFace(roomId: string, faceData: string) {
  const { error } = await getClient().rpc("save_room_face", { p_room_id: roomId, p_face_data: faceData });
  if (error) throw error;
}

const GOZO_BUCKET = "room-gozos";
export const MAX_GOZO_SIZE = 25 * 1024 * 1024;

export async function uploadCloudGozo(roomId: string, memberId: string, file: File, duration?: number, previousPath?: string | null): Promise<GozoUploadAnswer> {
  if (file.size > MAX_GOZO_SIZE) throw new Error("El video debe pesar máximo 25 MB. Puede recortarlo a unos 15 segundos e intentarlo de nuevo.");
  if (!file.type.startsWith("video/")) throw new Error("Seleccione un archivo de video.");
  const extension = file.type.includes("webm") ? "webm" : file.type.includes("quicktime") ? "mov" : file.type.includes("3gpp") ? "3gp" : "mp4";
  const path = `${roomId}/${memberId}/gozo.${extension}`;
  const { error } = await getClient().storage.from(GOZO_BUCKET).upload(path, file, {
    upsert: true,
    contentType: file.type,
    cacheControl: "3600",
  });
  if (error) throw error;
  if (previousPath && previousPath !== path) {
    const { error: removeError } = await getClient().storage.from(GOZO_BUCKET).remove([previousPath]);
    if (removeError) throw removeError;
  }
  return { kind: "gozo", storage_path: path, filename: file.name || "Video del gozo", content_type: file.type, ...(duration ? { duration_seconds: duration } : {}) };
}

export async function getCloudGozoUrl(path: string): Promise<string> {
  const { data, error } = await getClient().storage.from(GOZO_BUCKET).createSignedUrl(path, 60 * 60);
  if (error) throw error;
  if (!data?.signedUrl) throw new Error("No se pudo preparar el video para verlo.");
  return data.signedUrl;
}

export async function getCloudGozoVideos(answers: RoomAnswer[], members: RoomMember[]): Promise<SharedGozoVideo[]> {
  const videos = answers.flatMap((answer) => {
    if (answer.day_n !== 16 || !answer.value || typeof answer.value !== "object" || Array.isArray(answer.value) || !("kind" in answer.value) || answer.value.kind !== "gozo") return [];
    const member = members.find((item) => item.user_id === answer.member_id);
    return member ? [{ memberId: member.user_id, name: member.display_name, path: answer.value.storage_path, duration: answer.value.duration_seconds }] : [];
  });
  const results = await Promise.all(videos.map(async (video) => ({
    memberId: video.memberId,
    name: video.name,
    url: await getCloudGozoUrl(video.path),
    ...(video.duration ? { duration: video.duration } : {}),
  })));
  return results;
}

export async function deleteCloudGozo(path: string) {
  const { error } = await getClient().storage.from(GOZO_BUCKET).remove([path]);
  if (error) throw error;
}

export async function getLocalVideoDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    const finish = (duration: number) => {
      video.removeAttribute("src"); video.load(); URL.revokeObjectURL(url); resolve(duration);
    };
    video.addEventListener("loadedmetadata", () => finish(Number.isFinite(video.duration) ? video.duration : 0), { once: true });
    video.addEventListener("error", () => finish(0), { once: true });
    video.src = url;
  });
}

export async function removeCloudMember(roomId: string, memberId: string) {
  const bucket = getClient().storage.from(GOZO_BUCKET);
  const prefix = `${roomId}/${memberId}`;
  const { data: files, error: listError } = await bucket.list(prefix, { limit: 100 });
  if (listError) throw listError;
  if (files?.length) {
    const { error: deleteError } = await bucket.remove(files.map((file) => `${prefix}/${file.name}`));
    if (deleteError) throw deleteError;
  }
  const { error } = await getClient().rpc("remove_room_member", { p_room_id: roomId, p_member_id: memberId });
  if (error) throw error;
}

export async function getOrCreateCloudSecretDraw(roomId: string): Promise<{ recipientId: string; recipientName: string }> {
  const { data, error } = await getClient().rpc("get_or_create_secret_draw", { p_room_id: roomId });
  if (error) throw error;
  const row = (Array.isArray(data) ? data[0] : data) as { recipient_id?: string; recipient_name?: string } | null;
  if (!row?.recipient_id || !row.recipient_name) throw new Error("No se pudo asignar su papelito. Pídale a la dueña que revise la sala.");
  return { recipientId: row.recipient_id, recipientName: row.recipient_name };
}

export async function getCloudVideoDedications(roomId: string): Promise<VideoDedication[]> {
  const { data, error } = await getClient().rpc("get_video_dedications", { p_room_id: roomId });
  if (error) throw error;
  return (data || []) as VideoDedication[];
}

export async function getMyCloudSecretDedication(roomId: string): Promise<string | null> {
  const { data, error } = await getClient().rpc("get_my_secret_dedication", { p_room_id: roomId });
  if (error) throw error;
  return typeof data === "string" && data ? data : null;
}

export async function getCloudMembership(roomId: string, userId: string): Promise<RoomMember | null> {
  const { data, error } = await getClient()
    .from("room_members")
    .select("room_id,user_id,display_name,role,character_id,face_data")
    .eq("room_id", roomId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return data as RoomMember | null;
}

export async function loadCloudRoom(roomId: string): Promise<{ members: RoomMember[]; answers: RoomAnswer[] }> {
  const db = getClient();
  const [memberResult, answerResult] = await Promise.all([
    db.from("room_members").select("room_id,user_id,display_name,role,character_id,face_data").eq("room_id", roomId),
    db.from("answers").select("room_id,member_id,day_n,value,updated_at").eq("room_id", roomId),
  ]);
  if (memberResult.error) throw memberResult.error;
  if (answerResult.error) throw answerResult.error;
  return { members: (memberResult.data || []) as RoomMember[], answers: (answerResult.data || []) as RoomAnswer[] };
}

export async function saveCloudAnswer(roomId: string, memberId: string, day: number, value: Answer | undefined) {
  const db = getClient();
  if (value === undefined) {
    const { error } = await db.from("answers").delete().eq("room_id", roomId).eq("member_id", memberId).eq("day_n", day);
    if (error) throw error;
    return;
  }
  const { error } = await db.from("answers").upsert({
    room_id: roomId, member_id: memberId, day_n: day, value, updated_at: new Date().toISOString(),
  }, { onConflict: "room_id,member_id,day_n" });
  if (error) throw error;
}

export function watchCloudAnswers(roomId: string, onChange: () => void): RealtimeChannel {
  return getClient().channel(`room-answers-${roomId}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "answers", filter: `room_id=eq.${roomId}` }, onChange)
    .on("postgres_changes", { event: "*", schema: "public", table: "room_members", filter: `room_id=eq.${roomId}` }, onChange)
    .subscribe();
}

export async function removeCloudChannel(channel: RealtimeChannel) {
  await getClient().removeChannel(channel);
}

