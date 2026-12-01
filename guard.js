
/* Nexora Guard: checks run in the browser. The advisor can use /api/chat (Gemini) and falls back to local rules. */
(function(){
  var $=function(id){return document.getElementById(id)};
  if(!$('guard'))return;
  document.querySelectorAll('.g-tab').forEach(function(t){t.addEventListener('click',function(){
    document.querySelectorAll('.g-tab').forEach(function(x){x.classList.remove('active')});
    document.querySelectorAll('.g-panel').forEach(function(x){x.classList.remove('active')});
    t.classList.add('active');$(t.dataset.tab).classList.add('active');});});
  function esc(s){var d=document.createElement('div');d.textContent=s;return d.innerHTML}
  // URL check
  function checkUrl(raw){
    var f=[],s=0,u;raw=raw.trim();
    if(!raw)return null;
    try{u=new URL(/^[a-z]+:\/\//i.test(raw)?raw:'http://'+raw)}catch(e){return {s:3,f:['الرابط غير صالح الشكل.']}}
    var h=u.hostname.toLowerCase();
    if(u.protocol!=='https:'){s++;f.push('لا يستخدم HTTPS.')}
    if(/^\d{1,3}(\.\d{1,3}){3}$/.test(h)){s+=2;f.push('يستخدم عنوان IP بدل اسم موقع.')}
    if(h.indexOf('xn--')>-1){s+=2;f.push('اسم نطاق مشفّر (قد يحتوي حروفًا مموّهة).')}
    if(raw.indexOf('@')>-1){s+=2;f.push('يحتوي @ وقد يخفي الوجهة الحقيقية.')}
    if(h.split('.').length>4){s++;f.push('نطاقات فرعية كثيرة.')}
    if((h.match(/-/g)||[]).length>=3){s++;f.push('شرطات كثيرة في اسم النطاق.')}
    if(/\.(zip|top|xyz|click|work|country|gq|tk|ml|cf)$/.test(h)){s++;f.push('امتداد نطاق يكثر استخدامه في الاحتيال.')}
    if(/(login|verify|secure|update|account|bank|wallet|password|confirm)/.test(h)){s++;f.push('كلمات حساسة داخل اسم النطاق (مثل login أو verify).')}
    if(/^(bit\.ly|tinyurl\.com|t\.co|goo\.gl|cutt\.ly|is\.gd)$/.test(h)){s++;f.push('رابط مختصر يخفي الوجهة.')}
    if(raw.length>120){s++;f.push('رابط طويل جدًا.')}
    if(!f.length)f.push('لم تظهر علامات شكلية مريبة، لكن هذا لا يثبت أن الرابط آمن.');
    return {s:s,f:f};
  }
  $('gUrlBtn').addEventListener('click',function(){
    var r=checkUrl($('gUrl').value);if(!r){$('gUrlOut').textContent='الصق رابطًا أولًا.';return}
    var c=r.s>=3?['bad','خطورة عالية']:r.s>=1?['warn','يستحق الحذر']:['ok','لا علامات واضحة'];
    $('gUrlOut').innerHTML='<div class="'+c[0]+'">'+c[1]+'</div><ul>'+r.f.map(function(x){return '<li>'+esc(x)+'</li>'}).join('')+'</ul>';
  });
  // password
  $('gPass').addEventListener('input',function(){
    var p=this.value,sc=0,tips=[];
    if(!p){$('gBar').style.width='0';$('gPassOut').textContent='ابدأ الكتابة لرؤية التقدير.';return}
    if(p.length>=12)sc+=2;else if(p.length>=8)sc+=1;else tips.push('استخدم 12 حرفًا على الأقل.');
    if(/[a-z]/.test(p)&&/[A-Z]/.test(p))sc++;else tips.push('اخلط حروفًا كبيرة وصغيرة.');
    if(/\d/.test(p))sc++;else tips.push('أضف أرقامًا.');
    if(/[^A-Za-z0-9]/.test(p))sc++;else tips.push('أضف رموزًا.');
    if(/(password|123456|qwerty|admin|iloveyou|مصر|\b(\w)\2{3,})/i.test(p)){sc=Math.max(0,sc-3);tips.push('تجنب الكلمات الشائعة والتكرار.')}
    var pct=Math.min(100,sc*20),col=sc>=5?'#0a8a5a':sc>=3?'#e08a00':'#c62828',lbl=sc>=5?'قوية':sc>=3?'متوسطة':'ضعيفة';
    $('gBar').style.width=pct+'%';$('gBar').style.background=col;
    $('gPassOut').innerHTML='<b style="color:'+col+'">'+lbl+'</b>'+(tips.length?'<ul>'+tips.map(function(x){return '<li>'+x+'</li>'}).join('')+'</ul>':'<div>نمط جيد. الأفضل عبارة طويلة فريدة لكل حساب مع مدير كلمات مرور.</div>');
  });
  // quiz
  var Q=[
   {m:'من: دعم البنك\nحسابك سيُجمّد خلال ساعتين. ادخل على bank-secure-verify.top وأدخل بياناتك وكود الـOTP الآن.',a:true,e:'تهديد بالتجميد، ضغط بالوقت، رابط غريب، وطلب كود OTP. البنوك لا تطلب الكود.'},
   {m:'من: شركة الشحن\nطردك وصل المخزن. تابع الشحنة من التطبيق الرسمي الذي ثبّته من المتجر.',a:false,e:'لا رابط ولا طلب بيانات، وتوجّهك للتطبيق الرسمي. الأفضل التحقق من داخل التطبيق.'},
   {m:'من: HR\nمرفق ملف رواتب جديد. افتح الملف المرفق (salary.xlsm) وفعّل وحدات الماكرو لعرضه.',a:true,e:'تفعيل الماكرو في ملف مفاجئ أسلوب شائع لنشر البرمجيات الخبيثة.'},
   {m:'تنبيه دخول من جهاز جديد على حسابك. إن لم تكن أنت، غيّر كلمة المرور من إعدادات الموقع الرسمي مباشرة (دون الضغط على رابط هنا).',a:false,e:'يوجّهك لفتح الموقع الرسمي بنفسك دون رابط ولا يطلب بيانات.'},
   {m:'مبروك! ربحت جائزة 50,000 جنيه. أرسل بيانات بطاقتك لاستلامها اليوم فقط.',a:true,e:'جائزة لم تشارك فيها وطلب بيانات بطاقة وضغط بالوقت.'}
  ],qi=0,qs=0;
  function showQ(){
    var el=$('gQuiz');
    if(qi>=Q.length){el.innerHTML='<div class="g-result"><b>النتيجة: '+qs+' من '+Q.length+'</b></div><button class="btn btn-primary" id="gRe">أعد التدريب</button>';$('gRe').onclick=function(){qi=0;qs=0;showQ()};return}
    var q=Q[qi];el.innerHTML='<div>رسالة '+(qi+1)+' من '+Q.length+'</div><div class="g-msg">'+esc(q.m)+'</div><div class="g-opts"><button data-a="1">🚩 احتيال</button><button data-a="0">✅ سليمة</button></div><div class="g-result" id="gQr"></div>';
    el.querySelectorAll('.g-opts button').forEach(function(b){b.onclick=function(){
      var ok=(b.dataset.a==='1')===q.a;if(ok)qs++;
      $('gQr').innerHTML='<div class="'+(ok?'ok':'bad')+'">'+(ok?'إجابة صحيحة':'إجابة خاطئة')+'</div><div>'+esc(q.e)+'</div><button class="btn btn-outline" id="gNx">التالي</button>';
      el.querySelectorAll('.g-opts button').forEach(function(x){x.disabled=true});
      $('gNx').onclick=function(){qi++;showQ()};};});
  }
  showQ();
  // lessons
  var L=[
   ['كيف تكتشف رسائل التصيد؟','تحقق من المرسل الحقيقي، وانتبه للاستعجال والتهديد، ولا تضغط روابط غير متوقعة. افتح الموقع بنفسك من المتصفح. لا تشارك أكواد التحقق أبدًا.'],
   ['كلمات مرور وحسابات','استخدم كلمة مرور طويلة وفريدة لكل حساب، ومدير كلمات مرور، وفعّل التحقق بخطوتين، ويُفضل تطبيق مصادقة بدل الرسائل القصيرة.'],
   ['أمان الهاتف','حدّث النظام والتطبيقات، ثبّت التطبيقات من المتاجر الرسمية فقط، وراجع صلاحيات التطبيقات، وفعّل قفل الشاشة.'],
   ['شبكات الواي فاي العامة','تجنب الدخول لحسابات حساسة على شبكات عامة، وتأكد من HTTPS، ويمكن استخدام بيانات الهاتف بدلًا منها.'],
   ['ماذا تفعل بعد اختراق حسابك؟','غيّر كلمة المرور من جهاز موثوق، أنهِ الجلسات الأخرى، فعّل التحقق بخطوتين، راجع نشاط الحساب، وأبلغ جهات الدعم أو البنك إن كان الأمر ماليًا.'],
   ['أمان الشركات الصغيرة','نسخ احتياطي دوري، حسابات منفصلة لكل موظف، تحديثات منتظمة، وتدريب الفريق على التصيد.']
  ];
  $('gLearn').innerHTML=L.map(function(l){return '<details class="g-lesson"><summary>'+l[0]+'</summary><div>'+l[1]+'</div></details>'}).join('');
  // advisor
  var K=[
   [/تصيد|phish|رسالة مشبوهة|رابط/,'لا تضغط الرابط. افتح الموقع الرسمي بنفسك، وتحقق من المرسل، ولا ترسل أي أكواد. جرّب تبويب "فحص الرابط" و"تدريب التصيد".'],
   [/كلمة|باسورد|password|سر/,'استخدم كلمة طويلة وفريدة لكل حساب مع مدير كلمات مرور، وفعّل التحقق بخطوتين.'],
   [/اخترق|هاك|hack|سرق/,'غيّر كلمة المرور من جهاز موثوق، أنهِ الجلسات الأخرى، فعّل التحقق بخطوتين، وأبلغ الدعم أو البنك عند وجود أثر مالي.'],
   [/حماية|احمي|حساب/,'فعّل التحقق بخطوتين، حدّث أجهزتك، استخدم كلمات مرور فريدة، وراجع الأجهزة المتصلة بحسابك.'],
   [/واي فاي|wifi|شبكة/,'تجنب الحسابات الحساسة على الشبكات العامة، وفضّل بيانات الهاتف أو شبكة موثوقة.'],
   [/فيروس|برنامج|تطبيق|هاتف|موبايل/,'ثبّت التطبيقات من المتاجر الرسمية فقط، وحدّث النظام، وراجع الصلاحيات، واحذف ما لا تستخدمه.'],
   [/شرك|موظف|عمل/,'نسخ احتياطي منتظم، حسابات منفصلة لكل موظف، وتدريب الفريق على التصيد.']
  ];
  var chips=['كيف أحمي حسابي؟','وصلتني رسالة مشبوهة','تم اختراق حسابي'];
  $('gChips').innerHTML=chips.map(function(c){return '<button>'+c+'</button>'}).join('');
  function add(c,t){var d=document.createElement('div');d.className='g-b '+c;d.textContent=t;$('gChat').appendChild(d);$('gChat').scrollTop=1e6}
  var ai=false,hist=[],busy=false;
  fetch('/api/chat',{cache:'no-store'}).then(function(r){return r.ok?r.json():null}).then(function(j){
    if(j&&j.ai){ai=true;$('gAskNote').textContent='مرشد ذكي مدعوم بالذكاء الاصطناعي (Gemini). سؤالك يُرسل إلى الخادم ثم إلى Google لتوليد الرد، فلا تكتب كلمات مرور أو أكواد أو بيانات بطاقات. الإجابات إرشادات عامة وقد تحتمل الخطأ.'}
  }).catch(function(){});
  function local(q){var r='لا أملك إجابة جاهزة لهذا السؤال. جرّب أسئلة عن كلمات المرور أو التصيد أو الاختراق أو الواي فاي أو أمان الهاتف.';
    for(var i=0;i<K.length;i++){if(K[i][0].test(q)){r=K[i][1];break}}return r}
  function ask(q){q=q.trim();if(!q||busy)return;add('u',q);
    if(!ai){add('a',local(q));return}
    busy=true;hist.push({role:'user',text:q});var w=document.createElement('div');w.className='g-b a';w.textContent='...';$('gChat').appendChild(w);
    fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({messages:hist.slice(-6)})})
      .then(function(r){return r.json()}).then(function(j){
        if(j&&j.ok&&j.reply){w.textContent=j.reply;hist.push({role:'model',text:j.reply})}
        else{hist.pop();w.textContent=local(q)+' (تعذّر الوصول للمرشد الذكي الآن، هذه إجابة جاهزة.)'}
      }).catch(function(){hist.pop();w.textContent=local(q)+' (تعذّر الوصول للمرشد الذكي الآن، هذه إجابة جاهزة.)'})
      .then(function(){busy=false;$('gChat').scrollTop=1e6});}
  $('gChips').querySelectorAll('button').forEach(function(b){b.onclick=function(){ask(b.textContent)}});
  $('gQBtn').onclick=function(){ask($('gQ').value);$('gQ').value=''};
  $('gQ').addEventListener('keydown',function(e){if(e.key==='Enter'){ask(this.value);this.value=''}});
})();
