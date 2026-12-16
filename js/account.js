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
function acSeason() {
    if (!currentUser || typeof prMyRow !== "function") return { rank: 0, p: 0, c: 0, a: 0, picks: 0 };
    try { prEnsure(); } catch (e) {}
    const r = prMyRow(currentUser.uid);
    r.picks = Object.keys((typeof PR !== "undefined" && PR.mine) || {}).length;
    return r;
}
function acTournaments() {
    if (typeof privListUid !== "undefined" && currentUser && privListUid !== currentUser.uid) { privListUid = currentUser.uid; try { loadPrivateLists(); } catch (e) {} }
    const owned = typeof privOwned !== "undefined" ? privOwned : [];
    const joined = typeof privJoined !== "undefined" ? Object.keys(privJoined).filter(id => !owned.some(o => o.id === id)).map(id => Object.assign({ id }, privJoined[id])) : [];
    return { owned, joined };
}

/* الأوسمة: تنحسب من بياناتك (ما تنحفظ)، والمقفولة تطلع باهتة مع شرطها */
function acBadges(lp, se, tr) {
    const u = currentUserDocData || {};
    return [
        { ic: "user", t: "عضو في سجال", d: "سجّلت حساب", on: true },
        { ic: "camera", t: "وجه معروف", d: "حط صورة شخصية", on: !!u.photoURL },
        { ic: "pencil", t: "عرّف بنفسك", d: "اكتب نبذة عنك", on: !!(u.bio && u.bio.trim()) },
        { ic: "target", t: "أول توقع", d: "توقّع نتيجة مواجهة", on: se.picks >= 1 },
        { ic: "chart", t: "متوقع محترف", d: "10 توقعات", on: se.picks >= 10 },
        { ic: "zap", t: "عين صقر", d: "10 توقعات صحيحة", on: se.c >= 10 },
        { ic: "medal", t: "نخبة المتوقعين", d: "ضمن أفضل 3 في الموسم", on: se.rank >= 1 && se.rank <= 3 && se.p > 0 },
        { ic: "trophy", t: "منظم بطولة", d: "أنشئ بطولة خاصة", on: tr.owned.length >= 1 },
        { ic: "crown", t: "منظم محترف", d: "3 بطولات خاصة", on: tr.owned.length >= 3 },
        { ic: "users", t: "متابع وفي", d: "تابع 3 بطولات", on: tr.joined.length >= 3 },
        { ic: "verified", t: "متسابق رسمي", d: "حسابك مربوط بمتسابق", on: !!lp },
        { ic: "check-circle", t: "أول فوز", d: "اكسب مواجهة رسمية", on: !!(lp && lp.p.w >= 1) },
        { ic: "rocket", t: "لا يُقهر", d: "5 انتصارات رسمية", on: !!(lp && lp.p.w >= 5) },
        { ic: "crown", t: "المتصدر", d: "تصدّر البطولة الرئيسية", on: !!(lp && lp.rank === 1 && lp.played > 0) }
    ];
}

function acStatHTML(val, lbl, cls) { return `<div class="ac-stat ${cls || ""}"><b>${val}</b><span>${lbl}</span></div>`; }
function acRowHTML(icon, title, sub, action, cls) {
    return `<button type="button" class="ac-row ${cls || ""}" onclick="${action}"><span class="ac-row-ic">${ic(icon)}</span><span class="ac-row-b"><b>${escapeHTML(title)}</b>${sub ? `<small>${escapeHTML(sub)}</small>` : ""}</span><span class="ac-row-go">${ic("chevron-right")}</span></button>`;
}

