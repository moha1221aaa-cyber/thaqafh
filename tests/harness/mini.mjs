/* البث التجريبي المصغر (8 ديسمبر 2026، طلب محمد): وقت المسابقة التجريبية، مواجهة وحدة بفقرات مختصرة
   (سؤالين، وجولة وحدة لكل فقرة) للشرح أو لكشف الأخطاء، والنتيجة ما تنكتب في أي جدول.
   node tests/harness/mini.mjs */
import { serve, FakeDB, seed, launch, device, until, sleep } from "./harness.mjs";
const srv = await serve();
let ok = true;
const check = (name, v, extra) => { if (!v) ok = false; console.log((v ? "PASS " : "FAIL ") + name + (extra !== undefined ? " " + JSON.stringify(extra) : "")); };
const browser = await launch({ wav: "silence.wav" });
try {
    const db = new FakeDB(30);
    seed(db, "result", { status: "ended", sceneAt: Date.now() - 60000 });
    const cur = db.data("league/current");
    cur.trial = { startedAt: Date.now(), n: 4 };
    db.docs.set("league/current", { ver: 2, data: cur });
    const host = await device(browser, db, "host", { live: "none" });
    await until(() => host.evaluate(() => !!leagueTrial), 15000);
    check("زر البث المصغر يطلع وقت التجربة", await until(() => host.evaluate(() => { const b = document.getElementById("trialMiniBtn"); return !!b && b.style.display !== "none"; }), 5000));

    await host.evaluate(() => { window.uiConfirm = async () => true; bcStartMini(); });
    const d = await until(() => db.data("room/main/liveMatches/round_trialmini"), 20000);
    check("انفتح بث round_trialmini", !!d);
    check("مصغر وتجريبي وباسمه", d && d.mini === 1 && d.trial === 1 && d.round === "التجريبية المصغرة" && d.status === "live", d && [d.mini, d.trial, d.round, d.status]);
    check("مواجهة وحدة: أول مواجهة ما انلعبت (سعد ضد فهد) بحساباتهم", d && d.order.length === 1 && d.order[0].p1 === "سعد" && d.order[0].p2 === "فهد" && d.order[0].uid1 === "u_p1", d && d.order);
    check("شاشة البث انفتحت", await until(() => host.evaluate(() => openLiveId === "round_trialmini" && document.getElementById("liveScreen").classList.contains("open")), 8000));

    const r = await host.evaluate(() => {
        const m = { mini: 1 }, n = {};
        const sgDone = seg => ({ status: "live", seg, cur: 0, s1: 0, s2: 0, sp: {}, order: [{}], sg: { r: 0, st: "done" } });
        const a = sgNextUpd(Object.assign(sgDone(2), m), 1000), b = sgNextUpd(sgDone(2), 1000), c = sgNextUpd(Object.assign(sgDone(3), m), 1000);
        return {
            r2: sgRounds(2, m), r3: sgRounds(3, m), r4: sgRounds(4, m), normal: sgRounds(2, n),
            q: pickLiveQuestions([], bcQN(m)).length, qn: pickLiveQuestions([], bcQN(n)).length,
            afterS2: a && a.seg, normalS2: b && b.sg && b.sg.r, afterS3: c && c.seg
        };
    });
    check("جولة وحدة لكل فقرة (والعادي 3)", r.r2 === 1 && r.r3 === 1 && r.r4 === 1 && r.normal === 3, r);
    check("سؤالين بالجرس (والعادي 5)", r.q === 2 && r.qn === 5, r);
    check("بعد أول جولة حروف ← خمّن الكلمة، وبعدها ← ضد وند", r.afterS2 === 3 && r.afterS3 === 4 && r.normalS2 === 1, r);

    /* بث التجربة الكامل ما يبدأ والمصغر شغال: يسأل يقفله (9 ديسمبر 2026)، والإلغاء يخليه */
    const alerts = [];
    host.on("dialog", dlg => { alerts.push(dlg.message()); dlg.dismiss().catch(() => {}); });
    await host.evaluate(() => { renderLiveBars(); window.__endBtn = !!document.querySelector('.live-bar[data-id="round_trialmini"] .lb-end'); window.uiConfirm = async m => { window.__lastConfirm = m; return false; }; bcAskStart = async () => ({ at: 0 }); bcStartRound(2); });
    await sleep(1500);
    alerts.push(await host.evaluate(() => window.__lastConfirm || ""));
    check("بث التجربة الكامل ما يبدأ والمصغر شغال (يسأل يقفله)", !db.data("room/main/liveMatches/round_trialall") && alerts.some(t => /بث ثاني شغال/.test(t) && /المصغرة/.test(t)), alerts);
    check("المصغر باقي شغال لو ألغى", (db.data("room/main/liveMatches/round_trialmini") || {}).status === "live");

    /* كل بث قناة صوت لحاله، وشريط البث فيه زر إنهاء للمنظم */
    const ch = await host.evaluate(() => ({ a: bcChannelOf("round_trialall"), b: bcChannelOf("round_trialmini"), c: bcChannelOf("round_1"), end: window.__endBtn }));
    check("قناة صوت لكل بث", ch.a === "thaqafah_live_round_trialall" && ch.b === "thaqafah_live_round_trialmini" && ch.c === "thaqafah_live_round_1", ch);
    check("زر إنهاء على شريط البث للمنظم", ch.end, ch);

    /* النتيجة ما تنحسب */
    const before = JSON.stringify(db.data("league/current").matches);
    db.write({ op: "update", path: "room/main/liveMatches/round_trialmini", data: { order: [Object.assign({}, d.order[0], { state: "done", s1: 3, s2: 1 })] } });
    await sleep(800);
    await host.evaluate(() => bcApplyResults("round_trialmini"));
    await sleep(1500);
    check("نتيجة البث المصغر ما تنكتب في جدول التجربة", JSON.stringify(db.data("league/current").matches) === before);

    /* بيانات المسابقة ما وصلت من السيرفر (النسخة المحفوظة بس): البث ما يبدأ (8 ديسمبر انفتح بث الجولة 1 بالغلط) */
    const guard = await host.evaluate(async () => { leagueFresh = false; window.__lastConfirm = ""; window.uiConfirm = async m => { window.__lastConfirm = m; return true; }; await bcStartRound(2); const r = { c: window.__lastConfirm }; leagueFresh = true; return r; });
    await sleep(800);
    check("قبل ما توصل البيانات من السيرفر البث ما يبدأ", guard.c === "" && (db.data("room/main/liveMatches/round_trialmini") || {}).status === "live" && !db.data("room/main/liveMatches/round_trialall"), guard);
    const cached = await host.evaluate(() => JSON.parse(localStorage.getItem(LEAGUE_CACHE_KEY) || "{}").trial);
    check("النسخة المحفوظة في الجوال فيها التجربة", !!cached, cached);

    /* الموافقة على «اقفله وابدأ» تقفل البث الثاني */
    const closed = await host.evaluate(() => { window.uiConfirm = async () => true; return bcCloseOthers("round_trialall"); });
    await sleep(1200);
    check("اقفله وابدأ: البث الثاني انتهى", closed === true && (db.data("room/main/liveMatches/round_trialmini") || {}).status === "ended", closed);

    const errs = host.__logs.filter(l => /PAGEERROR/.test(l));
    check("no page errors", !errs.length, errs.slice(0, 3));
    await host.context().close();
} catch (e) {
    ok = false; console.log("ERROR", e && e.stack);
}
await browser.close();
srv.close();
console.log(ok ? "ALL PASS" : "SOME FAILED");
process.exit(ok ? 0 : 1);
