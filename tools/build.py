# -*- coding: utf-8 -*-
"""Generates the multi-page site from tools/source.html (existing sections) + new page content.
Run from the project root:  python3 tools/build.py"""
import re, json, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = open(os.path.join(ROOT, 'tools/source.html'), encoding='utf8').read()
secs = [m.group(0) for m in re.finditer(r'<section[^>]*>.*?</section>', src, re.S)]
S = {}
# name existing sections
names = ['why','vision','programs','initiatives','tech-all','cyber-egypt','guard','our-projects','targets','success','events','scholarship','library','jobs','ambassadors','research','challenges','roadmap','partners','faq','contact']
for n, s in zip(names, secs):
    if not re.match(r'<section[^>]*\bid="', s):
        s = s.replace('<section', '<section id="%s"' % n, 1)
    S[n] = s
FAQ_LD = re.search(r'<script type="application/ld\+json">(\{"@context": "https://schema.org", "@type": "FAQPage".*?)</script>', src, re.S).group(1)
PAGE_OF = {}
PAGES = {}  # file -> dict

def sec_alt(s, alt):
    s = re.sub(r'(<section[^>]*?)\s*class="section-alt"', r'\1', s, count=1)
    if alt: s = s.replace('<section', '<section class="section-alt"', 1)
    return s

# ---------- new content ----------
def cards(items, cls='grid grid-3'):
    return '<div class="%s">' % cls + ''.join(
        '<div class="card pillar reveal"><div class="icon-tile %s">%s</div><h3>%s</h3><p>%s</p>%s</div>' % (t, i, h, p, ('<span class="p-status %s">%s</span>' % (st[0], st[1])) if st else '')
        for (i, t, h, p, st) in items) + '</div>'
LIVE = ('st-live', '● قائم')
BUILT = ('st-live', '● مبني')
DEV = ('st-forming', 'قيد التطوير')
TGT = ('st-forming', 'هدف')
REQ = ('st-internal', 'حسب الطلب')

def head_sec(h, p, badge=''):
    return '<div class="sec-head reveal">%s<h2>%s</h2><p>%s</p></div>' % (('<span class="badge-soft">%s</span>' % badge) if badge else '', h, p)

STRENGTH = '''<section id="strength">
  <div class="container">
    ''' + head_sec('أقوى ما <span class="grad-text">نقدّمه</span>', 'ست ركائز تجعل نيكسورا خيارًا قويًا جدًا للأعمال والجهات الخيرية', 'لماذا نيكسورا') + '''
    <div class="grid grid-3 str-grid">
      <div class="card str reveal"><span class="str-n">01</span><h3>بنينا فعلًا، لا وعودًا فقط</h3><p>مواقع منشورة (<bdi dir="ltr">CALMA</bdi> و<bdi dir="ltr">Johnson Smart Film</bdi>) ونظام ERP فندقي بُني من الصفر لصالح <bdi dir="ltr">H&amp;S</bdi>، وأدوات Guard تعمل الآن أمامك.</p></div>
      <div class="card str reveal"><span class="str-n">02</span><h3>منصة خاصة لكل نشاط</h3><p>فكرتنا الأساسية: كل بيزنس وكل جهة خيرية تمتلك منصتها الخاصة. جرّب <a href="studio.html">Platform Studio</a> وابنِ منصتك الآن في دقائق.</p></div>
      <div class="card str reveal"><span class="str-n">03</span><h3>الأمان أولًا</h3><p>التشفير والفحص يتمان داخل المتصفح، وفحص التسريب يستخدم k-anonymity، والموقع يعمل برؤوس أمان وCSP.</p></div>
      <div class="card str reveal"><span class="str-n">04</span><h3>من الفكرة إلى التشغيل</h3><p>تصميم وبناء وتشغيل ودعم تحت سقف واحد: موقع، نظام، تطبيق، أمن، وتسويق.</p></div>
      <div class="card str reveal"><span class="str-n">05</span><h3>أثر اجتماعي مدمج</h3><p>المستشفيات والجمعيات والتكنولوجيا المساعدة وذوو الإعاقة جزء أصيل من النموذج وليست إضافة.</p></div>
      <div class="card str reveal"><span class="str-n">06</span><h3>شفافية في الوعود</h3><p>نفرّق بوضوح بين «قائم» و«قيد التطوير» و«هدف نعمل عليه». لا أرقام مختلقة ولا عملاء وهميين.</p></div>
    </div>
  </div>
</section>'''

AUD = '''<section id="audiences" class="section-alt">
  <div class="container">
    ''' + head_sec('نخدم <span class="grad-text">من يصنع الفرق</span>', 'مسارا عمل رئيسيان: رجال الأعمال، والجهات الخيرية والمستشفيات') + '''
    <div class="grid grid-2">
      <div class="card aud aud-biz reveal"><div class="icon-tile tile-blue">💼</div><h3>رجال الأعمال والشركات</h3>
        <ul class="dot-list"><li>منصة خاصة بنشاطك: حجوزات، مخزون، عملاء، طلبات</li><li>مواقع ومتاجر وأنظمة ERP</li><li>أمن سيبراني وتدريب الموظفين</li><li>أتمتة وذكاء اصطناعي لتقليل التكلفة</li></ul>
        <a href="business.html" class="btn btn-primary">حلول رجال الأعمال ←</a></div>
      <div class="card aud aud-ch reveal"><div class="icon-tile tile-emerald">🏥</div><h3>الجهات الخيرية والمستشفيات</h3>
        <ul class="dot-list"><li>إدارة المستفيدين والمتبرعين والحملات بشفافية</li><li>أنظمة للمستشفيات: مواعيد، مخزون، كوادر</li><li>حماية بيانات المرضى والمتبرعين</li><li>تكنولوجيا مساعدة لذوي الإعاقة</li></ul>
        <a href="charity.html" class="btn btn-gradient">حلول الجهات الخيرية ←</a></div>
    </div>
  </div>
</section>'''

