/* Alfredo, v5. Four small jobs: the menu, the scroll reveals, the product
   demonstration, and the demo form.

   None of it is required for the page to make sense. With scripting off the
   menu is a plain list, nothing is hidden waiting to be revealed, all three
   stages of the demonstration are on the page at once, and the form posts
   the ordinary way. Every tab role and every hidden attribute below is added
   here rather than written into the markup, which is why that is true. */
(function () {
  'use strict';

  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ------------------------------------------------------------- menu --
     The button owns the open state and aria-expanded is set in the same
     place, so the two cannot disagree. Escape closes it and gives the focus
     back to the button, which is where the reader was. */
  var toggle = document.getElementById('navToggle');
  var links = document.getElementById('navLinks');
  if (toggle && links) {
    var setOpen = function (open) {
      links.classList.toggle('open', open);
      toggle.setAttribute('aria-expanded', String(open));
    };
    toggle.addEventListener('click', function () {
      setOpen(!links.classList.contains('open'));
    });
    links.addEventListener('click', function (e) {
      if (e.target.closest('a')) setOpen(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && links.classList.contains('open')) {
        setOpen(false);
        toggle.focus();
      }
    });
    window.addEventListener('resize', function () {
      if (window.innerWidth > 1000) setOpen(false);
    });
  }

  /* ---------------------------------------------------------- reveals --
     Only the things carrying .reveal, which is the heading that opens each
     editorial moment, the product demonstration and the ledger. Not every
     paragraph, and not every row. Under reduced motion they are simply in. */
  var items = [].slice.call(document.querySelectorAll('.reveal'));
  if (items.length) {
    if (reduce || !('IntersectionObserver' in window)) {
      items.forEach(function (el) { el.classList.add('in'); });
    } else {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('in');
          io.unobserve(entry.target);
        });
        // the moment any part of the block is on screen, which is when
        // its top edge crosses the bottom of the viewport. The old margin
        // held it back until a tenth of it had passed the fold, which on a
        // short block near the end of a page could be never.
      }, { rootMargin: '0px', threshold: 0 });
      items.forEach(function (el) { io.observe(el); });
    }
  }

  /* ------------------------------------------- the product walkthrough --
     A real tablist: arrow keys and Home and End move between the stages,
     one tab is in the tab order at a time, and the panel each one owns is
     named by it. Nothing rotates on its own. */
  [].slice.call(document.querySelectorAll('[data-tabs]')).forEach(function (tabsBox) {
    var tabs = [].slice.call(tabsBox.querySelectorAll('[data-tab]'));
    var panels = tabs.map(function (t) { return document.getElementById(t.getAttribute('data-tab')); });
    if (tabs.length && panels.every(Boolean)) {
      tabsBox.setAttribute('role', 'tablist');
      if (!tabsBox.getAttribute('aria-labelledby')) {
        tabsBox.setAttribute('aria-label', tabsBox.getAttribute('data-tabs') || 'Tabs');
      }

      var select = function (i, moveFocus) {
        tabs.forEach(function (tab, n) {
          var on = n === i;
          tab.setAttribute('aria-selected', String(on));
          tab.setAttribute('tabindex', on ? '0' : '-1');
          panels[n].hidden = !on;
        });
        if (moveFocus) tabs[i].focus();
      };

      tabs.forEach(function (tab, i) {
        tab.setAttribute('role', 'tab');
        tab.setAttribute('id', 'tab-' + tab.getAttribute('data-tab'));
        tab.setAttribute('aria-controls', tab.getAttribute('data-tab'));
        panels[i].setAttribute('role', 'tabpanel');
        panels[i].setAttribute('aria-labelledby', 'tab-' + tab.getAttribute('data-tab'));
        panels[i].setAttribute('tabindex', '0');

        tab.addEventListener('click', function () { select(i, false); });
        tab.addEventListener('keydown', function (e) {
          var to = null;
          if (e.key === 'ArrowRight' || e.key === 'ArrowDown') to = (i + 1) % tabs.length;
          if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') to = (i - 1 + tabs.length) % tabs.length;
          if (e.key === 'Home') to = 0;
          if (e.key === 'End') to = tabs.length - 1;
          if (to === null) return;
          e.preventDefault();
          select(to, true);
        });
      });

      select(0, false);
    }
  });

  /* ------------------------------------------------------------- form --
     Unchanged from v4: same endpoint, same field names, same messages.
     Validation is the browser's, and this only decides when to show it. */
  var form = document.getElementById('demoForm');
  if (form) {
    var status = document.getElementById('formStatus');
    var submit = form.querySelector('[type="submit"]');
    var showError = function (field) {
      var msg = document.getElementById(field.name + 'Error');
      if (!msg) return;
      msg.textContent = field.validity.valueMissing
        ? msg.getAttribute('data-missing')
        : msg.getAttribute('data-invalid');
      msg.hidden = false;
      field.setAttribute('aria-invalid', 'true');
    };
    var clearError = function (field) {
      var msg = document.getElementById(field.name + 'Error');
      if (msg) msg.hidden = true;
      field.removeAttribute('aria-invalid');
    };
    [].forEach.call(form.elements, function (field) {
      if (!field.name || field.type === 'hidden') return;
      field.addEventListener('invalid', function (e) { e.preventDefault(); showError(field); });
      field.addEventListener('input', function () { if (field.checkValidity()) clearError(field); });
      field.addEventListener('change', function () { if (field.checkValidity()) clearError(field); });
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!form.checkValidity()) {
        form.reportValidity();
        var first = form.querySelector('[aria-invalid="true"], :invalid');
        if (first && first.focus) first.focus();
        return;
      }
      status.className = 'form-status working';
      status.textContent = 'Sending your request.';
      submit.disabled = true;
      fetch(form.action, {
        method: 'POST',
        body: new FormData(form),
        headers: { Accept: 'application/json' }
      }).then(function (res) {
        return res.json().then(function (data) { return { ok: res.ok && data.success, data: data }; });
      }).then(function (out) {
        if (!out.ok) throw new Error('rejected');
        form.hidden = true;
        status.className = 'form-status good';
        status.innerHTML = 'Thank you. Your request is with us, and we will reply within one business day.';
      }).catch(function () {
        status.className = 'form-status bad';
        status.innerHTML = 'That did not go through. Please email ' +
          '<a class="textlink" href="mailto:contact@bakinginsightsai.com">contact@bakinginsightsai.com</a>' +
          ' and we will pick it up from there.';
      }).then(function () {
        submit.disabled = false;
      });
    });
  }


  /* The v9 blocks below keep their own scope. This file is one function,
     every name in it is a var, and a var declared later in the file
     reassigns the same binding: the demonstration further down declares
     its own `panel`, which left this one holding null by the time anyone
     pressed Try this. Names like show, step, at and cases collide the same
     way. A closure of their own is cheaper than renaming twenty things. */
  (function () {
  /* ----------------------------------------------- the Action Center --
     The home page is the product. Eight sections in a frame, five
     suggestions that open in place, and a decision the visitor makes:
     try it, choose a date, see the answer.

     Every word is in the markup already. This only hides, shows and
     swaps aria state, so the frame is the same height before and after
     the script runs and nothing on the page can move.

     The first card pulses, three times, to say it can be tapped. It
     stops at the first sign of a visitor, and it never runs under
     reduced motion. It never opens a card. */
  var frame = document.getElementById('actionCenter');
  if (frame) {
    var nav = document.getElementById('appNav');
    var tabs = [].slice.call(nav.querySelectorAll('.appnav-btn'));
    var panels = [].slice.call(frame.querySelectorAll('.apppanel'));
    var heads = [].slice.call(frame.querySelectorAll('.acard-head'));
    var status = document.getElementById('appStatus');

    var say = function (words) { if (status) { status.textContent = words; } };

    /* Which step of an opened card is showing. The card keeps all three
       in the markup; only one is ever not hidden. */
    var showStep = function (body, which) {
      [].slice.call(body.querySelectorAll('.acard-step')).forEach(function (s) {
        s.hidden = s.getAttribute('data-step') !== which;
      });
    };

    var closeCard = function (head) {
      var body = document.getElementById(head.getAttribute('aria-controls'));
      head.setAttribute('aria-expanded', 'false');
      body.hidden = true;
      showStep(body, 'detail');
    };

    var openCard = function (head) {
      heads.forEach(function (other) { if (other !== head) { closeCard(other); } });
      var body = document.getElementById(head.getAttribute('aria-controls'));
      var open = head.getAttribute('aria-expanded') === 'true';
      if (open) { closeCard(head); say(''); return; }
      head.setAttribute('aria-expanded', 'true');
      body.hidden = false;
      showStep(body, 'detail');
      say(head.querySelector('.acard-title').textContent + ', open');
    };

    heads.forEach(function (head) {
      head.addEventListener('click', function () { openCard(head); });
    });

    /* Try this, the date, and the answer. The date field is required and
       the suggested one is worked out from today, so the field never
       offers a date in the past and no line on this site names a period
       as the rule. */
    [].slice.call(frame.querySelectorAll('[data-try]')).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var n = btn.getAttribute('data-try');
        var body = document.getElementById('acard-' + n + '-body');
        var date = document.getElementById('adate-' + n);
        var today = new Date();
        var soon = new Date();
        soon.setDate(soon.getDate() + 21);
        date.min = today.toISOString().slice(0, 10);
        if (!date.value) { date.value = soon.toISOString().slice(0, 10); }
        showStep(body, 'date');
        date.focus();
        say(body.querySelector('.acard-sub').textContent);
      });
    });

    [].slice.call(frame.querySelectorAll('[data-skip]')).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var n = btn.getAttribute('data-skip');
        var body = document.getElementById('acard-' + n + '-body');
        var date = document.getElementById('adate-' + n);
        if (!date.value) {
          date.setCustomValidity(frame.getAttribute('data-missing') || 'Please choose a date.');
          if (date.reportValidity) { date.reportValidity(); }
          date.focus();
          return;
        }
        date.setCustomValidity('');
        /* The month is written out, because 12/01 is two different days
           depending on who is reading it. */
        var parts = date.value.split('-');
        var months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        var when = months[parseInt(parts[1], 10) - 1] + ' ' + parseInt(parts[2], 10);
        var slot = body.querySelector('[data-when="' + n + '"]');
        if (slot) { slot.textContent = when; }
        showStep(body, 'answer');
        say(body.querySelector('.acard-answer').textContent);
      });
    });

    frame.addEventListener('input', function (e) {
      if (e.target && e.target.classList.contains('acard-date')) {
        e.target.setCustomValidity('');
      }
    });

    /* The eight sections. One panel is shown at a time, the arrow keys
       move between the tabs in both directions because the strip is a
       row on a phone and a column on a laptop, and Home and End jump to
       the ends. Nothing rotates on its own. */
    var pick = function (i, moveFocus) {
      var key = tabs[i].getAttribute('data-key');
      tabs.forEach(function (t, n) {
        var on = n === i;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        if (on && moveFocus) { t.focus(); }
      });
      panels.forEach(function (pane) {
        pane.hidden = pane.id !== 'panel-' + key;
      });
      if (key !== 'week') { heads.forEach(closeCard); }
      say(tabs[i].textContent);
    };

    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { pick(i, false); });
      t.addEventListener('keydown', function (e) {
        var next = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { next = (i + 1) % tabs.length; }
        if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { next = (i + tabs.length - 1) % tabs.length; }
        if (e.key === 'Home') { next = 0; }
        if (e.key === 'End') { next = tabs.length - 1; }
        if (next !== null) { e.preventDefault(); pick(next, true); }
      });
    });

    [].slice.call(frame.querySelectorAll('[data-back]')).forEach(function (btn) {
      btn.addEventListener('click', function () { pick(0, true); });
    });

    /* The pulse. Three times, on the first card, starting a moment after
       the page settles, and only to say the card can be tapped. Any sign
       of a visitor ends it, and reduced motion means it never starts. */
    if (!reduce) {
      var first = heads[0];
      var stopPulse = function () {
        if (first) { first.classList.remove('is-pulsing'); }
        ['pointerdown', 'keydown', 'focusin', 'touchstart'].forEach(function (ev) {
          document.removeEventListener(ev, stopPulse, true);
        });
      };
      window.setTimeout(function () {
        if (!first) { return; }
        // nothing animates off screen: if the visitor has already
        // scrolled past the frame, there is nothing to point at
        var box = first.getBoundingClientRect();
        if (box.bottom <= 0 || box.top >= window.innerHeight) { return; }
        first.classList.add('is-pulsing');
        ['pointerdown', 'keydown', 'focusin', 'touchstart'].forEach(function (ev) {
          document.addEventListener(ev, stopPulse, true);
        });
        first.addEventListener('animationend', stopPulse);
      }, 1200);
    }
  }


  /* ------------------------------------------------------- the glow --
     The ember animates only while its own section is on screen, and
     stops when the tab is hidden. Under reduced motion it never runs:
     the stylesheet has already put every disc in its final place.

     The arrivals that used to live here went with the sections they
     staggered. Nothing on the home page waits its turn any more: the
     Action Center is there at first paint, which is the point of it. */
  var glowing = [].slice.call(document.querySelectorAll('.intro-surface, .founding-block, .closing-band'));
  if (glowing.length && !reduce && 'IntersectionObserver' in window) {
    var ambient = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        e.target.classList.toggle('is-glowing', e.isIntersecting && !document.hidden);
      });
    }, { threshold: 0.03 });
    glowing.forEach(function (el) { ambient.observe(el); });
    document.addEventListener('visibilitychange', function () {
      glowing.forEach(function (el) {
        if (document.hidden) { el.classList.remove('is-glowing'); return; }
        var r = el.getBoundingClientRect();
        el.classList.toggle('is-glowing', r.bottom > 0 && r.top < window.innerHeight);
      });
    });
  } else {
    glowing.forEach(function (el) { el.classList.add('is-glowing'); });
  }
  }());

})();
