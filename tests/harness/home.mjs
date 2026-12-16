/* الرئيسية للكل (16 ديسمبر 2026، js/home.js). node tests/harness/home.mjs */
import { serve, FakeDB, seed, launch, device, until, sleep } from "./harness.mjs";
const srv = await serve(Number(process.env.HARNESS_PORT) || 8834);
const browser = await launch({ wav: "silence.wav" });
const db = new FakeDB(20);
seed(db, "intro", { sceneAt: Date.now() - 3000, status: "scheduled", startAt: Date.now() + 3600000 });
const T = Date.now();
const ts = ms => ({ __ts: ms });
db.docs.set("publicTournaments/OPENAAAA", { ver: 1, data: { name: "كأس الجمعة", ownerUid: "u_x", ownerName: "سارة", fmt: "cup", max: 8, phase: "reg", emoji: "⚡", color: "red", prize: "ميدالية ذهبية",
  entries: { u_a: { n: "أ", at: ts(T) }, u_b: { n: "ب", at: ts(T) }, u_c: { n: "ج", at: ts(T) } }, createdAt: ts(T - 1000), updatedAt: ts(T) } });
db.docs.set("publicTournaments/OPENBBBB", { ver: 1, data: { name: "دوري المثقفين", ownerUid: "u_y", ownerName: "نواف", fmt: "league", max: 6, phase: "reg", emoji: "📚", color: "green",
  entries: { u_a: { n: "أ", at: ts(T) } }, createdAt: ts(T - 2000), updatedAt: ts(T - 10) } });
db.docs.set("publicTournaments/LIVECCCC", { ver: 1, data: { name: "دوري الأحد", ownerUid: "u_x", ownerName: "سارة", fmt: "league", max: 3, double: false, phase: "live", emoji: "🏆", color: "blue",
  entries: {}, playersList: ["مشاهد", "سارة", "فهد"], uids: { "مشاهد": "u_fan", "سارة": "u_x", "فهد": "u_p2" },
  matches: [{ p1: "سارة", p2: "فهد", s1: "3", s2: "1", round: 1, t: T - 60000 }, { p1: "مشاهد", p2: "سارة", s1: "", s2: "", round: 2 }, { p1: "فهد", p2: "مشاهد", s1: "", s2: "", round: 3 }],
  startedAt: ts(T - 3600000), createdAt: ts(T - 86400000), updatedAt: ts(T) } });
let ok = true;
const check = (n, v, x) => { if (!v) ok = false; console.log((v ? "PASS " : "FAIL ") + n + (x !== undefined ? " " + JSON.stringify(x) : "")); };
const txt = (p, id) => p.evaluate(i => (document.getElementById(i) || {}).innerText || "", id);
try {
  const shots = process.env.SHOTS; const shot = async (p, n) => { if (shots) { await sleep(700); await p.screenshot({ path: shots + "/" + n + ".png" }); } };
  const fan = await device(browser, db, "fan", { live: "none" });
  const errs = []; fan.on("pageerror", e => errs.push(String(e)));
  check("player bar: name + 3 stat pills", !!await until(async () => /مشاهد/.test(await txt(fan, "homeHero")) && await fan.evaluate(() => document.querySelectorAll("#homeHero .hm-pill").length === 3), 6000));
  check("feature tile shows the live broadcast first", /بث قريب|مباشر/.test(await txt(fan, "homeFeature")));
  check("icon grid: 8 tiles", await fan.evaluate(() => document.querySelectorAll("#homeGrid .hm-tile").length === 8));
  check("badges: 2 open tournaments, 1 live, 1 mine", await fan.evaluate(() => { const b = k => (document.querySelector(`#homeGrid [data-k="${k}"] em`) || {}).textContent; return b("tn") === "2" && b("live") === "1" && b("mine") === "1"; }));
  check("open tournaments row: 2 cards with prize", await fan.evaluate(() => document.querySelectorAll("#homeOpen .hm-card").length === 2 && /ميدالية ذهبية/.test(document.getElementById("homeOpen").innerText)));
  check("official tournament not on the home page itself", await fan.evaluate(() => document.getElementById("homeOfficial").style.display === "none"));
  await shot(fan, "home-fan");
  /* الصفحات */
  await fan.click('#homeGrid [data-k="mine"]');
  check("«بطولاتي» page: next match + active tournament", !!await until(async () => /أنت ضد سارة/.test(await txt(fan, "homeModalBody")) && /دوري الأحد/.test(await txt(fan, "homeModalBody")), 4000));
  await shot(fan, "home-mine");
  await fan.evaluate(() => spClose("homeModal")); await sleep(400);
  await fan.click('#homeGrid [data-k="results"]');
  check("«النتائج» page: latest result", !!await until(async () => /سارة/.test(await txt(fan, "homeModalBody")) && /دوري الأحد/.test(await txt(fan, "homeModalBody")), 4000));
  await shot(fan, "home-results");
  await fan.evaluate(() => spClose("homeModal")); await sleep(400);
  await fan.click('#homeGrid [data-k="live"]');
  check("«المباشر» page lists the broadcast", !!await until(() => fan.evaluate(() => document.querySelectorAll("#homeModalBody .hm-li.live").length === 1), 4000));
  await fan.evaluate(() => spClose("homeModal")); await sleep(400);
  await fan.click('#homeGrid [data-k="how"]');
  check("«طريقة اللعب» page: steps + 4 segments", !!await until(() => fan.evaluate(() => document.querySelectorAll("#homeModalBody .hm-step").length === 3 && document.querySelectorAll("#homeModalBody .hm-rule").length === 4), 4000));
  await shot(fan, "home-how");
  await fan.evaluate(() => spClose("homeModal")); await sleep(400);
  await fan.click('#homeGrid [data-k="official"]');
  check("«الرسمية» opens the official tournament", !!await until(() => fan.evaluate(() => tn.open && tn.mode === "official"), 4000));
  await fan.click('.bottom-nav .tab[data-sec="home"]'); await sleep(300);
  await fan.click("#homeOpen .hm-card");
  check("card opens the tournament", !!await until(() => fan.evaluate(() => typeof tn !== "undefined" && tn.open && tn.mode === "public"), 5000));
  const guest = await device(browser, db, "guest", { live: "none" });
  check("guest bar: brand + login", !!await until(async () => /سجال النخبة/.test(await txt(guest, "homeHero")) && /دخول/.test(await txt(guest, "homeHero")), 6000));
  await guest.click('#homeGrid [data-k="mine"]');
  check("guest «بطولاتي» goes to sign in", !!await until(() => guest.evaluate(() => document.getElementById("accountTab").classList.contains("active")), 4000));
  await shot(guest, "home-guest");
  check("no page errors", !errs.length, errs);
} catch (e) { ok = false; console.log("FAIL exception " + (e && e.stack || e)); }
await browser.close(); srv.close();
console.log(ok ? "ALL PASS" : "SOME FAILED");
process.exit(ok ? 0 : 1);
