// Fælles for svar.mjs, vagt.mjs og oprydning.mjs. Alt ligger i nøglernes navne, så en liste er nok:
// a/<butik>/<dato>/<HHMM>/<svar>/<penge>/<hjalp>/<spil>/<land>/<id>  et svar
// b/<butik>/<dato>/<svar>/<penge>/<hjalp>/<spil>/<id>                svar fra før 27. december 2026
// k/<kode>/<ms>/<butik>/<id>   kode lavet ud fra IP-adressen, slettes efter 30 dage
// l/<dato>/<kode>/<butik>      lås mod to svar på samme tid, slettes efter 30 dage
// p/<id>/<grund>               sat på pause automatisk
// v/<id>/<ms>/<status>/<grund> vores egen beslutning. Den nyeste gælder, og de gamle bliver liggende som log.
import { getStore } from "@netlify/blobs";

export const BUTIKKER = ["2", "3", "7", "13", "15", "21", "23", "25", "27", "32", "35"];
// Key shops på siden Butikker. Keys og accounts tælles hver for sig, og der gemmes intet spil (0), når man svarer dér.
export const KEYSHOPS = ["key4games-key", "key4games-account", "premiumcdkeys-key"];
export const KENDT = [...BUTIKKER, ...KEYSHOPS];
export const SVAR = ["ok", "virkede-ikke", "kom-aldrig"];
export const STATUS = ["med", "pause", "fjernet"];
// Et svar må aldrig fjernes, fordi det er dårligt for en butik. Derfor er grundene faste.
export const GRUNDE = { fjernet: ["falsk-moenster", "samme-person", "ikke-koebt", "fejl"], med: ["ser-aegte"], pause: ["skal-tjekkes"] };
export const DAG = 864e5;

// Prøver får deres eget lager, så de aldrig blandes med rigtige svar.
export const erRigtig = (context) => context.deploy?.context === "production";
export const aabn = (navn) => getStore({ name: navn, region: "eu-central-1", consistency: "strong" });
export const lager = (context) => aabn(erRigtig(context) ? "svar" : "svar-proeve-3");
export const liste = async (s, prefix) => (await s.list({ prefix })).blobs.map((b) => b.key);
export const iBundter = async (alle, fn, antal = 25) => {
  for (let i = 0; i < alle.length; i += antal) await Promise.all(alle.slice(i, i + antal).map(fn));
};

export const json = (data, status = 200, cache = "no-store") =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": cache === "no-store" ? "no-store" : "public, max-age=0, must-revalidate",
      "netlify-cdn-cache-control": cache,
    },
  });
export const egenSide = (req) => {
  const fra = req.headers.get("origin");
  try { return !!fra && new URL(fra).host === new URL(req.url).host; } catch { return false; }
};

// Nøgle til læsbar række. Ukendte nøgler giver null.
export const laes = (key) => {
  const d = key.split("/");
  let r = null;
  if (d[0] === "a" && d.length === 10) {
    r = { id: d[9], butik: d[1], tid: `${d[2]}T${d[3].slice(0, 2)}:${d[3].slice(2)}Z`, svar: d[4], penge: d[5], hjalp: d[6], spil: +d[7], land: d[8] };
  } else if (d[0] === "b" && d.length === 8) {
    r = { id: d[7], butik: d[1], tid: `${d[2]}T00:00Z`, svar: d[3], penge: d[4], hjalp: d[5], spil: +d[6], land: "--" };
  }
  return r && KENDT.includes(r.butik) && SVAR.includes(r.svar) && !isNaN(Date.parse(r.tid)) ? r : null;
};

export const statusser = (pauser, valg) => {
  const m = new Map();
  for (const k of pauser) { const [, id, grund] = k.split("/"); m.set(id, { status: "pause", grund, ms: 0 }); }
  for (const k of valg) {
    const [, id, ms, status, grund] = k.split("/");
    if (STATUS.includes(status) && !(m.get(id)?.ms > +ms)) m.set(id, { status, grund, ms: +ms });
  }
  return m;
};