function acGuestHTML() {
    const reg = acAuthMode === "register";
    return `
<div class="ac-guest">
<div class="ac-guest-hero">
<img src="logo.png" alt="" class="ac-guest-logo">
<h2>${reg ? "حساب جديد في سجال النخبة" : "أهلاً بك في سجال النخبة"}</h2>
<p>${reg ? "حسابك يفتح لك كل مزايا المنصة" : "سجّل دخولك وكمّل من وين وقفت"}</p>
</div>
<div class="tn-seg ac-auth-seg" role="tablist">
<button type="button" class="${reg ? "" : "active"}" onclick="acSetAuth('login')">تسجيل الدخول</button>
<button type="button" class="${reg ? "active" : ""}" onclick="acSetAuth('register')">حساب جديد</button>
</div>
<div class="account-box ac-auth">
${reg ? `<label class="ac-lbl">الاسم<input type="text" id="registerName" maxlength="40" autocomplete="name" placeholder="اسمك اللي يطلع للناس"></label>` : ""}
<label class="ac-lbl">البريد الإلكتروني<input type="email" id="loginEmail" dir="ltr" autocomplete="email" placeholder="name@example.com"></label>
<label class="ac-lbl">كلمة المرور<span class="ac-pass"><input type="password" id="loginPassword" dir="ltr" autocomplete="${reg ? "new-password" : "current-password"}" placeholder="${reg ? "6 أحرف أو أكثر" : "••••••••"}" onkeydown="if(event.key==='Enter')${reg ? "handleRegister" : "handleLogin"}()"><button type="button" onclick="acTogglePass(this)" aria-label="إظهار كلمة المرور">${ic("lock")}</button></span></label>
<button type="button" class="ac-primary" onclick="${reg ? "handleRegister" : "handleLogin"}()">${reg ? "إنشاء الحساب" : "دخول"}</button>
${reg ? `<p class="ac-terms">بإنشاء الحساب توافق على <a href="#" onclick="event.preventDefault();openInfoPage('privacy')">سياسة الخصوصية</a></p>` : `<button type="button" id="forgotPassBtn" class="forgot-pass-btn" onclick="handleForgotPassword()">نسيت كلمة المرور؟</button>`}
</div>
<div class="ac-perks">
<h4>وش تستفيد من الحساب؟</h4>
<div>${ic("target")}<span>توقّع نتائج المواجهات ونافس على ترتيب الموسم</span></div>
<div>${ic("trophy")}<span>أنشئ بطولاتك الخاصة بينك وبين ربعك</span></div>
<div>${ic("mic")}<span>شارك في البث المباشر بالمايك والجرس</span></div>
<div>${ic("medal")}<span>اجمع الأوسمة وابنِ ملفك</span></div>
</div>
<button type="button" class="ac-ghost" onclick="openSettingsModal()">${ic("settings")} إعدادات المظهر والصوت</button>
</div>`;
}
function acSetAuth(m) { acAuthMode = m === "register" ? "register" : "login"; renderFullAccountPage(); }
function acTogglePass(btn) {
    const inp = btn.parentNode.querySelector("input");
    if (!inp) return;
    inp.type = inp.type === "password" ? "text" : "password";
    btn.classList.toggle("on", inp.type === "text");
}

