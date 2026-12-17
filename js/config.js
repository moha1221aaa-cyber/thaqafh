/* إعدادات الخدمات: Cloudinary و Firebase و أجورا */
const CLOUDINARY_CLOUD_NAME = 'oyeffbun';
const CLOUDINARY_UPLOAD_PRESET = 'My_preset';

/* رفع Cloudinary موقّع (functions/cld-sign.js): kind = avatar | video | rec.
   لو السيرفر ما عنده سر Cloudinary (503) يرفع بالطريقة القديمة، ولو رفض (401/403) ما يرفع.
   يرجّع رد Cloudinary (فيه secure_url) */
async function cldUpload(file, kind, fileName) {
    const fd = new FormData();
    if (fileName) fd.append("file", file, fileName); else fd.append("file", file);
    let res = kind === "avatar" ? "image" : "video";
    let sig = null;
    try {
        const r = await fetch("/cld-sign", { method: "POST", headers: Object.assign({ "Content-Type": "application/json" }, await authHeaders()), body: JSON.stringify({ kind }) });
        if (r.ok) sig = await r.json();
        else if (r.status === 401 || r.status === 403) { const j = await r.json().catch(() => ({})); throw new Error(j.error || "ما تقدر ترفع"); }
    } catch (e) { if (e && e.message && !/fetch|network|Failed/i.test(e.message)) throw e; }
    if (sig && sig.signature) {
        res = sig.res || res;
        ["api_key", "timestamp", "signature", "folder", "allowed_formats", "upload_preset"].forEach(k => { if (sig[k]) fd.append(k, sig[k]); });
    } else fd.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
    const r = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/${res}/upload`, { method: "POST", body: fd });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.secure_url) throw new Error((j.error && j.error.message) || ("رفع " + r.status));
    return j;
}

const firebaseConfig = {
apiKey: "AIzaSyCZ6lLExeGHpq9STKiV_EDLJje8CscdnVs",
authDomain: "feekaro-7fecf.firebaseapp.com",
projectId: "feekaro-7fecf",
storageBucket: "feekaro-7fecf.firebasestorage.app",
messagingSenderId: "450383350114",
appId: "1:450383350114:web:1bd13ac3551603a958c43b"
};

const AGORA_APP_ID = "6affdf8140bb4004b2ec1ba75d202bbc";
const AGORA_CHANNEL = "thaqafah_main_room";
