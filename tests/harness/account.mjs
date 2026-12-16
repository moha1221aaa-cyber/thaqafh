/* تبويب الحساب والإعدادات وإعدادات البطولة الخاصة (16 ديسمبر 2026، طلب محمد: "مثل التطبيقات الكبرى"). node tests/harness/account.mjs */
import { serve, FakeDB, seed, launch, device, until, sleep } from "./harness.mjs";

const srv = await serve(Number(process.env.HARNESS_PORT) || 8811);
let ok = true;
const check = (name, v, extra) => { if (!v) ok = false; console.log((v ? "PASS " : "FAIL ") + name + (extra !== undefined ? " " + JSON.stringify(extra) : "")); };
const browser = await launch({ wav: "silence.wav" });
const db = new FakeDB(30);
seed(db, "intro", { sceneAt: Date.now() - 3000, status: "scheduled", startAt: Date.now() + 3600000 });
/* الموسم الشهري من البطولات العامة (دوري 3 ذهاب وإياب): سارة 3 فوز وخسارة = 75% (الأولى)، وسعد فوزين وتعادل وخسارة = 63% (المركز 2) */
db.docs.set("publicTournaments/SEEDAAAA", { ver: 1, data: { name: "دوري تجربة", ownerUid: "u_x", ownerName: "سارة", fmt: "league", gcount: 1, double: true, max: 3, phase: "ended", entries: {},
    startedAt: { __ts: Date.now() - 7200000 }, endedAt: { __ts: Date.now() - 3600000 }, playersList: ["سعد", "سارة", "فهد"], uids: { "سعد": "u_p1", "سارة": "u_x", "فهد": "u_p2" },
    matches: [{ p1: "سعد", p2: "فهد", s1: "3", s2: "1", round: 1 }, { p1: "سارة", p2: "سعد", s1: "2", s2: "1", round: 2 }, { p1: "سارة", p2: "فهد", s1: "2", s2: "0", round: 3 },
        { p1: "فهد", p2: "سعد", s1: "1", s2: "1", round: 4 }, { p1: "سعد", p2: "سارة", s1: "2", s2: "0", round: 5 }, { p1: "فهد", p2: "سارة", s1: "0", s2: "2", round: 6 }],
    champ: { n: "سارة", uid: "u_x" }, createdAt: { __ts: Date.now() - 86400000 }, updatedAt: { __ts: Date.now() - 3600000 } } });