function renderFullAccountPage() {
    const container = document.getElementById("fullAccountView");
    if (!container) return;
    /* الضيف: ما نعيد الرسم لو نفس النموذج معروض (عشان اللي يكتبه ما ينمسح) */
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
    const lp = acLinkedPlayer(), se = acSeason(), tr = acTournaments();
    const badges = acBadges(lp, se, tr), got = badges.filter(b => b.on).length;
    const joined = acJoinedText();
    const tags = [
        isAdmin ? `<span class="ac-tag gold">${ic("crown")} منظم المنصة</span>` : "",
        lp ? `<span class="ac-tag">${ic("verified")} متسابق: ${escapeHTML(lp.name)}</span>` : "",
        u.fav ? `<span class="ac-tag">${ic("book")} ${escapeHTML(u.fav)}</span>` : ""
    ].join("");
    const fill = [!!u.photoURL, !!(u.bio && u.bio.trim()), !!u.fav].filter(Boolean).length;

    container.innerHTML = `
<div class="profile-full-page ac-page">
<div class="profile-header-card ac-card">
<button class="settings-gear-btn" onclick="openSettingsModal()" title="الإعدادات" aria-label="الإعدادات">${ic("settings")}</button>
<button class="ac-share-btn" onclick="acShareProfile()" title="شارك ملفك" aria-label="شارك ملفك">${ic("share")}</button>
<div class="profile-avatar-wrapper" onclick="triggerProfilePhotoUpload()">
<div class="profile-avatar-large"><img loading="lazy" decoding="async" src="${safeSrc(acAvatar(name, u.photoURL))}" alt=""></div>
<button class="upload-photo-btn" title="تغيير الصورة" aria-label="تغيير الصورة">${ic("camera")}</button>
</div>
<div class="profile-name-container">
<div class="profile-name-text">${escapeHTML(name)}</div>
<button class="edit-name-btn" onclick="promptChangeName()" title="تعديل الاسم" aria-label="تعديل الاسم">${ic("pencil")}</button>
</div>
${u.bio && u.bio.trim() ? `<p class="ac-bio" onclick="acEditBio()">${escapeHTML(u.bio)}</p>` : `<button type="button" class="ac-bio-add" onclick="acEditBio()">${ic("plus")} أضف نبذة عنك</button>`}
${tags ? `<div class="ac-tags">${tags}</div>` : ""}
${joined ? `<div class="ac-joined">${ic("pin")} عضو من ${escapeHTML(joined)}</div>` : ""}
</div>

${fill < 3 ? `<button type="button" class="ac-complete" onclick="openSettingsModal()"><span><b>كمّل ملفك</b><small>${fill} من 3: الصورة والنبذة والتصنيف المفضل</small></span><i style="--p:${Math.round(fill / 3 * 100)}%"></i></button>` : ""}

<div class="ac-stats">
${acStatHTML(se.p || 0, "نقاط الموسم", "gold")}
${acStatHTML(se.rank ? "#" + se.rank : "—", "مركزك في الموسم")}
${acStatHTML(se.picks, "توقعاتك")}
${acStatHTML(tr.owned.length, "بطولاتك")}
</div>

${lp ? `
<div class="ac-sec">
<div class="ac-sec-h"><h4>${ic("trophy")} مسيرتي في ${escapeHTML(ELITE_TITLE)}</h4><button type="button" onclick="openUserProfile(${jsArg(currentUser.uid)}, ${jsArg(lp.name)})">الملف</button></div>
<div class="ac-stats ac-stats-5">
${acStatHTML("#" + lp.rank, "المركز من " + lp.total, "gold")}
${acStatHTML(lp.p.pts, "نقطة")}
${acStatHTML(lp.p.w, "فوز")}
${acStatHTML(lp.p.d, "تعادل")}
${acStatHTML(lp.p.l, "خسارة")}
</div>
${typeof playerFormHTML === "function" ? playerFormHTML(lp.name) : ""}
${lp.next ? `<div class="ac-next">${ic("alarm")} مواجهتك الجاية: <b>${escapeHTML(lp.next.p1.name === lp.name ? lp.next.p2.name : lp.next.p1.name)}</b> · الجولة ${lp.next.round}</div>` : ""}
</div>` : ""}

<div class="ac-sec">
<div class="ac-sec-h"><h4>${ic("users")} بطولاتي</h4><button type="button" onclick="acGoTournaments()">الكل</button></div>
${tr.owned.length || tr.joined.length ? tr.owned.slice(0, 3).map(o => acRowHTML("trophy", o.name, `أنت المنظم · ${o.played}/${o.total} مواجهة`, `acOpenTournament(${jsArg(o.id)})`)).join("") + tr.joined.slice(0, 3).map(o => acRowHTML("target", o.name, `تتابعها · المنظم ${o.ownerName || "-"}`, `acOpenTournament(${jsArg(o.id)})`)).join("")
: `<div class="ac-empty">${ic("trophy")}<span>ما عندك بطولات للحين</span><button type="button" onclick="acGoTournaments(true)">أنشئ بطولتك الأولى</button></div>`}
</div>

<div class="ac-sec">
<div class="ac-sec-h"><h4>${ic("medal")} الأوسمة</h4><span class="ac-count">${got} / ${badges.length}</span></div>
<div class="ac-badges">${badges.map(b => `<div class="ac-badge ${b.on ? "on" : ""}" title="${escapeHTML(b.d)}">${ic(b.ic)}<b>${escapeHTML(b.t)}</b><small>${escapeHTML(b.d)}</small></div>`).join("")}</div>
</div>

<div class="ac-sec ac-links">
${acRowHTML("target", "توقعاتي وترتيب الموسم", "", "showTab(null,'season')")}
${acRowHTML("settings", "الإعدادات", "المظهر والصوت والإشعارات والخصوصية", "openSettingsModal()")}
${acRowHTML("bell", "الإشعارات", typeof notifOn === "function" && notifOn() ? "مفعّلة" : "مقفلة", "openSettingsModal('notif')")}
${acRowHTML("share", "ادعُ ربعك", "شارك رابط المنصة", "shareSite()")}
${acRowHTML("rocket", "ما الجديد", "", "openInfoPage('whatsNew')")}
${acRowHTML("book", "عن المنصة", "", "openInfoPage('about')")}
</div>

<button type="button" class="logout-button ac-logout" onclick="handleLogout()">${ic("logout")} تسجيل الخروج</button>
</div>`;
}

