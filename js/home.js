/* الصفحة الرئيسية للكل بشكل تطبيقات الألعاب (16 ديسمبر 2026، محمد: "نظمها مثل تطبيقات الألعاب، أيقونات وأقسام وأزرار، مو كلها في نفس الصفحة")
   الرئيسية قصيرة: شريط اللاعب (#homeHero) ← البطاقة المميزة (#homeFeature: البث المباشر، أو مواجهتك الجاية، أو بطولة تنتظر، أو نظّم)
   ← شبكة أيقونات (#homeGrid) كل وحدة تفتح صفحتها (#homeModal بصفحات spages) أو تبويبها ← تنتظر متسابقين (#homeOpen، صف يتمرر) ← الموسم (#homeSeason).
   البطولة الرسمية (#homeOfficial) مخفية في الرئيسية ولها أيقونة. البيانات من pbAll و liveMatchesCache بدون قراءات زيادة. */
let hmT = 0;
const HM_M = "homeModal";
function renderHomeSoon() { clearTimeout(hmT); hmT = setTimeout(renderHome, 80); }

function hmLeave(fn) { if (activeModalId === HM_M) { spClose(HM_M); setTimeout(fn, 250); } else fn(); }
function hmGoPublic(create) { hmLeave(() => { if (typeof acGoTournaments === "function") acGoTournaments(create); else showTab(null, "tournaments"); }); }
function hmCreate() { if (!currentUser) return hmLogin(); hmGoPublic(true); }
function hmLogin() { hmLeave(() => showTab(null, "accountTab")); }
function hmOpenOfficial() { showTab(null, "tournaments"); setTimeout(() => tnOpenOfficial("elite"), 60); }
function hmOpenT(id) { hmLeave(() => pbOpen(id)); }
function hmWatch(id) { hmLeave(() => openLiveScreen(id)); }

/* أنا في البطولة: مسجّل فيها، أو اسمي مربوط بحسابي بعد القرعة، أو منظمها */
function hmIn(t, uid) { return !!uid && (t.ownerUid === uid || pbIn(t, uid) || Object.keys(t.uids || {}).some(n => t.uids[n] === uid)); }
function hmMyName(t, uid) { return Object.keys(t.uids || {}).find(n => t.uids[n] === uid) || ""; }

/* أقرب مواجهة لك في بطولة جارية (دوري بأقل جولة، أو إقصاء جاهز بطرفينه) */
function hmNextMatch(t, uid) {
    const me = hmMyName(t, uid);
    if (!me || t.phase !== "live") return null;
    const open = (t.matches || []).filter(m => (m.p1 === me || m.p2 === me) && (m.s1 === "" || m.s2 === "" || m.s1 == null || m.s2 == null));
    if (open.length) {
        const m = open.sort((a, b) => (Number(a.round) || 0) - (Number(b.round) || 0))[0];
        return { op: m.p1 === me ? m.p2 : m.p1, label: "الجولة " + m.round };
    }
    const ko = (t.ko || []).filter(k => !k.bye && k.a && k.b && (k.a === me || k.b === me) && (k.sa === "" || k.sa == null)).sort((a, b) => a.r - b.r)[0];
    if (ko) return { op: ko.a === me ? ko.b : ko.a, label: koRoundName((t.ko || []).filter(x => x.r === ko.r).length) };
    return null;
}
/* البثوث الشغالة (بدون البث الخاص) */
function hmLives() {
    if (typeof liveMatchesCache === "undefined" || typeof isLiveActive !== "function") return [];
    return Object.keys(liveMatchesCache).filter(id => id !== "__replay" && !(typeof bcIsReh === "function" && bcIsReh(id)) && isLiveActive(liveMatchesCache[id]))
        .map(id => ({ id, d: liveMatchesCache[id] })).sort((a, b) => (a.d.status === "live" ? 0 : 1) - (b.d.status === "live" ? 0 : 1));
}
function hmLiveSub(d) {
    const o = typeof bcCur === "function" ? bcCur(d) : null;
    return d.status === "scheduled" ? "يبدأ الساعة " + escapeHTML(bcTimeLabel(d.startAt || 0))
        : o && bcInMatch(d) ? `${escapeHTML(o.p1)} <bdi dir="ltr">${d.s2 || 0} - ${d.s1 || 0}</bdi> ${escapeHTML(o.p2)}` : "على الهواء";
}
function hmOpenList() {
    const uid = currentUser ? currentUser.uid : "";
    return pbAll.filter(t => t.phase === "reg" && t.entries.length < t.max && !hmIn(t, uid))
        .sort((a, b) => (b.entries.length / b.max) - (a.entries.length / a.max) || b.created - a.created);
}
function hmMine() { return currentUser ? pbAll.filter(t => t.phase !== "ended" && hmIn(t, currentUser.uid)) : []; }

