/* The Action Center, as a React island.

   This is the only island on the site. Everything else, on every page,
   is server HTML driven by the shared alfredo.js, which this file
   replaces for one block and one block only.

   Two rules shape all of it.

   The server HTML has to be the finished first screen. React renders
   this on the server with the first suggestion open, the newest card
   holding its space and every word in place, so a visitor reads and
   uses it before a line of JavaScript arrives. Nothing starts at
   opacity 0 and the h1 is not in here at all: it is the LCP element and
   nothing animates it.

   The ids, class names, data attributes and ARIA are the ones the site
   has today, to the letter. Nine checks select on them. Not one of
   those checks was edited to fit this component; the component was
   written to fit them.                                                */
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MotionConfig, motion, AnimatePresence, useReducedMotion } from 'motion/react';

/* The tokens, as numbers. Nothing above 300ms except the filing flight,
   which the brief sets at 320. */
const T = { press: 0.1, hover: 0.15, expand: 0.2, panel: 0.25, fly: 0.32 };
const EASE = [0.16, 1, 0.3, 1];

/* The load sequence.

   How late the island may take over and still play it, measured from
   the first contentful paint. Later than this and the reader has
   already started on a finished page, and movement then reads as the
   page jumping about rather than as the page arriving.

   Transform only, and nothing carrying text changes opacity. The
   longest path is the fourth card: three staggers of 40ms and then
   300ms of its own, which is 420ms, inside the 600ms the sequence is
   allowed in total. */
const SETTLE_WINDOW = 500;
const SETTLE = { frame: 0.28, card: 0.3, stagger: 0.04 };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const iso = (d) => d.toISOString().slice(0, 10);
const spell = (value) => {
  const p = value.split('-');
  return MONTHS[parseInt(p[1], 10) - 1] + ' ' + parseInt(p[2], 10);
};

/* ------------------------------------------------------- the drawing
   The bars grow once, the first time their card is opened, and stay
   grown for the rest of the visit. scaleX, not width, so nothing is
   laid out twice.

   is-drawn is the same contract as the arrival classes: ember.css holds
   the fills at scaleX(0) without it and checks/rules.js asserts it, so
   the class says the state and Motion draws the movement. */

const Art = memo(function Art({ card, n, drawn }) {
  const reduce = useReducedMotion();
  if (card.art === 'ratio') {
    return (
      <div className={drawn ? 'art art-ratio is-drawn' : 'art art-ratio'} data-art={String(n)}>
        <p className="art-ratio-figure">{card.art_ratio}</p>
        <p className="art-ratio-caption">{card.art_caption}</p>
      </div>
    );
  }
  return (
    <ul className={drawn ? 'art art-bars is-drawn' : 'art art-bars'} data-art={String(n)}>
      {card.art_rows.map((r, i) => (
        <li key={i}>
          <span className="art-name">{r.name}</span>
          <span className="art-figure">{r.figure}</span>
          <span className="art-track">
            <motion.i
              className={`art-fill art-${r.kind}`}
              style={{ width: `${r.width}%`, transformOrigin: 'left center' }}
              initial={false}
              animate={{ scaleX: drawn || reduce ? 1 : 0 }}
              transition={reduce ? { duration: 0 } : { duration: 0.3, ease: EASE }}
            />
          </span>
        </li>
      ))}
    </ul>
  );
});

/* One suggestion.

   Split out and compared prop by prop, because the island used to be a
   single component: every tap re-rendered all five suggestions and all
   five drawings, three times over for a tap that opened one. A card now
   re-renders only when something about THAT card changed, and the four
   values it used to read out of shared objects (its drawing, its date,
   its wording, its answer) are passed in as plain props, since an
   object rebuilt on every render compares unequal and would defeat the
   comparison. */
