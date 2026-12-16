/* البطولات العامة والموسم (16 ديسمبر 2026، js/pubtn.js): الإنشاء من قالب، التسجيل لين يكتمل العدد، البدء والقرعة،
   النتايج من البث بس (المنظم يقدّمه، وما أحد يكتبها بيده)، تعادل الإقصاء يقرره المنظم، الإنهاء والبطل،
   والموسم بالنسبة (المتسابق: نسبة الفوز بحد أدنى 3 مواجهات، والمنظم: عدد المواجهات والاكتمال). node tests/harness/pubtn.mjs */
import { serve, FakeDB, seed, launch, device, until, sleep } from "./harness.mjs";

const srv = await serve(Number(process.env.HARNESS_PORT) || 8811);
let ok = true;
const check = (name, v, extra) => { if (!v) ok = false; console.log((v ? "PASS " : "FAIL ") + name + (extra !== undefined ? " " + JSON.stringify(extra) : "")); };
const browser = await launch({ wav: "silence.wav" });
const db = new FakeDB(30);
seed(db, "intro", { sceneAt: Date.now() - 3000, status: "scheduled", startAt: Date.now() + 3600000 });
const shots = process.env.SHOTS;
const shot = async (p, n) => { if (shots) await p.screenshot({ path: shots + "/" + n + ".png" }); };
const pub = () => [...db.docs.keys()].filter(k => /^publicTournaments\/[A-Z0-9]{8}$/.test(k));
const errs = {};
/* الذكاء الاصطناعي الوهمي: 10 أسئلة جديدة لكل طلب (أسئلة بث البطولة العامة منه بس)، والختم ما يرد (503) فيكمّل بدونه */
let qn = 0;
const aiStub = async b => b.task === "questions"
    ? { questions: Array.from({ length: 10 }, () => { qn++; return { text: "سؤال تجريبي " + qn + " q" + qn + "?", answer: "ans" + qn }; }) }
    : { ok: false };
