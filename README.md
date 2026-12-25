# Murmuration — The Living Sky

**[▶ Launch it in your browser](https://akovari-star.github.io/murmuration/)**

![A starling flock over the lake at sunset](qa/after/eight.jpg)

**New, in progress:** [▶ the photoreal edition](https://akovari-star.github.io/murmuration/photoreal/), with a physical sky, volumetric clouds and one shared light. It needs a fast graphics card. [What differs](photoreal/README.md)

[See the visual comparison](qa/compare.html) · [Read the 15 changes and measurements](qa/README.md)

Open **Murmuration.html** in a browser with hardware acceleration and WebGL 2. It starts in English. Choose EN or HU and click **OK**. Give the soundscape a moment to build. The first shot rises over the lake for 30 seconds of simulation time. Move the pointer or tap the landscape to bring up the controls during this shot.

For an uninterrupted view, press **H**. Press it again or tap the landscape to bring the controls back.

## Controls

| Key or gesture | Action |
| --- | --- |
| 1 | Documentary camera |
| 2 | Lakeshore observer |
| 3 | Follow a starling near the center of the flock |
| 4 | Follow the eagle and summon one if needed |
| 5 | Free flight |
| 6 | Aerial orbit |
| Drag or arrow keys | Look around in free flight |
| W A S D, Q and E | Move horizontally relative to the camera, descend and climb |
| Shift | Fly faster |
| Hold and drag on a touchscreen | Fly and steer in free flight |
| Scroll or trackpad | Change focal length, or glide in free flight |
| Space | Summon an eagle from a random direction |
| C | Trigger the lakeside cannon sound, smoke and disturbance |
| P, M, F, H | Pause, mute, fullscreen, hide the interface |
| R | Restart the opening with the selected flock size |
| Escape | Close a panel, restore controls or skip the opening |

The sliders button opens Settings. Choose 1,000, 5,000, 10,000, 25,000 or 50,000 birds. Changing the population reseeds the flock. Move Time of day left for blue hour and right for golden hour. Adjust wind, speed and volume there too. The original ambient score is opt-in. The selected language is the only preference saved locally.

In Science view the cyan arrows sample velocity directions. Gold lines connect a focal bird to the neighbors it is currently using for steering. Orange birds show elevated alarm. Try the lakeshore camera and press C. Follow the ripple through the flock and watch its color fade.

The earlier Hungarian simulation informed the introduction, neighbor display, eagle, flock size, pause and disturbance controls. The original file is untouched. The documentary edition leaves out the earlier arcade and hunting minigames.

## Publish

Upload the contents of **dist/** to any static web host and serve **index.html** as HTML. The standalone file and the hosted entry point are byte-identical. Both include the shaders, Three.js r170, artwork, worker code, procedural sound and the Three.js MIT notice. No service or account is required. The experience runs from a local file in Chromium. HTTPS is recommended for the optional WebGPU compute path. A host enforcing a content security policy must allow these inline scripts and styles, data images and a blob worker.

On a laptop start at 10,000 and Automatic. On a phone start at 5,000 and Economy. Automatic reduces pixel density and scene complexity under load. It keeps the selected bird count. The two largest flocks are hardware dependent. If motion slows, lower the count. The simulation limits catch-up work and can run slower than wall time under sustained load.

## Rebuild and test

The checked-in builds require no installation. For source changes use Node.js 22 with npm. From this folder run the following commands.

```sh
npm install
npm run build
npx playwright install chromium
npm test
```

The build accepts an existing esbuild executable through the ESBUILD environment variable. The browser scripts accept PLAYWRIGHT for a local Playwright package and CHROME for a browser executable. SOFTWARE=1 selects headless SwiftShader for restricted test environments. The renderer on a user’s computer uses its normal browser settings.

| Command | Purpose |
| --- | --- |
| npm run simulation | Run CPU regression checks and warm timing samples without a browser |
| npm run performance | Time worker steps, full frames and synchronized pixel readback for all five sizes |
| npm run record | Write three silent WebM motion studies at 15 and 30 fps with FFmpeg on PATH or in FFMPEG |
| npm run clouds | Regenerate the sky field locally with a C++17 compiler, Python 3 and Pillow |
| npm run models | Export and verify the two detailed GLB bird meshes using Node |
| npm run compare | Capture the revised stills in qa/after |
| npm run review-test | Exercise the comparison viewer, including all three video pairs |
| npm run covers | Render desktop and portrait title backgrounds using the current built scene |

For a full artwork refresh, run the clouds command, build, run covers, then build again. Keep the existing cover images as inputs to the first build. The capture scripts use a separate deterministic clock enabled by the review query parameter. The live test uses the standard animation clock and emulated touch events.

## Models and optional Blender studio

The browser builds the birds directly from **src/birds.js**. The project includes the same near meshes in [starling.glb](models/starling.glb) and [eagle.glb](models/eagle.glb), with 9,560 and 9,800 triangles respectively. These are static, full-span models in metres for inspection or editing. Shader motion and the optional captured starling stay in the application.

The following commands regenerate the exports and prepare a studio scene with tapered feather shafts, fine material detail, lights and cameras. Omit the final two arguments to skip the still renders. The script writes **models/murmuration.blend** and, when requested, **models/starling.png** and **models/eagle.png**.

```sh
npm run models
blender --background --factory-startup --python-exit-code 1 --python tools/blender.py -- --render
```

The exports were generated with Node and checked with a separate Three.js import. The studio script needs Blender 4.0 or later and has been run in Blender 5.3.1 on macOS ARM64, including both still renders: [starling](models/starling.png) and [eagle](models/eagle.png). Other Blender versions are untested. On macOS, `brew install --cask blender` provides the `blender` command. Edits to the studio exports do not automatically change the browser meshes.

## Source guide

- **src/flock.js** integrates at 30 Hz. A spatial hash indexes nearby cells. Each bird responds to up to seven close neighbors, local pressure, delayed turn cues, available space, shifting wind, alarm and a broader attraction toward the flock and lake. The initial state is a bent sheet of birds. The subsequent flight path comes from steering forces. This is a behavioral visualization, without empirical calibration.
- **src/worker.js** transfers snapshots for interpolation. **src/compute.js** builds GPU cell lists and searches them with WGSL at 25,000 and 50,000 birds on eligible hardware. The CPU worker integrates motion. It falls back to staggered CPU neighbor searches if the GPU is unavailable or lost. WebGL 2 renders all views.
- **src/birds.js** builds four starling meshes and the eagle in JavaScript. Shoulder stroke, elbow and wrist flexion, banking, head stabilization and tail spread run in the vertex shader. Distance-dependent coverage enlarges the most distant silhouettes to keep them visible.
- **src/world.js**, **src/land.js**, **src/farms.js** and **src/lens.js** create the water reflection pass, sun, haze, terrain, tree atlas, moving grass, reed beds, farmyards and depth-aware tracking and shore lenses. Trees use camera-facing textured crowns. **tools/clouds.cpp** traces optical thickness and lighting into a panoramic lookup texture used by the sky shader.
- **src/audio.js** synthesizes stereo ambience, birds, wind, echoes, the disturbance and music in Web Audio. **src/camera.js**, **src/main.js**, **src/ui.js**, **src/science.js**, **src/template.html** and **src/style.css** handle the cameras, rendering loop, controls and overlay.

## Verification

Open **qa/compare.html** in a browser to compare both versions. The **Motion** tab offers paired disturbance, eagle and wingbeat recordings with a quarter-speed option. The **qa/** folder also contains desktop and touch captures, test logs and [a visual review](qa/README.md). Clip playback uses a controlled simulation clock and is independent of render speed.

The tests used software rendering on macOS ARM64. End-to-end software rendering was too slow for real-time playback. Native Apple GPU frame rates, physical phone performance and sustained hardware WebGPU throughput remain unmeasured. The CPU timings exclude rendering.
