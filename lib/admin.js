/* منظم المنصة: نفس الإيميل في js/app.js و firestore.rules و functions/answer.js و functions/qbank.js */
export const ADMIN_EMAIL = "moha1221aaa@gmail.com";
export const isAdminUser = user => !!user && String(user.email || "").toLowerCase() === ADMIN_EMAIL;
