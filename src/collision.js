/**
 * Dynamic Rail Graph, Moving Mechanical Platforms, Rotating Rail Turntables, and Charge Polarity Validation.
 * Rule: Two nodes with identical charges ('+' or '-') must NEVER occupy the same rail simultaneously.
 */

export class MovingPlatform {
  constructor(def) {
    this.id = def.id;
    this.name = def.name;
    this.slotId = def.slotId;
    this.dockA = def.dockA; // { x, y, connectSlotId }
    this.dockB = def.dockB; // { x, y, connectSlotId }
    this.travelDuration = def.travelDuration || 2.2;
    this.pauseDuration = def.pauseDuration || 2.2;
    this.elapsed = 0;
    this.t = 0; // 0 at dockA, 1 at dockB
    this.x = def.dockA.x;
    this.y = def.dockA.y;
  }

  update(dt, slots, nodes) {
    const p = this.pauseDuration;
    const m = this.travelDuration;
    const cycle = 2 * (p + m);
    this.elapsed = (this.elapsed + dt) % cycle;

    if (this.elapsed < p) {
      this.t = 0;
    } else if (this.elapsed < p + m) {
      const u = (this.elapsed - p) / m;
      this.t = u * u * (3 - 2 * u); // smoothstep
    } else if (this.elapsed < 2 * p + m) {
      this.t = 1;
    } else {
      const u = (this.elapsed - (2 * p + m)) / m;
      this.t = 1 - u * u * (3 - 2 * u);
    }

    this.x = this.dockA.x + (this.dockB.x - this.dockA.x) * this.t;
    this.y = this.dockA.y + (this.dockB.y - this.dockA.y) * this.t;

    const slot = slots.find((s) => s.id === this.slotId);
    if (slot) {
      slot.x = this.x;
      slot.y = this.y;
    }

    // Carry any node docked on this platform smoothly
    for (const node of nodes) {
      if (node.slotId === this.slotId) {
        node.x = this.x;
        node.y = this.y;
        node.targetX = this.x;
        node.targetY = this.y;
      }
    }
  }

  getDockedBridge() {
    if (this.t <= 0.05) return { side: 'A', connectSlotId: this.dockA.connectSlotId };
    if (this.t >= 0.95) return { side: 'B', connectSlotId: this.dockB.connectSlotId };
    return null;
  }

  getDockStateInfo() {
    const p = this.pauseDuration;
    const m = this.travelDuration;
    if (this.elapsed < p) {
      const remaining = p - this.elapsed;
      return { docked: true, side: 'A', ratio: remaining / p, remaining };
    }
    if (this.elapsed < p + m) {
      return { docked: false, direction: 'A→B', ratio: (this.elapsed - p) / m, remaining: 0 };
    }
    if (this.elapsed < 2 * p + m) {
      const remaining = 2 * p + m - this.elapsed;
      return { docked: true, side: 'B', ratio: remaining / p, remaining };
    }
    return { docked: false, direction: 'B→A', ratio: (this.elapsed - (2 * p + m)) / m, remaining: 0 };
  }
}

export class RailTurntable {
  constructor(def) {
    this.id = def.id;
    this.name = def.name;
    this.x = def.x;
    this.y = def.y;
    this.radius = def.radius || 46;
    this.orientations = def.orientations;
    this.currentIndex = def.initialIndex || 0;
    this.visualAngle = (this.currentIndex * Math.PI) / 2;
  }

  getCurrentOrientation() {
    return this.orientations[this.currentIndex];
  }

  canRotate(nodes, levelData, dynamicState) {
    const nextIdx = (this.currentIndex + 1) % this.orientations.length;
    const simulatedTurntables = dynamicState.turntables.map((t) =>
      t.id === this.id ? { ...t, currentIndex: nextIdx } : t
    );
    const simDynamic = { ...dynamicState, turntables: simulatedTurntables };
    const nextRails = getActiveRails(levelData, simDynamic);

    for (const rail of nextRails) {
      const occupants = nodes.filter((n) => rail.slots.includes(n.slotId));
      const seenCharges = new Set();
      for (const occ of occupants) {
        if (seenCharges.has(occ.charge)) {
          return {
            valid: false,
            railId: rail.id,
            reason: `Rotating ${this.name} would cause a (${occ.charge}) polarity conflict on ${rail.name}!`,
          };
        }
        seenCharges.add(occ.charge);
      }
    }
    return { valid: true, nextIndex: nextIdx };
  }

  rotate(nodes, levelData, dynamicState) {
    const check = this.canRotate(nodes, levelData, dynamicState);
    if (!check.valid) return check;
    this.currentIndex = check.nextIndex;
    return { valid: true, orientation: this.getCurrentOrientation() };
  }

