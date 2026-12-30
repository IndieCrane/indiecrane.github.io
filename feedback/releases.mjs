const projects = {
  "no-thank-you": ["nty-v", "NTY-Steam-CHS.zip"],
  "patient-s-remedy": ["patient-s-v", "Patient-S-Steam-CHS.zip"],
  "catalyst-wake": ["catalyst-wake-v", "Catalyst-Wake-Steam-CHS.zip"],
  "club-suicide": ["club-suicide-v", "ClubSuicide-Steam-CHS.zip"]
};
const repo = "IndieCrane/Chinese-Patches";

export function selectReleases(list) {
  const output = {};
  for (const [page, [prefix, filename]] of Object.entries(projects)) {
    const candidates = list.filter(r => !r.draft && !r.prerelease && r.tag_name?.startsWith(prefix))
      .map(release => ({ release, version: release.tag_name.slice(prefix.length) }))
      .filter(({version}) => /^\d{1,6}(\.\d{1,6}){1,2}$/.test(version));
    candidates.sort((a,b) => {
      const left = a.version.split(".").map(Number), right = b.version.split(".").map(Number);
      return (right[0]-left[0]) || (right[1]-left[1]) || ((right[2]??0)-(left[2]??0));
    });
    let latest, total = 0, complete = true;
    for (const {release, version} of candidates) {
      const root = `https://github.com/${repo}/releases/download/${release.tag_name}/`;
      const available = (release.assets ?? []).filter(a => a.state === "uploaded" &&
        /^[\w.-]+\.zip$/i.test(a.name) && a.browser_download_url === root + a.name);
      const asset = available.find(a => a.name === filename) ?? (available.length === 1 ? available[0] : null);
      const updated = asset?.updated_at?.slice(0,10);
      if (!asset) {
        if (available.length > 1) complete = false; // Ambiguous package; don't publish a partial count.
        continue;
      }
      if (Number.isSafeInteger(asset.download_count) && asset.download_count >= 0) total += asset.download_count;
      else complete = false;
      if (!latest && /^\d{4}-\d{2}-\d{2}$/.test(updated ?? "")) latest = {version, updated, url: asset.browser_download_url};
    }
    if (latest) output[page] = {...latest, ...(complete && Number.isSafeInteger(total) ? {download_total: total} : {})};
  }
  return output;
}

export async function getReleases(request, env) {
  if (new URL(request.url).searchParams.get("project") === "cog-plus") return getToolTotal(request, env);
  const key = new Request(new URL("/__release-cache-v3", request.url));
  const cache = caches.default;
  const cached = await cache.match(key);
  if (cached) {
    const snapshot = await cached.json();
    return [snapshot.data, snapshot.status];
  }
  let data = {}, status = 503;
  try {
    const all = [];
    let complete = false;
    for (let page = 1; page <= 10; page++) {
      const response = await fetch("https://api.github.com/repos/" + repo + "/releases?per_page=100&page=" + page, {
        headers: { "User-Agent": "Crane-Save-File", Accept: "application/vnd.github+json" },
        signal: AbortSignal.timeout(6000)
      });
      if (!response.ok) break;
      const batch = await response.json();
      if (!Array.isArray(batch)) break;
      all.push(...batch);
      if (!/rel="next"/.test(response.headers.get("Link") ?? "")) { complete = true; break; }
    }
    data = selectReleases(all);
    if (!complete) for (const release of Object.values(data)) delete release.download_total;
    if (Object.keys(data).length) status = 200;
  } catch { /* The site retains its embedded release links. */ }
  const fresh = status === 200 && Object.keys(projects).every(page => Number.isSafeInteger(data[page]?.download_total));
  const checked = Date.now();
  if (fresh) for (const info of Object.values(data)) info.checked = checked;
  try {
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS patch_release_cache (id INTEGER PRIMARY KEY, checked INTEGER, payload TEXT)").run();
    if (fresh) {
      await env.DB.prepare("INSERT INTO patch_release_cache VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET checked=excluded.checked,payload=excluded.payload WHERE excluded.checked>patch_release_cache.checked").bind(checked,JSON.stringify(data)).run();
    } else {
      const row = await env.DB.prepare("SELECT payload FROM patch_release_cache WHERE id=1").first();
      if (row) {
        const stored = JSON.parse(row.payload);
        for (const page of Object.keys(projects)) {
          if (stored[page]) data[page] = {...stored[page],stale:true};
        }
        status = 200;
      }
    }
  } catch { /* Browser can still request GitHub directly. */ }
  try { await cache.put(key, Response.json({data, status}, {headers: {"Cache-Control": `public, max-age=${fresh ? 900 : 60}`}})); } catch { /* Keep the API readable if the cache is unavailable. */ }
  return [data, status];
}

async function getToolTotal(request, env) {
  const key = new Request(new URL("/__cog-release-cache-v1", request.url));
  const cache = caches.default;
  const cached = await cache.match(key).catch(() => null);
  if (cached) return [await cached.json(), 200];
  let entry;
  const url = "https://api.github.com/repos/IndieCrane/ChoiceOfGames-Plus/releases?per_page=100";
  try {
    let total = 0;
    const seen = new Set();
    const signal = AbortSignal.timeout(5500);
    async function pages(endpoint, visit) {
      for (let page = 1; page <= 100; page++) {
        const response = await fetch(endpoint + "&page=" + page, {
          headers: { "User-Agent": "Crane-Save-File", Accept: "application/vnd.github+json" }, signal
        });
        if (!response.ok) throw Error("GitHub unavailable");
        const batch = await response.json();
        if (!Array.isArray(batch)) throw Error("Invalid page");
        for (const item of batch) await visit(item);
        if (!/rel="next"/.test(response.headers.get("Link") || "")) return;
      }
      throw Error("Incomplete pagination");
    }
    function count(asset) {
      if (!Number.isSafeInteger(asset.id) || !Number.isSafeInteger(asset.download_count) || asset.download_count < 0) throw Error("Incomplete asset");
      if (seen.has(asset.id)) return;
      seen.add(asset.id);
      total += asset.download_count;
    }
    await pages(url, async release => {
      if (release.draft) return;
      if (!Array.isArray(release.assets)) throw Error("Missing assets");
      if (release.assets.length >= 30 && Number.isSafeInteger(release.id)) {
        await pages(url.split("?")[0] + "/" + release.id + "/assets?per_page=100", count);
      } else release.assets.forEach(count);
    });
    if (seen.size && Number.isSafeInteger(total)) entry = {download_total: total, checked: Date.now()};
  } catch { /* Never store partial totals. */ }
  try {
    const db = env.DB;
    await db.prepare("CREATE TABLE IF NOT EXISTS cog_release_cache (id INTEGER PRIMARY KEY, checked INTEGER, payload TEXT)").run();
    if (entry) {
      await db.prepare("INSERT INTO cog_release_cache VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET checked=excluded.checked,payload=excluded.payload WHERE excluded.checked>cog_release_cache.checked").bind(entry.checked, JSON.stringify(entry)).run();
    } else {
      const row = await db.prepare("SELECT payload FROM cog_release_cache WHERE id=1").first();
      if (row) entry = {...JSON.parse(row.payload), stale: true};
    }
  } catch { /* Keep fresh results available if storage is unavailable. */ }
  if (!entry) return [{error:"unavailable"},503];
  try {
    await cache.put(key,Response.json(entry,{headers:{"Cache-Control":"public, max-age=" + (entry.stale ? 60 : 900)}}));
  } catch {}
  return [entry,200];
}
