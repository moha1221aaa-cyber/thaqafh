/* الحساب: الصفحة، الإعدادات، الصورة، الدخول والتسجيل، ربط المتسابق بحساب */

/* الإيميل (المرحلة 2، 26 أكتوبر 2026): كان في users/<uid> و predictions، وأي زائر يقدر يقرا إيميلات الكل من القاعدة.
   الحين في contacts/<uid> (صاحبه والمنظم بس يقرون)، وصاحبه يكتبه أول ما يدخل */
let contactsCache = null, contactsLoading = null, contactSaved = "";
function saveMyContact() {
    if (!firebaseDB || !currentUser || !currentUser.email || contactSaved === currentUser.uid) return;
    contactSaved = currentUser.uid;
    firebaseDB.collection("contacts").doc(currentUser.uid).set({ email: currentUser.email }, { merge: true }).catch(() => { contactSaved = ""; });
}
/* المنظم بس: إيميلات الكل (لربط المتسابقين وملفاتهم) */
function ensureContacts(onReady) {
    if (!isAdmin || !firebaseDB) return null;
    if (contactsCache) return contactsCache;
    if (!contactsLoading) contactsLoading = firebaseDB.collection("contacts").get().then(snap => {
        const m = {}; snap.forEach(d => { m[d.id] = (d.data() || {}).email || ""; });
        contactsCache = m;
    }).catch(() => { contactsLoading = null; });
    if (onReady) contactsLoading.then(() => { if (contactsCache) onReady(); });
    return null;
}
function emailOf(uid) {
    if (currentUser && uid === currentUser.uid) return currentUser.email || "";
    return (contactsCache && contactsCache[uid]) || "";
}

function listenToUserProfileDoc(uid) {
if(!firebaseDB) return;
if(userProfileDocListener) userProfileDocListener();
saveMyContact();

userProfileDocListener = firebaseDB.collection("users").doc(uid).onSnapshot(doc => {
if(doc.exists) {
currentUserDocData = thumbUser(doc.data());
} else {
currentUserDocData = { name: currentUser.displayName || "مستخدم جديد" };
}
renderFullAccountPage();
if (activeModalId === "settingsModal") acPaintSettings();
});
}

/* ===== تبويب الحساب (16 ديسمبر 2026، طلب محمد: "تبويب الحساب فاضي، أبيه مثل التطبيقات الكبرى") =====
   المسجّل: البطاقة (الصورة والاسم والنبذة والتصنيف المفضل وتاريخ الانضمام)، أرقامي، مسيرتي في البطولة لو حسابي مربوط بمتسابق،
   بطولاتي، الأوسمة، واختصارات. الضيف: دخول وتسجيل بتبويبين ومزايا الحساب. والإعدادات (openSettingsModal) صفحة كاملة بأقسام. */
const AC_FAV_CATS = ["جغرافيا", "تاريخ", "علوم", "رياضة", "دين", "لغة عربية", "أدب", "فن وإعلام", "تقنية", "ثقافة عامة"];
const AC_BIO_MAX = 160;
let acAuthMode = "login";
let acRefreshT = 0;
function acRefreshSoon() {
    if (acRefreshT) return;
    acRefreshT = setTimeout(() => {
        acRefreshT = 0;
        const sec = document.getElementById("accountTab");
        if (sec && sec.classList.contains("active")) renderFullAccountPage();
        if (activeModalId === "settingsModal") acPaintSettings();
    }, 120);
}

function acName() { return (currentUserDocData && currentUserDocData.name) || (currentUser && currentUser.displayName) || "مستخدم"; }
function acAvatar(name, photo) {
    return photo || `https://ui-avatars.com/api/?name=${encodeURIComponent(String(name || "م").charAt(0))}&background=2563eb&color=fff&bold=true`;
}
function acJoinedText() {
    let t = 0;
    const c = currentUserDocData && currentUserDocData.createdAt;
    if (c && c.toMillis) t = c.toMillis();
    if (!t && currentUser && currentUser.metadata && currentUser.metadata.creationTime) t = Date.parse(currentUser.metadata.creationTime) || 0;
    if (!t) return "";
    try { return new Date(t).toLocaleDateString("ar-SA-u-ca-gregory-nu-latn", { year: "numeric", month: "long" }); } catch (e) { return ""; }
}
/* المتسابق المربوط بحسابي في البطولة الرئيسية */
function acLinkedPlayer() {
    if (!currentUser || typeof playerLinks === "undefined") return null;
    const name = Object.keys(playerLinks || {}).find(n => playerLinks[n] === currentUser.uid);
    if (!name) return null;
    try { tableStats(); } catch (e) {}
    const i = players.findIndex(p => p.name === name);
    if (i === -1) return null;
    const p = players[i];
    const mine = matches.filter(m => m.p1.name === name || m.p2.name === name);
    const done = mine.filter(m => m.s1 !== "" && m.s2 !== "" && m.s1 != null && m.s2 != null);
    const next = mine.filter(m => !(m.s1 !== "" && m.s2 !== "" && m.s1 != null && m.s2 != null)).sort((a, b) => a.round - b.round)[0] || null;
    return { name, p, rank: i + 1, total: players.length, played: done.length, left: mine.length - done.length, next };
}
/* أرقامي في الموسم: من البطولات العامة بس (js/pubtn.js) */
function acSeason() {
    if (!currentUser || typeof pbMySeason !== "function") return { rank: 0, p: 0, w: 0, d: 0, l: 0, gp: 0, t: 0, tn: 0 };
    if (typeof pbListen === "function") pbListen();
    return pbMySeason(currentUser.uid);
}
function acMonth() {
    if (!currentUser || typeof pbMyMonth !== "function") return { p: { rank: 0, p: 0, tn: 0, w: 0, d: 0, l: 0, gp: 0, t: 0, ok: false }, o: { rank: 0, p: 0, tn: 0, m: 0, cp: 0 } };
    return pbMyMonth(currentUser.uid);
}
function acPublic() {
    return currentUser && typeof pbMine === "function" ? pbMine(currentUser.uid) : { reg: [], live: [], ended: [], owned: [] };
}
function acTournaments() {
    if (typeof privListUid !== "undefined" && currentUser && privListUid !== currentUser.uid) { privListUid = currentUser.uid; try { loadPrivateLists(); } catch (e) {} }
    const owned = typeof privOwned !== "undefined" ? privOwned : [];
    const joined = typeof privJoined !== "undefined" ? Object.keys(privJoined).filter(id => !owned.some(o => o.id === id)).map(id => Object.assign({ id }, privJoined[id])) : [];
    return { owned, joined };
}

