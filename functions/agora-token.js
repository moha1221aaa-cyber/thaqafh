/* توليد Token أجورا على Cloudflare Pages (بديل دالة Netlify)
   نفس صيغة مكتبة agora-token الرسمية (AccessToken2 / 007) لكن بأدوات Cloudflare نفسها */

import { verifyFirebaseToken, bearer } from "../lib/firebase-auth.js";
import { readPublicDoc } from "../lib/firestore-public.js";
import { isAdminUser } from "../lib/admin.js";

const LIVE_CH = /^thaqafah_live_round_[a-z0-9]{1,24}$/;
const CHANNELS = ["thaqafah_main_room", "thaqafah_live_round", "thaqafah_live_rehearsal"];   /* rehearsal: البث الخاص (بروفة المنظم لحاله) */
const DEFAULT_APP_ID = "6affdf8140bb4004b2ec1ba75d202bbc";
const TTL_SECONDS = 60 * 60 * 24;
const HEX32 = /^[0-9a-fA-F]{32}$/;

const clean = (v) => String(v || "").replace(/[\s​-‏‪-‮⁦-⁩﻿]/g, "");
const json = (status, obj) => new Response(JSON.stringify(obj), {
  status,
  headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
});

const enc = new TextEncoder();
const u16 = (v) => { const b = new Uint8Array(2); new DataView(b.buffer).setUint16(0, v, true); return b; };
const u32 = (v) => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, v >>> 0, true); return b; };
const cat = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};
const bytes = (b) => cat(u16(b.length), b);
const str = (s) => bytes(enc.encode(s));

async function hmac(key, msg) {
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, msg));
}