CIRCLE = '''<section id="idea">
  <div class="container">
    ''' + head_sec('فكرتنا: <span class="grad-text">كل بيزنس له منصته</span>', 'نبدأ بمنصة واحدة، ثم تكبر الدائرة: أعمال، ثم مؤسسات، ثم مجتمع كامل متصل بنواة تقنية واحدة', 'الفكرة الكبرى') + '''
    <div class="split">
      <div class="circle-box reveal"><svg id="nxCircle" viewBox="0 0 600 600" role="img" aria-label="دائرة نمو نيكسورا: نواة تتصل بها الأعمال ثم المؤسسات ثم المجتمع"></svg></div>
      <div>
        <div class="feature-row reveal"><div class="icon-tile tile-blue">1</div><div><h4>الدائرة الأولى: الأعمال</h4><p>فنادق ومتاجر وشركات تمتلك منصة خاصة بها بدل الأوراق والجداول المتفرقة.</p></div></div>
        <div class="feature-row reveal"><div class="icon-tile tile-emerald">2</div><div><h4>الدائرة الثانية: المؤسسات</h4><p>مستشفيات وجمعيات ومدارس ومصانع بمنصات تدير التشغيل وتحمي البيانات.</p></div></div>
        <div class="feature-row reveal"><div class="icon-tile tile-orange">3</div><div><h4>الدائرة الثالثة: المجتمع</h4><p>خريجون ومتطوعون ومبتكرون يبنون فوق النواة نفسها، فتتسع الفكرة.</p></div></div>
        <div class="feature-row reveal"><div class="icon-tile">★</div><div><h4>كل منصة تبنيها تضيف نجمة</h4><p>في Studio، كل منصة تصدّرها تظهر كنجمة في الدائرة الخارجية على هذا المتصفح.</p></div></div>
        <a href="studio.html" class="btn btn-primary" style="margin-top:.6rem">ابنِ منصتك الآن ←</a>
      </div>
    </div>
  </div>
</section>'''

TECH = '''<section id="tech" class="section-alt">
  <div class="container">
    ''' + head_sec('التقنية <span class="grad-text">خلف نيكسورا</span>', 'ما بُني فعلًا في هذا المشروع، بدون ادّعاءات', 'للجنة التحكيم') + '''
    ''' + cards([
 ('⚙️','tile-blue','محرك منصات (Platform Runtime)','دالة واحدة تولّد منصة كاملة من إعداد JSON: لوحة تحكم، وحدات CRUD، بحث، رسم بياني، تصدير CSV، ووضع داكن.',BUILT),
 ('📦','tile-emerald','مولّد وتصدير','يحوّل Studio إعداد المنصة إلى ملف HTML مستقل يعمل دون خادم أو اتصال.',BUILT),
 ('🛡️','tile-orange','أمان من جهة العميل','Web Crypto لفحص التسريب بطريقة k-anonymity، ومولّد كلمات مرور بـ getRandomValues، وCSP صارمة.',BUILT),
 ('🤖','tile-blue','مرشد ذكي (Gemini)','دالة Serverless مع حد معدل وتحقق من الأصل وسجل محدود، مع بديل محلي بقواعد عند الانقطاع.',BUILT),
 ('📡','tile-emerald','PWA وعمل دون اتصال','Service Worker وmanifest للتثبيت كتطبيق والتصفح بدون إنترنت.',BUILT),
 ('✉️','tile-orange','واجهة برمجية للنماذج','نقطة /api/contact مع honeypot وحد معدل وتنظيف مدخلات، وتسليم عبر Resend أو Webhook.',BUILT)]) + '''
    <p style="text-align:center;margin-top:1.4rem;color:var(--muted-fg)">كل ما سبق يعمل بدون Build ولا قاعدة بيانات ولا خادم دائم، فالتكلفة التشغيلية قريبة من الصفر.</p>
  </div>
</section>'''

CTA = '''<section class="cta-band">
  <div class="container reveal">
    <h2>ابدأ مشروعك أو مبادرتك معنا</h2>
    <p>أخبرنا عن نشاطك أو جهتك وسنقترح عليك المنصة المناسبة.</p>
    <div class="hero-ctas" style="margin-bottom:0">
      <a href="studio.html" class="btn btn-gradient">ابنِ منصتك في Studio</a>
      <a href="contact.html#contact" class="btn btn-outline" data-intent="business">تحدث إلى فريقنا</a>
    </div>
  </div>
</section>'''

EXPLORE = '''<section id="explore">
  <div class="container">
    ''' + head_sec('اكتشف <span class="grad-text">نيكسورا</span>', 'كل ركن في صفحة مستقلة') + '''
    <div class="grid grid-3 gate">
      <a class="card gate-card reveal" href="academy.html"><div class="icon-tile tile-blue">🎓</div><h3>الأكاديمية</h3><p>مسارات الذكاء الاصطناعي والأمن السيبراني، المنحة، المكتبة، التوظيف.</p><span>اذهب ←</span></a>
      <a class="card gate-card reveal" href="initiatives.html"><div class="icon-tile tile-emerald">💡</div><h3>المبادرات</h3><p>مركز الابتكار، التكنولوجيا للجميع، مصر آمنة سيبرانيًا، مركز الأبحاث.</p><span>اذهب ←</span></a>
      <a class="card gate-card reveal" href="projects.html"><div class="icon-tile tile-orange">🧱</div><h3>مشاريعنا</h3><p>مواقع وأنظمة بُنيت فعلًا، ومشروع قرار قيد التطوير.</p><span>اذهب ←</span></a>
      <a class="card gate-card reveal" href="guard.html"><div class="icon-tile">🛡️</div><h3>Nexora Guard</h3><p>فحص الرابط، مولّد كلمات المرور، كشف التسريب، تدريب التصيد، قيّم أمانك.</p><span>اذهب ←</span></a>
      <a class="card gate-card reveal" href="community.html"><div class="icon-tile tile-blue">🤝</div><h3>المجتمع</h3><p>الفعاليات الكبرى، السفراء، والمتطوعون.</p><span>اذهب ←</span></a>
      <a class="card gate-card reveal" href="about.html"><div class="icon-tile tile-emerald">🧭</div><h3>عن نيكسورا</h3><p>الرؤية، خارطة الطريق، التحديات، والشركاء.</p><span>اذهب ←</span></a>
    </div>
  </div>
</section>'''

