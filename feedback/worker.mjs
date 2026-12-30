import { cmsRoute } from "./cms-routes.mjs";
import { getReleases } from "./releases.mjs";
const pages = new Set(["patient-s-remedy", "no-thank-you", "catalyst-wake", "club-suicide"]);
const reactionTargets = new Set([...pages].map(page => "patch:" + page));
const noStore = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };

class BadRequest extends Error {
  constructor(status, code) { super(code); this.status = status; }
}

function text(data, name, max, required = false) {
  const value = data[name] ?? "";
  if (typeof value !== "string" || value.length > max || (required && !value.trim())) throw new BadRequest(400, "invalid");
  return value.trim();
}

function publicText(value) {
  if (/[\w.+-]+@[\w.-]+\.[\w-]+/.test(value)) throw new BadRequest(400, "private_info");
  return value;
}

async function body(request, maximum = 16384) {
  if (request.headers.get("Content-Type")?.split(";")[0] !== "application/json") throw new BadRequest(415, "invalid");
  if (!request.body) throw new BadRequest(400, "invalid");
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let decoded = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.length;
      if (bytes > maximum) {
        await reader.cancel();
        throw new BadRequest(413, "invalid");
      }
      decoded += decoder.decode(value, { stream: true });
    }
    const parsed = JSON.parse(decoded + decoder.decode());
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
    return parsed;
  } catch (error) {
    if (error instanceof BadRequest) throw error;
    throw new BadRequest(400, "invalid");
  } finally { reader.releaseLock(); }
}

function hex(bytes) {
  return Array.from(new Uint8Array(bytes), value => value.toString(16).padStart(2, "0")).join("");
}

function digest(value) {
  return crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
}

