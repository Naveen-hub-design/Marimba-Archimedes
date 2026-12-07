import { LEVELS } from './levels.js';
import { GAME_STATES } from './game.js';
import { degToCompass } from './pumps.js';
import { getRailStatusSummary } from './collision.js';

export class UIController {
  constructor(game, renderer) {
    this.game = game;
    this.renderer = renderer;
    this.el = this.collectElements();
    this.bindEvents();
    this.syncScreens(game.state);
    this.syncAudioControls(game);
  }

  collectElements() {
    const q = (id) => document.getElementById(id);
    return {
      topHud: q('top-hud'),
      bottomDock: q('bottom-dock'),
      hudLevelNum: q('hud-level-num'),
      hudLevelTitle: q('hud-level-title'),
      hudCisternFill: q('hud-cistern-fill'),
      hudParcelCount: q('hud-parcel-count'),
      hudEnergyFill: q('hud-energy-fill'),
      hudEnergyText: q('hud-energy-text'),
      hudStabilityFill: q('hud-stability-fill'),
      hudStabilityText: q('hud-stability-text'),
      hudTimer: q('hud-timer'),
      hudDampenerStrip: q('hud-dampener-strip'),
      hudDampenerState: q('hud-dampener-state'),
      beatDots: Array.from(document.querySelectorAll('.beat-dot')),

      btnMute: q('btn-mute'),
      sliderVolume: q('slider-volume'),
      btnStopAll: q('btn-stop-all'),
      btnRestart: q('btn-restart'),
      btnPause: q('btn-pause'),

      tutorialBanner: q('tutorial-banner'),
      tutorialStepTag: q('tutorial-step-tag'),
      tutorialText: q('tutorial-text'),
      alertBanner: q('alert-banner'),
      alertText: q('alert-text'),

      dockObjectiveText: q('dock-objective-text'),
      dockEmptyHint: q('dock-empty-hint'),
      dockContext: q('dock-context'),
      ctxNodeName: q('ctx-node-name'),
      ctxNodeRails: q('ctx-node-rails'),
      ctxStatusHint: q('ctx-status-hint'),
      ctxAngleText: q('ctx-angle-text'),
      btnRotCcw: q('btn-rot-ccw'),
      btnRotCw: q('btn-rot-cw'),
      btnTogglePump: q('btn-toggle-pump'),
      ctxTuningGroup: q('ctx-tuning-group'),
      ctxChargeGroup: q('ctx-charge-group'),
      ctxMechanismsGroup: q('ctx-mechanisms-group'),
      btnToggleValve: q('btn-toggle-valve'),
      btnRotateTurntable: q('btn-rotate-turntable'),
      ctxPitchReq: q('ctx-pitch-req'),
      ctxChargeReq: q('ctx-charge-req'),
      pitchChips: Array.from(document.querySelectorAll('.pitch-chip')),
      btnToggleCharge: q('btn-toggle-charge'),
      ctxChargeOrb: q('ctx-charge-orb'),
      ctxChargeText: q('ctx-charge-text'),

      screenOverlay: q('screen-overlay'),
      screenMainMenu: q('screen-main-menu'),
      screenLevelSelect: q('screen-level-select'),
      levelGrid: q('level-grid'),
      screenPaused: q('screen-paused'),
      screenLevelComplete: q('screen-level-complete'),
      screenGameOver: q('screen-game-over'),
      screenCampaignComplete: q('screen-campaign-complete'),

      btnMenuPlay: q('btn-menu-play'),
      btnMenuLevels: q('btn-menu-levels'),
      btnMenuMute: q('btn-menu-mute'),
      btnLevelsBack: q('btn-levels-back'),

      btnResume: q('btn-resume'),
      btnPauseRestart: q('btn-pause-restart'),
      btnPauseLevels: q('btn-pause-levels'),
      btnPauseMenu: q('btn-pause-menu'),

      completeHeading: q('complete-heading'),
      completeDesc: q('complete-desc'),
      completeStats: q('complete-stats'),
      btnNextLevel: q('btn-next-level'),
      btnCompleteReplay: q('btn-complete-replay'),
      btnCompleteLevels: q('btn-complete-levels'),

      gameoverReason: q('gameover-reason'),
      btnGameoverRestart: q('btn-gameover-restart'),
      btnGameoverLevels: q('btn-gameover-levels'),

      campaignStats: q('campaign-stats'),
      campaignLevelsSummary: q('campaign-levels-summary'),
      btnCampaignReplay: q('btn-campaign-replay'),
      btnCampaignLevels: q('btn-campaign-levels'),
      btnCampaignMenu: q('btn-campaign-menu'),
    };
  }

