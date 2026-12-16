/* حالة التطبيق، النوافذ، دخول المسؤول، المتسابقين، توليد المواجهات، التحميل والحفظ من Firebase */
const ADMIN_EMAIL = "moha1221aaa@gmail.com";

let firebaseReady = false;
let firebaseDB = null;
let firebaseAuth = null;

let isAdmin = false;
let notifyEnabled = false;
let isInitialLoad = true;

let adminClicks = 0;
let adminTimer = null;

let currentUser = null;
let currentUserDocData = null;
/* 16 ديسمبر 2026 (محمد: "أحيان أدخل المنصة يطلع تسجيل دخول"): Firebase يرجّع الحساب بعد ما تتحمّل مكتبته،
   وقبلها الصفحة كانت ترسم الضيف. thq:in يتذكر إن الجهاز مسجّل، فلين يرد Firebase (أو 8 ث) نعرض انتظار بدل نموذج الدخول */
let authReady = false;
function authPending() { if (authReady || currentUser) return false; try { return localStorage.getItem("thq:in") === "1"; } catch (e) { return false; } }

let playerLinks = {};
let leagueTrial = null;   /* league/current.trial لو المسابقة التجريبية شغالة */
/* 9 ديسمبر 2026: true بعد ما توصل بيانات الدوري من السيرفر (مو النسخة المحفوظة في الجوال). بدء البث ينتظرها،
   لأن 8 ديسمبر البث انفتح من النسخة المحفوظة (كانت بدون trial) فصار بث الجولة 1 الحقيقي بدل التجربة */
let leagueFresh = false, leagueSnapSig = "";

let usersRankingListener = null;
let userProfileDocListener = null;
let videosListener = null;

let cachedUsersData = {};
/* صور Cloudinary بحجم صغير (بدل الصورة الكاملة) عشان الموقع يفتح أسرع */
function cdnThumb(url, size) {
    size = size || 160;
    if (!url || typeof url !== "string" || url.indexOf("res.cloudinary.com") === -1 || url.indexOf("/upload/") === -1) return url;
    if (/\/upload\/[^/]*(w_|c_fill)/.test(url)) return url;
    return url.replace("/upload/", `/upload/w_${size},h_${size},c_fill,g_face,q_auto,f_auto/`);
}
function thumbUser(u) { if (u && u.photoURL) u.photoURL = cdnThumb(u.photoURL); return u; }
let activeModalId = null;

window.addEventListener('DOMContentLoaded', () => {
    renderCachedLeague();
    try {
        if (!firebase.apps.length) {
            firebase.initializeApp(firebaseConfig);
        }
        firebaseDB = firebase.firestore();
        firebaseAuth = firebase.auth();
        firebaseReady = true;

        document.getElementById("debugText").textContent = "تم الاتصال بـ Firebase بنجاح";

        setTimeout(() => { if (!authReady) { authReady = true; renderFullAccountPage(); if (typeof renderHomeSoon === "function") renderHomeSoon(); } }, 8000);
        firebaseAuth.onAuthStateChanged(user => {
            currentUser = user;
            authReady = true;
            try { if (user) localStorage.setItem("thq:in", "1"); else localStorage.removeItem("thq:in"); } catch (e) {}
            if (user) {
                isAdmin = (user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase());
                if (isAdmin) setTimeout(() => { if (typeof recResume === "function") recResume(); }, 6000);   /* تسجيل بث باقي في الجهاز (record.js) */
                listenToUserProfileDoc(user.uid);
            } else {
                isAdmin = false;
                currentUserDocData = null;
            }

            const addBtn = document.getElementById("addVideoBtn");
            if (addBtn) addBtn.style.display = isAdmin ? "block" : "none";

            const resetBtn = document.getElementById("resetButton");
            if (resetBtn) resetBtn.style.display = isAdmin ? "block" : "none";

            const adminControls = document.getElementById("adminControls");
            if (adminControls) adminControls.style.display = isAdmin ? "block" : "none";
            if (typeof renderHomeSoon === "function") renderHomeSoon();

            table();
            renderMatches();
            if (typeof renderLiveBars === "function") renderLiveBars();   /* زر «إنهاء» على شريط البث للمنظم */
            renderFullAccountPage();
            if (typeof renderHomeSeason === "function") { pbSeasonCache = null; pbMonthCache = {}; renderHomeSeason(); }
if (typeof renderHomeSoon === "function") renderHomeSoon();
            renderLeagueSummary();
            renderRoomUI();
            if (typeof renderTournamentsPage === "function") renderTournamentsPage();
            if (typeof renderMajlis === "function") renderMajlis();
            renderLiveBars();
            if (openLiveId) { liveLastSig = ""; renderLiveScreen(); }
        });

        loadFromFirebase();
        startUsersListener();
        initRoomFeature();
        initLiveMatches();
        initTournaments();
        initMajlis();
    } catch (err) {
        console.error(err);
        document.getElementById("debugText").textContent = "خطأ في الاتصال بقواعد البيانات";
    }
});

