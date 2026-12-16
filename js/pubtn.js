/* البطولات العامة والموسم (16 ديسمبر 2026، طلب محمد):
   - أي حساب مسجّل ينظم بطولة عامة (publicTournaments/<رمز 8 أحرف>)، وتطلع للكل في تبويب البطولات.
   - المراحل: reg (تنتظر متسابقين: أي حساب يسجّل نفسه لين يكتمل العدد) ← live (المنظم بدأها، والقرعة انسوت) ← ended (البطل).
   - الأنظمة: دوري، مجموعات ثم إقصاء، إقصاء مباشر. والمنظم يختار من قوالب جاهزة أو يخصص كل شي (العدد، الذهاب والإياب، النقاط،
     الموعد، الجائزة، القوانين).
   - كل المواجهات تنلعب في بث صوتي يقدّمه المنظم (bcStartPub في engine.js)، والنتيجة تنكتب من البث (bcApplyPub)، ما فيه إدخال يدوي.
   - الموسم شهري: نسبة فوز المتسابقين، وعدد مواجهات بطولات المنظمين واكتمالها (pbMonth)، وترتيب البطولة الرسمية لحاله لو تنظمت. */

const PB_C = "publicTournaments";
const PB_MAX_ACTIVE = 5;
const PB_FMT = { league: "دوري", groups: "مجموعات ثم إقصاء", cup: "إقصاء مباشر" };
const PB_FMT_IC = { league: "list", groups: "grid", cup: "crown" };
const PB_SEASON = { w: 3, d: 1, t: 5 };
const PB_TPL = [
    { k: "quick", t: "تحدّي سريع", emoji: "⚡", fmt: "cup", max: 4, gcount: 1, double: false, color: "red" },
    { k: "league", t: "دوري الربع", emoji: "🏆", fmt: "league", max: 6, gcount: 1, double: false, color: "blue" },
    { k: "cup", t: "كأس النخبة", emoji: "👑", fmt: "cup", max: 8, gcount: 1, double: false, color: "gold" },
    { k: "major", t: "البطولة الكبرى", emoji: "🦅", fmt: "groups", max: 16, gcount: 4, double: false, color: "purple" }
];

let pbAll = [], pbUnsub = null, pbLoaded = false, pbRenderT = 0, pbSeasonCache = null;
let pbDoc = null, pbDocUnsub = null;
let pbNew = null;          /* مسودة الإنشاء */
let pbSet = null;          /* مسودة صفحة الإعدادات المفتوحة */
let seasonTab = "players";
let pbDeepLink = (() => { try { return new URLSearchParams(location.search).get("p"); } catch (e) { return null; } })();

function pbCol() { return firebaseDB.collection(PB_C); }
function pbMs(v) { return v && v.toMillis ? v.toMillis() : (typeof v === "number" ? v : 0); }
function pbMin(t) { return t.fmt === "cup" ? 2 : t.fmt === "groups" ? (t.gcount || 2) * 3 : 3; }
function pbUrl(id) { return location.origin + "/?p=" + encodeURIComponent(id); }
function pbMyName() { return String(((currentUserDocData && currentUserDocData.name) || (currentUser && currentUser.displayName) || "مستخدم")).replace(/\s+/g, " ").trim().slice(0, 30) || "مستخدم"; }
function pbUserName(uid, fallback) { const u = typeof cachedUsersData !== "undefined" && cachedUsersData[uid]; return (u && u.name) || fallback || "متسابق"; }
function pbAvatar(uid, name) {
    const u = typeof cachedUsersData !== "undefined" && cachedUsersData[uid];
    return (u && u.photoURL) || `https://ui-avatars.com/api/?name=${encodeURIComponent(String(name || "م").charAt(0))}&length=1&background=2563eb&color=fff&bold=true&size=96`;
}
function pbColor(t) { return TN_COLORS[t && t.color] || TN_COLORS.blue; }

/* وثيقة القاعدة ← شكل واحد نستخدمه في كل مكان */
function pbNorm(id, x) {
    x = x || {};
    const ent = x.entries || {};
    const entries = Object.keys(ent).map(k => ({ k: k, n: (ent[k] && ent[k].n) || "متسابق", at: pbMs(ent[k] && ent[k].at) || Date.now(), guest: k.indexOf("g_") === 0 })).sort((a, b) => a.at - b.at);
    return {
        id: id, name: x.name || "بطولة", ownerUid: x.ownerUid || "", ownerName: x.ownerName || "", desc: x.desc || "", emoji: x.emoji || "🏆",
        color: x.color || "", fmt: PB_FMT[x.fmt] ? x.fmt : "league", gcount: x.gcount || 1, double: !!x.double, pts: x.pts || TN_PTS["3-1-0"],
        max: x.max || 8, rules: x.rules || "", startAt: x.startAt || "", mode: x.mode === "live" ? "live" : "online", prize: x.prize || "",
        phase: ["reg", "live", "ended"].indexOf(x.phase) !== -1 ? x.phase : "reg", entries: entries, entryMap: ent,
        playersList: x.playersList || [], uids: x.uids || {}, matches: x.matches || [], groups: x.groups || null, ko: x.ko || null,
        champ: x.champ || null, at: pbMs(x.updatedAt), created: pbMs(x.createdAt), started: pbMs(x.startedAt), ended: pbMs(x.endedAt)
    };
}
function pbPlayed(t) {
    return tnPlayedCount(t.matches) + (t.ko || []).filter(k => !k.bye && k.a && k.b && koWinner(k)).length;
}
function pbTotal(t) { return (t.matches || []).length + (t.ko || []).filter(k => !k.bye).length; }
function pbIn(t, uid) { return !!(uid && t && t.entryMap && t.entryMap[uid]); }

/* ===== الاستماع: كل البطولات العامة (الأحدث أول) ===== */
function pbListen() {
    if (pbUnsub || !firebaseReady || !firebaseDB) return;
    pbUnsub = pbCol().orderBy("updatedAt", "desc").limit(150).onSnapshot(snap => {
        pbAll = snap.docs.map(d => pbNorm(d.id, d.data()));
        pbLoaded = true; pbSeasonCache = null; pbMonthCache = {};
        pbChanged();
    }, () => { pbLoaded = true; pbChanged(); });
}
function pbChanged() {
    clearTimeout(pbRenderT);
    pbRenderT = setTimeout(() => {
        if (typeof tn !== "undefined" && !tn.open && tn.list === "public") renderTnList();
        renderHomeSeason();
        if (typeof renderHomeSoon === "function") renderHomeSoon();
        if (typeof acRefreshSoon === "function") acRefreshSoon();
        const ss = document.getElementById("season");
        if (ss && ss.classList.contains("active")) renderSeasonTab();
    }, 60);
}

/* ===== الموسم: ترتيب الحسابات من البطولات العامة ===== */
function pbSeason() {
    if (pbSeasonCache) return pbSeasonCache;
    const R = {};
    const row = (uid, name) => R[uid] || (R[uid] = { uid: uid, n: name || "متسابق", p: 0, w: 0, d: 0, l: 0, gp: 0, t: 0, tn: 0 });
    pbAll.forEach(t => {
        if (t.phase === "reg") return;
        const uids = t.uids || {};
        const res = (a, b, r) => {
            const ua = uids[a], ub = uids[b];
            if (ua) { const x = row(ua, a); x.gp++; if (r > 0) x.w++; else if (r < 0) x.l++; else x.d++; }
            if (ub) { const x = row(ub, b); x.gp++; if (r < 0) x.w++; else if (r > 0) x.l++; else x.d++; }
        };
        Object.keys(uids).forEach(n => { row(uids[n], n).tn++; });
        (t.matches || []).forEach(m => {
            if (m.s1 === "" || m.s2 === "" || m.s1 == null || m.s2 == null) return;
            const a = Number(m.s1), b = Number(m.s2);
            if (isNaN(a) || isNaN(b)) return;
            res(m.p1, m.p2, a - b);
        });
        (t.ko || []).forEach(k => {
            if (k.bye || !k.a || !k.b) return;
            const w = koWinner(k);
            if (w) res(k.a, k.b, w === k.a ? 1 : -1);
        });
        if (t.phase === "ended" && t.champ && t.champ.uid) row(t.champ.uid, t.champ.n).t++;
    });
    const list = Object.keys(R).map(k => R[k]);
    list.forEach(x => { x.n = pbUserName(x.uid, x.n); x.p = x.w * PB_SEASON.w + x.d * PB_SEASON.d + x.t * PB_SEASON.t; });
    list.sort((a, b) => b.p - a.p || b.t - a.t || b.w - a.w || a.gp - b.gp || a.n.localeCompare(b.n, "ar"));
    list.forEach((x, i) => { x.rank = i + 1; });
    pbSeasonCache = list;
    return list;
}
function pbMySeason(uid) {
    const s = pbSeason();
    return s.find(x => x.uid === uid) || { uid: uid, rank: 0, p: 0, w: 0, d: 0, l: 0, gp: 0, t: 0, tn: 0 };
}
/* ترتيب البطولة الرسمية (لو تنظمت) */
function pbOfficialRows() {
    if (typeof players === "undefined" || players.length < 2) return [];
    try { tableStats(); } catch (e) {}
    return players.map((p, i) => ({ rank: i + 1, n: p.name, uid: (playerLinks || {})[p.name] || "", p: p.pts, w: p.w, d: p.d, l: p.l, gp: p.w + p.d + p.l }));
}

