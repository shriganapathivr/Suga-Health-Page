/**
 * Suga.health Client Interaction Logic
 * Supports responsive menu, 4-card bento deck switcher, consultation modal, FAQ accordion, and feedback toasts
 */

let selectedCategory = 'Weight Loss';

// Mobile menu: a side panel that slides in from the left, with a dimmed backdrop
const mobileDrawer = document.getElementById('mobile-drawer');
const mobileMenuBtn = document.getElementById('btn-mobile-menu');
let drawerOverlay = null;

if (mobileDrawer) {
  // lives on <body>: the header's blur would otherwise trap a fixed panel inside the header
  document.body.appendChild(mobileDrawer);
  drawerOverlay = document.createElement('div');
  drawerOverlay.className = 'drawer-overlay';
  drawerOverlay.addEventListener('click', () => closeMobileMenu());
  document.body.appendChild(drawerOverlay);
  const head = document.createElement('div');
  head.className = 'md-head';
  head.innerHTML = '<a href="index.html" class="md-logo" aria-label="Suga.health home"><img src="assets/suga_logo.webp?v=3" alt="Suga.health"></a><button type="button" class="md-close" aria-label="Close menu">&times;</button>';
  mobileDrawer.insertBefore(head, mobileDrawer.firstChild);
  head.querySelector('.md-close').addEventListener('click', () => closeMobileMenu());
}

function setMobileMenu(open) {
  if (!mobileDrawer) return;
  mobileDrawer.classList.toggle('open', open);
  if (drawerOverlay) drawerOverlay.classList.toggle('open', open);
  document.body.style.overflow = open ? 'hidden' : '';
  if (mobileMenuBtn) mobileMenuBtn.setAttribute('aria-expanded', String(open));
}

if (mobileMenuBtn) {
  mobileMenuBtn.addEventListener('click', () => setMobileMenu(!(mobileDrawer && mobileDrawer.classList.contains('open'))));
}

function closeMobileMenu() {
  setMobileMenu(false);
}

// 4-Card Asymmetric Bento Deck Switcher
function switchBentoDeck(deckNum) {
  const deck1 = document.getElementById('hero-bento-deck-1');
  const deck2 = document.getElementById('hero-bento-deck-2');
  const btn1 = document.getElementById('btn-deck-1');
  const btn2 = document.getElementById('btn-deck-2');

  if (deckNum === 1) {
    if (deck1) deck1.style.display = 'block';
    if (deck2) deck2.style.display = 'none';
    if (btn1) btn1.classList.add('active');
    if (btn2) btn2.classList.remove('active');
  } else {
    if (deck1) deck1.style.display = 'none';
    if (deck2) deck2.style.display = 'block';
    if (btn1) btn1.classList.remove('active');
    if (btn2) btn2.classList.add('active');
  }
}

// Modal Management
const consultModal = document.getElementById('consult-modal');

// Every "Start consultation" / "Get started" button comes through here:
// signed-out visitors are sent to the login window first, then continue into the consultation.
let pendingConsult = null;

// Demo account kept in this browser only (no real authentication yet).
function getUser() {
  try { return JSON.parse(localStorage.getItem('suga_user') || 'null'); } catch (e) { return null; }
}

function isSignedIn() {
  return !!getUser();
}

function signOut() {
  try { localStorage.removeItem('suga_user'); localStorage.removeItem('suga_last_active'); } catch (e) { /* storage unavailable */ }
  window.location.href = 'index.html';
}

// Every consultation button starts the online visit (quiz, visit steps, email and consent, results, account).
function openConsultModal(category) {
  window.location.href = 'consult.html' + (category ? '?area=' + encodeURIComponent(category) : '');
}

function openConsultDirect(category) {
  if (category) {
    selectConsultOption(category);
  }
  if (consultModal) {
    consultModal.classList.add('open');
    document.body.style.overflow = 'hidden';
  }
}

function requestLogin(category) {
  pendingConsult = category || 'Weight Loss';
  if (document.getElementById('login-overlay') && typeof openLoginModal === 'function') {
    if (consultModal) consultModal.classList.remove('open');
    if (typeof closeSignupModal === 'function') closeSignupModal();
    openLoginModal();
    showToast('Please sign in to start your consultation');
  } else {
    // pages without the login window (e.g. What We Treat) hand over to the home page
    window.location.href = 'index.html?login=1&category=' + encodeURIComponent(pendingConsult);
  }
}

// Called after a successful sign-in or account creation (front-end demo: no real authentication yet)
// Fields may be left empty for now: a guest account is created from whatever was typed.
function completeSignIn(message, form) {
  const val = (sel) => { const el = form && form.querySelector(sel); return el ? el.value.trim() : ''; };
  const existing = getUser() || {};
  const user = {
    name: val('input[type=text]') || existing.name || 'Guest',
    phone: val('input[type=tel]') || existing.phone || '',
    email: val('input[type=email]') || existing.email || '',
    age: val('input[type=number]') || existing.age || '',
    dob: val('input[type=date]') || existing.dob || '',
    gender: val('select') || existing.gender || ''
  };
  try { localStorage.setItem('suga_user', JSON.stringify(user)); localStorage.setItem('suga_last_active', String(Date.now())); } catch (e) { /* storage unavailable */ }
  if (typeof closeLoginModal === 'function') closeLoginModal();
  if (typeof closeSignupModal === 'function') closeSignupModal();
  showToast(message || 'Signed in');
  if (pendingConsult) {
    const next = pendingConsult;
    pendingConsult = null;
    setTimeout(() => openConsultDirect(next), 350);
  } else {
    // signed in with nothing else pending: go to the account dashboard
    let next = 'dashboard.html'; try { next = sessionStorage.getItem('suga_next') || next; sessionStorage.removeItem('suga_next'); } catch (e) { /* ignore */ }
    setTimeout(() => { window.location.href = next; }, 500);
  }
}