FINDER_BIZ = '''<section id="biz-finder" class="section-alt">
  <div class="container">
    ''' + head_sec('ماذا يحتاج <span class="grad-text">عملك؟</span>', 'اختر ما يناسبك ونقترح لك الحل، ثم اطلب استشارة', 'أداة سريعة') + '''
    <div class="card finder reveal" data-finder="business">
      <div class="finder-grid">
        <label><input type="checkbox" data-rec="منصة إدارة خاصة (حجوزات/طلبات/مخزون) عبر Platform Studio"> أريد منصة إدارة لعملي</label>
        <label><input type="checkbox" data-rec="موقع رسمي أو متجر مع حجز مباشر"> أريد موقعًا أو متجرًا</label>
        <label><input type="checkbox" data-rec="نظام ERP يغطي التشغيل والمحاسبة"> أريد نظام ERP</label>
        <label><input type="checkbox" data-rec="تدريب الموظفين على التصيد وفحص أمني للشركة"> أريد حماية الشركة من الاختراق</label>
        <label><input type="checkbox" data-rec="أتمتة المهام المتكررة بالذكاء الاصطناعي"> أريد أتمتة وتقليل التكلفة</label>
        <label><input type="checkbox" data-rec="حملات تسويق وإعلانات"> أريد تسويقًا وإعلانات</label>
      </div>
      <div class="finder-out"></div>
      <button class="btn btn-primary finder-go" type="button">اطلب استشارة بهذه الاحتياجات</button>
    </div>
  </div>
</section>'''

FINDER_CH = FINDER_BIZ.replace('biz-finder','ch-finder').replace('ماذا يحتاج <span class="grad-text">عملك؟</span>','ماذا تحتاج <span class="grad-text">جهتك؟</span>').replace('data-finder="business"','data-finder="charity"') \
  .replace('منصة إدارة خاصة (حجوزات/طلبات/مخزون) عبر Platform Studio"> أريد منصة إدارة لعملي','منصة خاصة بجهتي عبر Platform Studio"> أريد منصة خاصة بجهتي') \
  .replace('موقع رسمي أو متجر مع حجز مباشر"> أريد موقعًا أو متجرًا','موقع وصفحات حملات تبرع"> أريد موقعًا وحملات تبرع') \
  .replace('نظام ERP يغطي التشغيل والمحاسبة"> أريد نظام ERP','إدارة المستفيدين والمتبرعين مع لوحة شفافية"> أريد إدارة المستفيدين والمتبرعين') \
  .replace('تدريب الموظفين على التصيد وفحص أمني للشركة"> أريد حماية الشركة من الاختراق','حماية بيانات المرضى والمتبرعين وتدريب العاملين"> أريد حماية البيانات الحساسة') \
  .replace('أتمتة المهام المتكررة بالذكاء الاصطناعي"> أريد أتمتة وتقليل التكلفة','مواعيد ومخزون أدوية وإدارة كوادر للمستشفى"> أنا مستشفى وأريد نظام مواعيد ومخزون') \
  .replace('حملات تسويق وإعلانات"> أريد تسويقًا وإعلانات','إدارة المتطوعين وتتبع ساعاتهم"> أريد إدارة المتطوعين')

BIZ = [
 head_sec('أقوى ما نقدّمه <span class="grad-text">لرجال الأعمال</span>', 'نحوّل نشاطك إلى منصة رقمية خاصة بك: أقل ورق، قرارات أسرع، وبيانات محمية', 'لرجال الأعمال'),
]
BIZ_WHY = '''<section id="biz-why">
  <div class="container">
    ''' + head_sec('لماذا رجال الأعمال <span class="grad-text">يختارون نيكسورا؟</span>', 'ست نقاط قوة حقيقية') + '''
    <div class="grid grid-3 str-grid">
      <div class="card str reveal"><span class="str-n">01</span><h3>خبرة تشغيل حقيقية</h3><p>بنينا نظام ERP لإدارة الفنادق لصالح <bdi dir="ltr">H&amp;S</bdi> ومواقع منشورة، فنفهم التشغيل اليومي وليس الشكل فقط.</p></div>
      <div class="card str reveal"><span class="str-n">02</span><h3>منصتك أنت لا قالب عام</h3><p>تختار الوحدات التي تحتاجها (حجوزات، مخزون، عملاء، طلبات...) وتصل إلى منصة مفصّلة على نشاطك.</p></div>
      <div class="card str reveal"><span class="str-n">03</span><h3>كل شيء في مكان واحد</h3><p>موقع ونظام وتطبيق وتسويق وأمن، دون تشتت بين عدة مزودين.</p></div>
      <div class="card str reveal"><span class="str-n">04</span><h3>أمان وخصوصية</h3><p>بيانات عملك لا تُباع ولا تُشارك، مع ممارسات أمان واضحة وتدريب للفريق.</p></div>
      <div class="card str reveal"><span class="str-n">05</span><h3>عربي أولًا</h3><p>واجهات عربية بالكامل تدعم الاتجاه من اليمين لليسار، ومناسبة للسوق المحلي.</p></div>
      <div class="card str reveal"><span class="str-n">06</span><h3>وعود واضحة</h3><p>نخبرك بما هو جاهز وما يحتاج تطويرًا قبل أن تلتزم.</p></div>
    </div>
  </div>
</section>'''
BIZ_SERV = '''<section id="biz-services" class="section-alt">
  <div class="container">
    ''' + head_sec('حلول <span class="grad-text">لنشاطك</span>', 'كل حل عليه حالته الحقيقية') + cards([
 ('🧩','tile-blue','منصتك الخاصة (Platform Studio)','ابنِ منصة بوحدات مختارة ومعاينة حية وتصدير فوري. ونحوّلها لنظام حقيقي عند الطلب.',BUILT),
 ('🌐','tile-emerald','مواقع ومتاجر وحجز مباشر','مثل موقع فندق <bdi dir="ltr">CALMA</bdi> وموقع <bdi dir="ltr">Johnson Smart Film</bdi> المنشورين.',LIVE),
 ('🏨','tile-orange','أنظمة ERP وتشغيل','نظام إدارة فنادق بُني بالكامل من الصفر (نظام داخلي لصالح H&S).',BUILT),
 ('🛡️','tile-blue','أمن سيبراني وتدريب','أدوات Guard للتوعية متاحة الآن. وخدمات الحماية للشركات هدف نعمل عليه.',REQ),
 ('🤖','tile-emerald','أتمتة وذكاء اصطناعي','منصة «قرار» لتحويل الفكرة إلى خطة بأرقام محسوبة قيد التطوير.',DEV),
 ('📈','tile-orange','تسويق وإعلانات','ضمن شركة U_GAIN قيد التأسيس.',TGT)]) + '''
  </div>
</section>'''
BIZ_PROC = '''<section id="biz-process">
  <div class="container">
    ''' + head_sec('كيف <span class="grad-text">نعمل معك؟</span>', 'أربع خطوات واضحة') + '''
    <div class="steps">
      <div class="step reveal"><b>1</b><h4>استشارة</h4><p>نفهم نشاطك وأهدافك وأين تضيع منك الأموال والوقت.</p></div>
      <div class="step reveal"><b>2</b><h4>تصميم المنصة</h4><p>نحدد الوحدات والصلاحيات ونعرض عليك معاينة حية.</p></div>
      <div class="step reveal"><b>3</b><h4>بناء وتشغيل</h4><p>نبني وننقل البيانات ونُدرّب فريقك.</p></div>
      <div class="step reveal"><b>4</b><h4>دعم وتوسّع</h4><p>نضيف وحدات جديدة ونكبّر المنصة مع نمو عملك.</p></div>
    </div>
  </div>
</section>'''
SPONSOR = lambda tgt, url, txt: '''<section id="sponsor" class="section-alt">
  <div class="container">
    <div class="card sponsor reveal">
      <h3>🤝 رجال الأعمال + العمل الخيري = أثر مضاعف</h3>
      <p>%s</p>
      <div class="hero-ctas" style="margin:1rem 0 0;justify-content:flex-start"><a class="btn btn-primary" href="contact.html#contact" data-intent="sponsor">ارعَ رقمنة جهة خيرية</a><a class="btn btn-outline" href="%s">%s</a></div>
    </div>
  </div>
</section>''' % (tgt, url, txt)

