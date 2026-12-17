/* POST /cld-sign {kind}: توقيع رفع Cloudinary (فحص الأمن: الرفع كان بدون توقيع، فأي أحد يعرف اسم الـ preset يرفع على الحساب).
   يحتاج سرّين في Cloudflare: CLOUDINARY_API_KEY و CLOUDINARY_API_SECRET (thaqafah.yml يحطهم من GitHub Secrets).
   بدونهم يرجع 503 والمتصفح يرفع بالطريقة القديمة (لين يتحول الـ preset لـ Signed في لوحة Cloudinary) */
import { verifyFirebaseToken, bearer } from "../lib/firebase-auth.js";
import { isAdminUser } from "../lib/admin.js";
import { cldSignFor } from "../lib/cloudinary.js";

const json = (status, obj) => new Response(JSON.stringify(obj), {
  status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
});

export async function onRequestPost({ request, env }) {
  const user = await verifyFirebaseToken(bearer(request));
  if (!user) return json(401, { error: "سجّل دخول" });
  if (!env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) return json(503, { error: "no-secret" });
  let body = {};
  try { body = await request.json(); } catch (e) {}
  const out = await cldSignFor(String(body.kind || ""), user, isAdminUser(user), env.CLOUDINARY_API_KEY, env.CLOUDINARY_API_SECRET);
  if (!out) return json(403, { error: "ما تقدر ترفع هذا" });
  return json(200, out);
}