const Card = memo(function Card({
  c, idx, n, isOpen, last, which, ap, press, reduce, hydrated, newestIn, settle,
  drawnNow, date, whenText, openCard, closeCard, tryIt, skip, again, toRecord, setDate,
}) {
  /* Which body is still growing, kept here rather than in the island.
     It changes twice per open, and from the island those two changes
     re-rendered every other card as well. */
  const [growing, setGrowing] = useState(0);
  /* The same array until settle changes. A fresh [8, 0] on every render
     is a new animation target to Motion, and the card would slide again
     on any tap that re-rendered it. */
  const settleY = useMemo(() => (settle ? [8, 0] : 0), [settle]);
  const grow = reduce || !hydrated ? { duration: 0 } : { duration: T.expand, ease: EASE };
          return (
            <motion.li
              key={n}
              className={last ? 'is-newest' : undefined}
              initial={false}
              animate={last && hydrated && !reduce
                ? { opacity: newestIn ? 1 : 0, y: newestIn ? 0 : 14 }
                : { opacity: 1, y: settleY }}
              transition={last
                ? { duration: 0.32, ease: EASE }
                : { duration: SETTLE.card, ease: EASE, delay: settle ? idx * SETTLE.stagger : 0 }}
              /* The stylesheet has its own version of this arrival, with
                 the same translate and a fade. Two mechanisms on one
                 element is one too many: a CSS transition on transform
                 restarts on every frame Motion writes, which turns a
                 300ms slide into a crawl. Motion owns it, so the CSS
                 transition is switched off here. The opacity above is a
                 constant, not an animation: it holds the card visible
                 against the stylesheet's fade, which is on text. */
              style={{ transition: 'none' }}
            >
              <article className={idx === 0 ? 'acard is-first' : 'acard'} id={`acard-${n}`}>
                <h3 className="acard-h">
                  <motion.button
                    className="acard-head"
                    type="button"
                    aria-expanded={isOpen ? 'true' : 'false'}
                    aria-controls={`acard-${n}-body`}
                    data-card={String(n)}
                    onClick={() => openCard(n, c.title)}
                    {...press}
                  >
                    {/* the space before the tag is written out, as
                        it is in the headline, for the same reason */}
                    <span className="acard-kind">{c.kind}{last && <>{' '}<span className="tag-new">{ap.new_tag}</span></>}</span>
                    <span className="acard-title">{c.title}</span>
                    <span className="acard-chev" aria-hidden="true"></span>
                  </motion.button>
                </h3>
                  {/* The body grows to its height when the card
                      opens. overflow has to be hidden while it is
                      growing, or the content spills out of a box
                      that has not finished opening, and it has to
                      go back to visible the moment it stops: the
                      Try this footer inside is position sticky,
                      and an ancestor with overflow hidden makes a
                      scroll container that pins it to a box which
                      never scrolls. That was the v13 bug, and
                      checks/rules.js still watches for it. */}
                  <motion.div
                    className="acard-body"
                    id={`acard-${n}-body`}
                    hidden={!isOpen}
                    initial={false}
                    animate={{ height: isOpen ? 'auto' : 0 }}
                    transition={grow}
                    onAnimationStart={() => { if (isOpen && !reduce) setGrowing(n); }}
                    onAnimationComplete={() => setGrowing((g) => (g === n ? 0 : g))}
                    style={growing === n ? { overflow: 'hidden' } : (isOpen ? { height: 'auto' } : undefined)}
                  >

                  <div className="acard-step" data-step="detail" hidden={which !== 'detail'}>
                    <Art card={c} n={n} drawn={drawnNow} />

                    {/* Two blocks, in the wording that is already
                        there: what Alfredo noticed, then what to
                        do about it. No sentence is added, lost or
                        rewritten to fill either one. */}
                    <div className="acard-block">
                      <p className="acard-label">{ap.what_label}</p>
                      <p className="acard-text">{c.what}</p>
                      <p className="acard-label">{ap.why_label}</p>
                      <p className="acard-text">{c.why}</p>
                    </div>
                    <div className="acard-block">
                      <p className="acard-label">{ap.do_label}</p>
                      <p className="acard-text acard-do">{c.do}</p>
                    </div>

                    <p className="acard-label">{ap.tags_label}</p>
                    <ul className="acard-tags">
                      {c.tags.map((t, i) => <li key={i}>{t}</li>)}
                    </ul>
                    <div className="acard-actions">
                      <motion.button className="small-button primary" type="button"
                              data-try={String(n)}
                              onClick={() => tryIt(n, ap.date_heading)} {...press}>{ap.try}</motion.button>
                      <motion.button className="small-button" type="button"
                              data-notnow={String(n)}
                              onClick={() => closeCard(n)} {...press}>Not right now</motion.button>
                      <a className="small-button" href={`product.html${c.anchor}`}>{ap.more}</a>
                    </div>
                  </div>

                  <div className="acard-step" data-step="date" hidden={which !== 'date'}>
                    <h4 className="acard-sub">{ap.date_heading}</h4>
                    <label className="acard-datelabel" htmlFor={`adate-${n}`}>{ap.date_label}</label>
                    <input className="acard-date" id={`adate-${n}`} type="date" required
                           min={hydrated ? iso(new Date()) : undefined}
                           value={date}
                           onChange={(e) => {
                             e.target.setCustomValidity('');
                             const v = e.target.value;
                             setDate(n, v);
                           }} />
                    <motion.button className="small-button primary" type="button"
                            data-skip={String(n)}
                            onClick={() => skip(n, c.answer)} {...press}>{ap.date_go}</motion.button>
                    <p className="acard-note">{ap.date_note}</p>
                  </div>

                  <div className="acard-step" data-step="answer" hidden={which !== 'answer'}>
                    {/* One text node, not three. JSX makes a
                        separate node per child, and the parity
                        check reads nodes: "Illustrative example.
                        On" split into two strings and failed. */}
                    <p className="acard-when">
                      {`${ap.answer_label} ${ap.answer_lead} `}
                      <b data-when={String(n)}>{whenText}</b>{ap.answer_tail}</p>
                    <p className={`acard-answer ledger-${c.phase}`}
                       data-action={c.title} data-answer={c.answer} data-phase={c.phase}>{c.answer}</p>
                    <p className="acard-text">{c.result}</p>
                    <div className="acard-actions">
                      <motion.button className="small-button" type="button"
                              data-again={String(n)}
                              onClick={() => again(n)} {...press}>{ap.again}</motion.button>
                      <motion.button className="small-button primary" type="button"
                              data-torecord={String(n)}
                              onClick={() => toRecord(n, c)} {...press}>{ap.to_record}</motion.button>
                    </div>
                  </div>

                </motion.div>
              </article>
            </motion.li>
  );
});

