import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/levels.js';
import { Game, GAME_STATES, STORAGE_KEY } from '../src/game.js';
import { AudioEngine } from '../src/audio.js';
import { InputHandler } from '../src/input.js';
import { CanvasRenderer, LOGICAL_WIDTH, LOGICAL_HEIGHT } from '../src/hud.js';

function createMemoryStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    clear: () => store.clear(),
  };
}

function stepGame(game, seconds, dt = 0.05) {
  const steps = Math.ceil(seconds / dt);
  for (let i = 0; i < steps; i++) {
    game.update(dt);
  }
}

function runTimedUntil(game, predicate, maxSeconds = 65) {
  const dt = 0.05;
  const steps = Math.ceil(maxSeconds / dt);
  for (let i = 0; i < steps; i++) {
    if (predicate()) return true;
    for (const n of game.nodes) {
      if (n.pump.targetConduit && n.pump.angle === n.pump.targetConduit.requiredAngle) {
        const pitchOk = !n.pump.targetConduit.requiredPitch || n.pitch === n.pump.targetConduit.requiredPitch;
        const chargeOk = !n.pump.targetConduit.requiredCharge || n.charge === n.pump.targetConduit.requiredCharge;
        if (pitchOk && chargeOk) {
          const dampSoon =
            game.dampenerSystem.isSlotDampened(n.slotId) ||
            game.dampenerSystem.isSlotWarning(n.slotId);
          n.pump.setActive(!dampSoon && game.pumpEnergy > 15);
        }
      }
    }
    game.update(dt);
  }
  return predicate();
}

test('1. Five-level metadata & safe localStorage migration', () => {
  assert.equal(LEVELS.length, 5);
  assert.deepEqual(
    LEVELS.map((l) => l.name),
    [
      'The First Resonance',
      'The Discordant Amphitheater',
      'The Sunken Foundry',
      'The Stormbound Orchestra',
      'The Grand Celestial Marimba',
    ]
  );

  // Legacy v2 save migration
  const storage = createMemoryStorage({
    marimba_archimedes_save_v2: JSON.stringify({
      unlockedLevel: 2,
      completedLevels: { 1: true },
      bestStability: { 1: 95 },
    }),
  });
  const game = new Game({ storage });
  assert.equal(game.isLevelUnlocked(1), true);
  assert.equal(game.isLevelUnlocked(2), true);
  assert.equal(game.isLevelUnlocked(3), false);
  assert.ok(storage.getItem(STORAGE_KEY), 'Migrated v3 save should be written');
});

test('2. Sequential unlocking only on winning (never on Pause, Restart, Game Over, Menu)', () => {
  const storage = createMemoryStorage();
  const game = new Game({ storage });

  assert.equal(game.isLevelUnlocked(1), true);
  assert.equal(game.isLevelUnlocked(2), false);
  assert.equal(game.startLevel(2), false);

  game.startLevel(1);
  game.togglePause();
  game.restartLevel();
  game.applyStabilityDelta(-100, 'Test collapse');
  assert.equal(game.state, GAME_STATES.GAME_OVER);
  game.openMainMenu();
  assert.equal(game.isLevelUnlocked(2), false);
});

test('3. Level 1 playthrough -> 3 parcels delivered -> Level 2 unlocked', () => {
  const storage = createMemoryStorage();
  const game = new Game({ storage });
  game.startLevel(1);

  assert.equal(game.getTutorialHint().step, 'STEP 1 / 6');
  game.selectNode('n1');
  assert.equal(game.getTutorialHint().step, 'STEP 2 / 6');
  game.rotateSelected(3); // 180 -> 315 NE
  assert.equal(game.getTutorialHint().step, 'STEP 3 / 6');
  game.toggleSelectedPump();

  stepGame(game, 1.8);
  assert.ok(game.waterNetwork.basins.S2 >= 1);
  assert.equal(game.getTutorialHint().step, 'STEP 5 / 6');

  // Drag Helix II from S3 -> S2
  const slotS2 = game.levelData.slots.find((s) => s.id === 'S2');
  game.beginNodeDrag('n2', 785, 265);
  game.updateNodeDrag(560, 265, slotS2);
  assert.equal(game.dragState.hoverCheck.valid, true);
  assert.equal(game.endNodeDrag(slotS2), true);

  game.getSelectedNode().pump.setAngle(315);
  game.toggleSelectedPump();

  stepGame(game, 10);
  assert.equal(game.state, GAME_STATES.LEVEL_COMPLETED);
  assert.equal(game.waterNetwork.deliveredParcels, 3);
  assert.equal(game.isLevelUnlocked(2), true);
  assert.equal(game.isLevelUnlocked(3), false);
});

