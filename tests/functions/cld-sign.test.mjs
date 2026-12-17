/* توقيع رفع Cloudinary: node tests/functions/cld-sign.test.mjs */
import assert from "node:assert/strict";
import { cldSignature, cldSignFor } from "../../lib/cloudinary.js";

let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; console.log("PASS " + m); };

/* مثال Cloudinary الرسمي */
const doc = await cldSignature({ eager: "w_400,h_300,c_pad|w_260,h_200,c_crop", public_id: "sample_image", timestamp: "1315060510" }, "abcd");
ok(doc === "bfd09f95f331f558cbd1320e67aa8d488770583e", "التوقيع يطابق مثال Cloudinary الرسمي");

const u = { uid: "u1", email: "a@b.c" };
const av = await cldSignFor("avatar", u, false, "K", "S", 1700000000000);
ok(av && av.folder === "avatars/u1" && av.res === "image" && av.timestamp === "1700000000", "أي مسجّل يرفع صورته في مجلده");
ok(av.signature === await cldSignature({ allowed_formats: av.allowed_formats, folder: av.folder, timestamp: av.timestamp, upload_preset: av.upload_preset }, "S"), "التوقيع يشمل المجلد والصيغ والوقت والـ preset");
ok(!("S" in av) && !JSON.stringify(av).includes('"S"'), "السر ما يطلع في الرد");
ok(await cldSignFor("video", u, false, "K", "S") === null, "غير المنظم ما يرفع فيديو");
ok(await cldSignFor("rec", u, false, "K", "S") === null, "غير المنظم ما يرفع تسجيل بث");
const rec = await cldSignFor("rec", u, true, "K", "S");
ok(rec && rec.res === "video" && rec.folder === "recordings", "المنظم يرفع تسجيل البث");
ok(await cldSignFor("raw", u, true, "K", "S") === null, "نوع غريب ينرفض");
ok(await cldSignFor("avatar", null, false, "K", "S") === null, "بدون حساب ينرفض");
console.log(`\n${n} PASS`);