/* ===== شريط اللاعب ===== */
function hmHeroHTML() {
    if (!currentUser) return `
<section class="hm-bar guest">
<img src="media/brand/logo.svg" alt="" class="hm-bar-av sq">
<div class="hm-bar-b"><b>سجال النخبة</b><small>المعرفة سجال، والنخبة تحسم</small></div>
<button type="button" class="hm-bar-go" onclick="hmLogin()">${ic("user-plus")} دخول</button>
</section>`;
    const name = (currentUserDocData && currentUserDocData.name) || currentUser.displayName || "";
    const my = pbMyMonth(currentUser.uid, pbMonthNow());
    const pill = (i, v, l, on) => `<button type="button" class="hm-pill" onclick="${on}">${ic(i)}<b><bdi dir="ltr">${v}</bdi></b><small>${l}</small></button>`;
    return `
<section class="hm-bar">
<button type="button" class="hm-bar-me" onclick="showTab(null,'accountTab')"><img src="${safeSrc(pbAvatar(currentUser.uid, name))}" alt="" class="hm-bar-av"><span class="hm-bar-b"><b>${escapeHTML(String(name).split(" ")[0] || "")}</b><small>موسم ${escapeHTML(pbMonthName(pbMonthNow()))}</small></span></button>
<div class="hm-pills">
${pill("target", my.p.gp ? my.p.p + "%" : "—", "فوز", "seasonOpen('players')")}
${pill("medal", my.p.rank ? "#" + my.p.rank : "—", "مركز", "seasonOpen('players')")}
${pill("trophy", hmMine().length, "بطولة", "hmPage('mine')")}
</div>
</section>`;
}

/* ===== البطاقة المميزة: أهم شي لك الحين ===== */
function hmFeatureHTML() {
    const uid = currentUser ? currentUser.uid : "";
    const lives = hmLives();
    const tile = (cls, ic1, kick, title, sub, btn, on, c) => `
<button type="button" class="hm-feat ${cls}" ${c ? `style="--c:${c}"` : ""} onclick="${on}">
<span class="hm-feat-art">${ic(ic1)}</span>
<span class="hm-feat-b"><span class="hm-feat-k">${kick}</span><b>${title}</b><small>${sub}</small></span>
<span class="hm-feat-go">${btn}</span>
</button>`;
    if (lives.length) {
        const { id, d } = lives[0];
        return tile("live", "mic", `<i class="dot"></i> ${d.status === "scheduled" ? "بث قريب" : "مباشر الحين"}${lives.length > 1 ? ` · ${lives.length} بث` : ""}`,
            escapeHTML(bcRoundTitle(d)), hmLiveSub(d), `${ic("volume-2")} استمع`, `hmWatch(${jsArg(id)})`);
    }
    if (uid) for (const t of hmMine()) {
        const nx = hmNextMatch(t, uid);
        if (nx) return tile("next", "zap", "مواجهتك الجاية", `أنت ضد ${escapeHTML(nx.op)}`, `${escapeHTML(t.emoji)} ${escapeHTML(t.name)} · ${escapeHTML(nx.label)}`, "افتح", `hmOpenT(${jsArg(t.id)})`, pbColor(t));
    }
    const op = hmOpenList()[0];
    if (op) {
        const left = op.max - op.entries.length;
        return tile("open", "users", "تنتظر متسابقين", escapeHTML(op.name), `${PB_FMT[op.fmt]} · ${left === 1 ? "باقي مكان واحد" : `باقي ${left} أماكن`}${op.prize ? " · " + escapeHTML(op.prize) : ""}`, "سجّل", `hmOpenT(${jsArg(op.id)})`, pbColor(op));
    }
    return tile("make", "plus", "ابدأ السجال", "نظّم أول بطولة", "دوري أو كأس، وادعُ ربعك", "نظّم", "hmCreate()");
}

