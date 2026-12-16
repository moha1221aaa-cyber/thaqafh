/* تبويب البطولات (8 نوفمبر 2026، طلب محمد): دمج الترتيب والمواجهات في مكان واحد.
   الرسمية: بطولتين ينظمهم منظم المنصة، "أبطال النخبة الثقافي" (الدوري الرئيسي league/current، وعليه البث المباشر)
   و"تصفيات أبطال النخبة الثقافي" (league/qualifiers، نفس الشكل بدون بث).
   الخاصة: أي مستخدم مسجّل ينشئ بطولة بينه وبين أصحابه (privateTournaments/<رمز 8 أحرف>)، يدخل نتايجها هو بس،
   والباقين يشوفونها بالرمز أو الرابط ?t=<الرمز>. */

const ELITE_TITLE = "أبطال النخبة الثقافي";
const QUAL_TITLE = "تصفيات أبطال النخبة الثقافي";
const TN_PRIV_MAX_OWNED = 5;
const TN_JOINED_KEY = "thq:joined";
/* تخصيص البطولة الخاصة (16 ديسمبر 2026): شعار (إيموجي) ولون ونظام نقاط ووصف، وعامة أو بالرمز، ومنتهية أو شغالة */
const TN_EMOJIS = ["🏆", "🥇", "👑", "⚡", "🔥", "🧠", "📚", "🌍", "🕌", "⚽", "🎯", "💎", "🦅", "🐎", "🌙", "⭐"];
const TN_COLORS = { blue: "#3b82f6", red: "#e3263c", green: "#10b981", purple: "#8b5cf6", gold: "#f59e0b", cyan: "#06b6d4" };
const TN_PTS = { "3-1-0": { w: 3, d: 1, l: 0 }, "2-1-0": { w: 2, d: 1, l: 0 }, "3-0-0": { w: 3, d: 0, l: 0 } };
function tnPtsKey(pt) { return pt ? `${pt.w}-${pt.d}-${pt.l}` : "3-1-0"; }
let tnPublic = [], tnPublicAt = 0, tnPublicLoading = false;

const tn = { mode: "official", official: "elite", pane: "stand", open: false, list: "public", priv: null, pub: null };   /* open: داخل صفحة بطولة (وإلا القائمة) */
let qual = { players: [], matches: [], links: {}, groups: null, ko: null, exists: false };
let privDoc = null;          /* البطولة الخاصة المفتوحة: { id, name, ownerUid, ownerName, double, players, matches } */
let privUnsub = null;
let privOwned = [];          /* بطولاتي: [{id, name, n, played}] */
let privListUid = null;      /* مين حمّلنا له قوائم البطولات الخاصة */
let privJoined = {};         /* اللي انضميت لها: id → { name, ownerName, n } */
let privOwnedUnsub = null;
let tnDeepLink = (() => { try { return new URLSearchParams(location.search).get("t"); } catch (e) { return null; } })();

function tnStore(get, set) {
    try {
        if (set === undefined) return JSON.parse(localStorage.getItem(get) || "null");
        localStorage.setItem(get, JSON.stringify(set));
    } catch (e) {}
    return null;
}

/* لاعبين ومواجهات من الشكل المحفوظ (أسماء) إلى الشكل المعروض (كائنات تشترك في نفس اللاعب) */
function tnHydrate(playersList, matchList) {
    const ps = (playersList || []).map(name => ({ name: name, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }));
    const byName = {};
    ps.forEach(p => { byName[p.name] = p; });
    const get = n => byName[n] || (byName[n] = { name: n, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 });
    const ms = (matchList || []).map(m => { const o = { p1: get(m.p1), p2: get(m.p2), s1: m.s1 == null ? "" : m.s1, s2: m.s2 == null ? "" : m.s2, round: m.round }; if (m.g != null) o.g = m.g; return o; });
    return { players: ps, matches: ms };
}
function tnSerialize(ms) {
    return ms.map(m => { const o = { p1: m.p1.name, p2: m.p2.name, s1: m.s1, s2: m.s2, round: m.round }; if (m.g != null) o.g = m.g; return o; });
}
function tnPlayedCount(list) {
    return (list || []).filter(m => m.s1 !== "" && m.s2 !== "" && m.s1 != null && m.s2 != null).length;
}

/* ===== السياق: وش المعروض الحين (الترتيب والمواجهات يرسمون منه) ===== */
function tCtx() {
    if (!tn.open) return { kind: "none", players: [], matches: [], links: {}, canEdit: false, save: function () {}, live: false, profile: false, title: "", empty: "" };
    if (tn.mode === "public") {
        return (typeof pbCtx === "function" && pbCtx()) || { kind: "none", players: [], matches: [], links: {}, canEdit: false, save: function () {}, live: false, profile: false, title: "", empty: "" };
    }
    if (tn.mode === "private") {
        if (privDoc) {
            return {
                kind: "private", players: privDoc.players, matches: privDoc.matches, links: {}, groups: privDoc.groups, pts: privDoc.pts,
                ko: privDoc.ko, saveKo: ko => { privDoc.ko = ko; privSave(); },
                canEdit: !!(currentUser && currentUser.uid === privDoc.ownerUid), save: privSave,
                live: false, profile: false, title: privDoc.name, empty: "ما فيه متسابقين"
            };
        }
        return { kind: "none", players: [], matches: [], links: {}, canEdit: false, save: function () {}, live: false, profile: false, title: "", empty: "" };
    }
    if (tn.official === "qual") {
        return {
            kind: "qual", players: qual.players, matches: qual.matches, links: qual.links, groups: qual.groups,
            ko: qual.ko, saveKo: ko => { qual.ko = ko; qualSave(); },
            canEdit: isAdmin, save: qualSave, live: false, profile: false, title: QUAL_TITLE,
            empty: qual.exists ? "ما فيه متسابقين" : "التصفيات ما بدأت للحين"
        };
    }
    return {
        kind: "elite", players: players, matches: matches, links: playerLinks, groups: leagueGroups,
        ko: leagueKo, saveKo: ko => { leagueKo = ko; save(); },
        canEdit: isAdmin, save: save, live: true, profile: true, title: ELITE_TITLE, empty: "ما فيه متسابقين"
    };
}

/* ===== التصفيات (league/qualifiers) ===== */
function initTournaments() {
    /* الرابط المشارك يفتح البطولة الخاصة مباشرة */
    if (tnDeepLink && /^[A-Z0-9]{8}$/.test(tnDeepLink.toUpperCase())) {
        setTimeout(() => {
            showTabNow(document.querySelector('.bottom-nav .tab[data-sec="tournaments"]'), "tournaments");
            tnOpenPrivate(tnDeepLink.toUpperCase(), true);
        }, 400);
    }
    if (typeof pbDeepLink !== "undefined" && pbDeepLink && /^[A-Z0-9]{8}$/.test(pbDeepLink.toUpperCase())) {
        setTimeout(() => {
            showTabNow(document.querySelector('.bottom-nav .tab[data-sec="tournaments"]'), "tournaments");
            pbOpen(pbDeepLink.toUpperCase(), true);
        }, 400);
    }
    if (!firebaseReady || !firebaseDB) return;
    if (typeof pbListen === "function") pbListen();
    firebaseDB.collection("league").doc("qualifiers").onSnapshot(doc => {
        if (doc.exists) {
            const d = doc.data();
            const h = tnHydrate(d.playersList, d.matches);
            qual = { players: h.players, matches: h.matches, links: d.playerLinks || {}, groups: groupsValid(d.groups, h.players.map(p => p.name)) ? d.groups : null, ko: koValid(d.ko, h.players.map(p => p.name)) ? d.ko : null, exists: true };
        } else {
            qual = { players: [], matches: [], links: {}, groups: null, ko: null, exists: false };
        }
        renderTournamentsPage();
    }, () => {});
    renderTournamentsPage();
}