// Once signed in, the header "Login" button becomes an "Account" link to the dashboard
document.addEventListener('DOMContentLoaded', () => {
  const user = getUser();
  const btn = document.querySelector('.header-user-btn');
  if (!user || !btn) return;
  btn.setAttribute('aria-label', 'My account');
  btn.onclick = () => { window.location.href = 'dashboard.html'; };
  const label = btn.querySelector('span');
  if (label) label.textContent = 'My account';
});

// Arriving from another page with ?login=1 opens the login window straight away
document.addEventListener('DOMContentLoaded', () => {
  const params = new URLSearchParams(window.location.search);
  if (params.get('login') !== '1') return;
  // a ?category= means a consultation was waiting; without it the visitor just wanted their account
  pendingConsult = params.get('category') || null;
  if (!isSignedIn() && typeof openLoginModal === 'function') {
    openLoginModal();
    showToast(pendingConsult ? 'Please sign in to start your consultation' : 'Please log in to open your account');
  } else if (isSignedIn()) {
    if (pendingConsult) openConsultDirect(pendingConsult);
    else window.location.replace('dashboard.html');
    pendingConsult = null;
  }
  if (window.history && history.replaceState) history.replaceState(null, '', window.location.pathname);
});

function closeConsultModal() {
  if (consultModal) {
    consultModal.classList.remove('open');
    document.body.style.overflow = '';
  }
}

function handleBackdropClick(event) {
  if (event.target === consultModal) {
    closeConsultModal();
  }
}

function selectConsultOption(category) {
  selectedCategory = category;

  const idMap = {
    'Weight Loss': 'opt-weight-loss',
    'Hair Growth': 'opt-hair-growth',
    'Sexual Health': 'opt-sexual-health'
  };

  document.querySelectorAll('.consult-option-card').forEach(card => {
    card.classList.remove('selected');
  });

  const selectedCard = document.getElementById(idMap[category]);
  if (selectedCard) {
    selectedCard.classList.add('selected');
  }
}

function proceedConsultation() {
  closeConsultModal();
  showToast(`Intake questionnaire initialized for: ${selectedCategory}`);
}

// FAQ Accordion
function toggleFaq(btn) {
  const item = btn.closest('.faq-item');
  if (!item) return;

  const isActive = item.classList.contains('active');
  
  document.querySelectorAll('.faq-item').forEach(el => {
    el.classList.remove('active');
  });

  if (!isActive) {
    item.classList.add('active');
  }
}

// Toast System
function showToast(message) {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.innerHTML = `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#CFEADD" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
      <polyline points="22 4 12 14.01 9 11.01"></polyline>
    </svg>
    <span>${message}</span>
  `;

  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(8px)';
    toast.style.transition = 'all 0.3s ease';
    setTimeout(() => {
      toast.remove();
    }, 300);
  }, 3200);
}

// Active navigation on scroll (Intersection Observer)
document.addEventListener('DOMContentLoaded', () => {
  const sections = ['weight-loss', 'sexual-health', 'hair-growth'];
  const navLinks = {
    'weight-loss': document.getElementById('menu-weight-loss'),
    'sexual-health': document.getElementById('menu-sexual-health'),
    'hair-growth': document.getElementById('menu-hair-growth')
  };

  const observerOptions = {
    root: null,
    rootMargin: '-20% 0px -60% 0px',
    threshold: 0
  };

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const id = entry.target.id;
        
        Object.values(navLinks).forEach(link => {
          if (link) link.classList.remove('active');
        });

        if (navLinks[id]) {
          navLinks[id].classList.add('active');
        }
      }
    });
  }, observerOptions);

  sections.forEach(id => {
    const el = document.getElementById(id);
    if (el) observer.observe(el);
  });
});

// Keyboard Accessibility
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && consultModal && consultModal.classList.contains('open')) {
    closeConsultModal();
  }
});


// Carousel Scrolling Logic for Treatment Tracks
function scrollTreatmentCarousel(direction) {
  const track = document.getElementById('treatmentCarouselTrack');
  const thumb = document.getElementById('treatmentCarouselThumb');
  if (!track) return;
  track.scrollBy({ left: direction * 300, behavior: 'smooth' });
  setTimeout(() => updateCarouselThumb(track, thumb), 250);
}

function scrollEdCarousel(direction) {
  const track = document.getElementById('edCarouselTrack');
  const thumb = document.getElementById('edCarouselThumb');
  if (!track) return;
  track.scrollBy({ left: direction * 260, behavior: 'smooth' });
  setTimeout(() => updateCarouselThumb(track, thumb), 250);
}

function updateCarouselThumb(track, thumb) {
  if (!track || !thumb) return;
  const maxScroll = track.scrollWidth - track.clientWidth;
  if (maxScroll <= 0) return;
  const progress = track.scrollLeft / maxScroll;
  const maxThumbLeft = 72 - 28; // track width (72) - thumb width (28)
  thumb.style.left = `${progress * maxThumbLeft}px`;
}

// Bind scroll listeners
document.addEventListener('DOMContentLoaded', () => {
  const tTrack = document.getElementById('treatmentCarouselTrack');
  const tThumb = document.getElementById('treatmentCarouselThumb');
  if (tTrack) {
    tTrack.addEventListener('scroll', () => updateCarouselThumb(tTrack, tThumb));
  }

  const edTrack = document.getElementById('edCarouselTrack');
  const edThumb = document.getElementById('edCarouselThumb');
  if (edTrack) {
    edTrack.addEventListener('scroll', () => updateCarouselThumb(edTrack, edThumb));
  }

  
});