/* ===== الموسم الشهري (16 ديسمبر 2026، طلب محمد: "ترتيب شهري يتجدد، قسمين المتسابقين والمنظمين") =====
   المتسابق: كل مشاركة (بطولة بدأت هالشهر وهو فيها) ونتايج مواجهاته اللي انلعبت هالشهر ولقبه.
   المنظم: المواجهات اللي انلعبت في بطولاته هالشهر، والبطولات اللي بدأت له هالشهر.
   وقت كل نتيجة في m.t (pbSave)، واللي بدون وقت ياخذ وقت نهاية البطولة أو بدايتها. الشهر بتوقيت الرياض. */
function pbMonthKey(ms) { return ms ? new Date(ms + 3 * 3600000).toISOString().slice(0, 7) : ""; }
function pbMonthNow() { return pbMonthKey(Date.now()); }
function pbMonthName(k) {
    const d = new Date(k + "-15T12:00:00Z");
    try { return d.toLocaleDateString("ar-SA-u-ca-gregory-nu-latn", { month: "long", year: "numeric" }); } catch (e) { return k; }
}
function pbDaysLeft() {
    const now = Date.now() + 3 * 3600000, d = new Date(now);
    const end = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
    return Math.max(1, Math.ceil((end - now) / 86400000));
}
let pbMonthCache = {};
/* الموسم الشهري (تعديل 16 ديسمبر 2026، محمد: "ماتكون نقاط بل نسبة"):
   المتسابق: نسبة الفوز = (الفوز + نص التعادل) ÷ مواجهاته هالشهر، ويدخل الترتيب من PB_MIN_GP مواجهات، والتساوي يفصله الأكثر مواجهات.
   المنظم: عدد المواجهات اللي انلعبت هالشهر في بطولاته، والتساوي تفصله نسبة اكتمال بطولاته (اللي انلعب ÷ كل مواجهاتها). */
const PB_MIN_GP = 3;
function pbPct(x) { return x.gp ? Math.round((x.w + x.d / 2) * 100 / x.gp) : 0; }
function pbMonth(key) {
    if (pbMonthCache[key]) return pbMonthCache[key];
    const P = {}, O = {};
    const pr = (uid, n) => P[uid] || (P[uid] = { uid: uid, n: n || "متسابق", tn: 0, w: 0, d: 0, l: 0, gp: 0, t: 0, p: 0 });
    const or = (uid, n) => O[uid] || (O[uid] = { uid: uid, n: n || "منظم", tn: 0, m: 0, done: 0, tot: 0, cp: 0, p: 0 });
    pbAll.forEach(t => {
        if (t.phase === "reg" || !t.ownerUid) return;
        const start = t.started || t.created || t.at, fb = t.ended || start || t.at;
        const uids = t.uids || {};
        let active = pbMonthKey(start) === key;
        if (active) {
            Object.keys(uids).forEach(n => { pr(uids[n], n).tn++; });
            or(t.ownerUid, t.ownerName).tn++;
        }
        const res = (a, b, r, at) => {
            if (pbMonthKey(at || fb) !== key) return;
            active = true;
            or(t.ownerUid, t.ownerName).m++;
            const ua = uids[a], ub = uids[b];
            if (ua) { const x = pr(ua, a); x.gp++; if (r > 0) x.w++; else if (r < 0) x.l++; else x.d++; }
            if (ub) { const x = pr(ub, b); x.gp++; if (r < 0) x.w++; else if (r > 0) x.l++; else x.d++; }
        };
        (t.matches || []).forEach(m => {
            if (m.s1 === "" || m.s2 === "" || m.s1 == null || m.s2 == null) return;
            const a = Number(m.s1), b = Number(m.s2);
            if (!isNaN(a) && !isNaN(b)) res(m.p1, m.p2, a - b, m.t);
        });
        /* الإقصاء: النتيجة نفسها (التعادل اللي حسمه المنظم ينحسب تعادل) */
        (t.ko || []).forEach(k => {
            if (k.bye || !k.a || !k.b || k.sa === "" || k.sa == null || k.sb === "" || k.sb == null) return;
            const a = Number(k.sa), b = Number(k.sb);
            if (!isNaN(a) && !isNaN(b)) res(k.a, k.b, a - b, k.t);
        });
        if (t.phase === "ended" && t.champ && t.champ.uid && pbMonthKey(t.ended || t.at) === key) pr(t.champ.uid, t.champ.n).t++;
        if (active) { const o = or(t.ownerUid, t.ownerName); o.done += pbPlayed(t); o.tot += pbTotal(t); }
    });
    const players = Object.keys(P).map(k => P[k]).filter(x => x.gp > 0);
    players.forEach(x => { x.n = pbUserName(x.uid, x.n); x.p = pbPct(x); x.ok = x.gp >= PB_MIN_GP; });
    players.sort((a, b) => (b.ok - a.ok) || b.p - a.p || b.gp - a.gp || b.w - a.w || a.n.localeCompare(b.n, "ar"));
    let rk = 0;
    players.forEach(x => { x.rank = x.ok ? ++rk : 0; });
    const orgs = Object.keys(O).map(k => O[k]).filter(x => x.m > 0);
    orgs.forEach(x => { x.n = pbUserName(x.uid, x.n); x.p = x.m; x.cp = x.tot ? Math.round(x.done * 100 / x.tot) : 0; });
    orgs.sort((a, b) => b.m - a.m || b.cp - a.cp || b.tn - a.tn || a.n.localeCompare(b.n, "ar"));
    orgs.forEach((x, i) => { x.rank = i + 1; });
    const out = { players, orgs, ranked: players.filter(x => x.ok) };
    pbMonthCache[key] = out;
    return out;
}
/* الأشهر اللي فيها نتايج (الأحدث أول)، والشهر الحالي دايماً */
function pbMonths() {
    const s = {};
    s[pbMonthNow()] = 1;
    pbAll.forEach(t => {
        if (t.phase === "reg") return;
        const fb = t.ended || t.started || t.at;
        [t.started, t.ended].forEach(v => { if (v) s[pbMonthKey(v)] = 1; });
        (t.matches || []).concat(t.ko || []).forEach(m => { if (m.t || fb) s[pbMonthKey(m.t || fb)] = 1; });
    });
    return Object.keys(s).filter(Boolean).sort().reverse();
}
function pbMyMonth(uid, key) {
    const m = pbMonth(key || pbMonthNow());
    return {
        p: m.players.find(x => x.uid === uid) || { rank: 0, p: 0, tn: 0, w: 0, d: 0, l: 0, gp: 0, t: 0, ok: false },
        o: m.orgs.find(x => x.uid === uid) || { rank: 0, p: 0, tn: 0, m: 0, cp: 0, done: 0, tot: 0 }
    };
}

/* زر الموسم في الرئيسية: أول 3 متسابقين هالشهر (بنسبة الفوز) */
function renderHomeSeason() {
    const box = document.getElementById("homeSeason");
    if (!box) return;
    const key = pbMonthNow(), m = pbMonth(key), top = m.ranked.slice(0, 3);
    const me = currentUser ? m.players.find(x => x.uid === currentUser.uid) : null;
    const medal = ["🥇", "🥈", "🥉"];
    box.innerHTML = `
<button type="button" class="hs-card" onclick="seasonOpen()">
<span class="hs-h"><span class="hs-ic">${ic("trophy")}</span><span class="hs-t"><b>موسم ${escapeHTML(pbMonthName(key))}</b><small>ينتهي بعد ${pbDaysLeft()} يوم</small></span><span class="hs-go">الترتيب${ic("chevron-left")}</span></span>
${top.length ? `<span class="hs-top">${top.map((x, i) => `<span class="hs-row${me && me.uid === x.uid ? " me" : ""}"><em>${medal[i]}</em><img loading="lazy" decoding="async" src="${safeSrc(pbAvatar(x.uid, x.n))}" alt=""><b>${escapeHTML(x.n)}</b><i><bdi dir="ltr">${x.p}%</bdi> · <bdi dir="ltr">${x.gp}</bdi> مواجهة</i></span>`).join("")}</span>
${me && me.rank > 3 ? `<span class="hs-me">مركزك <b>#${me.rank}</b> · <bdi dir="ltr">${me.p}%</bdi></span>` : me && !me.ok ? `<span class="hs-me">العب <b>${PB_MIN_GP - me.gp}</b> ${PB_MIN_GP - me.gp === 1 ? "مواجهة" : "مواجهات"} وتدخل الترتيب</span>` : ""}`
        : `<span class="hs-empty">${pbLoaded ? `الصدارة فاضية هالشهر: العب ${PB_MIN_GP} مواجهات وخذ مكانك` : "جاري التحميل"}</span>`}
</button>`;
}

