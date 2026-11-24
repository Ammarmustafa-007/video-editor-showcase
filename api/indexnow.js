/**
 * Automatic search-engine push (no one has to do anything).
 *
 * Vercel runs this once a day (see "crons" in vercel.json). It reads the site's own sitemap and hands every page to
 * IndexNow, which Bing, Yandex, Seznam and Naver share, so new or changed pages are re-crawled within hours.
 * Google reads the same sitemap on its own through Search Console.
 *
 * Only Vercel's scheduler may run it (its user agent, or the CRON_SECRET bearer when that variable is set);
 * anyone else gets 404. It sends only this site's own addresses and the public key file it serves.
 */
const SITE = "https://artbyqureshi.me";

const reply = (body, status) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

export async function GET(req) {
  const secret = process.env.CRON_SECRET || "";
  const auth = req.headers.get("authorization") || "";
  const ua = req.headers.get("user-agent") || "";
  const ok = secret ? auth === `Bearer ${secret}` : /vercel-cron/i.test(ua);
  if (!ok) return reply({ detail: "Not found" }, 404);
  try {
    const xml = await (await fetch(`${SITE}/sitemap.xml`, { cache: "no-store" })).text();
    const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).filter((u) => u.startsWith(SITE + "/")).slice(0, 500);
    const html = await (await fetch(`${SITE}/`, { cache: "no-store" })).text();
    const key = (html.match(/name="indexnow-key" content="([a-f0-9]{16,64})"/) || [])[1];
    if (!key || !urls.length) return reply({ detail: "No key or no pages yet" }, 200);
    const r = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host: new URL(SITE).host, key, keyLocation: `${SITE}/${key}.txt`, urlList: urls }),
    });
    return reply({ sent: urls.length, indexnow: r.status }, 200);
  } catch (e) {
    return reply({ detail: "Push failed this time, it runs again tomorrow" }, 200);
  }
}