window.addEventListener('popstate', function(e) {
    /* صفحة داخل نافذة (الإعدادات وإعدادات البطولة): الرجوع يرجع صفحة بس، js/spages.js */
    if (typeof spPopState === "function" && spPopState(e.state)) return;
    closeAllModalsDirectly();
    const st = e.state || {};
    /* طاولة السوم فوق الغرفة: الرجوع يسكّرها بس ويخلي الغرفة مفتوحة */
    if (typeof somIsOpen !== "undefined" && somIsOpen && !st.somOpen) { somClose(true); return; }
    if (typeof baraIsOpen !== "undefined" && baraIsOpen && !st.baraOpen) { baraClose(true); return; }
    if (!st.liveOpen && typeof closeLiveScreen === "function") closeLiveScreen(true);
    if (!st.roomOpen && !st.liveOpen && typeof closeRoomScreen === "function") closeRoomScreen(true);
    /* حالة التنقل (التبويب، صفحة البطولة، الجلسة): js/nav.js */
    if (st.nav && typeof navApply === "function") navApply(st.nav);
});

function openModal(modalId) {
    let modal = document.getElementById(modalId);
    if(!modal) return;
    
    if (!activeModalId) {
        window.history.pushState({ modalOpen: modalId }, '');
    }
    activeModalId = modalId;
    modal.classList.add("active");
}

function goBackModal() {
    if(activeModalId && window.history.state && window.history.state.modalOpen) {
        window.history.back();
    } else {
        closeAllModalsDirectly();
    }
}

function closeAllModalsDirectly() {
    activeModalId = null;
    document.querySelectorAll(".modal-overlay").forEach(m => m.classList.remove("active"));
}