async function limit(request, env, action = "comment") {
  const ip = request.headers.get("CF-Connecting-IP");
  if (!ip || !env.RATE_SECRET) throw new BadRequest(503, "server");
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(env.RATE_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const ipKey = hex(await crypto.subtle.sign("HMAC", key, encoder.encode(action + ":" + ip)));
  const now = Math.floor(Date.now() / 1000);
  const minuteBucket = Math.floor(now / 600) * 600;
  const dayBucket = Math.floor(now / 86400) * 86400;
  const increment = (bucket, start, maximum, onlyAfterAllowed = false) => env.DB.prepare(
    `INSERT INTO rate_windows(bucket, started, count) SELECT ?, ?, 1
     WHERE ${onlyAfterAllowed ? "changes() = 1" : "1"}
     ON CONFLICT(bucket, started) DO UPDATE SET count = count + 1
     WHERE count < ? RETURNING count`
  ).bind(bucket, start, maximum);
  if (action !== "comment") {
    const { results } = await increment(ipKey, minuteBucket, action === "login" ? 6 : 15).all();
    if (!results.length) throw new BadRequest(429, "rate");
    return;
  }
  const [personal, daily] = await env.DB.batch([increment(ipKey, minuteBucket, 4), increment("global", dayBucket, 100, true)]);
  if (!personal.results.length || !daily.results.length) throw new BadRequest(429, "rate");
}

// View totals are aggregate-only; no page paths, cookies, or visitor IDs are stored.
function beijingDay(now = Date.now()) {
  return new Date(now + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

async function views(request, env) {
  const now = Date.now();
  const day = beijingDay(now);
  const selection = env.DB.prepare(`SELECT
    COALESCE((SELECT CASE WHEN day=? THEN today ELSE 0 END FROM site_view_totals WHERE id=1),0) AS today,
    COALESCE((SELECT total FROM site_view_totals WHERE id=1),0) AS total`).bind(day);
  if (request.method === "GET") return [await selection.first(), 200];
  if (request.method !== "POST") throw new BadRequest(405, "invalid");
  if (request.headers.get("Origin") !== env.SITE_ORIGIN) throw new BadRequest(403, "origin");
  if (Object.keys(await body(request, 64)).length) throw new BadRequest(400, "invalid");

  // Rotating, secret-keyed IP digest exists only in the rate window table
  // (cleaned by the existing daily cron); no stable visitor identifier.
  const ip = request.headers.get("CF-Connecting-IP");
  if (!ip || !env.RATE_SECRET) throw new BadRequest(503, "server");
  const started = Math.floor(now / 600000) * 600;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(env.RATE_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const bucket = hex(await crypto.subtle.sign("HMAC", key, encoder.encode("views:" + started + ":" + ip)));
  // In the same transaction, reserve a rate-window slot and count only if
  // it succeeded. The daily aggregate cap protects the shared free D1 quota.
  const reserve = env.DB.prepare(`INSERT INTO rate_windows(bucket,started,count)
    VALUES(?,?,1) ON CONFLICT(bucket,started) DO UPDATE SET count=count+1
    WHERE count<60`).bind(bucket, started);
  const add = env.DB.prepare(`INSERT INTO site_view_totals(id,day,today,total)
    SELECT 1,?,1,1 WHERE changes()=1
    ON CONFLICT(id) DO UPDATE SET
      today=CASE WHEN day=excluded.day THEN today+1 ELSE 1 END,
      day=excluded.day, total=total+1
    WHERE day<excluded.day OR (day=excluded.day AND today<20000)`).bind(day);
  const [quota, , totals] = await env.DB.batch([reserve, add, selection]);
  return [totals.results[0], quota.meta.changes ? 200 : 429];
}

async function comments(request, url, env) {
  if (request.method === "GET") {
    const page = url.searchParams.get("page");
    if (!pages.has(page)) throw new BadRequest(404, "missing");
    const { results } = await env.DB.prepare(
      "SELECT id,nickname,body,reply,created FROM comments WHERE page=? AND status='approved' ORDER BY id DESC LIMIT 100"
    ).bind(page).all();
    return [results, 200];
  }
  if (request.method !== "POST") throw new BadRequest(405, "invalid");
  if (request.headers.get("Origin") !== env.SITE_ORIGIN) throw new BadRequest(403, "origin");
  const data = await body(request);
  if (Object.keys(data).some(key => !["page", "nickname", "body", "website"].includes(key))) throw new BadRequest(400, "invalid");
  if (!pages.has(data.page)) throw new BadRequest(404, "missing");
  if (text(data, "website", 100)) throw new BadRequest(400, "invalid");
  const name = publicText(text(data, "nickname", 50, true));
  const comment = publicText(text(data, "body", 2000, true));
  await limit(request, env);
  await env.DB.prepare("INSERT INTO comments(page,nickname,body,created) VALUES(?,?,?,?)")
    .bind(data.page, name, comment, Math.floor(Date.now() / 1000)).run();
  return [{ status: "pending" }, 201];
}

const sessionCookie = "__Host-crane-admin";

async function reactions(request, url, env) {
  const post = request.method === "POST";
  if (!post && request.method !== "GET") throw new BadRequest(405, "invalid");
  if (post && request.headers.get("Origin") !== env.SITE_ORIGIN) throw new BadRequest(403, "origin");
  const data = post ? await body(request) : Object.fromEntries(url.searchParams);
  const { target, visitor, liked } = data;
  if (!reactionTargets.has(target) || !/^[a-f0-9-]{36}$/.test(visitor ?? "") || (post && liked !== true)) {
    throw new BadRequest(400, "invalid");
  }
  const voter = hex(await digest(visitor));
  const selection = env.DB.prepare(`SELECT
    COALESCE((SELECT total FROM reaction_totals WHERE target=?),0) AS total,
    EXISTS(SELECT 1 FROM reactions WHERE target=? AND visitor=?) AS liked`).bind(target, target, voter);
  if (!post) return [await selection.first(), 200];
  await limit(request, env, "reaction");
  const write = env.DB.prepare("INSERT OR IGNORE INTO reactions VALUES(?,?)").bind(target, voter);
  const [, result] = await env.DB.batch([write, selection]);
  return [result.results[0], 200];
}

async function admin(request, url, env) {
  if (["/admin/", "/admin/index.html", "/admin/admin.js", "/admin/admin.css", "/admin/content-font.woff2", "/admin/favicon-32.png", "/admin/studio.html", "/admin/studio", "/admin/studio.js", "/admin/studio.css"].includes(url.pathname) && request.method === "GET") {
    const result = await env.ADMIN_ASSETS.fetch(request);
    const headers = new Headers(result.headers);
    for (const [name, value] of Object.entries(noStore)) headers.set(name, value);
    headers.set("X-Robots-Tag", "noindex");
    if (result.ok && ["/admin/", "/admin/index.html", "/admin/studio.html", "/admin/studio"].includes(url.pathname)) {
      const nonce = hex(crypto.getRandomValues(new Uint8Array(16)));
      const asset = url.pathname.startsWith("/admin/studio") ? "studio" : "admin";
      const [html, css, js] = await Promise.all([
        result.text(),
        env.ADMIN_ASSETS.fetch(new Request(new URL("/admin/"+asset+".css", url))),
        env.ADMIN_ASSETS.fetch(new Request(new URL("/admin/"+asset+".js", url)))
      ]);
      if (!css.ok || !js.ok) throw new BadRequest(503, "server");
      const [awaitedCss, awaitedJs] = await Promise.all([css.text(), js.text()]);
      const page = html
        .replace('<link rel="stylesheet" href="/admin/'+asset+'.css">', () => `<style nonce="${nonce}">${awaitedCss}</style>`)
        .replace('<script defer src="/admin/'+asset+'.js"></script>', "");
      headers.delete("Content-Length");
      headers.delete("ETag");
      headers.set("Content-Security-Policy", `default-src 'self'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; img-src 'self' https: data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'`);
      return new Response(page.replace("</body>", () => `<script nonce="${nonce}">${awaitedJs}</script></body>`), { headers });
    }
    headers.set("Content-Security-Policy", "default-src 'self'; img-src 'self' https: data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'");
    return new Response(result.body, { status: result.status, headers });
  }
  if (request.method === "POST" && request.headers.get("Origin") !== url.origin) throw new BadRequest(403, "origin");
  if (url.pathname === "/admin/api/login" && request.method === "POST") {
    if (!/^[a-f0-9]{64}$/.test(env.ADMIN_KEY_HASH ?? "")) throw new BadRequest(503, "server");
    await limit(request, env, "login");
    const proposed = text(await body(request), "key", 64, true);
    const verified = /^[a-f0-9]{64}$/.test(proposed) &&
      crypto.subtle.timingSafeEqual(await digest(proposed),
        Uint8Array.from(env.ADMIN_KEY_HASH.match(/../g), value => parseInt(value, 16)));
    if (!verified) throw new BadRequest(401, "login");
    const token = hex(crypto.getRandomValues(new Uint8Array(32)));
    await env.DB.prepare("INSERT INTO admin_sessions VALUES(?,?)")
      .bind(hex(await digest(token)), Math.floor(Date.now() / 1000) + 3600).run();
    return Response.json({}, { headers: { ...noStore,
      "Set-Cookie": `${sessionCookie}=${token}; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=3600` } });
  }
  const rawCookie = request.headers.get("Cookie")?.match(/(?:^|;\s*)__Host-crane-admin=([a-f0-9]{64})(?:;|$)/)?.[1];
  if (!rawCookie) throw new BadRequest(401, "login");
  const tokenHash = hex(await digest(rawCookie));
  if (!await env.DB.prepare("SELECT 1 FROM admin_sessions WHERE token_hash=? AND expires>?")
    .bind(tokenHash, Math.floor(Date.now() / 1000)).first()) throw new BadRequest(401, "login");
  if (url.pathname.startsWith("/admin/api/cms/")) return cmsRoute(request,url,env,body);
  if (url.pathname === "/admin/api/logout" && request.method === "POST") {
    await env.DB.prepare("DELETE FROM admin_sessions WHERE token_hash=?").bind(tokenHash).run();
    return Response.json({}, { headers: { ...noStore,
      "Set-Cookie": `${sessionCookie}=; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=0` } });
  }
  if (url.pathname === "/admin/api/comments" && request.method === "GET") {
    const page = url.searchParams.get("page");
    if (page && !pages.has(page)) throw new BadRequest(404, "missing");
    const [list, totals] = await env.DB.batch([
      env.DB.prepare(`SELECT id,page,nickname,body,reply,status,created FROM comments
        WHERE (? IS NULL OR page=?) ORDER BY (status='pending') DESC,id DESC LIMIT 200`).bind(page, page),
      env.DB.prepare("SELECT count(*) FILTER (WHERE status='pending') AS pending, count(*) FILTER (WHERE status='pending' OR reply='') AS unprocessed FROM comments").bind()
    ]);
    return Response.json({ entries: list.results, ...totals.results[0] }, { headers: noStore });
  }
  const match = url.pathname.match(/^\/admin\/api\/moderate\/(\d{1,12})$/);
  if (!match) throw new BadRequest(404, "missing");
  const id = Number(match[1]);
  if (request.method !== "POST") throw new BadRequest(405, "invalid");
  const { action, ...data } = await body(request);
  let result;
  if (action === "delete") result = await env.DB.prepare("DELETE FROM comments WHERE id=?").bind(id).run();
  else if (action === "approve" || action === "hide") {
    result = await env.DB.prepare("UPDATE comments SET status=? WHERE id=?")
      .bind(action === "approve" ? "approved" : "pending", id).run();
  } else if (action === "reply") {
    const reply = publicText(text(data, "reply", 2000, true));
    result = await env.DB.prepare("UPDATE comments SET reply=? WHERE id=? AND status='approved'").bind(reply, id).run();
    if (!result.meta.changes) throw new BadRequest(409, "pending");
  } else throw new BadRequest(400, "invalid");
  if (!result.meta.changes) throw new BadRequest(404, "missing");
  return Response.json({}, { headers: noStore });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const headers = new Headers(noStore);
    headers.set("Vary", "Origin");
    const siteOrigin = request.headers.get("Origin") === env.SITE_ORIGIN;
    const routes = new Set(["/api/comments", "/api/reactions", "/api/releases", "/api/views"]);
    if (siteOrigin && routes.has(url.pathname)) headers.set("Access-Control-Allow-Origin", env.SITE_ORIGIN);
    try {
      if (url.pathname.startsWith("/admin/")) return await admin(request, url, env);
      if (!routes.has(url.pathname)) throw new BadRequest(404, "missing");
      if (request.method === "OPTIONS") {
        if (!siteOrigin) throw new BadRequest(403, "origin");
        headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
        headers.set("Access-Control-Allow-Headers", "Content-Type");
        return new Response(null, { status: 204, headers });
      }
      if (url.pathname === "/api/releases" && request.method !== "GET") throw new BadRequest(405, "invalid");
      const [result, status] = url.pathname === "/api/releases" ? await getReleases(request, env)
        : url.pathname === "/api/views" ? await views(request, env)
        : url.pathname === "/api/reactions" ? await reactions(request, url, env)
        : await comments(request, url, env);
      return Response.json(result, { status, headers });
    } catch (error) {
      return Response.json({ error: error instanceof BadRequest ? error.message : "server" },
        { status: error instanceof BadRequest ? error.status : 500, headers });
    }
  },
  async scheduled(_event, env) {
    const now = Math.floor(Date.now() / 1000);
    await env.DB.batch([
      env.DB.prepare("DELETE FROM rate_windows WHERE started < ?").bind(now - 172800),
      env.DB.prepare("DELETE FROM admin_sessions WHERE expires <= ?").bind(now)
    ]);
  }
};