/* الأوسمة: تنحسب من بياناتك (ما تنحفظ)، ولكل وسام تقدّم (كم وصلت من الهدف) */
function acBadges(lp, se, pb) {
    const u = currentUserDocData || {};
    const played = pb.reg.length + pb.live.length + pb.ended.length;
    return [
        { ic: "camera", t: "وجه معروف", d: "حط صورة شخصية", cur: u.photoURL ? 1 : 0, goal: 1 },
        { ic: "pencil", t: "عرّف بنفسك", d: "اكتب نبذة في ملفك", cur: u.bio && u.bio.trim() ? 1 : 0, goal: 1 },
        { ic: "user-plus", t: "أول مشاركة", d: "سجّل في بطولة عامة", cur: Math.min(played, 1), goal: 1 },
        { ic: "users", t: "متسابق دائم", d: "شارك في 5 بطولات", cur: Math.min(played, 5), goal: 5 },
        { ic: "check-circle", t: "أول فوز", d: "اكسب مواجهة", cur: Math.min(se.w, 1), goal: 1 },
        { ic: "zap", t: "لا يُقهر", d: "10 انتصارات", cur: Math.min(se.w, 10), goal: 10 },
        { ic: "crown", t: "البطل", d: "اكسب بطولة", cur: Math.min(se.t, 1), goal: 1 },
        { ic: "medal", t: "صاحب الألقاب", d: "اكسب 3 بطولات", cur: Math.min(se.t, 3), goal: 3 },
        { ic: "trophy", t: "منظم", d: "نظّم بطولة عامة", cur: Math.min(pb.owned.length, 1), goal: 1 },
        { ic: "star", t: "منظم محترف", d: "نظّم 5 بطولات", cur: Math.min(pb.owned.length, 5), goal: 5 },
        { ic: "chart", t: "نخبة الشهر", d: "ادخل أفضل 3 في المتسابقين", cur: se.mrank >= 1 && se.mrank <= 3 ? 1 : 0, goal: 1 },
        { ic: "rocket", t: "منظم الشهر", d: "تصدّر ترتيب المنظمين", cur: se.orank === 1 ? 1 : 0, goal: 1 },
        { ic: "verified", t: "متسابق رسمي", d: "شارك في البطولة الرسمية", cur: lp ? 1 : 0, goal: 1 }
    ].map(b => Object.assign(b, { on: b.cur >= b.goal }));
}

function acGuestHTML() {
    const reg = acAuthMode === "register";
    return `
<div class="ac-guest">
<div class="ac-guest-hero">
<img src="logo.png" alt="" class="ac-guest-logo">
<h2>${reg ? "أنشئ حسابك" : "سجّل دخولك"}</h2>
<p>${reg ? "حساب واحد لكل شي في سجال النخبة" : "كمّل من وين وقفت"}</p>
</div>
<div class="tn-seg ac-auth-seg" role="tablist">
<button type="button" class="${reg ? "" : "active"}" onclick="acSetAuth('login')">تسجيل الدخول</button>
<button type="button" class="${reg ? "active" : ""}" onclick="acSetAuth('register')">حساب جديد</button>
</div>
<div class="account-box ac-auth">
${reg ? `<label class="ac-lbl">الاسم<input type="text" id="registerName" maxlength="40" autocomplete="name" placeholder="اسمك اللي يطلع للناس"></label>` : ""}
<label class="ac-lbl">البريد الإلكتروني<input type="email" id="loginEmail" dir="ltr" autocomplete="email" placeholder="name@example.com"></label>
<label class="ac-lbl">كلمة المرور<span class="ac-pass"><input type="password" id="loginPassword" dir="ltr" autocomplete="${reg ? "new-password" : "current-password"}" placeholder="${reg ? "6 أحرف أو أكثر" : "••••••••"}" onkeydown="if(event.key==='Enter')${reg ? "handleRegister" : "handleLogin"}()"><button type="button" onclick="acTogglePass(this)" aria-label="إظهار كلمة المرور">${ic("eye")}</button></span></label>
<button type="button" class="ac-primary" onclick="${reg ? "handleRegister" : "handleLogin"}()">${reg ? "إنشاء الحساب" : "دخول"}</button>
${reg ? `<p class="ac-terms">بإنشاء الحساب توافق على <a href="#" onclick="event.preventDefault();openInfoPage('privacy')">سياسة الخصوصية</a></p>` : `<button type="button" id="forgotPassBtn" class="forgot-pass-btn" onclick="handleForgotPassword()">نسيت كلمة المرور؟</button>`}
</div>
<div class="ac-perks">
<div>${ic("globe")}<span><b>البطولات العامة</b><small>سجّل في بطولات الناس ونافس على الموسم</small></span></div>
<div>${ic("trophy")}<span><b>نظّم بطولتك</b><small>قوالب جاهزة أو خصّصها كاملة</small></span></div>
<div>${ic("mic")}<span><b>البث المباشر</b><small>شارك بالمايك والجرس</small></span></div>
</div>
<button type="button" class="ac-ghost" onclick="openSettingsModal()">${ic("settings")} الإعدادات</button>
</div>`;
}
function acSetAuth(m) { acAuthMode = m === "register" ? "register" : "login"; renderFullAccountPage(); }
function acTogglePass(btn) {
    const inp = btn.parentNode.querySelector("input");
    if (!inp) return;
    inp.type = inp.type === "password" ? "text" : "password";
    btn.classList.toggle("on", inp.type === "text");
}

/* ===== تبويب الحساب: ملف مثل التطبيقات (رأس، أرقام، زرين، وتبويبات داخلية). الأرقام من البطولات العامة ===== */
let acTab = "overview";
function acSetTab(t) { acTab = t; renderFullAccountPage(); }
function acCount(v, l, on) { return `<button type="button" class="pf-count" ${on ? `onclick="${on}"` : "disabled"}><b>${v}</b><span>${l}</span></button>`; }