function qualSave() {
    if (!isAdmin || !firebaseReady || !firebaseDB) return;
    firebaseDB.collection("league").doc("qualifiers").set({
        matches: tnSerialize(qual.matches),
        playersList: qual.players.map(p => p.name),
        playerLinks: qual.links || {},
        groups: qual.groups || firebase.firestore.FieldValue.delete(),
        ko: qual.ko || firebase.firestore.FieldValue.delete(),
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true }).catch(err => { console.log(err); alert("ما انحفظ: " + authErrAr(err)); });
}
/* كم مجموعة؟ (1 = دوري واحد). الحد: 3 متسابقين على الأقل في المجموعة */
async function tnAskGroups(count, cur) {
    const max = Math.max(1, Math.min(GROUP_NAMES.length, Math.floor(count / 3)));
    if (max < 2) return 1;
    const ans = await uiPrompt(`كم مجموعة؟ اكتب 1 لدوري واحد، أو رقم من 2 لين ${max} لنظام المجموعات (مثل دوري أبطال أوروبا).`, String(cur || 1));
    if (ans === null) return null;
    const n = parseInt(ans, 10);
    if (!(n >= 1 && n <= max)) { alert(`اكتب رقم من 1 لين ${max}`); return null; }
    return n;
}
async function qualAddPlayer() {
    if (!isAdmin) return;
    let name = await uiPrompt("اسم المتسابق الجديد في التصفيات:");
    if (!name || !name.trim()) return;
    name = name.trim().replace(/\s+/g, " ").slice(0, 40);
    if (qual.players.some(p => p.name === name)) return alert("المتسابق موجود بنفس الاسم");
    if (qual.matches.some(m => m.s1 !== "" && m.s2 !== "") && !await uiConfirm("فيه نتايج مسجلة، وإضافة متسابق تعيد القرعة وتمسحها. نكمل؟")) return;
    const list = qual.players.map(p => p.name).concat([name]);
    let groups = null;
    if (qual.groups) { /* ينضاف لأصغر مجموعة */
        const small = qual.groups.reduce((a, g) => g.p.length < a.p.length ? g : a, qual.groups[0]);
        groups = qual.groups.map(g => ({ n: g.n, p: g === small ? g.p.concat([name]) : g.p.slice() }));
    }
    qualRebuild(list, groups);
}
async function qualRedraw() {
    if (!isAdmin) return;
    if (!qual.players.length) return alert("أضف متسابقين أول");
    const names = qual.players.map(p => p.name);
    const n = await tnAskGroups(names.length, qual.groups ? qual.groups.length : 1);
    if (n === null) return;
    if (!await uiConfirm(`نعيد القرعة ${n > 1 ? "بـ " + n + " مجموعات" : "بدوري واحد"} ونمسح نتايج التصفيات؟`)) return;
    qualRebuild(names, drawGroups(names, n));
}
function qualRebuild(names, groups) {
    const ps = names.map(n => ({ name: n, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }));
    const ms = names.length >= 2 ? buildSchedule(ps, true, groups) : [];
    qual = { players: ps, matches: ms, links: qual.links || {}, groups: groups || null, ko: null, exists: true };
    qualSave();
    renderTournamentsPage();
}

/* ===== التنقل والرسم: قائمة بطولات، ونضغط على بطولة تفتح صفحتها (الترتيب والمواجهات داخلها) ===== */
function tnOpenOfficial(k) {
    if (privUnsub) { privUnsub(); privUnsub = null; }
    if (typeof pbClose === "function") pbClose();
    privDoc = null;
    tn.mode = "official";
    tn.list = "official";
    tn.official = k === "qual" ? "qual" : "elite";
    tn.pane = "stand";
    tn.priv = null;
    tn.open = true;
    renderTournamentsPage();
    window.scrollTo(0, 0);
    if (typeof navPush === "function") navPush();
}
/* رجوع: لو الصفحة انفتحت بحالة في السجل نرجع خطوة في السجل (popstate يكمّل)، وإلا نسكّرها على طول */
function tnBack() {
    if (!navSilent && window.history.state && window.history.state.nav && window.history.state.nav.tn) { window.history.back(); return; }
    if (privUnsub) { privUnsub(); privUnsub = null; }
    if (typeof pbClose === "function") pbClose();
    privDoc = null;
    tn.priv = null;
    tn.pub = null;
    tn.open = false;
    renderTournamentsPage();
    window.scrollTo(0, 0);
}
function tnSetPane(k) {
    tn.pane = k === "matches" ? "matches" : "stand";
    paintTnPane();
}
function paintTnPane() {
    document.querySelectorAll("#tnSub button").forEach(b => b.classList.toggle("active", b.dataset.k === tn.pane));
    const st = document.getElementById("tnStand"), mt = document.getElementById("tnMatches");
    if (st) st.style.display = tn.pane === "stand" ? "" : "none";
    if (mt) mt.style.display = tn.pane === "matches" ? "" : "none";
    const lb = document.getElementById("liveMatchesBar");
    if (lb) lb.style.display = tn.mode === "official" && tn.official === "elite" ? "" : "none";
    /* الإقصاء المباشر ما له ترتيب: المواجهات بس */
    const sub = document.getElementById("tnSub");
    if (sub) sub.style.display = tn.mode === "public" && pbDoc && pbDoc.fmt === "cup" ? "none" : "";
}

function tnRowHTML(icon, title, sub, action, cls) {
    return `<button type="button" class="tn-item ${cls || ""}" onclick="${action}">
<span class="tn-item-ic">${ic(icon)}</span>
<span class="tn-item-b"><b>${escapeHTML(title)}</b><small>${escapeHTML(sub)}</small></span>
<span class="tn-item-go">${ic("chevron-right")}</span>
</button>`;
}

/* قائمة الثلاث نقاط (⋮): الأزرار الثانوية فيها بدل ما تنتشر في الصفحة. items: [{ icon, label, action, danger }] */
function moreMenuHTML(id, items) {
    items = items.filter(Boolean);
    if (!items.length) return "";
    return `<div class="tn-more">
<button type="button" class="tn-more-btn" onclick="tnMenuToggle(event, ${jsArg(id)})" aria-haspopup="menu" aria-label="المزيد">${ic("dots")}</button>
<div class="tn-menu" id="${id}" role="menu" hidden>${items.map(it => `<button type="button" role="menuitem" class="${it.danger ? "danger" : ""}" onclick="tnMenuClose(); ${it.action}">${ic(it.icon)}<span>${escapeHTML(it.label)}</span></button>`).join("")}</div>
</div>`;
}
function tnMenuClose() { document.querySelectorAll(".tn-menu").forEach(m => { m.hidden = true; }); }
function tnMenuToggle(ev, id) {
    ev.stopPropagation();
    const m = document.getElementById(id);
    if (!m) return;
    const open = m.hidden;
    tnMenuClose();
    m.hidden = !open;
}
document.addEventListener("click", e => { if (!e.target.closest || !e.target.closest(".tn-more")) tnMenuClose(); });

function tnSetList(k) {
    tn.list = k === "private" ? "private" : k === "official" ? "official" : "public";
    renderTournamentsPage();
}

