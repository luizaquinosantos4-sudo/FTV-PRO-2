/* O que o Colyseus sincroniza automaticamente com todos os jogadores (só envia o que mudou). */
import { ArraySchema, MapSchema, Schema, type } from "@colyseus/schema";

export class V3 extends Schema { @type("number") x = 0; @type("number") y = 0; @type("number") z = 0; }
export class SlotState extends Schema {
  @type("string") sessionId = ""; // vazio = CPU
  @type("string") name = "";
}
export class AthleteState extends Schema {
  @type("number") result = 0;
  @type("string") pose = "";
  @type("number") poseTime = 0;
  @type("number") side = 1;
  @type(V3) pos = new V3(); @type(V3) vel = new V3();
  @type("number") yaw = 0; @type("boolean") onGround = true;
}
export class BallState extends Schema { @type(V3) pos = new V3(); @type(V3) vel = new V3(); @type("boolean") held = true; }
export class FtvState extends Schema {
  @type("string") code = "";
  @type("string") phase = "lobby"; // lobby | serve | play | point | over
  @type("string") hostSessionId = ""; // só quem pode apertar "Iniciar" — não roda nada
  @type("string") category = "masculino";
  @type("string") diff = "normal";
  @type("number") winPts = 18;
  @type(["number"]) score = new ArraySchema<number>(0, 0);
  @type("number") serveTeam = 0;
  @type(["number"]) serveIdx = new ArraySchema<number>(0, 0);
  @type("number") winner = -1;
  @type("number") touches = 0;
  @type("number") touchSide = -1;
  @type("boolean") serveOnly = false;
  @type("boolean") paused = false;
  @type("number") tick = 0;
  @type([SlotState]) slots = new ArraySchema<SlotState>(new SlotState(), new SlotState(), new SlotState(), new SlotState());
  @type([AthleteState]) athletes = new ArraySchema<AthleteState>(new AthleteState(), new AthleteState(), new AthleteState(), new AthleteState());
  @type(BallState) ball = new BallState();
  @type({ map: "number" }) lastInputSeq = new MapSchema<number>();
}
