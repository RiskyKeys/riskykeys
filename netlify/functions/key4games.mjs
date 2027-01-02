// Priser fra Key4Games i euro. Listen har over 60.000 varer, så vi sender kun vores egne spil videre.
// Svaret gemmes i Netlifys cache i en time, så butikken højst bliver spurgt én gang i timen.
import { json } from "../lib/lager.mjs";
import { FEED, laeser } from "../lib/key4games.mjs";

export default async () => {
  try {
    const r = await fetch(FEED, { signal: AbortSignal.timeout(25000) });
    if (!r.ok) throw new Error("Key4Games svarede " + r.status);
    const l = laeser(), tekst = new TextDecoder();
    let rest = "";
    for await (const bid of r.body) {
      const dele = (rest + tekst.decode(bid, { stream: true })).split(/\r?\n/);
      rest = dele.pop();
      for (const d of dele) l.linje(d);
    }
    l.linje(rest + tekst.decode());
    const { antal, spil, xbox } = l.slut();
    // En halv eller tom liste må aldrig se ud, som om alt er udsolgt.
    if (antal < 5000) throw new Error("kun " + antal + " varer i listen");
    const lm = Date.parse(r.headers.get("last-modified") || "");
    return json({ valuta: "EUR", antal, hentet: new Date().toISOString(), opdateret: lm ? new Date(lm).toISOString() : null, spil, xbox }, 200,
      "public, durable, max-age=3600, stale-while-revalidate=1800");
  } catch (e) {
    console.error("key4games", e.message);
    return json({ fejl: "priser kan ikke hentes lige nu" }, 502, "public, max-age=300");
  }
};

export const config = { path: "/api/key4games", method: "GET" };
