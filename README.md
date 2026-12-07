# Marimba Archimedes

A complete five-level rotate-driven fantasy mechanical puzzle game built with HTML5 Canvas, CSS3, and Vanilla JavaScript (zero runtime dependencies).

## Five-Level Campaign

1. **Level 1 — The First Resonance (Beginner · Golden Introductory Amphitheater)**: Interactive 6-step tutorial covering node selection, screw-pump rotation, activation, drag-and-drop rail transfer, and delivering 3 parcels into the Upper Cistern.
2. **Level 2 — The Discordant Amphitheater (Easy–Medium · Emerald & Teal Sanctum)**: Multi-node network introducing Marimba pitch (`C/E/G/B`), Solar (`+`)/Lunar (`−`) same-charge rail polarity restrictions, and predictable off-beat acoustic dampeners with radial countdown arcs.
3. **Level 3 — The Sunken Foundry (Medium · Submerged Underground Foundry)**: Adds oscillating **Moving Mechanical Platform (`M1`)** with dock countdowns, clickable **Water Valve (`V1`)**, and latching **Pressure Gate (`G1`)** across a 3-stage routing network.
4. **Level 4 — The Stormbound Orchestra (Hard · Storm-Powered Amphitheater)**: Introduces **Rotating Rail Turntable (`T1`)**, dual storm springs, lightning ambience, pressure gate, and simultaneous water-routing coordination.
5. **Level 5 — The Grand Celestial Marimba (Very Hard · Celestial Sanctum)**: Largest 5-node celestial network uniting dual springs, moving shuttle, rotating turntable, water valve, pressure gate, and interleaved dampeners, culminating in the Grand Celestial Cistern victory sequence.

## Controls

### Mouse & Touch (Pointer Events)
- **Tap / Click Node**: Select mechanism and open contextual bottom-dock controls.
- **Drag Node (Mouse or Touch)**: Move along connected bronze rails (valid targets glow emerald/cyan; invalid or polarity-conflicting targets highlight crimson with live conflict previews).
- **Click / Tap Valve or Turntable**: Toggle water valves or rotate rail turntables directly on the canvas or via the bottom dock.
- **Top HUD & Bottom Dock**: Rotate (`↺ Q` / `↻ E`), Activate/Pause (`Space`), Silence All Pumps (`Shift+Space`), Pitch (`C`, `E`, `G`, `B`), Charge (`+` / `−`), Mute/Volume (persisted in `localStorage`), Elapsed Timer, Restart (`R`), and Pause (`ESC`).

### Keyboard
- **Q / E**: Rotate selected Archimedes screw-pump (`45°`)
- **Space**: Activate / pause selected pump
- **Shift + Space**: Silence all active pumps immediately
- **Z / X**: Adjust Marimba pitch
- **C**: Flip Solar (`+`) / Lunar (`−`) charge
- **V**: Toggle Water Valve
- **T**: Rotate Rail Turntable
- **WASD / Arrow Keys + Enter**: Navigate stations with corner-bracket reticle and select/move nodes
- **Tab / 1–5**: Cycle or quick-select nodes
- **R**: Restart current level
- **ESC**: Pause / resume (or return from Level Select to Main Menu)
- **M**: Mute / unmute sound

## Technical Highlights
- **High-DPI & Cached Rendering**: Offscreen per-level amphitheater backdrop caching (`CanvasRenderer`) + `devicePixelRatio` scaling (`≤ 2×`) preserving exact `1200×600` logical coordinates.
- **Accessibility**: `aria-live` tutorial/alert banners, modal dialog roles, automatic primary CTA focus, and `:focus-visible` outlines.
- **Persistence**: Sequential 5-level unlocking, best scores, best completion times (`marimba_archimedes_save_v3` with `v1`/`v2` migration), and audio preferences (`marimba_archimedes_audio_v1`).

## Local Browser Launch Instructions

```powershell
python -m http.server 8080
```

Open **http://localhost:8080** in your browser.

## Automated Verification Tests

```powershell
npm test
```
