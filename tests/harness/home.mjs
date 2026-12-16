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
  const fan = await device(browser, db, "fan", { live: "none" });
  const errs = []; fan.on("pageerror", e => errs.push(String(e)));
  check("hero greets the user with platform stats", !!await until(async () => /أهلاً/.test(await txt(fan, "homeHero")) && /بطولة جارية/.test(await txt(fan, "homeHero")), 6000));
  check("my next match from the public tournament", /مواجهتك الجاية/.test(await txt(fan, "homeMine")) && /سارة/.test(await txt(fan, "homeMine")));
  check("open tournaments: both shown with prize", await fan.evaluate(() => document.querySelectorAll("#homeOpen .hm-card").length === 2 && /ميدالية ذهبية/.test(document.getElementById("homeOpen").innerText)));
  check("latest result shown", /سارة/.test(await txt(fan, "homeResults")) && /دوري الأحد/.test(await txt(fan, "homeResults")));
  check("no «how to take part» for someone already playing", (await txt(fan, "homeHow")) === "");
  check("official tournament is its own section", await fan.evaluate(() => document.getElementById("homeOfficial").style.display !== "none" && /البطولة الرسمية/.test(document.getElementById("homeOfficial").innerText)));
  check("admin tools and empty videos hidden", await fan.evaluate(() => document.getElementById("adminControls").style.display === "none" && document.getElementById("videosSection").style.display === "none"));
  await fan.click("#homeOpen .hm-card");
  check("card opens the tournament", !!await until(() => fan.evaluate(() => typeof tn !== "undefined" && tn.open && tn.mode === "public"), 5000));
  const guest = await device(browser, db, "guest", { live: "none" });
  check("guest hero: brand + sign up", !!await until(async () => /سجال النخبة/.test(await txt(guest, "homeHero")) && /سجّل وابدأ/.test(await txt(guest, "homeHero")), 6000));
  check("guest sees «how to take part»", !!await until(async () => /كيف تشارك/.test(await txt(guest, "homeHow")), 4000));
  check("guest has no «my tournaments»", (await txt(guest, "homeMine")) === "");
  check("no page errors", !errs.length, errs);
} catch (e) { ok = false; console.log("FAIL exception " + (e && e.stack || e)); }
await browser.close(); srv.close();
console.log(ok ? "ALL PASS" : "SOME FAILED");
process.exit(ok ? 0 : 1);
