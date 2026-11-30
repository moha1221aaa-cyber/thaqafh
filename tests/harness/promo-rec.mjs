/* لقطات فيديو شرح المنصة (video/src/Explainer.tsx): node tests/harness/promo-rec.mjs <مجلد> [أسماء اللقطات]
   كلها على الموقع نفسه ببيانات عرض وهمية (promo-lib.mjs)، وما تكتب شي في القاعدة الحقيقية. */
import { serve } from "./harness.mjs";
import { promoSeed, promoDevice, rec, FakeDB, launch, until, sleep } from "./promo-lib.mjs";
import fs from "node:fs";

const OUT = process.argv[2]; fs.mkdirSync(OUT, { recursive: true });
const ONLY = process.argv.slice(3);
const want = n => !ONLY.length || ONLY.includes(n);
const srv = await serve();
const browser = await launch({ wav: "silence.wav" });
const L = "room/main/liveMatches/round_2";
const scrollTo = (p, y, ms) => p.evaluate(([y, ms]) => new Promise(res => {
    const el = document.scrollingElement, y0 = el.scrollTop, t0 = performance.now();
    const f = t => { const k = Math.min(1, (t - t0) / ms), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; el.scrollTop = y0 + (y - y0) * e; k < 1 ? requestAnimationFrame(f) : res(); };
    requestAnimationFrame(f);
}), [y, ms]);
const tap = (p, sel) => p.evaluate(s => { const b = document.querySelector(s); if (b) b.click(); return !!b; }, sel);
const tapText = (p, sel, txt) => p.evaluate(([s, t]) => { const b = [...document.querySelectorAll(s)].find(x => x.textContent.includes(t) && x.offsetParent !== null); if (b) b.click(); return !!b; }, [sel, txt]);
const log = (n, r) => console.log(n, JSON.stringify(r));

async function site(fn) {
    const db = new FakeDB(20);
    promoSeed(db, "intro", { status: "ended" });
    const p = await promoDevice(browser, db, "u_p1");
    await until(() => p.evaluate(() => players.length > 0), 10000);
    await sleep(1800);
    await fn(p);
    await p.context().close();
}

if (want("home")) await site(async p => log("home", await rec(p, OUT, "home", async () => {
    await sleep(1200); await scrollTo(p, 620, 2600); await sleep(900); await scrollTo(p, 0, 1600); await sleep(600);
})));

if (want("tour")) await site(async p => log("tour", await rec(p, OUT, "tour", async () => {
    await sleep(500); await tap(p, '.bottom-nav .tab[data-sec="tournaments"]'); await sleep(1500);
    await tap(p, "#tnList .tn-item:nth-of-type(1)"); await sleep(1800);
    await scrollTo(p, 560, 2000); await sleep(800); await scrollTo(p, 0, 900);
    await tap(p, '#tnSub button[data-k="matches"]'); await sleep(1800);
    await scrollTo(p, 380, 1500); await sleep(800);
})));

if (want("majlis")) await site(async p => log("majlis", await rec(p, OUT, "majlis", async () => {
    await sleep(500); await tap(p, '.bottom-nav .tab[data-sec="majlis"]'); await sleep(2200);
    await tapText(p, "#majlis button", "الجلسة"); await sleep(2400);
    await tapText(p, "#majlis button", "الغرفة"); await sleep(1200);
})));

async function bc(scene, extra, fn) {
    const db = new FakeDB(20);
    promoSeed(db, scene, Object.assign({ ready1: true, ready2: true, hostSeen: Date.now(), seg: 1, sp: {} }, extra));
    const v = await promoDevice(browser, db, "u_v", { live: "round_2" });
    await sleep(3000);
    await fn(v, db);
    await v.context().close();
}

if (want("bc_intro")) await bc("intro", {}, async v => log("bc_intro", await rec(v, OUT, "bc_intro", async () => { await sleep(4500); })));

if (want("bc_q")) {
    const t = Date.now() + 3200;   /* الكلمات تطلع مع صوت المذيع: تبدأ بعد ~5.6 ث من qAt وتخلص ~7.8 ث */
    await bc("playing", { phase: "buzz", qIndex: 1, qAt: t, deadline: t + 15000, s1: 1, s2: 0, log: [1, -1, -1, -1, -1] }, async (v, db) => log("bc_q", await rec(v, OUT, "bc_q", async () => {
        await sleep(Math.max(0, t - Date.now()) + 9000);
        db.write({ op: "update", path: L, data: { phase: "answer", buzzer: 2, answerer: 2, ansAt: Date.now(), deadline: Date.now() + 7000, v: 5 } });
        await sleep(3200);
    })));
}

if (want("bc_seg2")) {
    const db = new FakeDB(20), now = Date.now();
    promoSeed(db, "playing", { seg: 1, sp: {}, sg: null, phase: "reveal", qIndex: 4, outcome: 1, s1: 3, s2: 1, log: [1, 1, 2, 1, 0], qAt: now - 9000, deadline: now + 60000, ready1: true, ready2: true, hostSeen: now, shown: { "0_4": "الفهد" } });
    const host = await promoDevice(browser, db, "host", { live: "round_2" });
    const v = await promoDevice(browser, db, "u_v", { live: "round_2" });
    await sleep(3500);
    const dock = t => host.evaluate(t => { const b = [...document.querySelectorAll("#sgDock button")].find(x => x.textContent.includes(t) && getComputedStyle(x).visibility !== "hidden"); if (b) b.click(); return !!b; }, t);
    const waitDock = t => until(() => host.evaluate(t => [...document.querySelectorAll("#sgDock button")].some(x => x.textContent.includes(t) && getComputedStyle(x).visibility !== "hidden" && getComputedStyle(x.closest(".sg-hold") || x).visibility !== "hidden"), t), 15000);
    await tap(host, ".bc-nextq");
    await until(() => db.data(L).seg === 2, 8000);
    await waitDock("ابدأ اختيار التصنيف"); await sleep(2600);
    log("bc_seg2", await rec(v, OUT, "bc_seg2", async () => {
        await sleep(700); await dock("ابدأ اختيار التصنيف");
        await waitDock("التالي: اختيار الحرف"); await sleep(900);
        await dock("التالي: اختيار الحرف"); await sleep(1200);
        await dock("ابدأ اختيار الحرف"); await waitDock("ابدأ الجولة"); await sleep(1500);
    }));
    await host.context().close(); await v.context().close();
}

if (want("bc_result")) {
    const order = [{ p1: "سعد", p2: "فهد", uid1: "u_p1", uid2: "u_p2", av1: "", av2: "", s1: 6, s2: 4, state: "done", applied: true }, { p1: "خالد", p2: "ناصر", uid1: "", uid2: "", av1: "", av2: "", s1: 0, s2: 0, state: "pending", applied: false }];
    await bc("playing", { phase: "reveal", qIndex: 4, s1: 6, s2: 4, log: [1, 1, 2, 1, 1] }, async (v, db) => log("bc_result", await rec(v, OUT, "bc_result", async () => {
        await sleep(600);
        db.write({ op: "update", path: L, data: { scene: "result", phase: "done", order, sceneAt: Date.now(), v: 9 } });
        await sleep(5200);
    })));
}

await browser.close(); srv.close();
