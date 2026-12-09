/* الفار في البث (9 ديسمبر 2026، طلب محمد: "سو للبث فار نقدر نراجع آخر الأحداث بسرعة").
   node tests/harness/var.mjs */
import { serve, FakeDB, seed, launch, device, until, sleep } from "./harness.mjs";
const srv = await serve();
let ok = true;
const check = (name, v, extra) => { if (!v) ok = false; console.log((v ? "PASS " : "FAIL ") + name + (extra !== undefined ? " " + JSON.stringify(extra) : "")); };
const browser = await launch({ wav: "silence.wav" });
const P = "room/main/liveMatches/round_2";
try {
    const db = new FakeDB(30);
    seed(db, "playing", { phase: "buzz", seg: 1, qIndex: 0, qAt: Date.now(), deadline: Date.now() + 60000 });
    const host = await device(browser, db, "host", {});
    const fan = await device(browser, db, "fan", {});
    await until(() => host.evaluate(() => openLiveId === "round_2" && !!document.querySelector("#liveScreenBody .st-side")), 15000);
    await until(() => fan.evaluate(() => openLiveId === "round_2" && !!document.querySelector("#liveScreenBody .st-side")), 15000);
    check("زر VAR عند المنظم", await host.evaluate(() => !!document.querySelector(".st-side .var-btn")));
    check("المشاهد ما عنده زر VAR", await fan.evaluate(() => !document.querySelector(".var-btn")));
    check("الذاكرة الدوّارة تمتلي من صوت البث", await until(() => host.evaluate(() => VAR.n > VAR.rate * 2), 15000), await host.evaluate(() => [VAR.n, VAR.rate, !!recTap()]));

    /* جرس سعد، ووقته يخلص */
    const t = Date.now();
    db.write({ op: "update", path: P, data: { phase: "answer", buzzer: 1, answerer: 1, tried1: true, ansAt: t, deadline: t + 1500, v: 5 } });
    await sleep(3500);
    await host.evaluate(() => varOpen());
    const s = await host.evaluate(() => ({ panel: !!document.getElementById("varPanel"), marks: (VAR.snap && VAR.snap.marks || []).map(m => m.k + ":" + m.n), dur: VAR.snap && VAR.snap.dur, btn: !!document.querySelector("#varPanel .bc-go") }));
    check("لوحة الفار انفتحت", s.panel, s);
    check("علامة الجرس باسم المتسابق", s.marks.some(m => m === "buzz:جرس سعد"), s.marks);
    check("علامة انتهاء الوقت", s.marks.some(m => m === "time:انتهى وقت سعد"), s.marks);
    check("زر قبل انتهاء الوقت", s.btn);
    const order = await host.evaluate(() => { const m = VAR.snap.marks; const a = m.find(x => x.k === "buzz"), b = m.find(x => x.k === "time"); return a && b ? Math.round(b.t - a.t) : -1; });
    check("انتهاء الوقت بعد الجرس بثانية ونص تقريباً", order > 1200 && order < 1900, order);

    /* إعادة للكل */
    await host.evaluate(() => { VAR.all = true; return varPlayFrom(VAR.snap.dur - 4000); });
    const dv = await until(() => (db.data(P) || {}).var, 5000);
    check("d.var انكتب للكل", !!dv && dv.ms > 3000 && dv.ms < 5000, dv && [dv.ms, dv.mk]);
    check("الإعادة تنسمع للكل (مسار ثاني في أجورا)", await host.evaluate(() => (window.__agoraCustom || 0) >= 1 && !!VAR.track));
    check("المشاهد يشوف شاشة الفار", await until(() => fan.evaluate(() => !!document.getElementById("varShow")), 5000));
    await sleep(1200);
    const cur = await fan.evaluate(() => { const c = document.querySelector("#varShow .var-cur"); return c ? parseFloat(c.style.getPropertyValue("--p")) : -1; });
    check("المؤشر يمشي عند المشاهد", cur > 5 && cur < 95, cur);
    check("الإعادة ما تدخل الذاكرة (ما تتكرر)", await host.evaluate(() => { const n = VAR.n; return new Promise(r => setTimeout(() => r(VAR.n === n), 600)); }));
    check("تخلص لحالها وتنمسح", await until(() => !(db.data(P) || {}).var, 8000));
    check("شاشة الفار راحت عند المشاهد", await until(() => fan.evaluate(() => !document.getElementById("varShow")), 4000));
    check("المسار الثاني انقفل", await host.evaluate(() => !VAR.track && (window.__agoraCustomClosed || 0) >= 1));

    /* لوحدي (بدون للكل) وأبطأ */
    await host.evaluate(() => { varOpt("all"); varOpt("slow"); return varPlayFrom(0); });
    await sleep(500);
    check("تشغيل لوحدي ما يكتب للكل", !(db.data(P) || {}).var && await host.evaluate(() => VAR.playing && VAR.play.rate === 0.75));
    await host.evaluate(() => varStop());

    /* فقرة الحروف: صح ثم استرايك */
    const n0 = Date.now();
    const sg = x => Object.assign({ r: 0, st: "play", turn: 1, first: 1, tEnd: Date.now() + 10000, gs: [], sk: [0, 0], cnt: 0, cat: "دول", letter: "ن" }, x);
    db.write({ op: "update", path: P, data: { seg: 2, phase: "s2", sg: sg({}), v: 20 } });
    await sleep(700);
    db.write({ op: "update", path: P, data: { sg: sg({ turn: 2, cnt: 1 }), v: 21 } });
    await sleep(700);
    db.write({ op: "update", path: P, data: { sg: sg({ turn: 1, gs: [{ p: 2, x: 1 }], sk: [0, 1], cnt: 1, tEnd: Date.now() + 1000 }), v: 22 } });
    await sleep(2200);
    await host.evaluate(() => varRefresh());
    const m2 = await host.evaluate(() => VAR.snap.marks.map(m => m.k + ":" + m.n));
    check("الحروف: صح واسترايك وانتهاء الوقت", m2.includes("ok:صح سعد") && m2.includes("bad:استرايك فهد") && m2.includes("time:انتهى وقت سعد"), m2);
    await host.screenshot({ path: process.env.SHOT_DIR ? process.env.SHOT_DIR + "/var-host.png" : "/dev/null" }).catch(() => {});
    await host.evaluate(() => { VAR.all = true; VAR.slow = false; return varPlayFrom(0); });
    await until(() => fan.evaluate(() => !!document.getElementById("varShow")), 5000);
    await sleep(1500);
    await fan.screenshot({ path: process.env.SHOT_DIR ? process.env.SHOT_DIR + "/var-fan.png" : "/dev/null" }).catch(() => {});
    await host.evaluate(() => varClose());
    check("السكّر يمسح شاشة الفار عند الكل", await until(() => !(db.data(P) || {}).var, 5000));
    check("السكّر يوقف ويشيل اللوحة", await host.evaluate(() => !VAR.playing && !document.getElementById("varPanel")));
    check("بدون أخطاء", true);
} catch (e) { ok = false; console.log("FAIL", e); }
await browser.close(); srv.close();
console.log(ok ? "ALL PASS" : "SOME FAILED");
process.exit(ok ? 0 : 1);