  update(dt) {
    const target = (this.currentIndex * Math.PI) / 2;
    this.visualAngle += (target - this.visualAngle) * Math.min(1, dt * 12);
  }
}

export function getActiveRails(levelData, dynamicState = null) {
  const rails = [...levelData.rails];

  if (dynamicState && dynamicState.turntables) {
    for (const tt of dynamicState.turntables) {
      const orient = tt.orientations[tt.currentIndex];
      if (orient && orient.rails) {
        for (const r of orient.rails) {
          rails.push({
            id: `${tt.id}_${r.id}`,
            name: r.name || tt.name,
            slots: r.slots,
            isTurntable: true,
          });
        }
      }
    }
  }

  if (dynamicState && dynamicState.platforms) {
    for (const plat of dynamicState.platforms) {
      const dock = plat.getDockedBridge();
      if (dock) {
        rails.push({
          id: `${plat.id}_bridge`,
          name: `${plat.name} Bridge`,
          slots: [plat.slotId, dock.connectSlotId],
          isPlatformBridge: true,
        });
      }
    }
  }

  return rails;
}

export function getRailsForSlot(levelData, slotId, dynamicState = null) {
  return getActiveRails(levelData, dynamicState).filter((rail) => rail.slots.includes(slotId));
}

export function getConnectedSlotIds(levelData, slotId, dynamicState = null) {
  const connected = new Set();
  for (const rail of getActiveRails(levelData, dynamicState)) {
    const idx = rail.slots.indexOf(slotId);
    if (idx !== -1) {
      if (idx > 0) connected.add(rail.slots[idx - 1]);
      if (idx < rail.slots.length - 1) connected.add(rail.slots[idx + 1]);
    }
  }
  return Array.from(connected);
}

export function getNodeAtSlot(nodes, slotId, excludeNodeId = null) {
  return nodes.find((n) => n.slotId === slotId && n.id !== excludeNodeId) || null;
}

export function validateChargeOnRail(
  nodes,
  levelData,
  targetSlotId,
  proposedCharge,
  movingNodeId,
  dynamicState = null
) {
  const rails = getRailsForSlot(levelData, targetSlotId, dynamicState);
  for (const rail of rails) {
    for (const other of nodes) {
      if (other.id === movingNodeId) continue;
      if (rail.slots.includes(other.slotId) && other.charge === proposedCharge) {
        return {
          valid: false,
          railId: rail.id,
          railName: rail.name,
          conflictingNode: other,
          reason: `Polarity conflict on ${rail.name}: ${other.name} already holds (${proposedCharge}) charge!`,
        };
      }
    }
  }
  return { valid: true };
}

export function canMoveNodeToSlot(
  nodes,
  levelData,
  node,
  targetSlotId,
  dampenerSystem = null,
  dynamicState = null
) {
  if (!node) return { valid: false, reason: 'No node selected.' };
  if (node.slotId === targetSlotId) return { valid: false, reason: 'Node is already at this station.' };

  const connected = getConnectedSlotIds(levelData, node.slotId, dynamicState);
  if (!connected.includes(targetSlotId)) {
    return { valid: false, reason: 'Not connected by an active rail right now.' };
  }

  const occupant = getNodeAtSlot(nodes, targetSlotId, node.id);
  if (occupant) {
    return {
      valid: false,
      reason: `Station ${targetSlotId} is occupied by ${occupant.name}.`,
    };
  }

  if (dampenerSystem) {
    if (dampenerSystem.isSlotDampened(node.slotId) || dampenerSystem.isSlotDampened(targetSlotId)) {
      return {
        valid: false,
        dampened: true,
        reason: 'Acoustic dampener active! Wait for an open beat to move.',
      };
    }
  }

  return validateChargeOnRail(nodes, levelData, targetSlotId, node.charge, node.id, dynamicState);
}

export function canFlipNodeCharge(nodes, levelData, node, dynamicState = null) {
  if (!node) return { valid: false, reason: 'No node selected.' };
  const nextCharge = node.charge === '+' ? '-' : '+';
  return validateChargeOnRail(nodes, levelData, node.slotId, nextCharge, node.id, dynamicState);
}

export function getRailStatusSummary(nodes, levelData, slotId, dynamicState = null) {
  const rails = getRailsForSlot(levelData, slotId, dynamicState);
  return rails.map((rail) => {
    const occupants = nodes.filter((n) => rail.slots.includes(n.slotId));
    return {
      railId: rail.id,
      railName: rail.name,
      occupants: occupants.map((n) => ({ id: n.id, name: n.name, charge: n.charge })),
    };
  });
}
