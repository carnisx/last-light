# LAST LIGHT — Post-Apocalyptic Survival

3D first-person, open-world, randomly generated post-apocalyptic city survival game built with **Three.js** and **Vite**.

You are the last intelligent human on Earth. Explore an endless procedural city, raid houses, craft supplies, trade with survivors, and survive the infected.

## Run it

```bash
npm install
npm run dev        # dev server → http://localhost:5173
```

Production build:

```bash
npm run build      # outputs dist/
npm run preview    # serve the production build locally
```

## Project structure

```
index.html          Vite entry shell (UI markup)
src/
  main.js           Engine bootstrap, world generation, player, zombies,
                    survivors, combat, FX, UI logic, game loop
  config.js         Tuning constants + shared helpers
  items.js          Item definitions, crafting recipes
  audio.js          Procedural WebAudio soundscape (no audio assets)
  textures.js       Procedural PBR texture generation (albedo + derived
                    normal/roughness maps, canvas-based)
  style.css         UI styles
```

## Graphics

- PBR materials with procedural albedo/normal/roughness maps
- GTAO ambient occlusion, UnrealBloom, ACES tone mapping, film grade pass, MSAA
- Sky shader with sun, clouds, stars, moon; full day/night cycle
- Graphics quality presets (Low/Medium/High/Ultra) on the title & pause screens
