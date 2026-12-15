/* MJ Mortgage — digital card (/card) analytics.
   card_view says how the person arrived: ?src=qr (printed or on-screen QR),
   nfc (a tapped tag), sig (email signature); anything else is "other", no
   query is "direct". The value is attached to every later event on the page
   via gtag('set'). Nothing a person types is ever sent. Phone, email and
   WhatsApp clicks are tracked by main.js; text (sms:) too. */
(function () {
  'use strict';
  var src = 'direct';
  try {
    var p = new URLSearchParams(window.location.search).get('src');
    if (p) {
      p = p.toLowerCase();
      if (p === 'email') p = 'sig';
      src = ['qr', 'nfc', 'sig'].indexOf(p) > -1 ? p : 'other';
    }
  } catch (e) { /* old browser: stays "direct" */ }

  function view() {
    if (window.gtag) gtag('set', { card_src: src });
    if (window.mjTrack) mjTrack('card_view', { src: src });
  }
  view();
  // On first consent the production queue has discarded pre-choice events.
  document.addEventListener('mj-analytics-ready', view, { once: true });

  document.querySelectorAll('[data-ev="book_click"]').forEach(function (a) {
    a.addEventListener('click', function () {
      if (window.mjTrack) mjTrack('book_click', { src: src });
    });
  });

  document.querySelectorAll('[data-card-save]').forEach(function (a) {
    a.addEventListener('click', function () {
      if (window.mjTrack) mjTrack('save_contact', { src: src });
    });
  });
})();
