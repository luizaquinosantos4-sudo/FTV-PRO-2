/* Usa o MESMO arquivo de regras do jogo (public/ftv/js/game-rules.js), sem cópia,
   para que servidor e navegador nunca discordem. */
import path from "path";
// eslint-disable-next-line @typescript-eslint/no-require-imports
require(path.resolve(__dirname, "../../../public/ftv/js/game-rules.js"));
export const Rules: any = (globalThis as any).FTVRules;
if (!Rules) throw new Error("game-rules.js não carregou");