function renderFullAccountPage() {
    const container = document.getElementById("fullAccountView");
    if (!container) return;
    /* الضيف: ما نعيد الرسم لو نفس النموذج معروض (عشان اللي يكتبه ما ينمسح) */
    /* المسجّل قبل: لين يرجع تسجيل دخوله نعرض انتظار بدل نموذج الدخول (كان يطلع لحظة كأنه طالع من حسابه) */
    if (!currentUser && typeof authPending === "function" && authPending()) {
        if (container.dataset.mode !== "wait") { container.dataset.mode = "wait"; container.innerHTML = `<div class="auth-wait" aria-busy="true"><span></span><span></span><span></span></div>`; }
        return;
    }
    if (!currentUser) {
        const mode = "guest-" + acAuthMode;
        if (container.dataset.mode === mode && container.querySelector(".ac-guest")) return;
        container.dataset.mode = mode;
        container.innerHTML = acGuestHTML();
        return;
    }
    container.dataset.mode = "user";

    const u = currentUserDocData || {};
    const name = acName();
    const lp = acLinkedPlayer(), se = acSeason(), mo = acMonth(), pb = acPublic(), tr = acTournaments();
    se.mrank = mo.p.rank; se.orank = mo.o.rank;
    const badges = acBadges(lp, se, pb), got = badges.filter(b => b.on).length;
    const nTn = pb.reg.length + pb.live.length + pb.ended.length;
    const joined = acJoinedText();
    const role = isAdmin ? `<span class="pf-role gold">${ic("crown")}منظم المنصة</span>` : se.t ? `<span class="pf-role gold">${ic("crown")}بطل</span>` : nTn ? `<span class="pf-role">${ic("verified")}متسابق</span>` : "";
    const tabs = [["overview", "نظرة عامة"], ["tournaments", "بطولاتي"], ["badges", "الأوسمة"]];
    if (!tabs.some(t => t[0] === acTab)) acTab = "overview";

    container.innerHTML = `
<div class="pf">
<div class="pf-head">
<div class="pf-cover"></div>
<button type="button" class="pf-gear" onclick="openSettingsModal()" aria-label="الإعدادات">${ic("settings")}</button>
<div class="pf-id">
<button type="button" class="pf-av" onclick="openSettingsModal('profile')" aria-label="ملفك"><img loading="lazy" decoding="async" src="${safeSrc(acAvatar(name, u.photoURL))}" alt=""></button>
<div class="pf-counts">
${acCount(mo.p.gp ? mo.p.p + "%" : "—", "فوز الشهر", "seasonOpen('players')")}
${acCount(mo.p.rank ? mo.p.rank : "—", "المركز", "seasonOpen('players')")}
${acCount(nTn, "بطولة", "acSetTab('tournaments')")}
</div>
</div>
<div class="pf-name"><h2>${escapeHTML(name)}</h2>${role}</div>
${u.bio && u.bio.trim() ? `<p class="pf-bio">${escapeHTML(u.bio)}</p>` : ""}
<div class="pf-meta">${u.fav ? `<span>${ic("book")}${escapeHTML(u.fav)}</span>` : ""}${joined ? `<span>${ic("calendar")}انضم ${escapeHTML(joined)}</span>` : ""}</div>
<div class="pf-actions">
<button type="button" onclick="openSettingsModal('profile')">تعديل الملف</button>
<button type="button" onclick="acShareProfile()">مشاركة الملف</button>
</div>
</div>
<nav class="pf-tabs" role="tablist">${tabs.map(t => `<button type="button" role="tab" class="${acTab === t[0] ? "on" : ""}" aria-selected="${acTab === t[0]}" onclick="acSetTab('${t[0]}')">${t[1]}${t[0] === "badges" ? ` <small><bdi dir="ltr">${got}/${badges.length}</bdi></small>` : ""}</button>`).join("")}</nav>
<div class="pf-body">${acTab === "tournaments" ? acTabTournaments(pb, tr) : acTab === "badges" ? acTabBadges(badges, got) : acTabOverview(lp, se, pb, mo)}</div>
</div>`;
}

function acPbRow(t, note) {
    return `<button type="button" class="pf-tn" onclick="acOpenPublic(${jsArg(t.id)})">
<span class="pf-tn-e">${escapeHTML(t.emoji || "🏆")}</span>
<span class="pf-tn-b"><b>${escapeHTML(t.name)}</b><small>${note}</small></span>
<span class="sp-chev">${ic("chevron-right")}</span></button>`;
}
function acPbNote(t) {
    const me = currentUser ? currentUser.uid : "";
    const own = t.ownerUid === me ? "أنت المنظم · " : "";
    if (t.phase === "reg") return `${own}تنتظر متسابقين · <bdi dir="ltr">${t.entries.length}/${t.max}</bdi>${t.startAt ? " · " + escapeHTML(pbDateText(t.startAt)) : ""}`;
    if (t.phase === "live") return `${own}جارية · <bdi dir="ltr">${pbPlayed(t)}/${pbTotal(t)}</bdi> مواجهة`;
    return `${own}${t.champ ? (t.champ.uid === me ? "🏆 أنت البطل" : "البطل " + escapeHTML(t.champ.n)) : "انتهت"}`;
}

