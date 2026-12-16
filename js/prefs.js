/* تفضيلات الجهاز (16 ديسمبر 2026، طلب محمد: "إعدادات مثل التطبيقات الكبرى"): تنحفظ في الجهاز نفسه (localStorage thq:prefs)،
   فتشتغل للضيف والمسجّل، وما تحتاج قاعدة ولا قواعد. ينحمّل في <head> بعد core.js عشان المظهر يطبّق قبل الرسم.
   accent: لون المنصة، font: حجم الخط (s/m/l/xl)، motion: تقليل الحركة، startTab: الصفحة اللي تنفتح أول،
   sfx: مستوى مؤثرات البث 0-100، vib: الاهتزاز، rx: إيموجيات الجمهور في البث،
   n_res/n_live/n_turn/n_room: أنواع الإشعارات، compact: الجداول المضغوطة */
const PREFS_KEY = "thq:prefs";
const PREFS_DEF = { accent: "blue", font: "m", motion: false, startTab: "home", sfx: 90, vib: true, rx: true, n_res: true, n_live: true, n_turn: true, n_room: true, compact: false };
const PREF_ACCENTS = {
    blue:   { n: "أزرق السجال", a: "#4a5cff", b: "#3346ff" },
    red:    { n: "أحمر السجال", a: "#e3263c", b: "#f43f5e" },
    green:  { n: "أخضر", a: "#10b981", b: "#14b8a6" },
    purple: { n: "بنفسجي", a: "#8b5cf6", b: "#a855f7" },
    gold:   { n: "ذهبي", a: "#f59e0b", b: "#eab308" },
    cyan:   { n: "سماوي", a: "#06b6d4", b: "#0ea5e9" }
};
const PREF_FONTS = { s: ["صغير", 0.92], m: ["عادي", 1], l: ["كبير", 1.1], xl: ["أكبر", 1.2] };
const PREF_TABS = { home: "الرئيسية", tournaments: "البطولات", season: "الموسم", accountTab: "الحساب" };

let PREFS = (() => {
    try { return Object.assign({}, PREFS_DEF, JSON.parse(localStorage.getItem(PREFS_KEY) || "{}")); } catch (e) { return Object.assign({}, PREFS_DEF); }
})();
function prefGet(k) { return PREFS[k] === undefined ? PREFS_DEF[k] : PREFS[k]; }
function prefSet(k, v) {
    PREFS[k] = v;
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(PREFS)); } catch (e) {}
    prefsApply();
}
function prefsReset() {
    PREFS = Object.assign({}, PREFS_DEF);
    try { localStorage.removeItem(PREFS_KEY); } catch (e) {}
    prefsApply();
}

function prefsApply() {
    const r = document.documentElement;
    const ac = PREF_ACCENTS[prefGet("accent")] || PREF_ACCENTS.blue;
    if (prefGet("accent") === "blue") {
        ["--brand", "--brand-2", "--brand-soft", "--brand-grad", "--brand-ink"].forEach(v => r.style.removeProperty(v));
    } else {
        r.style.setProperty("--brand", ac.a);
        r.style.setProperty("--brand-2", ac.b);
        r.style.setProperty("--brand-soft", ac.a + "24");
        r.style.setProperty("--brand-grad", `linear-gradient(0deg, ${ac.a}, ${ac.a})`);
        r.style.setProperty("--brand-ink", `color-mix(in srgb, ${ac.a} 70%, #fff)`);
    }
    const f = PREF_FONTS[prefGet("font")] || PREF_FONTS.m;
    r.style.setProperty("--ui-zoom", f[1]);
    r.classList.toggle("pf-zoom", f[1] !== 1);
    r.classList.toggle("pf-still", !!prefGet("motion"));
    r.classList.toggle("pf-compact", !!prefGet("compact"));
    /* مستوى مؤثرات البث */
    try { if (typeof CINE !== "undefined" && CINE.master) CINE.master.gain.value = 0.9 * prefGet("sfx") / 100; } catch (e) {}
}
prefsApply();

/* الاهتزاز: لو مقفول، أي اهتزاز في المنصة ما يشتغل */
(function () {
    try {
        if (!navigator.vibrate) return;
        const orig = navigator.vibrate.bind(navigator);
        navigator.vibrate = function (p) { return prefGet("vib") ? orig(p) : false; };
    } catch (e) {}
})();

/* نوع الإشعار من بداية tag حقه */
function prefNotifAllowed(tag) {
    const t = String(tag || "");
    if (/^res_/.test(t)) return !!prefGet("n_res");
    if (/^(live_|sch_)/.test(t)) return !!prefGet("n_live");
    if (/^turn_/.test(t)) return !!prefGet("n_turn");
    if (/^room_/.test(t)) return !!prefGet("n_room");
    return true;
}

/* الصفحة اللي تنفتح أول (إلا لو الرابط يفتح بطولة أو جلسة أو بث) */
window.addEventListener("DOMContentLoaded", () => {
    const tab = prefGet("startTab");
    if (!tab || tab === "home" || !PREF_TABS[tab]) return;
    let q = "";
    try { q = location.search; } catch (e) {}
    if (/[?&](t|p|s|live)=/.test(q)) return;
    setTimeout(() => {
        if (typeof showTabNow !== "function" || !document.getElementById(tab)) return;
        if (typeof navCurrentTab === "function" && navCurrentTab() !== "home") return;
        try { navSilent = true; showTabNow(null, tab); } catch (e) {} finally { try { navSilent = false; } catch (e) {} }
        try { window.history.replaceState({ nav: navState() }, ""); } catch (e) {}
    }, 0);
});
