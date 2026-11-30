/* لقطات فيديو الشرح (video/src/Explainer.tsx): الموقع نفسه ببيانات عرض وهمية، بدون أي كتابة في القاعدة الحقيقية.
   تسجيل كل لقطة بـ CDP screencast (أوضح من recordVideo) ← صور jpg بوقتها ← ffmpeg mp4. */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { FakeDB, seed, launch, until, sleep, ROOT, PORT } from "./harness.mjs";

export const G1 = ["سعد", "فهد", "خالد", "ناصر"], G2 = ["تركي", "بندر", "ماجد", "عبدالله"];
function rr(names, g) {
    const [a, b, c, d] = names;
    return [[a, b, 1], [c, d, 1], [a, c, 2], [b, d, 2], [a, d, 3], [b, c, 3]].map(([p1, p2, round]) => ({ p1, p2, round, g, s1: "", s2: "" }));
}
export function promoSeed(db, scene, extra) {
    seed(db, scene, extra);
    const res = { "سعد|فهد": [4, 2], "خالد|ناصر": [3, 3], "سعد|خالد": [5, 1], "فهد|ناصر": [2, 4], "تركي|بندر": [3, 1], "ماجد|عبدالله": [2, 2], "تركي|ماجد": [4, 3], "بندر|عبدالله": [1, 3] };
    const matches = rr(G1, 0).concat(rr(G2, 1)).map(m => { const r = res[m.p1 + "|" + m.p2]; return r ? Object.assign(m, { s1: String(r[0]), s2: String(r[1]) }) : m; });
    db.docs.set("league/current", { ver: 1, data: {
        playersList: G1.concat(G2), matches, groups: [{ n: "أ", p: G1 }, { n: "ب", p: G2 }],
        playerLinks: { "سعد": "u_p1", "فهد": "u_p2" }
    } });
}

export async function promoDevice(browser, db, who, opts) {
    opts = opts || {};
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: "ar-SA", permissions: ["microphone"] });
    await ctx.exposeBinding("__db", (src, op, a) => db.op(src.page, op, a));
    const H = path.join(ROOT, "tests", "harness");
    const fakeFb = fs.readFileSync(path.join(H, "fake-firebase.js"), "utf8"), fakeAg = fs.readFileSync(path.join(H, "fake-agora.js"), "utf8");
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, r => {
        const u = r.request().url();
        if (u.includes("firebase-app-compat")) return r.fulfill({ contentType: "text/javascript", body: fakeFb });
        if (u.includes("firebasejs")) return r.fulfill({ contentType: "text/javascript", body: "" });
        if (u.includes("AgoraRTC")) return r.fulfill({ contentType: "text/javascript", body: fakeAg });
        /* صور المتسابقين الافتراضية (ui-avatars): حرف أول على لون، مولّدة في promo-av */
        if (u.includes("ui-avatars.com")) {
            const nm = new URL(u).searchParams.get("name") || "", f = path.join(H, "promo-av", nm + ".png");
            return r.fulfill({ contentType: "image/png", body: fs.readFileSync(fs.existsSync(f) ? f : path.join(H, "promo-av", "م.png")) });
        }
        return r.abort();
    });
    await ctx.route(/\/(time|tts|agora-token|ai|answer|som|bara|qbank)(\?|$)/, r => {
        const n = new URL(r.request().url()).pathname.slice(1);
        if (n === "time") return r.fulfill({ contentType: "application/json", body: JSON.stringify({ t: Date.now() }) });
        if (n === "agora-token") return r.fulfill({ contentType: "application/json", body: JSON.stringify({ token: "007test" }) });
        return r.fulfill({ status: 503, contentType: "application/json", body: "{}" });
    });
    await ctx.addInitScript(() => { window.__UI_NATIVE = true; try { localStorage.setItem("bcVoiceOn", "1"); } catch (e) {} });
    const page = await ctx.newPage();
    page.__hid = who + Math.random().toString(36).slice(2, 6);
    page.__logs = [];
    page.on("pageerror", e => page.__logs.push("PAGEERROR: " + e.message));
    page.on("dialog", d => d.accept());
    await page.goto(`http://127.0.0.1:${PORT}/index.html?as=${who}&live=${opts.live || "none"}${opts.query ? "&" + opts.query : ""}`);
    return page;
}

/* تسجيل: rec(page, "name", async () => {...خطوات...}) ← OUT/name.mp4 (30 إطار، 780×1688) */
export async function rec(page, out, name, steps) {
    const dir = path.join(out, name + "_f"); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    const cdp = await page.context().newCDPSession(page);
    const frames = [];
    cdp.on("Page.screencastFrame", async f => {
        frames.push({ t: f.metadata.timestamp, data: f.data });
        cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
    });
    await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 780, maxHeight: 1688, everyNthFrame: 1 });
    const t0 = Date.now() / 1000;
    await sleep(300);
    await steps();
    await sleep(300);
    const t1 = Date.now() / 1000;
    await cdp.send("Page.stopScreencast");
    /* الإطارات تجي بس لما تتغير الشاشة، فنكرر آخر إطار لين الإطار الجاي (30fps ثابت) */
    const fps = 30, n = Math.ceil((t1 - t0) * fps);
    let j = 0;
    for (let i = 0; i < n; i++) {
        const t = t0 + i / fps;
        while (j + 1 < frames.length && frames[j + 1].t <= t) j++;
        if (!frames.length) break;
        fs.writeFileSync(path.join(dir, String(i).padStart(5, "0") + ".jpg"), Buffer.from(frames[j].data, "base64"));
    }
    const mp4 = path.join(out, name + ".mp4");
    execFileSync("ffmpeg", ["-y", "-v", "error", "-framerate", "30", "-i", path.join(dir, "%05d.jpg"), "-vf", "scale=780:1688:force_original_aspect_ratio=decrease,pad=780:1688:(ow-iw)/2:(oh-ih)/2,format=yuv420p", "-c:v", "libx264", "-crf", "18", "-preset", "medium", mp4]);
    fs.rmSync(dir, { recursive: true, force: true });
    return { mp4, frames: frames.length, secs: +(t1 - t0).toFixed(1) };
}
export { FakeDB, launch, until, sleep };