CH_WHY = '''<section id="ch-why">
  <div class="container">
    ''' + head_sec('لماذا الرقمنة <span class="grad-text">أهم للعمل الخيري؟</span>', 'كل جنيه يصل لمستحقه وكل مريض يُخدم بسرعة', 'للجهات الخيرية والمستشفيات') + '''
    <div class="grid grid-3 str-grid">
      <div class="card str reveal"><span class="str-n">01</span><h3>شفافية تبني الثقة</h3><p>لوحة عامة تعرض الوارد والمصروف بوضوح، فيزداد ثقة المتبرعين.</p></div>
      <div class="card str reveal"><span class="str-n">02</span><h3>وقت أقل وأخطاء أقل</h3><p>بدلًا من الأوراق وجداول متفرقة: سجل واحد للمستفيدين والمتبرعين والمخزون.</p></div>
      <div class="card str reveal"><span class="str-n">03</span><h3>حماية البيانات الحساسة</h3><p>بيانات المرضى والأسر المحتاجة تستحق حماية: صلاحيات، تدقيق، وتدريب العاملين على التصيد.</p></div>
      <div class="card str reveal"><span class="str-n">04</span><h3>قياس الأثر</h3><p>مؤشرات توضّح كم أسرة استفادت وكم ساعة تطوع وأين ينفد المخزون.</p></div>
      <div class="card str reveal"><span class="str-n">05</span><h3>تكلفة تناسب غير الربحي</h3><p>نستهدف أسعارًا مخفضة أو مجانية حسب الحالة، وتُحدَّد بالاتفاق.</p></div>
      <div class="card str reveal"><span class="str-n">06</span><h3>منصة تخصّ جهتك</h3><p>كل جمعية ومستشفى بمنصتها الخاصة بدل نظام عام لا يناسبها.</p></div>
    </div>
  </div>
</section>'''
CH_WHO = '''<section id="ch-who" class="section-alt">
  <div class="container">
    ''' + head_sec('من <span class="grad-text">نخدم؟</span>', 'من المستشفى الكبير إلى المبادرة الصغيرة') + '''
    <div class="funding-sources reveal"><span>🏥 مستشفيات عامة وخاصة</span><span>🏥 مستشفيات خيرية وأورام وأطفال</span><span>🤲 جمعيات أهلية</span><span>🍲 بنوك طعام وكساء</span><span>👶 دور أيتام ورعاية مسنين</span><span>♿ مراكز ذوي الإعاقة</span><span>🏛️ مؤسسات مانحة وCSR</span><span>🌱 مبادرات وحملات شبابية</span></div>
  </div>
</section>'''
CH_HOSP = '''<section id="ch-hospitals">
  <div class="container">
    ''' + head_sec('منصة <span class="grad-text">المستشفى</span>', 'وحدات مصممة لتشغيل المستشفيات والعيادات') + cards([
 ('📅','tile-blue','المواعيد والمرضى','حجز المواعيد وطوابير الانتظار وحالة كل موعد.',REQ),
 ('💊','tile-emerald','مخزون الأدوية والمستلزمات','تنبيه فوري عند الوصول لحد الطلب لتجنّب النفاد.',BUILT),
 ('🧑‍⚕️','tile-orange','الكوادر والمهام','إدارة الأطباء والتمريض والجداول والمهام اليومية.',REQ),
 ('💝','tile-blue','تبرعات المستشفى الخيري','تتبع التبرعات النقدية والعينية وربطها بالحالات.',BUILT),
 ('📊','tile-emerald','لوحات مؤشرات للإدارة','مؤشرات تشغيلية فورية لاتخاذ القرار.',BUILT),
 ('🔐','tile-orange','حماية بيانات المرضى','صلاحيات وتدقيق وتدريب الفريق على التصيد.',REQ)]) + '''
    <p class="legal">ملاحظة: «مبني» تعني أن الوحدة موجودة في محرك المنصات ويمكن تجربتها في Studio. أما التشغيل الفعلي بسجلات مرضى حقيقية فيتطلب مراجعة قانونية وأمنية وفق اللوائح قبل الإطلاق.</p>
  </div>
</section>'''
CH_CHAR = '''<section id="ch-charities" class="section-alt">
  <div class="container">
    ''' + head_sec('منصة <span class="grad-text">الجمعية</span>', 'من أول تبرع إلى آخر مستفيد') + cards([
 ('🤲','tile-emerald','المستفيدون والحالات','سجل منظم بالأولوية والاحتياج وتنبيه الحالات العاجلة.',BUILT),
 ('💝','tile-blue','المتبرعون والحملات','تبرعات نقدية وعينية وربطها بالحملات.',BUILT),
 ('🙌','tile-orange','المتطوعون','تسجيل المتطوعين وحساب ساعاتهم.',BUILT),
 ('📦','tile-emerald','مخازن العينيات','متابعة ما يدخل ويخرج من مخازن الجمعية.',BUILT),
 ('🔎','tile-blue','لوحة شفافية عامة','صفحة عامة تعرض الوارد والمصروف للمتبرعين.',TGT),
 ('🌐','tile-orange','موقع وصفحات حملات','موقع رسمي للجمعية وصفحات لكل حملة.',REQ)]) + '''
    <div style="text-align:center;margin-top:1.8rem"><a href="studio.html?type=charity" class="btn btn-primary">جرّب منصة جمعية حية في Studio ←</a></div>
  </div>
</section>'''
CH_TECH = '''<section id="ch-assistive">
  <div class="container">
    ''' + head_sec('تكنولوجيا <span class="grad-text">لذوي الإعاقة</span>', 'جزء أصيل من رسالتنا') + '''
    <div class="split">
      <div>
        <div class="feature-row reveal"><div class="icon-tile tile-blue">💍</div><div><h4>خاتم سليمان 2.0 (قيد التطوير)</h4><p>جهاز نعمل على تطويره لمساعدة ذوي الإعاقة على التواصل والتحكم بالأجهزة.</p></div></div>
        <div class="feature-row reveal"><div class="icon-tile tile-emerald">🏥</div><div><h4>ربطه بالمستشفيات والمراكز</h4><p>هدفنا إتاحته عبر الجهات الخيرية ومراكز التأهيل لمن يحتاجه.</p></div></div>
        <a href="initiatives.html#tech-all" class="btn btn-outline" style="margin-top:.6rem">اعرف المزيد</a>
      </div>
      <div class="card reveal"><h3>ما يلزم لإطلاقه</h3><p>شراكات مع جهات خيرية ومستشفيات، ورعاة يدعمون التصنيع والتوزيع. هذا بالضبط مكان رجال الأعمال في المعادلة.</p></div>
    </div>
  </div>
</section>'''