// Clear Milestones: tabbed treatment timeline
const MILESTONE_PROGRAMS = {
  weight: { consult: 'Weight Loss', steps: [
    ['Month 1', 'Metabolic Reset', "Initial micro-dose titration minimizes side effects while dampening constant food cravings and biological 'food noise'."],
    ['Months 2–3', 'Consistent Loss', 'Steady 1–2 lbs weekly reduction. Improved insulin sensitivity, increased daytime energy, and reduced visceral fat.'],
    ['Months 4–6+', 'Target Stability', 'Reach your personal target weight. Physician evaluates maintenance dosing to lock in sustainable metabolic health.']
  ]},
  hair: { consult: 'Hair Growth', steps: [
    ['Month 1', 'Shedding Stabilizes', 'DHT-targeting treatment begins slowing follicle miniaturization so daily hair fall starts to settle.'],
    ['Months 3–4', 'Early Regrowth', 'Fine new growth appears along the hairline and crown as dormant follicles begin to reactivate.'],
    ['Months 6–12', 'Lasting Density', 'Thicker, fuller coverage builds. Physician reviews progress and fine-tunes your regimen to maintain density.']
  ]},
  sexual: { consult: 'Sexual Health', steps: [
    ['Day 1', 'Personalised Plan', 'A confidential consultation matches you with the right on-demand or daily medication for your needs.'],
    ['Weeks 1–2', 'Dose Dialled In', 'Your clinician fine-tunes dosing for a reliable response while keeping side effects to a minimum.'],
    ['Month 2+', 'Confident Routine', 'Ongoing care and discreet refills keep results consistent, predictable and easy to maintain.']
  ]}
};

function renderMilestones(key) {
  const wrap = document.getElementById('milestonesCards');
  const prog = MILESTONE_PROGRAMS[key];
  if (!wrap || !prog) return;
  wrap.innerHTML = prog.steps.map((st, i) => `
    <div class="milestone-card">
      <div class="milestone-card-top">
        <span class="milestone-pill">${st[0]}</span>
        <span class="milestone-step">Step 0${i + 1}</span>
      </div>
      <h3 class="milestone-name">${st[1]}</h3>
      <p class="milestone-desc">${st[2]}</p>
    </div>`).join('');
  const cta = document.querySelector('.milestones-cta');
  if (cta) cta.onclick = () => openConsultModal(prog.consult);
}


// Genie-style switch: the old cards get sucked into the chosen tab, the new ones pour out of it.
let milestoneSwap = 0;
function swapMilestones(key, tab) {
  const wrap = document.getElementById('milestonesCards');
  if (!wrap) return;
  const token = ++milestoneSwap;
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canAnimate = !reduce && typeof wrap.animate === 'function';
  const aim = (card) => {
    const t = tab.getBoundingClientRect(), r = card.getBoundingClientRect();
    return { dx: t.left + t.width / 2 - (r.left + r.width / 2), dy: t.top + t.height / 2 - (r.top + r.height / 2) };
  };
  const squeeze = (a) => `translate(${a.dx}px, ${a.dy}px) scale(0.06, 0.2) skewX(${a.dx > 0 ? -16 : 16}deg)`;
  const old = Array.from(wrap.children);
  const exit = (canAnimate && old.length) ? Promise.all(old.map((c, i) => {
    c.getAnimations().forEach((an) => an.cancel());
    return c.animate(
      [{ transform: 'none', opacity: 1, filter: 'blur(0px)' }, { transform: squeeze(aim(c)), opacity: 0, filter: 'blur(5px)' }],
      { duration: 340, delay: (old.length - 1 - i) * 40, easing: 'cubic-bezier(0.55, 0, 0.9, 0.45)', fill: 'forwards' }
    ).finished.catch(() => {});
  })) : Promise.resolve();
  exit.then(() => {
    if (token !== milestoneSwap) return;
    renderMilestones(key);
    if (!canAnimate) return;
    Array.from(wrap.children).forEach((c, i) => {
      c.animate(
        [{ transform: squeeze(aim(c)), opacity: 0, filter: 'blur(5px)' }, { transform: 'none', opacity: 1, filter: 'blur(0px)' }],
        { duration: 520, delay: i * 70, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: 'backwards' }
      );
    });
  });
}

document.addEventListener('DOMContentLoaded', () => {
  const tabs = document.querySelectorAll('.milestones-tab');
  if (!tabs.length) return;
  const list = Array.from(tabs);
  const section = document.getElementById('milestones');
  let current = 0;
  let timer = null;
  let inView = false;
  let hovering = false;

  function select(i) {
    current = i;
    const tab = list[i];
    list.forEach(t => { t.classList.toggle('is-active', t === tab); t.setAttribute('aria-selected', String(t === tab)); });
    swapMilestones(tab.dataset.program, tab);
  }

  // Auto-rotate Weight Loss -> Hair Regrowth -> Sexual Health while on screen and not hovered
  const stop = () => { clearInterval(timer); timer = null; };
  const start = () => {
    if (timer || !inView || hovering) return;
    timer = setInterval(() => select((current + 1) % list.length), 4500);
  };

  list.forEach((tab, i) => {
    // hovering a tab switches to it straight away; click and keyboard focus still work too
    tab.addEventListener('mouseenter', () => { if (i !== current) select(i); });
    tab.addEventListener('focus', () => { if (i !== current) select(i); });
    tab.addEventListener('click', () => { if (i !== current) select(i); });
  });
  renderMilestones('weight');

  if (section) {
    section.addEventListener('mouseenter', () => { hovering = true; stop(); });
    section.addEventListener('mouseleave', () => { hovering = false; start(); });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries) => {
        inView = entries[0].isIntersecting;
        inView ? start() : stop();
      }, { threshold: 0.35 }).observe(section);
    } else {
      inView = true;
      start();
    }
  }
});


