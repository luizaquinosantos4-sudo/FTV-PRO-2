/* Simulação autoritativa da partida, em números puros (sem Three.js).
   Cada trecho indica a função original de public/ftv/index.html de onde veio. */
import { ANT, BAND, BR, DIFF, DT, G, GP, HL, HW, KICK_T, NET_H, SUB, type Difficulty } from "./constants";
import { Rules } from "./rules";

export type Vec = { x: number; y: number; z: number };
export type Input = { x: number; y: number; jump: boolean; set: boolean; attack: boolean; pingo: boolean; seq: number; lat?: number; power?: number };
export type AttackKind = "fundo" | "pingo";
export type Down = {
  kind: "shark" | "dive"; phase: "air" | "fall" | "lie" | "rise"; t: number; pt: number;
  dx: number; dz: number; side: number; hit: boolean; lieAt: number; lieFor: number;
};
export type Athlete = {
  slot: number; team: 0 | 1; idx: 0 | 1; pos: Vec; vel: Vec; yaw: number; fwd: Vec; onGround: boolean;
  kickT: number; kickHit: boolean; cool: number; immune: number; headT: number; prevKick: boolean; prevSet: boolean;
  human: boolean; stick: Vec; ai: { t: number }; blockReady: boolean; lateSet: boolean; down: Down | null;
  serveT: number; atkPower: number | null; atkLat: number; atkKind: AttackKind; holdAttack: boolean;
  antic: string | null; result: number;
};
export type Phase = "serve" | "play" | "point" | "over";
export type MatchEvent =
  | { type: "point"; team: number; big: string; small: string | null }
  | { type: "net" } | { type: "sand" } | { type: "landed"; power: number }
  | { type: "serve"; team: number; slot: number }
  | { type: "touch"; team: number; slot: number; label: string }
  | { type: "block"; team: number; slot: number; response: "toco" | "amortecido" };

type Control = { move: Vec; jump: boolean; set: boolean; kick: boolean; kind: AttackKind; lat: number; face: Vec | null };
type Target = { x: number; z: number; pingo?: boolean; zone?: number; miss?: boolean };
type PredPoint = { x: number; y: number; z: number; vy: number; t: number };
type Plan = {
  coming: boolean; chosen?: Athlete; spot?: { x: number; z: number; t: number }; stand?: { x: number; z: number };
  ip?: { x: number; z: number; t: number }; mode?: "body" | "kick" | "spike"; n?: number;
};

const vec = (x = 0, y = 0, z = 0): Vec => ({ x, y, z });
const setVec = (a: Vec, x: number, y: number, z: number) => { a.x = x; a.y = y; a.z = z; };
const copyVec = (a: Vec, b: Vec) => setVec(a, b.x, b.y, b.z);
const cloneVec = (a: Vec) => vec(a.x, a.y, a.z);
const addScaled = (a: Vec, b: Vec, s: number) => { a.x += b.x * s; a.y += b.y * s; a.z += b.z * s; };
const length = (a: Vec) => Math.hypot(a.x, a.y, a.z);
const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const sideOf = (team: number) => team === 0 ? 1 : -1; // igual ao original: time 0 fica em x > 0
const PARTS = {
  "Cabeça": { top: 1.98, h: 1.72 }, "Peito": { top: 1.52, h: 1.3 },
  "Coxa": { top: 1.04, h: 0.82 }, "Pé": { top: 0.58, h: 0.4 },
} as const;
type Part = keyof typeof PARTS;
const partOf = (rel: number): Part => rel > 1.5 ? "Cabeça" : rel > 1.02 ? "Peito" : rel > 0.56 ? "Coxa" : "Pé";
const ZONES = [
  { deep: false, lat: -1 }, { deep: false, lat: 0 }, { deep: false, lat: 1 },
  { deep: true, lat: -1 }, { deep: true, lat: 0 }, { deep: true, lat: 1 },
];
const newDown = (kind: Down["kind"], dx = 0, dz = 0, side = 1): Down => ({ kind, phase: "air", t: 0, pt: 0, dx, dz, side, hit: false, lieAt: 0, lieFor: 0 });

export class Match {
  phase: Phase = "serve";
  timer = 0;
  gameTime = 0;
  score: [number, number] = [0, 0];
  serveTeam: 0 | 1 = 0;
  serveIdx: [number, number] = [0, 0];
  winner: number | null = null;
  touchSide = -1;
  touches = 0;
  lastTouch: number | null = null;
  lastToucher: Athlete | null = null;
  serveOnly = false;
  poorSetTeam = -1;
  spikeBall = false;
  ball = { pos: vec(0, BR, 0), vel: vec(), held: true };
  players: Athlete[] = [0, 1, 2, 3].map(slot => ({
    slot, team: (slot >> 1) as 0 | 1, idx: (slot & 1) as 0 | 1, pos: vec(), vel: vec(), yaw: 0, fwd: vec(0, 0, 1), onGround: true,
    kickT: 0, kickHit: false, cool: 0, immune: 0, headT: 0, prevKick: false, prevSet: false, human: false,
    stick: vec(), ai: { t: 0 }, blockReady: false, lateSet: false, down: null, serveT: 0, atkPower: null,
    atkLat: 0, atkKind: "fundo", holdAttack: false, antic: null, result: 0,
  }));
  inputs: (Input | null)[] = [null, null, null, null];
  events: MatchEvent[] = [];
  teamErr = [vec(), vec()];
  teamRoll = [1, 1];
  teamMix = [1, 1];
  teamReact = [0, 0];
  teamIntent: Part[] = ["Cabeça", "Cabeça"];
  pred: PredPoint[] = [];
  predLand: { x: number; z: number; t: number } | null = null;
  plans: [Plan, Plan] = [{ coming: false }, { coming: false }];

  constructor(public winPts = 18, private rand: () => number = Math.random, public diff: Difficulty = "normal") {
    // newGame()
    this.serveTeam = rand() < 0.5 ? 0 : 1;
    this.resetRally();
  }