# ---------- layout ----------
NAV = [('index.html','الرئيسية'),('business.html','رجال الأعمال'),('charity.html','الخيرية والمستشفيات'),('studio.html','Platform Studio'),('academy.html','الأكاديمية'),('initiatives.html','المبادرات'),('projects.html','المشاريع'),('guard.html','Guard')]
MORE = [('courses.html','الدورات'),('community.html','المجتمع'),('about.html','عن نيكسورا'),('contact.html','تواصل معنا')]
def nav(cur):
    li = ''.join('<li><a href="%s"%s>%s</a></li>' % (f, ' class="cur" aria-current="page"' if f == cur else '', t) for f, t in NAV)
    sub = ''.join('<li><a href="%s"%s>%s</a></li>' % (f, ' class="cur" aria-current="page"' if f == cur else '', t) for f, t in MORE)
    on = ' cur' if cur in [m[0] for m in MORE] else ''
    return '''<nav class="nav on-dark" id="nav">
  <div class="container nav-inner">
    <a href="index.html" class="logo"><span class="grad-text">Nexora</span></a>
    <ul class="nav-links" id="navLinks">%s<li class="has-sub"><button type="button" class="more-btn%s" aria-haspopup="true">المزيد ▾</button><ul class="sub">%s</ul></li></ul>
    <button class="theme-btn" id="langBtn" type="button" aria-label="Switch to English" title="English">EN</button>
    <button class="theme-btn" id="kBtn" aria-label="بحث سريع" title="بحث سريع (Ctrl+K)">🔎</button>
    <button class="theme-btn" id="themeBtn" aria-label="تبديل الوضع الداكن" title="الوضع الداكن/الفاتح"><span class="ti-sun">☀️</span><span class="ti-moon">🌙</span></button>
    <a href="contact.html#contact" class="btn btn-primary nav-cta" data-intent="register">سجل الآن</a>
    <button class="menu-btn" id="menuBtn" aria-label="القائمة" aria-controls="navLinks" aria-expanded="false">☰</button>
  </div>
</nav>''' % (li, on, sub)

