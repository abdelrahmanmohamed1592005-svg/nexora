# Nexora - نيكسورا

موقع تعريفي ثابت لـNexora (HTML/CSS/JS فقط)، مع أقسام البرامج والمبادرات والمشاريع.
لا يحتاج إلى build أو باك إند، ويعمل على الاستضافة الثابتة.

## الملفات

- `index.html` — الصفحة كاملة (كل الأقسام)
- `styles.css` — التنسيقات (خط Cairo، نفس ألوان وستايل الأصل)
- `script.js` — القائمة، الأنيميشن، العدادات، التابات، البحث، الفورم (واجهة فقط)
- `assets/` — الصور (نفس صور الموقع الأصلي)

## التشغيل محليًا

افتح `index.html` مباشرة في المتصفح، أو شغّل سيرفر بسيط:

```bash
python3 -m http.server 8000
# ثم افتح http://localhost:8000
```

## النشر المجاني

يمكن نشره عبر أي استضافة للمواقع الثابتة:

- **GitHub Pages**: ارفع الملفات في repo، ومن Settings → Pages اختر الفرع الرئيسي.
- **Netlify**: اسحب الفولدر في netlify.com/drop.
- **Vercel**: `vercel deploy` أو ارفع من لوحة التحكم.
- **Cloudflare Pages**: ارفع الفولدر من لوحة التحكم.

## ملاحظات

- نماذج التواصل والنشرة غير متصلة بخدمة إرسال، ولا تحفظ أو ترسل البيانات.
- روابط السوشيال في الفوتر حاليًا `#` (لم تكن متوفرة في الأصل).
- قسم "مشاريعنا": روابط CALMA وJohnson Smart Film شغالة، نظام ERP بوصف فقط بدون رابط (داخلي)، وقَرار قيد التطوير وU_GAIN قيد التأسيس.

## Nexora Guard

Section `#guard` (guard.js): URL shape checker, password strength estimate, phishing training quiz, short lessons (all run in the browser), and an advisor.

The advisor uses the serverless function `api/chat.js` (Google Gemini) when the `GEMINI_API_KEY` environment variable is set on the host. Without the key, or if the call fails, it falls back to the built-in rule-based answers. The key is never in the files or the browser.

## نشر على Vercel (مجاني)

1. ارفع محتويات هذا المجلد (index.html و api/ ... إلخ) في GitHub repo، أو استخدم `npx vercel`.
2. في vercel.com: Add New Project، اختر الـ repo، Framework Preset: Other، واترك باقي الإعدادات كما هي.
3. قبل أو بعد النشر: Settings -> Environment Variables، أضف `GEMINI_API_KEY` بقيمة مفتاح Gemini (Production)، ثم Redeploy.
4. افتح الرابط، قسم Guard -> اسأل المرشد.

لا تضع المفتاح في أي ملف ولا في GitHub. ملف .env مستبعد في .gitignore.

## الإصدار 2: الشكل والحركة والنماذج

ملفات جديدة: `fx.css` و`fx.js` (الشكل والحركة)، `theme.js`، `api/contact.js`، `api/sitemap.js`، `favicon.svg`، `assets/og.png`، وصور WebP.

- **الشكل:** هيرو بشبكة جزيئات تفاعلية وكرات ضوئية وشارات عائمة وعنوان متحرك، شريط كلمات متحرك، فواصل موجية، بطاقات بميل ثلاثي الأبعاد وحدود متوهجة، أزرار مغناطيسية، شريط تقدم التمرير، وضع داكن (زر في الشريط العلوي)، وزر العودة للأعلى.
- **الإتاحة:** `prefers-reduced-motion` يوقف الحركة، رابط تخطّي، `aria` للتابات والقائمة، وتركيز واضح.
- **النماذج تعمل فعلًا:** التواصل والنشرة ونافذة التسجيل (تظهر عند الضغط على أزرار التسجيل والتقديم) كلها ترسل إلى `/api/contact`.
- **Guard:** مولّد كلمات مرور (`crypto.getRandomValues`)، وفحص تسريب كلمة المرور عبر Have I Been Pwned بطريقة k-anonymity (يُرسل أول 5 خانات من SHA-1 فقط)، و8 أسئلة في تدريب التصيد.
- **SEO وأمان:** وسوم Open Graph وTwitter وJSON-LD وfavicon، و`/sitemap.xml` و`/robots.txt` ديناميكيان، ورؤوس أمان وCSP.