/* قائمة البطولات: قسمين منفصلين، الرسمية والخاصة */
function renderTnList() {
    const box = document.getElementById("tnList");
    if (!box) return;
    const seg = `<div class="tn-seg tn-top tn-seg3" role="tablist">
<button type="button" class="${tn.list === "public" ? "active" : ""}" onclick="tnSetList('public')">${ic("globe")} العامة</button>
<button type="button" class="${tn.list === "official" ? "active" : ""}" onclick="tnSetList('official')">${ic("trophy")} الرسمية</button>
<button type="button" class="${tn.list === "private" ? "active" : ""}" onclick="tnSetList('private')">${ic("users")} الخاصة</button>
</div>`;
    if (tn.list === "public") { box.innerHTML = seg + pbListHTML(); return; }
    const sub = (n, played, total, g) => n ? `${n} متسابق${g ? " · " + g + " مجموعات" : ""} · ${played}/${total} مواجهة` : "لم تبدأ بعد";
    if (tn.list === "official") {
        box.innerHTML = seg + `
<div class="tn-note">بطولات ينظمها منظم المنصة.</div>
${tnRowHTML("trophy", ELITE_TITLE, sub(players.length, tnPlayedCount(matches), matches.length, leagueGroups && leagueGroups.length), "tnOpenOfficial('elite')", "gold")}
${tnRowHTML("target", QUAL_TITLE, sub(qual.players.length, tnPlayedCount(qual.matches), qual.matches.length, qual.groups && qual.groups.length), "tnOpenOfficial('qual')")}`;
        return;
    }
    const joinedIds = Object.keys(privJoined).filter(id => !privOwned.some(o => o.id === id));
    box.innerHTML = seg + `
<div class="tn-intro">
<h3>${ic("users")} بطولتك الخاصة</h3>
<p>بينك وبين ربعك: تكتب أسماءهم وتدخل النتايج، وهم يتابعونها بالرمز أو الرابط. ما تدخل ترتيب الموسم.</p>
<button type="button" class="tn-primary" onclick="tnOpenCreate()">${ic("plus")} بطولة خاصة جديدة</button>
</div>
<div class="tn-join">
<input type="text" id="tnJoinCode" maxlength="8" dir="ltr" autocapitalize="characters" placeholder="رمز بطولة (8 أحرف)" onkeydown="if(event.key==='Enter')tnJoin()">
<button type="button" onclick="tnJoin()">افتح</button>
</div>
${currentUser ? (privOwned.length ? `<h4 class="tn-h">بطولاتي</h4>${privOwned.map(o => tnRowHTML("trophy", (o.emoji ? o.emoji + " " : "") + o.name, `${o.n} متسابق · ${o.played}/${o.total} مواجهة · الرمز ${o.id}`, `tnOpenPrivate(${jsArg(o.id)})`)).join("")}` : "") : `
<div class="tn-login">${ic("lock")} سجّل دخولك من تبويب "الحساب" عشان تنشئ بطولة خاصة. المشاهدة بالرمز بدون حساب.
<button type="button" onclick="showTab(null,'accountTab')">الذهاب للحساب</button></div>`}
${joinedIds.length ? `<h4 class="tn-h">بطولات أتابعها</h4>${joinedIds.map(id => tnRowHTML("trophy", privJoined[id].name, `المنظم: ${privJoined[id].ownerName || "-"} · ${privJoined[id].n} متسابق`, `tnOpenPrivate(${jsArg(id)})`)).join("")}` : ""}`;
}

/* البطولات العامة: اللي أصحابها خلوها عامة (pub) تطلع للكل هنا */
function tnPublicHTML(skip) {
    const list = tnPublic.filter(x => !privOwned.some(o => o.id === x.id) && (skip || []).indexOf(x.id) === -1);
    if (!list.length) return "";
    return `<h4 class="tn-h">بطولات عامة</h4>${list.map(x => tnRowHTML("trophy", (x.emoji ? x.emoji + " " : "") + x.name, `${x.ended ? "انتهت · " : ""}المنظم: ${x.ownerName || "-"} · ${x.n} متسابق · ${x.played}/${x.total} مواجهة`, `tnOpenPrivate(${jsArg(x.id)})`)).join("")}`;
}
function tnLoadPublic(force) {
    if (!firebaseReady || !firebaseDB || tnPublicLoading) return;
    if (!force && Date.now() - tnPublicAt < 60000) return;
    tnPublicLoading = true;
    privCol().where("pub", "==", true).limit(30).get().then(snap => {
        tnPublic = snap.docs.map(d => {
            const x = d.data();
            return { id: d.id, name: x.name, emoji: x.emoji || "", ownerName: x.ownerName, ended: x.status === "ended", n: (x.playersList || []).length, played: tnPlayedCount(x.matches), total: (x.matches || []).length, at: x.updatedAt && x.updatedAt.toMillis ? x.updatedAt.toMillis() : 0 };
        }).sort((a, b) => (a.ended - b.ended) || (b.at - a.at));
    }).catch(() => {}).then(() => {
        tnPublicAt = Date.now(); tnPublicLoading = false;
        if (!tn.open && tn.list === "private") renderTnList();
    });
}

/* رأس صفحة البطولة: رجوع، العنوان، وأزرار (مشاركة ظاهرة + ⋮ للباقي) */
function tnHeadHTML(title, small, actions) {
    return `
<div class="tn-phead">
<button type="button" class="tn-back" onclick="tnBack()" aria-label="رجوع للبطولات">${ic("chevron-right")}</button>
<div class="tn-ptitle"><b>${escapeHTML(title)}</b><small>${small}</small></div>
<div class="tn-pact">${actions || ""}</div>
</div>`;
}

function renderTournamentsPage() {
    const sec = document.getElementById("tournaments");
    if (!sec) return;
    const list = document.getElementById("tnList"), detail = document.getElementById("tnDetail");
    list.style.display = tn.open ? "none" : "";
    detail.style.display = tn.open ? "" : "none";
    if (!tn.open) {
        /* قوائم الخاصة تتحمل مرة لكل حساب */
        const uid = currentUser ? currentUser.uid : "";
        if (privListUid !== uid) { privListUid = uid; loadPrivateLists(); }
        renderTnList();
        return;
    }
    const head = document.getElementById("tnBodyHead");
    detail.style.setProperty("--tnc", (tn.mode === "private" && privDoc && TN_COLORS[privDoc.color]) || (tn.mode === "public" && pbDoc && TN_COLORS[pbDoc.color]) || "var(--brand)");
    const body = document.getElementById("tnBody"), reg = document.getElementById("tnReg");
    const regOn = tn.mode === "public" && pbDoc && pbDoc.phase === "reg";
    if (body) body.style.display = regOn || (tn.mode === "public" && !pbDoc) ? "none" : "";
    if (reg) { reg.style.display = regOn ? "" : "none"; reg.innerHTML = regOn ? pbRegHTML() : ""; }
    if (tn.mode === "public") {
        head.innerHTML = pbDoc ? pbHeadHTML() : `<div class="empty-state">جاري التحميل...</div>`;
        if (!pbDoc || regOn) return;
    } else if (tn.mode === "private") {
        head.innerHTML = privDoc ? privHeadHTML() : "";
    } else {
        const q = tn.official === "qual";
        const sm = q ? "طريقك لأبطال النخبة" : "البطولة الرئيسية للمنصة";
        const items = [];
        if (isAdmin) {
            items.push({ icon: "plus", label: "إضافة متسابق", action: q ? "qualAddPlayer()" : "addNewPlayerPrompt()" });
            items.push({ icon: "dice", label: "إعادة القرعة (دوري أو مجموعات)", action: q ? "qualRedraw()" : "reDrawMatches()" });
        }
        if (isAdmin) items.push(tCtx().ko ? { icon: "trash", label: "حذف الأدوار الإقصائية", action: "koDelete()", danger: true } : { icon: "crown", label: "ابدأ الأدوار الإقصائية", action: "koStart()" });
        items.push({ icon: "message", label: "مشاركة الترتيب عبر واتساب", action: "shareStandingsToWhatsApp()" });
        head.innerHTML = tnHeadHTML(q ? QUAL_TITLE : ELITE_TITLE, sm, moreMenuHTML("tnMenu", items));
    }
    table(); renderMatches();
    paintTnPane();
}

/* ===== البطولات الخاصة ===== */
function privCol() { return firebaseDB.collection("privateTournaments"); }
function privGenCode() {
    const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const buf = new Uint32Array(8);
    (window.crypto || window.msCrypto).getRandomValues(buf);
    let c = "";
    for (let i = 0; i < 8; i++) c += A[buf[i] % A.length];
    return c;
}
function privUrl(id) { return location.origin + "/?t=" + encodeURIComponent(id); }

