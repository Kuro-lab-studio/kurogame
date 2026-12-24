import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const launcher = readFileSync(new URL("../games/play/launcher.js", import.meta.url), "utf8");
const studio = readFileSync(new URL("../game-studio/code-core-v4.js", import.meta.url), "utf8");
const studioPage = readFileSync(new URL("../game-studio/code-v5.html", import.meta.url), "utf8");

function sourceBlock(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  assert.notEqual(start, -1, "start marker was not found: " + startMarker);
  const end = source.indexOf(endMarker, start);
  assert.notEqual(end, -1, "end marker was not found: " + endMarker);
  return source.slice(start, end);
}

function makeModuleChecker(source, endMarker) {
  const block = sourceBlock(source, "function kuroNeedsModuleScript", endMarker);
  const context = {};
  vm.runInNewContext(block + "\nglobalThis.checkModule = kuroNeedsModuleScript;", context);
  return context.checkModule;
}

const moduleChecks = [
  ["launcher", makeModuleChecker(launcher, "const KURO_CLOUDFLARE_TRANSPORT")],
  ["studio", makeModuleChecker(studio, "function makeDocument")]
];

for (const [name, check] of moduleChecks) {
  test(name + ": only actual module syntax uses module mode", () => {
    assert.equal(check("async function load(){ await fetch('/data'); }"), false);
    assert.equal(check("const load = async () => { await fetch('/data'); };"), false);
    assert.equal(check("const load = async () => await fetch('/data');"), false);
    assert.equal(check('const title = "await"; // await is not top-level code'), false);
    assert.equal(check("const result = await fetch('/data');"), true);
    assert.equal(check("if (ready) { await fetch('/data'); }"), true);
    assert.equal(check('import { createClient } from "pkg";'), true);
    assert.equal(check('const packagePromise = import("pkg");'), false);
    assert.equal(check("/* @kuro-module */\nwindow.gameReady = true;"), true);
  });
}

test("runtime injection preserves the original head setup order", () => {
  const start = launcher.indexOf("function kuroInsertGameRuntimeMarkup");
  const end = launcher.indexOf("function startKuroGameActivity", start);
  assert.ok(start >= 0 && end > start);
  const context = {};
  vm.runInNewContext(
    launcher.slice(start, end) + "\nglobalThis.injectRuntime = kuroInsertGameRuntimeMarkup;",
    context
  );
  const original = '<!doctype html><html><head><meta name="viewport"><style>body{background:red}</style></head><body><main>game</main></body></html>';
  const result = context.injectRuntime(original, "<script>window.runtimeReady=true;</script>");
  assert.ok(result.indexOf('<meta name="viewport">') < result.indexOf("<script>"));
  assert.ok(result.indexOf("<style>") < result.indexOf("<script>"));
  assert.ok(result.indexOf("</head>") > result.indexOf("<script>"));
  assert.ok(result.includes("<main>game</main>"));
});

test("sandbox storage bridge supports localStorage and sessionStorage", () => {
  const bridgeBlock = sourceBlock(
    launcher,
    "const KURO_GAME_FRAME_STORAGE_PREFIX",
    "kuroGameAuthClient.auth.onAuthStateChange"
  );
  const backing = new Map();
  function makeHostStorage() {
    return {
      getItem(key) { return backing.has(key) ? backing.get(key) : null; },
      setItem(key, value) { backing.set(String(key), String(value)); },
      removeItem(key) { backing.delete(String(key)); },
      key(index) { return [...backing.keys()][index] ?? null; },
      get length() { return backing.size; }
    };
  }

  const gameId = "test-game-id";
  const hostWindow = { localStorage: makeHostStorage(), sessionStorage: makeHostStorage() };
  const hostContext = { window: hostWindow };
  vm.runInNewContext(
    bridgeBlock + "\nglobalThis.buildStorageBridge = kuroBuildGameFrameStorageBridge;",
    hostContext
  );

  hostWindow.localStorage.setItem(
    "kuro_game_frame_storage_v1:" + gameId,
    JSON.stringify({ existing: "saved-value" })
  );
  const bridgeHtml = hostContext.buildStorageBridge(gameId);
  const script = bridgeHtml.replace(/^<script>/, "").replace(/<\/script>$/, "");
  const messages = [];
  const frameWindow = {};
  vm.runInNewContext(script, {
    window: frameWindow,
    parent: { postMessage(message) { messages.push(message); } },
    DOMException
  });

  assert.equal(frameWindow.localStorage.getItem("existing"), "saved-value");
  frameWindow.localStorage.setItem("score", "42");
  frameWindow.localStorage.theme = "dark";
  assert.equal(frameWindow.localStorage.getItem("score"), "42");
  assert.equal(frameWindow.localStorage.theme, "dark");
  assert.equal(frameWindow.localStorage.length, 3);
  assert.equal(frameWindow.localStorage.key(1), "score");

  frameWindow.sessionStorage.setItem("round", "2");
  assert.equal(frameWindow.sessionStorage.getItem("round"), "2");
  frameWindow.localStorage.removeItem("score");
  assert.equal(frameWindow.localStorage.getItem("score"), null);

  assert.deepEqual(
    messages.map(message => [message.gameId, message.storageType, message.action]),
    [
      [gameId, "local", "set"],
      [gameId, "local", "set"],
      [gameId, "session", "set"],
      [gameId, "local", "remove"]
    ]
  );
});


