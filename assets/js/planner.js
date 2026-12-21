'use strict';

(function () {
  const day = 86400000;
  // Use calendar dates, so a daylight-saving change never adds or removes a day.
  function timeline(iso, today = new Date()) {
    if (!/^\d{4}-\d\d-\d\d$/.test(iso)) return null;
    const date = new Date(iso+'T00:00:00Z');
    if (!Number.isFinite(+date) || date.toISOString().slice(0,10)!==iso) return null;
    const days = (date-Date.UTC(today.getFullYear(),today.getMonth(),today.getDate()))/day;
    return {days, date, opens:new Date(+date-120*day),
      stage: days<0 ? 0 : days<=30 ? 1 : days<=120 ? 2 : days<=365 ? 3 : 4};
  }

  function termEnd(date, years) {
    const y=date.getUTCFullYear()+years, m=date.getUTCMonth();
    const last=new Date(Date.UTC(y,m+1,0)).getUTCDate();
    return new Date(Date.UTC(y,m,Math.min(date.getUTCDate(),last)));
  }

  function payment(balance,rate,years,frequency) {
    if (!(balance>0 && years>0 && rate!=null && rate>=0)) return null;
    if (frequency==='fastBi' || frequency==='fastWeek') {
      return Math.round(payment(balance,rate,years,'monthly')/(frequency==='fastBi'?2:4));
    }
    const count={monthly:12,semi:24,biweekly:26,weekly:52}[frequency];
    if (!count) return null;
    const logRate=Math.log1p(rate/200)*2/count;
    return Math.round(logRate ? balance*Math.expm1(logRate)/-Math.expm1(-years*count*logRate) : balance/(years*count));
  }

  if (typeof module!=='undefined') {
    module.exports={timeline,termEnd,payment};
    return;
  }
  const root=document.getElementById('renewal');
  const el=key=>document.getElementById('rp-'+key);
  const fa=document.documentElement.lang==='fa';
  const t=(en,faText)=>fa?faText:en;
  const locale=t('en-CA','fa-IR-u-ca-gregory');
  const dateLabel=d=>d.toLocaleDateString(locale,{dateStyle:'long',timeZone:'UTC'});
  const money=n=>n==null?t('Unknown','نامشخص'):n.toLocaleString(locale,{style:'currency',currency:'CAD',maximumFractionDigits:0});
  const value=key=>el(key).value.trim();
  const number=key=>value(key)===''?null:el(key).valueAsNumber;
  const label=key=>el(key).labels[0].textContent;
  const status=el('status'), prompt=status.textContent;
  function add(parent,tag,text) {
    const node=document.createElement(tag);
    node.textContent=text;
    parent.append(node);
    return node;
  }
  function render() {
    const info=timeline(value('maturity'));
    const invalid=[...root.querySelectorAll('input')].find(input=>!input.validity.valid);
    el('output').hidden=!info || !!invalid;
    if (!info || invalid) {
      status.textContent=!info ? prompt : t('Check this field — ','این مورد را بررسی کنید — ')+invalid.labels[0].textContent;
      return;
    }
    const {days,stage,date,opens}=info;
    const n=Math.abs(days).toLocaleString(locale);
    status.textContent=days===0?t('Your mortgage matures today.','سررسید وام امروز است.') :
      days<0?t(n+(days===-1?' day':' days')+' past maturity',n+' روز از سررسید گذشته است') :
      t(n+(days===1?' day':' days')+' until maturity',n+' روز تا سررسید');
    el('timing').textContent=[
      t('Ask your lender which terms now apply and when the next payment is due.','از وام‌دهنده درباره شرایط فعلی و زمان قسط بعدی بپرسید.'),
      t('Check the response deadline today and ask which options are still available.','امروز مهلت پاسخ را بررسی کنید و درباره گزینه‌های موجود بپرسید.'),
      t('Gather your documents and ask how much time a switch would take.','مدارک را آماده کنید و زمان لازم برای تغییر وام‌دهنده را بپرسید.'),
      t('Set a reminder for the preparation date and locate your latest statement.','برای تاریخ آماده‌سازی یادآور بگذارید و آخرین صورت‌حساب را پیدا کنید.'),
      t('You have more than a year. Save the date and revisit your plan closer to renewal.','بیش از یک سال فرصت دارید. تاریخ را یادداشت کنید و نزدیک تمدید برنامه را دوباره ببینید.')
    ][stage];
    el('opening').textContent=t('Preparation date (120 days before maturity) · ','شروع آماده‌سازی (۱۲۰ روز پیش از سررسید) · ')+dateLabel(opens)
      +(days>=0&&days<120?t(' (already passed, so start now)',' (گذشته است؛ همین حالا شروع کنید)'):'');

    const figures=el('figures'), lists=el('lists');
    figures.replaceChildren();
    lists.replaceChildren();
    const balance=number('balance'), rate=number('rate'), years=number('years'), freq=value('frequency');
    const current=number('payment')??payment(balance,rate,years,freq);
    const proposed=payment(balance,number('offer'),years,freq);
    const delta=current!=null && proposed!=null ? proposed-current : null;
    if (value('offer') || current!=null || value('term')) {
      add(figures,'h3',t('Payment comparison','مقایسه اقساط')+' · '+el('frequency').selectedOptions[0].textContent);
      add(figures,'p',t('Current · ','فعلی · ')+money(current)+t(' / Offered · ',' / پیشنهادی · ')+money(proposed));
      add(figures,'p',t('Change · ','تغییر · ')+(delta>0?'+':'')+money(delta));
      add(figures,'p',t('Both estimates use the same balance, remaining years and frequency. A current payment you enter takes priority.',
        'هر دو برآورد با مانده، مدت بازپرداخت و فاصله اقساط یکسان محاسبه می‌شوند. مبلغ قسط فعلی واردشده اولویت دارد.'));
    }
    if (value('term')) add(figures,'p',t('Estimated term end · ','پایان تقریبی دوره · ')+dateLabel(termEnd(date,number('term'))));

    // Ranges are illustrative only. Never use them to fill gaps in the offer.
    const principal={low:150000,band1:300000,band2:500000,band3:700000,band4:900000}[value('balances')];
    const exampleRate=rate??{low:2.5,band1:3.5,band2:4.5,band3:5.5}[value('rates')];
    if (principal && exampleRate!=null) {
      add(figures,'h3',t('Monthly examples','نمونه اقساط ماهانه'));
      add(figures,'p',t('Illustrative balance and rate · ','مانده و نرخ نمونه · ')+money(principal)+' · '+exampleRate.toLocaleString(locale,{maximumSignificantDigits:12})+'%');
      add(figures,'p',t('Uses a sample balance from the range and your current rate or a sample from its range. Without remaining years, the first example assumes 25 years.',
        'مانده نمونه از بازه انتخابی است. نرخ فعلی شما یا نمونه‌ای از بازه نرخ به کار می‌رود. اگر مدت باقی‌مانده مشخص نباشد، مثال اول ۲۵ ساله است.'));
      for (const y of new Set([years??25,20,15])) add(figures,'p',y.toLocaleString(locale)+t(' years · ',' سال · ')+money(payment(principal,exampleRate,y,'monthly')));
    }

    function group(title,items) {
      const visible=items.filter(Boolean);
      if (!visible.length) return;
      add(lists,'h3',title);
      const ul=add(lists,'ul','');
      visible.forEach(item=>add(ul,'li',item));
    }
    const concerns=[...root.querySelectorAll(':checked')].filter(e=>e.type==='checkbox').map(e=>e.value);
    const has=key=>concerns.includes(key);
    const goal=value('goal'), plan=value('plan'), type=value('type');
    const move=goal==='move'||plan==='sell'||plan==='move'||has('port');
    const debt=goal==='debt'||goal==='equity'||has('debt');
    group(t('Documents to gather','مدارک لازم'),[
      t('Renewal letter, current mortgage statement and government photo ID','نامه تمدید، صورت‌حساب فعلی وام و کارت شناسایی دولتی عکس‌دار'),
      t('Latest property tax bill, home insurance details and a void cheque or debit authorization','آخرین قبض مالیات ملک، مشخصات بیمه خانه و چک باطل‌شده یا مجوز برداشت'),
      t('Pay stubs, T4 or employment letter and recent CRA notices of assessment','فیش حقوقی، فرم T4 یا نامه اشتغال و برگه‌های اخیر ارزیابی مالیاتی CRA'),
      t('If self-employed, gather two years of T1 returns and financial statements.','اگر خویش‌فرما هستید، اظهارنامه‌های T1 و صورت‌های مالی دو سال را آماده کنید.'),
      t('If relevant, statements for other properties, a condo status certificate if requested, or a separation agreement','در صورت لزوم، صورت‌حساب وام املاک دیگر، گواهی وضعیت کاندو در صورت درخواست یا توافق‌نامه جدایی'),
      debt&&t('Debt statements with balances and rates','صورت‌حساب بدهی‌ها با مانده و نرخ'),
      move&&t('Your expected sale and purchase dates','تاریخ احتمالی فروش و خرید'),
      (plan==='refinance'||has('renovation')||value('funds')==='yes')&&t('An estimate of costs for the planned work or use of funds','برآورد هزینه کار یا مورد مصرف مبلغ اضافی')
    ]);
    group(t('Ask your lender','از وام‌دهنده بپرسید'),[
      t('What balance and amortization will remain at maturity? What happens if I don’t sign?','در سررسید چه مبلغ و مدتی باقی می‌ماند؟ اگر امضا نکنم چه می‌شود؟'),
      t('Can you improve the offered rate? What would it cost to end the term early?','آیا نرخ بهتری دارید؟ هزینه فسخ زودهنگام چقدر است؟'),
      !value('rate')&&t('What are my current rate and term?','نرخ و دوره فعلی من چیست؟'),
      type==='fixed'?t('How do you calculate the interest rate differential on this fixed term?','اختلاف نرخ بهره برای فسخ وام ثابت چگونه محاسبه می‌شود؟'):
        type==='variable'?t('If prime changes, does my payment change or just the interest portion?','با تغییر نرخ پایه، مبلغ قسط تغییر می‌کند یا فقط سهم بهره؟'):t('Is the offered rate fixed or variable?','نرخ پیشنهادی ثابت است یا متغیر؟'),
      move?t('Can I transfer the mortgage when I move? What deadlines and qualification rules apply?','آیا هنگام جابه‌جایی می‌توانم وام را منتقل کنم؟ مهلت و شرایط احراز چیست؟'):t('Is my mortgage portable?','آیا وام قابل انتقال است؟'),
      (has('extra')||debt||goal==='fast')?t('How much extra can I pay, when, and can I carry unused privileges forward?','چه مبلغی را چه زمانی می‌توانم اضافه بپردازم؟ آیا سهم استفاده‌نشده به سال بعد منتقل می‌شود؟'):t('What prepayments are allowed without a charge?','چه پیش‌پرداختی بدون جریمه مجاز است؟'),
      value('changes')==='yes'&&t('How does the new amortization affect total cost?','تغییر مدت بازپرداخت چه اثری بر کل هزینه دارد؟'),
      debt&&t('Would consolidating debt change the rate or qualification requirements?','آیا تجمیع بدهی نرخ یا شرایط دریافت وام را تغییر می‌دهد؟')
    ]);
    group(t('Ask a mortgage broker','از کارگزار وام بپرسید'),[
      t('How does this compare with other offers after appraisal, discharge and legal fees? How long would switching take?','با احتساب هزینه ارزیابی، فک رهن و امور حقوقی، این پیشنهاد با بقیه چه تفاوتی دارد؟ تغییر وام‌دهنده چقدر زمان می‌برد؟'),
      t('Which term fits my plans? What decisions can wait?','کدام دوره با برنامه من سازگار است؟ کدام تصمیم‌ها را می‌توان عقب انداخت؟'),
      (move||number('term')>=5)&&t('If I sell before the term ends, what flexibility would I lose?','اگر پیش از پایان دوره بفروشم، چه گزینه‌هایی را از دست می‌دهم؟'),
      (delta>0||goal==='low'||has('increase'))&&t('How would the rate, frequency or remaining years affect my payment?','نرخ، فاصله اقساط یا مدت باقی‌مانده چه اثری بر مبلغ قسط دارد؟'),
      goal==='fast'&&t('Would changing frequency or shortening amortization help me pay off sooner?','تغییر فاصله اقساط یا کوتاه کردن مدت بازپرداخت چگونه به تسویه سریع‌تر کمک می‌کند؟'),
      goal==='stable'&&t('How can I keep payments predictable?','چطور می‌توانم اقساط قابل پیش‌بینی داشته باشم؟'),
      value('home')==='rent'&&t('Which lenders consider rentals and how is rental income counted?','کدام وام‌دهندگان ملک اجاره‌ای را می‌پذیرند و درآمد اجاره را چگونه حساب می‌کنند؟'),
      (debt||plan==='refinance'||value('funds')==='yes')&&t('If I borrow more, how would I qualify and how would payments change? How does refinancing compare with a secured credit line?','برای مبلغ بیشتر چه شرایطی لازم است و اقساط چگونه تغییر می‌کند؟ تفاوت تأمین مالی مجدد و خط اعتباری با وثیقه چیست؟'),
      !value('funds')&&t('What would it cost to arrange extra funds later versus at renewal?','هزینه دریافت مبلغ بیشتر در آینده در مقایسه با زمان تمدید چقدر است؟')
    ]);
    group(t('Reasons to review the offer','دلایل بررسی پیشنهاد'),[
      delta>0&&t('The estimated payment increases.','قسط برآوردی افزایش می‌یابد.'),
      days>30&&days<=240&&t('Check how much time you have to compare lenders.','فرصت مقایسه وام‌دهندگان را بررسی کنید.'),
      concerns.length>1&&t('Rank your priorities before comparing cost and flexibility.','پیش از مقایسه هزینه و انعطاف‌پذیری، اولویت‌ها را مشخص کنید.'),
      (move||plan==='refinance'||has('penalty'))&&t('Check exit costs against your plans.','هزینه فسخ را با توجه به برنامه‌تان بررسی کنید.'),
      has('switch')&&t('Confirm the transfer timetable with both lenders.','زمان‌بندی انتقال را با هر دو وام‌دهنده بررسی کنید.')
    ]);
    const missing=['balance','rate','payment','frequency','lender','goal','home','funds','offer','years','term'].filter(k=>!value(k));
    group(t('Still unknown','اطلاعات نامشخص'),[missing.map(label).join(t(', ','، '))]);
  }

  const params=new URLSearchParams(location.hash.slice(1));
  for (const key of ['maturity','balance','rate','payment']) {
    const raw=params.get(key);
    if (!raw) continue;
    if (key==='maturity' && timeline(raw)) el(key).value=raw;
    else if (key!=='maturity' && /^[\d,.$\s]+$/.test(raw)) {
      const n=Number(raw.replace(/[, $\s]/g,''));
      if (n>0 && n<=Number(el(key).max)) el(key).value=n;
    }
  }
  root.addEventListener('input',render);
  root.querySelector('a[href="#renewal-result"]').addEventListener('click',event=>{
    const invalid=root.querySelector('input:invalid');
    if (!invalid) return;
    event.preventDefault();
    if (invalid.closest('details')) invalid.closest('details').open=true;
    invalid.reportValidity();
  });
  render();
})();