  bindEvents() {
    const g = this.game;
    const unlockAudio = () => g.audio && g.audio.ensureContext();

    this.el.btnMenuPlay.addEventListener('click', () => {
      unlockAudio();
      g.startLevel(g.progression.unlockedLevel || 1);
    });
    this.el.btnMenuLevels.addEventListener('click', () => {
      unlockAudio();
      g.openLevelSelect();
    });
    this.el.btnMenuMute.addEventListener('click', () => {
      unlockAudio();
      if (g.audio) g.audio.toggleMute();
      this.syncAudioControls(g);
    });
    this.el.btnLevelsBack.addEventListener('click', () => g.openMainMenu());

    this.el.btnMute.addEventListener('click', () => {
      unlockAudio();
      if (g.audio) g.audio.toggleMute();
      this.syncAudioControls(g);
    });
    this.el.sliderVolume.addEventListener('input', (e) => {
      unlockAudio();
      if (g.audio) {
        g.audio.setVolume(Number(e.target.value) / 100);
        if (Number(e.target.value) > 0 && g.audio.muted) g.audio.setMuted(false);
      }
      this.syncAudioControls(g);
    });

    this.el.btnStopAll.addEventListener('click', () => {
      g.stopAllPumps();
      this.syncHUD(g);
    });
    this.el.btnRestart.addEventListener('click', () => g.restartLevel());
    this.el.btnPause.addEventListener('click', () => g.togglePause());

    this.el.btnRotCcw.addEventListener('click', () => {
      g.rotateSelected(-1);
      this.syncHUD(g);
    });
    this.el.btnRotCw.addEventListener('click', () => {
      g.rotateSelected(1);
      this.syncHUD(g);
    });
    this.el.btnTogglePump.addEventListener('click', () => {
      g.toggleSelectedPump();
      this.syncHUD(g);
    });

    for (const chip of this.el.pitchChips) {
      chip.addEventListener('click', () => {
        g.setSelectedPitch(chip.dataset.pitch);
        this.syncHUD(g);
      });
    }

    this.el.btnToggleCharge.addEventListener('click', () => {
      g.flipSelectedCharge();
      this.syncHUD(g);
    });

    this.el.btnToggleValve.addEventListener('click', () => {
      g.toggleValve();
      this.syncHUD(g);
    });

    this.el.btnRotateTurntable.addEventListener('click', () => {
      g.rotateTurntable();
      this.syncHUD(g);
    });

    this.el.btnResume.addEventListener('click', () => g.togglePause());
    this.el.btnPauseRestart.addEventListener('click', () => g.restartLevel());
    this.el.btnPauseLevels.addEventListener('click', () => g.openLevelSelect());
    this.el.btnPauseMenu.addEventListener('click', () => g.openMainMenu());

    this.el.btnNextLevel.addEventListener('click', () => {
      const next = Math.min(LEVELS.length, g.currentLevelId + 1);
      g.startLevel(next);
    });
    this.el.btnCompleteReplay.addEventListener('click', () => g.restartLevel());
    this.el.btnCompleteLevels.addEventListener('click', () => g.openLevelSelect());

    this.el.btnGameoverRestart.addEventListener('click', () => g.restartLevel());
    this.el.btnGameoverLevels.addEventListener('click', () => g.openLevelSelect());

    this.el.btnCampaignReplay.addEventListener('click', () => g.startLevel(LEVELS.length));
    this.el.btnCampaignLevels.addEventListener('click', () => g.openLevelSelect());
    this.el.btnCampaignMenu.addEventListener('click', () => g.openMainMenu());
  }

  syncAudioControls(game) {
    if (!game.audio) return;
    const muted = game.audio.muted;
    this.el.btnMute.textContent = muted ? '🔇' : '🔊';
    this.el.btnMenuMute.textContent = muted ? '🔇 Sound: OFF' : '🔊 Sound: ON';
    this.el.sliderVolume.value = String(Math.round(game.audio.volume * 100));
  }

