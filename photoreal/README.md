# Photoreal edition (work in progress)

**[▶ Launch it in your browser](https://akovari-star.github.io/murmuration/photoreal/)**

![Sunset over the lake in the photoreal edition](assets/poster.jpg)

Open **Murmuration-photoreal.html** in the project folder. It is one self-contained file. Controls, cameras, languages and the flock are the same as in the original edition, which is unchanged.

Build from the project folder:

```sh
node photoreal/tools/build.mjs
```

The script accepts the ESBUILD environment variable, like the main build.

## What differs

- **One light.** All materials return scene-linear radiance from the same sun and sky (`light.js`). Hill, tree and farm shadows come from a baked skyline map that is valid for every sun height, because the bearing of the sun is fixed (`relief.js`).
- **Atmosphere.** Rayleigh, Mie and ozone scattering with multiple scattering (`atmosphere.js`). The time-of-day slider moves the sun from about 4.2 degrees above to 4.3 degrees below the horizon.
- **Clouds.** A ray-marched, three-dimensional deck that shades the land, with thin high clouds above it (`clouds.js`). They are always above the camera.
- **Camera.** Metered exposure, lens glare, depth of field, a film response and grain (`post.js`).

It needs WebGL 2 with floating-point render targets. Trees, grass and ground still use the original drawn textures. Birds still use the original enlarged size at a distance and have no motion blur.
