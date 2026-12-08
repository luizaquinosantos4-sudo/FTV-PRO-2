import { Client, Room } from "colyseus";
import { CONFIG } from "../config";
import { DIFF, type Difficulty } from "../sim/constants";
import { Match, Vec, type Input } from "../sim/match";
import { Rules } from "../sim/rules";
import { FtvState } from "./schema";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // mesmo alfabeto do multiplayer atual
const makeCode = () => Array.from({ length: 6 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join("");
const JOIN_ORDER = [1, 2, 3];
const copy = (to: { x: number; y: number; z: number }, v: Vec) => { to.x = v.x; to.y = v.y; to.z = v.z; };

export class FtvRoom extends Room<FtvState> {
  maxClients = 4;
  private match: Match | null = null;
  private acc = 0;
  private pending = new Map<number, Input>();
  private seen = new Map<number, number>();

  async onCreate(options: any) {
    this.state = new FtvState();
    // código de convite = id da sala; a sala é privada (não aparece em listas)
    let code = makeCode();
    while (await this.presence.sismember("ftv-codes", code)) code = makeCode();
    await this.presence.sadd("ftv-codes", code);
    this.roomId = code; this.state.code = code;
    await this.setPrivate(true);
    this.applySettings(options);

    this.onMessage("pick", (client, slot: number) => {
      if (this.state.phase !== "lobby" || !Number.isInteger(slot) || slot < 0 || slot > 3 || this.state.slots[slot].sessionId) return;
      const cur = this.slotOf(client.sessionId); if (cur < 0) return;
      const name = this.state.slots[cur].name;
      this.state.slots[cur].sessionId = ""; this.state.slots[cur].name = "";
      this.state.slots[slot].sessionId = client.sessionId; this.state.slots[slot].name = name;
    });
    this.onMessage("settings", (client, s) => { if (client.sessionId === this.state.hostSessionId && this.state.phase === "lobby") this.applySettings(s); });
    this.onMessage("start", client => {
      if (client.sessionId !== this.state.hostSessionId || this.state.phase !== "lobby") return;
      if (this.state.slots.filter(s => !!s.sessionId).length < 2) return;
      this.startMatch();
    });
    this.onMessage("input", (client, raw) => {
      const s = this.slotOf(client.sessionId); if (s < 0 || !this.match || !raw) return;
      const seq = Number(raw.seq) || 0, old = this.match.inputs[s];
      if (!Number.isSafeInteger(seq) || (old && seq <= old.seq)) return; // pacote atrasado
      const input = { power: Number.isFinite(raw.power) ? clamp(raw.power, 0, 1) : undefined, lat: Math.round(clamp(+raw.lat || 0, -1, 1)), x: clamp(+raw.x || 0, -1, 1), y: clamp(+raw.y || 0, -1, 1), jump: !!raw.jump, set: !!raw.set, attack: !!raw.attack, pingo: !!raw.pingo, seq };
      this.match.inputs[s] = input;
      this.seen.set(s, Date.now());
      const held = this.pending.get(s);
      this.pending.set(s, { ...input, jump: input.jump || !!held?.jump, set: input.set || !!held?.set,
        attack: input.attack || (!input.pingo && !!held?.attack), pingo: input.pingo || (!input.attack && !!held?.pingo),
        power: input.power ?? held?.power });
      this.state.lastInputSeq.set(client.sessionId, seq);
    });
    this.onMessage("rematch", client => { if (client.sessionId === this.state.hostSessionId && this.state.phase === "over") this.startMatch(); });
    this.onMessage("pause", client => { if (this.match && this.state.phase !== "over" && this.slotOf(client.sessionId) >= 0) this.state.paused = !this.state.paused; });
    this.onMessage("ping", (client, t) => client.send("pong", t));

    this.setPatchRate(1000 / CONFIG.tickRate);
    this.setSimulationInterval(dt => this.update(dt), 1000 / CONFIG.physicsHz);
  }

  onJoin(client: Client, options: any) {
    const name = Rules.cleanName(options?.name);
    const empty = this.state.slots.every(s => !s.sessionId);
    const slot = empty ? 0 : JOIN_ORDER.find(i => !this.state.slots[i].sessionId);
    if (slot === undefined || this.state.phase !== "lobby") throw new Error("Esta sala está cheia ou a partida já começou.");
    this.state.slots[slot].sessionId = client.sessionId; this.state.slots[slot].name = name;
    if (!this.state.hostSessionId) this.state.hostSessionId = client.sessionId;
  }

  onLeave(client: Client) {
    const s = this.slotOf(client.sessionId);
    if (s >= 0) { this.state.slots[s].sessionId = ""; this.state.slots[s].name = ""; if (this.match) this.match.inputs[s] = null; }
    this.pending.delete(s); this.seen.delete(s);
    this.state.lastInputSeq.delete(client.sessionId);
    // se quem criou sair, a sala continua: outro jogador passa a poder apertar "Iniciar"
    if (this.state.hostSessionId === client.sessionId) this.state.hostSessionId = this.state.slots.find(x => !!x.sessionId)?.sessionId ?? "";
    if (this.state.phase !== "lobby") this.broadcast("notice", "Um amigo saiu. A CPU assumiu o atleta dele.");
  }

  async onDispose() { await this.presence.srem("ftv-codes", this.roomId); }

  private slotOf(id: string) { return this.state.slots.findIndex(s => s.sessionId === id); }
  private applySettings(o: any) {
    if (o?.diff in DIFF) this.state.diff = o.diff;
    if (typeof o?.category === "string") this.state.category = o.category.slice(0, 20);
    if ([6, 12, 18, 21].includes(Number(o?.winPts))) this.state.winPts = Number(o.winPts);
  }
  private startMatch() {
    this.match = new Match(this.state.winPts, Math.random, this.state.diff as Difficulty);
    this.pending.clear(); this.seen.clear(); this.state.lastInputSeq.clear(); this.state.paused = false;
    this.state.slots.forEach((s, i) => {
      if (s.sessionId) this.match!.inputs[i] = { x: 0, y: 0, attack: false, jump: false, set: false, pingo: false, seq: -1 };
    });
    this.acc = 0; this.sync(); this.lock();
    this.broadcast("start", { slots: this.state.slots.map(s => s.sessionId) });
  }
  private update(dtMs: number) {
    if (!this.match || this.state.paused) return;
    this.acc += Math.min(dtMs, 250) / 1000;
    const step = 1 / CONFIG.physicsHz;
    while (this.acc >= step) { const held = this.match.inputs;
      for (const [s, at] of this.seen) {
        if (Date.now() - at > 1000 && held[s]) {
          held[s] = { seq: held[s]!.seq, x: 0, y: 0, jump: false, set: false, attack: false, pingo: false };
          this.pending.delete(s); this.seen.delete(s);
        }
      }
      this.match.inputs = held.map((v, s) => this.pending.get(s) ?? v);
      this.match.step(); this.match.inputs = held; this.pending.clear(); this.acc -= step; this.state.tick++; }
    for (const e of this.match.events.splice(0)) this.broadcast("event", e);
    this.sync();
  }
  private sync() {
    const m = this.match!, st = this.state;
    st.phase = m.phase; st.score[0] = m.score[0]; st.score[1] = m.score[1]; st.serveTeam = m.serveTeam;
    st.serveIdx[0] = m.serveIdx[0]; st.serveIdx[1] = m.serveIdx[1]; st.winner = m.winner ?? -1;
    st.touchSide = m.touchSide; st.touches = m.touches; st.serveOnly = m.serveOnly;
    copy(st.ball.pos, m.ball.pos); copy(st.ball.vel, m.ball.vel); st.ball.held = m.ball.held;
    m.players.forEach((p, i) => { const a = st.athletes[i]; copy(a.pos, p.pos); copy(a.vel, p.vel); a.yaw = p.yaw; a.onGround = p.onGround; a.result = p.result;
      const d = p.down;
      a.pose = d ? (d.kind === "dive" ? "mergulho" : "sharkDown") : p.kickT > 0 ? (p.onGround ? "" : "shark") : "";
      if (d) {
        const r = Rules.recovery(d.kind);
        a.poseTime = d.phase === "lie" ? 0.5 : d.phase === "rise" ? 0.5 + 0.5 * Math.min(1,d.pt/r.rise) :
          d.phase === "fall" ? 0.2 + 0.3 * Math.min(1,d.pt/r.fall) : 0.2 * Math.min(1,d.t/0.25);
        a.side = d.side;
      } else a.poseTime = Math.max(0, 0.32 - p.kickT); });
  }
}
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
