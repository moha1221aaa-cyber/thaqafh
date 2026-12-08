/* إصلاحات بث 7 ديسمبر 2026 (المراجعة: /event):
   1) ضغطتين على "ابدأ المواجهة الأولى" كانت تقفز البث للختام
   2) الختم لو فشل: البث يسأل المنظم (أعد المحاولة / كمّل بدون ختم) بدل ما يكمل لحاله، والأسئلة ما تنحرق في السجل إلا بعد ما تنختم
   3) التسجيل ينحفظ في الجهاز وسط البث (كل دقيقة ولما الصفحة تروح للخلفية)، وينرفع لحاله بعدين
   4) ضد وند: بدون حد للأسئلة (انشال 8 ديسمبر بطلب محمد) وزر تصنيف عشوائي
   node tests/harness/fixes-dec8.mjs */
import { serve, FakeDB, seed, launch, device, until, sleep, liveDoc, PORT, QUESTIONS } from "./harness.mjs";

const DU_CATS_T = ["أندية", "لاعبين", "دول", "أكلات", "شخصيات"];
const srv = await serve();
let ok = true;
const check = (name, v, extra) => { if (!v) ok = false; console.log((v ? "PASS " : "FAIL ") + name + (extra !== undefined ? " " + JSON.stringify(extra) : "")); };
const browser = await launch({ wav: "silence.wav" });
const vp = { width: 360, height: 740 };
const opened = p => until(() => p.evaluate(() => document.getElementById("liveScreen")?.classList.contains("open")), 8000);
try {
    /* ===== 1) ضغطتين على "ابدأ المواجهة الأولى" ===== */
    {
        const db = new FakeDB(120);
        seed(db, "opening", { cur: -1, phase: "wait", questions: [] });
        const d0 = liveDoc(db);
        db.docs.get("room/main/liveMatches/round_2").data.order = [d0.order[0]];   /* مواجهة وحدة مثل بث 7 ديسمبر */
        const host = await device(browser, db, "host", { viewport: vp });
        await opened(host);
        await until(() => host.$(".bc-go"), 6000);
        await host.evaluate(() => { bcNext(false); bcNext(false); setTimeout(() => bcNext(false), 30); });
        const d1 = await until(() => { const d = liveDoc(db); return d.scene !== "opening" ? d : null; }, 6000);
        await sleep(1500);
        const d2 = liveDoc(db);
        check("3 ضغطات سريعة ← المواجهة الأولى بس (مو الختام)", d1 && d2.scene === "intro" && d2.cur === 0 && d2.order[0].state === "pending", { scene: d2.scene, cur: d2.cur });
        check("وانكتبت مرة وحدة", d2.v === 2, d2.v);
        /* ضغطة متأخرة من شاشة قديمة (الجهاز للحين يشوف الافتتاح والبث صار على المواجهة) ← ما تسوي شي */
        await host.evaluate(() => { liveMatchesCache[openLiveId] = Object.assign({}, liveMatchesCache[openLiveId], { scene: "opening", cur: -1 }); bcNext(false); });
        await sleep(1500);
        check("ضغطة من شاشة قديمة ما تنقل البث", liveDoc(db).scene === "intro" && liveDoc(db).v === 2, { scene: liveDoc(db).scene, v: liveDoc(db).v });
        /* بعد النتيجة: "ختام الجولة" يشتغل عادي */
        db.docs.get("room/main/liveMatches/round_2").data = Object.assign(liveDoc(db), { scene: "result", phase: "done", order: [Object.assign({}, liveDoc(db).order[0], { state: "done" })] });
        db.docs.get("room/main/liveMatches/round_2").ver++;
        await host.evaluate(() => liveTx(openLiveId, () => ({ fb1: 1 })));
        await until(() => host.evaluate(() => liveMatchesCache[openLiveId].scene === "result"), 4000);
        await host.evaluate(() => bcNext(false));
        check("من النتيجة: الزر يودي للختام", !!await until(() => liveDoc(db).scene === "closing", 5000), liveDoc(db).scene);
        await host.context().close();
    }

    /* ===== 2) الختم فشل ← سؤال المنظم ===== */
    const sealApi = state => ({
        answer: b => {
            if (b.action !== "seal") return { status: 400, json: {} };
            state.calls++;
            if (state.calls <= state.fail) return { status: 502, json: { error: "down" } };
            if (b.boxes) return { boxes: b.boxes.map((x, i) => "BOX" + i) };
            return { items: b.items.map(q => ({ text: q.text, seal: "SEAL" })) };
        }
    });
    for (const accept of [true, false]) {
        const db = new FakeDB(30);
        seed(db, "intro");
        db.docs.delete("room/main/liveMatches/round_2");
        const st = { calls: 0, fail: 1 };
        const host = await device(browser, db, "host", { viewport: vp, api: sealApi(st) });
        await sleep(1500);
        const dialogs = [];
        host.removeAllListeners("dialog");
        host.on("dialog", d => { dialogs.push(d.message()); accept ? d.accept() : d.dismiss(); });
        const hist0 = (db.data("room/main/liveDiag/_qhistory") || { texts: [] }).texts.length;
        await host.evaluate(() => { window.bcAskStart = async () => ({ at: 0 }); return bcStartRound(2); });
        const d = await until(() => { const x = liveDoc(db); return x && x.order ? x : null; }, 10000);
        const sealDialog = dialogs.some(m => /ما انختمت/.test(m));
        if (accept) {
            check("الختم فشل ← نافذة تسأل المنظم", sealDialog, dialogs);
            check("أعد المحاولة ← البث بدأ مختوم", d && d.order.every(o => o.boxed) && st.calls === 3, { calls: st.calls, boxed: d && d.order.map(o => !!o.boxed) });
            const hist = (db.data("room/main/liveDiag/_qhistory") || { texts: [] }).texts.length;
            /* بنك الاختبار 5 أسئلة (+ سؤال احتياطي)، فالمواجهتين تتشارك: المهم إن السجل انكتب مرة وحدة بعد النجاح (مو مع المحاولة الفاشلة) */
            const plan = JSON.parse((await until(() => db.data("liveSecrets/round_2"), 5000) || {}).plan || "[]");
            const uniq = new Set(plan.flatMap(m => m.qs.map(q => q.text))).size;
            check("السجل فيه أسئلة المحاولة الناجحة", hist - hist0 === uniq && uniq >= QUESTIONS.length, { added: hist - hist0, uniq });
        } else {
            check("كمّل بدون ختم ← البث بدأ بدون ختم (بعد السؤال)", sealDialog && d && d.order.every(o => !o.boxed), dialogs);
            const hist = (db.data("room/main/liveDiag/_qhistory") || { texts: [] }).texts.length;
            check("وما انحرقت أسئلة في السجل قبل ما تنسأل", hist === hist0, { hist0, hist });
            /* المواجهة تبدأ ← أسئلتها تنحفظ في السجل */
            await until(() => host.evaluate(() => liveMatchesCache[openLiveId] && liveMatchesCache[openLiveId].scene === "opening"), 6000);
            await host.evaluate(() => bcNext(false));
            await until(() => liveDoc(db).scene === "intro", 5000);
            const h2 = await until(() => { const x = (db.data("room/main/liveDiag/_qhistory") || { texts: [] }).texts.length; return x > hist0 ? x : null; }, 5000);
            check("بث بدون ختم: أسئلة المواجهة تنحفظ في السجل لما تبدأ", h2 - hist0 === 5, { added: h2 && h2 - hist0 });
        }
        await host.context().close();
    }

    /* ===== 3) التسجيل ينحفظ وسط البث ===== */
    {
        const db = new FakeDB(30);
        seed(db, "intro", { hostSeen: Date.now() });
        const host = await device(browser, db, "host", { viewport: vp });
        await opened(host);
        check("التسجيل بدأ وله رقم ثابت", !!await until(() => host.evaluate(() => REC.id === "round_2" && REC.mr && REC.mr.state === "recording" && /_round_2$/.test(REC.rid)), 8000));
        await sleep(2500);
        await host.evaluate(() => recFlushSoon());   /* نفس اللي يصير لما الصفحة تروح للخلفية */
        const saved = await until(() => host.evaluate(async () => { const l = await recLocal("all"); return l.length === 1 && l[0].partial && l[0].rid === REC.rid && l[0].audio.size > 0 ? { size: l[0].audio.size, dur: l[0].meta.dur } : null; }), 5000);
        check("الصفحة راحت للخلفية ← التسجيل انحفظ في الجهاز (partial)", !!saved, saved);
        check("كل دقيقة بعد (REC_SAVE_MS)", await host.evaluate(() => REC_SAVE_MS === 60000));
        check("التسجيل الشغال ما يطلع في قائمة ارفع", await host.evaluate(async () => { recUpload(REC.rid); await new Promise(r => setTimeout(r, 300)); return !REC_UP[REC.rid]; }));
        /* الصفحة انقفلت فجأة: صفحة جديدة لنفس المنظم تلقاه في الجهاز وترفعه لحالها */
        const ctx = host.context();
        const ups = [];
        await ctx.route(/api\.cloudinary\.com/, r => { ups.push(r.request().url()); r.fulfill({ contentType: "application/json", body: JSON.stringify({ secure_url: "https://res.cloudinary.com/x/video/upload/v1/a.webm" }) }); });
        await host.goto(`http://127.0.0.1:${PORT}/index.html?as=host`);   /* الصفحة تشيل ?as من الرابط، فنكتبه */
        const up = await until(() => { const l = db.data("liveSecrets/_recs"); return l && l.list && l.list.length ? l.list : null; }, 15000);
        check("فتح الموقع بعدها ← التسجيل الباقي ارتفع لحاله", !!up && ups.length === 1, { up, ups: ups.length });
        check("وانشال من الجهاز", !!await until(() => host.evaluate(async () => (await recLocal("all")).length === 0), 5000));
        await ctx.close();
    }

    /* ===== 4) ضد وند: بدون حد للأسئلة (8 ديسمبر 2026، طلب محمد)، وتصنيف عشوائي ===== */
    {
        const db = new FakeDB(30);
        const now = Date.now();
        const sg = { r: 0, st: "play", cat: "شخصيات", at: now, n: 22, first: 1, turn: 2, c: ["شخصيات", "شخصيات"], rd: [1, 1], q: 10, gs: [], win: 0, why: "", reveal: [], items: [], used: [], ul: [], sk: [0, 0], cnt: 0, wheel: null, tEnd: now + 25000 };
        seed(db, "playing", { seg: 4, phase: "s4", sp: {}, s1: 4, s2: 7, ready1: true, ready2: true, sg });
        const host = await device(browser, db, "host", { viewport: vp });
        await opened(host);
        await until(() => host.$("#sgDock .du-act"), 6000);
        check("ما فيه تنبيه حد", await host.evaluate(() => !document.querySelector("#sgDock .du-left")));
        check("العداد بدون حد", await host.evaluate(() => /أسئلة:\s*10\s*$/.test(((document.querySelector(".du-q") || {}).textContent || "").trim())));
        await host.evaluate(() => duAnswer(1));
        const d = await until(() => { const x = liveDoc(db); return x.sg.q === 11 ? x : null; }, 5000);
        check("السؤال 11: الجولة للحين شغالة", d && d.sg.st === "play" && d.sg.turn === 1, d && { st: d.sg.st, q: d.sg.q });
        await host.context().close();
    }
    {
        const db = new FakeDB(30);
        const now = Date.now();
        const sg = { r: 0, st: "cat", cat: "", at: now, n: 3, first: 1, turn: 0, c: ["", ""], rd: [0, 0], q: 0, gs: [], win: 0, why: "", reveal: [], items: [], used: [], ul: [], sk: [0, 0], cnt: 0, wheel: null, tEnd: 0 };
        seed(db, "playing", { seg: 4, phase: "s4", sp: {}, ready1: true, ready2: true, sg });
        const host = await device(browser, db, "host", { viewport: vp });
        await opened(host);
        const b = await until(() => host.$("#sgDock .du-rand"), 6000);
        check("زر عشوائي للمقدم", !!b);
        await host.evaluate(() => duSetRoundCat(-1));
        const d = await until(() => { const x = liveDoc(db); return x.sg.st === "pick" ? x : null; }, 5000);
        check("العشوائي اختار تصنيف من القائمة", d && DU_CATS_T.includes(d.sg.cat), d && d.sg.cat);
        await host.context().close();
    }
} catch (e) {
    ok = false; console.log("ERROR", e && e.stack);
}
await browser.close();
srv.close();
console.log(ok ? "ALL PASS" : "SOME FAILED");
process.exit(ok ? 0 : 1);