function loadPrivateLists() {
    if (!firebaseReady || !firebaseDB) return;
    /* اللي انضميت لها: كل رمز محفوظ نجيب اسمه */
    const joined = tnStore(TN_JOINED_KEY) || [];
    joined.forEach(id => {
        if (privJoined[id]) return;
        privCol().doc(id).get().then(d => {
            if (d.exists) {
                const x = d.data();
                privJoined[id] = { name: x.name, ownerName: x.ownerName, ownerUid: x.ownerUid, n: (x.playersList || []).length };
            } else {
                tnStore(TN_JOINED_KEY, (tnStore(TN_JOINED_KEY) || []).filter(k => k !== id));
            }
            if (!tn.open) renderTnList();
        }).catch(() => {});
    });
    /* بطولاتي */
    if (privOwnedUnsub) { privOwnedUnsub(); privOwnedUnsub = null; }
    privOwned = [];
    if (currentUser) {
        privOwnedUnsub = privCol().where("ownerUid", "==", currentUser.uid).onSnapshot(snap => {
            privOwned = snap.docs.map(d => {
                const x = d.data();
                return { id: d.id, name: x.name, emoji: x.emoji || "", n: (x.playersList || []).length, played: tnPlayedCount(x.matches), total: (x.matches || []).length, at: x.createdAt && x.createdAt.toMillis ? x.createdAt.toMillis() : 0 };
            }).sort((a, b) => b.at - a.at);
            if (!tn.open) renderTnList();
            if (typeof acRefreshSoon === "function") acRefreshSoon();
        }, () => {});
    }
}

function privHeadHTML() {
    const mine = currentUser && currentUser.uid === privDoc.ownerUid;
    const grp = privDoc.groups ? ` · ${privDoc.groups.length} مجموعات` : "";
    const small = `${escapeHTML(privDoc.ownerName || "-")}${mine ? " (أنت)" : ""}${grp} · <span class="tn-code" dir="ltr">${escapeHTML(privDoc.id)}</span>`;
    const items = [
        mine ? { icon: "settings", label: "إعدادات البطولة", action: "privOpenSettings()" } : null,
        { icon: "message", label: "مشاركة الترتيب عبر واتساب", action: "shareStandingsToWhatsApp()" },
        mine ? null : { icon: "x", label: "إلغاء المتابعة", action: "privUnfollow()" },
        mine ? (privDoc.ko ? { icon: "trash", label: "حذف الأدوار الإقصائية", action: "koDelete()" } : { icon: "crown", label: "ابدأ الأدوار الإقصائية", action: "koStart()" }) : null,
        mine ? { icon: "hourglass", label: "تصفير النتائج", action: "privResetScores()" } : null,
        mine ? { icon: "trash", label: "حذف البطولة", action: "privDelete()", danger: true } : null
    ];
    const title = (privDoc.emoji ? privDoc.emoji + " " : "") + privDoc.name;
    return tnHeadHTML(title, small, (mine ? `<button type="button" class="tn-ic-btn" onclick="privOpenSettings()" title="إعدادات البطولة" aria-label="إعدادات البطولة">${ic("settings")}</button>` : "") + `<button type="button" class="tn-ic-btn" onclick="privShare()" title="مشاركة الرابط" aria-label="مشاركة الرابط">${ic("share")}</button>` + moreMenuHTML("tnMenu", items)) + privBannerHTML(mine);
}
/* تحت رأس البطولة: الوصف، والبطل لو انتهت، ونظام النقاط لو مو الافتراضي، و"عامة" */
function privBannerHTML(mine) {
    const bits = [];
    if (privDoc.status === "ended") {
        const champ = privChampion();
        bits.push(`<div class="tn-champ">${ic("crown")}<span>انتهت البطولة${champ ? ` · البطل <b>${escapeHTML(champ)}</b>` : ""}</span>${mine ? `<button type="button" onclick="privSetStatus('open')">افتحها</button>` : ""}</div>`);
    }
    if (privDoc.desc) bits.push(`<p class="tn-desc">${escapeHTML(privDoc.desc)}</p>`);
    const chips = [];
    if (privDoc.pts && tnPtsKey(privDoc.pts) !== "3-1-0") chips.push(`${ic("chart")} النقاط <bdi dir="ltr">${privDoc.pts.w}·${privDoc.pts.d}·${privDoc.pts.l}</bdi>`);
    chips.push(`${ic("ball")} ${privDoc.double ? "ذهاب وإياب" : "مواجهة وحدة"}`);
    bits.push(`<div class="tn-chips">${chips.map(c => `<span>${c}</span>`).join("")}</div>`);
    return `<div class="tn-banner">${bits.join("")}</div>`;
}
function privChampion() {
    if (!privDoc) return "";
    if (privDoc.ko && typeof koChampion === "function") { const c = koChampion(privDoc.ko); if (c) return c; }
    if (privDoc.groups) return "";
    tableStats(privDoc.players, privDoc.matches, privDoc.pts);
    return privDoc.players[0] && tnPlayedCount(tnSerialize(privDoc.matches)) ? privDoc.players[0].name : "";
}

function tnOpenCreate() {
    if (!currentUser) { roomToast("سجّل دخولك أول من تبويب الحساب", "lock"); return; }
    if (privOwned.length >= TN_PRIV_MAX_OWNED) return alert(`وصلت الحد (${TN_PRIV_MAX_OWNED} بطولات). احذف بطولة قديمة عشان تنشئ جديدة.`);
    openModal("tnCreateModal");
    tnFormSync();
}

/* نموذج الإنشاء: الخيارات أزرار، والقوائم الأصلية (tnFormat و tnGroups) مخفية وهي اللي تنقرا */
function tnPick(id, v) {
    const sel = document.getElementById(id);
    if (!sel) return;
    sel.value = v;
    tnFormSync();
}
function tnGroupSizes(n, g) {
    return Array.from({ length: g }, (_, i) => Math.floor(n / g) + (i < n % g ? 1 : 0));
}
function tnFormSync() {
    const ta = document.getElementById("tnPlayers"), fs = document.getElementById("tnFormat"), gs = document.getElementById("tnGroups");
    if (!ta || !fs || !gs) return;
    const names = tnParseNames(ta.value), n = names.length;
    const over = n > 12;
    const cnt = document.getElementById("tnCount");
    if (cnt) { cnt.textContent = n < 2 ? "2 – 12" : `${n} / 12`; cnt.classList.toggle("ok", n >= 2 && !over); cnt.classList.toggle("bad", over); }
    const chips = document.getElementById("tnChips");
    if (chips) chips.innerHTML = names.map((x, i) => `<span class="${i >= 12 ? "bad" : ""}">${escapeHTML(x)}</span>`).join("");
    /* المجموعة اللي ما يكفيها العدد تتقفل، ولو كانت مختارة نرجع لدوري واحد */
    let g = parseInt(gs.value, 10) || 1;
    document.querySelectorAll("#tnCreateModal .tn-cf-opt[data-g]").forEach(b => {
        const v = parseInt(b.dataset.g, 10);
        b.disabled = v > 1 && n > 0 && n < v * 3;
    });
    if (g > 1 && n > 0 && n < g * 3) { g = 1; gs.value = "1"; }
    const dbl = fs.value !== "single";
    document.querySelectorAll("#tnCreateModal .tn-cf-opt[data-f]").forEach(b => { const on = b.dataset.f === fs.value; b.classList.toggle("on", on); b.setAttribute("aria-checked", on); });
    document.querySelectorAll("#tnCreateModal .tn-cf-opt[data-g]").forEach(b => { const on = parseInt(b.dataset.g, 10) === g; b.classList.toggle("on", on); b.setAttribute("aria-checked", on); });
    const ptSel = document.getElementById("tnPts");
    if (ptSel) document.querySelectorAll("#tnCreateModal .tn-cf-opt[data-pt]").forEach(b => { const on = b.dataset.pt === ptSel.value; b.classList.toggle("on", on); b.setAttribute("aria-checked", on); });
    const sum = document.getElementById("tnSummary");
    if (sum) {
        if (n < 2 || over) sum.innerHTML = over ? `${ic("alert")} الحد الأعلى 12 متسابق` : `${ic("users")} اكتب اسمين على الأقل`;
        else {
            const games = tnGroupSizes(n, g).reduce((a, k) => a + k * (k - 1) / 2, 0) * (dbl ? 2 : 1);
            sum.innerHTML = `<span>${ic("users")} ${n} متسابق</span><span>${ic("ball")} ${games} مواجهة</span><span>${ic("trophy")} ${g > 1 ? (g === 2 ? "مجموعتين" : g + " مجموعات") : "دوري واحد"}</span>`;
        }
        sum.classList.toggle("bad", over);
    }
}

