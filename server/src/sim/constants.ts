/* Copiados sem alteração de public/ftv/index.html (bloco "Constants"). */
export const DT = 1 / 60, SUB = 2, G = 9.0, GP = 11, BR = 0.11;
export const NET_H = 2.2, BAND = 1.0, HL = 9, HW = 4.5, ANT = 4.6, KICK_T = 0.32;
export const DIFF = {
  facil:    { speed: 0.86, react: 0.3,  noise: 0.95, commit: 0.65, spread: 1.0,  spike: 0.2,  clumsy: 1.12, err: 0 },
  normal:   { speed: 0.97, react: 0.2,  noise: 0.6,  commit: 0.45, spread: 0.6,  spike: 0.65, clumsy: 1.2,  err: 0 },
  dificil:  { speed: 1.05, react: 0.12, noise: 0.25, commit: 0.25, spread: 0.28, spike: 0.9,  clumsy: 1.0,  err: 0 },
  parceiro: { speed: 1.0,  react: 0.16, noise: 0.35, commit: 0.35, spread: 0.4,  spike: 0.7,  clumsy: 1.0,  err: 0 },
} as const;
export type Difficulty = keyof typeof DIFF;
