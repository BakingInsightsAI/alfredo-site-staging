/* This file is generated. Do not edit it.

   It is ../../alfredo.js, the script the current site serves, with one
   block removed: the Action Center, which is a React island in the v14
   preview. Everything else is byte for byte the same code.

   Regenerate with: cd astro && python3.13 tools/script.py
*/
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
  /* ------------------------------------------------- the chapter viewer
     What it does, as eight chapters behind one tablist. The anchors are
     the chapter ids themselves, so a link into this page lands on a real
     element whether this has run or not; when it has, the hash opens the
     chapter it names and the viewer is scrolled to.

     Every chapter's visual does something. All of it is page state. */
  var chFrame = document.getElementById('chapterFrame');
  if (chFrame) {
    var chTabs = [].slice.call(chFrame.querySelectorAll('.chapter-tab'));
    var chapters = [].slice.call(chFrame.querySelectorAll('.chapter'));
    chFrame.setAttribute('data-live', 'true');

    var key_id = function (key) {
      var t = chTabs.filter(function (x) { return x.getAttribute('data-key') === key; })[0];
      return t ? t.getAttribute('data-id') : null;
    };

    var openChapter = function (key, moveFocus, scroll) {
      var found = false;
      chTabs.forEach(function (t, i) {
        var on = t.getAttribute('data-key') === key;
        if (on) { found = true; }
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        if (on && moveFocus) { t.focus(); }
        if (on && t.scrollIntoView) { t.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
      });
      if (!found) { return false; }
      chapters.forEach(function (c) { c.hidden = c.id !== key_id(key); });
      if (scroll) {
        chFrame.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
      }
      return true;
    };

    chTabs.forEach(function (t, i) {
      t.addEventListener('click', function () { openChapter(t.getAttribute('data-key'), false, false); });
      t.addEventListener('keydown', function (e) {
        var next = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { next = (i + 1) % chTabs.length; }
        if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { next = (i + chTabs.length - 1) % chTabs.length; }
        if (e.key === 'Home') { next = 0; }
        if (e.key === 'End') { next = chTabs.length - 1; }
        if (next !== null) { e.preventDefault(); openChapter(chTabs[next].getAttribute('data-key'), true, false); }
      });
    });

    /* A hash names a chapter id, or one of the older anchors, which sit
       inside the chapter their content moved to. */
    var keyForHash = function (hash) {
      var id = (hash || '').replace('#', '');
      if (!id) { return null; }
      var tab = chTabs.filter(function (t) { return t.getAttribute('data-id') === id; })[0];
      if (tab) { return tab.getAttribute('data-key'); }
      var alias = document.getElementById(id);
      if (alias && alias.closest) {
        var chapter = alias.closest('.chapter');
        if (chapter) {
          var owner = chTabs.filter(function (t) { return t.getAttribute('data-id') === chapter.id; })[0];
          if (owner) { return owner.getAttribute('data-key'); }
        }
      }
      return null;
    };
    var fromHash = function (scroll) {
      var key = keyForHash(window.location.hash);
      if (key) { openChapter(key, false, scroll); }
      else { openChapter(chTabs[0].getAttribute('data-key'), false, false); }
    };
    fromHash(!!window.location.hash);
    window.addEventListener('hashchange', function () { fromHash(true); });

    /* The overview tiles above the viewer. They are plain links to the
       chapter ids, which is what makes them work with scripts off, so
       the hash does the opening. One case the hash cannot cover: a tile
       for the chapter that is already showing changes nothing and fires
       no hashchange, so that one is opened here. */
    [].slice.call(document.querySelectorAll('[data-bento]')).forEach(function (tile) {
      tile.addEventListener('click', function () {
        openChapter(tile.getAttribute('data-bento'), false, true);
      });
    });

    /* ------------------------------------------- what each panel does */

    // discounts: a row opens its one line of detail
    [].slice.call(chFrame.querySelectorAll('.itemrow-head')).forEach(function (head) {
      head.addEventListener('click', function () {
        var note = document.getElementById(head.getAttribute('aria-controls'));
        var open = head.getAttribute('aria-expanded') === 'true';
        head.setAttribute('aria-expanded', String(!open));
        note.hidden = open;
      });
    });

    // costs: confirm or dismiss a flag, and the count follows
    var flagList = chFrame.querySelector('[data-flags]');
    if (flagList) {
      var count = chFrame.querySelector('[data-costcount]');
      var confirmedWord = chFrame.querySelector('[data-confirmed-word]').textContent;
      var dismissedWord = chFrame.querySelector('[data-dismissed-word]').textContent;
      var settle = function (flag, word, how) {
        flag.setAttribute('data-settled', how);
        var state = flag.querySelector('[data-state]');
        state.textContent = word;
        state.hidden = false;
        [].slice.call(flag.querySelectorAll('.chip-button')).forEach(function (b) { b.disabled = true; });
        if (count) {
          count.textContent = String(flagList.querySelectorAll('[data-flag]:not([data-settled])').length);
        }
      };
      [].slice.call(flagList.querySelectorAll('[data-confirm]')).forEach(function (b) {
        b.addEventListener('click', function () { settle(b.closest('[data-flag]'), confirmedWord, 'yes'); });
      });
      [].slice.call(flagList.querySelectorAll('[data-dismiss]')).forEach(function (b) {
        b.addEventListener('click', function () { settle(b.closest('[data-flag]'), dismissedWord, 'no'); });
      });
    }

    // guests: show the three rows, with no names on them
    var showWho = chFrame.querySelector('[data-showwho]');
    if (showWho) {
      showWho.addEventListener('click', function () {
        var list = document.getElementById(showWho.getAttribute('aria-controls'));
        var open = showWho.getAttribute('aria-expanded') === 'true';
        showWho.setAttribute('aria-expanded', String(!open));
        list.hidden = open;
        showWho.textContent = open ? showWho.getAttribute('data-show') : showWho.getAttribute('data-hide');
      });
    }

    // reviews: switch what is being compared
    [].slice.call(chFrame.querySelectorAll('[data-pair]')).forEach(function (b) {
      b.addEventListener('click', function () {
        var key = b.getAttribute('data-pair');
        [].slice.call(chFrame.querySelectorAll('[data-pair]')).forEach(function (o) {
          var on = o === b;
          o.setAttribute('aria-pressed', String(on));
          o.classList.toggle('chip-on', on);
        });
        [].slice.call(chFrame.querySelectorAll('[data-pairview]')).forEach(function (v) {
          v.hidden = v.getAttribute('data-pairview') !== key;
        });
      });
    });

    // pairings: show the suggestion this pair would make
    [].slice.call(chFrame.querySelectorAll('[data-suggest]')).forEach(function (b) {
      b.addEventListener('click', function () {
        var made = document.getElementById(b.getAttribute('aria-controls'));
        var open = b.getAttribute('aria-expanded') === 'true';
        b.setAttribute('aria-expanded', String(!open));
        made.hidden = open;
      });
    });

    // menu: feature a row or move it down, and the rows reorder
    var menuRows = chFrame.querySelector('[data-menurows]');
    if (menuRows) {
      var move = function (row, where, word) {
        row.querySelector('[data-menustate]').textContent = word;
        row.setAttribute('data-moved', where);
        if (where === 'up') { menuRows.insertBefore(row, menuRows.firstChild); }
        else { menuRows.appendChild(row); }
      };
      [].slice.call(menuRows.querySelectorAll('[data-feature]')).forEach(function (b) {
        b.addEventListener('click', function () { move(b.closest('[data-menurow]'), 'up', b.getAttribute('data-word')); });
      });
      [].slice.call(menuRows.querySelectorAll('[data-demote]')).forEach(function (b) {
        b.addEventListener('click', function () { move(b.closest('[data-menurow]'), 'down', b.getAttribute('data-word')); });
      });
    }
    var approve = chFrame.querySelector('[data-approve]');
    if (approve) {
      approve.addEventListener('click', function () {
        var state = approve.parentElement.querySelector('[data-state]');
        state.textContent = approve.getAttribute('data-word');
        state.hidden = false;
        approve.disabled = true;
      });
    }
  }


  /* ------------------------------------------------------- the glow --
     The ember animates only while its own section is on screen, and
     stops when the tab is hidden. Under reduced motion it never runs:
     the stylesheet has already put every disc in its final place.

     The arrivals that used to live here went with the sections they
     staggered. Nothing on the home page waits its turn any more: the
     Action Center is there at first paint, which is the point of it. */
  /* Whatever holds a glow is what animates, found from the glow itself
     rather than from a list of class names. The list said .intro-surface,
     which v12 renamed to .hero-split, so the home page's own hero stopped
     animating and nobody noticed: the discs had lost their size rules in
     the same rename and were painting nothing to animate. */
  var glowing = [].slice.call(document.querySelectorAll('.ember-field'))
    .map(function (f) { return f.parentElement; })
    .filter(function (el, i, all) { return el && all.indexOf(el) === i; });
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
