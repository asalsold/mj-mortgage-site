/* MJ Mortgage — site behaviour */
(function () {
  'use strict';

  var FA = document.documentElement.getAttribute('lang') === 'fa';

  // Native disclosure works without script. Restore focus on Escape.
  var menu = document.querySelector('.directory');
  if (menu) {
    document.addEventListener('click', function (event) {
      if (!menu.contains(event.target)) menu.open = false;
    });
    menu.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && menu.open) {
        menu.open = false;
        menu.querySelector('summary').focus();
      }
    });
    document.addEventListener('focusin', function (event) {
      if (!menu.contains(event.target)) menu.open = false;
    });
  }

  // Retain direct access to every link while keeping phone footers short.
  var compact = window.matchMedia('(max-width: 760px)');
  function footerGroups() {
    document.querySelectorAll('.foot-group').forEach(function (group) {
      group.open = !compact.matches;
    });
  }
  footerGroups();
  if (compact.addEventListener) compact.addEventListener('change', footerGroups);

  var picks = document.querySelectorAll('[data-pick]');
  var interest = document.getElementById('f-int');
  var manual = false;
  if (interest) interest.addEventListener('change', function () { manual = true; });
  picks.forEach(function (pick) {
    pick.addEventListener('click', function () {
      var key = pick.dataset.pick;
      document.getElementById('main').dataset.choice = key;
      picks.forEach(function (button) {
        button.setAttribute('aria-pressed', String(button === pick));
      });
      document.querySelectorAll('[data-pane]').forEach(function (pane) {
        pane.hidden = pane.dataset.pane !== key;
      });
      if (interest && !manual) interest.selectedIndex = 1 + Number(pick.dataset.interest);
    });
  });

  /* Consent to marketing is independent of the requested reply.
     Retain the existing email fallback only for server failures. Never
     route a rejected or indeterminate submission around the CRM. */
  /* Marjan's MJ Mortgage CRM (Supabase edge function website-lead). It answers
     {"ok": true} once the enquiry is stored as a lead. */
  var CRM_ENDPOINT = 'https://gjssfehoposvrkmdnsjo.supabase.co/functions/v1/website-lead';

  function utmFields() {
    var q = new URLSearchParams(window.location.search);
    var a = {};
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid'].forEach(function (k) {
      var v = q.get(k);
      if (v && /^[a-z0-9_-]{1,100}$/i.test(v)) a[k] = v;
    });
    try {
      var ref = new URL(document.referrer);
      if (ref.origin !== location.origin && /^https?:$/.test(ref.protocol)) a.referrer = ref.origin;
    } catch (e) { /* No external source. */ }
    return a;
  }

  function crmPayload(form, data) {
    function f(k) { return (data.get(k) || '').toString().trim(); }
    var body = {
      name: [f('First Name'), f('Last Name')].filter(Boolean).join(' '),
      email: f('Email'),
      phone: f('Phone'),
      // Permission for future marketing only.
      consent: data.get('Consent') === 'yes',
      source: 'website',
      funnel: form.getAttribute('data-funnel') || 'mj-website',
      landing_page: new URL(document.querySelector('link[rel=canonical]').href).pathname,
      language: FA ? 'fa' : 'en',
      enquiry: f('Interested In'),
      message: f('Message'),
      attribution: utmFields()
    };
    /* These three use the exact names lib/mortgage/renewal.ts reads. A month
       input submits YYYY-MM, which is what it parses. */
    if (f('Renewal Month')) body.mortgage_renewal_date = f('Renewal Month');
    if (f('Rate Type')) body.mortgage_rate_type = f('Rate Type');
    if (f('Lender')) body.mortgage_lender = f('Lender');
    /* The words next to a ticked box, so the CRM records what was agreed to. */
    var box = form.querySelector('input[name="Consent"]');
    var label = box && box.closest('label');
    if (body.consent && label) body.consent_label = label.textContent.replace(/\s+/g, ' ').trim().slice(0, 400);
    /* AI voice calls: a separate, optional box. Sent only when ticked, with its words. */
    var aiBox = form.querySelector('input[name="AI Call Consent"]');
    var aiLabel = aiBox && aiBox.closest('label');
    if (aiBox && aiBox.checked && aiLabel) {
      body.ai_call_consent = true;
      body.ai_call_consent_label = aiLabel.textContent.replace(/\s+/g, ' ').trim().slice(0, 600);
    }
    return body;
  }

  async function requestReceipt(url, options, crm) {
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, 15000);
    try {
      var response = await fetch(url, Object.assign({
        method: 'POST', redirect: 'error', credentials: 'omit', signal: controller.signal
      }, options));
      if (crm && response.status >= 500 && response.status < 600) return false;
      if (!response.ok) throw new Error('Request declined');
      var result = await response.json();
      var accepted = function (value) { return value === true || value === 'true'; };
      if (!result || result.error ||
          (result.ok !== undefined && !accepted(result.ok)) ||
          (result.success !== undefined && !accepted(result.success)) ||
          !(accepted(result.ok) || accepted(result.success))) {
        throw new Error('Missing receipt');
      }
      /* The CRM's one receipt is {"ok": true}; nothing else counts as stored. */
      if (crm && result.ok !== true) throw new Error('Missing receipt');
      return true;
    } finally {
      clearTimeout(timer);
    }
  }

  async function deliver(body, data) {
    if (await requestReceipt(CRM_ENDPOINT, {
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    }, true)) return 'crm';
    // Use the submitted snapshot, never edits made while awaiting a response.
    data.append('_subject', 'New website lead — MJ Mortgage');
    data.append('_template', 'table');
    data.append('Page', document.querySelector('link[rel=canonical]').href);
    data.append('Language', FA ? 'Farsi' : 'English');
    if (body.ai_call_consent) {
      data.append('AI Call Consent Wording', body.ai_call_consent_label);
      data.append('AI Call Consent Time', new Date().toISOString());
    }
    await requestReceipt('https://formsubmit.co/ajax/info@mjmortgage.ca', {
      headers: { Accept: 'application/json' }, body: data
    }, false);
    return 'email';
  }

  document.querySelectorAll('form[data-lead]').forEach(function (form) {
    var button = form.querySelector('button[type=submit]');
    function clearError(field) {
      field.removeAttribute('aria-invalid');
      var hint = field.dataset.originalHint;
      if (hint) field.setAttribute('aria-describedby', hint);
      else field.removeAttribute('aria-describedby');
    }
    form.addEventListener('input', function (event) {
      if (event.target.hasAttribute('aria-invalid')) clearError(event.target);
    });
    /* Engagement, not submission: how many people begin a form tells you
       whether the form is the obstacle or the offer is. Fires once. */
    var begun = false;
    form.addEventListener('focusin', function () {
      if (begun) return;
      begun = true;
      if (window.mjTrack) {
        mjTrack('lead_form_started', { form_location: form.getAttribute('data-funnel') || 'mj-website' });
      }
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var msg = form.querySelector('.form-msg');
      var btn = form.querySelector('button[type=submit]');
      if (btn.disabled) return;
      /* honeypot */
      var hp = form.querySelector('input[name="_gotcha"]');
      var hp2 = form.querySelector('input[name="company_website"]');
      if ((hp && hp.value) || (hp2 && hp2.value)) return;

      var data = new FormData(form);
      var body = crmPayload(form, data);

      form.querySelectorAll('[aria-invalid]').forEach(clearError);
      var first = form.elements.namedItem('First Name');
      var email = form.elements.namedItem('Email');
      var phone = form.elements.namedItem('Phone');
      function invalid(field, text) {
        msg.className = 'form-msg err';
        msg.textContent = text;
        field.dataset.originalHint = field.getAttribute('aria-describedby') || '';
        field.setAttribute('aria-invalid', 'true');
        field.setAttribute('aria-describedby', msg.id);
        field.focus();
      }
      if (!first.value.trim() || (!body.email && !body.phone)) {
        return invalid(!first.value.trim() ? first : email, FA
          ? 'لطفاً نام و ایمیل یا تلفن‌تان را وارد کنید.'
          : 'Please add your first name and either an email or a phone number.');
      }
      if (body.email && !email.validity.valid) {
        return invalid(email, FA ? 'نشانی ایمیل را بررسی کنید.' : 'Check your email address.');
      }
      if (body.phone && body.phone.replace(/[^0-9۰-۹٠-٩]/g, '').length < 7) {
        return invalid(phone, FA ? 'شماره تلفن را بررسی کنید.' : 'Check your phone number.');
      }
      var funnel = body.funnel;
      btn.disabled = true;
      var oldTxt = btn.textContent;
      btn.textContent = FA ? 'در حال ارسال…' : 'Sending…';
      msg.className = 'form-msg';
      msg.textContent = btn.textContent;
      var edited = false;
      function markEdit() { edited = true; }
      form.addEventListener('input', markEdit);
      deliver(body, data).then(function (delivery) {
        msg.className = 'form-msg ok';
        msg.innerHTML = (FA
          ? 'پیام شما ارسال شد. مرجان به‌زودی با شما تماس می‌گیرد. برای پاسخ فوری: <a href="tel:+14168571466"><strong>416-857-1466</strong></a>'
          : 'Message sent. Marjan will be in touch soon. To talk now, call <a href="tel:+14168571466"><strong>416-857-1466</strong></a>.');
        if (!edited) {
          form.reset();
          if (interest) {
            manual = false;
            var current = document.querySelector('[data-pick][aria-pressed=true]');
            if (current) interest.selectedIndex = 1 + Number(current.dataset.interest);
          }
        }
        if (window.mjTrack) mjTrack('lead_form_submitted', { form_location: funnel, delivery: delivery });
        if (window.mjTrack) mjTrack('generate_lead', {
          method: funnel.indexOf('renewal') !== -1 ? 'renewal_form' : 'contact_form'
        });
      }).catch(function () {
        msg.className = 'form-msg err';
        msg.innerHTML = FA
          ? 'ارسال انجام نشد. لطفاً مستقیم تماس بگیرید: <a href="tel:+14168571466"><strong>416-857-1466</strong></a> یا ایمیل بزنید به <a href="mailto:info@mjmortgage.ca">info@mjmortgage.ca</a>'
          : 'Something went wrong. Please call <a href="tel:+14168571466"><strong>416-857-1466</strong></a> or email <a href="mailto:info@mjmortgage.ca">info@mjmortgage.ca</a> directly.';
      }).finally(function () {
        form.removeEventListener('input', markEdit);
        btn.disabled = false;
        btn.textContent = oldTxt;
      });
    });
    button.disabled = false;
  });

  // Contact intent is distinct from a form receipt or a completed booking.
  function trackClicks(selector, event) {
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest(selector);
      if (a && window.mjTrack) {
        mjTrack(event, { placement: window.mjPlacement ? mjPlacement(a) : 'other' });
      }
    });
  }
  trackClicks('a[href^="tel:"]', 'phone_click');
  trackClicks('a[href^="https://wa.me/"]', 'whatsapp_click');
  trackClicks('a[href^="mailto:"]', 'email_click');
  trackClicks('a[href^="sms:"]', 'text_click');
  trackClicks('a[data-ev="book_click"]:not(.book)', 'book_click');
  trackClicks('a[href^="https://app.asalsold.com/mortgage/renewal-planner"]', 'planner_click');

  /* calculator tabs */
  var tabs = document.querySelectorAll('.calc-tab');
  if (tabs.length) {
    tabs.forEach(function (tab, index) {
      tab.addEventListener('keydown', function (event) {
        var direction = FA ? -1 : 1;
        var next = { ArrowLeft: index-direction, ArrowRight: index+direction, Home: 0, End: tabs.length-1 }[event.key];
        if (typeof next !== 'number') return;
        event.preventDefault();
        var target = tabs[(next+tabs.length)%tabs.length];
        target.focus();
        target.click();
      });
      tab.addEventListener('click', function () {
        tabs.forEach(function (t) { t.tabIndex = -1; t.classList.remove('on'); t.setAttribute('aria-selected', 'false'); });
        document.querySelectorAll('.calc-panel').forEach(function (p) { p.classList.remove('on'); });
        tab.tabIndex = 0;
        tab.classList.add('on');
        tab.setAttribute('aria-selected', 'true');
        var panel = document.getElementById(tab.getAttribute('data-panel'));
        if (panel) panel.classList.add('on');
      });
    });
    /* deep-link: #affordability / #landtransfer */
    function selectHash() {
      var id = 'panel-' + window.location.hash.slice(1);
      tabs.forEach(function (tab) { if (tab.dataset.panel === id) tab.click(); });
    }
    selectHash();
    window.addEventListener('hashchange', selectHash);
  }
})();