function tnParseNames(raw) {
    const out = [];
    String(raw || "").split(/[،,\n]+/).map(x => x.trim().replace(/\s+/g, " ").slice(0, 30)).filter(Boolean).forEach(x => { if (!out.includes(x)) out.push(x); });
    return out;
}

async function tnCreatePrivate() {
    if (!currentUser || !firebaseReady) return;
    const name = (document.getElementById("tnName").value || "").trim().replace(/\s+/g, " ").slice(0, 50);
    const names = tnParseNames(document.getElementById("tnPlayers").value);
    const dbl = document.getElementById("tnFormat").value !== "single";
    const gcount = parseInt(document.getElementById("tnGroups").value, 10) || 1;
    if (!name) return alert("اكتب اسم البطولة");
    if (names.length < 2) return alert("اكتب اسمين على الأقل");
    if (names.length > 12) return alert("الحد الأعلى 12 متسابق");
    if (gcount > 1 && names.length < gcount * 3) return alert(`نظام ${gcount} مجموعات يحتاج ${gcount * 3} متسابقين على الأقل (3 في كل مجموعة)`);
    const btn = document.getElementById("tnCreateBtn");
    btn.disabled = true;
    const ps = names.map(n => ({ name: n, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }));
    const groups = drawGroups(names, gcount);
    const data = {
        name: name,
        ownerUid: currentUser.uid,
        ownerName: ((currentUserDocData && currentUserDocData.name) || currentUser.displayName || "مستخدم").slice(0, 60),
        playersList: names,
        matches: tnSerialize(buildSchedule(ps, dbl, groups)),
        double: dbl,
        ...(groups ? { groups: groups } : {}),
        pts: TN_PTS[(document.getElementById("tnPts") || {}).value] || TN_PTS["3-1-0"],
        emoji: "🏆",
        pub: !!(document.getElementById("tnPubSw") && document.getElementById("tnPubSw").classList.contains("on")),
        status: "open",
        ...((document.getElementById("tnDesc") || {}).value ? { desc: document.getElementById("tnDesc").value.replace(/\s+/g, " ").trim().slice(0, 200) } : {}),
        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    };
    let id = null, lastErr = null;
    for (let i = 0; i < 3 && !id; i++) {
        const code = privGenCode();
        try { await privCol().doc(code).set(data); id = code; } catch (e) { lastErr = e; if (!e || e.code !== "permission-denied") break; }
    }
    btn.disabled = false;
    if (!id) return alert("ما انسوت البطولة: " + authErrAr(lastErr));
    document.getElementById("tnName").value = "";
    document.getElementById("tnPlayers").value = "";
    if (document.getElementById("tnDesc")) document.getElementById("tnDesc").value = "";
    if (document.getElementById("tnPts")) document.getElementById("tnPts").value = "3-1-0";
    const pubSw = document.getElementById("tnPubSw");
    if (pubSw) { pubSw.classList.remove("on"); pubSw.setAttribute("aria-checked", "false"); }
    tnPublicAt = 0;
    tnFormSync();
    goBackModal();
    setTimeout(() => tnOpenPrivate(id), 150);
}

function tnJoin() {
    const inp = document.getElementById("tnJoinCode");
    const id = ((inp && inp.value) || "").trim().toUpperCase();
    if (!/^[A-Z0-9]{8}$/.test(id)) return alert("الرمز 8 أحرف وأرقام");
    tnOpenPrivate(id);
}

function tnOpenPrivate(id, fromLink) {
    if (!firebaseReady || !firebaseDB) return;
    id = String(id || "").toUpperCase();
    if (privUnsub) { privUnsub(); privUnsub = null; }
    if (typeof pbClose === "function") pbClose();
    tn.mode = "private";
    tn.list = "private";
    tn.priv = id;
    tn.open = true;
    if (typeof navPush === "function") navPush();
    let first = true;
    privUnsub = privCol().doc(id).onSnapshot(doc => {
        if (!doc.exists) {
            if (first) roomToast("ما لقيت بطولة بهذا الرمز", "lock");
            tnForget(id);
            tnClosePrivate();
            return;
        }
        const d = doc.data();
        const h = tnHydrate(d.playersList, d.matches);
        privDoc = { id: id, name: d.name, ownerUid: d.ownerUid, ownerName: d.ownerName, double: d.double !== false, players: h.players, matches: h.matches,
            desc: d.desc || "", emoji: d.emoji || "", color: d.color || "", pts: d.pts || null, pub: !!d.pub, status: d.status || "open", createdAt: d.createdAt || null, groups: groupsValid(d.groups, h.players.map(p => p.name)) ? d.groups : null, ko: koValid(d.ko, h.players.map(p => p.name)) ? d.ko : null };
        if (first) {
            first = false;
            tn.pane = "stand";
            const joined = tnStore(TN_JOINED_KEY) || [];
            if (!joined.includes(id)) { joined.unshift(id); tnStore(TN_JOINED_KEY, joined.slice(0, 20)); }
            privJoined[id] = { name: d.name, ownerName: d.ownerName, ownerUid: d.ownerUid, n: (d.playersList || []).length };
        }
        renderTournamentsPage();
        if (activeModalId === "tnSetModal") privSetPaint();
    }, err => {
        roomToast("ما قدرت أفتح البطولة", "lock");
        tnClosePrivate();
    });
    if (!fromLink) renderTournamentsPage();
}
function tnForget(id) {
    tnStore(TN_JOINED_KEY, (tnStore(TN_JOINED_KEY) || []).filter(k => k !== id));
    delete privJoined[id];
}
function tnClosePrivate() { tnBack(); }

function privSave() {
    if (!privDoc || !currentUser || currentUser.uid !== privDoc.ownerUid) return;
    privCol().doc(privDoc.id).set({
        matches: tnSerialize(privDoc.matches),
        ko: privDoc.ko || firebase.firestore.FieldValue.delete(),
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true }).catch(err => alert("ما انحفظت النتيجة: " + authErrAr(err)));
}
async function privResetScores() {
    if (!privDoc || !await uiConfirm("نصفّر كل نتايج البطولة؟")) return;
    privDoc.matches.forEach(m => { m.s1 = ""; m.s2 = ""; });
    privDoc.ko = null;
    privSave();
    renderTournamentsPage();
    return true;
}
async function privDelete() {
    if (!privDoc || !await uiConfirm(`نحذف بطولة "${privDoc.name}" نهائياً؟`)) return;
    const id = privDoc.id;
    privCol().doc(id).delete().then(() => { tnForget(id); roomToast("انحذفت البطولة", "check-circle"); }).catch(err => alert("ما انحذفت: " + authErrAr(err)));
}
async function privShare() {
    if (!privDoc) return;
    const url = privUrl(privDoc.id);
    const text = `تابع بطولة "${privDoc.name}" على سجال النخبة\nالرمز: ${privDoc.id}\n${url}`;
    if (navigator.share) { try { await navigator.share({ title: privDoc.name, text: text, url: url }); } catch (e) {} return; }
    try { await navigator.clipboard.writeText(text); roomToast("اننسخ رابط البطولة", "check-circle"); }
    catch (e) { await uiPrompt("انسخ الرابط:", url); }
}

/* ===== إعدادات البطولة الخاصة (16 ديسمبر 2026، طلب محمد: "إعدادات البطولة وتخصيصها مثل التطبيقات الكبرى") =====
   صاحبها بس: الهوية (الاسم والوصف والشعار واللون)، نظام النقاط، عامة أو بالرمز، المتسابقين (تعديل الاسم والإضافة والحذف)،
   النظام (ذهاب وإياب والمجموعات وإعادة القرعة)، إنهاء البطولة، نسخة لموسم جديد، تصفير وحذف. */
