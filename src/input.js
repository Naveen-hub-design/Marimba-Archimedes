import { LOGICAL_WIDTH, LOGICAL_HEIGHT } from './hud.js';
import { GAME_STATES } from './game.js';

const PREVENT_SCROLL_KEYS = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Space',
  ' ',
]);

export class InputHandler {
  constructor(canvas, game, ui) {
    this.canvas = canvas;
    this.game = game;
    this.ui = ui;
    this.activePointerId = null;

    this.onKeyDown = this.onKeyDown.bind(this);
    this.onPointerDown = this.onPointerDown.bind(this);
    this.onPointerMove = this.onPointerMove.bind(this);
    this.onPointerUp = this.onPointerUp.bind(this);
    this.onPointerCancel = this.onPointerCancel.bind(this);
    this.onPointerLeave = this.onPointerLeave.bind(this);
    this.onWindowBlur = this.onWindowBlur.bind(this);
  }

  attach() {
    window.addEventListener('keydown', this.onKeyDown);
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerCancel);
    this.canvas.addEventListener('pointerleave', this.onPointerLeave);
    window.addEventListener('blur', this.onWindowBlur);
  }

  detach() {
    window.removeEventListener('keydown', this.onKeyDown);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerCancel);
    this.canvas.removeEventListener('pointerleave', this.onPointerLeave);
    window.removeEventListener('blur', this.onWindowBlur);
  }

  toLogicalCoords(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: -1, y: -1 };
    return {
      x: ((clientX - rect.left) / rect.width) * LOGICAL_WIDTH,
      y: ((clientY - rect.top) / rect.height) * LOGICAL_HEIGHT,
    };
  }

  findNodeAt(x, y) {
    for (let i = this.game.nodes.length - 1; i >= 0; i--) {
      const n = this.game.nodes[i];
      if (Math.hypot(x - n.x, y - n.y) <= 44) {
        return n;
      }
    }
    return null;
  }

  findSlotAt(x, y) {
    if (!this.game.levelData) return null;
    for (const s of this.game.levelData.slots) {
      if (Math.hypot(x - s.x, y - s.y) <= 42) {
        return s;
      }
    }
    return null;
  }

  findValveAt(x, y) {
    if (!this.game.waterNetwork) return null;
    for (const v of this.game.waterNetwork.valves) {
      if (Math.hypot(x - v.x, y - v.y) <= 28) {
        return v;
      }
    }
    return null;
  }

  findTurntableAt(x, y) {
    for (const tt of this.game.turntables) {
      if (Math.hypot(x - tt.x, y - tt.y) <= tt.radius + 8) {
        return tt;
      }
    }
    return null;
  }

  onPointerDown(e) {
    if (e.isPrimary === false) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (this.game.audio) this.game.audio.ensureContext();
    if (this.game.state !== GAME_STATES.PLAYING) return;

    if (e.cancelable) e.preventDefault();

    const { x, y } = this.toLogicalCoords(e.clientX, e.clientY);

    // 1. Clickable Valve
    const hitValve = this.findValveAt(x, y);
    if (hitValve) {
      this.game.toggleValve(hitValve.id);
      this.ui.syncHUD(this.game);
      return;
    }

    // 2. Hit Node (select & begin pointer drag)
    const hitNode = this.findNodeAt(x, y);
    if (hitNode) {
      this.activePointerId = e.pointerId;
      try {
        this.canvas.setPointerCapture?.(e.pointerId);
      } catch {
        // Ignore capture errors in synthetic/test environments
      }
      this.game.beginNodeDrag(hitNode.id, x, y);
      this.ui.syncHUD(this.game);
      return;
    }

    // 3. Hit Connected Slot (tap/click-to-move fallback)
    const hitSlot = this.findSlotAt(x, y);
    if (hitSlot && this.game.getSelectedNode()) {
      this.game.moveSelectedToSlot(hitSlot.id);
      this.ui.syncHUD(this.game);
      return;
    }

    // 4. Hit Turntable ring
    const hitTt = this.findTurntableAt(x, y);
    if (hitTt) {
      this.game.rotateTurntable(hitTt.id);
      this.ui.syncHUD(this.game);
    }
  }

  onPointerMove(e) {
    if (this.game.state !== GAME_STATES.PLAYING) return;
    if (this.activePointerId !== null && e.pointerId !== this.activePointerId) return;

    const { x, y } = this.toLogicalCoords(e.clientX, e.clientY);
    const hoveredSlot = this.findSlotAt(x, y);
    this.game.hoveredSlotId = hoveredSlot ? hoveredSlot.id : null;

    if (this.game.dragState) {
      if (e.cancelable) e.preventDefault();
      this.game.updateNodeDrag(x, y, hoveredSlot);
      this.canvas.classList.toggle('dragging', this.game.dragState.isDragging);
      return;
    }

    if (e.pointerType === 'mouse' || !e.pointerType) {
      const hoveredNode = this.findNodeAt(x, y);
      for (const n of this.game.nodes) {
        n.hovered = hoveredNode ? n.id === hoveredNode.id : false;
      }
      this.game.hoveredNodeId = hoveredNode ? hoveredNode.id : null;

      const hoveredValve = this.findValveAt(x, y);
      this.game.hoveredValveId = hoveredValve ? hoveredValve.id : null;

      const hoveredTt = !hoveredNode && !hoveredSlot ? this.findTurntableAt(x, y) : null;
      this.game.hoveredTurntableId = hoveredTt ? hoveredTt.id : null;

      const isInteractiveDevice = Boolean(hoveredValve || hoveredTt || (hoveredSlot && this.game.getSelectedNode()));
      this.canvas.style.cursor = hoveredNode ? 'grab' : isInteractiveDevice ? 'pointer' : 'default';
    }
  }

  onPointerLeave() {
    if (this.game.dragState) return;
    for (const n of this.game.nodes) n.hovered = false;
    this.game.hoveredNodeId = null;
    this.game.hoveredSlotId = null;
    this.game.hoveredValveId = null;
    this.game.hoveredTurntableId = null;
    this.canvas.style.cursor = 'default';
  }

  releaseActivePointer(pointerId) {
    try {
      if (this.canvas.hasPointerCapture?.(pointerId)) {
        this.canvas.releasePointerCapture(pointerId);
      }
    } catch {
      // Ignore release errors
    }
    this.activePointerId = null;
  }

  onPointerUp(e) {
    if (this.activePointerId !== null && e.pointerId !== this.activePointerId) return;
    this.releaseActivePointer(e.pointerId);

    if (!this.game.dragState) return;
    const { x, y } = this.toLogicalCoords(e.clientX, e.clientY);
    const dropSlot = this.findSlotAt(x, y);
    this.game.endNodeDrag(dropSlot);
    this.canvas.classList.remove('dragging');
    this.ui.syncHUD(this.game);
  }

  onPointerCancel(e) {
    if (this.activePointerId !== null && e.pointerId !== this.activePointerId) return;
    this.releaseActivePointer(e.pointerId);

    if (!this.game.dragState) return;
    this.game.endNodeDrag(null);
    this.canvas.classList.remove('dragging');
    this.ui.syncHUD(this.game);
  }

  onWindowBlur() {
    if (this.activePointerId !== null) {
      this.releaseActivePointer(this.activePointerId);
    }
    if (this.game.dragState) {
      this.game.endNodeDrag(null);
      this.canvas.classList.remove('dragging');
    }
    this.onPointerLeave();
  }

  onKeyDown(e) {
    if (PREVENT_SCROLL_KEYS.has(e.key) || PREVENT_SCROLL_KEYS.has(e.code)) {
      e.preventDefault();
    }
    if (this.game.audio) this.game.audio.ensureContext();

    const key = e.key.toLowerCase();

    if (e.key === 'Escape') {
      if (this.game.state === GAME_STATES.LEVEL_SELECT) {
        this.game.openMainMenu();
      } else {
        this.game.togglePause();
      }
      return;
    }

    if (key === 'm') {
      if (this.game.audio) {
        this.game.audio.toggleMute();
        this.ui.syncAudioControls(this.game);
      }
      return;
    }

    if (this.game.state === GAME_STATES.MAIN_MENU) {
      if (e.key === 'Enter' || e.code === 'Space') {
        this.game.openLevelSelect();
      }
      return;
    }

    if ((this.game.state === GAME_STATES.GAME_OVER || this.game.state === GAME_STATES.PAUSED) && key === 'r') {
      this.game.restartLevel();
      return;
    }

    if (this.game.state !== GAME_STATES.PLAYING) return;

    if (key === 'r') {
      this.game.restartLevel();
    } else if (e.key === 'Tab') {
      e.preventDefault();
      this.game.cycleSelection(e.shiftKey ? -1 : 1);
    } else if (['1', '2', '3', '4', '5'].includes(key)) {
      const idx = Number(key) - 1;
      if (this.game.nodes[idx]) {
        this.game.selectNode(this.game.nodes[idx].id);
      }
    } else if (key === 'q') {
      this.game.rotateSelected(-1);
    } else if (key === 'e') {
      this.game.rotateSelected(1);
    } else if (e.code === 'Space' || e.key === ' ') {
      if (e.shiftKey) {
        this.game.stopAllPumps();
      } else {
        this.game.toggleSelectedPump();
      }
    } else if (key === 'z') {
      this.game.cycleSelectedPitch(-1);
    } else if (key === 'x') {
      this.game.cycleSelectedPitch(1);
    } else if (key === 'c') {
      this.game.flipSelectedCharge();
    } else if (key === 'v') {
      this.game.toggleValve();
    } else if (key === 't') {
      this.game.rotateTurntable();
    } else if (e.key === 'ArrowLeft' || key === 'a') {
      this.game.navigateDirection(-1, 0);
    } else if (e.key === 'ArrowRight' || key === 'd') {
      this.game.navigateDirection(1, 0);
    } else if (e.key === 'ArrowUp' || key === 'w') {
      this.game.navigateDirection(0, -1);
    } else if (e.key === 'ArrowDown' || key === 's') {
      this.game.navigateDirection(0, 1);
    } else if (e.key === 'Enter') {
      this.game.confirmCursorSelection();
    }

    this.ui.syncHUD(this.game);
  }
}