const dev = async who => {
    const p = await device(browser, db, who, { live: "none", api: { ai: aiStub } });
    errs[who] = [];
    p.on("pageerror", e => errs[who].push(String(e)));
    await until(() => p.evaluate(() => !!currentUser && typeof pbOpenCreate === "function"), 10000);
    return p;
};
try {
    const p1 = await dev("p1"), p2 = await dev("p2"), fan = await dev("fan"), p3 = await dev("p3");

    /* ===== الرئيسية: زر الموسم فاضي ===== */
    check("home: season button (empty month)", !!await until(() => p1.evaluate(() => !!document.querySelector("#homeSeason .hs-card") && /الصدارة فاضية/.test(document.getElementById("homeSeason").textContent) && /ينتهي بعد/.test(document.getElementById("homeSeason").textContent)), 5000));
    check("season tab in the bottom bar", await p1.evaluate(() => !!document.querySelector('.bottom-nav .tab[data-sec="season"]')));

    /* ===== الإنشاء من قالب «تحدّي سريع» (4 · إقصاء) ===== */
    await p1.click('.bottom-nav .tab[data-sec="tournaments"]');
    check("tournaments open on the public section with a create button", !!await until(() => p1.evaluate(() => !!document.querySelector("#tnList .pb-create")), 3000));
    await p1.click("#tnList .pb-create");
    check("create: 4 templates + custom", !!await until(() => p1.evaluate(() => document.querySelectorAll("#pbNewBody .pb-tpl").length === 4), 3000));
    await shot(p1, "1-templates");
    await p1.click("#pbNewBody .pb-tpl:nth-child(1)");
    check("template fills the form (cup, 4)", !!await until(() => p1.evaluate(() => document.getElementById("pbNewModal").dataset.page === "form" && pbNew.fmt === "cup" && pbNew.max === 4 && /تحدّي سريع/.test(document.getElementById("pbnName").value)), 3000));
    await p1.fill("#pbnName", "كأس الخميس");
    await p1.fill("#pbnPrize", "ميدالية");
    await p1.fill("#pbnRules", "كل مواجهة 5 أسئلة");
    await shot(p1, "2-form");
    await p1.click("#pbNewModal .sp-act button");
    const id1 = (await until(() => pub()[0], 5000) || "").split("/")[1];
    const d1 = db.data("publicTournaments/" + id1);
    check("doc created: reg, cup, max 4, empty entries", d1 && d1.phase === "reg" && d1.fmt === "cup" && d1.max === 4 && d1.name === "كأس الخميس" && d1.prize === "ميدالية" && Object.keys(d1.entries).length === 0, d1);
    check("creator lands on the tournament page (registration)", !!await until(() => p1.evaluate(() => tn.open && tn.mode === "public" && document.getElementById("tnReg").offsetParent !== null && /0/.test(document.querySelector(".pb-count b").textContent)), 4000));
    check("rules and prize chips shown", await p1.evaluate(() => !!document.querySelector(".pb-rules") && /ميدالية/.test(document.querySelector(".tn-chips").textContent)));
    check("start button disabled (needs 2)", await p1.evaluate(() => document.querySelector(".pb-start").disabled));

    /* ===== التسجيل: الكل يشوفها في «تنتظر متسابقين» ويسجّل ===== */
    for (const [p, n] of [[p2, "p2"], [fan, "fan"], [p3, "p3"]]) {
        await p.click('.bottom-nav .tab[data-sec="tournaments"]');
        const seen = await until(() => p.evaluate(id => !!document.querySelector(`#tnList .pb-row[onclick*="${id}"]`) && /تنتظر متسابقين/.test(document.getElementById("tnList").textContent), id1), 5000);
        check(n + " sees it under «تنتظر متسابقين»", !!seen);
        await p.click(`#tnList .pb-row[onclick*="${id1}"]`);
        await until(() => p.evaluate(() => !!document.querySelector(".pb-cta.primary")), 4000);
        await p.click(".pb-cta.primary");
        check(n + " joined", !!await until(() => { const d = db.data("publicTournaments/" + id1); return d && d.entries["u_" + n] ? 1 : 0; }, 5000));
    }
    await shot(p2, "3-reg-joined");
    check("p2 shows «أنت مسجّل»", !!await until(() => p2.evaluate(() => !!document.querySelector(".pb-in") && /أنت مسجّل/.test(document.querySelector(".pb-in").textContent)), 3000));
    /* المنظم يسجّل نفسه → 4/4 اكتمل */
    await until(() => p1.evaluate(() => !!document.querySelector(".pb-cta.primary")), 3000);
    await p1.click(".pb-cta.primary");
    check("4/4 full", !!await until(() => { const d = db.data("publicTournaments/" + id1); return Object.keys(d.entries).length === 4; }, 5000));
    const host = await dev("host");
    await host.click('.bottom-nav .tab[data-sec="tournaments"]');
    check("list shows «اكتمل» for others", !!await until(() => host.evaluate(id => { const r = document.querySelector(`#tnList .pb-row[onclick*="${id}"]`); return r && /اكتمل/.test(r.textContent); }, id1), 5000));
    await host.evaluate(id => pbOpen(id), id1);
    check("full: no join button for a 5th", !!await until(() => host.evaluate(() => !!document.querySelector(".pb-in.full") && !document.querySelector(".pb-cta.primary")), 4000));

    /* ===== انسحاب ثم رجوع ===== */
    await p3.click(".pb-in button");
    check("p3 left", !!await until(() => !db.data("publicTournaments/" + id1).entries.u_p3, 5000));
    await until(() => p3.evaluate(() => !!document.querySelector(".pb-cta.primary")), 4000);
    await p3.click(".pb-cta.primary");
    check("p3 back in", !!await until(() => !!db.data("publicTournaments/" + id1).entries.u_p3, 5000));

    /* ===== البدء: القرعة إقصاء 4 = 3 مواجهات ===== */
    await until(() => p1.evaluate(() => pbDoc && pbDoc.entries.length === 4 && !document.querySelector(".pb-start").disabled), 4000);
    await p1.click(".pb-start");
    const live = await until(() => { const d = db.data("publicTournaments/" + id1); return d.phase === "live" ? d : null; }, 5000);
    check("started: live, 4 players, uids mapped, ko of 3", live && live.playersList.length === 4 && Object.keys(live.uids).length === 4 && live.ko.length === 3 && (live.matches || []).length === 0, live);
    check("cup: no standings tab, matches shown", !!await until(() => p1.evaluate(() => document.getElementById("tnSub").style.display === "none" && document.getElementById("tnMatches").style.display !== "none" && document.querySelectorAll("#upcoming .ko-tie").length >= 2), 4000));
    check("nobody types results by hand (all inputs disabled)", await p1.evaluate(() => [...document.querySelectorAll("#upcoming .ko-tie input")].every(i => i.disabled)) && await p2.evaluate(() => [...document.querySelectorAll("#upcoming .ko-tie input")].every(i => i.disabled)));
    check("organizer sees «ابدأ بث» for the first round (2 matches)", !!await until(() => p1.evaluate(() => { const b = document.querySelector(".pb-bc.go"); return b && /2 مواجهات/.test(b.textContent); }), 4000));
    check("players don't get the start button", await p2.evaluate(() => !document.querySelector(".pb-bc.go")));
    await shot(p1, "4-live-cup");

    /* ===== البث: المنظم يبدأه من بطولته ===== */
    const LID = "room/main/liveMatches/round_p" + id1;
    const startBc = async () => {
        await p1.evaluate(() => { bcAskStart = async () => ({ at: 0 }); });
        await p1.click(".pb-bc.go");
        return await until(() => { const d = db.data(LID); return d && d.status === "live" ? d : null; }, 12000);
    };
    const bc1 = await startBc();
    check("broadcast doc: pub, host = organizer, 2 cup ties with k", bc1 && bc1.pub === id1 && bc1.hostUid === "u_p1" && bc1.type === "round" && bc1.order.length === 2 && bc1.order.every(o => o.k && o.uid1 && o.uid2), bc1 && { pub: bc1.pub, host: bc1.hostUid, n: bc1.order.length });
    check("questions only from AI (fresh)", qn > 0);
    check("organizer is the host on screen (not the official admin)", !!await until(() => p1.evaluate(() => openLiveId === "round_p" + pbDoc.id && bcHostCtl(liveMatchesCache[openLiveId])), 5000));
    check("player sees it as a viewer, not host", await p2.evaluate(id => { const d = liveMatchesCache["round_p" + id]; return !!d && !bcHostCtl(d); }, id1));
    check("public broadcast: no predictions, no recording", await p1.evaluate(id => { const d = liveMatchesCache["round_p" + id]; return !prViewer(d) && !recWant(d); }, id1));
    check("title is the tournament name", await p2.evaluate(id => /كأس الخميس/.test(bcRoundTitle(liveMatchesCache["round_p" + id])), id1));
    await shot(p1, "4b-broadcast-host");
    /* نهاية المواجهتين في البث: الأولى 3-1، والثانية تعادل 2-2 */
    const finish = (res) => { const d = db.data(LID); db.write({ path: LID, op: "update", data: { order: d.order.map((o, i) => Object.assign({}, o, res[i] ? { s1: res[i][0], s2: res[i][1], state: "done" } : {})) } }); };
    finish([[3, 1], [2, 2]]);
    const afterR1 = await until(() => { const t = db.data("publicTournaments/" + id1); const r0 = t.ko.filter(k => k.r === 0); return r0.every(k => k.sa !== "") ? t : null; }, 8000);
    check("results written into the tournament from the broadcast", afterR1 && afterR1.ko.filter(k => k.r === 0).map(k => k.sa + "-" + k.sb).join(",") === "3-1,2-2", afterR1 && afterR1.ko);
    check("each result has a time (t)", afterR1 && afterR1.ko.filter(k => k.r === 0).every(k => typeof k.t === "number"));
    check("broadcast items marked applied", !!await until(() => db.data(LID).order.every(o => o.applied), 4000));
    const w1 = afterR1.ko.find(k => k.r === 0 && k.i === 0).a;
    const fin0 = afterR1.ko.find(k => k.r === 1);
    check("winner of tie 1 advanced, final waits for the draw decision", fin0 && fin0.a === w1 && !fin0.b, fin0);
    /* البث يخلص، والمنظم يقرر التعادل */
    db.write({ path: LID, op: "update", data: { status: "ended", scene: "ended" } });
    await p1.evaluate(() => { if (openLiveId) closeLiveScreen(); });
    check("organizer sees the draw decision", !!await until(() => p1.evaluate(() => !!document.querySelector(".pb-draw")), 6000));
    check("players don't see the draw decision", await p2.evaluate(() => !document.querySelector(".pb-draw")));
    await shot(p1, "4c-draw");
    const drawTie = afterR1.ko.find(k => k.r === 0 && k.i === 1);
    await p1.click(".pb-draw button:nth-child(2)");
    const fin1 = await until(() => { const f = db.data("publicTournaments/" + id1).ko.find(k => k.r === 1); return f && f.a && f.b ? f : null; }, 5000);
    check("draw decided: the chosen player is in the final", fin1 && fin1.b === drawTie.b, fin1);
    /* بث النهائي */
    check("organizer gets «ابدأ بث النهائي»", !!await until(() => p1.evaluate(() => { const b = document.querySelector(".pb-bc.go"); return b && /النهائي/.test(b.textContent); }), 6000));
    const bc2 = await startBc();
    check("second broadcast reuses the doc with the final only", bc2 && bc2.order.length === 1 && bc2.order[0].k.r === 1 && !bc2.order[0].applied, bc2 && bc2.order);
    finish([[3, 1]]);
    const fin = await until(() => { const d = db.data("publicTournaments/" + id1); const f = d.ko.find(t => t.r === 1); return f && f.sa === "3" ? d : null; }, 8000);
    const champName = fin && fin.ko.find(t => t.r === 1).a;
    check("final decided from the broadcast", !!champName, champName);
    db.write({ path: LID, op: "update", data: { status: "ended", scene: "ended" } });
    await p1.evaluate(() => { if (openLiveId) closeLiveScreen(); });
    await until(() => p1.evaluate(() => !!pbDoc && !!pbChampion(pbDoc)), 5000);
    await p1.evaluate(() => pbSetPhase("ended"));
    const ended = await until(() => { const d = db.data("publicTournaments/" + id1); return d.phase === "ended" ? d : null; }, 5000);
    check("ended with champion + uid", ended && ended.champ && ended.champ.n === champName && ended.champ.uid === ended.uids[champName], ended && ended.champ);

    /* ===== الموسم: كل متسابق لعب 1 أو 2 (أقل من 3) فما أحد في الترتيب، والمنظم 3 مواجهات واكتمال 100% ===== */
    const champUid = ended.champ.uid;
    const champPage = { u_p1: p1, u_p2: p2, u_fan: fan, u_p3: p3 }[champUid];
    await p2.click('.bottom-nav .tab[data-sec="home"]');
    check("home season card: nobody ranked yet (min 3 matches)", !!await until(() => p2.evaluate(() => { const h = document.getElementById("homeSeason"); return h && !h.querySelector(".hs-row") && /3/.test(h.textContent); }), 5000));
    await shot(p2, "5-home-season");
    await p2.click("#homeSeason .hs-card");
    check("season tab: 4 players listed under the ranking (unranked, «—»)", !!await until(() => p2.evaluate(() => document.getElementById("season").classList.contains("active") && document.querySelectorAll("#seasonView .ss-row.un").length === 4 && document.querySelectorAll("#seasonView .ss-pod").length === 0), 4000));
    check("champion row: 2 matches · 2 wins, 100%", await p2.evaluate(n => { const r = [...document.querySelectorAll("#seasonView .ss-row")].find(x => x.textContent.includes(n)); return !!r && /2 مواجهة/.test(r.textContent) && /2 فوز/.test(r.textContent) && /100/.test(r.textContent); }, champName));
    check("draw counted as a draw", await p2.evaluate(() => [...document.querySelectorAll("#seasonView .ss-row")].filter(r => /1 تعادل/.test(r.textContent)).length === 2));
    await shot(p2, "6-season");
    await p2.evaluate(() => seasonSetTab("orgs"));
    check("organizers: سعد first, 3 matches, completion 100%", await p2.evaluate(() => { const r = document.querySelector("#seasonView .ss-row"); return !!r && /سعد/.test(r.textContent) && r.querySelector(".ss-p b").textContent === "3" && /100%/.test(r.textContent); }));
    await shot(p2, "6b-orgs");
    check("previous-month arrow disabled (only this month)", await p2.evaluate(() => document.querySelectorAll(".ss-nav")[0].disabled));
    await p2.evaluate(() => seasonSetTab("players"));
    await champPage.click('.bottom-nav .tab[data-sec="accountTab"]');
    check("champion account: win % 100, unranked «—», «بطل»", !!await until(() => champPage.evaluate(() => { const s = [...document.querySelectorAll(".pf-counts .pf-count b")].map(b => b.textContent); return /100/.test(s[0]) && s[1] === "—" && /بطل/.test(document.querySelector(".pf-role") ? document.querySelector(".pf-role").textContent : ""); }), 5000));
    check("account overview: month card + «مسيرتي» with 1 title", await champPage.evaluate(() => /مسيرتي/.test(document.querySelector(".pf-body").textContent) && /لقب/.test(document.querySelector(".pf-body").textContent)));
    await sleep(400); await shot(champPage, "7-account");
    await champPage.click(".pf-tabs button:nth-child(3)");
    check("badges: «البطل» earned", !!await until(() => champPage.evaluate(() => [...document.querySelectorAll(".pf-badge.on")].some(b => /البطل/.test(b.textContent))), 3000));

    /* ===== دوري 3 ذهاب وإياب: 6 مواجهات بالبث ← كل متسابق 4 فيدخل الترتيب ===== */
    await p2.click('.bottom-nav .tab[data-sec="tournaments"]');
    await p2.evaluate(() => { if (tn.open) tnBack(); tnSetList("public"); });
    await p2.click("#tnList .pb-create");
    await until(() => p2.evaluate(() => document.querySelectorAll("#pbNewBody .pb-tpl").length === 4), 3000);
    await p2.evaluate(() => pbNewTpl("custom"));
    await until(() => p2.evaluate(() => !!document.getElementById("pbnName")), 3000);
    check("custom form: no «حضوري/عن بعد» choice", await p2.evaluate(() => !/حضوري|عن بعد/.test(document.getElementById("pbNewBody").textContent)));
    await p2.fill("#pbnName", "دوري الأحد");
    await p2.evaluate(() => { pbNewSet("fmt", "league"); pbNewSet("max", 3); pbNewSet("double", true); pbNewPts("2-1-0"); });
    check("custom form: league 3 double = 6 games", await p2.evaluate(() => pbGames(pbNew) === 6 && /6/.test(document.querySelector("#pbNewBody .ts-hstats").textContent)));
    await p2.fill("#pbnName", "دوري الأحد");
    await p2.click("#pbNewModal .sp-act button");
    const id2 = (await until(() => pub().map(k => k.split("/")[1]).find(k => k !== id1), 5000));
    check("league doc: max 3, double, pts 2-1-0, no mode", (() => { const d = db.data("publicTournaments/" + id2); return d && d.fmt === "league" && d.max === 3 && d.double === true && d.pts.w === 2 && d.mode === undefined; })());
    for (const p of [p2, fan, p3]) {
        await p.evaluate(id => { showTab(null, "tournaments"); pbOpen(id); }, id2);
        await until(() => p.evaluate(() => !!document.querySelector(".pb-cta.primary")), 4000);
        await p.click(".pb-cta.primary");
    }
    await until(() => Object.keys(db.data("publicTournaments/" + id2).entries).length === 3, 5000);
    check("no «add by name» for the organizer", await p2.evaluate(() => !/أضف بالاسم/.test(document.getElementById("tnDetail").textContent)));
    await p2.evaluate(() => pbOpenSettings("entries"));
    check("settings: entries page lists 3", !!await until(() => p2.evaluate(() => document.getElementById("pbSetModal").dataset.page === "entries" && document.querySelectorAll("#pbSetBody .sp-row .sp-av").length === 3), 3000));
    await shot(p2, "8-settings-entries");
    await p2.evaluate(() => spClose("pbSetModal")); await sleep(300);
    await until(() => p2.evaluate(() => !document.querySelector(".pb-start").disabled), 4000);
    await p2.click(".pb-start");
    const l2 = await until(() => { const d = db.data("publicTournaments/" + id2); return d.phase === "live" ? d : null; }, 5000);
    check("league started: 6 matches, all with accounts", l2 && l2.matches.length === 6 && Object.keys(l2.uids).length === 3, l2 && l2.uids);
    check("league page shows standings", !!await until(() => p2.evaluate(() => document.querySelectorAll("#standingsBox tbody tr").length === 3), 4000));
    check("league inputs disabled for everyone", !!await until(() => p2.evaluate(() => { tnSetPane("matches"); const i = [...document.querySelectorAll("#upcoming .match input")]; return i.length > 0 && i.every(x => x.disabled); }), 5000));
    await shot(p2, "9-league-live");
    /* بث الدوري: الجولات ورا بعض، كل بث جولته (مواجهة وحدة لأن 3 متسابقين) */
    const LID2 = "room/main/liveMatches/round_p" + id2;
    for (let r = 0; r < 6; r++) {
        await until(() => p2.evaluate(() => !!document.querySelector(".pb-bc.go")), 6000);
        await p2.evaluate(() => { bcAskStart = async () => ({ at: 0 }); });
        await p2.click(".pb-bc.go");
        const b = await until(() => { const d = db.data(LID2); return d && d.status === "live" && d.order.every(o => !o.applied) ? d : null; }, 12000);
        if (!b) { check("league broadcast " + (r + 1) + " started", false); break; }
        /* الفائز دايماً الأول في الترتيب الأبجدي، والجولة 3 تعادل */
        db.write({ path: LID2, op: "update", data: { order: b.order.map(o => Object.assign({}, o, { state: "done", s1: r === 2 ? 1 : 2, s2: 1 })) } });
        await until(() => db.data(LID2).order.every(o => o.applied), 6000);
        db.write({ path: LID2, op: "update", data: { status: "ended", scene: "ended" } });
        await p2.evaluate(() => { if (openLiveId) closeLiveScreen(); });
    }
    const lEnd = db.data("publicTournaments/" + id2);
    check("all 6 league results came from broadcasts", lEnd.matches.every(m => m.s1 !== "" && typeof m.t === "number"), lEnd.matches.map(m => m.s1 + "-" + m.s2));
    check("no start button once all matches are played", !!await until(() => p2.evaluate(() => !document.querySelector(".pb-bc.go")), 4000));
    await p2.click('.bottom-nav .tab[data-sec="season"]');
    check("season: league players ranked (4 matches each), podium shown", !!await until(() => p2.evaluate(() => document.querySelectorAll("#seasonView .ss-pod").length >= 3 && document.querySelectorAll("#seasonView .ss-row:not(.un)").length >= 3), 5000));
    check("ranked rows show win %", await p2.evaluate(() => [...document.querySelectorAll("#seasonView .ss-row:not(.un) .ss-p")].every(x => /%/.test(x.textContent))));
    await p2.evaluate(() => seasonSetTab("orgs"));
    check("organizers: فهد 6 matches first, سعد 3", await p2.evaluate(() => { const r = [...document.querySelectorAll("#seasonView .ss-row")]; return r.length === 2 && r[0].querySelector(".ss-p b").textContent === "6" && r[1].querySelector(".ss-p b").textContent === "3"; }));
    await shot(p2, "10-season-orgs");

    check("no page errors", Object.values(errs).every(e => !e.length), errs);
} catch (e) {
    ok = false; console.log("FAIL exception " + (e && e.stack || e));
} finally {
    await browser.close();
    srv.close();
    console.log(ok ? "ALL PASS" : "SOME FAILED");
    process.exit(ok ? 0 : 1);
}