// What happens after you start?: expandable step cards (one open at a time)
document.addEventListener('DOMContentLoaded', () => {
  const cards = document.querySelectorAll('.step-card');
  if (!cards.length) return;
  const open = (card) => {
    cards.forEach(c => {
      const on = c === card;
      c.classList.toggle('is-active', on);
      c.setAttribute('aria-expanded', String(on));
    });
    // when the cards sit in a swipe row, bring the open one into view
    const r = document.getElementById('stepsRow');
    if (r && r.scrollWidth > r.clientWidth + 4) r.scrollTo({ left: Math.max(0, card.offsetLeft - 12), behavior: 'smooth' });
  };
  const row = document.getElementById('stepsRow');
  const list = Array.from(cards);
  let index = list.findIndex(c => c.classList.contains('is-active'));
  if (index < 0) index = 0;
  let timer = null;
  let inView = false;
  const INTERVAL = 3200;

  // Auto-loop: advance to the next step while nobody is interacting
  const stop = () => { clearInterval(timer); timer = null; };
  const start = () => {
    if (timer || !inView) return;
    timer = setInterval(() => {
      index = (index + 1) % list.length;
      open(list[index]);
    }, INTERVAL);
  };

  list.forEach((card, i) => {
    // Hover opens the card and pauses the loop
    card.addEventListener('mouseenter', () => { stop(); index = i; open(card); });
    card.addEventListener('click', () => { index = i; open(card); });
    card.addEventListener('focus', () => { stop(); index = i; open(card); });
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); index = i; open(card); }
    });
  });

  // Resume the loop once the cursor leaves the row or focus moves away
  if (row) {
    row.addEventListener('mouseleave', start);
    row.addEventListener('focusout', (e) => { if (!row.contains(e.relatedTarget)) start(); });
  }

  // Only loop while the section is on screen
  if ('IntersectionObserver' in window && row) {
    new IntersectionObserver((entries) => {
      inView = entries[0].isIntersecting;
      inView ? start() : stop();
    }, { threshold: 0.35 }).observe(row);
  } else {
    inView = true;
    start();
  }
});


// The Standards Behind Your Care: counting numbers + selectable rows
document.addEventListener('DOMContentLoaded', () => {
  const section = document.getElementById('standards');
  if (!section) return;
  const rows = Array.from(section.querySelectorAll('.standard-row'));
  if (!rows.length) return;
  const numEl = document.getElementById('standardNumber');
  const kickerEl = document.getElementById('standardKicker');
  const unitEl = document.getElementById('standardUnit');
  const descEl = document.getElementById('standardDesc');
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const prefixOf = (row) => row.dataset.prefix.replace(/&lt;/g, '<');

  let rafId = null;
  let current = 0;
  let timer = null;
  let inView = false;
  let hovering = false;
  let switchTimer = null;

  // Count the big number up from 0 to its target
  function countUp(row) {
    cancelAnimationFrame(rafId);
    const target = Number(row.dataset.value);
    const pre = prefixOf(row);
    const suf = row.dataset.suffix;
    if (reduceMotion) { numEl.textContent = pre + target + suf; return; }
    const duration = 1300;
    const t0 = performance.now();
    const step = (now) => {
      const p = Math.min((now - t0) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      numEl.textContent = pre + Math.round(target * eased) + suf;
      if (p < 1) rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
  }

  function show(i, animate = true) {
    const row = rows[i];
    if (!row) return;
    current = i;
    rows.forEach((r, k) => {
      r.classList.toggle('is-active', k === i);
      r.setAttribute('aria-selected', String(k === i));
    });
    section.classList.add('is-switching');
    clearTimeout(switchTimer);
    switchTimer = setTimeout(() => {
      kickerEl.textContent = row.dataset.kicker;
      unitEl.textContent = row.dataset.unit;
      descEl.textContent = row.dataset.desc;
      section.classList.remove('is-switching');
    }, 160);
    if (animate) countUp(row);
    else numEl.textContent = prefixOf(row) + row.dataset.value + row.dataset.suffix;
  }

  // Auto-advance while on screen and not hovered
  const stop = () => { clearInterval(timer); timer = null; };
  const start = () => {
    if (timer || !inView || hovering) return;
    timer = setInterval(() => show((current + 1) % rows.length), 5200);
  };

  rows.forEach((row, i) => {
    row.addEventListener('mouseenter', () => { hovering = true; stop(); if (i !== current) show(i); });
    row.addEventListener('click', () => { if (i !== current) show(i); });
    row.addEventListener('focus', () => { stop(); if (i !== current) show(i); });
  });
  section.querySelector('.standards-list').addEventListener('mouseleave', () => { hovering = false; start(); });

  // Start counting when the section scrolls into view
  if ('IntersectionObserver' in window) {
    let seen = false;
    new IntersectionObserver((entries) => {
      inView = entries[0].isIntersecting;
      if (inView) {
        if (!seen) { seen = true; show(0); }
        start();
      } else {
        stop();
      }
    }, { threshold: 0.4 }).observe(section);
  } else {
    inView = true;
    show(0, false);
    start();
  }
});


// Experienced clinicians: auto-scrolling coverflow carousel
document.addEventListener('DOMContentLoaded', () => {
  const stage = document.getElementById('docStage');
  if (!stage) return;
  const cards = Array.from(stage.querySelectorAll('.doc-card'));
  const n = cards.length;
  const meta = document.querySelector('.doc-meta');
  const nameEl = document.getElementById('docMetaName');
  const subEl = document.getElementById('docMetaSub');
  const INTERVAL = 3200;
  let active = 0; // start on the first doctor
  let timer = null;
  let inView = false;
  let hovering = false;
  let metaTimer = null;

  // offset of each card relative to the active one, wrapped into [-2, 3]
  function posOf(i) {
    let d = ((i - active) % n + n) % n;
    if (d > n / 2) d -= n;
    if (d > 2 || d < -2) return 'hidden';
    return String(d);
  }

  function render(animateMeta) {
    cards.forEach((c, i) => {
      c.dataset.pos = posOf(i);
      c.setAttribute('aria-hidden', c.dataset.pos === 'hidden' ? 'true' : 'false');
    });
    const card = cards[active];
    const apply = () => {
      const deg = card.dataset.degrees;
      nameEl.textContent = card.dataset.name + (deg ? ', ' + deg : '');
      subEl.textContent = card.dataset.sub;
      meta.classList.remove('is-changing');
    };
    if (animateMeta) {
      meta.classList.add('is-changing');
      clearTimeout(metaTimer);
      metaTimer = setTimeout(apply, 220);
    } else {
      apply();
    }
  }

  function go(i) { active = ((i % n) + n) % n; render(true); }

  let modalOpen = false;
  let justSwiped = false;
  const stop = () => { clearInterval(timer); timer = null; };
  const start = () => {
    if (timer || !inView || hovering || modalOpen) return;
    timer = setInterval(() => go(active + 1), INTERVAL);
  };
  const restart = () => { stop(); start(); };

  // ---- Details shown when a card is clicked (cards themselves stay minimal) ----
  // Add fields here as they are confirmed: specialty, experience, registration, about
  const DOC_DETAILS = {
    'Dr. Sampath Kumar': { specialty: 'Nephrology (kidney care)' },
    'Dr. Vivekanandhan': { specialty: 'Sleep apnea' },
    'Dr. Raja Prabhakaran Rajarethinam': { specialty: 'Founder and clinical lead' }
  };
  const modal = document.getElementById('docModal');
  // sections skip painting off-screen (content-visibility), which would make a fixed modal position itself inside the section; keep it on the page body so it always centres on the screen
  if (modal && modal.parentNode !== document.body) document.body.appendChild(modal);
  const factsEl = document.getElementById('docModalFacts');

  function openDetails(i) {
    const card = cards[i];
    const info = DOC_DETAILS[card.dataset.name] || {};
    const role = card.querySelector('.doc-card-role').textContent;
    const rows = [['Role', role + ', Suga.Health']];
    if (card.dataset.degrees) rows.push(['Qualifications', card.dataset.degrees]);
    if (info.specialty) rows.push(['Focus', info.specialty]);
    if (info.experience) rows.push(['Experience', info.experience]);
    if (info.registration) rows.push(['Registration', info.registration]);
    factsEl.innerHTML = '';
    rows.forEach(([k, v]) => {
      const row = document.createElement('div');
      const dt = document.createElement('dt'); dt.textContent = k;
      const dd = document.createElement('dd'); dd.textContent = v;
      row.append(dt, dd);
      factsEl.appendChild(row);
    });
    document.getElementById('docModalImg').src = card.querySelector('img').getAttribute('src');
    document.getElementById('docModalImg').alt = card.dataset.name;
    document.getElementById('docModalRole').textContent = role;
    document.getElementById('docModalName').textContent = card.dataset.name;
    document.getElementById('docModalAbout').textContent = info.about ||
      'Part of the clinician team at Suga.Health who review patient intake, check treatment suitability and decide the right next step.';
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    modalOpen = true;
    stop();
    modal.querySelector('.doc-modal-close').focus();
  }
  function closeDetails() {
    if (modal.hidden) return;
    modal.hidden = true;
    document.body.style.overflow = '';
    modalOpen = false;
    start();
  }
  modal.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeDetails(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeDetails(); });
  document.getElementById('docModalCta').addEventListener('click', () => {
    closeDetails();
    if (typeof openConsultModal === 'function') openConsultModal('Weight Loss');
  });

  // Side card: bring to centre. Centre card (or arrow / View credentials): open details.
  cards.forEach((card, i) => card.addEventListener('click', () => {
    if (justSwiped) return;
    if (i !== active) { go(i); restart(); } else { openDetails(i); }
  }));
  document.getElementById('docPrev').addEventListener('click', () => { go(active - 1); restart(); });
  document.getElementById('docNext').addEventListener('click', () => { go(active + 1); restart(); });
  document.getElementById('docCredentials').addEventListener('click', () => openDetails(active));

  // Pause while the cursor is over the carousel
  stage.addEventListener('mouseenter', () => { hovering = true; stop(); });
  stage.addEventListener('mouseleave', () => { hovering = false; start(); });

  // Simple swipe support
  let startX = null;
  stage.addEventListener('pointerdown', (e) => { startX = e.clientX; });
  stage.addEventListener('pointerup', (e) => {
    if (startX === null) return;
    const dx = e.clientX - startX;
    startX = null;
    if (Math.abs(dx) > 50) {
      go(active + (dx < 0 ? 1 : -1)); restart();
      justSwiped = true; setTimeout(() => { justSwiped = false; }, 350);
    }
  });

  render(false);

  // Only auto-scroll while on screen
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      inView = entries[0].isIntersecting;
      inView ? start() : stop();
    }, { threshold: 0.3 }).observe(stage);
  } else {
    inView = true;
    start();
  }
});


