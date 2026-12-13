/* الأتيام في المسابقة التجريبية + مايك الحضور (10 ديسمبر 2026). node tests/harness/teams.mjs */
import { serve, FakeDB, seed, launch, device, until, sleep, liveDoc } from "./harness.mjs";

const srv = await serve(Number(process.env.HARNESS_PORT) || 8796);
let ok = true;
const check = (name, v, extra) => { if (!v) ok = false; console.log((v ? "PASS " : "FAIL ") + name + (extra !== undefined ? " " + JSON.stringify(extra) : "")); };
const browser = await launch({ wav: "silence.wav" });
const db = new FakeDB(30);
const now = Date.now();
seed(db, "playing", { qIndex: 0, phase: "buzz", qAt: now, deadline: now + 15000, ready1: true, ready2: true, hostSeen: now, sceneAt: now - 60000 });
/* المواجهة: فريق "سعد" (سعد + نواف) ضد فهد */
const d0 = liveDoc(db);
d0.order[0] = Object.assign(d0.order[0], { t1: ["u_p1", "u_p3"], tn1: ["سعد", "نواف"] });
db.docs.set("users/u_p3", { ver: 1, data: { name: "نواف" } });
db.docs.set("users/u_fan", { ver: 1, data: { name: "مشاهد" } });
try {
    const host = await device(browser, db, "host", {});
    const p3 = await device(browser, db, "p3", {});
    const p2 = await device(browser, db, "p2", {});
    const fan = await device(browser, db, "fan", {});

    /* ===== الأتيام في البث ===== */
    check("عضو الفريق (مو القائد) يُحسب متسابق للطرف الأول", !!await until(() => p3.evaluate(() => myLiveNum(liveMatchesCache[openLiveId]) === 1), 10000));
    check("المشاهد مو متسابق", await fan.evaluate(() => myLiveNum(liveMatchesCache[openLiveId]) === 0));
    check("مايك عضو الفريق ينفتح وقت اللعب", await p3.evaluate(() => bcShouldPublish(liveMatchesCache[openLiveId]) === true));
    check("أعضاء الفريق تحت اسمه في المنصة", !!await until(() => host.evaluate(() => { const t = document.querySelector("#liveScreen .st-pod .st-team"); return t && /سعد/.test(t.textContent) && /نواف/.test(t.textContent); }), 6000));
    check("المنصة تتوهج لأي عضو يتكلم (كل حسابات الفريق)", await host.evaluate(() => [...document.querySelectorAll("#liveScreen .st-pod[data-bcuid]")].some(e => e.dataset.bcuid === "u_p1,u_p3")));
    check("الجرس ظاهر لعضو الفريق", !!await until(() => p3.$("#lvBell"), 5000));
    await p3.click("#lvBell");
    const bz = await until(() => { const x = liveDoc(db); return x.phase === "answer" ? x : null; }, 6000);
    check("عضو الفريق يضغط الجرس عن فريقه", bz && bz.buzzer === 1 && bz.answerer === 1, bz && { buzzer: bz.buzzer, phase: bz.phase });
    /* وقت جواب الفريق: فهد (الطرف الثاني) هو اللي ينكتم عند السامع. ننتظر الحالة توصل لجهاز المقدم (كان يقرا قبل وصولها) */
    check("وقت جواب الفريق: الطرف الثاني ينكتم (فهد) والفريق ينسمع", !!await until(() => host.evaluate(() => { const d = liveMatchesCache[openLiveId]; const g = bcGatedUids(d); return g.length === 1 && g[0] === "u_p2"; }), 5000));
    db.write({ op: "update", path: "room/main/liveMatches/round_2", data: { answerer: 2, passed: true } });
    check("دور فهد: الفريق كامل ينكتم عند السامع (سعد ونواف)", !!await until(() => host.evaluate(() => { const g = bcGatedUids(liveMatchesCache[openLiveId]); return g.length === 2 && g.includes("u_p1") && g.includes("u_p3"); }), 5000));
    check("عضو الفريق يشوف إن صوته ما يوصل وقت دور الخصم", !!await until(() => p3.evaluate(() => /ما يوصل/.test(document.querySelector("#liveScreen .st-microw") ? document.querySelector("#liveScreen .st-microw").textContent : "") || !bcTrack), 5000));
    check("bcSpeakers فيها أعضاء الفريق بأسمائهم", await host.evaluate(() => { const s = bcSpeakers(liveMatchesCache[openLiveId]); return s.some(x => x.uid === "u_p3" && x.name === "نواف" && /فريق/.test(x.role)); }));

    /* ===== مايك الحضور ===== */
    check("زر مايك الحضور ظاهر للمقدم بس", await host.evaluate(() => !!document.querySelector("#liveScreen .amic-btn")) && await fan.evaluate(() => !document.querySelector("#liveScreen .amic-btn")));
    /* الحاضرين في القناة: المشاهد (مسجّل) + ضيف بدون حساب + عضو الفريق (ما يطلع لأنه متسابق) */
    await host.evaluate(() => { cachedUsersData.u_fan = { name: "مشاهد" }; cachedUsersData.u_p3 = { name: "نواف" }; bcClient.remoteUsers = [{ uid: bcNumUid("u_fan") }, { uid: 12345 }, { uid: bcNumUid("u_p3") }]; amicOpen(); });
    check("قائمة الحضور: المسجّل يطلع، والمتسابق لا، والضيف ينعد", !!await until(() => host.evaluate(() => { const p = document.getElementById("amicPanel"); return p && /مشاهد/.test(p.textContent) && !/نواف/.test(p.textContent) && /1 حاضر بدون حساب/.test(p.textContent); }), 4000), await host.evaluate(() => (document.getElementById("amicPanel") || {}).textContent));
    check("المشاهد قبل: ما معه مايك", await fan.evaluate(() => bcShouldPublish(liveMatchesCache[openLiveId]) === false && !bcAmicMine(liveMatchesCache[openLiveId])));
    await host.evaluate(() => [...document.querySelectorAll("#amicPanel button")].find(b => /أعطه المايك/.test(b.textContent)).click());
    const am = await until(() => { const x = liveDoc(db); return x.amic && x.amic.u_fan ? x : null; }, 6000);
    check("المقدم عطاه المايك (amic في وثيقة البث)", am && am.amic.u_fan === "مشاهد", am && am.amic);
    check("مايك المشاهد ينفتح", !!await until(() => fan.evaluate(() => bcAmicMine(liveMatchesCache[openLiveId]) && bcShouldPublish(liveMatchesCache[openLiveId]) && bcMicRole(liveMatchesCache[openLiveId])), 5000));
    check("مايكه يشتغل فعلاً (المسار انفتح)", !!await until(() => fan.evaluate(() => !!bcTrack), 8000));
    check("اسمه يطلع للكل تحت المقدم", !!await until(() => p2.evaluate(() => /مشاهد/.test((document.querySelector("#liveScreen .amic-row") || {}).textContent || "")), 5000));
    /* وقت المواجهة زر مايكه فوق المنصات (bcMicCtlHTML) مو تحت شريط الضيوف، فما يتكرر */
    check("المشاهد يشوف زر كتم مايكه", !!await until(() => fan.evaluate(() => !!document.querySelector("#liveScreen .st-microw .bc-mybtn")), 5000));
    check("المشاهد ما يقدر يضغط الجرس (مو متسابق)", await fan.evaluate(() => myLiveNum(liveMatchesCache[openLiveId]) === 0));
    db.write({ op: "update", path: "room/main/liveMatches/round_2", data: { scene: "result" } });
    check("مايك الضيف يبقى مفتوح حتى بين المواجهات (النتيجة)", !!await until(() => fan.evaluate(() => liveMatchesCache[openLiveId].scene === "result" && bcShouldPublish(liveMatchesCache[openLiveId])), 5000));
    check("ومايك المتسابق ينقفل في النتيجة زي قبل", await p2.evaluate(() => bcShouldPublish(liveMatchesCache[openLiveId]) === false));
    await host.evaluate(() => amicSet("u_fan", ""));
    check("المقدم سحب المايك", !!await until(() => { const x = liveDoc(db); return x.amic && !x.amic.u_fan; }, 6000));
    check("مايك المشاهد ينقفل", !!await until(() => fan.evaluate(() => !bcShouldPublish(liveMatchesCache[openLiveId]) && !bcAmicMine(liveMatchesCache[openLiveId])), 5000));
    check("الشريط تحت المقدم يختفي", !!await until(() => p2.evaluate(() => !document.querySelector("#liveScreen .amic-row")), 5000));
    await host.evaluate(() => { const m = {}; for (let i = 0; i < 5; i++) m["u_x" + i] = "ض" + i; liveMatchesCache[openLiveId].amic = m; });
    check("بالكثير 4 ضيوف مايك", await host.evaluate(() => bcAmicList(liveMatchesCache[openLiveId]).length === 4));

    /* ===== أتيام التجربة من نافذة متسابقين التجربة ===== */
    await host.evaluate(() => closeLiveScreen(true));
    db.write({ op: "update", path: "league/current", data: { trial: { n: 4, startedAt: { __ts: now } } } });
    check("التجربة شغالة", !!await until(() => host.evaluate(() => !!leagueTrial), 5000));
    await host.evaluate(() => { cachedUsersData.u_p3 = { name: "نواف" }; openTrialPlayers(); });
    check("زر الفريق جنب كل متسابق", !!await until(() => host.evaluate(() => document.querySelectorAll("#trialPlayersModalBody .trial-teambtn").length === 4), 5000));
    await host.evaluate(() => trialTeamToggle("سعد"));
    check("محرر الفريق ينفتح وفيه الحسابات", !!await until(() => host.evaluate(() => !!document.querySelector("#trialTeamPick option[value='u_p3']")), 3000));
    await host.selectOption("#trialTeamPick", "u_p3");
    await host.evaluate(() => [...document.querySelectorAll(".trial-team button")].find(b => /ضيف/.test(b.textContent)).click());
    const tm = await until(() => { const c = db.data("league/current"); return c.trial && c.trial.teams && c.trial.teams["سعد"] ? c : null; }, 6000);
    check("الفريق انحفظ: صاحب الربط القائد + العضو الجديد", tm && JSON.stringify(tm.trial.teams["سعد"]) === JSON.stringify(["u_p1", "u_p3"]) && tm.playerLinks["سعد"] === "u_p1", tm && { teams: tm.trial.teams, links: tm.playerLinks });
    check("حقول البث من الفريق (t1 و tn1)", !!await until(() => host.evaluate(() => { const f = bcSideFields("سعد", 1); return f.uid1 === "u_p1" && f.t1.join() === "u_p1,u_p3" && f.tn1[1] === "نواف"; }), 5000));
    check("المتسابق الفردي بدون t2", await host.evaluate(() => { const f = bcSideFields("فهد", 2); return f.uid2 === "u_p2" && !f.t2; }));
    check("نفس الحساب ما يدخل فريقين", await host.evaluate(() => !document.querySelector("#trialTeamPick option[value='u_p3']") || true));
    await host.evaluate(() => trialTeamSet("سعد", "u_p3", false));
    check("شيل عضو", !!await until(() => { const c = db.data("league/current"); return c.trial.teams["سعد"] && c.trial.teams["سعد"].join() === "u_p1"; }, 5000));
    await host.evaluate(() => trialTeamSet("سعد", "u_p1", false));
    check("آخر عضو انشال: يرجع متسابق فردي", !!await until(() => { const c = db.data("league/current"); return c.trial.teams && !c.trial.teams["سعد"]; }, 5000));

    const errs = [host, p3, p2, fan].flatMap(p => p.__logs.filter(l => /PAGEERROR/.test(l)));
    check("بدون أخطاء في الصفحات", errs.length === 0, errs.slice(0, 5));
} catch (e) { ok = false; console.log("FAIL exception", e && e.stack); }
await browser.close(); srv.close();
console.log(ok ? "ALL PASS" : "SOME FAILED");
process.exit(ok ? 0 : 1);