/* ===== إعدادات البطولة الخاصة: قائمة رئيسية وكل صف يفتح صفحته (js/spages.js) ===== */
const TS_M = "tnSetModal";
const TN_COLOR_N = { blue: "أزرق", red: "أحمر", green: "أخضر", purple: "بنفسجي", gold: "ذهبي", cyan: "سماوي" };
let tnSet = null;   /* مسودة الصفحة المفتوحة قبل الحفظ */
let tsFmt = null;   /* مسودة النظام والقرعة */
function privIsOwner() { return !!(privDoc && currentUser && currentUser.uid === privDoc.ownerUid); }
function privOpenSettings(start) {
    if (!privIsOwner()) return;
    tsDraft();
    spOpen(TS_M, "tnSetBody", tsPage, typeof start === "string" ? start : "");
}
function tsDraft() {
    tnSet = { name: privDoc.name, desc: privDoc.desc || "", emoji: privDoc.emoji || "🏆", color: privDoc.color || "blue", pts: Object.assign({}, privDoc.pts || TN_PTS["3-1-0"]) };
    tsFmt = { dbl: !!privDoc.double, g: privDoc.groups ? privDoc.groups.length : 1 };
}
/* الصفحات اللي فيها كتابة ما تنعاد وهو يكتب (تحديث البطولة من السيرفر) إلا لو force */
function privSetPaint(force) {
    const c = spCur(TS_M);
    if (!force && c && ["identity", "player", "add", "duplicate"].indexOf(c.id) !== -1) return;
    spRefresh(TS_M);
}
function tsGo(p, a) {
    if (p === "identity" || p === "points") tsDraft();
    if (p === "format") tsFmt = { dbl: !!privDoc.double, g: privDoc.groups ? privDoc.groups.length : 1 };
    spGo(TS_M, p, a);
}
function tsInputs() {
    const n = document.getElementById("tsName"), d = document.getElementById("tsDesc");
    if (n) tnSet.name = n.value;
    if (d) tnSet.desc = d.value;
}
function tsPick(k, v) { tsInputs(); tnSet[k] = v; privSetPaint(true); }
function tsPts(key) { tnSet.pts = Object.assign({}, TN_PTS[key]); privSetPaint(); }
function tsStep(k, d) { tnSet.pts[k] = Math.max(k === "w" ? 1 : 0, Math.min(10, (tnSet.pts[k] | 0) + d)); privSetPaint(); }
function tsPtsNum(k, v) { tnSet.pts[k] = Math.max(0, Math.min(10, parseInt(v, 10) || 0)); }
function tsFmtSet(k, v) { tsFmt[k] = v; privSetPaint(); }
function tsFmtText(dbl, g) { return `${dbl ? "ذهاب وإياب" : "مواجهة وحدة"} · ${g > 1 ? (g === 2 ? "مجموعتين" : g + " مجموعات") : "دوري واحد"}`; }
function tsCopyCode() {
    const id = privDoc.id;
    (navigator.clipboard ? navigator.clipboard.writeText(id) : Promise.reject()).then(() => roomToast("انتسخ الرمز", "check-circle")).catch(() => alert("الرمز: " + id));
}