function acGoTournaments(create) {
    showTab(null, "tournaments");
    if (typeof tnSetList === "function") tnSetList("private");
    if (create && typeof tnOpenCreate === "function") setTimeout(tnOpenCreate, 200);
    window.scrollTo(0, 0);
}
function acOpenTournament(id) {
    showTab(null, "tournaments");
    setTimeout(() => tnOpenPrivate(id), 60);
}
async function acShareProfile() {
    const name = acName(), lp = acLinkedPlayer(), se = acSeason();
    const lines = [`${name} على سجال النخبة`];
    if (lp) lines.push(`المركز ${lp.rank} في ${ELITE_TITLE} (${lp.p.pts} نقطة)`);
    if (se.rank) lines.push(`المركز ${se.rank} في ترتيب الموسم (${se.p} نقطة)`);
    lines.push("https://sijal.feekaro.com/");
    const text = lines.join("\n");
    if (navigator.share) { try { await navigator.share({ title: name, text: text }); } catch (e) {} return; }
    try { await navigator.clipboard.writeText(text); roomToast("انتسخ ملفك", "check-circle"); } catch (e) { window.open("https://wa.me/?text=" + encodeURIComponent(text), "_blank"); }
}

async function acEditBio() {
    if (!currentUser) return;
    const cur = (currentUserDocData && currentUserDocData.bio) || "";
    let v = await uiPrompt(`نبذة قصيرة عنك (${AC_BIO_MAX} حرف بالكثير). تطلع في ملفك:`, cur, { placeholder: "مثلاً: أحب التاريخ والجغرافيا" });
    if (v === null) return;
    v = String(v).replace(/\s+/g, " ").trim().slice(0, AC_BIO_MAX);
    acSaveUser({ bio: v || firebase.firestore.FieldValue.delete() }, "انحفظت النبذة");
}
function acSetFav(cat) {
    const cur = (currentUserDocData && currentUserDocData.fav) || "";
    acSaveUser({ fav: cat && cat !== cur ? cat : firebase.firestore.FieldValue.delete() }, cat && cat !== cur ? "انحفظ تصنيفك المفضل" : "انشال التصنيف المفضل");
}
function acSaveUser(fields, msg) {
    if (!currentUser || !firebaseDB) return;
    firebaseDB.collection("users").doc(currentUser.uid).set(Object.assign({}, fields, { updatedAt: firebase.firestore.FieldValue.serverTimestamp() }), { merge: true })
        .then(() => { if (msg) roomToast(msg, "check-circle"); })
        .catch(err => alert("ما انحفظ: " + authErrAr(err)));
}

/* ===== الإعدادات: صفحة كاملة بأقسام ===== */
let acSettingsFocus = "";
function openSettingsModal(focus) {
    acSettingsFocus = typeof focus === "string" ? focus : "";
    acPaintSettings();
    openModal("settingsModal");
    if (acSettingsFocus) setTimeout(() => { const el = document.getElementById("st-" + acSettingsFocus); if (el) el.scrollIntoView({ block: "start" }); }, 80);
}
function stToggle(on, action, label) {
    return `<button type="button" class="st-sw ${on ? "on" : ""}" role="switch" aria-checked="${on}" aria-label="${escapeHTML(label || "")}" onclick="${action}"><i></i></button>`;
}
function stRow(icon, title, sub, right, action) {
    const inner = `<span class="st-ic">${ic(icon)}</span><span class="st-b"><b>${title}</b>${sub ? `<small>${sub}</small>` : ""}</span>${right || ""}`;
    return action ? `<button type="button" class="st-row" onclick="${action}">${inner}</button>` : `<div class="st-row">${inner}</div>`;
}
function stPref(k, label) { return stToggle(!!prefGet(k), `stFlip('${k}')`, label); }
function stFlip(k) { prefSet(k, !prefGet(k)); acPaintSettings(); }
function stSet(k, v) { prefSet(k, v); acPaintSettings(); }

