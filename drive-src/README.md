# Neon Boulevard

A 3D night-driving game for the browser (phone and computer), made from the reference clip Elia
sent: a silver supercar seen from behind, driving through a neon-purple city at night with traffic,
palm trees, street lamps, traffic lights, overhead road signs and an elevated freeway, with a GPS
card + mini-map at the bottom left, a waypoint marker at the top and GPS subtitles ("Here, left").

Everything is original (OUR DESIGN): the city, cars, street names and ads are made up; no names,
logos, art or music from any existing game. Three.js + plain JavaScript, built with Vite.
All textures are drawn in code and all sound is synthesised, so there are no asset files.

## Play

- Goal: follow the GPS to the pink marker. Every destination reached counts (star, top right),
  then a new one is picked.
- **Phone:** put a finger on the left half and slide left/right to steer. GAS / BRAKE / DRIFT on the
  right. BRAKE when stopped = reverse. Landscape is best.
- **Keyboard:** W / ↑ gas, S / ↓ brake & reverse, A D / ← → steer, Space drift, Esc pause.
- Traffic follows lanes, stops at red lights and brakes for you. Bumping cars knocks them aside.
- Menu: sound, GPS voice (browser speech), graphics (auto / low / medium / high). `?quality=low`
  in the URL forces a preset.

## Run / test / publish

```bash
cd drive-src
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests: layout, GPS routing, car physics, traffic, a GPS autopilot run
npm run e2e        # browser smoke test (menu -> drive -> pause, desktop + phone), screenshots in tests/e2e/shots
npm run views      # screenshots of an intersection / avenue for a visual check
npm run publish    # build into ../drive (the folder that is served)
python3 tools/make-icons.py   # redraw the app icons
```

## Code map

| File | What |
| --- | --- |
| `src/config.js` | Name, city size, car tuning, traffic, lights, GPS distances, graphics presets, colours |
| `src/city/layout.js` | Road grid, lanes, "where am I", collisions with blocks |
| `src/city/route.js` | GPS route (turns cost a little, U-turns a lot), next instruction, destinations |
| `src/sim/car.js` | Arcade car physics (bicycle model, grip, drift, wall hits) |
| `src/sim/traffic.js` | Traffic cars, traffic-light cycles, following distance, turning at crossings |
| `src/sim/world.js` | Everything together: player, traffic, collisions, destinations |
| `src/render/*` | City meshes, car models, canvas textures, renderer + bloom + purple grade + speed blur |
| `src/ui/*` | Touch/keyboard input, HUD (GPS card, mini-map, waypoint, subtitles) |
| `src/audio/sound.js` | Engine, tyres, crash, chime, GPS voice |
