# Marimba Archimedes

A complete five-level rotate-driven fantasy mechanical puzzle game built with HTML5 Canvas, CSS3, and Vanilla JavaScript.

## Five-Level Campaign

1. **Level 1 — The First Resonance (Beginner · Golden Amphitheater)**: Interactive 6-step tutorial covering node selection, screw-pump rotation, activation, drag-and-drop rail transfer, and delivering 3 parcels into the Upper Cistern.
2. **Level 2 — The Discordant Amphitheater (Easy–Medium · Emerald & Teal Sanctum)**: Multi-node network introducing Marimba pitch (`C/E/G/B`), Solar (`+`)/Lunar (`−`) same-charge rail polarity restrictions, and predictable off-beat acoustic dampeners.
3. **Level 3 — The Sunken Foundry (Medium · Submerged Underground Foundry)**: Adds **Moving Mechanical Platform (`M1`)**, clickable **Water Valve (`V1`)**, and automatic **Pressure Gate (`G1`)** across a 3-stage routing network.
4. **Level 4 — The Stormbound Orchestra (Hard · Storm-Powered Amphitheater)**: Introduces **Rotating Rail Turntable (`T1`)**, dual storm reservoirs, multiple active dampeners, and simultaneous water-routing coordination.
5. **Level 5 — The Grand Celestial Marimba (Very Hard · Celestial Sanctum)**: Largest 5-node celestial network uniting dual springs, moving shuttle, rotating turntable, water valve, pressure gate, and interleaved dampeners, culminating in the Grand Celestial Cistern victory sequence.

## Controls

### Mouse
- **Click Node**: Select mechanism and open contextual bottom-dock controls.
- **Drag Node**: Move along connected bronze rails (valid targets glow green/cyan; invalid/conflicting targets glow red with an explanation).
- **Click Valve / Turntable**: Toggle water valves or rotate rail turntables directly on the canvas.
- **Bottom Dock**: Rotate (`↺ Q` / `↻ E`), Activate/Pause (`Space`), Pitch (`C`, `E`, `G`, `B`), Charge (`+` / `−`), and Network Devices (`V` / `T`).

### Keyboard
- **Q / E**: Rotate selected Archimedes screw-pump (`45°`)
- **Space**: Activate / pause selected pump
- **Z / X**: Adjust Marimba pitch
- **C**: Flip Solar (`+`) / Lunar (`−`) charge
- **V**: Toggle Water Valve
- **T**: Rotate Rail Turntable
- **WASD / Arrow Keys + Enter**: Navigate stations and select/move nodes
- **Tab / 1–5**: Cycle or quick-select nodes
- **R**: Restart current level
- **ESC**: Pause / resume
- **M**: Mute / unmute sound

## Local Browser Launch Instructions

```powershell
python -m http.server 8080
```

Open **http://localhost:8080** in your browser.

## Automated Verification Tests

```powershell
npm test
```