  private rnd() { return this.rand() * 2 - 1; }
  mates(team: number) { return this.players.filter(p => p.team === team); }
  mateOf(p: Athlete) { return this.players.find(q => q.team === p.team && q !== p)!; }
  serverPlayer() { return this.players.find(p => p.team === this.serveTeam && p.idx === this.serveIdx[this.serveTeam])!; }
  isHumanTeam(team: number) { return this.mates(team).some(p => this.inputs[p.slot] !== null); }
  skill(p: Athlete) { return DIFF[this.isHumanTeam(p.team) ? "parceiro" : this.diff]; }
  nextTouch(team: number) { return this.touchSide === team ? this.touches + 1 : 1; }

  /* resetRally(): posições, temporizadores e estados idênticos ao jogo. */
  resetRally() {
    const sp = this.serverPlayer();
    for (const p of this.players) {
      const side = sideOf(p.team), lane = p.idx === 0 ? -2.2 : 2.2;
      if (p === sp) setVec(p.pos, side * 9.7, 0, lane * 0.9);
      else if (p.team === this.serveTeam) setVec(p.pos, side * 4.6, 0, -lane * 0.3 + lane * 0.6);
      else setVec(p.pos, side * 5.6, 0, lane);
      setVec(p.vel, 0, 0, 0); p.onGround = true; p.kickT = 0; p.cool = 0; p.immune = 0; p.ai.t = 0;
      p.blockReady = false; p.lateSet = false; p.prevSet = false; p.prevKick = false; p.down = null; p.serveT = 0;
      p.result = 0; p.antic = null; p.kickHit = false; p.headT = 0; p.holdAttack = false; p.atkPower = null;
      p.yaw = side < 0 ? Math.PI / 2 : -Math.PI / 2; setVec(p.fwd, Math.sin(p.yaw), 0, Math.cos(p.yaw));
    }
    this.ball.held = true; setVec(this.ball.vel, 0, 0, 0);
    this.touchSide = -1; this.touches = 0; this.lastTouch = null; this.lastToucher = null; this.serveOnly = false;
    this.poorSetTeam = -1; this.spikeBall = false; this.teamIntent = ["Cabeça", "Cabeça"]; this.teamReact = [0, 0];
    this.pred = []; this.predLand = null; this.plans = [{ coming: false }, { coming: false }];
    this.phase = "serve";
  }

  /* launchArc(), launchDown() e clearsNet(): matemática original da trajetória. */
  launchArc(tx: number, tz: number, apex: number) {
    const y0 = this.ball.pos.y, H = Math.max(apex, y0 + 0.3);
    const vy = Math.sqrt(2 * G * (H - y0));
    const Tt = (vy + Math.sqrt(vy * vy + 2 * G * (y0 - BR))) / G;
    setVec(this.ball.vel, (tx - this.ball.pos.x) / Tt, vy, (tz - this.ball.pos.z) / Tt);
  }
  launchDown(tx: number, tz: number, vy0: number) {
    const y0 = this.ball.pos.y, Tt = (vy0 + Math.sqrt(vy0 * vy0 + 2 * G * (y0 - BR))) / G;
    setVec(this.ball.vel, (tx - this.ball.pos.x) / Tt, vy0, (tz - this.ball.pos.z) / Tt);
  }
  clearsNet() {
    const b = this.ball;
    if (Math.abs(b.vel.x) < 1e-3) return false;
    const t0 = -b.pos.x / b.vel.x;
    if (t0 < 0) return true;
    return b.pos.y + b.vel.y * t0 - 0.5 * G * t0 * t0 > NET_H + BR + 0.08;
  }

  /* humanZone(), attackName(), zoneTarget(), aimTarget() e attackTo(). */
  humanZone(p: Athlete) { return (p.atkKind === "pingo" ? 0 : 3) + p.atkLat + 1; }
  attackName(p: Athlete, zi: number) {
    const Z = ZONES[zi]!, kind = Z.deep ? "Fundo" : "Pingo";
    if (Z.lat === 0) return kind + " meio";
    const os = -sideOf(p.team), mySide = p.pos.z * os;
    const side = mySide > 0.9 ? 1 : mySide < -0.9 ? -1 : 0;
    return kind + (side !== 0 && side === Z.lat ? " paralela" : " diagonal");
  }
  zoneTarget(team: number, zi: number): Target {
    const os = -sideOf(team), z = ZONES[zi]!;
    return { x: os * (z.deep ? 7.6 : 1.5), z: z.lat * 3.4 * os, pingo: !z.deep, zone: zi };
  }
  aimTarget(p: Athlete, deepOnly = false): Target {
    if (p.human && this.phase === "play" && p.atkPower !== null) {
      const os = -sideOf(p.team), pw = p.atkPower, lat = p.atkLat;
      const far = Math.abs(p.pos.x), deep = pw >= 0.35, reach = 1.2 + pw * 7;
      const miss = pw < 0.35 && far > 2.6 + pw * 4;
      return { x: os * reach, z: lat * 3.4 * os, pingo: !deep, zone: (deep ? 3 : 0) + lat + 1, miss };
    }
    if (p.human) return this.zoneTarget(p.team, this.humanZone(p));
    const opp = this.mates(1 - p.team);
    let best: Target | null = null, bs = -1e9;
    for (let zi = deepOnly ? 3 : 0; zi < 6; zi++) {
      const c = this.zoneTarget(p.team, zi), sc = Rules.openScore(c, opp, p.pos);
      if (sc > bs) { bs = sc; best = c; }
    }
    return best!;
  }
  attackTo(p: Athlete, a: Target, kind: "spike" | "kick" | "body", bad = 0) {
    const side = sideOf(p.team), os = -side, S = this.skill(p), inc = length(this.ball.vel);
    const prec = p.human ? 0.2 + inc * 0.01 + bad * 1.2 : S.spread * 0.5 + inc * 0.02 + bad * 2.2;
    a.x += this.rnd() * prec; a.z += this.rnd() * prec;
    if (kind === "spike" && !a.pingo) {
      for (let i = 0; i < 10; i++) { this.launchDown(a.x, a.z, -1.2); if (this.clearsNet()) return true; a.x += os * 0.6; }
    }
    if (a.miss) { this.launchArc(-os * 0.4, a.z, Math.min(this.ball.pos.y + 0.2, NET_H - 0.3)); return true; }
    if (a.pingo && p.human) {
      for (const v of (kind === "body" ? [-4.6, -3.6, -2.5, -1.5, -0.6, 0.3] : [-2.5, -1.5, -0.6, 0.3])) {
        this.launchDown(a.x, a.z, v); if (this.clearsNet()) return true;
      }
      for (let h = 0.12; h < 1.2; h += 0.12) { this.launchArc(a.x, a.z, NET_H + h); if (this.clearsNet()) return true; }
    }
    let apex = a.pingo ? (p.human ? Math.max(NET_H + 0.3, this.ball.pos.y + 0.1) : Math.max(NET_H + 0.6, this.ball.pos.y + 0.35) + this.rand() * 0.25) : 2.45 + this.rand() * 0.45;
    apex -= bad * 0.6; this.launchArc(a.x, a.z, apex);
    const tries = Math.round(16 * clamp(1.1 - bad, 0, 1));
    for (let i = 0; i < tries && !this.clearsNet(); i++) { apex += 0.15; this.launchArc(a.x, a.z, apex); }
    return true;
  }

