import { LEVELS, getLevelById, cloneLevelData } from './levels.js';
import { ArchimedesNode } from './nodes.js';
import { ArchimedesPump } from './pumps.js';
import {
  MovingPlatform,
  RailTurntable,
  canMoveNodeToSlot,
  canFlipNodeCharge,
  getConnectedSlotIds,
  getNodeAtSlot,
} from './collision.js';
import { WaterNetwork } from './water.js';
import { DampenerSystem } from './dampeners.js';
import { ParticleSystem } from './particles.js';

export const GAME_STATES = {
  MAIN_MENU: 'MAIN_MENU',
  LEVEL_SELECT: 'LEVEL_SELECT',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  LEVEL_COMPLETED: 'LEVEL_COMPLETED',
  GAME_OVER: 'GAME_OVER',
  CAMPAIGN_COMPLETED: 'CAMPAIGN_COMPLETED',
};

export const STORAGE_KEY = 'marimba_archimedes_save_v3';
const LEGACY_KEYS = ['marimba_archimedes_save_v2', 'marimba_archimedes_save_v1'];

export class Game {
  constructor({ audio = null, storage = null } = {}) {
    this.audio = audio;
    this.storage = storage || (typeof localStorage !== 'undefined' ? localStorage : null);

    this.state = GAME_STATES.MAIN_MENU;
    this.currentLevelId = 1;
    this.levelData = null;
    this.nodes = [];
    this.platforms = [];
    this.turntables = [];
    this.selectedNodeId = null;
    this.hoveredNodeId = null;
    this.hoveredSlotId = null;
    this.hoveredValveId = null;
    this.hoveredTurntableId = null;
    this.cursorSlotId = null;
    this.keyboardNavActive = false;

    this.dragState = null;

    this.waterNetwork = null;
    this.dampenerSystem = null;
    this.particles = new ParticleSystem();

    this.stability = 100;
    this.pumpEnergy = 100;
    this.elapsedTime = 0;
    this.lastRunScore = 0;
    this.animTime = 0;
    this.completionDelay = 0;
    this.pendingWinState = null;

    this.alertMessage = '';
    this.alertTimer = 0;
    this.conflictFlashRailId = null;
    this.conflictFlashTimer = 0;
    this.gameOverReason = '';

    this.progression = this.loadProgression();
    this.onStateChange = null;
  }

  getDynamicState() {
    return {
      platforms: this.platforms,
      turntables: this.turntables,
    };
  }

  loadProgression() {
    const fallback = {
      unlockedLevel: 1,
      completedLevels: {},
      bestStability: {},
      bestScore: {},
      bestTime: {},
    };
    if (!this.storage) return fallback;

    const parseSave = (raw) => {
      try {
        return raw ? JSON.parse(raw) : null;
      } catch {
        return null;
      }
    };

    const current = parseSave(this.storage.getItem(STORAGE_KEY));
    if (current) {
      return {
        unlockedLevel: Math.max(1, Math.min(LEVELS.length, Number(current.unlockedLevel) || 1)),
        completedLevels: current.completedLevels || {},
        bestStability: current.bestStability || {},
        bestScore: current.bestScore || {},
        bestTime: current.bestTime || {},
      };
    }

    // Safe migration from v2 / v1 saves
    for (const legacyKey of LEGACY_KEYS) {
      const legacy = parseSave(this.storage.getItem(legacyKey));
      if (legacy) {
        const migrated = {
          unlockedLevel: Math.max(1, Math.min(LEVELS.length, Number(legacy.unlockedLevel) || 1)),
          completedLevels: legacy.completedLevels || {},
          bestStability: legacy.bestStability || {},
          bestScore: legacy.bestScore || {},
          bestTime: legacy.bestTime || {},
        };
        try {
          this.storage.setItem(STORAGE_KEY, JSON.stringify(migrated));
        } catch {
          // Ignore storage errors
        }
        return migrated;
      }
    }

    return fallback;
  }

