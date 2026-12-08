/* إصلاحات 8 ديسمبر 2026 (شكوى محمد بعد بث 7 ديسمبر: الصوت ينقطع عند الدور، تأخير، الضغط أكثر من مرة، بدء البث يطول):
   1) الكتم بالدور من جهة السامع: مايك المتسابق اللي مو دوره يظل منشور، وكل جهاز يخلي صوته صفر (ضد وند: الاثنين ينسمعون)
   2) جوال المتسابق ومايكه مفتوح: المؤثرات عنده أخف (إلغاء الصدى ما ياكل كلامه)
   3) أزرار المقدم: الضغطة الثانية ما تنحسب (لا على الشاشة القديمة ولا على زر الشاشة الجديدة بنفس اللحظة)
   4) بدء البث: النافذة على طول، ضغطة وحدة، والذكاء الاصطناعي له حد أقصى، وشاشة "جاري تجهيز البث"
   5) لحظة التشويق قبل الكشف 0.8 ث
   node tests/harness/fixes-dec8b.mjs */
import { serve, FakeDB, seed, launch, device, until, sleep, liveDoc } from "./harness.mjs";

const srv = await serve();
let ok = true;
const check = (name, v, extra) => { if (!v) ok = false; console.log((v ? "PASS " : "FAIL ") + name + (extra !== undefined ? " " + JSON.stringify(extra) : "")); };
const browser = await launch({ wav: "silence.wav" });
const vp = { width: 360, height: 740 };
const opened = p => until(() => p.evaluate(() => document.getElementById("liveScreen")?.classList.contains("open")), 8000);
const bump = (db, patch) => { const r = db.docs.get("room/main/liveMatches/round_2"); Object.assign(r.data, patch); r.ver++; };
/* ضغطة حقيقية (click) على زر المقدم اللي يبدأ onclick حقه بالاسم */
const tap = (p, fn) => p.evaluate(f => { const b = [...document.querySelectorAll("#liveScreen button[onclick], #sgDock button[onclick]")].find(x => (x.getAttribute("onclick") || "").startsWith(f + "(")); if (b) b.click(); return !!b; }, fn);
try {
    /* ===== 1 + 2) الكتم بالدور من جهة السامع ===== */
    {
        const db = new FakeDB(30);
        const now = Date.now();
        const sg = { r: 0, st: "play", cat: "مدن", letter: "ب", at: now, n: 5, first: 1, turn: 1, items: ["مدن", "دول"], used: [], ul: [], wheel: null, tEnd: now + 60000, cnt: 0, gs: [], sk: [0, 0] };
        seed(db, "playing", { seg: 2, phase: "s2", sp: {}, sg, ready1: true, ready2: true, hostSeen: now });
        const host = await device(browser, db, "host", { viewport: vp });
        const p1 = await device(browser, db, "p1", { viewport: vp });
        const p2 = await device(browser, db, "p2", { viewport: vp });
        await Promise.all([opened(host), opened(p1), opened(p2)]);
        /* أجهزة تسمع: نحط المتسابقين كمستخدمين بعيدين بأرقامهم الحقيقية ونتابع setVolume */
        const addRemotes = p => p.evaluate(() => {
            window.__vol = {};
            const mk = uid => { const n = bcNumUid(uid); return { uid: n, hasAudio: true, audioTrack: { setVolume: v => { window.__vol[uid] = v; }, play() {}, stop() {}, getVolumeLevel: () => 0 } }; };
            bcClient.remoteUsers = [mk("u_p1"), mk("u_p2"), mk("u_host")];
        });
        await until(() => host.evaluate(() => !!bcClient), 6000);
        await until(() => p1.evaluate(() => !!bcClient && !!bcTrack), 8000);
        await addRemotes(host); await addRemotes(p1);
        const vols = p => until(() => p.evaluate(() => window.__vol && "u_p1" in window.__vol && "u_p2" in window.__vol ? window.__vol : null), 3000);
        let hv = await vols(host);
        /* 8 ديسمبر 2026 (طلب محمد): الكتم بالدور في فقرة الأسئلة بس، والحروف وخمّن الكلمة وضد وند الاثنين ينسمعون */
        check("فقرة الحروف: الاثنين ينسمعون", hv && hv.u_p1 === 100 && hv.u_p2 === 100, hv);
        check("وفهد ما يطلع له إن صوته ما يوصل", await p2.evaluate(() => !/صوتك ما يوصل/.test(document.getElementById("liveScreen").textContent)));
        /* فقرة الأسئلة: بعد الجرس صاحب الجواب بس */
        bump(db, { seg: 1, phase: "answer", answerer: 1, buzzer: 1, sg: null, deadline: Date.now() + 60000, v: 9 });
        await host.evaluate(() => liveTx(openLiveId, () => ({ fb1: 1 })));
        hv = await until(() => host.evaluate(() => window.__vol.u_p1 === 100 && window.__vol.u_p2 === 0 ? window.__vol : null), 4000);
        check("فقرة الأسئلة، جواب سعد: المنظم يسمع سعد ويكتم فهد عنده", !!hv, await host.evaluate(() => window.__vol));
        check("مايك فهد نفسه للحين منشور ومو مكتوم (ما يعيد الاشتراك لما يجي دوره)", await until(() => p2.evaluate(() => !!bcTrack && !window.__micMuted && bcShouldPublish(liveMatchesCache[openLiveId])), 6000));
        check("فهد يشوف إن صوته ما يوصل لين ينتهي الدور", !!await until(() => p2.evaluate(() => /صوتك ما يوصل/.test(document.getElementById("liveScreen").textContent)), 4000));
        const pubs0 = await p2.evaluate(() => window.__agora.publishes);
        bump(db, { answerer: 2, buzzer: 1, passed: true, tried1: true });
        await host.evaluate(() => liveTx(openLiveId, () => ({ fb1: 2 })));
        hv = await until(() => host.evaluate(() => window.__vol.u_p2 === 100 && window.__vol.u_p1 === 0 ? window.__vol : null), 4000);
        check("الجواب انتقل لفهد: صوته يرجع على طول عند السامع، وسعد ينكتم", !!hv, await host.evaluate(() => window.__vol));
        check("وبدون نشر جديد لمايك فهد", (await p2.evaluate(() => window.__agora.publishes)) === pubs0 && !(await p2.evaluate(() => window.__micMuted)));
        check("المؤثرات أخف في جوال صاحب المايك المفتوح وقت اللعب (35%)", !!await until(() => p2.evaluate(() => CINE.duckV === 0.35), 4000));
        check("والمنظم عنده المؤثرات كاملة", await host.evaluate(() => CINE.duckV === 1));
        /* ضد وند: الاثنين ينسمعون */
        const sg4 = { r: 0, st: "play", cat: "شخصيات", at: now, n: 7, first: 1, turn: 1, c: ["شخصيات", "شخصيات"], rd: [1, 1], q: 1, gs: [], win: 0, why: "", reveal: [], items: [], used: [], ul: [], sk: [0, 0], cnt: 0, wheel: null, tEnd: now + 25000 };
        bump(db, { seg: 4, phase: "s4", sg: sg4 });
        await host.evaluate(() => liveTx(openLiveId, () => ({ fb1: 3 })));
        hv = await until(() => host.evaluate(() => window.__vol.u_p2 === 100 && window.__vol.u_p1 === 100 ? window.__vol : null), 4000);
        check("ضد وند: الاثنين ينسمعون", !!hv, await host.evaluate(() => window.__vol));
        await Promise.all([host, p1, p2].map(p => p.context().close()));
    }

    /* ===== 3) الضغطة المزدوجة على أزرار المقدم ===== */
    {
        const db = new FakeDB(150);
        seed(db, "intro", { hostSeen: Date.now() });
        const host = await device(browser, db, "host", { viewport: vp });
        await opened(host);
        await until(() => host.$('#liveScreen button[onclick^="bcToTalk("]'), 6000);
        await sleep(800);
        /* ضغطتين ورا بعض على نفس الزر (قبل ما توصل الحالة) */
        await tap(host, "bcToTalk");
        const busy = await host.evaluate(() => !!document.querySelector(".bc-act-busy"));
        await sleep(60);
        await tap(host, "bcToTalk");
        check("بعد الضغطة الزر يتلوّن (ينتظر)", busy);
        await until(() => host.evaluate(() => liveMatchesCache[openLiveId].scene === "talk"), 6000);
        /* زر الشاشة الجديدة (ابدأ المواجهة) يطلع بنفس المكان: لمسة على طول بعد ما تتغير الشاشة ما تنحسب */
        await until(() => host.$('#liveScreen button[onclick^="bcForceStart("]'), 4000);
        const tapped = await tap(host, "bcForceStart");
        await sleep(900);
        check("لمسة زايدة على زر الشاشة الجديدة بنفس اللحظة ما تنحسب", tapped && liveDoc(db).scene === "talk", liveDoc(db).scene);
        await sleep(400);
        await tap(host, "bcForceStart");
        check("ضغطة عادية بعدها تشتغل", !!await until(() => liveDoc(db).scene === "countdown", 5000), liveDoc(db).scene);
        /* لو الضغطة ما كتبت شي (السيرفر رفضها)، القفل ينفك على طول */
        await host.evaluate(() => { BC_ACT.armAt = 0; Object.assign(BC_ACT, { until: performance.now() + 8000, at: performance.now(), tx: 0 }); return liveTx(openLiveId, () => null); });
        check("كتابة مرفوضة ← القفل ينفك", await host.evaluate(() => !bcActLocked()));
        await host.context().close();
    }
    /* ضغطتين سريعة على "صح" في فقرة الحروف (نت بطيء) ← دور واحد بس */
    {
        const db = new FakeDB(400);
        const now = Date.now();
        const sg = { r: 0, st: "play", cat: "مدن", letter: "ب", at: now - 5000, n: 5, first: 1, turn: 1, items: ["مدن", "دول"], used: [], ul: [], wheel: null, tEnd: now + 60000, cnt: 0, gs: [], sk: [0, 0] };
        seed(db, "playing", { seg: 2, phase: "s2", sp: {}, sg, ready1: true, ready2: true, hostSeen: now });
        const host = await device(browser, db, "host", { viewport: vp });
        await opened(host);
        await until(() => host.$('#sgDock button[onclick^="sgOk("]'), 6000);
        await sleep(900);
        await tap(host, "sgOk");
        await sleep(120);
        await tap(host, "sgOk");
        await sleep(2500);
        const d = liveDoc(db);
        check("صح مرتين بسرعة ← الدور انتقل مرة وحدة", d.sg.cnt === 1 && d.sg.turn === 2, { cnt: d.sg.cnt, turn: d.sg.turn });
        await host.context().close();
    }

    /* ===== 4) بدء البث ===== */
    {
        const db = new FakeDB(30);
        seed(db, "intro");
        db.docs.delete("room/main/liveMatches/round_2");
        let aiCalls = 0;
        const api = {
            qbank: async () => { await sleep(3000); return []; },   /* السيرفر بطيء */
            ai: async () => { aiCalls++; await sleep(40000); return { ok: false }; },   /* الذكاء الاصطناعي ما يرد */
            answer: b => b.boxes ? { boxes: b.boxes.map((x, i) => "BOX" + i) } : { items: b.items.map(q => ({ text: q.text, seal: "S" })) }
        };
        const host = await device(browser, db, "host", { viewport: vp, api });
        await sleep(1500);
        const t0 = Date.now();
        await host.evaluate(() => { bcStartRound(2); bcStartRound(2); });
        const dlg = await until(() => host.evaluate(() => document.querySelectorAll(".bc-ask").length), 1500);
        check("النافذة تطلع على طول (بدون ما تنتظر السيرفر)", dlg === 1 && Date.now() - t0 < 1500, { n: dlg, ms: Date.now() - t0 });
        await host.evaluate(() => bcStartRound(2));
        await sleep(200);
        check("ضغطة ثانية وقت التجهيز ما تفتح نافذة ثانية", (await host.evaluate(() => document.querySelectorAll(".bc-ask").length)) === 1);
        await host.evaluate(() => document.querySelector('.bc-ask [data-a="now"]').click());
        check("شاشة جاري تجهيز البث تطلع", !!await until(() => host.$("#bcPrep"), 2000));
        const t1 = Date.now();
        const d = await until(() => { const x = liveDoc(db); return x && x.order ? x : null; }, 30000);
        const ms = Date.now() - t1;
        check("الذكاء الاصطناعي ما رد ← البث بدأ بعد الحد (15 ث) بدل الانتظار", !!d && ms < 20000, { ms, aiCalls });
        check("والبث مختوم ويشتغل", d && d.status === "live" && d.order.every(o => o.boxed));
        check("وشاشة التجهيز راحت", !!await until(() => host.evaluate(() => !document.getElementById("bcPrep")), 4000));
        await host.context().close();
    }

    /* ===== 5) لحظة التشويق ===== */
    {
        const db = new FakeDB(30);
        seed(db, "intro");
        const host = await device(browser, db, "host", { viewport: vp });
        check("الكشف بعد 0.8 ث من حكم المقدم", await host.evaluate(() => bcRevealAt({ deadline: 100000 }) - (100000 - LIVE_REVEAL_MS) === 800));
        await host.context().close();
    }
} catch (e) {
    ok = false; console.log("ERROR", e && e.stack);
}
await browser.close();
srv.close();
console.log(ok ? "ALL PASS" : "SOME FAILED");
process.exit(ok ? 0 : 1);