  /* countTouch() e afterLaunch(): dois toques, limite de três e leitura da CPU. */
  countTouch(p: Athlete, label: string) {
    this.events.push({ type: "touch", team: p.team, slot: p.slot, label });
    if (this.phase !== "play") return true;
    if (this.touchSide === p.team && this.lastToucher === p && !this.serveOnly) {
      this.award(1 - p.team, "Dois toques!", "O mesmo atleta não pode tocar duas vezes seguidas"); return false;
    }
    if (this.touchSide !== p.team) { this.touchSide = p.team; this.touches = 0; }
    this.touches++; this.lastTouch = p.team; this.lastToucher = p; this.serveOnly = false;
    if (this.touches > 3) { this.award(1 - p.team, "4 toques!", "Cada dupla tem no máximo 3 toques"); return false; }
    return true;
  }
  afterLaunch(tx: number, tz: number) {
    const landTeam = tx > 0 ? 0 : 1, S = this.skill(this.mates(landTeam)[0]!);
    this.teamErr[landTeam] = vec(this.rnd() * S.noise, 0, this.rnd() * S.noise);
    this.teamRoll[landTeam] = this.rand(); this.teamMix[landTeam] = this.rand();
    this.teamReact[landTeam] = this.isHumanTeam(landTeam) ? 0 : this.gameTime + S.react;
    const fast = length(this.ball.vel) > 11, r = this.rand();
    this.teamIntent[landTeam] = fast ? (r < 0.45 ? "Peito" : r < 0.75 ? "Coxa" : "Cabeça") : (r < 0.38 ? "Cabeça" : r < 0.68 ? "Peito" : r < 0.86 ? "Coxa" : "Pé");
    if (this.touchSide === landTeam && this.touches < 3) {
      this.teamErr[landTeam] = vec(); this.teamReact[landTeam] = 0;
      this.teamIntent[landTeam] = this.touches === 1 ? Rules.setPart(this.rand()) : "Cabeça";
    }
    this.players.forEach(q => { q.antic = null; q.lateSet = false; });
  }

  /* tryManualSet(): o segundo toque humano com peito/cabeça e leitura de tempo. */
  tryManualSet(p: Athlete) {
    if (!p.human || this.phase !== "play" || this.nextTouch(p.team) !== 2 || p.cool > 0 || p.immune > 0) return;
    if (this.touchSide === p.team && this.lastToucher === p && !this.serveOnly) return;
    const hd = Math.hypot(this.ball.pos.x - p.pos.x, this.ball.pos.z - p.pos.z), rel = this.ball.pos.y - p.pos.y;
    if (hd > 0.95 || rel <= 0.12 || rel > 4.6) return;
    const timing = Rules.setTiming(rel);
    if (timing === "late") { p.lateSet = true; return; }
    const perfect = timing === "perfect";
    if (!this.countTouch(p, perfect ? "Levantada perfeita!" : "Levantada longe da rede!")) return;
    p.antic = null;
    const side = sideOf(p.team), mate = this.mateOf(p);
    const target = perfect ? Rules.setTarget(side, mate.pos.z) : Rules.earlySetTarget(side, mate.pos.z);
    this.poorSetTeam = perfect ? -1 : p.team; this.spikeBall = false;
    this.launchArc(target.x, target.z, target.apex); p.cool = 0.28; this.afterLaunch(target.x, target.z);
  }