/* ===== شبكة الأيقونات ===== */
function hmGridHTML() {
    const lives = hmLives().length, mine = hmMine().length, open = hmOpenList().length;
    const t = (k, i, l, c, on, n, live) => `<button type="button" class="hm-tile" data-k="${k}" style="--c:${c}" onclick="${on}"><span class="hm-tile-ic">${ic(i)}${n ? `<em${live ? ' class="live"' : ""}>${n}</em>` : ""}</span><b>${l}</b></button>`;
    return `<section class="hm-grid">
${t("tn", "trophy", "البطولات", "#3b82f6", "hmGoPublic()", open)}
${t("new", "plus", "نظّم", "#e3263c", "hmCreate()")}
${t("live", "mic", "المباشر", "#ef4444", "hmPage('live')", lives, true)}
${t("season", "crown", "الموسم", "#f59e0b", "seasonOpen('players')")}
${t("mine", "flag", "بطولاتي", "#10b981", currentUser ? "hmPage('mine')" : "hmLogin()", mine)}
${t("results", "chart", "النتائج", "#06b6d4", "hmPage('results')")}
${t("official", "medal", "الرسمية", "#8b5cf6", "hmOpenOfficial()")}
${t("how", "book", "طريقة اللعب", "#64748b", "hmPage('how')")}
</section>`;
}

/* ===== صف البطولات المفتوحة ===== */
function hmCardHTML(t) {
    const n = t.entries.length, left = t.max - n;
    return `<button type="button" class="hm-card" style="--c:${pbColor(t)}" onclick="hmOpenT(${jsArg(t.id)})">
<span class="hm-card-e">${escapeHTML(t.emoji)}</span>
<b>${escapeHTML(t.name)}</b>
<small>${PB_FMT[t.fmt]} · ${escapeHTML(t.ownerName || "-")}</small>
${t.prize ? `<span class="hm-prize">${ic("gift")} ${escapeHTML(t.prize)}</span>` : ""}
<span class="pb-prog"><i style="width:${Math.round(n * 100 / (t.max || 1))}%"></i></span>
<span class="hm-card-f"><span><bdi dir="ltr">${n}/${t.max}</bdi> · ${left === 1 ? "باقي مكان" : `باقي ${left}`}</span><em>سجّل</em></span>
</button>`;
}
function hmOpenHTML() {
    const list = hmOpenList();
    if (!list.length) return "";
    return `<section class="hm-sec">
<div class="hm-h"><h3>${ic("users")} تنتظر متسابقين</h3><button type="button" onclick="hmGoPublic()">الكل${ic("chevron-left")}</button></div>
<div class="hm-scroll">${list.slice(0, 8).map(hmCardHTML).join("")}</div>
</section>`;
}