const shots = process.env.SHOTS;
const shot = async (p, n) => { if (shots) await p.screenshot({ path: shots + "/" + n + ".png" }); };
const p1 = await device(browser, db, "p1", { live: "none" });
let answer = null;
p1.removeAllListeners("dialog");
p1.on("dialog", d => { const a = answer; answer = null; d.type() === "prompt" && a !== null ? d.accept(a) : d.accept(); });
try {
    await until(() => p1.evaluate(() => !!currentUser && typeof renderFullAccountPage === "function"), 10000);
    await p1.click('.bottom-nav .tab[data-sec="accountTab"]');
    check("الحساب: الرأس والأرقام والتبويبات", !!await until(() => p1.evaluate(() => !!document.querySelector(".pf-head") && document.querySelectorAll(".pf-counts .pf-count").length === 3 && document.querySelectorAll(".pf-tabs button").length === 3), 6000));
    check("نسبة فوزك ومركزك في الشهر من البطولات العامة (63%، 2)", !!await until(() => p1.evaluate(() => { const s = [...document.querySelectorAll(".pf-counts .pf-count b")].map(b => b.textContent); return s[0] === "63%" && s[1] === "2"; }), 6000));
    check("نظرة عامة: الشهر ومسيرتي والبطولة الرسمية وشارة متسابق", await p1.evaluate(() => /بين المتسابقين/.test(document.querySelector(".pf-body").textContent) && /مسيرتي/.test(document.querySelector(".pf-body").textContent) && document.querySelector(".pf-body").textContent.includes(ELITE_TITLE) && /متسابق/.test(document.querySelector(".pf-role").textContent)));
    await sleep(700); await shot(p1, "1-account");
    await p1.click(".pf-tabs button:nth-child(3)");
    check("الأوسمة: 13 بتقدّم، ومتسابق رسمي حصلته", !!await until(() => p1.evaluate(() => document.querySelectorAll(".pf-badge").length === 13 && [...document.querySelectorAll(".pf-badge.on")].some(b => /متسابق رسمي/.test(b.textContent)) && !!document.querySelector(".pf-badge em")), 3000));
    await shot(p1, "1b-badges");
    await p1.click(".pf-tabs button:nth-child(2)");
    check("بطولاتي: «أشارك فيها» فيها البطولة العامة وزر التنظيم", !!await until(() => p1.evaluate(() => /أشارك فيها/.test(document.querySelector(".pf-body").textContent) && /دوري تجربة/.test(document.querySelector(".pf-body").textContent) && !!document.querySelector(".pf-add")), 3000));
    await p1.click(".pf-tabs button:nth-child(1)");

    /* تعديل الملف ← النبذة: صفحة بحقل وزر حفظ */
    await p1.click(".pf-actions button:first-child");
    check("تعديل الملف يفتح صفحة الملف الشخصي", !!await until(() => p1.evaluate(() => document.getElementById("settingsModal").dataset.page === "profile" && document.getElementById("settingsModal").classList.contains("active")), 3000));
    await shot(p1, "2a-profile");
    await p1.evaluate(() => [...document.querySelectorAll("#settingsModalBody .sp-row")].find(r => /النبذة/.test(r.textContent)).click());
    await until(() => p1.evaluate(() => !!document.getElementById("stBio")), 3000);
    await p1.fill("#stBio", "أحب التاريخ والجغرافيا");
    await shot(p1, "2b-bio");
    await p1.click("#settingsModal .sp-act button");
    const u1 = await until(() => { const u = db.data("users/u_p1"); return u && u.bio ? u : null; }, 5000);
    check("النبذة انحفظت", u1 && u1.bio === "أحب التاريخ والجغرافيا", u1);
    check("بعد الحفظ يرجع لصفحة الملف", !!await until(() => p1.evaluate(() => document.getElementById("settingsModal").dataset.page === "profile"), 3000));
    await p1.evaluate(() => [...document.querySelectorAll("#settingsModalBody .sp-row")].find(r => /التصنيف المفضل/.test(r.textContent)).click());
    await until(() => p1.evaluate(() => document.getElementById("settingsModal").dataset.page === "fav"), 3000);
    await p1.evaluate(() => [...document.querySelectorAll("#settingsModalBody .sp-row.pick")].find(r => r.textContent.trim() === "تاريخ").click());
    check("التصنيف المفضل انحفظ ورجع", !!await until(async () => (db.data("users/u_p1") || {}).fav === "تاريخ" && await p1.evaluate(() => document.getElementById("settingsModal").dataset.page === "profile"), 4000));
    /* زر الرجوع في الجوال: يرجع صفحة بس */
    await p1.evaluate(() => history.back());
    check("رجوع الجوال: من الملف للقائمة الرئيسية والنافذة مفتوحة", !!await until(() => p1.evaluate(() => document.getElementById("settingsModal").dataset.page === "root" && document.getElementById("settingsModal").classList.contains("active")), 3000));
    await shot(p1, "2-settings");
    check("الرئيسية: صفوف تفتح صفحات (المظهر، البث والصوت، الإشعارات، الأمان، الخصوصية، عن المنصة)", await p1.evaluate(() => ["المظهر", "البث والصوت", "الإشعارات", "الحساب والأمان", "الخصوصية والبيانات", "عن سجال النخبة"].every(t => [...document.querySelectorAll("#settingsModalBody button.sp-row")].some(r => r.textContent.includes(t))) && !document.querySelector("#settingsModalBody .sp-sw")));
    await p1.evaluate(() => stGo("look"));
    await shot(p1, "2c-look");
    await p1.evaluate(() => stGo("accent"));
    await p1.evaluate(() => [...document.querySelectorAll("#settingsModalBody .sp-row.pick")].find(r => /أحمر/.test(r.textContent)).click());
    check("لون المنصة: أحمر ينطبق وينحفظ", !!await until(() => p1.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--brand").trim() === "#e3263c" && JSON.parse(localStorage.getItem("thq:prefs")).accent === "red"), 2000));
    await shot(p1, "2d-accent");
    await p1.click("#settingsModal .sp-nav");
    check("زر الرجوع يرجع للمظهر وفيه اللون الجديد", !!await until(() => p1.evaluate(() => document.getElementById("settingsModal").dataset.page === "look" && /أحمر/.test(document.getElementById("settingsModalBody").textContent)), 3000));
    await p1.evaluate(() => stGo("font"));
    await p1.evaluate(() => [...document.querySelectorAll("#settingsModalBody .sp-row.pick")].find(r => r.textContent.trim() === "كبير").click());
    check("حجم الخط كبير", await p1.evaluate(() => document.documentElement.classList.contains("pf-zoom") && getComputedStyle(document.documentElement).getPropertyValue("--ui-zoom").trim() === "1.1"));
    await p1.evaluate(() => spBack("settingsModal")); await sleep(300);
    await p1.evaluate(() => document.querySelector('#settingsModalBody .sp-sw[aria-label="تقليل الحركة"]').click());
    check("تقليل الحركة", await p1.evaluate(() => document.documentElement.classList.contains("pf-still")));
    await p1.evaluate(() => spBack("settingsModal")); await sleep(300);
    await p1.evaluate(() => stGo("sound"));
    await p1.evaluate(() => document.querySelector('#settingsModalBody .sp-sw[aria-label="صوت المذيع"]').click());
    check("صوت المذيع ينقفل", await p1.evaluate(() => bcVoiceOn === false && localStorage.getItem("bcVoiceOn") === "0"));
    await p1.evaluate(() => document.querySelector('#settingsModalBody .sp-sw[aria-label="إيموجيات الجمهور"]').click());
    check("إيموجيات الجمهور تنقفل", await p1.evaluate(() => prefGet("rx") === false));
    await shot(p1, "2e-sound");
    check("أنواع الإشعارات", await p1.evaluate(() => { prefSet("n_res", false); const a = prefNotifAllowed("res_x") === false && prefNotifAllowed("live_1") === true; prefSet("n_res", true); return a; }));
    await p1.evaluate(() => spBack("settingsModal")); await sleep(300);
    await p1.evaluate(() => stGo("security")); await sleep(200);
    await p1.evaluate(() => stGo("password"));
    check("كلمة المرور: صفحة بثلاث خانات", await p1.evaluate(() => !!document.getElementById("stPassOld") && !!document.getElementById("stPassNew") && !!document.getElementById("stPassNew2")));
    await p1.evaluate(() => spBack("settingsModal")); await sleep(300);
    await p1.evaluate(() => stGo("delete"));
    await shot(p1, "2f-delete");
    check("حذف الحساب: صفحة تحذير وكلمة حذف وكلمة المرور", await p1.evaluate(() => !!document.querySelector(".sp-warn") && !!document.getElementById("stDelWord") && !!document.getElementById("stDelPass")));
    await p1.evaluate(() => stGo("info", "about")); await sleep(200);
    await p1.evaluate(() => spClose("settingsModal")); await sleep(400);
    check("الإغلاق من صفحة عميقة يسكّر النافذة كاملة", await p1.evaluate(() => !document.getElementById("settingsModal").classList.contains("active") && !activeModalId));
    await p1.evaluate(() => prefsReset());

    /* البطولة الخاصة: الإنشاء بالخيارات الجديدة */
    await p1.click('.bottom-nav .tab[data-sec="tournaments"]');
    await p1.click('#tnList .tn-top button:nth-child(3)');
    await p1.evaluate(() => tnOpenCreate());
    await p1.fill("#tnName", "بطولة الشلة");
    await p1.fill("#tnPlayers", "أحمد، مشاري، خلود، سعود");
    await p1.click('#tnCreateModal .tn-cf-opt[data-pt="2-1-0"]');
    await p1.fill("#tnDesc", "الجائزة عشاء");
    await shot(p1, "3-create");
    await p1.click("#tnCreateBtn");
    const pk = await until(() => [...db.docs.keys()].find(k => /^privateTournaments\//.test(k)), 6000);
    const pt = pk && db.data(pk);
    check("انسوت بالنقاط 2-1-0 والوصف (الخاصة ما تطلع عامة)", pt && pt.pts.w === 2 && pt.pts.d === 1 && pt.desc === "الجائزة عشاء" && !pt.pub && pt.status === "open", pt && { pts: pt.pts, desc: pt.desc, pub: pt.pub });
    check("الوصف والشارات تحت الرأس", !!await until(() => p1.evaluate(() => /الجائزة عشاء/.test((document.querySelector(".tn-desc") || {}).textContent || "") && /النقاط 2·1·0/.test(document.querySelector(".tn-chips").textContent)), 5000));
    /* نتيجة: فوز = 2 نقاط */
    await p1.evaluate(() => { privDoc.matches[0].s1 = "3"; privDoc.matches[0].s2 = "1"; privSave(); renderTournamentsPage(); });
    check("الترتيب بنظام النقاط الجديد (الفائز 2)", !!await until(() => p1.evaluate(() => document.querySelector("#standingsBox .pts-cell b").textContent === "2"), 4000));

    /* الإعدادات: صفحات */
    await p1.evaluate(() => privOpenSettings());
    check("إعدادات البطولة: القائمة الرئيسية", !!await until(() => p1.evaluate(() => !!document.querySelector("#tnSetBody .ts-hero") && document.querySelectorAll("#tnSetBody button.sp-row").length >= 10), 4000));
    await shot(p1, "4-tn-settings");
    await p1.evaluate(() => tsGo("identity"));
    await p1.fill("#tsName", "دوري الأصدقاء");
    await p1.evaluate(() => [...document.querySelectorAll(".ts-emojis button")].find(b => b.textContent === "🧠").click());
    await p1.evaluate(() => document.querySelector('.ts-colors button[aria-label="أخضر"]').click());
    check("الاسم المكتوب يبقى بعد اختيار الشعار واللون", await p1.evaluate(() => document.getElementById("tsName").value === "دوري الأصدقاء"));
    await shot(p1, "4b-identity");
    await p1.click("#tnSetModal .sp-act button");
    const pt2 = await until(() => { const d = db.data(pk); return d && d.name === "دوري الأصدقاء" ? d : null; }, 5000);
    check("الاسم والشعار واللون انحفظوا", pt2 && pt2.emoji === "🧠" && pt2.color === "green", pt2 && { name: pt2.name, emoji: pt2.emoji, color: pt2.color });
    check("الرأس فيه الشعار الجديد", !!await until(() => p1.evaluate(() => /🧠 دوري الأصدقاء/.test(document.querySelector(".tn-ptitle b").textContent)), 4000));
    check("بعد الحفظ يرجع للقائمة", await p1.evaluate(() => document.getElementById("tnSetModal").dataset.page === "root"));
    await p1.evaluate(() => tsGo("points"));
    await p1.evaluate(() => tsStep("w", 1));
    await shot(p1, "4c-points");
    await p1.click("#tnSetModal .sp-act button");
    check("نظام نقاط مخصص 3·1·0", !!await until(() => (db.data(pk) || {}).pts && db.data(pk).pts.w === 3 && db.data(pk).pts.d === 1, 4000));
    await p1.evaluate(() => tsGo("players"));
    await shot(p1, "4d-players");
    await p1.evaluate(() => tsGo("player", "أحمد"));
    await p1.fill("#tsPName", "أحمد الكبير");
    await p1.click("#tnSetBody .sp-btn.primary");
    const pt3 = await until(() => { const d = db.data(pk); return d && d.playersList.includes("أحمد الكبير") ? d : null; }, 5000);
    check("تعديل اسم متسابق: القائمة والمواجهات والنتيجة باقية", pt3 && !pt3.playersList.includes("أحمد") && pt3.matches.some(m => m.p1 === "أحمد الكبير" || m.p2 === "أحمد الكبير") && pt3.matches[0].s1 === "3", pt3 && pt3.playersList);
    await until(() => p1.evaluate(() => document.getElementById("tnSetModal").dataset.page === "players"), 3000);
    await p1.evaluate(() => tsGo("add"));
    await p1.fill("#tsNewP", "نورة");
    await p1.click("#tnSetBody .sp-btn.primary");
    const pt4 = await until(() => { const d = db.data(pk); return d && d.playersList.length === 5 ? d : null; }, 5000);
    check("إضافة متسابق: قرعة جديدة 5 متسابقين", pt4 && pt4.playersList.includes("نورة") && pt4.matches.length === 20 && pt4.matches.every(m => m.s1 === "" || m.s1 == null), pt4 && pt4.matches.length);
    await until(() => p1.evaluate(() => privDoc && privDoc.players.length === 5), 5000);
    await p1.evaluate(() => spBack("tnSetModal")); await sleep(300);
    await p1.evaluate(() => tsGo("format"));
    await p1.evaluate(() => [...document.querySelectorAll("#tnSetBody .sp-row.pick")].find(r => /مواجهة وحدة/.test(r.textContent)).click());
    await shot(p1, "4e-format");
    await p1.click("#tnSetBody .sp-btn.primary");
    const pt5 = await until(() => { const d = db.data(pk); return d && d.double === false ? d : null; }, 5000);
    check("مواجهة وحدة: 10 مواجهات", pt5 && pt5.matches.length === 10, pt5 && pt5.matches.length);
    await until(() => p1.evaluate(() => privDoc && privDoc.double === false), 5000);
    await p1.evaluate(() => tsGo("players")); await sleep(200);
    await p1.evaluate(() => tsGo("player", "نورة"));
    await p1.evaluate(() => [...document.querySelectorAll("#tnSetBody .sp-row.danger")].find(r => /احذف/.test(r.textContent)).click());
    const pt6 = await until(() => { const d = db.data(pk); return d && d.playersList.length === 4 ? d : null; }, 5000);
    check("حذف متسابق", pt6 && !pt6.playersList.includes("نورة") && pt6.matches.length === 6);
    await sleep(400);
    await p1.evaluate(() => { privDoc.matches[0].s1 = "2"; privDoc.matches[0].s2 = "0"; privSave(); });
    await sleep(400);
    await p1.evaluate(() => spBack("tnSetModal")); await sleep(300);
    await p1.evaluate(() => tsGo("status"));
    await p1.click("#tnSetBody .sp-btn.primary");
    check("إنهاء البطولة: البطل فوق", !!await until(() => p1.evaluate(() => /انتهت البطولة/.test((document.querySelector(".tn-champ") || {}).textContent || "") && !!document.querySelector(".tn-champ b")), 5000));
    await shot(p1, "4f-status");
    await p1.evaluate(() => spClose("tnSetModal")); await sleep(400);
    await shot(p1, "5-ended");
    await p1.evaluate(() => privOpenSettings()); await sleep(200);
    await p1.evaluate(() => tsGo("duplicate"));
    await p1.fill("#tsDupName", "دوري الأصدقاء 2");
    await p1.click("#tnSetBody .sp-btn.primary");
    const dup = await until(() => [...db.docs.keys()].filter(k => /^privateTournaments\//.test(k)).map(k => db.data(k)).find(d => d && d.name === "دوري الأصدقاء 2"), 6000);
    check("نسخة لموسم جديد بنفس المتسابقين والإعدادات", dup && dup.playersList.length === 4 && dup.emoji === "🧠" && dup.color === "green" && dup.status === "open" && dup.matches.every(m => m.s1 === "" || m.s1 == null), dup && { n: dup.playersList, e: dup.emoji });
    check("بعد الإنشاء النافذة تسكّر", !!await until(() => p1.evaluate(() => !document.getElementById("tnSetModal").classList.contains("active")), 3000));

    /* الضيف: صفحة دخول بتبويبين ومزايا */
    const guest = await device(browser, db, "guest", { live: "none" });
    await guest.click('.bottom-nav .tab[data-sec="accountTab"]');
    check("الضيف: دخول وحساب جديد ومزايا", !!await until(() => guest.evaluate(() => document.querySelectorAll(".ac-auth-seg button").length === 2 && !!document.getElementById("loginEmail") && !!document.querySelector(".ac-perks")), 6000));
    await guest.click(".ac-auth-seg button:nth-child(2)");
    check("الضيف: نموذج الحساب الجديد فيه الاسم", await guest.evaluate(() => !!document.getElementById("registerName")));
    await shot(guest, "6-guest");
    await guest.click(".ac-ghost");
    check("الضيف: الإعدادات فيها دخول والمظهر بدون الأمان", !!await until(() => guest.evaluate(() => !!document.querySelector("#settingsModalBody .sp-signin") && /المظهر/.test(document.getElementById("settingsModalBody").textContent) && !/الحساب والأمان/.test(document.getElementById("settingsModalBody").textContent)), 4000));
    await shot(guest, "6b-guest-settings");

    const errs = p1.__logs.concat(guest.__logs).filter(l => /PAGEERROR/.test(l)); check("no page errors", !errs.length, errs.slice(0, 3));
} catch (e) { ok = false; console.log(e.stack || e); }
await browser.close(); srv.close();
process.exit(ok ? 0 : 1);
