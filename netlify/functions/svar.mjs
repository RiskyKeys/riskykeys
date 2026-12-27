// Svar fra besøgende om, hvordan et køb gik. Navn, mail og selve IP-adressen gemmes ikke.
import { KENDT, KEYSHOPS, SVAR, DAG, erRigtig, lager, liste, iBundter, json, egenSide, laes, statusser } from "../lib/lager.mjs";

const PENGE = ["ja", "nej", "venter"];
const HJALP = ["ja", "nej"];
const ENS_PR_TIME = 10; // så mange ens svar om én butik på en time sættes på pause
const SAMME_STED = 3; // fra og med det tredje svar om én butik fra samme sted på 30 dage
const HOEJST_PR_DAG = 5;

// De seneste 3 måneder. Er der under 50 svar, bruges 12 måneder. Kun svar, der tæller med.
export const optael = (raekker, status = new Map(), nu = Date.now()) => {
  const b = {};
  for (const r of raekker) {
    const alder = (nu - Date.parse(r.tid)) / DAG;
    if (!(alder < 366) || (status.get(r.id)?.status ?? "med") !== "med") continue;
    const x = (b[r.butik] ??= { n3: 0, p3: 0, n12: 0, p12: 0 });
    const p = r.svar === "ok" ? 0 : 1;
    x.n12++; x.p12 += p;
    if (alder < 92) { x.n3++; x.p3 += p; }
  }
  return Object.fromEntries(Object.entries(b).map(([k, x]) =>
    [k, x.n3 >= 50 ? { n: x.n3, p: x.p3, mdr: 3 } : { n: x.n12, p: x.p12, mdr: 12 }]));
};

export const gyldig = (d) => {
  if (!d || typeof d !== "object" || d.samtykke !== true) return null;
  const { butik, spil, svar, penge = null, hjalp = null } = d;
  if (!KENDT.includes(butik) || !SVAR.includes(svar)) return null;
  if (KEYSHOPS.includes(butik) ? spil !== 0 : !Number.isInteger(spil) || spil < 1 || spil > 99999999) return null;
  if (svar === "ok") return { butik, spil, svar, penge: "-", hjalp: "-" };
  if (!PENGE.includes(penge) || !HJALP.includes(hjalp)) return null;
  return { butik, spil, svar, penge, hjalp };
};

// Hjemmenet med IPv6 skifter de sidste cifre hele tiden, så kun nettets del (/64) bruges.
export const net = (ip) => {
  if (!ip) return null;
  const v4 = ip.match(/^(?:::ffff:)?(\d+\.\d+\.\d+\.\d+)$/i);
  if (v4) return v4[1];
  if (!ip.includes(":")) return null;
  const [h, t] = ip.toLowerCase().split("::");
  const a = h ? h.split(":") : [], z = t ? t.split(":") : [];
  const alle = ip.includes("::") ? [...a, ...Array(Math.max(0, 8 - a.length - z.length)).fill("0"), ...z] : a;
  return alle.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, "")).join(":");
};

// Koden kan ikke regnes tilbage til en IP-adresse uden den tilfældige nøgle, som kun ligger i lageret.
const lavKode = async (s, ip) => {
  const n = net(ip);
  if (!n) return null;
  let salt = await s.get("salt");
  if (!salt) {
    await s.set("salt", Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("hex"), { onlyIfNew: true });
    salt = await s.get("salt");
  }
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(salt), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return Buffer.from(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(n))).toString("hex").slice(0, 20);
};

const gem = async (s, d, context) => {
  const nu = Date.now(), iso = new Date(nu).toISOString(), dato = iso.slice(0, 10), id = crypto.randomUUID();
  const kode = await lavKode(s, context.ip);
  let laas = null, fra = [];
  if (kode) {
    fra = (await liste(s, `k/${kode}/`)).map((k) => k.split("/")).filter((k) => nu - k[2] < 30 * DAG);
    const idag = fra.filter((k) => nu - k[2] < DAG);
    if (idag.length >= HOEJST_PR_DAG || idag.some((k) => k[3] === d.butik)) return false;
    laas = `l/${dato}/${kode}/${d.butik}`;
    if (!(await s.set(laas, "1", { onlyIfNew: true })).modified) return false;
  }
  const land = /^[A-Z]{2}$/.test(context.geo?.country?.code ?? "") ? context.geo.country.code : "--";
  try {
    if (kode) await s.set(`k/${kode}/${nu}/${d.butik}/${id}`, "1");
    const grund = !kode ? "ukendt-sted" : fra.filter((k) => k[3] === d.butik).length + 1 >= SAMME_STED ? "samme-sted" : null;
    if (grund) await s.set(`p/${id}/${grund}`, "1");
    await s.set(["a", d.butik, dato, iso.slice(11, 16).replace(":", ""), d.svar, d.penge, d.hjalp, d.spil, land, id].join("/"), "1");
  } catch (e) {
    if (laas) await s.delete(laas).catch(() => {});
    if (kode) await s.delete(`k/${kode}/${nu}/${d.butik}/${id}`).catch(() => {});
    throw e;
  }
  // Mange ens svar på kort tid sættes på pause, til vi har set på dem. Svaret er gemt, så en fejl her må ikke vælte det.
  try {
    const dage = [...new Set([dato, new Date(nu - 36e5).toISOString().slice(0, 10)])];
    const ens = (await Promise.all(dage.map((x) => liste(s, `a/${d.butik}/${x}/`)))).flat().map(laes)
      .filter((r) => r && (r.svar === "ok") === (d.svar === "ok") && nu - Date.parse(r.tid) < 366e4);
    if (ens.length >= ENS_PR_TIME) {
      const har = new Set((await liste(s, "p/")).map((k) => k.split("/")[1]));
      await iBundter(ens.filter((r) => !har.has(r.id)), (r) => s.set(`p/${r.id}/mange-ens`, "1"));
    }
  } catch (e) { console.error("pause", e.message); }
  return true;
};

export default async (req, context) => {
  try {
    const s = lager(context);
    if (req.method === "GET") {
      const [a, b, p, v] = await Promise.all(["a/", "b/", "p/", "v/"].map((x) => liste(s, x)));
      const alle = [...a, ...b].map(laes).filter(Boolean);
      return json({ butikker: optael(alle, statusser(p, v)) }, 200, erRigtig(context) ? "public, max-age=300" : "no-store");
    }
    // Kun vores egen side må sende svar.
    if (!egenSide(req)) return json({ fejl: "forkert afsender" }, 403);
    const tekst = await req.text();
    if (tekst.length > 500) return json({ fejl: "for langt" }, 413);
    let d = null;
    try { d = gyldig(JSON.parse(tekst)); } catch {}
    if (!d) return json({ fejl: "ugyldigt svar" }, 400);
    return (await gem(s, d, context)) ? json({ ok: true }, 201) : json({ fejl: "allerede svaret i dag" }, 409);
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