function tsPage(p, arg) {
    if (!privDoc || !privIsOwner()) return { title: "", html: "" };
    const names = privDoc.players.map(p => p.name);
    const played = tnPlayedCount(tnSerialize(privDoc.matches));
    const total = privDoc.matches.length;
    const gNow = privDoc.groups ? privDoc.groups.length : 1;
    const pts = privDoc.pts || TN_PTS["3-1-0"];
    const ended = privDoc.status === "ended";
    const champ = privChampion();
    const col = TN_COLORS[privDoc.color] || TN_COLORS.blue;
    const ptsTxt = p => `<bdi dir="ltr">${p.w} · ${p.d} · ${p.l}</bdi>`;

    if (p === "root") return { title: "إعدادات البطولة", html: `
<div class="ts-hero" style="--tnc:${col}">
<span class="ts-logo">${escapeHTML(privDoc.emoji || "🏆")}</span>
<b>${escapeHTML(privDoc.name)}</b>
<button type="button" class="ts-code" onclick="tsCopyCode()">الرمز <span dir="ltr">${escapeHTML(privDoc.id)}</span>${ic("copy")}</button>
<div class="ts-hstats"><span><b>${names.length}</b>متسابق</span><span><b dir="ltr">${played}/${total}</b>مواجهة</span><span><b>${ended ? "انتهت" : "جارية"}</b>الحالة</span></div>
</div>
${spSec(
    spRow({ ic: "image", tone: "purple", t: "الاسم والشعار", val: escapeHTML(privDoc.emoji || "🏆"), on: "tsGo('identity')" }) +
    spRow({ ic: "star", tone: "orange", t: "نظام النقاط", val: ptsTxt(pts), on: "tsGo('points')" }) +
    spRow({ ic: "share", tone: "green", t: "المشاركة", val: `<span dir="ltr">${escapeHTML(privDoc.id)}</span>`, on: "tsGo('visibility')" }), "البطولة")}
${spSec(
    spRow({ ic: "users", tone: "blue", t: "المتسابقين", val: names.length, on: "tsGo('players')" }) +
    spRow({ ic: "grid", tone: "teal", t: "النظام والقرعة", val: tsFmtText(!!privDoc.double, gNow), on: "tsGo('format')" }) +
    spRow({ ic: "crown", tone: "gold", t: "الأدوار الإقصائية", val: privDoc.ko ? "بدأت" : "ما بدأت", on: "tsGo('ko')" }), "المنافسة")}
${spSec(
    spRow({ ic: "flag", tone: "red", t: "حالة البطولة", val: ended ? "انتهت" : "جارية", on: "tsGo('status')" }) +
    spRow({ ic: "copy", tone: "gray", t: "موسم جديد", val: "", on: "tsGo('duplicate')" }), "الموسم")}
${spSec(
    spRow({ t: "تصفير النتائج", danger: true, on: "tsReset()" }) +
    spRow({ t: "حذف البطولة", danger: true, on: `spClose('${TS_M}');setTimeout(privDelete,250)` }))}` };

    if (p === "identity") return { title: "الاسم والشعار", act: { t: "حفظ", on: "tsSaveIdentity()" }, html: `
<div class="ts-hero sm" style="--tnc:${TN_COLORS[tnSet.color] || TN_COLORS.blue}"><span class="ts-logo">${escapeHTML(tnSet.emoji)}</span><b id="tsPrevName">${escapeHTML(tnSet.name || "بدون اسم")}</b></div>
${spField({ id: "tsName", label: "اسم البطولة", value: tnSet.name, max: 50 })}
${spField({ id: "tsDesc", label: "الوصف", value: tnSet.desc, max: 200, area: true, ph: "الجائزة، المكان، القوانين" })}
<section class="sp-sec"><h5>الشعار</h5><div class="ts-emojis">${TN_EMOJIS.map(e => `<button type="button" class="${tnSet.emoji === e ? "on" : ""}" onclick="tsPick('emoji', ${jsArg(e)})" aria-label="${e}">${e}</button>`).join("")}</div></section>
<section class="sp-sec"><h5>اللون</h5><div class="ts-colors">${Object.keys(TN_COLORS).map(k => `<button type="button" class="${tnSet.color === k ? "on" : ""}" style="--c:${TN_COLORS[k]}" onclick="tsPick('color','${k}')" aria-label="${TN_COLOR_N[k]}"><i></i><span>${TN_COLOR_N[k]}</span></button>`).join("")}</div></section>
${spButton("احفظ", "tsSaveIdentity()", "primary")}`.replace('id="tsName"', `id="tsName" oninput="document.getElementById('tsNameCnt').textContent=this.value.length+' / 50';document.getElementById('tsPrevName').textContent=this.value||'بدون اسم'"`) };

    if (p === "points") {
        const key = tnPtsKey(tnSet.pts);
        const step = (k, l) => `<div class="ts-step"><span>${l}</span><div><button type="button" onclick="tsStep('${k}',-1)" aria-label="أقل">−</button><b>${tnSet.pts[k]}</b><button type="button" onclick="tsStep('${k}',1)" aria-label="أكثر">+</button></div></div>`;
        return { title: "نظام النقاط", act: { t: "حفظ", on: "tsSavePoints()" }, html: `
${spSec(
    spPick(`المعتاد ${ptsTxt(TN_PTS["3-1-0"])}`, key === "3-1-0", "tsPts('3-1-0')") +
    spPick(`مخفّف ${ptsTxt(TN_PTS["2-1-0"])}`, key === "2-1-0", "tsPts('2-1-0')") +
    spPick(`بدون تعادل ${ptsTxt(TN_PTS["3-0-0"])}`, key === "3-0-0", "tsPts('3-0-0')"), "جاهز", "فوز · تعادل · خسارة")}
<section class="sp-sec"><h5>مخصص</h5><div class="sp-group ts-steps">${step("w", "الفوز")}${step("d", "التعادل")}${step("l", "الخسارة")}</div><p class="sp-foot">الترتيب يتحسب من جديد بالنظام الجديد، والنتايج ما تتغيّر.</p></section>
${spButton("احفظ", "tsSavePoints()", "primary")}` };
    }

    if (p === "visibility") return { title: "المشاركة", html: `
${spSec(
    spRow({ ic: "key", tone: "blue", t: "الرمز", val: `<span dir="ltr">${escapeHTML(privDoc.id)}</span>`, on: "tsCopyCode()" }) +
    spRow({ ic: "share", tone: "teal", t: "شارك رابط البطولة", on: "privShare()" }), "المشاركة", "النتايج يدخلها المنظم بس.")}` };

    if (p === "players") return { title: `المتسابقين (${names.length})`, html: `
${names.length < 12 ? spSec(spRow({ ic: "user-plus", tone: "blue", t: "أضف متسابق", on: "tsGo('add')" })) : ""}
${spSec(names.map(n => spRow({ t: escapeHTML(n), lead: `<span class="sp-ini">${escapeHTML(n.charAt(0))}</span>`,
    val: privDoc.groups ? "المجموعة " + escapeHTML((privDoc.groups.find(g => g.p.indexOf(n) !== -1) || {}).n || "") : "", on: `tsGo('player', ${jsArg(n)})` })).join(""), "", `${names.length} من 12. الإضافة والحذف يعيدون القرعة.`)}` };

    if (p === "player") {
        if (names.indexOf(arg) === -1) return { redirect: true };
        const mine = privDoc.matches.filter(m => m.p1.name === arg || m.p2.name === arg);
        return { title: arg, act: { t: "حفظ", on: `tsRename(${jsArg(arg)})` }, html: `
${spField({ id: "tsPName", label: "الاسم", value: arg, max: 30 })}
<p class="sp-foot">تغيير الاسم ما يمسح نتايجه.</p>
${spButton("احفظ الاسم", `tsRename(${jsArg(arg)})`, "primary")}
${spSec(spRow({ t: "المواجهات", val: mine.length }) + spRow({ t: "النقاط", val: (privDoc.players.find(x => x.name === arg) || {}).pts || 0 }))}
${spSec(spRow({ t: "احذف من البطولة", danger: true, on: `tsRemove(${jsArg(arg)})` }), "", "الحذف يعيد القرعة" + (played ? " ويمسح النتايج." : "."))}` };
    }

    if (p === "add") return { title: "أضف متسابق", act: { t: "إضافة", on: "tsAdd()" }, html: `
${spField({ id: "tsNewP", label: "اسم المتسابق", max: 30, ph: "الاسم" })}
<p class="sp-foot">الإضافة تعيد القرعة${played ? " وتمسح النتايج المسجلة" : ""}.</p>
${spButton("أضف", "tsAdd()", "primary")}` };

    if (p === "format") {
        const changed = tsFmt.dbl !== !!privDoc.double || tsFmt.g !== gNow;
        return { title: "النظام والقرعة", html: `
${spSec(spPick("ذهاب وإياب", tsFmt.dbl, "tsFmtSet('dbl', true)") + spPick("مواجهة وحدة", !tsFmt.dbl, "tsFmtSet('dbl', false)"), "المواجهات")}
${spSec([1, 2, 3, 4].map(g => spPick(g === 1 ? "دوري واحد" : g === 2 ? "مجموعتين" : g + " مجموعات", tsFmt.g === g, `tsFmtSet('g', ${g})`, "", g > 1 && names.length < g * 3 ? `يحتاج ${g * 3} متسابقين` : "", g > 1 && names.length < g * 3)).join(""), "المجموعات", "كل مجموعة 3 متسابقين على الأقل، والأول والثاني يتأهلون.")}
${spButton(changed ? "طبّق وأعد القرعة" : "أعد القرعة", "tsApplyFormat()", "primary")}
${played ? `<p class="sp-foot center">إعادة القرعة تمسح ${played} نتيجة مسجلة.</p>` : ""}` };
    }

    if (p === "ko") return { title: "الأدوار الإقصائية", html: `
<div class="ts-state">${ic("crown")}<b>${privDoc.ko ? "الأدوار الإقصائية شغالة" : "ما بدأت"}</b><span>${privDoc.ko ? "المواجهات تطلع مع مواجهات البطولة، والنهائي يحدد البطل." : privDoc.groups ? "يتأهل الأول والثاني من كل مجموعة بترتيب كأس العالم." : "المتأهلين من الترتيب الحالي، والأعلى يعدّي لو العدد فردي."}</span></div>
${privDoc.ko ? spSec(spRow({ t: "احذف الأدوار الإقصائية", danger: true, center: true, on: `spClose('${TS_M}');setTimeout(koDelete,250)` }))
    : spButton("ابدأ الأدوار الإقصائية", `spClose('${TS_M}');setTimeout(koStart,250)`, "primary")}` };

    if (p === "status") return { title: "حالة البطولة", html: `
<div class="ts-state ${ended ? "gold" : ""}">${ic(ended ? "trophy" : "flag")}<b>${ended ? "البطولة انتهت" : "البطولة جارية"}</b><span>${ended ? (champ ? "البطل: " + escapeHTML(champ) : "") : `${played} من ${total} مواجهة انلعبت`}</span></div>
${ended ? spButton("افتح البطولة من جديد", "privSetStatus('open')", "") : spButton("أنهِ البطولة وتوّج البطل", "privSetStatus('ended')", "primary")}
<p class="sp-foot center">${ended ? "ترجع البطولة جارية وتقدر تدخل نتايج." : "البطل يطلع فوق الترتيب للكل."}</p>` };

    if (p === "duplicate") return { title: "موسم جديد", act: { t: "إنشاء", on: "tsDuplicate()" }, html: `
${spField({ id: "tsDupName", label: "اسم البطولة الجديدة", value: (privDoc.name + " · موسم جديد").slice(0, 50), max: 50 })}
<p class="sp-foot">بطولة جديدة بنفس المتسابقين والنقاط والشعار والنظام، والنتايج من الصفر. هالبطولة تبقى زي ما هي.</p>
${spButton("أنشئ الموسم الجديد", "tsDuplicate()", "primary")}` };

    return { redirect: true };
}

function privWrite(fields, okMsg) {
    if (!privIsOwner()) return Promise.resolve(false);
    return privCol().doc(privDoc.id).set(Object.assign({}, fields, { updatedAt: firebase.firestore.FieldValue.serverTimestamp() }), { merge: true })
        .then(() => { if (okMsg) roomToast(okMsg, "check-circle"); return true; })
        .catch(err => { alert("ما انحفظ: " + authErrAr(err)); return false; });
}
async function tsSaveIdentity() {
    tsInputs();
    const name = String(tnSet.name || "").replace(/\s+/g, " ").trim().slice(0, 50);
    if (!name) return alert("اكتب اسم البطولة");
    const desc = String(tnSet.desc || "").replace(/\s+/g, " ").trim().slice(0, 200);
    const del = firebase.firestore.FieldValue.delete();
    if (await privWrite({ name: name, desc: desc || del, emoji: tnSet.emoji, color: tnSet.color === "blue" ? del : tnSet.color }, "انحفظ")) {
        Object.assign(privDoc, { name: name, desc: desc, emoji: tnSet.emoji, color: tnSet.color === "blue" ? null : tnSet.color });
        tnPublicAt = 0;
        spBack(TS_M);
    }
}
/* اسم قديم للتوافق */
function privSaveSettings() { return tsSaveIdentity(); }
async function tsSavePoints() {
    const pts = { w: tnSet.pts.w | 0, d: tnSet.pts.d | 0, l: tnSet.pts.l | 0 };
    if (pts.w <= pts.l) return alert("نقاط الفوز لازم أكثر من الخسارة");
    if (pts.d > pts.w) return alert("نقاط التعادل لازم ما تزيد عن الفوز");
    if (await privWrite({ pts: pts }, "انحفظ نظام النقاط")) { privDoc.pts = pts; spBack(TS_M); }
}
async function tsSetPub(v) {
    if (!!privDoc.pub === v) return;
    if (await privWrite({ pub: !!v }, v ? "البطولة صارت عامة" : "البطولة صارت بالرمز بس")) { privDoc.pub = !!v; tnPublicAt = 0; privSetPaint(); }
}
async function tsRename(old) {
    const v = spVal("tsPName");
    if (await privRenamePlayer(old, v)) spBack(TS_M);
}
async function tsAdd() {
    const v = spVal("tsNewP");
    if (await privAddPlayer(v)) spBack(TS_M);
}
async function tsRemove(name) {
    if (await privRemovePlayer(name)) spBack(TS_M);
}
async function tsApplyFormat() {
    if (await privRedraw(tsFmt.dbl, tsFmt.g)) spBack(TS_M);
}
async function tsReset() {
    if (await privResetScores()) setTimeout(privSetPaint, 300);
}
async function tsDuplicate() { return privDuplicate(spVal("tsDupName")); }

