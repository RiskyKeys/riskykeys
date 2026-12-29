// Finder vores spil i PremiumCDKeys' prisliste. De har givet lov den 29. december 2026.
// Kun grundspil til Steam på PC. Andre udgaver, DLC og Xbox springes over, så to forskellige varer aldrig bliver sammenlignet.
export const VALUTAER = ["EUR", "GBP", "USD", "CAD", "PLN", "AUD", "AED"];

export const SPIL = {
  "elden ring": 1245620, "cyberpunk 2077": 1091500, "red dead redemption 2": 1174180, "baldurs gate 3": 1086940,
  "ea sports fc 26": 3405690, "call of duty black ops 6": 4384550, "helldivers 2": 553850, "the witcher 3 wild hunt": 292030,
  "battlefield 6": 2807960, "hollow knight silksong": 1030300, "forza horizon 5": 1551360, "stardew valley": 413150,
  "rust": 252490, "hogwarts legacy": 990080, "farming simulator 25": 2300320, "sid meiers civilization vii": 1295660,
  "cities skylines ii": 949230, "dark souls iii": 374320, "sekiro shadows die twice": 814380, "monster hunter wilds": 2246340,
  "god of war ragnarok": 2322010, "ghost of tsushima directors cut": 2215430, "marvels spider man 2": 2651280,
  "the last of us part 1": 1888930, "the last of us part i": 1888930, "hades ii": 1145350, "cuphead": 268910, "it takes two": 1426210,
  "split fiction": 2001120, "resident evil 4 2023 remake": 2050650, "resident evil village": 1196590, "dead by daylight": 381210,
  "phasmophobia": 739630, "lethal company": 1966720, "sons of the forest": 1326470, "the forest": 242760,
  "ark survival ascended": 2399830, "valheim": 892970, "palworld": 1623730, "subnautica": 264710, "terraria": 105600,
  "no mans sky": 275850, "7 days to die": 251570, "dayz": 221100, "doom eternal": 782330, "borderlands 3": 397540,
  "borderlands 4": 1285190, "ready or not": 1144200, "left 4 dead 2": 550, "hell let loose": 686810, "f1 25": 3059520,
  "nba 2k26": 3472040, "football manager 26": 3551340, "assetto corsa competizione": 805550, "beamng drive": 284160,
  "euro truck simulator 2": 227300, "microsoft flight simulator 2024": 2537590, "powerwash simulator": 1290000,
  "planet zoo": 703080, "satisfactory": 526870, "factorio": 427520, "shapez 2": 2162800, "age of empires iv": 1466860,
  "crusader kings iii": 1158310, "hearts of iron iv": 394360, "total war warhammer iii": 1142710, "xcom 2": 268500,
  "rimworld": 294100, "frostpunk 2": 1601580, "the elder scrolls v skyrim special edition": 489830, "fallout 4": 377160,
  "starfield": 1716740, "diablo iv": 2344520, "kingdom come deliverance ii": 1771300, "final fantasy vii rebirth": 2909400,
  "clair obscur expedition 33": 1903340, "persona 5 royal": 1687950,
};
const IDER = new Set(Object.values(SPIL));

// Kun områder, vi er sikre på. Tyrkiet, Mellemøsten og resten springes over.
const OMRAADE = { "global": "alle", "europe": "EU", "north america": "NA" };

// "Terraria (PC) CD Key for STEAM - GLOBAL" bliver til "terraria". Et ukendt ord bliver stående, så varen ikke passer.
export const navn = (s) => s.normalize("NFD").replace(/[\u0300-\u036f'’™®]/g, "").toLowerCase()
  .replace(/\bcd key for steam\b/g, " ").replace(/\(pc\)|\(global\)|\(europe\)/g, " ")
  .replace(/[^a-z0-9]+/g, " ").trim()
  .replace(/( (pc|steam|cd|key|global|europe|north america))+$/, "").trim();

const tekst = (s) => s.replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1").replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").trim();
const felt = (p, n) => { const m = p.match(new RegExp(`<Product-${n}>([\\s\\S]*?)</Product-${n}>`)); return m ? tekst(m[1]) : ""; };

// Giver { steamId: [[pris, område, vare, titel], …] } med den billigste vare pr. område. Kun varer på lager.
export const findSpil = (xml) => {
  const ud = {};
  let antal = 0;
  for (const m of xml.matchAll(/<product>([\s\S]*?)<\/product>/g)) {
    antal++;
    const p = m[1], titel = felt(p, "Name");
    if (!/steam/i.test(titel) || /xbox/i.test(titel) || /\b(account|konto)\b/i.test(titel)) continue;
    const id = SPIL[navn(titel)];
    if (!id) continue;
    const steam = felt(p, "Steam-ID");
    if (/^\d+$/.test(steam) && +steam !== id && IDER.has(+steam)) continue;
    const pris = Number(felt(p, "Price")), lager = Number(felt(p, "Inventory-Quantity")), omr = OMRAADE[felt(p, "Region").toLowerCase()];
    const vare = felt(p, "URL").match(/^https:\/\/www\.premiumcdkeys\.com\/products\/([a-z0-9-]+(?:\?om=\d+)?)$/)?.[1];
    if (!(pris > 0) || !(lager > 0) || !omr || !vare) continue;
    // Står der Europe i navnet, men Global i feltet, stoler vi på det strengeste.
    const o = omr === "alle" && /\beurope\b/i.test(titel) ? "EU" : omr;
    if (omr !== "alle" && /\bglobal\b/i.test(titel)) continue;
    const l = (ud[id] ??= []), i = l.findIndex((x) => x[1] === o);
    if (i < 0) l.push([pris, o, vare, titel]);
    else if (pris < l[i][0]) l[i] = [pris, o, vare, titel];
  }
  return { antal, spil: ud };
};
