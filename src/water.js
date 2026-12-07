import { normalizeDeg } from './pumps.js';

export class WaterValve {
  constructor(def) {
    this.id = def.id;
    this.name = def.name;
    this.x = def.x;
    this.y = def.y;
    this.conduitId = def.conduitId;
    this.isOpen = Boolean(def.isOpen);
    this.visualAngle = this.isOpen ? Math.PI / 2 : 0;
  }

  toggle() {
    this.isOpen = !this.isOpen;
    return this.isOpen;
  }

  update(dt) {
    const target = this.isOpen ? Math.PI / 2 : 0;
    this.visualAngle += (target - this.visualAngle) * Math.min(1, dt * 12);
  }
}

export class PressureGate {
  constructor(def) {
    this.id = def.id;
    this.name = def.name;
    this.x = def.x;
    this.y = def.y;
    this.conduitId = def.conduitId;
    this.watchSlotId = def.watchSlotId;
    this.requiredPressure = def.requiredPressure || 2;
    this.currentPressure = 0;
    this.isOpen = false;
    this.openProgress = 0;
  }

  update(dt, basins) {
    const basinCount = basins[this.watchSlotId] || 0;
    this.currentPressure = basinCount;
    if (!this.isOpen && basinCount >= this.requiredPressure) {
      this.isOpen = true;
      return true; // newly opened event
    }
    const target = this.isOpen ? 1 : 0;
    this.openProgress += (target - this.openProgress) * Math.min(1, dt * 8);
    return false;
  }
}

export class WaterParcel {
  constructor({ id, conduit, nodeId, x, y }) {
    this.id = id;
    this.conduit = conduit;
    this.nodeId = nodeId;
    this.progress = 0;
    this.x = x;
    this.y = y;
    this.speed = 0.72;
  }
}

export class WaterNetwork {
  constructor(levelData) {
    this.levelData = levelData;
    this.targetParcels = levelData.targetParcels;
    this.deliveredParcels = 0;
    this.spilledCount = 0;
    this.nextParcelId = 1;

    // Support multiple reservoir springs (e.g. Level 5 dual reservoirs) or single reservoir
    this.reservoirs = {};
    const feedSlots = levelData.slots.filter((s) => s.isReservoirFeed);
    if (feedSlots.length <= 1) {
      this.reservoirParcels = levelData.targetParcels;
      if (feedSlots[0]) {
        this.reservoirs[feedSlots[0].id] = levelData.targetParcels;
      }
    } else {
      // Split evenly or by slot.reservoirQuota
      let assigned = 0;
      feedSlots.forEach((s, idx) => {
        const quota =
          s.reservoirQuota ||
          (idx === feedSlots.length - 1
            ? levelData.targetParcels - assigned
            : Math.floor(levelData.targetParcels / feedSlots.length));
        this.reservoirs[s.id] = quota;
        assigned += quota;
      });
      this.reservoirParcels = assigned;
    }

    this.basins = {};
    for (const slot of levelData.slots) {
      this.basins[slot.id] = 0;
    }

    this.valves = (levelData.valves || []).map((v) => new WaterValve(v));
    this.pressureGates = (levelData.pressureGates || []).map((g) => new PressureGate(g));

    /** @type {WaterParcel[]} */
    this.activeParcels = [];
  }

  getTotalReservoirParcels() {
    return Object.values(this.reservoirs).reduce((a, b) => a + b, 0);
  }

  getRemainingCount() {
    return Math.max(0, this.targetParcels - this.deliveredParcels);
  }

  evaluateNodeAlignment(node, isDampened = false) {
    const outgoing = this.levelData.conduits.filter((c) => c.fromSlot === node.slotId);
    if (outgoing.length === 0) {
      node.pump.alignedConduit = null;
      node.pump.targetConduit = null;
      node.pump.alignmentIssues = ['no-conduit'];
      return { aligned: false, conduit: null, issues: ['no-conduit'] };
    }

    const angleMatched = outgoing.find(
      (c) => normalizeDeg(c.requiredAngle) === normalizeDeg(node.pump.angle)
    );
    const refConduit = angleMatched || outgoing[0];
    const issues = [];

    if (!angleMatched) issues.push('angle');
    if (refConduit.requiredPitch && node.pitch !== refConduit.requiredPitch) issues.push('pitch');
    if (refConduit.requiredCharge && node.charge !== refConduit.requiredCharge) issues.push('charge');

    // Check Valve lock
    const valve = this.valves.find((v) => v.conduitId === refConduit.id);
    if (valve && !valve.isOpen) {
      issues.push('valve');
    }

    // Check Pressure Gate lock
    const gate = this.pressureGates.find((g) => g.conduitId === refConduit.id);
    if (gate && !gate.isOpen) {
      issues.push('gate');
    }

    if (isDampened) issues.push('dampened');

    node.pump.targetConduit = refConduit;
    node.pump.alignedConduit = issues.length === 0 ? refConduit : null;
    node.pump.alignmentIssues = issues;

    return {
      aligned: issues.length === 0,
      conduit: refConduit,
      issues,
      valve,
      gate,
    };
  }