  /* bodyTouch(): cabeça, peito, coxa e pé, passe, levantamento e ataque. */
  bodyTouch(p: Athlete, part: Part) {
    const n = this.nextTouch(p.team), forcedPass = this.poorSetTeam === p.team && n >= 3;
    const rebound = !forcedPass && n === 1 && this.touchSide !== p.team && this.rand() < Rules.reboundChance(length(this.ball.vel));
    if (!this.countTouch(p, rebound ? "Devolveu de primeira!" : forcedPass ? "Passe alto e fácil" : part)) return;
    this.poorSetTeam = -1; this.spikeBall = false; p.antic = null;
    const side = sideOf(p.team), mate = this.mateOf(p), inc = length(this.ball.vel);
    let tx = 0, tz = 0, apex = 0, surprise = false;
    const hd = Math.hypot(this.ball.pos.x - p.pos.x, this.ball.pos.z - p.pos.z), pSp = Math.hypot(p.vel.x, p.vel.z);
    const partDiff = { "Cabeça": 0, "Peito": 0.05, "Coxa": 0.15, "Pé": 0.25 }[part];
    let bad = clamp((0.62 * hd / 0.55 + 0.38 * clamp((inc - 5) / 8, 0, 1) + 0.4 * pSp / 5.6 + partDiff + (p.onGround ? 0 : 0.12)) * (p.human ? 0.45 : this.skill(p).clumsy), 0, 1.5);
    const attack = Rules.shouldAttack(n, p.human, p.holdAttack);
    if (!p.human && n === 1) bad = Rules.defenceError(bad, this.rand());
    if (!p.human && n === 2) bad = 0;
    if (forcedPass && !rebound) {
      const a = Rules.easyPassTarget(p.team); tx = a.x; tz = a.z; apex = a.apex; this.launchArc(tx, tz, apex);
    } else if (bad > 1 && !rebound) {
      tx = p.pos.x + this.rnd() * 6 + side * this.rand() * 3; tz = p.pos.z + this.rnd() * 6; apex = 1.6 + this.rand() * 2;
      this.launchArc(tx, tz, apex);
    } else if (rebound) {
      tx = -side * (4.6 + this.rnd() * 1.1); tz = this.rnd() * 1.6; apex = 4.8 + this.rand() * 0.6;
      this.launchArc(tx, tz, apex);
      for (let i = 0; i < 10 && !this.clearsNet(); i++) { apex += 0.3; this.launchArc(tx, tz, apex); }
    } else if (attack) {
      const a = this.aimTarget(p); this.attackTo(p, a, "body", bad); tx = a.x; tz = a.z; surprise = p.human && !!a.pingo && !a.miss;
      if (part === "Cabeça" && !a.pingo && !a.miss) {
        const keep = cloneVec(this.ball.vel); let ok = false;
        for (const v of Rules.headerDriveSpeeds) { this.launchDown(a.x, a.z, v); if (this.clearsNet()) { ok = true; break; } }
        if (!ok) copyVec(this.ball.vel, keep);
      }
    } else {
      if (n === 1) { tx = side * 2.7; tz = clamp(mate.pos.z, -3.6, 3.6); apex = 4.1 + this.rand() * 0.3; }
      else { tx = side * 1.3; tz = clamp(mate.pos.z * 0.8, -3.6, 3.6); apex = 3.8 + this.rand() * 0.4; }
      if (p.human && Math.hypot(p.stick.x, p.stick.z) > 0.2) { tx += p.stick.x * 1.4; tz += p.stick.z * 1.4; }
      const e = 0.12 + bad * 2.4; tx += this.rnd() * e; tz += this.rnd() * e; apex += this.rnd() * bad * 1.2;
      if (bad < 0.6) tx = side * clamp(Math.abs(tx), 0.7, 8.6);
      if (!p.human && n === 2) { const set = Rules.setTarget(side, mate.pos.z); tx = set.x; tz = set.z; apex = set.apex; }
      this.launchArc(tx, tz, apex);
    }
    p.cool = 0.28; if (part === "Cabeça") p.headT = 0.25;
    this.afterLaunch(tx, tz);
    if (surprise && !this.isHumanTeam(1 - p.team)) {
      this.teamReact[1 - p.team] += Rules.pingoReactDelay(Math.min(...this.mates(1 - p.team).map(m => Math.abs(m.pos.x))));
    }
  }

  /* kickZone(), inZone() e kickBall(): pé, ataque e shark. */
  kickZone(p: Athlete, air: boolean) {
    const f = air ? 0.4 : 0.45;
    return vec(p.pos.x + p.fwd.x * f, p.pos.y + (air ? 1.25 : 0.62), p.pos.z + p.fwd.z * f);
  }
  inZone(p: Athlete) { const air = !p.onGround; return distance(this.ball.pos, this.kickZone(p, air)) < (air ? 0.62 : 0.58) + BR - 0.04; }
  kickBall(p: Athlete) {
    if (!p.human && this.nextTouch(p.team) < 3) { this.bodyTouch(p, partOf(this.ball.pos.y - p.pos.y)); return; }
    const air = !p.onGround, side = sideOf(p.team);
    const spike = air && this.ball.pos.y > 1.85 && Math.abs(p.pos.x) < 3.4;
    const a = this.aimTarget(p, spike && !p.human);
    if (!this.countTouch(p, spike ? "Shark attack!" : (p.human ? this.attackName(p, this.humanZone(p)) : "Chute"))) return;
    const kz = this.kickZone(p, air), off = distance(this.ball.pos, kz) / ((air ? 0.62 : 0.58) + BR);
    const bad = clamp((0.5 * off * off + 0.3 * clamp((length(this.ball.vel) - 6) / 10, 0, 1) + 0.25 * Math.hypot(p.vel.x, p.vel.z) / 5.6 + (air && !spike ? 0.2 : 0)) * (p.human ? 0.45 : this.skill(p).clumsy), 0, 1.2);
    this.attackTo(p, a, spike ? "spike" : "kick", bad); this.spikeBall = spike;
    p.kickHit = true; p.cool = 0.3; p.immune = 0.3;
    if (spike) p.down = newDown("shark");
    this.afterLaunch(a.x, a.z);
  }

  /* doServe(): saque curto/longo, três toques simbólicos e proibição de bloqueio. */
  doServe(p: Athlete) {
    this.ball.held = false;
    setVec(this.ball.pos, p.pos.x + p.fwd.x * 0.42, BR + 0.06, p.pos.z + p.fwd.z * 0.42);
    this.phase = "play"; this.touchSide = p.team; this.touches = 3; this.lastTouch = p.team; this.lastToucher = p; this.serveOnly = true; this.spikeBall = false;
    const a = this.aimTarget(p, true); a.x += this.rnd() * 0.5; a.z += this.rnd() * 0.5;
    let apex = 4.4 + this.rand() * 0.8; this.launchArc(a.x, a.z, apex);
    for (let i = 0; i < 10 && !this.clearsNet(); i++) { apex += 0.3; this.launchArc(a.x, a.z, apex); }
    p.kickHit = true; p.cool = 0.4; p.immune = 0.4;
    this.events.push({ type: "serve", team: p.team, slot: p.slot }); this.afterLaunch(a.x, a.z);
  }

