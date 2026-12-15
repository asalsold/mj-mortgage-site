/* Load the tag only after opt-in. Preview keeps an in-memory event queue
   for local interaction tests and never loads a remote script. */
(function () {
  'use strict';
  var settings = document.querySelector('meta[name="mj-measurement"]');
  var notice = document.getElementById('ck');
  if (!settings || !notice) return;
  var live = location.protocol === 'https:' &&
    ['mjmortgage.ca', 'www.mjmortgage.ca'].includes(location.hostname);
  var canonical = document.querySelector('link[rel=canonical]');
  var choice, active = false;
  try { choice = localStorage.getItem('mj_consent'); } catch (e) {}
  var queue = window.dataLayer = window.dataLayer || [];
  function enqueue() { queue.push(arguments); }
  window.gtag = function () {
    if (active || !live) enqueue.apply(null, arguments);
  };
  enqueue('consent', 'default', {
    analytics_storage: 'denied', ad_storage: 'denied',
    ad_user_data: 'denied', ad_personalization: 'denied'
  });
  function enable() {
    // Error paths can contain arbitrary text. Only measure known pages.
    if (active || !canonical) return;
    active = true;
    enqueue('consent', 'update', { analytics_storage: 'granted' });
    enqueue('js', new Date());
    enqueue('set', {
      language: document.documentElement.lang, page_type: settings.dataset.page,
      page_location: canonical.href, page_referrer: ''
    });
    enqueue('config', settings.content, {
      allow_google_signals: false, allow_ad_personalization_signals: false,
      page_location: canonical.href, page_referrer: ''
    });
    if (live) {
      var tag = document.createElement('script');
      tag.async = true;
      tag.referrerPolicy = 'no-referrer';
      tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + settings.content;
      document.head.appendChild(tag);
      document.dispatchEvent(new Event('mj-analytics-ready'));
    }
  }
  function choose(grant) {
    try { localStorage.setItem('mj_consent', grant ? 'granted' : 'denied'); } catch (e) {}
    notice.hidden = true;
    if (grant) enable();
  }
  if (choice === 'granted') enable();
  else if (choice !== 'denied') {
    notice.hidden = false;
    document.getElementById('ck-ok').addEventListener('click', function () { choose(true); });
    document.getElementById('ck-no').addEventListener('click', function () { choose(false); });
  }
})();