  syncScreens(state) {
    const active =
      state === GAME_STATES.PLAYING ||
      state === GAME_STATES.PAUSED ||
      state === GAME_STATES.LEVEL_COMPLETED ||
      state === GAME_STATES.GAME_OVER ||
      state === GAME_STATES.CAMPAIGN_COMPLETED;

    this.el.topHud.classList.toggle('hidden', !active);
    this.el.bottomDock.classList.toggle('hidden', !active);

    const showOverlay = state !== GAME_STATES.PLAYING;
    this.el.screenOverlay.classList.toggle('hidden', !showOverlay);

    this.el.screenMainMenu.classList.toggle('hidden', state !== GAME_STATES.MAIN_MENU);
    this.el.screenLevelSelect.classList.toggle('hidden', state !== GAME_STATES.LEVEL_SELECT);
    this.el.screenPaused.classList.toggle('hidden', state !== GAME_STATES.PAUSED);
    this.el.screenLevelComplete.classList.toggle('hidden', state !== GAME_STATES.LEVEL_COMPLETED);
    this.el.screenGameOver.classList.toggle('hidden', state !== GAME_STATES.GAME_OVER);
    this.el.screenCampaignComplete.classList.toggle('hidden', state !== GAME_STATES.CAMPAIGN_COMPLETED);

    if (state === GAME_STATES.MAIN_MENU) {
      const unlocked = this.game.progression.unlockedLevel || 1;
      this.el.btnMenuPlay.textContent = unlocked > 1 ? `▶ CONTINUE LEVEL ${unlocked}` : '▶ PLAY CAMPAIGN';
      this.el.btnMenuPlay.focus?.();
    } else if (state === GAME_STATES.LEVEL_SELECT) {
      this.syncLevelSelect();
    } else if (state === GAME_STATES.PAUSED) {
      this.el.btnResume.focus?.();
    } else if (state === GAME_STATES.LEVEL_COMPLETED) {
      const nextId = this.game.currentLevelId + 1;
      this.el.completeHeading.textContent = `LEVEL ${this.game.currentLevelId} COMPLETE!`;
      this.el.completeDesc.textContent =
        nextId <= LEVELS.length
          ? `Level ${nextId} is now unlocked!`
          : 'All levels harmonized!';
      this.el.btnNextLevel.textContent = `PLAY LEVEL ${nextId} ▶`;
      this.el.completeStats.innerHTML = `
        <div><strong>Score:</strong> ${this.game.lastRunScore}</div>
        <div><strong>Water Delivered:</strong> ${this.game.waterNetwork.deliveredParcels} / ${this.game.waterNetwork.targetParcels}</div>
        <div><strong>Stability:</strong> ${Math.round(this.game.stability)}% · <strong>Time:</strong> ${this.game.elapsedTime.toFixed(1)}s</div>
      `;
      this.el.btnNextLevel.focus?.();
    } else if (state === GAME_STATES.GAME_OVER) {
      this.el.gameoverReason.textContent = this.game.gameOverReason;
      this.el.btnGameoverRestart.focus?.();
    } else if (state === GAME_STATES.CAMPAIGN_COMPLETED) {
      this.el.campaignStats.innerHTML = `
        <div><strong>Final Level Score:</strong> ${this.game.lastRunScore}</div>
        <div><strong>Celestial Water Delivered:</strong> ${this.game.waterNetwork.deliveredParcels} / ${this.game.waterNetwork.targetParcels}</div>
        <div><strong>Final Stability:</strong> ${Math.round(this.game.stability)}% · <strong>Time:</strong> ${this.game.elapsedTime.toFixed(1)}s</div>
      `;
      this.renderCampaignSummary();
      this.el.btnCampaignReplay.focus?.();
    }

    if (active) {
      this.syncHUD(this.game);
    }
  }

