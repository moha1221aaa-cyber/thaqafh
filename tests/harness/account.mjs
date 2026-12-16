/* تبويب الحساب والإعدادات وإعدادات البطولة الخاصة (16 ديسمبر 2026، طلب محمد: "مثل التطبيقات الكبرى"). node tests/harness/account.mjs */
import { serve, FakeDB, seed, launch, device, until, sleep } from "./harness.mjs";

const srv = await serve(Number(process.env.HARNESS_PORT) || 8811);
let ok = true;
const check = (name, v, extra) => { if (!v) ok = false; console.log((v ? "PASS " : "FAIL ") + name + (extra !== undefined ? " " + JSON.stringify(extra) : "")); };
const browser = await launch({ wav: "silence.wav" });
const db = new FakeDB(30);
seed(db, "intro", { sceneAt: Date.now() - 3000, status: "scheduled", startAt: Date.now() + 3600000 });
db.docs.set("league/predBoard", { ver: 1, data: { u: { u_p1: { n: "سعد", p: 7, c: 2, a: 3 }, u_x: { n: "سارة", p: 9, c: 3, a: 3 } }, k: [] } });
const shots = process.env.SHOTS;
const shot = async (p, n) => { if (shots) await p.screenshot({ path: shots + "/" + n + ".png" }); };
const p1 = await device(browser, db, "p1", { live: "none" });
let answer = null;
p1.removeAllListeners("dialog");
p1.on("dialog", d => { const a = answer; answer = null; d.type() === "prompt" && a !== null ? d.accept(a) : d.accept(); });
try {
    await until(() => p1.evaluate(() => !!currentUser && typeof renderFullAccountPage === "function"), 10000);
    await p1.click('.bottom-nav .tab[data-sec="accountTab"]');
    check("الحساب: البطاقة والأرقام والأقسام", !!await until(() => p1.evaluate(() => !!document.querySelector(".ac-card") && document.querySelectorAll(".ac-stats .ac-stat").length >= 4 && document.querySelectorAll(".ac-sec").length >= 3), 6000));
    check("نقاط الموسم ومركزك من الترتيب (7، #2)", !!await until(() => p1.evaluate(() => { const s = [...document.querySelectorAll(".ac-page > .ac-stats .ac-stat b")].map(b => b.textContent); return s[0] === "7" && s[1] === "#2"; }), 6000), await p1.evaluate(() => [[...document.querySelectorAll(".ac-page > .ac-stats .ac-stat b")].map(b => b.textContent), !!PR.board, typeof acRefreshSoon]));
    check("مسيرتي في البطولة (الحساب مربوط بسعد)", await p1.evaluate(() => /مسيرتي/.test(document.getElementById("fullAccountView").textContent) && /متسابق: سعد/.test(document.querySelector(".ac-tags").textContent)));
    check("الأوسمة: 14 ومتسابق رسمي مفتوح", await p1.evaluate(() => document.querySelectorAll(".ac-badge").length === 14 && [...document.querySelectorAll(".ac-badge.on")].some(b => /متسابق رسمي/.test(b.textContent))));
    check("كمّل ملفك يطلع (ما فيه نبذة)", await p1.evaluate(() => !!document.querySelector(".ac-complete")));
    await sleep(900); await shot(p1, "1-account");
    await p1.evaluate(() => window.scrollTo(0, 900)); await sleep(300); await shot(p1, "1b-account");
    await p1.evaluate(() => window.scrollTo(0, 0));
    answer = "أحب التاريخ والجغرافيا";
    await p1.click(".ac-bio-add");
    const u1 = await until(() => { const u = db.data("users/u_p1"); return u && u.bio ? u : null; }, 5000);
    check("النبذة انحفظت", u1 && u1.bio === "أحب التاريخ والجغرافيا", u1);
    check("النبذة تطلع في البطاقة", !!await until(() => p1.evaluate(() => (document.querySelector(".ac-bio") || {}).textContent === "أحب التاريخ والجغرافيا"), 4000));

    /* الإعدادات */
    await p1.click(".ac-card .settings-gear-btn");
    check("الإعدادات: كل الأقسام", !!await until(() => p1.evaluate(() => ["st-account", "st-look", "st-sound", "st-notif", "st-data"].every(id => !!document.getElementById(id)) && !!document.querySelector(".st-danger")), 4000));
    await p1.evaluate(() => [...document.querySelectorAll(".st-chips button")].find(b => b.textContent === "تاريخ").click());
    check("التصنيف المفضل انحفظ", !!await until(() => (db.data("users/u_p1") || {}).fav === "تاريخ", 4000));
    await p1.evaluate(() => document.querySelector('.st-colors button[aria-label="أحمر السجال"]').click());
    check("لون المنصة: أحمر ينطبق وينحفظ", await p1.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--brand").trim() === "#e3263c" && JSON.parse(localStorage.getItem("thq:prefs")).accent === "red"));
    await p1.evaluate(() => [...document.querySelectorAll("#st-look ~ .st-group .st-seg button")].find(b => b.textContent === "كبير").click());
    check("حجم الخط كبير", await p1.evaluate(() => document.documentElement.classList.contains("pf-zoom") && getComputedStyle(document.documentElement).getPropertyValue("--ui-zoom").trim() === "1.1"));
    await p1.evaluate(() => document.querySelector('.st-sw[aria-label="تقليل الحركة"]').click());
    check("تقليل الحركة", await p1.evaluate(() => document.documentElement.classList.contains("pf-still") && document.querySelector('.st-sw[aria-label="تقليل الحركة"]').classList.contains("on")));
    await p1.evaluate(() => document.querySelector('.st-sw[aria-label="صوت المذيع"]').click());
    check("صوت المذيع ينقفل", await p1.evaluate(() => bcVoiceOn === false && localStorage.getItem("bcVoiceOn") === "0"));
    await p1.evaluate(() => document.querySelector('.st-sw[aria-label="إيموجيات الجمهور"]').click());
    check("إيموجيات الجمهور تنقفل", await p1.evaluate(() => prefGet("rx") === false));
    check("أنواع الإشعارات", await p1.evaluate(() => { prefSet("n_res", false); const a = prefNotifAllowed("res_x") === false && prefNotifAllowed("live_1") === true; prefSet("n_res", true); return a; }));
    await shot(p1, "2-settings");
    await p1.evaluate(() => { const b = document.getElementById("settingsModalBody"); b.scrollTop = b.scrollHeight; });
    await shot(p1, "2-settings-bottom");
    await p1.evaluate(() => acResetPrefs());
    check("رجّع الإعدادات الأصلية", !!await until(() => p1.evaluate(() => !document.documentElement.classList.contains("pf-zoom") && !document.documentElement.style.getPropertyValue("--brand")), 3000));
    await p1.evaluate(() => goBackModal()); await sleep(300);

    /* البطولة الخاصة: الإنشاء بالخيارات الجديدة */
    await p1.click('.bottom-nav .tab[data-sec="tournaments"]');
    await p1.click('#tnList .tn-top button:nth-child(2)');
    await p1.evaluate(() => tnOpenCreate());
    await p1.fill("#tnName", "بطولة الشلة");
    await p1.fill("#tnPlayers", "أحمد، مشاري، خلود، سعود");
    await p1.click('#tnCreateModal .tn-cf-opt[data-pt="2-1-0"]');
    await p1.fill("#tnDesc", "الجائزة عشاء");
    await p1.click("#tnPubSw");
    await shot(p1, "3-create");
    await p1.click("#tnCreateBtn");
    const pk = await until(() => [...db.docs.keys()].find(k => /^privateTournaments\//.test(k)), 6000);
    const pt = pk && db.data(pk);
    check("انسوت بالنقاط 2-1-0 والوصف وعامة", pt && pt.pts.w === 2 && pt.pts.d === 1 && pt.desc === "الجائزة عشاء" && pt.pub === true && pt.status === "open", pt && { pts: pt.pts, desc: pt.desc, pub: pt.pub });
    check("الوصف والشارات تحت الرأس", !!await until(() => p1.evaluate(() => /الجائزة عشاء/.test((document.querySelector(".tn-desc") || {}).textContent || "") && /النقاط 2·1·0/.test(document.querySelector(".tn-chips").textContent) && /عامة/.test(document.querySelector(".tn-chips").textContent)), 5000));
    /* نتيجة: فوز = 2 نقاط */
    await p1.evaluate(() => { privDoc.matches[0].s1 = "3"; privDoc.matches[0].s2 = "1"; privSave(); renderTournamentsPage(); });
    check("الترتيب بنظام النقاط الجديد (الفائز 2)", !!await until(() => p1.evaluate(() => document.querySelector("#standingsBox .pts-cell b").textContent === "2"), 4000));

    /* الإعدادات */
    await p1.evaluate(() => privOpenSettings());
    check("إعدادات البطولة: الأقسام", !!await until(() => p1.evaluate(() => !!document.getElementById("tsName") && document.querySelectorAll(".ts-player").length === 4 && !!document.querySelector(".ts-emojis")), 4000));
    await shot(p1, "4-tn-settings");
    await p1.evaluate(() => { const b = document.getElementById("tnSetBody"); b.scrollTop = 700; }); await sleep(200); await shot(p1, "4b-tn-settings");
    await p1.evaluate(() => { const b = document.getElementById("tnSetBody"); b.scrollTop = b.scrollHeight; }); await sleep(200); await shot(p1, "4c-tn-settings");
    await p1.evaluate(() => { document.getElementById("tsName").value = "دوري الأصدقاء"; tnSet.name = "دوري الأصدقاء"; });
    await p1.evaluate(() => [...document.querySelectorAll(".ts-emojis button")].find(b => b.textContent === "🧠").click());
    await p1.evaluate(() => document.querySelector('.ts-page .st-colors button[aria-label="green"]').click());
    await p1.evaluate(() => privSaveSettings());
    const pt2 = await until(() => { const d = db.data(pk); return d && d.name === "دوري الأصدقاء" ? d : null; }, 5000);
    check("الاسم والشعار واللون انحفظوا", pt2 && pt2.emoji === "🧠" && pt2.color === "green", pt2 && { name: pt2.name, emoji: pt2.emoji, color: pt2.color });
    check("الرأس فيه الشعار الجديد", !!await until(() => p1.evaluate(() => /🧠 دوري الأصدقاء/.test(document.querySelector(".tn-ptitle b").textContent)), 4000));
    await p1.evaluate(() => privOpenSettings()); await sleep(300);
    answer = "أحمد الكبير";
    await p1.evaluate(() => privRenamePlayer("أحمد"));
    const pt3 = await until(() => { const d = db.data(pk); return d && d.playersList.includes("أحمد الكبير") ? d : null; }, 5000);
    check("تعديل اسم متسابق: القائمة والمواجهات والنتيجة باقية", pt3 && !pt3.playersList.includes("أحمد") && pt3.matches.some(m => m.p1 === "أحمد الكبير" || m.p2 === "أحمد الكبير") && pt3.matches[0].s1 === "3", pt3 && pt3.playersList);
    answer = "نورة";
    await p1.evaluate(() => privAddPlayer());
    const pt4 = await until(() => { const d = db.data(pk); return d && d.playersList.length === 5 ? d : null; }, 5000);
    check("إضافة متسابق: قرعة جديدة 5 متسابقين", pt4 && pt4.playersList.includes("نورة") && pt4.matches.length === 20 && pt4.matches.every(m => m.s1 === "" || m.s1 == null), pt4 && pt4.matches.length);
    await until(() => p1.evaluate(() => privDoc && privDoc.players.length === 5), 5000);
    await p1.evaluate(() => privRedraw(false, 1));
    const pt5 = await until(() => { const d = db.data(pk); return d && d.double === false ? d : null; }, 5000);
    check("مواجهة وحدة: 10 مواجهات", pt5 && pt5.matches.length === 10, pt5 && pt5.matches.length);
    await until(() => p1.evaluate(() => privDoc && privDoc.double === false), 5000);
    await p1.evaluate(() => privRemovePlayer("نورة"));
    const pt6 = await until(() => { const d = db.data(pk); return d && d.playersList.length === 4 ? d : null; }, 5000);
    check("حذف متسابق", pt6 && !pt6.playersList.includes("نورة") && pt6.matches.length === 6);
    await sleep(400);
    await p1.evaluate(() => { privDoc.matches[0].s1 = "2"; privDoc.matches[0].s2 = "0"; privSave(); });
    await sleep(400);
    await p1.evaluate(() => privSetStatus("ended"));
    check("إنهاء البطولة: البطل فوق", !!await until(() => p1.evaluate(() => /انتهت البطولة/.test((document.querySelector(".tn-champ") || {}).textContent || "") && !!document.querySelector(".tn-champ b")), 5000));
    await p1.evaluate(() => goBackModal()); await sleep(300);
    await shot(p1, "5-ended");
    answer = "دوري الأصدقاء 2";
    await p1.evaluate(() => privOpenSettings()); await sleep(200);
    await p1.evaluate(() => privDuplicate());
    const dup = await until(() => [...db.docs.keys()].filter(k => /^privateTournaments\//.test(k)).map(k => db.data(k)).find(d => d && d.name === "دوري الأصدقاء 2"), 6000);
    check("نسخة لموسم جديد بنفس المتسابقين والإعدادات", dup && dup.playersList.length === 4 && dup.emoji === "🧠" && dup.color === "green" && dup.status === "open" && dup.matches.every(m => m.s1 === "" || m.s1 == null), dup && { n: dup.playersList, e: dup.emoji });

    /* الضيف: صفحة دخول بتبويبين ومزايا */
    const guest = await device(browser, db, "guest", { live: "none" });
    await guest.click('.bottom-nav .tab[data-sec="accountTab"]');
    check("الضيف: دخول وحساب جديد ومزايا", !!await until(() => guest.evaluate(() => document.querySelectorAll(".ac-auth-seg button").length === 2 && !!document.getElementById("loginEmail") && !!document.querySelector(".ac-perks")), 6000));
    await guest.click(".ac-auth-seg button:nth-child(2)");
    check("الضيف: نموذج الحساب الجديد فيه الاسم", await guest.evaluate(() => !!document.getElementById("registerName")));
    await shot(guest, "6-guest");
    await guest.click(".ac-ghost");
    check("الضيف يقدر يفتح إعدادات المظهر", !!await until(() => guest.evaluate(() => !!document.getElementById("st-look") && !document.getElementById("st-account")), 4000));

    const errs = p1.__logs.concat(guest.__logs).filter(l => /PAGEERROR/.test(l)); check("no page errors", !errs.length, errs.slice(0, 3));
} catch (e) { ok = false; console.log(e.stack || e); }
await browser.close(); srv.close();
process.exit(ok ? 0 : 1);
