// Henter officielle Steam-priser for ét land ad gangen.
// Svaret gemmes i Netlifys cache i 12 timer, så Steam kun bliver spurgt et par gange i døgnet pr. land.
const LANDE = "DK SE NO FI DE AT CH NL BE FR ES PT IT IE GB PL CZ GR US CA MX BR AR CL CO JP KR IN ID MY PH SG ZA EG MA NG KE AE AU".split(" ");
const SPIL = [3240220, 1245620, 3405690, 1091500, 1174180, 1086940, 4384550, 553850, 292030, 2807960, 1030300, 1551360, 413150, 252490, 990080, 2300320, 1295660, 949230, 374320, 814380, 2246340, 2322010, 2215430, 2651280, 1888930, 1145350, 268910, 1426210, 2001120, 2050650, 1196590, 381210, 739630, 1966720, 1326470, 242760, 2399830, 892970, 1623730, 264710, 105600, 275850, 251570, 221100, 782330, 359550, 397540, 1285190, 1144200, 550, 686810, 3059520, 3472040, 3551340, 805550, 284160, 227300, 2537590, 1290000, 703080, 526870, 427520, 2162800, 1466860, 1158310, 394360, 1142710, 268500, 294100, 1601580, 489830, 377160, 1716740, 2344520, 1771300, 2909400, 1903340, 1687950];

const svar = (data, status, cache) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "public, max-age=0, must-revalidate",
      "netlify-cdn-cache-control": cache,
    },
  });

export default async (req, context) => {
  const land = String(context.params.land || "").toUpperCase();
  if (!LANDE.includes(land)) return svar({ fejl: "ukendt land" }, 404, "public, durable, max-age=86400");
  try {
    const r = await fetch(
      `https://store.steampowered.com/api/appdetails?appids=${SPIL.join(",")}&filters=price_overview&cc=${land}`,
      { signal: AbortSignal.timeout(8000) },
    );
    if (!r.ok) throw new Error("Steam svarede " + r.status);
    const j = await r.json();
    const priser = {};
    let valuta = "";
    for (const id of SPIL) {
      const p = j?.[id]?.data?.price_overview;
      if (!p || !(p.final > 0)) continue;
      valuta ||= p.currency;
      if (p.currency === valuta) priser[id] = [p.initial, p.final];
    }
    if (!valuta) throw new Error("Ingen priser i svaret");
    return svar({ land, valuta, hentet: new Date().toISOString(), priser }, 200,
      "public, durable, max-age=43200, stale-while-revalidate=86400");
  } catch (e) {
    console.error(land, e.message);
    // Fejl gemmes kun i 5 minutter, så siden selv prøver igen.
    return svar({ fejl: "priser kan ikke hentes lige nu" }, 502, "public, max-age=300");
  }
};

export const config = { path: "/api/steam/:land", method: "GET" };