FOOT = '''<footer>
  <div class="container">
    <div class="foot-grid">
      <div class="foot-brand">
        <a href="index.html" class="logo"><span class="grad-text">Nexora</span></a>
        <p>من الصفر إلى القمة... كل بيزنس وكل جهة خيرية لها منصتها الخاصة.</p>
        <h4>اشترك في نشرتنا</h4>
        <form class="newsletter" id="newsForm"><input type="email" name="email" placeholder="بريدك الإلكتروني" aria-label="البريد الإلكتروني" required maxlength="160"><input type="text" name="website" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true"><button class="btn btn-primary btn-sm" type="submit">اشترك</button></form>
      </div>
      <div><h4>للأعمال والخير</h4><ul><li><a href="business.html">رجال الأعمال</a></li><li><a href="charity.html">الخيرية والمستشفيات</a></li><li><a href="studio.html">Platform Studio</a></li><li><a href="guard.html">Nexora Guard</a></li></ul></div>
      <div><h4>البرامج</h4><ul><li><a href="academy.html">الأكاديمية</a></li><li><a href="academy.html#scholarship">المنحة</a></li><li><a href="initiatives.html">المبادرات</a></li><li><a href="community.html">الفعاليات</a></li></ul></div>
      <div><h4>عن نيكسورا</h4><ul><li><a href="about.html">من نحن</a></li><li><a href="projects.html">مشاريعنا</a></li><li><a href="about.html#partners">الشراكات</a></li><li><a href="contact.html">تواصل معنا</a></li></ul></div>
    </div>
    <div class="foot-bottom"><span>© <span id="yr">2026</span> Nexora. جميع الحقوق محفوظة. · صُنع بـ ❤️ في مصر</span></div>
  </div>
</footer>'''

DIALOGS = re.search(r'<dialog class="pal".*?</dialog>\n<button class="to-top"', src, re.S).group(0).replace('<button class="to-top"', '')
TAIL = re.search(r'<button class="to-top".*?</dialog>', src, re.S).group(0)

def hero_layers():
    return '''  <canvas id="fxCanvas" aria-hidden="true"></canvas>
  <div class="fx-orbs" aria-hidden="true"><i></i><i></i><i></i></div>
  <div class="fx-grid" aria-hidden="true"></div>'''

def page_hero(pill, h1, sub, ctas=''):
    return '''<header class="hero page-hero" id="hero">
%s
  <div class="container">
    <div class="hero-pill"><span class="live-dot"></span> %s</div>
    <h1><span class="grad-text">%s</span></h1>
    <p class="hero-sub">%s</p>
    %s
  </div>
</header>''' % (hero_layers(), pill, h1, sub, ('<div class="hero-ctas">%s</div>' % ctas) if ctas else '')

ORG_LD = '{"@context":"https://schema.org","@type":"Organization","name":"Nexora","alternateName":"نيكسورا","description":"منصات رقمية خاصة للأعمال والجهات الخيرية والمستشفيات، مع الذكاء الاصطناعي والأمن السيبراني.","areaServed":"EG","inLanguage":"ar"}'
def doc(file, title, desc, body, scripts=(), ld=()):
    ldx = ''.join('<script type="application/ld+json">%s</script>\n' % l for l in ld)
    sc = ''.join('<script src="%s"></script>\n' % s for s in scripts)
    return '''<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>%(t)s</title>
<meta name="description" content="%(d)s">
<meta name="theme-color" content="#0a3fd1">
<meta property="og:type" content="website">
<meta property="og:locale" content="ar_EG">
<meta property="og:title" content="%(t)s">
<meta property="og:description" content="%(d)s">
<meta property="og:image" content="/assets/og.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="/assets/og.png">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
%(ld)s<link rel="manifest" href="/manifest.webmanifest">
<script src="theme.js"></script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap" rel="stylesheet">
<link rel="stylesheet" href="styles.css">
<link rel="stylesheet" href="fx.css">
</head>
<body>
<a class="skip-link" href="#main">تخطّي إلى المحتوى</a>
<div class="fx-progress" id="fxProgress" aria-hidden="true"></div>
<div class="fx-cursor" id="fxCursor" aria-hidden="true"></div>
%(nav)s
%(body)s
%(foot)s
%(dlg)s
%(tail)s
<script src="script.js"></script>
<script src="platform-runtime.js"></script>
<script src="fx.js"></script>
<script src="i18n.js"></script>
%(sc)s</body>
</html>
''' % dict(t=title, d=desc, ld=ldx, nav=nav(file), body=body, foot=FOOT, dlg=DIALOGS, tail=TAIL, sc=sc)

def link_fix(html, cur_ids):
    def r(m):
        i = m.group(1)
        if i in cur_ids or i == '': return m.group(0)
        if i == 'hero': return 'href="index.html"'
        pg = PAGE_OF.get(i)
        return 'href="%s#%s"' % (pg, i) if pg else m.group(0)
    return re.sub(r'href="#([a-z-]*)"', r, html)

def build(file, title, desc, hero, sections, scripts=(), ld=()):
    ids = set(re.findall(r'<section[^>]*\bid="([^"]+)"', ''.join(sections)))
    for i in ids: PAGE_OF.setdefault(i, file)
    PAGES[file] = (title, desc, hero, sections, scripts, ld, ids)

# pages
def alt_cycle(secs):
    out = []
    for k, s in enumerate(secs):
        out.append(sec_alt(s, k % 2 == 1) if not ('counters-band' in s or 'cta-band' in s) else s)
    return out

HOME_HERO = open(os.path.join(ROOT, 'tools/home_hero.html'), encoding='utf8').read()
build('index.html', 'Nexora - نيكسورا | منصة لكل بيزنس وكل جهة خيرية', 'نيكسورا: منصات رقمية خاصة لرجال الأعمال والجهات الخيرية والمستشفيات، مع الذكاء الاصطناعي والأمن السيبراني.', HOME_HERO,
      [STRENGTH, AUD, CIRCLE, TECH, EXPLORE, S['targets'], CTA], ('circle.js',), (ORG_LD,))
build('business.html', 'رجال الأعمال | Nexora', 'منصة رقمية خاصة بنشاطك: حجوزات، مخزون، عملاء، ERP، أمن سيبراني وأتمتة.',
      page_hero('لرجال الأعمال والشركات', 'منصتك الخاصة تبدأ من هنا', 'نحوّل نشاطك إلى منصة رقمية مفصّلة عليك: أقل ورق، قرارات أسرع، وبيانات محمية.',
                '<a href="studio.html" class="btn btn-gradient">ابنِ منصتك الآن</a><a href="contact.html#contact" class="btn btn-outline" data-intent="business">اطلب استشارة</a>'),
      [BIZ_WHY, BIZ_SERV, FINDER_BIZ, BIZ_PROC, SPONSOR('رجل الأعمال الذي يرعى منصة لمستشفى أو جمعية يضاعف أثره: التقنية تقلّل الهدر وتزيد الشفافية، ويصل دعمك لمستحقيه بسرعة. ونحن نتولى التنفيذ والتقارير.', 'charity.html', 'شاهد حلول الجهات الخيرية'), CTA])
