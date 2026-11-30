/**
 * Latin keys for matching company names written in Russian, Armenian or English (registers write
 * «Дили», Spyur writes "dili-dairy-factory", the registry "Dili" / "Դիլի").
 */

const RU: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m",
  н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "kh", ц: "ts", ч: "ch", ш: "sh", щ: "sh",
  ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya",
};
const HY: Record<string, string> = {
  ա: "a", բ: "b", գ: "g", դ: "d", ե: "e", զ: "z", է: "e", ը: "y", թ: "t", ժ: "zh", ի: "i", լ: "l", խ: "kh", ծ: "ts",
  կ: "k", հ: "h", ձ: "dz", ղ: "gh", ճ: "ch", մ: "m", յ: "y", ն: "n", շ: "sh", ո: "o", չ: "ch", պ: "p", ջ: "j", ռ: "r",
  ս: "s", վ: "v", տ: "t", ր: "r", ց: "ts", ւ: "v", փ: "p", ք: "k", օ: "o", ֆ: "f", և: "ev",
};

/** Legal-form words and other noise that say nothing about which company it is. */
const NOISE = new Set(["ooo", "oao", "zao", "pao", "ao", "chp", "ch", "ip", "llc", "cjsc", "ojsc", "ltd", "co", "spy", "spe", "pbe", "pbh",
  "limited", "liability", "company", "companies", "joint", "stock", "closed", "open", "group", "grup", "holding", "am", "fish", "agro", "food", "milk", "meat", "trade", "armenia", "armenian", "natural", "eko", "eco", "the", "and", "yev", "ev", "i"]);

/** Lower-case Latin text: Russian and Armenian letters spelled out, everything else not a letter or digit a space. */
export function latin(text: string): string {
  let out = "";
  for (const ch of text.toLowerCase()) out += RU[ch] ?? HY[ch] ?? ch;
  return out.normalize("NFKD").replace(/[̀-ͯ]/gu, "").replace(/[^a-z0-9]+/gu, " ").trim();
}

/**
 * One spelling for sounds that transliterations write differently (kh/x/h, ts/tz, c/k, y/i/j, e/ye, double letters),
 * so "Ашторак", "Ashtarak" and "Աշտարակ" give the same key.
 */
export function soundKey(word: string): string {
  return word.replace(/kh|x|gh/gu, "h").replace(/ts|tz/gu, "q").replace(/c/gu, "k").replace(/ye/gu, "e").replace(/[yij]/gu, "i")
    .replace(/w/gu, "v").replace(/ou/gu, "u").replace(/(.)\1+/gu, "$1");
}

/** The part of a register name inside «…», "…" or <<…>>, else the whole name. */
export function brandPart(name: string): string {
  const m = /[«"“<]{1,2}\s*([^«»"“”<>]+?)\s*[»"”>]{1,2}/u.exec(name);
  return m ? m[1]! : name;
}

/**
 * Sound keys of the meaningful words of a name.
 *
 * @example nameKeys("ООО «Аштарак Кат»") // ["ashtarak", "kat"]
 */
export function nameKeys(name: string): string[] {
  const initials = brandPart(name).replace(/(?<!\p{L})(?:\p{L}\.){2,}/gu, (m) => `${m.replaceAll(".", "")} `);
  return latin(initials).split(" ").filter((w) => !NOISE.has(w)).map(soundKey).filter((k) => k.length > 1 && !NOISE.has(k));
}

/**
 * How well a company name matches a Spyur slug or another name: the share of the name's keys found among
 * the other's keys (0 when the name has none). A one-word name must match that word exactly.
 *
 * @example matchScore("ООО «Дили»", "dili-dairy-factory") // 1
 */
export function matchScore(name: string, other: string): number {
  const mine = nameKeys(name);
  if (!mine.length) return 0;
  const theirs = new Set(latin(other).split(" ").map(soundKey));
  return mine.filter((k) => theirs.has(k)).length / mine.length;
}