// Voice of our customers: hexagons rotate around the wall, click one to read its review
document.addEventListener('DOMContentLoaded', () => {
  const wall = document.getElementById('voiceWall');
  if (!wall) return;
  const hexes = Array.from(wall.querySelectorAll('.voice-hex'));
  const reviewEl = document.getElementById('voiceReview');
  const nameEl = document.getElementById('voiceName');
  const ageEl = document.getElementById('voiceAge');
  const quoteEl = document.getElementById('voiceQuote');
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Honeycomb slots (x from wall centre, y from wall top). Rows of 3 / 4 / 3 / 4 / 3.
  const PX = 190, PY = 145, TOP = 10;
  const row = (r, xs) => xs.map(x => ({ x, y: TOP + r * PY }));
  const R0 = row(0, [-PX, 0, PX]);
  const R1 = row(1, [-1.5 * PX, -0.5 * PX, 0.5 * PX, 1.5 * PX]);
  const R2 = row(2, [-PX, 0, PX]);
  const R3 = row(3, [-1.5 * PX, -0.5 * PX, 0.5 * PX, 1.5 * PX]);
  const R4 = row(4, [-PX, 0, PX]);

  // Outer ring, clockwise (12 slots) and inner ring (4 slots; the centre hex stays put)
  const outer = [R0[0], R0[1], R0[2], R1[3], R2[2], R3[3], R4[2], R4[1], R4[0], R3[0], R2[0], R1[0]];
  const inner = [R1[1], R1[2], R3[2], R3[1]];
  const centre = R2[1];
  const slots = [...outer, ...inner, centre];   // 17 slots
  const nOuter = outer.length, nInner = inner.length;

  // slotOf[i] = which slot hexagon i currently occupies
  const slotOf = hexes.map((_, i) => i % slots.length);
  let active = 12 < hexes.length ? 12 : 0;       // starts on "Sample customer 13"
  let timer = null;
  let inView = false;
  let hovering = false;
  let changeTimer = null;

  function place() {
    hexes.forEach((h, i) => {
      const s = slots[slotOf[i]];
      h.style.setProperty('--x', s.x + 'px');
      h.style.setProperty('--y', s.y + 'px');
    });
  }

  // Move every hexagon one step: outer ring clockwise, inner ring the other way
  function rotate() {
    for (let i = 0; i < hexes.length; i++) {
      const s = slotOf[i];
      if (s < nOuter) slotOf[i] = (s + 1) % nOuter;
      else if (s < nOuter + nInner) slotOf[i] = nOuter + ((s - nOuter + nInner - 1) % nInner);
    }
    place();
  }

  function showReview(i, animate = true) {
    const h = hexes[i];
    hexes.forEach((x, k) => x.classList.toggle('is-active', k === i));
    const apply = () => {
      nameEl.textContent = h.dataset.name;
      ageEl.textContent = 'Age ' + h.dataset.age;
      quoteEl.textContent = '“' + h.dataset.quote + '”';
      reviewEl.classList.remove('is-changing');
    };
    if (animate) {
      reviewEl.classList.add('is-changing');
      clearTimeout(changeTimer);
      changeTimer = setTimeout(apply, 260);
    } else {
      apply();
    }
  }

  // The wall rotates in a continuous loop. It never pauses for hover, focus,
  // scroll position or reduced-motion settings; clicking a hexagon only
  // selects it and restarts the countdown to the next step.
  function tick() {
    rotate();
    active = (active + 1) % hexes.length;
    showReview(active);
  }

  const stop = () => { clearInterval(timer); timer = null; };
  const start = () => {
    if (timer) return;
    timer = setInterval(tick, 3000);
  };

  hexes.forEach((h, i) => {
    h.addEventListener('click', () => { active = i; showReview(i); stop(); start(); });
  });

  place();
  showReview(active, false);
  start();
});


