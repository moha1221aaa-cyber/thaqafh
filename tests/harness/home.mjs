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
  check("your card: name + 3 stats spread across", !!await until(async () => /مشاهد/.test(await txt(fan, "homeHero")) && await fan.evaluate(() => document.querySelectorAll("#homeHero .hx-st").length === 3), 6000));
  check("name is not cut off on a narrow phone with big font", await fan.evaluate(() => { const b = document.querySelector(".hx-me-b b"); return b.scrollWidth <= b.clientWidth + 1 && b.clientWidth > 60; }));
  check("live broadcast card", /بث قريب|مباشر/.test(await txt(fan, "homeFeature")));
  check("no duplicate of the bottom tabs or «how to play» on home", await fan.evaluate(() => { const t = document.getElementById("home").innerText; return !/طريقة اللعب/.test(t) && !document.querySelector("#home .hx-mode, #home .hx-sc"); }));
  check("viewer card buttons: organize + mine (no admin tools)", await fan.evaluate(() => document.querySelectorAll("#homeHero .hx-act").length === 2 && !!document.querySelector('#homeHero [data-k="new"]') && (document.querySelector('#homeHero [data-k="mine"] em') || {}).textContent === "1" && !document.querySelector('#homeHero [data-k="admin"]')));
  check("no admin tools / videos / trial banner on a viewer's home", await fan.evaluate(() => !document.getElementById("home").contains(document.getElementById("adminControls")) && !document.getElementById("home").contains(document.getElementById("trialBanner"))));
  check("«your next matches» section", /مواجهاتك الجاية/.test(await txt(fan, "homeNext")) && /أنت ضد سارة/.test(await txt(fan, "homeNext")));
  check("«latest results» section", /آخر النتائج/.test(await txt(fan, "homeResults")) && /دوري الأحد/.test(await txt(fan, "homeResults")));
  check("open tournaments row: 2 cards with prize", await fan.evaluate(() => document.querySelectorAll("#homeOpen .hm-card").length === 2 && /ميدالية ذهبية/.test(document.getElementById("homeOpen").innerText)));
  check("official tournament not on the home page itself", await fan.evaluate(() => document.getElementById("homeOfficial").style.display === "none"));
  await shot(fan, "home-fan");
  /* الصفحات */
  await fan.click('#homeHero [data-k="mine"]');
  check("«بطولاتي» page: next match + active tournament", !!await until(async () => /أنت ضد سارة/.test(await txt(fan, "homeModalBody")) && /دوري الأحد/.test(await txt(fan, "homeModalBody")), 4000));
  await shot(fan, "home-mine");
  await fan.evaluate(() => spClose("homeModal")); await sleep(400);
  await fan.click('#homeResults .hm-h button');
  check("«النتائج» page: latest result", !!await until(async () => /سارة/.test(await txt(fan, "homeModalBody")) && /دوري الأحد/.test(await txt(fan, "homeModalBody")), 4000));
  await shot(fan, "home-results");
  await fan.evaluate(() => spClose("homeModal")); await sleep(400);
  await fan.click("#homeOpen .hm-card");
  check("card opens the tournament", !!await until(() => fan.evaluate(() => typeof tn !== "undefined" && tn.open && tn.mode === "public"), 5000));
  const guest = await device(browser, db, "guest", { live: "none" });
  check("guest bar: brand + login", !!await until(async () => /سجال النخبة/.test(await txt(guest, "homeHero")) && /دخول/.test(await txt(guest, "homeHero")), 6000));
  await guest.click('#homeHero .hx-btn.pri');
  check("guest «حساب جديد» goes to sign in", !!await until(() => guest.evaluate(() => document.getElementById("accountTab").classList.contains("active")), 4000));
  await shot(guest, "home-guest");
  /* المنظم: أدوات المنظم والفيديوهات داخل نافذة */
  const host = await device(browser, db, "host", { live: "none" });
  const herrs = []; host.on("pageerror", e => herrs.push(String(e)));
  check("admin card: 4 buttons incl. tools + videos", !!await until(() => host.evaluate(() => document.querySelectorAll("#homeHero .hx-act").length === 4 && !!document.querySelector('#homeHero [data-k="admin"]') && !!document.querySelector('#homeHero [data-k="videos"]')), 8000));
  check("admin tools hidden until opened", await host.evaluate(() => document.getElementById("rehearsalBtn").offsetParent === null));
  await host.evaluate(() => { for (const k of Object.keys(liveMatchesCache)) delete liveMatchesCache[k]; renderHome(); });
  check("live card stays when nothing is live", /ما فيه بث الحين/.test(await txt(host, "homeFeature")));
  check("action labels not truncated", await host.evaluate(() => [...document.querySelectorAll("#homeHero .hx-act span")].every(s => s.scrollWidth <= s.clientWidth + 1)));
  await shot(host, "home-host");
  await host.click("#homeFeature .hx-feat.idle");
  check("idle live card opens the live page", !!await until(() => host.evaluate(() => activeModalId === "homeModal"), 4000));
  await host.evaluate(() => spClose("homeModal")); await sleep(400);
  await host.click('#homeHero [data-k="admin"]');
  check("admin tools open in a window", !!await until(() => host.evaluate(() => activeModalId === "hmToolsModal" && document.getElementById("rehearsalBtn").offsetParent !== null && document.getElementById("hmToolsVideos").style.display === "none"), 4000));
  await shot(host, "home-tools");
  await host.evaluate(() => goBackModal()); await sleep(400);
  await host.click('#homeHero [data-k="videos"]');
  check("videos open in the same window", !!await until(() => host.evaluate(() => activeModalId === "hmToolsModal" && document.getElementById("videosSection").offsetParent !== null && document.getElementById("hmToolsAdmin").style.display === "none"), 4000));
  check("no page errors", !errs.length && !herrs.length, errs.concat(herrs));
} catch (e) { ok = false; console.log("FAIL exception " + (e && e.stack || e)); }
await browser.close(); srv.close();
console.log(ok ? "ALL PASS" : "SOME FAILED");
process.exit(ok ? 0 : 1);
