// Vores egen oversigt over svar. På den rigtige side kræver den koden i den hemmelige Netlify-indstilling VAGT_KODE.
import { createHash, timingSafeEqual } from "node:crypto";
import { STATUS, GRUNDE, DAG, lager, liste, iBundter, json, egenSide, laes, statusser } from "../lib/lager.mjs";

const sha = (x) => createHash("sha256").update(x).digest();
// Prøver har kun testsvar og ligger bag Netlifys login. Alt andet end en prøve er lukket uden kode.
const adgang = (req, context) => {
  if (context.deploy?.context === "deploy-preview") return 200;
  const kode = process.env.VAGT_KODE ?? "";
  if (kode.length < 16) return 503;
  return timingSafeEqual(sha(req.headers.get("x-vagt") ?? ""), sha(kode)) ? 200 : 401;
};

export default async (req, context) => {
  try {
    const ja = adgang(req, context);
    if (ja !== 200) return json({ fejl: ja === 503 ? "ikke sat op" : "forkert kode" }, ja);
    const s = lager(context);
    if (req.method === "GET") {
      const [a, b, k, p, v] = await Promise.all(["a/", "b/", "k/", "p/", "v/"].map((x) => liste(s, x)));
      const st = statusser(p, v), nu = Date.now();
      const koder = new Map(k.map((x) => x.split("/")).filter((x) => nu - x[2] < 30 * DAG).map((x) => [x[4], x[1].slice(0, 6)]));
      const svar = [...a, ...b].map(laes).filter(Boolean).map((r) =>
        ({ ...r, kode: koder.get(r.id) ?? null, status: st.get(r.id)?.status ?? "med", grund: st.get(r.id)?.grund ?? null }));
      return json({ proeve: context.deploy?.context === "deploy-preview", svar });
    }
    if (!egenSide(req)) return json({ fejl: "forkert afsender" }, 403);
    const tekst = await req.text();
    if (tekst.length > 20000) return json({ fejl: "for langt" }, 413);
    let d = null;
    try { d = JSON.parse(tekst); } catch {}
    const ok = d && Array.isArray(d.ider) && d.ider.length > 0 && d.ider.length <= 200 &&
      d.ider.every((x) => typeof x === "string" && /^[0-9a-f-]{36}$/.test(x)) &&
      STATUS.includes(d.status) && GRUNDE[d.status].includes(d.grund);
    if (!ok) return json({ fejl: "ugyldigt valg" }, 400);
    const ms = Date.now();
    await iBundter([...new Set(d.ider)], (id) => s.set(`v/${id}/${ms}/${d.status}/${d.grund}`, "1"));
    return json({ ok: true });
  } catch (e) {
    console.error("vagt", e.message);
    return json({ fejl: "kan ikke lige nu" }, 502);
  }
};

export const config = {
  path: "/api/vagt",
  method: ["GET", "POST"],
  rateLimit: { windowLimit: 30, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