test('4. Level 2 playthrough -> Dampeners, Polarity Rules, 4 parcels -> Level 3 unlocked', () => {
  const storage = createMemoryStorage();
  const game = new Game({ storage });
  game.progression.unlockedLevel = 2;
  game.startLevel(2);

  // Polarity check: Nyx (-) cannot flip to (+) while Orpheus (+) shares Mid Rail R3
  game.selectNode('n2');
  assert.equal(game.flipSelectedCharge().valid, false);

  // Setup Helios at A1 and Nyx at B1
  game.selectNode('n1');
  game.setSelectedPitch('E');
  game.getSelectedNode().pump.setAngle(315);

  game.selectNode('n2');
  assert.equal(game.moveSelectedToSlot('B1').valid, true);
  game.setSelectedPitch('G');
  game.getSelectedNode().pump.setAngle(0);

  assert.equal(runTimedUntil(game, () => game.waterNetwork.basins.B2 === 4), true);
  for (const n of game.nodes) n.pump.setActive(false);

  // Move Orpheus B3 -> B2 on open beat -> lift B2 -> C1
  while (game.dampenerSystem.isSlotDampened('B2') || game.dampenerSystem.isSlotDampened('B3')) {
    game.update(0.05);
  }
  game.selectNode('n3');
  assert.equal(game.moveSelectedToSlot('B2').valid, true);
  game.setSelectedPitch('B');
  game.getSelectedNode().pump.setAngle(270);

  assert.equal(runTimedUntil(game, () => game.waterNetwork.basins.C1 === 4), true);
  for (const n of game.nodes) n.pump.setActive(false);

  while (game.dampenerSystem.isSlotDampened('B2') || game.dampenerSystem.isSlotDampened('C1')) {
    game.update(0.05);
  }
  game.selectNode('n3');
  assert.equal(game.moveSelectedToSlot('C1').valid, true);
  assert.equal(game.flipSelectedCharge().valid, true);
  game.setSelectedPitch('G');
  game.getSelectedNode().pump.setAngle(315);

  assert.equal(runTimedUntil(game, () => game.state === GAME_STATES.LEVEL_COMPLETED), true);
  assert.equal(game.waterNetwork.deliveredParcels, 4);
  assert.equal(game.isLevelUnlocked(3), true);
});

test('5. Level 3 (The Sunken Foundry): Moving Platform, Valve, Pressure Gate -> Level 4 unlocked', () => {
  const storage = createMemoryStorage();
  const game = new Game({ storage });
  game.progression.unlockedLevel = 3;
  game.startLevel(3);

  // Open Valve V1
  assert.equal(game.waterNetwork.valves[0].isOpen, false);
  assert.equal(game.toggleValve('V1'), true);

  // Move Echo (+) onto Moving Platform M1 when docked at A (B1), ride to Dock B (B2), disembark to B2
  const plat = game.platforms[0];
  assert.equal(plat.getDockedBridge().side, 'A');
  game.selectNode('n3');
  assert.equal(game.moveSelectedToSlot('M1').valid, true);

  // Wait until platform docks at side B
  while (plat.getDockedBridge()?.side !== 'B') {
    game.update(0.05);
  }
  assert.equal(game.moveSelectedToSlot('B2').valid, true);
  game.setSelectedPitch('B');
  game.getSelectedNode().pump.setAngle(270);

  // Move Brine (-) A2 -> B1 and tune Vulcan (+) at A1
  while (game.dampenerSystem.isSlotDampened('A2') || game.dampenerSystem.isSlotDampened('B1')) {
    game.update(0.05);
  }
  game.selectNode('n2');
  assert.equal(game.moveSelectedToSlot('B1').valid, true);
  game.setSelectedPitch('G');
  game.getSelectedNode().pump.setAngle(0);

  game.selectNode('n1');
  game.setSelectedPitch('E');
  game.getSelectedNode().pump.setAngle(315);

  // Pressure Gate G1 starts closed and opens automatically once C1 hits 2+ parcels
  assert.equal(game.waterNetwork.pressureGates[0].isOpen, false);
  assert.equal(runTimedUntil(game, () => game.waterNetwork.basins.C1 === 5), true);
  assert.equal(game.waterNetwork.pressureGates[0].isOpen, true);
  for (const n of game.nodes) n.pump.setActive(false);

  // Echo climbs B2 -> C1, flips to (-), tunes G, rotates 315 -> Cistern
  game.selectNode('n3');
  assert.equal(game.moveSelectedToSlot('C1').valid, true);
  assert.equal(game.flipSelectedCharge().valid, true);
  game.setSelectedPitch('G');
  game.getSelectedNode().pump.setAngle(315);

  assert.equal(runTimedUntil(game, () => game.state === GAME_STATES.LEVEL_COMPLETED), true);
  assert.equal(game.waterNetwork.deliveredParcels, 5);
  assert.equal(game.isLevelUnlocked(4), true);
});

