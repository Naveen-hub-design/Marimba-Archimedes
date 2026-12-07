const MAX_PARTICLES = 220;

export class ParticleSystem {
  constructor() {
    this.particles = [];
    this.ambientTimer = 0;
  }

  clear() {
    this.particles.length = 0;
  }

  pushParticle(particle) {
    if (this.particles.length >= MAX_PARTICLES) {
      this.particles.shift();
    }
    this.particles.push(particle);
  }

  emitBurst(x, y, { count = 12, color = '#39d2ff', speed = 90, life = 0.65, size = 3.5, gravity = 120 } = {}) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = speed * (0.45 + Math.random() * 0.75);
      this.pushParticle({
        kind: 'dot',
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 20,
        life,
        maxLife: life,
        size: size * (0.7 + Math.random() * 0.6),
        color,
        gravity,
      });
    }
  }

  emitGlyph(x, y, text, color = '#ffd875') {
    this.pushParticle({
      kind: 'glyph',
      x,
      y: y - 16,
      vx: (Math.random() - 0.5) * 18,
      vy: -38,
      life: 1.0,
      maxLife: 1.0,
      text,
      color,
      size: 16,
    });
  }

  emitSparks(x, y, color = '#ff4d6d') {
    this.emitBurst(x, y, {
      count: 16,
      color,
      speed: 145,
      life: 0.5,
      size: 3,
      gravity: 180,
    });
  }

  emitWaterSplash(x, y, color = '#43e6ff') {
    this.emitBurst(x, y, {
      count: 14,
      color,
      speed: 85,
      life: 0.6,
      size: 3.8,
      gravity: 160,
    });
  }

  emitAmbientMote(width, height, color = 'rgba(255, 224, 150, 0.45)') {
    this.pushParticle({
      kind: 'dot',
      x: Math.random() * width,
      y: height - 20 - Math.random() * 140,
      vx: (Math.random() - 0.5) * 14,
      vy: -14 - Math.random() * 18,
      life: 3.2,
      maxLife: 3.2,
      size: 1.6 + Math.random() * 1.8,
      color,
      gravity: -2,
    });
  }

  update(dt, canvasWidth = 1200, canvasHeight = 600) {
    this.ambientTimer += dt;
    if (this.ambientTimer >= 0.28) {
      this.ambientTimer = 0;
      if (this.particles.length < 180) {
        this.emitAmbientMote(canvasWidth, canvasHeight);
      }
    }

    let writeIdx = 0;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) continue;
      p.vy += (p.gravity || 0) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      this.particles[writeIdx++] = p;
    }
    this.particles.length = writeIdx;
  }

  render(ctx) {
    if (this.particles.length === 0) return;

    ctx.save();
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (p.kind !== 'dot') continue;
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.maxLife));
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (p.kind !== 'glyph') continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.maxLife));
      ctx.font = `bold ${p.size}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 8;
      ctx.fillText(p.text, p.x, p.y);
      ctx.restore();
    }
  }
}