function acTabOverview(lp, se, pb, mo) {
    const wr = se.gp ? Math.round(se.w / se.gp * 100) : 0;
    const mp = mo.p, mon = typeof pbMonthName === "function" ? pbMonthName(pbMonthNow()) : "";
    const month = mp.gp || mo.o.m ? `
<article class="pf-card">
<div class="pf-card-h"><h4>موسم ${escapeHTML(mon)}</h4><button type="button" onclick="seasonOpen('players')">الترتيب</button></div>
${mp.gp ? `<div class="pf-rank"><b>${mp.rank ? "#" + mp.rank : "—"}</b><span>بين المتسابقين<br><em><bdi dir="ltr">${mp.p}%</bdi> فوز · ${mp.gp} مواجهة · ${mp.w} فوز · ${mp.d} تعادل · ${mp.l} خسارة${mp.ok ? "" : ` · العب ${PB_MIN_GP - mp.gp} وتدخل الترتيب`}</em></span></div>` : ""}
${mo.o.m ? `<div class="pf-rank org"><b>#${mo.o.rank}</b><span>بين المنظمين<br><em>${mo.o.m} مواجهة انلعبت · اكتمال <bdi dir="ltr">${mo.o.cp}%</bdi> · ${mo.o.tn} بطولة</em></span></div>` : ""}
<p class="pf-note">ينتهي بعد ${pbDaysLeft()} يوم ويبدأ موسم جديد</p>
</article>` : `
<article class="pf-card pf-empty">
${ic("crown")}<b>موسم ${escapeHTML(mon)} ينتظرك</b><span>شارك في بطولة عامة أو نظّم وحدة، وتدخل ترتيب الشهر</span>
<button type="button" onclick="acGoTournaments(false)">تصفّح البطولات</button>
</article>`;
    const season = se.gp || se.tn ? `
<article class="pf-card">
<div class="pf-card-h"><h4>مسيرتي</h4></div>
<div class="pf-wdl"><span class="w"><b>${se.w}</b>فوز</span><span class="d"><b>${se.d}</b>تعادل</span><span class="l"><b>${se.l}</b>خسارة</span></div>
<div class="pf-kpis">
<div><b>${se.t}</b><span>لقب</span></div>
<div><b>${se.tn}</b><span>بطولة</span></div>
<div><b>${se.gp ? wr + "%" : "—"}</b><span>نسبة الفوز</span></div>
<div><b>${pb.owned.length}</b><span>نظّمت</span></div>
</div>
${se.gp ? `<div class="pf-bar" aria-label="نسبة الفوز ${wr}%"><i style="width:${wr}%"></i></div>` : ""}
</article>` : "";
    const waiting = pb.reg.concat(pb.live).slice(0, 4);
    const up = waiting.length ? `
<article class="pf-card">
<div class="pf-card-h"><h4>بطولاتي الحالية</h4><button type="button" onclick="acSetTab('tournaments')">الكل</button></div>
<div class="pf-list flat">${waiting.map(t => acPbRow(t, acPbNote(t))).join("")}</div>
</article>` : "";
    const career = lp ? `
<article class="pf-card">
<div class="pf-card-h"><h4>${escapeHTML(ELITE_TITLE)}</h4><button type="button" onclick="openUserProfile(${jsArg(currentUser.uid)}, ${jsArg(lp.name)})">التفاصيل</button></div>
<div class="pf-rank"><b>#${lp.rank}</b><span>من ${lp.total} متسابق<br><em>${lp.p.pts} نقطة · ${lp.played} مواجهة</em></span></div>
<div class="pf-wdl"><span class="w"><b>${lp.p.w}</b>فوز</span><span class="d"><b>${lp.p.d}</b>تعادل</span><span class="l"><b>${lp.p.l}</b>خسارة</span></div>
${lp.next ? `<div class="pf-next">${ic("alarm")}<span>مواجهتك الجاية<b>ضد ${escapeHTML(lp.next.p1.name === lp.name ? lp.next.p2.name : lp.next.p1.name)} · الجولة ${lp.next.round}</b></span></div>` : ""}
</article>` : "";
    return month + up + season + career;
}

function acTabTournaments(pb, tr) {
    const me = currentUser ? currentUser.uid : "";
    const part = pb.reg.concat(pb.live, pb.ended).filter(t => t.ownerUid !== me);
    const owned = pb.owned.slice().sort((a, b) => ["reg", "live", "ended"].indexOf(a.phase) - ["reg", "live", "ended"].indexOf(b.phase));
    const prow = (o, mine) => `<button type="button" class="pf-tn" onclick="acOpenTournament(${jsArg(o.id)})">
<span class="pf-tn-e">${escapeHTML(o.emoji || "🔒")}</span>
<span class="pf-tn-b"><b>${escapeHTML(o.name)}</b><small>${mine ? "خاصة · أنت المنظم" : "خاصة · " + escapeHTML(o.ownerName || "-")}${o.total ? ` · <bdi dir="ltr">${o.played || 0}/${o.total}</bdi> مواجهة` : ""}</small></span>
<span class="sp-chev">${ic("chevron-right")}</span></button>`;
    if (!part.length && !owned.length && !tr.owned.length && !tr.joined.length) return `
<article class="pf-card pf-empty">${ic("trophy")}<b>ما عندك بطولات</b><span>سجّل في بطولة عامة أو نظّم وحدة</span>
<button type="button" onclick="acGoTournaments(false)">تصفّح البطولات</button></article>
<button type="button" class="pf-add" onclick="acGoTournaments(true)">${ic("plus")}نظّم بطولة عامة</button>`;
    return `
${part.length ? `<h5 class="pf-h">أشارك فيها (${part.length})</h5><div class="pf-list">${part.map(t => acPbRow(t, acPbNote(t))).join("")}</div>` : ""}
${owned.length ? `<h5 class="pf-h">نظّمتها (${owned.length})</h5><div class="pf-list">${owned.map(t => acPbRow(t, acPbNote(t))).join("")}</div>` : ""}
<button type="button" class="pf-add" onclick="acGoTournaments(true)">${ic("plus")}نظّم بطولة عامة</button>
${tr.owned.length || tr.joined.length ? `<h5 class="pf-h">الخاصة (${tr.owned.length + tr.joined.length})</h5><div class="pf-list">${tr.owned.map(o => prow(o, true)).join("")}${tr.joined.map(o => prow(o, false)).join("")}</div>` : ""}`;
}

function acTabBadges(badges, got) {
    return `
<div class="pf-bsum"><b>${got}</b><span>من ${badges.length} وسام</span><div class="pf-bar"><i style="width:${Math.round(got / badges.length * 100)}%"></i></div></div>
<div class="pf-badges">${badges.map(b => `<div class="pf-badge ${b.on ? "on" : ""}">
<span class="pf-badge-ic">${ic(b.ic)}</span><b>${escapeHTML(b.t)}</b><small>${escapeHTML(b.d)}</small>
${b.goal > 1 && !b.on ? `<div class="pf-bar sm"><i style="width:${Math.round(b.cur / b.goal * 100)}%"></i></div><em><bdi dir="ltr">${b.cur} / ${b.goal}</bdi></em>` : b.on ? `<em class="ok">${ic("check")}حصلته</em>` : ""}
</div>`).join("")}</div>`;
}

function acGoTournaments(create) {
    showTab(null, "tournaments");
    if (typeof tn !== "undefined" && tn.open) tnBack();
    if (typeof tnSetList === "function") tnSetList("public");
    if (create && typeof pbOpenCreate === "function") setTimeout(pbOpenCreate, 200);
    window.scrollTo(0, 0);
}
function acOpenTournament(id) {
    showTab(null, "tournaments");
    setTimeout(() => tnOpenPrivate(id), 60);
}
function acOpenPublic(id) {
    showTab(null, "tournaments");
    setTimeout(() => pbOpen(id), 60);
}
async function acShareProfile() {
    const name = acName(), lp = acLinkedPlayer(), se = acSeason();
    const lines = [`${name} على سجال النخبة`];
    const mo = acMonth();
    if (mo.p.rank) lines.push(`المركز ${mo.p.rank} في موسم ${pbMonthName(pbMonthNow())} (نسبة الفوز ${mo.p.p}%)`);
    if (se.gp) lines.push(`${se.w} فوز${se.t ? " و " + se.t + " لقب" : ""} في البطولات`);
    if (lp) lines.push(`المركز ${lp.rank} في ${ELITE_TITLE} (${lp.p.pts} نقطة)`);
    lines.push("https://sijal.feekaro.com/");
    const text = lines.join("\n");
    if (navigator.share) { try { await navigator.share({ title: name, text: text }); } catch (e) {} return; }
    try { await navigator.clipboard.writeText(text); roomToast("انتسخ ملفك", "check-circle"); } catch (e) { window.open("https://wa.me/?text=" + encodeURIComponent(text), "_blank"); }
}
function acSaveUser(fields, msg) {
    if (!currentUser || !firebaseDB) return Promise.resolve(false);
    return firebaseDB.collection("users").doc(currentUser.uid).set(Object.assign({}, fields, { updatedAt: firebase.firestore.FieldValue.serverTimestamp() }), { merge: true })
        .then(() => { if (msg) roomToast(msg, "check-circle"); return true; })
        .catch(err => { alert("ما انحفظ: " + authErrAr(err)); return false; });
}

/* ===== الإعدادات: قائمة رئيسية وكل صف يفتح صفحته ===== */
const ST_M = "settingsModal";
function openSettingsModal(start) {
    if (start === "notif" || start === "look" || start === "sound" || start === "profile" || start === "security" || start === "data" || start === "about") {
        if (start !== "look" && start !== "sound" && start !== "notif" && start !== "about" && !currentUser) start = "";
    } else start = "";
    spOpen(ST_M, "settingsModalBody", acSettingsPage, start);
}
function acPaintSettings(force) {
    const c = spCur(ST_M);
    if (!force && c && ["name", "bio", "password", "delete"].indexOf(c.id) !== -1) return;
    spRefresh(ST_M);
}
function stGo(p, a) { spGo(ST_M, p, a); }
function stFlip(k) { prefSet(k, !prefGet(k)); acPaintSettings(); }
function stSet(k, v) { prefSet(k, v); acPaintSettings(); }

function acSettingsPage(p, arg) {
    const signed = !!currentUser;
    const u = currentUserDocData || {};
    const voice = typeof bcVoiceOn !== "undefined" ? bcVoiceOn : true;
    const notif = typeof notifOn === "function" && notifOn();
    const ver = (typeof APP_VERSION !== "undefined" && APP_VERSION) || "";
    const acc = PREF_ACCENTS[prefGet("accent")] || PREF_ACCENTS.blue;
    const sw = (c, c2) => `<span class="sp-swatch" style="--c:${c};--c2:${c2 || c}"></span>`;
    const needSign = ["profile", "name", "bio", "fav", "security", "password", "delete"];
    if (!signed && needSign.indexOf(p) !== -1) return { redirect: true };

    if (p === "root") return { title: "الإعدادات", html: `
${signed ? `<button type="button" class="sp-me" onclick="stGo('profile')">
<img src="${safeSrc(acAvatar(acName(), u.photoURL))}" alt="">
<span><b>${escapeHTML(acName())}</b><small>الاسم والصورة والنبذة</small></span><span class="sp-chev">${ic("chevron-right")}</span></button>`
: `<div class="sp-signin">${ic("user")}<span><b>سجّل دخولك</b><small>عشان تعدّل ملفك وتشارك في البطولات</small></span><button type="button" onclick="spClose('${ST_M}');setTimeout(()=>showTab(null,'accountTab'),250)">دخول</button></div>`}
${spSec(
    spRow({ ic: "palette", tone: "purple", t: "المظهر", val: escapeHTML(acc.n), on: "stGo('look')" }) +
    spRow({ ic: "volume-2", tone: "orange", t: "البث والصوت", val: voice ? "المذيع شغال" : "المذيع مقفل", on: "stGo('sound')" }) +
    spRow({ ic: "bell", tone: "red", t: "الإشعارات", val: notif ? "مفعّلة" : "مقفلة", on: "stGo('notif')" }))}
${signed ? spSec(
    spRow({ ic: "shield", tone: "green", t: "الحساب والأمان", val: "", on: "stGo('security')" }) +
    spRow({ ic: "lock", tone: "blue", t: "الخصوصية والبيانات", on: "stGo('data')" })) : spSec(spRow({ ic: "lock", tone: "blue", t: "الخصوصية والبيانات", on: "stGo('data')" }))}
${spSec(
    spRow({ ic: "info", tone: "gray", t: "عن سجال النخبة", on: "stGo('about')" }) +
    spRow({ ic: "share", tone: "teal", t: "ادعُ ربعك", on: "shareSite()" }))}
${signed ? spSec(spRow({ t: "تسجيل الخروج", danger: true, center: true, on: "spClose('" + ST_M + "');setTimeout(handleLogout,250)" })) : ""}
<p class="sp-ver">SIJAL ELITE${ver ? " · " + escapeHTML(ver) : ""}</p>` };

    if (p === "profile") return { title: "الملف الشخصي", html: `
<div class="sp-avatar">
<button type="button" onclick="triggerProfilePhotoUpload()" aria-label="غيّر الصورة"><img src="${safeSrc(acAvatar(acName(), u.photoURL))}" alt=""><span>${ic("camera")}</span></button>
<div><button type="button" class="sp-link" onclick="triggerProfilePhotoUpload()">${u.photoURL ? "غيّر الصورة" : "أضف صورة"}</button>${u.photoURL ? `<button type="button" class="sp-link danger" onclick="removeProfilePhoto()">احذفها</button>` : ""}</div>
</div>
${spSec(
    spRow({ t: "الاسم", val: escapeHTML(acName()), on: "stGo('name')" }) +
    spRow({ t: "النبذة", val: u.bio ? escapeHTML(u.bio) : "أضف نبذة", on: "stGo('bio')", cls: "wide" }) +
    spRow({ t: "التصنيف المفضل", val: u.fav ? escapeHTML(u.fav) : "اختر", on: "stGo('fav')" }), "", "اسمك وصورتك ونبذتك تطلع للناس في ملفك والترتيب والبث.")}` };

    if (p === "name") return { title: "الاسم", act: { t: "حفظ", on: "acSaveName()" }, html: `
${spField({ id: "stName", label: "اسمك", value: acName(), max: 40, ph: "اسمك اللي يطلع للناس", ac: "name" })}
<p class="sp-foot">يطلع في البطولات والموسم والبث.</p>` };

    if (p === "bio") return { title: "النبذة", act: { t: "حفظ", on: "acSaveBio()" }, html: `
${spField({ id: "stBio", label: "نبذة عنك", value: u.bio || "", max: AC_BIO_MAX, area: true, rows: 4, ph: "مثلاً: أحب التاريخ والجغرافيا" })}` };

    if (p === "fav") return { title: "التصنيف المفضل", html: spSec(
        spPick("بدون", !u.fav, "acSetFav('')") + AC_FAV_CATS.map(c => spPick(escapeHTML(c), u.fav === c, `acSetFav(${jsArg(c)})`)).join(""), "", "يطلع في ملفك.") };

    if (p === "look") return { title: "المظهر", html: `
${spSec(
    spRow({ t: "لون المنصة", lead: sw(acc.a, acc.b), val: escapeHTML(acc.n), on: "stGo('accent')" }) +
    spRow({ t: "حجم الخط", lead: `<span class="sp-ic t-gray">${ic("type")}</span>`, val: escapeHTML(PREF_FONTS[prefGet("font")][0]), on: "stGo('font')" }) +
    spRow({ t: "الصفحة الافتتاحية", lead: `<span class="sp-ic t-gray">${ic("home")}</span>`, val: escapeHTML(PREF_TABS[prefGet("startTab")]), on: "stGo('start')" }))}
${spSec(
    spRow({ t: "تقليل الحركة", right: spSwitch(prefGet("motion"), "stFlip('motion')", "تقليل الحركة") }) +
    spRow({ t: "جداول مضغوطة", right: spSwitch(prefGet("compact"), "stFlip('compact')", "جداول مضغوطة") }), "", "تقليل الحركة يوقف الانتقالات ويريّح الجوال. البث ما يتأثر.")}` };

    if (p === "accent") return { title: "لون المنصة", html: `
<div class="sp-preview"><span class="sp-prev-chip">سجال النخبة</span><span class="sp-prev-btn">زر أساسي</span><span class="sp-prev-bar"><i></i></span></div>
${spSec(Object.keys(PREF_ACCENTS).map(k => spPick(escapeHTML(PREF_ACCENTS[k].n), prefGet("accent") === k, `stSet('accent','${k}')`, sw(PREF_ACCENTS[k].a, PREF_ACCENTS[k].b))).join(""))}` };

    if (p === "font") return { title: "حجم الخط", html: `
<div class="sp-preview sp-font" style="--z:${PREF_FONTS[prefGet("font")][1]}"><b>أبطال النخبة الثقافي</b><span>الجولة الثالثة · المواجهة الأولى</span></div>
${spSec(Object.keys(PREF_FONTS).map(k => spPick(escapeHTML(PREF_FONTS[k][0]), prefGet("font") === k, `stSet('font','${k}')`)).join(""), "", "يكبّر صفحات المنصة. شاشة البث بحجمها.")}` };

    if (p === "start") return { title: "الصفحة الافتتاحية", html: spSec(
        Object.keys(PREF_TABS).map(k => spPick(escapeHTML(PREF_TABS[k]), prefGet("startTab") === k, `stSet('startTab','${k}')`)).join(""), "", "الصفحة اللي تنفتح أول ما تفتح المنصة.") };

    if (p === "sound") return { title: "البث والصوت", html: `
${spSec(spRow({ ic: "megaphone", tone: "orange", t: "صوت المذيع", right: spSwitch(voice, "acToggleVoice()", "صوت المذيع") }), "", "المذيع يقرا الأسئلة والنتائج وقت البث.")}
${spSec(`<div class="sp-row sp-slider"><span class="sp-ic t-orange">${ic("volume-2")}</span><span class="sp-b"><b>المؤثرات</b>
<input type="range" min="0" max="100" step="5" value="${prefGet("sfx")}" style="--v:${prefGet("sfx")}%" oninput="this.style.setProperty('--v',this.value+'%');this.closest('.sp-row').querySelector('.sp-val').textContent=this.value+'%'" onchange="stSet('sfx', Number(this.value))" aria-label="مستوى المؤثرات"></span><span class="sp-val">${prefGet("sfx")}%</span></div>`, "مستوى الصوت")}
${spSec(
    spRow({ ic: "smartphone", tone: "gray", t: "الاهتزاز", right: spSwitch(prefGet("vib"), "stFlip('vib')", "الاهتزاز") }) +
    spRow({ ic: "message", tone: "pink", t: "إيموجيات الجمهور", right: spSwitch(prefGet("rx"), "stFlip('rx')", "إيموجيات الجمهور") }), "", "الاهتزاز مع الجرس والتنبيهات. الإيموجيات اللي تطير في شاشة البث.")}` };

    if (p === "notif") {
        const denied = typeof Notification !== "undefined" && Notification.permission === "denied";
        return { title: "الإشعارات", html: `
${spSec(spRow({ ic: "bell", tone: "red", t: "الإشعارات", right: spSwitch(notif, "acNotifMaster()", "الإشعارات") }), "",
    denied ? "المتصفح حاجب الإشعارات. افتح إعدادات المتصفح ← إعدادات الموقع ← الإشعارات، واسمح لـ sijal.feekaro.com." : notif ? "مفعّلة في هالجهاز." : "فعّلها عشان يوصلك الجديد والمنصة مفتوحة أو بالخلفية.")}
${spSec(
    spRow({ t: "النتائج الجديدة", off: !notif, right: spSwitch(prefGet("n_res"), "stFlip('n_res')", "النتائج الجديدة", !notif) }) +
    spRow({ t: "البث وموعده", off: !notif, right: spSwitch(prefGet("n_live"), "stFlip('n_live')", "البث", !notif) }) +
    spRow({ t: "دورك في البث", off: !notif, right: spSwitch(prefGet("n_turn"), "stFlip('n_turn')", "دورك في البث", !notif) }) +
    spRow({ t: "الغرفة الصوتية", off: !notif, right: spSwitch(prefGet("n_room"), "stFlip('n_room')", "الغرفة الصوتية", !notif) }), "وش يوصلك")}` };
    }

    if (p === "security") return { title: "الحساب والأمان", html: `
${spSec(
    spRow({ ic: "mail", tone: "blue", t: "البريد الإلكتروني", val: `<span dir="ltr">${escapeHTML(currentUser.email || "")}</span>` }) +
    spRow({ ic: "key", tone: "gray", t: "كلمة المرور", on: "stGo('password')" }))}
${spSec(spRow({ t: "حذف الحساب", danger: true, on: "stGo('delete')" }), "", "يحذف حسابك وكل بياناتك نهائياً.")}` };

    if (p === "password") return { title: "كلمة المرور", act: { t: "حفظ", on: "acChangePassword()" }, html: `
${spField({ id: "stPassOld", label: "كلمة المرور الحالية", type: "password", dir: "ltr", ac: "current-password" })}
${spField({ id: "stPassNew", label: "الجديدة", type: "password", dir: "ltr", ph: "6 أحرف أو أكثر", ac: "new-password" })}
${spField({ id: "stPassNew2", label: "أكّد الجديدة", type: "password", dir: "ltr", ac: "new-password" })}
${spButton("غيّر كلمة المرور", "acChangePassword()", "primary")}
<button type="button" class="sp-link center" onclick="spClose('${ST_M}');setTimeout(()=>{showTab(null,'accountTab')},250)">نسيتها؟ سجّل خروج واطلب رابط من صفحة الدخول</button>` };

    if (p === "delete") return { title: "حذف الحساب", html: `
<div class="sp-warn">${ic("alert")}<b>الحذف نهائي وما يرجع</b>
<ul><li>ملفك وصورتك ونبذتك</li><li>توقعاتك في البث</li><li>بطولاتك الخاصة، والعامة اللي ما بدأت، وتسجيلاتك فيها</li></ul>
<small>ربطك بمتسابق في البطولة الرئيسية ونتائجه تبقى.</small></div>
${spField({ id: "stDelWord", label: "اكتب كلمة: حذف", ph: "حذف" })}
${spField({ id: "stDelPass", label: "كلمة المرور", type: "password", dir: "ltr", ac: "current-password" })}
${spButton("احذف حسابي", "acDeleteAccount()", "danger")}` };

    if (p === "data") return { title: "الخصوصية والبيانات", html: `
${signed ? spSec(spRow({ ic: "download", tone: "blue", t: "نزّل نسخة من بياناتك", sub: "ملفك وتوقعاتك وبطولاتك", on: "acDownloadData()" })) : ""}
${spSec(
    spRow({ ic: "refresh", tone: "teal", t: "حدّث المنصة", sub: "يمسح الملفات المحفوظة ويعيد التحميل", on: "acClearCache()" }) +
    spRow({ ic: "undo", tone: "gray", t: "رجّع الإعدادات الأصلية", sub: "المظهر والصوت والإشعارات", on: "acResetPrefs()" }), "هالجهاز")}
${spSec(spRow({ ic: "shield", tone: "green", t: "سياسة الخصوصية", on: "stGo('info','privacy')" }))}` };

    if (p === "about") return { title: "عن المنصة", html: `
<div class="sp-about"><img src="logo.png" alt=""><b>سجال النخبة</b>${ver ? `<small dir="ltr">${escapeHTML(ver)}</small>` : ""}</div>
${spSec(
    spRow({ ic: "rocket", tone: "purple", t: "ما الجديد", on: "stGo('info','whatsNew')" }) +
    spRow({ ic: "book", tone: "blue", t: "طريقة اللعب", on: "stGo('info','howToPlay')" }) +
    spRow({ ic: "info", tone: "gray", t: "عن المنصة", on: "stGo('info','about')" }))}
${spSec(
    spRow({ ic: "share", tone: "teal", t: "شارك المنصة", on: "shareSite()" }) +
    spRow({ ic: "download", tone: "green", t: "ثبّت التطبيق", on: "installPwa()" }))}` };

    if (p === "info" && typeof MENU_INFO !== "undefined" && MENU_INFO[arg]) return { title: MENU_INFO[arg].title, html: `<div class="sp-info info-page-body">${MENU_INFO[arg].html()}</div>` };

    return { redirect: true };
}

async function acSaveName() {
    const v = String(spVal("stName")).replace(/\s+/g, " ").trim().slice(0, 40);
    if (!v) return alert("اكتب اسمك");
    if (await acSetName(v)) spBack(ST_M);
}
async function acSaveBio() {
    const v = String(spVal("stBio")).replace(/\s+/g, " ").trim().slice(0, AC_BIO_MAX);
    if (await acSaveUser({ bio: v || firebase.firestore.FieldValue.delete() }, "انحفظت النبذة")) spBack(ST_M);
}
async function acEditBio() { openSettingsModal("profile"); stGo("bio"); }
function acSetFav(cat) {
    acSaveUser({ fav: cat ? cat : firebase.firestore.FieldValue.delete() }).then(ok => { if (ok) { if (currentUserDocData) { if (cat) currentUserDocData.fav = cat; else delete currentUserDocData.fav; } spBack(ST_M); } });
}

function acToggleVoice() {
    if (typeof bcVoiceOn === "undefined") return;
    bcVoiceOn = !bcVoiceOn;
    try { localStorage.setItem("bcVoiceOn", bcVoiceOn ? "1" : "0"); } catch (e) {}
    if (!bcVoiceOn && typeof bcStopSpeech === "function") { try { bcStopSpeech(); } catch (e) {} }
    acPaintSettings();
}
async function acNotifMaster() {
    await enableNotifications();
    setTimeout(acPaintSettings, 600);
}
async function acResetPrefs() {
    if (!await uiConfirm("نرجّع المظهر والصوت والإشعارات للإعدادات الأصلية؟", { ok: "رجّعها", danger: false })) return;
    prefsReset();
    acPaintSettings();
    roomToast("رجعت الإعدادات الأصلية", "check-circle");
}
async function acClearCache() {
    if (!await uiConfirm("نمسح الملفات المحفوظة في الجهاز ونعيد تحميل المنصة؟ حسابك وإعداداتك ما تتأثر.", { ok: "حدّث", danger: false })) return;
    try {
        if (window.caches) {
            const keys = await caches.keys();
            /* الأصوات (masro7/thaqafah-audio) نخليها عشان البث ما يعيد تحميلها */
            await Promise.all(keys.filter(k => !/audio/.test(k)).map(k => caches.delete(k)));
        }
        if (navigator.serviceWorker) { const regs = await navigator.serviceWorker.getRegistrations(); await Promise.all(regs.map(r => r.update().catch(() => {}))); }
    } catch (e) {}
    location.reload();
}

/* كلمة المرور: Firebase يطلب دخول حديث قبل التغيير أو الحذف */
async function acReauthWith(pass) {
    try {
        const cred = firebase.auth.EmailAuthProvider.credential(currentUser.email, pass);
        await currentUser.reauthenticateWithCredential(cred);
        return true;
    } catch (err) { alert("كلمة المرور غلط: " + authErrAr(err)); return false; }
}
async function acChangePassword() {
    if (!currentUser) return;
    const old = spVal("stPassOld"), p1 = spVal("stPassNew"), p2 = spVal("stPassNew2");
    if (!old) return alert("اكتب كلمة المرور الحالية");
    if (p1.length < 6) return alert("كلمة المرور الجديدة لازم 6 أحرف أو أكثر");
    if (p1 !== p2) return alert("التأكيد ما يطابق الجديدة");
    if (!await acReauthWith(old)) return;
    try { await currentUser.updatePassword(p1); roomToast("تغيّرت كلمة المرور", "check-circle"); spBack(ST_M); }
    catch (err) { alert("ما تغيّرت: " + authErrAr(err)); }
}

/* نسخة من بياناتك: ملفك وإيميلك وتوقعاتك وبطولاتك الخاصة وإعدادات الجهاز */
async function acDownloadData() {
    if (!currentUser || !firebaseDB) return;
    roomToast("نجهّز ملفك...", "download");
    const uid = currentUser.uid, out = { platform: "SIJAL ELITE", exportedAt: new Date().toISOString(), uid: uid, email: currentUser.email || "" };
    const plain = v => JSON.parse(JSON.stringify(v, (k, x) => (x && typeof x.toMillis === "function") ? new Date(x.toMillis()).toISOString() : x));
    try {
        const u = await firebaseDB.collection("users").doc(uid).get();
        out.profile = u.exists ? plain(u.data()) : null;
        const pr = await firebaseDB.collection("predictions").where("userId", "==", uid).get();
        out.predictions = pr.docs.map(d => Object.assign({ id: d.id }, plain(d.data())));
        const t = await firebaseDB.collection("privateTournaments").where("ownerUid", "==", uid).get();
        out.tournaments = t.docs.map(d => Object.assign({ id: d.id }, plain(d.data())));
        const pb = await firebaseDB.collection("publicTournaments").where("ownerUid", "==", uid).get();
        out.publicTournaments = pb.docs.map(d => Object.assign({ id: d.id }, plain(d.data())));
        out.publicEntries = (typeof pbAll !== "undefined" ? pbAll : []).filter(x => x.entryMap && x.entryMap[uid]).map(x => ({ id: x.id, name: x.name, phase: x.phase }));
    } catch (e) { out.error = String(e && e.message || e); }
    out.devicePrefs = PREFS;
    const blob = new Blob([JSON.stringify(out, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "sijal-elite-my-data.json";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/* حذف الحساب: يحذف توقعاتك وبطولاتك الخاصة وإيميلك وملفك، وبعدها الحساب نفسه.
   ربطك بمتسابق في البطولة الرئيسية ونتائجه يبقون (المنظم يشيل الربط) */
async function acDeleteAccount() {
    if (!currentUser || !firebaseDB) return;
    if (String(spVal("stDelWord")).trim() !== "حذف") return alert("اكتب كلمة «حذف» للتأكيد");
    const pass = spVal("stDelPass");
    if (!pass) return alert("اكتب كلمة المرور");
    if (!await uiConfirm("آخر تأكيد: نحذف حسابك وكل بياناتك نهائياً؟", { title: "حذف الحساب", ok: "احذف", danger: true })) return;
    if (!await acReauthWith(pass)) return;
    const uid = currentUser.uid, db = firebaseDB;
    try {
        const pr = await db.collection("predictions").where("userId", "==", uid).get();
        await Promise.all(pr.docs.map(d => d.ref.delete().catch(() => {})));
        const t = await db.collection("privateTournaments").where("ownerUid", "==", uid).get();
        await Promise.all(t.docs.map(d => d.ref.delete().catch(() => {})));
        /* البطولات العامة: اللي نظّمتها وما بدأت تنحذف، وتسجيلاتي اللي ما بدأت تنشال. اللي بدأت تبقى بنتايجها */
        const pb = await db.collection("publicTournaments").where("ownerUid", "==", uid).get();
        await Promise.all(pb.docs.filter(d => (d.data() || {}).phase === "reg").map(d => d.ref.delete().catch(() => {})));
        const regs = (typeof pbAll !== "undefined" ? pbAll : []).filter(x => x.phase === "reg" && x.ownerUid !== uid && x.entryMap && x.entryMap[uid]);
        await Promise.all(regs.map(x => db.collection("publicTournaments").doc(x.id).update({ ["entries." + uid]: firebase.firestore.FieldValue.delete() }).catch(() => {})));
        await db.collection("contacts").doc(uid).delete().catch(() => {});
        await db.collection("users").doc(uid).delete();
        await currentUser.delete();
        try { localStorage.removeItem(TN_JOINED_KEY); } catch (e) {}
        closeAllModalsDirectly();
        alert("انحذف حسابك. شكراً إنك كنت معنا.");
    } catch (err) { alert("ما اكتمل الحذف: " + authErrAr(err)); }
}


async function promptChangeName() { if (currentUser) { openSettingsModal("profile"); stGo("name"); } }
function acSetName(newName) {
    if (!currentUser) return Promise.resolve(false);
    if (newName === acName()) return Promise.resolve(true);
    return acSaveUser({ name: newName }, "تغيّر اسمك").then(ok => { if (ok && currentUserDocData) currentUserDocData.name = newName; return ok; });
}

function triggerProfilePhotoUpload() {
let input = document.getElementById("userAvatarFileInput");
if(input) input.click();
}

function handleProfilePhotoUpload(event) {
let file = event.target.files[0];
if(!file || !currentUser) return;

let formData = new FormData();
formData.append('file', file);
formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);

document.getElementById("firebaseStatus").style.display = "block";
document.getElementById("firebaseStatus").textContent = "جاري رفع الصورة الشخصية...";

fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`, {
method: 'POST',
body: formData
})
.then(res => res.json())
.then(data => {
document.getElementById("firebaseStatus").style.display = "none";
if(data.secure_url) {
return firebaseDB.collection("users").doc(currentUser.uid).set({
photoURL: data.secure_url,
updatedAt: firebase.firestore.FieldValue.serverTimestamp()
}, { merge: true });
} else {
throw new Error("فشل رفع الصورة إلى Cloudinary");
}
})
.then(() => {
roomToast("تغيّرت صورتك", "check-circle");
})
.catch(err => {
document.getElementById("firebaseStatus").style.display = "none";
alert("خطأ أثناء رفع الصورة: " + err.message);
});
}