async function deflate(data) {
  const stream = new Blob([data]).stream().pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function b64(u8) {
  let s = "";
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}

/* مثل RtcTokenBuilder.buildTokenWithUid(appId, cert, channel, 0, PUBLISHER أو SUBSCRIBER, ttl, ttl)
   publisher=false: دخول بس (استماع)، وهذا اللي ياخذه الضيف */
export async function buildRtcToken(appId, appCertificate, channel, ttl, issueTs, salt, publisher) {
  if (publisher === undefined) publisher = true;
  issueTs = issueTs || Math.floor(Date.now() / 1000);
  salt = salt || (Math.floor(Math.random() * 99999999) + 1);

  let signing = await hmac(u32(issueTs), enc.encode(appCertificate));
  signing = await hmac(u32(salt), signing);

  /* خدمة RTC: النوع 1 + الصلاحيات (دخول، صوت، فيديو، بيانات) + القناة + uid فاضي (= أي رقم) */
  const privileges = publisher
    ? cat(u16(4), u16(1), u32(ttl), u16(2), u32(ttl), u16(3), u32(ttl), u16(4), u32(ttl))
    : cat(u16(1), u16(1), u32(ttl));
  const service = cat(u16(1), privileges, str(channel), str(""));

  const signingInfo = cat(str(appId), u32(issueTs), u32(ttl), u32(salt), u16(1), service);
  const signature = await hmac(signing, signingInfo);
  const content = cat(bytes(signature), signingInfo);
  return "007" + b64(await deflate(content));
}

/* صلاحية المايك (16 ديسمبر 2026، ثغرة المايك): قنوات البث ما ياخذ فيها توكن مايك إلا اللي له دور في البث نفسه:
   منظم المنصة، ومقدّم البطولة العامة (hostUid)، ومتسابقين المواجهات وأعضاء فرقهم (order[i] uid1/uid2/t1/t2)، وضيوف المايك (amic).
   الباقين (مسجّلين أو ضيوف) استماع بس. البث الخاص للمنظم بس. الغرفة الصوتية زي قبل (أي مسجّل).
   القناة thaqafah_live_round_<المعرّف بأحرف صغيرة>، ورمز البطولة العامة حروف كبيرة فيرجع round_p<الرمز بالكبير>. */
const DOC_MEMO = new Map();   /* نفس الوثيقة خلال 5 ث ما تنقرا مرتين (توفير قراءات Firestore) */
async function liveDocFor(k, fresh) {
  const id = /^p[a-z0-9]{8}$/.test(k) ? "round_p" + k.slice(1).toUpperCase() : "round_" + k;
  const m = DOC_MEMO.get(id);
  if (!fresh && m && Date.now() - m.at < 5000) return m.d;
  const d = await readPublicDoc("room/main/liveMatches/" + id);
  DOC_MEMO.set(id, { at: Date.now(), d });
  if (DOC_MEMO.size > 50) DOC_MEMO.delete(DOC_MEMO.keys().next().value);
  return d;
}
export function liveSpeaker(d, uid) {
  if (!d || !uid) return false;
  if (d.hostUid && d.hostUid === uid) return true;
  if (d.amic && typeof d.amic === "object" && Object.prototype.hasOwnProperty.call(d.amic, uid)) return true;
  const order = Array.isArray(d.order) ? d.order : [];
  return order.some(o => o && (o.uid1 === uid || o.uid2 === uid ||
    (Array.isArray(o.t1) && o.t1.indexOf(uid) !== -1) || (Array.isArray(o.t2) && o.t2.indexOf(uid) !== -1)));
}
/* فحص 20 ديسمبر 2026: لو Firestore ما رد كان أي مسجّل ياخذ مايك (وحصة القراءات المجانية ممكن أحد يخلّصها بطلبات كثيرة).
   الحين لو ما رد: المايك بس للي انوافق له قبل في نفس البث خلال آخر ساعتين، فالمتسابق ما ينقطع والغريب ما ياخذ مايك */
const APPROVED = new Map();
const APPROVED_MS = 2 * 3600 * 1000;
export async function micAllowed(user, channel, readDoc) {
  if (!user) return false;
  if (isAdminUser(user)) return true;
  if (channel === "thaqafah_live_rehearsal") return false;
  const m = /^thaqafah_live_round_([a-z0-9]{1,24})$/.exec(channel);
  if (!m) return channel === "thaqafah_main_room";   /* thaqafah_live_round القديمة بدون معرّف: استماع */
  const ak = m[1] + "|" + user.uid;
  try {
    const rd = readDoc || liveDocFor;
    /* الذاكرة القصيرة للموافقة بس: لو قال لا نقرا من جديد، عشان ضيف المايك ياخذ صلاحيته لحظة ما يعطيه المقدم */
    const ok = liveSpeaker(await rd(m[1]), user.uid) || liveSpeaker(await rd(m[1], true), user.uid);
    if (ok) {
      APPROVED.set(ak, Date.now());
      if (APPROVED.size > 500) APPROVED.delete(APPROVED.keys().next().value);
    } else APPROVED.delete(ak);
    return ok;
  } catch (e) {
    const at = APPROVED.get(ak);
    return !!at && Date.now() - at < APPROVED_MS;
  }
}

/* حد الطلبات (فحص 20 ديسمبر 2026): كل طلب ممكن يقرا وثيقة البث، فحد لكل جهاز (IP) بالدقيقة. الجوال يحفظ التوكن 20 دقيقة فالاستخدام العادي قليل */
const TOKEN_PER_MIN = 30;
async function overLimit(request, url) {
  if (typeof caches === "undefined") return false;
  const ip = request.headers.get("CF-Connecting-IP") || "x";
  const key = new Request(url.origin + "/agora-rl/" + encodeURIComponent(ip) + "/" + Math.floor(Date.now() / 60000));
  const hit = await caches.default.match(key);
  const n = hit ? Number(await hit.text()) || 0 : 0;
  if (n >= TOKEN_PER_MIN) return true;
  await caches.default.put(key, new Response(String(n + 1), { headers: { "Cache-Control": "max-age=70" } }));
  return false;
}

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const q = url.searchParams.get("channel");
  /* 9 ديسمبر 2026: كل بث له قناة صوت لحاله (thaqafah_live_round_<معرّف البث>)، كان كل البثوث على قناة وحدة فبث معلّق يُسمع في البث الجديد */
  const channel = CHANNELS.indexOf(q) !== -1 || LIVE_CH.test(q || "") ? q : CHANNELS[0];

  const env = context.env || {};
  const appId = clean(env.AGORA_APP_ID) || DEFAULT_APP_ID;
  const appCertificate = clean(env.AGORA_APP_CERTIFICATE);

  if (!appCertificate) return json(500, { error: "متغير AGORA_APP_CERTIFICATE غير مضاف في Cloudflare" });
  if (!HEX32.test(appId)) return json(500, { error: "إعداد AGORA_APP_ID غير صحيح" });
  if (!HEX32.test(appCertificate)) return json(500, { error: "إعداد AGORA_APP_CERTIFICATE غير صحيح" });
  if (await overLimit(context.request, url).catch(() => false)) return json(429, { error: "كثرت الطلبات، جرّب بعد دقيقة" });

  try {
    /* المسجّل دخول (توكن Firebase سليم) ياخذ صلاحية المايك، والضيف استماع بس */
    const user = await verifyFirebaseToken(bearer(context.request));
    const mic = await micAllowed(user, channel);
    const token = await buildRtcToken(appId, appCertificate, channel, TTL_SECONDS, 0, 0, mic);
    return json(200, { token, role: mic ? "publisher" : "subscriber" });
  } catch (err) {
    return json(500, { error: "تعذّر إنشاء التوكن" });
  }
}