build('charity.html', 'الجهات الخيرية والمستشفيات | Nexora', 'منصات رقمية للمستشفيات والجمعيات: مستفيدون ومتبرعون ومخزون وشفافية وحماية بيانات.',
      page_hero('للجهات الخيرية والمستشفيات', 'رقمنة العمل الخيري والمستشفيات', 'منصة خاصة بجهتك لإدارة المستفيدين والمتبرعين والمواعيد والمخزون، بشفافية وحماية للبيانات.',
                '<a href="studio.html?type=hospital" class="btn btn-gradient">جرّب منصة حية</a><a href="contact.html#contact" class="btn btn-outline" data-intent="charity">اطلب استشارة</a>'),
      [CH_WHY, CH_WHO, CH_HOSP, CH_CHAR, CH_TECH, FINDER_CH, SPONSOR('هل أنت صاحب عمل وتريد دعم جهة خيرية أو مستشفى؟ يمكنك رعاية تكلفة المنصة بالكامل أو جزء منها، وتصلك تقارير الأثر.', 'business.html', 'حلول رجال الأعمال'), CTA])
STUDIO_BODY = '''<section id="studio">
  <div class="container">
    ''' + head_sec('ابنِ <span class="grad-text">منصتك الآن</span>', 'اختر نشاطك والوحدات، شاهد منصتك تعمل فورًا، ثم صدّرها كملف يعمل بمفرده', 'Platform Studio') + '''
    <div class="studio">
      <div class="st-panel card">
        <h3>1) نوع النشاط</h3><div class="st-types" id="stTypes"></div>
        <h3>2) الوحدات (<span id="stCount">0</span>)</h3><div class="st-mods" id="stMods"></div>
        <h3>3) الهوية</h3>
        <div class="st-id"><label>اسم المنصة<input class="input" id="stName" maxlength="40"></label><label>أيقونة<input class="input" id="stIcon" maxlength="4"></label><label>اللون<input class="input" id="stColor" type="color"></label></div>
        <div class="st-actions"><button class="btn btn-primary" id="stExport" type="button">⬇ تصدير المنصة (HTML)</button><button class="btn btn-gradient" id="stRequest" type="button">اطلب تنفيذها كنظام حقيقي</button><button class="btn btn-outline" id="stCopy" type="button">نسخ الإعداد</button><button class="btn btn-outline" id="stReset" type="button">إعادة الضبط</button></div>
      </div>
      <div class="st-prev"><div class="st-frame"><div class="st-dots"><i></i><i></i><i></i><span>معاينة حية</span></div><div id="stPrev"></div></div></div>
    </div>
    <div class="card st-cloud" id="stCloud"><h3>☁️ حفظ سحابي بقاعدة بيانات (اختياري)</h3><div id="stCloudBody"></div></div>
    <p class="legal">البيانات التي تدخلها هنا تُحفظ في متصفحك فقط ولا تُرسل لأي خادم. المنصة المصدّرة ملف HTML مستقل. للاستخدام الفعلي بعدة مستخدمين وقاعدة بيانات وصلاحيات نبنيها لك كنظام حقيقي.</p>
  </div>
</section>'''
build('studio.html', 'Platform Studio | Nexora', 'ابنِ منصة خاصة بنشاطك في دقائق: وحدات جاهزة ومعاينة حية وتصدير كملف مستقل.',
      page_hero('Platform Studio', 'كل بيزنس له منصته', 'اختر نشاطك والوحدات، وشاهد منصتك تعمل الآن. ثم صدّرها أو اطلب تنفيذها كنظام حقيقي.'),
      [STUDIO_BODY, CIRCLE, TECH, CTA], ('config.js', 'db.js', 'circle.js', 'studio.js'))
build('academy.html', 'الأكاديمية | Nexora', 'مسارات الذكاء الاصطناعي والأمن السيبراني، المنحة، المكتبة والتوظيف.',
      page_hero('الأكاديمية', 'أكاديمية Nexora', 'مسارات عملية في الذكاء الاصطناعي والأمن السيبراني، مع منحة ومكتبة ومركز توظيف.'),
      [S['programs'], '<section id="live-courses"><div class="container">' + head_sec('دورات <span class="grad-text">تعمل الآن</span>', 'دروس واختبارات وشهادات إتمام، من إعداد الذكاء الاصطناعي بعد مراجعة بشرية') + '<div style="text-align:center"><a href="courses.html" class="btn btn-primary">تصفّح الدورات ←</a> <a href="ai-courses.html" class="btn btn-outline">أنشئ دورة بالذكاء الاصطناعي</a></div></div></section>', S['scholarship'], S['library'], S['jobs'], CTA])
build('initiatives.html', 'المبادرات | Nexora', 'مركز الابتكار والتكنولوجيا للجميع ومصر آمنة سيبرانيًا ومركز الأبحاث.',
      page_hero('المبادرات', 'مبادرات تصنع الفرق', 'ابتكار وتكنولوجيا مساعدة وأمن سيبراني وأبحاث.'),
      [S['initiatives'], S['tech-all'], S['cyber-egypt'], S['research'], CTA])
build('projects.html', 'مشاريعنا | Nexora', 'مشاريع بُنيت فعلًا: مواقع وأنظمة، ومنصة قرار قيد التطوير.',
      page_hero('مشاريعنا', 'مشاريع على أرض الواقع', 'ما بنيناه فعلًا بأيدينا، وما نعمل عليه الآن.'),
      [S['our-projects'], S['success'], CTA])
build('guard.html', 'Nexora Guard | أدوات أمان للتوعية', 'فحص الرابط، مولّد كلمات المرور، كشف التسريب، تدريب التصيد، وقيّم أمانك.',
      page_hero('أدوات أمان للتوعية', 'Nexora Guard', 'أدوات تعمل داخل متصفحك. مجانية وبدون تسجيل.'),
      [S['guard'], CTA], ('guard.js',))