  getAvailableSourceForSlot(slotId) {
    const slot = this.levelData.slots.find((s) => s.id === slotId);
    if (!slot) return null;
    if (this.basins[slotId] > 0) return 'basin';
    if (slot.isReservoirFeed && (this.reservoirs[slotId] || 0) > 0) return 'reservoir';
    return null;
  }

  update(dt, nodes, dampenerSystem, energyRatio = 1) {
    const events = [];
    const slotMap = new Map(this.levelData.slots.map((s) => [s.id, s]));

    // Update valves & pressure gates
    for (const v of this.valves) {
      v.update(dt);
    }
    for (const g of this.pressureGates) {
      const opened = g.update(dt, this.basins);
      if (opened) {
        events.push({ type: 'gate_opened', gate: g, x: g.x, y: g.y });
      }
    }

    for (const node of nodes) {
      const isDampened = dampenerSystem ? dampenerSystem.isSlotDampened(node.slotId) : false;
      node.dampened = isDampened;

      const evalResult = this.evaluateNodeAlignment(node, isDampened);

      if (!node.pump.isActive) {
        node.pump.sputterTimer = 0;
        node.pump.dampenerExposure = 0;
        continue;
      }

      if (energyRatio <= 0) {
        continue;
      }

      if (isDampened) {
        node.pump.dampenerExposure += dt;
        if (node.pump.dampenerExposure >= 0.25) {
          node.pump.dampenerExposure = 0;
          node.pump.setActive(false);
          node.triggerFlash('#ff4f6e', 0.6);

          const interrupted = this.activeParcels.filter((p) => p.nodeId === node.id);
          for (const parcel of interrupted) {
            this.returnParcelToOrigin(parcel);
          }
          this.activeParcels = this.activeParcels.filter((p) => p.nodeId !== node.id);

          events.push({
            type: 'dampener_backlash',
            node,
            x: node.x,
            y: node.y,
            stabilityDelta: -20,
            message: `Acoustic Backlash on ${node.name}! Pause [Space] when dampener fires.`,
          });
        }
        continue;
      } else {
        node.pump.dampenerExposure = 0;
      }

      if (node.isMoving()) continue;

      const alreadyCarrying = this.activeParcels.some((p) => p.nodeId === node.id);
      if (alreadyCarrying) continue;

      const sourceType = this.getAvailableSourceForSlot(node.slotId);
      if (!sourceType) {
        node.pump.sputterTimer = 0;
        continue;
      }

      // If blocked only by a closed pressure gate or closed valve, hold safely without spilling stability;
      // only angle/pitch/charge misalignment causes a spill if left running recklessly.
      if (!evalResult.aligned) {
        const hardMisalign = evalResult.issues.some((i) => i === 'angle' || i === 'pitch' || i === 'charge');
        if (hardMisalign) {
          node.pump.sputterTimer += dt;
          if (node.pump.sputterTimer >= 1.6) {
            node.pump.sputterTimer = 0;
            node.triggerFlash('#ffbe3d', 0.45);
            this.spilledCount += 1;
            events.push({
              type: 'misaligned_spill',
              node,
              x: node.x,
              y: node.y,
              stabilityDelta: -15,
              issues: evalResult.issues,
              conduit: evalResult.conduit,
              message: this.formatAlignmentWarning(node, evalResult),
            });
          }
        }
        continue;
      }

      // Valid lift!
      node.pump.sputterTimer = 0;
      if (sourceType === 'basin') {
        this.basins[node.slotId] -= 1;
      } else if (sourceType === 'reservoir') {
        this.reservoirs[node.slotId] -= 1;
        this.reservoirParcels = this.getTotalReservoirParcels();
      }

      const rad = (evalResult.conduit.requiredAngle * Math.PI) / 180;
      const tailX = node.x - Math.cos(rad) * 34;
      const tailY = node.y - Math.sin(rad) * 34;

      const parcel = new WaterParcel({
        id: this.nextParcelId++,
        conduit: evalResult.conduit,
        nodeId: node.id,
        x: tailX,
        y: tailY,
      });
      this.activeParcels.push(parcel);

      events.push({
        type: 'parcel_started',
        node,
        parcel,
        x: tailX,
        y: tailY,
      });
    }

    const remainingParcels = [];
    for (const parcel of this.activeParcels) {
      const ownerNode = nodes.find((n) => n.id === parcel.nodeId);
      const conduit = parcel.conduit;

      if (parcel.progress < 0.45) {
        if (!ownerNode || ownerNode.slotId !== conduit.fromSlot) {
          this.returnParcelToOrigin(parcel);
          this.spilledCount += 1;
          events.push({
            type: 'parcel_spilled',
            x: parcel.x,
            y: parcel.y,
            stabilityDelta: -15,
            message: 'Parcel spilled when node moved mid-lift!',
          });
          continue;
        }
        if (ownerNode.pump.alignmentIssues.includes('angle')) {
          this.returnParcelToOrigin(parcel);
          this.spilledCount += 1;
          events.push({
            type: 'parcel_spilled',
            x: parcel.x,
            y: parcel.y,
            stabilityDelta: -15,
            message: 'Pump rotated mid-lift! Water parcel returned to source.',
          });
          continue;
        }
        if (!ownerNode.pump.isActive || energyRatio <= 0) {
          remainingParcels.push(parcel);
          continue;
        }
      }

      parcel.progress += parcel.speed * dt;

      const fromSlot = slotMap.get(conduit.fromSlot);
      const cisternTarget = {
        x: conduit.cisternMouthX || this.levelData.cistern.mouthX || this.levelData.cistern.x,
        y: conduit.cisternMouthY || this.levelData.cistern.mouthY || this.levelData.cistern.y,
      };
      const toPos = conduit.toSlot === 'CISTERN' ? cisternTarget : slotMap.get(conduit.toSlot);

      if (fromSlot && toPos) {
        const rad = (conduit.requiredAngle * Math.PI) / 180;
        const cosA = Math.cos(rad);
        const sinA = Math.sin(rad);
        const perpX = -sinA;
        const perpY = cosA;

        const tailX = fromSlot.x - cosA * 34;
        const tailY = fromSlot.y - sinA * 34;
        const spoutX = fromSlot.x + cosA * 36;
        const spoutY = fromSlot.y + sinA * 36;

        if (parcel.progress <= 0.45) {
          const screwT = parcel.progress / 0.45;
          const helixWave = Math.sin(screwT * Math.PI * 4) * 5.5;
          parcel.x = tailX + (spoutX - tailX) * screwT + perpX * helixWave;
          parcel.y = tailY + (spoutY - tailY) * screwT + perpY * helixWave;
        } else {
          const chanT = Math.min(1, (parcel.progress - 0.45) / 0.55);
          const arc = Math.sin(chanT * Math.PI) * -10;
          parcel.x = spoutX + (toPos.x - spoutX) * chanT;
          parcel.y = spoutY + (toPos.y - spoutY) * chanT + arc;
        }
      }

      if (parcel.progress >= 1) {
        if (conduit.toSlot === 'CISTERN') {
          this.deliveredParcels += 1;
          events.push({
            type: 'parcel_delivered',
            parcel,
            x: this.levelData.cistern.x,
            y: this.levelData.cistern.y,
            stabilityDelta: 5,
            energyDelta: 12,
          });
        } else {
          this.basins[conduit.toSlot] = (this.basins[conduit.toSlot] || 0) + 1;
          events.push({
            type: 'parcel_transferred',
            parcel,
            toSlot: conduit.toSlot,
            x: toPos ? toPos.x : parcel.x,
            y: toPos ? toPos.y : parcel.y,
            energyDelta: 8,
          });
        }
      } else {
        remainingParcels.push(parcel);
      }
    }

    this.activeParcels = remainingParcels;
    return events;
  }

