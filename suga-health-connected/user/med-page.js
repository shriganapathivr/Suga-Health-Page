// Behaviour for the individual medicine pages
(function () {
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  // gallery thumbnails
  var stage = $('#mpStage');
  $$('.mp-thumb').forEach(function (t) {
    t.addEventListener('click', function () {
      $$('.mp-thumb').forEach(function (x) { x.classList.remove('is-on'); x.setAttribute('aria-pressed', 'false'); });
      t.classList.add('is-on'); t.setAttribute('aria-pressed', 'true');
      if (stage) { stage.src = t.getAttribute('data-full'); }
    });
  });

  // accordions: [data-acc] groups. single-open inside .mp-hero, independent in FAQ
  $$('.mp-acc-q').forEach(function (q) {
    q.addEventListener('click', function () {
      var item = q.parentNode, open = !item.classList.contains('is-open');
      item.classList.toggle('is-open', open);
      q.setAttribute('aria-expanded', String(open));
    });
  });

  // timeline steps (one open at a time)
  $$('.mp-step-btn').forEach(function (b) {
    b.addEventListener('click', function () {
      var step = b.parentNode, willOpen = !step.classList.contains('is-open');
      $$('.mp-step').forEach(function (s) { s.classList.remove('is-open'); $('.mp-step-btn', s).setAttribute('aria-expanded', 'false'); });
      if (willOpen) { step.classList.add('is-open'); b.setAttribute('aria-expanded', 'true'); }
    });
  });

  // "why" cards
  $$('.mp-plus').forEach(function (b) {
    b.addEventListener('click', function () {
      var card = b.closest('.mp-why-card'), open = !card.classList.contains('is-open');
      $$('.mp-why-card').forEach(function (c) { c.classList.remove('is-open'); });
      card.classList.toggle('is-open', open);
      b.setAttribute('aria-expanded', String(open));
    });
  });

  // carousels: scroll-snap track + arrows + progress bar
  $$('[data-car]').forEach(function (wrap) {
    var track = $('.mp-track', wrap), prev = $('[data-prev]', wrap), next = $('[data-next]', wrap), bar = $('.mp-bar i', wrap);
    if (!track) return;
    function step() { var c = track.children[0]; return c ? c.getBoundingClientRect().width + 20 : 280; }
    function update() {
      var max = track.scrollWidth - track.clientWidth;
      if (prev) prev.disabled = track.scrollLeft <= 2;
      if (next) next.disabled = track.scrollLeft >= max - 2;
      if (bar) {
        var ratio = max > 0 ? track.scrollLeft / max : 0, w = max > 0 ? Math.max(0.25, track.clientWidth / track.scrollWidth) : 1;
        bar.style.width = (w * 100) + '%';
        bar.style.transform = 'translateX(' + (ratio * ((1 / w) - 1) * 100) + '%)';
      }
      var navEl = $('.mp-nav', wrap); if (navEl) navEl.style.display = max > 4 ? '' : 'none';
    }
    if (prev) prev.addEventListener('click', function () { track.scrollBy({ left: -step() * 1.5 }); });
    if (next) next.addEventListener('click', function () { track.scrollBy({ left: step() * 1.5 }); });
    track.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
  });

  // FAQ show more
  var more = $('#mpMore');
  if (more) more.addEventListener('click', function () {
    $$('.mp-faq .mp-acc-item[hidden]').forEach(function (i) { i.hidden = false; });
    more.hidden = true;
  });

  // modal (learn-more articles and safety information)
  var modal = $('#mpModal'), mBody = $('#mpModalBody'), lastFocus = null;
  function openModal(html, trigger) {
    mBody.innerHTML = html; lastFocus = trigger || null;
    modal.classList.add('is-open'); document.body.style.overflow = 'hidden';
    $('.mp-x', modal).focus();
  }
  function closeModal() {
    modal.classList.remove('is-open'); document.body.style.overflow = '';
    if (lastFocus) lastFocus.focus();
  }
  $$('[data-modal]').forEach(function (b) {
    b.addEventListener('click', function () {
      var tpl = document.getElementById(b.getAttribute('data-modal'));
      if (tpl) openModal(tpl.innerHTML, b);
    });
  });
  $('.mp-x', modal).addEventListener('click', closeModal);
  modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && modal.classList.contains('is-open')) closeModal(); });

  // smooth scroll for in-page links
  $$('a[data-scroll]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      var t = document.querySelector(a.getAttribute('href'));
      if (t) { e.preventDefault(); t.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    });
  });

  // floating "Start now" appears after the hero
  var fl = $('.mp-float'), hero = $('.mp-hero');
  function onScroll() { if (fl && hero) fl.classList.toggle('is-on', window.scrollY > hero.offsetTop + hero.offsetHeight - 200); }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
})();