build('community.html', 'المجتمع | Nexora', 'الفعاليات الكبرى والسفراء والمتطوعون.',
      page_hero('المجتمع', 'كن جزءًا من الفريق', 'فعاليات وسفراء ومتطوعون يصنعون التغيير.'),
      [S['events'], S['ambassadors'], CTA])
build('about.html', 'عن نيكسورا | Nexora', 'الرؤية وخارطة الطريق والتحديات والشراكات.',
      page_hero('عن نيكسورا', 'من الصفر إلى القمة', 'رؤيتنا وخطتنا وتحدياتنا بصراحة.'),
      [S['why'], S['vision'], S['challenges'], S['roadmap'], S['partners'], CTA])

COURSES_BODY = '<section id="courses"><div class="container">' + head_sec('الدورات <span class="grad-text">المنشورة</span>', 'دورات أُعدّت بمساعدة الذكاء الاصطناعي وراجعها مشرف بشري قبل النشر', 'Nexora Academy') + '<div id="cList"><p class="legal">جارٍ التحميل...</p></div></div></section><section id="verify" class="section-alt"><div class="container">' + head_sec('تحقق من <span class="grad-text">شهادة</span>', 'أدخل رمز الشهادة للتأكد من صحتها') + '<div class="card" id="certCheck" style="max-width:560px;margin:0 auto"><div class="g-row"><input id="certCode" class="input" dir="ltr" placeholder="مثال: 9F3A1C7B2D40"><button class="btn btn-primary" id="certBtn" type="button">تحقق</button></div><div id="certOut" style="margin-top:.8rem"></div></div></div></section>'
build('courses.html', 'الدورات | Nexora', 'دورات منشورة بعد مراجعة بشرية، مع اختبارات تُصحَّح على الخادم وشهادات إتمام قابلة للتحقق.',
      page_hero('الأكاديمية', 'تعلّم بمسار واضح', 'دروس قصيرة، اختبارات تُصحَّح على الخادم، وشهادة إتمام يمكن التحقق منها.', '<a href="ai-courses.html" class="btn btn-outline">أنشئ دورة بالذكاء الاصطناعي</a>'), [COURSES_BODY], ('config.js', 'db.js', 'courses.js'))
build('course.html', 'دورة | Nexora', 'تعلّم الدرس واختبر نفسك واحصل على شهادة إتمام.',
      page_hero('دورة', 'ابدأ التعلّم', 'أكمل الدروس واجتز الاختبارات بنسبة 70% أو أكثر.'), ['<section id="learn"><div class="container"><div id="lrn"><p class="legal">جارٍ التحميل...</p></div></div></section>'], ('config.js', 'db.js', 'courses.js'))
build('ai-courses.html', 'مصنع الدورات بالذكاء الاصطناعي | Nexora', 'ولّد مخطط دورة ودروسها واختباراتها بالذكاء الاصطناعي، راجعها، ثم انشرها بموافقة مدير.',
      page_hero('للمشرفين', 'مصنع الدورات بالذكاء الاصطناعي', 'الذكاء الاصطناعي يكتب المسودة، وأنت تراجع، ومدير الجهة يعتمد النشر.'), ['<section id="aistudio"><div class="container"><div id="aiStudio"><p class="legal">جارٍ التحميل...</p></div></div></section>'], ('config.js', 'db.js', 'courses.js'))
build('certificate.html', 'شهادة إتمام | Nexora', 'شهادة إتمام من Nexora Academy قابلة للتحقق.',
      page_hero('Nexora Academy', 'شهادة إتمام', 'يمكن لأي شخص التحقق من صحتها برمزها.'), ['<section id="certsec"><div class="container"><div id="certView"><p class="legal">جارٍ التحميل...</p></div></div></section>'], ('config.js', 'db.js', 'courses.js'))
TRANS = '<section id="transparency"><div class="container">' + head_sec('لوحة <span class="grad-text">الشفافية</span>', 'مجاميع عامة تنشرها الجهة طوعًا', 'شفافية') + '<div id="trOut"><p class="legal">جارٍ التحميل...</p></div></div></section>'
build('transparency.html', 'لوحة الشفافية | Nexora', 'مجاميع عامة عن التبرعات والمصروفات والمستفيدين تنشرها الجهة الخيرية.',
      page_hero('لوحة الشفافية', 'أين تذهب التبرعات؟', 'أرقام مجمّعة فقط، تنشرها الجهة بإرادتها.'), [TRANS], ('config.js', 'db.js', 'transparency.js'))
contact_secs = [S['faq'], S['contact']]
build('contact.html', 'تواصل معنا | Nexora', 'تواصل مع فريق نيكسورا: استفسارات، شراكات، تسجيل.',
      page_hero('تواصل معنا', 'يسعدنا سماعك', 'أخبرنا عن نشاطك أو جهتك وسنرد عليك.'),
      contact_secs, (), (FAQ_LD,))

# contact topic options
for i, (f, v) in enumerate(PAGES.items()): pass
for f, (title, desc, hero, secs, scripts, ld, ids) in PAGES.items():
    secs2 = alt_cycle(secs) if f not in ('index.html',) else secs
    body = hero + '\n<main id="main">\n' + '\n\n'.join(secs2) + '\n</main>'
    if f == 'index.html':
        body = body.replace('<main id="main">', '<main id="main">', 1)
    all_ids = ids | {'hero', 'main'}
    html = doc(f, title, desc, link_fix(body, all_ids), scripts, ld)
    if f == 'contact.html' or True:
        html = html.replace('<option>الدعم الفني</option>', '<option>الدعم الفني</option><option value="business">رجال أعمال / شركات</option><option value="charity">جهة خيرية / مستشفى</option><option value="sponsor">رعاية رقمنة جهة خيرية</option>')
    html = link_fix(html, all_ids)
    open(os.path.join(ROOT, f), 'w', encoding='utf8').write(html)
    print('wrote', f, len(html))