/* المتسابقين */
function privNameOk(name, except) {
    name = String(name || "").trim().replace(/\s+/g, " ").slice(0, 30);
    if (!name) return "";
    if (privDoc.players.some(p => p.name === name && p.name !== except)) { alert("فيه متسابق بنفس الاسم"); return ""; }
    return name;
}
async function privRenamePlayer(old, v) {
    if (!privDoc) return false;
    if (v === undefined) v = await uiPrompt(`الاسم الجديد بدل "${old}":`, old);
    if (v === null) return false;
    const name = privNameOk(v, old);
    if (!name) return false;
    if (name === old) return true;
    const p = privDoc.players.find(x => x.name === old);
    if (p) p.name = name;   /* المواجهات تشير لنفس الكائن */
    const sw = x => x === old ? name : x;
    const groups = privDoc.groups ? privDoc.groups.map(g => ({ n: g.n, p: g.p.map(sw) })) : null;
    const ko = privDoc.ko ? privDoc.ko.map(t => Object.assign({}, t, { a: sw(t.a), b: sw(t.b) })) : null;
    privDoc.groups = groups; privDoc.ko = ko;
    return privWrite({ playersList: privDoc.players.map(x => x.name), matches: tnSerialize(privDoc.matches), groups: groups || firebase.firestore.FieldValue.delete(), ko: ko || firebase.firestore.FieldValue.delete() }, "تغيّر الاسم");
}
function privHasResults() { return tnPlayedCount(tnSerialize(privDoc.matches)) > 0 || !!privDoc.ko; }
async function privRebuild(names, dbl, gcount, msg) {
    if (gcount > 1 && names.length < gcount * 3) gcount = 1;
    const ps = names.map(n => ({ name: n, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }));
    const groups = gcount > 1 ? drawGroups(names, gcount) : null;
    const ms = buildSchedule(ps, dbl, groups);
    const del = firebase.firestore.FieldValue.delete();
    return privWrite({ playersList: names, matches: tnSerialize(ms), double: !!dbl, groups: groups || del, ko: del, status: "open" }, msg);
}
async function privAddPlayer(v) {
    if (!privDoc) return false;
    if (privDoc.players.length >= 12) { alert("الحد الأعلى 12 متسابق"); return false; }
    if (v === undefined) v = await uiPrompt("اسم المتسابق الجديد:");
    if (v === null) return false;
    const name = privNameOk(v);
    if (!name) { if (!String(v || "").trim()) alert("اكتب الاسم"); return false; }
    if (privHasResults() && !await uiConfirm("فيه نتايج مسجلة، وإضافة متسابق تعيد القرعة وتمسحها. نكمل؟")) return false;
    return privRebuild(privDoc.players.map(p => p.name).concat([name]), privDoc.double, privDoc.groups ? privDoc.groups.length : 1, `انضاف ${name}`);
}
async function privRemovePlayer(name) {
    if (!privDoc) return false;
    if (privDoc.players.length <= 2) { alert("البطولة لازم فيها متسابقين على الأقل"); return false; }
    if (!await uiConfirm(`نحذف "${name}" من البطولة؟ ${privHasResults() ? "القرعة تنعاد والنتايج تنمسح." : "القرعة تنعاد."}`)) return false;
    return privRebuild(privDoc.players.map(p => p.name).filter(n => n !== name), privDoc.double, privDoc.groups ? privDoc.groups.length : 1, `انحذف ${name}`);
}
async function privRedraw(dbl, g) {
    if (!privDoc) return false;
    if (!await uiConfirm(`نعيد القرعة (${tsFmtText(dbl, g)})${privHasResults() ? " ونمسح النتايج" : ""}؟`, { ok: "أعد القرعة", danger: privHasResults() })) return false;
    return privRebuild(privDoc.players.map(p => p.name), dbl, g, "انعادت القرعة");
}
async function privSetStatus(st) {
    if (!privDoc) return;
    if (st === "ended") {
        const left = privDoc.matches.filter(m => m.s1 === "" || m.s2 === "" || m.s1 == null || m.s2 == null).length;
        if (!await uiConfirm(`ننهي البطولة${left ? ` (باقي ${left} مواجهة ما انلعبت)` : ""}؟ البطل يطلع فوق الترتيب للكل.`, { ok: "أنهِها", danger: false })) return;
    }
    if (await privWrite({ status: st === "ended" ? "ended" : "open" }, st === "ended" ? "انتهت البطولة 🏆" : "انفتحت البطولة")) privDoc.status = st === "ended" ? "ended" : "open";
    tnPublicAt = 0;
    setTimeout(privSetPaint, 300);
}
async function privDuplicate(v) {
    if (!privDoc || !currentUser) return;
    if (privOwned.length >= TN_PRIV_MAX_OWNED) return alert(`وصلت الحد (${TN_PRIV_MAX_OWNED} بطولات). احذف بطولة قديمة أول.`);
    if (v === undefined) v = await uiPrompt("اسم النسخة الجديدة:", (privDoc.name + " · موسم جديد").slice(0, 50));
    if (v === null) return;
    const name = String(v).replace(/\s+/g, " ").trim().slice(0, 50);
    if (!name) return alert("اكتب اسم البطولة");
    const names = privDoc.players.map(p => p.name);
    const gcount = privDoc.groups ? privDoc.groups.length : 1;
    const groups = gcount > 1 ? drawGroups(names, gcount) : null;
    const ps = names.map(n => ({ name: n, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }));
    const data = {
        name: name, ownerUid: currentUser.uid, ownerName: privDoc.ownerName || "مستخدم",
        playersList: names, matches: tnSerialize(buildSchedule(ps, privDoc.double, groups)), double: !!privDoc.double,
        ...(groups ? { groups: groups } : {}),
        pts: privDoc.pts || TN_PTS["3-1-0"], emoji: privDoc.emoji || "🏆", pub: !!privDoc.pub, status: "open",
        ...(privDoc.color ? { color: privDoc.color } : {}), ...(privDoc.desc ? { desc: privDoc.desc } : {}),
        createdAt: firebase.firestore.FieldValue.serverTimestamp(), updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    };
    let id = null, lastErr = null;
    for (let i = 0; i < 3 && !id; i++) {
        const code = privGenCode();
        try { await privCol().doc(code).set(data); id = code; } catch (e) { lastErr = e; if (!e || e.code !== "permission-denied") break; }
    }
    if (!id) return alert("ما انسوت النسخة: " + authErrAr(lastErr));
    spClose(TS_M);
    setTimeout(() => tnOpenPrivate(id), 300);
    roomToast("انسوت النسخة الجديدة", "check-circle");
}
function privUnfollow() {
    if (!privDoc) return;
    const id = privDoc.id;
    tnForget(id);
    roomToast("ألغيت المتابعة", "check-circle");
    tnBack();
}