  syncLevelSelect() {
    const grid = this.el.levelGrid;
    grid.innerHTML = '';

    for (const lvl of LEVELS) {
      const unlocked = this.game.isLevelUnlocked(lvl.id);
      const completed = Boolean(this.game.progression.completedLevels[lvl.id]);
      const bestScore = this.game.progression.bestScore[lvl.id];
      const bestTime = this.game.progression.bestTime[lvl.id];

      const card = document.createElement('article');
      card.className = `level-tile${unlocked ? '' : ' locked-tile'}`;
      card.id = `card-level-${lvl.id}`;

      const badgeClass = completed ? 'completed' : unlocked ? 'unlocked' : 'locked';
      const badgeText = completed ? '✓ DONE' : unlocked ? 'UNLOCKED' : '🔒 LOCKED';

      card.innerHTML = `
        <div class="tile-head">
          <span class="tile-tag">LEVEL ${lvl.id}</span>
          <span class="tile-badge ${badgeClass}">${badgeText}</span>
        </div>
        <h3>${lvl.name}</h3>
        <div class="tile-diff">${lvl.difficulty} · ${lvl.targetParcels} Parcels</div>
        <div class="tile-stats">
          ${bestScore ? `Best Score: <strong>${bestScore}</strong><br/>` : 'Not completed yet<br/>'}
          ${bestTime != null ? `Best Time: <strong>${bestTime}s</strong>` : ''}
        </div>
      `;

      const btn = document.createElement('button');
      btn.className = 'btn-gold';
      btn.id = `btn-start-level-${lvl.id}`;
      btn.disabled = !unlocked;
      btn.textContent = unlocked ? (completed ? `REPLAY LVL ${lvl.id}` : `PLAY LVL ${lvl.id}`) : 'LOCKED';
      btn.addEventListener('click', () => {
        if (this.game.audio) this.game.audio.ensureContext();
        this.game.startLevel(lvl.id);
      });

      card.appendChild(btn);
      grid.appendChild(card);
    }
  }

  renderCampaignSummary() {
    const box = this.el.campaignLevelsSummary;
    box.innerHTML = '';
    for (const lvl of LEVELS) {
      const score = this.game.progression.bestScore[lvl.id] || 0;
      const time = this.game.progression.bestTime[lvl.id];
      const chip = document.createElement('div');
      chip.className = 'summary-chip';
      chip.innerHTML = `
        <strong>✓ Lvl ${lvl.id}: ${lvl.name}</strong>
        <div>Best Score: ${score}</div>
        <div>Best Time: ${time != null ? `${time}s` : '—'}</div>
      `;
      box.appendChild(chip);
    }
  }