// Explore treatment options: medicine information (liquid glass modal)
document.addEventListener('DOMContentLoaded', () => {
  const section = document.getElementById('treatment-options');
  const modal = document.getElementById('medModal');
  // sections skip painting off-screen (content-visibility), which would make a fixed modal position itself inside the section; keep it on the page body so it always centres on the screen
  if (modal && modal.parentNode !== document.body) document.body.appendChild(modal);
  if (!section || !modal) return;

  // Same order as the cards on the page (Weight Loss x3, Hair Growth x3, Sexual Health x3)
  const MEDS = [
    { overview: 'Semaglutide is a prescription once-weekly injection used for weight management in eligible patients. A clinician determines suitability and the appropriate dose.',
      presentation: 'Prescription weekly injection · pen',
      considerations: 'Prescription required. Not suitable for everyone; use only under medical supervision.' },
    { overview: 'Tirzepatide is a prescription injectable medicine. A clinician determines the appropriate indication, presentation, dosage and follow-up.',
      presentation: 'Prescription multi-dose KwikPen',
      considerations: 'Prescription required. Medical assessment and follow-up are essential.' },
    { overview: 'Topical minoxidil 5% is used for certain forms of pattern hair loss. A clinician can assess the cause of hair loss and the suitability of this treatment.',
      presentation: 'Topical solution',
      considerations: 'Treatment choice varies by hair-loss diagnosis and patient factors.' },
    { overview: 'A prescription topical combination of minoxidil and finasteride used in selected patients with androgenetic hair loss.',
      presentation: 'Topical solution',
      considerations: 'Requires a prescriber’s review, including pregnancy-related precautions where relevant.' },
    { overview: 'Oral minoxidil was originally used to manage high blood pressure. Its use for hair growth is off-label and requires appropriate clinical supervision.',
      presentation: 'Oral tablets',
      considerations: 'Off-label hair-loss use requires careful clinician supervision due to possible cardiovascular effects.' },
    { overview: 'Sildenafil is a prescription treatment for erectile dysfunction. A clinician assesses whether it is appropriate, including possible interactions.',
      presentation: 'Oral tablets',
      considerations: 'Must not be combined with nitrate medicines; suitability and dosing require medical review.' },
    { overview: 'Tadalafil is a prescription treatment used for erectile dysfunction. The 20 mg strength is one presentation; prescribing decisions are individualized.',
      presentation: 'Oral tablets',
      considerations: 'Must not be combined with nitrate medicines; medical evaluation is required.' },
    { overview: 'Dapoxetine is used for premature ejaculation in selected adult patients. It is not a general-purpose sexual performance supplement.',
      presentation: 'Oral tablets',
      considerations: 'Prescription-only use; a clinician must review interactions and precautions.' }
  ];

  const cards = Array.from(section.querySelectorAll('.opt-card'));
  const $ = (id) => document.getElementById(id);
  let lastFocus = null;
  let consult = 'Weight Loss';

  const MED_PAGES = ['semaglutide', 'tirzepatide', 'minoxidil', 'minoxidil-finasteride', 'oral-minoxidil', 'sildenafil', 'tadalafil', 'dapoxetine'];
  function openMed(i) {
    if (MED_PAGES[i]) { window.location.href = MED_PAGES[i] + '.html'; return; }
    const card = cards[i];
    const data = MEDS[i];
    if (!card || !data) return;
    const imgSrc = card.querySelector('.opt-media img').getAttribute('src');
    $('medImg').src = imgSrc;
    $('medImg').alt = card.querySelector('.opt-name').textContent;
    $('medName').textContent = card.querySelector('.opt-name').textContent;
    $('medSub').textContent = card.querySelector('.opt-sub').textContent;
    $('medOverview').textContent = data.overview;
    $('medPresentation').textContent = data.presentation;
    $('medConsiderations').textContent = data.considerations;
    $('medBackdrop').style.setProperty('--med-bg', 'url("' + imgSrc + '")');
    const group = card.closest('.opt-group');
    consult = group ? group.querySelector('.opt-group-title').textContent.trim() : 'Weight Loss';
    lastFocus = document.activeElement;
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    modal.querySelector('.med-close').focus();
  }

  function closeMed() {
    if (modal.hidden) return;
    modal.hidden = true;
    document.body.style.overflow = '';
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  // product image or Learn More opens the details
  section.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-med-open]');
    if (!trigger) return;
    const card = trigger.closest('.opt-card');
    const i = cards.indexOf(card);
    if (i >= 0) openMed(i);
  });
  section.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.opt-media[data-med-open]')) {
      e.preventDefault();
      openMed(cards.indexOf(e.target.closest('.opt-card')));
    }
  });

  modal.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeMed(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMed(); });
  $('medCta').addEventListener('click', () => {
    closeMed();
    if (typeof openConsultModal === 'function') openConsultModal(consult);
  });
});


