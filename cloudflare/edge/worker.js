// Cloudflare Worker "pumpmap-edge", route <app hostname>/* (pumpmap.app/* for now)
//
// The app's front door. One hostname for everything, so the PWA and its API share an origin
// (no CORS) and the Lambda behind it is only reachable through here:
//
//   /api/*   -> the API's Lambda Function URL, with the X-Origin-Verify secret (the API refuses
//               requests without it) and the visitor's IP as X-Client-IP (for the sign-in rate
//               limit; anything a browser sent under that name is overwritten).
//   anything else -> the built PWA in S3 (the bucket only answers Cloudflare's addresses). App
//               routes like /exercise/56 aren't files, so they get index.html and the Vue router
//               takes over.
//
// Settings (dashboard: Workers & Pages > pumpmap-edge > Settings > Variables and Secrets):
//   API_ORIGIN     plain text  the Function URL, e.g. https://abc.lambda-url.us-west-2.on.aws/
//   SITE_ORIGIN    plain text  the bucket's website endpoint (web stack output WebsiteOrigin)
//   ORIGIN_SECRET  secret      the same value as the api stack's OriginSecret parameter
//
// It also limits PumpMap to North America (US, Canada, Mexico) for now, like Setups.Bike, until
// the privacy work covers GDPR and other countries' rules: anyone else gets a short page saying
// so (see geoBlock).
//
// Deploy: paste this file into the Worker in the Cloudflare dashboard and click Deploy.

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Strict-Transport-Security": "max-age=31536000",
};

// --- North America only (Grant, 2026-12-03) ---------------------------------------------------
// To lift it: set GEO_LIMIT to false and deploy. The Privacy Policy and Terms say the app is
// offered in these countries only, so change them in the same change.
const GEO_LIMIT = true;
const ALLOWED_COUNTRIES = new Set(["US", "CA", "MX"]);
// Served to everyone: the legal pages, robots.txt and the files the blocked page and link
// previews use. Stripe's webhook calls come from Stripe's servers, wherever they are, and must
// always get through, or a payment wouldn't switch Pro on; /api/health is for uptime checks.
const OPEN_PATHS =
  /^\/(legal(\/|$)|robots\.txt$|favicon\.(svg|ico)$|og-image\.png$|apple-touch-icon|api\/billing\/webhook$|api\/health$)/;
// Search and link-preview crawlers, from any country, so search listings and shared links keep
// working. A user agent can be faked, but that only gets someone what a VPN would; the point is
// to show the service isn't offered outside North America.
const CRAWLERS =
  /googlebot|google-inspectiontool|bingbot|duckduckbot|applebot|facebookexternalhit|facebot|twitterbot|slackbot|discordbot|linkedinbot|whatsapp|telegrambot|pinterest|redditbot|embedly/i;

/** The refusal for a visitor outside North America, or null to carry on. request.cf.country is
 *  Cloudflare's guess from the IP; when it's missing (tests) or unknown ("XX") the visitor is let
 *  through rather than wrongly refused. Tor ("T1") counts as outside. */
export function geoBlock(request, url) {
  if (!GEO_LIMIT) return null;
  const country = ((request.cf && request.cf.country) || "").toUpperCase();
  if (!country || country === "XX" || ALLOWED_COUNTRIES.has(country)) return null;
  if (OPEN_PATHS.test(url.pathname)) return null;
  if (CRAWLERS.test(request.headers.get("user-agent") || "")) return null;
  console.log("geo blocked", country);
  const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex", ...SECURITY_HEADERS };
  if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
    return json({ detail: "PumpMap isn't available in your country yet." }, 403);
  }
  return new Response(BLOCKED_PAGE, {
    status: 403,
    headers: { "Content-Type": "text/html; charset=utf-8", ...headers },
  });
}

// Self-contained, in the app's colors (docs/STYLE_GUIDE.md), dark and light.
const BLOCKED_PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta name="color-scheme" content="dark light">
<title>PumpMap isn't available in your country yet</title>
<style>
  :root { --bg: #14161a; --text: #f2f3f5; --muted: #9aa1ad; --accent: #ff7a1a; }
  @media (prefers-color-scheme: light) {
    :root { --bg: #f5f6f8; --text: #15171b; --muted: #5d6573; --accent: #e85f00; }
  }
  body { margin: 0; background: var(--bg); color: var(--text);
    font: 17px/1.6 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  main { max-width: 480px; margin: 0 auto; padding: 48px 16px; }
  img { width: 56px; height: 56px; }
  h1 { font-size: 1.5rem; line-height: 1.25; margin: 16px 0 12px; }
  p { margin: 0 0 12px; }
  .muted { color: var(--muted); font-size: 0.9rem; }
  a { color: var(--accent); }
</style>
</head>
<body>
<main>
  <img src="/favicon.svg" alt="PumpMap">
  <h1>PumpMap isn't available in your country yet</h1>
  <p>For now PumpMap is only open in the United States, Canada and Mexico. We'd like to bring it
  to more places.</p>
  <p class="muted">In one of those countries and seeing this (on a VPN, for example)? Turn the VPN
  off and reload. <a href="/legal/privacy/">Privacy Policy</a></p>
</main>
</body>
</html>`;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.protocol === "http:") {
      url.protocol = "https:";
      return Response.redirect(url.toString(), 301);
    }
    const blocked = geoBlock(request, url);
    if (blocked) return blocked;
    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      return proxyApi(request, url, env);
    }
    return serveSite(request, url, env);
  },
};

async function proxyApi(request, url, env) {
  if (!env.API_ORIGIN || !env.ORIGIN_SECRET) {
    return json({ detail: "API not configured" }, 503);
  }
  const target = new URL(url.pathname + url.search, env.API_ORIGIN);
  const headers = new Headers(request.headers);
  headers.set("X-Origin-Verify", env.ORIGIN_SECRET);
  headers.set("X-Client-IP", request.headers.get("CF-Connecting-IP") || "");
  const hasBody = !["GET", "HEAD"].includes(request.method);
  try {
    return await fetch(target, {
      method: request.method,
      headers,
      body: hasBody ? request.body : undefined,
      redirect: "manual",
    });
  } catch {
    return json({ detail: "Can't reach the API right now. Try again in a moment." }, 502);
  }
}

async function serveSite(request, url, env) {
  if (!["GET", "HEAD"].includes(request.method)) {
    return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  const origin = env.SITE_ORIGIN.replace(/\/$/, "");
  let res = await fetch(origin + url.pathname, { method: request.method });
  // Not a file: an app route (no extension in the last path segment) gets the app shell.
  const lastSegment = url.pathname.split("/").pop() || "";
  if (res.status === 404 && !lastSegment.includes(".")) {
    res = await fetch(origin + "/index.html", { method: request.method });
  }
  const out = new Response(res.body, res);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) out.headers.set(name, value);
  // Only the hashed build files under /assets/ may be cached. Everything else (index.html, the
  // service worker, the manifest, icons) must be revalidated, or app updates get stuck on
  // phones. Set here because the zone's Browser Cache TTL otherwise replaces S3's no-cache.
  if (!url.pathname.startsWith("/assets/")) out.headers.set("Cache-Control", "no-cache");
  return out;
}

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...SECURITY_HEADERS },
  });
}
