// Henter officielle Steam-priser for ét land ad gangen.
// Svaret gemmes i Netlifys cache i 12 timer, så Steam kun bliver spurgt et par gange i døgnet pr. land.
const LANDE = "DK SE NO FI DE AT CH NL BE FR ES PT IT IE GB PL CZ GR US CA MX BR AR CL CO JP KR IN ID MY PH SG ZA EG MA NG KE AE AU".split(" ");
const SPIL = [3240220, 1245620, 3405690, 1091500, 1174180, 1086940, 4384550, 553850, 292030, 2807960, 1030300, 1551360, 413150, 252490, 990080, 2300320, 1295660, 949230, 374320, 814380, 2246340, 2322010, 2215430, 2651280, 1888930, 1145350, 268910, 1426210, 2001120, 2050650, 1196590, 381210, 739630, 1966720, 1326470, 242760, 2399830, 892970, 1623730, 264710, 105600, 275850, 251570, 221100, 782330, 359550, 397540, 1285190, 1144200, 550, 686810, 3059520, 3472040, 3551340, 805550, 284160, 227300, 2537590, 1290000, 703080, 526870, 427520, 2162800, 1466860, 1158310, 394360, 1142710, 268500, 294100, 1601580, 489830, 377160, 1716740, 2344520, 1771300, 2909400, 1903340, 1687950, 322330, 108600, 261550, 289070, 2622380, 1203620, 813780, 1149460, 367520, 281990, 1172710, 2358720, 2186680, 361420, 244210, 218620, 1943950, 236850, 393380, 1446780, 1361210, 960090, 270880, 945360, 1151340, 255710, 815370, 2379780, 286160, 1222140, 107410, 1260320, 433340, 779340, 1248130, 1465360, 1817070, 214950, 1621690, 477160, 233860, 379430, 359320, 1593500, 4700, 1336490, 1462040, 1313140, 305620, 219990, 22380, 1659040, 1118200, 391220, 1229490, 392160, 1888160, 262060, 220200, 1604030, 1062090, 1129580, 1259420, 933110, 427410, 244850, 323190, 325610, 10500, 1184370, 1527950, 1824220, 1934680, 49520, 1677280, 1092790, 1637320, 232090, 231430, 335300, 356190, 1029690, 881100, 1044720, 504230, 1384160, 1066780, 208650, 960170, 1657630, 1449690, 495420, 3117820, 996580, 2623190, 784080, 1272080, 1627720, 391540, 418370, 412020, 297000, 32470, 21690, 1817190, 1659420, 2784470, 286690, 249130, 787860, 1030830, 972660, 368260, 1971870, 362890, 976310, 1599600, 238320, 221040, 1809540, 1645820, 1030840, 360430, 870780, 1274570, 34030, 333420, 1517290, 454650, 287700, 209000, 233450, 386940, 287390, 952060, 1113000, 282070, 312660, 774361, 920210, 392110, 1588550, 234140, 307690, 201810, 244450, 379720, 241930, 848450, 1029780, 223470, 1169040, 225540, 899770, 1562430, 448510, 108710, 493520, 1062520, 228200, 359870, 266840, 311690, 383120, 1017900, 997010, 32370, 492720, 389730, 475150, 307780, 960990, 1210320, 211820, 204450, 200510, 205100, 349040, 246620, 228380, 274170, 242920, 502500, 403640, 219150, 2138710, 1244460, 2114740, 203140, 960910, 239030, 2680010, 414700, 387290, 794260, 1451190, 1455840, 383980, 12200, 851850, 4080220, 4530370, 4435490, 3768760, 2483190, 4356430, 3764200, 3527290, 8930];
const PR_KALD = 150;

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
    const bundter = Array.from({ length: Math.ceil(SPIL.length / PR_KALD) }, (_, i) => SPIL.slice(i * PR_KALD, (i + 1) * PR_KALD));
    const j = Object.assign({}, ...(await Promise.all(bundter.map(async (b) => {
      const r = await fetch(
        `https://store.steampowered.com/api/appdetails?appids=${b.join(",")}&filters=price_overview&cc=${land}`,
        { signal: AbortSignal.timeout(8000) },
      );
      if (!r.ok) throw new Error("Steam svarede " + r.status);
      return r.json();
    }))));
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