/* One section preview. Only the panel whose tab changed has to re-render. */
/* shown, not tab. Handed the index of the open tab, every panel
   re-renders whenever any tab changes, which is all of them for a tap
   that concerns two. Handed a boolean about itself, only the panel
   going away and the panel arriving re-render. */
const Preview = memo(function Preview({ s, p, i, shown, ap, press, setTab, say, firstName }) {
  return (
        <section key={s.key} className="apppanel" id={`panel-${s.key}`} role="tabpanel"
                 aria-labelledby={`tab-${s.key}`} tabIndex={0} hidden={!shown}>
          <p className="app-label">{p.label}</p>
          <h3 className="app-headline">{p.headline}</h3>
          <div className="app-stats">
            {p.stats.map((st, k) => (
              <div className="app-stat" key={k}>
                <p className="app-stat-name">{st.name}</p>
                <p className="app-stat-figure">{st.figure}</p>
              </div>
            ))}
          </div>
          <p className="app-line">{p.line}</p>
          <div className="acard-actions">
            <a className="small-button" href={`product.html${p.anchor}`}>{ap.more}</a>
            <motion.button className="small-button" type="button" data-back
                    onClick={() => { setTab(0); say(firstName); }} {...press}>{ap.back}</motion.button>
          </div>
        </section>
      );
});

/* The track record. It changes when something is filed, and not on any
   other tap. */
