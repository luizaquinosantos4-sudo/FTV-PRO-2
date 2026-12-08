/* Browser-safe rules shared by the static game and its tests. */
globalThis.FTVRules = {
  keyboardInput(keys) {
    return {
      x: (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0),
      y: (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0),
      jump: !!keys.Space,
      set: !!keys.KeyF,
      attack: !!(keys.ShiftLeft || keys.ShiftRight),
      pingo: !!(keys.ControlLeft || keys.ControlRight),
    };
  },
  setTiming(height) {
    if (height >= 0.9 && height <= 1.75) return 'perfect';
    return height > 1.75 ? 'early' : 'late';
  },
  shouldAttack(n, human, held) {
    return n >= 3 || (human && held);
  },
  canBlock({ airborne, shark, active, distance, ownSide, incoming, serve, height }) {
    return airborne && shark && active && distance <= 1 && ownSide && incoming && !serve && height >= 2.2;
  },
  setTarget(side, z) {
    return { x: side * 1.3, z: Math.max(-3.4, Math.min(3.4, z * 0.8)), apex: 4.1 };
  },
  earlySetTarget(side, z) {
    return { x: side * 5.2, z: Math.max(-3.4, Math.min(3.4, z)), apex: 4.4 };
  },
  easyPassTarget(team) {
    return { x: (team === 0 ? -1 : 1) * 4.2, z: 0, apex: 5.2 };
  },
  defenceError(bad, roll) {
    return roll < 0.06 ? 1.2 : Math.min(1.15, bad * 0.68);
  },
  openScore(target, defenders, origin) {
    const flight = Math.max(0.35, Math.hypot(target.x - origin.x, target.z - origin.z) / (target.pingo ? 5 : 12));
    const coverage = Math.min(...defenders.map(p => {
      const x = p.pos.x + p.vel.x * 0.2, z = p.pos.z + p.vel.z * 0.2;
      return Math.hypot(x - target.x, z - target.z) / 5.6 - flight + (p.onGround ? 0 : 0.25);
    }));
    return coverage;
  },
  /* Attack bar: the first 80 ms of the hold do not count, then it fills in 320 ms (full at 400 ms). */
  chargePower(heldMs) {
    return Math.max(0, Math.min(1, (heldMs - 80) / 320));
  },
  /* 8 out of 10 sets are played with the chest, the rest with the head. */
  setPart(roll) {
    return roll < 0.8 ? 'Peito' : 'Cabeça';
  },
  /* Extra time a CPU defence needs to read a header pingo: the deeper it stands, the later it reacts. */
  pingoReactDelay(depth) {
    return 0.08 + 0.22 * Math.max(0, Math.min(1, (depth - 3.5) / 1.5));
  },
  /* Online username: no control characters or markup, at most 16 characters. */
  cleanName(value) {
    return String(value ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
  },
  /* Ground time after a shark or an emergency dive: the fall and the rise have their own length;
     "lie" counts only once the body is flat on the sand. */
  recovery(kind) {
    return kind === 'shark' ? { fall: 0.35, lie: 0.7, rise: 0.65 } : { fall: 0.25, lie: 0.3, rise: 0.55 };
  },
  /* CPU third touch: shark when the ball is high enough and the dice say so, otherwise a header or a kick. */
  cpuAttack(spikeSkill, sharkOk, roll, mix) {
    if (sharkOk && roll < spikeSkill && mix >= 0.3) return 'spike';
    if (mix < 0.6) return 'header';
    return 'kick';
  },
  /* Emergency dive: the body travels about 1.3 m and the leg adds about 1 m, so the foot is good up to ~2.3 m away. */
  DIVE: { speed: 4.6, lift: 1.7, reachStart: 0.35, legLen: 1.0, footR: 0.24, window: [0.08, 0.42] },
  diveFoot(t) {
    const [a, b] = this.DIVE.window;
    if (t < a || t > b) return null; // too early or too late: the leg is not out yet / already back
    const ext = Math.min(1, (t - a) / 0.12);
    return this.DIVE.reachStart + this.DIVE.legLen * ext;
  },
  /* First-time rebound off the body: only fast balls, and only now and then. */
  reboundChance(speed) {
    return Math.max(0, Math.min(1, (speed - 11) / 10)) * 0.3;
  },
  /* A driven attacking header: the lowest launch that still clears the net. */
  headerDriveSpeeds: [0.5, 1, 1.5, 2, 2.6, 3.2, 3.8, 4.5],
  blockResponse(offset, speed) {
    return offset <= 0.55 && speed >= 7 ? 'toco' : 'amortecido';
  },
};