test('6. Level 4 (The Stormbound Orchestra): Rotating Turntable, Dual Springs, Gate -> Level 5 unlocked', () => {
  const storage = createMemoryStorage();
  const game = new Game({ storage });
  game.progression.unlockedLevel = 4;
  game.startLevel(4);

  // Setup West Intake (Tempest + at A1), East Intake (Aether - at A3), West Wing (Chord - at B1)
  game.selectNode('n1');
  game.setSelectedPitch('E');
  game.getSelectedNode().pump.setAngle(315);

  game.selectNode('n2');
  game.setSelectedPitch('E');
  game.getSelectedNode().pump.setAngle(225);

  game.selectNode('n3');
  game.setSelectedPitch('G');
  game.getSelectedNode().pump.setAngle(0);

  // Wait until West 3 parcels reach B2 and East 3 parcels reach B3
  assert.equal(
    runTimedUntil(game, () => game.waterNetwork.basins.B2 >= 3 && game.waterNetwork.basins.B3 >= 3),
    true
  );
  for (const n of game.nodes) n.pump.setActive(false);

  // Move Bolt (+) from C2 -> C1, rotate Turntable T1 to N-S Lift, move Bolt to B2 -> pump B2->C1
  while (game.dampenerSystem.isSlotDampened('C1') || game.dampenerSystem.isSlotDampened('B2')) {
    game.update(0.05);
  }
  game.selectNode('n4');
  assert.equal(game.moveSelectedToSlot('C1').valid, true);
  assert.equal(game.rotateTurntable('T1').valid, true);
  assert.equal(game.moveSelectedToSlot('B2').valid, true);

  // Rotate Turntable back to E-W Bridge, move Bolt (+) to B3 to clear East parcels (B3 -> B2)
  assert.equal(game.rotateTurntable('T1').valid, true);
  while (game.dampenerSystem.isSlotDampened('B2') || game.dampenerSystem.isSlotDampened('B3')) {
    game.update(0.05);
  }
  assert.equal(game.moveSelectedToSlot('B3').valid, true);
  game.setSelectedPitch('G');
  game.getSelectedNode().pump.setAngle(180);

  assert.equal(runTimedUntil(game, () => game.waterNetwork.basins.B2 === 6), true);
  for (const n of game.nodes) n.pump.setActive(false);

  // Move Bolt (+) B3 -> B2, pump B2 -> C1 (6 parcels)
  while (game.dampenerSystem.isSlotDampened('B2') || game.dampenerSystem.isSlotDampened('B3')) {
    game.update(0.05);
  }
  game.selectNode('n4');
  assert.equal(game.moveSelectedToSlot('B2').valid, true);
  game.setSelectedPitch('B');
  game.getSelectedNode().pump.setAngle(270);

  assert.equal(runTimedUntil(game, () => game.waterNetwork.basins.C1 === 6), true);
  assert.equal(game.waterNetwork.pressureGates[0].isOpen, true);
  for (const n of game.nodes) n.pump.setActive(false);

  // Rotate Turntable to N-S Lift, move Bolt B2 -> C1, flip (-), tune G, rotate 315 -> Cistern
  assert.equal(game.rotateTurntable('T1').valid, true);
  while (game.dampenerSystem.isSlotDampened('B2') || game.dampenerSystem.isSlotDampened('C1')) {
    game.update(0.05);
  }
  assert.equal(game.moveSelectedToSlot('C1').valid, true);
  assert.equal(game.flipSelectedCharge().valid, true);
  game.setSelectedPitch('G');
  game.getSelectedNode().pump.setAngle(315);

  assert.equal(runTimedUntil(game, () => game.state === GAME_STATES.LEVEL_COMPLETED), true);
  assert.equal(game.waterNetwork.deliveredParcels, 6);
  assert.equal(game.isLevelUnlocked(5), true);
});