  /* award(): ponto, troca de saque e fim de jogo com dois pontos de diferença. */
  award(w: number, big: string, small: string | null) {
    if (this.phase !== "play") return;
    this.score[w]++;
    if (w !== this.serveTeam) { this.serveTeam = w as 0 | 1; this.serveIdx[w] ^= 1; }
    this.phase = "point"; this.timer = 3.2;
    this.events.push({ type: "point", team: w, big, small });
    this.players.forEach(p => { p.result = p.team === w ? 1 : -1; });
    if (this.score[w] >= this.winPts && this.score[w] - this.score[1 - w] >= 2) this.winner = w;
  }

  /* diveContact(): defesa de emergência com o pé esticado. */
  diveContact(p: Athlete) {
    const d = p.down!;
    const f = Rules.diveFoot(d.t) as number | null;
    if (f === null || d.hit) return;
    const fx = p.pos.x + d.dx * f, fz = p.pos.z + d.dz * f, fy = p.pos.y + 0.28;
    if (Math.hypot(this.ball.pos.x - fx, this.ball.pos.y - fy, this.ball.pos.z - fz) > Rules.DIVE.footR + BR) return;
    if (this.touchSide === p.team && this.lastToucher === p && !this.serveOnly) return;
    d.hit = true;
    if (!this.countTouch(p, "Defesa de emergência!")) return;
    p.antic = null; this.spikeBall = false;
    const side = sideOf(p.team);
    const tx = side * clamp(Math.abs(p.pos.x) + this.rnd() * 2.6 - 0.6, 1.2, 8.2);
    const tz = clamp(p.pos.z * 0.6 + this.rnd() * 2.8, -4.1, 4.1);
    this.launchArc(tx, tz, 2.7 + this.rand() * 2.3);
    this.ball.vel.x += this.rnd() * 0.6; this.ball.vel.z += this.rnd() * 0.6;
    this.afterLaunch(tx, tz);
  }

  /* Bloqueio: ativa as regras canBlock()/blockResponse() já compartilhadas com o jogo.
     O toco devolve a bola para o outro lado; o amortecido deixa a bola alta para a dupla. */
  tryBlock(p: Athlete) {
    const side = sideOf(p.team), offset = Math.hypot(this.ball.pos.x - p.pos.x, this.ball.pos.z - p.pos.z);
    const allowed = Rules.canBlock({
      airborne: !p.onGround, shark: this.spikeBall, active: p.blockReady, distance: offset,
      ownSide: Math.sign(this.ball.pos.x) === side, incoming: Math.sign(this.ball.vel.x) === side,
      serve: this.serveOnly, height: this.ball.pos.y,
    });
    if (!allowed) return false;
    const response = Rules.blockResponse(offset, length(this.ball.vel)) as "toco" | "amortecido";
    if (!this.countTouch(p, response === "toco" ? "Toco!" : "Bloqueio amortecido!")) return true;
    this.events.push({ type: "block", team: p.team, slot: p.slot, response });
    p.kickHit = true; p.cool = 0.3; p.immune = 0.3; p.blockReady = false; this.spikeBall = false;
    let tx: number, tz: number;
    if (response === "toco") {
      tx = -side * 3.6; tz = clamp(-this.ball.pos.z * 0.5, -3.4, 3.4);
      setVec(this.ball.vel, -side * Math.max(7, Math.abs(this.ball.vel.x) * 0.85), Math.min(-1.2, this.ball.vel.y * 0.35), this.ball.vel.z * 0.5);
    } else {
      tx = side * 2.2; tz = clamp(this.mateOf(p).pos.z, -3.4, 3.4); this.launchArc(tx, tz, 3.5);
    }
    this.afterLaunch(tx, tz); return true;
  }

  /* contact(): ordem original de mergulho, pingo, pé/shark e contato corporal, com bloqueio. */
  contact(p: Athlete) {
    if (p.down) { if (p.down.kind === "dive" && (p.down.phase === "air" || p.down.phase === "fall")) this.diveContact(p); return; }
    if (p.cool > 0 || p.lateSet) return;
    if (p.human && !p.onGround && p.holdAttack && p.atkKind === "pingo") {
      if (p.immune > 0 || (this.touchSide === p.team && this.lastToucher === p && !this.serveOnly)) return;
      const hd = Math.hypot(this.ball.pos.x - p.pos.x, this.ball.pos.z - p.pos.z), rel = this.ball.pos.y - p.pos.y;
      if (hd < 0.8 && rel >= 1.5 && rel < PARTS["Cabeça"].top && this.ball.vel.y < 2) {
        this.bodyTouch(p, "Cabeça"); p.kickHit = true; p.immune = 0.3;
      }
      return;
    }
    if (this.tryBlock(p)) return;
    if (p.kickT > KICK_T * 0.25 && !p.kickHit) {
      const air = !p.onGround;
      if (distance(this.ball.pos, this.kickZone(p, air)) < (air ? 0.62 : 0.58) + BR + (p.human ? 0.15 : 0)) { this.kickBall(p); return; }
    }
    const pl = this.plans[p.team];
    if (!p.human && pl.coming && pl.chosen === p && pl.mode !== "body" && this.nextTouch(p.team) >= 3) return;
    if (p.immune > 0) return;
    if (this.touchSide === p.team && this.lastToucher === p && !this.serveOnly) return;
    const reach = p.human ? 0.8 : 0.66;
    const hd = Math.hypot(this.ball.pos.x - p.pos.x, this.ball.pos.z - p.pos.z), rel = this.ball.pos.y - p.pos.y;
    const top = PARTS[this.teamIntent[p.team]].top;
    if (hd < reach && rel > 0.12 && rel < top && this.ball.vel.y < 2) this.bodyTouch(p, partOf(Math.min(rel, top - 0.03)));
  }

