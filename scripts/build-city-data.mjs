// Builds src/features/astrology/cities.json. Run: node scripts/build-city-data.mjs <cityMap.json>
// Cities, coordinates and time zones: the npm package city-timezones 1.3 (MIT). Places of 90,000 people or more, plus a few added by hand.
import { readFileSync, writeFileSync } from "node:fs";
const raw = JSON.parse(readFileSync(process.argv[2], "utf8"));
const IL = [["Rishon LeZion", 31.97, 34.79], ["Petah Tikva", 32.09, 34.88], ["Ashdod", 31.8, 34.65], ["Netanya", 32.33, 34.86], ["Bnei Brak", 32.08, 34.83], ["Holon", 32.01, 34.77], ["Ramat Gan", 32.07, 34.82], ["Ashkelon", 31.67, 34.57], ["Rehovot", 31.89, 34.81], ["Herzliya", 32.16, 34.84], ["Kfar Saba", 32.18, 34.91], ["Hadera", 32.43, 34.92], ["Tiberias", 32.79, 35.53], ["Eilat", 29.56, 34.95]]
  .map(([city, lat, lng]) => ({ city, lat, lng, pop: 1e5, country: "Israel", iso2: "IL", timezone: "Asia/Jerusalem" }));
const zones = [], countries = [], seen = new Set();
const index = (list, v) => { const i = list.indexOf(v); return i >= 0 ? i : list.push(v) - 1; };
const known = (z) => { try { new Intl.DateTimeFormat("en", { timeZone: z }); return true; } catch { return false; } };
const cities = [...raw, ...IL].filter((c) => c.timezone && (c.pop >= 90_000 || (c.iso2 === "IL" && c.pop >= 20_000)) && known(c.timezone)).sort((a, b) => b.pop - a.pop)
  .filter((c) => { const k = `${c.city}|${c.country}|${c.province ?? ""}`; return seen.has(k) ? false : !!seen.add(k); })
  .map((c) => [c.city, index(countries, c.country === "United States of America" ? "United States" : c.country), +c.lat.toFixed(2), +c.lng.toFixed(2), index(zones, c.timezone), ...(["US", "CA", "IN", "CN", "BR", "AU", "MX"].includes(c.iso2) && c.province ? [c.province] : [])]);
writeFileSync("src/features/astrology/cities.json", JSON.stringify({ countries, zones, cities }));
console.log(cities.length, "cities");