test('7. Level 5 (The Grand Celestial Marimba): Full 5-node finale -> CAMPAIGN_COMPLETED', () => {
  const storage = createMemoryStorage();
  const game = new Game({ storage });
  game.progression.unlockedLevel = 5;
  game.startLevel(5);

  // Open Choir Valve V1
  assert.equal(game.toggleValve('V1'), true);

  // Configure West & East Choirs simultaneously
  game.selectNode('n1'); // Lyra + at A1
  game.setSelectedPitch('E');
  game.getSelectedNode().pump.setAngle(315);

  game.selectNode('n3'); // Vega - at A4
  game.setSelectedPitch('E');
  game.getSelectedNode().pump.setAngle(225);

  game.selectNode('n2'); // Caelum - at B1
  game.setSelectedPitch('G');
  game.getSelectedNode().pump.setAngle(0);

  game.selectNode('n4'); // Orion + at B3
  game.setSelectedPitch('G');
  game.getSelectedNode().pump.setAngle(180);

  // Wait for all 8 parcels to converge at Nexus B2
  assert.equal(runTimedUntil(game, () => game.waterNetwork.basins.B2 === 8, 70), true);
  for (const n of game.nodes) n.pump.setActive(false);

  // Move Astra (-) C2 -> C1; move Orion (+) B3 -> B2; switch Turntable T1 to Apex Spire (B2-C1)
  while (game.dampenerSystem.isSlotDampened('C1') || game.dampenerSystem.isSlotDampened('B2') || game.dampenerSystem.isSlotDampened('B3')) {
    game.update(0.05);
  }
  game.selectNode('n5'); // Astra -
  assert.equal(game.moveSelectedToSlot('C1').valid, true);
  game.setSelectedPitch('C');
  game.getSelectedNode().pump.setAngle(270);

  game.selectNode('n4'); // Orion +
  assert.equal(game.moveSelectedToSlot('B2').valid, true);
  assert.equal(game.rotateTurntable('T1').valid, true); // Now B2-C1 (opposite charges + & -, valid!)
  game.setSelectedPitch('B');
  game.getSelectedNode().pump.setAngle(270);

  // Pump all 8 parcels through Nexus Spire -> Pressure Gate G1 opens -> Astra pours into Grand Cistern!
  assert.equal(runTimedUntil(game, () => game.state === GAME_STATES.CAMPAIGN_COMPLETED, 75), true);
  assert.equal(game.waterNetwork.deliveredParcels, 8);
  assert.equal(game.progression.completedLevels[5], true);
  assert.ok(game.progression.bestScore[5] > 0);
  assert.ok(game.progression.bestTime[5] > 0);
});

test('8. Pause, Resume, Restart, and Game Over recovery', () => {
  const game = new Game({ storage: createMemoryStorage() });
  game.progression.unlockedLevel = 3;
  assert.equal(game.startLevel(3), true);

  assert.equal(game.togglePause(), true);
  assert.equal(game.state, GAME_STATES.PAUSED);
  assert.equal(game.togglePause(), true);
  assert.equal(game.state, GAME_STATES.PLAYING);

  game.applyStabilityDelta(-100, 'Foundry breach');
  assert.equal(game.state, GAME_STATES.GAME_OVER);
  assert.equal(game.gameOverReason, 'Foundry breach');

  game.restartLevel();
  assert.equal(game.state, GAME_STATES.PLAYING);
  assert.equal(game.stability, 100);
  assert.equal(game.pumpEnergy, 100);
  assert.equal(game.waterNetwork.deliveredParcels, 0);
});