### إعداد استقبال الرسائل (مطلوب لتعمل النماذج)

في Vercel: Settings -> Environment Variables، ثم Redeploy. اختر واحدًا:

1. **Resend (إيميل):** `RESEND_API_KEY` و`CONTACT_TO` (يقبل أكثر من إيميل مفصولة بفاصلة). اختياري: `CONTACT_FROM` من نطاق موثّق لديك.
2. **Webhook:** `CONTACT_WEBHOOK_URL` (Google Apps Script أو Zapier أو Make).

بدون أي منهما يعرض الموقع رسالة صريحة بأن الإرسال غير مفعّل ولا يدّعي أنه أرسل.

ملاحظة: `og:image` مسار نسبي (`/assets/og.png`)؛ بعض منصات المشاركة تفضّل رابطًا مطلقًا، فاستبدله بـ `https://نطاقك/assets/og.png` بعد ربط النطاق.

## الإصدار 3 (الأقوى)

- **بحث سريع** بـ Ctrl+K (أو زر 🔎 في الشريط) للانتقال لأي قسم.
- **قيّم أمانك** في Guard: 10 عادات أمنية ودائرة نتيجة متحركة ونصائح مخصصة.
- **قسم أسئلة شائعة** مع FAQPage JSON-LD لتحسين الظهور في البحث.
- **PWA:** `manifest.webmanifest` و`sw.js` للعمل دون اتصال وإمكانية تثبيت الموقع كتطبيق.

## الإصدار 4: صفحات متعددة + رجال الأعمال + الخيرية + Platform Studio

- الموقع مقسّم إلى 11 صفحة: الرئيسية، رجال الأعمال، الخيرية والمستشفيات، Platform Studio، الأكاديمية، المبادرات، المشاريع، Guard، المجتمع، عن نيكسورا، تواصل.
- **Platform Studio:** مولّد منصات داخل المتصفح (`platform-runtime.js` + `studio.js`). يختار المستخدم نوع النشاط والوحدات، ويرى منصة تعمل فورًا، ثم يصدّرها كملف HTML مستقل أو يطلب تنفيذها كنظام حقيقي.
- **دائرة النمو** (`circle.js`): أعمال ثم مؤسسات ثم مجتمع حول نواة نيكسورا؛ كل منصة تُصدَّر تضيف نجمة.
- الصفحات تُولَّد من `tools/build.py` (مصدر المحتوى `tools/source.html`). بعد أي تعديل على المحتوى شغّل: `python3 tools/build.py`. مجلد `tools/` لا يُنشر (`.vercelignore`).

## الإصدار 5: عربي / English

- زر **EN / ع** في الشريط العلوي يبدّل الموقع كله بين العربية (من اليمين لليسار) والإنجليزية (من اليسار لليمين). الاختيار يُحفظ في المتصفح.
- الترجمة بقاموس `i18n-en.json` يطبّقه `i18n.js` على كل النصوص والعناوين والـplaceholders، مع مراقبة للمحتوى الديناميكي (نتائج Guard، منصات Studio، الرسائل).
- لإضافة نص جديد: أضف الجملة العربية وترجمتها في `i18n-en.json` (المفتاح هو النص العربي كما يظهر).

للشرح التقني الكامل (المعمارية، كل ملف، الأمان، الحدود، خارطة التطوير) راجع `TECHNICAL.md`.

## الإصدار 6: قاعدة البيانات

انظر `DATABASE.md` (السكيما في `db/schema.sql`، الربط في `db.js`، الإعداد في `config.js`).

## الإصدار 7: الأكاديمية بالذكاء الاصطناعي

انظر `AI.md` (بوابة متعددة المزوّدات `api/ai.js`، مصنع الدورات `ai-courses.html`، الدورات `courses.html`، الشهادات، وخريطة الواقع لكل نقطة في المشروع). شغّل `db/courses.sql` بعد `db/schema.sql`.

نموذج خاص بلا مفتاح API: `SELF_HOSTED_MODEL.md`.
