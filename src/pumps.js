export const DIRECTION_LABELS = {
  0: 'E',
  45: 'SE',
  90: 'S',
  135: 'SW',
  180: 'W',
  225: 'NW',
  270: 'N',
  315: 'NE',
};

export function normalizeDeg(deg) {
  return ((deg % 360) + 360) % 360;
}

export function degToCompass(deg) {
  const n = normalizeDeg(Math.round(deg / 45) * 45);
  return `${n}° ${DIRECTION_LABELS[n] || ''}`.trim();
}

export class ArchimedesPump {
  constructor({ angle = 0, isActive = false } = {}) {
    this.angle = normalizeDeg(angle);
    this.visualAngle = (this.angle * Math.PI) / 180;
    this.isActive = isActive;
    this.helixPhase = 0;
    this.spinRate = 0;
    this.alignedConduit = null;
    this.targetConduit = null; // Nearest outgoing conduit even if misaligned
    this.alignmentIssues = [];
    this.sputterTimer = 0;
    this.dampenerExposure = 0;
  }

  rotate(steps = 1) {
    this.angle = normalizeDeg(this.angle + steps * 45);
    return this.angle;
  }

  setAngle(deg) {
    this.angle = normalizeDeg(deg);
    return this.angle;
  }

  setActive(active) {
    this.isActive = Boolean(active);
    if (!this.isActive) {
      this.sputterTimer = 0;
      this.dampenerExposure = 0;
    }
    return this.isActive;
  }

  toggleActive() {
    return this.setActive(!this.isActive);
  }

  update(dt, isDampened = false) {
    const targetRad = (this.angle * Math.PI) / 180;
    let diff = targetRad - this.visualAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.visualAngle += diff * Math.min(1, dt * 15);

    const targetSpin = this.isActive ? (isDampened ? 1.4 : 8.0) : 0;
    this.spinRate += (targetSpin - this.spinRate) * Math.min(1, dt * 8);
    this.helixPhase = (this.helixPhase + this.spinRate * dt) % (Math.PI * 2);
  }
}