test("PC launcher removes mobile-only visual overrides without losing UNON state behavior", () => {
  const start = launcher.indexOf("function kuroPreparePcGameHtml");
  const end = launcher.indexOf("function startKuroGameActivity", start);
  assert.ok(start >= 0 && end > start);
  const context = {};
  vm.runInNewContext(
    launcher.slice(start, end) + "\nglobalThis.preparePcHtml = kuroPreparePcGameHtml;",
    context
  );
  const prime = '<html><head><style id="base">#timeBar::before{width:var(--bar)}</style><style id="kuro-mobile-layout-patch">#timeBar{background:linear-gradient(red,blue)}</style></head><body></body></html>';
  const primeResult = context.preparePcHtml(prime);
  assert.ok(primeResult.includes('id="base"'));
  assert.ok(!primeResult.includes('kuro-mobile-layout-patch'));
  const unon = '<html><head><style id="kuro-mobile-screen-state">#gameRoot{display:none}</style><style id="kuro-mobile-uno-layout">#setup{flex-direction:column}#overlay[style*=flex]{display:grid!important}</style></head><body></body></html>';
  const unonResult = context.preparePcHtml(unon);
  assert.ok(unonResult.includes('#gameRoot{display:none}'));
  assert.ok(!unonResult.includes('#setup{flex-direction:column}'));
  assert.ok(unonResult.includes('#overlay[style*=flex]{display:grid!important}'));
  const world = '<html><head></head><body><div id="stick"></div><button id="jump"></button></body></html>';
  const worldResult = context.preparePcHtml(world);
  assert.ok(worldResult.includes('kuro-pc-controls-layout'));
  assert.ok(worldResult.includes('@media (hover: hover) and (pointer: fine)'));
});

test("D1 AI opponent runtime returns a properly closed script element", () => {
  const block = sourceBlock(
    launcher,
    "function kuroBuildD1AiOpponentRuntime",
    "function startKuroGameActivity"
  );
  const context = {};
  vm.runInNewContext(
    block + "\nglobalThis.buildAiRuntime = kuroBuildD1AiOpponentRuntime;",
    context
  );
  const html = context.buildAiRuntime("4ccccb72-d5db-4098-a7d4-1c28a0755e7b");
  assert.ok(html.startsWith("<script>"));
  assert.ok(html.endsWith("</script>"));
  assert.equal(html.slice(-9), "</script>");
});


test("Three.js global runtime is injected before FPS code executes", () => {
  const helperBlock = sourceBlock(
    launcher,
    "function kuroEnsureThreeRuntime",
    "function kuroPreparePcGameHtml"
  );
  const context = {};
  vm.runInNewContext(
    helperBlock + "\nglobalThis.ensureThreeRuntime = kuroEnsureThreeRuntime;",
    context
  );
  const html = '<!doctype html><html><head><style>body{margin:0}</style></head><body><canvas id="c"></canvas></body></html>';
  const gameJs = "if (typeof THREE === 'undefined') throw new Error('missing'); new THREE.WebGLRenderer();";
  const result = context.ensureThreeRuntime(html, gameJs);
  const scriptPosition = result.indexOf("https://cdn.jsdelivr.net/npm/three@0.149.0/build/three.min.js");
  assert.ok(scriptPosition >= 0, "Three.js CDN script should be injected");
  assert.ok(scriptPosition < result.indexOf("</head>"), "Three.js must load in the head before game scripts");
  assert.ok(result.indexOf("<style>") < scriptPosition, "Existing head markup must be preserved");
  const duplicateCheck = context.ensureThreeRuntime(result, gameJs);
  assert.equal((duplicateCheck.match(/three@0\.149\.0\/build\/three\.min\.js/g) || []).length, 1);
  assert.equal(context.ensureThreeRuntime(html, "console.log('plain game');"), html);
});

test("FPS runtime and editor previews receive Three.js and Pointer Lock permissions", () => {
  assert.match(launcher, /allow-scripts allow-forms allow-modals allow-pointer-lock/);
  assert.ok(launcher.includes('frame.setAttribute("allow","autoplay; fullscreen")'));
  assert.doesNotMatch(launcher, /allow="autoplay; fullscreen; pointer-lock"/);
  assert.match(studioPage, /sandbox="allow-scripts allow-modals allow-pointer-lock"/);
  assert.match(studioPage, /allow="autoplay; fullscreen"/);
  assert.doesNotMatch(studioPage, /allow="autoplay; fullscreen; pointer-lock"/);
  const publishedHtml = readFileSync(new URL("../game-source/published/fps-v23--804a2b62-28e5-4e4a-a60e-f6c0386e819b/index.html", import.meta.url), "utf8");
  const fpsJs = readFileSync(new URL("../game-source/published/fps-v23--804a2b62-28e5-4e4a-a60e-f6c0386e819b/shared.js", import.meta.url), "utf8");
  assert.match(publishedHtml, /three@0\.149\.0\/build\/three\.min\.js/);
  assert.match(fpsJs, /new THREE\.WebGLRenderer/);
  assert.match(fpsJs, /requestPointerLock/);
});