/* ===== الصفحات (نافذة بصفحات) ===== */
let hmCur = "";
/* كل صفحة تنفتح كأنها الأولى في النافذة (زر الإغلاق فوق، والرجوع في الجوال يسكّرها) */
function hmPage(p) { hmCur = p; spOpen(HM_M, "homeModalBody", (pg, arg) => hmPageRender(pg === "root" ? hmCur : pg, arg)); }
function hmResults(limit) {
    const rows = [];
    pbAll.forEach(t => {
        if (t.phase === "reg") return;
        (t.matches || []).forEach(m => { if (m.t && m.s1 !== "" && m.s1 != null) rows.push({ at: m.t, t, a: m.p1, b: m.p2, sa: m.s1, sb: m.s2, w: Number(m.s1) > Number(m.s2) ? m.p1 : Number(m.s2) > Number(m.s1) ? m.p2 : "" }); });
        (t.ko || []).forEach(k => { if (k.t && !k.bye && k.sa !== "" && k.sa != null) rows.push({ at: k.t, t, a: k.a, b: k.b, sa: k.sa, sb: k.sb, w: koWinner(k) }); });
        if (t.phase === "ended" && t.champ && t.champ.n) rows.push({ at: t.ended || t.at, t, champ: t.champ });
    });
    return rows.sort((x, y) => y.at - x.at).slice(0, limit || 30);
}
function hmEmpty(i, t, s, btn, on) { return `<div class="pf-card pf-empty">${ic(i)}<b>${t}</b><span>${s}</span>${btn ? `<button type="button" onclick="${on}">${btn}</button>` : ""}</div>`; }
function hmPageRender(p) {
    if (p === "live") {
        const L = hmLives();
        return { title: "المباشر", html: L.length ? `<div class="hm-list">${L.map(({ id, d }) => `<button type="button" class="hm-li live" onclick="hmWatch(${jsArg(id)})"><span class="hm-li-ic">${ic("mic")}</span><span class="hm-li-b"><b>${escapeHTML(bcRoundTitle(d))}</b><small>${hmLiveSub(d)}</small></span><em>${d.status === "scheduled" ? "ادخل" : "استمع"}</em></button>`).join("")}</div>`
            : hmEmpty("mic", "ما فيه بث الحين", "لما يبدأ بث أي بطولة يطلع هنا") };
    }
    if (p === "mine") {
        const uid = currentUser ? currentUser.uid : "";
        const act = hmMine(), done = uid ? pbAll.filter(t => t.phase === "ended" && hmIn(t, uid)).slice(0, 10) : [];
        const next = act.map(t => ({ t, nx: hmNextMatch(t, uid) })).filter(x => x.nx)
            .map(({ t, nx }) => `<button type="button" class="hm-li" style="--c:${pbColor(t)}" onclick="hmOpenT(${jsArg(t.id)})"><span class="hm-li-ic">${ic("zap")}</span><span class="hm-li-b"><b>أنت ضد ${escapeHTML(nx.op)}</b><small>${escapeHTML(t.emoji)} ${escapeHTML(t.name)} · ${escapeHTML(nx.label)}</small></span><em>افتح</em></button>`).join("");
        const html = (next ? `<h4 class="tn-h">مواجهاتك الجاية</h4><div class="hm-list">${next}</div>` : "")
            + (act.length ? `<h4 class="tn-h">شغالة</h4><div class="pb-list">${act.map(pbRowHTML).join("")}</div>` : "")
            + (done.length ? `<h4 class="tn-h">انتهت</h4><div class="pb-list">${done.map(pbRowHTML).join("")}</div>` : "");
        return { title: "بطولاتي", html: html || hmEmpty("flag", "ما عندك بطولات للحين", "سجّل في بطولة مفتوحة أو نظّم وحدة", "تصفّح البطولات", "hmGoPublic()") };
    }
    if (p === "results") {
        const R = hmResults(30);
        return { title: "النتائج", html: R.length ? `<div class="hm-res">${R.map(r => r.champ ? `
<button type="button" class="hm-r champ" onclick="hmOpenT(${jsArg(r.t.id)})"><span class="hm-r-ic">${ic("crown")}</span><span class="hm-r-b"><b>${escapeHTML(r.champ.n)} بطل ${escapeHTML(r.t.name)}</b><small>${escapeHTML(r.t.emoji)} ${PB_FMT[r.t.fmt]}</small></span></button>` : `
<button type="button" class="hm-r" onclick="hmOpenT(${jsArg(r.t.id)})">
<span class="hm-r-p${r.w === r.a ? " w" : ""}">${escapeHTML(r.a)}</span>
<span class="hm-r-s"><bdi dir="ltr">${escapeHTML(String(r.sb))} - ${escapeHTML(String(r.sa))}</bdi></span>
<span class="hm-r-p${r.w === r.b ? " w" : ""}">${escapeHTML(r.b)}</span>
<small class="hm-r-t">${escapeHTML(r.t.emoji)} ${escapeHTML(r.t.name)}</small>
</button>`).join("")}</div>` : hmEmpty("chart", "ما فيه نتايج للحين", "أول ما تنلعب مواجهة في بث تطلع هنا") };
    }
    if (p === "how") {
        const st = (n, i, t, s) => `<div class="hm-step"><span class="hm-step-n">${n}</span>${ic(i)}<b>${t}</b><small>${s}</small></div>`;
        const rl = (i, t, s) => `<div class="hm-rule"><span class="hm-li-ic">${ic(i)}</span><span class="hm-li-b"><b>${t}</b><small>${s}</small></span></div>`;
        return { title: "طريقة اللعب", html: `<div class="hm-steps">
${st(1, "users", "انضم أو نظّم", "سجّل في بطولة مفتوحة، أو سوّ بطولتك وادعُ ربعك")}
${st(2, "mic", "العب في البث", "كل مواجهة في بث صوتي مباشر يقدّمه منظم البطولة")}
${st(3, "trophy", "تصدّر الموسم", "كل شهر ترتيب جديد بنسبة فوزك")}
</div>
<h4 class="tn-h">فقرات المواجهة</h4>
<div class="hm-list">${rl("zap", "الأسئلة بالجرس", "أسرع واحد يضغط الجرس يجاوب")}${rl("type", "عجلة الحروف", "اذكر شي من التصنيف بالحرف")}${rl("key", "خمّن الكلمة", "كلمة سرية من 3 حروف")}${rl("target", "ضد وند", "خمّن اللي في بال خصمك")}</div>
<button type="button" class="hm-more" onclick="hmLeave(()=>openInfoPage('howToPlay'))">التفاصيل الكاملة</button>` };
    }
    return { redirect: true };
}

function renderHome() {
    if (typeof pbListen === "function") pbListen();
    const put = (id, html) => { const el = document.getElementById(id); if (el && el.__h !== html) { el.innerHTML = html; el.__h = html; } };
    put("homeHero", hmHeroHTML());
    put("homeFeature", hmFeatureHTML());
    put("homeGrid", hmGridHTML());
    put("homeOpen", hmOpenHTML());
    if (activeModalId === HM_M && typeof spRefresh === "function") spRefresh(HM_M);
}
