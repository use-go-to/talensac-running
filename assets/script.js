/* Talensac Running – comportements du site public (aucune dépendance) */
(function () {
  'use strict';
  document.documentElement.classList.add('js');
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
  var DAYS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
  var pad = function (n) { return String(n).padStart(2, '0'); };

  /* ---- menu mobile ---- */
  var burger = $('.burger'), menu = $('#menu');
  function closeMenu() { burger.setAttribute('aria-expanded', 'false'); menu.classList.remove('open'); document.body.style.overflow = ''; }
  if (burger && menu) {
    burger.onclick = function () {
      var o = burger.getAttribute('aria-expanded') === 'false';
      burger.setAttribute('aria-expanded', o); menu.classList.toggle('open', o); document.body.style.overflow = o ? 'hidden' : '';
    };
    $$('#menu a').forEach(function (a) { a.addEventListener('click', closeMenu); });
    addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenu(); });
  }

  /* ---- barre de progression ---- */
  var bar = $('#bar');
  function progress() { var h = document.documentElement; bar.style.transform = 'scaleX(' + (scrollY / ((h.scrollHeight - innerHeight) || 1)) + ')'; }
  if (bar) { addEventListener('scroll', progress, { passive: true }); progress(); }

  /* ---- compteurs animés ---- */
  function count(b) {
    var n = +b.dataset.n, t = reduce ? 1 : 1400, s = performance.now();
    (function f(now) {
      var p = Math.min((now - s) / t, 1);
      b.textContent = Math.round(n * (1 - Math.pow(1 - p, 4))).toLocaleString('fr-FR');
      if (p < 1) requestAnimationFrame(f);
    })(s);
  }
  var nums = $$('b[data-n]');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { count(e.target); io.unobserve(e.target); } });
    }, { threshold: .4 });
    nums.forEach(function (n) { io.observe(n); });
  } else nums.forEach(count);

  /* ---- prochaine séance ---- */
  var data = {}; try { data = JSON.parse($('#tr-data').textContent); } catch (e) { }
  var sessions = data.sessions || [];
  function next() {
    if (!sessions.length) return;
    var cards = $$('.day'), now = new Date(), best = null, bd = 1e15, bi = -1;
    sessions.forEach(function (s, i) {
      var t = new Date(now); t.setHours(s[1], s[2], 0, 0);
      var a = (s[0] - now.getDay() + 7) % 7; if (a === 0 && t <= now) a = 7;
      t.setDate(t.getDate() + a);
      if (t - now < bd) { bd = t - now; best = t; bi = i; }
    });
    cards.forEach(function (c, i) { c.classList.toggle('on', i === bi); });
    var l = $('#nextLabel');
    if (l && best) {
      var j = Math.floor(bd / 864e5), h = Math.floor(bd / 36e5) % 24, m = Math.floor(bd / 6e4) % 60;
      l.textContent = DAYS[best.getDay()] + ' à ' + best.getHours() + 'h' + pad(best.getMinutes());
      $('#nextCount').textContent = 'dans ' + (j ? j + ' j ' : '') + h + ' h ' + pad(m) + ' min';
    }
  }
  next(); setInterval(next, 30000);

  /* ---- filtres (actualités, événements) ---- */
  function localISO() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  var today = localISO();
  var evAll = $('.ev[data-all]'), evHome = $('.ev[data-home]');
  var evs = $$('.ev li[data-date]');
  evs.forEach(function (l) { l.classList.toggle('past', l.dataset.date < today); });

  if (evHome) {
    var n = +evHome.dataset.count || 3;
    var up = evs.filter(function (l) { return !l.classList.contains('past'); });
    var pick = up.slice(0, n);
    if (pick.length < n) pick = evs.slice(Math.max(0, evs.length - n));
    evs.forEach(function (l) { l.hidden = pick.indexOf(l) < 0; });
  }
  if (evAll) {
    var sec = evAll.closest('section'), past = $('#showPast'), empty = $('#evEmpty');
    if (!evs.some(function (l) { return !l.classList.contains('past'); }) && past) past.checked = true;
    var apply = function () {
      var cat = sec.dataset.cat || '*', vis = 0;
      evs.forEach(function (l) {
        var hide = (!(past && past.checked) && l.classList.contains('past')) || (cat !== '*' && l.dataset.t !== cat);
        l.hidden = hide; if (!hide) vis++;
      });
      if (empty) empty.hidden = vis > 0 || !evs.length;
    };
    if (past) past.onchange = apply;
    sec.addEventListener('filter', apply); apply();
  }
  $$('.chips').forEach(function (c) {
    var sec = c.closest('section');
    $$('button', c).forEach(function (b) {
      b.onclick = function () {
        $$('button', c).forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
        sec.dataset.cat = b.dataset.f;
        if (!sec.querySelector('.ev[data-all]')) {
          $$('[data-t]', sec).forEach(function (it) { it.hidden = b.dataset.f !== '*' && it.dataset.t !== b.dataset.f; });
        }
        sec.dispatchEvent(new Event('filter'));
      };
    });
  });

  /* ---- ajouter à l'agenda (.ics) ---- */
  $$('.ics').forEach(function (b) {
    b.onclick = function () {
      var p = b.dataset.ics.split('|'), d = p[0].replace(/-/g, ''), dt = new Date(p[0] + 'T12:00:00');
      dt.setDate(dt.getDate() + 1);
      var end = dt.getFullYear() + pad(dt.getMonth() + 1) + pad(dt.getDate());
      var esc = function (s) { return String(s || '').replace(/([,;\\])/g, '\\$1'); };
      var ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Talensac Running//FR', 'BEGIN:VEVENT',
        'UID:' + d + '-' + Math.abs(hash(p[1])) + '@talensac-running', 'DTSTAMP:' + d + 'T000000Z',
        'DTSTART;VALUE=DATE:' + d, 'DTEND;VALUE=DATE:' + end, 'SUMMARY:' + esc(p[1]), 'LOCATION:' + esc(p[2]), 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); a.download = 'evenement.ics';
      document.body.appendChild(a); a.click(); a.remove(); say('Événement prêt à ajouter à votre agenda');
    };
  });
  function hash(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }

  /* ---- message temporaire ---- */
  var toast = $('#toast'), tt;
  function say(t) { if (!toast) return; toast.textContent = t; toast.classList.add('show'); clearTimeout(tt); tt = setTimeout(function () { toast.classList.remove('show'); }, 2600); }

  /* ---- copier le numéro ---- */
  $$('[data-copy]').forEach(function (b) {
    b.onclick = function () {
      var v = b.dataset.copy;
      (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(function () { say('Numéro copié'); }, function () { say(v); });
    };
  });

  /* ---- formulaire de contact ---- */
  var f = $('#contactForm');
  if (f) f.onsubmit = function (ev) {
    ev.preventDefault();
    var ok = true, ok$ = $('.ok', f);
    $$('[required]', f).forEach(function (i) {
      var bad = !i.value.trim() || (i.type === 'email' && !/^\S+@\S+\.\S+$/.test(i.value));
      i.classList.toggle('err', bad); if (bad) ok = false;
    });
    if (!ok) { ok$.hidden = false; ok$.className = 'ok bad'; ok$.textContent = 'Merci de remplir votre nom, une adresse e-mail valide et votre message.'; return; }
    var body = {}; new FormData(f).forEach(function (v, k) { body[k] = v; });
    var btn = $('button[type=submit]', f); btn.disabled = true;
    fetch('api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function () {
        $$('input,select,textarea', f).forEach(function (x) { x.disabled = true; });
        ok$.hidden = false; ok$.className = 'ok'; ok$.textContent = f.dataset.ok || 'Merci ! Votre message a bien été envoyé.'; ok$.focus();
      })
      .catch(function () {
        btn.disabled = false; ok$.hidden = false; ok$.className = 'ok bad';
        if (f.dataset.mail) {
          location.href = 'mailto:' + f.dataset.mail + '?subject=' + encodeURIComponent(body.subject || 'Contact') + '&body=' + encodeURIComponent(body.message + '\n\n' + body.name + ' – ' + body.email);
          ok$.textContent = 'Votre messagerie s\'ouvre pour envoyer le message.';
        } else ok$.textContent = 'L\'envoi n\'a pas fonctionné. Vous pouvez nous appeler ou réessayer plus tard.';
      });
  };

  /* ---- aperçu du tableau de bord : réappliquer après une mise à jour sur place ---- */
  window.trRefresh = function () {
    if (!document.documentElement.classList.contains('pv')) return;
    $$('b[data-n]').forEach(function (b) { b.textContent = (+b.dataset.n).toLocaleString('fr-FR'); });
    try { sessions = JSON.parse($('#tr-data').textContent).sessions || sessions; } catch (e) { }
    next();
    var list = $$('.ev li[data-date]');
    list.forEach(function (l) { l.classList.toggle('past', l.dataset.date < today); });
    var home = $('.ev[data-home]');
    if (home) {
      var all = $$('li[data-date]', home), count = +home.dataset.count || 3;
      var pick = all.filter(function (l) { return !l.classList.contains('past'); }).slice(0, count);
      if (pick.length < count) pick = all.slice(Math.max(0, all.length - count));
      all.forEach(function (l) { l.hidden = pick.indexOf(l) < 0; });
    }
    var every = $('.ev[data-all]');
    if (every) {
      var box = $('#showPast'), cat = every.closest('section').dataset.cat || '*';
      $$('li[data-date]', every).forEach(function (l) {
        l.hidden = (!(box && box.checked) && l.classList.contains('past')) || (cat !== '*' && l.dataset.t !== cat);
      });
    }
  };

  /* ---- visionneuse de photos ---- */
  var lb, items = [], idx = 0, startX = 0;
  function build() {
    lb = document.createElement('div'); lb.id = 'lb'; lb.setAttribute('role', 'dialog'); lb.setAttribute('aria-modal', 'true'); lb.setAttribute('aria-label', 'Visionneuse de photos');
    lb.innerHTML = '<span class="ct"></span><button class="x" aria-label="Fermer">&times;</button><button class="pv" aria-label="Photo précédente">&#8249;</button><img alt=""><p></p><button class="nx" aria-label="Photo suivante">&#8250;</button>';
    document.body.appendChild(lb);
    $('.x', lb).onclick = close; $('.pv', lb).onclick = function () { go(-1); }; $('.nx', lb).onclick = function () { go(1); };
    lb.addEventListener('click', function (e) { if (e.target === lb) close(); });
    lb.addEventListener('touchstart', function (e) { startX = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener('touchend', function (e) { var d = e.changedTouches[0].clientX - startX; if (Math.abs(d) > 50) go(d < 0 ? 1 : -1); });
    addEventListener('keydown', function (e) {
      if (!lb.classList.contains('open')) return;
      if (e.key === 'Escape') close(); if (e.key === 'ArrowLeft') go(-1); if (e.key === 'ArrowRight') go(1);
    });
  }
  function show() {
    var a = items[idx]; $('img', lb).src = a.href; $('img', lb).alt = a.dataset.cap || '';
    $('p', lb).textContent = a.dataset.cap || ''; $('.ct', lb).textContent = (idx + 1) + ' / ' + items.length;
    var many = items.length > 1; $('.pv', lb).hidden = $('.nx', lb).hidden = !many;
  }
  function go(d) { idx = (idx + d + items.length) % items.length; show(); }
  function close() { lb.classList.remove('open'); document.body.style.overflow = ''; if (lb.opener) lb.opener.focus(); }
  $$('[data-lightbox]').forEach(function (g) {
    $$('a.gi', g).forEach(function (a, i, all) {
      a.addEventListener('click', function (e) {
        e.preventDefault(); if (!lb) build();
        items = all; idx = i; lb.opener = a; show(); lb.classList.add('open'); document.body.style.overflow = 'hidden'; $('.x', lb).focus();
      });
    });
  });
})();
