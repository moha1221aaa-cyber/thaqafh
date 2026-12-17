/* توقيع رفع Cloudinary (https://cloudinary.com/documentation/authentication_signatures):
   المعاملات مرتبة بالأبجدية "k=v&k=v" وبعدها السر، ثم SHA-1 بالهكس. السر ما يطلع من السيرفر أبد */
export const CLD_CLOUD = "oyeffbun";
export const CLD_PRESET = "My_preset";

/* وش يقدر كل نوع يرفع: avatar لأي مسجّل (صورته بس)، والفيديوهات وتسجيلات البث للمنظم بس */
export const CLD_KINDS = {
  avatar: { res: "image", folder: uid => "avatars/" + uid, formats: "jpg,jpeg,png,webp,gif,heic", admin: false },
  video:  { res: "video", folder: () => "videos", formats: "mp4,mov,webm,m4v", admin: true },
  rec:    { res: "video", folder: () => "recordings", formats: "webm,m4a,mp4,ogg,mp3", admin: true }
};

export async function cldSignature(params, secret) {
  const s = Object.keys(params).filter(k => params[k] !== undefined && params[k] !== "")
    .sort().map(k => k + "=" + params[k]).join("&") + secret;
  const h = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(s));
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, "0")).join("");
}

/* يرجّع اللي يحتاجه المتصفح للرفع الموقّع، أو null لو النوع غلط أو ما له صلاحية */
export async function cldSignFor(kind, user, isAdmin, key, secret, now = Date.now()) {
  const k = CLD_KINDS[kind];
  if (!k || !user || !user.uid) return null;
  if (k.admin && !isAdmin) return null;
  const p = { allowed_formats: k.formats, folder: k.folder(user.uid), timestamp: String(Math.floor(now / 1000)), upload_preset: CLD_PRESET };
  return Object.assign({ cloud: CLD_CLOUD, res: k.res, api_key: key, signature: await cldSignature(p, secret) }, p);
}
