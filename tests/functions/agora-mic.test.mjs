/* functions/agora-token.js: صلاحية المايك في البث لأصحاب الأدوار بس (ثغرة المايك، 16 ديسمبر 2026) */
import { check, done, fakeCaches } from "./helpers.mjs";
import { micAllowed, liveSpeaker, onRequest } from "../../functions/agora-token.js";
import { ADMIN_EMAIL } from "../../lib/admin.js";

const DOCS = {
  "2": { order: [{ uid1: "u_a", uid2: "u_b" }, { uid1: "u_c", uid2: "u_d", t2: ["u_d", "u_d2"] }], amic: { u_guest: "ضيف" } },
  pabcd1234: { pub: 1, hostUid: "u_host", order: [{ uid1: "u_e", uid2: "u_f" }] }
};
const asked = [];
const read = async k => { asked.push(k); return DOCS[k] || null; };
const U = uid => ({ uid, email: uid + "@t" });
const admin = { uid: "u_admin", email: ADMIN_EMAIL };
const ch = k => "thaqafah_live_round_" + k;

check("guest: no mic", !(await micAllowed(null, ch("2"), read)));
check("signed-in viewer: no mic in a broadcast", !(await micAllowed(U("u_x"), ch("2"), read)));
check("contestant: mic", await micAllowed(U("u_a"), ch("2"), read));
check("second contestant of another match: mic", await micAllowed(U("u_d"), ch("2"), read));
check("team member: mic", await micAllowed(U("u_d2"), ch("2"), read));
check("mic guest (amic): mic", await micAllowed(U("u_guest"), ch("2"), read));
check("platform organizer: mic everywhere", await micAllowed(admin, ch("2"), read) && await micAllowed(admin, "thaqafah_live_rehearsal", read));
check("public tournament host: mic", await micAllowed(U("u_host"), ch("pabcd1234"), read));
check("public tournament contestant: mic", await micAllowed(U("u_e"), ch("pabcd1234"), read));
check("contestant of one broadcast: no mic in another", !(await micAllowed(U("u_a"), ch("pabcd1234"), read)));
check("rehearsal: organizer only", !(await micAllowed(U("u_a"), "thaqafah_live_rehearsal", read)));
check("broadcast that does not exist: no mic", !(await micAllowed(U("u_a"), ch("nope"), read)));
check("old shared live channel: listen only", !(await micAllowed(U("u_a"), "thaqafah_live_round", read)));
check("voice room unchanged (signed-in can talk)", await micAllowed(U("u_x"), "thaqafah_main_room", read));
const down = async () => { throw new Error("x"); };
check("database error: a stranger gets no mic", !(await micAllowed(U("u_x"), ch("2"), down)));
check("database error: an approved contestant keeps the mic", await micAllowed(U("u_a"), ch("2"), down));
check("database error: approval is per broadcast", !(await micAllowed(U("u_a"), ch("pabcd1234"), down)));
await micAllowed(U("u_guest"), ch("2"), async k => (k === "2" ? { order: DOCS["2"].order } : null));
check("removed mic guest loses the remembered approval", !(await micAllowed(U("u_guest"), ch("2"), down)));
check("liveSpeaker ignores empty doc", !liveSpeaker(null, "u_a") && !liveSpeaker({}, "u_a"));
/* حد الطلبات: 30 بالدقيقة لكل جهاز، والجهاز الثاني ما يتأثر (فحص 20 ديسمبر 2026) */
fakeCaches();
const env = { AGORA_APP_CERTIFICATE: "0123456789abcdef0123456789abcdef" };
const call = ip => onRequest({ env, request: new Request("https://x.test/agora-token?channel=thaqafah_main_room", { headers: { "CF-Connecting-IP": ip } }) });
const codes = [];
for (let i = 0; i < 31; i++) codes.push((await call("1.1.1.1")).status);
check("token: first 30 requests from one device pass", codes.slice(0, 30).every(c => c === 200));
check("token: request 31 in the same minute is limited (429)", codes[30] === 429);
check("token: another device is not affected", (await call("2.2.2.2")).status === 200);
done();
