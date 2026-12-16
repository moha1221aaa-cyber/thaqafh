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
  check("official broadcast shows on the home page", !!await until(async () => /مباشر الحين|بث قريب/.test(await txt(fan, "homeFeature")) && /استمع/.test(await txt(fan, "homeFeature")), 6000));
  await fan.evaluate(() => { liveMatchesCache.round_pLIVECCCC = { status: "live", pub: "LIVECCCC", pubName: "دوري الأحد", hostUid: "u_x", round: "2", order: [{ p1: "مشاهد", p2: "سارة" }], cur: 0, scene: "opening", s1: 0, s2: 0, updatedAt: bcNow(), hostSeen: bcNow() }; renderHome(); pbOpen("LIVECCCC"); });
  check("a public tournament broadcast stays off the home page", await fan.evaluate(() => { delete liveMatchesCache.round_2; renderHome(); return !document.getElementById("homeFeature").innerHTML.trim() && !/مباشر الحين|البث مباشر|استمع/.test(document.getElementById("home").innerText); }));
  const okBc = !!await until(() => fan.evaluate(() => !!document.querySelector(".pb-bc.on")), 5000);
  check("broadcast button inside its tournament", okBc);
  await fan.evaluate(() => showTab(null, "home")); await sleep(500);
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
  check("no tagline on the guest card", !/المعرفة سجال/.test(await txt(guest, "homeHero")));
  check("signed-in device waits instead of showing login", await guest.evaluate(() => { authReady = false; localStorage.setItem("thq:in", "1"); renderHome(); renderFullAccountPage();
    const ok = !!document.querySelector("#homeHero .hx-wait") && !/دخول/.test(document.getElementById("homeHero").innerText) && !!document.querySelector("#fullAccountView .auth-wait");
    authReady = true; localStorage.removeItem("thq:in"); renderHome(); renderFullAccountPage(); return ok; }));
  await guest.click('#homeHero .hx-btn.pri');
  check("guest «حساب جديد» goes to sign in", !!await until(() => guest.evaluate(() => document.getElementById("accountTab").classList.contains("active")), 4000));
  await shot(guest, "home-guest");
  /* المنظم: أدوات المنظم والفيديوهات داخل نافذة */
  const host = await device(browser, db, "host", { live: "none" });
  const herrs = []; host.on("pageerror", e => herrs.push(String(e)));
  check("admin card: 3 buttons, tools but no videos (hidden for now)", !!await until(() => host.evaluate(() => document.querySelectorAll("#homeHero .hx-act").length === 3 && !!document.querySelector('#homeHero [data-k="admin"]') && !document.querySelector('#homeHero [data-k="videos"]')), 8000));
  check("admin tools hidden until opened", await host.evaluate(() => document.getElementById("rehearsalBtn").offsetParent === null));
  check("action labels not truncated", await host.evaluate(() => [...document.querySelectorAll("#homeHero .hx-act span")].every(s => s.scrollWidth <= s.clientWidth + 1)));
  await shot(host, "home-host");
  await host.click('#homeHero [data-k="admin"]');
  check("admin tools open in a window", !!await until(() => host.evaluate(() => activeModalId === "hmToolsModal" && document.getElementById("rehearsalBtn").offsetParent !== null && document.getElementById("hmToolsVideos").style.display === "none"), 4000));
  await shot(host, "home-tools");
  await host.evaluate(() => goBackModal()); await sleep(400);
  check("no page errors", !errs.length && !herrs.length, errs.concat(herrs));
} catch (e) { ok = false; console.log("FAIL exception " + (e && e.stack || e)); }
await browser.close(); srv.close();
console.log(ok ? "ALL PASS" : "SOME FAILED");
process.exit(ok ? 0 : 1);
