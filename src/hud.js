import { getActiveRails, getConnectedSlotIds, canMoveNodeToSlot } from './collision.js';

export const LOGICAL_WIDTH = 1200;
export const LOGICAL_HEIGHT = 600;

export class CanvasRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dpr = 1;
    this.backdropCache = new Map();
    this.resizeForDPR();
  }

  resizeForDPR() {
    const rawDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const dpr = Math.max(1, Math.min(2, rawDpr));
    if (this.dpr !== dpr || this.canvas.width !== Math.round(LOGICAL_WIDTH * dpr)) {
      this.dpr = dpr;
      this.canvas.width = Math.round(LOGICAL_WIDTH * dpr);
      this.canvas.height = Math.round(LOGICAL_HEIGHT * dpr);
      this.backdropCache.clear();
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  getStaticBackdrop(level) {
    if (this.backdropCache.has(level.id)) {
      return this.backdropCache.get(level.id);
    }
    if (typeof document === 'undefined') return null;

    const offscreen = document.createElement('canvas');
    offscreen.width = Math.round(LOGICAL_WIDTH * this.dpr);
    offscreen.height = Math.round(LOGICAL_HEIGHT * this.dpr);
    const octx = offscreen.getContext('2d');
    octx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.drawStaticBackdrop(octx, level);
    this.backdropCache.set(level.id, offscreen);
    return offscreen;
  }

  drawStaticBackdrop(ctx, level) {
    const theme = level.theme;
    const sky = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
    sky.addColorStop(0, theme.skyTop);
    sky.addColorStop(1, theme.skyBottom);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    const glow = ctx.createRadialGradient(600, 290, 50, 600, 290, 560);
    glow.addColorStop(0, level.id === 2 ? 'rgba(66, 245, 230, 0.12)' : 'rgba(66, 232, 255, 0.11)');
    glow.addColorStop(0.6, 'rgba(243, 206, 131, 0.05)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    ctx.save();
    for (let i = 0; i < 6; i++) {
      ctx.strokeStyle = `rgba(200, 218, 248, ${0.05 + i * 0.015})`;
      ctx.lineWidth = 14 - i * 1.4;
      ctx.beginPath();
      ctx.ellipse(600, 635, 250 + i * 125, 84 + i * 44, 0, Math.PI * 1.04, Math.PI * 1.96);
      ctx.stroke();
    }

    this.drawColumn(ctx, 26, 70, 490, theme);
    this.drawColumn(ctx, LOGICAL_WIDTH - 58, 70, 490, theme);

    ctx.fillStyle = theme.stoneShadow;
    ctx.fillRect(0, 560, LOGICAL_WIDTH, 40);
    ctx.fillStyle = theme.bronzeDark;
    ctx.fillRect(0, 558, LOGICAL_WIDTH, 3);
    ctx.restore();
  }

  render(game) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    if (!game.levelData) {
      this.renderMenuBackdrop(ctx, game.animTime);
      game.particles.render(ctx);
      return;
    }

    const level = game.levelData;
    this.renderAmphitheaterBackdrop(ctx, level, game.animTime);
    this.renderConduits(ctx, game);
    this.renderTurntables(ctx, game);
    this.renderMovingPlatforms(ctx, game);
    this.renderRails(ctx, game);
    this.renderReservoirAndCistern(ctx, game);
    this.renderSlotsAndBasins(ctx, game);
    this.renderValvesAndGates(ctx, game);
    this.renderDampeners(ctx, game);
    this.renderNodesAndPumps(ctx, game);
    this.renderDragOverlay(ctx, game);
    this.renderWaterParcels(ctx, game);
    game.particles.render(ctx);
  }

  renderMenuBackdrop(ctx, t) {
    const grad = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
    grad.addColorStop(0, '#102450');
    grad.addColorStop(1, '#071024');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    ctx.save();
    ctx.strokeStyle = 'rgba(243, 206, 131, 0.16)';
    ctx.lineWidth = 2;
    for (let i = 1; i <= 5; i++) {
      ctx.beginPath();
      ctx.ellipse(LOGICAL_WIDTH / 2, 540, 175 * i, 62 * i, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
    }
    ctx.translate(LOGICAL_WIDTH / 2, 300);
    ctx.rotate(t * 0.2);
    ctx.strokeStyle = 'rgba(66, 232, 255, 0.18)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 145, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  renderAmphitheaterBackdrop(ctx, level, t) {
    const cached = this.getStaticBackdrop(level);
    if (cached) {
      ctx.drawImage(cached, 0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    } else {
      this.drawStaticBackdrop(ctx, level);
    }

    // Celestial starfield for Level 5
    if (level.isCelestialFinale) {
      ctx.save();
      for (let i = 0; i < 45; i++) {
        const sx = ((i * 211) % 1160) + 20;
        const sy = ((i * 97) % 360) + 18;
        const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.4 + i));
        ctx.fillStyle = `rgba(255, 240, 173, ${tw * 0.7})`;
        ctx.beginPath();
        ctx.arc(sx, sy, i % 3 === 0 ? 2 : 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Subtle atmospheric lightning flash for Level 4
    if (level.hasLightning) {
      const flash = Math.max(0, Math.sin(t * 1.8) * Math.sin(t * 7.3));
      if (flash > 0.85) {
        ctx.fillStyle = `rgba(170, 225, 255, ${(flash - 0.85) * 0.8})`;
        ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
      }
    }

    ctx.save();
    const pulse = 0.88 + Math.sin(t * 6) * 0.12;
    [42, LOGICAL_WIDTH - 42].forEach((bx) => {
      const fg = ctx.createRadialGradient(bx, 62, 2, bx, 62, 46 * pulse);
      fg.addColorStop(0, 'rgba(255, 224, 138, 0.72)');
      fg.addColorStop(0.5, 'rgba(255, 168, 66, 0.25)');
      fg.addColorStop(1, 'rgba(255, 140, 40, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(bx, 62, 46 * pulse, 0, Math.PI * 2);
      ctx.fill();
    });

    const runes = ['♩', '♪', '♫', '♬'];
    ctx.font = 'bold 20px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < 4; i++) {
      const rx = 180 + i * 280;
      const ry = 135 + Math.sin(t * 1.1 + i * 1.7) * 10;
      ctx.fillStyle = 'rgba(243, 206, 131, 0.14)';
      ctx.fillText(runes[i], rx, ry);
    }
    ctx.restore();
  }

  drawColumn(ctx, x, y, h, theme) {
    ctx.save();
    const grad = ctx.createLinearGradient(x, 0, x + 32, 0);
    grad.addColorStop(0, theme.stoneShadow);
    grad.addColorStop(0.5, theme.stoneDark);
    grad.addColorStop(1, theme.stoneShadow);
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, 32, h);

    ctx.fillStyle = theme.bronze;
    ctx.fillRect(x - 6, y - 8, 44, 10);
    ctx.fillRect(x - 6, y + h - 4, 44, 10);
    ctx.restore();
  }

  renderConduits(ctx, game) {
    const level = game.levelData;
    const slotMap = new Map(level.slots.map((s) => [s.id, s]));

    for (const conduit of level.conduits) {
      const from = slotMap.get(conduit.fromSlot);
      const cisternTarget = {
        x: conduit.cisternMouthX || level.cistern.mouthX || level.cistern.x,
        y: conduit.cisternMouthY || level.cistern.mouthY || level.cistern.y,
      };
      const to = conduit.toSlot === 'CISTERN' ? cisternTarget : slotMap.get(conduit.toSlot);
      if (!from || !to) continue;

      const nodeAtFrom = game.nodes.find((n) => n.slotId === conduit.fromSlot);
      const isAligned = nodeAtFrom && nodeAtFrom.pump.alignedConduit?.id === conduit.id;
      const isActiveFlow = isAligned && nodeAtFrom.pump.isActive && !nodeAtFrom.dampened;

      ctx.save();
      ctx.lineCap = 'round';

      ctx.strokeStyle = 'rgba(7, 16, 36, 0.85)';
      ctx.lineWidth = 22;
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();

      ctx.strokeStyle = isActiveFlow ? 'rgba(66, 232, 255, 0.45)' : 'rgba(201, 146, 66, 0.28)';
      ctx.lineWidth = 16;
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();

      ctx.strokeStyle = isActiveFlow
        ? '#42e8ff'
        : isAligned
        ? 'rgba(243, 206, 131, 0.85)'
        : 'rgba(130, 175, 225, 0.35)';
      ctx.lineWidth = isActiveFlow ? 6.5 : 3.5;
      ctx.setLineDash(isActiveFlow ? [14, 10] : [8, 10]);
      ctx.lineDashOffset = -game.animTime * (isActiveFlow ? 65 : 18);
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
      ctx.setLineDash([]);

      const mx = (from.x + to.x) / 2;
      const my = (from.y + to.y) / 2;
      const ang = Math.atan2(to.y - from.y, to.x - from.x);

      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(ang);
      ctx.fillStyle = isActiveFlow ? '#ffffff' : '#f3ce83';
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(-5, -5.5);
      ctx.lineTo(-5, 5.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      if (conduit.requiredPitch || conduit.requiredCharge) {
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        const bx = mx + nx * 28;
        const by = my + ny * 28;

        ctx.fillStyle = isAligned ? 'rgba(14, 52, 74, 0.94)' : 'rgba(10, 20, 44, 0.92)';
        ctx.strokeStyle = isAligned ? '#42e8ff' : '#c99242';
        ctx.lineWidth = 1.5;
        this.roundRect(ctx, bx - 42, by - 12, 84, 24, 12);
        ctx.fill();
        ctx.stroke();

        ctx.font = 'bold 11px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = isAligned ? '#6ef3ba' : '#f3ce83';
        ctx.fillText(`♪ ${conduit.requiredPitch} · (${conduit.requiredCharge})`, bx, by);
      }

      ctx.restore();
    }
  }

  renderTurntables(ctx, game) {
    for (const tt of game.turntables) {
      const isHovered = game.hoveredTurntableId === tt.id;
      ctx.save();
      ctx.translate(tt.x, tt.y);

      if (isHovered) {
        ctx.strokeStyle = 'rgba(66, 232, 255, 0.75)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, tt.radius + 7, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = isHovered ? 'rgba(28, 48, 92, 0.92)' : 'rgba(20, 32, 64, 0.85)';
      ctx.strokeStyle = isHovered ? '#42e8ff' : '#f3ce83';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, tt.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.rotate(tt.visualAngle);
      ctx.strokeStyle = 'rgba(66, 232, 255, 0.45)';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(-tt.radius + 6, 0);
      ctx.lineTo(tt.radius - 6, 0);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.font = 'bold 10.5px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#42e8ff';
      ctx.fillText(`↻ ${tt.name}: ${tt.getCurrentOrientation().label} [T]`, tt.x, tt.y + tt.radius + 16);
      ctx.restore();
    }
  }

  renderMovingPlatforms(ctx, game) {
    for (const plat of game.platforms) {
      ctx.save();
      // Guide rail between Dock A & Dock B
      ctx.strokeStyle = 'rgba(243, 206, 131, 0.25)';
      ctx.lineWidth = 6;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(plat.dockA.x, plat.dockA.y);
      ctx.lineTo(plat.dockB.x, plat.dockB.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving carriage
      const dock = plat.getDockedBridge();
      const info = plat.getDockStateInfo();
      const departingSoon = info.docked && info.remaining <= 0.65;
      ctx.fillStyle = dock ? 'rgba(28, 72, 92, 0.92)' : 'rgba(40, 36, 68, 0.92)';
      ctx.strokeStyle = departingSoon ? '#ffbe3d' : dock ? '#38e59d' : '#9582ff';
      ctx.lineWidth = 2.5;
      this.roundRect(ctx, plat.x - 38, plat.y - 38, 76, 76, 14);
      ctx.fill();
      ctx.stroke();

      // Dock hold progress bar above carriage
      ctx.fillStyle = 'rgba(7, 16, 34, 0.85)';
      ctx.fillRect(plat.x - 26, plat.y - 48, 52, 5);
      ctx.fillStyle = departingSoon ? '#ffbe3d' : dock ? '#38e59d' : '#42e8ff';
      ctx.fillRect(plat.x - 26, plat.y - 48, 52 * Math.max(0, Math.min(1, info.ratio)), 5);

      ctx.font = 'bold 10px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = departingSoon ? '#ffbe3d' : dock ? '#6ef3ba' : '#c6bbf7';
      ctx.fillText(
        dock ? `DOCK ${dock.side} · ${info.remaining.toFixed(1)}s` : `TRANSIT ${info.direction}`,
        plat.x,
        plat.y - 54
      );
      ctx.restore();
    }
  }

  renderRails(ctx, game) {
    const level = game.levelData;
    const slotMap = new Map(level.slots.map((s) => [s.id, s]));
    const activeRails = getActiveRails(level, game.getDynamicState());

    for (const rail of activeRails) {
      const dragConflictRail =
        game.dragState?.isDragging && game.dragState?.hoverCheck?.railId === rail.id;
      const isConflict =
        dragConflictRail || (game.conflictFlashRailId === rail.id && game.conflictFlashTimer > 0);
      const draggedNode = game.dragState
        ? game.nodes.find((n) => n.id === game.dragState.nodeId)
        : null;
      const isDraggedRail = draggedNode && rail.slots.includes(draggedNode.slotId);

      for (let i = 0; i < rail.slots.length - 1; i++) {
        const s1 = slotMap.get(rail.slots[i]);
        const s2 = slotMap.get(rail.slots[i + 1]);
        if (!s1 || !s2) continue;

        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = isConflict
          ? '#ff4f6e'
          : isDraggedRail
          ? '#f3ce83'
          : rail.isPlatformBridge
          ? '#38e59d'
          : rail.isTurntable
          ? '#42e8ff'
          : level.theme.bronzeDark;
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(s1.x, s1.y);
        ctx.lineTo(s2.x, s2.y);
        ctx.stroke();

        ctx.strokeStyle = isConflict
          ? '#ffb3c2'
          : isDraggedRail
          ? '#42e8ff'
          : level.theme.bronze;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(s1.x, s1.y);
        ctx.lineTo(s2.x, s2.y);
        ctx.stroke();
        ctx.restore();
      }

      if (level.showTuningInDock && rail.slots.length >= 2) {
        const occupants = game.nodes.filter((n) => rail.slots.includes(n.slotId));
        if (occupants.length >= 2) {
          const sa = slotMap.get(rail.slots[0]);
          const sb = slotMap.get(rail.slots[rail.slots.length - 1]);
          if (sa && sb) {
            const mx = (sa.x + sb.x) / 2;
            const my = (sa.y + sb.y) / 2;
            ctx.save();
            ctx.fillStyle = isConflict ? 'rgba(130, 18, 40, 0.92)' : 'rgba(10, 20, 44, 0.9)';
            ctx.strokeStyle = isConflict ? '#ff4f6e' : '#f3ce83';
            ctx.lineWidth = 1.4;
            this.roundRect(ctx, mx - 24, my - 10, 48, 20, 10);
            ctx.fill();
            ctx.stroke();
            ctx.font = 'bold 10.5px "Segoe UI", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = isConflict ? '#ffb3c2' : '#ffe08a';
            ctx.fillText(occupants.map((o) => o.charge).join(' | '), mx, my);
            ctx.restore();
          }
        }
      }
    }
  }

  renderReservoirAndCistern(ctx, game) {
    const level = game.levelData;
    const wn = game.waterNetwork;

    const reservoirs = level.reservoirsVisual || [
      { ...level.reservoir, slotId: level.slots.find((s) => s.isReservoirFeed)?.id },
    ];

    for (const r of reservoirs) {
      const count = r.slotId ? wn.reservoirs[r.slotId] || 0 : wn.reservoirParcels;
      const quota = level.slots.find((s) => s.id === r.slotId)?.reservoirQuota || wn.targetParcels;
      this.drawWaterVessel(ctx, {
        x: r.x,
        y: r.y,
        w: r.width,
        h: r.height,
        fillRatio: Math.max(0.2, count / Math.max(1, quota)),
        label: r.label,
        countText: `${count} Parcels`,
        theme: level.theme,
        t: game.animTime,
        isCistern: false,
      });

      const intake = level.slots.find((s) => s.id === r.slotId);
      if (intake) {
        ctx.save();
        ctx.strokeStyle = level.theme.bronze;
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(r.x, r.y - 12);
        ctx.lineTo(intake.x, intake.y);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(66, 232, 255, 0.55)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(r.x, r.y - 12);
        ctx.lineTo(intake.x, intake.y);
        ctx.stroke();
        ctx.restore();
      }
    }

    const c = level.cistern;
    this.drawWaterVessel(ctx, {
      x: c.x,
      y: c.y,
      w: c.width,
      h: c.height,
      fillRatio: wn.deliveredParcels / wn.targetParcels,
      label: c.label,
      countText: `${wn.deliveredParcels} / ${wn.targetParcels} Delivered`,
      theme: level.theme,
      t: game.animTime,
      isCistern: true,
      isIlluminated: Boolean(game.pendingWinState),
    });
  }

  drawWaterVessel(ctx, { x, y, w, h, fillRatio, label, countText, theme, t, isCistern, isIlluminated }) {
    ctx.save();
    const left = x - w / 2;
    const top = y - h / 2;

    if (isIlluminated) {
      ctx.shadowColor = '#ffe08a';
      ctx.shadowBlur = 28;
    }

    ctx.fillStyle = theme.stoneDark;
    ctx.strokeStyle = isCistern ? theme.bronzeLight : theme.bronze;
    ctx.lineWidth = isCistern ? 3 : 2.2;
    this.roundRect(ctx, left, top, w, h, 14);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.save();
    this.roundRect(ctx, left + 6, top + 8, w - 12, h - 14, 9);
    ctx.clip();

    ctx.fillStyle = 'rgba(5, 12, 26, 0.78)';
    ctx.fillRect(left, top, w, h);

    if (fillRatio > 0) {
      const waterH = (h - 14) * Math.min(1, fillRatio);
      const waterTop = top + h - 6 - waterH;
      const grad = ctx.createLinearGradient(0, waterTop, 0, top + h);
      grad.addColorStop(0, '#62f2ff');
      grad.addColorStop(1, '#1270be');
      ctx.fillStyle = grad;

      ctx.beginPath();
      ctx.moveTo(left, top + h);
      for (let wx = left; wx <= left + w; wx += 10) {
        const wave = Math.sin(wx * 0.08 + t * 3.8) * 3;
        ctx.lineTo(wx, waterTop + wave);
      }
      ctx.lineTo(left + w, top + h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.font = '800 11.5px "Segoe UI", sans-serif';
    ctx.fillStyle = '#ffe7b2';
    ctx.fillText(label.toUpperCase(), x, top - 9);

    ctx.font = 'bold 12.5px "Segoe UI", sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0,0,0,0.85)';
    ctx.shadowBlur = 4;
    ctx.fillText(countText, x, y + 4);
    ctx.restore();
  }

  renderSlotsAndBasins(ctx, game) {
    const level = game.levelData;
    const dyn = game.getDynamicState();
    const activeNode = game.dragState
      ? game.nodes.find((n) => n.id === game.dragState.nodeId)
      : game.getSelectedNode();
    const connected = activeNode ? getConnectedSlotIds(level, activeNode.slotId, dyn) : [];

    for (const slot of level.slots) {
      const isConnected = connected.includes(slot.id);
      const moveCheck =
        activeNode && isConnected
          ? canMoveNodeToSlot(game.nodes, level, activeNode, slot.id, game.dampenerSystem, dyn)
          : null;

      const isHovered = game.hoveredSlotId === slot.id;
      const isDragging = Boolean(game.dragState && game.dragState.isDragging);
      const isCursor = game.cursorSlotId === slot.id;
      const basinCount = game.waterNetwork.basins[slot.id] || 0;

      ctx.save();
      ctx.fillStyle = level.theme.stoneDark;
      ctx.strokeStyle = level.theme.bronze;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(slot.x, slot.y, 27, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (moveCheck) {
        const radius = 35 + Math.sin(game.animTime * 5) * 2.4;
        ctx.strokeStyle = moveCheck.valid ? '#38e59d' : '#ff4f6e';
        ctx.lineWidth = isHovered || isDragging ? 3.5 : 2.2;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(slot.x, slot.y, radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        if (isDragging) {
          ctx.font = 'bold 10.5px "Segoe UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = moveCheck.valid ? '#6ef3ba' : '#ff8ca0';
          ctx.fillText(moveCheck.valid ? '✓ MOVE HERE' : '✕ BLOCKED', slot.x, slot.y - 45);
        }
      }

      if (isCursor && game.keyboardNavActive && !isDragging) {
        const r = 38;
        const b = 10;
        ctx.strokeStyle = '#ffe08a';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        // Top-left bracket
        ctx.moveTo(slot.x - r, slot.y - r + b);
        ctx.lineTo(slot.x - r, slot.y - r);
        ctx.lineTo(slot.x - r + b, slot.y - r);
        // Top-right bracket
        ctx.moveTo(slot.x + r - b, slot.y - r);
        ctx.lineTo(slot.x + r, slot.y - r);
        ctx.lineTo(slot.x + r, slot.y - r + b);
        // Bottom-right bracket
        ctx.moveTo(slot.x + r, slot.y + r - b);
        ctx.lineTo(slot.x + r, slot.y + r);
        ctx.lineTo(slot.x + r - b, slot.y + r);
        // Bottom-left bracket
        ctx.moveTo(slot.x - r + b, slot.y + r);
        ctx.lineTo(slot.x - r, slot.y + r);
        ctx.lineTo(slot.x - r, slot.y + r - b);
        ctx.stroke();

        ctx.font = 'bold 9.5px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffe08a';
        ctx.fillText('ENTER', slot.x, slot.y + r + 14);
      }

      ctx.font = '700 10.5px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(235, 241, 255, 0.82)';
      ctx.fillText(slot.label, slot.x, slot.y + 44);

      if (slot.hasBasin || basinCount > 0) {
        if (basinCount > 0) {
          const rippleR = 28 + ((game.animTime * 18) % 14);
          const rippleAlpha = Math.max(0, 0.55 - (rippleR - 28) / 26);
          ctx.strokeStyle = `rgba(66, 232, 255, ${rippleAlpha})`;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(slot.x, slot.y, rippleR, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = basinCount > 0 ? 'rgba(66, 232, 255, 0.92)' : 'rgba(13, 27, 54, 0.88)';
        ctx.strokeStyle = '#42e8ff';
        ctx.lineWidth = 1.5;
        this.roundRect(ctx, slot.x - 26, slot.y - 52, 52, 19, 9);
        ctx.fill();
        ctx.stroke();

        ctx.font = 'bold 10.5px "Segoe UI", sans-serif';
        ctx.fillStyle = basinCount > 0 ? '#071422' : '#85d6ee';
        ctx.fillText(`💧 ${basinCount}`, slot.x, slot.y - 42.5);
      }

      ctx.restore();
    }
  }

  renderValvesAndGates(ctx, game) {
    if (!game.waterNetwork) return;

    // Water Valves
    for (const v of game.waterNetwork.valves) {
      const isHovered = game.hoveredValveId === v.id;
      ctx.save();
      ctx.translate(v.x, v.y);

      if (isHovered) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 26, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = v.isOpen ? 'rgba(20, 72, 54, 0.95)' : 'rgba(92, 24, 38, 0.95)';
      ctx.strokeStyle = v.isOpen ? '#38e59d' : '#ff4f6e';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.rotate(v.visualAngle);
      ctx.strokeStyle = '#f3ce83';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-13, 0);
      ctx.lineTo(13, 0);
      ctx.moveTo(0, -13);
      ctx.lineTo(0, 13);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.font = 'bold 10.5px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = v.isOpen ? '#6ef3ba' : '#ff8ca0';
      ctx.fillText(`${v.name}: ${v.isOpen ? 'OPEN' : 'CLOSED'} [V]`, v.x, v.y - 26);
      ctx.restore();
    }

    // Pressure Gates
    for (const g of game.waterNetwork.pressureGates) {
      ctx.save();
      ctx.fillStyle = g.isOpen ? 'rgba(20, 72, 54, 0.94)' : 'rgba(62, 38, 12, 0.94)';
      ctx.strokeStyle = g.isOpen ? '#38e59d' : '#ffbe3d';
      ctx.lineWidth = 2.2;
      this.roundRect(ctx, g.x - 34, g.y - 16, 68, 32, 8);
      ctx.fill();
      ctx.stroke();

      ctx.font = 'bold 10.5px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = g.isOpen ? '#6ef3ba' : '#ffe08a';
      ctx.fillText(
        g.isOpen ? 'GATE OPEN' : `GATE ${g.currentPressure}/${g.requiredPressure}`,
        g.x,
        g.y
      );
      ctx.restore();
    }
  }

  renderDampeners(ctx, game) {
    if (!game.dampenerSystem || !game.dampenerSystem.hasDampeners()) return;
    const ds = game.dampenerSystem;

    for (const d of ds.dampeners) {
      ctx.save();
      const isActive = d.state === 'active';
      const isWarn = d.state === 'warning';

      if (isActive || isWarn) {
        const pulse = 1 + Math.sin(d.pulsePhase) * 0.06;
        const grad = ctx.createRadialGradient(d.x, d.y, 16, d.x, d.y, d.radius * pulse);
        if (isActive) {
          grad.addColorStop(0, 'rgba(255, 79, 110, 0.34)');
          grad.addColorStop(0.7, 'rgba(170, 34, 98, 0.16)');
          grad.addColorStop(1, 'rgba(255, 79, 110, 0)');
        } else {
          grad.addColorStop(0, 'rgba(255, 190, 61, 0.24)');
          grad.addColorStop(1, 'rgba(255, 190, 61, 0)');
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.radius * pulse, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = isActive ? 'rgba(255, 79, 110, 0.85)' : 'rgba(255, 190, 61, 0.72)';
        ctx.lineWidth = isActive ? 3 : 2;
        ctx.setLineDash([9, 6]);
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.radius * pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.fillStyle = isActive ? '#6d132c' : isWarn ? '#66430a' : '#1b234a';
      ctx.strokeStyle = isActive ? '#ff4f6e' : isWarn ? '#ffbe3d' : '#9582ff';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(d.x, d.y, 21, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Radial beat countdown arc around emitter
      const ratio = ds.getDampenerCountdownRatio(d);
      ctx.strokeStyle = isActive ? '#ff8ca0' : isWarn ? '#ffbe3d' : '#42e8ff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(d.x, d.y, 25.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      ctx.stroke();

      ctx.font = 'bold 10px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff';
      ctx.fillText(isActive ? 'DAMP!' : isWarn ? 'SOON' : d.id, d.x, d.y);

      ctx.font = '700 10px "Segoe UI", sans-serif';
      ctx.fillStyle = isActive ? '#ff9ab0' : '#c6bbf7';
      ctx.fillText(`${d.name} · Beat ${d.activeBeats[0] + 1}`, d.x, d.y + 30);
      ctx.restore();
    }
  }

  renderNodesAndPumps(ctx, game) {
    const showCharge = game.levelData.showTuningInDock;

    for (const node of game.nodes) {
      const isDragged =
        game.dragState && game.dragState.isDragging && game.dragState.nodeId === node.id;

      ctx.save();
      const vibX = node.vibratingTimer > 0 ? Math.sin(game.animTime * 55) * 2.4 : 0;
      const cx = (isDragged ? game.dragState.x : node.x) + vibX;
      const cy = isDragged ? game.dragState.y : node.y;

      if (isDragged) ctx.globalAlpha = 0.88;

      if (node.selected || node.hovered) {
        ctx.strokeStyle = node.selected ? '#ffe08a' : 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = node.selected ? 3.5 : 2;
        ctx.beginPath();
        ctx.arc(cx, cy, 42, 0, Math.PI * 2);
        ctx.stroke();
      }

      const isSolar = node.charge === '+';
      ctx.fillStyle = isSolar ? 'rgba(255, 190, 61, 0.2)' : 'rgba(149, 130, 255, 0.2)';
      ctx.strokeStyle =
        node.flashTimer > 0
          ? node.flashColor
          : showCharge
          ? isSolar
            ? '#ffbe3d'
            : '#9582ff'
          : '#d89f48';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 33, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const pitchWidths = { C: 50, E: 42, G: 34, B: 26 };
      const barW = pitchWidths[node.pitch] || 40;
      ctx.fillStyle = '#754318';
      ctx.strokeStyle = '#f3ce83';
      ctx.lineWidth = 1.6;
      this.roundRect(ctx, cx - barW / 2, cy + 19, barW, 11, 4);
      ctx.fill();
      ctx.stroke();

      this.drawArchimedesScrew(ctx, cx, cy, node.pump, game.levelData.theme, node.dampened);

      // Target orientation guide chevron for selected misaligned pump
      if (node.selected && node.pump.targetConduit && node.pump.alignmentIssues.includes('angle')) {
        const reqRad = (node.pump.targetConduit.requiredAngle * Math.PI) / 180;
        const gx = cx + Math.cos(reqRad) * 52;
        const gy = cy + Math.sin(reqRad) * 52;
        ctx.save();
        ctx.translate(gx, gy);
        ctx.rotate(reqRad);
        ctx.fillStyle = 'rgba(255, 224, 138, 0.9)';
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.lineTo(-5, -6);
        ctx.lineTo(-5, 6);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      ctx.fillStyle = 'rgba(8, 16, 36, 0.94)';
      ctx.strokeStyle = showCharge ? (isSolar ? '#ffbe3d' : '#9582ff') : '#f3ce83';
      ctx.lineWidth = 1.6;
      this.roundRect(ctx, cx - 23, cy - 12, 46, 23, 7);
      ctx.fill();
      ctx.stroke();

      ctx.font = 'bold 11.5px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(showCharge ? `${node.pitch} ${node.charge}` : `♪ ${node.pitch}`, cx, cy);

      ctx.font = 'bold 11.5px "Segoe UI", sans-serif';
      ctx.fillStyle = node.selected ? '#ffe08a' : '#eaf0ff';
      ctx.fillText(node.name, cx, cy - 46);

      if (node.pump.isActive && node.pump.alignmentIssues.length > 0) {
        const targetAng = node.pump.targetConduit?.requiredAngle;
        const msg = node.pump.alignmentIssues.includes('dampened')
          ? 'DAMPENED!'
          : node.pump.alignmentIssues.includes('angle') && targetAng != null
          ? `Rotate to ${targetAng}°`
          : node.pump.alignmentIssues.includes('valve')
          ? 'Open Valve [V]'
          : node.pump.alignmentIssues.includes('gate')
          ? 'Gate Sealed'
          : node.pump.alignmentIssues.includes('pitch')
          ? 'Wrong Pitch'
          : node.pump.alignmentIssues.includes('charge')
          ? 'Wrong Charge'
          : 'No Channel';
        ctx.font = 'bold 10.5px "Segoe UI", sans-serif';
        ctx.fillStyle = '#ffbe3d';
        ctx.fillText(msg, cx, cy + 42);
      }

      ctx.restore();
    }
  }

  renderDragOverlay(ctx, game) {
    if (!game.dragState || !game.dragState.isDragging) return;
    const ds = game.dragState;
    const draggedNode = game.nodes.find((n) => n.id === ds.nodeId);

    // Draw elastic tether from node's current station to dragged position
    if (draggedNode) {
      ctx.save();
      ctx.strokeStyle = ds.hoverCheck
        ? ds.hoverCheck.valid
          ? 'rgba(56, 229, 157, 0.78)'
          : 'rgba(255, 79, 110, 0.85)'
        : 'rgba(243, 206, 131, 0.5)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(draggedNode.x, draggedNode.y);
      ctx.lineTo(ds.x, ds.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Highlight conflicting node on canvas before dropping
    if (ds.hoverCheck && ds.hoverCheck.conflictingNode) {
      const cn = ds.hoverCheck.conflictingNode;
      ctx.save();
      ctx.strokeStyle = '#ff4f6e';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(cn.x, cn.y, 48 + Math.sin(game.animTime * 10) * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (ds.hoverCheck && !ds.hoverCheck.valid) {
      ctx.save();
      ctx.fillStyle = 'rgba(130, 18, 40, 0.94)';
      ctx.strokeStyle = '#ff8ca0';
      ctx.lineWidth = 1.5;
      const text = ds.hoverCheck.reason;
      const w = Math.min(480, Math.max(220, text.length * 6.5));
      const tx = Math.max(w / 2 + 12, Math.min(LOGICAL_WIDTH - w / 2 - 12, ds.x));
      const ty = Math.max(42, ds.y - 68);
      this.roundRect(ctx, tx - w / 2, ty - 16, w, 32, 8);
      ctx.fill();
      ctx.stroke();

      ctx.font = 'bold 11.5px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff';
      ctx.fillText(text, tx, ty);
      ctx.restore();
    }
  }

  drawArchimedesScrew(ctx, cx, cy, pump, theme, isDampened) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(pump.visualAngle);

    if (pump.alignedConduit) {
      ctx.strokeStyle = pump.isActive ? 'rgba(66, 232, 255, 0.72)' : 'rgba(243, 206, 131, 0.4)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(42, 0);
      ctx.lineTo(94, 0);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.fillStyle = pump.isActive ? 'rgba(18, 72, 102, 0.88)' : 'rgba(14, 24, 52, 0.88)';
    ctx.strokeStyle = isDampened ? '#ff4f6e' : pump.isActive ? '#42e8ff' : theme.bronze;
    ctx.lineWidth = 2.2;
    this.roundRect(ctx, -35, -11, 70, 22, 6);
    ctx.fill();
    ctx.stroke();

    ctx.save();
    this.roundRect(ctx, -33, -9, 66, 18, 5);
    ctx.clip();
    ctx.strokeStyle = pump.isActive ? '#ffe08a' : '#c99242';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = -35; x <= 35; x += 2) {
      const y = Math.sin(x * 0.3 - pump.helixPhase) * 7.5;
      if (x === -35) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = pump.isActive ? '#42e8ff' : theme.bronzeLight;
    ctx.beginPath();
    ctx.moveTo(45, 0);
    ctx.lineTo(33, -9.5);
    ctx.lineTo(33, 9.5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = theme.bronzeDark;
    ctx.beginPath();
    ctx.moveTo(-35, -7.5);
    ctx.lineTo(-43, -12);
    ctx.lineTo(-43, 12);
    ctx.lineTo(-35, 7.5);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  renderWaterParcels(ctx, game) {
    if (!game.waterNetwork) return;
    for (const p of game.waterNetwork.activeParcels) {
      ctx.save();
      const glow = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, 22);
      glow.addColorStop(0, 'rgba(150, 248, 255, 0.98)');
      glow.addColorStop(0.5, 'rgba(66, 232, 255, 0.6)');
      glow.addColorStop(1, 'rgba(66, 232, 255, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 22, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#53ecff';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(p.x - 3, p.y - 3, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
}
