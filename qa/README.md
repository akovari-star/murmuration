# The Living Sky · Second visual review

[Open the local comparison viewer](compare.html) · [Opening screen](intro.jpg) · [Hungarian](hungarian.jpg) · [Portrait](portrait.jpg) · [Live touch test](mobile-live.jpg)

Drag the divider across any of six shots. The **Motion** tab pairs three recordings. Select **¼×** to follow a wing from the shoulder to the outermost feather. Keep the viewer alongside its before and after directories and the three new WebM files.

## The fifteen changes

| # | What stood out in the first build | Implementation and evidence |
| ---: | --- | --- |
| 1 | In a bank, a starling could read as two thin strips. | Rebuilt the shoulder, body and underwing contours. The near mesh has a tapered tail, overlapping flight feathers, eye and beak. [Tracking view](starling.jpg) |
| 2 | The wing outline changed very little between the two strokes. | Integrated three span segments with different angles, wrist lag, twist, backward sweep and reduced span on recovery. [Wingbeats](wing.webm) |
| 3 | Nearby feathers merged into a flat brown surface. | Per-feather coordinates locate shaft, vanes, worn edges and transmitted light. Breast flecks and green-violet iridescence respond to the view. [Close view](after/detail.jpg) |
| 4 | The predator looked too similar to a scaled-up small bird. | Gave the eagle broad wings, separated outer primaries, its own wrist motion, stronger strokes in climbs and open glides in dives. [Eagle](after/eagle.jpg) |
| 5 | Direction changes were too uniform across the flock. | One exposed bird initiates a turn. Local neighbors relay its cue after individual delays. A serial number suppresses repeat responses. [Measured propagation](simulation.txt) |
| 6 | Sweeps of the flock repeated familiar arcs. | Birds sample drifting regions of shear and lift. Live runs vary the initiators while the initial lake composition stays reproducible. [Folded sheet](after/doc.jpg) |
| 7 | Small groups could drift away after a split. | A coarse occupancy grid lets isolated birds slow their outward motion and regain contact. Separation, alignment, attraction to the roost and predator avoidance continue to act. [Disturbance](wave.webm) |
| 8 | In tight reversals some birds seemed to hang in place. | Resolve thrust along the flight direction, protect forward speed and ease the roll. Tail spread and head stabilization follow the turn. [Banking](wing.webm) |
| 9 | The aerial camera lost the dark flock against the woods. | Measure the projected spread, ease range and field of view, leave space ahead and bias the ascent toward the backlit valley. [Aerial view](after/high.jpg) |
| 10 | Tracking a single bird left it small, and changes of heading could whip the horizon. | Move the starling camera closer and lower, unwrap heading and limit angular lead. The eagle has a separate lens and distance. [Pursuit](pursuit.webm) |
| 11 | The sun and surrounding sky lost color in the brightest area. | Compress highlights before adding the disk, taper the aureole and separate cool shadows from the warm horizon. [Sunset](after/eight.jpg) |
| 12 | Clouds had soft edges at nearly every scale. | The 8,192 × 1,536 sky field stores optical thickness, directional lighting and high wisps. The shader moves cloud layers separately and adds finer edge detail. [Blue hour](after/blue.jpg) |
| 13 | The hills appeared to end in one wall. | Three independently eroded ridges overlap across a low pass. Moving valley mist and altitude-dependent extinction separate their silhouettes. [Over the lake](after/overwater.jpg) |
| 14 | A continuous bright streak crossed the lake and a thin seam caught light at the bank. | Thirty-eight wave components, differently moving surface layers, glints and a depth map vary reflection strength and displacement. [Water](water.jpg) |
| 15 | Arched crowns, sparse meadow stems and saw-toothed reeds repeated in the foreground. | Sixteen crown variations, including narrow poplars and conifers, break up the tree line. Tussocks fill gaps between curved blades. Branching seed heads soften close to the lens. [Lakeshore](after/shore.jpg) |

## Reference and inspection

[Søren Solkær’s account of photographing starlings at sunset](https://www.ppa.com/ppmag/articles/murmuration-sren-solkaers-starlings-at-sunset) guided the choice to preserve crisp individual silhouettes against the changing light. The [Somerset wetland reference](https://www.somersetcool.com/post/in-search-of-starlings-experiencing-the-somerset-murmurations) suggested including a bank of reeds and enough lake for a second silhouette in reflection. The [published analysis of filmed flocks](https://pmc.ncbi.nlm.nih.gov/articles/PMC6404399/) distinguishes traveling dark bands, expansion and division during escape. These informed the qualitative checks for delayed responses and opening gaps.

The external comparison used text, image descriptions and published frame analysis. Direct playback of the reference footage was unavailable here. The browser renders and recordings in this folder were examined directly. Flight timing is an artistic simulation. It has no empirical fit to an individual recorded flock.

The [first revised render](iterations/round1/eight.jpg) still had a strong reflection stripe. The [next terrain pass](iterations/round2/eight.jpg) produced overly pointed peaks. A [later shore shot](iterations/round5/shore.jpg) exposed horizontal breaks in the reeds. Subsequent passes softened ridge profiles, filtered water slopes, added shallow-water attenuation and rounded interpolated seed-head indices before sampling the texture. The final stills come from the rebuilt application with refreshed title images.

## What was measured

- All six cameras, the opening, language controls, count change, graphics setting, eagle, cannon, science view, pause, clean view, mute, reset and skip passed the scripted desktop check. The emulated touch check used the normal clock. [Results](controls.txt)
- The paired stills use a 1,100 × 660 viewport, 10,000 birds and identical clock steps. Different steering changes the later poses and positions. The larger interface shots use 1,280 × 768. [Opening](opening.jpg) · [Rise](rise.jpg) · [Aerial](aerial.jpg) · [Science](science.jpg) · [Orbit](orbit.jpg)
- Each side of the comparison was recorded from its own build at 5,000 birds. The wave and pursuit sequences each contain 42 frames over 2.8 seconds at 15 fps. The wing study contains 54 frames over 1.8 seconds at 30 fps. These silent clips run on simulation time. The apps retain their interactive soundtracks.
- In the seeded 10,000-bird test the first turn reached 1, 553, 4,167 and 6,913 birds by 0.37, 1.03, 2.03 and 3.03 seconds. An independent neighbor search matched all 1,000 lists in the smaller test. The separate disturbance check measured average near and far response times of 0.59 and 0.80 seconds.

### Timing on macOS ARM64

CPU values are medians over 60 physics steps after 24 warm-up steps. Browser samples use Economy at 648 × 365 with a worker update, draw and forced pixel readback. The browser column is the median of three samples following one warm-up frame. Other processes were active during measurement.

| Birds | CPU run 1 (ms) | CPU run 2 (ms) | Browser, SwiftShader (ms) |
| ---: | ---: | ---: | ---: |
| 1,000 | 0.24 | 0.24 | 480 |
| 5,000 | 1.29 | 1.30 | 587 |
| 10,000 | 2.67 | 2.68 | 674 |
| 25,000 | 7.24 | 7.28 | 1,013 |
| 50,000 | 16.12 | 15.61 | 1,549 |

Software rendering was slower than real time at every tested size. Native Apple GPU and physical phone frame rates remain unmeasured. These browser runs used the CPU neighbor search. The optional WebGPU search still needs hardware testing. Trees use textured crowns that can appear flat during close free flight. The sun and distant birds are enlarged for visibility.

[First CPU log](simulation.txt) · [Second CPU log](simulation-repeat.txt) · [Browser timings](browser.txt) · [Control regression checks](controls.txt)
