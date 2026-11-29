/** Identidad cromática estable para nombres reales de la sala. No contiene perfiles ni respuestas de muestra. */
const COLORS = ["#D81E27", "#17A35A", "#FF7A1A", "#1747B5", "#EC3F8C", "#7950A1"];
export const who = (name: string): { n: string; c: string } => {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return { n: name, c: COLORS[Math.abs(hash) % COLORS.length] };
};