// FAQ accordion: one answer open at a time
document.addEventListener('DOMContentLoaded', () => {
  const items = Array.from(document.querySelectorAll('.faq2-item'));
  if (!items.length) return;
  items.forEach(item => {
    const btn = item.querySelector('.faq2-q');
    btn.addEventListener('click', () => {
      const willOpen = !item.classList.contains('is-open');
      items.forEach(it => {
        it.classList.remove('is-open');
        it.querySelector('.faq2-q').setAttribute('aria-expanded', 'false');
      });
      if (willOpen) {
        item.classList.add('is-open');
        btn.setAttribute('aria-expanded', 'true');
      }
    });
  });
});

// Login / sign-up: buttons stay grey until the form is valid; Esc closes the modals
document.addEventListener('DOMContentLoaded', () => {
  const wire = (formId) => {
    const form = document.getElementById(formId);
    if (!form) return;
    // For now anyone can sign in or create an account without entering details,
    // so the submit buttons stay active and the browser's own validation is switched off.
    const btn = form.querySelector('.login-submit');
    form.setAttribute('novalidate', '');
    if (btn) btn.disabled = false;
  };
  wire('login-form');
  wire('signup-form');

  // only digits in phone fields
  document.querySelectorAll('.login-phone-row .login-input').forEach(inp => {
    inp.addEventListener('input', () => { inp.value = inp.value.replace(/\D/g, '').slice(0, 10); });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (typeof closeLoginModal === 'function') closeLoginModal();
    if (typeof closeSignupModal === 'function') closeSignupModal();
  });
});

