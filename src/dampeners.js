/**
 * Off-beat Acoustic Dampener rhythm controller.
 * Level 1 has no dampeners; Level 2 uses 2 off-beat dampeners on Beats 2 & 4 of a 4-beat cycle.
 */

export class DampenerSystem {
  /**
   * @param {Array} dampenerDefs
   * @param {number} [beatDuration=1.45] - Seconds per beat
   */
  constructor(dampenerDefs = [], beatDuration = 1.45) {
    this.dampeners = dampenerDefs.map((d) => ({
      ...d,
      state: 'idle', // 'idle' | 'warning' | 'active'
      pulsePhase: 0,
    }));
    this.beatDuration = beatDuration;
    this.beatCount = 4;
    this.elapsed = 0;
    this.currentBeat = 0; // 0..3
    this.beatProgress = 0; // 0..1 within current beat
  }

  hasDampeners() {
    return this.dampeners.length > 0;
  }

  update(dt) {
    const events = [];
    if (this.dampeners.length === 0) return events;

    const prevBeat = this.currentBeat;
    const cycleDuration = this.beatDuration * this.beatCount;
    this.elapsed = (this.elapsed + dt) % cycleDuration;

    const exactBeat = this.elapsed / this.beatDuration;
    this.currentBeat = Math.floor(exactBeat) % this.beatCount;
    this.beatProgress = exactBeat - Math.floor(exactBeat);

    const beatChanged = this.currentBeat !== prevBeat;

    for (const d of this.dampeners) {
      const prevState = d.state;
      const isActiveBeat = d.activeBeats.includes(this.currentBeat);
      const nextBeat = (this.currentBeat + 1) % this.beatCount;
      const isWarningBeat = !isActiveBeat && d.activeBeats.includes(nextBeat) && this.beatProgress >= 0.55;

      if (isActiveBeat) {
        d.state = 'active';
      } else if (isWarningBeat) {
        d.state = 'warning';
      } else {
        d.state = 'idle';
      }

      d.pulsePhase = (d.pulsePhase + dt * (d.state === 'active' ? 8 : 3)) % (Math.PI * 2);

      if (prevState !== 'warning' && d.state === 'warning') {
        events.push({ type: 'dampener_warning', dampener: d });
      }
      if (prevState !== 'active' && d.state === 'active') {
        events.push({ type: 'dampener_activated', dampener: d });
      }
    }

    if (beatChanged) {
      events.push({ type: 'beat_tick', beat: this.currentBeat });
    }

    return events;
  }

  isSlotDampened(slotId) {
    for (const d of this.dampeners) {
      if (d.state === 'active' && d.slots.includes(slotId)) {
        return true;
      }
    }
    return false;
  }

  isSlotWarning(slotId) {
    for (const d of this.dampeners) {
      if (d.state === 'warning' && d.slots.includes(slotId)) {
        return true;
      }
    }
    return false;
  }

  getGlobalStatus() {
    if (!this.hasDampeners()) return 'NONE';
    if (this.dampeners.some((d) => d.state === 'active')) return 'ACTIVE';
    if (this.dampeners.some((d) => d.state === 'warning')) return 'WARNING';
    return 'SAFE';
  }
}