async function removeProfilePhoto() {
if(!currentUser) return;
if(!await uiConfirm("هل أنت متأكد من حذف صورتك الشخصية؟")) return;

firebaseDB.collection("users").doc(currentUser.uid).update({
photoURL: firebase.firestore.FieldValue.delete()
})
.then(() => {
roomToast("انحذفت صورتك", "check-circle");
})
.catch(err => alert("خطأ أثناء الحذف: " + err.message));
}

function handleLogin() {
let email = document.getElementById("loginEmail").value.trim();
let pass = document.getElementById("loginPassword").value;

if(!email || !pass) return alert("يرجى ملء البريد وكلمة المرور");

firebaseAuth.signInWithEmailAndPassword(email, pass)
.then(() => roomToast("أهلاً فيك من جديد", "check-circle"))
.catch(err => alert("خطأ في تسجيل الدخول: " + authErrAr(err)));
}

function handleRegister() {
let email = document.getElementById("loginEmail").value.trim();
let pass = document.getElementById("loginPassword").value;
let name = document.getElementById("registerName").value.trim();

if(!email || !pass || !name) return alert("اكتب اسمك وبريدك وكلمة المرور");
if(pass.length < 6) return alert("كلمة المرور لازم 6 أحرف أو أكثر");

firebaseAuth.createUserWithEmailAndPassword(email, pass)
.then(res => {
return firebaseDB.collection("users").doc(res.user.uid).set({
name: name.replace(/\s+/g, " ").slice(0, 40),
createdAt: firebase.firestore.FieldValue.serverTimestamp()
});
})
.then(() => roomToast("انسوى حسابك، أهلاً فيك", "check-circle"))
.catch(err => alert("خطأ في إنشاء الحساب: " + authErrAr(err)));
}

