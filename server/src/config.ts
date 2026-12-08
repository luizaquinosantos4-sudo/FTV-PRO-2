/* Ajustes do servidor. Todos podem ser trocados por variáveis de ambiente no Render. */
export const CONFIG = {
  port: Number(process.env.PORT ?? 2567),
  /* Quantas vezes por segundo o servidor envia o estado aos jogadores. */
  tickRate: Number(process.env.TICK_RATE ?? 30),
  /* Passo da física: igual ao jogo (DT = 1/60, SUB = 2 em public/ftv/index.html). */
  physicsHz: 60,
  /* Sites que podem se conectar (separados por vírgula). Vazio = qualquer um. */
  allowedOrigins: (process.env.ALLOWED_ORIGINS ?? "").split(",").map(s => s.trim()).filter(Boolean),
};
