// Nexora - interactions
(function () {
  'use strict';

  // Sticky nav state
  var nav = document.getElementById('nav');
  function onScroll() {
    if (window.scrollY > 40) nav.classList.add('scrolled');
    else nav.classList.remove('scrolled');
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // Mobile menu
  var menuBtn = document.getElementById('menuBtn');
  var navLinks = document.getElementById('navLinks');
  menuBtn.addEventListener('click', function () {
    navLinks.classList.toggle('open');
  });
  navLinks.addEventListener('click', function (e) {
    if (e.target.tagName === 'A') navLinks.classList.remove('open');
  });

  // Reveal on scroll
  var revealObserver = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (en.isIntersecting) {
        en.target.classList.add('visible');
        revealObserver.unobserve(en.target);
      }
    });
  }, { threshold: 0.12 });
  document.querySelectorAll('.reveal').forEach(function (el) { revealObserver.observe(el); });

  // Count-up numbers
  function countUp(el) {
    var target = parseInt(el.getAttribute('data-target'), 10);
    var suffix = el.getAttribute('data-suffix') || '';
    var dur = 1600, start = null;
    function step(ts) {
      if (!start) start = ts;
      var p = Math.min((ts - start) / dur, 1);
      var val = Math.floor(target * (1 - Math.pow(1 - p, 3)));
      el.textContent = val.toLocaleString('en-US') + (p === 1 ? suffix : '');
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  var counterObserver = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (en.isIntersecting) {
        countUp(en.target);
        counterObserver.unobserve(en.target);
      }
    });
  }, { threshold: 0.4 });
  document.querySelectorAll('.counter .num[data-target]').forEach(function (el) { counterObserver.observe(el); });

  // Progress bars
  var barObserver = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (en.isIntersecting) {
        var span = en.target.querySelector('span');
        if (span) span.style.width = span.getAttribute('data-w') + '%';
        barObserver.unobserve(en.target);
      }
    });
  }, { threshold: 0.4 });
  document.querySelectorAll('.progress').forEach(function (el) { barObserver.observe(el); });

  // Library tabs
  var libTabs = document.getElementById('libTabs');
  if (libTabs) {
    libTabs.addEventListener('click', function (e) {
      var btn = e.target.closest('.tab');
      if (!btn) return;
      libTabs.querySelectorAll('.tab').forEach(function (t) { t.classList.remove('active'); });
      btn.classList.add('active');
      var which = btn.getAttribute('data-tab');
      document.getElementById('lib-books').style.display = which === 'books' ? '' : 'none';
      document.getElementById('lib-soon').style.display = which === 'books' ? 'none' : '';
    });
  }

  // Roadmap year tabs
  var yearTabs = document.getElementById('yearTabs');
  if (yearTabs) {
    yearTabs.addEventListener('click', function (e) {
      var btn = e.target.closest('.year-tab');
      if (!btn) return;
      yearTabs.querySelectorAll('.year-tab').forEach(function (t) { t.classList.remove('active'); });
      btn.classList.add('active');
      var y = btn.getAttribute('data-year');
      ['1', '2', '3'].forEach(function (n) {
        document.getElementById('year-' + n).style.display = n === y ? '' : 'none';
      });
    });
  }

  // Jobs search (front-end filter)
  var jobSearch = document.getElementById('jobSearch');
  if (jobSearch) {
    jobSearch.addEventListener('input', function () {
      var q = jobSearch.value.trim().toLowerCase();
      document.querySelectorAll('#jobsGrid .job-card').forEach(function (card) {
        card.style.display = !q || card.textContent.toLowerCase().indexOf(q) !== -1 ? '' : 'none';
      });
    });
  }

  // Contact form (front-end only)
  var form = document.getElementById('contactForm');
  if (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      document.getElementById('formSuccess').style.display = 'block';
      form.reset();
    });
  }

  // Newsletter (front-end only)
  var news = document.getElementById('newsForm');
  if (news) {
    news.addEventListener('submit', function (e) {
      e.preventDefault();
      var input = news.querySelector('input');
      input.value = '';
      input.placeholder = 'النموذج غير متصل بخدمة إرسال';
    });
  }
})();
