# Stroom speed research (2026-12-18)

Method: web searches only, no benchmarks run. Several items below are flagged "unverified". Vendor and blog numbers are not independent.

## Bottom line

Wrapping the same JS in a desktop shell does not make it faster. A desktop shell runs the same three.js and Clipper2 code in a webview, and WKWebView is not faster than Chrome (see 1). A shell only helps in three ways: it removes the serverless hop (a local Python sidecar), it gives you a persistent disk cache, and it gives you an install icon. A PWA gets the cache and the icon without a shell. The big wins are probably elsewhere: Web Workers, geometry batching, and replacing Overpass and cold ArcGIS calls with cached or pre-built data. First find out where the time goes, using the browser Performance tab and Vercel Observability. "Slow" may be network, cold starts, or main-thread geometry, and each has a different fix.

## 1. Tauri v2 (WKWebView on macOS)

- Sidecar: Tauri v2 supports external binaries. They must be named with a target-triple suffix, e.g. `name-aarch64-apple-darwin` ([sidecar docs](https://v2.tauri.app/develop/sidecar)). A PyInstaller-built `sitekit` fits this pattern.
- Size: the Tauri shell is a few MB. The PyInstaller sidecar dominates. One report puts a sidecar at about 71 MB ([tauri#15134](https://github.com/tauri-apps/tauri/issues/15134)). Expect roughly 50-120 MB for a Python app with deps ([PyQt sizes FAQ](https://www.pythonguis.com/faq/packaged-installer-file-sizes/)). A universal binary is about double. Per-architecture builds avoid that.
- Signing and notarisation: needs an Apple Developer ID (paid, $99/yr). Tauri signs and notarises automatically if Apple ID, app-specific password and team ID env vars are set ([guide](https://dev.to/hiyoyok/code-signing-a-tauri-app-for-macos-the-complete-flow-54jk)). Nested PyInstaller binaries are a known pain point: notarytool failures on embedded Python framework and hardened-runtime issues ([Apple forums](https://developer.apple.com/forums/thread/755792), [PyInstaller group](https://groups.google.com/g/pyinstaller/c/csk5zLIwbmw)). I found no clean end-to-end recipe, so budget time for this. Also note that a rebuilt sidecar can be skipped by the installer ([tauri#15134](https://github.com/tauri-apps/tauri/issues/15134)).
- Performance: WKWebView is WebKit, so three.js WebGL speed is Safari's, not Chrome's. Old threads report Safari three.js slowness, mostly fixed in newer macOS ([three.js forum](https://discourse.threejs.org/t/horrible-3d-three-js-performance-in-latest-safari-on-macos/25940)). Tauri apps on macOS are reported capped at 60 fps with no ProMotion 120 Hz ([Apple forums](https://developer.apple.com/forums/thread/796512)). A WebKit bug reports a skinned three.js scene at about 20 fps with `powerPreference: high-performance` ([bug 255987](https://bugs.webkit.org/show_bug.cgi?id=255987)). WebGPU flags cannot be switched on in WKWebView ([tauri#6381](https://github.com/tauri-apps/tauri/issues/6381)); it depends on the macOS WebKit default. Stay on WebGL.
- Auto-update: Tauri has an updater plugin, which needs a signing key and a host for update manifests. I did not verify details in this pass.

## 2. Electron

- Ships its own Chromium, so rendering matches Chrome and is consistent across machines. Size is roughly 80-250+ MB before the sidecar, versus a few MB for Tauri (figures vary across [Better Stack](https://betterstack.com/community/guides/scaling-nodejs/tauri-vs-electron-vs-deno-vs-electrobun/) and [DEV](https://dev.to/gethopp/tauri-vs-electron-performance-bundle-size-and-the-real-trade-offs-1el4); the memory gap claims are contested).
- A Python sidecar works via `child_process.spawn`, with the same PyInstaller and notarisation burden as Tauri. electron-builder and electron-updater handle signing and auto-update.
- Choose Electron over Tauri only if WKWebView problems (60 fps cap, WebKit quirks) hurt you. It is the lower-risk rendering choice and the heavier download.

## 3. PWA (best effort-to-benefit)

Service worker plus Cache Storage or IndexedDB (and OPFS for larger blobs) gives installable, offline-capable, instant repeat loads, with no signing and no notarisation. Cache the app shell, vendored three.js, WASM, and fetched parcel/OSM results keyed by bbox. Limits: Safari's storage eviction policy and the PWA install story on macOS are weaker than Chrome's (not verified here). It cannot run Python locally. Overall this gets most of the "feels local" benefit.

## 4. Browser speed levers

- Module workers: `new Worker(url, {type:'module'})` works in all current browsers. Move Clipper2 boolean ops, flood-fill room detection, and rules checks into a worker. Post typed arrays as transferables, which needs no special headers.
- SharedArrayBuffer needs cross-origin isolation (COOP `same-origin` plus COEP `require-corp`). On Vercel this is a `vercel.json` headers entry ([Vercel docs](https://vercel.com/docs/cdn-security/cross-origin-isolation)). It breaks cross-origin tiles or scripts unless they send CORP/CORS headers. `credentialless` Safari support was not confirmed ([MDN](https://developer.mozilla.org/docs/Web/HTTP/Reference/Headers/Cross-Origin-Embedder-Policy)). Skip it unless transfer cost is proven to be the bottleneck.
- Clipper2: [clipper2-wasm](https://eriksom.github.io/Clipper2-WASM) is the C++ build in WASM. Its published benchmark compares only to Clipper1 WASM (about 11-41% faster, M2 Pro). I found no head-to-head against clipper2-js. WASM is generally faster for large polygon sets, but for small polygons a JS port can win because of call overhead. Measure on a real Stroom site. Worker-izing the existing JS is likely worth more than swapping libraries.
- manifold-3d WASM for 3D booleans: not researched in this pass. Relevant only if Stroom does 3D CSG (curtain walls, slabs). Walls extruded from 2D polygons need no 3D booleans.
- OffscreenCanvas: three.js can render in a worker, which keeps the UI responsive. It is a bigger refactor, so do it after the geometry work.
- Neighbour buildings: three.js InstancedMesh suits repeated shapes. For unique footprints, merge extruded geometries into one `BufferGeometry` per tile (`mergeGeometries`), or use BatchedMesh. Merging brings draw calls from hundreds down to a handful. Cheap and effective. Also freeze `matrixAutoUpdate` on static geometry.

## 5. Caching site data

- Vercel cold starts: Fluid compute is the default for projects created on or after 2025-04-23 and reduces cold starts. Python bundles now precompile bytecode, and Vercel's own benchmark shows the median function's cold start going from 2.8 s to 1.3 s ([changelog](https://vercel.com/changelog/python-function-bundles-now-include-precompiled-bytecode), [Fluid docs](https://vercel.com/docs/fluid-compute)). Low-traffic functions still go cold. Heavy deps (shapely, pyproj) add to import time. Default region is iad1, which suits Ohio and Texas counties.
- Edge caching: return `Cache-Control: public, s-maxage=86400, stale-while-revalidate=604800` from parcel and OSM endpoints, with the query normalised (rounded bbox or APN) so cache keys repeat. Parcel boundaries change slowly, so a long TTL is safe. This is probably the highest-value single change for repeat lookups. Also cache client-side in IndexedDB.
- County ArcGIS latency: I found no published numbers. Measure it. Typically a county MapServer query is hundreds of ms to several seconds. Cut payload by requesting only needed fields, `outSR`, and `maxAllowableOffset` or geometry precision.
- Overpass: the public instance is rate-limited per IP by slots, with a recommended light-use cap, and users report instability and blocks ([wiki](https://wiki.openstreetmap.org/wiki/Overpass_API), [forum thread](https://community.openstreetmap.org/t/overpass-api-performance-issues/140598)). From Vercel, all users share a few egress IPs, which makes 429s more likely. Mitigate with mirrors (e.g. overpass.private.coffee), tight bbox queries, `out geom` limits, and edge caching.
- Alternative: Overture Maps buildings. Distributed as GeoParquet, with PMTiles for display ([Overture tiles](https://docs.overturemaps.org/examples/overture-tiles/), [buildings guide](https://docs.overturemaps.org/guides/buildings)). I found no direct Overpass-vs-Overture latency benchmark. The real gain is architectural: pre-extract the buildings for your target counties once into a PMTiles file on static hosting (R2, S3, or Vercel Blob). The browser then reads via HTTP range requests (`pmtiles` JS, no server function, CDN-cached). This removes the Overpass dependency for buildings. Caveat: Overture's attribution and licence terms (ODbL for OSM-derived parts) need checking, and heights are patchier than OSM.
- PMTiles/Protomaps: also fits for a basemap and for any vector layer that rarely changes.

## Recommendation (order)

1. Measure: a Performance trace plus Vercel logs. Split time into network, cold start, and main-thread geometry.
2. Add `s-maxage` plus `stale-while-revalidate` and normalised cache keys on the sitekit endpoints. Add an IndexedDB cache client-side. Same day.
3. Move Clipper2 and room analysis into a module worker. Merge neighbour-building geometry.
4. Make it a PWA (service worker, manifest).
5. Pre-build Overture buildings to PMTiles for the target counties, and keep Overpass only as a fallback.
6. Only then consider Tauri, if the actual problem is that you need local Python, or cache control beyond what browsers allow. Pick Electron if WKWebView rendering is a problem. Expect to spend real effort on notarising the PyInstaller sidecar.

Gaps: the Tauri updater, manifold-3d, and county ArcGIS latency were not researched; no benchmarks were run.
