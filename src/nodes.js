export const PITCHES = ['C', 'E', 'G', 'B'];

export const PITCH_NAMES = {
  C: 'Do (C)',
  E: 'Mi (E)',
  G: 'Sol (G)',
  B: 'Si (B)',
};

export const PITCH_FREQUENCIES = {
  C: 261.63,
  E: 329.63,
  G: 392.0,
  B: 493.88,
};

export const CHARGES = {
  SOLAR: '+',
  LUNAR: '-',
};

export class ArchimedesNode {
  /**
   * @param {object} config
   * @param {string} config.id
   * @param {string} config.name
   * @param {string} config.slotId
   * @param {number} config.x
   * @param {number} config.y
   * @param {string} [config.pitch='C']
   * @param {string} [config.charge='+']
   * @param {object} [config.pump] - ArchimedesPump instance
   */
  constructor({ id, name, slotId, x, y, pitch = 'C', charge = '+', pump }) {
    this.id = id;
    this.name = name;
    this.slotId = slotId;
    this.x = x;
    this.y = y;
    this.targetX = x;
    this.targetY = y;
    this.pitch = PITCHES.includes(pitch) ? pitch : 'C';
    this.charge = charge === '-' ? '-' : '+';
    this.pump = pump;

    this.selected = false;
    this.hovered = false;
    this.dampened = false;
    this.vibratingTimer = 0;
    this.flashTimer = 0;
    this.flashColor = '#ff4d6d';
  }

  moveToSlot(slot) {
    this.slotId = slot.id;
    this.targetX = slot.x;
    this.targetY = slot.y;
    this.vibratingTimer = 0.25;
  }

  setPitch(pitch) {
    if (!PITCHES.includes(pitch)) return false;
    if (this.pitch === pitch) return false;
    this.pitch = pitch;
    this.vibratingTimer = 0.45;
    return true;
  }

  cyclePitch(delta) {
    const idx = PITCHES.indexOf(this.pitch);
    const nextIdx = (idx + delta + PITCHES.length) % PITCHES.length;
    return this.setPitch(PITCHES[nextIdx]);
  }

  setCharge(charge) {
    const normalized = charge === '-' ? '-' : '+';
    if (this.charge === normalized) return false;
    this.charge = normalized;
    this.vibratingTimer = 0.3;
    return true;
  }

  triggerFlash(color = '#ff4d6d', duration = 0.45) {
    this.flashColor = color;
    this.flashTimer = duration;
  }

  update(dt) {
    const lerpSpeed = Math.min(1, dt * 12);
    this.x += (this.targetX - this.x) * lerpSpeed;
    this.y += (this.targetY - this.y) * lerpSpeed;

    if (this.vibratingTimer > 0) {
      this.vibratingTimer = Math.max(0, this.vibratingTimer - dt);
    }
    if (this.flashTimer > 0) {
      this.flashTimer = Math.max(0, this.flashTimer - dt);
    }
  }

  isMoving() {
    return Math.hypot(this.targetX - this.x, this.targetY - this.y) > 2;
  }
}