test('9. MovingPlatform transit disconnects bridges & carries node safely', () => {
  const game = new Game({ storage: createMemoryStorage() });
  game.progression.unlockedLevel = 3;
  game.startLevel(3);

  const plat = game.platforms[0];
  assert.equal(plat.getDockStateInfo().docked, true);
  assert.equal(plat.getDockedBridge().side, 'A');

  // Board Echo onto MovingPlatform M1 while docked at A
  game.selectNode('n3');
  assert.equal(game.moveSelectedToSlot('M1').valid, true);

  // Advance into mid-transit
  stepGame(game, plat.pauseDuration + 0.6);
  const info = plat.getDockStateInfo();
  assert.equal(info.docked, false);
  assert.equal(plat.getDockedBridge(), null);

  // Disembark attempt during transit must be rejected cleanly
  const disembark = game.moveSelectedToSlot('B2');
  assert.equal(disembark.valid, false);
  assert.equal(game.nodes.find((n) => n.id === 'n3').slotId, 'M1');
});

test('10. RailTurntable rejects rotation that causes a polarity clash', () => {
  const game = new Game({ storage: createMemoryStorage() });
  game.progression.unlockedLevel = 4;
  game.startLevel(4);

  // Move Tempest (+) A1 -> A2; Bolt (+) is at C2 -> move C1.
  // Now A2 (+) and C1 (+) would both lie on Turntable T1 N-S Lift (A2-B2-C1)!
  game.selectNode('n1');
  assert.equal(game.moveSelectedToSlot('A2').valid, true);
  game.selectNode('n4');
  assert.equal(game.moveSelectedToSlot('C1').valid, true);

  const rotResult = game.rotateTurntable('T1');
  assert.equal(rotResult.valid, false);
  assert.ok(rotResult.reason.includes('polarity conflict'));
  assert.equal(game.turntables[0].currentIndex, 0, 'Turntable index must stay unchanged on conflict');
});

test('11. WaterValve blocking, PressureGate latching, and emergency stopAllPumps', () => {
  const game = new Game({ storage: createMemoryStorage() });
  game.progression.unlockedLevel = 3;
  game.startLevel(3);

  // Closed Valve V1 blocks Stage 2 alignment
  game.selectNode('n3');
  assert.equal(game.moveSelectedToSlot('M1').valid, true);
  while (game.platforms[0].getDockedBridge()?.side !== 'B') game.update(0.05);
  assert.equal(game.moveSelectedToSlot('B2').valid, true);

  game.selectNode('n2');
  assert.equal(game.moveSelectedToSlot('B1').valid, true);
  game.setSelectedPitch('G');
  game.getSelectedNode().pump.setAngle(0);
  const evalClosed = game.waterNetwork.evaluateNodeAlignment(game.getSelectedNode(), false);
  assert.equal(evalClosed.aligned, false);
  assert.ok(evalClosed.issues.includes('valve'));

  // Opening Valve V1 aligns Stage 2
  game.toggleValve('V1');
  const evalOpen = game.waterNetwork.evaluateNodeAlignment(game.getSelectedNode(), false);
  assert.equal(evalOpen.aligned, true);

  // Test PressureGate G1 latching once C1 hits 2 parcels
  const gate = game.waterNetwork.pressureGates[0];
  game.waterNetwork.basins.C1 = 1;
  gate.update(0.05, game.waterNetwork.basins);
  assert.equal(gate.isOpen, false);
  game.waterNetwork.basins.C1 = 2;
  assert.equal(gate.update(0.05, game.waterNetwork.basins), true);
  assert.equal(gate.isOpen, true);

  // Test emergency stopAllPumps
  game.selectNode('n1');
  game.toggleSelectedPump();
  game.selectNode('n2');
  game.toggleSelectedPump();
  assert.equal(game.stopAllPumps(), 2);
  assert.equal(game.nodes.every((n) => !n.pump.isActive), true);
});