/* ===== تبويب الموسم ===== */
let seasonMonth = "";
function seasonOpen(tab) {
    if (tab) seasonTab = tab;
    showTab(null, "season");
}
function seasonSetTab(t) { seasonTab = t; renderSeasonTab(); }
function seasonShift(d) {
    const ms = pbMonths(), i = ms.indexOf(seasonMonth || pbMonthNow());
    const j = Math.max(0, Math.min(ms.length - 1, i - d));
    seasonMonth = ms[j]; renderSeasonTab();
}
function renderSeasonTab() {
    const box = document.getElementById("seasonView");
    if (!box) return;
    pbListen();
    const now = pbMonthNow(), ms = pbMonths();
    if (!seasonMonth || ms.indexOf(seasonMonth) === -1) seasonMonth = now;
    const key = seasonMonth, cur = key === now, idx = ms.indexOf(key);
    const m = pbMonth(key), off = pbOfficialRows();
    if (seasonTab === "off" && !off.length) seasonTab = "pub";
    if (seasonTab === "pub") seasonTab = "players";
    const me = currentUser ? currentUser.uid : "";
    const rows = seasonTab === "off" ? off : seasonTab === "orgs" ? m.orgs : m.players;
    const champ = !cur && m.ranked[0];
    const hero = `
<div class="ss-hero">
<button type="button" class="ss-nav" onclick="seasonShift(-1)" ${idx >= ms.length - 1 || seasonTab === "off" ? "disabled" : ""} aria-label="الشهر اللي قبل">${ic("chevron-right")}</button>
<div class="ss-hero-b"><span class="ss-hero-ic">${ic("trophy")}</span><b>${seasonTab === "off" ? escapeHTML(ELITE_TITLE) : "موسم " + escapeHTML(pbMonthName(key))}</b>
<small>${seasonTab === "off" ? "البطولة الرسمية" : cur ? `ينتهي بعد ${pbDaysLeft()} يوم ويبدأ موسم جديد` : champ ? `انتهى · البطل ${escapeHTML(champ.n)}` : "انتهى"}</small></div>
<button type="button" class="ss-nav" onclick="seasonShift(1)" ${idx <= 0 || seasonTab === "off" ? "disabled" : ""} aria-label="الشهر اللي بعد">${ic("chevron-left")}</button>
</div>`;
    const seg = `<div class="tn-seg ss-seg${off.length ? " tn-seg3" : ""}" role="tablist">
<button type="button" class="${seasonTab === "players" ? "active" : ""}" onclick="seasonSetTab('players')">${ic("user")} المتسابقين</button>
<button type="button" class="${seasonTab === "orgs" ? "active" : ""}" onclick="seasonSetTab('orgs')">${ic("crown")} المنظمين</button>
${off.length ? `<button type="button" class="${seasonTab === "off" ? "active" : ""}" onclick="seasonSetTab('off')">${ic("trophy")} الرسمية</button>` : ""}
</div>`;
    const B = v => `<bdi dir="ltr">${v}</bdi>`;
    const sub = x => seasonTab === "orgs" ? `${B(x.tn || 0)} بطولة · اكتمال ${B(x.cp + "%")}`
        : `${B(x.gp)} مواجهة · ${B(x.w)} فوز · ${B(x.d)} تعادل · ${B(x.l)} خسارة`;
    /* القيمة الكبيرة: نسبة الفوز للمتسابقين، وعدد المواجهات للمنظمين، والنقاط للرسمية */
    const val = x => seasonTab === "orgs" ? [x.m, "مواجهة"] : seasonTab === "off" ? [x.p, "نقطة"] : [x.p + "%", x.ok ? "فوز" : "أقل من " + PB_MIN_GP];
    const foot = seasonTab === "orgs" ? "الترتيب بعدد المواجهات اللي انلعبت في بطولاتك هالشهر، والتساوي تفصله نسبة اكتمالها"
        : seasonTab === "off" ? "ترتيب البطولة الرسمية" : `نسبة الفوز = الفوز + نص التعادل من مواجهاتك هالشهر، وتدخل الترتيب بعد ${PB_MIN_GP} مواجهات`;
    const mine = seasonTab === "off" ? null : rows.find(x => x.uid && x.uid === me);
    const ranked = seasonTab === "players" ? m.ranked : rows;
    const podium = ranked.slice(0, 3), order = [1, 0, 2].filter(i => podium[i]);
    const empty = `<div class="pf-card pf-empty">${ic(seasonTab === "orgs" ? "crown" : "trophy")}<b>${seasonTab === "orgs" ? "ما فيه منظمين هالشهر للحين" : "الصدارة فاضية"}</b>
<span>${seasonTab === "orgs" ? "نظّم بطولة عامة وخلها تنلعب، وتطلع هنا" : "شارك في بطولة عامة واكسب مواجهاتك"}</span>
${cur ? `<button type="button" onclick="acGoTournaments(${seasonTab === "orgs"})">${seasonTab === "orgs" ? "نظّم بطولة" : "تصفّح البطولات"}</button>` : ""}</div>`;
    box.innerHTML = hero + seg + (!rows.length ? empty : `
${mine && mine.rank > 3 ? `<div class="ss-mine">${ic("user")}<span>مركزك <b>#${mine.rank}</b> · ${B(val(mine)[0])} ${val(mine)[1]}</span></div>`
    : mine && seasonTab === "players" && !mine.ok ? `<div class="ss-mine">${ic("user")}<span>العب <b>${PB_MIN_GP - mine.gp}</b> ${PB_MIN_GP - mine.gp === 1 ? "مواجهة" : "مواجهات"} زيادة وتدخل الترتيب</span></div>` : ""}
<div class="ss-podium">${order.map(i => { const x = podium[i]; return `<div class="ss-pod p${i + 1}${x.uid && x.uid === me ? " me" : ""}">
<img loading="lazy" decoding="async" src="${safeSrc(pbAvatar(x.uid, x.n))}" alt=""><b>${escapeHTML(x.n)}</b><span>${B(val(x)[0])} ${val(x)[1]}</span><i>${i + 1}</i></div>`; }).join("")}</div>
<div class="ss-list">${rows.map(x => `<div class="ss-row${x.uid && x.uid === me ? " me" : ""}${seasonTab === "players" && !x.ok ? " un" : ""}">
<span class="ss-rk">${x.rank || "—"}</span><img loading="lazy" decoding="async" src="${safeSrc(pbAvatar(x.uid, x.n))}" alt="">
<span class="ss-b"><b>${escapeHTML(x.n)}</b><small>${seasonTab === "off" ? `${B(x.w)} فوز · ${B(x.d)} تعادل · ${B(x.l)} خسارة` : sub(x)}</small></span>
<span class="ss-p"><b>${B(val(x)[0])}</b><small>${val(x)[1]}</small></span></div>`).join("")}</div>`) + `
<p class="sp-foot ss-foot">${foot}</p>`;
}

/* ===== قائمة البطولات العامة (تبويب البطولات) ===== */
function pbListHTML() {
    pbListen();
    const me = currentUser ? currentUser.uid : "";
    const reg = pbAll.filter(t => t.phase === "reg").sort((a, b) => b.created - a.created);
    const live = pbAll.filter(t => t.phase === "live");
    const ended = pbAll.filter(t => t.phase === "ended").slice(0, 12);
    const mine = me ? pbAll.filter(t => t.ownerUid === me && t.phase !== "ended") : [];
    const sec = (title, list, n) => list.length ? `<h4 class="tn-h pb-h">${title}<span>${n != null ? n : list.length}</span></h4><div class="pb-list">${list.map(pbRowHTML).join("")}</div>` : "";
    const head = me ? `
<button type="button" class="pb-create" onclick="pbOpenCreate()">
<span class="pb-create-ic">${ic("plus")}</span><span><b>نظّم بطولة عامة</b><small>قوالب جاهزة أو خصّصها كاملة</small></span>${ic("chevron-left")}
</button>${mine.length ? `<h4 class="tn-h pb-h">بطولاتي<span>${mine.length}</span></h4><div class="pb-list">${mine.map(pbRowHTML).join("")}</div>` : ""}` : `
<div class="tn-login">${ic("lock")} سجّل دخولك عشان تشارك أو تنظم بطولة.
<button type="button" onclick="showTab(null,'accountTab')">تسجيل الدخول</button></div>`;
    const skip = t => !(me && t.ownerUid === me && t.phase !== "ended");
    const body = sec("تنتظر متسابقين", reg.filter(skip)) + sec("مكتملة وجارية", live.filter(skip)) + sec("انتهت", ended);
    return head + (body || (pbLoaded ? `<div class="pf-card pf-empty pb-empty">${ic("globe")}<b>ما فيه بطولات عامة للحين</b><span>كن أول من ينظم بطولة</span></div>` : `<div class="empty-state">جاري التحميل...</div>`));
}
function pbRowHTML(t) {
    const me = currentUser ? currentUser.uid : "";
    const reg = t.phase === "reg";
    const n = reg ? t.entries.length : t.playersList.length;
    const pct = Math.round(Math.min(1, n / (t.max || 1)) * 100);
    const champ = t.phase === "ended" && t.champ ? t.champ.n : "";
    const sub = reg ? `${PB_FMT[t.fmt]} · ${escapeHTML(t.ownerName || "-")}${t.startAt ? " · " + escapeHTML(pbDateText(t.startAt)) : ""}`
        : t.phase === "live" ? `${PB_FMT[t.fmt]} · <bdi dir="ltr">${pbPlayed(t)}/${pbTotal(t)}</bdi> مواجهة` : (champ ? `البطل ${escapeHTML(champ)}` : "انتهت");
    const tag = me && t.ownerUid === me ? `<em class="own">المنظم</em>` : pbIn(t, me) ? `<em>${reg ? "مسجّل" : "تشارك"}</em>` : reg && n >= t.max ? `<em class="full">اكتمل</em>` : "";
    return `<button type="button" class="pb-row ${t.phase}" style="--c:${pbColor(t)}" onclick="pbOpen(${jsArg(t.id)})">
<span class="pb-emo">${escapeHTML(t.emoji)}</span>
<span class="pb-b"><b>${escapeHTML(t.name)}</b><small>${sub}</small>${reg ? `<span class="pb-prog"><i style="width:${pct}%"></i></span>` : ""}</span>
<span class="pb-side"><b><bdi dir="ltr">${n}/${t.max}</bdi></b>${tag}</span>
</button>`;
}
function pbDateText(s) {
    if (!s) return "";
    const d = new Date(s + "T12:00:00");
    if (isNaN(d)) return s;
    try { return d.toLocaleDateString("ar-SA-u-ca-gregory-nu-latn", { weekday: "short", day: "numeric", month: "long" }); } catch (e) { return s; }
}

/* ===== صفحة البطولة العامة ===== */
function pbClose() {
    if (pbDocUnsub) { pbDocUnsub(); pbDocUnsub = null; }
    pbDoc = null;
}
function pbOpen(id, fromLink) {
    if (!firebaseReady || !firebaseDB) return;
    id = String(id || "").toUpperCase();
    if (typeof privUnsub !== "undefined" && privUnsub) { privUnsub(); privUnsub = null; }
    privDoc = null;
    pbClose();
    tn.mode = "public"; tn.list = "public"; tn.pub = id; tn.priv = null; tn.open = true; tn.pane = "stand";
    if (typeof navPush === "function") navPush();
    let first = true;
    pbDocUnsub = pbCol().doc(id).onSnapshot(doc => {
        if (!doc.exists) {
            if (first) roomToast("ما لقيت البطولة", "lock");
            pbClose(); tnBack();
            return;
        }
        pbDoc = pbHydrate(id, doc.data());
        if (first) { first = false; tn.pane = pbDoc.fmt === "cup" ? "matches" : "stand"; }
        renderTournamentsPage();
        if (activeModalId === "pbSetModal") pbSetPaint();
    }, () => { roomToast("ما قدرت أفتح البطولة", "lock"); pbClose(); tnBack(); });
    if (!fromLink) renderTournamentsPage();
    window.scrollTo(0, 0);
}
function pbHydrate(id, x) {
    const t = pbNorm(id, x);
    const h = tnHydrate(t.playersList, t.matches);
    const names = h.players.map(p => p.name);
    t.players = h.players; t.hm = h.matches;
    t.rawMatches = (x.matches || []).map(m => Object.assign({}, m));
    t.rawKo = (x.ko || []).map(k => Object.assign({}, k));
    t.groups = t.groups && groupsValid(t.groups, names) ? t.groups : null;
    t.ko = t.ko && koValid(t.ko, names) ? t.ko : null;
    return t;
}
function pbIsOwner() { return !!(pbDoc && currentUser && currentUser.uid === pbDoc.ownerUid); }
function pbCtx() {
    if (!pbDoc || pbDoc.phase === "reg") return null;
    return {
        kind: "public", players: pbDoc.players, matches: pbDoc.hm, links: pbDoc.uids, groups: pbDoc.groups, pts: pbDoc.pts,
        ko: pbDoc.ko, saveKo: ko => { pbDoc.ko = ko; pbSave(); },
        /* النتائج تنكتب من البث بس (bcApplyPub)، والمنظم يبدأ الأدوار الإقصائية ويحسم التعادل في الكأس */
        canEdit: false, canKo: pbIsOwner() && pbDoc.phase === "live", save: pbSave,
        live: false, profile: false, title: pbDoc.name, empty: "ما فيه متسابقين"
    };
}
/* وقت كل نتيجة (t) عشان الترتيب الشهري: النتيجة الجديدة أو اللي تغيّرت تاخذ الوقت الحين، والباقية تحتفظ بوقتها */
function pbStamp() {
    const now = Date.now(), rawM = pbDoc.rawMatches || [], rawK = pbDoc.rawKo || [];
    const same = (a, b, ks) => a && ks.every(k => String(a[k] == null ? "" : a[k]) === String(b[k] == null ? "" : b[k]));
    const ms = tnSerialize(pbDoc.hm).map((m, i) => {
        if (m.s1 === "" || m.s2 === "" || m.s1 == null || m.s2 == null) return m;
        const o = rawM[i];
        m.t = same(o, m, ["p1", "p2", "s1", "s2"]) && o.t ? o.t : now;
        return m;
    });
    const ko = pbDoc.ko ? pbDoc.ko.map(k => {
        const x = Object.assign({}, k); delete x.t;
        if (k.bye || !koWinner(k)) return x;
        const o = rawK.find(r => r.r === k.r && r.i === k.i);
        x.t = same(o, k, ["a", "b", "sa", "sb", "pa", "pb"]) && o.t ? o.t : now;
        return x;
    }) : null;
    return { ms, ko };
}
function pbSave() {
    if (!pbIsOwner()) return;
    const st = pbStamp();
    pbDoc.rawMatches = st.ms; pbDoc.rawKo = st.ko || [];
    pbCol().doc(pbDoc.id).set({
        matches: st.ms,
        ko: st.ko || firebase.firestore.FieldValue.delete(),
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true }).catch(err => alert("ما انحفظت النتيجة: " + authErrAr(err)));
}
function pbWrite(fields, okMsg) {
    if (!pbIsOwner()) return Promise.resolve(false);
    return pbCol().doc(pbDoc.id).set(Object.assign({}, fields, { updatedAt: firebase.firestore.FieldValue.serverTimestamp() }), { merge: true })
        .then(() => { if (okMsg) roomToast(okMsg, "check-circle"); return true; })
        .catch(err => { alert("ما انحفظ: " + authErrAr(err)); return false; });
}

/* رأس الصفحة */
function pbHeadHTML() {
    const t = pbDoc, mine = pbIsOwner();
    const phase = t.phase === "reg" ? "تنتظر متسابقين" : t.phase === "live" ? "جارية" : "انتهت";
    const small = `${escapeHTML(t.ownerName || "-")}${mine ? " (أنت)" : ""} · ${phase}`;
    const items = [
        mine ? { icon: "settings", label: "إعدادات البطولة", action: "pbOpenSettings()" } : null,
        t.phase !== "reg" ? { icon: "message", label: "مشاركة الترتيب عبر واتساب", action: "shareStandingsToWhatsApp()" } : null,
        mine && t.phase === "live" && t.fmt !== "cup" ? (t.ko ? { icon: "trash", label: "حذف الأدوار الإقصائية", action: "koDelete()" } : { icon: "crown", label: "ابدأ الأدوار الإقصائية", action: "koStart()" }) : null,
        pbIn(t, currentUser && currentUser.uid) && t.phase === "reg" && !mine ? { icon: "x", label: "انسحب من البطولة", action: "pbLeave()", danger: true } : null,
        mine ? { icon: "trash", label: "حذف البطولة", action: "pbDelete()", danger: true } : null
    ];
    return tnHeadHTML(t.emoji + " " + t.name, small,
        (mine ? `<button type="button" class="tn-ic-btn" onclick="pbOpenSettings()" title="إعدادات البطولة" aria-label="إعدادات البطولة">${ic("settings")}</button>` : "")
        + `<button type="button" class="tn-ic-btn" onclick="pbShare()" title="مشاركة" aria-label="مشاركة">${ic("share")}</button>` + moreMenuHTML("tnMenu", items)) + pbBannerHTML();
}
function pbBannerHTML() {
    const t = pbDoc, bits = [];
    if (t.phase === "ended") bits.push(`<div class="tn-champ">${ic("crown")}<span>انتهت البطولة${t.champ ? ` · البطل <b>${escapeHTML(t.champ.n)}</b>` : ""}</span>${pbIsOwner() ? `<button type="button" onclick="pbSetPhase('live')">افتحها</button>` : ""}</div>`);
    if (t.desc) bits.push(`<p class="tn-desc">${escapeHTML(t.desc)}</p>`);
    const chips = [`${ic(PB_FMT_IC[t.fmt])} ${PB_FMT[t.fmt]}${t.fmt === "groups" ? ` (${t.gcount})` : ""}`, `${ic("users")} <bdi dir="ltr">${t.max}</bdi> متسابق`];
    if (t.fmt !== "cup") chips.push(`${ic("ball")} ${t.double ? "ذهاب وإياب" : "مواجهة وحدة"}`);
    if (t.fmt !== "cup" && tnPtsKey(t.pts) !== "3-1-0") chips.push(`${ic("chart")} <bdi dir="ltr">${t.pts.w}·${t.pts.d}·${t.pts.l}</bdi>`);
    if (t.startAt) chips.push(`${ic("calendar")} ${escapeHTML(pbDateText(t.startAt))}`);
    if (t.prize) chips.push(`${ic("gift")} ${escapeHTML(t.prize)}`);
    bits.push(`<div class="tn-chips">${chips.map(c => `<span>${c}</span>`).join("")}</div>`);
    if (t.rules) bits.push(`<details class="pb-rules"><summary>${ic("list")} القوانين</summary><p>${escapeHTML(t.rules)}</p></details>`);
    return `<div class="tn-banner">${bits.join("")}</div>` + pbBcHTML();
}

/* ===== البث (16 ديسمبر 2026): كل مواجهات البطولة العامة تنلعب في بث صوتي يقدّمه منظمها، والنتيجة تنكتب من البث ===== */
function pbBcLive(t) { const d = typeof liveMatchesCache !== "undefined" ? liveMatchesCache[bcPubId(t.id)] : null; return d && isLiveActive(d) ? d : null; }
/* المواجهات الجاهزة للبث: أول جولة فيها مواجهات ما انلعبت، وبعد الدوري أو المجموعات الأدوار الإقصائية (الطرفين معروفين) */
function pbBcPlan(t) {
    const raw = t.rawMatches || [], items = [];
    const open = raw.filter(m => m && m.p1 && m.p2 && (m.s1 === "" || m.s2 === "" || m.s1 == null || m.s2 == null));
    let round = "";
    if (open.length) {
        const r = Math.min.apply(null, open.map(m => Number(m.round) || 0));
        open.filter(m => (Number(m.round) || 0) === r).forEach(m => items.push({ p1: m.p1, p2: m.p2, round: m.round }));
        round = String(r);
    } else if (Array.isArray(t.rawKo) && t.rawKo.length) {
        const ready = t.rawKo.filter(k => !k.bye && k.a && k.b && (k.sa === "" || k.sa == null));
        if (ready.length) {
            const r = Math.min.apply(null, ready.map(k => k.r));
            const inR = t.rawKo.filter(k => k.r === r);
            round = koRoundName(inR.length);
            ready.filter(k => k.r === r).forEach(k => items.push({ p1: k.a, p2: k.b, round: round, k: { r: k.r, i: k.i } }));
        }
    }
    return { id: t.id, name: t.name, ownerUid: t.ownerUid, phase: t.phase, uids: t.uids || {}, round: round, items: items };
}
/* تعادل في مواجهة إقصاء انلعبت في البث: المنظم يختار المتأهل (الإقصاء ما فيه تعادل) */
function pbKoDraws(t) { return (t.rawKo || []).filter(k => !k.bye && k.a && k.b && k.sa !== "" && k.sa != null && String(k.sa) === String(k.sb) && !koWinner(k)); }
function pbBcHTML() {
    const t = pbDoc;
    if (!t || t.phase !== "live") return "";
    const live = pbBcLive(t), mine = pbIsOwner(), out = [];
    if (live) {
        const o = bcCur(live);
        out.push(`<button type="button" class="pb-bc on" onclick="openLiveScreen(${jsArg(bcPubId(t.id))})"><span class="dot"></span><span><b>${live.status === "scheduled" ? "البث يبدأ الساعة " + escapeHTML(bcTimeLabel(live.startAt || 0)) : "البث مباشر"}</b><small>${o && bcInMatch(live) ? escapeHTML(o.p1 + " ضد " + o.p2) : escapeHTML(bcRoundTitle(live))}</small></span><em>${ic("volume-2")} ${mine ? "ادخل" : "استمع"}</em></button>`);
    } else if (mine) {
        const plan = pbBcPlan(t), n = Math.min(plan.items.length, BC_PUB_MAX);
        if (n) out.push(`<button type="button" class="pb-bc go" onclick="pbStartBc()"><span class="pb-bc-ic">${ic("megaphone")}</span><span><b>ابدأ بث ${escapeHTML(/^\d+$/.test(plan.round) ? "الجولة " + plan.round : plan.round)}</b><small>${n} ${n === 1 ? "مواجهة" : "مواجهات"} في بث صوتي، والنتايج تنكتب لحالها</small></span></button>`);
    }
    if (mine) pbKoDraws(t).forEach(k => out.push(`<div class="pb-draw"><span>${ic("alert")} تعادل <b>${escapeHTML(k.a)}</b> و<b>${escapeHTML(k.b)}</b> <bdi dir="ltr">${escapeHTML(String(k.sa))}-${escapeHTML(String(k.sb))}</bdi>: مين يتأهل؟</span>
<div><button type="button" onclick="pbKoPick(${k.r},${k.i},1)">${escapeHTML(k.a)}</button><button type="button" onclick="pbKoPick(${k.r},${k.i},2)">${escapeHTML(k.b)}</button></div></div>`));
    return out.length ? `<div class="pb-bcs">${out.join("")}</div>` : "";
}
/* حالة البث تغيّرت (بدأ أو خلص): صفحة البطولة المفتوحة ترسم زر البث من جديد */
function pbBcRefresh() { if (typeof tn !== "undefined" && tn.open && tn.mode === "public" && pbDoc && typeof renderTournamentsPage === "function") renderTournamentsPage(); }
function pbStartBc() {
    if (!pbIsOwner() || !pbDoc || pbDoc.phase !== "live") return;
    bcStartPub(pbBcPlan(pbDoc));
}
async function pbKoPick(r, i, side) {
    if (!pbIsOwner() || !pbDoc || !Array.isArray(pbDoc.rawKo)) return;
    const ko = pbDoc.rawKo.map(x => Object.assign({}, x)), k = ko.find(x => x.r === r && x.i === i);
    if (!k) return;
    const name = side === 1 ? k.a : k.b;
    if (!await uiConfirm(`${name} يتأهل للدور الجاي؟`, { title: "حسم التعادل", ok: "يتأهل", danger: false })) return;
    k.pa = side === 1 ? "1" : "0"; k.pb = side === 1 ? "0" : "1"; k.t = Date.now();
    koRecalc(ko);
    await pbWrite({ ko: ko }, name + " تأهل");
}

/* مرحلة التسجيل: العدد، وزر الانضمام، والمسجلين */
function pbRegHTML() {
    const t = pbDoc, me = currentUser ? currentUser.uid : "", mine = pbIsOwner();
    const n = t.entries.length, full = n >= t.max, joined = pbIn(t, me), min = pbMin(t);
    const pct = Math.round(Math.min(1, n / t.max) * 100);
    let cta;
    if (!me) cta = `<button type="button" class="pb-cta" onclick="showTab(null,'accountTab')">${ic("lock")} سجّل دخولك للمشاركة</button>`;
    else if (joined) cta = `<div class="pb-in">${ic("check-circle")}<span><b>أنت مسجّل</b><small>${mine ? "تقدر تبدأها من تحت" : "تبدأ لما يبدأها المنظم"}</small></span><button type="button" onclick="pbLeave()">انسحب</button></div>`;
    else if (full) cta = `<div class="pb-in full">${ic("users")}<span><b>اكتمل العدد</b><small>بانتظار المنظم يبدأها</small></span></div>`;
    else cta = `<button type="button" class="pb-cta primary" onclick="pbJoin()">${ic("user-plus")} انضم للبطولة</button>`;
    const owner = mine ? `
<div class="pb-owner">
<button type="button" class="pb-start" onclick="pbStart()" ${n < min ? "disabled" : ""}>${ic("play")} ابدأ البطولة والقرعة</button>
<div class="pb-owner-row"><button type="button" onclick="pbShare()">${ic("share")} ادعُ متسابقين</button></div>
${n < min ? `<small>تحتاج ${min} على الأقل</small>` : ""}
</div>` : "";
    return `
<div class="pb-reg" style="--c:${pbColor(t)}">
<div class="pb-count"><b dir="ltr">${n}<span>/${t.max}</span></b><small>${full ? "اكتمل العدد" : `باقي ${t.max - n}`}</small></div>
<div class="pb-bar"><i style="width:${pct}%"></i></div>
${cta}
${owner}
</div>
<h4 class="tn-h pb-h">المسجّلين<span>${n}</span></h4>
${n ? `<div class="pb-ent">${t.entries.map((e, i) => `<div class="pb-e${e.k === me ? " me" : ""}">
<span class="pb-e-n">${i + 1}</span><img loading="lazy" decoding="async" src="${safeSrc(pbAvatar(e.guest ? "" : e.k, e.n))}" alt="">
<b>${escapeHTML(e.guest ? e.n : pbUserName(e.k, e.n))}</b>${e.guest ? `<em>ضيف</em>` : ""}${e.k === t.ownerUid ? `<em class="own">المنظم</em>` : ""}
${mine && e.k !== me ? `<button type="button" onclick="pbKick(${jsArg(e.k)})" aria-label="شيل">${ic("x")}</button>` : ""}
</div>`).join("")}</div>` : `<div class="empty-state">ما أحد سجّل للحين</div>`}`;
}

/* الانضمام والانسحاب: كل حساب يكتب مكانه بس (القواعد pubSelfEntry) */
async function pbJoin() {
    if (!currentUser) { roomToast("سجّل دخولك أول", "lock"); return; }
    if (!pbDoc || pbDoc.phase !== "reg") return;
    if (pbDoc.entries.length >= pbDoc.max) return alert("اكتمل العدد");
    if (!await uiConfirm(`تنضم لبطولة "${pbDoc.name}"؟${pbDoc.startAt ? `\nالموعد: ${pbDateText(pbDoc.startAt)}` : ""}`, { title: "الانضمام", ok: "انضم", danger: false })) return;
    try {
        await pbCol().doc(pbDoc.id).update({ ["entries." + currentUser.uid]: { n: pbMyName(), at: firebase.firestore.FieldValue.serverTimestamp() } });
        roomToast("انضميت للبطولة", "check-circle");
    } catch (e) { alert("ما قدرت أسجّلك: " + (e && e.code === "permission-denied" ? "يمكن العدد اكتمل أو البطولة بدأت" : authErrAr(e))); }
}
async function pbLeave() {
    if (!currentUser || !pbDoc || pbDoc.phase !== "reg") return;
    if (!await uiConfirm("تنسحب من البطولة؟", { ok: "انسحب" })) return;
    try { await pbCol().doc(pbDoc.id).update({ ["entries." + currentUser.uid]: firebase.firestore.FieldValue.delete() }); roomToast("انسحبت", "check-circle"); }
    catch (e) { alert("ما انسحبت: " + authErrAr(e)); }
}
async function pbKick(k) {
    if (!pbIsOwner() || pbDoc.phase !== "reg") return false;
    const e = pbDoc.entries.find(x => x.k === k);
    if (!e || !await uiConfirm(`نشيل "${e.guest ? e.n : pbUserName(e.k, e.n)}" من البطولة؟`, { ok: "شيله" })) return false;
    try { await pbCol().doc(pbDoc.id).update({ ["entries." + k]: firebase.firestore.FieldValue.delete() }); return true; }
    catch (err) { alert("ما انشال: " + authErrAr(err)); return false; }
}
async function pbAddGuest(v) {
    if (!pbIsOwner() || pbDoc.phase !== "reg") return false;
    const name = String(v || "").replace(/\s+/g, " ").trim().slice(0, 30);
    if (!name) { alert("اكتب الاسم"); return false; }
    if (pbDoc.entries.length >= pbDoc.max) { alert("اكتمل العدد"); return false; }
    const k = "g_" + privGenCode().toLowerCase();
    try { await pbCol().doc(pbDoc.id).update({ ["entries." + k]: { n: name, at: firebase.firestore.FieldValue.serverTimestamp() }, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }); roomToast(`انضاف ${name}`, "check-circle"); return true; }
    catch (err) { alert("ما انضاف: " + authErrAr(err)); return false; }
}

/* البدء: القرعة من المسجلين (بترتيب عشوائي)، والأسماء المكررة تاخذ رقم */
function pbShuffle(a) {
    const buf = new Uint32Array(a.length);
    (window.crypto || window.msCrypto).getRandomValues(buf);
    for (let i = a.length - 1; i > 0; i--) { const j = buf[i] % (i + 1); const x = a[i]; a[i] = a[j]; a[j] = x; }
    return a;
}
function pbDraw(t) {
    const used = {}, names = [], uids = {};
    t.entries.forEach(e => {
        let n = (e.guest ? e.n : pbUserName(e.k, e.n)).replace(/\s+/g, " ").trim().slice(0, 27) || "متسابق";
        if (used[n]) { let i = 2; while (used[n + " " + i]) i++; n = n + " " + i; }
        used[n] = 1; names.push(n);
        if (!e.guest) uids[n] = e.k;
    });
    pbShuffle(names);
    const ps = names.map(n => ({ name: n, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }));
    let groups = null, matches = [], ko = null;
    if (t.fmt === "cup") ko = koFromSeeds(names);
    else {
        const g = t.fmt === "groups" ? Math.max(2, Math.min(t.gcount || 2, Math.floor(names.length / 3))) : 1;
        groups = g > 1 ? drawGroups(names, g) : null;
        matches = tnSerialize(buildSchedule(ps, t.double, groups));
    }
    return { names, uids, groups, matches, ko };
}
async function pbStart() {
    if (!pbIsOwner() || pbDoc.phase !== "reg") return;
    const n = pbDoc.entries.length, min = pbMin(pbDoc);
    if (n < min) return alert(`تحتاج ${min} متسابقين على الأقل`);
    const left = pbDoc.max - n;
    if (!await uiConfirm(`نبدأ البطولة بـ ${n} متسابق${left ? ` (العدد ${pbDoc.max}، وباقي ${left} مكان يتقفل)` : ""}؟ القرعة تنسوى الحين والتسجيل يتقفل.`, { title: "ابدأ البطولة", ok: "ابدأ", danger: false })) return;
    /* القرعة من آخر نسخة (لو أحد سجّل بنفس اللحظة ينحسب) */
    const ref = pbCol().doc(pbDoc.id), FV = firebase.firestore.FieldValue, del = FV.delete();
    let ok = false;
    try {
        ok = await firebaseDB.runTransaction(async tx => {
            const snap = await tx.get(ref);
            if (!snap.exists) return false;
            const t = pbNorm(pbDoc.id, snap.data());
            if (t.phase !== "reg" || t.entries.length < pbMin(t)) return false;
            const d = pbDraw(t);
            tx.set(ref, { phase: "live", playersList: d.names, uids: d.uids, matches: d.matches, groups: d.groups || del, ko: d.ko || del, startedAt: FV.serverTimestamp(), updatedAt: FV.serverTimestamp() }, { merge: true });
            return true;
        });
    } catch (e) { alert("ما بدأت: " + authErrAr(e)); return; }
    if (!ok) return alert("ما بدأت: تأكد من عدد المسجلين");
    roomToast("بدأت البطولة 🏁", "check-circle");
    tn.pane = pbDoc.fmt === "cup" ? "matches" : "stand";
    if (activeModalId === "pbSetModal") spClose("pbSetModal");
}
/* البطل: الإقصاء ← بطلها، والدوري ← الأول بالترتيب */
function pbChampion(t) {
    if (t.ko) { const c = koChampion(t.ko); if (c) return c; }
    if (t.fmt === "cup" || t.groups) return "";
    const h = tnHydrate(t.playersList, t.matches);
    tableStats(h.players, h.matches, t.pts);
    return h.players[0] && tnPlayedCount(t.matches) ? h.players[0].name : "";
}
async function pbSetPhase(ph) {
    if (!pbIsOwner()) return;
    const del = firebase.firestore.FieldValue.delete();
    if (ph === "ended") {
        const left = pbTotal(pbDoc) - pbPlayed(pbDoc);
        const c = pbChampion(pbDoc);
        if (!await uiConfirm(`ننهي البطولة${left ? ` (باقي ${left} مواجهة)` : ""}؟${c ? `\nالبطل: ${c}` : "\nما فيه بطل محسوم للحين."}`, { ok: "أنهِها", danger: false })) return;
        await pbWrite({ phase: "ended", champ: c ? { n: c, uid: pbDoc.uids[c] || "" } : del, endedAt: firebase.firestore.FieldValue.serverTimestamp() }, "انتهت البطولة 🏆");
    } else if (ph === "live") {
        await pbWrite({ phase: "live", champ: del }, "انفتحت البطولة");
    } else if (ph === "reg") {
        if (pbPlayed(pbDoc)) return alert("فيه نتايج مسجلة، ما ينفع ترجع للتسجيل");
        if (!await uiConfirm("نلغي القرعة ونرجّع التسجيل؟ المسجلين يبقون.", { ok: "رجّع التسجيل" })) return;
        await pbWrite({ phase: "reg", playersList: del, uids: del, matches: del, groups: del, ko: del, champ: del }, "رجع التسجيل");
    }
    if (activeModalId === "pbSetModal") setTimeout(pbSetPaint, 300);
}
async function pbDelete() {
    if (!pbIsOwner() || !await uiConfirm(`نحذف بطولة "${pbDoc.name}" نهائياً؟`)) return;
    const id = pbDoc.id;
    if (activeModalId === "pbSetModal") spClose("pbSetModal");
    pbCol().doc(id).delete().then(() => { roomToast("انحذفت البطولة", "check-circle"); }).catch(err => alert("ما انحذفت: " + authErrAr(err)));
}
async function pbShare() {
    if (!pbDoc) return;
    const url = pbUrl(pbDoc.id);
    const text = pbDoc.phase === "reg"
        ? `${pbDoc.emoji} بطولة "${pbDoc.name}" على سجال النخبة\n${PB_FMT[pbDoc.fmt]} · ${pbDoc.entries.length}/${pbDoc.max} متسابق${pbDoc.startAt ? "\nالموعد: " + pbDateText(pbDoc.startAt) : ""}\nسجّل من هنا:\n${url}`
        : `${pbDoc.emoji} تابع بطولة "${pbDoc.name}" على سجال النخبة\n${url}`;
    if (navigator.share) { try { await navigator.share({ title: pbDoc.name, text: text, url: url }); } catch (e) {} return; }
    try { await navigator.clipboard.writeText(text); roomToast("اننسخ رابط البطولة", "check-circle"); }
    catch (e) { await uiPrompt("انسخ الرابط:", url); }
}

/* ===== الإنشاء: قالب جاهز أو تخصيص كامل (صفحات js/spages.js) ===== */
const PB_NEW_M = "pbNewModal";
function pbActiveMine() { return currentUser ? pbAll.filter(t => t.ownerUid === currentUser.uid && t.phase !== "ended").length : 0; }
function pbOpenCreate() {
    if (!currentUser) { roomToast("سجّل دخولك أول من تبويب الحساب", "lock"); return; }
    if (pbActiveMine() >= PB_MAX_ACTIVE) return alert(`عندك ${PB_MAX_ACTIVE} بطولات شغالة. أنهِ وحدة أو احذفها أول.`);
    pbNew = { name: "", emoji: "🏆", color: "blue", fmt: "league", gcount: 2, max: 8, double: false, pts: Object.assign({}, TN_PTS["3-1-0"]), mode: "online", startAt: "", prize: "", desc: "", rules: "", tpl: "" };
    spOpen(PB_NEW_M, "pbNewBody", pbNewPage);
}
function pbNewTpl(k) {
    const t = PB_TPL.find(x => x.k === k);
    if (t) Object.assign(pbNew, { emoji: t.emoji, fmt: t.fmt, max: t.max, gcount: t.gcount > 1 ? t.gcount : 2, double: t.double, color: t.color, tpl: k, name: pbNew.name || t.t });
    else pbNew.tpl = "custom";
    spGo(PB_NEW_M, "form");
}
function pbNewInputs() {
    const g = id => document.getElementById(id);
    if (g("pbnName")) pbNew.name = g("pbnName").value;
    if (g("pbnDesc")) pbNew.desc = g("pbnDesc").value;
    if (g("pbnRules")) pbNew.rules = g("pbnRules").value;
    if (g("pbnPrize")) pbNew.prize = g("pbnPrize").value;
    if (g("pbnDate")) pbNew.startAt = g("pbnDate").value;
}
function pbNewSet(k, v) { pbNewInputs(); pbNew[k] = v; pbFix(pbNew); spRefresh(PB_NEW_M); }
function pbNewStep(k, d) { pbNewInputs(); pbNew[k] = (pbNew[k] | 0) + d; pbFix(pbNew); spRefresh(PB_NEW_M); }
function pbNewPts(key) { pbNewInputs(); pbNew.pts = Object.assign({}, TN_PTS[key]); spRefresh(PB_NEW_M); }
/* حدود العدد: 3 لين 16، والمجموعات 3 على الأقل في كل وحدة */
function pbFix(d) {
    d.max = Math.max(3, Math.min(16, d.max | 0));
    if (d.fmt === "groups") { d.gcount = d.gcount === 4 ? 4 : 2; if (d.max < d.gcount * 3) d.max = d.gcount * 3; }
}
function pbGames(d) {
    if (d.fmt === "cup") return d.max - 1;
    const g = d.fmt === "groups" ? d.gcount : 1;
    const league = tnGroupSizes(d.max, g).reduce((a, k) => a + k * (k - 1) / 2, 0) * (d.double ? 2 : 1);
    return league + (d.fmt === "groups" ? g * 2 - 1 : 0);
}
function pbFormatHTML(d, set, step, ptsFn, locked) {
    const ptsTxt = p => `<bdi dir="ltr">${p.w} · ${p.d} · ${p.l}</bdi>`;
    const key = tnPtsKey(d.pts);
    const lead = k => `<span class="sp-ic t-${k === "cup" ? "gold" : k === "groups" ? "purple" : "blue"}">${ic(PB_FMT_IC[k])}</span>`;
    const stepRow = (label, k, val) => `<div class="ts-step"><span>${label}</span><div><button type="button" onclick="${step}('${k}',-1)" aria-label="أقل" ${locked ? "disabled" : ""}>−</button><b>${val}</b><button type="button" onclick="${step}('${k}',1)" aria-label="أكثر" ${locked ? "disabled" : ""}>+</button></div></div>`;
    return `
${spSec(
    spPick("دوري", d.fmt === "league", `${set}('fmt','league')`, lead("league"), "الكل يواجه الكل", locked) +
    spPick("مجموعات ثم إقصاء", d.fmt === "groups", `${set}('fmt','groups')`, lead("groups"), "الأول والثاني يتأهلون", locked) +
    spPick("إقصاء مباشر", d.fmt === "cup", `${set}('fmt','cup')`, lead("cup"), "اللي يخسر يطلع", locked), "النظام")}
<section class="sp-sec"><h5>العدد</h5><div class="sp-group ts-steps">${stepRow("المتسابقين", "max", d.max)}</div>
<div class="pb-sizes">${[4, 6, 8, 12, 16].map(n => `<button type="button" class="${d.max === n ? "on" : ""}" onclick="${set}('max',${n})" ${locked ? "disabled" : ""}>${n}</button>`).join("")}</div></section>
${d.fmt === "groups" ? spSec(spPick("مجموعتين", d.gcount === 2, `${set}('gcount',2)`, "", "", locked) + spPick("4 مجموعات", d.gcount === 4, `${set}('gcount',4)`, "", "", locked || d.max < 12), "المجموعات") : ""}
${d.fmt !== "cup" ? spSec(spRow({ ic: "refresh", tone: "teal", t: "ذهاب وإياب", right: spSwitch(d.double, `${set}('double',${!d.double})`, "ذهاب وإياب", locked) }) , "المواجهات") +
    spSec(
        spPick(`المعتاد ${ptsTxt(TN_PTS["3-1-0"])}`, key === "3-1-0", `${ptsFn}('3-1-0')`) +
        spPick(`مخفّف ${ptsTxt(TN_PTS["2-1-0"])}`, key === "2-1-0", `${ptsFn}('2-1-0')`) +
        spPick(`بدون تعادل ${ptsTxt(TN_PTS["3-0-0"])}`, key === "3-0-0", `${ptsFn}('3-0-0')`), "النقاط", "فوز · تعادل · خسارة") : ""}`;
}
function pbIdentityHTML(d, set, pre) {
    return `
${spField({ id: pre + "Name", label: "اسم البطولة", value: d.name, max: 50 })}
<section class="sp-sec"><h5>الشعار</h5><div class="ts-emojis">${TN_EMOJIS.map(e => `<button type="button" class="${d.emoji === e ? "on" : ""}" onclick="${set}('emoji', ${jsArg(e)})" aria-label="${e}">${e}</button>`).join("")}</div></section>
<section class="sp-sec"><h5>اللون</h5><div class="ts-colors">${Object.keys(TN_COLORS).map(k => `<button type="button" class="${d.color === k ? "on" : ""}" style="--c:${TN_COLORS[k]}" onclick="${set}('color','${k}')" aria-label="${TN_COLOR_N[k]}"><i></i><span>${TN_COLOR_N[k]}</span></button>`).join("")}</div></section>`;
}
function pbDetailsHTML(d, set, pre) {
    return `
${spField({ id: pre + "Date", label: "موعد البداية", value: d.startAt, type: "date", dir: "ltr" })}
${spField({ id: pre + "Prize", label: "الجائزة", value: d.prize, max: 60, ph: "اختياري" })}
${spField({ id: pre + "Desc", label: "الوصف", value: d.desc, max: 300, area: true, rows: 2, ph: "اختياري" })}
${spField({ id: pre + "Rules", label: "القوانين", value: d.rules, max: 600, area: true, rows: 4, ph: "اختياري" })}`;
}
function pbNewPage(p) {
    if (!pbNew) return { title: "", html: "" };
    if (p === "root") return { title: "بطولة عامة جديدة", html: `
<div class="pb-tpls">${PB_TPL.map(t => `<button type="button" class="pb-tpl" style="--c:${TN_COLORS[t.color]}" onclick="pbNewTpl('${t.k}')">
<span class="pb-tpl-e">${t.emoji}</span><b>${t.t}</b><small>${t.max} متسابق · ${PB_FMT[t.fmt]}${t.fmt === "groups" ? ` (${t.gcount})` : ""}</small></button>`).join("")}</div>
${spSec(spRow({ ic: "settings", tone: "gray", t: "خصّصها من الصفر", on: "pbNewTpl('custom')" }), "أو")}` };
    if (p === "form") {
        pbFix(pbNew);
        return { title: "تفاصيل البطولة", act: { t: "أنشئ", on: "pbCreate()" }, html: `
<div class="ts-hero sm" style="--tnc:${TN_COLORS[pbNew.color] || TN_COLORS.blue}"><span class="ts-logo">${escapeHTML(pbNew.emoji)}</span><b>${escapeHTML(pbNew.name || "بطولة جديدة")}</b>
<div class="ts-hstats"><span><b>${pbNew.max}</b>متسابق</span><span><b>${pbGames(pbNew)}</b>مواجهة</span><span><b>${pbNew.fmt === "cup" ? "إقصاء" : pbNew.fmt === "groups" ? "مجموعات" : "دوري"}</b>النظام</span></div></div>
${pbIdentityHTML(pbNew, "pbNewSet", "pbn")}
${pbFormatHTML(pbNew, "pbNewSet", "pbNewStep", "pbNewPts", false)}
${pbDetailsHTML(pbNew, "pbNewSet", "pbn")}
${spButton("أنشئ البطولة", "pbCreate()", "primary", "check")}` };
    }
    return { redirect: true };
}
async function pbCreate() {
    if (!currentUser || !pbNew || pbNew.busy) return;
    pbNewInputs(); pbFix(pbNew);
    const d = pbNew;
    const name = String(d.name || "").replace(/\s+/g, " ").trim().slice(0, 50);
    if (!name) return alert("اكتب اسم البطولة");
    const clean = (s, n) => String(s || "").replace(/[ \t]+/g, " ").trim().slice(0, n);
    const data = {
        name: name, ownerUid: currentUser.uid, ownerName: pbMyName(),
        emoji: d.emoji, color: d.color === "blue" ? "" : d.color, fmt: d.fmt, gcount: d.fmt === "groups" ? d.gcount : 1,
        double: d.fmt !== "cup" && !!d.double, pts: { w: d.pts.w | 0, d: d.pts.d | 0, l: d.pts.l | 0 }, max: d.max | 0,
        startAt: /^\d{4}-\d{2}-\d{2}$/.test(d.startAt || "") ? d.startAt : "",
        prize: clean(d.prize, 60), desc: clean(d.desc, 300), rules: clean(d.rules, 600),
        phase: "reg", entries: {},
        createdAt: firebase.firestore.FieldValue.serverTimestamp(), updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    };
    d.busy = true;
    let id = null, lastErr = null;
    for (let i = 0; i < 3 && !id; i++) {
        const code = privGenCode();
        try { await pbCol().doc(code).set(data); id = code; } catch (e) { lastErr = e; if (!e || e.code !== "permission-denied") break; }
    }
    d.busy = false;
    if (!id) return alert("ما انسوت البطولة: " + authErrAr(lastErr));
    pbNew = null;
    spClose(PB_NEW_M);
    roomToast("انسوت البطولة، شاركها عشان يسجلون", "check-circle");
    setTimeout(() => { showTab(null, "tournaments"); pbOpen(id); }, 300);
}

/* ===== إعدادات البطولة العامة (المنظم) ===== */
const PB_SET_M = "pbSetModal";
function pbOpenSettings(start) {
    if (!pbIsOwner()) return;
    pbSetInit();
    spOpen(PB_SET_M, "pbSetBody", pbSetPage, start);
}
function pbSetPaint() { if (activeModalId === PB_SET_M) spRefresh(PB_SET_M); }
function pbSetGo(p, a) { pbSetInit(); spGo(PB_SET_M, p, a); }
function pbSetInit() {
    const t = pbDoc;
    pbSet = { name: t.name, emoji: t.emoji, color: t.color || "blue", desc: t.desc, rules: t.rules, prize: t.prize, startAt: t.startAt, mode: t.mode,
        fmt: t.fmt, gcount: t.fmt === "groups" ? t.gcount : 2, max: t.max, double: t.double, pts: Object.assign({}, t.pts) };
}
function pbSetInputs() {
    const g = id => document.getElementById(id);
    ["Name", "Desc", "Rules", "Prize"].forEach(k => { if (g("pbs" + k)) pbSet[k.toLowerCase()] = g("pbs" + k).value; });
    if (g("pbsDate")) pbSet.startAt = g("pbsDate").value;
}
function pbSetSet(k, v) { pbSetInputs(); pbSet[k] = v; pbFix(pbSet); if (pbSet.max < pbDoc.entries.length) pbSet.max = pbDoc.entries.length; spRefresh(PB_SET_M); }
function pbSetStep(k, d) { pbSetSet(k, (pbSet[k] | 0) + d); }
function pbSetPts(key) { pbSetInputs(); pbSet.pts = Object.assign({}, TN_PTS[key]); spRefresh(PB_SET_M); }
function pbSetPage(p, arg) {
    const t = pbDoc;
    if (!t || !pbIsOwner()) return { title: "", html: "" };
    const reg = t.phase === "reg";
    if (p === "root") {
        const phase = reg ? "تنتظر متسابقين" : t.phase === "live" ? "جارية" : "انتهت";
        return { title: "إعدادات البطولة", html: `
<div class="ts-hero" style="--tnc:${pbColor(t)}">
<span class="ts-logo">${escapeHTML(t.emoji)}</span><b>${escapeHTML(t.name)}</b>
<div class="ts-hstats"><span><b dir="ltr">${reg ? t.entries.length + "/" + t.max : t.playersList.length}</b>متسابق</span><span><b dir="ltr">${pbPlayed(t)}/${reg ? pbGames(t) : pbTotal(t)}</b>مواجهة</span><span><b>${phase}</b>الحالة</span></div>
</div>
${spSec(
    spRow({ ic: "image", tone: "purple", t: "الاسم والشعار", val: escapeHTML(t.emoji), on: "pbSetGo('identity')" }) +
    spRow({ ic: "calendar", tone: "orange", t: "الموعد والتفاصيل", val: escapeHTML(t.startAt ? pbDateText(t.startAt) : "بدون موعد"), on: "pbSetGo('details')" }), "البطولة")}
${spSec(
    spRow({ ic: PB_FMT_IC[t.fmt], tone: "teal", t: "النظام والنقاط", val: PB_FMT[t.fmt], on: "pbSetGo('format')" }) +
    spRow({ ic: "users", tone: "blue", t: "المتسابقين", val: reg ? `<bdi dir="ltr">${t.entries.length}/${t.max}</bdi>` : t.playersList.length, on: "pbSetGo('entries')" }), "المنافسة")}
${spSec(
    (reg ? spRow({ ic: "play", tone: "green", t: "ابدأ البطولة والقرعة", sub: t.entries.length < pbMin(t) ? `تحتاج ${pbMin(t)} على الأقل` : "", on: t.entries.length >= pbMin(t) ? "pbStart()" : "", off: t.entries.length < pbMin(t) }) : "") +
    (t.phase === "live" ? spRow({ ic: "flag", tone: "red", t: "أنهِ البطولة", on: "pbSetPhase('ended')" }) : "") +
    (t.phase === "live" && !pbPlayed(t) ? spRow({ ic: "refresh", tone: "gray", t: "ألغِ القرعة ورجّع التسجيل", on: "pbSetPhase('reg')" }) : "") +
    (t.phase === "ended" ? spRow({ ic: "refresh", tone: "green", t: "افتحها من جديد", on: "pbSetPhase('live')" }) : "") +
    spRow({ ic: "share", tone: "teal", t: reg ? "ادعُ متسابقين" : "شارك البطولة", on: "pbShare()" }), "الحالة")}
${spSec(spRow({ t: "حذف البطولة", danger: true, on: "pbDelete()" }))}` };
    }
    if (!pbSet) return { redirect: true };
    if (p === "identity") return { title: "الاسم والشعار", act: { t: "حفظ", on: "pbSaveSet('identity')" }, html: `
<div class="ts-hero sm" style="--tnc:${TN_COLORS[pbSet.color] || TN_COLORS.blue}"><span class="ts-logo">${escapeHTML(pbSet.emoji)}</span><b>${escapeHTML(pbSet.name || "بدون اسم")}</b></div>
${pbIdentityHTML(pbSet, "pbSetSet", "pbs")}
${spButton("احفظ", "pbSaveSet('identity')", "primary")}` };
    if (p === "details") return { title: "الموعد والتفاصيل", act: { t: "حفظ", on: "pbSaveSet('details')" }, html: `
${pbDetailsHTML(pbSet, "pbSetSet", "pbs")}
${spButton("احفظ", "pbSaveSet('details')", "primary")}` };
    if (p === "format") return { title: "النظام والنقاط", act: { t: "حفظ", on: "pbSaveSet('format')" }, html: `
${!reg ? `<div class="sp-warn">${ic("lock")}<span>النظام والعدد يتقفلون بعد البدء. النقاط تتغيّر بأي وقت.</span></div>` : ""}
${pbFormatHTML(pbSet, "pbSetSet", "pbSetStep", "pbSetPts", !reg)}
${spButton("احفظ", "pbSaveSet('format')", "primary")}` };
    if (p === "entries") {
        if (reg) return { title: `المتسابقين (${t.entries.length}/${t.max})`, html: `
${t.entries.length ? spSec(t.entries.map(e => spRow({ t: escapeHTML(e.guest ? e.n : pbUserName(e.k, e.n)), sub: e.guest ? "ضيف" : e.k === t.ownerUid ? "المنظم" : "",
    lead: `<img class="sp-av" loading="lazy" decoding="async" src="${safeSrc(pbAvatar(e.guest ? "" : e.k, e.n))}" alt="">`,
    right: e.k === t.ownerUid ? "" : `<button type="button" class="sp-x" onclick="pbKickSet(${jsArg(e.k)})" aria-label="شيل">${ic("x")}</button>` })).join("")) : `<div class="empty-state">ما أحد سجّل للحين</div>`}
${!pbIn(t, currentUser.uid) && t.entries.length < t.max ? spSec(spRow({ ic: "check-circle", tone: "green", t: "سجّلني فيها", on: "pbJoinSelf()" })) : ""}` };
        return { title: "المتسابقين", html: spSec(t.playersList.map(n => spRow({ t: escapeHTML(n), sub: t.uids[n] ? "" : "ضيف",
            lead: `<img class="sp-av" loading="lazy" decoding="async" src="${safeSrc(pbAvatar(t.uids[n] || "", n))}" alt="">` })).join("")) };
    }
    if (p === "guest") return { title: "أضف متسابق", act: { t: "أضف", on: "pbAddGuestSet()" }, html: `
${spField({ id: "pbsGuest", label: "الاسم", max: 30, ph: "متسابق بدون حساب" })}
${spButton("أضف", "pbAddGuestSet()", "primary")}` };
    return { redirect: true };
}
async function pbKickSet(k) { if (await pbKick(k)) setTimeout(pbSetPaint, 250); }
async function pbAddGuestSet() { if (await pbAddGuest(spVal("pbsGuest"))) spBack(PB_SET_M); }
async function pbJoinSelf() {
    if (!pbIsOwner()) return;
    try { await pbCol().doc(pbDoc.id).update({ ["entries." + currentUser.uid]: { n: pbMyName(), at: firebase.firestore.FieldValue.serverTimestamp() }, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }); roomToast("انضميت", "check-circle"); setTimeout(pbSetPaint, 250); }
    catch (e) { alert("ما انضفت: " + authErrAr(e)); }
}
async function pbSaveSet(page) {
    pbSetInputs();
    const s = pbSet, t = pbDoc, del = firebase.firestore.FieldValue.delete();
    const clean = (v, n) => String(v || "").replace(/[ \t]+/g, " ").trim().slice(0, n);
    let fields;
    if (page === "identity") {
        const name = clean(s.name, 50).replace(/\s+/g, " ");
        if (!name) return alert("اكتب اسم البطولة");
        fields = { name: name, emoji: s.emoji, color: s.color === "blue" ? "" : s.color };
    } else if (page === "details") {
        fields = { startAt: /^\d{4}-\d{2}-\d{2}$/.test(s.startAt || "") ? s.startAt : "", prize: clean(s.prize, 60), desc: clean(s.desc, 300), rules: clean(s.rules, 600) };
    } else {
        const pts = { w: s.pts.w | 0, d: s.pts.d | 0, l: s.pts.l | 0 };
        fields = { pts: pts };
        if (t.phase === "reg") {
            pbFix(s);
            if (s.max < t.entries.length) return alert(`فيه ${t.entries.length} مسجّل، العدد ما يقل عنهم`);
            Object.assign(fields, { fmt: s.fmt, gcount: s.fmt === "groups" ? s.gcount : 1, max: s.max, double: s.fmt !== "cup" && !!s.double });
        }
    }
    if (await pbWrite(fields, "انحفظ")) spBack(PB_SET_M);
    void del;
}

/* ===== الحساب: أرقامي من البطولات العامة ===== */
function pbMine(uid) {
    const out = { reg: [], live: [], ended: [], owned: [] };
    if (!uid) return out;
    pbAll.forEach(t => {
        if (t.ownerUid === uid) out.owned.push(t);
        const inIt = t.phase === "reg" ? pbIn(t, uid) : Object.keys(t.uids || {}).some(n => t.uids[n] === uid);
        if (inIt) out[t.phase].push(t);
    });
    return out;
}