// Scroll reveal: text rises from below and un-blurs as it scrolls into view
(function () {
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!('IntersectionObserver' in window)) return;

  const INCLUDE = [
    'main h1', 'main h2', 'main h3', 'main h4', 'main p',
    '.diff-kicker', '.voice-kicker', '.clinical-pathways-eyebrow', '.access-eyebrow',
    'footer h5', 'footer p', 'footer .sf-col li'
  ].join(',');
  // parts that animate on their own (carousels, modals, accordions, live-updating text)
  const EXCLUDE = '.cp-card, .ticker, .doc-stage, .voice-wall, .voice-review, .milestones-cards, .step-details, .faq2-a, .doc-modal, .med-modal, [hidden], .modal-card, .login-overlay';

  function init() {
    const targets = Array.from(document.querySelectorAll(INCLUDE)).filter(el => !el.closest(EXCLUDE));
    if (!targets.length) return;

    const io = new IntersectionObserver((entries) => {
      const batch = entries.filter(e => e.isIntersecting).sort((a, b) =>
        a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left);
      batch.forEach((entry, i) => {
        const el = entry.target;
        io.unobserve(el);
        const delay = Math.min(i * 90, 450);
        el.style.setProperty('--rv-d', delay + 'ms');
        // next frame so the browser registers the hidden state first
        requestAnimationFrame(() => el.classList.add('rv-in'));
        // once finished, hand the element back to its own styles/transitions
        setTimeout(() => {
          el.classList.remove('rv-hide', 'rv-in');
          el.style.removeProperty('--rv-d');
        }, 1000 + delay + 150);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });

    targets.forEach(el => { el.classList.add('rv-hide'); io.observe(el); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();


// Hero bento tall card: auto-swiping slideshow (weight loss, hair growth, sexual health)
document.addEventListener('DOMContentLoaded', () => {
  const root = document.getElementById('card-tall-glp1');
  const track = document.getElementById('tallTrack');
  if (!root || !track) return;
  const dots = Array.from(root.querySelectorAll('.tall-dot'));
  const count = track.children.length;
  const INTERVAL = 4200;
  let index = 0;
  let timer = null;
  let hovering = false;

  function show(i) {
    index = ((i % count) + count) % count;
    track.style.transform = 'translateX(' + (-100 * index) + '%)';
    dots.forEach((d, k) => {
      d.classList.toggle('is-active', k === index);
      d.setAttribute('aria-selected', String(k === index));
    });
  }
  const stop = () => { clearInterval(timer); timer = null; };
  const start = () => { if (timer || hovering || count < 2) return; timer = setInterval(() => show(index + 1), INTERVAL); };
  const restart = () => { stop(); start(); };

  dots.forEach((d, k) => d.addEventListener('click', () => { show(k); restart(); }));
  root.addEventListener('mouseenter', () => { hovering = true; stop(); });
  root.addEventListener('mouseleave', () => { hovering = false; start(); });

  // swipe (touch or drag) without triggering the slide link
  let startX = null, moved = false;
  root.addEventListener('pointerdown', (e) => { startX = e.clientX; moved = false; });
  root.addEventListener('pointerup', (e) => {
    if (startX === null) return;
    const dx = e.clientX - startX;
    startX = null;
    if (Math.abs(dx) > 45) { moved = true; show(index + (dx < 0 ? 1 : -1)); restart(); }
  });
  root.addEventListener('click', (e) => { if (moved) { e.preventDefault(); moved = false; } }, true);

  // keep the loop quiet while the tab is in the background
  document.addEventListener('visibilitychange', () => { document.hidden ? stop() : start(); });

  show(0);
  start();
});

// Smoother loading: decode images off the main thread and lazy-load anything below the first screen
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('img').forEach((img, i) => {
    if (!img.hasAttribute('decoding')) img.decoding = 'async';
    if (!img.hasAttribute('loading') && i > 3) img.loading = 'lazy';
  });
});

// ---------- Mobile menu: account links, login/logout row, badge, outside-tap and Esc to close ----------
function mobileAuthAction() {
  if (typeof isSignedIn === 'function' && isSignedIn()) { signOut(); }
  else if (typeof openLoginModal === 'function') { openLoginModal(); }
  else { window.location.href = 'index.html?login=1'; }
}
document.addEventListener('DOMContentLoaded', () => {
  const btn = document.querySelector('.mobile-drawer [data-auth]');
  if (btn && typeof isSignedIn === 'function' && isSignedIn()) btn.textContent = 'Log out';
  let count = 0;
  try { count = (JSON.parse(localStorage.getItem('suga_cart') || '[]') || []).reduce((n, i) => n + (i.qty || 1), 0); } catch (e) { count = 0; }
  document.querySelectorAll('[data-cart-badge]').forEach((b) => { if (count > 0) { b.textContent = count; b.hidden = false; } });
  document.addEventListener('click', (e) => {
    if (!mobileDrawer || !mobileDrawer.classList.contains('open')) return;
    if (e.target.closest('#mobile-drawer') || e.target.closest('#btn-mobile-menu')) return;
    closeMobileMenu();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMobileMenu(); });
});


// ---------- Running words bar: always scrolls (JS-driven, so a device animation setting cannot freeze it) ----------
document.addEventListener('DOMContentLoaded', () => {
  const track = document.querySelector('.ticker-track');
  const group = track && track.querySelector('.ticker-group');
  if (!track || !group) return;
  track.style.animation = 'none';
  track.style.willChange = 'transform';
  const SPEED = 55; // pixels per second
  let x = 0, last = 0, paused = false;
  const canHover = window.matchMedia && window.matchMedia('(hover: hover)').matches;
  if (canHover) {
    track.parentElement.addEventListener('mouseenter', () => { paused = true; });
    track.parentElement.addEventListener('mouseleave', () => { paused = false; });
  }
  function frame(t) {
    if (!last) last = t;
    const dt = Math.min(0.1, (t - last) / 1000);
    last = t;
    if (!paused) {
      const w = group.getBoundingClientRect().width;
      x -= SPEED * dt;
      if (w > 0 && x <= -w) x += w;
      track.style.transform = 'translate3d(' + x.toFixed(2) + 'px,0,0)';
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
});


// ---------- Pathway videos: play while on screen, pause when off screen ----------
document.addEventListener('DOMContentLoaded', () => {
  const vids = document.querySelectorAll('.cp-video video');
  if (!vids.length) return;
  vids.forEach((v) => { v.muted = true; v.setAttribute('playsinline', ''); });
  if (!('IntersectionObserver' in window)) { vids.forEach((v) => v.play().catch(() => {})); return; }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) e.target.play().catch(() => {}); else e.target.pause(); });
  }, { threshold: 0.25 });
  vids.forEach((v) => io.observe(v));
});


// ---------- Sign-in with a one-time password (demo: no SMS is sent, any 6 digits are accepted) ----------
let otpPhone = '', otpTimerId = null;
function otpEl(id) { return document.getElementById(id); }
function otpShowErr(id, msg) { const e = otpEl(id); if (!e) return; e.textContent = msg || ''; e.hidden = !msg; }
function otpStartTimer() {
  const btn = otpEl('otp-resend'), label = otpEl('otp-timer');
  let left = 30;
  clearInterval(otpTimerId);
  btn.disabled = true; label.textContent = ' in ' + left + 's';
  otpTimerId = setInterval(() => {
    left -= 1;
    if (left <= 0) { clearInterval(otpTimerId); btn.disabled = false; label.textContent = ''; }
    else label.textContent = ' in ' + left + 's';
  }, 1000);
}
function otpSend() {
  const phone = (otpEl('otp-phone').value || '').replace(/\D/g, '');
  if (phone.length !== 10) { otpShowErr('otp-err1', 'Enter your 10-digit mobile number.'); otpEl('otp-phone').focus(); return; }
  otpShowErr('otp-err1', '');
  otpPhone = phone;
  otpEl('otp-sent-to').textContent = '+91 ' + phone.slice(0, 5) + ' ' + phone.slice(5);
  otpEl('otp-step1').hidden = true; otpEl('otp-step2').hidden = false;
  otpEl('otp-code').value = ''; otpShowErr('otp-err2', '');
  otpStartTimer();
  if (typeof showToast === 'function') showToast('OTP sent to +91 ' + phone.slice(0, 2) + '••••••' + phone.slice(-2));
  setTimeout(() => otpEl('otp-code').focus(), 60);
}
function otpResend() { otpStartTimer(); if (typeof showToast === 'function') showToast('A new OTP was sent'); otpEl('otp-code').value = ''; otpEl('otp-code').focus(); }
function otpChange() { clearInterval(otpTimerId); otpEl('otp-step2').hidden = true; otpEl('otp-step1').hidden = false; otpEl('otp-phone').focus(); }
function otpReset() {
  if (!otpEl('otp-step1')) return;
  clearInterval(otpTimerId);
  otpEl('otp-step1').hidden = false; otpEl('otp-step2').hidden = true;
  otpEl('otp-code').value = ''; otpShowErr('otp-err1', ''); otpShowErr('otp-err2', '');
}
function otpSubmit(form) {
  if (otpEl('otp-step2').hidden) { otpSend(); return; }
  const code = (otpEl('otp-code').value || '').replace(/\D/g, '');
  if (code.length !== 6) { otpShowErr('otp-err2', 'Enter the 6-digit code.'); otpEl('otp-code').focus(); return; }
  otpShowErr('otp-err2', '');
  const hidden = document.createElement('input'); hidden.type = 'hidden';
  form.appendChild(hidden);
  completeSignIn('Signed in', form);
  hidden.remove();
  otpReset();
}
document.addEventListener('DOMContentLoaded', () => {
  const phone = otpEl('otp-phone'), code = otpEl('otp-code');
  if (phone) phone.addEventListener('input', () => { phone.value = phone.value.replace(/\D/g, '').slice(0, 10); otpShowErr('otp-err1', ''); });
  if (phone) phone.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); otpSend(); } });
  if (code) code.addEventListener('input', () => { code.value = code.value.replace(/\D/g, '').slice(0, 6); otpShowErr('otp-err2', ''); });
  const origClose = window.closeLoginModal;
  if (typeof origClose === 'function') window.closeLoginModal = function () { origClose.apply(this, arguments); otpReset(); };
});