test('12. Keyboard navigation reticle and DampenerSystem countdown ratio', () => {
  const game = new Game({ storage: createMemoryStorage() });
  game.progression.unlockedLevel = 2;
  game.startLevel(2);

  // Navigate diagonally Up-Right from A1 -> B1 using widened directional cone
  game.cursorSlotId = 'A1';
  const nextSlot = game.navigateDirection(0, -1);
  assert.ok(nextSlot, 'Up arrow should locate an upper station');
  assert.equal(game.keyboardNavActive, true);

  // Dampener countdown ratio stays in [0, 1]
  stepGame(game, 0.7);
  const d1 = game.dampenerSystem.dampeners[0];
  const ratio = game.dampenerSystem.getDampenerCountdownRatio(d1);
  assert.ok(ratio >= 0 && ratio <= 1);
});

test('13. Audio preference persistence and InputHandler pointer/touch/blur/resize', () => {
  const audioStore = createMemoryStorage();
  const a1 = new AudioEngine(audioStore);
  a1.setMuted(true);
  a1.setVolume(0.35);

  const a2 = new AudioEngine(audioStore);
  assert.equal(a2.muted, true);
  assert.equal(a2.volume, 0.35);

  // Mock window & resized canvas for InputHandler pointer & blur regression tests
  const winListeners = {};
  const prevWindow = globalThis.window;
  globalThis.window = {
    addEventListener: (ev, fn) => {
      (winListeners[ev] ||= []).push(fn);
    },
    removeEventListener: () => {},
  };

  try {
    const game = new Game({ storage: createMemoryStorage() });
    game.startLevel(1);

    const canvas = {
      addEventListener() {},
      removeEventListener() {},
      getBoundingClientRect: () => ({ left: 40, top: 20, width: 600, height: 300 }),
      setPointerCapture() {},
      hasPointerCapture: () => false,
      releasePointerCapture() {},
      classList: { toggle() {}, remove() {} },
      style: { cursor: 'default' },
    };
    const ui = { syncHUD() {}, syncAudioControls() {} };
    const input = new InputHandler(canvas, game, ui);
    input.attach();

    // Verify 0.5x resize coordinate scaling
    const scaled = input.toLogicalCoords(40 + 300, 20 + 150);
    assert.equal(scaled.x, 600);
    assert.equal(scaled.y, 300);

    // Touch drag Helix II (S3: 785,265 -> 40+392.5, 20+132.5) to S2 (560,265 -> 40+280, 20+132.5)
    input.onPointerDown({
      pointerType: 'touch',
      isPrimary: true,
      pointerId: 5,
      clientX: 432.5,
      clientY: 152.5,
      cancelable: true,
      preventDefault() {},
    });
    assert.equal(input.activePointerId, 5);

    // Window blur mid-drag cancels drag cleanly
    input.onPointerMove({
      pointerType: 'touch',
      pointerId: 5,
      clientX: 350,
      clientY: 152.5,
      cancelable: true,
      preventDefault() {},
    });
    assert.equal(game.dragState.isDragging, true);
    input.onWindowBlur();
    assert.equal(game.dragState, null);
    assert.equal(input.activePointerId, null);
  } finally {
    globalThis.window = prevWindow;
  }
});

test('14. CanvasRenderer high-DPI scaling preserves logical dimensions', () => {
  const prevWindow = globalThis.window;
  globalThis.window = { devicePixelRatio: 2 };
  try {
    let lastTransform = null;
    const mockCtx = {
      setTransform: (...args) => {
        lastTransform = args;
      },
    };
    const mockCanvas = {
      width: LOGICAL_WIDTH,
      height: LOGICAL_HEIGHT,
      getContext: () => mockCtx,
    };
    const renderer = new CanvasRenderer(mockCanvas);
    assert.equal(renderer.dpr, 2);
    assert.equal(mockCanvas.width, LOGICAL_WIDTH * 2);
    assert.equal(mockCanvas.height, LOGICAL_HEIGHT * 2);
    assert.deepEqual(lastTransform, [2, 0, 0, 2, 0, 0]);
  } finally {
    globalThis.window = prevWindow;
  }
});
