// Finder vores spil i Key4Games' prisliste (CSV i euro til Danmark og EU). De har givet lov og sendt listen den 2. januar 2027.
// Samme regel som hos PremiumCDKeys: kun grundspil, så to forskellige udgaver aldrig bliver sammenlignet.
import { SPIL, navn } from "./premium.mjs";

export const FEED = "https://key4games.com/feed/riskykeys/game-keys-denmark-and-eu-eur";
// Landene på siden, hvor priserne vises i euro. Key4Games viser vi kun der, for listen har ingen andre valutaer.
export const LANDE = "DK SE NO FI DE AT CH NL BE FR ES PT IT IE CZ GR".split(" ");
const PC = ["Steam", "Rockstar", "EA app", "Ubisoft Connect", "Epic Games", "GOG", "Battle.net"];
const FELTER = ["name", "platform", "region", "price", "currency", "stock_status", "url", "product_type", "activation_countries"];
const EKSTRA = { "grand theft auto v enhanced": 3240220 };

const rens = (s) => s.replace(/&#0?39;?|&apos;?/gi, "'").replace(/&quot;?/gi, '"').replace(/&amp;?/gi, "&").trim();
const opslag = (titel) => {
  const n = navn(titel.replace(/\((?:xbox|pc)[^)]*\)/gi, " ")).replace(/ standard edition$/, "");
  // "Marvel s Spider Man" og "Don t Starve" skal også findes.
  return SPIL[n] ?? EKSTRA[n] ?? SPIL[n.replace(/ ([st])(?= |$)/g, "$1")];
};

export const kolonner = (linje) => {
  const ud = [];
  let felt = "", citat = false;
  for (let i = 0; i < linje.length; i++) {
    const c = linje[i];
    if (citat) {
      if (c !== '"') felt += c;
      else if (linje[i + 1] === '"') { felt += '"'; i++; } else citat = false;
    } else if (c === '"' && !felt) citat = true;
    else if (c === ";") { ud.push(felt); felt = ""; } else felt += c;
  }
  ud.push(felt);
  return ud;
};

// Læser listen linje for linje, fordi den er meget stor.
// Giver spil (pc) og xbox som { steamId: [[pris, lande, område, vare, titel], …] }. Hvert land står højst ét sted pr. spil:
// ved den billigste Steam-key, eller den billigste til en anden pc-butik, hvis der ingen Steam-key er.
export const laeser = () => {
  const bedst = { pc: {}, xbox: {} };
  let hoved = null, bredde = 0, antal = 0;
  return {
    linje(l) {
      if (!l.trim()) return;
      if (!hoved) {
        const h = kolonner(l.replace(/^\uFEFF/, "")).map((x) => x.trim().toLowerCase());
        if (FELTER.some((f) => !h.includes(f))) throw new Error("listen har fået andre kolonner");
        hoved = Object.fromEntries(h.map((x, i) => [x, i]));
        bredde = h.length;
        return;
      }
      antal++;
      const k = kolonner(l), f = (n) => k[hoved[n]].trim();
      if (k.length !== bredde) return;
      if (f("product_type") !== "Game Key" || f("stock_status") !== "in_stock" || f("currency") !== "EUR") return;
      const titel = rens(f("name")), platform = f("platform"), xbox = platform === "Xbox";
      if ((!xbox && !PC.includes(platform)) || /\b(account|konto|dlc|gift)\b/i.test(titel)) return;
      if (/\((xbox|psn|ps\d|switch|nintendo)[^)]*\)/i.test(titel) && !(xbox && /\(xbox/i.test(titel))) return;
      const id = opslag(titel), pris = Number(f("price"));
      if (!id || !(pris > 0)) return;
      const vare = f("url").match(/^https:\/\/key4games\.com\/product\/([\w%-]+)\/\?ref=riskykeys&(?:amp;)?currency=EUR$/)?.[1];
      const akt = f("activation_countries").toUpperCase().split(/[,\s]+/).filter(Boolean);
      if (!vare || !akt.length) return;
      const ww = akt.includes("WW"), omr = ww ? "alle" : /^europe$/i.test(f("region")) ? "EU" : "land";
      const t = { pris, omr, vare, titel: xbox || platform === "Steam" ? titel : `${titel}, ${platform}`, steam: xbox || platform === "Steam" };
      const b = ((xbox ? bedst.xbox : bedst.pc)[id] ??= {});
      for (const land of LANDE) {
        if (!ww && !akt.includes(land)) continue;
        const g = b[land];
        if (!g || (t.steam !== g.steam ? t.steam : pris < g.pris)) b[land] = t;
      }
    },
    slut() {
      const pak = (d) => Object.fromEntries(Object.entries(d).filter(([, b]) => Object.keys(b).length).map(([id, b]) => {
        const m = new Map();
        for (const [land, t] of Object.entries(b)) m.set(t, [...(m.get(t) || []), land]);
        return [id, [...m].map(([t, l]) => [t.pris, l.join(" "), t.omr, t.vare, t.titel])];
      }));
      return { antal, spil: pak(bedst.pc), xbox: pak(bedst.xbox) };
    },
  };
};