  saveProgression() {
    if (!this.storage) return;
    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify(this.progression));
    } catch {
      // Ignore storage errors
    }
  }

  isLevelUnlocked(levelId) {
    return levelId >= 1 && levelId <= this.progression.unlockedLevel;
  }

  setState(nextState) {
    this.state = nextState;
    if (this.audio) {
      if (nextState === GAME_STATES.PLAYING) {
        this.audio.startAmbience();
      } else {
        this.audio.stopAmbience();
      }
    }
    if (this.onStateChange) this.onStateChange(nextState);
  }

  openMainMenu() {
    this.setState(GAME_STATES.MAIN_MENU);
  }

  openLevelSelect() {
    this.setState(GAME_STATES.LEVEL_SELECT);
  }

  startLevel(levelId) {
    if (!this.isLevelUnlocked(levelId)) {
      this.showAlert(`Level ${levelId} is locked! Complete Level ${levelId - 1} first.`);
      return false;
    }
    const rawDef = getLevelById(levelId);
    if (!rawDef) return false;

    const def = cloneLevelData(rawDef);
    this.currentLevelId = def.id;
    this.levelData = def;

    const slotMap = new Map(def.slots.map((s) => [s.id, s]));
    this.nodes = def.nodes.map((nd) => {
      const slot = slotMap.get(nd.slotId);
      const pump = new ArchimedesPump({ angle: nd.angle, isActive: false });
      return new ArchimedesNode({
        id: nd.id,
        name: nd.name,
        slotId: nd.slotId,
        x: slot.x,
        y: slot.y,
        pitch: nd.pitch,
        charge: nd.charge,
        pump,
      });
    });

    this.platforms = (def.movingPlatforms || []).map((p) => new MovingPlatform(p));
    this.turntables = (def.turntables || []).map((t) => new RailTurntable(t));
    this.waterNetwork = new WaterNetwork(def);
    this.dampenerSystem = new DampenerSystem(def.dampeners, def.beatDuration);
    this.particles.clear();

    this.stability = 100;
    this.pumpEnergy = 100;
    this.elapsedTime = 0;
    this.lastRunScore = 0;
    this.completionDelay = 0;
    this.pendingWinState = null;
    this.dragState = null;
    this.alertMessage = '';
    this.alertTimer = 0;
    this.conflictFlashRailId = null;
    this.conflictFlashTimer = 0;
    this.gameOverReason = '';

    if (def.hasTutorial) {
      this.selectNode(null, true);
      this.cursorSlotId = def.slots[0]?.id || null;
    } else {
      const first = this.nodes[0];
      this.selectNode(first ? first.id : null, true);
      this.cursorSlotId = first ? first.slotId : def.slots[0]?.id || null;
    }

    this.setState(GAME_STATES.PLAYING);
    return true;
  }

  restartLevel() {
    if (!this.levelData) return false;
    return this.startLevel(this.currentLevelId);
  }

  togglePause() {
    if (this.state === GAME_STATES.PLAYING) {
      this.dragState = null;
      this.setState(GAME_STATES.PAUSED);
      return true;
    }
    if (this.state === GAME_STATES.PAUSED) {
      this.setState(GAME_STATES.PLAYING);
      return true;
    }
    return false;
  }

  getSelectedNode() {
    return this.nodes.find((n) => n.id === this.selectedNodeId) || null;
  }

  selectNode(nodeId, silent = false) {
    let found = null;
    for (const n of this.nodes) {
      n.selected = n.id === nodeId;
      if (n.selected) found = n;
    }
    this.selectedNodeId = found ? found.id : null;
    if (found) {
      this.cursorSlotId = found.slotId;
      if (!silent && this.audio) {
        this.audio.playSelect(found.pitch);
      }
    }
    return found;
  }

  cycleSelection(delta = 1) {
    if (this.nodes.length === 0) return null;
    const idx = this.nodes.findIndex((n) => n.id === this.selectedNodeId);
    const nextIdx = idx === -1 ? 0 : (idx + delta + this.nodes.length) % this.nodes.length;
    return this.selectNode(this.nodes[nextIdx].id);
  }

  rotateSelected(steps = 1) {
    if (this.state !== GAME_STATES.PLAYING) return false;
    const node = this.getSelectedNode();
    if (!node) return false;

    if (this.dampenerSystem && this.dampenerSystem.isSlotDampened(node.slotId)) {
      this.showAlert(`${node.name} is dampened! Wait for an open beat to rotate.`);
      node.triggerFlash('#ff4f6e', 0.35);
      if (this.audio) this.audio.playInvalidWarning();
      return false;
    }

    node.pump.rotate(steps);
    if (this.audio) this.audio.playRotate();
    this.waterNetwork.evaluateNodeAlignment(node, false);
    return true;
  }

  setSelectedPitch(pitch) {
    if (this.state !== GAME_STATES.PLAYING) return false;
    const node = this.getSelectedNode();
    if (!node) return false;
    const changed = node.setPitch(pitch);
    if (changed) {
      if (this.audio) this.audio.playMarimbaNote(node.pitch);
      this.particles.emitGlyph(node.x, node.y - 32, `♪ ${node.pitch}`, '#ffe08a');
      this.waterNetwork.evaluateNodeAlignment(node, node.dampened);
    }
    return changed;
  }

  cycleSelectedPitch(delta = 1) {
    if (this.state !== GAME_STATES.PLAYING) return false;
    const node = this.getSelectedNode();
    if (!node) return false;
    const changed = node.cyclePitch(delta);
    if (changed) {
      if (this.audio) this.audio.playMarimbaNote(node.pitch);
      this.particles.emitGlyph(node.x, node.y - 32, `♪ ${node.pitch}`, '#ffe08a');
      this.waterNetwork.evaluateNodeAlignment(node, node.dampened);
    }
    return changed;
  }

  flipSelectedCharge() {
    if (this.state !== GAME_STATES.PLAYING) return { valid: false };
    const node = this.getSelectedNode();
    if (!node) return { valid: false, reason: 'No node selected.' };

    const check = canFlipNodeCharge(this.nodes, this.levelData, node, this.getDynamicState());
    if (!check.valid) {
      this.handlePolarityConflict(check, node);
      return check;
    }

    const nextCharge = node.charge === '+' ? '-' : '+';
    node.setCharge(nextCharge);
    const color = nextCharge === '+' ? '#ffbe3d' : '#9582ff';
    this.particles.emitBurst(node.x, node.y, { count: 10, color, speed: 75, life: 0.45 });
    this.particles.emitGlyph(node.x, node.y - 34, nextCharge === '+' ? 'SOLAR (+)' : 'LUNAR (−)', color);
    if (this.audio) this.audio.playMarimbaNote(node.pitch, 0.25, 0.35);
    this.waterNetwork.evaluateNodeAlignment(node, node.dampened);
    return { valid: true, charge: nextCharge };
  }

  toggleSelectedPump() {
    if (this.state !== GAME_STATES.PLAYING) return false;
    const node = this.getSelectedNode();
    if (!node) return false;

    const nextState = node.pump.toggleActive();
    if (nextState && this.pumpEnergy <= 2) {
      node.pump.setActive(false);
      this.showAlert('Pump Energy low! Pause other pumps briefly to recharge.');
      if (this.audio) this.audio.playInvalidWarning();
      return false;
    }

    if (this.audio) {
      this.audio.playPumpToggle(nextState);
      if (nextState) this.audio.playWaterFlow();
    }

    const isDampened = this.dampenerSystem ? this.dampenerSystem.isSlotDampened(node.slotId) : false;
    const evalRes = this.waterNetwork.evaluateNodeAlignment(node, isDampened);

    if (nextState && isDampened) {
      this.showAlert(`Warning: ${node.name} is inside an active dampener! Pause [Space] before backlash!`);
    } else if (nextState && !evalRes.aligned && evalRes.conduit) {
      this.showAlert(this.waterNetwork.formatAlignmentWarning(node, evalRes), 2.5);
    }
    return nextState;
  }

  stopAllPumps() {
    if (this.state !== GAME_STATES.PLAYING) return 0;
    let stopped = 0;
    for (const node of this.nodes) {
      if (node.pump.isActive) {
        node.pump.setActive(false);
        stopped += 1;
      }
      this.waterNetwork.evaluateNodeAlignment(node, node.dampened);
    }
    if (stopped > 0) {
      if (this.audio) this.audio.playPumpToggle(false);
      this.showAlert(`Paused ${stopped} active pump${stopped > 1 ? 's' : ''}.`, 1.8);
    }
    return stopped;
  }

  toggleValve(valveId = null) {
    if (this.state !== GAME_STATES.PLAYING || !this.waterNetwork) return false;
    const valves = this.waterNetwork.valves;
    if (valves.length === 0) return false;
    const valve = valveId ? valves.find((v) => v.id === valveId) : valves[0];
    if (!valve) return false;

    const open = valve.toggle();
    if (this.audio) this.audio.playValveTurn(open);
    this.particles.emitGlyph(valve.x, valve.y - 26, open ? 'VALVE OPEN' : 'VALVE CLOSED', open ? '#38e59d' : '#ffbe3d');
    for (const n of this.nodes) {
      this.waterNetwork.evaluateNodeAlignment(n, n.dampened);
    }
    return open;
  }

  rotateTurntable(turntableId = null) {
    if (this.state !== GAME_STATES.PLAYING || this.turntables.length === 0) return { valid: false };
    const tt = turntableId ? this.turntables.find((t) => t.id === turntableId) : this.turntables[0];
    if (!tt) return { valid: false };

    const res = tt.rotate(this.nodes, this.levelData, this.getDynamicState());
    if (!res.valid) {
      this.showAlert(res.reason, 3.6);
      if (this.audio) this.audio.playInvalidWarning();
      this.particles.emitSparks(tt.x, tt.y, '#ff4f6e');
      return res;
    }

    if (this.audio) this.audio.playTurntableShift();
    this.particles.emitGlyph(tt.x, tt.y - 46, res.orientation.label, '#42e8ff');
    return res;
  }

  moveSelectedToSlot(targetSlotId) {
    if (this.state !== GAME_STATES.PLAYING) return { valid: false };
    const node = this.getSelectedNode();
    if (!node) return { valid: false, reason: 'No node selected.' };

    const check = canMoveNodeToSlot(
      this.nodes,
      this.levelData,
      node,
      targetSlotId,
      this.dampenerSystem,
      this.getDynamicState()
    );
    if (!check.valid) {
      if (check.railId) {
        this.handlePolarityConflict(check, node);
      } else {
        this.showAlert(check.reason);
        node.triggerFlash('#ff4f6e', 0.35);
        if (this.audio) this.audio.playInvalidWarning();
      }
      return check;
    }

    const targetSlot = this.levelData.slots.find((s) => s.id === targetSlotId);
    if (!targetSlot) return { valid: false };

    if (node.pump.isActive) {
      node.pump.setActive(false);
    }

    node.moveToSlot(targetSlot);
    this.cursorSlotId = targetSlot.id;
    if (this.audio) this.audio.playRotate();
    this.particles.emitBurst(targetSlot.x, targetSlot.y, {
      count: 10,
      color: '#f3ce83',
      speed: 65,
      life: 0.45,
    });
    this.waterNetwork.evaluateNodeAlignment(node, false);
    return { valid: true };
  }

  beginNodeDrag(nodeId, x, y) {
    if (this.state !== GAME_STATES.PLAYING) return;
    this.keyboardNavActive = false;
    const node = this.selectNode(nodeId);
    if (!node) return;
    this.dragState = {
      nodeId: node.id,
      startX: x,
      startY: y,
      x,
      y,
      isDragging: false,
      hoverSlotId: null,
      hoverCheck: null,
    };
  }

  updateNodeDrag(x, y, hoverSlot) {
    if (!this.dragState) return;
    const dist = Math.hypot(x - this.dragState.startX, y - this.dragState.startY);
    if (dist > 8) {
      this.dragState.isDragging = true;
    }
    this.dragState.x = x;
    this.dragState.y = y;

    const node = this.nodes.find((n) => n.id === this.dragState.nodeId);
    if (!node) return;

    if (hoverSlot && hoverSlot.id !== node.slotId) {
      this.dragState.hoverSlotId = hoverSlot.id;
      this.dragState.hoverCheck = canMoveNodeToSlot(
        this.nodes,
        this.levelData,
        node,
        hoverSlot.id,
        this.dampenerSystem,
        this.getDynamicState()
      );
    } else {
      this.dragState.hoverSlotId = null;
      this.dragState.hoverCheck = null;
    }
  }

  endNodeDrag(dropSlot) {
    if (!this.dragState) return false;
    const wasDragging = this.dragState.isDragging;
    const node = this.nodes.find((n) => n.id === this.dragState.nodeId);
    this.dragState = null;

    if (!wasDragging || !node) return false;
    if (dropSlot && dropSlot.id !== node.slotId) {
      this.moveSelectedToSlot(dropSlot.id);
      return true;
    }
    return false;
  }

  handlePolarityConflict(check, node) {
    this.conflictFlashRailId = check.railId || null;
    this.conflictFlashTimer = 1.0;
    if (node) {
      node.triggerFlash('#ff4f6e', 0.6);
      this.particles.emitSparks(node.x, node.y, '#ff4f6e');
    }
    if (check.conflictingNode) {
      check.conflictingNode.triggerFlash('#ff4f6e', 0.6);
      this.particles.emitSparks(check.conflictingNode.x, check.conflictingNode.y, '#ff4f6e');
    }
    if (this.audio) this.audio.playInvalidWarning();
    this.showAlert(`${check.reason} Flip charge [C] or move the other node first.`, 3.8);

    this.applyStabilityDelta(-10, 'Polarity Overload: Repeated identical-charge rail clashes shattered the network.');
  }

  navigateDirection(dx, dy) {
    if (this.state !== GAME_STATES.PLAYING || !this.levelData) return null;
    const currentSlot =
      this.levelData.slots.find((s) => s.id === this.cursorSlotId) ||
      this.levelData.slots.find((s) => s.id === this.getSelectedNode()?.slotId) ||
      this.levelData.slots[0];
    if (!currentSlot) return null;

    let bestSlot = null;
    let bestScore = Infinity;

    for (const candidate of this.levelData.slots) {
      if (candidate.id === currentSlot.id) continue;
      const vx = candidate.x - currentSlot.x;
      const vy = candidate.y - currentSlot.y;
      const dist = Math.hypot(vx, vy);
      if (dist === 0) continue;
      const dot = (vx / dist) * dx + (vy / dist) * dy;
      if (dot > 0.15) {
        const score = dist / (dot * dot);
        if (score < bestScore) {
          bestScore = score;
          bestSlot = candidate;
        }
      }
    }

    if (bestSlot) {
      this.cursorSlotId = bestSlot.id;
      this.keyboardNavActive = true;
      return bestSlot.id;
    }
    return null;
  }

  confirmCursorSelection() {
    if (this.state !== GAME_STATES.PLAYING || !this.cursorSlotId) return false;
    const nodeAtCursor = getNodeAtSlot(this.nodes, this.cursorSlotId);
    if (nodeAtCursor) {
      this.selectNode(nodeAtCursor.id);
      return true;
    }
    const selected = this.getSelectedNode();
    if (selected) {
      const connected = getConnectedSlotIds(this.levelData, selected.slotId, this.getDynamicState());
      if (connected.includes(this.cursorSlotId)) {
        const res = this.moveSelectedToSlot(this.cursorSlotId);
        return res.valid;
      }
    }
    return false;
  }

  showAlert(message, duration = 3.2) {
    this.alertMessage = message;
    this.alertTimer = duration;
  }

  applyStabilityDelta(delta, failureReason) {
    this.stability = Math.max(0, Math.min(100, this.stability + delta));
    if (this.stability <= 0 && this.state === GAME_STATES.PLAYING) {
      this.triggerGameOver(failureReason || 'Network Stability collapsed to 0%.');
    }
  }

  triggerGameOver(reason) {
    this.gameOverReason = reason;
    if (this.audio) this.audio.playGameOver();
    this.setState(GAME_STATES.GAME_OVER);
  }

  computeLevelScore() {
    const base = this.currentLevelId * 1000;
    const stabBonus = Math.round(this.stability * 10);
    const timeBonus = Math.max(0, Math.round((120 - this.elapsedTime) * 6));
    return base + stabBonus + timeBonus;
  }

  completeCurrentLevel() {
    const lvlId = this.currentLevelId;
    const score = this.computeLevelScore();
    this.lastRunScore = score;

    this.progression.completedLevels[lvlId] = true;
    this.progression.bestStability[lvlId] = Math.max(
      this.progression.bestStability[lvlId] || 0,
      Math.round(this.stability)
    );
    this.progression.bestScore[lvlId] = Math.max(
      this.progression.bestScore[lvlId] || 0,
      score
    );
    const prevTime = this.progression.bestTime[lvlId];
    this.progression.bestTime[lvlId] =
      prevTime == null ? Number(this.elapsedTime.toFixed(1)) : Math.min(prevTime, Number(this.elapsedTime.toFixed(1)));

    if (lvlId < LEVELS.length && this.progression.unlockedLevel < lvlId + 1) {
      this.progression.unlockedLevel = lvlId + 1;
    }
    this.saveProgression();

    if (this.audio) {
      if (lvlId >= LEVELS.length) {
        this.audio.playGrandVictoryFanfare();
      } else {
        this.audio.playLevelComplete();
      }
    }

    if (lvlId >= LEVELS.length) {
      this.setState(GAME_STATES.CAMPAIGN_COMPLETED);
    } else {
      this.setState(GAME_STATES.LEVEL_COMPLETED);
    }
  }

  getTutorialHint() {
    if (!this.levelData || !this.levelData.hasTutorial || this.state !== GAME_STATES.PLAYING) {
      return null;
    }
    const n1 = this.nodes.find((n) => n.id === 'n1');
    const n2 = this.nodes.find((n) => n.id === 'n2');
    if (!n1 || !n2) return null;

    const delivered = this.waterNetwork.deliveredParcels;
    const inHub = this.waterNetwork.basins.S2 || 0;

    if (n1.pump.angle !== 315 && !n1.pump.isActive && delivered === 0 && inHub === 0) {
      if (this.selectedNodeId !== 'n1') {
        return {
          step: 'STEP 1 / 6',
          text: 'Click Cantor I (bottom-left) to select the first screw-pump.',
        };
      }
      return {
        step: 'STEP 2 / 6',
        text: 'Rotate Cantor I (press E or click ↻ E) to 315° NE so it aims up the Lower Channel.',
      };
    }

    if (!n1.pump.isActive && inHub === 0 && delivered === 0) {
      return {
        step: 'STEP 3 / 6',
        text: 'Press Space (or Activate) on Cantor I and watch water spiral upward into Transfer Hub S2!',
      };
    }

    if (inHub === 0 && delivered === 0) {
      return {
        step: 'STEP 4 / 6',
        text: 'Observe the water parcel climbing through the screw and channel into Transfer Hub S2...',
      };
    }

    if (n2.slotId !== 'S2' || n2.pump.angle !== 315 || !n2.pump.isActive) {
      return {
        step: 'STEP 5 / 6',
        text: 'Drag Helix II left along the Upper Rail onto S2, rotate to 315° NE, and Activate it!',
      };
    }

    return {
      step: 'STEP 6 / 6',
      text: `Delivering all 3 water parcels into the Upper Cistern (${delivered} / 3)!`,
    };
  }

  update(dt) {
    const safeDt = Math.min(dt, 0.05);
    this.animTime += safeDt;

    if (this.state !== GAME_STATES.PLAYING) {
      this.particles.update(safeDt, 1200, 600);
      return;
    }

    this.elapsedTime += safeDt;

    if (this.alertTimer > 0) {
      this.alertTimer = Math.max(0, this.alertTimer - safeDt);
      if (this.alertTimer === 0) this.alertMessage = '';
    }
    if (this.conflictFlashTimer > 0) {
      this.conflictFlashTimer = Math.max(0, this.conflictFlashTimer - safeDt);
      if (this.conflictFlashTimer === 0) this.conflictFlashRailId = null;
    }

    if (this.pendingWinState) {
      this.completionDelay -= safeDt;
      this.particles.update(safeDt, 1200, 600);
      if (this.levelData.isCelestialFinale && Math.random() < 0.45) {
        const c = this.levelData.cistern;
        this.particles.emitGlyph(
          c.x + (Math.random() - 0.5) * 260,
          c.y + 40,
          ['♪', '♫', '✦'][Math.floor(Math.random() * 3)],
          '#ffe9a6'
        );
      }
      for (const n of this.nodes) {
        n.update(safeDt);
        n.pump.update(safeDt, false);
      }
      if (this.completionDelay <= 0) {
        this.pendingWinState = false;
        this.completeCurrentLevel();
      }
      return;
    }

    // 1. Dynamic Mechanisms (Moving Platforms & Turntables)
    for (const plat of this.platforms) {
      plat.update(safeDt, this.levelData.slots, this.nodes);
    }
    for (const tt of this.turntables) {
      tt.update(safeDt);
    }

    // 2. Acoustic Dampeners
    const dampEvents = this.dampenerSystem.update(safeDt);
    for (const ev of dampEvents) {
      if (ev.type === 'dampener_warning' && this.audio) {
        this.audio.playDampenerWarning();
      } else if (ev.type === 'dampener_activated') {
        if (this.audio) this.audio.playDampenerActivate();
        this.particles.emitBurst(ev.dampener.x, ev.dampener.y, {
          count: 16,
          color: '#ff4f6e',
          speed: 120,
          life: 0.55,
        });
      }
    }

    // 3. Pump Energy management
    const activeCount = this.nodes.filter((n) => n.pump.isActive && !n.dampened).length;
    if (activeCount > 0) {
      this.pumpEnergy = Math.max(0, this.pumpEnergy - activeCount * 3.6 * safeDt);
      if (this.pumpEnergy <= 0) {
        for (const n of this.nodes) n.pump.setActive(false);
        this.showAlert('Pump Energy depleted! Pumps paused briefly to recharge.');
      }
    } else {
      this.pumpEnergy = Math.min(100, this.pumpEnergy + 20 * safeDt);
    }

    // 4. Nodes & Pumps
    for (const node of this.nodes) {
      const isDampened = this.dampenerSystem.isSlotDampened(node.slotId);
      node.update(safeDt);
      node.pump.update(safeDt, isDampened);
    }

    // 5. Water Network
    const waterEvents = this.waterNetwork.update(
      safeDt,
      this.nodes,
      this.dampenerSystem,
      this.pumpEnergy / 100
    );
    for (const ev of waterEvents) {
      if (ev.type === 'parcel_started') {
        this.particles.emitWaterSplash(ev.x, ev.y, '#42e8ff');
      } else if (ev.type === 'parcel_transferred') {
        if (this.audio) this.audio.playParcelTransfer();
        this.particles.emitWaterSplash(ev.x, ev.y, '#42e8ff');
        this.pumpEnergy = Math.min(100, this.pumpEnergy + (ev.energyDelta || 8));
      } else if (ev.type === 'gate_opened') {
        if (this.audio) this.audio.playPressureGateOpen();
        this.particles.emitBurst(ev.x, ev.y, { count: 20, color: '#38e59d', speed: 120, life: 0.7 });
        this.particles.emitGlyph(ev.x, ev.y - 22, 'GATE OPEN!', '#38e59d');
        this.showAlert(`${ev.gate.name} pressurized and opened!`, 2.6);
      } else if (ev.type === 'parcel_delivered') {
        if (this.audio) this.audio.playParcelDelivered();
        this.particles.emitWaterSplash(ev.x, ev.y, '#88f4ff');
        this.particles.emitGlyph(ev.x, ev.y - 24, '+1 CISTERN', '#38e59d');
        this.applyStabilityDelta(ev.stabilityDelta || 5, '');
        this.pumpEnergy = Math.min(100, this.pumpEnergy + (ev.energyDelta || 12));
      } else if (ev.type === 'dampener_backlash') {
        if (this.audio) this.audio.playInvalidWarning();
        this.particles.emitSparks(ev.x, ev.y, '#ff4f6e');
        this.showAlert(ev.message, 3.6);
        this.applyStabilityDelta(
          ev.stabilityDelta,
          'Acoustic Surge: Pumping during active off-beat dampeners destabilized the network!'
        );
      } else if (ev.type === 'misaligned_spill' || ev.type === 'parcel_spilled') {
        if (this.audio) this.audio.playInvalidWarning();
        this.particles.emitSparks(ev.x, ev.y, '#ffbe3d');
        this.showAlert(ev.message, 3.2);
        this.applyStabilityDelta(
          ev.stabilityDelta,
          'Conduit Overflow: Repeated spills from misaligned pumps destabilized the amphitheater!'
        );
      }
    }

    // 6. Particles
    this.particles.update(safeDt, 1200, 600);

    // 7. Win Condition & Victory Sequence
    if (
      this.state === GAME_STATES.PLAYING &&
      this.waterNetwork.deliveredParcels >= this.waterNetwork.targetParcels
    ) {
      // Stop all pumps gracefully on victory
      for (const n of this.nodes) {
        n.pump.setActive(false);
      }
      this.pendingWinState = true;
      this.completionDelay = this.levelData.isCelestialFinale ? 2.0 : 1.0;
      const c = this.levelData.cistern;
      this.particles.emitBurst(c.x, c.y, {
        count: this.levelData.isCelestialFinale ? 65 : 40,
        color: '#ffe08a',
        speed: 210,
        life: 1.3,
        size: 4.5,
      });
      this.particles.emitWaterSplash(c.x, c.y, '#42e8ff');
    }
  }
}