/* نسيت كلمة المرور: Firebase يرسل إيميل بالعربي فيه رابط (فيه رمز تغيير كلمة المرور)،
   يفتح صفحة Firebase يكتب فيها كلمة مرور جديدة، وبعدها زر يرجّعه للموقع */
async function handleForgotPassword() {
let input = document.getElementById("loginEmail");
let email = (input && input.value.trim()) || "";
if(!email) email = (await uiPrompt("اكتب بريدك الإلكتروني المسجّل في الدوري:") || "").trim();
if(!email) return;
if(input) input.value = email;
firebaseAuth.languageCode = "ar";
let btn = document.getElementById("forgotPassBtn");
if(btn) btn.disabled = true;
/* بعد التغيير يرجع للموقع. لو الدومين مو مسموح في Firebase نرسل بدون رابط الرجوع */
firebaseAuth.sendPasswordResetEmail(email, { url: location.origin + "/" })
.catch(err => /continue-uri|unauthorized-domain/.test((err && err.code) || "") ? firebaseAuth.sendPasswordResetEmail(email) : Promise.reject(err))
.then(() => alert("أرسلنا رابط تغيير كلمة المرور إلى:\n" + email + "\n\nافتح الإيميل واضغط الرابط واكتب كلمة مرور جديدة، وبعدها سجّل دخول فيها.\nلو ما لقيته خلال دقايق شيك على البريد المزعج (Spam)."))
.catch(err => alert("ما قدرنا نرسل الرابط: " + authErrAr(err)))
.finally(() => { if(btn) btn.disabled = false; });
}

