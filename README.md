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