  syncHUD(game) {
    if (!game.levelData || !game.waterNetwork) return;
    const lvl = game.levelData;
    const wn = game.waterNetwork;

    this.el.hudLevelNum.textContent = `LVL ${lvl.id}`;
    this.el.hudLevelTitle.textContent = lvl.name;
    this.el.dockObjectiveText.textContent = lvl.objective;

    const waterPct = Math.round((wn.deliveredParcels / wn.targetParcels) * 100);
    this.el.hudCisternFill.style.width = `${waterPct}%`;
    this.el.hudParcelCount.textContent = `${wn.deliveredParcels} / ${wn.targetParcels}`;

    const energy = Math.round(game.pumpEnergy);
    this.el.hudEnergyFill.style.width = `${energy}%`;
    this.el.hudEnergyText.textContent = `${energy}%`;

    const stab = Math.round(game.stability);
    this.el.hudStabilityFill.style.width = `${stab}%`;
    this.el.hudStabilityFill.className = `meter-fill stability-fill${stab <= 30 ? ' critical' : stab <= 60 ? ' warn' : ''}`;
    this.el.hudStabilityText.textContent = `${stab}%`;

    if (this.el.hudTimer) {
      const totalSec = Math.floor(game.elapsedTime);
      const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
      const secs = String(totalSec % 60).padStart(2, '0');
      this.el.hudTimer.textContent = `${mins}:${secs}`;
    }

    const hasDamp = game.dampenerSystem && game.dampenerSystem.hasDampeners();
    this.el.hudDampenerStrip.classList.toggle('hidden', !hasDamp);
    if (hasDamp) {
      const ds = game.dampenerSystem;
      const status = ds.getGlobalStatus();
      this.el.hudDampenerState.textContent = status;
      this.el.hudDampenerState.className = `damp-tag${
        status === 'ACTIVE' ? ' active' : status === 'WARNING' ? ' warning' : ''
      }`;
      this.el.beatDots.forEach((dot, idx) => {
        dot.classList.remove('current', 'warning', 'active-damp');
        if (idx === ds.currentBeat) {
          dot.classList.add('current');
          if (status === 'ACTIVE') dot.classList.add('active-damp');
          else if (status === 'WARNING') dot.classList.add('warning');
        }
      });
    }

    const tut = game.getTutorialHint();
    if (tut) {
      this.el.tutorialBanner.classList.remove('hidden');
      this.el.tutorialStepTag.textContent = tut.step;
      this.el.tutorialText.textContent = tut.text;
    } else {
      this.el.tutorialBanner.classList.add('hidden');
    }

    if (game.alertMessage && game.alertTimer > 0) {
      this.el.alertBanner.classList.remove('hidden');
      this.el.alertText.textContent = game.alertMessage;
    } else {
      this.el.alertBanner.classList.add('hidden');
    }

    const node = game.getSelectedNode();
    if (!node) {
      this.el.dockEmptyHint.classList.remove('hidden');
      this.el.dockContext.classList.add('hidden');
      return;
    }

    this.el.dockEmptyHint.classList.add('hidden');
    this.el.dockContext.classList.remove('hidden');

    const railsHere = getRailStatusSummary(game.nodes, lvl, node.slotId, game.getDynamicState());
    this.el.ctxNodeName.textContent = node.name;
    this.el.ctxNodeRails.textContent = railsHere.map((r) => r.railName).join(' · ') || node.slotId;
    this.el.ctxAngleText.textContent = degToCompass(node.pump.angle);

    const evalRes = wn.evaluateNodeAlignment(node, node.dampened);
    if (evalRes.aligned) {
      this.el.ctxStatusHint.textContent = `Aligned → ${evalRes.conduit.label}`;
      this.el.ctxStatusHint.className = 'ctx-status ok';
    } else if (evalRes.conduit) {
      const need = [`${evalRes.conduit.requiredAngle}°`];
      if (evalRes.conduit.requiredPitch) need.push(`♪${evalRes.conduit.requiredPitch}`);
      if (evalRes.conduit.requiredCharge) need.push(`(${evalRes.conduit.requiredCharge})`);
      this.el.ctxStatusHint.textContent = `Need: ${need.join(' · ')}`;
      this.el.ctxStatusHint.className = 'ctx-status';
    } else {
      this.el.ctxStatusHint.textContent = 'Siding / shuttle (drag to active channel)';
      this.el.ctxStatusHint.className = 'ctx-status';
    }

    this.el.btnTogglePump.classList.toggle('active', node.pump.isActive);
    this.el.btnTogglePump.textContent = node.pump.isActive
      ? '■ PAUSE PUMP (SPACE)'
      : '▶ ACTIVATE (SPACE)';

    const showTuning = Boolean(lvl.showTuningInDock);
    this.el.ctxTuningGroup.classList.toggle('hidden', !showTuning);
    this.el.ctxChargeGroup.classList.toggle('hidden', !showTuning);

    if (showTuning) {
      this.el.ctxPitchReq.textContent = evalRes.conduit?.requiredPitch
        ? `(Need ${evalRes.conduit.requiredPitch})`
        : '';
      this.el.ctxChargeReq.textContent = evalRes.conduit?.requiredCharge
        ? `(Need ${evalRes.conduit.requiredCharge})`
        : '';

      for (const chip of this.el.pitchChips) {
        chip.classList.toggle('active', chip.dataset.pitch === node.pitch);
      }

      const isSolar = node.charge === '+';
      this.el.ctxChargeOrb.textContent = isSolar ? '+' : '−';
      this.el.ctxChargeOrb.className = `orb-dot${isSolar ? '' : ' lunar'}`;
      this.el.ctxChargeText.textContent = isSolar ? 'Solar (+)' : 'Lunar (−)';
    }

    const hasValve = wn.valves.length > 0;
    const hasTt = game.turntables.length > 0;
    this.el.ctxMechanismsGroup.classList.toggle('hidden', !hasValve && !hasTt);
    this.el.btnToggleValve.classList.toggle('hidden', !hasValve);
    this.el.btnRotateTurntable.classList.toggle('hidden', !hasTt);
    if (hasValve) {
      const v = wn.valves[0];
      this.el.btnToggleValve.textContent = `${v.name}: ${v.isOpen ? 'OPEN' : 'CLOSED'} [V]`;
    }
    if (hasTt) {
      const tt = game.turntables[0];
      this.el.btnRotateTurntable.textContent = `Turntable: ${tt.getCurrentOrientation().label.split(' ')[0]} [T]`;
    }
  }
}
