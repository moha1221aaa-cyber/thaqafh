/* البث الخاص (بروفة المنظم لحاله، 27 أكتوبر 2026، طلب محمد): زر "بث خاص لي" في أدوات المنظم
   - الوثيقة في liveSecrets/rehearsal (المنظم بس)، فما تطلع لأي أحد ثاني ولا توصل منها إشعارات
   - متسابقين وهميين يضغطون جاهز والجرس لحالهم، والمنظم يحكم مثل البث الحقيقي
   - الصوت في قناة thaqafah_live_rehearsal، والنتيجة ما تنكتب في الجدول، والأسئلة ما تنحسب "انسألت"، وما فيه تشخيص في liveDiag
   node tests/harness/rehearsal.mjs */
import { serve, FakeDB, seed, launch, device, until, sleep } from "./harness.mjs";
const srv = await serve();
let ok = true;
const check = (name, v, extra) => { if (!v) ok = false; console.log((v ? "PASS " : "FAIL ") + name + (extra !== undefined ? " " + JSON.stringify(extra) : "")); };
const browser = await launch({});
const REH = "liveSecrets/rehearsal";
try {
    const db = new FakeDB(30);
    seed(db, "result", { status: "ended", sceneAt: Date.now() - 60000 });
    const league0 = JSON.stringify(db.data("league/current"));
    const fan = await device(browser, db, "fan", { live: "none" });
    const host = await device(browser, db, "host", { live: "none" });
    const channels = [];
    await host.context().route(/\/agora-token(\?|$)/, r => { channels.push(new URL(r.request().url()).searchParams.get("channel")); r.fulfill({ contentType: "application/json", body: JSON.stringify({ token: "007test" }) }); });
    await until(() => host.evaluate(() => !!currentUser && isAdmin && !!document.getElementById("rehearsalBtn")), 15000);
    check("tools button hidden until the tools window opens", await host.evaluate(() => document.getElementById("rehearsalBtn").offsetParent === null));
    await until(() => host.evaluate(() => !!document.querySelector('#homeShort [data-k="admin"]')), 10000);
    await host.click('#homeShort [data-k="admin"]'); await sleep(350);
    check("organizer sees the private broadcast button", await host.evaluate(() => { const b = document.getElementById("rehearsalBtn"); return !!b && b.offsetParent !== null; }));
    check("viewer doesn't", await fan.evaluate(() => { const b = document.getElementById("rehearsalBtn"); return !b || b.offsetParent === null; }));
    await host.evaluate(() => goBackModal()); await sleep(350);
    await host.evaluate(() => { window.uiPrompt = () => Promise.resolve(null); return bcStartRehearsal(); });
    await sleep(500);
    check("cancel: nothing starts", !db.data(REH));
    await host.evaluate(() => { window.uiPrompt = () => Promise.resolve("٢"); return bcStartRehearsal(); });   /* أرقام عربية */
    const d0 = await until(() => db.data(REH), 10000);
    check("private broadcast saved in liveSecrets/rehearsal (organizer only)", d0 && d0.status === "live" && d0.rehearsal === 1 && d0.order.length === 2, d0 && { status: d0.status, n: d0.order.length });
    check("fake contestants (bot uids)", d0 && d0.order.every(o => /^bot_/.test(o.uid1) && /^bot_/.test(o.uid2) && o.p1 && o.p2));
    check("nothing in the public broadcasts collection", db.list("room/main/liveMatches").every(x => !/rehearsal/.test(x.path)) && !db.data("room/main/liveMatches/rehearsal"));
    await until(() => host.evaluate(() => openLiveId === "rehearsal" && !!document.querySelector("#liveScreen.open")), 8000);
    check("organizer is on the private broadcast screen", await host.evaluate(() => openLiveId === "rehearsal"));
    await sleep(1500);
    check("viewer: no private broadcast in cache, bars or notifications", await fan.evaluate(() => !liveMatchesCache.rehearsal && !/البث الخاص/.test(document.body.innerText)));
    /* المواجهة الأولى: الوهميين يضغطون جاهز لحالهم */
    await host.evaluate(() => bcNext());
    check("first match intro", !!await until(() => db.data(REH).scene === "intro" && db.data(REH).cur === 0, 8000));
    check("bots press ready by themselves → welcome", !!await until(() => db.data(REH).scene === "talk" && db.data(REH).ready1 && db.data(REH).ready2, 8000));
    /* أصوات الوهميين: كل واحد بصوت (v=1 أو 2) غير صوت المذيع، وتتحرك مع الجرس والنقاط */
    const reqs = []; host.on("request", r => { const u = r.url(); if (/\/tts\?/.test(u)) reqs.push(u); });
    await host.evaluate(() => { BC_BOT_ST.prev = null; BC_BOT_ST.q = []; bcBotSay(1, "buzz", 0); bcBotSay(2, "win", 0); });
    await sleep(800);
    check("bot voices ask /tts with their own voice (v=1 and v=2)", reqs.some(u => /[?&]v=1(&|$)/.test(u)) && reqs.some(u => /[?&]v=2(&|$)/.test(u)), reqs.length);
    await host.evaluate(() => {
        const d = Object.assign({}, liveMatchesCache.rehearsal);
        BC_BOT_ST.prev = null; BC_BOT_ST.q = [];
        bcBotVoiceTick(Object.assign({}, d, { s1: 0, s2: 0 }));
        bcBotVoiceTick(Object.assign({}, d, { s1: 0, s2: 0, scene: "playing", phase: "answer", answerer: 2, ansAt: 5 }));
        window.__q1 = BC_BOT_ST.q.map(x => x.n + ":" + x.at).length;
        bcBotVoiceTick(Object.assign({}, d, { s1: 0, s2: 1, scene: "playing", phase: "reveal" }));
        window.__q2 = BC_BOT_ST.q.length;
    });
    check("buzz → shout + answer line; point → celebration", await host.evaluate(() => window.__q1 >= 2 && window.__q2 >= 3), await host.evaluate(() => [window.__q1, window.__q2]));
    check("mic auto-mute by turn: answer / letters / duel owner, buzz = nobody", await host.evaluate(() => [
        bcTurnOwner({ scene: "playing", seg: 1, phase: "buzz" }) === 0,
        bcTurnOwner({ scene: "playing", seg: 1, phase: "answer", answerer: 2 }) === 2,
        bcTurnOwner({ scene: "playing", seg: 2, sg: { st: "play", turn: 1 } }) === 1,
        bcTurnOwner({ scene: "playing", seg: 4, sg: { st: "play", turn: 2 } }) === 2,
        bcTurnOwner({ scene: "playing", seg: 3, sg: { st: "cat", turn: 1 } }) === 0,
        bcTurnOwner({ scene: "result" }) === 0
    ].every(Boolean)));
    await sleep(6500);   /* الشارة */
    await host.evaluate(() => bcForceStart());
    check("countdown → first question", !!await until(() => db.data(REH).scene === "playing" && db.data(REH).phase === "buzz", 10000));
    const q = db.data(REH).questions || [];
    check("5 questions with their answers (private doc, no sealing)", q.length === 5 && q.every(x => x.text && x.answer), q.length);
    /* الجرس: وهمي يضغط بين 3 و 9 ث (أو ما أحد يضغط وينكشف بعد 15 ث) */
    const after = await until(() => { const x = db.data(REH); return x.phase !== "buzz" ? x : null; }, 20000);
    check("a bot buzzes or the time runs out", after && (after.phase === "answer" || after.phase === "reveal"), after && after.phase);
    if (after && after.phase === "answer") {
        check("bot buzz looks like a real one", (after.buzzer === 1 || after.buzzer === 2) && after.answerer === after.buzzer && after["tried" + after.buzzer] === true);
        await until(() => host.$(".bc-verdict button"), 5000);
        const s0 = after.s1 + after.s2;
        await host.evaluate(() => bcHostVerdict(true));
        const r = await until(() => db.data(REH).phase === "reveal" ? db.data(REH) : null, 6000);
        check("organizer judges the bot: correct → point", r && r.s1 + r.s2 === s0 + 1, r && [r.s1, r.s2]);
    }
    /* تخطي فقرة الأسئلة (البث الخاص بس): الفقرة الثانية ثم الثالثة */
    check("rehearsal: skip button shown on the questions segment", await host.evaluate(() => /تخطي فقرة الأسئلة/.test(document.getElementById("liveScreen").innerText)));
    const beforeSkip = db.data(REH).s1 + db.data(REH).s2;
    await host.evaluate(() => bcRehSkip());
    const sk2 = await until(() => db.data(REH).seg === 2 ? db.data(REH) : null, 6000);
    check("skip questions → segment 2 (cat wheel, scores kept)", sk2 && sk2.phase === "s2" && sk2.sg.st === "cat" && sk2.scene === "playing" && sk2.s1 + sk2.s2 === beforeSkip, sk2 && { seg: sk2.seg, st: sk2.sg.st });
    check("rehearsal: dock has the skip-to-segment-3 button", await until(() => host.evaluate(() => /تخطي للفقرة الثالثة/.test(document.getElementById("sgDock")?.textContent || "")), 6000));
    await sleep(500);
    await host.evaluate(() => bcRehSkip());
    const sk3 = await until(() => db.data(REH).seg === 3 ? db.data(REH) : null, 6000);
    check("skip → segment 3", sk3 && sk3.phase === "s3" && sk3.sg.st === "cat", sk3 && { seg: sk3.seg });
    await sleep(500);
    check("rehearsal: dock has the skip-to-segment-4 button", await until(() => host.evaluate(() => /تخطي للفقرة الرابعة/.test(document.getElementById("sgDock")?.textContent || "")), 6000));
    await host.evaluate(() => bcRehSkip());
    const sk4 = await until(() => db.data(REH).seg === 4 ? db.data(REH) : null, 6000);
    check("skip → segment 4 (ضد وند)", sk4 && sk4.phase === "s4" && sk4.sg.st === "cat", sk4 && { seg: sk4.seg });
    await sleep(500);
    await host.evaluate(() => duSetRoundCat(2));
    check("host picks one category for both", !!await until(() => db.data(REH).sg.st === "pick" && db.data(REH).sg.cat === "دول", 6000));
    check("rehearsal bots pick by themselves (host gets ready for both)", !!await until(() => { const d = db.data(REH); return d.sg.rd[0] && d.sg.rd[1] ? d : null; }, 9000));
    await sleep(500);
    await host.evaluate(() => bcRehSkip());
    await sleep(600);
    check("no skip beyond segment 4", db.data(REH).seg === 4);
    check("skip does nothing outside the private broadcast", await host.evaluate(() => { const o = openLiveId; openLiveId = "round_9"; bcRehSkip(); openLiveId = o; return true; }) && db.data(REH).seg === 4);
    /* لا شي يتسرب للدوري */
    await host.evaluate(() => { const x = liveMatchesCache.rehearsal; x.order[0].state = "done"; bcApplyResults("rehearsal"); });
    await sleep(800);
    check("league table untouched", JSON.stringify(db.data("league/current")) === league0);
    check("no question history saved", !db.data("room/main/liveDiag/_qhistory"));
    check("no public diagnostics for the private broadcast", !db.data("room/main/liveDiag/rehearsal"));
    check("no public predictions doc", db.list("room/main/livePred").length === 0);
    check("audio on its own channel", channels.length > 0 && channels.every(c => c === "thaqafah_live_rehearsal"), channels);
    /* إنهاء */
    await host.evaluate(() => { window.uiConfirm = () => Promise.resolve(true); bcEnd(); });
    check("ends like a normal broadcast", !!await until(() => db.data(REH).status === "ended", 5000));
    /* بعد التحديث: يرجع يكمّل أو يبدأ جديد */
    await host.evaluate(() => { window.uiConfirm = () => Promise.resolve(false); window.uiPrompt = () => Promise.resolve("1"); return bcStartRehearsal(); });
    const d2 = await until(() => { const x = db.data(REH); return x && x.status === "live" && x.order.length === 1 ? x : null; }, 6000);
    check("new private broadcast replaces the old one", !!d2);
    const errs = [...host.__logs, ...fan.__logs].filter(l => /PAGEERROR/.test(l));
    check("no page errors", !errs.length, errs.slice(0, 3));
} catch (e) { ok = false; console.log(e.stack || e); }
await browser.close(); srv.close();
process.exit(ok ? 0 : 1);
