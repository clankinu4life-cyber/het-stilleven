{
  const root = document.documentElement;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  let lang = "nl";
  let lenis = null;
  let splits = []; // SplitText headings still mid-animation; undone before a language switch

  /* ---------- Language (Dutch in the HTML, English in data-en) ---------- */
  $$("[data-en]").forEach((el) => { el.dataset.nl = el.textContent; });
  const say = (el, nl, en) => { el.dataset.nl = nl; el.dataset.en = en; el.textContent = lang === "en" ? en : nl; };
  const langBtn = $("#lang");
  const setLang = (l) => {
    lang = l;
    root.lang = l;
    splits.forEach((sp) => sp.revert()); // put split headings back first, or their words would hide the new text
    splits = [];
    $$("[data-en]").forEach((el) => { el.textContent = l === "en" ? el.dataset.en : el.dataset.nl; });
    paintClock();
    langBtn.textContent = l === "en" ? "NL" : "EN";
    langBtn.title = l === "en" ? "Nederlands" : "English";
    langBtn.setAttribute("aria-label", l === "en" ? "Schakel naar Nederlands" : "Switch to English");
    try { localStorage.setItem("ds-lang", l); } catch (e) { /* private mode: the choice just isn't remembered */ }
    renderBuilder(false);
    if (window.ScrollTrigger) ScrollTrigger.refresh();
  };
  langBtn.addEventListener("click", () => setLang(lang === "nl" ? "en" : "nl"));

  /* ---------- Opening hours (Amsterdam time; minutes from midnight, past 1440 = after midnight) ---------- */
  const OPEN = { 0: [660, 1440], 1: [630, 1440], 2: [630, 1440], 3: [630, 1440], 4: [630, 1440], 5: [630, 1500], 6: [600, 1500] };
  const LUNCH = { 0: [720, 1020], 1: [660, 1020], 2: [660, 1020], 3: [660, 1020], 4: [660, 1020], 5: [660, 1020], 6: [600, 1020] };
  const DINNER = [1020, 1260];
  const amsterdam = () => {
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Amsterdam", weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date());
    const get = (t) => parts.find((p) => p.type === t).value;
    return { day: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday")), min: (+get("hour") % 24) * 60 + +get("minute") };
  };
  const clock = (m, sep) => String(Math.floor((m % 1440) / 60)).padStart(2, "0") + sep + String(m % 60).padStart(2, "0");
  const now = amsterdam();
  const yesterday = (now.day + 6) % 7;
  const openUntil = now.min >= OPEN[now.day][0] && now.min < OPEN[now.day][1] ? OPEN[now.day][1]
    : now.min < OPEN[yesterday][1] - 1440 ? OPEN[yesterday][1] : null;
  const statusEl = $("#status");
  if (openUntil !== null) {
    statusEl.parentElement.classList.add("is-open");
    say(statusEl, `Nu open · tot ${clock(openUntil, ".")} uur`, `Open now · until ${clock(openUntil, ":")}`);
  } else {
    const opensToday = now.min < OPEN[now.day][0];
    const at = OPEN[opensToday ? now.day : (now.day + 1) % 7][0];
    say(statusEl, `Nu gesloten · ${opensToday ? "vandaag" : "morgen"} open vanaf ${clock(at, ".")} uur`, `Closed now · opens ${opensToday ? "today" : "tomorrow"} at ${clock(at, ":")}`);
  }
  $$(".hours tr").forEach((tr) => tr.classList.toggle("is-today", tr.dataset.day.split(" ").includes(String(now.day))));
  const serving = now.min >= LUNCH[now.day][0] && now.min < LUNCH[now.day][1] ? "lunch" : now.min >= DINNER[0] && now.min < DINNER[1] ? "diner" : null;

  /* ---------- Hero clock: the time at the table, from lunch to the last drinks as you scroll ---------- */
  const clockEl = $(".clock-t");
  let clockMin = 660;
  const paintClock = () => { if (clockEl) clockEl.textContent = clock(clockMin, lang === "en" ? ":" : "."); };

  /* ---------- Scrolling helper ---------- */
  const scrollToEl = (el, offset = 0, instant = false) => {
    // The target comes from the browser's own scroll position. After a tab switch the page can get much
    // shorter; Lenis's remembered position is then out of date, and aiming from it sent the page to the
    // top or the bottom instead of the menu. So first bring Lenis back in line with the page, then scroll.
    const top = Math.max(0, Math.round(el.getBoundingClientRect().top + scrollY + offset));
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (lenis) {
      lenis.resize();
      lenis.scrollTo(scrollY, { immediate: true, force: true });
      lenis.scrollTo(top, instant || reduce ? { immediate: true, force: true } : { duration: 1.1, force: true });
    } else window.scrollTo({ top, behavior: instant || reduce ? "auto" : "smooth" });
  };
  const barOffset = () => -(parseFloat(getComputedStyle(root).getPropertyValue("--nav-h")) + parseFloat(getComputedStyle(root).getPropertyValue("--bar-h")) + 14);

  /* ---------- Menu tabs ---------- */
  const tabs = $$(".tab");
  const panels = $$(".panel");
  const tabIds = tabs.map((t) => t.dataset.tab);
  const showTab = (id, focus) => {
    tabs.forEach((t) => {
      const on = t.dataset.tab === id;
      t.setAttribute("aria-selected", on);
      t.tabIndex = on ? 0 : -1;
      if (on) {
        if (focus) t.focus({ preventScroll: true });
        const row = t.parentElement; // slide the tab row sideways only; never move the page
        row.scrollTo({ left: t.offsetLeft - (row.clientWidth - t.offsetWidth) / 2 });
      }
    });
    panels.forEach((p) => { p.hidden = p.dataset.panel !== id; p.classList.toggle("is-in", p.dataset.panel === id); });
    applyFilters();
    if (window.ScrollTrigger) ScrollTrigger.refresh();
  };
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => {
      // Read these before the panels swap: the page can get much shorter after it.
      const inMenu = $(".tabbar").getBoundingClientRect().top < 140;
      const deep = $(".panels").getBoundingClientRect().top < -innerHeight; // far down a long menu
      showTab(t.dataset.tab);
      // Deep in a menu, go straight to the top of the new one instead of a long glide through the page.
      if (inMenu) scrollToEl($(".panels"), barOffset() + 8, deep);
    });
    t.addEventListener("keydown", (e) => {
      const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (d) { e.preventDefault(); showTab(tabIds[(i + d + tabs.length) % tabs.length], true); }
    });
  });
  if (serving) $(".tab-now", tabs[tabIds.indexOf(serving)]).hidden = false;
  const navH = () => parseFloat(getComputedStyle(root).getPropertyValue("--nav-h"));
  const openTab = (id) => {
    showTab(id);
    requestAnimationFrame(() => scrollToEl($("#kaart"), -navH() + 2));
  };
  const fromHash = () => {
    const id = location.hash.slice(1);
    if (!tabIds.includes(id)) return false;
    openTab(id);
    return true;
  };
  addEventListener("hashchange", fromHash);
  // Links such as #lunch or #diner (the hero's dayparts) open that tab of the menu.
  $$('a[href^="#"]').forEach((a) => a.addEventListener("click", (e) => {
    const id = a.getAttribute("href").slice(1);
    if (!tabIds.includes(id)) return;
    e.preventDefault();
    history.replaceState(null, "", "#" + id);
    openTab(id);
  }));

  /* ---------- Short boards: when the whole list fits on the screen, the photo stays put, centred
     beside it, instead of sliding down with the list. Long boards keep the photo following you.
     Measured live, so it follows the screen size, the open tab and the vegetarian filters. ---------- */
  const easels = $$(".msec--easel");
  const fitShort = () => {
    const css = getComputedStyle(root);
    const room = innerHeight - (parseFloat(css.getPropertyValue("--nav-h")) || 0) - (parseFloat(css.getPropertyValue("--bar-h")) || 0) - 40;
    easels.forEach((sec) => {
      const list = $(".board-main", sec);
      if (list && list.offsetHeight) sec.classList.toggle("msec--short", list.offsetHeight <= room);
    });
  };
  if ("ResizeObserver" in window) {
    const shortWatch = new ResizeObserver(fitShort);
    easels.forEach((sec) => { const list = $(".board-main", sec); if (list) shortWatch.observe(list); });
  }
  addEventListener("resize", fitShort);
  fitShort();

  /* ---------- Photo stage: each board shows the dish you point at (hover or keyboard focus);
     on touch screens a tap opens the photo right under the dish ---------- */
  const canHover = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const select = (li) => {
    const sec = li.closest(".msec");
    const stage = $(".stage", sec);
    if (!stage) return;
    const img = $(".easel-img", stage);
    const src = li.dataset.img;
    $$(".item.is-shown", sec).forEach((x) => x.classList.remove("is-shown"));
    li.classList.add("is-shown");
    const nm = $(".nm", li);
    say($(".easel-name", stage), nm.dataset.nl || nm.textContent, nm.dataset.en || nm.dataset.nl || nm.textContent);
    $(".easel-price", stage).textContent = li.dataset.price || "";
    if (img.getAttribute("src") !== src) {
      img.classList.add("is-swap");
      const next = new Image();
      next.onload = next.onerror = () => {
        if (!li.classList.contains("is-shown")) return; // the pointer has moved on to another dish
        img.src = src; img.alt = nm.dataset.nl || nm.textContent; img.classList.remove("is-swap");
      };
      next.src = src;
    }
  };
  const closePhotos = (sec) => $$(".item.is-open", sec).forEach((x) => {
    x.classList.remove("is-open");
    const fig = $(".item-photo", x);
    if (fig) x.removeChild(fig);
  });
  const togglePhoto = (li) => {
    const before = li.getBoundingClientRect().top;
    const wasOpen = li.classList.contains("is-open");
    closePhotos(li.closest(".msec"));
    if (!wasOpen) {
      const fig = document.createElement("figure");
      fig.className = "item-photo";
      const im = new Image(800, 800);
      im.src = li.dataset.img;
      im.alt = $(".nm", li).textContent;
      fig.append(im);
      li.append(fig);
      li.classList.add("is-open");
      select(li);
    }
    // Closing a photo higher up pulls the dish up the screen, so its own photo seemed to open upward.
    // Put the dish back where it was tapped: its photo then always opens below it.
    const shift = li.getBoundingClientRect().top - before;
    if (Math.abs(shift) > 1) {
      const y = Math.max(0, scrollY + shift);
      if (lenis) { lenis.resize(); lenis.scrollTo(y, { immediate: true, force: true }); } else window.scrollTo(0, y);
    }
    // A photo that opens past the bottom of the screen (or behind the phone bar) glides into view,
    // but never so far that the dish slides under the menu bars at the top.
    const fig = !wasOpen && $(".item-photo", li);
    if (fig) {
      const bar = $("#quick");
      const floor = innerHeight - (bar && bar.classList.contains("show") ? bar.offsetHeight : 0) - 12;
      const by = Math.min(fig.getBoundingClientRect().bottom - floor, li.getBoundingClientRect().top + barOffset());
      if (by > 4) {
        const y = scrollY + by, reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (lenis) { lenis.resize(); lenis.scrollTo(y, reduce ? { immediate: true, force: true } : { duration: 0.7, force: true }); }
        else window.scrollTo({ top: y, behavior: reduce ? "auto" : "smooth" });
      }
    }
    if (window.ScrollTrigger) ScrollTrigger.refresh();
  };
  $$(".item.has-img").forEach((li) => {
    li.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") select(li); });
    li.addEventListener("focus", () => select(li));
    li.addEventListener("click", () => (canHover ? select(li) : togglePhoto(li)));
    li.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); canHover ? select(li) : togglePhoto(li); } });
  });
  $$(".msec--easel").forEach((sec) => { const first = $(".item.has-img", sec); if (first) first.classList.add("is-shown"); });

  /* ---------- Jump links inside a menu tab ---------- */
  $$(".jump a").forEach((a) => a.addEventListener("click", (e) => {
    const target = document.getElementById(a.getAttribute("href").slice(1));
    if (!target) return;
    e.preventDefault();
    scrollToEl(target, barOffset());
  }));

  /* ---------- Burger builder: the choices on their menu, tapped through one step at a time ---------- */
  const builder = $("#builder");
  const renderBuilder = (bump) => {
    if (!builder) return;
    const pick = (k) => $(`.opt[data-k="${k}"][aria-checked="true"]`, builder);
    $(".b-text", builder).textContent = ["burger", "patty", "size", "fries"].map((k) => pick(k).textContent).join(" · ");
    const price = $(".b-price", builder);
    price.textContent = "€ " + pick("size").dataset.price;
    if (bump) { price.classList.remove("bump"); void price.offsetWidth; price.classList.add("bump"); }
  };
  if (builder) builder.addEventListener("click", (e) => {
    const opt = e.target.closest(".opt");
    if (!opt) return;
    $$(`.opt[data-k="${opt.dataset.k}"]`, builder).forEach((o) => o.setAttribute("aria-checked", o === opt));
    renderBuilder(opt.dataset.k === "size");
  });

  /* ---------- Filters ---------- */
  const filters = { v: false, vg: false };
  const fits = (tags) => (!filters.v || tags.includes("v") || tags.includes("vg") || tags.includes("vo")) && (!filters.vg || tags.includes("vg"));
  function applyFilters() {
    const active = filters.v || filters.vg;
    panels.forEach((panel) => {
      let any = false;
      $$(".msec", panel).forEach((sec) => {
        if ("nofilter" in sec.dataset) { any = true; return; }
        let shown = 0;
        $$(".item", sec).forEach((li) => { li.hidden = active && !fits(li.dataset.tags.split(" ")); if (!li.hidden) shown++; });
        sec.hidden = shown === 0;
        any = any || shown > 0;
        if (sec.classList.contains("msec--easel")) {
          const cur = $(".item.is-shown", sec);
          const pick = cur && !cur.hidden ? cur : $$(".item.has-img", sec).find((li) => !li.hidden);
          sec.classList.toggle("no-photo", !pick);
          if (pick && pick !== cur) select(pick);
        }
      });
      $(".panel-empty", panel).hidden = any;
    });
  }
  $$(".chip[data-filter]").forEach((chip) => chip.addEventListener("click", () => {
    const k = chip.dataset.filter;
    filters[k] = !filters[k];
    chip.setAttribute("aria-pressed", filters[k]);
    applyFilters();
    if (window.ScrollTrigger) ScrollTrigger.refresh();
  }));
  const alToggle = $("#al-toggle");
  alToggle.addEventListener("click", () => {
    const on = $(".kaart").classList.toggle("show-al");
    alToggle.setAttribute("aria-pressed", on);
    if (window.ScrollTrigger) ScrollTrigger.refresh();
  });

  /* ---------- Reservation request (concept: nothing is sent) ---------- */
  const toast = $("#toast");
  let toastTimer;
  const showToast = (nl, en) => {
    say(toast, nl, en);
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 4200);
  };
  const form = $("#rform");
  const dateInput = $("#r-date");
  const msg = $("#rmsg");
  const iso = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  dateInput.min = dateInput.value = iso(new Date());
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const day = dateInput.value ? new Date(dateInput.value + "T12:00:00").getDay() : -1;
    msg.classList.add("is-warn");
    if (!dateInput.value) say(msg, "Kies eerst een datum.", "Please choose a date first.");
    else if ($("#r-guests").value === "13") say(msg, "Met 13 personen of meer? Mail naar info@hetstilleven.example, dan regelen we het samen.", "13 people or more? Email info@hetstilleven.example and we'll arrange it together.");
    else if (day === 6 && $("#r-time").value < "17:00") say(msg, "Op zaterdag overdag reserveren we niet. Loop gerust binnen!", "We don't take bookings on Saturdays during the day. Just walk in!");
    else {
      msg.classList.remove("is-warn");
      say(msg, "", "");
      showToast("Conceptversie: op de echte site gaat je aanvraag nu naar het reserveringssysteem.", "Concept version: on the real site your request would now go to the booking system.");
    }
  });

  /* ---------- Play moment: hold to light the candle, then the way to a table.
     Enter lights it at once; Space works as a hold. Needs no GSAP. ---------- */
  const hold = $("#hold");
  if (hold) {
    const kaars = hold.closest(".kaars");
    const ring = $(".hold-ring", hold);
    const ms = +hold.dataset.holdMs || 1200;
    let p = 0, dir = 0, last = 0, raf = 0;
    const lit = () => kaars.classList.contains("is-lit");
    const paint = () => { ring.style.strokeDashoffset = String(1 - p); kaars.style.setProperty("--heat", p.toFixed(3)); };
    const light = () => {
      cancelAnimationFrame(raf);
      raf = 0; p = 1; paint();
      kaars.classList.add("is-lit");
      say($(".hold-label", hold), "De kaars brandt", "The candle is lit");
      hold.setAttribute("aria-disabled", "true");
    };
    const tick = (t) => {
      p = Math.min(1, Math.max(0, p + (dir * (t - (last || t))) / (dir > 0 ? ms : ms / 2))); // lets go twice as fast
      last = t;
      paint();
      if (p >= 1) return light();
      raf = p <= 0 && dir < 0 ? 0 : requestAnimationFrame(tick);
    };
    const go = (d) => {
      if (lit()) return;
      dir = d;
      if (!raf && (d > 0 || p > 0)) { last = 0; raf = requestAnimationFrame(tick); }
    };
    hold.addEventListener("pointerdown", (e) => {
      if (e.button || lit()) return;
      e.preventDefault();
      try { hold.setPointerCapture(e.pointerId); } catch (err) { /* not a live pointer */ } // a finger that slides a little stays on the button
      go(1);
    });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach((t) => hold.addEventListener(t, () => go(-1)));
    hold.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); if (!lit()) light(); }
      else if (e.key === " ") { e.preventDefault(); if (!e.repeat) go(1); }
    });
    hold.addEventListener("keyup", (e) => { if (e.key === " ") go(-1); });
    hold.addEventListener("contextmenu", (e) => e.preventDefault()); // long press on phones
  }

  /* ---------- Nav turns solid once the page has moved ---------- */
  const nav = $(".nav");
  const quick = $("#quick");
  const hero = $(".hero");
  const onScroll = () => {
    nav.classList.toggle("solid", scrollY > 60);
    quick.classList.toggle("show", scrollY > hero.offsetHeight - innerHeight * 0.4); // phones: Call / Menu / Book once past the hero
  };
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ---------- Phones: the bar's Menu button opens a sheet with the menus, to jump straight to one ---------- */
  const quickMenu = $("#quick-menu");
  const sheet = $("#quick-menus");
  if (quickMenu && sheet) {
    const list = $(".qm-list", sheet);
    tabs.forEach((t) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "qm-item";
      b.dataset.tab = t.dataset.tab;
      b.innerHTML = t.innerHTML; // the name and the "nu" badge, with their data-en / data-nl for the language switch
      list.append(b);
    });
    const isOpen = () => quick.classList.contains("menus-open");
    const setOpen = (open, focus) => {
      quick.classList.toggle("menus-open", open);
      sheet.inert = !open;
      quickMenu.setAttribute("aria-expanded", open);
      const cur = ($(".tab[aria-selected=true]") || {}).dataset;
      $$(".qm-item", sheet).forEach((b) => b.setAttribute("aria-current", cur && b.dataset.tab === cur.tab ? "true" : "false"));
      if (open && focus) $(".qm-item", sheet).focus();
    };
    quickMenu.setAttribute("role", "button");
    quickMenu.setAttribute("aria-expanded", "false");
    quickMenu.setAttribute("aria-controls", "quick-menus");
    // Registered before the smooth-scroll link handler, which this stops: the button no longer scrolls to the menu.
    quickMenu.addEventListener("click", (e) => { e.preventDefault(); e.stopImmediatePropagation(); setOpen(!isOpen(), e.detail === 0); });
    quickMenu.addEventListener("keydown", (e) => { if (e.key === " ") { e.preventDefault(); setOpen(!isOpen(), true); } });
    sheet.addEventListener("click", (e) => {
      const b = e.target.closest(".qm-item");
      if (!b) return;
      setOpen(false);
      showTab(b.dataset.tab);
      history.replaceState(null, "", "#" + b.dataset.tab);
      const target = $(".panels");
      const far = Math.abs(target.getBoundingClientRect().top) > innerHeight * 2.5; // jump, rather than a long glide
      requestAnimationFrame(() => scrollToEl(target, barOffset() + 8, far));
    });
    document.addEventListener("click", (e) => { if (isOpen() && !e.target.closest("#quick")) setOpen(false); });
    addEventListener("keydown", (e) => { if (e.key === "Escape" && isOpen()) { setOpen(false); quickMenu.focus(); } });
    addEventListener("scroll", () => { if (isOpen() && !quick.classList.contains("show")) setOpen(false); }, { passive: true });
  }

  /* ---------- First view ---------- */
  let saved = null;
  try { saved = localStorage.getItem("ds-lang"); } catch (e) { /* no storage */ }
  if (saved === "en" || (!saved && !/^nl\b/i.test(navigator.language || "nl"))) setLang("en");
  renderBuilder(false);
  if (!fromHash()) showTab(serving || "lunch");

  /* ---------- Motion (GSAP + Lenis); everything above works without it ---------- */
  function initEffects() {
    let phase = 0;
    // Looked up each time: the headline's words are new elements after its SplitText is undone.
    const applyPhase = () => {
      $$(".hero h1 .w").forEach((w) => w.classList.toggle("is-on", +w.dataset.w === phase));
      $$(".dayparts li[data-w]").forEach((li) => li.classList.toggle("is-on", +li.dataset.w === phase));
    };
    const setPhase = (p) => { if (p !== phase) { phase = p; applyPhase(); } };

    gsap.from(".hero [data-enter]:not(h1)", { y: 26, autoAlpha: 0, duration: 1.1, ease: "expo.out", stagger: 0.09, delay: 0.25 });
    if (window.SplitText) { // hero-entrance: the headline's words rise out of masks, then the split is undone
      const h1 = SplitText.create(".hero h1", { type: "words", mask: "words" });
      splits.push(h1);
      gsap.from(h1.words, { yPercent: 110, duration: 1.2, ease: "expo.out", stagger: 0.07, delay: 0.1,
        onComplete: () => { h1.revert(); splits = splits.filter((x) => x !== h1); applyPhase(); } });
    }

    // Signature: the day passes at one table. 11.00-16.30 over the lunch third, 17.00-20.30 over dinner,
    // 21.00-23.30 over drinks, in quarter hours.
    const timeAt = (p) => p < 0.34 ? 660 + (p / 0.34) * 330 : p < 0.68 ? 1020 + ((p - 0.34) / 0.34) * 210 : 1260 + Math.min(1, (p - 0.68) / 0.32) * 150;
    const setClock = (p) => { const m = Math.round(timeAt(p) / 15) * 15; if (m !== clockMin) { clockMin = m; paintClock(); } };

    // A warm, flickering light on the candle in the evening photo (1920 x 1080, flame at 1388, 146).
    const s3 = $(".s3"), glow = $(".flame-glow");
    const placeGlow = () => {
      const w = s3.offsetWidth, h = s3.offsetHeight, k = Math.max(w / 1920, h / 1080);
      const [px, py] = getComputedStyle(s3).objectPosition.split(" ").map((v) => parseFloat(v) / 100);
      glow.style.left = s3.offsetLeft + (w - 1920 * k) * px + 1388 * k + "px";
      glow.style.top = s3.offsetTop + (h - 1080 * k) * py + 146 * k + "px";
      glow.style.setProperty("--k", k.toFixed(3));
    };
    placeGlow();
    addEventListener("resize", placeGlow);

    gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom bottom", scrub: true,
      onUpdate: (self) => { setPhase(self.progress < 0.34 ? 0 : self.progress < 0.68 ? 1 : 2); setClock(self.progress); } } })
      .fromTo(".hero-media", { scale: 1 }, { scale: 1.07, duration: 1 }, 0)
      .to(".s2", { opacity: 1, duration: 0.14 }, 0.27)
      .to(".s3", { opacity: 1, duration: 0.14 }, 0.61)
      .to(".flame-glow", { opacity: 1, duration: 0.12 }, 0.68);

    gsap.set("[data-reveal]", { y: 36, autoAlpha: 0 });
    ScrollTrigger.batch("[data-reveal]", { start: "top 88%", once: true,
      onEnter: (els) => gsap.to(els, { y: 0, autoAlpha: 1, duration: 0.9, ease: "power3.out", stagger: 0.1, overwrite: true }) });

    // Section headings: words rise out of masks as they come up, then the split is undone.
    if (window.SplitText) $$(".welcome h2, .kaart-head h2, .kaars h2, .reserve h2, .visit h2").forEach((h2) => {
      const sp = SplitText.create(h2, { type: "words", mask: "words" });
      splits.push(sp);
      gsap.from(sp.words, { yPercent: 105, duration: 1, ease: "expo.out", stagger: 0.06,
        scrollTrigger: { trigger: h2, start: "top 88%", once: true },
        onComplete: () => { sp.revert(); splits = splits.filter((x) => x !== sp); } });
    });

    // marquee: dish names drift sideways, faster and in the scroll direction while scrolling; paused off screen.
    const strip = $(".marquee-inner");
    if (strip) {
      const loop = gsap.to(strip, { xPercent: -50, duration: 32, ease: "none", repeat: -1, paused: true });
      ScrollTrigger.create({ trigger: ".marquee", start: "top bottom", end: "bottom top",
        onToggle: (self) => (self.isActive ? loop.play() : loop.pause()),
        onUpdate: (self) => {
          const dir = self.direction < 0 ? -1 : 1, boost = Math.min(Math.abs(self.getVelocity()) / 400, 5);
          gsap.to(loop, { timeScale: dir * (1 + boost), duration: 0.25, overwrite: true });
          gsap.to(loop, { timeScale: dir, duration: 1, delay: 0.25 });
        } });
    }

    addEventListener("load", () => ScrollTrigger.refresh());
  }

  if (!(window.gsap && window.ScrollTrigger)) root.classList.remove("js-wait");
  else {
    gsap.registerPlugin(ScrollTrigger, ...(window.SplitText ? [SplitText] : []));
    const mm = gsap.matchMedia();
    mm.add({ motion: "(prefers-reduced-motion: no-preference)", reduce: "(prefers-reduced-motion: reduce)" }, (ctx) => {
      if (ctx.conditions.reduce) { root.classList.remove("js-wait"); return; }
      root.classList.add("motion");
      let raf;
      const anchors = $$('a[href^="#"]');
      const onAnchor = (e) => {
        const id = e.currentTarget.getAttribute("href").slice(1);
        if (tabIds.includes(id) || e.currentTarget.closest(".jump") || e.currentTarget.id === "quick-menu") return; // menu tabs, jump links and the bar's Menu button have their own handlers
        const target = id && document.getElementById(id);
        if (!target || !lenis) return;
        e.preventDefault();
        lenis.scrollTo(target, { duration: 1.3, offset: id === "kaart" ? -parseFloat(getComputedStyle(root).getPropertyValue("--nav-h")) + 2 : 0 });
      };
      if (window.Lenis) {
        lenis = new Lenis({ lerp: 0.1 });
        lenis.on("scroll", ScrollTrigger.update);
        raf = (t) => lenis.raf(t * 1000);
        gsap.ticker.add(raf);
        gsap.ticker.lagSmoothing(0);
        anchors.forEach((a) => a.addEventListener("click", onAnchor));
      }
      initEffects();
      ScrollTrigger.sort();
      root.classList.remove("js-wait");
      return () => {
        root.classList.remove("motion");
        anchors.forEach((a) => a.removeEventListener("click", onAnchor));
        if (lenis) { gsap.ticker.remove(raf); lenis.destroy(); lenis = null; }
      };
    });
    document.fonts.ready.then(() => ScrollTrigger.refresh());
  }
}