test("Studio core injects Three.js for projects using the global THREE namespace", () => {
  const helperBlock = sourceBlock(
    studio,
    "function kuroEnsureThreeRuntime",
    "function kuroNeedsModuleScript"
  );
  const context = {};
  vm.runInNewContext(
    helperBlock + "\nglobalThis.ensureThreeRuntime = kuroEnsureThreeRuntime;",
    context
  );
  const html = "<html><head></head><body><canvas></canvas></body></html>";
  const result = context.ensureThreeRuntime(html, "new THREE.WebGLRenderer();");
  assert.ok(result.indexOf("three@0.160.0/build/three.min.js") < result.indexOf("</head>"));
});

test("FPS sniper scope overlay cannot block touch controls and mobile ADS can be toggled off", () => {
  const html = readFileSync(new URL("../game-source/published/fps-v23--804a2b62-28e5-4e4a-a60e-f6c0386e819b/index.html", import.meta.url), "utf8");
  const fpsJs = readFileSync(new URL("../game-source/published/fps-v23--804a2b62-28e5-4e4a-a60e-f6c0386e819b/shared.js", import.meta.url), "utf8");
  assert.ok(html.includes("#scope { position: absolute; inset: 0; pointer-events: none;"));

  const toggleBlock = sourceBlock(fpsJs, "function setTouchAds", "function resetTouch");
  const classes = new Set();
  const button = {
    attributes: {},
    classList: {
      toggle(name, enabled) {
        if (enabled) classes.add(name);
        else classes.delete(name);
      }
    },
    setAttribute(name, value) { this.attributes[name] = value; }
  };
  const context = { mouse: { right: false }, $: () => button };
  vm.runInNewContext(toggleBlock + "; globalThis.setTouchAds = setTouchAds;", context);

  context.setTouchAds(true);
  assert.equal(context.mouse.right, true);
  assert.equal(classes.has("on"), true);
  assert.equal(button.attributes["aria-pressed"], "true");
  assert.equal(button.attributes["aria-label"], "構え解除");

  context.setTouchAds(false);
  assert.equal(context.mouse.right, false);
  assert.equal(classes.has("on"), false);
  assert.equal(button.attributes["aria-pressed"], "false");
  assert.equal(button.attributes["aria-label"], "構え");
  assert.ok(fpsJs.includes("tapBtn('tAds', function () { setTouchAds(!mouse.right); });"));
  const resetBlock = sourceBlock(fpsJs, "function resetTouch", "tpad.addEventListener('pointerdown'");
  assert.ok(resetBlock.includes("setTouchAds(false)"));
});

test("published Block FPS receives a scoped mobile sniper touch-layer patch", () => {
  const patchBlock = sourceBlock(launcher, "function kuroPatchBlockFpsTouch", "function kuroPreparePcGameHtml");
  const context = {};
  vm.runInNewContext(patchBlock + "; globalThis.patch = kuroPatchBlockFpsTouch;", context);
  const gameId = "804a2b62-28e5-4e4a-a60e-f6c0386e819b";
  const html = '<html><head><style>#scope{position:absolute;inset:0}</style></head><body><div id="scope"></div></body></html>';
  const patched = context.patch(html, gameId);
  assert.ok(patched.includes("rgba(0,0,0,0) 0 40vmin"));
  assert.ok(patched.includes("rgba(0,0,0,.58) 41vmin"));
  assert.ok(patched.includes("width:80vmin!important"));
  assert.ok(patched.includes("pointer-events:none!important"));
  assert.equal((patched.match(/kuro-fps-sniper-scope-fix-v2/g) || []).length, 1);
  assert.equal(context.patch(patched, gameId), patched);
  assert.equal(context.patch(html, "another-game-id"), html);
  assert.ok(launcher.includes("selectedGameHtml=kuroPatchBlockFpsTouch(selectedGameHtml,id);"));
});
test("Block FPS sniper scope keeps the center transparent and dims only the outside", () => {
  const patchBlock = sourceBlock(launcher, "function kuroPatchBlockFpsTouch", "function kuroPreparePcGameHtml");
  const context = {};
  vm.runInNewContext(patchBlock + "; globalThis.patch = kuroPatchBlockFpsTouch;", context);
  const gameId = "804a2b62-28e5-4e4a-a60e-f6c0386e819b";
  const html = '<html><head></head><body><div id="scope"></div></body></html>';
  const patched = context.patch(html, gameId);
  assert.ok(patched.includes("radial-gradient(circle at center,rgba(0,0,0,0) 0 40vmin,rgba(0,0,0,.10) 40.6vmin,rgba(0,0,0,.58) 41vmin)"));
  assert.ok(patched.includes("rgba(255,255,255,.88)"));
  assert.ok(patched.includes("width:80vmin!important"));
  assert.equal(context.patch(patched, gameId), patched);
});
