// Sletter hver dag de koder, der er lavet ud fra IP-adresser, når de er 30 dage gamle.
import { DAG, aabn, liste, iBundter } from "../lib/lager.mjs";

export const forGamle = (k, l, nu = Date.now()) => [
  ...k.filter((x) => nu - x.split("/")[2] >= 29 * DAG),
  ...l.filter((x) => nu - Date.parse(x.split("/")[1]) >= 29 * DAG),
];
export default async () => {
  const s = aabn("svar");
  const [k, l] = await Promise.all([liste(s, "k/"), liste(s, "l/")]);
  await iBundter(forGamle(k, l), (x) => s.delete(x));
};
export const config = { schedule: "@daily" };