function acPaintSettings() {
    const body = document.getElementById("settingsModalBody");
    if (!body) return;
    const sc = body.scrollTop;
    const u = currentUserDocData || {};
    const signed = !!currentUser;
    const voice = typeof bcVoiceOn !== "undefined" ? bcVoiceOn : true;
    const notif = typeof notifOn === "function" && notifOn();
    const ver = (typeof APP_VERSION !== "undefined" && APP_VERSION) || "";
    body.innerHTML = `
<div class="st-page">
${signed ? `
<div class="st-me">
<img src="${safeSrc(acAvatar(acName(), u.photoURL))}" alt="">
<span><b>${escapeHTML(acName())}</b><small dir="ltr">${escapeHTML(currentUser.email || "")}</small></span>
</div>
<h5 class="st-h" id="st-account">الحساب</h5>
<div class="st-group">
${stRow("pencil", "الاسم", escapeHTML(acName()), `<span class="st-go">${ic("chevron-right")}</span>`, "promptChangeName()")}
${stRow("camera", "الصورة الشخصية", u.photoURL ? "اضغط لتغييرها" : "ما فيه صورة", u.photoURL ? `<span class="st-mini danger" onclick="event.stopPropagation();removeProfilePhoto()">حذف</span>` : `<span class="st-go">${ic("chevron-right")}</span>`, "triggerProfilePhotoUpload()")}
${stRow("message", "النبذة", u.bio ? escapeHTML(u.bio) : "اكتب سطر عنك", `<span class="st-go">${ic("chevron-right")}</span>`, "acEditBio()")}
<div class="st-row st-col"><span class="st-ic">${ic("book")}</span><span class="st-b"><b>تصنيفك المفضل</b><small>يطلع في ملفك</small></span>
<div class="st-chips">${AC_FAV_CATS.map(c => `<button type="button" class="${u.fav === c ? "on" : ""}" onclick="acSetFav(${jsArg(c)})">${escapeHTML(c)}</button>`).join("")}</div></div>
${stRow("lock", "تغيير كلمة المرور", "", `<span class="st-go">${ic("chevron-right")}</span>`, "acChangePassword()")}
</div>` : `
<div class="st-guest">${ic("user")}<span>سجّل دخولك عشان تعدّل ملفك وتحفظ توقعاتك وبطولاتك</span><button type="button" onclick="goBackModal();showTab(null,'accountTab')">دخول</button></div>`}

<h5 class="st-h" id="st-look">المظهر</h5>
<div class="st-group">
<div class="st-row st-col"><span class="st-ic">${ic("square")}</span><span class="st-b"><b>لون المنصة</b><small>${escapeHTML((PREF_ACCENTS[prefGet("accent")] || PREF_ACCENTS.blue).n)}</small></span>
<div class="st-colors">${Object.keys(PREF_ACCENTS).map(k => `<button type="button" class="${prefGet("accent") === k ? "on" : ""}" style="--c:${PREF_ACCENTS[k].a};--c2:${PREF_ACCENTS[k].b}" onclick="stSet('accent','${k}')" aria-label="${escapeHTML(PREF_ACCENTS[k].n)}"></button>`).join("")}</div></div>
<div class="st-row st-col"><span class="st-ic">${ic("sliders")}</span><span class="st-b"><b>حجم الخط</b><small>للصفحات (البث بحجمه)</small></span>
<div class="st-seg">${Object.keys(PREF_FONTS).map(k => `<button type="button" class="${prefGet("font") === k ? "on" : ""}" onclick="stSet('font','${k}')">${PREF_FONTS[k][0]}</button>`).join("")}</div></div>
${stRow("zap", "تقليل الحركة", "يوقف الحركات والانتقالات (يريّح الجوال)", stPref("motion", "تقليل الحركة"))}
${stRow("chart", "الجداول المضغوطة", "صفوف أقصر في الترتيب", stPref("compact", "الجداول المضغوطة"))}
<div class="st-row st-col"><span class="st-ic">${ic("home")}</span><span class="st-b"><b>الصفحة اللي تنفتح أول</b></span>
<div class="st-seg">${Object.keys(PREF_TABS).map(k => `<button type="button" class="${prefGet("startTab") === k ? "on" : ""}" onclick="stSet('startTab','${k}')">${PREF_TABS[k]}</button>`).join("")}</div></div>
</div>

<h5 class="st-h" id="st-sound">البث والصوت</h5>
<div class="st-group">
${stRow("megaphone", "صوت المذيع", "المذيع يقرا الأسئلة والنتائج", stToggle(voice, "acToggleVoice()", "صوت المذيع"))}
<div class="st-row st-col"><span class="st-ic">${ic("volume-2")}</span><span class="st-b"><b>مؤثرات البث</b><small>${prefGet("sfx")}%</small></span>
<input type="range" class="st-range" min="0" max="100" step="5" value="${prefGet("sfx")}" oninput="this.closest('.st-row').querySelector('small').textContent=this.value+'%'" onchange="stSet('sfx', Number(this.value))" aria-label="مستوى مؤثرات البث"></div>
${stRow("hand", "الاهتزاز", "مع الجرس والتنبيهات", stPref("vib", "الاهتزاز"))}
${stRow("message", "إيموجيات الجمهور", "التفاعلات اللي تطير في البث", stPref("rx", "إيموجيات الجمهور"))}
</div>

<h5 class="st-h" id="st-notif">الإشعارات</h5>
<div class="st-group">
${stRow("bell", "الإشعارات", notif ? "مفعّلة في هالجهاز" : "مقفلة", stToggle(notif, "acNotifMaster()", "الإشعارات"))}
${notif ? `
${stRow("trophy", "النتائج الجديدة", "", stPref("n_res", "النتائج الجديدة"))}
${stRow("clapper", "البث (بدايته وموعده)", "", stPref("n_live", "البث"))}
${stRow("target", "دورك في البث", "", stPref("n_turn", "دورك في البث"))}
${stRow("mic", "الغرفة الصوتية", "", stPref("n_room", "الغرفة الصوتية"))}` : ""}
</div>

<h5 class="st-h" id="st-data">البيانات والخصوصية</h5>
<div class="st-group">
${signed ? stRow("download", "نزّل نسخة من بياناتك", "ملفك وتوقعاتك وبطولاتك (JSON)", `<span class="st-go">${ic("chevron-right")}</span>`, "acDownloadData()") : ""}
${stRow("lock", "سياسة الخصوصية", "", `<span class="st-go">${ic("chevron-right")}</span>`, "openInfoPage('privacy')")}
${stRow("trash", "مسح الذاكرة المؤقتة", "لو شي ما تحدّث، يعيد تحميل المنصة", `<span class="st-go">${ic("chevron-right")}</span>`, "acClearCache()")}
${stRow("undo", "رجّع الإعدادات الأصلية", "المظهر والصوت والإشعارات", `<span class="st-go">${ic("chevron-right")}</span>`, "acResetPrefs()")}
</div>

<h5 class="st-h">عن المنصة</h5>
<div class="st-group">
${stRow("rocket", "ما الجديد", "", `<span class="st-go">${ic("chevron-right")}</span>`, "openInfoPage('whatsNew')")}
${stRow("book", "عن سجال النخبة", "", `<span class="st-go">${ic("chevron-right")}</span>`, "openInfoPage('about')")}
${stRow("share", "شارك المنصة", "", `<span class="st-go">${ic("chevron-right")}</span>`, "shareSite()")}
${stRow("download", "ثبّت التطبيق", "", `<span class="st-go">${ic("chevron-right")}</span>`, "installPwa()")}
</div>

${signed ? `
<div class="st-group st-danger">
${stRow("logout", "تسجيل الخروج", "", "", "handleLogout()")}
${stRow("trash", "حذف الحساب نهائياً", "يحذف ملفك وتوقعاتك وبطولاتك الخاصة", "", "acDeleteAccount()")}
</div>` : ""}
<div class="st-foot">SIJAL ELITE${ver ? " · " + escapeHTML(ver) : ""}</div>
</div>`;
    body.scrollTop = sc;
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
    if (!await uiConfirm("نمسح الملفات المحفوظة في الجهاز ونعيد تحميل المنصة؟ حسابك وإعداداتك ما تتأثر.", { ok: "امسح وحدّث", danger: false })) return;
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

/* كلمة المرور: لازم الحالية (Firebase يطلب دخول حديث قبل التغيير) */
async function acReauth(why) {
    const pass = await uiPrompt(why || "اكتب كلمة المرور الحالية:", "", { type: "password", placeholder: "كلمة المرور الحالية" });
    if (!pass) return false;
    try {
        const cred = firebase.auth.EmailAuthProvider.credential(currentUser.email, pass);
        await currentUser.reauthenticateWithCredential(cred);
        return true;
    } catch (err) { alert("كلمة المرور غلط: " + authErrAr(err)); return false; }
}
async function acChangePassword() {
    if (!currentUser) return;
    if (!await acReauth("عشان نغيّر كلمة المرور، اكتب الحالية أول:")) return;
    const p1 = await uiPrompt("كلمة المرور الجديدة (6 أحرف أو أكثر):", "", { type: "password", placeholder: "كلمة المرور الجديدة" });
    if (!p1) return;
    if (p1.length < 6) return alert("كلمة المرور لازم 6 أحرف أو أكثر");
    const p2 = await uiPrompt("اكتبها مرة ثانية للتأكيد:", "", { type: "password", placeholder: "تأكيد كلمة المرور" });
    if (p2 !== p1) return alert("الكلمتين مو نفس الشي");
    try { await currentUser.updatePassword(p1); roomToast("تغيّرت كلمة المرور", "check-circle"); }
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
    if (!await uiConfirm("حذف الحساب نهائي وما يرجع: ملفك وصورتك وتوقعاتك ونقاط الموسم وبطولاتك الخاصة كلها تنحذف.", { title: "حذف الحساب", ok: "أكمل", danger: true })) return;
    const word = await uiPrompt("للتأكيد اكتب كلمة: حذف", "", { placeholder: "حذف" });
    if (!word || word.trim() !== "حذف") return;
    if (!await acReauth("آخر خطوة: اكتب كلمة المرور:")) return;
    const uid = currentUser.uid, db = firebaseDB;
    try {
        const pr = await db.collection("predictions").where("userId", "==", uid).get();
        await Promise.all(pr.docs.map(d => d.ref.delete().catch(() => {})));
        const t = await db.collection("privateTournaments").where("ownerUid", "==", uid).get();
        await Promise.all(t.docs.map(d => d.ref.delete().catch(() => {})));
        await db.collection("contacts").doc(uid).delete().catch(() => {});
        await db.collection("users").doc(uid).delete();
        await currentUser.delete();
        try { localStorage.removeItem(TN_JOINED_KEY); } catch (e) {}
        closeAllModalsDirectly();
        alert("انحذف حسابك. شكراً إنك كنت معنا.");
    } catch (err) { alert("ما اكتمل الحذف: " + authErrAr(err)); }
}


async function promptChangeName() {
if(!currentUser) return;
let currentName = (currentUserDocData && currentUserDocData.name) ? currentUserDocData.name : (currentUser.displayName || "");
let newName = await uiPrompt("أدخل الاسم الجديد:", currentName);

if(newName && newName.trim() && newName.trim() !== currentName) {
newName = newName.trim().replace(/\s+/g, " ").slice(0, 40);
firebaseDB.collection("users").doc(currentUser.uid).set({
name: newName,
updatedAt: firebase.firestore.FieldValue.serverTimestamp()
}, { merge: true })
.then(() => {
roomToast("تغيّر اسمك", "check-circle");
})
.catch(err => alert("حدث خطأ أثناء تعديل الاسم: " + err.message));
}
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
