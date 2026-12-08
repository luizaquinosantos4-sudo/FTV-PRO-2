import http from "http";
import { Server } from "colyseus";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { CONFIG } from "./config";
import { FtvRoom } from "./rooms/FtvRoom";

const httpServer = http.createServer((req, res) => {
  // endereço de saúde: o Render usa para saber se o servidor está de pé
  if (req.url === "/health") { res.writeHead(200, { "content-type": "text/plain" }); res.end("ok"); return; }
  res.writeHead(404); res.end();
});
const gameServer = new Server({
  transport: new WebSocketTransport({
    server: httpServer,
    verifyClient: (info, next) => {
      const ok = !CONFIG.allowedOrigins.length || CONFIG.allowedOrigins.includes(info.origin);
      next(ok);
    },
  }),
});
gameServer.define("ftv", FtvRoom);
gameServer.listen(CONFIG.port).then(() => console.log(`FTV1 server em ws://localhost:${CONFIG.port} (${CONFIG.tickRate} envios/s)`));
