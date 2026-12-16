/* البطولات العامة والموسم (16 ديسمبر 2026، js/pubtn.js): الإنشاء من قالب، التسجيل لين يكتمل العدد، البدء والقرعة،
   النتايج من المنظم بس، الإنهاء والبطل، والموسم في الرئيسية والحساب. node tests/harness/pubtn.mjs */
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
const dev = async who => {
    const p = await device(browser, db, who, { live: "none" });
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
    check("only the organizer can type results", await p2.evaluate(() => { const i = document.querySelector("#upcoming .ko-tie input"); return !!i && i.disabled; }) && await p1.evaluate(() => !document.querySelector("#upcoming .ko-tie input").disabled));
    await shot(p1, "4-live-cup");
    /* المنظم يدخل الدور الأول والنهائي */
    const setTie = (r, i, a, b) => p1.evaluate(([r, i, a, b]) => { koSet(r, i, "sa", a); koSet(r, i, "sb", b); }, [r, i, a, b]);
    await setTie(0, 0, 5, 2); await sleep(150); await setTie(0, 1, 1, 4); await sleep(150);
    await until(() => { const d = db.data("publicTournaments/" + id1); return d.ko.find(t => t.r === 1).a ? 1 : 0; }, 4000);
    await setTie(1, 0, 3, 1);
    const fin = await until(() => { const d = db.data("publicTournaments/" + id1); const f = d.ko.find(t => t.r === 1); return f && f.sa === "3" ? d : null; }, 5000);
    const champName = fin && fin.ko.find(t => t.r === 1).a;
    check("final decided", !!champName, champName);
    await p1.evaluate(() => pbSetPhase("ended"));
    const ended = await until(() => { const d = db.data("publicTournaments/" + id1); return d.phase === "ended" ? d : null; }, 5000);
    check("ended with champion + uid", ended && ended.champ && ended.champ.n === champName && ended.champ.uid === ended.uids[champName], ended && ended.champ);

    /* ===== الموسم الشهري: البطل مشاركة 2 + فوزين 6 + لقب 5 = 13، والمنظم 3 مواجهات + بطولة 5 = 8 ===== */
    const champUid = ended.champ.uid;
    const champPage = { u_p1: p1, u_p2: p2, u_fan: fan, u_p3: p3 }[champUid];
    await p2.click('.bottom-nav .tab[data-sec="home"]');
    check("home season card: champion first with 13", !!await until(() => p2.evaluate(n => { const r = document.querySelector("#homeSeason .hs-row"); return r && r.textContent.includes(n) && /13/.test(r.textContent); }, champName), 5000));
    const ko = db.data("publicTournaments/" + id1).ko;
    check("each decided tie has a result time (t)", ko.filter(t => t.sa !== "").every(t => typeof t.t === "number"));
    await shot(p2, "5-home-season");
    await p2.click("#homeSeason .hs-card");
    check("season tab: monthly players, podium + 4 rows", !!await until(() => p2.evaluate(() => document.getElementById("season").classList.contains("active") && /موسم/.test(document.querySelector(".ss-hero").textContent) && document.querySelectorAll("#seasonView .ss-row").length === 4 && document.querySelectorAll("#seasonView .ss-pod").length === 3), 4000));
    await shot(p2, "6-season");
    await p2.evaluate(() => seasonSetTab("orgs"));
    check("organizers: سعد first with 8 (3 matches + 1 tournament)", await p2.evaluate(() => { const r = document.querySelector("#seasonView .ss-row"); return !!r && /سعد/.test(r.textContent) && r.querySelector(".ss-p b").textContent === "8"; }));
    await shot(p2, "6b-orgs");
    check("previous-month arrow disabled (only this month)", await p2.evaluate(() => document.querySelectorAll(".ss-nav")[0].disabled));
    await p2.evaluate(() => seasonSetTab("players"));
    await champPage.click('.bottom-nav .tab[data-sec="accountTab"]');
    check("champion account: 13 month points, rank 1, «بطل»", !!await until(() => champPage.evaluate(() => { const s = [...document.querySelectorAll(".pf-counts .pf-count b")].map(b => b.textContent); return s[0] === "13" && s[1] === "1" && /بطل/.test(document.querySelector(".pf-role") ? document.querySelector(".pf-role").textContent : ""); }), 5000));
    check("account overview: month card + «مسيرتي» with 1 title", await champPage.evaluate(() => /بين المتسابقين/.test(document.querySelector(".pf-body").textContent) && /مسيرتي/.test(document.querySelector(".pf-body").textContent) && /لقب/.test(document.querySelector(".pf-body").textContent)));
    await sleep(400); await shot(champPage, "7-account");
    await champPage.click(".pf-tabs button:nth-child(3)");
    check("badges: «البطل» earned", !!await until(() => champPage.evaluate(() => [...document.querySelectorAll(".pf-badge.on")].some(b => /البطل/.test(b.textContent))), 3000));

    /* ===== دوري بمجموعات: قالب «البطولة الكبرى» يتعدّل لدوري 3 ===== */
    await p2.click('.bottom-nav .tab[data-sec="tournaments"]');
    await p2.evaluate(() => { if (tn.open) tnBack(); tnSetList("public"); });
    await p2.click("#tnList .pb-create");
    await until(() => p2.evaluate(() => document.querySelectorAll("#pbNewBody .pb-tpl").length === 4), 3000);
    await p2.evaluate(() => pbNewTpl("custom"));
    await until(() => p2.evaluate(() => !!document.getElementById("pbnName")), 3000);
    await p2.fill("#pbnName", "دوري الأحد");
    await p2.evaluate(() => { pbNewSet("fmt", "league"); pbNewSet("max", 3); pbNewSet("double", true); pbNewPts("2-1-0"); });
    check("custom form: league 3 double = 6 games", await p2.evaluate(() => pbGames(pbNew) === 6 && /6/.test(document.querySelector("#pbNewBody .ts-hstats").textContent)));
    await p2.fill("#pbnName", "دوري الأحد");
    await p2.click("#pbNewModal .sp-act button");
    const id2 = (await until(() => pub().map(k => k.split("/")[1]).find(k => k !== id1), 5000));
    check("league doc: max 3, double, pts 2-1-0", (() => { const d = db.data("publicTournaments/" + id2); return d && d.fmt === "league" && d.max === 3 && d.double === true && d.pts.w === 2; })());
    await until(() => p2.evaluate(() => !!document.querySelector(".pb-cta.primary")), 4000);
    await p2.click(".pb-cta.primary");
    /* المنظم يضيف ضيف بالاسم، وواحد يسجّل */
    await p2.evaluate(() => pbAddGuest("خالد"));
    await fan.evaluate(id => { showTab(null, "tournaments"); pbOpen(id); }, id2);
    await until(() => fan.evaluate(() => !!document.querySelector(".pb-cta.primary")), 4000);
    await fan.click(".pb-cta.primary");
    const d2 = await until(() => { const d = db.data("publicTournaments/" + id2); return Object.keys(d.entries).length === 3 ? d : null; }, 5000);
    check("3 entries incl. guest", d2 && Object.keys(d2.entries).some(k => /^g_/.test(k)));
    /* المنظم يشيل الضيف من الإعدادات ← 2، ويرجعه */
    await p2.evaluate(() => pbOpenSettings("entries"));
    check("settings: entries page lists 3", !!await until(() => p2.evaluate(() => document.getElementById("pbSetModal").dataset.page === "entries" && document.querySelectorAll("#pbSetBody .sp-row .sp-av").length === 3), 3000));
    await shot(p2, "8-settings-entries");
    await p2.evaluate(() => spClose("pbSetModal")); await sleep(300);
    await until(() => p2.evaluate(() => !document.querySelector(".pb-start").disabled), 4000);
    await p2.click(".pb-start");
    const l2 = await until(() => { const d = db.data("publicTournaments/" + id2); return d.phase === "live" ? d : null; }, 5000);
    check("league started: 6 matches, guest has no uid", l2 && l2.matches.length === 6 && Object.keys(l2.uids).length === 2 && l2.playersList.includes("خالد"), l2 && l2.uids);
    check("league page shows standings", !!await until(() => p2.evaluate(() => document.querySelectorAll("#standingsBox tbody tr").length === 3), 4000));
    /* مو المنظم ما يقدر يكتب (القواعد في tests/rules، وهنا الواجهة) */
    check("non-organizer inputs disabled", !!await until(() => fan.evaluate(() => { if (!pbDoc || pbDoc.phase !== "live") return false; tnSetPane("matches"); const i = document.querySelector("#upcoming .match input"); return !!i && i.disabled; }), 5000));
    await shot(p2, "9-league-live");

    check("no page errors", Object.values(errs).every(e => !e.length), errs);
} catch (e) {
    ok = false; console.log("FAIL exception " + (e && e.stack || e));
} finally {
    await browser.close();
    srv.close();
    console.log(ok ? "ALL PASS" : "SOME FAILED");
    process.exit(ok ? 0 : 1);
}
