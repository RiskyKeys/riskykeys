// Priser fra PremiumCDKeys i én valuta ad gangen. Listen fylder 5 MB, så vi sender kun vores egne spil videre.
// Svaret gemmes i Netlifys cache i en time, så butikken højst bliver spurgt én gang i timen pr. valuta.
import { json } from "../lib/lager.mjs";
import { VALUTAER, findSpil } from "../lib/premium.mjs";

export default async (req, context) => {
  const valuta = String(context.params.valuta || "").toUpperCase();
  if (!VALUTAER.includes(valuta)) return json({ fejl: "ukendt valuta" }, 404, "public, durable, max-age=86400");
  try {
    const r = await fetch(`https://premiumcdkey.com/ProductFeedsMain/mainproductfeed${valuta}.xml`, { signal: AbortSignal.timeout(9000) });
    if (!r.ok) throw new Error("PremiumCDKeys svarede " + r.status);
    const { antal, spil, xbox } = findSpil(await r.text());
    // En halv eller tom liste må aldrig se ud, som om alt er udsolgt.
    if (antal < 1000) throw new Error("kun " + antal + " varer i listen");
    const lm = Date.parse(r.headers.get("last-modified") || "");
    return json({ valuta, hentet: new Date().toISOString(), opdateret: lm ? new Date(lm).toISOString() : null, spil, xbox }, 200,
      "public, durable, max-age=3600, stale-while-revalidate=1800");
  } catch (e) {
    console.error(valuta, e.message);
    return json({ fejl: "priser kan ikke hentes lige nu" }, 502, "public, max-age=300");
  }
};

export const config = { path: "/api/premium/:valuta", method: "GET" };