function handleLogout() {
firebaseAuth.signOut().then(() => {
alert("تم تسجيل الخروج بنجاح");
closeAllModalsDirectly();
});
}

function openLinkPlayerModal(playerName) {
let body = document.getElementById("linkPlayerModalBody");
if(!body) return;

let usersList = Object.keys(cachedUsersData).map(uid => ({
uid: uid,
name: cachedUsersData[uid].name || cachedUsersData[uid].displayName || "مستخدم",
email: emailOf(uid)
}));
/* الإيميلات من contacts (المنظم بس): لو ما تحمّلت للحين نعيد الرسم أول ما توصل */
if (!contactsCache) ensureContacts(() => { if (activeModalId === "linkPlayerModal") openLinkPlayerModal(playerName); });

let optionsHTML = `<option value="">-- إزالة الربط / بدون ربط --</option>`;
let currentLinkedUid = playerLinks[playerName] || "";

usersList.forEach(u => {
let selected = (u.uid === currentLinkedUid) ? "selected" : "";
optionsHTML += `<option value="${u.uid}" ${selected}>${escapeHTML(u.name)}${u.email ? ` (${escapeHTML(u.email)})` : ""}</option>`;
});

body.innerHTML = `
<div style="text-align:right;">
<p style="font-size:13px; color:#94a3b8;">ربط المتسابق <strong>${escapeHTML(playerName)}</strong> بحساب مستخدم مسجل:</p>
<select id="linkUserSelect" style="width:100%; padding:10px; background:#334155; border:1px solid #475569; color:white; border-radius:8px; margin-bottom:12px;">
${optionsHTML}
</select>
<button onclick="savePlayerLink(${jsArg(playerName)})" style="width:100%;"><svg class="ic" aria-hidden="true"><use href="#i-save"/></svg> حفظ الربط</button>
</div>
`;

openModal("linkPlayerModal");
}

function savePlayerLink(playerName) {
let select = document.getElementById("linkUserSelect");
if(!select) return;
let uid = select.value;

if(uid) {
playerLinks[playerName] = uid;
} else {
delete playerLinks[playerName];
}

save();
table();
renderMatches();
alert("تم تحديث ربط المتسابق بنجاح!");
closeAllModalsDirectly();
}
