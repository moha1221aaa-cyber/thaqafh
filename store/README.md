# تجهيز قوقل بلاي: سجال النخبة (21 ديسمبر 2026)

كل اللي يحتاجه Play Console في مكان واحد. الصور هنا، والنصوص تحت تنسخ وتلصق.

| الملف | وين يروح في Play Console | المقاس |
|---|---|---|
| icon-512.png | Main store listing ← App icon | 512×512 |
| feature-1024x500.png | Main store listing ← Feature graphic | 1024×500 |
| shots/*.png | Main store listing ← Phone screenshots | 1080×1920 |

الصور من الموقع الحي وأنت ضيف. صور أفضل (البث والمواجهة) تنضاف بعدين من جوال مسجّل.

## الروابط

- سياسة الخصوصية: https://sijal.feekaro.com/privacy/
- حذف الحساب: https://sijal.feekaro.com/delete-account/
- الموقع: https://sijal.feekaro.com
- إيميل الدعم: info@feekaro.com

## Create app

- App name: سجال النخبة
- Default language: Arabic – ar
- App or game: Game ← Trivia
- Free or paid: Free

## Main store listing

**الاسم (30 حرف):**
```
سجال النخبة
```

**وصف قصير (80 حرف):**
```
مسابقات ثقافية ببث صوتي مباشر: بطولات، جرس، ضد وند، وترتيب شهري للموسم
```

**الوصف الكامل:**
```
سجال النخبة منصة مسابقات ثقافية بطابع برامج التلفزيون، تنلعب ببث صوتي مباشر بين متسابقين اثنين ومقدّم يحكم.

كل مواجهة فيها أربع فقرات:
• الأسئلة بالجرس: أسرع واحد يضغط يجاوب بصوته.
• اذكر: كل متسابق بدوره يذكر من التصنيف، والغلط استرايك.
• خمّن الكلمة: كلمة سرية والمقدم يقول كم حرف صح.
• ضد وند: كل واحد يختار شي سري، والثاني يسأله أسئلة نعم أو لا.

البطولات:
• البطولة الرسمية «أبطال النخبة الثقافي» ببث مباشر لكل جولة.
• بطولات عامة: نظّم بطولتك (دوري، مجموعات، أو إقصاء) أو سجّل في بطولات الناس.
• بطولات خاصة لربعك برمز تشاركه معهم.

الموسم:
ترتيب شهري يتجدد أول كل شهر، للمتسابقين بنسبة الفوز وللمنظمين بعدد المواجهات.

وأثناء البث:
توقّع فائز المواجهة وكل فقرة، وتفاعل بالإيموجي، وتابع ترتيب أفضل المتفرجين.

بدون إعلانات.
```

## App content (أجوبة الأسئلة)

- **Privacy policy:** https://sijal.feekaro.com/privacy/
- **App access:** All or some functionality is restricted ← أضف حساب تجربة للمراجع (إيميل وكلمة سر لحساب عادي، مو حساب المنظم)، والملاحظة: «Sign in from the Account tab. Live broadcasts run at scheduled times; tournaments, season and profile are available anytime.»
- **Ads:** No, my app does not contain ads
- **Content rating:** فئة Trivia/Quiz. التفاعل بين المستخدمين: نعم (شات وصوت مباشر). مشاركة الموقع: لا. شراء: لا. عنف/جنس/مخدرات/قمار: لا.
- **Target audience:** 13-15 و 16-17 و 18+ (لا تختار أقل من 13).
- **News app / Government app:** No
- **Financial features / Health:** None

## Data safety (أمان البيانات)

- Does your app collect or share user data? **Yes**
- Is all data encrypted in transit? **Yes**
- Do you provide a way to request deletion? **Yes** ← https://sijal.feekaro.com/delete-account/

| النوع في النموذج | يُجمع؟ | يُشارك؟ | إجباري؟ | الغرض |
|---|---|---|---|---|
| Personal info ← Name | نعم | لا | إجباري | Account management, App functionality |
| Personal info ← Email address | نعم | لا | إجباري | Account management |
| Personal info ← User IDs | نعم | لا | إجباري | Account management, App functionality |
| Photos and videos ← Photos | نعم | لا | اختياري | App functionality (صورة الحساب) |
| Audio ← Voice or sound recordings | نعم | لا | اختياري | App functionality (المايك في البث والغرفة) |
| Messages ← Other in-app messages | نعم | لا | اختياري | App functionality (شات الغرفة) |
| App activity ← Other user-generated content | نعم | لا | اختياري | App functionality (البطولات والتوقعات) |
| App info and performance ← Diagnostics | نعم | لا | إجباري | Analytics (سرعة الجرس والاتصال) |
| Device or other IDs | نعم | لا | اختياري | App functionality (معرّف الإشعارات) |

«يُشارك = لا» لأن الخدمات (Firebase و Agora و Cloudinary و Cloudflare) تعالج البيانات نيابة عنا، وقوقل ما تحسبها مشاركة.

غير مجموع: الموقع الجغرافي، جهات الاتصال، المعلومات المالية، الصحة، SMS، الملفات، التقويم.

## صفحة حذف الحساب: تعهّد يدوي

الصفحة تقول إن الصورة الشخصية تنحذف من Cloudinary خلال 30 يوم، وطلبات الحذف بالإيميل تتنفذ خلال 30 يوم. الحذف من داخل التطبيق ما يحذف الصورة من Cloudinary، فلو وصل طلب حذف لازم تنحذف الصورة (avatars/<uid>) يدوياً.