  /* stepBall(h): voo, rede, antenas, chão, bola fora e contatos. */
  stepBall(h: number) {
    const b = this.ball;
    if (b.held) {
      const s = this.serverPlayer();
      setVec(b.pos, s.pos.x + s.fwd.x * 0.42, BR + 0.06, s.pos.z + s.fwd.z * 0.42); return;
    }
    const px = b.pos.x, py = b.pos.y, pz = b.pos.z;
    b.vel.y -= G * h; addScaled(b.pos, b.vel, h);
    const blame = 1 - (this.lastTouch ?? this.serveTeam);
    if ((px < 0) !== (b.pos.x < 0)) {
      const f = px / (px - b.pos.x), cy = py + (b.pos.y - py) * f, cz = pz + (b.pos.z - pz) * f;
      if (Math.abs(cz) > ANT) this.award(blame, "Fora da antena!", "A bola tem que passar entre as antenas");
      else if (cy - BR < NET_H && cy + BR > NET_H - BAND) {
        b.pos.x = px < 0 ? -BR - 0.02 : BR + 0.02; b.vel.x *= -0.25; b.vel.z *= 0.6;
        if (cy > NET_H - 0.12) b.vel.y = Math.abs(b.vel.y) * 0.4 + 1.2;
        this.events.push({ type: "net" });
      } else if (cy + BR <= NET_H - BAND) this.award(blame, "Por baixo da rede!", "A bola tem que passar por cima");
    }
    if (b.pos.y <= BR) {
      b.pos.y = BR;
      if (Math.abs(b.vel.y) > 1.2) this.events.push({ type: "landed", power: Math.abs(b.vel.y) });
      if (this.phase === "play") {
        this.events.push({ type: "sand" });
        const out = Math.abs(b.pos.x) > HL + BR || Math.abs(b.pos.z) > HW + BR;
        if (out) this.award(blame, "Fora!", "A bola caiu fora da quadra"); else this.award(b.pos.x > 0 ? 1 : 0, "Ponto!", null);
      }
      b.vel.y = Math.abs(b.vel.y) * 0.28; b.vel.x *= 0.45; b.vel.z *= 0.45;
      if (b.vel.y < 0.5) b.vel.y = 0;
    }
    if (this.phase === "play") this.players.forEach(p => this.contact(p));
  }

  /* predict(), timeToHeight(), teamPlan() e supportSpot(): leitura e posicionamento da CPU. */
  predict() {
    this.pred = []; this.predLand = null;
    if (this.ball.held || this.phase !== "play") return;
    let x = this.ball.pos.x, y = this.ball.pos.y, z = this.ball.pos.z, vx = this.ball.vel.x, vy = this.ball.vel.y, vz = this.ball.vel.z, t = 0;
    const h = DT / SUB;
    for (let i = 0; i < 900; i++) {
      vy -= G * h; x += vx * h; y += vy * h; z += vz * h; t += h;
      if (i % 2) this.pred.push({ x, y, z, vy, t });
      if (y <= BR) { this.predLand = { x, z, t }; break; }
    }
  }
  timeToHeight(hh: number) { for (const q of this.pred) if (q.vy < 0 && q.y <= hh) return q.t; return null; }
  teamPlan(team: number): Plan {
    const side = sideOf(team), ms = this.mates(team);
    if (this.phase !== "play" || !this.predLand) return { coming: false };
    const n = this.nextTouch(team);
    const coming = Math.sign(this.predLand.x) === side && n <= 3 && !(this.touchSide === team && this.touches >= 3);
    if (!coming) return { coming: false };
    const wantAttack = n >= 3;
    let m: "body" | "kick" | "spike" = wantAttack ? "kick" : "body";
    const hh = wantAttack ? 0.95 : PARTS[this.teamIntent[team]].h;
    let ip: { x: number; y?: number; z: number; t: number } | null = null;
    for (const q of this.pred) if (q.vy < 0 && q.y <= hh && Math.sign(q.x) === side) { ip = q; break; }
    if (!ip) ip = { ...this.predLand };
    let chosen: Athlete | undefined;
    let bd = 1e9;
    ms.forEach(p => {
      let d = Math.hypot(p.pos.x - ip!.x, p.pos.z - ip!.z);
      if (p === this.lastToucher && this.touchSide === team && !this.serveOnly) d += 1000;
      if (d < bd) { bd = d; chosen = p; }
    });
    if (wantAttack) {
      let high: PredPoint | null = null;
      for (const q of this.pred) if (q.vy < 0 && q.y <= 2.45 && Math.sign(q.x) === side) { high = q; break; }
      const pickA = chosen!.human ? (this.teamRoll[team]! < this.skill(chosen!).spike && Math.abs(ip.x) < 2.8 && high ? "spike" : "kick")
        : Rules.cpuAttack(this.skill(chosen!).spike, Math.abs(ip.x) < 2.8 && !!high, this.teamRoll[team], this.teamMix[team]);
      if (pickA === "spike") { ip = high!; m = "spike"; }
      else if (pickA === "header") {
        for (const q of this.pred) if (q.vy < 0 && q.y <= PARTS["Cabeça"].h && Math.sign(q.x) === side) { ip = q; m = "body"; break; }
      }
    }
    const back = m === "body" ? 0 : m === "kick" ? 0.64 : 0.45, er = this.teamErr[team]!;
    const fade = 0.15 + 0.65 * clamp((ip.t - 0.15) / 1.1, 0, 1);
    const spot = { x: ip.x + side * back + er.x * fade, z: ip.z + er.z * fade, t: ip.t };
    if (Math.abs(spot.x) < 0.35) spot.x = side * 0.35;
    const stand = { x: ip.x + side * back, z: ip.z };
    return { coming, chosen, spot, stand, ip: { x: ip.x, z: ip.z, t: ip.t }, mode: m, n };
  }
  supportSpot(p: Athlete, plan: Plan | null) {
    const side = sideOf(p.team), lane = p.idx === 0 ? -2.2 : 2.2;
    if (this.phase === "serve") {
      if (p.team === this.serveTeam) return { x: side * 4.6, z: p.pos.z };
      return { x: side * 5.6, z: lane };
    }
    if (!plan || !plan.coming) {
      let att: Athlete | null = null, bd = 1e9;
      for (const o of this.mates(1 - p.team)) { const d = Math.hypot(o.pos.x - this.ball.pos.x, o.pos.z - this.ball.pos.z); if (d < bd) { bd = d; att = o; } }
      const S = this.skill(p);
      if (att && Math.sign(this.ball.pos.x) !== side) {
        const zr = clamp(att.pos.z + att.fwd.z * 6, -4, 4) * S.commit;
        const attacking = this.lastTouch === 1 - p.team && this.touches >= 2;
        const onLine = Math.abs(lane - zr) <= Math.abs(-lane - zr);
        const deep = !attacking ? 5.2 : onLine ? (!att.onGround && Math.abs(att.pos.x) < 3 ? 6.2 : 5.8) : 4.3;
        return { x: side * deep, z: clamp(zr * 0.45 + lane * (onLine ? 0.75 : 1), -3.9, 3.9) };
      }
      return { x: side * 5.2, z: clamp(lane * 0.95, -3.9, 3.9) };
    }
    const c = plan.chosen!;
    if (plan.n === 1) return { x: side * 2.9, z: clamp(-c.pos.z * 0.5 + lane * 0.6, -3.5, 3.5) };
    if (plan.n === 2) return { x: side * 2.2, z: clamp(p.pos.z, -3.4, 3.4) };
    return { x: side * 5.6, z: clamp(-plan.spot!.z * 0.5, -3, 3) };
  }

