import { PITCH_FREQUENCIES } from './nodes.js';

const AUDIO_STORAGE_KEY = 'marimba_archimedes_audio_v1';

export class AudioEngine {
  constructor(storage = null) {
    this.storage = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    this.ctx = null;
    this.masterGain = null;
    this.muted = false;
    this.volume = 0.65;
    this.ambienceTimer = null;
    this.ambiencePlaying = false;
    this.ambienceStep = 0;
    this.loadPreferences();
  }

  loadPreferences() {
    if (!this.storage) return;
    try {
      const raw = this.storage.getItem(AUDIO_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (typeof parsed.muted === 'boolean') this.muted = parsed.muted;
      if (typeof parsed.volume === 'number' && !Number.isNaN(parsed.volume)) {
        this.volume = Math.max(0, Math.min(1, parsed.volume));
      }
    } catch {
      // Ignore malformed audio prefs
    }
  }

  savePreferences() {
    if (!this.storage) return;
    try {
      this.storage.setItem(
        AUDIO_STORAGE_KEY,
        JSON.stringify({ muted: this.muted, volume: this.volume })
      );
    } catch {
      // Ignore storage quota errors
    }
  }

  ensureContext() {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    this.savePreferences();
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  setVolume(vol) {
    this.volume = Math.max(0, Math.min(1, vol));
    this.savePreferences();
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
  }

  playMarimbaNote(pitch = 'C', gainScale = 0.35, duration = 0.55) {
    const ctx = this.ensureContext();
    if (!ctx || this.muted) return;

    const now = ctx.currentTime;
    const freq = PITCH_FREQUENCIES[pitch] || 261.63;

    // Fundamental warm wooden bar
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const g1 = ctx.createGain();
    const g2 = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);

    // Marimba 4th harmonic overtone (short bright transient)
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 4, now);

    g1.gain.setValueAtTime(0.001, now);
    g1.gain.linearRampToValueAtTime(gainScale, now + 0.008);
    g1.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    g2.gain.setValueAtTime(0.001, now);
    g2.gain.linearRampToValueAtTime(gainScale * 0.28, now + 0.004);
    g2.gain.exponentialRampToValueAtTime(0.0008, now + 0.09);

    osc1.connect(g1).connect(this.masterGain);
    osc2.connect(g2).connect(this.masterGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + duration + 0.02);
    osc2.stop(now + 0.11);
  }

  playSelect(pitch = 'C') {
    this.playMarimbaNote(pitch, 0.22, 0.28);
  }

  playRotate() {
    const ctx = this.ensureContext();
    if (!ctx || this.muted) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.06);

    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  playPumpToggle(active) {
    const ctx = this.ensureContext();
    if (!ctx || this.muted) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(active ? 160 : 220, now);
    osc.frequency.exponentialRampToValueAtTime(active ? 320 : 110, now + 0.14);

    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  playWaterFlow() {
    const ctx = this.ensureContext();
    if (!ctx || this.muted) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.18);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  playParcelTransfer() {
    const ctx = this.ensureContext();
    if (!ctx || this.muted) return;
    const now = ctx.currentTime;

    [523.25, 659.25].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.06);
      g.gain.setValueAtTime(0.16, now + idx * 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.22);
      osc.connect(g).connect(this.masterGain);
      osc.start(now + idx * 0.06);
      osc.stop(now + idx * 0.06 + 0.24);
    });
  }

  playParcelDelivered() {
    const ctx = this.ensureContext();
    if (!ctx || this.muted) return;
    const now = ctx.currentTime;

    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.07);
      g.gain.setValueAtTime(0.22, now + idx * 0.07);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.35);
      osc.connect(g).connect(this.masterGain);
      osc.start(now + idx * 0.07);
      osc.stop(now + idx * 0.07 + 0.38);
    });
  }

  playInvalidWarning() {
    const ctx = this.ensureContext();
    if (!ctx || this.muted) return;
    const now = ctx.currentTime;

    [145, 154].forEach((freq) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.linearRampToValueAtTime(freq * 0.8, now + 0.22);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(g).connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.25);
    });
  }

  playDampenerWarning() {
    const ctx = this.ensureContext();
    if (!ctx || this.muted) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playDampenerActivate() {
    const ctx = this.ensureContext();
    if (!ctx || this.muted) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.exponentialRampToValueAtTime(62, now + 0.35);
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  playLevelComplete() {
    const notes = ['C', 'E', 'G', 'B'];
    notes.forEach((p, idx) => {
      setTimeout(() => this.playMarimbaNote(p, 0.32, 0.7), idx * 110);
    });
    setTimeout(() => {
      const ctx = this.ensureContext();
      if (!ctx || this.muted) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, now);
      g.gain.setValueAtTime(0.32, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
      osc.connect(g).connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.95);
    }, 460);
  }

  playValveTurn(open) {
    const ctx = this.ensureContext();
    if (!ctx || this.muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(open ? 240 : 380, now);
    osc.frequency.exponentialRampToValueAtTime(open ? 460 : 190, now + 0.16);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  playTurntableShift() {
    const ctx = this.ensureContext();
    if (!ctx || this.muted) return;
    const now = ctx.currentTime;
    [130, 195].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + i * 0.05);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.25, now + i * 0.05 + 0.12);
      g.gain.setValueAtTime(0.11, now + i * 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.05 + 0.14);
      osc.connect(g).connect(this.masterGain);
      osc.start(now + i * 0.05);
      osc.stop(now + i * 0.05 + 0.15);
    });
  }

  playPressureGateOpen() {
    const ctx = this.ensureContext();
    if (!ctx || this.muted) return;
    const now = ctx.currentTime;
    [293.66, 440, 587.33].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.06);
      g.gain.setValueAtTime(0.22, now + idx * 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.42);
      osc.connect(g).connect(this.masterGain);
      osc.start(now + idx * 0.06);
      osc.stop(now + idx * 0.06 + 0.45);
    });
  }

  playGrandVictoryFanfare() {
    const sequence = ['C', 'E', 'G', 'B', 'G', 'B'];
    sequence.forEach((p, idx) => {
      setTimeout(() => this.playMarimbaNote(p, 0.34, 0.85), idx * 120);
    });
    setTimeout(() => {
      const ctx = this.ensureContext();
      if (!ctx || this.muted) return;
      const now = ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5].forEach((freq) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        g.gain.setValueAtTime(0.16, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 1.4);
        osc.connect(g).connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 1.45);
      });
    }, 760);
  }

  playGameOver() {
    const ctx = this.ensureContext();
    if (!ctx || this.muted) return;
    const now = ctx.currentTime;

    [246.94, 220, 174.61].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      g.gain.setValueAtTime(0.22, now + idx * 0.14);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.32);
      osc.connect(g).connect(this.masterGain);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.35);
    });
  }

  startAmbience() {
    if (this.ambiencePlaying || typeof window === 'undefined') return;
    this.ambiencePlaying = true;
    const scale = ['C', 'G', 'E', 'G'];
    this.ambienceTimer = window.setInterval(() => {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const note = scale[this.ambienceStep % scale.length];
      this.ambienceStep += 1;
      this.playMarimbaNote(note, 0.045, 0.65);
    }, 1450);
  }

  stopAmbience() {
    this.ambiencePlaying = false;
    if (this.ambienceTimer !== null && typeof window !== 'undefined') {
      clearInterval(this.ambienceTimer);
      this.ambienceTimer = null;
    }
  }
}
