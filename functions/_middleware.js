const KURO_LAB_ORIGIN = "https://kurolab.cc.cd";

function isKuroLabApiPath(pathname) {
  return pathname === "/api" || pathname.startsWith("/api/");
}

export async function onRequest(context) {
  const { request, next } = context;
  const incoming = new URL(request.url);

  // Game UI is hosted by this repository; the account, D1 and shared KURO
  // gateway APIs remain on KURO Lab during the staged repository migration.
  if (!isKuroLabApiPath(incoming.pathname)) {
    return next();
  }

  const upstreamUrl = new URL(incoming.pathname + incoming.search, KURO_LAB_ORIGIN);
  const headers = new Headers(request.headers);

  // KURO Lab's existing gateway deliberately accepts only its canonical
  // origins. This server-side same-account proxy keeps browser requests
  // same-origin on kurogame.cc.cd while preserving the existing API contract.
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
  responseHeaders.set("X-KURO-API-Proxy", "kurolab");

  // Redirects produced by the old game portal should return to the new
  // independent host rather than sending players back to /games on KURO Lab.
  const location = responseHeaders.get("Location");
  if (location) {
    try {
      const redirectUrl = new URL(location, KURO_LAB_ORIGIN);
      if (redirectUrl.origin === KURO_LAB_ORIGIN && redirectUrl.pathname.startsWith("/games/")) {
        redirectUrl.hostname = incoming.hostname;
        responseHeaders.set("Location", redirectUrl.toString());
      }
    } catch {
      // Preserve an opaque/relative Location header unchanged.
    }
  }

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });
}