  returnParcelToOrigin(parcel) {
    const slot = this.levelData.slots.find((s) => s.id === parcel.conduit.fromSlot);
    if (slot && slot.isReservoirFeed) {
      this.reservoirs[slot.id] = (this.reservoirs[slot.id] || 0) + 1;
      this.reservoirParcels = this.getTotalReservoirParcels();
    } else if (slot) {
      this.basins[slot.id] = (this.basins[slot.id] || 0) + 1;
    }
  }

  formatAlignmentWarning(node, evalResult) {
    const parts = [];
    if (evalResult.issues.includes('angle') && evalResult.conduit) {
      parts.push(`rotate to ${evalResult.conduit.requiredAngle}°`);
    }
    if (evalResult.issues.includes('pitch') && evalResult.conduit) {
      parts.push(`tune pitch to ${evalResult.conduit.requiredPitch}`);
    }
    if (evalResult.issues.includes('charge') && evalResult.conduit) {
      parts.push(`set charge (${evalResult.conduit.requiredCharge})`);
    }
    if (evalResult.issues.includes('valve') && evalResult.valve) {
      parts.push(`open ${evalResult.valve.name} [V]`);
    }
    if (evalResult.issues.includes('gate') && evalResult.gate) {
      parts.push(`build pressure ${evalResult.gate.currentPressure}/${evalResult.gate.requiredPressure} at ${evalResult.gate.watchSlotId}`);
    }
    if (parts.length === 0) {
      return `${node.name} has no outgoing channel from ${node.slotId}.`;
    }
    return `${node.name}: ${parts.join(', ')}.`;
  }
}
