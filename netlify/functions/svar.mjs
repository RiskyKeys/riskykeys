// Svar fra besøgende om, hvordan et køb gik. Ingen navne, mails eller IP-adresser gemmes.
// Alt ligger i nøglens navn, så en optælling kun kræver en liste og ingen enkeltopslag.
import { getStore } from "@netlify/blobs";

const BUTIKKER = ["2", "3", "7", "13", "15", "21", "23", "25", "27", "32", "35"];
// Key shops på siden Butikker. Keys og accounts tælles hver for sig, og der gemmes intet spil (0).
const KEYSHOPS = ["key4games-key", "key4games-account"];
const KENDT = [...BUTIKKER, ...KEYSHOPS];
const SVAR = ["ok", "virkede-ikke", "kom-aldrig"];
const PENGE = ["ja", "nej", "venter"];
const HJALP = ["ja", "nej"];
const DAG = 864e5;

// Prøver får deres eget lager, så de aldrig blandes med rigtige svar.
const erRigtig = (context) => context.deploy?.context === "production";
const lager = (context) =>
  getStore({ name: erRigtig(context) ? "svar" : "svar-proeve-2", region: "eu-central-1", consistency: "strong" });

const json = (data, status = 200, cache = "no-store") =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": cache === "no-store" ? "no-store" : "public, max-age=0, must-revalidate",
      "netlify-cdn-cache-control": cache,
    },
  });

// De seneste 3 måneder. Er der under 50 svar, bruges 12 måneder.
export const optael = (noegler, nu = Date.now()) => {
  const b = {};
  for (const key of noegler) {
    const [type, butik, dato, svar] = key.split("/");
    const alder = (nu - Date.parse(dato)) / DAG;
    if (type !== "b" || !KENDT.includes(butik) || !SVAR.includes(svar) || !(alder < 366)) continue;
    const x = (b[butik] ??= { n3: 0, p3: 0, n12: 0, p12: 0 });
    const p = svar === "ok" ? 0 : 1;
    x.n12++; x.p12 += p;
    if (alder < 92) { x.n3++; x.p3 += p; }
  }
  return Object.fromEntries(Object.entries(b).map(([k, x]) =>
    [k, x.n3 >= 50 ? { n: x.n3, p: x.p3, mdr: 3 } : { n: x.n12, p: x.p12, mdr: 12 }]));
};

export const gyldig = (d) => {
  if (!d || typeof d !== "object") return null;
  const { butik, spil, svar, penge = null, hjalp = null } = d;
  if (!KENDT.includes(butik) || !SVAR.includes(svar)) return null;
  if (KEYSHOPS.includes(butik) ? spil !== 0 : !Number.isInteger(spil) || spil < 1 || spil > 99999999) return null;
  if (svar === "ok") return { butik, spil, svar, penge: "-", hjalp: "-" };
  if (!PENGE.includes(penge) || !HJALP.includes(hjalp)) return null;
  return { butik, spil, svar, penge, hjalp };
};

export default async (req, context) => {
  try {
    if (req.method === "GET") {
      const { blobs } = await lager(context).list({ prefix: "b/" });
      return json({ butikker: optael(blobs.map((b) => b.key)) }, 200, erRigtig(context) ? "public, max-age=300" : "no-store");
    }
    // Kun vores egen side må sende svar.
    const fra = req.headers.get("origin");
    if (!fra || new URL(fra).host !== new URL(req.url).host) return json({ fejl: "forkert afsender" }, 403);
    const tekst = await req.text();
    if (tekst.length > 500) return json({ fejl: "for langt" }, 413);
    let d = null;
    try { d = gyldig(JSON.parse(tekst)); } catch {}
    if (!d) return json({ fejl: "ugyldigt svar" }, 400);
    const dato = new Date().toISOString().slice(0, 10);
    await lager(context).set(["b", d.butik, dato, d.svar, d.penge, d.hjalp, d.spil, crypto.randomUUID()].join("/"), "1");
    return json({ ok: true }, 201);
  } catch (e) {
    console.error("svar", e.message);
    return json({ fejl: "kan ikke lige nu" }, 502);
  }
};

export const config = {
  path: "/api/svar",
  method: ["GET", "POST"],
  rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