const Record = memo(function Record({ record, filed, shown, ap, press, reduce, recordAnchor, setTab, say, firstName }) {
  return (
            <section className="apppanel" id="panel-record" role="tabpanel"
                     aria-labelledby="tab-record" tabIndex={0} hidden={!shown}>
              <p className="app-label">{record.label}</p>
              <h3 className="app-headline">{record.heading}</h3>
              <div className="ledger-v9" id="homeRecord">
                <AnimatePresence initial={false}>
                  {filed.map((r) => (
                    <motion.div
                      key={`filed-${r.n}`}
                      className={'ledger-row-v9' + (r.lit ? ' is-new is-landed' : '')
                                 + (r.lit === 'settling' ? ' is-settling' : '')}
                      data-new={String(r.n)}
                      layoutId={reduce ? undefined : `trial-${r.n}`}
                      initial={reduce ? false : { opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={reduce ? { duration: 0 } : { duration: T.fly, ease: EASE }}
                    >
                      <span className="ledger-date">{r.date}</span>
                      <span className="ledger-action">{r.action}</span>
                      <span className={`ledger-verdict ${r.phase}`}>{r.answer}</span>
                    </motion.div>
                  ))}
                </AnimatePresence>
                {record.rows.map((r, i) => (
                  <div className="ledger-row-v9" key={i}>
                    <span className="ledger-date">{r.date}</span>
                    <span className="ledger-action">{r.action}</span>
                    <span className={`ledger-verdict ${r.phase}`}>{r.answer}</span>
                  </div>
                ))}
              </div>
              <div className="acard-actions">
                <a className="small-button" href={`product.html${recordAnchor}`}>{ap.more}</a>
                <motion.button className="small-button" type="button" data-back
                        onClick={() => { setTab(0); say(firstName); }} {...press}>{ap.back}</motion.button>
              </div>
            </section>
  );
});

export default function ActionCenter({ ap, record, cards, sections, previews }) {
  const reduce = useReducedMotion();
  const [tab, setTab] = useState(0);
  const [open, setOpen] = useState(1);            // the first card, as today
  const [step, setStep] = useState({});           // card number to detail|date|answer
  const [dates, setDates] = useState({});
  const [when, setWhen] = useState({});
  const [drawn, setDrawn] = useState({ 1: true });
  const [filed, setFiled] = useState([]);
  const [done, setDone] = useState({});
  const [said, setSaid] = useState('');
  const [arrived, setArrived] = useState(false);
  const [newestIn, setNewestIn] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const frameRef = useRef(null);
  const tabRefs = useRef([]);

  const recordAnchor = ap.record_anchor;
  const lastIndex = cards.length - 1;

  /* Hydration is when the motion may start, not before: the server HTML
     is already the finished first screen and must not be animated into
     place a second time. */
  const [settle, setSettle] = useState(false);
  useEffect(() => {
    setHydrated(true);
    /* Once per page load, and only if the island took over soon enough
       after the first paint. matchMedia rather than the hook, because
       the hook can read false on the first render and the decision is
       made here once and never revisited. No paint entry yet means
       hydration beat the first paint, which is as early as it goes. */
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const paint = performance.getEntriesByType('paint')
      .find((e) => e.name === 'first-contentful-paint');
    if (paint && performance.now() - paint.startTime > SETTLE_WINDOW) return;
    setSettle(true);
  }, []);

  /* The newest suggestion arrives a beat after the frame is on screen,
     once. Its space is held from the first paint, so nothing moves. */
  useEffect(() => {
    if (reduce) { setArrived(true); setNewestIn(true); return; }
    const el = frameRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setArrived(true); setNewestIn(true); return; }
    let timer = null;
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        setArrived(true);
        if (timer === null) timer = window.setTimeout(() => setNewestIn(true), 1500);
      });
    }, { threshold: 0.12 });
    io.observe(el);
    return () => { io.disconnect(); if (timer) window.clearTimeout(timer); };
  }, [reduce]);

  /* The ember glow follows the pointer, on pointers only, at low
     strength. Off for touch and off for reduced motion. */
  const glowRef = useRef(null);
  useEffect(() => {
    if (reduce) return;
    if (!window.matchMedia || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const el = frameRef.current;
    const glow = glowRef.current;
    if (!el || !glow) return;
    const move = (e) => {
      const b = el.getBoundingClientRect();
      glow.style.setProperty('--gx', `${((e.clientX - b.left) / b.width) * 100}%`);
      glow.style.setProperty('--gy', `${((e.clientY - b.top) / b.height) * 100}%`);
    };
    el.addEventListener('pointermove', move);
    return () => el.removeEventListener('pointermove', move);
  }, [reduce]);

  const say = useCallback((words) => setSaid(words), []);
  const setDate = useCallback((n, v) => setDates((d) => ({ ...d, [n]: v })), []);
  const tick = useCallback((key) => setDone((d) => (d[key] ? d : { ...d, [key]: true })), []);

  const stepOf = (n) => step[n] || 'detail';

  /* Which card is open, readable synchronously.

     The script this replaces mutated the DOM on click, so a second
     click in the same tick saw the result of the first. React does not:
     both handlers close over the same render's state, and two clicks in
     one task both read the old value. checks/states.js does exactly
     that, closing whatever is open and opening one in a single
     evaluate, and the card ended up shut instead of open. A ref keeps
     the current value where a handler can read it, whatever React has
     got round to rendering. */
  const openRef = useRef(1);
  useEffect(() => { openRef.current = open; }, [open]);

  /* The same trick for the two other values a handler reads rather than
     sets. Reading them as state would put them in the handler's
     dependencies, the handler would be a new function on every change,
     and every memoised card below would re-render because of it: the
     memo would be there and do nothing. The DOM input is the real
     source for a date; this is only the fallback. */
  const datesRef = useRef({});
  useEffect(() => { datesRef.current = dates; }, [dates]);
  const filedRef = useRef([]);
  useEffect(() => { filedRef.current = filed; }, [filed]);

  const openCard = useCallback((n, title) => {
    const current = openRef.current;
    openRef.current = current === n ? 0 : n;
    if (current === n) { setOpen(0); setStep((s) => ({ ...s, [n]: 'detail' })); say(''); return; }
    setOpen(n);
    setStep((s) => ({ ...s, [n]: 'detail' }));
    setDrawn((d) => (d[n] ? d : { ...d, [n]: true }));
    tick('open');
    say(title + ', open');
  }, [tick, say]);

  const closeCard = useCallback((n) => { openRef.current = 0; setOpen(0); setStep((s) => ({ ...s, [n]: 'detail' })); say(''); }, [say]);

  const tryIt = useCallback((n, sub) => {
    const soon = new Date();
    soon.setDate(soon.getDate() + 21);
    setDates((d) => (d[n] ? d : { ...d, [n]: iso(soon) }));
    setStep((s) => ({ ...s, [n]: 'date' }));
    tick('try');
    say(sub);
    window.requestAnimationFrame(() => {
      const el = document.getElementById(`adate-${n}`);
      if (el) el.focus();
    });
  }, [tick, say]);

  const skip = useCallback((n, answer) => {
    const el = document.getElementById(`adate-${n}`);
    const value = (el && el.value) || datesRef.current[n] || '';
    if (!value) {
      if (el) {
        el.setCustomValidity(ap.date_missing || 'Please choose a date.');
        if (el.reportValidity) el.reportValidity();
        el.focus();
      }
      return;
    }
    if (el) el.setCustomValidity('');
    setWhen((w) => ({ ...w, [n]: spell(value) }));
    setStep((s) => ({ ...s, [n]: 'answer' }));
    tick('answer');
    say(answer);
  }, [ap.date_missing, tick, say]);

  const again = useCallback((n) => {
    setStep((s) => ({ ...s, [n]: 'detail' }));
    say('');
    window.requestAnimationFrame(() => {
      const head = document.querySelector(`[data-card="${n}"]`);
      if (head) head.focus();
    });
  }, [say]);

  const toRecord = useCallback((n, card) => {
    if (filedRef.current.some((r) => r.n === n)) { setTab(sections.length - 1); return; }
    setFiled((f) => [{
      n, date: spell(iso(new Date())), action: card.title,
      answer: card.answer, phase: card.phase, lit: 'landed',
    }, ...f]);
    /* The row lands lit and the light goes out over 1.2 seconds, as it
       does today. In two stages, not one: is-settling sets the lit
       colours back to transparent, so a row that gets both classes on
       the same frame has nothing to fade FROM and never lights up at
       all. The site's own script waits two frames between them for
       exactly this reason, and checks/timings.js measured 0ms of fade
       until this did too. */
    const relight = (how) => setFiled((f) => f.map((r) => (r.n === n ? { ...r, lit: how } : r)));
    if (reduce) { relight(false); } else {
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => relight('settling')));
      window.setTimeout(() => relight(false), 1700);
    }
    setTab(sections.length - 1);
    say(card.title + ', added to the track record');
    window.requestAnimationFrame(() => {
      const t = tabRefs.current[sections.length - 1];
      if (t) t.focus();
    });
  }, [reduce, sections.length, say]);

  const onTabKey = (e, i) => {
    let next = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (i + 1) % sections.length;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (i + sections.length - 1) % sections.length;
    if (e.key === 'Home') next = 0;
    if (e.key === 'End') next = sections.length - 1;
    if (next === null) return;
    e.preventDefault();
    setTab(next);
    say(sections[next].name);
    const t = tabRefs.current[next];
    if (t) t.focus();
  };

  /* The three step checklist is in the words column, outside this
     component's tree, because the h1 beside it is the LCP element and
     does not belong inside an island. It is rendered complete and
     unticked on the server, so it reads with no script at all, and the
     ticks are written into it here, which is exactly what alfredo.js
     did. */
  useEffect(() => {
    const guide = document.getElementById('guideSteps');
    if (!guide) return;
    ap.steps.forEach((s) => {
      const li = guide.querySelector(`.guide-step[data-step="${s.key}"]`);
      if (li) {
        if (done[s.key]) li.setAttribute('data-done', 'true');
        else li.removeAttribute('data-done');
      }
    });
    const n = Object.keys(done).length;
    guide.setAttribute('data-done', String(n));
    const list = guide.querySelector('.guide-list');
    const label = guide.querySelector('.guide-label');
    const closing = document.getElementById('guideDone');
    const finished = n >= ap.steps.length;
    if (list) list.hidden = finished;
    if (label) label.hidden = finished;
    if (closing) closing.hidden = !finished;
  }, [done, ap.steps]);

  /* The same object between renders. A fresh one each time compares
     unequal, and every memo below it would re-render for nothing. */
  const press = useMemo(() => (reduce ? {} : { whileTap: { scale: 0.98 }, transition: { duration: T.press } }), [reduce]);

  /* The frame settles from a slight tilt.

     Keyframes, not an initial. initial only applies on mount, and the
     island mounts before it knows whether the sequence may play, so an
     initial is read and thrown away and the frame never tilts: that is
     what went wrong the first time. A two step animate runs whenever
     the target changes, which is once.

     rotateX only. The frame is full of text and the page heading sits
     outside it and does not move at all. */
  const frameMotion = useMemo(() => (reduce || !settle ? {} : {
    animate: { rotateX: [6, 0] },
    transition: { duration: SETTLE.frame, ease: EASE },
  }), [reduce, settle]);

  return (
    <MotionConfig reducedMotion="user">
      {/* is-arrived and is-newest-in are not decoration. ember.css holds
          every card at opacity 0 until is-arrived is on the frame, and
          holds the newest one there until is-newest-in follows; and
          checks/rules.js asserts both. The classes are the contract,
          Motion is only how the movement is drawn, so the stylesheet
          hands over to it rather than fighting it. */}
      <motion.article
        className={`appwin${arrived ? ' is-arrived' : ''}${newestIn ? ' is-newest-in' : ''}`}
        id="actionCenter"
        data-missing={ap.date_missing}
        ref={frameRef}
        style={{ transformPerspective: 1200 }}
        {...frameMotion}
      >
        <i className="app-glow" aria-hidden="true" ref={glowRef}></i>
        <header className="appwin-top">
          <span className="appwin-dots" aria-hidden="true"><i></i><i></i><i></i></span>
          <h2 className="appwin-title">{ap.title}</h2>
          <span className="appwin-updated">
            <i className={reduce ? 'live-dot' : 'live-dot is-beating'} aria-hidden="true"></i>{ap.updated}
          </span>
          <span className="tag-sample">{ap.label}</span>
        </header>

        <div className="appwin-body">
          <div className="appnav" role="tablist" aria-label={ap.nav_label} id="appNav">
            {sections.map((s, i) => (
              <motion.button
                key={s.key}
                className="appnav-btn"
                type="button"
                role="tab"
                id={`tab-${s.key}`}
                aria-controls={`panel-${s.key}`}
                aria-selected={i === tab ? 'true' : 'false'}
                tabIndex={i === tab ? 0 : -1}
                data-key={s.key}
                ref={(el) => { tabRefs.current[i] = el; }}
                onClick={() => { setTab(i); say(s.name); }}
                onKeyDown={(e) => onTabKey(e, i)}
                {...press}
              >{s.name}</motion.button>
            ))}
          </div>

          <div className="appmain">
            <section className="apppanel" id="panel-week" role="tabpanel"
                     aria-labelledby="tab-week" tabIndex={0} hidden={tab !== 0}>
              <ul className="acards">
                {cards.map((c, idx) => {
                  const n = idx + 1;
                  return (
                    <Card key={n} c={c} idx={idx} n={n} isOpen={open === n}
                          last={idx === lastIndex} which={stepOf(n)} ap={ap} press={press}
                          reduce={reduce} hydrated={hydrated} newestIn={newestIn} settle={settle}
                          drawnNow={!!drawn[n]} date={dates[n] || ''} whenText={when[n] || ''}
                          openCard={openCard} closeCard={closeCard} tryIt={tryIt}
                          skip={skip} again={again} toRecord={toRecord} setDate={setDate} />
                  );
                })}
              </ul>
            </section>

            {sections.filter((s) => s.key !== 'week' && s.key !== 'record').map((s) => {
              const p = previews[s.key];
              const i = sections.findIndex((x) => x.key === s.key);
              return (
                <Preview key={s.key} s={s} p={p} i={i} shown={tab === i} ap={ap} press={press}
                         setTab={setTab} say={say} firstName={sections[0].name} />
              );
            })}

            <Record record={record} filed={filed} shown={tab === sections.length - 1}
                    ap={ap} press={press} reduce={reduce} recordAnchor={recordAnchor}
                    setTab={setTab} say={say} firstName={sections[0].name} />
          </div>
        </div>

        <p className="sr-only" id="appStatus" role="status" aria-live="polite">{said}</p>
      </motion.article>
    </MotionConfig>
  );
}
