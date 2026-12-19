const KURO_LAB_ORIGIN = "https://kurolab.cc.cd";
const KURO_GAME_API_ORIGIN = "https://api.kurogame.cc.cd";

const CREDIT_CSS = '<link rel="stylesheet" href="/assets/css/kuro-development-credit.css?v=20261219">';
const CREDIT_MARKUP = "<footer class=\"kuro-development-credit\">\n  <span>開発元：<strong>KUROLAB</strong></span>\n  <a href=\"https://kurolab.cc.cd/about/\" aria-label=\"KUROLABの開発元・サービス情報\">KUROLABについて</a>\n</footer>";

function isKuroLabApiPath(pathname) {
  return pathname === "/api" || pathname.startsWith("/api/");
}

// KURO MARKET stays on KURO Lab until its active D1/Turso data has been
// verified and copied. Its target D1 is currently empty.
const KURO_GAME_API_PREFIXES = [
  "/api/kuro-d1",
  "/api/kuro-economy",
  "/api/online-room",
  "/api/kuro-auth",
  "/api/kuro-storage-relay",
  "/api/migration"
];

// Keep endpoints that still require secrets held only by the shared KURO Lab
// Worker on that gateway until their credentials are provisioned in kurogame.
const KURO_LAB_SECRET_DEPENDENCIES = new Set([
  "/api/kuro-d1/push",
  "/api/turnstile/verify",
  "/api/web-search",
  "/api/kuro-sns-notifications"
]);

function isKuroGameApiPath(pathname) {
  if (KURO_LAB_SECRET_DEPENDENCIES.has(pathname)) return false;
  return KURO_GAME_API_PREFIXES.some(
    prefix => pathname === prefix || pathname.startsWith(prefix + "/")
  );
}

function addDeveloperCredit(response, request, pathname) {
  if (request.method !== "GET") return response;
  if (response.status < 200 || response.status >= 400) return response;
  if (!(response.headers.get("content-type") || "").toLowerCase().includes("text/html")) return response;
  // Published games are isolated content; keep their game canvas untouched.
  if (pathname.startsWith("/game-source/published/")) return response;

  return new HTMLRewriter()
    .on("head", {
      element(element) {
        element.append(CREDIT_CSS, { html: true });
      }
    })
    .on("body", {
      element(element) {
        element.append(CREDIT_MARKUP, { html: true });
      }
    })
    .transform(response);
}

export async function onRequest(context) {
  const { request, next } = context;
  const incoming = new URL(request.url);

  if (!isKuroLabApiPath(incoming.pathname)) {
    const response = await next();
    return addDeveloperCredit(response, request, incoming.pathname);
  }

  // Game D1, economy, account-gate, storage, and migration APIs run in
  // the kurogame account. Secret-dependent adapters remain on the shared gateway
  // until their credentials are provisioned in kurogame.
  const gameApi = isKuroGameApiPath(incoming.pathname);
  const upstreamOrigin = gameApi ? KURO_GAME_API_ORIGIN : KURO_LAB_ORIGIN;
  const upstreamUrl = new URL(incoming.pathname + incoming.search, upstreamOrigin);
  const headers = new Headers(request.headers);

  // Preserve the legacy gateway's accepted origin contract for the staged
  // server-side API proxy. Browser requests remain same-origin on kurogame.cc.cd.
  headers.set("Origin", KURO_LAB_ORIGIN);
  headers.set("Referer", KURO_LAB_ORIGIN + "/");
  headers.delete("host");

  const init = {
    method: request.method,
    headers,
    redirect: "manual",
  };
  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = request.body;
  }

  const upstream = await fetch(new Request(upstreamUrl.toString(), init));
  const responseHeaders = new Headers(upstream.headers);
  responseHeaders.set("X-KURO-API-Proxy", gameApi ? "kurogame" : "kurolab");

  const location = responseHeaders.get("Location");
  if (location) {
    try {
      const redirectUrl = new URL(location, upstreamOrigin);
      if (redirectUrl.pathname.startsWith("/games/") &&
          (redirectUrl.hostname === "kurolab.cc.cd" || redirectUrl.hostname === "api.kurogame.cc.cd")) {
        redirectUrl.hostname = incoming.hostname;
        responseHeaders.set("Location", redirectUrl.toString());
      }
    } catch {
      // Preserve opaque or relative Location headers unchanged.
    }
  }

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });
}