  /* aiInput(): recepção, levantamento, ataque, cobertura e saque da CPU. */
  aiInput(p: Athlete): Control {
    const inp: Control = { move: vec(), jump: false, set: false, kick: false, kind: "fundo", lat: 0, face: null };
    const side = sideOf(p.team), os = -side;
    let tgt: { x: number; z: number };
    if (this.phase === "serve") {
      if (p === this.serverPlayer()) {
        p.ai.t += DT; inp.face = vec(os, 0, 0);
        if (p.ai.t > 1.3 && !p.prevKick) inp.kick = true;
        return inp;
      }
      tgt = this.supportSpot(p, null);
    } else if (this.phase === "play") {
      const plan = this.plans[p.team];
      if (plan.coming && plan.chosen === p) {
        tgt = this.gameTime < this.teamReact[p.team]! ? this.supportSpot(p, { coming: false }) : plan.spot!;
        if (plan.mode !== "body") inp.face = vec(os, 0, 0);
        if (plan.mode === "kick" && this.inZone(p) && !p.prevKick) inp.kick = true;
        if (plan.mode === "spike") {
          if (p.onGround) {
            const ts = this.timeToHeight(2.45), d = Math.hypot(p.pos.x - tgt.x, p.pos.z - tgt.z);
            if (ts !== null && ts < 0.36 && ts > 0.2 && d < 0.6) inp.jump = true;
            if (this.inZone(p) && !p.prevKick) inp.kick = true;
          } else if (this.inZone(p) && !p.prevKick) inp.kick = true;
        }
      } else tgt = this.supportSpot(p, plan);
    } else tgt = { x: p.pos.x, z: p.pos.z };
    const dx = tgt.x - p.pos.x, dz = tgt.z - p.pos.z, d = Math.hypot(dx, dz);
    if (d > 0.06) { const s = Math.min(1, d / 0.5); setVec(inp.move, dx / d * s, 0, dz / d * s); }
    return inp;
  }

  /* stepDown(): queda e recuperação de shark e mergulho, sem elementos visuais. */
  stepDown(p: Athlete, dt: number) {
    const d = p.down!, R = Rules.recovery(d.kind);
    d.t += dt; d.pt += dt;
    if (d.phase === "air" && p.onGround && d.t > 0.05) { d.phase = "fall"; d.pt = 0; }
    else if (d.phase === "fall" && d.pt >= R.fall) { d.phase = "lie"; d.pt = 0; d.lieAt = this.gameTime; }
    else if (d.phase === "lie" && d.pt >= R.lie) { d.phase = "rise"; d.pt = 0; d.lieFor = this.gameTime - d.lieAt; }
    else if (d.phase === "rise" && d.pt >= R.rise) p.down = null;
  }

