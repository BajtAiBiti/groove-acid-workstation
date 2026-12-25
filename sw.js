/* Groove & Acid offline application shell. No audio generation, sample caching,
   telemetry, remote providers, background sync or user-data caching.
   RELEASE is generated from every cached asset plus this worker's template; integration must keep
   CORE_ASSETS aligned with index.html's local script and style references. */
'use strict';
const RELEASE = 'sha256-0892585f9803c17672366439';
const CORE_ASSETS = Object.freeze([
  "v5-console.js",
  "v5-console.css",
  "v5-vorbis.js",
  "v5-start-here.js",
  "v5-start-here.css",
  "index.html",
  "workstation.css",
  "app.webmanifest",
  "app-icon.svg",
  "offline.js",
  "abac-editor.js",
  "app.js",
  "arpeggiator.js",
  "arranger.js",
  "audio.js",
  "bass.js",
  "chords.js",
  "delay.js",
  "djfx.js",
  "drum-euclid.js",
  "drum-kit.js",
  "drums.js",
  "generators.js",
  "granular.js",
  "jampads.js",
  "keymap.js",
  "lofi-tape.js",
  "looper.js",
  "mastering.js",
  "midi-live.js",
  "mixer.js",
  "modulator.js",
  "morpher.js",
  "mpk-mini-mk2.js",
  "parkour-mandelbrot.js",
  "patches.js",
  "patterns.js",
  "poly.js",
  "recorder.js",
  "sampler.js",
  "scope.js",
  "setlist.js",
  "share-url.js",
  "shortcuts.js",
  "sidechain.js",
  "spectrum.js",
  "stage-viz.js",
  "stems.js",
  "xy-pad.js",
  "learn-mode.js",
  "learn-mode.css",
  "mobile-live.js",
  "mobile-live.css",
  "mode-integration.js",
  "app-icon-192.png",
  "app-icon-512.png",
  "v2-faceplate.css",
  "v2-knobs.css",
  "v2-knobs.js",
  "v2-workspace.js",
  "v2-live.css",
  "v2-reference-analysis.js",
  "v2-303.js",
  "drum-controls.js",
  "v2-command-center.js",
  "v2-command-center.css",
  "song-inspection.css",
  "v2-file-inspection.js",
  "song-inspection-ui.js",
  "v3-retro-hardware.css",
  "song-import.js",
  "song-import-ui.js",
  "v3-tutorial.js",
  "v3-tutorial.css",
  "reference-match.js",
  "reference-match-ui.js",
  "reference-match-ui.css",
  "drum-blocks.js",
  "drum-blocks-ui.js",
  "drum-blocks-ui.css",
  "v4-workspace.js",
  "v4-workspace.css",
  "v4-sound-library-ui.js",
  "v4-sound-library-ui.css",
  "poly-samples.js",
  "voice-state.js",
  "song-import.css",
  "one-file.js",
  "one-file-ui.js",
  "one-file.css",
  "sample-library.js",
  "sample-library-ui.js",
  "sample-library.css",
  "source-sample-match.js",
  "v44-wide-console.css",
  "portable-project.js",
  "portable-project-ui.js",
  "portable-project.css"
]);
const SCOPE = self.registration.scope;
const PREFIX = 'groove-acid-shell:' + SCOPE + ':';
const CACHE = PREFIX + RELEASE;
const URLS = new Map(CORE_ASSETS.map(path => [new URL(path,SCOPE).href,path]));
const INDEX = new URL('index.html',SCOPE).href;

function validType(path, response) {
  const type = (response.headers.get('content-type') || '').toLowerCase().split(';')[0].trim();
  if (path.endsWith('.html')) return type === 'text/html';
  if (path.endsWith('.css')) return type === 'text/css';
  if (path.endsWith('.js')) return /^(text|application)\/(javascript|ecmascript|x-javascript)$/.test(type);
  if (path.endsWith('.svg')) return type === 'image/svg+xml';
  if (path.endsWith('.png')) return type === 'image/png';
  if (path.endsWith('.webmanifest')) return /^(application|text)\/(manifest\+json|json)$/.test(type);
  return false;
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    try {
      // Only local, explicitly enumerated assets. Reject HTML fallback for missing JS.
      for (const [url,path] of URLS) {
        const response = await fetch(url,{cache:'reload',credentials:'same-origin',redirect:'error'});
        if (!response.ok || response.url !== url || !validType(path,response)) {
          throw new Error('Offline shell asset missing or invalid: '+path);
        }
        await cache.put(url,response);
      }
    } catch (error) {
      await caches.delete(CACHE);
      throw error;
    }
    // Never force an update into an open live set; let browser lifecycle activate it.
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
    }
    // No clients.claim() or skipWaiting(); new clients use the complete shell.
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  // No remote/user-supplied/query resources in the offline cache.
  if (url.origin !== new URL(SCOPE).origin || url.search) return;
  const key = event.request.mode === 'navigate' && (url.href===SCOPE || url.href===INDEX)
    ? INDEX : (URLS.has(url.href) ? url.href : null);
  if (!key) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(key);
    if (cached) return cached;
    // Do not partially repopulate a versioned cache. Let the browser use
    // normal online fallback or report missing data if offline.
    try { return await fetch(event.request); }
    catch { return new Response('Offline shell asset unavailable. Reconnect and reload.',{
      status:503,headers:{'content-type':'text/plain; charset=utf-8'}
    }); }
  })());
});
