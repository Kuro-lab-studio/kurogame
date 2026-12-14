const KURO_LAB_ORIGIN = "https://kurolab.cc.cd";
const KURO_GAME_API_ORIGIN = "https://api.kurogame.cc.cd";

function isKuroLabApiPath(pathname) {
  return pathname === "/api" || pathname.startsWith("/api/");
}

function isKuroGameApiPath(pathname) {
  return ["/api/kuro-d1", "/api/kuro-economy", "/api/online-room"].some(
    prefix => pathname === prefix || pathname.startsWith(prefix + "/")
  );
}

export async function onRequest(context) {
  const { request, next } = context;
  const incoming = new URL(request.url);

  if (!isKuroLabApiPath(incoming.pathname)) {
    return next();
  }

  // Game D1, economy, and online-room APIs run in the kurogame account.
  // Shared KURO Lab account/SNS API routes remain on the existing gateway.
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
