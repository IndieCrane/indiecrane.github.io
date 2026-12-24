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
    for (const {release, version} of candidates) {
      const root = `https://github.com/${repo}/releases/download/${release.tag_name}/`;
      const available = (release.assets ?? []).filter(a => a.state === "uploaded" &&
        /^[\w.-]+\.zip$/i.test(a.name) && a.browser_download_url === root + a.name);
      const asset = available.find(a => a.name === filename) ?? (available.length === 1 ? available[0] : null);
      const updated = asset?.updated_at?.slice(0,10);
      if (asset && /^\d{4}-\d{2}-\d{2}$/.test(updated ?? "")) {
        output[page] = { version, updated, url: asset.browser_download_url };
        break;
      }
    }
  }
  return output;
}

export async function getReleases(request) {
  const key = new Request(new URL("/__release-cache-v1", request.url));
  const cache = caches.default;
  const cached = await cache.match(key);
  if (cached) {
    const snapshot = await cached.json();
    return [snapshot.data, snapshot.status];
  }
  let data = {}, status = 503;
  try {
    const response = await fetch("https://api.github.com/repos/" + repo + "/releases?per_page=100", {
      headers: { "User-Agent": "Crane-Save-File", Accept: "application/vnd.github+json" },
      signal: AbortSignal.timeout(6000)
    });
    if (response.ok) {
      data = selectReleases(await response.json());
      if (Object.keys(data).length) status = 200;
    }
  } catch { /* The site retains its embedded release links. */ }
  try { await cache.put(key, Response.json({data, status}, {headers: {"Cache-Control": `public, max-age=${status === 200 ? 900 : 60}`}})); } catch { /* Keep the API readable if the cache is unavailable. */ }
  return [data, status];
}