function escapeHTML(value) {
return String(value || "")
.replace(/&/g,"&amp;")
.replace(/</g,"&lt;")
.replace(/>/g,"&gt;")
.replace(/"/g,"&quot;")
.replace(/'/g,"&#039;");
}
/* قيمة داخل onclick="fn(...)": JSON يحمي النص داخل JS، و escapeHTML يحميه داخل الخاصية.
   escapeHTML بروحه ما يكفي لأن المتصفح يفك &#039; قبل ما يشغّل الكود. */
function jsArg(value) {
return escapeHTML(JSON.stringify(String(value == null ? "" : value)));
}
/* رابط صورة أو فيديو داخل src="...": يقبل https و http والروابط الداخلية و blob بس، ويرجعه محمي */
function safeSrc(url) {
let u = String(url == null ? "" : url).trim();
if (!u) return "";
if (!/^(https?:\/\/|\/(?!\/)|blob:|data:image\/(png|jpe?g|gif|webp);)/i.test(u)) return "";
return escapeHTML(u);
}

function adminClick() {
adminClicks++;
clearTimeout(adminTimer);
adminTimer = setTimeout(() => { adminClicks = 0; }, 2000);
if(adminClicks >= 5) {
adminClicks = 0;
loginAdmin();
}
}

async function loginAdmin() {
if(!firebaseReady || !firebaseAuth) return alert("Firebase غير متصل");
if(firebaseAuth.currentUser) return alert("يوجد حساب مسجل دخول بالفعل");

let email = await uiPrompt("اكتب بريد المسؤول", "", { title: "دخول المسؤول", ok: "التالي", placeholder: "name@example.com" });
if(!email) return;
let password = await uiPrompt("اكتب كلمة المرور", "", { type: "password", title: "دخول المسؤول", ok: "دخول" });
if(!password) return;

email = email.trim().toLowerCase();
if(email !== ADMIN_EMAIL.toLowerCase()) return alert("هذا ليس بريد المسؤول");

document.getElementById("firebaseStatus").textContent = "جاري تسجيل دخول المسؤول...";

firebaseAuth.signInWithEmailAndPassword(email, password)
.then(() => alert("تم تسجيل دخول المسؤول بنجاح"))
.catch(error => {
console.log(error);
alert("فشل تسجيل الدخول\n\n" + authErrAr(error));
});
}

/* رسائل أخطاء تسجيل الدخول بالعربي */
function authErrAr(err) {
    const c = (err && err.code) || "";
    const m = {
        "auth/invalid-email": "البريد الإلكتروني مكتوب غلط.",
        "auth/user-not-found": "ما فيه حساب بهذا البريد. لو حسابك من قبل، الحسابات القديمة انحذفت: أنشئ حساب جديد.",
        "auth/wrong-password": "كلمة المرور غلط.",
        "auth/invalid-credential": "البريد أو كلمة المرور غلط.",
        "auth/invalid-login-credentials": "البريد أو كلمة المرور غلط.",
        "auth/too-many-requests": "حاولت كثير. انتظر شوي وجرّب مرة ثانية.",
        "auth/network-request-failed": "فيه مشكلة في الاتصال بالإنترنت. تأكد من النت وجرّب مرة ثانية.",
        "auth/email-already-in-use": "هذا البريد مسجّل قبل. سجّل دخول بدل ما تنشئ حساب جديد.",
        "auth/weak-password": "كلمة المرور ضعيفة. لازم تكون 6 أحرف أو أكثر.",
        "auth/user-disabled": "هذا الحساب موقوف.",
        "auth/unauthorized-domain": "هذا الرابط مو مسموح له بتسجيل الدخول. كلّم المنظم.",
        "auth/operation-not-allowed": "طريقة تسجيل الدخول هذي مقفلة. كلّم المنظم.",
        "auth/missing-password": "اكتب كلمة المرور.",
        "auth/missing-email": "اكتب بريدك الإلكتروني.",
        "permission-denied": "ما عندك صلاحية لهذي العملية."
    };
    return m[c] || ("صار خطأ غير متوقع، جرّب مرة ثانية." + (c ? " (" + c + ")" : ""));
}

let players = [
"سعود", "احمد", "عبدالملك", "عبدالله", "محمد", "عبدالعزيز",
"حسام", "عبدالرحمن", "مشاري", "علول", "ياي", "خلود"
].map(name => ({ name:name, w:0, d:0, l:0, gf:0, ga:0, pts:0 }));

function getPlayerAvatar(playerName, links) {
let linkedUid = (links || playerLinks)[playerName];
if(linkedUid && cachedUsersData[linkedUid]) {
let userData = cachedUsersData[linkedUid];
if(userData.photoURL) {
return { url: userData.photoURL, isVerified: true };
}
}
let cleanName = (playerName || "P").trim();
let firstChar = cleanName.charAt(0);
let encoded = encodeURIComponent(firstChar);
let defaultUrl = `https://ui-avatars.com/api/?name=${encoded}&length=1&background=2563eb&color=ffffff&bold=true&size=128`;
return { url: defaultUrl, isVerified: !!linkedUid };
}

let matches = [];

function buildScheduleSingle(list, double) {
    let matches = [];

    let arr = [...list].sort(() => Math.random() - 0.5);
    let n = arr.length;

    if (n % 2 !== 0) {
        arr.push({ name: "راحة" });
        n++;
    }

    const totalRounds = n - 1;
    const half = n / 2;

    const homeAwayHistory = {};
    list.forEach(player => {
        homeAwayHistory[player.name] = [];
    });

    for (let r = 0; r < totalRounds; r++) {

        const roundMatches = [];

        for (let i = 0; i < half; i++) {
            const a = arr[i];
            const b = arr[n - 1 - i];

            if (a.name !== "راحة" && b.name !== "راحة") {
                roundMatches.push({
                    a: a,
                    b: b
                });
            }
        }

        let tempRoundList = [];

        roundMatches.forEach((pair, index) => {
            let a = pair.a;
            let b = pair.b;

            let aHistory = homeAwayHistory[a.name] || [];
            let bHistory = homeAwayHistory[b.name] || [];

            let aLast = aHistory.length > 0 ? aHistory[aHistory.length - 1] : null;
            let bLast = bHistory.length > 0 ? bHistory[bHistory.length - 1] : null;

            let p1, p2;

            if (aLast === "H" && bLast === "A") {
                p1 = b; p2 = a;
            } else if (aLast === "A" && bLast === "H") {
                p1 = a; p2 = b;
            } else if (aLast === "H") {
                p1 = b; p2 = a;
            } else if (aLast === "A") {
                p1 = a; p2 = b;
            } else if (bLast === "H") {
                p1 = a; p2 = b;
            } else if (bLast === "A") {
                p1 = b; p2 = a;
            } else {
                if ((r + index) % 2 === 0) {
                    p1 = a; p2 = b;
                } else {
                    p1 = b; p2 = a;
                }
            }

            tempRoundList.push({
                p1: p1,
                p2: p2,
                s1: "",
                s2: "",
                round: r + 1
            });

            homeAwayHistory[p1.name].push("H");
            homeAwayHistory[p2.name].push("A");
        });

        tempRoundList.sort(() => Math.random() - 0.5);
        matches.push(...tempRoundList);

        arr.splice(1, 0, arr.pop());
    }

    const firstLegRounds = totalRounds;
    for (let r = 1; double !== false && r <= firstLegRounds; r++) {
        let leg1Matches = matches.filter(m => m.round === r);
        let leg2Matches = leg1Matches.map(m => ({
            p1: m.p2,
            p2: m.p1,
            s1: "",
            s2: "",
            round: r + firstLegRounds
        }));
        
        leg2Matches.sort(() => Math.random() - 0.5);
        matches.push(...leg2Matches);
    }
    return matches;
}

/* مجموعات مثل دوري أبطال أوروبا وكأس العالم: groups = [{ n: "أ", p: ["اسم", ...] }]، كل مجموعة دوري لحالها (ذهاب وإياب لو double)،
   والجولة r فيها مواجهات كل المجموعات (m.g = رقم المجموعة). بدون groups يرجع دوري واحد زي قبل */
const GROUP_NAMES = ["أ", "ب", "ج", "د", "هـ", "و", "ز", "ح"];
function buildSchedule(list, double, groups) {
    if (!groups || groups.length < 2) return buildScheduleSingle(list, double);
    const byName = {}; list.forEach(p => { byName[p.name] = p; });
    let out = [], span = 0;
    groups.forEach((g, gi) => {
        const ms = buildScheduleSingle(g.p.map(n => byName[n]).filter(Boolean), false);
        ms.forEach(m => { m.g = gi; span = Math.max(span, m.round); });
        out = out.concat(ms);
    });
    if (double !== false) {
        const leg1 = out.slice();
        leg1.forEach(m => out.push({ p1: m.p2, p2: m.p1, s1: "", s2: "", round: m.round + span, g: m.g }));
    }
    return out;
}
/* قرعة المجموعات: نخلط الأسماء ونوزعها واحد واحد على المجموعات */
function drawGroups(names, n) {
    n = Math.max(1, Math.min(GROUP_NAMES.length, Math.floor(n) || 1));
    if (n < 2) return null;
    const arr = names.slice().sort(() => Math.random() - 0.5);
    const gs = Array.from({ length: n }, (_, i) => ({ n: GROUP_NAMES[i], p: [] }));
    arr.forEach((name, i) => gs[i % n].p.push(name));
    return gs;
}
/* المجموعات المحفوظة تنفع بس لو تطابق المتسابقين الحاليين (التجربة ورجوع الأصلي يغيّرون الأسماء) */
function groupsValid(groups, names) {
    if (!Array.isArray(groups) || groups.length < 2) return false;
    const all = [].concat.apply([], groups.map(g => g && g.p || []));
    return all.length === names.length && new Set(all).size === all.length && names.every(n => all.indexOf(n) !== -1);
}

let leagueGroups = null;   /* league/current.groups لو الدوري مجموعات */
let leagueKo = null;       /* league/current.ko: الأدوار الإقصائية (js/knockout.js) */
function generateMatches(groupCount) {
    leagueKo = null;   /* قرعة جديدة تمسح النتايج، فالإقصائيات بعد */
    if (groupCount !== undefined) leagueGroups = drawGroups(players.map(p => p.name), groupCount);
    else if (leagueGroups && !groupsValid(leagueGroups, players.map(p => p.name))) leagueGroups = null;
    matches = buildSchedule(players, true, leagueGroups);
}

async function addNewPlayerPrompt() {
if(!isAdmin) return;
let name = await uiPrompt("أدخل اسم المتسابق الجديد:");
if(!name || !name.trim()) return;

name = name.trim();
if(players.some(p => p.name === name)) {
return alert("المتسابق موجود بالفعل بنفس الاسم!");
}

players.push({ name: name, w:0, d:0, l:0, gf:0, ga:0, pts:0 });
if(leagueGroups) { /* المتسابق الجديد ينضاف لأصغر مجموعة */
let small = leagueGroups.reduce((a, g) => g.p.length < a.p.length ? g : a, leagueGroups[0]);
leagueGroups = leagueGroups.map(g => ({ n: g.n, p: g === small ? g.p.concat([name]) : g.p.slice() }));
}
generateMatches();
table();
renderMatches();
save();
alert(`تم إضافة المتسابق "${name}" وإعادة بناء جدول المواجهات بنجاح!`);
}

async function reDrawMatches() {
if(!isAdmin) return;
let max = Math.max(1, Math.min(GROUP_NAMES.length, Math.floor(players.length / 3)));
let ans = await uiPrompt(`كم مجموعة؟ اكتب 1 لدوري واحد، أو رقم من 2 لين ${max} لنظام المجموعات (مثل دوري أبطال أوروبا، 3 متسابقين على الأقل في المجموعة).`, String(leagueGroups ? leagueGroups.length : 1));
if(ans === null) return;
let n = parseInt(ans, 10);
if(!(n >= 1 && n <= max)) return alert(`اكتب رقم من 1 لين ${max}`);
if(!await uiConfirm(`هل أنت متأكد من إعادة القرعة ${n > 1 ? "بـ " + n + " مجموعات" : "بدوري واحد"}؟ سيتم مسح أي نتائج سابقة.`)) return;

generateMatches(n);
table();
renderMatches();
save();
alert("تمت إعادة القرعة بنجاح!");
}

function serializeMatches() {
return matches.map(m => { const o = { p1:m.p1.name, p2:m.p2.name, s1:m.s1, s2:m.s2, round:m.round }; if(m.g != null) o.g = m.g; return o; });
}

function getMatchId(m) {
return `r${m.round}_${m.p1.name}_${m.p2.name}`;
}

/* بيانات الدوري (المتسابقين والمواجهات) تنحفظ في الجوال، فالترتيب يطلع على طول وحتى بدون نت، وبعدين يتحدث من Firebase */
const LEAGUE_CACHE_KEY = "masro7_league_v1";
function applyLeagueData(data) {
if(data.playersList && Array.isArray(data.playersList)) {
players = data.playersList.map(name => ({ name:name, w:0, d:0, l:0, gf:0, ga:0, pts:0 }));
}

if(data.matches) {
matches = data.matches.map(m => {
let p1Obj = players.find(p => p.name === m.p1) || { name:m.p1, w:0,d:0,l:0,gf:0,ga:0,pts:0 };
let p2Obj = players.find(p => p.name === m.p2) || { name:m.p2, w:0,d:0,l:0,gf:0,ga:0,pts:0 };
const o = { p1:p1Obj, p2:p2Obj, s1:m.s1, s2:m.s2, round:m.round }; if(m.g != null) o.g = m.g; return o;
});
}
leagueGroups = groupsValid(data.groups, players.map(p => p.name)) ? data.groups : null;
leagueKo = koValid(data.ko, players.map(p => p.name)) ? data.ko : null;
playerLinks = data.playerLinks || {};
leagueTrial = data.trial || null;
}
function renderLeagueAll() {
renderTrialUI();
table();
renderMatches();
renderFullAccountPage();
renderLeagueSummary();
if (typeof renderHomeSeason === "function") { pbSeasonCache = null; pbMonthCache = {}; renderHomeSeason(); }
if (typeof renderHomeSoon === "function") renderHomeSoon();
}

// تشتغل قبل Firebase: بدون نت مكتبة Firebase نفسها ما تتحمل، فالنسخة المحفوظة هي اللي تطلع
function renderCachedLeague() {
try {
const cached = JSON.parse(localStorage.getItem(LEAGUE_CACHE_KEY) || "null");
if(cached && isInitialLoad && Array.isArray(cached.matches) && cached.matches.length) { applyLeagueData(cached); renderLeagueAll(); }
} catch(e) {}
}

function loadFromFirebase() {
if(!firebaseReady || !firebaseDB) return;

firebaseDB.collection("league").doc("current").onSnapshot({ includeMetadataChanges: true }, doc => {
const wasFresh = leagueFresh;
if (doc.metadata && doc.metadata.fromCache) { if (!doc.exists) return; } else leagueFresh = true;
/* includeMetadataChanges يرسل نفس البيانات مرة ثانية لما توصل من السيرفر: ما نعيد رسم كل شي */
let sigNow = "";
try { sigNow = doc.exists ? JSON.stringify(doc.data()) : "-"; } catch (e) {}
if (sigNow && sigNow === leagueSnapSig) { if (!wasFresh && leagueFresh) renderMatches(); return; }
leagueSnapSig = sigNow;
if(doc.exists) {
let data = doc.data();
isInitialLoad = false;
applyLeagueData(data);
try { localStorage.setItem(LEAGUE_CACHE_KEY, JSON.stringify({ playersList: data.playersList || [], matches: data.matches || [], playerLinks: data.playerLinks || {}, groups: data.groups || null, ko: data.ko || null, trial: data.trial || null })); } catch(e) {}
} else {
generateMatches();
}
/* وقت البث: الرسم يتأجل لين تنقفل شاشة البث (bcDeferPage في engine.js) */
if (typeof bcDeferPage === "function") { tableStats(); bcDeferPage("league", renderLeagueAll); } else renderLeagueAll();
notifScoresCheck();
});

listenToVideos();
}

function save() {
localStorage.setItem("m", JSON.stringify(serializeMatches()));
if(!firebaseReady || !firebaseDB) return;

let doc = {
matches: serializeMatches(),
playersList: players.map(p => p.name),
playerLinks: playerLinks,
updatedAt: firebase.firestore.FieldValue.serverTimestamp()
};
/* وقت التجربة ما نلمس مجموعات الدوري الأصلي (تنرجع مع الأصلي) */
if(!leagueTrial) { doc.groups = leagueGroups || firebase.firestore.FieldValue.delete(); doc.ko = leagueKo || firebase.firestore.FieldValue.delete(); }
firebaseDB.collection("league").doc("current").set(doc, { merge: true })
.catch(error => {
console.log(error);
});
}

/* ===== المسابقة التجريبية المؤقتة =====
   المنظم يكتب أسماء متسابقي التجربة: الدوري الأصلي (المتسابقين والمواجهات والنتائج والروابط) ينحفظ كامل في league/saved،
   و league/current يصير دوري التجربة (فيه trial). "إنهاء التجربة" يرجّع الأصلي كامل، ويحذف توقعات التجربة.
   ما تبدأ تجربة ثانية والأصلي محفوظ ولا رجع (عشان نسخة الأصلي ما تنكتب فوقها بأسماء التجربة) */
function trialRefs() {
const col = firebaseDB.collection("league");
return { cur: col.doc("current"), saved: col.doc("saved") };
}
function renderTrialUI() {
const banner = document.getElementById("trialBanner");
if(banner) {
banner.innerHTML = leagueTrial ? `<div class="trial-banner"><svg class="ic" aria-hidden="true"><use href="#i-hourglass"/></svg><div><b>مسابقة تجريبية</b><span>هذا جدول التجربة بس، والدوري الأصلي محفوظ ويرجع بعدها</span></div></div>` : "";
}
const pb = document.getElementById("trialPlayersBtn");
if(pb) pb.style.display = leagueTrial ? "" : "none";
const mb = document.getElementById("trialMiniBtn");
if(mb) mb.style.display = leagueTrial ? "" : "none";
if(leagueTrial && activeModalId === "trialPlayersModal") openTrialPlayers();
const btn = document.getElementById("trialBtn");
if(btn) btn.innerHTML = leagueTrial
? `<svg class="ic" aria-hidden="true"><use href="#i-check-circle"/></svg> إنهاء التجربة وإرجاع الدوري`
: `<svg class="ic" aria-hidden="true"><use href="#i-hourglass"/></svg> مسابقة تجريبية مؤقتة`;
if (typeof renderHomeSoon === "function") renderHomeSoon();
}
function toggleTrialLeague() {
if(!isAdmin || !firebaseReady || !firebaseDB) return;
if(leagueTrial) return endTrialLeague();
startTrialLeague();
}
async function startTrialLeague() {
let raw = await uiPrompt("اكتب أسماء متسابقي التجربة، بين كل اسم واسم فاصلة (،)\nمثال: احمد، مشاري، خلود، ياي، عبدالرحمن، سعود");
if(!raw) return;
let names = [];
raw.split(/[،,\n]+/).map(x => x.trim()).filter(Boolean).forEach(x => { if(!names.includes(x)) names.push(x); });
if(names.length < 2) return alert("اكتب اسمين على الأقل");
if(!await uiConfirm(`بنبدأ مسابقة تجريبية بـ ${names.length} متسابقين:\n${names.join("، ")}\n\nالدوري الأصلي (${players.length} متسابق ونتايجهم) ينحفظ ويختفي لين تضغط "إنهاء التجربة وإرجاع الدوري". نكمل؟`)) return;
/* نولّد مواجهات التجربة بدون ما نغيّر الدوري المعروض (لو فشل الحفظ يظل مثل ما هو) */
const keepPlayers = players, keepMatches = matches;
players = names.map(name => ({ name:name, w:0, d:0, l:0, gf:0, ga:0, pts:0 }));
generateMatches();
const trialMatches = serializeMatches();
players = keepPlayers; matches = keepMatches;
const R = trialRefs();
firebaseDB.runTransaction(async tx => {
const cur = await tx.get(R.cur);
const saved = await tx.get(R.saved);
if(saved.exists && !saved.data().restoredAt) throw new Error("فيه دوري محفوظ ما رجع للحين. اضغط إنهاء التجربة أول.");
const d = cur.exists ? cur.data() : {};
if(d.trial) throw new Error("التجربة شغالة من قبل.");
const links = d.playerLinks || {};
tx.set(R.saved, {
playersList: d.playersList || [], matches: d.matches || [], playerLinks: links,
savedAt: firebase.firestore.FieldValue.serverTimestamp(), restoredAt: null
});
const keepLinks = {};
names.forEach(n => { if(links[n]) keepLinks[n] = links[n]; });
tx.update(R.cur, {
playersList: names, matches: trialMatches, playerLinks: keepLinks,
trial: { startedAt: firebase.firestore.FieldValue.serverTimestamp(), n: names.length },
updatedAt: firebase.firestore.FieldValue.serverTimestamp()
});
})
.then(() => alert(`بدأت المسابقة التجريبية بـ ${names.length} متسابقين (${trialMatches.length} مواجهة).\nالدوري الأصلي محفوظ.`))
.catch(err => alert("ما بدأت التجربة: " + (err && err.code ? authErrAr(err) : err.message)));
}
async function endTrialLeague() {
if(!await uiConfirm("بنرجّع الدوري الأصلي بمتسابقينه ونتايجه، ونشيل جدول التجربة ونتايجها وتوقعاتها. نكمل؟")) return;
const R = trialRefs();
let startedAt = null;
firebaseDB.runTransaction(async tx => {
const cur = await tx.get(R.cur);
const saved = await tx.get(R.saved);
if(!saved.exists || saved.data().restoredAt) throw new Error("ما لقيت الدوري الأصلي المحفوظ.");
const s = saved.data(), d = cur.exists ? cur.data() : {};
startedAt = d.trial && d.trial.startedAt;
/* ربط الحسابات اللي صار وقت التجربة يبقى لو الاسم موجود في الدوري الأصلي */
const links = Object.assign({}, s.playerLinks || {});
const tl = d.playerLinks || {};
(s.playersList || []).forEach(n => { if(tl[n]) links[n] = tl[n]; });
tx.update(R.cur, {
playersList: s.playersList || [], matches: s.matches || [], playerLinks: links,
trial: firebase.firestore.FieldValue.delete(),
updatedAt: firebase.firestore.FieldValue.serverTimestamp()
});
tx.update(R.saved, { restoredAt: firebase.firestore.FieldValue.serverTimestamp() });
})
.then(() => removeTrialPredictions(startedAt))
.then(n => alert("رجع الدوري الأصلي." + (n ? `\nوانحذف ${n} توقع من التجربة.` : "")))
.catch(err => alert("ما رجع الدوري: " + (err && err.code ? authErrAr(err) : err.message)));
}
/* ===== متسابقين التجربة (27 أكتوبر 2026، طلب محمد): إضافة وحذف وقت التجربة بدون ما تنمسح نتايجها =====
   ما فيه نتايج للحين ← قرعة جديدة كاملة بالأسماء الجديدة. فيه نتايج ← تبقى كلها، والجديد مواجهاته (ذهاب وإياب) تدخل
   أول جولة هو والخصم فاضيين فيها (العدد الفردي فيه راحة لكل واحد)، والباقي جولات جديدة بعدها.
   الحذف: مواجهاته كلها (حتى اللي انلعبت) تنشال وربط حسابه، وأرقام الجولات تنضغط بدون فراغات */
function trialPlayed(m) { return m.s1 !== "" && m.s2 !== "" && m.s1 != null && m.s2 != null; }
function trialAddMatches(list, names, name) {
const all = names.concat([name]);
if(!list.some(trialPlayed)) {
const keepPlayers = players, keepMatches = matches;
players = all.map(n => ({ name:n, w:0, d:0, l:0, gf:0, ga:0, pts:0 }));
generateMatches();
const out = serializeMatches();
players = keepPlayers; matches = keepMatches;
return out;
}
const out = list.map(m => Object.assign({}, m));
const busy = r => new Set(out.filter(m => m.round === r).flatMap(m => [m.p1, m.p2]));
let maxR = out.reduce((a, m) => Math.max(a, Number(m.round) || 0), 0);
const place = (p1, p2) => {
let r = 1;
for(; r <= maxR; r++) { const b = busy(r); if(!b.has(p1) && !b.has(p2)) break; }
if(r > maxR) maxR = r;
out.push({ p1:p1, p2:p2, s1:"", s2:"", round:r });
};
names.forEach((n, i) => i % 2 ? place(name, n) : place(n, name));
names.forEach((n, i) => i % 2 ? place(n, name) : place(name, n));
return out;
}
function trialRemoveMatches(list, name) {
const out = list.filter(m => m.p1 !== name && m.p2 !== name).map(m => Object.assign({}, m));
const rounds = [...new Set(out.map(m => Number(m.round) || 0))].sort((a, b) => a - b);
out.forEach(m => { m.round = rounds.indexOf(Number(m.round) || 0) + 1; });
return out;
}
function openTrialPlayers() {
const body = document.getElementById("trialPlayersModalBody");
if(!body || !leagueTrial) return;
const typed = (document.getElementById("trialAddName") || {}).value || "";
const played = n => matches.filter(m => (m.p1.name === n || m.p2.name === n) && trialPlayed(m)).length;
body.innerHTML = `
<div class="trial-players">
<p class="trial-players-s">التعديل على جدول التجربة بس، والدوري الأصلي ما يتغير. النتايج اللي انلعبت تبقى.</p>
<div class="trial-players-add"><input id="trialAddName" type="text" maxlength="40" placeholder="اسم المتسابق الجديد" onkeydown="if(event.key==='Enter')trialAddPlayer()"><button onclick="trialAddPlayer()"><svg class="ic" aria-hidden="true"><use href="#i-plus"/></svg> إضافة</button></div>
<p class="trial-players-s">الأتيام: اضغط "الفريق" جنب أي اسم وضيف أعضاءه من الحسابات، فيصير فريق وأي عضو فيه يضغط الجرس ويتكلم عن فريقه في البث.</p>
<div class="trial-players-list">${players.map(p => `<div class="trial-player"><span>${escapeHTML(p.name)}${played(p.name) ? ` <small>${played(p.name)} مواجهة انلعبت</small>` : ""}${trialTeam(p.name).length ? ` <small class="trial-team-n">فريق · ${trialTeam(p.name).length} أعضاء</small>` : ""}</span><button class="trial-teambtn ${TRIAL_TEAM_EDIT === p.name ? "on" : ""}" onclick="trialTeamToggle(${jsArg(p.name)})"><svg class="ic" aria-hidden="true"><use href="#i-users"/></svg> الفريق</button><button class="trial-del" onclick="trialRemovePlayer(${jsArg(p.name)})" aria-label="حذف ${escapeHTML(p.name)}"><svg class="ic" aria-hidden="true"><use href="#i-trash"/></svg> حذف</button></div>${TRIAL_TEAM_EDIT === p.name ? trialTeamEditorHTML(p.name) : ""}`).join("")}</div>
</div>`;
const inp = document.getElementById("trialAddName");
if(inp && typed) inp.value = typed;
if(activeModalId !== "trialPlayersModal") openModal("trialPlayersModal");
}
/* ===== الأتيام في التجربة (10 ديسمبر 2026، طلب محمد) =====
   league/current.trial.teams = {<اسم المتسابق في التجربة>: [uid...]} لين BC_TEAM_MAX عضو. الفريق يدخل القرعة والجدول كأنه متسابق واحد،
   وفي البث أي عضو يضغط الجرس وجاهز ومايكه مفتوح (engine.js bcSideFields و myLiveNum، والقواعد myNum).
   ربط الاسم بحساب (playerLinks) يصير أول عضو لو مو مربوط بعضو من الفريق */
let TRIAL_TEAM_EDIT = "";
function trialTeam(name) { return (leagueTrial && leagueTrial.teams && Array.isArray(leagueTrial.teams[name])) ? leagueTrial.teams[name] : []; }
function trialTeamToggle(name) { TRIAL_TEAM_EDIT = TRIAL_TEAM_EDIT === name ? "" : name; openTrialPlayers(); }
function trialTeamEditorHTML(name) {
const mem = trialTeam(name);
const taken = new Set();
Object.keys((leagueTrial && leagueTrial.teams) || {}).forEach(k => trialTeam(k).forEach(u => taken.add(u)));
const uname = uid => { const u = cachedUsersData[uid] || {}; return u.name || u.displayName || "مستخدم"; };
const opts = Object.keys(cachedUsersData).filter(uid => !taken.has(uid)).map(uid => ({ uid, n: uname(uid) })).sort((a, b) => a.n.localeCompare(b.n, "ar"));
return `<div class="trial-team">
<div class="trial-team-list">${mem.length ? mem.map((uid, i) => `<span class="trial-mem">${i === 0 ? `<em>القائد</em> ` : ""}${escapeHTML(uname(uid))}<button onclick="trialTeamSet(${jsArg(name)}, ${jsArg(uid)}, false)" aria-label="شيل ${escapeHTML(uname(uid))}"><svg class="ic" aria-hidden="true"><use href="#i-x"/></svg></button></span>`).join("") : `<small>ما فيه أعضاء، يعني متسابق فردي</small>`}</div>
${mem.length < BC_TEAM_MAX ? `<div class="trial-players-add"><select id="trialTeamPick"><option value="">اختر حساب...</option>${opts.map(o => `<option value="${escapeHTML(o.uid)}">${escapeHTML(o.n)}</option>`).join("")}</select><button onclick="trialTeamSet(${jsArg(name)}, document.getElementById('trialTeamPick').value, true)"><svg class="ic" aria-hidden="true"><use href="#i-plus"/></svg> ضيف</button></div>` : ""}
</div>`;
}
function trialTeamSet(name, uid, add) {
if(!uid || !isAdmin || !firebaseReady || !firebaseDB || !leagueTrial) return;
const R = trialRefs();
firebaseDB.runTransaction(async tx => {
const cur = await tx.get(R.cur);
const d = cur.exists ? cur.data() : {};
if(!d.trial) throw new Error("التجربة مو شغالة.");
if(!(d.playersList || []).includes(name)) throw new Error("المتسابق مو موجود");
const teams = Object.assign({}, d.trial.teams || {});
let mem = (teams[name] || []).filter(u => u !== uid);
if(add) {
if(Object.keys(teams).some(k => k !== name && (teams[k] || []).includes(uid))) throw new Error("هالحساب في فريق ثاني");
if(mem.length >= BC_TEAM_MAX) throw new Error(`الفريق ${BC_TEAM_MAX} أعضاء بالكثير`);
/* أول عضو والاسم مربوط بحساب: صاحب الحساب يصير القائد */
const l0 = (d.playerLinks || {})[name];
if(!mem.length && l0 && l0 !== uid && !Object.keys(teams).some(k => k !== name && (teams[k] || []).includes(l0))) mem.push(l0);
mem.push(uid);
}
if(mem.length) teams[name] = mem; else delete teams[name];
const links = Object.assign({}, d.playerLinks || {});
if(mem.length && !mem.includes(links[name])) links[name] = mem[0];
if(!mem.length && !add && links[name] === uid) delete links[name];
tx.update(R.cur, { "trial.teams": teams, playerLinks: links, updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
}).catch(err => alert("ما انحفظ الفريق: " + (err && err.code ? authErrAr(err) : err.message)));
}
/* التعديل transaction على league/current (لازم التجربة شغالة)، فما يكتب فوق تعديل ثاني أو بعد ما رجع الدوري الأصلي */
function trialEditPlayers(fn) {
if(!isAdmin || !firebaseReady || !firebaseDB || !leagueTrial) return Promise.resolve(null);
const R = trialRefs();
return firebaseDB.runTransaction(async tx => {
const cur = await tx.get(R.cur);
const d = cur.exists ? cur.data() : {};
if(!d.trial) throw new Error("التجربة مو شغالة.");
const u = fn(d.playersList || [], d.matches || [], Object.assign({}, d.playerLinks || {}), d.trial || {});
tx.update(R.cur, {
playersList: u.names, matches: u.matches, playerLinks: u.links,
"trial.n": u.names.length,
...(u.teams ? { "trial.teams": u.teams } : {}),
updatedAt: firebase.firestore.FieldValue.serverTimestamp()
});
return u;
}).catch(err => { alert("ما انحفظ التعديل: " + (err && err.code ? authErrAr(err) : err.message)); return null; });
}
function trialAddPlayer() {
const inp = document.getElementById("trialAddName");
const name = ((inp && inp.value) || "").trim().replace(/\s+/g, " ").slice(0, 40);
if(!name) return;
if(players.some(p => p.name === name)) return alert("المتسابق موجود بنفس الاسم");
trialEditPlayers((names, list, links) => {
if(names.includes(name)) throw new Error("المتسابق موجود بنفس الاسم");
return { names: names.concat([name]), matches: trialAddMatches(list, names, name), links: links };
}).then(u => { if(u && inp) inp.value = ""; if(u && typeof roomToast === "function") roomToast(`انضاف ${name} للتجربة (${u.matches.length} مواجهة)`, "check-circle"); });
}
async function trialRemovePlayer(name) {
const n = matches.filter(m => (m.p1.name === name || m.p2.name === name) && trialPlayed(m)).length;
if(players.length <= 2) return alert("التجربة تحتاج متسابقين اثنين على الأقل");
if(!await uiConfirm(`حذف ${name} من التجربة؟` + (n ? `\nبتنشال ${n} مواجهة انلعبت له ونتايجها تطلع من الترتيب.` : ""))) return;
trialEditPlayers((names, list, links, trial) => {
if(!names.includes(name)) throw new Error("المتسابق مو موجود");
if(names.length <= 2) throw new Error("التجربة تحتاج متسابقين اثنين على الأقل");
delete links[name];
const teams = Object.assign({}, (trial && trial.teams) || {}); delete teams[name];
return { names: names.filter(x => x !== name), matches: trialRemoveMatches(list, name), links: links, teams: teams };
}).then(u => { if(u && typeof roomToast === "function") roomToast(`انحذف ${name} من التجربة`, "check-circle"); });
}

/* توقعات التجربة (اللي انحفظت بعد بدايتها) تنحذف، عشان ما تنحسب على مواجهات الدوري الأصلي اللي بنفس الأسماء */
function removeTrialPredictions(startedAt) {
const t0 = startedAt && startedAt.toMillis ? startedAt.toMillis() : 0;
if(!t0) return Promise.resolve(0);
return firebaseDB.collection("predictions").get().then(snap => {
const old = snap.docs.filter(x => { const u = x.data().updatedAt; return u && u.toMillis && u.toMillis() >= t0; });
return Promise.all(old.map(x => x.ref.delete().catch(() => null))).then(() => old.length);
}).catch(() => 0);
}

async function resetLeague() {
if(!isAdmin) return;
if(!await uiConfirm("هل أنت متأكد من إعادة ضبط الدوري وحذف جميع النتائج؟")) return;
generateMatches();
save();
alert("تم إعادة ضبط الدوري بنجاح");
}