  /* updatePlayer(): corrida, pulo, mergulho, saque, limites, colisão e direção. */
  updatePlayer(p: Athlete, source: Control, dt: number) {
    let inp = source;
    if (p.down && this.phase !== "play" && this.phase !== "point") p.down = null;
    if (p.down) {
      this.stepDown(p, dt);
      inp = { ...inp, jump: false, kick: false, set: false, move: vec() }; p.prevKick = false;
    } else if (p.human && this.phase === "play" && p.onGround && inp.kind === "pingo" && inp.kick && !p.prevKick && p.kickT <= 0
      && this.nextTouch(p.team) === 1 && this.touchSide !== p.team && this.predLand && Math.sign(this.predLand.x) === sideOf(p.team)) {
      let q: PredPoint | null = null;
      for (const s of this.pred) if (s.vy < 0 && s.y <= 0.75 && Math.sign(s.x) === sideOf(p.team)) { q = s; break; }
      const ax = (q ? q.x : this.ball.pos.x) - p.pos.x, az = (q ? q.z : this.ball.pos.z) - p.pos.z, al = Math.hypot(ax, az) || 1;
      const dx = ax / al, dz = az / al;
      setVec(p.vel, dx * Rules.DIVE.speed, Rules.DIVE.lift, dz * Rules.DIVE.speed); p.onGround = false; p.pos.y = 0.01;
      p.yaw = Math.atan2(dx, dz); setVec(p.fwd, dx, 0, dz); p.down = newDown("dive", dx, dz, this.rand() < 0.5 ? 1 : -1);
      p.prevKick = true; this.stepDown(p, 0); inp = { ...inp, jump: false, kick: false, set: false, move: vec() };
    }
    const locked = this.phase === "serve" && p === this.serverPlayer();
    const maxS = 5.6 * (p.human ? 1.07 : this.skill(p).speed);
    const mv = locked ? vec() : inp.move;
    if (p.human) copyVec(p.stick, inp.move);
    const k = p.down && !p.onGround ? 0 : p.onGround ? Math.min(1, dt * 14) : Math.min(1, dt * 2.5);
    p.vel.x += (mv.x * maxS - p.vel.x) * k; p.vel.z += (mv.z * maxS - p.vel.z) * k;
    p.holdAttack = !!inp.kick;
    const setPress = !!inp.set && !p.prevSet; p.prevSet = !!inp.set;
    if (setPress) this.tryManualSet(p);
    if (p.human) {
      p.atkLat = inp.lat;
      if (inp.kick) { p.atkKind = inp.kind; p.atkPower = this.inputs[p.slot]?.power ?? (inp.kind === "fundo" ? 1 : 0.15); }
    }
    const plan = this.plans[p.team];
    if (this.phase === "play" && plan.coming && plan.chosen === p && p.onGround && this.gameTime >= this.teamReact[p.team]!) {
      const lim = p.human ? 1.5 : 0.7;
      const dx = plan.stand!.x - p.pos.x, dz = plan.stand!.z - p.pos.z, d = Math.hypot(dx, dz);
      if (plan.ip!.t < 0.5 && d < lim && d > 0.04) {
        const v = Math.min(maxS, d / Math.max(plan.ip!.t, 0.1)), w = p.human ? 0.75 : 0.7;
        p.vel.x += (dx / d * v - p.vel.x) * w; p.vel.z += (dz / d * v - p.vel.z) * w;
      }
    }
    if (inp.jump && p.onGround && !locked && this.phase !== "serve") { p.vel.y = 4.3; p.onGround = false; }
    if (p.onGround) p.blockReady = false;
    const press = inp.kick && !p.prevKick; p.prevKick = inp.kick;
    if (press && p.kickT <= 0) {
      p.kickT = KICK_T; p.kickHit = false; p.blockReady = !p.onGround && inp.kind === "fundo";
      if (!p.human) p.atkKind = inp.kind;
      if (locked && !p.serveT) p.serveT = 0.42;
    }
    if (p.serveT > 0) { p.serveT -= dt; if (p.serveT <= 0) { p.serveT = 0; if (this.phase === "serve") this.doServe(p); } }
    p.kickT = Math.max(0, p.kickT - dt); p.cool = Math.max(0, p.cool - dt); p.immune = Math.max(0, p.immune - dt); p.headT = Math.max(0, p.headT - dt);
    p.vel.y -= GP * dt; addScaled(p.pos, p.vel, dt);
    if (p.pos.y <= 0) { p.pos.y = 0; p.vel.y = 0; p.onGround = true; }
    const side = sideOf(p.team);
    if (side < 0) p.pos.x = clamp(p.pos.x, -13, -0.3); else p.pos.x = clamp(p.pos.x, 0.3, 13);
    p.pos.z = clamp(p.pos.z, -8, 8);
    const m = this.mateOf(p), dx = p.pos.x - m.pos.x, dz = p.pos.z - m.pos.z, dd = Math.hypot(dx, dz);
    if (dd < 0.6 && dd > 1e-4) { const push = (0.6 - dd) / 2; p.pos.x += dx / dd * push; p.pos.z += dz / dd * push; }
    let want: number;
    if (inp.face) want = Math.atan2(inp.face.x, inp.face.z);
    else if (this.phase === "play" || this.phase === "serve") {
      const bx = this.ball.pos.x - p.pos.x, bz = this.ball.pos.z - p.pos.z, bd = Math.hypot(bx, bz) || 1, sp = Math.hypot(p.vel.x, p.vel.z);
      const toward = sp > 0.1 ? (p.vel.x * bx + p.vel.z * bz) / (bd * sp) : 1;
      want = sp > 3.2 && toward < -0.3 ? Math.atan2(p.vel.x, p.vel.z) : bd > 0.2 ? Math.atan2(bx, bz) : p.yaw;
    } else if (Math.hypot(p.vel.x, p.vel.z) > 0.8) want = Math.atan2(p.vel.x, p.vel.z);
    else { const bx = this.ball.pos.x - p.pos.x, bz = this.ball.pos.z - p.pos.z; want = Math.hypot(bx, bz) > 0.2 ? Math.atan2(bx, bz) : p.yaw; }
    if ((p.kickT > 0 && p.kickHit) || p.down) want = p.yaw;
    let dy = want - p.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
    p.yaw += dy * Math.min(1, dt * 12); setVec(p.fwd, Math.sin(p.yaw), 0, Math.cos(p.yaw));
  }

  private controlFor(p: Athlete): Control {
    const raw = this.inputs[p.slot];
    if (!raw) return this.aiInput(p);
    const move = vec(raw.x, 0, raw.y), len = Math.hypot(move.x, move.z);
    if (len > 1) { move.x /= len; move.z /= len; }
    return { move, jump: raw.jump, set: raw.set, kick: raw.attack || raw.pingo, kind: raw.pingo ? "pingo" : "fundo", lat: clamp(raw.lat ?? 0, -1, 1), face: null };
  }

  /* update(): ordem original — previsão, planos, atletas e então dois subpassos da bola. */
  step() {
    if (this.phase === "over") return;
    this.gameTime += DT; this.predict(); this.plans = [this.teamPlan(0), this.teamPlan(1)];
    this.players.forEach(p => { p.human = this.inputs[p.slot] !== null; });
    const inputs = this.players.map(p => this.controlFor(p));
    this.players.forEach((p, i) => this.updatePlayer(p, inputs[i]!, DT));
    for (let i = 0; i < SUB; i++) this.stepBall(DT / SUB);
    if (this.phase === "point") {
      this.timer -= DT;
      if (this.timer <= 0) { if (this.winner !== null) this.phase = "over"; else this.resetRally(); }
    }
  }
}
