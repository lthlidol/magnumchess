"use strict";
// Motion kit, no dependencies. Copy this file and css/motion.css into any project.
// elastic button and liquid object are pure CSS; the rest is wired here.
window.MC = window.MC || {};
window.MC.motion = (function () {
  const root = document.documentElement;
  const on = () => root.dataset.motion !== "off";

  // choice: true/false = the user decided; null/undefined = follow the system
  let choice0;
  function apply(choice) {
    choice0 = choice;
    const wanted = choice ?? !matchMedia("(prefers-reduced-motion: reduce)").matches;
    root.dataset.motion = wanted ? "on" : "off";
  }
  matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", () => apply(choice0)); // changed with the page open

  // 2. hold to confirm. Pointer or Enter/Space must stay down for `ms`.
  // Assistive tech sends a bare click and cannot hold: it gets a two-step confirm.
  function hold(btn, label, action, ms = 900) {
    let timer = null, back = null, armed = false;
    const icon = btn.querySelector(".icon"), text = (t) => { btn.replaceChildren(...(icon ? [icon] : []), t); };
    const restore = () => { armed = false; text(label); };
    const run = () => { clearTimeout(back); restore(); action(); };
    const start = () => {
      if (timer) return;
      clearTimeout(back);
      armed = false;
      btn.classList.add("holding");
      text("Continue segurando…");
      timer = setTimeout(() => { timer = null; btn.classList.remove("holding"); run(); }, ms);
    };
    const cancel = () => {
      if (!timer) return;
      clearTimeout(timer);
      timer = null;
      btn.classList.remove("holding");
      text("Segure para confirmar");
      back = setTimeout(restore, 1600);
    };
    const isKey = (e) => e.key === "Enter" || e.key === " ";
    btn.classList.add("hold");
    btn.style.setProperty("--hold", ms + "ms");
    text(label);
    btn.onpointerdown = (e) => { if (e.button === 0) start(); };
    btn.onpointerup = btn.onpointerleave = btn.onpointercancel = cancel;
    btn.onblur = () => { cancel(); if (armed) restore(); };
    btn.onkeydown = (e) => { if (isKey(e)) { e.preventDefault(); if (!e.repeat) start(); } };
    btn.onkeyup = (e) => { if (isKey(e)) { e.preventDefault(); cancel(); } };
    btn.oncontextmenu = (e) => e.preventDefault(); // long press on touch
    btn.onclick = (e) => {
      if (e.detail !== 0) return; // a real pointer: already handled above
      if (armed) return run();
      armed = true;
      text("Confirmar?");
    };
  }

  // 3. magnet: the button leans towards a mouse that comes near
  function magnet(btns, reach = 70, pull = 0.28) {
    if (!matchMedia("(hover: hover)").matches) return;
    let queued = false, x = 0, y = 0;
    const release = (b) => { b.classList.remove("pulled"); b.style.translate = ""; };
    const step = () => {
      queued = false;
      btns.forEach((b) => {
        const held = b.classList.contains("pulled");
        if (!on() || !b.offsetParent || b.disabled) { if (held) release(b); return; }
        const r = b.getBoundingClientRect();
        // measure from the resting place, or the button would chase itself
        const [tx, ty] = held ? b.style.translate.split(" ").map(parseFloat) : [0, 0];
        const left = r.left - tx, top = r.top - (ty || 0);
        const away = Math.hypot(Math.max(left - x, 0, x - left - r.width), Math.max(top - y, 0, y - top - r.height));
        if (away > reach) { if (held) release(b); return; }
        const k = pull * (1 - away / reach), max = Math.min(12, r.width * 0.1); // small neighbours must not touch
        const lim = (v) => 3 * Math.round(Math.max(-max, Math.min(max, v * k)) / 3); // a dot at a time
        b.classList.add("pulled");
        b.style.translate = `${lim(x - left - r.width / 2)}px ${lim(y - top - r.height / 2)}px`;
      });
    };
    addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      x = e.clientX; y = e.clientY;
      if (!queued) { queued = true; requestAnimationFrame(step); }
    }, { passive: true });
    root.addEventListener("pointerleave", () => btns.forEach(release));
  }

  // 4. sliding tab: a marker follows the child with class `on`, even if tabs are rebuilt
  function tabs(nav, cls) {
    const ind = document.createElement("span");
    ind.className = "slide-ind " + cls;
    ind.setAttribute("aria-hidden", "true");
    nav.classList.add("slide-tabs");
    const place = () => {
      if (ind.parentNode !== nav) nav.prepend(ind);
      const cur = nav.querySelector(".on");
      ind.hidden = !cur;
      if (!cur) return;
      ind.style.width = cur.offsetWidth + "px";
      ind.style.height = cur.offsetHeight + "px";
      ind.style.transform = `translate(${cur.offsetLeft}px, ${cur.offsetTop}px)`;
    };
    let queued = false; // measured once, with the frame: measuring in the middle of a change of screen lays the page out twice
    new MutationObserver((ms) => { if (!queued && ms.some((m) => m.target !== ind)) { queued = true; requestAnimationFrame(() => { queued = false; place(); }); } })
      .observe(nav, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    new ResizeObserver(place).observe(nav);
    place();
  }

  // the screen shows what it has before a long piece of work goes on
  const painted = () => new Promise((ok) => { const go = setTimeout(ok, 100); requestAnimationFrame(() => { clearTimeout(go); setTimeout(ok); }); }); // 100: a hidden page has no frames

  // 5. load and reveal
  function skeleton(box, n = 4) {
    const tag = /^(UL|OL)$/.test(box.tagName) ? "li" : "div";
    box.replaceChildren(...Array.from({ length: n }, () => Object.assign(document.createElement(tag), { className: "skeleton", ariaHidden: "true" })));
  }
  function reveal(box) {
    [...box.children].forEach((c, i) => c.style.setProperty("--i", i));
    box.classList.remove("reveal");
    void box.offsetWidth; // restart the animation
    box.classList.add("reveal");
  }
  function veil(box) { box.classList.remove("unveil"); box.classList.add("veil"); }
  function unveil(box) {
    if (!box.classList.contains("veil")) return;
    box.classList.replace("veil", "unveil");
    setTimeout(() => box.classList.remove("unveil"), 600);
  }

  // 6. button becomes progress: p = progress(btn); p.set(0..1); p.end(ok)
  function progress(btn) {
    const label = btn.textContent;
    btn.disabled = true;
    btn.classList.add("can-progress");
    btn.style.setProperty("--p", 0);
    void btn.offsetWidth; // morph from the button shape
    btn.classList.add("progress");
    btn.setAttribute("aria-busy", "true");
    return {
      set: (f) => btn.style.setProperty("--p", f),
      end(ok) {
        btn.classList.remove("progress");
        btn.removeAttribute("aria-busy");
        btn.textContent = ok ? "✓ Pronto" : label;
        setTimeout(() => { btn.textContent = label; btn.disabled = false; }, ok ? 1100 : 0);
      },
    };
  }

  // an open menu or search is one step of the history: Back closes it, and the screen stays
  let openLayer = null, leaving = false;
  function layerOn(close) {
    if (!openLayer) history.pushState({ layer: true }, "");
    openLayer = close;
  }
  function layerOff() {
    if (!openLayer) return;
    openLayer = null;
    // closed by a touch or a key: its step leaves too, unless a new screen took its place (MC.goTo)
    setTimeout(() => { if (!openLayer && history.state && history.state.layer) { leaving = true; history.back(); } });
  }
  // for popstate. true = the step was only about a layer
  function layerBack() {
    const close = openLayer, own = leaving || !!close || !!(history.state && history.state.layer);
    openLayer = null;
    leaving = false;
    if (close) close();
    return own;
  }

  // 7. menu born from its button. items: [[label, action], ...]
  function menu(btn, box, items) {
    const set = (open) => { box.classList.toggle("open", open); btn.setAttribute("aria-expanded", open); };
    const close = (focus) => { if (!box.classList.contains("open")) return; set(false); layerOff(); if (focus) btn.focus(); };
    box.setAttribute("role", "menu");
    btn.setAttribute("aria-haspopup", "menu");
    set(false);
    btn.onclick = () => {
      if (box.classList.contains("open")) return close();
      box.replaceChildren(...items().map(([label, action]) => {
        const b = document.createElement("button");
        b.setAttribute("role", "menuitem");
        b.textContent = label;
        b.onclick = () => { close(true); action(); };
        return b;
      }));
      set(true);
      layerOn(close);
      box.firstChild.focus({ preventScroll: true });
    };
    box.onkeydown = (e) => {
      const all = [...box.children], i = all.indexOf(document.activeElement);
      const to = { ArrowDown: i + 1, ArrowUp: i - 1 + all.length, Home: 0, End: all.length - 1 }[e.key];
      if (to !== undefined) { e.preventDefault(); all[to % all.length].focus(); }
      else if (e.key === "Escape") close(true);
      else if (e.key === "Tab") close();
    };
    document.addEventListener("pointerdown", (e) => { if (!box.contains(e.target) && !btn.contains(e.target)) close(); });
  }

  // 8. search that opens. box holds button, input and .results; find(q) -> [{title, kind, open}]
  // empty: {tips: [words to try], more: {title, open}} for when nothing is found
  function search(box, find, empty) {
    const [btn, input, list] = box.children;
    const set = (open) => { box.classList.toggle("open", open); btn.setAttribute("aria-expanded", open); };
    const close = () => { if (!box.classList.contains("open")) return; input.value = ""; list.replaceChildren(); set(false); layerOff(); };
    const pick = (hit) => { close(); hit.open(); };
    set(false);
    btn.onclick = () => { if (box.classList.contains("open")) return close(); set(true); layerOn(close); input.focus(); };
    input.oninput = () => {
      const q = input.value.trim(), hits = q ? find(q).slice(0, 7) : [];
      list.replaceChildren(...hits.map((h) => {
        const b = document.createElement("button"), kind = document.createElement("small");
        kind.textContent = h.kind;
        b.className = "hit";
        b.append(h.title, kind);
        b.onclick = () => pick(h);
        return b;
      }));
      if (!q || hits.length) return;
      const make = (tag, text, run) => { const x = document.createElement(tag); x.textContent = text; if (run) x.onclick = run; return x; };
      list.append(make("p", `Nada encontrado para "${q}". Tente:`), ...empty.tips.map((t) => make("button", t, () => { input.value = t; input.oninput(); input.focus(); })), make("button", empty.more.title, () => pick(empty.more)));
      list.lastChild.className = "more";
    };
    box.onkeydown = (e) => {
      const all = [...list.querySelectorAll("button")], i = all.indexOf(document.activeElement);
      if (e.key === "Escape") { close(); btn.focus(); }
      else if (e.key === "Enter" && document.activeElement === input && all[0]) { e.preventDefault(); if (all[0].matches(".hit")) all[0].click(); }
      else if (e.key === "ArrowDown" && all[i + 1]) { e.preventDefault(); all[i + 1].focus(); }
      else if (e.key === "ArrowUp" && i >= 0) { e.preventDefault(); (all[i - 1] || input).focus(); }
    };
    document.addEventListener("pointerdown", (e) => { if (!box.contains(e.target)) close(); });
    box.addEventListener("focusout", (e) => { if (e.relatedTarget && !box.contains(e.relatedTarget)) close(); });
  }

  // 9. balloon with weight, for every [data-tip]. It lags behind the mouse and swings.
  // Visual only: the element must carry its own accessible name.
  function balloons() {
    const tip = document.createElement("div");
    tip.className = "balloon";
    tip.setAttribute("aria-hidden", "true");
    document.body.appendChild(tip);
    let target = null, frame = 0, last = 0, goal = 0, base = 0, up = false;
    const x = { p: 0, v: 0 }, a = { p: 0, v: 0 }, y = { p: 0, v: 0 };
    const spring = (s, to, k, c, dt) => { s.v += ((to - s.p) * k - s.v * c) * dt; s.p += s.v * dt; };
    const draw = () => { tip.style.transform = `translate(${3 * Math.round((x.p - tip.offsetWidth / 2) / 3)}px, ${base + 3 * Math.round(y.p / 3)}px) rotate(${4 * Math.round(a.p / 4)}deg)`; };
    const tick = (t) => {
      const dt = Math.min(0.032, (t - last) / 1000 || 0.016);
      last = t;
      for (let i = 0; i < 2; i++) { // two half steps keep the spring stable at low frame rates
        spring(x, goal, 170, 14, dt / 2);
        spring(y, 0, 260, 13, dt / 2);
        spring(a, Math.max(-16, Math.min(16, x.v * (up ? -0.05 : 0.05))), 120, 7, dt / 2);
      }
      draw();
      const still = [x.v, y.v, a.v, y.p, a.p, goal - x.p].every((n) => Math.abs(n) < 0.4);
      frame = target && !still ? requestAnimationFrame(tick) : 0;
    };
    const aim = (px) => {
      const r = target.getBoundingClientRect(), half = tip.offsetWidth / 2 + 8;
      const want = px === undefined ? r.left + r.width / 2 : Math.max(r.left, Math.min(r.right, px));
      goal = Math.max(half, Math.min(innerWidth - half, want));
    };
    const show = (el, px) => {
      target = el;
      tip.textContent = el.dataset.tip;
      const r = el.getBoundingClientRect();
      up = r.bottom + tip.offsetHeight + 16 > innerHeight;
      base = up ? r.top - tip.offsetHeight - 10 : r.bottom + 10;
      tip.classList.toggle("up", up);
      aim(px);
      Object.assign(x, { p: goal, v: 0 }); Object.assign(a, { p: 0, v: 0 });
      Object.assign(y, { p: on() ? (up ? 14 : -14) : 0, v: 0 });
      draw();
      tip.classList.add("on");
      if (on() && !frame) { last = 0; frame = requestAnimationFrame(tick); }
    };
    const hide = () => { target = null; tip.classList.remove("on"); };
    document.addEventListener("pointerover", (e) => {
      if (e.pointerType !== "mouse") return;
      const el = e.target.closest("[data-tip]");
      if (el === target) return;
      if (el) show(el, e.clientX); else if (target) hide();
    });
    document.addEventListener("pointermove", (e) => {
      if (!target || !on() || e.pointerType !== "mouse") return;
      aim(e.clientX);
      if (!frame) { last = 0; frame = requestAnimationFrame(tick); }
    }, { passive: true });
    document.addEventListener("focusin", (e) => { const el = e.target.closest("[data-tip]"); if (el && el.matches(":focus-visible")) show(el); });
    document.addEventListener("focusout", hide);
    document.addEventListener("pointerdown", hide);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") hide(); });
    addEventListener("scroll", hide, { passive: true, capture: true });
  }

  return { on, apply, hold, magnet, tabs, painted, skeleton, reveal, veil, unveil, progress, menu, search, layerBack, balloons };
})();

"use strict";
// Made by tools/pixel.py. Pieces by style: [outline, body, inner lines] in a grid of `size` dots. Magno is the teacher.
window.MC = window.MC || {};
window.MC.SPRITES = {
  classico: {"size": 16, "k": ["M5 0h6v1h-6zM5 1h6v1h-6zM3 2h10v1h-10zM3 3h10v1h-10zM3 4h10v1h-10zM1 5h14v1h-14zM0 6h16v1h-16zM0 7h16v1h-16zM0 8h16v1h-16zM0 9h16v1h-16zM1 10h14v1h-14zM1 11h14v1h-14zM2 12h12v1h-12zM1 13h14v1h-14zM0 14h16v1h-16zM0 15h16v1h-16z", "M7 1h2v1h-2zM7 2h2v1h-2zM5 3h6v1h-6zM7 4h2v1h-2zM6 5h4v1h-4zM2 6h3v1h-3zM7 6h2v1h-2zM11 6h3v1h-3zM2 7h3v1h-3zM7 7h2v1h-2zM11 7h3v1h-3zM2 8h4v1h-4zM7 8h2v1h-2zM10 8h4v1h-4zM2 9h4v1h-4zM7 9h2v1h-2zM10 9h4v1h-4zM3 10h4v1h-4zM9 10h4v1h-4zM3 11h10v1h-10zM3 13h10v1h-10zM2 14h12v1h-12z", "M6 8h1v1h-1zM9 8h1v1h-1zM6 9h1v1h-1zM9 9h1v1h-1zM7 10h2v1h-2zM4 12h8v1h-8z"], "q": ["M7 1h2v1h-2zM0 2h1v1h-1zM3 2h2v1h-2zM6 2h4v1h-4zM11 2h2v1h-2zM15 2h1v1h-1zM0 3h2v1h-2zM3 3h10v1h-10zM14 3h2v1h-2zM0 4h16v1h-16zM0 5h16v1h-16zM1 6h14v1h-14zM1 7h14v1h-14zM2 8h12v1h-12zM2 9h12v1h-12zM3 10h10v1h-10zM3 11h10v1h-10zM2 12h12v1h-12zM1 13h14v1h-14zM1 14h14v1h-14zM1 15h14v1h-14z", "M7 2h2v1h-2zM4 3h1v1h-1zM7 3h2v1h-2zM11 3h1v1h-1zM1 4h1v1h-1zM4 4h2v1h-2zM7 4h2v1h-2zM10 4h2v1h-2zM14 4h1v1h-1zM1 5h6v1h-6zM9 5h6v1h-6zM2 6h12v1h-12zM2 7h12v1h-12zM3 8h10v1h-10zM4 10h8v1h-8zM4 11h8v1h-8zM3 12h10v1h-10zM2 14h12v1h-12z", "M7 5h2v1h-2zM3 9h10v1h-10zM2 13h12v1h-12z"], "r": ["M1 3h4v1h-4zM6 3h4v1h-4zM11 3h4v1h-4zM1 4h4v1h-4zM6 4h4v1h-4zM11 4h4v1h-4zM1 5h14v1h-14zM1 6h14v1h-14zM1 7h14v1h-14zM2 8h12v1h-12zM2 9h12v1h-12zM2 10h12v1h-12zM2 11h12v1h-12zM2 12h12v1h-12zM1 13h14v1h-14zM1 14h14v1h-14zM1 15h14v1h-14z", "M2 4h2v1h-2zM7 4h2v1h-2zM12 4h2v1h-2zM2 5h2v1h-2zM7 5h2v1h-2zM12 5h2v1h-2zM2 6h12v1h-12zM3 8h10v1h-10zM3 9h10v1h-10zM3 10h10v1h-10zM3 11h10v1h-10zM2 13h12v1h-12zM2 14h12v1h-12z", "M7 7h2v1h-2zM3 12h10v1h-10z"], "b": ["M7 2h2v1h-2zM6 3h4v1h-4zM5 4h6v1h-6zM4 5h8v1h-8zM4 6h8v1h-8zM4 7h8v1h-8zM5 8h6v1h-6zM4 9h8v1h-8zM5 10h6v1h-6zM5 11h6v1h-6zM4 12h8v1h-8zM3 13h10v1h-10zM2 14h12v1h-12zM2 15h12v1h-12z", "M7 3h2v1h-2zM6 4h2v1h-2zM5 5h2v1h-2zM9 5h2v1h-2zM5 6h1v1h-1zM8 6h3v1h-3zM5 7h6v1h-6zM6 8h4v1h-4zM5 9h6v1h-6zM6 10h4v1h-4zM6 11h4v1h-4zM5 12h6v1h-6zM3 14h10v1h-10z", "M8 4h2v1h-2zM7 5h2v1h-2zM6 6h2v1h-2zM4 13h8v1h-8z"], "n": ["M5 2h1v1h-1zM7 2h3v1h-3zM4 3h7v1h-7zM4 4h8v1h-8zM3 5h10v1h-10zM2 6h12v1h-12zM1 7h13v1h-13zM1 8h14v1h-14zM2 9h3v1h-3zM6 9h9v1h-9zM5 10h10v1h-10zM4 11h11v1h-11zM4 12h11v1h-11zM3 13h12v1h-12zM3 14h12v1h-12zM3 15h12v1h-12z", "M5 3h1v1h-1zM7 3h1v1h-1zM9 3h1v1h-1zM5 4h3v1h-3zM9 4h2v1h-2zM4 5h6v1h-6zM11 5h1v1h-1zM3 6h2v1h-2zM6 6h4v1h-4zM11 6h2v1h-2zM2 7h9v1h-9zM12 7h1v1h-1zM3 8h2v1h-2zM7 8h4v1h-4zM12 8h2v1h-2zM7 9h5v1h-5zM13 9h1v1h-1zM6 10h6v1h-6zM13 10h1v1h-1zM5 11h9v1h-9zM5 12h9v1h-9zM4 14h10v1h-10z", "M8 3h1v1h-1zM8 4h1v1h-1zM10 5h1v1h-1zM5 6h1v1h-1zM10 6h1v1h-1zM11 7h1v1h-1zM2 8h1v1h-1zM11 8h1v1h-1zM12 9h1v1h-1zM12 10h1v1h-1zM4 13h10v1h-10z"], "p": ["M6 4h4v1h-4zM5 5h6v1h-6zM4 6h8v1h-8zM4 7h8v1h-8zM5 8h6v1h-6zM3 9h10v1h-10zM4 10h8v1h-8zM5 11h6v1h-6zM4 12h8v1h-8zM3 13h10v1h-10zM2 14h12v1h-12zM2 15h12v1h-12z", "M6 5h4v1h-4zM5 6h6v1h-6zM5 7h6v1h-6zM6 8h4v1h-4zM4 9h8v1h-8zM6 11h4v1h-4zM5 12h6v1h-6zM4 13h8v1h-8zM3 14h10v1h-10z", ""]},
  silhueta: {"size": 16, "k": ["M5 0h6v1h-6zM5 1h6v1h-6zM3 2h10v1h-10zM3 3h10v1h-10zM3 4h10v1h-10zM1 5h14v1h-14zM0 6h16v1h-16zM0 7h16v1h-16zM0 8h16v1h-16zM0 9h16v1h-16zM1 10h14v1h-14zM1 11h14v1h-14zM2 12h12v1h-12zM1 13h14v1h-14zM0 14h16v1h-16zM0 15h16v1h-16z", "M7 1h2v1h-2zM7 2h2v1h-2zM5 3h6v1h-6zM7 4h2v1h-2zM6 5h4v1h-4zM2 6h3v1h-3zM7 6h2v1h-2zM11 6h3v1h-3zM2 7h3v1h-3zM7 7h2v1h-2zM11 7h3v1h-3zM2 8h12v1h-12zM2 9h12v1h-12zM3 10h10v1h-10zM3 11h10v1h-10zM4 12h8v1h-8zM3 13h10v1h-10zM2 14h12v1h-12z", ""], "q": ["M7 1h2v1h-2zM0 2h1v1h-1zM3 2h2v1h-2zM6 2h4v1h-4zM11 2h2v1h-2zM15 2h1v1h-1zM0 3h2v1h-2zM3 3h10v1h-10zM14 3h2v1h-2zM0 4h16v1h-16zM0 5h16v1h-16zM1 6h14v1h-14zM1 7h14v1h-14zM2 8h12v1h-12zM2 9h12v1h-12zM3 10h10v1h-10zM3 11h10v1h-10zM2 12h12v1h-12zM1 13h14v1h-14zM1 14h14v1h-14zM1 15h14v1h-14z", "M7 2h2v1h-2zM4 3h1v1h-1zM7 3h2v1h-2zM11 3h1v1h-1zM1 4h1v1h-1zM4 4h2v1h-2zM7 4h2v1h-2zM10 4h2v1h-2zM14 4h1v1h-1zM1 5h14v1h-14zM2 6h12v1h-12zM2 7h12v1h-12zM3 8h10v1h-10zM3 9h10v1h-10zM4 10h8v1h-8zM4 11h8v1h-8zM3 12h10v1h-10zM2 13h12v1h-12zM2 14h12v1h-12z", ""], "r": ["M1 3h4v1h-4zM6 3h4v1h-4zM11 3h4v1h-4zM1 4h4v1h-4zM6 4h4v1h-4zM11 4h4v1h-4zM1 5h14v1h-14zM1 6h14v1h-14zM1 7h14v1h-14zM2 8h12v1h-12zM2 9h12v1h-12zM2 10h12v1h-12zM2 11h12v1h-12zM2 12h12v1h-12zM1 13h14v1h-14zM1 14h14v1h-14zM1 15h14v1h-14z", "M2 4h2v1h-2zM7 4h2v1h-2zM12 4h2v1h-2zM2 5h2v1h-2zM7 5h2v1h-2zM12 5h2v1h-2zM2 6h12v1h-12zM7 7h2v1h-2zM3 8h10v1h-10zM3 9h10v1h-10zM3 10h10v1h-10zM3 11h10v1h-10zM3 12h10v1h-10zM2 13h12v1h-12zM2 14h12v1h-12z", ""], "b": ["M7 2h2v1h-2zM6 3h4v1h-4zM5 4h6v1h-6zM4 5h8v1h-8zM4 6h8v1h-8zM4 7h8v1h-8zM5 8h6v1h-6zM4 9h8v1h-8zM5 10h6v1h-6zM5 11h6v1h-6zM4 12h8v1h-8zM3 13h10v1h-10zM2 14h12v1h-12zM2 15h12v1h-12z", "M7 3h2v1h-2zM6 4h4v1h-4zM5 5h6v1h-6zM5 6h6v1h-6zM5 7h6v1h-6zM6 8h4v1h-4zM5 9h6v1h-6zM6 10h4v1h-4zM6 11h4v1h-4zM5 12h6v1h-6zM4 13h8v1h-8zM3 14h10v1h-10z", ""], "n": ["M5 2h1v1h-1zM7 2h3v1h-3zM4 3h7v1h-7zM4 4h8v1h-8zM3 5h10v1h-10zM2 6h12v1h-12zM1 7h13v1h-13zM1 8h14v1h-14zM2 9h3v1h-3zM6 9h9v1h-9zM5 10h10v1h-10zM4 11h11v1h-11zM4 12h11v1h-11zM3 13h12v1h-12zM3 14h12v1h-12zM3 15h12v1h-12z", "M5 3h1v1h-1zM7 3h3v1h-3zM5 4h6v1h-6zM4 5h8v1h-8zM3 6h10v1h-10zM2 7h11v1h-11zM2 8h3v1h-3zM7 8h7v1h-7zM7 9h7v1h-7zM6 10h8v1h-8zM5 11h9v1h-9zM5 12h9v1h-9zM4 13h10v1h-10zM4 14h10v1h-10z", ""], "p": ["M6 4h4v1h-4zM5 5h6v1h-6zM4 6h8v1h-8zM4 7h8v1h-8zM5 8h6v1h-6zM3 9h10v1h-10zM4 10h8v1h-8zM5 11h6v1h-6zM4 12h8v1h-8zM3 13h10v1h-10zM2 14h12v1h-12zM2 15h12v1h-12z", "M6 5h4v1h-4zM5 6h6v1h-6zM5 7h6v1h-6zM6 8h4v1h-4zM4 9h8v1h-8zM6 11h4v1h-4zM5 12h6v1h-6zM4 13h8v1h-8zM3 14h10v1h-10z", ""]},
  fichas: {"size": 24, "k": ["M9 0h6v1h-6zM7 1h10v1h-10zM5 2h14v1h-14zM4 3h16v1h-16zM3 4h18v1h-18zM2 5h20v1h-20zM2 6h20v1h-20zM1 7h22v1h-22zM1 8h22v1h-22zM0 9h24v1h-24zM0 10h24v1h-24zM0 11h24v1h-24zM0 12h24v1h-24zM0 13h24v1h-24zM0 14h24v1h-24zM1 15h22v1h-22zM1 16h22v1h-22zM2 17h20v1h-20zM2 18h20v1h-20zM3 19h18v1h-18zM4 20h16v1h-16zM5 21h14v1h-14zM7 22h10v1h-10zM9 23h6v1h-6z", "M9 2h6v1h-6zM7 3h10v1h-10zM5 4h14v1h-14zM4 5h3v1h-3zM15 5h5v1h-5zM4 6h3v1h-3zM15 6h5v1h-5zM3 7h4v1h-4zM9 7h6v1h-6zM17 7h4v1h-4zM3 8h4v1h-4zM9 8h6v1h-6zM17 8h4v1h-4zM2 9h5v1h-5zM9 9h6v1h-6zM17 9h5v1h-5zM2 10h5v1h-5zM9 10h6v1h-6zM17 10h5v1h-5zM2 11h5v1h-5zM15 11h7v1h-7zM2 12h5v1h-5zM15 12h7v1h-7zM2 13h5v1h-5zM9 13h2v1h-2zM13 13h9v1h-9zM2 14h5v1h-5zM9 14h2v1h-2zM13 14h9v1h-9zM3 15h4v1h-4zM9 15h4v1h-4zM15 15h6v1h-6zM3 16h4v1h-4zM9 16h4v1h-4zM15 16h6v1h-6zM4 17h3v1h-3zM9 17h6v1h-6zM17 17h3v1h-3zM4 18h3v1h-3zM9 18h6v1h-6zM17 18h3v1h-3zM5 19h14v1h-14zM7 20h10v1h-10zM9 21h6v1h-6z", "M7 5h8v1h-8zM7 6h8v1h-8zM7 7h2v1h-2zM15 7h2v1h-2zM7 8h2v1h-2zM15 8h2v1h-2zM7 9h2v1h-2zM15 9h2v1h-2zM7 10h2v1h-2zM15 10h2v1h-2zM7 11h8v1h-8zM7 12h8v1h-8zM7 13h2v1h-2zM11 13h2v1h-2zM7 14h2v1h-2zM11 14h2v1h-2zM7 15h2v1h-2zM13 15h2v1h-2zM7 16h2v1h-2zM13 16h2v1h-2zM7 17h2v1h-2zM15 17h2v1h-2zM7 18h2v1h-2zM15 18h2v1h-2z"], "q": ["M9 0h6v1h-6zM7 1h10v1h-10zM5 2h14v1h-14zM4 3h16v1h-16zM3 4h18v1h-18zM2 5h20v1h-20zM2 6h20v1h-20zM1 7h22v1h-22zM1 8h22v1h-22zM0 9h24v1h-24zM0 10h24v1h-24zM0 11h24v1h-24zM0 12h24v1h-24zM0 13h24v1h-24zM0 14h24v1h-24zM1 15h22v1h-22zM1 16h22v1h-22zM2 17h20v1h-20zM2 18h20v1h-20zM3 19h18v1h-18zM4 20h16v1h-16zM5 21h14v1h-14zM7 22h10v1h-10zM9 23h6v1h-6z", "M9 2h6v1h-6zM7 3h10v1h-10zM5 4h14v1h-14zM4 5h3v1h-3zM15 5h5v1h-5zM4 6h3v1h-3zM15 6h5v1h-5zM3 7h4v1h-4zM9 7h6v1h-6zM17 7h4v1h-4zM3 8h4v1h-4zM9 8h6v1h-6zM17 8h4v1h-4zM2 9h5v1h-5zM9 9h6v1h-6zM17 9h5v1h-5zM2 10h5v1h-5zM9 10h6v1h-6zM17 10h5v1h-5zM2 11h5v1h-5zM9 11h6v1h-6zM17 11h5v1h-5zM2 12h5v1h-5zM9 12h6v1h-6zM17 12h5v1h-5zM2 13h5v1h-5zM9 13h6v1h-6zM17 13h5v1h-5zM2 14h5v1h-5zM9 14h6v1h-6zM17 14h5v1h-5zM3 15h4v1h-4zM9 15h6v1h-6zM17 15h4v1h-4zM3 16h4v1h-4zM9 16h6v1h-6zM17 16h4v1h-4zM4 17h3v1h-3zM15 17h5v1h-5zM4 18h3v1h-3zM15 18h5v1h-5zM5 19h14v1h-14zM7 20h10v1h-10zM9 21h6v1h-6z", "M7 5h8v1h-8zM7 6h8v1h-8zM7 7h2v1h-2zM15 7h2v1h-2zM7 8h2v1h-2zM15 8h2v1h-2zM7 9h2v1h-2zM15 9h2v1h-2zM7 10h2v1h-2zM15 10h2v1h-2zM7 11h2v1h-2zM15 11h2v1h-2zM7 12h2v1h-2zM15 12h2v1h-2zM7 13h2v1h-2zM15 13h2v1h-2zM7 14h2v1h-2zM15 14h2v1h-2zM7 15h2v1h-2zM15 15h2v1h-2zM7 16h2v1h-2zM15 16h2v1h-2zM7 17h8v1h-8zM7 18h8v1h-8z"], "r": ["M9 0h6v1h-6zM7 1h10v1h-10zM5 2h14v1h-14zM4 3h16v1h-16zM3 4h18v1h-18zM2 5h20v1h-20zM2 6h20v1h-20zM1 7h22v1h-22zM1 8h22v1h-22zM0 9h24v1h-24zM0 10h24v1h-24zM0 11h24v1h-24zM0 12h24v1h-24zM0 13h24v1h-24zM0 14h24v1h-24zM1 15h22v1h-22zM1 16h22v1h-22zM2 17h20v1h-20zM2 18h20v1h-20zM3 19h18v1h-18zM4 20h16v1h-16zM5 21h14v1h-14zM7 22h10v1h-10zM9 23h6v1h-6z", "M9 2h6v1h-6zM7 3h10v1h-10zM5 4h14v1h-14zM4 5h3v1h-3zM17 5h3v1h-3zM4 6h3v1h-3zM17 6h3v1h-3zM3 7h8v1h-8zM13 7h8v1h-8zM3 8h8v1h-8zM13 8h8v1h-8zM2 9h9v1h-9zM13 9h9v1h-9zM2 10h9v1h-9zM13 10h9v1h-9zM2 11h9v1h-9zM13 11h9v1h-9zM2 12h9v1h-9zM13 12h9v1h-9zM2 13h9v1h-9zM13 13h9v1h-9zM2 14h9v1h-9zM13 14h9v1h-9zM3 15h8v1h-8zM13 15h8v1h-8zM3 16h8v1h-8zM13 16h8v1h-8zM4 17h7v1h-7zM13 17h7v1h-7zM4 18h7v1h-7zM13 18h7v1h-7zM5 19h14v1h-14zM7 20h10v1h-10zM9 21h6v1h-6z", "M7 5h10v1h-10zM7 6h10v1h-10zM11 7h2v1h-2zM11 8h2v1h-2zM11 9h2v1h-2zM11 10h2v1h-2zM11 11h2v1h-2zM11 12h2v1h-2zM11 13h2v1h-2zM11 14h2v1h-2zM11 15h2v1h-2zM11 16h2v1h-2zM11 17h2v1h-2zM11 18h2v1h-2z"], "b": ["M9 0h6v1h-6zM7 1h10v1h-10zM5 2h14v1h-14zM4 3h16v1h-16zM3 4h18v1h-18zM2 5h20v1h-20zM2 6h20v1h-20zM1 7h22v1h-22zM1 8h22v1h-22zM0 9h24v1h-24zM0 10h24v1h-24zM0 11h24v1h-24zM0 12h24v1h-24zM0 13h24v1h-24zM0 14h24v1h-24zM1 15h22v1h-22zM1 16h22v1h-22zM2 17h20v1h-20zM2 18h20v1h-20zM3 19h18v1h-18zM4 20h16v1h-16zM5 21h14v1h-14zM7 22h10v1h-10zM9 23h6v1h-6z", "M9 2h6v1h-6zM7 3h10v1h-10zM5 4h14v1h-14zM4 5h3v1h-3zM15 5h5v1h-5zM4 6h3v1h-3zM15 6h5v1h-5zM3 7h4v1h-4zM9 7h6v1h-6zM17 7h4v1h-4zM3 8h4v1h-4zM9 8h6v1h-6zM17 8h4v1h-4zM2 9h5v1h-5zM9 9h6v1h-6zM17 9h5v1h-5zM2 10h5v1h-5zM9 10h6v1h-6zM17 10h5v1h-5zM2 11h5v1h-5zM15 11h7v1h-7zM2 12h5v1h-5zM15 12h7v1h-7zM2 13h5v1h-5zM9 13h6v1h-6zM17 13h5v1h-5zM2 14h5v1h-5zM9 14h6v1h-6zM17 14h5v1h-5zM3 15h4v1h-4zM9 15h6v1h-6zM17 15h4v1h-4zM3 16h4v1h-4zM9 16h6v1h-6zM17 16h4v1h-4zM4 17h3v1h-3zM15 17h5v1h-5zM4 18h3v1h-3zM15 18h5v1h-5zM5 19h14v1h-14zM7 20h10v1h-10zM9 21h6v1h-6z", "M7 5h8v1h-8zM7 6h8v1h-8zM7 7h2v1h-2zM15 7h2v1h-2zM7 8h2v1h-2zM15 8h2v1h-2zM7 9h2v1h-2zM15 9h2v1h-2zM7 10h2v1h-2zM15 10h2v1h-2zM7 11h8v1h-8zM7 12h8v1h-8zM7 13h2v1h-2zM15 13h2v1h-2zM7 14h2v1h-2zM15 14h2v1h-2zM7 15h2v1h-2zM15 15h2v1h-2zM7 16h2v1h-2zM15 16h2v1h-2zM7 17h8v1h-8zM7 18h8v1h-8z"], "n": ["M9 0h6v1h-6zM7 1h10v1h-10zM5 2h14v1h-14zM4 3h16v1h-16zM3 4h18v1h-18zM2 5h20v1h-20zM2 6h20v1h-20zM1 7h22v1h-22zM1 8h22v1h-22zM0 9h24v1h-24zM0 10h24v1h-24zM0 11h24v1h-24zM0 12h24v1h-24zM0 13h24v1h-24zM0 14h24v1h-24zM1 15h22v1h-22zM1 16h22v1h-22zM2 17h20v1h-20zM2 18h20v1h-20zM3 19h18v1h-18zM4 20h16v1h-16zM5 21h14v1h-14zM7 22h10v1h-10zM9 23h6v1h-6z", "M9 2h6v1h-6zM7 3h10v1h-10zM5 4h14v1h-14zM4 5h5v1h-5zM15 5h5v1h-5zM4 6h5v1h-5zM15 6h5v1h-5zM3 7h4v1h-4zM9 7h6v1h-6zM17 7h4v1h-4zM3 8h4v1h-4zM9 8h6v1h-6zM17 8h4v1h-4zM2 9h5v1h-5zM9 9h13v1h-13zM2 10h5v1h-5zM9 10h13v1h-13zM2 11h5v1h-5zM9 11h13v1h-13zM2 12h5v1h-5zM9 12h13v1h-13zM2 13h5v1h-5zM9 13h13v1h-13zM2 14h5v1h-5zM9 14h13v1h-13zM3 15h4v1h-4zM9 15h6v1h-6zM17 15h4v1h-4zM3 16h4v1h-4zM9 16h6v1h-6zM17 16h4v1h-4zM4 17h5v1h-5zM15 17h5v1h-5zM4 18h5v1h-5zM15 18h5v1h-5zM5 19h14v1h-14zM7 20h10v1h-10zM9 21h6v1h-6z", "M9 5h6v1h-6zM9 6h6v1h-6zM7 7h2v1h-2zM15 7h2v1h-2zM7 8h2v1h-2zM15 8h2v1h-2zM7 9h2v1h-2zM7 10h2v1h-2zM7 11h2v1h-2zM7 12h2v1h-2zM7 13h2v1h-2zM7 14h2v1h-2zM7 15h2v1h-2zM15 15h2v1h-2zM7 16h2v1h-2zM15 16h2v1h-2zM9 17h6v1h-6zM9 18h6v1h-6z"], "p": ["M9 0h6v1h-6zM7 1h10v1h-10zM5 2h14v1h-14zM4 3h16v1h-16zM3 4h18v1h-18zM2 5h20v1h-20zM2 6h20v1h-20zM1 7h22v1h-22zM1 8h22v1h-22zM0 9h24v1h-24zM0 10h24v1h-24zM0 11h24v1h-24zM0 12h24v1h-24zM0 13h24v1h-24zM0 14h24v1h-24zM1 15h22v1h-22zM1 16h22v1h-22zM2 17h20v1h-20zM2 18h20v1h-20zM3 19h18v1h-18zM4 20h16v1h-16zM5 21h14v1h-14zM7 22h10v1h-10zM9 23h6v1h-6z", "M9 2h6v1h-6zM7 3h10v1h-10zM5 4h14v1h-14zM4 5h3v1h-3zM15 5h5v1h-5zM4 6h3v1h-3zM15 6h5v1h-5zM3 7h4v1h-4zM9 7h6v1h-6zM17 7h4v1h-4zM3 8h4v1h-4zM9 8h6v1h-6zM17 8h4v1h-4zM2 9h5v1h-5zM9 9h6v1h-6zM17 9h5v1h-5zM2 10h5v1h-5zM9 10h6v1h-6zM17 10h5v1h-5zM2 11h5v1h-5zM15 11h7v1h-7zM2 12h5v1h-5zM15 12h7v1h-7zM2 13h5v1h-5zM9 13h13v1h-13zM2 14h5v1h-5zM9 14h13v1h-13zM3 15h4v1h-4zM9 15h12v1h-12zM3 16h4v1h-4zM9 16h12v1h-12zM4 17h3v1h-3zM9 17h11v1h-11zM4 18h3v1h-3zM9 18h11v1h-11zM5 19h14v1h-14zM7 20h10v1h-10zM9 21h6v1h-6z", "M7 5h8v1h-8zM7 6h8v1h-8zM7 7h2v1h-2zM15 7h2v1h-2zM7 8h2v1h-2zM15 8h2v1h-2zM7 9h2v1h-2zM15 9h2v1h-2zM7 10h2v1h-2zM15 10h2v1h-2zM7 11h8v1h-8zM7 12h8v1h-8zM7 13h2v1h-2zM7 14h2v1h-2zM7 15h2v1h-2zM7 16h2v1h-2zM7 17h2v1h-2zM7 18h2v1h-2z"]},
  criaturas: {"size": 16, "k": ["M6 0h4v1h-4zM6 1h4v1h-4zM4 2h8v1h-8zM4 3h8v1h-8zM4 4h8v1h-8zM6 5h4v1h-4zM2 6h12v1h-12zM2 7h12v1h-12zM3 8h10v1h-10zM2 9h12v1h-12zM2 10h12v1h-12zM2 11h12v1h-12zM2 12h12v1h-12zM2 13h12v1h-12zM1 14h14v1h-14zM1 15h14v1h-14z", "M7 1h2v1h-2zM7 2h2v1h-2zM5 3h6v1h-6zM7 4h2v1h-2zM7 5h2v1h-2zM4 8h8v1h-8zM3 9h10v1h-10zM3 10h1v1h-1zM6 10h4v1h-4zM12 10h1v1h-1zM3 11h1v1h-1zM6 11h4v1h-4zM12 11h1v1h-1zM3 12h10v1h-10zM3 13h3v1h-3zM10 13h3v1h-3zM2 14h12v1h-12z", "M3 7h10v1h-10zM4 10h2v1h-2zM10 10h2v1h-2zM4 11h2v1h-2zM10 11h2v1h-2zM6 13h4v1h-4z"], "q": ["M7 0h2v1h-2zM7 1h2v1h-2zM1 2h1v1h-1zM6 2h4v1h-4zM14 2h1v1h-1zM1 3h2v1h-2zM6 3h4v1h-4zM13 3h2v1h-2zM1 4h3v1h-3zM5 4h6v1h-6zM12 4h3v1h-3zM1 5h14v1h-14zM1 6h14v1h-14zM2 7h12v1h-12zM3 8h10v1h-10zM2 9h12v1h-12zM2 10h12v1h-12zM2 11h12v1h-12zM2 12h12v1h-12zM2 13h12v1h-12zM1 14h14v1h-14zM1 15h14v1h-14z", "M7 2h2v1h-2zM7 3h2v1h-2zM2 4h1v1h-1zM6 4h4v1h-4zM13 4h1v1h-1zM2 5h2v1h-2zM5 5h6v1h-6zM12 5h2v1h-2zM2 6h12v1h-12zM4 8h8v1h-8zM3 9h10v1h-10zM3 10h1v1h-1zM6 10h4v1h-4zM12 10h1v1h-1zM3 11h1v1h-1zM6 11h4v1h-4zM12 11h1v1h-1zM3 12h10v1h-10zM3 13h3v1h-3zM10 13h3v1h-3zM2 14h12v1h-12z", "M3 7h10v1h-10zM4 10h2v1h-2zM10 10h2v1h-2zM4 11h2v1h-2zM10 11h2v1h-2zM6 13h4v1h-4z"], "r": ["M1 2h3v1h-3zM5 2h6v1h-6zM12 2h3v1h-3zM1 3h3v1h-3zM5 3h6v1h-6zM12 3h3v1h-3zM1 4h14v1h-14zM1 5h14v1h-14zM1 6h14v1h-14zM2 7h12v1h-12zM3 8h10v1h-10zM2 9h12v1h-12zM2 10h12v1h-12zM2 11h12v1h-12zM2 12h12v1h-12zM2 13h12v1h-12zM1 14h14v1h-14zM1 15h14v1h-14z", "M2 3h1v1h-1zM6 3h4v1h-4zM13 3h1v1h-1zM2 4h1v1h-1zM6 4h4v1h-4zM13 4h1v1h-1zM2 5h12v1h-12zM2 6h12v1h-12zM4 8h8v1h-8zM3 9h10v1h-10zM3 10h1v1h-1zM6 10h4v1h-4zM12 10h1v1h-1zM3 11h1v1h-1zM6 11h4v1h-4zM12 11h1v1h-1zM3 12h10v1h-10zM3 13h3v1h-3zM10 13h3v1h-3zM2 14h12v1h-12z", "M3 7h10v1h-10zM4 10h2v1h-2zM10 10h2v1h-2zM4 11h2v1h-2zM10 11h2v1h-2zM6 13h4v1h-4z"], "b": ["M7 0h2v1h-2zM6 1h4v1h-4zM5 2h6v1h-6zM4 3h8v1h-8zM4 4h8v1h-8zM4 5h8v1h-8zM3 6h10v1h-10zM3 7h10v1h-10zM3 8h10v1h-10zM2 9h12v1h-12zM2 10h12v1h-12zM2 11h12v1h-12zM2 12h12v1h-12zM2 13h12v1h-12zM1 14h14v1h-14zM1 15h14v1h-14z", "M7 1h2v1h-2zM6 2h4v1h-4zM5 3h2v1h-2zM9 3h2v1h-2zM5 5h2v1h-2zM9 5h2v1h-2zM4 6h8v1h-8zM4 8h8v1h-8zM3 9h10v1h-10zM3 10h1v1h-1zM6 10h4v1h-4zM12 10h1v1h-1zM3 11h1v1h-1zM6 11h4v1h-4zM12 11h1v1h-1zM3 12h10v1h-10zM3 13h3v1h-3zM10 13h3v1h-3zM2 14h12v1h-12z", "M7 3h2v1h-2zM5 4h6v1h-6zM7 5h2v1h-2zM4 7h8v1h-8zM4 10h2v1h-2zM10 10h2v1h-2zM4 11h2v1h-2zM10 11h2v1h-2zM6 13h4v1h-4z"], "n": ["M4 0h2v1h-2zM8 0h2v1h-2zM4 1h6v1h-6zM3 2h9v1h-9zM2 3h12v1h-12zM1 4h13v1h-13zM1 5h14v1h-14zM0 6h16v1h-16zM0 7h16v1h-16zM0 8h16v1h-16zM1 9h5v1h-5zM7 9h9v1h-9zM6 10h10v1h-10zM5 11h11v1h-11zM4 12h11v1h-11zM3 13h12v1h-12zM2 14h13v1h-13zM2 15h13v1h-13z", "M5 1h1v1h-1zM8 1h1v1h-1zM4 2h6v1h-6zM3 3h8v1h-8zM12 3h1v1h-1zM2 4h2v1h-2zM6 4h5v1h-5zM12 4h1v1h-1zM2 5h2v1h-2zM6 5h6v1h-6zM13 5h1v1h-1zM1 6h11v1h-11zM13 6h2v1h-2zM1 7h1v1h-1zM3 7h9v1h-9zM13 7h2v1h-2zM1 8h5v1h-5zM9 8h3v1h-3zM13 8h2v1h-2zM8 9h4v1h-4zM13 9h2v1h-2zM7 10h8v1h-8zM6 11h9v1h-9zM5 12h9v1h-9zM3 14h11v1h-11z", "M11 3h1v1h-1zM4 4h2v1h-2zM11 4h1v1h-1zM4 5h2v1h-2zM12 5h1v1h-1zM12 6h1v1h-1zM2 7h1v1h-1zM12 7h1v1h-1zM12 8h1v1h-1zM12 9h1v1h-1zM4 13h10v1h-10z"], "p": ["M5 6h6v1h-6zM4 7h8v1h-8zM3 8h10v1h-10zM2 9h12v1h-12zM2 10h12v1h-12zM2 11h12v1h-12zM2 12h12v1h-12zM2 13h12v1h-12zM1 14h14v1h-14zM1 15h14v1h-14z", "M5 7h6v1h-6zM4 8h8v1h-8zM3 9h10v1h-10zM3 10h1v1h-1zM6 10h4v1h-4zM12 10h1v1h-1zM3 11h1v1h-1zM6 11h4v1h-4zM12 11h1v1h-1zM3 12h10v1h-10zM3 13h3v1h-3zM10 13h3v1h-3zM2 14h12v1h-12z", "M4 10h2v1h-2zM10 10h2v1h-2zM4 11h2v1h-2zM10 11h2v1h-2zM6 13h4v1h-4z"]},
};
window.MC.MAGNO = {"layers": {"chest": {"#": "M2 18h1v1h-1zM21 18h1v1h-1zM2 19h1v1h-1zM21 19h1v1h-1zM3 20h1v1h-1zM20 20h1v1h-1zM2 21h1v1h-1zM21 21h1v1h-1zM1 22h1v1h-1zM22 22h1v1h-1zM1 23h22v1h-22z", "s": "M4 20h14v1h-14zM3 21h15v1h-15zM2 22h16v1h-16z", "d": "M18 20h2v1h-2zM18 21h3v1h-3zM18 22h4v1h-4z", "y": "M3 18h18v1h-18zM3 19h18v1h-18z"}, "tail": {"y": "M15 20h3v1h-3zM15 21h3v1h-3zM15 22h3v1h-3z"}, "hand": {"#": "M0 16h6v1h-6zM0 17h1v1h-1zM6 17h1v1h-1zM1 18h4v1h-4zM7 18h1v1h-1zM3 19h1v1h-1zM7 19h1v1h-1zM3 20h1v1h-1zM7 20h1v1h-1zM3 21h4v1h-4z", "s": "M1 17h5v1h-5zM5 18h2v1h-2zM4 19h3v1h-3zM4 20h3v1h-3z"}, "head": {"#": "M2 1h5v1h-5zM9 1h6v1h-6zM17 1h5v1h-5zM2 2h1v1h-1zM6 2h1v1h-1zM9 2h1v1h-1zM14 2h1v1h-1zM17 2h1v1h-1zM21 2h1v1h-1zM2 3h1v1h-1zM6 3h4v1h-4zM14 3h4v1h-4zM21 3h1v1h-1zM2 4h1v1h-1zM21 4h1v1h-1zM2 5h1v1h-1zM21 5h1v1h-1zM3 6h1v1h-1zM20 6h1v1h-1zM3 7h1v1h-1zM5 7h6v1h-6zM13 7h6v1h-6zM20 7h1v1h-1zM3 8h1v1h-1zM5 8h1v1h-1zM10 8h1v1h-1zM13 8h1v1h-1zM18 8h1v1h-1zM20 8h1v1h-1zM3 9h1v1h-1zM5 9h1v1h-1zM10 9h4v1h-4zM18 9h1v1h-1zM20 9h1v1h-1zM3 10h1v1h-1zM5 10h1v1h-1zM10 10h1v1h-1zM13 10h1v1h-1zM18 10h1v1h-1zM20 10h1v1h-1zM3 11h1v1h-1zM5 11h6v1h-6zM13 11h6v1h-6zM20 11h1v1h-1zM3 12h1v1h-1zM20 12h1v1h-1zM3 13h1v1h-1zM20 13h1v1h-1zM3 14h1v1h-1zM20 14h1v1h-1zM3 15h1v1h-1zM20 15h1v1h-1zM3 16h1v1h-1zM20 16h1v1h-1zM3 17h1v1h-1zM20 17h1v1h-1z", "s": "M3 2h3v1h-3zM10 2h4v1h-4zM18 2h2v1h-2zM3 3h3v1h-3zM10 3h4v1h-4zM18 3h2v1h-2zM3 4h16v1h-16zM4 6h14v1h-14zM4 7h1v1h-1zM11 7h2v1h-2zM4 8h1v1h-1zM11 8h2v1h-2zM4 9h1v1h-1zM4 10h1v1h-1zM11 10h2v1h-2zM4 11h1v1h-1zM11 11h2v1h-2zM4 12h14v1h-14zM4 13h15v1h-15zM4 14h15v1h-15zM4 15h14v1h-14zM4 16h14v1h-14zM4 17h14v1h-14z", "d": "M20 2h1v1h-1zM20 3h1v1h-1zM19 4h2v1h-2zM3 5h18v1h-18zM18 6h2v1h-2zM19 7h1v1h-1zM19 8h1v1h-1zM19 9h1v1h-1zM19 10h1v1h-1zM19 11h1v1h-1zM18 12h2v1h-2zM19 13h1v1h-1zM19 14h1v1h-1zM18 15h2v1h-2zM18 16h2v1h-2zM18 17h2v1h-2z", "w": "M6 8h4v1h-4zM14 8h4v1h-4zM6 9h4v1h-4zM14 9h4v1h-4zM6 10h4v1h-4zM14 10h4v1h-4z"}, "moss": {"m": "M5 13h2v1h-2zM10 13h4v1h-4zM17 13h2v1h-2zM5 14h14v1h-14zM6 15h4v1h-4zM12 15h4v1h-4z"}}, "blink": {"s": "M6 8h4v1h-4zM14 8h4v1h-4zM6 9h4v1h-4zM14 9h4v1h-4zM6 10h4v1h-4zM14 10h4v1h-4z", "#": "M6 9h4v1h-4zM14 9h4v1h-4z"}, "moods": {"calmo": {"lids": "M6 8h4v1h-4zM14 8h4v1h-4z", "eyes": "M7 9h2v1h-2zM15 9h2v1h-2zM7 10h2v1h-2zM15 10h2v1h-2z", "brows": "M6 6h4v1h-4zM14 6h4v1h-4z", "mouth": "M10 16h4v1h-4z"}, "fala": {"lids": "M6 8h4v1h-4zM14 8h4v1h-4z", "eyes": "M7 9h2v1h-2zM15 9h2v1h-2zM7 10h2v1h-2zM15 10h2v1h-2z", "brows": "M6 6h4v1h-4zM14 6h4v1h-4z", "mouth": "M10 16h4v1h-4zM10 17h4v1h-4z"}, "feliz": {"lids": "", "eyes": "M7 8h2v1h-2zM15 8h2v1h-2zM6 9h1v1h-1zM9 9h1v1h-1zM14 9h1v1h-1zM17 9h1v1h-1z", "brows": "M7 5h2v1h-2zM15 5h2v1h-2zM6 6h1v1h-1zM9 6h1v1h-1zM14 6h1v1h-1zM17 6h1v1h-1z", "mouth": "M9 16h1v1h-1zM14 16h1v1h-1zM10 17h4v1h-4z"}, "pensa": {"lids": "", "eyes": "M8 8h2v1h-2zM16 8h2v1h-2zM8 9h2v1h-2zM16 9h2v1h-2z", "brows": "M14 5h4v1h-4zM6 6h4v1h-4z", "mouth": "M12 16h2v1h-2z"}, "alerta": {"lids": "", "eyes": "M7 8h2v1h-2zM15 8h2v1h-2zM7 9h2v1h-2zM15 9h2v1h-2zM7 10h2v1h-2zM15 10h2v1h-2z", "brows": "M6 5h4v1h-4zM14 5h4v1h-4z", "mouth": "M11 16h2v1h-2zM11 17h2v1h-2z"}, "estranha": {"lids": "M6 8h4v1h-4zM14 8h4v1h-4zM14 10h4v1h-4z", "eyes": "M7 9h2v1h-2zM15 9h2v1h-2zM7 10h2v1h-2z", "brows": "M6 5h2v1h-2zM14 5h4v1h-4zM8 6h2v1h-2z", "mouth": "M11 16h2v1h-2zM10 17h1v1h-1zM13 17h1v1h-1z"}, "consola": {"lids": "M6 8h4v1h-4zM14 8h4v1h-4z", "eyes": "M7 9h2v1h-2zM15 9h2v1h-2zM7 10h2v1h-2zM15 10h2v1h-2z", "brows": "M8 5h2v1h-2zM14 5h2v1h-2zM6 6h2v1h-2zM16 6h2v1h-2z", "mouth": "M11 16h2v1h-2zM10 17h1v1h-1zM13 17h1v1h-1z"}}};
window.MC.FACES = {"pingo": {"#": "M7 0h2v1h-2zM6 1h1v1h-1zM9 1h1v1h-1zM5 2h1v1h-1zM10 2h1v1h-1zM4 3h1v1h-1zM11 3h1v1h-1zM3 4h1v1h-1zM12 4h1v1h-1zM2 5h1v1h-1zM13 5h1v1h-1zM2 6h1v1h-1zM13 6h1v1h-1zM1 7h1v1h-1zM14 7h1v1h-1zM1 8h1v1h-1zM14 8h1v1h-1zM1 9h1v1h-1zM5 9h1v1h-1zM10 9h1v1h-1zM14 9h1v1h-1zM1 10h1v1h-1zM14 10h1v1h-1zM1 11h1v1h-1zM7 11h2v1h-2zM14 11h1v1h-1zM1 12h1v1h-1zM14 12h1v1h-1zM2 13h1v1h-1zM13 13h1v1h-1zM3 14h1v1h-1zM12 14h1v1h-1zM4 15h8v1h-8z", "a": "M7 1h2v1h-2zM6 2h4v1h-4zM5 3h6v1h-6zM4 4h8v1h-8zM3 5h10v1h-10zM3 6h10v1h-10zM2 7h12v1h-12zM2 8h2v1h-2zM6 8h4v1h-4zM12 8h2v1h-2zM2 9h2v1h-2zM6 9h4v1h-4zM12 9h2v1h-2zM2 10h12v1h-12zM2 11h1v1h-1zM4 11h3v1h-3zM9 11h3v1h-3zM13 11h1v1h-1zM4 12h8v1h-8zM6 13h4v1h-4z", "b": "M3 11h1v1h-1zM12 11h1v1h-1zM2 12h2v1h-2zM12 12h2v1h-2zM3 13h3v1h-3zM10 13h3v1h-3zM4 14h8v1h-8z", "c": "", "w": "M4 8h2v1h-2zM10 8h2v1h-2zM4 9h1v1h-1zM11 9h1v1h-1z"}, "trote": {"#": "M2 0h2v1h-2zM12 0h2v1h-2zM2 1h1v1h-1zM4 1h1v1h-1zM11 1h1v1h-1zM13 1h1v1h-1zM2 2h1v1h-1zM5 2h6v1h-6zM13 2h1v1h-1zM2 3h1v1h-1zM13 3h1v1h-1zM2 4h1v1h-1zM13 4h1v1h-1zM1 5h1v1h-1zM14 5h1v1h-1zM1 6h1v1h-1zM4 6h1v1h-1zM11 6h1v1h-1zM14 6h1v1h-1zM1 7h1v1h-1zM4 7h1v1h-1zM11 7h1v1h-1zM14 7h1v1h-1zM1 8h1v1h-1zM14 8h1v1h-1zM2 9h1v1h-1zM13 9h1v1h-1zM2 10h1v1h-1zM13 10h1v1h-1zM3 11h1v1h-1zM12 11h1v1h-1zM3 12h1v1h-1zM5 12h1v1h-1zM10 12h1v1h-1zM12 12h1v1h-1zM3 13h1v1h-1zM12 13h1v1h-1zM4 14h1v1h-1zM6 14h4v1h-4zM11 14h1v1h-1zM5 15h6v1h-6z", "a": "M3 1h1v1h-1zM12 1h1v1h-1zM3 2h2v1h-2zM11 2h2v1h-2zM3 3h3v1h-3zM10 3h3v1h-3zM3 4h3v1h-3zM10 4h3v1h-3zM2 5h4v1h-4zM10 5h4v1h-4zM2 6h1v1h-1zM5 6h2v1h-2zM9 6h2v1h-2zM13 6h1v1h-1zM2 7h1v1h-1zM5 7h6v1h-6zM13 7h1v1h-1zM2 8h12v1h-12zM3 9h10v1h-10zM3 10h2v1h-2zM11 10h2v1h-2z", "b": "M5 10h6v1h-6zM4 11h8v1h-8zM4 12h1v1h-1zM6 12h4v1h-4zM11 12h1v1h-1zM4 13h8v1h-8zM5 14h1v1h-1zM10 14h1v1h-1z", "c": "M6 3h4v1h-4zM6 4h4v1h-4zM6 5h4v1h-4zM7 6h2v1h-2z", "w": "M3 6h1v1h-1zM12 6h1v1h-1zM3 7h1v1h-1zM12 7h1v1h-1z"}, "faisca": {"#": "M1 0h1v1h-1zM14 0h1v1h-1zM1 1h2v1h-2zM6 1h1v1h-1zM9 1h1v1h-1zM13 1h2v1h-2zM1 2h1v1h-1zM3 2h1v1h-1zM5 2h1v1h-1zM7 2h2v1h-2zM10 2h1v1h-1zM12 2h1v1h-1zM14 2h1v1h-1zM1 3h1v1h-1zM4 3h1v1h-1zM11 3h1v1h-1zM14 3h1v1h-1zM2 4h1v1h-1zM13 4h1v1h-1zM0 5h2v1h-2zM14 5h2v1h-2zM0 6h1v1h-1zM15 6h1v1h-1zM1 7h1v1h-1zM14 7h1v1h-1zM1 8h1v1h-1zM3 8h2v1h-2zM11 8h2v1h-2zM14 8h1v1h-1zM1 9h1v1h-1zM4 9h1v1h-1zM11 9h1v1h-1zM14 9h1v1h-1zM1 10h1v1h-1zM14 10h1v1h-1zM1 11h1v1h-1zM6 11h4v1h-4zM14 11h1v1h-1zM2 12h1v1h-1zM13 12h1v1h-1zM2 13h1v1h-1zM7 13h2v1h-2zM13 13h1v1h-1zM3 14h1v1h-1zM12 14h1v1h-1zM4 15h8v1h-8z", "a": "M3 6h10v1h-10zM2 7h12v1h-12zM2 8h1v1h-1zM5 8h6v1h-6zM13 8h1v1h-1zM2 9h1v1h-1zM5 9h6v1h-6zM13 9h1v1h-1zM2 10h12v1h-12zM2 11h4v1h-4zM10 11h4v1h-4zM3 12h3v1h-3zM10 12h3v1h-3zM3 13h4v1h-4zM9 13h4v1h-4zM5 14h6v1h-6z", "b": "M4 14h1v1h-1zM11 14h1v1h-1z", "c": "M2 2h1v1h-1zM6 2h1v1h-1zM9 2h1v1h-1zM13 2h1v1h-1zM2 3h2v1h-2zM5 3h6v1h-6zM12 3h2v1h-2zM3 4h10v1h-10zM2 5h12v1h-12zM1 6h2v1h-2zM13 6h2v1h-2z", "w": "M3 9h1v1h-1zM12 9h1v1h-1zM6 12h4v1h-4z"}, "bento": {"#": "M4 0h8v1h-8zM3 1h1v1h-1zM12 1h1v1h-1zM2 2h1v1h-1zM13 2h1v1h-1zM2 3h1v1h-1zM13 3h1v1h-1zM1 4h1v1h-1zM14 4h1v1h-1zM1 5h1v1h-1zM14 5h1v1h-1zM1 6h1v1h-1zM4 6h3v1h-3zM9 6h3v1h-3zM14 6h1v1h-1zM1 7h1v1h-1zM5 7h1v1h-1zM10 7h1v1h-1zM14 7h1v1h-1zM1 8h1v1h-1zM14 8h1v1h-1zM1 9h1v1h-1zM14 9h1v1h-1zM2 10h1v1h-1zM13 10h1v1h-1zM2 11h1v1h-1zM5 11h6v1h-6zM13 11h1v1h-1zM2 12h1v1h-1zM13 12h1v1h-1zM2 13h1v1h-1zM13 13h1v1h-1zM3 14h1v1h-1zM12 14h1v1h-1zM4 15h8v1h-8z", "a": "M4 1h8v1h-8zM3 2h10v1h-10zM3 3h10v1h-10zM3 4h10v1h-10zM4 5h8v1h-8zM3 6h1v1h-1zM7 6h2v1h-2zM12 6h1v1h-1zM3 7h1v1h-1zM6 7h4v1h-4zM12 7h1v1h-1zM3 8h10v1h-10zM3 9h4v1h-4zM9 9h4v1h-4zM3 10h10v1h-10zM3 11h2v1h-2zM11 11h2v1h-2z", "b": "M7 9h2v1h-2z", "c": "M2 4h1v1h-1zM13 4h1v1h-1zM2 5h2v1h-2zM12 5h2v1h-2zM2 6h1v1h-1zM13 6h1v1h-1zM2 7h1v1h-1zM13 7h1v1h-1zM2 8h1v1h-1zM13 8h1v1h-1zM2 9h1v1h-1zM13 9h1v1h-1zM3 12h10v1h-10zM3 13h10v1h-10zM4 14h8v1h-8z", "w": "M4 7h1v1h-1zM11 7h1v1h-1z"}, "iris": {"#": "M1 0h1v1h-1zM5 0h1v1h-1zM10 0h1v1h-1zM14 0h1v1h-1zM1 1h2v1h-2zM4 1h2v1h-2zM7 1h2v1h-2zM10 1h2v1h-2zM13 1h2v1h-2zM1 2h1v1h-1zM3 2h1v1h-1zM6 2h1v1h-1zM9 2h1v1h-1zM12 2h1v1h-1zM14 2h1v1h-1zM1 3h1v1h-1zM14 3h1v1h-1zM2 4h1v1h-1zM13 4h1v1h-1zM2 5h12v1h-12zM1 6h1v1h-1zM14 6h1v1h-1zM0 7h1v1h-1zM15 7h1v1h-1zM0 8h1v1h-1zM15 8h1v1h-1zM0 9h1v1h-1zM6 9h4v1h-4zM15 9h1v1h-1zM0 10h1v1h-1zM6 10h4v1h-4zM15 10h1v1h-1zM0 11h1v1h-1zM15 11h1v1h-1zM0 12h1v1h-1zM15 12h1v1h-1zM1 13h1v1h-1zM14 13h1v1h-1zM2 14h1v1h-1zM6 14h4v1h-4zM13 14h1v1h-1zM3 15h10v1h-10z", "a": "M2 6h12v1h-12zM1 7h3v1h-3zM12 7h3v1h-3zM1 8h2v1h-2zM13 8h2v1h-2zM1 9h2v1h-2zM13 9h2v1h-2zM1 10h2v1h-2zM13 10h2v1h-2zM1 11h2v1h-2zM13 11h2v1h-2zM1 12h3v1h-3zM12 12h3v1h-3zM2 13h12v1h-12zM3 14h3v1h-3zM10 14h3v1h-3z", "b": "M6 8h4v1h-4zM5 9h1v1h-1zM10 9h1v1h-1zM5 10h1v1h-1zM10 10h1v1h-1zM6 11h4v1h-4z", "c": "M2 2h1v1h-1zM4 2h2v1h-2zM7 2h2v1h-2zM10 2h2v1h-2zM13 2h1v1h-1zM2 3h12v1h-12zM3 4h10v1h-10z", "w": "M4 7h8v1h-8zM3 8h3v1h-3zM10 8h3v1h-3zM3 9h2v1h-2zM11 9h2v1h-2zM3 10h2v1h-2zM11 10h2v1h-2zM3 11h3v1h-3zM10 11h3v1h-3zM4 12h8v1h-8z"}, "regua": {"#": "M7 0h2v1h-2zM6 1h1v1h-1zM9 1h1v1h-1zM2 2h12v1h-12zM2 3h1v1h-1zM13 3h1v1h-1zM2 4h1v1h-1zM4 4h1v1h-1zM6 4h1v1h-1zM9 4h1v1h-1zM11 4h1v1h-1zM13 4h1v1h-1zM2 5h1v1h-1zM13 5h1v1h-1zM1 6h2v1h-2zM13 6h2v1h-2zM1 7h1v1h-1zM4 7h3v1h-3zM9 7h3v1h-3zM14 7h1v1h-1zM1 8h2v1h-2zM6 8h1v1h-1zM9 8h1v1h-1zM13 8h2v1h-2zM2 9h1v1h-1zM4 9h3v1h-3zM9 9h3v1h-3zM13 9h1v1h-1zM2 10h1v1h-1zM13 10h1v1h-1zM2 11h1v1h-1zM5 11h6v1h-6zM13 11h1v1h-1zM2 12h1v1h-1zM5 12h1v1h-1zM7 12h2v1h-2zM10 12h1v1h-1zM13 12h1v1h-1zM2 13h1v1h-1zM5 13h6v1h-6zM13 13h1v1h-1zM2 14h1v1h-1zM13 14h1v1h-1zM2 15h12v1h-12z", "a": "M3 3h10v1h-10zM3 4h1v1h-1zM5 4h1v1h-1zM7 4h2v1h-2zM10 4h1v1h-1zM12 4h1v1h-1zM3 5h10v1h-10z", "b": "M3 6h10v1h-10zM3 7h1v1h-1zM7 7h2v1h-2zM12 7h1v1h-1zM3 8h1v1h-1zM7 8h2v1h-2zM12 8h1v1h-1zM3 9h1v1h-1zM7 9h2v1h-2zM12 9h1v1h-1zM3 10h10v1h-10zM3 11h2v1h-2zM11 11h2v1h-2zM3 12h2v1h-2zM11 12h2v1h-2zM3 13h2v1h-2zM11 13h2v1h-2zM3 14h10v1h-10z", "c": "M7 1h2v1h-2zM2 7h1v1h-1zM13 7h1v1h-1zM5 8h1v1h-1zM10 8h1v1h-1z", "w": "M4 8h1v1h-1zM11 8h1v1h-1zM6 12h1v1h-1zM9 12h1v1h-1z"}, "sombra": {"#": "M5 0h6v1h-6zM3 1h2v1h-2zM11 1h2v1h-2zM2 2h1v1h-1zM13 2h1v1h-1zM2 3h1v1h-1zM13 3h1v1h-1zM1 4h1v1h-1zM6 4h4v1h-4zM14 4h1v1h-1zM1 5h1v1h-1zM5 5h6v1h-6zM14 5h1v1h-1zM1 6h1v1h-1zM5 6h1v1h-1zM10 6h1v1h-1zM14 6h1v1h-1zM1 7h1v1h-1zM5 7h1v1h-1zM10 7h1v1h-1zM14 7h1v1h-1zM1 8h1v1h-1zM5 8h6v1h-6zM14 8h1v1h-1zM1 9h1v1h-1zM5 9h6v1h-6zM14 9h1v1h-1zM1 10h1v1h-1zM6 10h4v1h-4zM14 10h1v1h-1zM1 11h1v1h-1zM7 11h2v1h-2zM14 11h1v1h-1zM0 12h1v1h-1zM15 12h1v1h-1zM0 13h1v1h-1zM15 13h1v1h-1zM0 14h1v1h-1zM15 14h1v1h-1zM0 15h16v1h-16z", "a": "M5 1h6v1h-6zM3 2h10v1h-10zM3 3h3v1h-3zM10 3h3v1h-3zM2 4h3v1h-3zM11 4h3v1h-3zM2 5h2v1h-2zM12 5h2v1h-2zM2 6h2v1h-2zM12 6h2v1h-2zM2 7h2v1h-2zM12 7h2v1h-2zM2 8h2v1h-2zM12 8h2v1h-2zM2 9h2v1h-2zM12 9h2v1h-2zM2 10h3v1h-3zM11 10h3v1h-3zM2 11h4v1h-4zM10 11h4v1h-4zM1 12h6v1h-6zM9 12h6v1h-6zM1 13h14v1h-14zM1 14h1v1h-1zM3 14h1v1h-1zM5 14h1v1h-1zM7 14h2v1h-2zM10 14h1v1h-1zM12 14h1v1h-1zM14 14h1v1h-1z", "b": "M6 3h4v1h-4zM5 4h1v1h-1zM10 4h1v1h-1zM4 5h1v1h-1zM11 5h1v1h-1zM4 6h1v1h-1zM11 6h1v1h-1zM4 7h1v1h-1zM11 7h1v1h-1zM4 8h1v1h-1zM11 8h1v1h-1zM4 9h1v1h-1zM11 9h1v1h-1zM5 10h1v1h-1zM10 10h1v1h-1zM6 11h1v1h-1zM9 11h1v1h-1zM7 12h2v1h-2zM2 14h1v1h-1zM4 14h1v1h-1zM6 14h1v1h-1zM9 14h1v1h-1zM11 14h1v1h-1zM13 14h1v1h-1z", "c": "M6 6h4v1h-4zM6 7h4v1h-4z", "w": ""}, "muralha": {"#": "M0 0h2v1h-2zM3 0h2v1h-2zM6 0h4v1h-4zM11 0h2v1h-2zM14 0h2v1h-2zM0 1h1v1h-1zM2 1h2v1h-2zM5 1h2v1h-2zM9 1h2v1h-2zM12 1h2v1h-2zM15 1h1v1h-1zM0 2h1v1h-1zM15 2h1v1h-1zM0 3h1v1h-1zM15 3h1v1h-1zM0 4h1v1h-1zM4 4h1v1h-1zM11 4h1v1h-1zM15 4h1v1h-1zM0 5h1v1h-1zM3 5h3v1h-3zM10 5h3v1h-3zM15 5h1v1h-1zM0 6h1v1h-1zM2 6h1v1h-1zM5 6h1v1h-1zM10 6h1v1h-1zM13 6h1v1h-1zM15 6h1v1h-1zM0 7h1v1h-1zM2 7h1v1h-1zM5 7h1v1h-1zM10 7h1v1h-1zM13 7h1v1h-1zM15 7h1v1h-1zM0 8h1v1h-1zM3 8h2v1h-2zM11 8h2v1h-2zM15 8h1v1h-1zM0 9h1v1h-1zM15 9h1v1h-1zM0 10h1v1h-1zM15 10h1v1h-1zM0 11h1v1h-1zM2 11h12v1h-12zM15 11h1v1h-1zM0 12h1v1h-1zM2 12h1v1h-1zM4 12h1v1h-1zM6 12h1v1h-1zM9 12h1v1h-1zM11 12h1v1h-1zM13 12h1v1h-1zM15 12h1v1h-1zM0 13h1v1h-1zM2 13h12v1h-12zM15 13h1v1h-1zM0 14h1v1h-1zM15 14h1v1h-1zM0 15h16v1h-16z", "a": "M1 1h1v1h-1zM4 1h1v1h-1zM7 1h2v1h-2zM11 1h1v1h-1zM14 1h1v1h-1zM1 2h14v1h-14zM1 4h3v1h-3zM5 4h6v1h-6zM12 4h3v1h-3zM1 5h2v1h-2zM6 5h4v1h-4zM13 5h2v1h-2zM1 6h1v1h-1zM6 6h4v1h-4zM14 6h1v1h-1zM1 7h1v1h-1zM6 7h4v1h-4zM14 7h1v1h-1zM1 8h2v1h-2zM5 8h6v1h-6zM13 8h2v1h-2zM1 10h14v1h-14zM1 11h1v1h-1zM14 11h1v1h-1zM1 12h1v1h-1zM14 12h1v1h-1zM1 13h1v1h-1zM14 13h1v1h-1zM1 14h14v1h-14z", "b": "M1 3h14v1h-14zM1 9h14v1h-14z", "c": "M3 6h2v1h-2zM11 6h2v1h-2zM3 7h2v1h-2zM11 7h2v1h-2z", "w": "M3 12h1v1h-1zM5 12h1v1h-1zM7 12h2v1h-2zM10 12h1v1h-1zM12 12h1v1h-1z"}, "zuca": {"#": "M3 1h10v1h-10zM2 2h1v1h-1zM13 2h1v1h-1zM1 3h1v1h-1zM14 3h1v1h-1zM1 4h1v1h-1zM3 4h2v1h-2zM11 4h2v1h-2zM14 4h1v1h-1zM0 5h1v1h-1zM4 5h1v1h-1zM11 5h1v1h-1zM15 5h1v1h-1zM0 6h1v1h-1zM4 6h1v1h-1zM11 6h1v1h-1zM15 6h1v1h-1zM0 7h1v1h-1zM15 7h1v1h-1zM0 8h1v1h-1zM2 8h12v1h-12zM15 8h1v1h-1zM0 9h1v1h-1zM2 9h1v1h-1zM4 9h1v1h-1zM6 9h1v1h-1zM9 9h1v1h-1zM11 9h1v1h-1zM13 9h1v1h-1zM15 9h1v1h-1zM0 10h1v1h-1zM2 10h1v1h-1zM13 10h1v1h-1zM15 10h1v1h-1zM0 11h1v1h-1zM2 11h1v1h-1zM13 11h1v1h-1zM15 11h1v1h-1zM0 12h1v1h-1zM2 12h1v1h-1zM4 12h1v1h-1zM6 12h1v1h-1zM9 12h1v1h-1zM11 12h1v1h-1zM13 12h1v1h-1zM15 12h1v1h-1zM0 13h1v1h-1zM3 13h10v1h-10zM15 13h1v1h-1zM1 14h1v1h-1zM14 14h1v1h-1zM2 15h12v1h-12z", "a": "M3 2h10v1h-10zM2 3h12v1h-12zM2 4h1v1h-1zM5 4h6v1h-6zM13 4h1v1h-1zM1 5h2v1h-2zM5 5h6v1h-6zM13 5h2v1h-2zM1 6h2v1h-2zM5 6h6v1h-6zM13 6h2v1h-2zM1 7h14v1h-14zM1 8h1v1h-1zM14 8h1v1h-1zM1 9h1v1h-1zM14 9h1v1h-1zM1 10h1v1h-1zM14 10h1v1h-1zM1 11h1v1h-1zM14 11h1v1h-1zM1 12h1v1h-1zM14 12h1v1h-1zM1 13h2v1h-2zM13 13h2v1h-2zM2 14h4v1h-4zM10 14h4v1h-4z", "b": "M6 14h4v1h-4z", "c": "M3 10h10v1h-10zM3 11h10v1h-10z", "w": "M3 5h1v1h-1zM12 5h1v1h-1zM3 6h1v1h-1zM12 6h1v1h-1zM3 9h1v1h-1zM5 9h1v1h-1zM7 9h2v1h-2zM10 9h1v1h-1zM12 9h1v1h-1zM3 12h1v1h-1zM5 12h1v1h-1zM7 12h2v1h-2zM10 12h1v1h-1zM12 12h1v1h-1z"}, "tridente": {"#": "M0 0h1v1h-1zM6 0h1v1h-1zM9 0h1v1h-1zM15 0h1v1h-1zM0 1h2v1h-2zM5 1h2v1h-2zM9 1h2v1h-2zM14 1h2v1h-2zM0 2h1v1h-1zM2 2h1v1h-1zM5 2h1v1h-1zM7 2h2v1h-2zM10 2h1v1h-1zM13 2h1v1h-1zM15 2h1v1h-1zM0 3h1v1h-1zM2 3h1v1h-1zM5 3h1v1h-1zM7 3h2v1h-2zM10 3h1v1h-1zM13 3h1v1h-1zM15 3h1v1h-1zM0 4h1v1h-1zM3 4h2v1h-2zM7 4h2v1h-2zM11 4h2v1h-2zM15 4h1v1h-1zM1 5h1v1h-1zM14 5h1v1h-1zM2 6h2v1h-2zM12 6h2v1h-2zM1 7h1v1h-1zM14 7h1v1h-1zM1 8h1v1h-1zM3 8h2v1h-2zM11 8h2v1h-2zM14 8h1v1h-1zM1 9h1v1h-1zM5 9h1v1h-1zM10 9h1v1h-1zM14 9h1v1h-1zM1 10h1v1h-1zM5 10h1v1h-1zM10 10h1v1h-1zM14 10h1v1h-1zM1 11h1v1h-1zM14 11h1v1h-1zM1 12h1v1h-1zM4 12h8v1h-8zM14 12h1v1h-1zM2 13h1v1h-1zM13 13h1v1h-1zM3 14h1v1h-1zM12 14h1v1h-1zM4 15h8v1h-8z", "a": "M4 6h8v1h-8zM2 7h12v1h-12zM2 8h1v1h-1zM5 8h6v1h-6zM13 8h1v1h-1zM2 9h2v1h-2zM6 9h4v1h-4zM12 9h2v1h-2zM2 10h2v1h-2zM6 10h4v1h-4zM12 10h2v1h-2zM2 11h12v1h-12zM2 12h2v1h-2zM12 12h2v1h-2zM3 13h3v1h-3zM10 13h3v1h-3zM4 14h2v1h-2zM10 14h2v1h-2z", "b": "M6 14h4v1h-4z", "c": "M1 2h1v1h-1zM6 2h1v1h-1zM9 2h1v1h-1zM14 2h1v1h-1zM1 3h1v1h-1zM6 3h1v1h-1zM9 3h1v1h-1zM14 3h1v1h-1zM1 4h2v1h-2zM5 4h2v1h-2zM9 4h2v1h-2zM13 4h2v1h-2zM2 5h12v1h-12z", "w": "M4 9h1v1h-1zM11 9h1v1h-1zM4 10h1v1h-1zM11 10h1v1h-1zM6 13h4v1h-4z"}, "agulha": {"#": "M7 0h2v1h-2zM6 1h1v1h-1zM9 1h1v1h-1zM6 2h1v1h-1zM9 2h1v1h-1zM5 3h1v1h-1zM10 3h1v1h-1zM5 4h2v1h-2zM9 4h2v1h-2zM4 5h1v1h-1zM11 5h1v1h-1zM3 6h1v1h-1zM12 6h1v1h-1zM2 7h1v1h-1zM13 7h1v1h-1zM2 8h1v1h-1zM4 8h2v1h-2zM10 8h2v1h-2zM13 8h1v1h-1zM2 9h1v1h-1zM5 9h1v1h-1zM10 9h1v1h-1zM13 9h1v1h-1zM2 10h1v1h-1zM13 10h1v1h-1zM2 11h1v1h-1zM7 11h2v1h-2zM13 11h1v1h-1zM3 12h1v1h-1zM7 12h2v1h-2zM12 12h1v1h-1zM3 13h1v1h-1zM12 13h1v1h-1zM4 14h1v1h-1zM11 14h1v1h-1zM5 15h6v1h-6z", "a": "M5 5h6v1h-6zM4 6h8v1h-8zM3 7h10v1h-10zM3 8h1v1h-1zM6 8h4v1h-4zM12 8h1v1h-1zM3 9h1v1h-1zM6 9h4v1h-4zM12 9h1v1h-1zM3 10h10v1h-10zM3 11h4v1h-4zM9 11h4v1h-4zM4 12h3v1h-3zM9 12h3v1h-3zM6 13h4v1h-4z", "b": "M4 13h2v1h-2zM10 13h2v1h-2zM5 14h6v1h-6z", "c": "M7 1h2v1h-2zM7 2h2v1h-2zM6 3h4v1h-4zM7 4h2v1h-2z", "w": "M4 9h1v1h-1zM11 9h1v1h-1z"}, "brasa": {"#": "M6 0h1v1h-1zM9 0h1v1h-1zM5 1h1v1h-1zM7 1h2v1h-2zM10 1h1v1h-1zM3 2h1v1h-1zM5 2h1v1h-1zM10 2h1v1h-1zM12 2h1v1h-1zM2 3h1v1h-1zM4 3h2v1h-2zM10 3h2v1h-2zM13 3h1v1h-1zM2 4h1v1h-1zM13 4h1v1h-1zM2 5h2v1h-2zM12 5h2v1h-2zM1 6h1v1h-1zM4 6h3v1h-3zM9 6h3v1h-3zM14 6h1v1h-1zM1 7h1v1h-1zM7 7h2v1h-2zM14 7h1v1h-1zM0 8h1v1h-1zM3 8h2v1h-2zM11 8h2v1h-2zM15 8h1v1h-1zM0 9h1v1h-1zM4 9h1v1h-1zM11 9h1v1h-1zM15 9h1v1h-1zM0 10h1v1h-1zM4 10h1v1h-1zM11 10h1v1h-1zM15 10h1v1h-1zM0 11h1v1h-1zM15 11h1v1h-1zM0 12h1v1h-1zM5 12h6v1h-6zM15 12h1v1h-1zM1 13h1v1h-1zM14 13h1v1h-1zM2 14h1v1h-1zM13 14h1v1h-1zM3 15h10v1h-10z", "a": "M2 6h2v1h-2zM12 6h2v1h-2zM2 7h5v1h-5zM9 7h5v1h-5zM1 8h2v1h-2zM5 8h6v1h-6zM13 8h2v1h-2zM1 9h2v1h-2zM5 9h6v1h-6zM13 9h2v1h-2zM1 10h2v1h-2zM5 10h6v1h-6zM13 10h2v1h-2zM1 11h14v1h-14zM1 12h1v1h-1zM3 12h2v1h-2zM11 12h2v1h-2zM14 12h1v1h-1zM3 13h10v1h-10zM6 14h4v1h-4z", "b": "M2 12h1v1h-1zM13 12h1v1h-1zM2 13h1v1h-1zM13 13h1v1h-1zM3 14h3v1h-3zM10 14h3v1h-3z", "c": "M6 1h1v1h-1zM9 1h1v1h-1zM6 2h4v1h-4zM3 3h1v1h-1zM6 3h4v1h-4zM12 3h1v1h-1zM3 4h3v1h-3zM10 4h3v1h-3zM4 5h1v1h-1zM11 5h1v1h-1zM3 9h1v1h-1zM12 9h1v1h-1zM3 10h1v1h-1zM12 10h1v1h-1z", "w": "M6 4h4v1h-4zM5 5h6v1h-6zM7 6h2v1h-2z"}, "cortina": {"#": "M0 0h16v1h-16zM0 1h1v1h-1zM15 1h1v1h-1zM0 2h16v1h-16zM0 3h1v1h-1zM3 3h1v1h-1zM6 3h1v1h-1zM9 3h1v1h-1zM12 3h1v1h-1zM15 3h1v1h-1zM0 4h1v1h-1zM3 4h1v1h-1zM6 4h4v1h-4zM12 4h1v1h-1zM15 4h1v1h-1zM0 5h1v1h-1zM3 5h1v1h-1zM5 5h1v1h-1zM10 5h1v1h-1zM12 5h1v1h-1zM15 5h1v1h-1zM0 6h1v1h-1zM3 6h1v1h-1zM5 6h1v1h-1zM7 6h2v1h-2zM10 6h1v1h-1zM12 6h1v1h-1zM15 6h1v1h-1zM0 7h1v1h-1zM3 7h1v1h-1zM5 7h1v1h-1zM7 7h2v1h-2zM10 7h1v1h-1zM12 7h1v1h-1zM15 7h1v1h-1zM0 8h1v1h-1zM3 8h1v1h-1zM5 8h1v1h-1zM10 8h1v1h-1zM12 8h1v1h-1zM15 8h1v1h-1zM0 9h1v1h-1zM3 9h1v1h-1zM6 9h4v1h-4zM12 9h1v1h-1zM15 9h1v1h-1zM0 10h1v1h-1zM3 10h1v1h-1zM6 10h1v1h-1zM9 10h1v1h-1zM12 10h1v1h-1zM15 10h1v1h-1zM0 11h1v1h-1zM3 11h1v1h-1zM5 11h1v1h-1zM10 11h1v1h-1zM12 11h1v1h-1zM15 11h1v1h-1zM0 12h1v1h-1zM3 12h1v1h-1zM5 12h1v1h-1zM10 12h1v1h-1zM12 12h1v1h-1zM15 12h1v1h-1zM0 13h1v1h-1zM3 13h1v1h-1zM6 13h1v1h-1zM9 13h1v1h-1zM12 13h1v1h-1zM15 13h1v1h-1zM0 14h1v1h-1zM3 14h1v1h-1zM6 14h1v1h-1zM9 14h1v1h-1zM12 14h1v1h-1zM15 14h1v1h-1zM0 15h16v1h-16z", "a": "M1 3h2v1h-2zM4 3h2v1h-2zM10 3h2v1h-2zM13 3h2v1h-2zM1 4h2v1h-2zM4 4h2v1h-2zM10 4h2v1h-2zM13 4h2v1h-2zM1 5h2v1h-2zM4 5h1v1h-1zM11 5h1v1h-1zM13 5h2v1h-2zM1 6h2v1h-2zM4 6h1v1h-1zM11 6h1v1h-1zM13 6h2v1h-2zM1 7h2v1h-2zM4 7h1v1h-1zM11 7h1v1h-1zM13 7h2v1h-2zM1 8h2v1h-2zM4 8h1v1h-1zM11 8h1v1h-1zM13 8h2v1h-2zM1 9h2v1h-2zM4 9h2v1h-2zM10 9h2v1h-2zM13 9h2v1h-2zM1 11h2v1h-2zM4 11h1v1h-1zM11 11h1v1h-1zM13 11h2v1h-2zM1 12h2v1h-2zM4 12h1v1h-1zM11 12h1v1h-1zM13 12h2v1h-2zM1 13h2v1h-2zM4 13h2v1h-2zM10 13h2v1h-2zM13 13h2v1h-2zM1 14h2v1h-2zM4 14h2v1h-2zM10 14h2v1h-2zM13 14h2v1h-2z", "b": "M1 1h14v1h-14z", "c": "M1 10h2v1h-2zM4 10h2v1h-2zM10 10h2v1h-2zM13 10h2v1h-2z", "w": "M6 5h4v1h-4zM6 6h1v1h-1zM9 6h1v1h-1zM6 7h1v1h-1zM9 7h1v1h-1zM6 8h4v1h-4z"}, "tunel": {"#": "M3 0h10v1h-10zM2 1h1v1h-1zM13 1h1v1h-1zM1 2h1v1h-1zM14 2h1v1h-1zM1 3h1v1h-1zM3 3h10v1h-10zM14 3h1v1h-1zM1 4h1v1h-1zM3 4h1v1h-1zM12 4h1v1h-1zM14 4h1v1h-1zM1 5h1v1h-1zM3 5h1v1h-1zM5 5h2v1h-2zM9 5h2v1h-2zM12 5h1v1h-1zM14 5h1v1h-1zM1 6h1v1h-1zM3 6h1v1h-1zM5 6h2v1h-2zM9 6h2v1h-2zM12 6h1v1h-1zM14 6h1v1h-1zM1 7h1v1h-1zM3 7h1v1h-1zM12 7h1v1h-1zM14 7h1v1h-1zM1 8h1v1h-1zM3 8h10v1h-10zM14 8h1v1h-1zM1 9h1v1h-1zM14 9h1v1h-1zM1 10h1v1h-1zM6 10h1v1h-1zM9 10h1v1h-1zM14 10h1v1h-1zM1 11h1v1h-1zM6 11h1v1h-1zM9 11h1v1h-1zM14 11h1v1h-1zM1 12h1v1h-1zM14 12h1v1h-1zM1 13h14v1h-14zM2 14h1v1h-1zM4 14h1v1h-1zM6 14h1v1h-1zM9 14h1v1h-1zM11 14h1v1h-1zM13 14h1v1h-1zM1 15h14v1h-14z", "a": "M3 1h10v1h-10zM2 2h12v1h-12zM2 3h1v1h-1zM13 3h1v1h-1zM2 4h1v1h-1zM13 4h1v1h-1zM2 5h1v1h-1zM13 5h1v1h-1zM2 6h1v1h-1zM13 6h1v1h-1zM2 7h1v1h-1zM13 7h1v1h-1zM2 8h1v1h-1zM13 8h1v1h-1zM2 9h12v1h-12zM2 10h1v1h-1zM5 10h1v1h-1zM10 10h1v1h-1zM13 10h1v1h-1zM2 11h1v1h-1zM5 11h1v1h-1zM10 11h1v1h-1zM13 11h1v1h-1zM2 12h12v1h-12z", "b": "M7 10h2v1h-2zM7 11h2v1h-2zM3 14h1v1h-1zM5 14h1v1h-1zM7 14h2v1h-2zM10 14h1v1h-1zM12 14h1v1h-1z", "c": "M3 10h2v1h-2zM11 10h2v1h-2zM3 11h2v1h-2zM11 11h2v1h-2z", "w": "M4 4h8v1h-8zM4 5h1v1h-1zM7 5h2v1h-2zM11 5h1v1h-1zM4 6h1v1h-1zM7 6h2v1h-2zM11 6h1v1h-1zM4 7h8v1h-8z"}, "oferta": {"#": "M2 0h3v1h-3zM11 0h3v1h-3zM1 1h1v1h-1zM5 1h1v1h-1zM10 1h1v1h-1zM14 1h1v1h-1zM1 2h1v1h-1zM3 2h2v1h-2zM6 2h1v1h-1zM9 2h1v1h-1zM11 2h2v1h-2zM14 2h1v1h-1zM2 3h1v1h-1zM6 3h1v1h-1zM9 3h1v1h-1zM13 3h1v1h-1zM3 4h4v1h-4zM9 4h4v1h-4zM0 5h16v1h-16zM0 6h1v1h-1zM6 6h1v1h-1zM9 6h1v1h-1zM15 6h1v1h-1zM0 7h1v1h-1zM6 7h1v1h-1zM9 7h1v1h-1zM15 7h1v1h-1zM0 8h16v1h-16zM1 9h1v1h-1zM6 9h1v1h-1zM9 9h1v1h-1zM14 9h1v1h-1zM1 10h1v1h-1zM3 10h2v1h-2zM6 10h1v1h-1zM9 10h1v1h-1zM11 10h2v1h-2zM14 10h1v1h-1zM1 11h1v1h-1zM4 11h1v1h-1zM6 11h1v1h-1zM9 11h1v1h-1zM11 11h1v1h-1zM14 11h1v1h-1zM1 12h1v1h-1zM6 12h1v1h-1zM9 12h1v1h-1zM14 12h1v1h-1zM1 13h1v1h-1zM4 13h3v1h-3zM9 13h3v1h-3zM14 13h1v1h-1zM1 14h1v1h-1zM6 14h1v1h-1zM9 14h1v1h-1zM14 14h1v1h-1zM1 15h14v1h-14z", "a": "M1 6h5v1h-5zM10 6h5v1h-5zM1 7h5v1h-5zM10 7h5v1h-5zM2 9h4v1h-4zM10 9h4v1h-4zM2 10h1v1h-1zM5 10h1v1h-1zM10 10h1v1h-1zM13 10h1v1h-1zM2 11h1v1h-1zM5 11h1v1h-1zM10 11h1v1h-1zM13 11h1v1h-1zM2 12h4v1h-4zM10 12h4v1h-4zM2 13h2v1h-2zM12 13h2v1h-2z", "b": "M2 14h4v1h-4zM10 14h4v1h-4z", "c": "M2 1h3v1h-3zM11 1h3v1h-3zM2 2h1v1h-1zM5 2h1v1h-1zM10 2h1v1h-1zM13 2h1v1h-1zM3 3h3v1h-3zM7 3h2v1h-2zM10 3h3v1h-3zM7 4h2v1h-2zM7 6h2v1h-2zM7 7h2v1h-2zM7 9h2v1h-2zM7 10h2v1h-2zM7 11h2v1h-2zM7 12h2v1h-2zM7 13h2v1h-2zM7 14h2v1h-2z", "w": "M3 11h1v1h-1zM12 11h1v1h-1z"}, "tormenta": {"#": "M4 0h3v1h-3zM9 0h3v1h-3zM3 1h1v1h-1zM7 1h2v1h-2zM12 1h1v1h-1zM2 2h1v1h-1zM13 2h1v1h-1zM1 3h2v1h-2zM13 3h2v1h-2zM0 4h1v1h-1zM15 4h1v1h-1zM0 5h1v1h-1zM3 5h2v1h-2zM11 5h2v1h-2zM15 5h1v1h-1zM0 6h1v1h-1zM4 6h2v1h-2zM10 6h2v1h-2zM15 6h1v1h-1zM0 7h1v1h-1zM5 7h1v1h-1zM10 7h1v1h-1zM15 7h1v1h-1zM0 8h1v1h-1zM15 8h1v1h-1zM0 9h1v1h-1zM5 9h6v1h-6zM15 9h1v1h-1zM1 10h1v1h-1zM14 10h1v1h-1zM2 11h12v1h-12zM3 12h1v1h-1zM6 12h1v1h-1zM9 12h1v1h-1zM12 12h1v1h-1zM2 13h1v1h-1zM5 13h2v1h-2zM9 13h2v1h-2zM13 13h1v1h-1zM2 14h2v1h-2zM5 14h1v1h-1zM10 14h1v1h-1zM12 14h2v1h-2zM3 15h2v1h-2zM11 15h2v1h-2z", "a": "M4 1h3v1h-3zM9 1h3v1h-3zM3 2h10v1h-10zM3 3h10v1h-10zM1 4h14v1h-14zM1 5h2v1h-2zM5 5h6v1h-6zM13 5h2v1h-2zM1 6h3v1h-3zM6 6h4v1h-4zM12 6h3v1h-3zM1 7h3v1h-3zM6 7h4v1h-4zM12 7h3v1h-3zM1 8h14v1h-14zM3 9h2v1h-2zM11 9h2v1h-2z", "b": "M1 9h2v1h-2zM13 9h2v1h-2zM2 10h12v1h-12z", "c": "M4 12h2v1h-2zM10 12h2v1h-2zM3 13h2v1h-2zM11 13h2v1h-2zM4 14h1v1h-1zM11 14h1v1h-1z", "w": "M4 7h1v1h-1zM11 7h1v1h-1z"}, "estaca": {"#": "M7 0h2v1h-2zM6 1h1v1h-1zM9 1h1v1h-1zM5 2h1v1h-1zM10 2h1v1h-1zM4 3h1v1h-1zM11 3h1v1h-1zM3 4h1v1h-1zM12 4h1v1h-1zM2 5h1v1h-1zM13 5h1v1h-1zM2 6h1v1h-1zM4 6h2v1h-2zM10 6h2v1h-2zM13 6h1v1h-1zM2 7h1v1h-1zM5 7h1v1h-1zM10 7h1v1h-1zM13 7h1v1h-1zM2 8h1v1h-1zM13 8h1v1h-1zM2 9h1v1h-1zM6 9h4v1h-4zM13 9h1v1h-1zM2 10h1v1h-1zM13 10h1v1h-1zM2 11h1v1h-1zM13 11h1v1h-1zM1 12h14v1h-14zM0 13h1v1h-1zM15 13h1v1h-1zM0 14h1v1h-1zM15 14h1v1h-1zM0 15h16v1h-16z", "a": "M7 1h2v1h-2zM6 2h4v1h-4zM5 3h6v1h-6zM4 4h8v1h-8zM3 5h10v1h-10zM3 6h1v1h-1zM6 6h4v1h-4zM12 6h1v1h-1zM3 7h1v1h-1zM6 7h4v1h-4zM12 7h1v1h-1zM3 8h10v1h-10zM3 9h3v1h-3zM10 9h3v1h-3zM3 10h10v1h-10z", "b": "M3 11h10v1h-10z", "c": "M1 13h14v1h-14zM1 14h14v1h-14z", "w": "M4 7h1v1h-1zM11 7h1v1h-1z"}, "mirante": {"#": "M1 0h4v1h-4zM11 0h4v1h-4zM1 1h1v1h-1zM4 1h1v1h-1zM11 1h1v1h-1zM14 1h1v1h-1zM0 2h1v1h-1zM5 2h6v1h-6zM15 2h1v1h-1zM0 3h1v1h-1zM5 3h1v1h-1zM10 3h1v1h-1zM15 3h1v1h-1zM0 4h1v1h-1zM5 4h1v1h-1zM10 4h1v1h-1zM15 4h1v1h-1zM0 5h1v1h-1zM15 5h1v1h-1zM0 6h1v1h-1zM15 6h1v1h-1zM0 7h16v1h-16zM0 8h1v1h-1zM5 8h6v1h-6zM15 8h1v1h-1zM0 9h1v1h-1zM3 9h1v1h-1zM5 9h1v1h-1zM10 9h1v1h-1zM12 9h1v1h-1zM15 9h1v1h-1zM0 10h1v1h-1zM3 10h1v1h-1zM5 10h1v1h-1zM10 10h1v1h-1zM12 10h1v1h-1zM15 10h1v1h-1zM0 11h1v1h-1zM5 11h1v1h-1zM10 11h1v1h-1zM15 11h1v1h-1zM0 12h6v1h-6zM10 12h6v1h-6zM3 13h1v1h-1zM6 13h4v1h-4zM12 13h1v1h-1zM3 14h1v1h-1zM12 14h1v1h-1zM3 15h10v1h-10z", "a": "M1 2h4v1h-4zM11 2h4v1h-4zM1 3h4v1h-4zM11 3h4v1h-4zM1 4h4v1h-4zM11 4h4v1h-4zM1 5h14v1h-14zM1 6h14v1h-14zM6 10h4v1h-4zM6 11h4v1h-4zM6 12h4v1h-4zM4 13h2v1h-2zM10 13h2v1h-2zM4 14h8v1h-8z", "b": "M2 1h2v1h-2zM12 1h2v1h-2zM6 3h4v1h-4zM6 4h4v1h-4zM6 9h4v1h-4z", "c": "M1 8h4v1h-4zM11 8h4v1h-4zM1 9h1v1h-1zM4 9h1v1h-1zM11 9h1v1h-1zM14 9h1v1h-1zM1 10h1v1h-1zM4 10h1v1h-1zM11 10h1v1h-1zM14 10h1v1h-1zM1 11h4v1h-4zM11 11h4v1h-4z", "w": "M2 9h1v1h-1zM13 9h1v1h-1zM2 10h1v1h-1zM13 10h1v1h-1z"}, "cabrito": {"#": "M2 0h2v1h-2zM12 0h2v1h-2zM1 1h1v1h-1zM4 1h1v1h-1zM11 1h1v1h-1zM14 1h1v1h-1zM1 2h1v1h-1zM3 2h2v1h-2zM11 2h2v1h-2zM14 2h1v1h-1zM2 3h1v1h-1zM5 3h6v1h-6zM13 3h1v1h-1zM2 4h1v1h-1zM13 4h1v1h-1zM0 5h2v1h-2zM3 5h1v1h-1zM12 5h1v1h-1zM14 5h2v1h-2zM0 6h1v1h-1zM2 6h1v1h-1zM13 6h1v1h-1zM15 6h1v1h-1zM0 7h1v1h-1zM4 7h2v1h-2zM10 7h2v1h-2zM15 7h1v1h-1zM1 8h2v1h-2zM5 8h1v1h-1zM10 8h1v1h-1zM13 8h2v1h-2zM2 9h1v1h-1zM13 9h1v1h-1zM2 10h1v1h-1zM13 10h1v1h-1zM3 11h1v1h-1zM12 11h1v1h-1zM3 12h1v1h-1zM6 12h1v1h-1zM9 12h1v1h-1zM12 12h1v1h-1zM3 13h1v1h-1zM12 13h1v1h-1zM4 14h1v1h-1zM11 14h1v1h-1zM5 15h6v1h-6z", "a": "M5 4h6v1h-6zM4 5h8v1h-8zM1 6h1v1h-1zM3 6h10v1h-10zM14 6h1v1h-1zM1 7h3v1h-3zM6 7h4v1h-4zM12 7h3v1h-3zM3 8h1v1h-1zM6 8h4v1h-4zM12 8h1v1h-1zM3 9h10v1h-10zM3 10h10v1h-10zM4 11h1v1h-1zM11 11h1v1h-1zM4 12h1v1h-1zM11 12h1v1h-1zM5 14h6v1h-6z", "b": "M5 11h6v1h-6zM5 12h1v1h-1zM7 12h2v1h-2zM10 12h1v1h-1zM4 13h8v1h-8z", "c": "M2 1h2v1h-2zM12 1h2v1h-2zM2 2h1v1h-1zM13 2h1v1h-1zM3 3h2v1h-2zM11 3h2v1h-2zM3 4h2v1h-2zM11 4h2v1h-2z", "w": "M4 8h1v1h-1zM11 8h1v1h-1z"}, "toco": {"#": "M2 1h12v1h-12zM1 2h1v1h-1zM14 2h1v1h-1zM0 3h1v1h-1zM3 3h3v1h-3zM10 3h3v1h-3zM15 3h1v1h-1zM0 4h1v1h-1zM3 4h1v1h-1zM6 4h4v1h-4zM12 4h1v1h-1zM15 4h1v1h-1zM0 5h1v1h-1zM15 5h1v1h-1zM0 6h16v1h-16zM1 7h1v1h-1zM14 7h1v1h-1zM1 8h1v1h-1zM3 8h2v1h-2zM11 8h2v1h-2zM14 8h1v1h-1zM1 9h1v1h-1zM4 9h1v1h-1zM11 9h1v1h-1zM14 9h1v1h-1zM1 10h1v1h-1zM14 10h1v1h-1zM1 11h1v1h-1zM5 11h6v1h-6zM14 11h1v1h-1zM1 12h1v1h-1zM14 12h1v1h-1zM0 13h1v1h-1zM15 13h1v1h-1zM0 14h1v1h-1zM15 14h1v1h-1zM0 15h16v1h-16z", "a": "M2 7h12v1h-12zM2 8h1v1h-1zM5 8h6v1h-6zM13 8h1v1h-1zM2 9h1v1h-1zM5 9h6v1h-6zM13 9h1v1h-1zM2 10h12v1h-12zM2 11h3v1h-3zM11 11h3v1h-3zM2 12h1v1h-1zM4 12h8v1h-8zM13 12h1v1h-1zM1 13h2v1h-2zM4 13h2v1h-2zM7 13h2v1h-2zM10 13h2v1h-2zM13 13h2v1h-2zM1 14h1v1h-1zM4 14h1v1h-1zM7 14h2v1h-2zM11 14h1v1h-1zM14 14h1v1h-1z", "b": "M3 12h1v1h-1zM12 12h1v1h-1zM3 13h1v1h-1zM6 13h1v1h-1zM9 13h1v1h-1zM12 13h1v1h-1zM2 14h2v1h-2zM5 14h2v1h-2zM9 14h2v1h-2zM12 14h2v1h-2z", "c": "M2 2h12v1h-12zM1 3h2v1h-2zM6 3h4v1h-4zM13 3h2v1h-2zM1 4h2v1h-2zM4 4h2v1h-2zM10 4h2v1h-2zM13 4h2v1h-2zM1 5h14v1h-14z", "w": "M3 9h1v1h-1zM12 9h1v1h-1z"}, "bussola": {"#": "M6 0h4v1h-4zM6 1h1v1h-1zM9 1h1v1h-1zM5 2h6v1h-6zM3 3h2v1h-2zM11 3h2v1h-2zM2 4h1v1h-1zM13 4h1v1h-1zM1 5h1v1h-1zM14 5h1v1h-1zM1 6h1v1h-1zM3 6h2v1h-2zM11 6h2v1h-2zM14 6h1v1h-1zM1 7h1v1h-1zM4 7h1v1h-1zM11 7h1v1h-1zM14 7h1v1h-1zM0 8h1v1h-1zM15 8h1v1h-1zM0 9h1v1h-1zM15 9h1v1h-1zM1 10h1v1h-1zM14 10h1v1h-1zM1 11h1v1h-1zM14 11h1v1h-1zM1 12h1v1h-1zM4 12h8v1h-8zM14 12h1v1h-1zM2 13h1v1h-1zM13 13h1v1h-1zM3 14h2v1h-2zM11 14h2v1h-2zM5 15h6v1h-6z", "a": "M5 3h6v1h-6zM3 4h4v1h-4zM9 4h4v1h-4zM2 5h5v1h-5zM9 5h5v1h-5zM2 6h1v1h-1zM5 6h2v1h-2zM9 6h2v1h-2zM13 6h1v1h-1zM2 7h1v1h-1zM5 7h2v1h-2zM9 7h2v1h-2zM13 7h1v1h-1zM1 8h6v1h-6zM9 8h6v1h-6zM1 9h5v1h-5zM10 9h5v1h-5zM2 10h4v1h-4zM10 10h4v1h-4zM2 11h5v1h-5zM9 11h5v1h-5zM2 12h2v1h-2zM12 12h2v1h-2zM3 13h10v1h-10zM5 14h6v1h-6z", "b": "M7 1h2v1h-2zM6 9h4v1h-4zM6 10h4v1h-4zM7 11h2v1h-2z", "c": "M7 4h2v1h-2zM7 5h2v1h-2zM7 6h2v1h-2zM7 7h2v1h-2zM7 8h2v1h-2z", "w": "M3 7h1v1h-1zM12 7h1v1h-1z"}, "colina": {"#": "M7 0h2v1h-2zM2 1h1v1h-1zM5 1h1v1h-1zM10 1h1v1h-1zM13 1h1v1h-1zM2 2h2v1h-2zM5 2h2v1h-2zM9 2h2v1h-2zM12 2h2v1h-2zM2 3h1v1h-1zM5 3h1v1h-1zM10 3h1v1h-1zM13 3h1v1h-1zM2 4h1v1h-1zM13 4h1v1h-1zM2 5h12v1h-12zM3 6h1v1h-1zM12 6h1v1h-1zM2 7h1v1h-1zM13 7h1v1h-1zM1 8h1v1h-1zM4 8h2v1h-2zM10 8h2v1h-2zM14 8h1v1h-1zM1 9h1v1h-1zM6 9h1v1h-1zM9 9h1v1h-1zM14 9h1v1h-1zM1 10h1v1h-1zM14 10h1v1h-1zM0 11h1v1h-1zM6 11h4v1h-4zM15 11h1v1h-1zM0 12h1v1h-1zM15 12h1v1h-1zM0 13h1v1h-1zM15 13h1v1h-1zM0 14h1v1h-1zM15 14h1v1h-1zM0 15h16v1h-16z", "a": "M4 6h8v1h-8zM3 7h10v1h-10zM2 8h2v1h-2zM6 8h4v1h-4zM12 8h2v1h-2zM2 9h3v1h-3zM7 9h2v1h-2zM11 9h3v1h-3zM2 10h12v1h-12zM1 11h5v1h-5zM10 11h5v1h-5zM1 12h1v1h-1zM4 12h8v1h-8zM14 12h1v1h-1zM6 13h4v1h-4z", "b": "M2 12h2v1h-2zM12 12h2v1h-2zM1 13h5v1h-5zM10 13h5v1h-5zM1 14h14v1h-14z", "c": "M7 1h2v1h-2zM7 2h2v1h-2zM3 3h2v1h-2zM6 3h4v1h-4zM11 3h2v1h-2zM3 4h10v1h-10z", "w": "M5 9h1v1h-1zM10 9h1v1h-1z"}, "martelo": {"#": "M0 1h16v1h-16zM0 2h1v1h-1zM15 2h1v1h-1zM0 3h1v1h-1zM3 3h2v1h-2zM11 3h2v1h-2zM15 3h1v1h-1zM0 4h1v1h-1zM4 4h1v1h-1zM11 4h1v1h-1zM15 4h1v1h-1zM0 5h1v1h-1zM15 5h1v1h-1zM0 6h1v1h-1zM4 6h8v1h-8zM15 6h1v1h-1zM0 7h1v1h-1zM15 7h1v1h-1zM0 8h16v1h-16zM5 9h1v1h-1zM10 9h1v1h-1zM5 10h1v1h-1zM10 10h1v1h-1zM5 11h1v1h-1zM10 11h1v1h-1zM5 12h1v1h-1zM10 12h1v1h-1zM5 13h1v1h-1zM10 13h1v1h-1zM5 14h1v1h-1zM10 14h1v1h-1zM5 15h6v1h-6z", "a": "M1 2h14v1h-14zM1 3h2v1h-2zM5 3h6v1h-6zM13 3h2v1h-2zM1 4h2v1h-2zM5 4h6v1h-6zM13 4h2v1h-2zM1 5h14v1h-14zM1 6h3v1h-3zM12 6h3v1h-3z", "b": "M1 7h14v1h-14z", "c": "M6 9h4v1h-4zM6 10h4v1h-4zM6 11h4v1h-4zM6 12h4v1h-4zM6 13h4v1h-4zM6 14h4v1h-4z", "w": "M3 4h1v1h-1zM12 4h1v1h-1z"}, "vespa": {"#": "M2 0h1v1h-1zM13 0h1v1h-1zM3 1h1v1h-1zM12 1h1v1h-1zM4 2h8v1h-8zM3 3h1v1h-1zM12 3h1v1h-1zM2 4h1v1h-1zM4 4h2v1h-2zM10 4h2v1h-2zM13 4h1v1h-1zM2 5h1v1h-1zM5 5h1v1h-1zM10 5h1v1h-1zM13 5h1v1h-1zM2 6h1v1h-1zM13 6h1v1h-1zM0 7h3v1h-3zM5 7h6v1h-6zM13 7h3v1h-3zM0 8h1v1h-1zM3 8h1v1h-1zM12 8h1v1h-1zM15 8h1v1h-1zM0 9h1v1h-1zM3 9h1v1h-1zM12 9h1v1h-1zM15 9h1v1h-1zM0 10h1v1h-1zM3 10h1v1h-1zM12 10h1v1h-1zM15 10h1v1h-1zM0 11h3v1h-3zM13 11h3v1h-3zM2 12h1v1h-1zM13 12h1v1h-1zM3 13h1v1h-1zM12 13h1v1h-1zM4 14h2v1h-2zM10 14h2v1h-2zM6 15h4v1h-4z", "a": "M4 3h8v1h-8zM3 4h1v1h-1zM6 4h4v1h-4zM12 4h1v1h-1zM3 5h1v1h-1zM6 5h4v1h-4zM12 5h1v1h-1zM3 6h10v1h-10zM3 7h2v1h-2zM11 7h2v1h-2zM4 8h8v1h-8zM4 10h8v1h-8zM3 12h10v1h-10zM6 14h4v1h-4z", "b": "M4 9h8v1h-8zM3 11h10v1h-10zM4 13h8v1h-8z", "c": "M1 8h2v1h-2zM13 8h2v1h-2zM1 9h2v1h-2zM13 9h2v1h-2zM1 10h2v1h-2zM13 10h2v1h-2z", "w": "M4 5h1v1h-1zM11 5h1v1h-1z"}, "carrilhao": {"#": "M6 0h4v1h-4zM5 1h1v1h-1zM10 1h1v1h-1zM5 2h1v1h-1zM10 2h1v1h-1zM4 3h8v1h-8zM3 4h1v1h-1zM12 4h1v1h-1zM2 5h1v1h-1zM13 5h1v1h-1zM2 6h1v1h-1zM13 6h1v1h-1zM1 7h1v1h-1zM14 7h1v1h-1zM1 8h1v1h-1zM3 8h2v1h-2zM11 8h2v1h-2zM14 8h1v1h-1zM1 9h1v1h-1zM4 9h1v1h-1zM11 9h1v1h-1zM14 9h1v1h-1zM1 10h1v1h-1zM14 10h1v1h-1zM1 11h1v1h-1zM4 11h8v1h-8zM14 11h1v1h-1zM1 12h1v1h-1zM14 12h1v1h-1zM0 13h1v1h-1zM15 13h1v1h-1zM0 14h16v1h-16zM6 15h1v1h-1zM9 15h1v1h-1z", "a": "M4 4h8v1h-8zM3 5h10v1h-10zM3 6h10v1h-10zM2 7h12v1h-12zM2 8h1v1h-1zM5 8h6v1h-6zM13 8h1v1h-1zM2 9h1v1h-1zM5 9h6v1h-6zM13 9h1v1h-1zM2 10h12v1h-12zM2 11h2v1h-2zM12 11h2v1h-2zM2 12h12v1h-12z", "b": "M1 13h14v1h-14z", "c": "M6 1h4v1h-4zM6 2h4v1h-4zM7 15h2v1h-2z", "w": "M3 9h1v1h-1zM12 9h1v1h-1z"}, "lanterna": {"#": "M4 0h8v1h-8zM3 1h1v1h-1zM12 1h1v1h-1zM3 2h1v1h-1zM5 2h6v1h-6zM12 2h1v1h-1zM4 3h1v1h-1zM11 3h1v1h-1zM3 4h1v1h-1zM12 4h1v1h-1zM2 5h12v1h-12zM1 6h1v1h-1zM14 6h1v1h-1zM1 7h1v1h-1zM14 7h1v1h-1zM1 8h1v1h-1zM3 8h2v1h-2zM11 8h2v1h-2zM14 8h1v1h-1zM1 9h1v1h-1zM4 9h1v1h-1zM11 9h1v1h-1zM14 9h1v1h-1zM1 10h1v1h-1zM14 10h1v1h-1zM1 11h1v1h-1zM5 11h6v1h-6zM14 11h1v1h-1zM1 12h1v1h-1zM14 12h1v1h-1zM2 13h12v1h-12zM2 14h1v1h-1zM13 14h1v1h-1zM2 15h12v1h-12z", "a": "M2 6h12v1h-12zM2 7h12v1h-12zM2 8h1v1h-1zM5 8h6v1h-6zM13 8h1v1h-1zM2 9h1v1h-1zM5 9h6v1h-6zM13 9h1v1h-1zM2 10h12v1h-12zM2 11h3v1h-3zM11 11h3v1h-3zM2 12h1v1h-1zM13 12h1v1h-1z", "b": "M3 12h10v1h-10z", "c": "M5 3h6v1h-6zM4 4h8v1h-8zM3 14h10v1h-10z", "w": "M3 9h1v1h-1zM12 9h1v1h-1z"}, "morcego": {"#": "M3 1h1v1h-1zM12 1h1v1h-1zM3 2h2v1h-2zM11 2h2v1h-2zM3 3h1v1h-1zM5 3h1v1h-1zM10 3h1v1h-1zM12 3h1v1h-1zM3 4h1v1h-1zM6 4h4v1h-4zM12 4h1v1h-1zM3 5h1v1h-1zM12 5h1v1h-1zM0 6h1v1h-1zM3 6h1v1h-1zM12 6h1v1h-1zM15 6h1v1h-1zM0 7h2v1h-2zM3 7h1v1h-1zM5 7h2v1h-2zM9 7h2v1h-2zM12 7h1v1h-1zM14 7h2v1h-2zM0 8h1v1h-1zM2 8h2v1h-2zM6 8h1v1h-1zM9 8h1v1h-1zM12 8h2v1h-2zM15 8h1v1h-1zM0 9h1v1h-1zM3 9h1v1h-1zM12 9h1v1h-1zM15 9h1v1h-1zM0 10h1v1h-1zM4 10h1v1h-1zM6 10h4v1h-4zM11 10h1v1h-1zM15 10h1v1h-1zM0 11h1v1h-1zM4 11h1v1h-1zM11 11h1v1h-1zM15 11h1v1h-1zM0 12h1v1h-1zM2 12h1v1h-1zM4 12h1v1h-1zM11 12h1v1h-1zM13 12h1v1h-1zM15 12h1v1h-1zM0 13h1v1h-1zM3 13h1v1h-1zM5 13h1v1h-1zM10 13h1v1h-1zM12 13h1v1h-1zM15 13h1v1h-1zM4 14h1v1h-1zM6 14h4v1h-4zM11 14h1v1h-1zM6 15h4v1h-4z", "a": "M4 5h8v1h-8zM4 6h8v1h-8zM4 7h1v1h-1zM7 7h2v1h-2zM11 7h1v1h-1zM4 8h1v1h-1zM7 8h2v1h-2zM11 8h1v1h-1zM4 9h8v1h-8zM5 10h1v1h-1zM10 10h1v1h-1zM5 11h2v1h-2zM9 11h2v1h-2zM5 12h6v1h-6zM6 13h4v1h-4z", "b": "M1 8h1v1h-1zM14 8h1v1h-1zM1 9h2v1h-2zM13 9h2v1h-2zM1 10h3v1h-3zM12 10h3v1h-3zM1 11h3v1h-3zM12 11h3v1h-3zM1 12h1v1h-1zM3 12h1v1h-1zM12 12h1v1h-1zM14 12h1v1h-1zM4 13h1v1h-1zM11 13h1v1h-1zM5 14h1v1h-1zM10 14h1v1h-1z", "c": "M4 3h1v1h-1zM11 3h1v1h-1zM4 4h2v1h-2zM10 4h2v1h-2z", "w": "M5 8h1v1h-1zM10 8h1v1h-1zM7 11h2v1h-2z"}, "arapuca": {"#": "M1 0h1v1h-1zM3 0h1v1h-1zM5 0h1v1h-1zM7 0h2v1h-2zM10 0h1v1h-1zM12 0h1v1h-1zM14 0h1v1h-1zM1 1h1v1h-1zM3 1h1v1h-1zM5 1h1v1h-1zM7 1h2v1h-2zM10 1h1v1h-1zM12 1h1v1h-1zM14 1h1v1h-1zM0 2h1v1h-1zM15 2h1v1h-1zM0 3h1v1h-1zM3 3h2v1h-2zM11 3h2v1h-2zM15 3h1v1h-1zM0 4h1v1h-1zM4 4h1v1h-1zM11 4h1v1h-1zM15 4h1v1h-1zM0 5h1v1h-1zM15 5h1v1h-1zM0 6h16v1h-16zM0 7h1v1h-1zM2 7h1v1h-1zM4 7h1v1h-1zM6 7h1v1h-1zM9 7h1v1h-1zM11 7h1v1h-1zM13 7h1v1h-1zM15 7h1v1h-1zM0 8h2v1h-2zM4 8h8v1h-8zM14 8h2v1h-2zM3 9h1v1h-1zM12 9h1v1h-1zM0 10h2v1h-2zM3 10h1v1h-1zM12 10h1v1h-1zM14 10h2v1h-2zM0 11h1v1h-1zM2 11h1v1h-1zM4 11h8v1h-8zM13 11h1v1h-1zM15 11h1v1h-1zM0 12h16v1h-16zM0 13h1v1h-1zM15 13h1v1h-1zM0 14h1v1h-1zM15 14h1v1h-1zM0 15h16v1h-16z", "a": "M2 1h1v1h-1zM4 1h1v1h-1zM6 1h1v1h-1zM9 1h1v1h-1zM11 1h1v1h-1zM13 1h1v1h-1zM1 2h14v1h-14zM1 3h2v1h-2zM5 3h6v1h-6zM13 3h2v1h-2zM1 4h2v1h-2zM5 4h6v1h-6zM13 4h2v1h-2zM1 5h14v1h-14zM1 13h14v1h-14z", "b": "M1 14h14v1h-14z", "c": "M4 9h8v1h-8zM4 10h8v1h-8z", "w": "M3 4h1v1h-1zM12 4h1v1h-1zM1 7h1v1h-1zM3 7h1v1h-1zM5 7h1v1h-1zM7 7h2v1h-2zM10 7h1v1h-1zM12 7h1v1h-1zM14 7h1v1h-1zM1 11h1v1h-1zM3 11h1v1h-1zM12 11h1v1h-1zM14 11h1v1h-1z"}, "fantasma": {"#": "M6 0h4v1h-4zM6 1h1v1h-1zM9 1h1v1h-1zM5 2h6v1h-6zM1 3h1v1h-1zM5 3h1v1h-1zM10 3h1v1h-1zM14 3h1v1h-1zM0 4h1v1h-1zM2 4h1v1h-1zM4 4h1v1h-1zM11 4h1v1h-1zM13 4h1v1h-1zM15 4h1v1h-1zM0 5h1v1h-1zM2 5h2v1h-2zM12 5h2v1h-2zM15 5h1v1h-1zM1 6h1v1h-1zM14 6h1v1h-1zM1 7h1v1h-1zM3 7h2v1h-2zM11 7h2v1h-2zM14 7h1v1h-1zM1 8h1v1h-1zM3 8h1v1h-1zM12 8h1v1h-1zM14 8h1v1h-1zM1 9h1v1h-1zM14 9h1v1h-1zM1 10h1v1h-1zM14 10h1v1h-1zM2 11h1v1h-1zM6 11h4v1h-4zM13 11h1v1h-1zM2 12h1v1h-1zM13 12h1v1h-1zM1 13h1v1h-1zM14 13h1v1h-1zM1 14h1v1h-1zM4 14h1v1h-1zM7 14h2v1h-2zM11 14h1v1h-1zM14 14h1v1h-1zM2 15h1v1h-1zM5 15h1v1h-1zM10 15h1v1h-1zM13 15h1v1h-1z", "a": "M6 3h4v1h-4zM5 4h6v1h-6zM1 5h1v1h-1zM4 5h8v1h-8zM14 5h1v1h-1zM2 6h12v1h-12zM2 7h1v1h-1zM5 7h6v1h-6zM13 7h1v1h-1zM2 8h1v1h-1zM5 8h6v1h-6zM13 8h1v1h-1zM2 9h12v1h-12zM2 10h12v1h-12zM3 11h3v1h-3zM10 11h3v1h-3zM3 12h10v1h-10zM2 13h5v1h-5zM9 13h5v1h-5zM2 14h1v1h-1zM5 14h1v1h-1zM10 14h1v1h-1zM13 14h1v1h-1z", "b": "M7 13h2v1h-2zM3 14h1v1h-1zM6 14h1v1h-1zM9 14h1v1h-1zM12 14h1v1h-1z", "c": "M7 1h2v1h-2zM1 4h1v1h-1zM14 4h1v1h-1z", "w": "M4 8h1v1h-1zM11 8h1v1h-1z"}, "assombro": {"#": "M4 0h8v1h-8zM2 1h2v1h-2zM12 1h2v1h-2zM1 2h1v1h-1zM14 2h1v1h-1zM1 3h1v1h-1zM14 3h1v1h-1zM0 4h1v1h-1zM15 4h1v1h-1zM0 5h1v1h-1zM3 5h2v1h-2zM11 5h2v1h-2zM15 5h1v1h-1zM0 6h1v1h-1zM3 6h2v1h-2zM11 6h2v1h-2zM15 6h1v1h-1zM0 7h1v1h-1zM4 7h1v1h-1zM11 7h1v1h-1zM15 7h1v1h-1zM0 8h1v1h-1zM15 8h1v1h-1zM0 9h1v1h-1zM6 9h4v1h-4zM15 9h1v1h-1zM0 10h1v1h-1zM6 10h4v1h-4zM15 10h1v1h-1zM0 11h1v1h-1zM15 11h1v1h-1zM0 12h1v1h-1zM15 12h1v1h-1zM0 13h1v1h-1zM3 13h1v1h-1zM7 13h2v1h-2zM12 13h1v1h-1zM15 13h1v1h-1zM0 14h1v1h-1zM2 14h1v1h-1zM4 14h1v1h-1zM6 14h1v1h-1zM9 14h1v1h-1zM11 14h1v1h-1zM13 14h1v1h-1zM15 14h1v1h-1zM0 15h2v1h-2zM5 15h1v1h-1zM10 15h1v1h-1zM14 15h2v1h-2z", "a": "M4 1h8v1h-8zM2 2h12v1h-12zM2 3h12v1h-12zM1 4h14v1h-14zM1 5h2v1h-2zM5 5h6v1h-6zM13 5h2v1h-2zM1 6h2v1h-2zM5 6h6v1h-6zM13 6h2v1h-2zM1 7h2v1h-2zM5 7h6v1h-6zM13 7h2v1h-2zM1 8h14v1h-14zM1 9h5v1h-5zM10 9h5v1h-5zM1 10h5v1h-5zM10 10h5v1h-5zM1 11h14v1h-14zM2 12h3v1h-3zM6 12h4v1h-4zM11 12h3v1h-3zM4 13h1v1h-1zM11 13h1v1h-1z", "b": "M1 12h1v1h-1zM5 12h1v1h-1zM10 12h1v1h-1zM14 12h1v1h-1zM1 13h2v1h-2zM5 13h2v1h-2zM9 13h2v1h-2zM13 13h2v1h-2zM1 14h1v1h-1zM5 14h1v1h-1zM10 14h1v1h-1zM14 14h1v1h-1z", "c": "", "w": "M3 7h1v1h-1zM12 7h1v1h-1z"}, "neblina": {"#": "M5 1h6v1h-6zM4 2h1v1h-1zM11 2h1v1h-1zM2 3h3v1h-3zM11 3h3v1h-3zM1 4h1v1h-1zM14 4h1v1h-1zM1 5h1v1h-1zM14 5h1v1h-1zM0 6h1v1h-1zM15 6h1v1h-1zM0 7h1v1h-1zM3 7h2v1h-2zM11 7h2v1h-2zM15 7h1v1h-1zM0 8h1v1h-1zM5 8h1v1h-1zM10 8h1v1h-1zM15 8h1v1h-1zM0 9h1v1h-1zM15 9h1v1h-1zM0 10h1v1h-1zM7 10h2v1h-2zM15 10h1v1h-1zM1 11h1v1h-1zM14 11h1v1h-1zM2 12h12v1h-12z", "a": "M5 2h6v1h-6zM5 3h6v1h-6zM2 4h12v1h-12zM2 5h12v1h-12zM1 6h14v1h-14zM1 7h2v1h-2zM5 7h6v1h-6zM13 7h2v1h-2zM1 8h3v1h-3zM6 8h4v1h-4zM12 8h3v1h-3zM1 9h14v1h-14zM2 10h5v1h-5zM9 10h5v1h-5zM4 11h8v1h-8z", "b": "M1 10h1v1h-1zM14 10h1v1h-1zM2 11h2v1h-2zM12 11h2v1h-2zM2 14h2v1h-2zM5 14h6v1h-6zM12 14h2v1h-2zM1 15h3v1h-3zM6 15h4v1h-4zM12 15h3v1h-3z", "c": "", "w": "M4 8h1v1h-1zM11 8h1v1h-1z"}, "broto": {"#": "M2 0h3v1h-3zM11 0h3v1h-3zM1 1h1v1h-1zM5 1h1v1h-1zM10 1h1v1h-1zM14 1h1v1h-1zM1 2h1v1h-1zM6 2h1v1h-1zM9 2h1v1h-1zM14 2h1v1h-1zM2 3h1v1h-1zM7 3h2v1h-2zM13 3h1v1h-1zM3 4h3v1h-3zM7 4h2v1h-2zM10 4h3v1h-3zM6 5h1v1h-1zM9 5h1v1h-1zM2 6h12v1h-12zM1 7h1v1h-1zM14 7h1v1h-1zM1 8h1v1h-1zM3 8h2v1h-2zM11 8h2v1h-2zM14 8h1v1h-1zM1 9h1v1h-1zM4 9h1v1h-1zM11 9h1v1h-1zM14 9h1v1h-1zM1 10h1v1h-1zM14 10h1v1h-1zM2 11h1v1h-1zM5 11h6v1h-6zM13 11h1v1h-1zM2 12h1v1h-1zM13 12h1v1h-1zM3 13h1v1h-1zM12 13h1v1h-1zM3 14h10v1h-10z", "a": "M2 1h3v1h-3zM11 1h3v1h-3zM3 2h3v1h-3zM10 2h3v1h-3zM5 3h2v1h-2zM9 3h2v1h-2z", "b": "M2 2h1v1h-1zM13 2h1v1h-1zM3 3h2v1h-2zM11 3h2v1h-2zM6 4h1v1h-1zM9 4h1v1h-1zM7 5h2v1h-2z", "c": "M2 7h12v1h-12zM2 8h1v1h-1zM5 8h6v1h-6zM13 8h1v1h-1zM2 9h1v1h-1zM5 9h6v1h-6zM13 9h1v1h-1zM2 10h12v1h-12zM3 11h2v1h-2zM11 11h2v1h-2zM3 12h10v1h-10zM4 13h8v1h-8z", "w": "M3 9h1v1h-1zM12 9h1v1h-1z"}, "tijolo": {"#": "M0 2h16v1h-16zM0 3h1v1h-1zM15 3h1v1h-1zM0 4h1v1h-1zM15 4h1v1h-1zM0 5h1v1h-1zM3 5h2v1h-2zM11 5h2v1h-2zM15 5h1v1h-1zM0 6h1v1h-1zM4 6h1v1h-1zM11 6h1v1h-1zM15 6h1v1h-1zM0 7h1v1h-1zM15 7h1v1h-1zM0 8h1v1h-1zM4 8h8v1h-8zM15 8h1v1h-1zM0 9h1v1h-1zM15 9h1v1h-1zM0 10h16v1h-16zM0 11h1v1h-1zM4 11h1v1h-1zM11 11h1v1h-1zM15 11h1v1h-1zM0 12h1v1h-1zM4 12h1v1h-1zM11 12h1v1h-1zM15 12h1v1h-1zM0 13h1v1h-1zM4 13h1v1h-1zM11 13h1v1h-1zM15 13h1v1h-1zM0 14h16v1h-16z", "a": "M1 3h14v1h-14zM1 4h14v1h-14zM1 5h2v1h-2zM5 5h6v1h-6zM13 5h2v1h-2zM1 6h2v1h-2zM5 6h6v1h-6zM13 6h2v1h-2zM1 7h14v1h-14zM1 8h3v1h-3zM12 8h3v1h-3zM1 11h3v1h-3zM5 11h6v1h-6zM12 11h3v1h-3zM1 12h3v1h-3zM5 12h6v1h-6zM12 12h3v1h-3z", "b": "M1 9h14v1h-14zM1 13h3v1h-3zM5 13h6v1h-6zM12 13h3v1h-3z", "c": "", "w": "M3 6h1v1h-1zM12 6h1v1h-1z"}, "lagarta": {"#": "M1 0h1v1h-1zM14 0h1v1h-1zM2 1h1v1h-1zM13 1h1v1h-1zM2 2h1v1h-1zM4 2h8v1h-8zM13 2h1v1h-1zM3 3h1v1h-1zM12 3h1v1h-1zM2 4h1v1h-1zM13 4h1v1h-1zM2 5h1v1h-1zM4 5h2v1h-2zM10 5h2v1h-2zM13 5h1v1h-1zM2 6h1v1h-1zM5 6h1v1h-1zM10 6h1v1h-1zM13 6h1v1h-1zM2 7h1v1h-1zM13 7h1v1h-1zM2 8h1v1h-1zM6 8h4v1h-4zM13 8h1v1h-1zM3 9h1v1h-1zM12 9h1v1h-1zM1 10h2v1h-2zM13 10h2v1h-2zM0 11h1v1h-1zM3 11h10v1h-10zM15 11h1v1h-1zM0 12h1v1h-1zM15 12h1v1h-1zM0 13h1v1h-1zM15 13h1v1h-1zM0 14h1v1h-1zM15 14h1v1h-1zM0 15h2v1h-2zM3 15h2v1h-2zM6 15h4v1h-4zM11 15h2v1h-2zM14 15h2v1h-2z", "a": "M4 3h8v1h-8zM3 4h10v1h-10zM3 5h1v1h-1zM6 5h4v1h-4zM12 5h1v1h-1zM3 6h1v1h-1zM6 6h4v1h-4zM12 6h1v1h-1zM3 7h10v1h-10zM3 8h3v1h-3zM10 8h3v1h-3zM4 9h8v1h-8zM1 12h14v1h-14zM3 13h2v1h-2zM7 13h2v1h-2zM11 13h2v1h-2zM1 14h14v1h-14z", "b": "M3 10h10v1h-10zM1 11h2v1h-2zM13 11h2v1h-2zM1 13h2v1h-2zM5 13h2v1h-2zM9 13h2v1h-2zM13 13h2v1h-2z", "c": "", "w": "M4 6h1v1h-1zM11 6h1v1h-1z"}, "cupim": {"#": "M1 0h1v1h-1zM14 0h1v1h-1zM2 1h1v1h-1zM5 1h1v1h-1zM10 1h1v1h-1zM13 1h1v1h-1zM3 2h1v1h-1zM5 2h1v1h-1zM10 2h1v1h-1zM12 2h1v1h-1zM4 3h8v1h-8zM3 4h1v1h-1zM12 4h1v1h-1zM2 5h1v1h-1zM13 5h1v1h-1zM2 6h1v1h-1zM4 6h2v1h-2zM10 6h2v1h-2zM13 6h1v1h-1zM2 7h1v1h-1zM5 7h1v1h-1zM10 7h1v1h-1zM13 7h1v1h-1zM0 8h1v1h-1zM2 8h1v1h-1zM13 8h1v1h-1zM15 8h1v1h-1zM1 9h2v1h-2zM6 9h4v1h-4zM13 9h2v1h-2zM2 10h12v1h-12zM0 11h1v1h-1zM2 11h1v1h-1zM13 11h1v1h-1zM15 11h1v1h-1zM1 12h2v1h-2zM13 12h2v1h-2zM2 13h1v1h-1zM13 13h1v1h-1zM0 14h1v1h-1zM2 14h1v1h-1zM13 14h1v1h-1zM15 14h1v1h-1zM1 15h14v1h-14z", "a": "M3 11h10v1h-10zM3 12h10v1h-10zM3 14h10v1h-10z", "b": "M3 13h10v1h-10z", "c": "M4 4h8v1h-8zM3 5h10v1h-10zM3 6h1v1h-1zM6 6h4v1h-4zM12 6h1v1h-1zM3 7h1v1h-1zM6 7h4v1h-4zM12 7h1v1h-1zM3 8h10v1h-10zM3 9h3v1h-3zM10 9h3v1h-3z", "w": "M4 7h1v1h-1zM11 7h1v1h-1z"}, "casulo": {"#": "M6 0h4v1h-4zM6 1h1v1h-1zM9 1h1v1h-1zM6 2h1v1h-1zM9 2h1v1h-1zM5 3h6v1h-6zM4 4h1v1h-1zM11 4h1v1h-1zM3 5h1v1h-1zM12 5h1v1h-1zM2 6h1v1h-1zM13 6h1v1h-1zM2 7h1v1h-1zM13 7h1v1h-1zM2 8h1v1h-1zM4 8h2v1h-2zM10 8h2v1h-2zM13 8h1v1h-1zM2 9h1v1h-1zM5 9h1v1h-1zM10 9h1v1h-1zM13 9h1v1h-1zM2 10h1v1h-1zM13 10h1v1h-1zM2 11h1v1h-1zM13 11h1v1h-1zM2 12h1v1h-1zM6 12h4v1h-4zM13 12h1v1h-1zM3 13h1v1h-1zM12 13h1v1h-1zM4 14h1v1h-1zM11 14h1v1h-1zM5 15h6v1h-6z", "a": "M5 4h6v1h-6zM4 5h2v1h-2zM10 5h2v1h-2zM3 6h10v1h-10zM3 7h1v1h-1zM12 7h1v1h-1zM3 8h1v1h-1zM6 8h4v1h-4zM12 8h1v1h-1zM3 9h1v1h-1zM6 9h4v1h-4zM12 9h1v1h-1zM3 10h10v1h-10zM6 11h4v1h-4zM3 12h3v1h-3zM10 12h3v1h-3zM4 13h1v1h-1zM11 13h1v1h-1zM5 14h6v1h-6z", "b": "M6 5h4v1h-4zM4 7h8v1h-8zM3 11h3v1h-3zM10 11h3v1h-3zM5 13h6v1h-6z", "c": "M7 1h2v1h-2zM7 2h2v1h-2z", "w": "M4 9h1v1h-1zM11 9h1v1h-1z"}, "rainha": {"#": "M1 0h1v1h-1zM6 0h1v1h-1zM9 0h1v1h-1zM14 0h1v1h-1zM2 1h1v1h-1zM7 1h2v1h-2zM13 1h1v1h-1zM3 2h1v1h-1zM5 2h1v1h-1zM7 2h2v1h-2zM10 2h1v1h-1zM12 2h1v1h-1zM3 3h2v1h-2zM7 3h2v1h-2zM11 3h2v1h-2zM3 4h1v1h-1zM12 4h1v1h-1zM3 5h10v1h-10zM2 6h1v1h-1zM13 6h1v1h-1zM1 7h1v1h-1zM14 7h1v1h-1zM1 8h1v1h-1zM3 8h2v1h-2zM11 8h2v1h-2zM14 8h1v1h-1zM1 9h1v1h-1zM4 9h1v1h-1zM11 9h1v1h-1zM14 9h1v1h-1zM1 10h1v1h-1zM14 10h1v1h-1zM2 11h1v1h-1zM5 11h6v1h-6zM13 11h1v1h-1zM3 12h1v1h-1zM12 12h1v1h-1zM1 13h2v1h-2zM13 13h2v1h-2zM0 14h1v1h-1zM3 14h1v1h-1zM12 14h1v1h-1zM15 14h1v1h-1zM2 15h1v1h-1zM4 15h8v1h-8zM13 15h1v1h-1z", "a": "M3 6h10v1h-10zM2 7h12v1h-12zM2 8h1v1h-1zM5 8h6v1h-6zM13 8h1v1h-1zM2 9h1v1h-1zM5 9h6v1h-6zM13 9h1v1h-1zM2 10h12v1h-12zM3 11h2v1h-2zM11 11h2v1h-2zM4 12h8v1h-8z", "b": "M3 13h10v1h-10zM4 14h8v1h-8z", "c": "M6 2h1v1h-1zM9 2h1v1h-1zM5 3h2v1h-2zM9 3h2v1h-2zM4 4h8v1h-8z", "w": "M3 9h1v1h-1zM12 9h1v1h-1z"}, "vela": {"#": "M7 0h2v1h-2zM6 1h1v1h-1zM9 1h1v1h-1zM5 2h1v1h-1zM10 2h1v1h-1zM5 3h1v1h-1zM10 3h1v1h-1zM5 4h1v1h-1zM10 4h1v1h-1zM6 5h4v1h-4zM3 6h10v1h-10zM2 7h1v1h-1zM13 7h1v1h-1zM2 8h1v1h-1zM4 8h2v1h-2zM10 8h2v1h-2zM13 8h1v1h-1zM2 9h1v1h-1zM5 9h1v1h-1zM10 9h1v1h-1zM13 9h1v1h-1zM2 10h1v1h-1zM13 10h1v1h-1zM2 11h1v1h-1zM6 11h4v1h-4zM13 11h1v1h-1zM2 12h1v1h-1zM13 12h1v1h-1zM2 13h1v1h-1zM13 13h1v1h-1zM1 14h14v1h-14zM0 15h1v1h-1zM15 15h1v1h-1z", "a": "M3 7h10v1h-10zM3 8h1v1h-1zM6 8h4v1h-4zM12 8h1v1h-1zM3 9h1v1h-1zM6 9h4v1h-4zM12 9h1v1h-1zM3 10h10v1h-10zM3 11h3v1h-3zM10 11h3v1h-3zM3 12h1v1h-1zM5 12h6v1h-6zM12 12h1v1h-1zM5 13h6v1h-6z", "b": "M4 12h1v1h-1zM11 12h1v1h-1zM3 13h2v1h-2zM11 13h2v1h-2zM1 15h14v1h-14z", "c": "M7 1h2v1h-2zM6 2h4v1h-4zM6 3h1v1h-1zM9 3h1v1h-1zM6 4h4v1h-4z", "w": "M7 3h2v1h-2zM4 9h1v1h-1zM11 9h1v1h-1z"}, "jabuti": {"#": "M5 1h6v1h-6zM3 2h2v1h-2zM11 2h2v1h-2zM2 3h1v1h-1zM13 3h1v1h-1zM1 4h1v1h-1zM14 4h1v1h-1zM1 5h1v1h-1zM14 5h1v1h-1zM0 6h1v1h-1zM15 6h1v1h-1zM0 7h16v1h-16zM1 8h1v1h-1zM14 8h1v1h-1zM2 9h1v1h-1zM13 9h1v1h-1zM2 10h1v1h-1zM4 10h2v1h-2zM10 10h2v1h-2zM13 10h1v1h-1zM2 11h1v1h-1zM5 11h1v1h-1zM10 11h1v1h-1zM13 11h1v1h-1zM2 12h1v1h-1zM13 12h1v1h-1zM2 13h1v1h-1zM6 13h4v1h-4zM13 13h1v1h-1zM0 14h2v1h-2zM3 14h1v1h-1zM12 14h1v1h-1zM14 14h2v1h-2zM0 15h1v1h-1zM2 15h12v1h-12zM15 15h1v1h-1z", "a": "M2 8h12v1h-12zM3 9h10v1h-10zM3 10h1v1h-1zM6 10h4v1h-4zM12 10h1v1h-1zM3 11h1v1h-1zM6 11h4v1h-4zM12 11h1v1h-1zM3 12h10v1h-10zM3 13h3v1h-3zM10 13h3v1h-3zM4 14h8v1h-8zM1 15h1v1h-1zM14 15h1v1h-1z", "b": "M5 2h6v1h-6zM3 3h2v1h-2zM7 3h2v1h-2zM11 3h2v1h-2zM2 4h2v1h-2zM7 4h2v1h-2zM12 4h2v1h-2zM2 5h1v1h-1zM6 5h4v1h-4zM13 5h1v1h-1zM1 6h2v1h-2zM5 6h2v1h-2zM9 6h2v1h-2zM13 6h2v1h-2z", "c": "M5 3h2v1h-2zM9 3h2v1h-2zM4 4h3v1h-3zM9 4h3v1h-3zM3 5h3v1h-3zM10 5h3v1h-3zM3 6h2v1h-2zM7 6h2v1h-2zM11 6h2v1h-2z", "w": "M4 11h1v1h-1zM11 11h1v1h-1z"}, "farol": {"#": "M5 0h6v1h-6zM4 1h1v1h-1zM11 1h1v1h-1zM4 2h8v1h-8zM4 3h1v1h-1zM11 3h1v1h-1zM3 4h2v1h-2zM11 4h2v1h-2zM4 5h1v1h-1zM11 5h1v1h-1zM4 6h8v1h-8zM3 7h1v1h-1zM12 7h1v1h-1zM3 8h2v1h-2zM11 8h2v1h-2zM3 9h1v1h-1zM5 9h1v1h-1zM10 9h1v1h-1zM12 9h1v1h-1zM3 10h1v1h-1zM12 10h1v1h-1zM3 11h1v1h-1zM6 11h4v1h-4zM12 11h1v1h-1zM2 12h1v1h-1zM13 12h1v1h-1zM2 13h1v1h-1zM13 13h1v1h-1zM2 14h1v1h-1zM13 14h1v1h-1zM1 15h14v1h-14z", "a": "M4 7h8v1h-8zM5 8h6v1h-6zM6 9h4v1h-4zM4 10h8v1h-8zM4 11h2v1h-2zM10 11h2v1h-2zM3 13h10v1h-10z", "b": "M5 1h6v1h-6zM3 12h10v1h-10zM3 14h10v1h-10z", "c": "M0 3h1v1h-1zM2 3h1v1h-1zM5 3h6v1h-6zM13 3h1v1h-1zM15 3h1v1h-1zM5 4h1v1h-1zM10 4h1v1h-1zM0 5h1v1h-1zM2 5h1v1h-1zM5 5h6v1h-6zM13 5h1v1h-1zM15 5h1v1h-1z", "w": "M6 4h4v1h-4zM4 9h1v1h-1zM11 9h1v1h-1z"}, "ancora": {"#": "M6 0h4v1h-4zM5 1h1v1h-1zM7 1h2v1h-2zM10 1h1v1h-1zM6 2h4v1h-4zM1 3h14v1h-14zM1 4h1v1h-1zM14 4h1v1h-1zM1 5h1v1h-1zM3 5h2v1h-2zM11 5h2v1h-2zM14 5h1v1h-1zM1 6h1v1h-1zM4 6h1v1h-1zM11 6h1v1h-1zM14 6h1v1h-1zM1 7h1v1h-1zM14 7h1v1h-1zM1 8h14v1h-14zM5 9h1v1h-1zM10 9h1v1h-1zM0 10h2v1h-2zM5 10h1v1h-1zM10 10h1v1h-1zM14 10h2v1h-2zM0 11h1v1h-1zM2 11h1v1h-1zM5 11h1v1h-1zM10 11h1v1h-1zM13 11h1v1h-1zM15 11h1v1h-1zM0 12h1v1h-1zM3 12h1v1h-1zM5 12h1v1h-1zM10 12h1v1h-1zM12 12h1v1h-1zM15 12h1v1h-1zM0 13h1v1h-1zM4 13h2v1h-2zM10 13h2v1h-2zM15 13h1v1h-1zM1 14h1v1h-1zM14 14h1v1h-1zM2 15h12v1h-12z", "a": "M2 4h12v1h-12zM2 5h1v1h-1zM5 5h6v1h-6zM13 5h1v1h-1zM2 6h1v1h-1zM5 6h6v1h-6zM13 6h1v1h-1zM2 7h12v1h-12zM6 9h4v1h-4zM6 10h4v1h-4zM1 11h1v1h-1zM6 11h4v1h-4zM14 11h1v1h-1zM1 12h2v1h-2zM13 12h2v1h-2zM2 13h2v1h-2zM12 13h2v1h-2z", "b": "M6 12h4v1h-4zM1 13h1v1h-1zM6 13h4v1h-4zM14 13h1v1h-1zM2 14h12v1h-12z", "c": "M6 1h1v1h-1zM9 1h1v1h-1z", "w": "M3 6h1v1h-1zM12 6h1v1h-1z"}, "abaco": {"#": "M0 0h16v1h-16zM0 1h1v1h-1zM15 1h1v1h-1zM0 2h1v1h-1zM2 2h1v1h-1zM5 2h1v1h-1zM10 2h1v1h-1zM13 2h1v1h-1zM15 2h1v1h-1zM0 3h1v1h-1zM2 3h1v1h-1zM5 3h1v1h-1zM10 3h1v1h-1zM13 3h1v1h-1zM15 3h1v1h-1zM0 4h16v1h-16zM0 5h1v1h-1zM15 5h1v1h-1zM0 6h1v1h-1zM3 6h2v1h-2zM11 6h2v1h-2zM15 6h1v1h-1zM0 7h1v1h-1zM4 7h1v1h-1zM11 7h1v1h-1zM15 7h1v1h-1zM0 8h1v1h-1zM15 8h1v1h-1zM0 9h1v1h-1zM5 9h6v1h-6zM15 9h1v1h-1zM0 10h16v1h-16zM0 11h1v1h-1zM2 11h1v1h-1zM5 11h1v1h-1zM10 11h1v1h-1zM13 11h1v1h-1zM15 11h1v1h-1zM0 12h1v1h-1zM2 12h1v1h-1zM5 12h1v1h-1zM10 12h1v1h-1zM13 12h1v1h-1zM15 12h1v1h-1zM0 13h16v1h-16zM0 14h1v1h-1zM15 14h1v1h-1zM0 15h16v1h-16z", "a": "M1 1h14v1h-14zM1 2h1v1h-1zM14 2h1v1h-1zM1 3h1v1h-1zM14 3h1v1h-1zM1 5h14v1h-14zM1 6h2v1h-2zM5 6h6v1h-6zM13 6h2v1h-2zM1 7h2v1h-2zM5 7h6v1h-6zM13 7h2v1h-2zM1 8h14v1h-14zM1 9h4v1h-4zM11 9h4v1h-4zM1 11h1v1h-1zM14 11h1v1h-1zM1 12h1v1h-1zM14 12h1v1h-1zM1 14h14v1h-14z", "b": "M3 2h2v1h-2zM6 2h4v1h-4zM11 2h2v1h-2zM3 3h2v1h-2zM6 3h4v1h-4zM11 3h2v1h-2z", "c": "M3 11h2v1h-2zM6 11h4v1h-4zM11 11h2v1h-2zM3 12h2v1h-2zM6 12h4v1h-4zM11 12h2v1h-2z", "w": "M3 7h1v1h-1zM12 7h1v1h-1z"}, "ampulheta": {"#": "M0 0h16v1h-16zM0 1h1v1h-1zM15 1h1v1h-1zM1 2h14v1h-14zM1 3h1v1h-1zM14 3h1v1h-1zM1 4h1v1h-1zM3 4h2v1h-2zM11 4h2v1h-2zM14 4h1v1h-1zM1 5h1v1h-1zM4 5h1v1h-1zM11 5h1v1h-1zM14 5h1v1h-1zM1 6h1v1h-1zM14 6h1v1h-1zM2 7h1v1h-1zM13 7h1v1h-1zM3 8h1v1h-1zM12 8h1v1h-1zM4 9h1v1h-1zM11 9h1v1h-1zM3 10h1v1h-1zM12 10h1v1h-1zM2 11h1v1h-1zM13 11h1v1h-1zM1 12h1v1h-1zM14 12h1v1h-1zM1 13h1v1h-1zM14 13h1v1h-1zM0 14h16v1h-16zM0 15h1v1h-1zM15 15h1v1h-1z", "a": "M2 3h12v1h-12zM2 4h1v1h-1zM5 4h6v1h-6zM13 4h1v1h-1zM2 5h1v1h-1zM5 5h6v1h-6zM13 5h1v1h-1zM2 6h1v1h-1zM13 6h1v1h-1zM3 7h1v1h-1zM12 7h1v1h-1zM4 8h1v1h-1zM11 8h1v1h-1zM5 9h1v1h-1zM10 9h1v1h-1zM4 10h3v1h-3zM9 10h3v1h-3zM3 11h4v1h-4zM9 11h4v1h-4zM2 12h3v1h-3zM11 12h3v1h-3zM2 13h2v1h-2zM12 13h2v1h-2z", "b": "M1 1h14v1h-14zM1 15h14v1h-14z", "c": "M3 6h10v1h-10zM4 7h8v1h-8zM5 8h6v1h-6zM6 9h4v1h-4zM7 10h2v1h-2zM7 11h2v1h-2zM5 12h6v1h-6zM4 13h8v1h-8z", "w": "M3 5h1v1h-1zM12 5h1v1h-1z"}, "mascara": {"#": "M1 1h1v1h-1zM5 1h1v1h-1zM10 1h1v1h-1zM14 1h1v1h-1zM0 2h1v1h-1zM2 2h1v1h-1zM4 2h1v1h-1zM6 2h1v1h-1zM9 2h1v1h-1zM11 2h1v1h-1zM13 2h1v1h-1zM15 2h1v1h-1zM0 3h1v1h-1zM3 3h2v1h-2zM7 3h2v1h-2zM11 3h2v1h-2zM15 3h1v1h-1zM1 4h1v1h-1zM14 4h1v1h-1zM0 5h16v1h-16zM0 6h1v1h-1zM15 6h1v1h-1zM0 7h1v1h-1zM3 7h3v1h-3zM10 7h3v1h-3zM15 7h1v1h-1zM0 8h1v1h-1zM4 8h2v1h-2zM10 8h2v1h-2zM15 8h1v1h-1zM0 9h1v1h-1zM15 9h1v1h-1zM1 10h1v1h-1zM14 10h1v1h-1zM1 11h1v1h-1zM14 11h1v1h-1zM2 12h1v1h-1zM6 12h4v1h-4zM13 12h1v1h-1zM3 13h1v1h-1zM12 13h1v1h-1zM4 14h8v1h-8z", "a": "M1 6h14v1h-14zM1 7h2v1h-2zM6 7h4v1h-4zM13 7h2v1h-2zM1 8h2v1h-2zM6 8h4v1h-4zM13 8h2v1h-2zM1 9h14v1h-14zM2 10h12v1h-12zM2 11h12v1h-12zM3 12h3v1h-3zM10 12h3v1h-3zM4 13h8v1h-8z", "b": "M1 2h1v1h-1zM5 2h1v1h-1zM10 2h1v1h-1zM14 2h1v1h-1zM1 3h2v1h-2zM5 3h2v1h-2zM9 3h2v1h-2zM13 3h2v1h-2zM2 4h12v1h-12z", "c": "", "w": "M3 8h1v1h-1zM12 8h1v1h-1z"}, "vitrola": {"#": "M2 0h12v1h-12zM1 1h1v1h-1zM14 1h1v1h-1zM0 2h1v1h-1zM15 2h1v1h-1zM0 3h1v1h-1zM4 3h8v1h-8zM15 3h1v1h-1zM0 4h1v1h-1zM15 4h1v1h-1zM1 5h1v1h-1zM14 5h1v1h-1zM2 6h12v1h-12zM6 7h1v1h-1zM9 7h1v1h-1zM0 8h16v1h-16zM0 9h1v1h-1zM15 9h1v1h-1zM0 10h1v1h-1zM3 10h2v1h-2zM11 10h2v1h-2zM15 10h1v1h-1zM0 11h1v1h-1zM4 11h1v1h-1zM11 11h1v1h-1zM15 11h1v1h-1zM0 12h1v1h-1zM15 12h1v1h-1zM0 13h1v1h-1zM5 13h6v1h-6zM15 13h1v1h-1zM0 14h1v1h-1zM15 14h1v1h-1zM0 15h16v1h-16z", "a": "M2 1h12v1h-12zM1 2h2v1h-2zM13 2h2v1h-2zM1 3h2v1h-2zM13 3h2v1h-2zM1 4h2v1h-2zM13 4h2v1h-2zM2 5h12v1h-12z", "b": "M3 2h10v1h-10zM3 3h1v1h-1zM12 3h1v1h-1zM3 4h10v1h-10zM7 7h2v1h-2z", "c": "M1 9h14v1h-14zM1 10h2v1h-2zM5 10h6v1h-6zM13 10h2v1h-2zM1 11h2v1h-2zM5 11h6v1h-6zM13 11h2v1h-2zM1 12h14v1h-14zM1 13h4v1h-4zM11 13h4v1h-4zM1 14h14v1h-14z", "w": "M3 11h1v1h-1zM12 11h1v1h-1z"}, "espelho": {"#": "M4 0h8v1h-8zM2 1h2v1h-2zM12 1h2v1h-2zM1 2h1v1h-1zM4 2h8v1h-8zM14 2h1v1h-1zM1 3h1v1h-1zM3 3h1v1h-1zM12 3h1v1h-1zM14 3h1v1h-1zM0 4h1v1h-1zM2 4h1v1h-1zM13 4h1v1h-1zM15 4h1v1h-1zM0 5h1v1h-1zM2 5h1v1h-1zM13 5h1v1h-1zM15 5h1v1h-1zM0 6h1v1h-1zM2 6h2v1h-2zM12 6h2v1h-2zM15 6h1v1h-1zM0 7h1v1h-1zM2 7h1v1h-1zM4 7h1v1h-1zM11 7h1v1h-1zM13 7h1v1h-1zM15 7h1v1h-1zM0 8h1v1h-1zM2 8h1v1h-1zM13 8h1v1h-1zM15 8h1v1h-1zM0 9h1v1h-1zM2 9h1v1h-1zM6 9h4v1h-4zM13 9h1v1h-1zM15 9h1v1h-1zM1 10h1v1h-1zM3 10h1v1h-1zM12 10h1v1h-1zM14 10h1v1h-1zM1 11h1v1h-1zM4 11h8v1h-8zM14 11h1v1h-1zM2 12h2v1h-2zM12 12h2v1h-2zM4 13h8v1h-8zM4 14h1v1h-1zM11 14h1v1h-1zM3 15h10v1h-10z", "a": "M4 3h8v1h-8zM3 4h10v1h-10zM3 5h4v1h-4zM9 5h4v1h-4zM4 6h8v1h-8zM5 7h6v1h-6zM3 8h10v1h-10zM3 9h3v1h-3zM10 9h3v1h-3zM4 10h8v1h-8z", "b": "M4 1h8v1h-8zM2 2h2v1h-2zM12 2h2v1h-2zM2 3h1v1h-1zM13 3h1v1h-1zM1 4h1v1h-1zM14 4h1v1h-1zM1 5h1v1h-1zM14 5h1v1h-1zM1 6h1v1h-1zM14 6h1v1h-1zM1 7h1v1h-1zM14 7h1v1h-1zM1 8h1v1h-1zM14 8h1v1h-1zM1 9h1v1h-1zM14 9h1v1h-1zM2 10h1v1h-1zM13 10h1v1h-1zM2 11h2v1h-2zM12 11h2v1h-2zM4 12h8v1h-8zM5 14h6v1h-6z", "c": "M7 5h2v1h-2z", "w": "M3 7h1v1h-1zM12 7h1v1h-1z"}, "candelabro": {"#": "M1 0h1v1h-1zM7 0h2v1h-2zM14 0h1v1h-1zM0 1h1v1h-1zM2 1h1v1h-1zM6 1h1v1h-1zM9 1h1v1h-1zM13 1h1v1h-1zM15 1h1v1h-1zM0 2h1v1h-1zM2 2h1v1h-1zM6 2h1v1h-1zM9 2h1v1h-1zM13 2h1v1h-1zM15 2h1v1h-1zM0 3h1v1h-1zM2 3h1v1h-1zM6 3h1v1h-1zM9 3h1v1h-1zM13 3h1v1h-1zM15 3h1v1h-1zM0 4h1v1h-1zM2 4h1v1h-1zM6 4h1v1h-1zM9 4h1v1h-1zM13 4h1v1h-1zM15 4h1v1h-1zM0 5h1v1h-1zM2 5h4v1h-4zM10 5h4v1h-4zM15 5h1v1h-1zM0 6h1v1h-1zM15 6h1v1h-1zM1 7h14v1h-14zM3 8h1v1h-1zM12 8h1v1h-1zM2 9h1v1h-1zM13 9h1v1h-1zM2 10h1v1h-1zM4 10h2v1h-2zM10 10h2v1h-2zM13 10h1v1h-1zM2 11h1v1h-1zM5 11h1v1h-1zM10 11h1v1h-1zM13 11h1v1h-1zM2 12h1v1h-1zM13 12h1v1h-1zM3 13h1v1h-1zM6 13h4v1h-4zM12 13h1v1h-1zM2 14h1v1h-1zM13 14h1v1h-1zM1 15h14v1h-14z", "a": "M1 5h1v1h-1zM6 5h4v1h-4zM14 5h1v1h-1zM1 6h14v1h-14zM4 8h8v1h-8zM3 9h10v1h-10zM3 10h1v1h-1zM6 10h4v1h-4zM12 10h1v1h-1zM3 11h1v1h-1zM6 11h4v1h-4zM12 11h1v1h-1zM3 12h10v1h-10zM4 13h2v1h-2zM10 13h2v1h-2z", "b": "M3 14h10v1h-10z", "c": "M1 1h1v1h-1zM7 1h2v1h-2zM14 1h1v1h-1zM1 2h1v1h-1zM7 2h2v1h-2zM14 2h1v1h-1z", "w": "M1 3h1v1h-1zM7 3h2v1h-2zM14 3h1v1h-1zM1 4h1v1h-1zM7 4h2v1h-2zM14 4h1v1h-1zM4 11h1v1h-1zM11 11h1v1h-1z"}, "luva": {"#": "M6 0h4v1h-4zM2 1h2v1h-2zM6 1h1v1h-1zM9 1h1v1h-1zM12 1h2v1h-2zM1 2h1v1h-1zM4 2h1v1h-1zM6 2h1v1h-1zM9 2h1v1h-1zM11 2h1v1h-1zM14 2h1v1h-1zM1 3h1v1h-1zM4 3h1v1h-1zM6 3h1v1h-1zM9 3h1v1h-1zM11 3h1v1h-1zM14 3h1v1h-1zM1 4h1v1h-1zM4 4h3v1h-3zM9 4h3v1h-3zM14 4h1v1h-1zM0 5h2v1h-2zM3 5h1v1h-1zM12 5h1v1h-1zM14 5h2v1h-2zM0 6h1v1h-1zM2 6h2v1h-2zM12 6h2v1h-2zM15 6h1v1h-1zM0 7h1v1h-1zM15 7h1v1h-1zM0 8h1v1h-1zM3 8h2v1h-2zM11 8h2v1h-2zM15 8h1v1h-1zM0 9h1v1h-1zM4 9h1v1h-1zM11 9h1v1h-1zM15 9h1v1h-1zM1 10h1v1h-1zM14 10h1v1h-1zM1 11h1v1h-1zM6 11h4v1h-4zM14 11h1v1h-1zM2 12h1v1h-1zM13 12h1v1h-1zM2 13h12v1h-12zM2 14h1v1h-1zM13 14h1v1h-1zM2 15h12v1h-12z", "a": "M7 1h2v1h-2zM2 2h2v1h-2zM7 2h2v1h-2zM12 2h2v1h-2zM2 3h2v1h-2zM7 3h2v1h-2zM12 3h2v1h-2zM2 4h2v1h-2zM7 4h2v1h-2zM12 4h2v1h-2zM4 5h8v1h-8zM1 6h1v1h-1zM4 6h8v1h-8zM14 6h1v1h-1zM1 7h14v1h-14zM1 8h2v1h-2zM5 8h6v1h-6zM13 8h2v1h-2zM1 9h2v1h-2zM5 9h6v1h-6zM13 9h2v1h-2zM2 10h12v1h-12zM2 11h4v1h-4zM10 11h4v1h-4zM3 12h10v1h-10z", "b": "", "c": "M3 14h10v1h-10z", "w": "M3 9h1v1h-1zM12 9h1v1h-1z"}, "leque": {"#": "M4 0h8v1h-8zM2 1h2v1h-2zM12 1h2v1h-2zM1 2h1v1h-1zM14 2h1v1h-1zM0 3h1v1h-1zM15 3h1v1h-1zM0 4h1v1h-1zM15 4h1v1h-1zM0 5h16v1h-16zM2 6h1v1h-1zM13 6h1v1h-1zM2 7h1v1h-1zM4 7h2v1h-2zM10 7h2v1h-2zM13 7h1v1h-1zM2 8h1v1h-1zM5 8h1v1h-1zM10 8h1v1h-1zM13 8h1v1h-1zM2 9h1v1h-1zM13 9h1v1h-1zM2 10h1v1h-1zM6 10h4v1h-4zM13 10h1v1h-1zM3 11h1v1h-1zM12 11h1v1h-1zM4 12h8v1h-8zM3 13h1v1h-1zM12 13h1v1h-1zM2 14h1v1h-1zM13 14h1v1h-1zM2 15h12v1h-12z", "a": "M4 1h1v1h-1zM6 1h4v1h-4zM11 1h1v1h-1zM2 2h1v1h-1zM4 2h2v1h-2zM7 2h2v1h-2zM10 2h2v1h-2zM13 2h1v1h-1zM1 3h1v1h-1zM3 3h2v1h-2zM6 3h4v1h-4zM11 3h2v1h-2zM14 3h1v1h-1zM2 4h2v1h-2zM5 4h2v1h-2zM9 4h2v1h-2zM12 4h2v1h-2zM3 14h10v1h-10z", "b": "M5 1h1v1h-1zM10 1h1v1h-1zM3 2h1v1h-1zM6 2h1v1h-1zM9 2h1v1h-1zM12 2h1v1h-1zM2 3h1v1h-1zM5 3h1v1h-1zM10 3h1v1h-1zM13 3h1v1h-1zM1 4h1v1h-1zM4 4h1v1h-1zM7 4h2v1h-2zM11 4h1v1h-1zM14 4h1v1h-1zM4 13h8v1h-8z", "c": "M3 6h10v1h-10zM3 7h1v1h-1zM6 7h4v1h-4zM12 7h1v1h-1zM3 8h1v1h-1zM6 8h4v1h-4zM12 8h1v1h-1zM3 9h10v1h-10zM3 10h3v1h-3zM10 10h3v1h-3zM4 11h8v1h-8z", "w": "M4 8h1v1h-1zM11 8h1v1h-1z"}, "migalha": {"#": "M4 0h2v1h-2zM10 0h2v1h-2zM2 1h2v1h-2zM6 1h1v1h-1zM9 1h1v1h-1zM12 1h2v1h-2zM1 2h1v1h-1zM7 2h2v1h-2zM14 2h1v1h-1zM1 3h1v1h-1zM14 3h1v1h-1zM0 4h1v1h-1zM15 4h1v1h-1zM0 5h1v1h-1zM3 5h2v1h-2zM11 5h2v1h-2zM15 5h1v1h-1zM0 6h1v1h-1zM4 6h1v1h-1zM11 6h1v1h-1zM15 6h1v1h-1zM0 7h1v1h-1zM15 7h1v1h-1zM0 8h1v1h-1zM5 8h6v1h-6zM15 8h1v1h-1zM0 9h1v1h-1zM15 9h1v1h-1zM0 10h1v1h-1zM15 10h1v1h-1zM1 11h1v1h-1zM14 11h1v1h-1zM1 12h1v1h-1zM14 12h1v1h-1zM2 13h2v1h-2zM12 13h2v1h-2zM4 14h8v1h-8z", "a": "M4 1h2v1h-2zM10 1h2v1h-2zM2 2h3v1h-3zM6 2h1v1h-1zM9 2h1v1h-1zM11 2h3v1h-3zM2 3h1v1h-1zM4 3h8v1h-8zM13 3h1v1h-1zM1 4h14v1h-14zM1 5h2v1h-2zM5 5h6v1h-6zM13 5h2v1h-2zM1 6h2v1h-2zM5 6h6v1h-6zM13 6h2v1h-2zM1 7h14v1h-14zM2 8h3v1h-3zM11 8h3v1h-3zM1 9h14v1h-14zM2 10h2v1h-2zM5 10h6v1h-6zM12 10h2v1h-2zM3 11h4v1h-4zM9 11h4v1h-4zM4 12h8v1h-8z", "b": "M1 10h1v1h-1zM14 10h1v1h-1zM2 11h1v1h-1zM13 11h1v1h-1zM2 12h2v1h-2zM12 12h2v1h-2zM4 13h8v1h-8z", "c": "M5 2h1v1h-1zM10 2h1v1h-1zM3 3h1v1h-1zM12 3h1v1h-1zM1 8h1v1h-1zM14 8h1v1h-1zM4 10h1v1h-1zM11 10h1v1h-1zM7 11h2v1h-2z", "w": "M3 6h1v1h-1zM12 6h1v1h-1z"}, "pimenta": {"#": "M7 0h2v1h-2zM6 1h1v1h-1zM9 1h1v1h-1zM5 2h1v1h-1zM10 2h1v1h-1zM3 3h2v1h-2zM11 3h2v1h-2zM2 4h1v1h-1zM13 4h1v1h-1zM1 5h1v1h-1zM14 5h1v1h-1zM1 6h1v1h-1zM14 6h1v1h-1zM1 7h1v1h-1zM3 7h2v1h-2zM11 7h2v1h-2zM14 7h1v1h-1zM1 8h1v1h-1zM4 8h1v1h-1zM11 8h1v1h-1zM14 8h1v1h-1zM1 9h1v1h-1zM14 9h1v1h-1zM1 10h1v1h-1zM5 10h6v1h-6zM14 10h1v1h-1zM2 11h1v1h-1zM13 11h1v1h-1zM2 12h1v1h-1zM13 12h1v1h-1zM3 13h1v1h-1zM12 13h1v1h-1zM4 14h1v1h-1zM11 14h1v1h-1zM5 15h6v1h-6z", "a": "M2 5h1v1h-1zM4 5h2v1h-2zM7 5h2v1h-2zM10 5h2v1h-2zM13 5h1v1h-1zM2 6h12v1h-12zM2 7h1v1h-1zM5 7h6v1h-6zM13 7h1v1h-1zM2 8h1v1h-1zM5 8h6v1h-6zM13 8h1v1h-1zM2 9h12v1h-12zM2 10h3v1h-3zM11 10h3v1h-3zM3 11h10v1h-10zM4 12h8v1h-8zM5 13h6v1h-6zM7 14h2v1h-2z", "b": "M3 12h1v1h-1zM12 12h1v1h-1zM4 13h1v1h-1zM11 13h1v1h-1zM5 14h2v1h-2zM9 14h2v1h-2z", "c": "M7 1h2v1h-2zM6 2h4v1h-4zM5 3h6v1h-6zM3 4h10v1h-10zM3 5h1v1h-1zM6 5h1v1h-1zM9 5h1v1h-1zM12 5h1v1h-1z", "w": "M3 8h1v1h-1zM12 8h1v1h-1z"}, "queijo": {"#": "M7 0h2v1h-2zM5 1h2v1h-2zM9 1h2v1h-2zM3 2h2v1h-2zM11 2h2v1h-2zM1 3h2v1h-2zM13 3h2v1h-2zM0 4h1v1h-1zM15 4h1v1h-1zM0 5h16v1h-16zM0 6h1v1h-1zM15 6h1v1h-1zM0 7h1v1h-1zM3 7h2v1h-2zM11 7h2v1h-2zM15 7h1v1h-1zM0 8h1v1h-1zM4 8h1v1h-1zM11 8h1v1h-1zM15 8h1v1h-1zM0 9h1v1h-1zM15 9h1v1h-1zM0 10h1v1h-1zM5 10h6v1h-6zM15 10h1v1h-1zM0 11h1v1h-1zM15 11h1v1h-1zM0 12h1v1h-1zM15 12h1v1h-1zM0 13h1v1h-1zM15 13h1v1h-1zM0 14h16v1h-16z", "a": "M1 6h14v1h-14zM1 7h2v1h-2zM5 7h6v1h-6zM13 7h2v1h-2zM1 8h2v1h-2zM5 8h6v1h-6zM13 8h2v1h-2zM1 9h14v1h-14zM3 10h2v1h-2zM11 10h2v1h-2zM3 11h10v1h-10zM1 12h5v1h-5zM10 12h5v1h-5zM1 13h5v1h-5zM10 13h5v1h-5z", "b": "M1 10h2v1h-2zM13 10h2v1h-2zM1 11h2v1h-2zM13 11h2v1h-2zM6 12h4v1h-4zM6 13h4v1h-4z", "c": "M7 1h2v1h-2zM5 2h6v1h-6zM3 3h10v1h-10zM1 4h14v1h-14z", "w": "M3 8h1v1h-1zM12 8h1v1h-1z"}, "panela": {"#": "M6 3h4v1h-4zM1 4h14v1h-14zM1 5h1v1h-1zM14 5h1v1h-1zM0 6h16v1h-16zM0 7h3v1h-3zM13 7h3v1h-3zM0 8h1v1h-1zM2 8h1v1h-1zM13 8h1v1h-1zM15 8h1v1h-1zM0 9h1v1h-1zM2 9h1v1h-1zM4 9h2v1h-2zM10 9h2v1h-2zM13 9h1v1h-1zM15 9h1v1h-1zM0 10h3v1h-3zM5 10h1v1h-1zM10 10h1v1h-1zM13 10h3v1h-3zM2 11h1v1h-1zM13 11h1v1h-1zM2 12h1v1h-1zM6 12h4v1h-4zM13 12h1v1h-1zM2 13h1v1h-1zM13 13h1v1h-1zM2 14h1v1h-1zM13 14h1v1h-1zM3 15h10v1h-10z", "a": "M3 7h10v1h-10zM3 8h10v1h-10zM3 9h1v1h-1zM6 9h4v1h-4zM12 9h1v1h-1zM3 10h1v1h-1zM6 10h4v1h-4zM12 10h1v1h-1zM3 11h10v1h-10zM3 12h3v1h-3zM10 12h3v1h-3zM3 13h10v1h-10z", "b": "M2 5h12v1h-12zM1 8h1v1h-1zM14 8h1v1h-1zM1 9h1v1h-1zM14 9h1v1h-1zM3 14h10v1h-10z", "c": "M2 0h1v1h-1zM5 0h1v1h-1zM10 0h1v1h-1zM13 0h1v1h-1zM3 1h1v1h-1zM6 1h1v1h-1zM9 1h1v1h-1zM12 1h1v1h-1zM2 2h1v1h-1zM5 2h1v1h-1zM10 2h1v1h-1zM13 2h1v1h-1z", "w": "M4 10h1v1h-1zM11 10h1v1h-1z"}, "cutelo": {"#": "M0 0h16v1h-16zM0 1h1v1h-1zM15 1h1v1h-1zM0 2h1v1h-1zM15 2h1v1h-1zM0 3h1v1h-1zM3 3h2v1h-2zM11 3h2v1h-2zM15 3h1v1h-1zM0 4h1v1h-1zM4 4h1v1h-1zM11 4h1v1h-1zM15 4h1v1h-1zM0 5h1v1h-1zM15 5h1v1h-1zM0 6h1v1h-1zM4 6h8v1h-8zM15 6h1v1h-1zM0 7h1v1h-1zM15 7h1v1h-1zM0 8h1v1h-1zM15 8h1v1h-1zM0 9h16v1h-16zM5 10h1v1h-1zM10 10h1v1h-1zM5 11h1v1h-1zM10 11h1v1h-1zM5 12h1v1h-1zM10 12h1v1h-1zM5 13h1v1h-1zM10 13h1v1h-1zM5 14h1v1h-1zM10 14h1v1h-1zM5 15h6v1h-6z", "a": "M1 1h14v1h-14zM1 2h14v1h-14zM1 3h2v1h-2zM5 3h6v1h-6zM13 3h2v1h-2zM1 4h2v1h-2zM5 4h6v1h-6zM13 4h2v1h-2zM1 5h14v1h-14zM1 6h3v1h-3zM12 6h3v1h-3zM1 7h14v1h-14z", "b": "", "c": "M6 10h4v1h-4zM6 11h4v1h-4zM6 12h4v1h-4zM6 13h4v1h-4zM6 14h4v1h-4z", "w": "M3 4h1v1h-1zM12 4h1v1h-1zM1 8h14v1h-14z"}, "glutao": {"#": "M4 0h8v1h-8zM2 1h2v1h-2zM12 1h2v1h-2zM1 2h1v1h-1zM14 2h1v1h-1zM0 3h1v1h-1zM15 3h1v1h-1zM0 4h1v1h-1zM3 4h2v1h-2zM11 4h2v1h-2zM15 4h1v1h-1zM0 5h1v1h-1zM4 5h1v1h-1zM11 5h1v1h-1zM15 5h1v1h-1zM0 6h1v1h-1zM15 6h1v1h-1zM0 7h1v1h-1zM4 7h8v1h-8zM15 7h1v1h-1zM0 8h1v1h-1zM3 8h1v1h-1zM12 8h1v1h-1zM15 8h1v1h-1zM0 9h1v1h-1zM3 9h1v1h-1zM12 9h1v1h-1zM15 9h1v1h-1zM0 10h1v1h-1zM4 10h8v1h-8zM15 10h1v1h-1zM1 11h1v1h-1zM14 11h1v1h-1zM1 12h2v1h-2zM13 12h2v1h-2zM2 13h1v1h-1zM13 13h1v1h-1zM3 14h1v1h-1zM12 14h1v1h-1zM4 15h8v1h-8z", "a": "M4 1h8v1h-8zM2 2h12v1h-12zM1 3h14v1h-14zM1 4h2v1h-2zM5 4h6v1h-6zM13 4h2v1h-2zM1 5h2v1h-2zM5 5h6v1h-6zM13 5h2v1h-2zM1 6h14v1h-14zM2 7h2v1h-2zM12 7h2v1h-2zM1 8h2v1h-2zM13 8h2v1h-2zM1 9h2v1h-2zM13 9h2v1h-2zM1 10h3v1h-3zM12 10h3v1h-3zM3 11h10v1h-10z", "b": "M1 7h1v1h-1zM14 7h1v1h-1zM2 11h1v1h-1zM13 11h1v1h-1z", "c": "M4 9h8v1h-8zM5 13h1v1h-1zM10 13h1v1h-1z", "w": "M3 5h1v1h-1zM12 5h1v1h-1zM4 8h8v1h-8zM3 12h10v1h-10zM3 13h2v1h-2zM6 13h4v1h-4zM11 13h2v1h-2zM4 14h8v1h-8z"}, "arauto": {"#": "M4 0h8v1h-8zM2 1h2v1h-2zM12 1h2v1h-2zM1 2h1v1h-1zM14 2h1v1h-1zM1 3h1v1h-1zM3 3h2v1h-2zM11 3h2v1h-2zM14 3h1v1h-1zM1 4h1v1h-1zM4 4h1v1h-1zM11 4h1v1h-1zM14 4h1v1h-1zM1 5h1v1h-1zM14 5h1v1h-1zM1 6h1v1h-1zM5 6h6v1h-6zM14 6h1v1h-1zM1 7h1v1h-1zM14 7h1v1h-1zM2 8h2v1h-2zM12 8h2v1h-2zM4 9h8v1h-8zM5 10h1v1h-1zM10 10h1v1h-1zM2 11h4v1h-4zM10 11h4v1h-4zM1 12h1v1h-1zM5 12h1v1h-1zM10 12h1v1h-1zM14 12h1v1h-1zM1 13h1v1h-1zM5 13h1v1h-1zM10 13h1v1h-1zM14 13h1v1h-1zM1 14h1v1h-1zM4 14h2v1h-2zM10 14h2v1h-2zM14 14h1v1h-1zM1 15h2v1h-2zM5 15h6v1h-6zM13 15h2v1h-2z", "a": "M4 1h8v1h-8zM2 2h12v1h-12zM2 3h1v1h-1zM5 3h6v1h-6zM13 3h1v1h-1zM2 4h1v1h-1zM5 4h6v1h-6zM13 4h1v1h-1zM2 5h12v1h-12zM2 6h2v1h-2zM12 6h2v1h-2zM2 7h12v1h-12zM4 8h8v1h-8zM6 11h4v1h-4zM6 12h4v1h-4zM6 13h4v1h-4zM6 14h4v1h-4z", "b": "M4 6h1v1h-1zM11 6h1v1h-1zM6 10h4v1h-4z", "c": "M2 12h3v1h-3zM11 12h3v1h-3zM2 13h3v1h-3zM11 13h3v1h-3zM2 14h2v1h-2zM12 14h2v1h-2z", "w": "M3 4h1v1h-1zM12 4h1v1h-1z"}, "estandarte": {"#": "M6 0h4v1h-4zM6 1h1v1h-1zM9 1h1v1h-1zM0 2h16v1h-16zM0 3h1v1h-1zM15 3h1v1h-1zM0 4h1v1h-1zM15 4h1v1h-1zM0 5h1v1h-1zM3 5h2v1h-2zM11 5h2v1h-2zM15 5h1v1h-1zM0 6h1v1h-1zM4 6h1v1h-1zM11 6h1v1h-1zM15 6h1v1h-1zM0 7h1v1h-1zM15 7h1v1h-1zM0 8h1v1h-1zM5 8h6v1h-6zM15 8h1v1h-1zM0 9h1v1h-1zM15 9h1v1h-1zM0 10h1v1h-1zM15 10h1v1h-1zM0 11h1v1h-1zM7 11h2v1h-2zM15 11h1v1h-1zM0 12h1v1h-1zM5 12h2v1h-2zM9 12h2v1h-2zM15 12h1v1h-1zM0 13h1v1h-1zM3 13h2v1h-2zM11 13h2v1h-2zM15 13h1v1h-1zM0 14h3v1h-3zM13 14h3v1h-3z", "a": "M1 4h14v1h-14zM1 5h2v1h-2zM5 5h6v1h-6zM13 5h2v1h-2zM1 6h2v1h-2zM5 6h6v1h-6zM13 6h2v1h-2zM1 7h14v1h-14zM1 8h4v1h-4zM11 8h4v1h-4zM1 9h14v1h-14zM2 10h12v1h-12zM3 11h4v1h-4zM9 11h4v1h-4zM3 12h2v1h-2zM11 12h2v1h-2z", "b": "M1 10h1v1h-1zM14 10h1v1h-1zM1 11h2v1h-2zM13 11h2v1h-2zM1 12h2v1h-2zM13 12h2v1h-2zM1 13h2v1h-2zM13 13h2v1h-2z", "c": "M7 1h2v1h-2zM1 3h14v1h-14z", "w": "M3 6h1v1h-1zM12 6h1v1h-1z"}, "escudeiro": {"#": "M7 0h2v1h-2zM6 1h1v1h-1zM9 1h1v1h-1zM6 2h1v1h-1zM9 2h1v1h-1zM3 3h10v1h-10zM2 4h1v1h-1zM13 4h1v1h-1zM1 5h1v1h-1zM14 5h1v1h-1zM1 6h1v1h-1zM14 6h1v1h-1zM1 7h14v1h-14zM1 8h3v1h-3zM5 8h2v1h-2zM9 8h2v1h-2zM12 8h3v1h-3zM1 9h14v1h-14zM1 10h1v1h-1zM5 10h1v1h-1zM7 10h2v1h-2zM10 10h1v1h-1zM14 10h1v1h-1zM1 11h1v1h-1zM5 11h1v1h-1zM7 11h2v1h-2zM10 11h1v1h-1zM14 11h1v1h-1zM1 12h1v1h-1zM14 12h1v1h-1zM2 13h1v1h-1zM13 13h1v1h-1zM3 14h1v1h-1zM12 14h1v1h-1zM4 15h8v1h-8z", "a": "M3 4h10v1h-10zM2 5h12v1h-12zM2 6h12v1h-12zM7 8h2v1h-2zM2 10h3v1h-3zM6 10h1v1h-1zM9 10h1v1h-1zM11 10h3v1h-3zM2 11h3v1h-3zM6 11h1v1h-1zM9 11h1v1h-1zM11 11h3v1h-3zM2 12h12v1h-12z", "b": "M3 13h10v1h-10zM4 14h8v1h-8z", "c": "M7 1h2v1h-2zM7 2h2v1h-2z", "w": "M4 8h1v1h-1zM11 8h1v1h-1z"}, "alquimista": {"#": "M4 0h8v1h-8zM4 1h1v1h-1zM11 1h1v1h-1zM4 2h8v1h-8zM5 3h1v1h-1zM10 3h1v1h-1zM5 4h1v1h-1zM10 4h1v1h-1zM4 5h1v1h-1zM11 5h1v1h-1zM3 6h1v1h-1zM12 6h1v1h-1zM2 7h1v1h-1zM13 7h1v1h-1zM1 8h1v1h-1zM14 8h1v1h-1zM0 9h1v1h-1zM3 9h2v1h-2zM11 9h2v1h-2zM15 9h1v1h-1zM0 10h1v1h-1zM4 10h1v1h-1zM11 10h1v1h-1zM15 10h1v1h-1zM0 11h1v1h-1zM15 11h1v1h-1zM0 12h1v1h-1zM5 12h6v1h-6zM15 12h1v1h-1zM0 13h1v1h-1zM15 13h1v1h-1zM1 14h1v1h-1zM14 14h1v1h-1zM2 15h12v1h-12z", "a": "M3 7h10v1h-10zM2 8h12v1h-12zM1 9h2v1h-2zM5 9h6v1h-6zM13 9h2v1h-2zM1 10h2v1h-2zM5 10h6v1h-6zM13 10h2v1h-2zM1 11h14v1h-14zM1 12h4v1h-4zM11 12h4v1h-4zM2 13h12v1h-12z", "b": "M1 13h1v1h-1zM14 13h1v1h-1zM2 14h12v1h-12z", "c": "M5 1h6v1h-6zM6 3h4v1h-4zM6 4h4v1h-4zM5 5h6v1h-6zM4 6h8v1h-8z", "w": "M3 10h1v1h-1zM12 10h1v1h-1z"}, "carcereiro": {"#": "M4 0h8v1h-8zM3 1h1v1h-1zM12 1h1v1h-1zM2 2h1v1h-1zM5 2h6v1h-6zM13 2h1v1h-1zM2 3h1v1h-1zM4 3h1v1h-1zM11 3h1v1h-1zM13 3h1v1h-1zM2 4h1v1h-1zM4 4h1v1h-1zM11 4h1v1h-1zM13 4h1v1h-1zM0 5h16v1h-16zM0 6h1v1h-1zM15 6h1v1h-1zM0 7h1v1h-1zM3 7h2v1h-2zM11 7h2v1h-2zM15 7h1v1h-1zM0 8h1v1h-1zM4 8h1v1h-1zM11 8h1v1h-1zM15 8h1v1h-1zM0 9h1v1h-1zM15 9h1v1h-1zM0 10h1v1h-1zM6 10h4v1h-4zM15 10h1v1h-1zM0 11h1v1h-1zM6 11h4v1h-4zM15 11h1v1h-1zM0 12h1v1h-1zM7 12h2v1h-2zM15 12h1v1h-1zM0 13h1v1h-1zM7 13h2v1h-2zM15 13h1v1h-1zM0 14h1v1h-1zM15 14h1v1h-1zM0 15h16v1h-16z", "a": "M1 6h14v1h-14zM1 7h2v1h-2zM5 7h6v1h-6zM13 7h2v1h-2zM1 8h2v1h-2zM5 8h6v1h-6zM13 8h2v1h-2zM1 9h14v1h-14zM1 10h5v1h-5zM10 10h5v1h-5zM1 11h5v1h-5zM10 11h5v1h-5zM1 12h6v1h-6zM9 12h6v1h-6zM2 13h5v1h-5zM9 13h5v1h-5z", "b": "M1 13h1v1h-1zM14 13h1v1h-1zM1 14h14v1h-14z", "c": "M4 1h8v1h-8zM3 2h2v1h-2zM11 2h2v1h-2zM3 3h1v1h-1zM12 3h1v1h-1zM3 4h1v1h-1zM12 4h1v1h-1z", "w": "M3 8h1v1h-1zM12 8h1v1h-1z"}, "monarca": {"#": "M0 0h1v1h-1zM3 0h1v1h-1zM7 0h2v1h-2zM12 0h1v1h-1zM15 0h1v1h-1zM0 1h1v1h-1zM2 1h1v1h-1zM4 1h1v1h-1zM6 1h1v1h-1zM9 1h1v1h-1zM11 1h1v1h-1zM13 1h1v1h-1zM15 1h1v1h-1zM0 2h1v1h-1zM15 2h1v1h-1zM0 3h1v1h-1zM15 3h1v1h-1zM0 4h16v1h-16zM1 5h1v1h-1zM14 5h1v1h-1zM1 6h1v1h-1zM3 6h2v1h-2zM11 6h2v1h-2zM14 6h1v1h-1zM1 7h1v1h-1zM4 7h1v1h-1zM11 7h1v1h-1zM14 7h1v1h-1zM1 8h1v1h-1zM14 8h1v1h-1zM1 9h1v1h-1zM14 9h1v1h-1zM1 10h1v1h-1zM4 10h8v1h-8zM14 10h1v1h-1zM1 11h1v1h-1zM14 11h1v1h-1zM0 12h1v1h-1zM2 12h1v1h-1zM13 12h1v1h-1zM15 12h1v1h-1zM0 13h1v1h-1zM3 13h1v1h-1zM12 13h1v1h-1zM15 13h1v1h-1zM0 14h1v1h-1zM5 14h1v1h-1zM10 14h1v1h-1zM15 14h1v1h-1zM0 15h16v1h-16z", "a": "M2 5h12v1h-12zM2 6h1v1h-1zM5 6h6v1h-6zM13 6h1v1h-1zM2 7h1v1h-1zM5 7h6v1h-6zM13 7h1v1h-1zM2 8h12v1h-12z", "b": "M7 3h2v1h-2zM1 12h1v1h-1zM14 12h1v1h-1zM1 13h2v1h-2zM13 13h2v1h-2zM1 14h4v1h-4zM11 14h4v1h-4z", "c": "M1 1h1v1h-1zM3 1h1v1h-1zM7 1h2v1h-2zM12 1h1v1h-1zM14 1h1v1h-1zM1 2h14v1h-14zM1 3h2v1h-2zM4 3h3v1h-3zM9 3h3v1h-3zM13 3h2v1h-2z", "w": "M3 3h1v1h-1zM12 3h1v1h-1zM3 7h1v1h-1zM12 7h1v1h-1zM2 9h12v1h-12zM2 10h2v1h-2zM12 10h2v1h-2zM2 11h12v1h-12zM3 12h10v1h-10zM4 13h8v1h-8zM6 14h4v1h-4z"}};
window.MC.CARD_ART = {"volta": {"#": "M2 0h12v1h-12zM2 1h1v1h-1zM13 1h1v1h-1zM2 2h12v1h-12zM3 3h1v1h-1zM12 3h1v1h-1zM3 4h1v1h-1zM12 4h1v1h-1zM3 5h1v1h-1zM12 5h1v1h-1zM4 6h1v1h-1zM11 6h1v1h-1zM5 7h1v1h-1zM10 7h1v1h-1zM5 8h1v1h-1zM10 8h1v1h-1zM4 9h1v1h-1zM11 9h1v1h-1zM3 10h1v1h-1zM12 10h1v1h-1zM3 11h1v1h-1zM12 11h1v1h-1zM3 12h1v1h-1zM12 12h1v1h-1zM2 13h12v1h-12zM2 14h1v1h-1zM13 14h1v1h-1zM2 15h12v1h-12z", "a": "M3 1h10v1h-10zM3 14h10v1h-10z", "b": "", "c": "M4 5h8v1h-8zM5 6h6v1h-6zM6 7h4v1h-4zM7 8h2v1h-2zM7 9h2v1h-2zM7 10h2v1h-2zM6 11h4v1h-4zM4 12h8v1h-8z", "w": "M4 3h8v1h-8zM4 4h8v1h-8zM6 8h1v1h-1zM9 8h1v1h-1zM5 9h2v1h-2zM9 9h2v1h-2zM4 10h3v1h-3zM9 10h3v1h-3zM4 11h2v1h-2zM10 11h2v1h-2z"}, "olho": {"#": "M4 2h8v1h-8zM2 3h2v1h-2zM12 3h2v1h-2zM1 4h1v1h-1zM14 4h1v1h-1zM0 5h1v1h-1zM15 5h1v1h-1zM0 6h1v1h-1zM7 6h2v1h-2zM15 6h1v1h-1zM0 7h1v1h-1zM6 7h4v1h-4zM15 7h1v1h-1zM0 8h1v1h-1zM6 8h4v1h-4zM15 8h1v1h-1zM0 9h1v1h-1zM7 9h2v1h-2zM15 9h1v1h-1zM0 10h1v1h-1zM15 10h1v1h-1zM1 11h1v1h-1zM14 11h1v1h-1zM2 12h2v1h-2zM12 12h2v1h-2zM4 13h8v1h-8z", "a": "M5 5h6v1h-6zM4 6h3v1h-3zM9 6h3v1h-3zM3 7h3v1h-3zM10 7h3v1h-3zM3 8h3v1h-3zM10 8h3v1h-3zM4 9h3v1h-3zM9 9h3v1h-3zM5 10h6v1h-6z", "b": "M1 10h1v1h-1zM14 10h1v1h-1zM2 11h1v1h-1zM13 11h1v1h-1zM4 12h8v1h-8z", "c": "M4 0h8v1h-8zM2 1h12v1h-12z", "w": "M4 3h8v1h-8zM2 4h12v1h-12zM1 5h4v1h-4zM11 5h4v1h-4zM1 6h3v1h-3zM12 6h3v1h-3zM1 7h2v1h-2zM13 7h2v1h-2zM1 8h2v1h-2zM13 8h2v1h-2zM1 9h3v1h-3zM12 9h3v1h-3zM2 10h3v1h-3zM11 10h3v1h-3zM3 11h10v1h-10z"}, "ficha": {"#": "M4 0h8v1h-8zM2 1h2v1h-2zM12 1h2v1h-2zM1 2h1v1h-1zM14 2h1v1h-1zM1 3h1v1h-1zM4 3h8v1h-8zM14 3h1v1h-1zM0 4h1v1h-1zM3 4h1v1h-1zM12 4h1v1h-1zM15 4h1v1h-1zM0 5h1v1h-1zM3 5h1v1h-1zM7 5h2v1h-2zM12 5h1v1h-1zM15 5h1v1h-1zM0 6h1v1h-1zM3 6h1v1h-1zM6 6h1v1h-1zM9 6h1v1h-1zM12 6h1v1h-1zM15 6h1v1h-1zM0 7h1v1h-1zM3 7h1v1h-1zM12 7h1v1h-1zM15 7h1v1h-1zM0 8h1v1h-1zM3 8h1v1h-1zM12 8h1v1h-1zM15 8h1v1h-1zM0 9h1v1h-1zM3 9h1v1h-1zM12 9h1v1h-1zM15 9h1v1h-1zM0 10h1v1h-1zM3 10h1v1h-1zM12 10h1v1h-1zM15 10h1v1h-1zM0 11h1v1h-1zM3 11h1v1h-1zM12 11h1v1h-1zM15 11h1v1h-1zM1 12h1v1h-1zM4 12h8v1h-8zM14 12h1v1h-1zM1 13h1v1h-1zM14 13h1v1h-1zM2 14h2v1h-2zM12 14h2v1h-2zM4 15h8v1h-8z", "a": "M4 4h8v1h-8zM4 5h2v1h-2zM10 5h2v1h-2zM4 6h2v1h-2zM10 6h2v1h-2zM4 7h3v1h-3zM9 7h3v1h-3zM4 8h3v1h-3zM9 8h3v1h-3zM4 9h2v1h-2zM10 9h2v1h-2zM4 10h1v1h-1zM11 10h1v1h-1z", "b": "M4 11h8v1h-8z", "c": "M4 1h8v1h-8zM2 2h12v1h-12zM2 3h2v1h-2zM12 3h2v1h-2zM1 4h2v1h-2zM13 4h2v1h-2zM1 5h2v1h-2zM13 5h2v1h-2zM1 6h2v1h-2zM13 6h2v1h-2zM1 7h2v1h-2zM13 7h2v1h-2zM1 8h2v1h-2zM13 8h2v1h-2zM1 9h2v1h-2zM13 9h2v1h-2zM1 10h2v1h-2zM13 10h2v1h-2zM1 11h2v1h-2zM13 11h2v1h-2zM2 12h2v1h-2zM12 12h2v1h-2zM2 13h12v1h-12zM4 14h8v1h-8z", "w": "M6 5h1v1h-1zM9 5h1v1h-1zM7 6h2v1h-2zM7 7h2v1h-2zM7 8h2v1h-2zM6 9h4v1h-4zM5 10h6v1h-6z"}, "cavalaria": {"#": "M5 2h1v1h-1zM7 2h3v1h-3zM4 3h1v1h-1zM6 3h1v1h-1zM10 3h1v1h-1zM4 4h1v1h-1zM11 4h1v1h-1zM3 5h1v1h-1zM12 5h1v1h-1zM2 6h1v1h-1zM13 6h1v1h-1zM1 7h1v1h-1zM13 7h1v1h-1zM1 8h1v1h-1zM5 8h2v1h-2zM14 8h1v1h-1zM2 9h3v1h-3zM6 9h1v1h-1zM14 9h1v1h-1zM5 10h1v1h-1zM14 10h1v1h-1zM4 11h1v1h-1zM14 11h1v1h-1zM4 12h1v1h-1zM14 12h1v1h-1zM3 13h1v1h-1zM14 13h1v1h-1zM3 14h1v1h-1zM14 14h1v1h-1zM3 15h12v1h-12z", "a": "M5 3h1v1h-1zM7 3h1v1h-1zM9 3h1v1h-1zM5 4h3v1h-3zM9 4h2v1h-2zM4 5h6v1h-6zM11 5h1v1h-1zM3 6h2v1h-2zM6 6h4v1h-4zM11 6h2v1h-2zM2 7h9v1h-9zM12 7h1v1h-1zM3 8h2v1h-2zM7 8h4v1h-4zM12 8h2v1h-2zM7 9h5v1h-5zM13 9h1v1h-1zM6 10h6v1h-6zM13 10h1v1h-1zM5 11h9v1h-9zM5 12h9v1h-9zM4 14h10v1h-10z", "b": "", "c": "", "w": "M8 3h1v1h-1zM8 4h1v1h-1zM10 5h1v1h-1zM5 6h1v1h-1zM10 6h1v1h-1zM11 7h1v1h-1zM2 8h1v1h-1zM11 8h1v1h-1zM12 9h1v1h-1zM12 10h1v1h-1zM4 13h10v1h-10z"}, "marcha": {"#": "M6 0h4v1h-4zM5 1h1v1h-1zM10 1h1v1h-1zM5 2h1v1h-1zM10 2h1v1h-1zM6 3h1v1h-1zM9 3h1v1h-1zM2 4h2v1h-2zM5 4h6v1h-6zM12 4h2v1h-2zM1 5h1v1h-1zM4 5h1v1h-1zM6 5h1v1h-1zM9 5h1v1h-1zM11 5h1v1h-1zM14 5h1v1h-1zM1 6h1v1h-1zM4 6h1v1h-1zM6 6h1v1h-1zM9 6h1v1h-1zM11 6h1v1h-1zM14 6h1v1h-1zM2 7h2v1h-2zM6 7h1v1h-1zM9 7h1v1h-1zM12 7h2v1h-2zM1 8h4v1h-4zM6 8h1v1h-1zM9 8h1v1h-1zM11 8h4v1h-4zM2 9h1v1h-1zM4 9h2v1h-2zM10 9h2v1h-2zM13 9h1v1h-1zM2 10h1v1h-1zM4 10h1v1h-1zM11 10h1v1h-1zM13 10h1v1h-1zM2 11h1v1h-1zM4 11h8v1h-8zM13 11h1v1h-1zM1 12h1v1h-1zM4 12h1v1h-1zM11 12h1v1h-1zM14 12h1v1h-1zM0 13h1v1h-1zM5 13h1v1h-1zM10 13h1v1h-1zM15 13h1v1h-1zM0 14h6v1h-6zM10 14h6v1h-6z", "a": "M6 1h4v1h-4zM6 2h4v1h-4zM7 3h2v1h-2zM7 5h2v1h-2zM7 6h2v1h-2zM7 7h2v1h-2zM7 8h2v1h-2zM6 9h4v1h-4zM5 10h6v1h-6z", "b": "", "c": "M2 5h2v1h-2zM12 5h2v1h-2zM2 6h2v1h-2zM12 6h2v1h-2zM3 9h1v1h-1zM12 9h1v1h-1zM3 10h1v1h-1zM12 10h1v1h-1zM3 11h1v1h-1zM12 11h1v1h-1zM2 12h2v1h-2zM12 12h2v1h-2zM1 13h4v1h-4zM11 13h4v1h-4z", "w": ""}, "folego": {"#": "M7 0h2v1h-2zM6 1h1v1h-1zM9 1h1v1h-1zM6 2h1v1h-1zM9 2h1v1h-1zM5 3h1v1h-1zM10 3h1v1h-1zM2 4h1v1h-1zM5 4h1v1h-1zM10 4h1v1h-1zM13 4h1v1h-1zM1 5h1v1h-1zM3 5h2v1h-2zM11 5h2v1h-2zM14 5h1v1h-1zM1 6h1v1h-1zM14 6h1v1h-1zM0 7h1v1h-1zM15 7h1v1h-1zM0 8h1v1h-1zM15 8h1v1h-1zM0 9h1v1h-1zM15 9h1v1h-1zM0 10h1v1h-1zM15 10h1v1h-1zM0 11h1v1h-1zM15 11h1v1h-1zM1 12h1v1h-1zM14 12h1v1h-1zM1 13h1v1h-1zM14 13h1v1h-1zM2 14h2v1h-2zM12 14h2v1h-2zM4 15h8v1h-8z", "a": "M7 1h2v1h-2zM7 2h2v1h-2zM6 3h4v1h-4zM6 4h4v1h-4zM2 5h1v1h-1zM5 5h6v1h-6zM13 5h1v1h-1zM2 6h5v1h-5zM9 6h5v1h-5zM1 7h5v1h-5zM10 7h5v1h-5zM1 8h5v1h-5zM10 8h5v1h-5zM1 9h4v1h-4zM11 9h4v1h-4zM2 10h2v1h-2zM12 10h2v1h-2zM2 11h2v1h-2zM12 11h2v1h-2zM3 12h1v1h-1zM12 12h1v1h-1zM4 13h1v1h-1zM11 13h1v1h-1zM5 14h1v1h-1zM10 14h1v1h-1z", "b": "M1 10h1v1h-1zM14 10h1v1h-1zM1 11h1v1h-1zM14 11h1v1h-1zM2 12h1v1h-1zM13 12h1v1h-1zM2 13h2v1h-2zM12 13h2v1h-2zM4 14h1v1h-1zM11 14h1v1h-1z", "c": "M7 6h2v1h-2zM6 7h4v1h-4zM6 8h4v1h-4zM5 9h2v1h-2zM9 9h2v1h-2zM4 10h2v1h-2zM10 10h2v1h-2zM4 11h2v1h-2zM10 11h2v1h-2zM4 12h2v1h-2zM10 12h2v1h-2zM5 13h2v1h-2zM9 13h2v1h-2zM6 14h4v1h-4z", "w": "M7 9h2v1h-2zM6 10h4v1h-4zM6 11h4v1h-4zM6 12h4v1h-4zM7 13h2v1h-2z"}, "embalo": {"#": "M7 0h7v1h-7zM6 1h1v1h-1zM13 1h1v1h-1zM5 2h1v1h-1zM12 2h1v1h-1zM5 3h1v1h-1zM11 3h1v1h-1zM4 4h1v1h-1zM10 4h1v1h-1zM4 5h1v1h-1zM9 5h6v1h-6zM3 6h1v1h-1zM14 6h1v1h-1zM3 7h1v1h-1zM13 7h1v1h-1zM3 8h5v1h-5zM12 8h1v1h-1zM7 9h1v1h-1zM11 9h1v1h-1zM6 10h1v1h-1zM10 10h1v1h-1zM6 11h1v1h-1zM9 11h1v1h-1zM5 12h1v1h-1zM8 12h1v1h-1zM5 13h1v1h-1zM7 13h1v1h-1zM4 14h3v1h-3zM4 15h1v1h-1z", "a": "M4 7h7v1h-7zM11 8h1v1h-1zM10 9h1v1h-1zM9 10h1v1h-1zM8 11h1v1h-1zM7 12h1v1h-1zM6 13h1v1h-1z", "b": "", "c": "M7 1h6v1h-6zM6 2h6v1h-6zM6 3h5v1h-5zM5 4h5v1h-5zM5 5h4v1h-4zM4 6h10v1h-10zM11 7h2v1h-2zM8 8h3v1h-3zM8 9h2v1h-2zM7 10h2v1h-2zM7 11h1v1h-1zM6 12h1v1h-1z", "w": ""}, "xeque": {"#": "M7 1h2v1h-2zM6 2h1v1h-1zM9 2h1v1h-1zM0 3h2v1h-2zM7 3h2v1h-2zM14 3h2v1h-2zM0 4h1v1h-1zM2 4h1v1h-1zM6 4h1v1h-1zM9 4h1v1h-1zM13 4h1v1h-1zM15 4h1v1h-1zM0 5h1v1h-1zM3 5h1v1h-1zM5 5h1v1h-1zM10 5h1v1h-1zM12 5h1v1h-1zM15 5h1v1h-1zM0 6h1v1h-1zM4 6h1v1h-1zM11 6h1v1h-1zM15 6h1v1h-1zM0 7h1v1h-1zM15 7h1v1h-1zM0 8h1v1h-1zM6 8h4v1h-4zM15 8h1v1h-1zM0 9h1v1h-1zM6 9h1v1h-1zM9 9h1v1h-1zM15 9h1v1h-1zM0 10h1v1h-1zM6 10h1v1h-1zM9 10h1v1h-1zM15 10h1v1h-1zM0 11h1v1h-1zM6 11h4v1h-4zM15 11h1v1h-1zM0 12h1v1h-1zM15 12h1v1h-1zM0 13h16v1h-16z", "a": "M7 4h2v1h-2zM1 5h1v1h-1zM6 5h4v1h-4zM14 5h1v1h-1zM1 6h2v1h-2zM5 6h6v1h-6zM13 6h2v1h-2zM1 7h14v1h-14zM1 8h5v1h-5zM10 8h5v1h-5zM1 9h5v1h-5zM10 9h5v1h-5zM1 10h5v1h-5zM10 10h5v1h-5zM1 11h5v1h-5zM10 11h5v1h-5z", "b": "M1 12h14v1h-14z", "c": "M7 2h2v1h-2zM1 4h1v1h-1zM14 4h1v1h-1zM2 5h1v1h-1zM13 5h1v1h-1zM3 6h1v1h-1zM12 6h1v1h-1z", "w": "M7 9h2v1h-2zM7 10h2v1h-2z"}, "estribo": {"#": "M6 0h4v1h-4zM5 1h1v1h-1zM10 1h1v1h-1zM5 2h1v1h-1zM10 2h1v1h-1zM6 3h4v1h-4zM5 4h1v1h-1zM7 4h2v1h-2zM10 4h1v1h-1zM4 5h1v1h-1zM7 5h2v1h-2zM11 5h1v1h-1zM3 6h1v1h-1zM6 6h1v1h-1zM9 6h1v1h-1zM12 6h1v1h-1zM2 7h1v1h-1zM5 7h1v1h-1zM10 7h1v1h-1zM13 7h1v1h-1zM2 8h1v1h-1zM4 8h1v1h-1zM11 8h1v1h-1zM13 8h1v1h-1zM1 9h1v1h-1zM4 9h1v1h-1zM11 9h1v1h-1zM14 9h1v1h-1zM1 10h1v1h-1zM3 10h1v1h-1zM12 10h1v1h-1zM14 10h1v1h-1zM1 11h1v1h-1zM3 11h1v1h-1zM12 11h1v1h-1zM14 11h1v1h-1zM1 12h1v1h-1zM3 12h10v1h-10zM14 12h1v1h-1zM0 13h1v1h-1zM15 13h1v1h-1zM0 14h1v1h-1zM15 14h1v1h-1zM0 15h16v1h-16z", "a": "M6 4h1v1h-1zM9 4h1v1h-1zM5 5h2v1h-2zM9 5h2v1h-2zM4 6h2v1h-2zM10 6h2v1h-2zM3 7h2v1h-2zM11 7h2v1h-2zM3 8h1v1h-1zM12 8h1v1h-1zM2 9h2v1h-2zM12 9h2v1h-2zM2 10h1v1h-1zM13 10h1v1h-1zM2 11h1v1h-1zM13 11h1v1h-1zM2 12h1v1h-1zM13 12h1v1h-1zM1 13h14v1h-14z", "b": "M1 14h14v1h-14z", "c": "M6 1h4v1h-4zM6 2h4v1h-4z", "w": ""}, "corrente": {"#": "M3 0h10v1h-10zM2 1h1v1h-1zM13 1h1v1h-1zM1 2h1v1h-1zM4 2h8v1h-8zM14 2h1v1h-1zM1 3h1v1h-1zM3 3h1v1h-1zM12 3h1v1h-1zM14 3h1v1h-1zM1 4h1v1h-1zM3 4h1v1h-1zM6 4h4v1h-4zM12 4h1v1h-1zM14 4h1v1h-1zM1 5h1v1h-1zM3 5h1v1h-1zM5 5h1v1h-1zM10 5h1v1h-1zM12 5h1v1h-1zM14 5h1v1h-1zM1 6h1v1h-1zM4 6h2v1h-2zM7 6h2v1h-2zM10 6h2v1h-2zM14 6h1v1h-1zM2 7h1v1h-1zM5 7h1v1h-1zM7 7h2v1h-2zM10 7h1v1h-1zM13 7h1v1h-1zM3 8h3v1h-3zM7 8h2v1h-2zM10 8h3v1h-3zM4 9h1v1h-1zM7 9h2v1h-2zM11 9h1v1h-1zM5 10h1v1h-1zM7 10h2v1h-2zM10 10h1v1h-1zM5 11h1v1h-1zM7 11h2v1h-2zM10 11h1v1h-1zM5 12h1v1h-1zM7 12h2v1h-2zM10 12h1v1h-1zM5 13h1v1h-1zM10 13h1v1h-1zM6 14h4v1h-4z", "a": "M3 1h10v1h-10zM2 2h2v1h-2zM12 2h2v1h-2zM2 3h1v1h-1zM13 3h1v1h-1zM2 4h1v1h-1zM13 4h1v1h-1zM2 5h1v1h-1zM13 5h1v1h-1zM2 6h2v1h-2zM12 6h2v1h-2zM3 7h2v1h-2zM11 7h2v1h-2z", "b": "", "c": "M6 5h4v1h-4zM6 6h1v1h-1zM9 6h1v1h-1zM6 7h1v1h-1zM9 7h1v1h-1zM6 8h1v1h-1zM9 8h1v1h-1zM5 9h2v1h-2zM9 9h2v1h-2zM6 10h1v1h-1zM9 10h1v1h-1zM6 11h1v1h-1zM9 11h1v1h-1zM6 12h1v1h-1zM9 12h1v1h-1zM6 13h4v1h-4z", "w": ""}, "sino": {"#": "M6 0h4v1h-4zM5 1h1v1h-1zM10 1h1v1h-1zM5 2h6v1h-6zM4 3h1v1h-1zM11 3h1v1h-1zM3 4h1v1h-1zM12 4h1v1h-1zM3 5h1v1h-1zM12 5h1v1h-1zM2 6h1v1h-1zM13 6h1v1h-1zM2 7h1v1h-1zM13 7h1v1h-1zM2 8h1v1h-1zM13 8h1v1h-1zM1 9h1v1h-1zM14 9h1v1h-1zM1 10h1v1h-1zM14 10h1v1h-1zM0 11h1v1h-1zM15 11h1v1h-1zM0 12h16v1h-16zM5 13h1v1h-1zM10 13h1v1h-1zM6 14h4v1h-4z", "a": "M1 11h14v1h-14z", "b": "M6 13h4v1h-4z", "c": "M5 3h6v1h-6zM4 4h8v1h-8zM4 5h1v1h-1zM6 5h4v1h-4zM11 5h1v1h-1zM3 6h2v1h-2zM6 6h4v1h-4zM11 6h2v1h-2zM3 7h10v1h-10zM3 8h10v1h-10zM2 9h12v1h-12zM2 10h12v1h-12z", "w": "M6 1h4v1h-4zM5 5h1v1h-1zM10 5h1v1h-1zM5 6h1v1h-1zM10 6h1v1h-1z"}, "balanca": {"#": "M6 0h4v1h-4zM5 1h1v1h-1zM10 1h1v1h-1zM1 2h14v1h-14zM0 3h1v1h-1zM15 3h1v1h-1zM1 4h3v1h-3zM5 4h2v1h-2zM9 4h2v1h-2zM12 4h3v1h-3zM1 5h1v1h-1zM3 5h1v1h-1zM6 5h1v1h-1zM9 5h1v1h-1zM12 5h1v1h-1zM14 5h1v1h-1zM0 6h1v1h-1zM4 6h1v1h-1zM6 6h1v1h-1zM9 6h1v1h-1zM11 6h1v1h-1zM15 6h1v1h-1zM0 7h1v1h-1zM4 7h1v1h-1zM6 7h1v1h-1zM9 7h1v1h-1zM11 7h1v1h-1zM15 7h1v1h-1zM0 8h5v1h-5zM6 8h1v1h-1zM9 8h1v1h-1zM11 8h5v1h-5zM0 9h1v1h-1zM4 9h1v1h-1zM6 9h1v1h-1zM9 9h1v1h-1zM11 9h1v1h-1zM15 9h1v1h-1zM1 10h3v1h-3zM6 10h1v1h-1zM9 10h1v1h-1zM12 10h3v1h-3zM6 11h1v1h-1zM9 11h1v1h-1zM6 12h1v1h-1zM9 12h1v1h-1zM4 13h3v1h-3zM9 13h3v1h-3zM3 14h1v1h-1zM12 14h1v1h-1zM3 15h10v1h-10z", "a": "M1 3h14v1h-14zM7 4h2v1h-2zM7 5h2v1h-2zM7 6h2v1h-2zM7 7h2v1h-2zM7 8h2v1h-2zM7 9h2v1h-2zM7 10h2v1h-2zM7 11h2v1h-2zM7 12h2v1h-2zM7 13h2v1h-2z", "b": "M4 14h8v1h-8z", "c": "M6 1h4v1h-4zM1 9h3v1h-3zM12 9h3v1h-3z", "w": ""}, "ultimo": {"#": "M0 0h16v1h-16zM0 1h1v1h-1zM15 1h1v1h-1zM0 2h16v1h-16zM0 3h1v1h-1zM3 3h1v1h-1zM6 3h1v1h-1zM9 3h1v1h-1zM12 3h1v1h-1zM15 3h1v1h-1zM0 4h1v1h-1zM3 4h1v1h-1zM6 4h1v1h-1zM9 4h1v1h-1zM12 4h1v1h-1zM15 4h1v1h-1zM0 5h1v1h-1zM3 5h1v1h-1zM6 5h1v1h-1zM9 5h1v1h-1zM12 5h1v1h-1zM15 5h1v1h-1zM0 6h1v1h-1zM3 6h1v1h-1zM5 6h1v1h-1zM10 6h1v1h-1zM12 6h1v1h-1zM15 6h1v1h-1zM0 7h1v1h-1zM3 7h1v1h-1zM5 7h1v1h-1zM10 7h1v1h-1zM12 7h1v1h-1zM15 7h1v1h-1zM0 8h1v1h-1zM3 8h1v1h-1zM5 8h1v1h-1zM10 8h1v1h-1zM12 8h1v1h-1zM15 8h1v1h-1zM0 9h1v1h-1zM4 9h1v1h-1zM11 9h1v1h-1zM15 9h1v1h-1zM0 10h1v1h-1zM4 10h1v1h-1zM11 10h1v1h-1zM15 10h1v1h-1zM0 11h1v1h-1zM4 11h1v1h-1zM11 11h1v1h-1zM15 11h1v1h-1zM0 12h1v1h-1zM3 12h1v1h-1zM12 12h1v1h-1zM15 12h1v1h-1zM0 13h1v1h-1zM3 13h1v1h-1zM12 13h1v1h-1zM15 13h1v1h-1zM0 14h1v1h-1zM3 14h1v1h-1zM12 14h1v1h-1zM15 14h1v1h-1zM0 15h16v1h-16z", "a": "M1 3h2v1h-2zM4 3h2v1h-2zM10 3h2v1h-2zM13 3h2v1h-2zM1 4h2v1h-2zM4 4h2v1h-2zM10 4h2v1h-2zM13 4h2v1h-2zM1 5h2v1h-2zM4 5h2v1h-2zM10 5h2v1h-2zM13 5h2v1h-2zM1 6h2v1h-2zM4 6h1v1h-1zM11 6h1v1h-1zM13 6h2v1h-2zM1 7h2v1h-2zM4 7h1v1h-1zM11 7h1v1h-1zM13 7h2v1h-2zM1 8h2v1h-2zM4 8h1v1h-1zM11 8h1v1h-1zM13 8h2v1h-2zM1 9h3v1h-3zM12 9h3v1h-3zM1 10h3v1h-3zM12 10h3v1h-3zM1 12h2v1h-2zM13 12h2v1h-2zM1 13h2v1h-2zM13 13h2v1h-2z", "b": "M1 14h2v1h-2zM13 14h2v1h-2z", "c": "M1 1h14v1h-14zM1 11h3v1h-3zM12 11h3v1h-3z", "w": "M7 3h2v1h-2zM7 4h2v1h-2zM7 5h2v1h-2zM6 6h4v1h-4zM6 7h4v1h-4zM6 8h4v1h-4zM5 9h6v1h-6zM5 10h6v1h-6zM5 11h6v1h-6zM4 12h8v1h-8zM4 13h8v1h-8zM4 14h8v1h-8z"}, "paciencia": {"#": "M0 0h16v1h-16zM0 1h1v1h-1zM15 1h1v1h-1zM0 2h16v1h-16zM1 3h1v1h-1zM14 3h1v1h-1zM1 4h1v1h-1zM14 4h1v1h-1zM2 5h1v1h-1zM13 5h1v1h-1zM3 6h1v1h-1zM12 6h1v1h-1zM4 7h1v1h-1zM11 7h1v1h-1zM4 8h1v1h-1zM11 8h1v1h-1zM3 9h1v1h-1zM12 9h1v1h-1zM2 10h1v1h-1zM13 10h1v1h-1zM1 11h1v1h-1zM14 11h1v1h-1zM1 12h1v1h-1zM14 12h1v1h-1zM0 13h16v1h-16zM0 14h1v1h-1zM15 14h1v1h-1zM0 15h16v1h-16z", "a": "M1 1h14v1h-14z", "b": "M1 14h14v1h-14z", "c": "M3 4h10v1h-10zM4 5h8v1h-8zM5 6h6v1h-6zM6 7h4v1h-4zM7 8h2v1h-2zM7 9h2v1h-2zM7 10h2v1h-2zM5 11h6v1h-6zM3 12h10v1h-10z", "w": "M2 3h12v1h-12zM2 4h1v1h-1zM13 4h1v1h-1zM3 5h1v1h-1zM12 5h1v1h-1zM4 6h1v1h-1zM11 6h1v1h-1zM5 7h1v1h-1zM10 7h1v1h-1zM5 8h2v1h-2zM9 8h2v1h-2zM4 9h3v1h-3zM9 9h3v1h-3zM3 10h4v1h-4zM9 10h4v1h-4zM2 11h3v1h-3zM11 11h3v1h-3zM2 12h1v1h-1zM13 12h1v1h-1z"}, "colecionador": {"#": "M7 0h2v1h-2zM6 1h1v1h-1zM9 1h1v1h-1zM6 2h1v1h-1zM9 2h1v1h-1zM5 3h1v1h-1zM10 3h1v1h-1zM0 4h6v1h-6zM10 4h6v1h-6zM0 5h1v1h-1zM15 5h1v1h-1zM1 6h1v1h-1zM14 6h1v1h-1zM2 7h1v1h-1zM13 7h1v1h-1zM2 8h1v1h-1zM13 8h1v1h-1zM2 9h1v1h-1zM13 9h1v1h-1zM1 10h1v1h-1zM6 10h1v1h-1zM9 10h1v1h-1zM14 10h1v1h-1zM1 11h1v1h-1zM4 11h2v1h-2zM7 11h2v1h-2zM10 11h2v1h-2zM14 11h1v1h-1zM1 12h3v1h-3zM7 12h2v1h-2zM12 12h3v1h-3zM1 13h1v1h-1zM14 13h1v1h-1zM1 14h1v1h-1zM14 14h1v1h-1zM1 15h14v1h-14z", "a": "M2 13h12v1h-12z", "b": "M2 14h12v1h-12z", "c": "M7 1h2v1h-2zM7 2h2v1h-2zM6 3h4v1h-4zM6 4h4v1h-4zM1 5h14v1h-14zM2 6h5v1h-5zM9 6h5v1h-5zM3 7h4v1h-4zM9 7h4v1h-4zM3 8h10v1h-10zM3 9h10v1h-10zM2 10h4v1h-4zM7 10h2v1h-2zM10 10h4v1h-4zM2 11h2v1h-2zM12 11h2v1h-2z", "w": "M7 6h2v1h-2zM7 7h2v1h-2z"}, "maratona": {"#": "M6 0h4v1h-4zM5 1h1v1h-1zM10 1h1v1h-1zM6 2h4v1h-4zM4 3h8v1h-8zM2 4h2v1h-2zM12 4h2v1h-2zM1 5h1v1h-1zM14 5h1v1h-1zM1 6h1v1h-1zM14 6h1v1h-1zM0 7h1v1h-1zM7 7h2v1h-2zM15 7h1v1h-1zM0 8h1v1h-1zM7 8h2v1h-2zM15 8h1v1h-1zM0 9h1v1h-1zM7 9h2v1h-2zM15 9h1v1h-1zM0 10h1v1h-1zM15 10h1v1h-1zM0 11h1v1h-1zM15 11h1v1h-1zM1 12h1v1h-1zM14 12h1v1h-1zM1 13h1v1h-1zM14 13h1v1h-1zM2 14h2v1h-2zM12 14h2v1h-2zM4 15h8v1h-8z", "a": "M6 1h4v1h-4z", "b": "", "c": "M4 4h8v1h-8zM2 5h2v1h-2zM12 5h2v1h-2zM2 6h1v1h-1zM13 6h1v1h-1zM1 7h1v1h-1zM14 7h1v1h-1zM1 8h1v1h-1zM14 8h1v1h-1zM1 9h1v1h-1zM14 9h1v1h-1zM1 10h1v1h-1zM14 10h1v1h-1zM1 11h1v1h-1zM14 11h1v1h-1zM2 12h1v1h-1zM13 12h1v1h-1zM2 13h2v1h-2zM12 13h2v1h-2zM4 14h8v1h-8z", "w": "M4 5h8v1h-8zM3 6h10v1h-10zM2 7h5v1h-5zM9 7h5v1h-5zM2 8h5v1h-5zM9 8h5v1h-5zM2 9h5v1h-5zM9 9h5v1h-5zM2 10h12v1h-12zM2 11h12v1h-12zM3 12h10v1h-10zM4 13h8v1h-8z"}, "est-garfo": {"#": "M0 0h16v1h-16zM0 1h1v1h-1zM15 1h1v1h-1zM0 2h1v1h-1zM15 2h1v1h-1zM0 3h1v1h-1zM4 3h1v1h-1zM7 3h2v1h-2zM11 3h1v1h-1zM15 3h1v1h-1zM0 4h1v1h-1zM4 4h1v1h-1zM7 4h2v1h-2zM11 4h1v1h-1zM15 4h1v1h-1zM0 5h1v1h-1zM4 5h1v1h-1zM7 5h2v1h-2zM11 5h1v1h-1zM15 5h1v1h-1zM0 6h1v1h-1zM4 6h8v1h-8zM15 6h1v1h-1zM0 7h1v1h-1zM6 7h4v1h-4zM15 7h1v1h-1zM0 8h1v1h-1zM7 8h2v1h-2zM15 8h1v1h-1zM0 9h1v1h-1zM7 9h2v1h-2zM15 9h1v1h-1zM0 10h1v1h-1zM7 10h2v1h-2zM15 10h1v1h-1zM0 11h1v1h-1zM15 11h1v1h-1zM0 12h1v1h-1zM15 12h1v1h-1zM0 13h1v1h-1zM15 13h1v1h-1zM0 14h1v1h-1zM15 14h1v1h-1zM0 15h16v1h-16z", "a": "M1 1h14v1h-14zM1 2h1v1h-1zM14 2h1v1h-1zM1 3h1v1h-1zM14 3h1v1h-1zM1 4h1v1h-1zM14 4h1v1h-1zM1 5h1v1h-1zM14 5h1v1h-1zM1 6h1v1h-1zM14 6h1v1h-1zM1 7h1v1h-1zM14 7h1v1h-1zM1 8h1v1h-1zM14 8h1v1h-1zM1 9h1v1h-1zM14 9h1v1h-1zM1 10h1v1h-1zM14 10h1v1h-1zM1 11h1v1h-1zM14 11h1v1h-1zM1 12h14v1h-14z", "b": "M1 13h14v1h-14z", "c": "M1 14h14v1h-14z", "w": "M2 2h12v1h-12zM2 3h2v1h-2zM5 3h2v1h-2zM9 3h2v1h-2zM12 3h2v1h-2zM2 4h2v1h-2zM5 4h2v1h-2zM9 4h2v1h-2zM12 4h2v1h-2zM2 5h2v1h-2zM5 5h2v1h-2zM9 5h2v1h-2zM12 5h2v1h-2zM2 6h2v1h-2zM12 6h2v1h-2zM2 7h4v1h-4zM10 7h4v1h-4zM2 8h5v1h-5zM9 8h5v1h-5zM2 9h5v1h-5zM9 9h5v1h-5zM2 10h5v1h-5zM9 10h5v1h-5zM2 11h12v1h-12z"}, "est-cravada": {"#": "M0 0h16v1h-16zM0 1h1v1h-1zM15 1h1v1h-1zM0 2h1v1h-1zM15 2h1v1h-1zM0 3h1v1h-1zM4 3h8v1h-8zM15 3h1v1h-1zM0 4h1v1h-1zM5 4h1v1h-1zM10 4h1v1h-1zM15 4h1v1h-1zM0 5h1v1h-1zM5 5h1v1h-1zM10 5h1v1h-1zM15 5h1v1h-1zM0 6h1v1h-1zM4 6h1v1h-1zM11 6h1v1h-1zM15 6h1v1h-1zM0 7h1v1h-1zM4 7h8v1h-8zM15 7h1v1h-1zM0 8h1v1h-1zM7 8h2v1h-2zM15 8h1v1h-1zM0 9h1v1h-1zM7 9h2v1h-2zM15 9h1v1h-1zM0 10h1v1h-1zM7 10h2v1h-2zM15 10h1v1h-1zM0 11h1v1h-1zM15 11h1v1h-1zM0 12h1v1h-1zM15 12h1v1h-1zM0 13h1v1h-1zM15 13h1v1h-1zM0 14h1v1h-1zM15 14h1v1h-1zM0 15h16v1h-16z", "a": "M1 1h14v1h-14zM1 2h1v1h-1zM14 2h1v1h-1zM1 3h1v1h-1zM14 3h1v1h-1zM1 4h1v1h-1zM14 4h1v1h-1zM1 5h1v1h-1zM14 5h1v1h-1zM1 6h1v1h-1zM14 6h1v1h-1zM1 7h1v1h-1zM14 7h1v1h-1zM1 8h1v1h-1zM14 8h1v1h-1zM1 9h1v1h-1zM14 9h1v1h-1zM1 10h1v1h-1zM14 10h1v1h-1zM1 11h1v1h-1zM14 11h1v1h-1zM1 12h14v1h-14z", "b": "M1 13h14v1h-14z", "c": "M6 4h4v1h-4zM6 5h4v1h-4zM5 6h6v1h-6zM1 14h14v1h-14z", "w": "M2 2h12v1h-12zM2 3h2v1h-2zM12 3h2v1h-2zM2 4h3v1h-3zM11 4h3v1h-3zM2 5h3v1h-3zM11 5h3v1h-3zM2 6h2v1h-2zM12 6h2v1h-2zM2 7h2v1h-2zM12 7h2v1h-2zM2 8h5v1h-5zM9 8h5v1h-5zM2 9h5v1h-5zM9 9h5v1h-5zM2 10h5v1h-5zM9 10h5v1h-5zM2 11h12v1h-12z"}, "est-espeto": {"#": "M0 0h16v1h-16zM0 1h1v1h-1zM15 1h1v1h-1zM0 2h1v1h-1zM7 2h2v1h-2zM15 2h1v1h-1zM0 3h1v1h-1zM5 3h6v1h-6zM15 3h1v1h-1zM0 4h1v1h-1zM4 4h1v1h-1zM11 4h1v1h-1zM15 4h1v1h-1zM0 5h1v1h-1zM5 5h6v1h-6zM15 5h1v1h-1zM0 6h1v1h-1zM7 6h2v1h-2zM15 6h1v1h-1zM0 7h1v1h-1zM5 7h6v1h-6zM15 7h1v1h-1zM0 8h1v1h-1zM4 8h1v1h-1zM11 8h1v1h-1zM15 8h1v1h-1zM0 9h1v1h-1zM5 9h6v1h-6zM15 9h1v1h-1zM0 10h1v1h-1zM7 10h2v1h-2zM15 10h1v1h-1zM0 11h1v1h-1zM7 11h2v1h-2zM15 11h1v1h-1zM0 12h1v1h-1zM15 12h1v1h-1zM0 13h1v1h-1zM15 13h1v1h-1zM0 14h1v1h-1zM15 14h1v1h-1zM0 15h16v1h-16z", "a": "M1 1h14v1h-14zM1 2h1v1h-1zM14 2h1v1h-1zM1 3h1v1h-1zM14 3h1v1h-1zM1 4h1v1h-1zM14 4h1v1h-1zM1 5h1v1h-1zM14 5h1v1h-1zM1 6h1v1h-1zM14 6h1v1h-1zM1 7h1v1h-1zM14 7h1v1h-1zM1 8h1v1h-1zM14 8h1v1h-1zM1 9h1v1h-1zM14 9h1v1h-1zM1 10h1v1h-1zM14 10h1v1h-1zM1 11h1v1h-1zM14 11h1v1h-1zM1 12h14v1h-14z", "b": "M5 4h6v1h-6zM1 13h14v1h-14z", "c": "M5 8h6v1h-6zM1 14h14v1h-14z", "w": "M2 2h5v1h-5zM9 2h5v1h-5zM2 3h3v1h-3zM11 3h3v1h-3zM2 4h2v1h-2zM12 4h2v1h-2zM2 5h3v1h-3zM11 5h3v1h-3zM2 6h5v1h-5zM9 6h5v1h-5zM2 7h3v1h-3zM11 7h3v1h-3zM2 8h2v1h-2zM12 8h2v1h-2zM2 9h3v1h-3zM11 9h3v1h-3zM2 10h5v1h-5zM9 10h5v1h-5zM2 11h5v1h-5zM9 11h5v1h-5z"}, "est-xeque": {"#": "M0 0h16v1h-16zM0 1h1v1h-1zM15 1h1v1h-1zM0 2h1v1h-1zM15 2h1v1h-1zM0 3h1v1h-1zM7 3h2v1h-2zM15 3h1v1h-1zM0 4h1v1h-1zM4 4h1v1h-1zM6 4h1v1h-1zM9 4h1v1h-1zM11 4h1v1h-1zM15 4h1v1h-1zM0 5h1v1h-1zM4 5h1v1h-1zM6 5h1v1h-1zM9 5h1v1h-1zM11 5h1v1h-1zM15 5h1v1h-1zM0 6h1v1h-1zM4 6h1v1h-1zM6 6h1v1h-1zM9 6h1v1h-1zM11 6h1v1h-1zM15 6h1v1h-1zM0 7h1v1h-1zM4 7h1v1h-1zM11 7h1v1h-1zM15 7h1v1h-1zM0 8h1v1h-1zM4 8h1v1h-1zM11 8h1v1h-1zM15 8h1v1h-1zM0 9h1v1h-1zM4 9h8v1h-8zM15 9h1v1h-1zM0 10h1v1h-1zM4 10h1v1h-1zM11 10h1v1h-1zM15 10h1v1h-1zM0 11h1v1h-1zM4 11h8v1h-8zM15 11h1v1h-1zM0 12h1v1h-1zM15 12h1v1h-1zM0 13h1v1h-1zM15 13h1v1h-1zM0 14h1v1h-1zM15 14h1v1h-1zM0 15h16v1h-16z", "a": "M1 1h14v1h-14zM1 2h1v1h-1zM14 2h1v1h-1zM1 3h1v1h-1zM14 3h1v1h-1zM1 4h1v1h-1zM14 4h1v1h-1zM1 5h1v1h-1zM14 5h1v1h-1zM1 6h1v1h-1zM14 6h1v1h-1zM1 7h1v1h-1zM14 7h1v1h-1zM1 8h1v1h-1zM14 8h1v1h-1zM1 9h1v1h-1zM14 9h1v1h-1zM1 10h1v1h-1zM14 10h1v1h-1zM1 11h1v1h-1zM14 11h1v1h-1zM1 12h14v1h-14z", "b": "M1 13h14v1h-14z", "c": "M7 4h2v1h-2zM7 5h2v1h-2zM5 6h1v1h-1zM7 6h2v1h-2zM10 6h1v1h-1zM5 7h6v1h-6zM5 8h6v1h-6zM5 10h6v1h-6zM1 14h14v1h-14z", "w": "M2 2h12v1h-12zM2 3h5v1h-5zM9 3h5v1h-5zM2 4h2v1h-2zM5 4h1v1h-1zM10 4h1v1h-1zM12 4h2v1h-2zM2 5h2v1h-2zM5 5h1v1h-1zM10 5h1v1h-1zM12 5h2v1h-2zM2 6h2v1h-2zM12 6h2v1h-2zM2 7h2v1h-2zM12 7h2v1h-2zM2 8h2v1h-2zM12 8h2v1h-2zM2 9h2v1h-2zM12 9h2v1h-2zM2 10h2v1h-2zM12 10h2v1h-2zM2 11h2v1h-2zM12 11h2v1h-2z"}, "est-roque": {"#": "M0 0h16v1h-16zM0 1h1v1h-1zM15 1h1v1h-1zM0 2h1v1h-1zM15 2h1v1h-1zM0 3h1v1h-1zM4 3h2v1h-2zM7 3h2v1h-2zM10 3h2v1h-2zM15 3h1v1h-1zM0 4h1v1h-1zM4 4h1v1h-1zM6 4h1v1h-1zM9 4h1v1h-1zM11 4h1v1h-1zM15 4h1v1h-1zM0 5h1v1h-1zM4 5h1v1h-1zM11 5h1v1h-1zM15 5h1v1h-1zM0 6h1v1h-1zM5 6h1v1h-1zM10 6h1v1h-1zM15 6h1v1h-1zM0 7h1v1h-1zM5 7h1v1h-1zM10 7h1v1h-1zM15 7h1v1h-1zM0 8h1v1h-1zM5 8h1v1h-1zM10 8h1v1h-1zM15 8h1v1h-1zM0 9h1v1h-1zM4 9h1v1h-1zM11 9h1v1h-1zM15 9h1v1h-1zM0 10h1v1h-1zM4 10h8v1h-8zM15 10h1v1h-1zM0 11h1v1h-1zM15 11h1v1h-1zM0 12h1v1h-1zM15 12h1v1h-1zM0 13h1v1h-1zM15 13h1v1h-1zM0 14h1v1h-1zM15 14h1v1h-1zM0 15h16v1h-16z", "a": "M1 1h14v1h-14zM1 2h1v1h-1zM14 2h1v1h-1zM1 3h1v1h-1zM14 3h1v1h-1zM1 4h1v1h-1zM14 4h1v1h-1zM1 5h1v1h-1zM14 5h1v1h-1zM1 6h1v1h-1zM14 6h1v1h-1zM1 7h1v1h-1zM14 7h1v1h-1zM1 8h1v1h-1zM14 8h1v1h-1zM1 9h1v1h-1zM14 9h1v1h-1zM1 10h1v1h-1zM14 10h1v1h-1zM1 11h1v1h-1zM14 11h1v1h-1zM1 12h14v1h-14z", "b": "M1 13h14v1h-14z", "c": "M5 4h1v1h-1zM7 4h2v1h-2zM10 4h1v1h-1zM5 5h6v1h-6zM6 6h4v1h-4zM6 7h4v1h-4zM6 8h4v1h-4zM5 9h6v1h-6zM1 14h14v1h-14z", "w": "M2 2h12v1h-12zM2 3h2v1h-2zM6 3h1v1h-1zM9 3h1v1h-1zM12 3h2v1h-2zM2 4h2v1h-2zM12 4h2v1h-2zM2 5h2v1h-2zM12 5h2v1h-2zM2 6h3v1h-3zM11 6h3v1h-3zM2 7h3v1h-3zM11 7h3v1h-3zM2 8h3v1h-3zM11 8h3v1h-3zM2 9h2v1h-2zM12 9h2v1h-2zM2 10h2v1h-2zM12 10h2v1h-2zM2 11h12v1h-12z"}, "est-promocao": {"#": "M0 0h16v1h-16zM0 1h1v1h-1zM15 1h1v1h-1zM0 2h1v1h-1zM7 2h2v1h-2zM15 2h1v1h-1zM0 3h1v1h-1zM6 3h1v1h-1zM9 3h1v1h-1zM15 3h1v1h-1zM0 4h1v1h-1zM5 4h1v1h-1zM10 4h1v1h-1zM15 4h1v1h-1zM0 5h1v1h-1zM4 5h1v1h-1zM11 5h1v1h-1zM15 5h1v1h-1zM0 6h1v1h-1zM4 6h3v1h-3zM9 6h3v1h-3zM15 6h1v1h-1zM0 7h1v1h-1zM6 7h1v1h-1zM9 7h1v1h-1zM15 7h1v1h-1zM0 8h1v1h-1zM6 8h1v1h-1zM9 8h1v1h-1zM15 8h1v1h-1zM0 9h1v1h-1zM6 9h1v1h-1zM9 9h1v1h-1zM15 9h1v1h-1zM0 10h1v1h-1zM6 10h4v1h-4zM15 10h1v1h-1zM0 11h1v1h-1zM15 11h1v1h-1zM0 12h1v1h-1zM15 12h1v1h-1zM0 13h1v1h-1zM15 13h1v1h-1zM0 14h1v1h-1zM15 14h1v1h-1zM0 15h16v1h-16z", "a": "M1 1h14v1h-14zM1 2h1v1h-1zM14 2h1v1h-1zM1 3h1v1h-1zM14 3h1v1h-1zM1 4h1v1h-1zM14 4h1v1h-1zM1 5h1v1h-1zM14 5h1v1h-1zM1 6h1v1h-1zM14 6h1v1h-1zM1 7h1v1h-1zM14 7h1v1h-1zM1 8h1v1h-1zM14 8h1v1h-1zM1 9h1v1h-1zM14 9h1v1h-1zM1 10h1v1h-1zM14 10h1v1h-1zM1 11h1v1h-1zM14 11h1v1h-1zM1 12h14v1h-14z", "b": "M1 13h14v1h-14z", "c": "M7 3h2v1h-2zM6 4h4v1h-4zM5 5h6v1h-6zM7 6h2v1h-2zM7 7h2v1h-2zM7 8h2v1h-2zM7 9h2v1h-2zM1 14h14v1h-14z", "w": "M2 2h5v1h-5zM9 2h5v1h-5zM2 3h4v1h-4zM10 3h4v1h-4zM2 4h3v1h-3zM11 4h3v1h-3zM2 5h2v1h-2zM12 5h2v1h-2zM2 6h2v1h-2zM12 6h2v1h-2zM2 7h4v1h-4zM10 7h4v1h-4zM2 8h4v1h-4zM10 8h4v1h-4zM2 9h4v1h-4zM10 9h4v1h-4zM2 10h4v1h-4zM10 10h4v1h-4zM2 11h12v1h-12z"}, "dourado": {"#": "M4 0h8v1h-8zM2 1h2v1h-2zM12 1h2v1h-2zM1 2h1v1h-1zM14 2h1v1h-1zM1 3h1v1h-1zM14 3h1v1h-1zM0 4h1v1h-1zM15 4h1v1h-1zM0 5h1v1h-1zM15 5h1v1h-1zM0 6h1v1h-1zM6 6h4v1h-4zM15 6h1v1h-1zM0 7h1v1h-1zM6 7h1v1h-1zM9 7h1v1h-1zM15 7h1v1h-1zM0 8h1v1h-1zM6 8h1v1h-1zM9 8h1v1h-1zM15 8h1v1h-1zM0 9h1v1h-1zM6 9h4v1h-4zM15 9h1v1h-1zM0 10h1v1h-1zM15 10h1v1h-1zM0 11h1v1h-1zM15 11h1v1h-1zM1 12h1v1h-1zM14 12h1v1h-1zM1 13h1v1h-1zM14 13h1v1h-1zM2 14h2v1h-2zM12 14h2v1h-2zM4 15h8v1h-8z", "a": "M7 7h2v1h-2zM7 8h2v1h-2z", "b": "M2 13h12v1h-12zM4 14h8v1h-8z", "c": "M4 1h8v1h-8zM2 2h12v1h-12zM2 3h2v1h-2zM12 3h2v1h-2zM1 4h2v1h-2zM4 4h8v1h-8zM13 4h2v1h-2zM1 5h2v1h-2zM4 5h8v1h-8zM13 5h2v1h-2zM1 6h2v1h-2zM4 6h2v1h-2zM10 6h2v1h-2zM13 6h2v1h-2zM1 7h2v1h-2zM4 7h2v1h-2zM10 7h2v1h-2zM13 7h2v1h-2zM1 8h2v1h-2zM4 8h2v1h-2zM10 8h2v1h-2zM13 8h2v1h-2zM1 9h2v1h-2zM4 9h2v1h-2zM10 9h2v1h-2zM13 9h2v1h-2zM1 10h3v1h-3zM5 10h6v1h-6zM12 10h3v1h-3zM1 11h4v1h-4zM11 11h4v1h-4zM2 12h12v1h-12z", "w": "M4 3h8v1h-8zM3 4h1v1h-1zM12 4h1v1h-1zM3 5h1v1h-1zM12 5h1v1h-1zM3 6h1v1h-1zM12 6h1v1h-1zM3 7h1v1h-1zM12 7h1v1h-1zM3 8h1v1h-1zM12 8h1v1h-1zM3 9h1v1h-1zM12 9h1v1h-1zM4 10h1v1h-1zM11 10h1v1h-1zM5 11h6v1h-6z"}, "escolta": {"#": "M0 0h16v1h-16zM0 1h1v1h-1zM15 1h1v1h-1zM0 2h1v1h-1zM15 2h1v1h-1zM0 3h1v1h-1zM15 3h1v1h-1zM0 4h1v1h-1zM15 4h1v1h-1zM0 5h1v1h-1zM15 5h1v1h-1zM0 6h1v1h-1zM15 6h1v1h-1zM0 7h1v1h-1zM15 7h1v1h-1zM1 8h1v1h-1zM14 8h1v1h-1zM1 9h1v1h-1zM14 9h1v1h-1zM2 10h1v1h-1zM13 10h1v1h-1zM2 11h1v1h-1zM13 11h1v1h-1zM3 12h1v1h-1zM12 12h1v1h-1zM4 13h1v1h-1zM11 13h1v1h-1zM5 14h1v1h-1zM10 14h1v1h-1zM6 15h4v1h-4z", "a": "M1 1h14v1h-14zM1 2h1v1h-1zM14 2h1v1h-1zM1 3h1v1h-1zM14 3h1v1h-1zM1 4h1v1h-1zM14 4h1v1h-1zM1 5h1v1h-1zM14 5h1v1h-1zM1 6h1v1h-1zM14 6h1v1h-1zM1 7h1v1h-1zM14 7h1v1h-1zM2 8h1v1h-1zM13 8h1v1h-1zM2 9h1v1h-1zM13 9h1v1h-1zM3 10h1v1h-1zM12 10h1v1h-1zM3 11h2v1h-2zM11 11h2v1h-2zM4 12h2v1h-2zM10 12h2v1h-2zM5 13h2v1h-2zM9 13h2v1h-2zM6 14h4v1h-4z", "b": "", "c": "M2 2h12v1h-12zM2 3h4v1h-4zM10 3h4v1h-4zM2 4h4v1h-4zM10 4h4v1h-4zM2 5h2v1h-2zM12 5h2v1h-2zM2 6h2v1h-2zM12 6h2v1h-2zM2 7h4v1h-4zM10 7h4v1h-4zM3 8h3v1h-3zM10 8h3v1h-3zM3 9h3v1h-3zM10 9h3v1h-3zM4 10h8v1h-8zM5 11h6v1h-6zM6 12h4v1h-4zM7 13h2v1h-2z", "w": "M6 3h4v1h-4zM6 4h4v1h-4zM4 5h8v1h-8zM4 6h8v1h-8zM6 7h4v1h-4zM6 8h4v1h-4zM6 9h4v1h-4z"}, "veterano": {"#": "M1 0h5v1h-5zM10 0h5v1h-5zM1 1h1v1h-1zM5 1h1v1h-1zM10 1h1v1h-1zM14 1h1v1h-1zM2 2h1v1h-1zM6 2h1v1h-1zM9 2h1v1h-1zM13 2h1v1h-1zM3 3h1v1h-1zM7 3h2v1h-2zM12 3h1v1h-1zM4 4h1v1h-1zM11 4h1v1h-1zM5 5h6v1h-6zM4 6h1v1h-1zM11 6h1v1h-1zM3 7h1v1h-1zM12 7h1v1h-1zM2 8h1v1h-1zM13 8h1v1h-1zM2 9h1v1h-1zM13 9h1v1h-1zM2 10h1v1h-1zM13 10h1v1h-1zM2 11h1v1h-1zM13 11h1v1h-1zM3 12h1v1h-1zM12 12h1v1h-1zM4 13h1v1h-1zM11 13h1v1h-1zM5 14h6v1h-6z", "a": "M2 1h2v1h-2zM12 1h2v1h-2zM3 2h2v1h-2zM11 2h2v1h-2zM4 3h2v1h-2zM10 3h2v1h-2zM5 4h2v1h-2zM9 4h2v1h-2z", "b": "M4 1h1v1h-1zM11 1h1v1h-1zM5 2h1v1h-1zM10 2h1v1h-1zM6 3h1v1h-1zM9 3h1v1h-1zM7 4h2v1h-2z", "c": "M5 6h6v1h-6zM4 7h8v1h-8zM3 8h2v1h-2zM6 8h4v1h-4zM11 8h2v1h-2zM3 9h1v1h-1zM6 9h4v1h-4zM12 9h1v1h-1zM3 10h10v1h-10zM3 11h10v1h-10zM4 12h8v1h-8zM5 13h6v1h-6z", "w": "M5 8h1v1h-1zM10 8h1v1h-1zM4 9h2v1h-2zM10 9h2v1h-2z"}, "promessa": {"#": "M1 0h14v1h-14zM0 1h1v1h-1zM15 1h1v1h-1zM0 2h1v1h-1zM15 2h1v1h-1zM0 3h2v1h-2zM14 3h2v1h-2zM1 4h1v1h-1zM3 4h10v1h-10zM14 4h1v1h-1zM1 5h1v1h-1zM14 5h1v1h-1zM1 6h1v1h-1zM3 6h10v1h-10zM14 6h1v1h-1zM1 7h1v1h-1zM14 7h1v1h-1zM1 8h1v1h-1zM3 8h10v1h-10zM14 8h1v1h-1zM1 9h1v1h-1zM14 9h1v1h-1zM1 10h1v1h-1zM14 10h1v1h-1zM1 11h1v1h-1zM14 11h1v1h-1zM1 12h1v1h-1zM14 12h1v1h-1zM0 13h2v1h-2zM14 13h2v1h-2zM0 14h1v1h-1zM15 14h1v1h-1zM0 15h16v1h-16z", "a": "M6 10h4v1h-4zM5 11h6v1h-6zM5 12h1v1h-1zM10 12h1v1h-1zM6 13h4v1h-4z", "b": "M6 12h4v1h-4zM1 14h14v1h-14z", "c": "", "w": "M1 1h14v1h-14zM1 2h14v1h-14zM2 3h12v1h-12zM2 4h1v1h-1zM13 4h1v1h-1zM2 5h12v1h-12zM2 6h1v1h-1zM13 6h1v1h-1zM2 7h12v1h-12zM2 8h1v1h-1zM13 8h1v1h-1zM2 9h12v1h-12zM2 10h4v1h-4zM10 10h4v1h-4zM2 11h3v1h-3zM11 11h3v1h-3zM2 12h3v1h-3zM11 12h3v1h-3zM2 13h4v1h-4zM10 13h4v1h-4z"}, "exposto": {"#": "M5 0h6v1h-6zM5 1h2v1h-2zM9 1h2v1h-2zM3 2h4v1h-4zM9 2h4v1h-4zM3 3h2v1h-2zM11 3h2v1h-2zM3 4h4v1h-4zM9 4h4v1h-4zM1 5h5v1h-5zM10 5h5v1h-5zM0 6h2v1h-2zM5 6h2v1h-2zM9 6h2v1h-2zM14 6h2v1h-2zM0 7h2v1h-2zM5 7h2v1h-2zM9 7h2v1h-2zM14 7h2v1h-2zM0 8h2v1h-2zM14 8h2v1h-2zM0 9h2v1h-2zM14 9h2v1h-2zM1 10h2v1h-2zM13 10h2v1h-2zM1 11h2v1h-2zM13 11h2v1h-2zM2 12h2v1h-2zM12 12h2v1h-2zM1 13h2v1h-2zM13 13h2v1h-2zM0 14h2v1h-2zM14 14h2v1h-2zM0 15h16v1h-16z", "a": "M7 1h2v1h-2zM7 2h2v1h-2zM5 3h6v1h-6zM7 4h2v1h-2zM6 5h4v1h-4zM2 6h3v1h-3zM7 6h2v1h-2zM11 6h3v1h-3zM2 7h3v1h-3zM7 7h2v1h-2zM11 7h3v1h-3zM2 8h4v1h-4zM7 8h2v1h-2zM10 8h4v1h-4zM2 9h4v1h-4zM7 9h2v1h-2zM10 9h4v1h-4zM3 10h4v1h-4zM9 10h4v1h-4zM3 11h10v1h-10zM3 13h10v1h-10zM2 14h12v1h-12z", "b": "", "c": "", "w": "M6 8h1v1h-1zM9 8h1v1h-1zM6 9h1v1h-1zM9 9h1v1h-1zM7 10h2v1h-2zM4 12h8v1h-8z"}, "penhor": {"#": "M1 3h4v1h-4zM6 3h4v1h-4zM11 3h4v1h-4zM1 4h1v1h-1zM4 4h1v1h-1zM6 4h1v1h-1zM9 4h1v1h-1zM11 4h1v1h-1zM14 4h1v1h-1zM1 5h1v1h-1zM4 5h3v1h-3zM9 5h3v1h-3zM14 5h1v1h-1zM1 6h1v1h-1zM14 6h1v1h-1zM1 7h6v1h-6zM9 7h6v1h-6zM2 8h1v1h-1zM13 8h1v1h-1zM2 9h1v1h-1zM13 9h1v1h-1zM2 10h1v1h-1zM13 10h1v1h-1zM2 11h1v1h-1zM13 11h1v1h-1zM2 12h1v1h-1zM13 12h1v1h-1zM1 13h1v1h-1zM14 13h1v1h-1zM1 14h1v1h-1zM14 14h1v1h-1zM1 15h14v1h-14z", "a": "M2 4h2v1h-2zM7 4h2v1h-2zM12 4h2v1h-2zM2 5h2v1h-2zM7 5h2v1h-2zM12 5h2v1h-2zM2 6h12v1h-12zM3 8h10v1h-10zM3 9h10v1h-10zM3 10h10v1h-10zM3 11h10v1h-10zM2 13h12v1h-12zM2 14h12v1h-12z", "b": "", "c": "", "w": "M7 7h2v1h-2zM3 12h10v1h-10z"}, "tal": {"#": "M7 0h2v1h-2zM6 1h1v1h-1zM9 1h1v1h-1zM5 2h1v1h-1zM10 2h1v1h-1zM1 3h1v1h-1zM5 3h1v1h-1zM10 3h1v1h-1zM14 3h1v1h-1zM0 4h1v1h-1zM2 4h1v1h-1zM4 4h1v1h-1zM11 4h1v1h-1zM13 4h1v1h-1zM15 4h1v1h-1zM0 5h1v1h-1zM3 5h1v1h-1zM12 5h1v1h-1zM15 5h1v1h-1zM1 6h1v1h-1zM14 6h1v1h-1zM1 7h1v1h-1zM14 7h1v1h-1zM0 8h1v1h-1zM15 8h1v1h-1zM0 9h1v1h-1zM15 9h1v1h-1zM0 10h1v1h-1zM15 10h1v1h-1zM0 11h1v1h-1zM15 11h1v1h-1zM1 12h1v1h-1zM14 12h1v1h-1zM2 13h1v1h-1zM13 13h1v1h-1zM3 14h2v1h-2zM11 14h2v1h-2zM5 15h6v1h-6z", "a": "M6 10h4v1h-4zM5 11h6v1h-6zM5 12h6v1h-6zM5 13h6v1h-6zM5 14h6v1h-6z", "b": "", "c": "M7 1h2v1h-2zM6 2h4v1h-4zM6 3h4v1h-4zM1 4h1v1h-1zM5 4h6v1h-6zM14 4h1v1h-1zM1 5h2v1h-2zM4 5h3v1h-3zM9 5h3v1h-3zM13 5h2v1h-2zM2 6h4v1h-4zM10 6h4v1h-4zM2 7h3v1h-3zM11 7h3v1h-3zM1 8h4v1h-4zM11 8h4v1h-4zM1 9h3v1h-3zM12 9h3v1h-3zM1 10h3v1h-3zM12 10h3v1h-3zM1 11h3v1h-3zM12 11h3v1h-3zM2 12h2v1h-2zM12 12h2v1h-2zM3 13h2v1h-2zM11 13h2v1h-2z", "w": "M7 5h2v1h-2zM6 6h4v1h-4zM5 7h6v1h-6zM5 8h6v1h-6zM4 9h8v1h-8zM4 10h2v1h-2zM10 10h2v1h-2zM4 11h1v1h-1zM11 11h1v1h-1zM4 12h1v1h-1zM11 12h1v1h-1z"}, "petrosian": {"#": "M0 0h16v1h-16zM0 1h1v1h-1zM15 1h1v1h-1zM0 2h1v1h-1zM15 2h1v1h-1zM0 3h1v1h-1zM15 3h1v1h-1zM0 4h1v1h-1zM4 4h1v1h-1zM6 4h1v1h-1zM9 4h1v1h-1zM11 4h1v1h-1zM15 4h1v1h-1zM0 5h1v1h-1zM4 5h3v1h-3zM9 5h3v1h-3zM15 5h1v1h-1zM0 6h1v1h-1zM6 6h1v1h-1zM9 6h1v1h-1zM15 6h1v1h-1zM0 7h1v1h-1zM5 7h2v1h-2zM9 7h2v1h-2zM15 7h1v1h-1zM1 8h1v1h-1zM5 8h2v1h-2zM9 8h2v1h-2zM14 8h1v1h-1zM1 9h1v1h-1zM4 9h3v1h-3zM9 9h3v1h-3zM14 9h1v1h-1zM1 10h1v1h-1zM4 10h3v1h-3zM9 10h3v1h-3zM14 10h1v1h-1zM2 11h1v1h-1zM13 11h1v1h-1zM2 12h1v1h-1zM13 12h1v1h-1zM3 13h1v1h-1zM12 13h1v1h-1zM4 14h2v1h-2zM10 14h2v1h-2zM6 15h4v1h-4z", "a": "M1 1h14v1h-14zM1 2h1v1h-1zM7 2h2v1h-2zM14 2h1v1h-1zM1 3h1v1h-1zM14 3h1v1h-1zM1 4h1v1h-1zM14 4h1v1h-1zM1 5h1v1h-1zM14 5h1v1h-1zM1 6h1v1h-1zM14 6h1v1h-1zM1 7h1v1h-1zM14 7h1v1h-1zM2 8h1v1h-1zM13 8h1v1h-1zM2 9h1v1h-1zM13 9h1v1h-1zM2 10h1v1h-1zM13 10h1v1h-1zM3 11h1v1h-1zM12 11h1v1h-1zM3 12h2v1h-2zM11 12h2v1h-2zM4 13h2v1h-2zM10 13h2v1h-2zM6 14h4v1h-4z", "b": "", "c": "M2 2h5v1h-5zM9 2h5v1h-5zM2 3h5v1h-5zM9 3h5v1h-5zM2 4h2v1h-2zM5 4h1v1h-1zM10 4h1v1h-1zM12 4h2v1h-2zM2 5h2v1h-2zM12 5h2v1h-2zM2 6h4v1h-4zM10 6h4v1h-4zM2 7h3v1h-3zM11 7h3v1h-3zM3 8h2v1h-2zM11 8h2v1h-2zM3 9h1v1h-1zM12 9h1v1h-1zM3 10h1v1h-1zM12 10h1v1h-1zM4 11h8v1h-8zM5 12h6v1h-6zM6 13h4v1h-4z", "w": "M7 3h2v1h-2zM7 4h2v1h-2zM7 5h2v1h-2zM7 6h2v1h-2zM7 7h2v1h-2zM7 8h2v1h-2zM7 9h2v1h-2zM7 10h2v1h-2z"}, "capablanca": {"#": "M6 0h4v1h-4zM5 1h6v1h-6zM6 2h4v1h-4zM3 3h2v1h-2zM6 3h4v1h-4zM11 3h2v1h-2zM2 4h1v1h-1zM5 4h1v1h-1zM10 4h1v1h-1zM13 4h1v1h-1zM2 5h1v1h-1zM13 5h1v1h-1zM3 6h1v1h-1zM12 6h1v1h-1zM3 7h1v1h-1zM12 7h1v1h-1zM4 8h1v1h-1zM11 8h1v1h-1zM3 9h1v1h-1zM12 9h1v1h-1zM3 10h10v1h-10zM1 11h1v1h-1zM14 11h1v1h-1zM0 12h1v1h-1zM15 12h1v1h-1zM0 13h1v1h-1zM15 13h1v1h-1zM0 14h16v1h-16z", "a": "M2 11h12v1h-12zM1 12h14v1h-14z", "b": "M1 13h14v1h-14z", "c": "M3 4h2v1h-2zM6 4h4v1h-4zM11 4h2v1h-2zM3 5h10v1h-10zM4 6h8v1h-8zM4 7h8v1h-8zM5 8h6v1h-6zM4 9h8v1h-8z", "w": ""}, "morphy": {"#": "M0 0h16v1h-16zM0 1h1v1h-1zM15 1h1v1h-1zM0 2h16v1h-16zM1 3h1v1h-1zM14 3h1v1h-1zM1 4h1v1h-1zM14 4h1v1h-1zM2 5h1v1h-1zM13 5h1v1h-1zM3 6h1v1h-1zM12 6h1v1h-1zM4 7h1v1h-1zM11 7h1v1h-1zM4 8h1v1h-1zM11 8h1v1h-1zM3 9h1v1h-1zM12 9h1v1h-1zM2 10h1v1h-1zM13 10h1v1h-1zM1 11h1v1h-1zM14 11h1v1h-1zM1 12h1v1h-1zM14 12h1v1h-1zM0 13h16v1h-16zM0 14h1v1h-1zM15 14h1v1h-1zM0 15h16v1h-16z", "a": "M1 1h14v1h-14zM7 4h2v1h-2zM7 5h2v1h-2zM7 6h2v1h-2zM7 7h2v1h-2z", "b": "M1 14h14v1h-14z", "c": "M3 4h4v1h-4zM9 4h4v1h-4zM4 5h3v1h-3zM9 5h3v1h-3zM5 6h2v1h-2zM9 6h2v1h-2zM6 7h1v1h-1zM9 7h1v1h-1zM7 8h2v1h-2zM7 9h2v1h-2zM6 10h4v1h-4zM4 11h8v1h-8zM3 12h10v1h-10z", "w": "M2 3h12v1h-12zM2 4h1v1h-1zM13 4h1v1h-1zM3 5h1v1h-1zM12 5h1v1h-1zM4 6h1v1h-1zM11 6h1v1h-1zM5 7h1v1h-1zM10 7h1v1h-1zM5 8h2v1h-2zM9 8h2v1h-2zM4 9h3v1h-3zM9 9h3v1h-3zM3 10h3v1h-3zM10 10h3v1h-3zM2 11h2v1h-2zM12 11h2v1h-2zM2 12h1v1h-1zM13 12h1v1h-1z"}, "nimzowitsch": {"#": "M6 0h1v1h-1zM9 0h1v1h-1zM5 1h1v1h-1zM7 1h2v1h-2zM10 1h1v1h-1zM4 2h1v1h-1zM7 2h2v1h-2zM11 2h1v1h-1zM3 3h1v1h-1zM6 3h1v1h-1zM9 3h1v1h-1zM12 3h1v1h-1zM2 4h1v1h-1zM5 4h6v1h-6zM13 4h1v1h-1zM1 5h1v1h-1zM4 5h1v1h-1zM11 5h1v1h-1zM14 5h1v1h-1zM0 6h1v1h-1zM3 6h1v1h-1zM12 6h1v1h-1zM15 6h1v1h-1zM0 7h3v1h-3zM13 7h3v1h-3zM1 8h1v1h-1zM14 8h1v1h-1zM1 9h1v1h-1zM14 9h1v1h-1zM1 10h1v1h-1zM14 10h1v1h-1zM2 11h1v1h-1zM13 11h1v1h-1zM3 12h1v1h-1zM12 12h1v1h-1zM1 13h14v1h-14zM0 14h1v1h-1zM15 14h1v1h-1zM0 15h16v1h-16z", "a": "M5 5h6v1h-6zM4 6h8v1h-8zM3 7h10v1h-10zM2 8h3v1h-3zM6 8h4v1h-4zM11 8h3v1h-3zM2 9h2v1h-2zM6 9h4v1h-4zM12 9h2v1h-2zM2 10h12v1h-12zM3 11h10v1h-10z", "b": "M4 12h8v1h-8zM1 14h14v1h-14z", "c": "M6 1h1v1h-1zM9 1h1v1h-1zM5 2h2v1h-2zM9 2h2v1h-2zM4 3h2v1h-2zM10 3h2v1h-2zM3 4h2v1h-2zM11 4h2v1h-2zM2 5h2v1h-2zM12 5h2v1h-2zM1 6h2v1h-2zM13 6h2v1h-2z", "w": "M5 8h1v1h-1zM10 8h1v1h-1zM4 9h2v1h-2zM10 9h2v1h-2z"}, "infantaria": {"#": "M6 0h4v1h-4zM5 1h1v1h-1zM10 1h1v1h-1zM5 2h1v1h-1zM10 2h1v1h-1zM6 3h1v1h-1zM9 3h1v1h-1zM2 4h2v1h-2zM5 4h6v1h-6zM12 4h2v1h-2zM1 5h1v1h-1zM4 5h1v1h-1zM6 5h1v1h-1zM9 5h1v1h-1zM11 5h1v1h-1zM14 5h1v1h-1zM1 6h1v1h-1zM4 6h1v1h-1zM6 6h1v1h-1zM9 6h1v1h-1zM11 6h1v1h-1zM14 6h1v1h-1zM2 7h2v1h-2zM6 7h1v1h-1zM9 7h1v1h-1zM12 7h2v1h-2zM1 8h4v1h-4zM6 8h1v1h-1zM9 8h1v1h-1zM11 8h4v1h-4zM2 9h1v1h-1zM4 9h2v1h-2zM10 9h2v1h-2zM13 9h1v1h-1zM2 10h1v1h-1zM4 10h1v1h-1zM11 10h1v1h-1zM13 10h1v1h-1zM2 11h1v1h-1zM4 11h8v1h-8zM13 11h1v1h-1zM1 12h1v1h-1zM4 12h1v1h-1zM11 12h1v1h-1zM14 12h1v1h-1zM0 13h1v1h-1zM5 13h1v1h-1zM10 13h1v1h-1zM15 13h1v1h-1zM0 14h6v1h-6zM10 14h6v1h-6z", "a": "M6 1h4v1h-4zM6 2h4v1h-4zM7 3h2v1h-2zM7 5h2v1h-2zM7 6h2v1h-2zM7 7h2v1h-2zM7 8h2v1h-2zM6 9h4v1h-4zM5 10h6v1h-6z", "b": "", "c": "M2 5h2v1h-2zM12 5h2v1h-2zM2 6h2v1h-2zM12 6h2v1h-2zM3 9h1v1h-1zM12 9h1v1h-1zM3 10h1v1h-1zM12 10h1v1h-1zM3 11h1v1h-1zM12 11h1v1h-1zM2 12h2v1h-2zM12 12h2v1h-2zM1 13h4v1h-4zM11 13h4v1h-4z", "w": ""}};
window.MC.BADGE = {"#": "M2 0h12v1h-12zM1 1h1v1h-1zM14 1h1v1h-1zM0 2h1v1h-1zM15 2h1v1h-1zM0 3h1v1h-1zM15 3h1v1h-1zM0 4h1v1h-1zM15 4h1v1h-1zM0 5h1v1h-1zM15 5h1v1h-1zM0 6h1v1h-1zM15 6h1v1h-1zM0 7h1v1h-1zM15 7h1v1h-1zM0 8h1v1h-1zM15 8h1v1h-1zM0 9h1v1h-1zM15 9h1v1h-1zM1 10h1v1h-1zM14 10h1v1h-1zM1 11h1v1h-1zM14 11h1v1h-1zM2 12h1v1h-1zM13 12h1v1h-1zM3 13h2v1h-2zM11 13h2v1h-2zM5 14h1v1h-1zM10 14h1v1h-1zM6 15h4v1h-4z", "a": "M3 2h10v1h-10zM2 3h12v1h-12zM2 4h1v1h-1zM4 4h8v1h-8zM13 4h1v1h-1zM2 5h1v1h-1zM4 5h8v1h-8zM13 5h1v1h-1zM2 6h12v1h-12zM2 7h12v1h-12zM2 8h12v1h-12zM3 9h10v1h-10zM4 10h8v1h-8z", "b": "M2 9h1v1h-1zM13 9h1v1h-1zM3 10h1v1h-1zM12 10h1v1h-1zM4 11h8v1h-8z", "c": "M2 1h12v1h-12zM1 2h2v1h-2zM13 2h2v1h-2zM1 3h1v1h-1zM14 3h1v1h-1zM1 4h1v1h-1zM14 4h1v1h-1zM1 5h1v1h-1zM14 5h1v1h-1zM1 6h1v1h-1zM14 6h1v1h-1zM1 7h1v1h-1zM14 7h1v1h-1zM1 8h1v1h-1zM14 8h1v1h-1zM1 9h1v1h-1zM14 9h1v1h-1zM2 10h1v1h-1zM13 10h1v1h-1zM2 11h2v1h-2zM12 11h2v1h-2zM3 12h10v1h-10zM5 13h6v1h-6zM6 14h4v1h-4z", "w": "M3 4h1v1h-1zM12 4h1v1h-1zM3 5h1v1h-1zM12 5h1v1h-1z"};
window.MC.SCENE = {"arvore": {"size": [16, 13], "#": "M6 0h4v1h-4zM4 1h2v1h-2zM10 1h2v1h-2zM3 2h1v1h-1zM12 2h1v1h-1zM2 3h1v1h-1zM13 3h1v1h-1zM2 4h1v1h-1zM13 4h1v1h-1zM2 5h1v1h-1zM13 5h1v1h-1zM2 6h1v1h-1zM13 6h1v1h-1zM3 7h1v1h-1zM12 7h1v1h-1zM4 8h8v1h-8zM5 9h1v1h-1zM10 9h1v1h-1zM5 10h1v1h-1zM10 10h1v1h-1zM4 11h1v1h-1zM11 11h1v1h-1zM4 12h8v1h-8z", "a": "M6 1h4v1h-4zM4 2h8v1h-8zM3 3h10v1h-10zM3 4h10v1h-10zM3 5h3v1h-3zM10 5h3v1h-3zM3 6h2v1h-2zM11 6h2v1h-2z", "b": "M6 5h4v1h-4zM5 6h6v1h-6zM4 7h8v1h-8z", "c": "M6 9h4v1h-4zM6 10h4v1h-4zM5 11h6v1h-6z", "w": ""}, "pinheiro": {"size": [16, 15], "#": "M7 0h2v1h-2zM6 1h1v1h-1zM9 1h1v1h-1zM5 2h1v1h-1zM10 2h1v1h-1zM5 3h1v1h-1zM7 3h2v1h-2zM10 3h1v1h-1zM4 4h1v1h-1zM11 4h1v1h-1zM3 5h1v1h-1zM12 5h1v1h-1zM2 6h1v1h-1zM13 6h1v1h-1zM3 7h2v1h-2zM11 7h2v1h-2zM3 8h1v1h-1zM12 8h1v1h-1zM2 9h1v1h-1zM13 9h1v1h-1zM1 10h1v1h-1zM14 10h1v1h-1zM2 11h12v1h-12zM6 12h1v1h-1zM9 12h1v1h-1zM6 13h1v1h-1zM9 13h1v1h-1zM6 14h4v1h-4z", "a": "M7 1h2v1h-2zM6 2h4v1h-4zM6 3h1v1h-1zM9 3h1v1h-1zM5 4h2v1h-2zM9 4h2v1h-2zM4 5h2v1h-2zM10 5h2v1h-2zM3 6h2v1h-2zM11 6h2v1h-2zM5 7h2v1h-2zM9 7h2v1h-2zM4 8h3v1h-3zM9 8h3v1h-3zM3 9h3v1h-3zM10 9h3v1h-3zM2 10h3v1h-3zM11 10h3v1h-3z", "b": "M7 4h2v1h-2zM6 5h4v1h-4zM5 6h6v1h-6zM7 7h2v1h-2zM7 8h2v1h-2zM6 9h4v1h-4zM5 10h6v1h-6z", "c": "M7 12h2v1h-2zM7 13h2v1h-2z", "w": ""}, "torre": {"size": [16, 16], "#": "M2 0h2v1h-2zM5 0h2v1h-2zM9 0h2v1h-2zM12 0h2v1h-2zM2 1h1v1h-1zM4 1h2v1h-2zM7 1h2v1h-2zM10 1h2v1h-2zM13 1h1v1h-1zM2 2h1v1h-1zM13 2h1v1h-1zM2 3h2v1h-2zM12 3h2v1h-2zM3 4h1v1h-1zM12 4h1v1h-1zM3 5h1v1h-1zM12 5h1v1h-1zM3 6h1v1h-1zM12 6h1v1h-1zM3 7h1v1h-1zM12 7h1v1h-1zM3 8h1v1h-1zM12 8h1v1h-1zM3 9h1v1h-1zM12 9h1v1h-1zM3 10h1v1h-1zM7 10h2v1h-2zM12 10h1v1h-1zM3 11h1v1h-1zM6 11h1v1h-1zM9 11h1v1h-1zM12 11h1v1h-1zM3 12h1v1h-1zM6 12h1v1h-1zM9 12h1v1h-1zM12 12h1v1h-1zM2 13h2v1h-2zM6 13h1v1h-1zM9 13h1v1h-1zM12 13h2v1h-2zM2 14h1v1h-1zM6 14h1v1h-1zM9 14h1v1h-1zM13 14h1v1h-1zM2 15h12v1h-12z", "a": "M3 1h1v1h-1zM6 1h1v1h-1zM9 1h1v1h-1zM12 1h1v1h-1zM3 2h10v1h-10zM4 3h8v1h-8zM4 4h8v1h-8zM4 5h2v1h-2zM10 5h2v1h-2zM4 6h1v1h-1zM11 6h1v1h-1zM4 7h1v1h-1zM11 7h1v1h-1zM4 8h8v1h-8zM4 9h8v1h-8zM4 10h3v1h-3zM9 10h3v1h-3zM4 11h2v1h-2zM10 11h2v1h-2zM4 12h2v1h-2zM10 12h2v1h-2zM4 13h2v1h-2zM10 13h2v1h-2z", "b": "M6 5h4v1h-4zM5 6h1v1h-1zM10 6h1v1h-1zM5 7h1v1h-1zM10 7h1v1h-1zM3 14h3v1h-3zM10 14h3v1h-3z", "c": "M7 11h2v1h-2zM7 12h2v1h-2zM7 13h2v1h-2zM7 14h2v1h-2z", "w": "M6 6h4v1h-4zM6 7h4v1h-4z"}, "casa": {"size": [16, 13], "#": "M7 0h2v1h-2zM6 1h1v1h-1zM9 1h1v1h-1zM5 2h1v1h-1zM10 2h1v1h-1zM4 3h1v1h-1zM11 3h1v1h-1zM3 4h1v1h-1zM12 4h1v1h-1zM2 5h1v1h-1zM13 5h1v1h-1zM1 6h14v1h-14zM2 7h1v1h-1zM13 7h1v1h-1zM2 8h1v1h-1zM5 8h1v1h-1zM10 8h1v1h-1zM13 8h1v1h-1zM2 9h1v1h-1zM5 9h1v1h-1zM7 9h2v1h-2zM10 9h1v1h-1zM13 9h1v1h-1zM2 10h1v1h-1zM6 10h1v1h-1zM9 10h1v1h-1zM13 10h1v1h-1zM2 11h1v1h-1zM6 11h1v1h-1zM9 11h1v1h-1zM13 11h1v1h-1zM2 12h12v1h-12z", "a": "M3 7h10v1h-10zM3 8h1v1h-1zM6 8h4v1h-4zM12 8h1v1h-1zM3 9h1v1h-1zM6 9h1v1h-1zM9 9h1v1h-1zM12 9h1v1h-1zM3 10h3v1h-3zM10 10h3v1h-3z", "b": "M7 10h2v1h-2zM3 11h3v1h-3zM7 11h2v1h-2zM10 11h3v1h-3z", "c": "M7 1h2v1h-2zM6 2h4v1h-4zM5 3h6v1h-6zM4 4h8v1h-8zM3 5h10v1h-10z", "w": "M4 8h1v1h-1zM11 8h1v1h-1zM4 9h1v1h-1zM11 9h1v1h-1z"}, "arbusto": {"size": [16, 6], "#": "M5 0h6v1h-6zM3 1h2v1h-2zM11 1h2v1h-2zM2 2h1v1h-1zM13 2h1v1h-1zM1 3h1v1h-1zM14 3h1v1h-1zM1 4h1v1h-1zM14 4h1v1h-1zM2 5h12v1h-12z", "a": "M5 1h6v1h-6zM3 2h10v1h-10zM2 3h4v1h-4zM10 3h4v1h-4zM2 4h2v1h-2zM12 4h2v1h-2z", "b": "M6 3h4v1h-4zM4 4h8v1h-8z", "c": "", "w": ""}, "pedra": {"size": [16, 6], "#": "M6 0h4v1h-4zM4 1h2v1h-2zM10 1h2v1h-2zM3 2h1v1h-1zM12 2h1v1h-1zM2 3h1v1h-1zM13 3h1v1h-1zM2 4h1v1h-1zM13 4h1v1h-1zM2 5h12v1h-12z", "a": "M6 1h4v1h-4zM4 2h3v1h-3zM9 2h3v1h-3zM3 3h3v1h-3zM10 3h3v1h-3zM3 4h1v1h-1zM12 4h1v1h-1z", "b": "M7 2h2v1h-2zM6 3h4v1h-4zM4 4h8v1h-8z", "c": "", "w": ""}, "cacto": {"size": [16, 11], "#": "M6 0h4v1h-4zM6 1h1v1h-1zM9 1h1v1h-1zM3 2h1v1h-1zM6 2h1v1h-1zM9 2h1v1h-1zM12 2h1v1h-1zM2 3h1v1h-1zM4 3h1v1h-1zM6 3h1v1h-1zM9 3h1v1h-1zM11 3h1v1h-1zM13 3h1v1h-1zM2 4h1v1h-1zM4 4h1v1h-1zM6 4h1v1h-1zM9 4h1v1h-1zM11 4h1v1h-1zM13 4h1v1h-1zM2 5h1v1h-1zM5 5h2v1h-2zM9 5h2v1h-2zM13 5h1v1h-1zM3 6h1v1h-1zM12 6h1v1h-1zM4 7h3v1h-3zM9 7h3v1h-3zM6 8h1v1h-1zM9 8h1v1h-1zM6 9h1v1h-1zM9 9h1v1h-1zM6 10h4v1h-4z", "a": "M7 1h2v1h-2zM7 2h2v1h-2zM3 3h1v1h-1zM7 3h2v1h-2zM12 3h1v1h-1zM3 4h1v1h-1zM7 4h2v1h-2zM12 4h1v1h-1zM3 5h2v1h-2zM7 5h2v1h-2zM11 5h2v1h-2zM4 6h8v1h-8zM7 7h2v1h-2z", "b": "M7 8h2v1h-2zM7 9h2v1h-2z", "c": "", "w": ""}, "lampiao": {"size": [16, 12], "#": "M6 0h4v1h-4zM5 1h1v1h-1zM10 1h1v1h-1zM5 2h1v1h-1zM10 2h1v1h-1zM5 3h1v1h-1zM10 3h1v1h-1zM6 4h4v1h-4zM7 5h2v1h-2zM7 6h2v1h-2zM7 7h2v1h-2zM7 8h2v1h-2zM7 9h2v1h-2zM6 10h1v1h-1zM9 10h1v1h-1zM5 11h6v1h-6z", "a": "M7 10h2v1h-2z", "b": "", "c": "", "w": "M6 1h4v1h-4zM6 2h4v1h-4zM6 3h4v1h-4z"}, "cogumelo": {"size": [16, 8], "#": "M5 0h6v1h-6zM3 1h2v1h-2zM11 1h2v1h-2zM2 2h1v1h-1zM13 2h1v1h-1zM2 3h1v1h-1zM13 3h1v1h-1zM2 4h12v1h-12zM5 5h1v1h-1zM10 5h1v1h-1zM5 6h1v1h-1zM10 6h1v1h-1zM5 7h6v1h-6z", "a": "M6 5h4v1h-4zM6 6h1v1h-1zM9 6h1v1h-1z", "b": "M7 6h2v1h-2z", "c": "M5 1h1v1h-1zM7 1h2v1h-2zM10 1h1v1h-1zM3 2h10v1h-10zM3 3h1v1h-1zM5 3h6v1h-6zM12 3h1v1h-1z", "w": "M6 1h1v1h-1zM9 1h1v1h-1zM4 3h1v1h-1zM11 3h1v1h-1z"}, "caixa": {"size": [20, 12], "#": "M1 0h18v1h-18zM0 1h1v1h-1zM19 1h1v1h-1zM0 2h1v1h-1zM19 2h1v1h-1zM0 3h1v1h-1zM19 3h1v1h-1zM0 4h1v1h-1zM19 4h1v1h-1zM0 5h20v1h-20zM0 6h1v1h-1zM9 6h2v1h-2zM19 6h1v1h-1zM0 7h1v1h-1zM19 7h1v1h-1zM0 8h1v1h-1zM9 8h2v1h-2zM19 8h1v1h-1zM0 9h1v1h-1zM19 9h1v1h-1zM0 10h1v1h-1zM19 10h1v1h-1zM1 11h18v1h-18z", "a": "M1 6h8v1h-8zM11 6h8v1h-8zM1 7h8v1h-8zM11 7h8v1h-8zM1 8h8v1h-8zM11 8h8v1h-8zM1 9h18v1h-18z", "b": "M1 10h18v1h-18z", "c": "M3 1h2v1h-2zM7 1h2v1h-2zM11 1h2v1h-2zM15 1h2v1h-2zM3 2h2v1h-2zM7 2h2v1h-2zM11 2h2v1h-2zM15 2h2v1h-2zM1 3h2v1h-2zM5 3h2v1h-2zM9 3h2v1h-2zM13 3h2v1h-2zM17 3h2v1h-2zM1 4h2v1h-2zM5 4h2v1h-2zM9 4h2v1h-2zM13 4h2v1h-2zM17 4h2v1h-2z", "w": "M1 1h2v1h-2zM5 1h2v1h-2zM9 1h2v1h-2zM13 1h2v1h-2zM17 1h2v1h-2zM1 2h2v1h-2zM5 2h2v1h-2zM9 2h2v1h-2zM13 2h2v1h-2zM17 2h2v1h-2zM3 3h2v1h-2zM7 3h2v1h-2zM11 3h2v1h-2zM15 3h2v1h-2zM3 4h2v1h-2zM7 4h2v1h-2zM11 4h2v1h-2zM15 4h2v1h-2zM9 7h2v1h-2z"}, "caixa-aberta": {"size": [20, 14], "#": "M1 0h18v1h-18zM0 1h1v1h-1zM19 1h1v1h-1zM0 2h1v1h-1zM19 2h1v1h-1zM0 3h20v1h-20zM1 4h3v1h-3zM5 4h10v1h-10zM16 4h3v1h-3zM1 5h2v1h-2zM6 5h2v1h-2zM12 5h2v1h-2zM17 5h2v1h-2zM2 6h2v1h-2zM5 6h2v1h-2zM13 6h2v1h-2zM16 6h2v1h-2zM1 7h2v1h-2zM6 7h2v1h-2zM12 7h2v1h-2zM17 7h2v1h-2zM0 8h20v1h-20zM0 9h1v1h-1zM19 9h1v1h-1zM0 10h1v1h-1zM19 10h1v1h-1zM0 11h1v1h-1zM19 11h1v1h-1zM0 12h1v1h-1zM19 12h1v1h-1zM1 13h18v1h-18z", "a": "M1 9h18v1h-18zM1 10h18v1h-18zM1 11h18v1h-18z", "b": "M1 12h18v1h-18z", "c": "M3 1h2v1h-2zM7 1h2v1h-2zM11 1h2v1h-2zM15 1h2v1h-2zM1 2h2v1h-2zM5 2h2v1h-2zM9 2h2v1h-2zM13 2h2v1h-2zM17 2h2v1h-2z", "w": "M1 1h2v1h-2zM5 1h2v1h-2zM9 1h2v1h-2zM13 1h2v1h-2zM17 1h2v1h-2zM3 2h2v1h-2zM7 2h2v1h-2zM11 2h2v1h-2zM15 2h2v1h-2zM4 4h1v1h-1zM15 4h1v1h-1zM3 5h3v1h-3zM8 5h4v1h-4zM14 5h3v1h-3zM4 6h1v1h-1zM7 6h6v1h-6zM15 6h1v1h-1zM3 7h3v1h-3zM8 7h4v1h-4zM14 7h3v1h-3z"}, "castelo": {"size": [24, 23], "#": "M11 0h2v1h-2zM10 1h1v1h-1zM13 1h1v1h-1zM9 2h1v1h-1zM14 2h1v1h-1zM8 3h1v1h-1zM15 3h1v1h-1zM7 4h1v1h-1zM16 4h1v1h-1zM1 5h1v1h-1zM3 5h1v1h-1zM5 5h1v1h-1zM8 5h1v1h-1zM15 5h1v1h-1zM18 5h1v1h-1zM20 5h1v1h-1zM22 5h1v1h-1zM1 6h1v1h-1zM3 6h1v1h-1zM5 6h1v1h-1zM8 6h1v1h-1zM15 6h1v1h-1zM18 6h1v1h-1zM20 6h1v1h-1zM22 6h1v1h-1zM1 7h1v1h-1zM5 7h1v1h-1zM8 7h1v1h-1zM15 7h1v1h-1zM18 7h1v1h-1zM22 7h1v1h-1zM1 8h1v1h-1zM5 8h1v1h-1zM8 8h1v1h-1zM15 8h1v1h-1zM18 8h1v1h-1zM22 8h1v1h-1zM1 9h1v1h-1zM5 9h4v1h-4zM15 9h4v1h-4zM22 9h1v1h-1zM1 10h1v1h-1zM5 10h1v1h-1zM7 10h1v1h-1zM9 10h1v1h-1zM11 10h2v1h-2zM14 10h1v1h-1zM16 10h1v1h-1zM18 10h1v1h-1zM22 10h1v1h-1zM1 11h1v1h-1zM5 11h1v1h-1zM18 11h1v1h-1zM22 11h1v1h-1zM1 12h1v1h-1zM5 12h1v1h-1zM18 12h1v1h-1zM22 12h1v1h-1zM1 13h1v1h-1zM22 13h1v1h-1zM1 14h1v1h-1zM22 14h1v1h-1zM1 15h1v1h-1zM22 15h1v1h-1zM1 16h1v1h-1zM11 16h2v1h-2zM22 16h1v1h-1zM1 17h1v1h-1zM10 17h4v1h-4zM22 17h1v1h-1zM1 18h1v1h-1zM10 18h4v1h-4zM22 18h1v1h-1zM1 19h1v1h-1zM10 19h4v1h-4zM22 19h1v1h-1zM1 20h1v1h-1zM10 20h4v1h-4zM22 20h1v1h-1zM1 21h1v1h-1zM10 21h4v1h-4zM22 21h1v1h-1zM1 22h22v1h-22z", "a": "M9 5h6v1h-6zM2 6h1v1h-1zM4 6h1v1h-1zM9 6h6v1h-6zM19 6h1v1h-1zM21 6h1v1h-1zM2 7h3v1h-3zM9 7h1v1h-1zM14 7h1v1h-1zM19 7h3v1h-3zM2 8h3v1h-3zM9 8h1v1h-1zM14 8h1v1h-1zM19 8h3v1h-3zM2 9h3v1h-3zM9 9h6v1h-6zM19 9h3v1h-3zM2 10h3v1h-3zM6 10h1v1h-1zM8 10h1v1h-1zM10 10h1v1h-1zM13 10h1v1h-1zM15 10h1v1h-1zM17 10h1v1h-1zM19 10h3v1h-3zM2 11h1v1h-1zM4 11h1v1h-1zM6 11h12v1h-12zM19 11h1v1h-1zM21 11h1v1h-1zM2 12h1v1h-1zM4 12h1v1h-1zM6 12h12v1h-12zM19 12h1v1h-1zM21 12h1v1h-1zM2 13h3v1h-3zM6 13h12v1h-12zM19 13h3v1h-3zM2 14h3v1h-3zM6 14h2v1h-2zM9 14h6v1h-6zM16 14h2v1h-2zM19 14h3v1h-3zM2 15h3v1h-3zM6 15h2v1h-2zM9 15h6v1h-6zM16 15h2v1h-2zM19 15h3v1h-3zM2 16h3v1h-3zM6 16h5v1h-5zM13 16h5v1h-5zM19 16h3v1h-3zM2 17h1v1h-1zM4 17h1v1h-1zM6 17h4v1h-4zM14 17h4v1h-4zM19 17h1v1h-1zM21 17h1v1h-1zM2 18h1v1h-1zM4 18h1v1h-1zM6 18h4v1h-4zM14 18h4v1h-4zM19 18h1v1h-1zM21 18h1v1h-1zM2 19h3v1h-3zM6 19h4v1h-4zM14 19h4v1h-4zM19 19h3v1h-3zM2 20h3v1h-3zM6 20h4v1h-4zM14 20h4v1h-4zM19 20h3v1h-3z", "b": "M5 13h1v1h-1zM18 13h1v1h-1zM5 14h1v1h-1zM18 14h1v1h-1zM5 15h1v1h-1zM18 15h1v1h-1zM5 16h1v1h-1zM18 16h1v1h-1zM5 17h1v1h-1zM18 17h1v1h-1zM5 18h1v1h-1zM18 18h1v1h-1zM5 19h1v1h-1zM18 19h1v1h-1zM5 20h1v1h-1zM18 20h1v1h-1zM2 21h8v1h-8zM14 21h8v1h-8z", "c": "M11 1h2v1h-2zM10 2h4v1h-4zM9 3h6v1h-6zM8 4h8v1h-8z", "w": "M10 7h4v1h-4zM10 8h4v1h-4zM3 11h1v1h-1zM20 11h1v1h-1zM3 12h1v1h-1zM20 12h1v1h-1zM8 14h1v1h-1zM15 14h1v1h-1zM8 15h1v1h-1zM15 15h1v1h-1zM3 17h1v1h-1zM20 17h1v1h-1zM3 18h1v1h-1zM20 18h1v1h-1z"}};
window.MC.SKYLINE = {"classica": {"size": [16, 16], "#": "", "a": "M1 0h2v1h-2zM4 0h2v1h-2zM7 0h2v1h-2zM10 0h2v1h-2zM13 0h2v1h-2zM1 1h14v1h-14zM1 2h14v1h-14zM2 3h12v1h-12zM2 4h3v1h-3zM6 4h4v1h-4zM11 4h3v1h-3zM2 5h3v1h-3zM6 5h4v1h-4zM11 5h3v1h-3zM2 6h12v1h-12zM2 7h12v1h-12zM2 8h3v1h-3zM6 8h4v1h-4zM11 8h3v1h-3zM2 9h3v1h-3zM6 9h4v1h-4zM11 9h3v1h-3zM2 10h12v1h-12zM2 11h12v1h-12zM2 12h4v1h-4zM10 12h4v1h-4zM2 13h4v1h-4zM10 13h4v1h-4zM2 14h4v1h-4zM10 14h4v1h-4zM1 15h14v1h-14z", "b": "", "c": "M6 12h4v1h-4zM6 13h4v1h-4zM6 14h4v1h-4z", "w": "M5 4h1v1h-1zM10 4h1v1h-1zM5 5h1v1h-1zM10 5h1v1h-1zM5 8h1v1h-1zM10 8h1v1h-1zM5 9h1v1h-1zM10 9h1v1h-1z"}, "tatica": {"size": [16, 18], "#": "", "a": "M7 0h2v1h-2zM7 1h2v1h-2zM6 2h4v1h-4zM6 3h4v1h-4zM5 4h6v1h-6zM4 5h8v1h-8zM3 6h10v1h-10zM4 7h8v1h-8zM4 8h2v1h-2zM7 8h2v1h-2zM10 8h2v1h-2zM4 9h2v1h-2zM7 9h2v1h-2zM10 9h2v1h-2zM1 10h1v1h-1zM4 10h8v1h-8zM14 10h1v1h-1zM1 11h2v1h-2zM4 11h8v1h-8zM13 11h2v1h-2zM1 12h5v1h-5zM7 12h2v1h-2zM10 12h5v1h-5zM2 13h4v1h-4zM7 13h2v1h-2zM10 13h4v1h-4zM4 14h8v1h-8zM4 15h2v1h-2zM10 15h2v1h-2zM4 16h2v1h-2zM10 16h2v1h-2zM3 17h3v1h-3zM10 17h3v1h-3z", "b": "", "c": "M6 15h4v1h-4zM6 16h4v1h-4zM6 17h4v1h-4z", "w": "M6 8h1v1h-1zM9 8h1v1h-1zM6 9h1v1h-1zM9 9h1v1h-1zM6 12h1v1h-1zM9 12h1v1h-1zM6 13h1v1h-1zM9 13h1v1h-1z"}, "colina": {"size": [16, 14], "#": "", "a": "M4 0h1v1h-1zM6 0h4v1h-4zM11 0h1v1h-1zM4 1h8v1h-8zM5 2h6v1h-6zM5 3h1v1h-1zM7 3h2v1h-2zM10 3h1v1h-1zM5 4h1v1h-1zM7 4h2v1h-2zM10 4h1v1h-1zM5 5h6v1h-6zM5 6h6v1h-6zM4 7h8v1h-8z", "b": "M3 8h10v1h-10zM2 9h12v1h-12zM1 10h14v1h-14zM1 11h14v1h-14zM0 12h16v1h-16zM0 13h16v1h-16z", "c": "", "w": "M6 3h1v1h-1zM9 3h1v1h-1zM6 4h1v1h-1zM9 4h1v1h-1z"}, "sino": {"size": [16, 18], "#": "", "a": "M7 0h2v1h-2zM6 1h4v1h-4zM5 2h6v1h-6zM4 3h8v1h-8zM3 4h10v1h-10zM4 5h1v1h-1zM11 5h1v1h-1zM4 6h1v1h-1zM11 6h1v1h-1zM4 7h1v1h-1zM11 7h1v1h-1zM4 8h1v1h-1zM11 8h1v1h-1zM4 9h8v1h-8zM4 10h8v1h-8zM4 11h2v1h-2zM7 11h2v1h-2zM10 11h2v1h-2zM4 12h2v1h-2zM7 12h2v1h-2zM10 12h2v1h-2zM4 13h8v1h-8zM4 14h8v1h-8zM4 15h2v1h-2zM10 15h2v1h-2zM4 16h2v1h-2zM10 16h2v1h-2zM3 17h3v1h-3zM10 17h3v1h-3z", "b": "", "c": "M7 6h2v1h-2zM6 7h4v1h-4zM5 8h6v1h-6zM6 15h4v1h-4zM6 16h4v1h-4zM6 17h4v1h-4z", "w": "M6 11h1v1h-1zM9 11h1v1h-1zM6 12h1v1h-1zM9 12h1v1h-1z"}, "nevoa": {"size": [16, 16], "#": "", "a": "M5 0h1v1h-1zM7 0h2v1h-2zM10 0h1v1h-1zM5 1h6v1h-6zM5 2h6v1h-6zM5 3h1v1h-1zM7 3h2v1h-2zM10 3h1v1h-1zM5 4h6v1h-6zM5 5h6v1h-6zM5 9h6v1h-6zM5 10h1v1h-1zM7 10h2v1h-2zM10 10h1v1h-1zM5 11h6v1h-6zM4 12h8v1h-8zM4 15h8v1h-8z", "b": "M2 5h3v1h-3zM11 5h3v1h-3zM1 6h14v1h-14zM0 7h16v1h-16zM3 8h10v1h-10zM0 12h4v1h-4zM12 12h4v1h-4zM0 13h16v1h-16zM2 14h12v1h-12z", "c": "", "w": "M6 3h1v1h-1zM9 3h1v1h-1zM6 10h1v1h-1zM9 10h1v1h-1z"}, "formigueiro": {"size": [16, 14], "#": "", "a": "M7 0h2v1h-2zM6 1h4v1h-4zM6 2h4v1h-4zM5 3h6v1h-6zM5 4h1v1h-1zM7 4h2v1h-2zM10 4h1v1h-1zM4 5h8v1h-8zM4 6h8v1h-8zM3 7h2v1h-2zM6 7h4v1h-4zM11 7h2v1h-2zM3 8h10v1h-10zM2 9h12v1h-12zM2 10h2v1h-2zM5 10h6v1h-6zM12 10h2v1h-2zM1 11h14v1h-14zM1 12h5v1h-5zM10 12h5v1h-5zM0 13h6v1h-6zM10 13h6v1h-6z", "b": "", "c": "M6 12h4v1h-4zM6 13h4v1h-4z", "w": "M6 4h1v1h-1zM9 4h1v1h-1zM5 7h1v1h-1zM10 7h1v1h-1zM4 10h1v1h-1zM11 10h1v1h-1z"}, "poente": {"size": [16, 15], "#": "", "a": "M3 5h10v1h-10zM4 6h8v1h-8zM4 7h2v1h-2zM7 7h2v1h-2zM10 7h2v1h-2zM4 8h8v1h-8zM4 9h2v1h-2zM7 9h2v1h-2zM10 9h2v1h-2zM4 10h8v1h-8zM4 11h8v1h-8zM4 12h2v1h-2zM10 12h2v1h-2zM4 13h2v1h-2zM10 13h2v1h-2zM3 14h3v1h-3zM10 14h3v1h-3z", "b": "", "c": "M5 0h6v1h-6zM4 1h8v1h-8zM4 2h8v1h-8zM4 3h8v1h-8zM5 4h6v1h-6zM6 12h4v1h-4zM6 13h4v1h-4zM6 14h4v1h-4z", "w": "M6 7h1v1h-1zM9 7h1v1h-1zM6 9h1v1h-1zM9 9h1v1h-1z"}, "baile": {"size": [16, 18], "#": "", "a": "M7 1h2v1h-2zM6 2h4v1h-4zM5 3h6v1h-6zM4 4h8v1h-8zM4 5h8v1h-8zM5 6h6v1h-6zM6 7h4v1h-4zM4 8h8v1h-8zM4 9h1v1h-1zM6 9h4v1h-4zM11 9h1v1h-1zM4 10h1v1h-1zM6 10h4v1h-4zM11 10h1v1h-1zM4 11h8v1h-8zM4 12h1v1h-1zM6 12h4v1h-4zM11 12h1v1h-1zM4 13h1v1h-1zM6 13h4v1h-4zM11 13h1v1h-1zM4 14h8v1h-8zM4 15h2v1h-2zM10 15h2v1h-2zM4 16h2v1h-2zM10 16h2v1h-2zM3 17h3v1h-3zM10 17h3v1h-3z", "b": "", "c": "M7 0h2v1h-2zM6 15h4v1h-4zM6 16h4v1h-4zM6 17h4v1h-4z", "w": "M5 9h1v1h-1zM10 9h1v1h-1zM5 10h1v1h-1zM10 10h1v1h-1zM5 12h1v1h-1zM10 12h1v1h-1zM5 13h1v1h-1zM10 13h1v1h-1z"}, "banquete": {"size": [16, 14], "#": "", "a": "M1 4h14v1h-14zM2 5h12v1h-12zM2 6h1v1h-1zM4 6h2v1h-2zM7 6h2v1h-2zM10 6h2v1h-2zM13 6h1v1h-1zM2 7h1v1h-1zM4 7h2v1h-2zM7 7h2v1h-2zM10 7h2v1h-2zM13 7h1v1h-1zM2 8h12v1h-12zM2 9h12v1h-12zM2 10h1v1h-1zM4 10h2v1h-2zM10 10h2v1h-2zM13 10h1v1h-1zM2 11h1v1h-1zM4 11h2v1h-2zM10 11h2v1h-2zM13 11h1v1h-1zM2 12h4v1h-4zM10 12h4v1h-4zM1 13h14v1h-14z", "b": "", "c": "M7 0h2v1h-2zM5 1h6v1h-6zM3 2h10v1h-10zM2 3h12v1h-12zM6 10h4v1h-4zM6 11h4v1h-4zM6 12h4v1h-4z", "w": "M3 6h1v1h-1zM6 6h1v1h-1zM9 6h1v1h-1zM12 6h1v1h-1zM3 7h1v1h-1zM6 7h1v1h-1zM9 7h1v1h-1zM12 7h1v1h-1zM3 10h1v1h-1zM12 10h1v1h-1zM3 11h1v1h-1zM12 11h1v1h-1z"}, "coroa": {"size": [16, 18], "#": "", "a": "M2 4h12v1h-12zM2 5h3v1h-3zM6 5h4v1h-4zM11 5h3v1h-3zM2 6h3v1h-3zM6 6h4v1h-4zM11 6h3v1h-3zM2 7h12v1h-12zM2 8h12v1h-12zM2 9h3v1h-3zM6 9h4v1h-4zM11 9h3v1h-3zM2 10h3v1h-3zM6 10h4v1h-4zM11 10h3v1h-3zM2 11h12v1h-12zM2 12h12v1h-12zM2 13h12v1h-12zM2 14h4v1h-4zM10 14h4v1h-4zM2 15h4v1h-4zM10 15h4v1h-4zM2 16h4v1h-4zM10 16h4v1h-4zM1 17h14v1h-14z", "b": "", "c": "M1 0h1v1h-1zM4 0h1v1h-1zM7 0h2v1h-2zM11 0h1v1h-1zM14 0h1v1h-1zM1 1h2v1h-2zM4 1h2v1h-2zM7 1h2v1h-2zM10 1h2v1h-2zM13 1h2v1h-2zM1 2h14v1h-14zM1 3h14v1h-14zM6 14h4v1h-4zM6 15h4v1h-4zM6 16h4v1h-4z", "w": "M5 5h1v1h-1zM10 5h1v1h-1zM5 6h1v1h-1zM10 6h1v1h-1zM5 9h1v1h-1zM10 9h1v1h-1zM5 10h1v1h-1zM10 10h1v1h-1z"}, "caderno": {"size": [16, 15], "#": "", "a": "M1 1h14v1h-14zM1 2h1v1h-1zM7 2h2v1h-2zM14 2h1v1h-1zM1 3h14v1h-14zM1 4h1v1h-1zM6 4h4v1h-4zM14 4h1v1h-1zM1 5h14v1h-14zM1 6h1v1h-1zM7 6h2v1h-2zM14 6h1v1h-1zM1 7h14v1h-14zM1 8h1v1h-1zM6 8h4v1h-4zM14 8h1v1h-1zM1 9h14v1h-14zM1 10h14v1h-14zM2 11h4v1h-4zM10 11h4v1h-4zM2 12h4v1h-4zM10 12h4v1h-4zM2 13h4v1h-4zM10 13h4v1h-4zM1 14h14v1h-14z", "b": "", "c": "M1 0h14v1h-14zM6 11h4v1h-4zM6 12h4v1h-4zM6 13h4v1h-4z", "w": "M2 2h5v1h-5zM9 2h5v1h-5zM2 4h4v1h-4zM10 4h4v1h-4zM2 6h5v1h-5zM9 6h5v1h-5zM2 8h4v1h-4zM10 8h4v1h-4z"}, "semana": {"size": [16, 11], "#": "", "a": "M2 0h1v1h-1zM6 0h1v1h-1zM9 0h1v1h-1zM13 0h1v1h-1zM1 3h14v1h-14zM1 4h1v1h-1zM3 4h2v1h-2zM6 4h4v1h-4zM11 4h2v1h-2zM14 4h1v1h-1zM1 5h1v1h-1zM3 5h2v1h-2zM6 5h4v1h-4zM11 5h2v1h-2zM14 5h1v1h-1zM1 6h14v1h-14zM1 7h1v1h-1zM3 7h2v1h-2zM6 7h4v1h-4zM11 7h2v1h-2zM14 7h1v1h-1zM1 8h1v1h-1zM3 8h2v1h-2zM6 8h4v1h-4zM11 8h2v1h-2zM14 8h1v1h-1zM1 9h14v1h-14zM1 10h14v1h-14z", "b": "", "c": "M1 1h14v1h-14zM1 2h14v1h-14z", "w": "M2 4h1v1h-1zM5 4h1v1h-1zM10 4h1v1h-1zM13 4h1v1h-1zM2 5h1v1h-1zM5 5h1v1h-1zM10 5h1v1h-1zM13 5h1v1h-1zM2 7h1v1h-1zM5 7h1v1h-1zM10 7h1v1h-1zM13 7h1v1h-1zM2 8h1v1h-1zM5 8h1v1h-1zM10 8h1v1h-1zM13 8h1v1h-1z"}};
window.MC.ROOMS = {"estudar": "33333333333333333333333333333333 33333333333333333333333333333333 33000000000000000000000000000033 33000000000000000000000000000033 33011000002202221110011100000033 33000002200000000002200033220033 33011110002202221110011100000033 33011002202202221112211133220033 33011112202202221112211133220033 33011112202202221112211133220033 33011112202202221112211133220033 33333333333333333333333333333333 33333333333333333333333333333333 33000000000000000000000000000033 33000000000000000000000000000033 33000222223300000000111102211033 33000000000000220000000000000033 33011222223300002222111102211033 33000222223300220000111102211033 33011222223300222222111102211033 33011222223300222222111102211033 33011222223300222222111102211033 33333333333333333333333333333333 33333333333333333333333333333333 33000000000000000000000000000033 33000000000000000000000000000033 33022000000000220000000000000033 33000000000000003333022000000033 33022002233322220000000003300033 33022000000000223333022000000033 33022002233322223333022003300033 33022002233322223333022003300033 33022002233322223333022003300033 22222222222222222222222222222222", "curso": "................................................................ ............33.33.33............................................ ............33.33.33............................................ ............33333333............................................ ............33333333............................................ ............33333333............................................ ............33300333............................................ ............333003331........................................... ........11113333333311111.........3............................. ......111111333333331111111.......3............................. ....1111111133333333111111111....333............................ ..11111111111111111111111111111..333......3...........3......... 1111111111111111111111111111111133333.....3...........3........1 1111111111111111111111111111111133333....333.........333.....111 11111111111111111111111111111111113111...333.........333...11111 222222111111111111111111111111112232221133333.......333331111111 222222222111111111111111111111222222222233333.......333331111122 2222222222211111111111111111222222222222223111111111113111112222 2222222222221111111111111112222222222222223211111111113111122222 2222222222222211111111111222222222222222222222111111111112222222 2222222222222222111111222222222222222222222222221111112222222222 2222222222222222222222222222222222222222222222222222222222222222 2222222222222222222222222222222222222222222222222222222222222222 2222222222222222222222222222222222222222222222222222222222222222", "praticar": "..333333333333333333........ ..333333333333333333........ ..331111111111111133........ ..331133333333331133........ ..331133333333331133........ ..331111111111111133........ ..333333333333333333........ ..333333333333333333........ ..330000000000000033........ ..330000000000000033........ ..330003030030300033........ ..330000000000000033........ ..330000300303000033........ ..330000000000000033........ ..330000000000000033........ ..330000003000000033........ ..330000000000000033........ ..330000000000000033........ ..333333333333333333........ ..333333333333333333........ ..222232222222222222........ ..222232222332233222........ ..222222222222222222........ ..222222222222222222........ ..333333333333333333........ ..333333333333333333........ ..333333333333333333........ ..333330000000033333........ ..333330022220033333........ ..333330000000033333........ ..333330000000033333........ ..333333333333333333........ ..333333333333333333........ ..333333333333333333........", "jogar": "................................................ ..........................3..................... .........................333.................... ..........................3..................... ...............3.3.3......3..................... ...............3.3.3....33333................... ...............33333....33333................... ................333......333.................... ................333......333.................... ................333......333.................... ...............33333....33333................... .............020202020202020202................. .............222222222222222222................. ....333333333333333333333333333333333333........ ....333333333333333333333333333333333333........ ....222222222222222222222222222222222222........ ........333......................333............ ........333......................333............ ........333......................333......22222. ........333......................333......22222. ........333......................333......2...2. ........333......................333......2...2. ........333......................333......2...2. ........333......................333......2...2.", "progresso": ".................................... .................................... .................................... .................................... ....33333333........................ ...3.333333.3....................... ...3.333333.3....................... ...3.333333.3....................... .....333333......................... .......33...........33333333........ .......33..........3.333333.3....... ......3333.........3.333333.3....... ..222222222222.....3.333333.3....... ..222222222222.......333333......... ..222000000222.........33........... ..222000000222.........33........... ..222222222222........3333.......... ..222222222222....222222222222...... ..222222222222....222222222222...... ..222222222222....222000000222...... ..222222222222....222000000222...... ..222222222222....222222222222...... ..222222222222....222222222222...... ..222222222222....222222222222...... ..222222222222....222222222222...... ..222222222222....222222222222...... ..222222222222....222222222222...... ..222222222222....222222222222......"};

"use strict";
// Shared helpers for MagnumChess. Exposed on window.MC.
window.MC = window.MC || {};
(function (MC) {
  MC.$ = (id) => document.getElementById(id);
  MC.FILES = "abcdefgh";
  const SVG = "http://www.w3.org/2000/svg";
  // draws the piece in the chosen style; MC.restyle does it again for the ones already on screen
  function paint(svg, type) {
    const set = MC.SPRITES[(MC.profile && MC.profile.get().settings.pieces) || "classico"] || MC.SPRITES.classico; // "neon", "ouro" and "holo" are the classic drawing in other colours
    svg.setAttribute("viewBox", `0 0 ${set.size} ${set.size}`);
    [...svg.children].forEach((path, i) => path.setAttribute("d", set[type][i]));
  }
  MC.piece = function (type, color) {
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("class", "pc " + color);
    svg.setAttribute("aria-hidden", "true");
    svg.dataset.type = type;
    ["pc-edge", "pc-body", "pc-lines"].forEach((part) => {
      const path = document.createElementNS(SVG, "path");
      path.setAttribute("class", part);
      svg.appendChild(path);
    });
    paint(svg, type);
    return svg;
  };
  MC.restyle = () => document.querySelectorAll("svg.pc").forEach((svg) => paint(svg, svg.dataset.type));
  // icon from the <symbol> list in index.html
  MC.icon = function (name) {
    const svg = document.createElementNS(SVG, "svg"), use = document.createElementNS(SVG, "use");
    svg.setAttribute("class", "icon");
    svg.setAttribute("aria-hidden", "true");
    use.setAttribute("href", "#i-" + name);
    svg.appendChild(use);
    return svg;
  };
  // the mistake is told right under its field and read together with it; no text clears it
  MC.fieldError = function (input, text) {
    const id = input.id + "-err", old = MC.$(id);
    if (old) old.remove();
    input.toggleAttribute("aria-invalid", !!text);
    if (!text) { input.removeAttribute("aria-describedby"); return; }
    const p = Object.assign(document.createElement("p"), { id, className: "field-err" });
    p.append(MC.icon("alert"), text);
    input.after(p);
    input.setAttribute("aria-invalid", "true");
    input.setAttribute("aria-describedby", id);
    input.addEventListener("input", () => MC.fieldError(input), { once: true });
    input.focus();
  };
  MC.plain = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); // for searching
  MC.esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  MC.VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

  // ---- openings (lazy) ----
  let openings = null;
  MC.loadOpenings = async function () {
    if (openings) return openings;
    try {
      openings = await (await fetch("data/openings/openings.json")).json();
    } catch (e) {
      openings = {};
    }
    return openings;
  };
  MC.openingFor = function (fen) {
    if (!openings) return null;
    return openings[fen.split(" ").slice(0, 4).join(" ")] || null;
  };

  // the same position with the colours changed: same idea, another board to look at
  MC.swapColors = function (p) {
    const swap = (s) => s.replace(/[a-z]/gi, (c) => (c < "a" ? c.toLowerCase() : c.toUpperCase()));
    const rank = (s) => s.replace(/[1-8]/g, (n) => 9 - n);
    const [rows, turn, castle, ep, half, full] = p.fen.split(" ");
    const fen = [swap(rows).split("/").reverse().join("/"), turn === "w" ? "b" : "w", [...swap(castle)].sort().join(""), rank(ep), half, full].join(" ");
    return { ...p, fen, solution: p.solution.map(rank) };
  };

  // ---- SAN from UCI for a position ----
  MC.fenAfter = (fen, uci) => { const g = new Chess(fen); g.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || "q" }); return g.fen(); };
  MC.sanOf = function (fen, uci) {
    try {
      const g = new Chess(fen);
      const mv = g.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length > 4 ? uci[4] : undefined,
      });
      return mv ? mv.san : uci;
    } catch (e) {
      return uci;
    }
  };

  // ---- one user move in a puzzle line, plus the scripted reply ----
  // Any checkmate is accepted, even if the solution lists another one.
  // null = illegal; else {ok, done, idx, sans, moves}. A wrong move is undone.
  // the games of a PGN file, each with its own headers. At most `max`: a database of thousands would not fit a list
  MC.splitPgn = (text, max = 300) => text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split(/\n(?=\[Event )/).map((t) => t.trim()).filter(Boolean).slice(0, max);

  MC.stepLine = function (game, solution, idx, from, to) {
    const uci = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || "q" });
    const right = solution[idx].slice(0, 4) === from + to;
    const mv = game.move(right ? uci(solution[idx]) : { from, to, promotion: "q" });
    if (!mv) return null;
    if (!right && !game.in_checkmate()) { game.undo(); return { ok: false, sans: [mv.san] }; }
    if (game.in_checkmate() || idx + 1 >= solution.length) return { ok: true, done: true, idx: solution.length, sans: [mv.san], moves: [mv] };
    const reply = game.move(uci(solution[idx + 1]));
    return { ok: true, done: idx + 2 >= solution.length, idx: idx + 2, sans: [mv.san, reply.san], moves: [mv, reply] };
  };

  // ---- win probability from centipawns (white POV) ----
  MC.winProb = (cpWhite) => 1 / (1 + Math.exp(-0.00368208 * cpWhite)); // curve fitted by Lichess to real games

  // ---- attack/hanging analysis (independent of chess.js internals) ----
  // Returns map "e4" -> {type,color} for occupied squares.
  function pieceMap(fen) {
    const b = new Chess(fen).board(); // row 0 = rank 8
    const map = {};
    for (let r = 0; r < 8; r++)
      for (let c = 0; c < 8; c++) {
        const cell = b[r][c];
        if (cell) map[MC.FILES[c] + (8 - r)] = { type: cell.type, color: cell.color };
      }
    return map;
  }
  MC.pieceMap = pieceMap;

  const KN = [[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]];
  const KG = [[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];
  const DIAG = [[1,1],[1,-1],[-1,1],[-1,-1]];
  const ORTH = [[1,0],[-1,0],[0,1],[0,-1]];
  const sq = (f, r) => MC.FILES[f] + (r + 1); // f,r 0-based -> "e4"

  // All squares attacking (tf,tr) held by pieces of `color`.
  function attackers(map, tf, tr, color) {
    const out = [];
    const occ = (f, r) => (f < 0 || f > 7 || r < 0 || r > 7 ? undefined : map[sq(f, r)]);
    // pawns
    const dir = color === "w" ? -1 : 1; // a white pawn sits one rank below target (rank index), attacks upward
    for (const df of [-1, 1]) {
      const p = occ(tf + df, tr + dir);
      if (p && p.color === color && p.type === "p") out.push({ f: tf + df, r: tr + dir, type: "p" });
    }
    // knights
    for (const [df, dr] of KN) {
      const p = occ(tf + df, tr + dr);
      if (p && p.color === color && p.type === "n") out.push({ f: tf + df, r: tr + dr, type: "n" });
    }
    // king
    for (const [df, dr] of KG) {
      const p = occ(tf + df, tr + dr);
      if (p && p.color === color && p.type === "k") out.push({ f: tf + df, r: tr + dr, type: "k" });
    }
    // sliding
    const slide = (dirs, types) => {
      for (const [df, dr] of dirs) {
        let f = tf + df, r = tr + dr;
        while (f >= 0 && f <= 7 && r >= 0 && r <= 7) {
          const p = map[sq(f, r)];
          if (p) {
            if (p.color === color && types.includes(p.type)) out.push({ f, r, type: p.type });
            break;
          }
          f += df; r += dr;
        }
      }
    };
    slide(DIAG, ["b", "q"]);
    slide(ORTH, ["r", "q"]);
    return out;
  }
  MC.attackers = attackers;
  // every square that `color` attacks
  MC.attacked = (fen, color) => { const map = pieceMap(fen), out = []; for (let f = 0; f < 8; f++) for (let r = 0; r < 8; r++) if (attackers(map, f, r, color).length) out.push(sq(f, r)); return out; };

  // What `color` wins, in points, by capturing on a square, with both sides free to stop at any moment.
  // shortcut: pins do not count, a pinned defender still defends; use MC.drills.exchange when it is that side's turn
  function exchange(map, s, color) {
    const f = MC.FILES.indexOf(s[0]), r = +s[1] - 1, a = attackers(map, f, r, color).sort((x, y) => MC.VALUE[x.type] - MC.VALUE[y.type])[0];
    if (!a) return 0;
    const next = { ...map, [s]: { type: a.type, color } }, other = color === "w" ? "b" : "w";
    delete next[sq(a.f, a.r)];
    if (a.type === "k" && attackers(next, f, r, other).length) return 0; // the king cannot capture what is defended
    return Math.max(0, MC.VALUE[map[s].type] - exchange(next, s, other));
  }
  // Loose pieces of both sides, [{square,color}]: capturing them wins something after the whole exchange.
  MC.hangingSquares = function (fen) {
    const map = pieceMap(fen);
    return Object.keys(map).filter((s) => map[s].type !== "k" && exchange(map, s, map[s].color === "w" ? "b" : "w") > 0).map((s) => ({ square: s, color: map[s].color }));
  };

  // ---- move classification by lost winning chance ----
  // before and after are centipawns for who moved: falling from +9 to +7 costs nothing, from +1 to -1 costs a lot
  MC.classify = function (before, after, isBest) {
    if (isBest) return { k: "best", label: "Melhor", cls: "ok" };
    const drop = MC.winProb(before) - MC.winProb(after);
    if (drop <= .02) return { k: "great", label: "Excelente", cls: "ok" };
    if (drop <= .05) return { k: "good", label: "Bom", cls: "ok" };
    if (drop <= .1) return { k: "inacc", label: "Imprecisão", cls: "warn" };
    if (drop <= .15) return { k: "mistake", label: "Erro", cls: "err" };
    return { k: "blunder", label: "Capivarada (blunder)", cls: "err" };
  };

  // ---- opening principle checks from verbose history, for one color ----
  MC.openingTips = function (verboseMoves, color) {
    const tips = [];
    const mine = verboseMoves.filter((m) => m.color === color);
    const ply = verboseMoves.length;
    if (ply > 24) return tips; // only early game
    const developed = new Set();
    let castled = false, queenEarly = false, centerPawn = false;
    const pieceMoveCount = {};
    mine.forEach((m, i) => {
      if (m.flags && (m.flags.includes("k") || m.flags.includes("q"))) castled = true;
      if ((m.piece === "n" || m.piece === "b") && m.from[1] === (color === "w" ? "1" : "8"))
        developed.add(m.piece + m.from);
      if (m.piece === "q" && i < 4) queenEarly = true;
      if (m.piece === "p" && (m.to === "e4" || m.to === "d4" || m.to === "e5" || m.to === "d5"))
        centerPawn = true;
      pieceMoveCount[m.piece + m.to] = (pieceMoveCount[m.piece + m.to] || 0) + 1;
    });
    if (ply >= 6 && !centerPawn) tips.push("Dispute o centro com um peão (e4/d4).");
    if (ply >= 8 && developed.size < 2) tips.push("Desenvolva cavalos e bispos antes de atacar.");
    if (ply >= 10 && !castled) tips.push("Role o rei para segurança (roque).");
    if (queenEarly) tips.push("Evite sair com a dama cedo; ela vira alvo.");
    return tips;
  };

  // castling rights inferred from standard squares of a placement string
  MC.placementCastling = function (placement) {
    try {
      const g = placement.split("/").map((row) => {
        const o = [];
        for (const ch of row) {
          if (/\d/.test(ch)) for (let i = 0; i < +ch; i++) o.push(null);
          else o.push(ch);
        }
        while (o.length < 8) o.push(null);
        return o;
      });
      if (g.length !== 8) return "-";
      let c = "";
      if (g[7][4] === "K" && g[7][7] === "R") c += "K";
      if (g[7][4] === "K" && g[7][0] === "R") c += "Q";
      if (g[0][4] === "k" && g[0][7] === "r") c += "k";
      if (g[0][4] === "k" && g[0][0] === "r") c += "q";
      return c || "-";
    } catch (e) {
      return "-";
    }
  };

  MC.phaseOf = function (fen, ply) {
    const map = pieceMap(fen);
    const pieces = Object.values(map).filter((p) => p.type !== "k" && p.type !== "p").length;
    if (pieces <= 6) return "final"; // first: a practice game may start in the endgame
    if (ply < 20) return "abertura";
    return "meio-jogo";
  };

  // ---- summary of one player's moves: [{phase, ms, bad}] in order, ms = thinking time or null ----
  MC.FAST = 5000; // a mistake played in less than this was rushed
  MC.gameReport = function (moves) {
    const phases = {}, timed = moves.filter((m) => m.ms !== null);
    moves.forEach((m) => { const p = (phases[m.phase] = phases[m.phase] || { n: 0, bad: 0 }); p.n++; if (m.bad) p.bad++; });
    return {
      n: moves.length,
      ms: timed.length ? Math.round(timed.reduce((t, m) => t + m.ms, 0) / timed.length) : 0,
      bad: moves.filter((m) => m.bad).length,
      fast: timed.filter((m) => m.bad && m.ms < MC.FAST).length,
      again: moves.filter((m, i) => m.bad && moves.slice(i + 1, i + 4).some((x) => x.bad)).length, // another mistake within the next 3 moves
      phases,
    };
  };
})(window.MC);

"use strict";
// The same code runs in the browser and inside the Android app (android/). What differs between the two lives here.
(function (MC) {
  MC.VERSION = "1.8.0-beta.4"; // the only place: the app and its file name take it from here
  MC.SITE = "https://lthlidol.github.io/magnumchess/";
  const phone = window.MagnumAndroid; // put there by the app
  MC.inApp = !!phone;

  // true = the file was written. Inside the app the system asks where to put it, and the person may give up
  let wait = null;
  MC.saved = (ok) => { if (wait) wait(ok); wait = null; };
  MC.saveFile = async function (blob, name) {
    if (phone) {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let s = "";
      for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
      MC.saved(false); // an older question without an answer
      return new Promise((done) => { wait = done; phone.save(name, blob.type, btoa(s)); });
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    return true;
  };

  // true = the person saw the share sheet of the device
  MC.share = async function (text, url) {
    if (phone) { phone.share(`${text} ${url}`); return true; }
    if (!navigator.share) return false;
    try { await navigator.share({ title: "MagnumChess", text, url }); return true; } catch (e) { return e.name === "AbortError"; }
  };

  // A game that another app handed over, by opening a file or sharing a text. The app keeps it until the page asks, at the start and each time one arrives
  MC.incoming = function () {
    if (!phone || !phone.incoming) return;
    const got = phone.incoming();
    if (got === "!") MC.toast("Não consegui ler esse arquivo. Abra um PGN de até 2 MB.");
    else if (got) MC.openGameText(got);
  };

  // A new version is downloaded whole in the background and only enters when the person asks or when every tab is closed.
  // These screens are never interrupted, not even by the notice
  const BUSY = ["chegada", "licao", "prova", "treino", "guiada", "arena", "diagnostico", "reflexos", "pensar", "desafios"];
  let screen = "", ready = null; // ready = what the button does
  const tell = () => { MC.$("nova").hidden = !ready || BUSY.includes(screen); };
  MC.update = {
    at(id) { screen = id; tell(); },
    async start() {
      const sw = navigator.serviceWorker;
      if (phone || !sw) return; // the app carries its own files
      let asked = false, had = !!sw.controller;
      const offer = (act) => { ready = act; MC.$("nova-go").onclick = () => { asked = true; act(); }; tell(); };
      sw.addEventListener("controllerchange", () => {
        if (asked) return location.reload();
        if (had) offer(() => location.reload()); // another tab changed the version
        had = true;
      });
      try {
        const reg = await sw.register("sw.js", { updateViaCache: "none" });
        const look = (w) => { if (w && w.state === "installed" && sw.controller) offer(() => w.postMessage("trocar")); };
        const follow = (w) => { if (w) { look(w); w.addEventListener("statechange", () => look(w)); } };
        follow(reg.waiting); follow(reg.installing);
        reg.addEventListener("updatefound", () => follow(reg.installing));
        let last = Date.now();
        document.addEventListener("visibilitychange", () => { if (document.hidden || Date.now() - last < 3600000) return; last = Date.now(); reg.update().catch(() => {}); });
      } catch (e) {} // without the offline copy the site works as before
    },
  };
})(window.MC);

"use strict";
// Single shared Stockfish worker. window.MC.engine.analyze(fen, opts) resolves
// on bestmove. Sequential awaited calls run in order; a new call issued while
// one is running supersedes any *pending* (not yet started) request.
(function (MC) {
  const QUIET = 15000; // ms without a word from the worker, while someone waits, before the player is told
  let worker = null, ready = null, pending = null, current = null, timer = null;

  function init() {
    if (ready) return ready;
    ready = new Promise((resolve) => {
      worker = new Worker("vendor/stockfish/stockfish.js#" + new URL("vendor/stockfish/stockfish.wasm", location.href).href);
      worker.onmessage = (e) => { if (String(e.data).trim() === "uciok") resolve(); onMsg(e); };
      worker.onerror = broken;
      worker.postMessage("uci");
    });
    return ready;
  }

  // While it is down the question stays open: "Tentar de novo" asks it again, so no screen has to deal with a missing answer
  function setDown(down) {
    if (MC.engine.down === down) return;
    MC.engine.down = down;
    document.dispatchEvent(new CustomEvent("motor", { detail: down }));
  }
  function drop() { if (worker) worker.terminate(); worker = ready = null; clearTimeout(timer); }
  function broken() { drop(); if (current) setDown(true); } // with nobody waiting, the next question starts a new one
  function listen() { clearTimeout(timer); if (current) timer = setTimeout(() => setDown(true), QUIET); }

  function onMsg(e) {
    const line = String(e.data);
    setDown(false); // a slow start can still arrive
    listen();
    if (!current) return;
    if (line.startsWith("info")) {
      // checkmated position: Stockfish reports "mate 0" with no pv
      if (/\bscore mate 0\b/.test(line)) current.mated = { mate: 0 };
      const pv = /\bpv ([a-h][1-8][a-h][1-8][qrbn]?)/.exec(line);
      if (!pv) return;
      const mpv = /\bmultipv (\d+)/.exec(line);
      const mate = /\bscore mate (-?\d+)/.exec(line);
      const cp = /\bscore cp (-?\d+)/.exec(line);
      current.lines[mpv ? +mpv[1] : 1] = {
        multipv: mpv ? +mpv[1] : 1,
        move: pv[1],
        mate: mate ? +mate[1] : undefined,
        cp: cp ? +cp[1] : undefined,
      };
    } else if (line.startsWith("bestmove")) {
      const bm = line.split(/\s+/)[1];
      const job = current; current = null; clearTimeout(timer);
      const lines = Object.keys(job.lines).map(Number).sort((a, b) => a - b).map((i) => job.lines[i]);
      job.resolve({ bestmove: bm && bm !== "(none)" ? bm : null, lines, top: lines[0] || job.mated || null });
      pump();
    }
  }

  function pump() {
    if (current || !pending) return;
    current = pending;
    pending = null;
    run();
  }
  async function run() {
    const { req } = current;
    current.lines = {};
    listen();
    try { await init(); } catch (e) { return broken(); }
    worker.postMessage("setoption name MultiPV value " + (req.multipv || 1));
    // the option sticks between searches, so a weak bot game must not weaken later analysis
    worker.postMessage("setoption name Skill Level value " + (req.skill ?? 20));
    worker.postMessage("ucinewgame");
    worker.postMessage("position fen " + req.fen);
    // with both, it stops at what comes first
    worker.postMessage("go" + (req.depth || !req.movetime ? " depth " + (req.depth || 16) : "") + (req.movetime ? " movetime " + req.movetime : "") + (req.only ? " searchmoves " + req.only.join(" ") : ""));
  }

  MC.engine = {
    init, down: false,
    retry() { drop(); setDown(false); if (current) run(); },
    analyze(fen, opts) {
      opts = opts || {};
      return new Promise((resolve) => {
        if (pending) pending.resolve({ bestmove: null, lines: [], top: null, superseded: true });
        pending = { req: Object.assign({ fen }, opts), resolve };
        if (current) { try { worker.postMessage("stop"); } catch (e) {} }
        else pump();
      });
    },
  };
})(window.MC);

"use strict";
// Reusable board: click, drag or keyboard. Renders from a chess.js game supplied by the
// owner via callbacks. Promotes to queen, or asks when opts.choosePromo is set.
(function (MC) {
  const NAMES = { p: "peão", n: "cavalo", b: "bispo", r: "torre", q: "dama", k: "rei" };
  // "e4, peão branco"
  MC.squareLabel = function (sq, piece) {
    if (!piece) return sq + ", vazia";
    const end = "rq".includes(piece.type) ? "a" : "o";
    return `${sq}, ${NAMES[piece.type]} ${piece.color === "w" ? "branc" : "pret"}${end}`;
  };

  // Keyboard use of a square grid: one tab stop, arrows move, Enter/Space clicks.
  MC.gridNav = function (el) {
    el.setAttribute("role", "group");
    el.setAttribute("aria-label", "Tabuleiro. Setas para andar, Enter para escolher a casa.");
    el.addEventListener("focusin", (e) => {
      [...el.children].forEach((d) => (d.tabIndex = d === e.target ? 0 : -1));
      el.dataset.cursor = e.target.dataset.sq;
    });
    el.addEventListener("keydown", (e) => {
      const squares = [...el.children], i = squares.indexOf(document.activeElement);
      if (i < 0) return;
      const n = Math.sqrt(squares.length), row = Math.floor(i / n), col = i % n; // the small boards of the Arena use it too
      const to = { ArrowLeft: [row, col - 1], ArrowRight: [row, col + 1], ArrowUp: [row - 1, col], ArrowDown: [row + 1, col] }[e.key];
      if (to) { if (to.every((x) => x >= 0 && x < n)) squares[to[0] * n + to[1]].focus(); }
      else if (e.key === "Enter" || e.key === " ") squares[i].click();
      else return;
      e.preventDefault();
    });
  };
  // after a re-render: restore the tab stop, and the focus if it was on the board
  MC.gridRestore = function (el, hadFocus) {
    const squares = [...el.children];
    const cur = squares.find((d) => d.dataset.sq === (el.dataset.cursor || "e2")) || squares[0];
    squares.forEach((d) => { d.tabIndex = d === cur ? 0 : -1; d.setAttribute("role", "button"); });
    if (hadFocus) cur.focus({ preventScroll: true });
  };

  class Board {
    // opts: { getGame():Chess, onMove(from,to,promo)->bool, interactive:bool, premove(): colour that may plan a move now, or null }
    constructor(boardEl, arrowEl, opts) {
      this.el = boardEl;
      this.svg = arrowEl;
      this.opts = opts || {};
      this.flip = false;
      this.sel = null;
      this.hanging = [];
      this.arrow = null;
      this.lastMove = null;
      this.hint = null;
      this.danger = null; // squares the opponent attacks, as a Set, when they are to be shown
      this.marks = []; // squares to point out, with no other meaning
      this.stars = []; // squares with a star to fetch
      this.queue = []; // moves made since the last drawing, for world/effects.js
      this.pre = null; // {from, to}: move planned while the opponent thinks
      this.plans = []; // arrows and circles drawn by the player: "e2e4", or "e4e4" for a circle
      this.notes = []; // arrows an exercise keeps: {uci, kind: "found" or "missed"}
      this.grab = null; // piece being dragged
      MC.gridNav(boardEl);
      boardEl.addEventListener("pointerdown", (e) => this.down(e));
      boardEl.addEventListener("contextmenu", (e) => e.preventDefault()); // the right button draws
      boardEl.addEventListener("keydown", (e) => { if (e.key === "Escape") { this.drop(null); this.pre = this.sel = null; this.plans = []; this.render(); this.drawArrow(); } });
      addEventListener("pointermove", (e) => this.drag(e));
      addEventListener("pointerup", (e) => this.up(e));
      addEventListener("pointercancel", () => this.drop(null));
    }
    // ---- dragging: the piece follows the pointer, and letting go is the second click
    movable(sq) {
      if (this.opts.onSquare || this.opts.interactive === false) return false;
      const game = this.opts.getGame(), p = game.get(sq);
      return !!p && p.color === (this.planning() || game.turn());
    }
    planning() { return this.opts.premove ? this.opts.premove() : null; }
    squareAt(e) { const d = document.elementFromPoint(e.clientX, e.clientY), s = d && d.closest("[data-sq]"); return s && this.el.contains(s) ? s.dataset.sq : null; }
    down(e) {
      const sq = this.squareAt(e);
      if (!sq) return;
      if (e.button === 2) { this.line = { sq, id: e.pointerId }; return; }
      if (e.button || !e.isPrimary) return;
      if (this.plans.length) { this.plans = []; this.drawArrow(); }
      if (this.movable(sq)) this.grab = { sq, x: e.clientX, y: e.clientY, id: e.pointerId, ghost: null };
    }
    drag(e) {
      const g = this.grab;
      if (!g || e.pointerId !== g.id) return;
      if (!g.ghost) {
        if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < 5) return; // still a click
        const p = this.opts.getGame().get(g.sq), size = this.el.clientWidth / 8;
        if (!p || !this.movable(g.sq)) { this.grab = null; return; }
        this.el.setPointerCapture(g.id);
        g.ghost = document.createElement("div");
        g.ghost.className = "held";
        g.ghost.style.width = g.ghost.style.height = size + "px";
        g.ghost.append(MC.piece(p.type, p.color));
        document.body.append(g.ghost);
        if (this.sel === g.sq) this.render(); else { this.sel = null; this.onClick(g.sq); }
      }
      g.ghost.style.translate = `calc(${e.clientX}px - 50%) calc(${e.clientY}px - 50%)`;
      const over = this.squareAt(e);
      if (over !== g.over) { g.over = over; this.el.querySelectorAll(".over").forEach((d) => d.classList.remove("over")); const d = over && this.el.querySelector(`[data-sq="${over}"]`); if (d) d.classList.add("over"); }
    }
    up(e) {
      if (this.line && e.pointerId === this.line.id && e.button === 2) {
        const to = this.squareAt(e), plan = this.line.sq + to;
        this.line = null;
        if (to) { this.plans = this.plans.includes(plan) ? this.plans.filter((p) => p !== plan) : [...this.plans, plan]; this.drawArrow(); }
      } else if (this.grab && e.pointerId === this.grab.id) this.drop(this.squareAt(e));
    }
    drop(to) {
      const g = this.grab;
      this.grab = null;
      if (!g || !g.ghost) return;
      if (to && to !== g.sq) {
        this.dropped = true; // already there: effects.js does not slide it again
        this.grabbed = true;
        this.onClick(to);
        this.grabbed = false;
        if (!this.queue.length) this.dropped = false;
      } else this.render();
      if (this.refused) this.goBack(g); else g.ghost.remove();
      this.refused = false;
      this.skip = true; // some browsers send a click after the drop
      setTimeout(() => (this.skip = false));
    }
    // a move that is not allowed: the piece is seen going home, in 150 ms
    goBack({ ghost, sq }) {
      const home = this.el.querySelector(`[data-sq="${sq}"]`), r = home.getBoundingClientRect();
      if (!MC.motion.on()) { ghost.remove(); return; }
      home.classList.add("lifted");
      ghost.animate([{}, { translate: `calc(${r.left + r.width / 2}px - 50%) calc(${r.top + r.height / 2}px - 50%)` }], { duration: 150, easing: "steps(6)", fill: "forwards" })
        .onfinish = () => { ghost.remove(); home.classList.remove("lifted"); };
    }
    // where a piece may be sent while the other side is to move: its moves as if it were its turn, and squares of its own side it protects
    planTargets(from) {
      const f = this.opts.getGame().fen().split(" "), map = MC.pieceMap(f.join(" ")), me = map[from].color, g = new Chess();
      f[1] = me; f[3] = "-";
      g.load(f.join(" "));
      const own = Object.keys(map).filter((s) => map[s].color === me && MC.attackers(map, s.charCodeAt(0) - 97, +s[1] - 1, me).some((a) => MC.FILES[a.f] + (a.r + 1) === from));
      const pawn = map[from].type === "p" ? [-1, 1].map((d) => (MC.FILES[from.charCodeAt(0) - 97 + d] || "") + (+from[1] + (me === "w" ? 1 : -1))).filter((s) => s.length === 2 && !own.includes(s)) : []; // something may arrive there
      return new Set([...pawn, ...g.moves({ square: from, verbose: true }).map((m) => m.to), ...own]);
    }
    // the planned move, once: the owner plays it if it is still legal
    takePlan() { const p = this.pre; this.pre = null; return p; }

    setLastMove(m) { this.lastMove = m; if (this.plans.length) { this.plans = []; this.drawArrow(); } if (m) this.queue.push(m); else this.queue = []; }
    setHint(sq) { this.hint = sq || null; this.render(); }
    setHanging(list) {
      const old = this.hanging;
      this.hanging = list || [];
      this.fresh = this.hanging.filter((h) => !old.some((o) => o.square === h.square && o.color === h.color));
      this.render();
    }
    setArrow(uci) { this.arrow = uci || null; this.drawArrow(); }
    toggleFlip() { this.flip = !this.flip; this.render(); this.drawArrow(); }

    render() {
      const game = this.opts.getGame();
      const b = game.board();
      const el = this.el;
      const hadFocus = el.contains(document.activeElement);
      if (el.children.length !== 64) el.replaceChildren();
      if (this.ask) { this.ask.remove(); this.ask = null; }
      const targets = new Set();
      if (this.sel && this.opts.interactive !== false) {
        if (this.planning()) { if (game.get(this.sel)) this.planTargets(this.sel).forEach((s) => { if (!game.get(s) || game.get(s).color !== this.planning()) targets.add(s); }); }
        else game.moves({ square: this.sel, verbose: true }).forEach((m) => targets.add(m.to));
      }
      const hang = new Set(this.hanging.map((h) => h.square));
      const fog = this.opts.fog ? this.opts.fog() : null; // squares the player sees, when the rest is hidden
      const inCheck = this.lastMove && /[+#]$/.test(this.lastMove.san) ? game.turn() : ""; // only after a move: an exercise may ask who is in check
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const dr = this.flip ? 7 - r : r;
          const dc = this.flip ? 7 - c : c;
          const sq = MC.FILES[dc] + (8 - dr), hidden = !!fog && !fog.has(sq), cell = hidden ? null : b[dr][dc];
          const old = el.children[r * 8 + c], d = document.createElement("div");
          d.className = "sq " + ((dr + dc) % 2 === 0 ? "l" : "d") + (hidden ? " fog" : "");
          d.dataset.sq = sq;
          const checked = !!cell && cell.type === "k" && cell.color === inCheck;
          if (checked) d.classList.add("incheck");
          d.setAttribute("aria-label", (hidden ? sq + ", na névoa" : MC.squareLabel(sq, cell)) + (checked ? ", em xeque" : "") + (this.marks.includes(sq) ? ", marcada" : "") + (this.stars.includes(sq) ? ", estrela" : "") + (this.danger && this.danger.has(sq) ? ", atacada" : "") + (targets.has(sq) ? ", lance possível" : "") + (this.pre && this.pre.to === sq ? ", lance planejado" : ""));
          if (this.pre && (this.pre.from === sq || this.pre.to === sq)) d.classList.add("pre");
          if (cell && this.movable(sq)) d.classList.add("mine");
          if (this.grab && this.grab.ghost && this.grab.sq === sq) d.classList.add("lifted");
          d.setAttribute("aria-pressed", this.sel === sq);
          if (this.sel === sq) d.classList.add("sel");
          if (!hidden && this.lastMove && (this.lastMove.from === sq || this.lastMove.to === sq)) d.classList.add("lastmove");
          if (hang.has(sq)) d.classList.add("hang");
          if (this.danger && this.danger.has(sq)) d.classList.add("risk");
          if (this.hint === sq) d.classList.add("hintsq");
          if (this.marks.includes(sq)) d.classList.add("marked");
          const tag = checked ? "alert" : !d.classList.contains("lastmove") ? "" : this.lastMove.from === sq ? "from" : "to"; // a drawing for what the colour says
          const dear = (cell && this.opts.dear && this.opts.dear(cell.type, cell.color)) || "", star = !cell && this.stars.includes(sq);
          // only a square that changed is drawn again. One that another screen wrote on counts as changed
          const key = [sq, d.className, d.getAttribute("aria-label"), cell ? cell.type + cell.color : "", dear, star, targets.has(sq), tag, this.sel === sq, c === 0, r === 7].join("|");
          if (old && old.key === key && old.look === old.className && old.parts === old.childElementCount) continue;
          if (c === 0) d.insertAdjacentHTML("beforeend", `<span class="coord rank">${sq[1]}</span>`);
          if (r === 7) d.insertAdjacentHTML("beforeend", `<span class="coord file">${sq[0]}</span>`);
          if (cell) { const pc = d.appendChild(MC.piece(cell.type, cell.color)); if (dear) pc.classList.add(...dear.split(" ")); }
          else if (star) d.appendChild(MC.icon("star"));
          if (tag) { const t = d.appendChild(document.createElement("span")); t.className = "tag " + tag; t.appendChild(MC.icon(tag)); }
          if (targets.has(sq)) {
            const dot = document.createElement("span");
            dot.className = "dot-move" + (cell ? " cap" : "");
            d.appendChild(dot);
          }
          d.addEventListener("click", () => { if (!this.skip) this.onClick(sq); });
          Object.assign(d, { key, look: d.className, parts: d.childElementCount });
          if (old) old.replaceWith(d); else el.appendChild(d);
        }
      }
      MC.gridRestore(el, hadFocus);
      if (fog) this.queue = []; // a move seen sliding would show what the fog hides
      MC.effects.watch(this);
    }

    onClick(sq) {
      if (this.opts.onSquare) return this.opts.onSquare(sq);
      if (this.opts.interactive === false) return;
      const game = this.opts.getGame();
      const piece = game.get(sq), mine = this.planning();
      if (mine) {
        const from = this.sel !== sq && this.sel, own = !!piece && piece.color === mine;
        this.pre = null;
        // by click, one's own piece is another choice; dragged onto it, the move takes back there
        if (from && game.get(from) && (!own || this.dropped) && this.planTargets(from).has(sq)) { this.pre = { from, to: sq }; this.sel = null; MC.sound.fx("plan"); }
        else { this.sel = own ? sq : null; if (own) MC.sound.fx("pick"); }
        this.render();
        return;
      }
      if (this.sel && this.sel !== sq) {
        const from = this.sel, to = sq;
        this.sel = null;
        let promo = undefined;
        const mv = game.get(from);
        if (mv && mv.type === "p" && (to[1] === "8" || to[1] === "1")) promo = "q";
        if (promo && this.opts.choosePromo && game.moves({ square: from, verbose: true }).some((m) => m.to === to)) { this.render(); this.askPromo(from, to, mv.color); return; }
        const legal = game.moves({ square: from, verbose: true }).some((m) => m.to === to), own = !!piece && piece.color === game.turn();
        const ok = this.opts.onMove(from, to, promo);
        if (!ok && !legal && (!own || this.grabbed)) this.refuse(from);
        if (!ok && piece && piece.color === game.turn()) this.sel = sq;
        this.render();
        return;
      }
      this.sel = piece && piece.color === game.turn() ? sq : null;
      if (this.sel) MC.sound.fx("pick");
      this.render();
    }

    // the short "no" of a move that is not allowed. Dragged, the piece goes back by itself; by click it shakes where it is
    refuse(from) {
      MC.sound.fx("no");
      if (this.grabbed) { this.refused = true; return; }
      const pc = this.el.querySelector(`[data-sq="${from}"] .pc`);
      if (pc && MC.motion.on()) pc.animate([{ translate: "0" }, { translate: "-4px" }, { translate: "4px" }, { translate: "0" }], { duration: 150, easing: "steps(3)" });
    }

    // four buttons over the board; Escape or a click on the board gives up
    askPromo(from, to, color) {
      const box = (this.ask = document.createElement("div"));
      box.className = "promo";
      box.setAttribute("role", "group");
      box.setAttribute("aria-label", "Promover a");
      ["q", "r", "b", "n"].forEach((t) => {
        const b = document.createElement("button");
        b.setAttribute("aria-label", NAMES[t]);
        b.appendChild(MC.piece(t, color));
        b.onclick = () => { this.opts.onMove(from, to, t); this.render(); };
        box.appendChild(b);
      });
      box.onkeydown = (e) => { if (e.key === "Escape") { this.render(); this.el.querySelector('[tabindex="0"]').focus(); } };
      this.el.parentNode.appendChild(box);
      box.firstChild.focus();
    }

    squareCenter(s, size) {
      const file = s.charCodeAt(0) - 97, rank = +s[1];
      const col = this.flip ? 7 - file : file;
      const row = this.flip ? rank - 1 : 8 - rank;
      return { x: (col + 0.5) * size, y: (row + 0.5) * size };
    }
    drawArrow() {
      const svg = this.svg;
      if (!svg) return;
      svg.innerHTML = "";
      if (!this.arrow && !this.plans.length && !this.notes.length) return;
      const size = this.el.clientWidth / 8;
      this.tip = "tip-" + this.el.id; // each board its own: with one id for all, the tip takes the colour of another board
      svg.setAttribute("width", size * 8);
      svg.setAttribute("height", size * 8);
      svg.innerHTML = "<defs>" + ["", "plan", "found", "missed"].map((k) => `<marker id="${this.tip}${k}" class="${k}" orient="auto" markerWidth="4" markerHeight="4" refX="2" refY="2"><path d="M0,0 L4,2 L0,4 z" fill="currentColor"/></marker>`).join("") + "</defs>" +
        [...this.notes.map((n) => this.arrowLine(n.uci, size, n.kind)), ...this.plans.map((p) => this.arrowLine(p, size, "plan")), this.arrow ? this.arrowLine(this.arrow, size, "") : ""].join("");
    }
    arrowLine(uci, size, more) {
      const a = this.squareCenter(uci.slice(0, 2), size), b = this.squareCenter(uci.slice(2, 4), size);
      if (uci.slice(0, 2) === uci.slice(2, 4)) return `<circle class="${more}" cx="${a.x}" cy="${a.y}" r="${size * .42}" fill="none" stroke="currentColor" stroke-width="${size * .08}"/>`;
      const head = size * 0.33, dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
      const bx = b.x - (dx / len) * head, by = b.y - (dy / len) * head;
      return `<line class="${more}" x1="${a.x}" y1="${a.y}" x2="${bx}" y2="${by}" stroke="currentColor" stroke-width="${size * 0.16}" ` +
        `stroke-linecap="butt" opacity="0.85" marker-end="url(#${this.tip}${more})"/>`;
    }
  }
  MC.Board = Board;

  // The game as a tournament scoresheet: number, White, Black.
  // opts: { start: FEN of the first position, ply: moves already on the board,
  //         marks: { moveIndex: "??" }, onPick(ply): makes each move a button }
  const MARKS = { "!!": "brilhante", "!": "ótimo",  "??": "erro grave", "?": "erro", "?!": "imprecisão" };
  MC.sheet = function (box, sans, opts) {
    const o = opts || {}, f = (o.start || "").split(" ");
    const offset = f[1] === "b" ? 1 : 0, first = +f[5] || 1;
    if (!sans.length) {
      const p = document.createElement("p");
      p.className = "note";
      p.textContent = "Os lances aparecem aqui.";
      box.replaceChildren(p);
      return;
    }
    const table = document.createElement("table"), body = document.createElement("tbody");
    table.className = "sheet";
    table.innerHTML = '<thead><tr><th scope="col">Nº</th><th scope="col">Brancas</th><th scope="col">Pretas</th></tr></thead>';
    let cur = null;
    for (let row = 0; row * 2 < sans.length + offset; row++) {
      const tr = document.createElement("tr"), th = document.createElement("th");
      th.scope = "row";
      th.textContent = first + row;
      tr.appendChild(th);
      for (const i of [row * 2 - offset, row * 2 + 1 - offset]) {
        const td = document.createElement("td");
        if (i >= 0 && i < sans.length) {
          const c = document.createElement(o.onPick ? "button" : "span"), mark = (o.marks || {})[i];
          c.textContent = sans[i] + (mark || "");
          if (mark) { c.classList.toggle("bad", ["?", "??"].includes(mark)); c.setAttribute("aria-label", `${sans[i]}, ${MARKS[mark]}`); if (!o.onPick) c.setAttribute("role", "img"); }
          if (o.onPick) c.onclick = () => { o.onPick(i + 1); box.querySelector(".cur").focus({ preventScroll: true }); };
          if (i === o.ply - 1) { cur = c; c.classList.add("cur"); c.setAttribute("aria-current", "true"); }
          td.appendChild(c);
        }
        tr.appendChild(td);
      }
      body.appendChild(tr);
    }
    table.appendChild(body);
    box.replaceChildren(table);
    // scroll inside the box only, never the page
    if (cur) box.scrollTop = cur.closest("tr").offsetTop - box.clientHeight / 2;
  };
})(window.MC);

"use strict";
// Local profile + settings + progress in localStorage. No accounts, no network.
(function (MC) {
  const KEY = "mc_profile_v1";
  const DEFAULT = {
    name: "",
    // motion: true/false = chosen, null = follow the system. threats: the same, null = on for beginners. Sound stays off until the player accepts it
    settings: { theme: "dark", motion: null, voice: false, speech: false, music: false, volume: 60, mentor: true, pieces: "classico", board: "azul", backdrop: "redemoinho", palette: "original", letter: "pixel", tv: false, threats: null },
    intro: null, // {at, exp}: first visit finished
    items: 15, // things wanted per day: 5, 15 or 30 (MC.events)
    day: null, // {d: day, ...counters when it began}: what was done today is the difference
    hits: {}, // day -> true when the daily goal was reached
    test: null, // level test: {r, games: [{b: bot, s: score}], end}
    tower: { run: null, best: 0, score: 0, tops: 0, grade: 1, medals: {} }, // Torre Clássica: the climb going on (MC.tower.newRun), highest floor beaten, best score, times at the top, highest degree open, degree -> medal
    towers: { tatica: { run: null, best: 0, score: 0, tops: 0, grade: 1, medals: {} } }, // the same for the others, once climbed; "semana" also has {week, last}. After a climb, climb = {began, end, n: fights, size, top, floor, score} until its report is closed
    freed: null, // looks whose opening was already announced: "board:feltro"
    cup: null, // campeonato going on or just finished (MC.cup.start)
    pace: Object.fromEntries(["normal", "blitz", "bullet"].map((m) => [m, { n: 0, w: 0, d: 0, l: 0, flag: 0, cups: 0, best: 0 }])), // games by time control: lost on time, campeonatos won, best place
    towerAt: "classica", // the one on the screen
    best: {}, // records by mode: Reflexos, and waves and wins of the Arena
    stats: { puzzlesSolved: 0, puzzlesTried: 0, gamesReviewed: 0, gamesPlayed: 0, visSolved: 0, calcSolved: 0, drills: 0, think: 0, goals: 0, missions: 0, stars: 0, arena: 0 }, // stars: extra goals of the Torre; arena: positions saved, waves and mini boards won; drills: Reflexos; think: Pensar and Faculdade
    lessons: {}, // lesson id -> true when finished
    library: {}, // concept id -> {ok, n, ms, last}: answers that counted
    libLog: [], // {at, ex, ok}, newest first, up to 200
    evid: [], // answers behind the competency scores, oldest first: {at, id, ok, by, d: level, t: themes}; Biblioteca answers need only the id
    seen: {}, // concept id -> true when its example was followed
    wants: [], // {at, r: reason given to Magno, did: the move did it}, newest first, up to 200
    retired: {}, // kind of mistake -> when five games in a row were free of it
    week: null, // {d: Monday, tags: three kinds of mistake to train}
    task: null, // homework: {tag, at}
    machine: null, // {r: level of the machine that follows the player, n: free games that shaped it}
    foes: {}, // opponent -> {w, d, l, last: results for the player, newest first}
    album: [], // best moves in own games: {at, fen, uci, label, foe}, up to 60
    spots: [], // positions of own games to play again: {at, fen, color, kind: revanche | ganha | dificil, foe}, up to 40
    sure: {}, // "certeza" | "acho" | "chute" -> {ok, n}: what was said before the answer
    rep: { w: [], b: [] }, // own repertoire: lines in SAN
    studies: [], // positions kept with notes: {at, fen, text}
    thesis: [], // {at, items: [{fen, text, best}]}
    texts: {}, // text of the Faculdade -> {ok, n, at}
    games: [], // last 200 analysed games, newest first: {at, flag, n, ms, bad, fast, again, phases} and the rest of MC.coach.record
    exams: {}, // course id -> {ok, n, pass, at}: last exam, or the one that passed
    goals: [], // {c: competency, i: goal number, at, done}
    elo: { r: 800, n: 0 }, // training rating and how many results shaped it
    themes: {}, // puzzle theme -> {ok, n}
    minis: {}, // minipartida of the Curso -> true when won
    mended: {}, // days without study that three lessons gave back to the run
    lessonDay: null, // {d: day, n: lessons finished in it}
    puz: { d: "", n: 0 }, // days in a row with a puzzle solved: {d: the last one, n}
    days: {}, // local "YYYY-MM-DD" -> true when something was studied
    backup: null, // {at, xp}: last backup downloaded
    diary: [], // {at: epochMs, text}, newest first
    diag: null, // {at, end, answers}: answers in the format of `evid`, end = 0 while unfinished. {at, areas} is the old 12-question test
    cards: {}, // cards of the Torre already in the hand -> special versions seen: ["brilho"]
    moves: {}, // blow landed in a real game (MC.golpes) -> {n, at, fen: after the first one, san}
    fav: { type: "", xp: {} }, // favourite piece on the board, and what each kind has lived: {n: 40}
    shows: {}, // show of Magno that plays once a day -> last day
    marks: [], // games of the Revisão kept to see again: {label, pgn, whiteName, blackName, user, mode, src}, up to 30
    seenReview: null, // {prev, cur}: pictures of the analysed games at the last two looks at the patterns
    studied: {}, // kind of mistake -> when its lesson was opened from the Revisão
    meta: null, // goal of the Raio-X: {tag, at, done: when reached}
    lines: [], // openings of rivals kept to study: {rival, name, color of the player, moves}, up to 20
    habits: {}, // competency -> answers of the self-report, 0 to 2 or null
  };

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY));
      const p = Object.assign(structuredClone(DEFAULT), saved);
      // the goal used to be XP: light, normal and intense stay what they were
      if (saved && !saved.items) p.items = { 20: 5, 60: 30 }[saved.goal] || 15;
      delete p.goal;
      // profile from before the competencies: its Biblioteca answers are evidence too
      if (saved && !saved.evid) p.evid = p.libLog.map((e) => ({ at: e.at, id: e.ex, ok: e.ok, by: "lib" })).reverse();
      p.settings = Object.assign({}, DEFAULT.settings, p.settings);
      p.stats = Object.assign({}, DEFAULT.stats, p.stats);
      // records of the Torres from when they had eight floors and no degrees
      for (const t of [p.tower, ...Object.values(p.towers)]) if (!t.grade) Object.assign(t, { grade: t.tops ? 2 : 1, medals: {}, best: t.tops ? 6 : Math.min(5, t.best) });
      if (p.cup && p.cup.players.some((x) => x.id !== "voce" && !/^m[1-7]$/.test(x.id))) p.cup = null; // campeonato against the opponents of the Torre, from before the machines
      return p;
    } catch (e) {
      return structuredClone(DEFAULT);
    }
  }

  let data = load();
  const dayKey = (d) => d.toLocaleDateString("en-CA"); // local date as YYYY-MM-DD

  // done after anything that can earn XP
  const gained = () => { P.save(); if (P.onGain) P.onGain(); };
  const counters = () => ({ xp: P.xp(), puzzles: data.stats.puzzlesSolved, study: Object.values(data.library).reduce((t, c) => t + c.ok, 0), games: data.stats.gamesPlayed, drills: data.stats.drills });

  let wiped = false; // nothing may be written back between deleting and reloading
  const P = {
    get: () => data,
    day: () => dayKey(new Date()),
    // what was done since the day began; also called before anything that earns XP, so the day starts on time
    today() {
      const d = dayKey(new Date()), now = counters();
      if (!data.day || data.day.d !== d) { data.day = { d, ...now, missions: data.stats.missions }; P.save(); }
      return Object.fromEntries(Object.keys(now).map((k) => [k, Math.max(0, now[k] - data.day[k])]));
    },
    save() { if (wiped) return false; try { localStorage.setItem(KEY, JSON.stringify(data)); return true; } catch (e) { return false; } },
    set(path, value) {
      const parts = path.split(".");
      let o = data;
      for (let i = 0; i < parts.length - 1; i++) o = o[parts[i]];
      o[parts[parts.length - 1]] = value;
      return P.save();
    },
    bump(statKey, by) {
      P.today();
      data.stats[statKey] = (data.stats[statKey] || 0) + (by || 1);
      if (statKey === "puzzlesSolved") { const d = dayKey(new Date()); if (data.puz.d !== d) data.puz = { d, n: P.puzzleRun() + 1 }; }
      if (statKey === "gamesPlayed") MC.events.add("partida");
      if (["visSolved", "think", "arena"].includes(statKey)) MC.events.add("pensar", { ok: true });
      if (statKey !== "puzzlesTried") data.days[dayKey(new Date())] = true; // opening a puzzle is not studying
      gained();
    },
    finishLesson(id) {
      P.today();
      data.lessons[id] = true;
      data.days[dayKey(new Date())] = true;
      gained();
    },
    // one counted answer in the Biblioteca
    study(id, ex, ok, ms) {
      P.today();
      const s = (data.library[id] = data.library[id] || { ok: 0, n: 0, ms: 0, last: 0 });
      s.n++;
      if (ok) s.ok++;
      s.ms += ms;
      s.last = Date.now();
      data.libLog = [{ at: s.last, ex, ok }, ...data.libLog].slice(0, 200);
      data.days[dayKey(new Date())] = true;
      gained();
    },
    // One answer for the competency scores. Only the first of the day counts for each exercise.
    evidence(e) {
      const at = Date.now(), today = dayKey(new Date(at));
      if (data.evid.some((x) => x.id === e.id && dayKey(new Date(x.at)) === today)) return;
      // shortcut: 2000 answers (about 200 KB); a competency left alone while 2000 others come in loses its oldest ones
      data.evid = [...data.evid, { at, ...e }].slice(-2000);
      data.days[today] = true;
      P.save();
    },
    // analysing the same game again replaces its summary
    // newest first by the day it was played: a game brought from another site may be old
    game(g) { data.games = [g, ...data.games.filter((x) => x.at !== g.at)].sort((a, b) => b.at - a.at).slice(0, 200); P.save(); },
    // one first-try result against an item of known rating
    rate(themes, rating, success) {
      const e = data.elo;
      const k = e.n < 10 ? 60 : e.n < 30 ? 32 : 20; // settle fast, then move slowly
      const expected = 1 / (1 + Math.pow(10, (rating - e.r) / 400));
      e.r = Math.max(100, Math.round(e.r + k * ((success ? 1 : 0) - expected)));
      e.n++;
      const known = new Set(Object.keys(MC.THEMES));
      themes.filter((t) => known.has(t)).forEach((t) => {
        const st = (data.themes[t] = data.themes[t] || { ok: 0, n: 0 });
        st.n++;
        if (success) st.ok++;
      });
      P.save();
    },
    // The run of study days, read from the calendar each time. Every 5th day of it earns a day off (two kept at most), which is
    // spent by itself on a day without study; today may still be pending. {n: study days, off: days off kept, rested: yesterday was one, offs: every day off spent}
    chain(now) {
      const end = new Date(now || Date.now()), today = dayKey(end), first = Object.keys(data.days).sort()[0], out = { n: 0, off: 0, rested: false, offs: [] };
      if (!first) return out;
      for (const d = new Date(first + "T12:00"); dayKey(d) <= today; d.setDate(d.getDate() + 1)) { // noon: away from daylight-saving edges
        const day = dayKey(d);
        if (data.days[day]) { out.n++; if (out.n % 5 === 0) out.off = Math.min(2, out.off + 1); if (day !== today) out.rested = false; }
        else if (data.mended[day]) out.rested = true; // given back: it neither breaks the run nor costs a day off
        else if (day !== today) { out.rested = out.off > 0; if (out.off) { out.off--; out.offs.push(day); } else out.n = 0; }
      }
      return out;
    },
    // days in a row with a puzzle solved, up to today; yesterday still counts, because today has not ended
    puzzleRun(now = Date.now()) {
      const back = new Date(dayKey(new Date(now)) + "T12:00");
      back.setDate(back.getDate() - 1);
      return [dayKey(new Date(now)), dayKey(back)].includes(data.puz.d) ? data.puz.n : 0;
    },
    streak: (now) => P.chain(now).n,
    // the run ends tonight: two days or more, nothing studied today and no day off kept. Returns its length, or 0
    atRisk(now = Date.now()) { const c = P.chain(now); return c.n >= 2 && !c.off && !data.days[dayKey(new Date(now))] ? c.n : 0; },
    // The run that has just ended, if it can still be brought back: three days of study or more, up to three days missed, and
    // nothing brought back in the last 30 days. {n: its length, gap: the days missed} or null
    lost(now = Date.now()) {
      const d = new Date(dayKey(new Date(now)) + "T12:00"), gap = [];
      d.setDate(d.getDate() - 1);
      while (gap.length < 4 && !data.days[dayKey(d)] && !data.mended[dayKey(d)]) { gap.push(dayKey(d)); d.setDate(d.getDate() - 1); }
      if (!gap.length || gap.length > 3 || Object.keys(data.mended).some((k) => now - new Date(k + "T12:00") < 30.5 * 86400000)) return null; // the last day given back is the one before the lessons, at noon
      const n = P.chain(d.getTime()).n;
      return n >= 3 && P.chain(now).n < n ? { n, gap } : null;
    },
    // a lesson of the Curso was finished; the third of the day brings back a run that has just ended. Returns its length then, or 0
    lessonDone(now = Date.now()) {
      const d = dayKey(new Date(now)), n = (data.lessonDay && data.lessonDay.d === d ? data.lessonDay.n : 0) + 1, lost = n === 3 && P.lost(now);
      data.lessonDay = { d, n };
      MC.events.add("licao");
      if (lost) lost.gap.forEach((k) => (data.mended[k] = true));
      gained();
      return lost ? P.streak(now) : 0;
    },
    lessonsToday: (now = Date.now()) => (data.lessonDay && data.lessonDay.d === dayKey(new Date(now)) ? data.lessonDay.n : 0),
    streakText() {
      const { n, off, rested } = P.chain(), days = (k) => `${k} dia${k > 1 ? "s" : ""}`;
      if (!n) return "Estude hoje para começar uma sequência";
      return `Sequência de ${days(n)} de estudo` + (rested ? ". Ontem foi folga" : "") + (off ? `. ${off} folga${off > 1 ? "s" : ""} guardada${off > 1 ? "s" : ""}` : "");
    },
    // derived, so it can never disagree with the stats
    xp() {
      const s = data.stats;
      return Object.keys(data.lessons).length * 20 + s.puzzlesSolved * 10 + s.calcSolved * 15 +
        s.visSolved * 5 + s.gamesPlayed * 10 + s.gamesReviewed * 30 + (s.drills + s.think) * 3 + s.goals * 25 + s.missions * 15 + (s.stars + s.arena) * 5 + Object.values(data.library).reduce((t, c) => t + c.ok * 5, 0);
    },
    level: (xp) => Math.floor(Math.sqrt(xp / 50)) + 1, // level L starts at 50·(L-1)² XP
    // another tab saved: its numbers are the good ones, and what this one kept in memory is old
    reload() { if (wiped) return; data = load(); applyTheme(); },
    wipe() { wiped = true; },
    wiped: () => wiped,
    // worth a backup: 200 XP not saved anywhere else, and two weeks since the last one
    unsaved(now = Date.now()) { const b = data.backup; return P.xp() - (b ? b.xp : 0) >= 200 && (!b || now - b.at >= 14 * 86400000); },
    // the diary, the name and the preferences are not progress: they survive
    reset() { data = Object.assign(structuredClone(DEFAULT), { diary: data.diary, studies: data.studies, thesis: data.thesis, rep: data.rep, intro: data.intro, name: data.name, settings: data.settings, items: data.items }); P.save(); applyTheme(); },
  };

  function applyTheme() {
    document.documentElement.setAttribute("data-theme", data.settings.theme === "light" && data.settings.palette === "original" ? "light" : "dark"); // the other palettes are dark
  }
  P.applyTheme = applyTheme;
  P.toggleTheme = function () {
    data.settings.theme = document.documentElement.getAttribute("data-theme") === "light" ? "dark" : "light";
    data.settings.palette = "original";
    P.save();
    applyTheme();
    return data.settings.theme;
  };

  // puzzle rating -> level 1 to 5; positions from the user's own games have no rating
  MC.pickOne = (list) => list[(Math.random() * list.length) | 0];
  // puzzles close to the training rating; the net widens until there is a choice
  MC.nearMe = function (list) {
    for (let w = 150; ; w += 150) { const near = list.filter((p) => Math.abs(p.rating - data.elo.r) <= w); if (near.length >= 12 || w > 3000) return near; }
  };
  MC.ratingLevel = (r) => (!r ? 3 : r < 800 ? 1 : r < 1000 ? 2 : r < 1300 ? 3 : r < 1700 ? 4 : 5);
  MC.profile = P;
})(window.MC);

"use strict";
// Spaced repetition by half-life + mistake-puzzle store, in localStorage.
(function (MC) {
  const SRS_KEY = "mc_srs_v1";       // ids "riv:<position>" are the lines against rivals.
  // id -> {h: half-life in days, at: last answer, due: when it enters the review, seen, first: right at the first try, miss: when it was last missed (gone once recovered), won: a miss was recovered}
  const MIS_KEY = "mc_mistakes_v1";  // array of generated puzzles
  const DAY = 86400000, MIN = .5, NEW = 1.5; // the first right answer makes it 3 days, and it comes back the next day
  const KEEP = .8, WAIT = Math.log2(1 / KEEP); // below this chance of remembering it is reviewed: after this part of a half-life
  const MAX = 90 / WAIT; // never more than 90 days away
  const OLD = [0, 1, 3, 7, 16, 35, 90]; // days of the boxes used until v1.8.0-beta.3

  function read(k, def) { try { return JSON.parse(localStorage.getItem(k)) || def; } catch (e) { return def; } }
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  const day = (at) => new Date(at).toLocaleDateString("en-CA");
  // a record with a box becomes one with a half-life. Its date stays; what is not written is known only as far as the box tells
  function upgrade(st) {
    if (!st.box) return st;
    const { box, ...rest } = st, days = OLD[Math.min(OLD.length, box) - 1], first = st.first ?? (box === st.seen + 1 ? true : box === 1 && st.seen === 1 ? false : undefined), miss = st.miss || (box === 1 ? 1 : 0);
    if (first !== undefined) rest.first = first;
    if (miss) rest.miss = miss;
    return { ...rest, h: Math.max(MIN, days / WAIT), at: box === 1 ? miss : Math.max(0, st.due - days * DAY) };
  }
  const all = () => Object.fromEntries(Object.entries(read(SRS_KEY, {})).map(([id, st]) => [id, upgrade(st)]));
  // chance of remembering now: half after one half-life
  const chance = (st, now = Date.now()) => 2 ** (-Math.max(0, now - st.at) / DAY / st.h);
  // in the review of the day. `due` is kinder to a miss: it can be tried again at once in the lists of mistakes, but in the review it waits some hours
  const ready = (st, now = Date.now()) => now - st.at >= st.h * WAIT * DAY - 1000;
  const kindOf = (id) => (id.startsWith("lib:") ? "lib" : id.startsWith("mis_") ? "game" : id.startsWith("rep:") ? "rep" : id.startsWith("riv:") ? "rival" : "puzzle");

  const S = {
    MIN, MAX, EXTRA: 24, // half-life where extra practice starts
    upgrade, chance, ready, all,
    firm: (st) => !!st && st.h >= 4 * NEW, // right twice in a row
    // drop every record whose id starts with the prefix
    forget(prefix) { write(SRS_KEY, Object.fromEntries(Object.entries(all()).filter(([id]) => !id.startsWith(prefix)))); },
    state(id) { return all()[id] || null; },

    // success = solved with no hint or miss: the half-life doubles. A miss halves it, and the item can be tried again at once among the mistakes
    // from = half-life where a new id starts: extra practice that goes well comes back only much later
    record(id, success, from = NEW) {
      const list = all(), old = list[id], now = Date.now(), h = Math.min(MAX, Math.max(MIN, (old ? old.h : from) * (success ? 2 : .5)));
      // right on the day of the mistake may be memory: it is recovered on another day
      const was = (old && old.miss) || 0, miss = !success ? now : was && day(was) === day(now) ? was : 0;
      const st = (list[id] = { h, at: now, due: success ? now + h * WAIT * DAY : now, seen: ((old && old.seen) || 0) + 1 }), first = old ? old.first : success;
      if (first !== undefined) st.first = first;
      if (miss) st.miss = miss === now && success ? now - 1 : miss; // missed and right in the same instant: the last answer is the right one
      if (old && old.past) st.past = true;
      if ((old && old.won) || (was && !miss)) st.won = true;
      write(SRS_KEY, list);
      MC.events.add(kindOf(id), { id, ok: success, ...(old ? { r: true } : {}) });
      return st;
    },

    // from a pool [{id,...}], return those due now, then the never seen. onlySeen = the review of the day, without them
    dueQueue(pool, onlySeen) {
      const list = all(), now = Date.now();
      const neu = [], due = [];
      pool.forEach((p) => {
        const st = list[p.id];
        if (!st) neu.push(p);
        else if (onlySeen ? ready(st, now) : st.due <= now) due.push(p);
      });
      due.sort((a, b) => chance(list[a.id], now) - chance(list[b.id], now) || list[a.id].due - list[b.id].due); // the closest to forgotten first
      return onlySeen ? due : due.concat(neu);
    },

    // what was done of one kind ("lib", "game" or "puzzle"). known = still has its content here, so it can be reviewed
    tally(kind, known = () => true) {
      const t = { n: 0, tried: 0, ok: 0, errors: 0, due: 0, won: 0 }, now = Date.now(); // tried = first try known
      Object.entries(all()).filter(([id]) => kindOf(id) === kind).forEach(([id, st]) => {
        t.n++;
        if (st.first !== undefined) t.tried++;
        if (st.first) t.ok++;
        if (st.miss && known(id)) { t.errors++; if (st.due <= now) t.due++; }
        else if (st.won) t.won++;
      });
      return t;
    },
    // of a pool, the missed ones whose review is due, oldest first
    errors(pool, key = (p) => p.id) {
      const list = all(), now = Date.now(), st = (p) => list[key(p)];
      return pool.filter((p) => st(p) && st(p).miss && st(p).due <= now).sort((a, b) => st(a).due - st(b).due);
    },

    // a position of long ago that was solved now: it is not offered again
    past(id) { const list = all(); list[id].past = true; write(SRS_KEY, list); },

    // mistakes
    mistakes() { return read(MIS_KEY, []); },
    addMistake(p) {
      const arr = read(MIS_KEY, []);
      if (arr.some((x) => x.fen === p.fen)) return;
      arr.unshift(p);
      write(MIS_KEY, arr.slice(0, 200));
    },
    // a mistake or blunder becomes a "find the best move" puzzle
    // more = {at, tag, played, reply, concept}: when it happened, what was played and why it was bad
    addGameMistake(fen, best, more) {
      const p = { id: "mis_" + fen, fen, solution: [best], themes: ["meusErros"], theme: "meusErros", rating: null, ...more };
      S.addMistake(p);
      return p;
    },
    clearMistakes() { write(MIS_KEY, []); },
  };
  // Until v1.5.0 the id had only the start of the position, and two mistakes could share one record: each takes a copy of it
  const kept = S.mistakes(), old = kept.filter((m) => m.id !== "mis_" + m.fen);
  if (old.length) {
    const all = S.all();
    old.forEach((m) => { if (all[m.id]) all["mis_" + m.fen] = all[m.id]; });
    old.forEach((m) => { delete all[m.id]; m.id = "mis_" + m.fen; });
    write(SRS_KEY, all);
    write(MIS_KEY, kept);
  }
  MC.srs = S;
})(window.MC);

"use strict";
// What was done, one line for each thing, oldest first. The goal of the day and the habit figures are read from here. No screen code.
(function (MC) {
  const KEY = "mc_events_v1", DAY = 86400000, MAX = 3000; // shortcut: 3000 lines (about 200 KB), some two months of heavy use; the calendar keeps every day in the profile
  const KINDS = ["lib", "puzzle", "game", "rep", "rival", "pensar", "partida", "licao"]; // the first five are the kinds of the spaced review
  const WEIGHT = { partida: 5, licao: 0 }; // a whole game is worth five items; a lesson is already counted by its exercises
  const REST = 30 * 60000; // half an hour without doing anything: another visit
  const read = () => { try { const l = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
  const key = (at) => new Date(at).toLocaleDateString("en-CA");
  const shift = (day, n) => { const d = new Date(day + "T12:00"); d.setDate(d.getDate() + n); return key(d); }; // noon: away from daylight-saving edges

  const E = {
    KEY, KINDS, GOALS: [5, 15, 30],
    all: read,
    // {at, k: kind, id, ok, r: it had been seen before, so it was a review}
    add(k, more = {}) {
      if (MC.profile.wiped()) return;
      const list = read(), last = list[list.length - 1], at = Date.now(), twin = last && at - last.at < 1000 && (k === "pensar") !== (last.k === "pensar");
      if (twin && k === "pensar") return; // the same answer, which the spaced review has just written
      if (twin && !["partida", "licao"].includes(k)) list.pop();
      list.push({ at, k, ...more });
      try { localStorage.setItem(KEY, JSON.stringify(list.slice(-MAX))); } catch (e) {} // full storage: the profile still counts
    },
    clear() { try { localStorage.removeItem(KEY); } catch (e) {} },

    // items done today
    today(now = Date.now()) { const d = key(now); return read().filter((e) => key(e.at) === d).reduce((t, e) => t + (WEIGHT[e.k] ?? 1), 0); },
    // answers of reviews since a moment: {ok, n}
    reviews(since) { const l = read().filter((e) => e.r && e.at >= since); return { ok: l.filter((e) => e.ok).length, n: l.length }; },

    // Does the player come back, and remember? All of it from this device.
    // back[1 | 7 | 30] = {ok, n}: of the study days old enough to tell, after how many there was study again within that many days
    habit(now = Date.now()) {
      const studied = MC.profile.get().days, today = key(now), days = Object.keys(studied).filter((d) => d <= today).sort(), list = read(), starts = [];
      const back = Object.fromEntries([1, 7, 30].map((n) => {
        const told = days.map((d, i) => ({ came: !!days[i + 1] && days[i + 1] <= shift(d, n), over: shift(d, n) < today })).filter((x) => x.came || x.over);
        return [n, { ok: told.filter((x) => x.came).length, n: told.length }];
      }));
      list.forEach((e, i) => { if (!i || e.at - list[i - 1].at > REST) starts.push(e.at); });
      const week = starts.filter((at) => now - at < 7 * DAY).length, before = starts.filter((at) => now - at >= 7 * DAY && now - at < 28 * DAY).length, old = list.length ? Math.min(3, Math.floor((now - list[0].at) / (7 * DAY))) : 0;
      return { back, reviews: E.reviews(now - 30 * DAY), week, usual: old ? before / old : null }; // usual: visits a week in up to three weeks before this one
    },
  };
  MC.events = E;
})(window.MC);

"use strict";
// The rules behind the teacher: opponents, why a move was bad, summary of a game, level test, endgame goals. No screen code here.
(function (MC) {
  const NAME = { p: "o peão", n: "o cavalo", b: "o bispo", r: "a torre", q: "a dama", k: "o rei" };
  const at = (sq) => [MC.FILES.indexOf(sq[0]), +sq[1] - 1];
  const parts = (uci) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || "q" });
  const pick = (a, rnd) => a[Math.floor(rnd() * a.length)];

  // `casual` = chance of a move played without thinking; `temp` = how much worse a thought move may be, in centipawns.
  // `r` is the rating inside this site: it orders the opponents and estimates the player. It is not measured against real players.
  const BOTS = [
    { id: "pingo", name: "Pingo", r: 100, casual: .6, temp: 300, depth: 1, bio: "Achou o tabuleiro bonito e sentou." },
    { id: "trote", name: "Trote", r: 250, casual: .4, temp: 220, depth: 2, bio: "Perdeu a ferradura e o horário. A pose, nunca." },
    { id: "faisca", name: "Faísca", r: 400, casual: .27, temp: 160, depth: 2, bio: "Toma um café antes do café." },
    { id: "bento", name: "Bento", r: 600, casual: .17, temp: 120, depth: 3, bio: "Diz que joga há trinta anos. Não diz como." },
    { id: "iris", name: "Íris", r: 800, casual: .1, temp: 90, depth: 4, bio: "Viu você chegar antes de você decidir vir." },
    { id: "regua", name: "Régua", r: 1000, casual: .05, temp: 60, depth: 5, bio: "Alinha as peças antes de começar. E durante. E depois." },
    { id: "sombra", name: "Sombra", r: 1250, casual: .02, temp: 40, depth: 7, bio: "Ninguém se lembra de ter convidado." },
    { id: "muralha", name: "Muralha", r: 1500, casual: 0, temp: 25, depth: 9, bio: "Tentaram puxar conversa. Ela ganhou a conversa." },
  ];

  // The machine that follows the player: any level from 50 to 2000, between the strengths of the list above and a little beyond.
  // It has no name or face of its own: those opponents live in the Torre only.
  const LADDER = [...BOTS.map(({ r, casual, temp, depth }) => ({ r, casual, temp, depth })), { r: 2000, casual: 0, temp: 5, depth: 14 }];
  function machine(level, id = "maquina") {
    const r = Math.round(Math.min(2000, Math.max(50, level))), hi = LADDER.find((x) => x.r >= r), lo = [...LADDER].reverse().find((x) => x.r <= r) || hi;
    const k = hi === lo ? 0 : (r - lo.r) / (hi.r - lo.r), mix = (key) => lo[key] + k * (hi[key] - lo[key]);
    return { id, name: "Máquina", r, casual: mix("casual"), temp: mix("temp"), depth: Math.round(mix("depth")) };
  }

  // ---------- why a move was bad ----------
  // Squares holding enemy pieces that the piece on `sq` attacks.
  function targets(map, sq, color) {
    const [f, r] = at(sq);
    return Object.keys(map).filter((s) => map[s].color !== color && MC.attackers(map, ...at(s), color).some((a) => a.f === f && a.r === r));
  }
  // a target counts when it is worth more than the attacker, or has no defender
  const worth = (map, hit, piece) => hit.filter((s) => MC.VALUE[map[s].type] > MC.VALUE[piece] || !MC.attackers(map, ...at(s), map[s].color).length);
  // nothing can take the piece on `sq`, except a king that would be in check there
  const safe = (map, sq, color) => !MC.attackers(map, ...at(sq), color === "w" ? "b" : "w").some((a) => a.type !== "k" || !MC.attackers(map, ...at(sq), color).length);

  const LINES = { b: [[1, 1], [1, -1], [-1, 1], [-1, -1]], r: [[1, 0], [-1, 0], [0, 1], [0, -1]] };
  LINES.q = [...LINES.b, ...LINES.r];
  // pairs of enemy pieces, one behind the other, on the lines of the piece on `sq`
  function pairs(map, sq, type, color) {
    return (LINES[type] || []).map(([df, dr]) => {
      const seen = [];
      for (let [f, r] = at(sq), i = 1; i < 8 && seen.length < 2; i++) {
        const x = f + df * i, y = r + dr * i;
        if (x < 0 || x > 7 || y < 0 || y > 7) break;
        const s = MC.FILES[x] + (y + 1);
        if (map[s]) seen.push(s);
      }
      return seen;
    }).filter((p) => p.length === 2 && p.every((s) => map[s].color !== color));
  }
  // tactical ideas that a move creates: garfo, cravada, espeto, descoberto, corredor. mv = move of chess.js
  function motifs(fen, mv) {
    const g = new Chess(fen), old = MC.pieceMap(fen), out = [], me = mv.color;
    g.move(mv);
    const map = MC.pieceMap(g.fen()), type = map[mv.to].type, V = (s) => MC.VALUE[map[s].type], king = Object.keys(map).find((s) => map[s].type === "k" && map[s].color !== me);
    if (safe(map, mv.to, me)) {
      if (worth(map, targets(map, mv.to, me), type).filter((s) => V(s) > 1).length > 1) out.push("garfo");
      const before = pairs(old, mv.from, type, me).map((p) => p.join()); // moving along the same line creates nothing new
      for (const [a, b] of pairs(map, mv.to, type, me)) {
        if (before.includes(a + "," + b) || V(a) < 3) continue;
        if (V(b) > V(a) && V(b) > MC.VALUE[type]) out.push("cravada");
        else if (V(a) > V(b) && V(b) >= 3 && V(a) > MC.VALUE[type]) out.push("espeto");
      }
    }
    if (!/^O/.test(mv.san) && Object.keys(map).some((s) => {
      if (s === mv.to || map[s].color !== me || !LINES[map[s].type]) return false;
      const was = targets(old, s, me);
      return worth(map, targets(map, s, me).filter((t) => t !== mv.to && !was.includes(t)), map[s].type).some((t) => V(t) >= 3);
    })) out.push("descoberto");
    if (g.in_check() && "rq".includes(type) && king[1] === (me === "w" ? "8" : "1") && mv.to[1] === king[1]) out.push("corredor");
    return [...new Set(out)];
  }
  // How much an opponent of the Torre likes a move, in centipawns. likes = weights by idea (motifs), by piece moved (p n b r q k), or:
  // captura, troca (equal values), xeque, rei (lands near the king), oferta (may be taken at a loss), centro, espaco (beyond the middle), calmo (no capture, no check),
  // roque, final (queens off: king and pawns), solta (attacks something it can win), cerca (attacks the queen)
  function taste(fen, uci, likes) {
    const g = new Chess(fen), mv = g.move(parts(uci));
    if (!mv) return 0;
    const map = MC.pieceMap(g.fen()), king = at(Object.keys(map).find((s) => map[s].type === "k" && map[s].color !== mv.color)), [f, r] = at(mv.to);
    const found = motifs(fen, mv);
    if (mv.captured) found.push("captura");
    if (g.in_check()) found.push("xeque");
    if (mv.piece !== "k" && Math.max(Math.abs(king[0] - f), Math.abs(king[1] - r)) <= 2) found.push("rei");
    if (MC.VALUE[mv.piece] - (mv.captured ? MC.VALUE[mv.captured] : 0) >= 2 && MC.attackers(map, f, r, g.turn()).length) found.push("oferta");
    found.push(mv.piece);
    if (CENTRE.includes(mv.to)) found.push("centro");
    if (!mv.captured && (mv.color === "w" ? r > 3 : r < 4)) found.push("espaco");
    if (mv.captured && MC.VALUE[mv.captured] === MC.VALUE[mv.piece]) found.push("troca");
    if (!mv.captured && !g.in_check()) found.push("calmo");
    if (/^O/.test(mv.san)) found.push("roque");
    if ("kp".includes(mv.piece) && !Object.values(map).some((p) => p.type === "q")) found.push("final");
    if (likes.solta || likes.cerca) {
      const hit = targets(map, mv.to, mv.color);
      if (hit.some((s) => map[s].type === "q")) found.push("cerca");
      if (worth(map, hit, mv.piece).some((s) => map[s].type !== "k")) found.push("solta");
    }
    return found.reduce((t, k) => t + (likes[k] || 0), 0);
  }

  // What the side to move wins with this move: {tag, text, concept}, or null when nothing concrete is seen.
  function gain(fen, uci) {
    const g = new Chess(fen), victim = g.get(uci.slice(2, 4)), mv = g.move(parts(uci));
    if (!mv) return null;
    const map = MC.pieceMap(g.fen());
    if (g.in_checkmate()) return { tag: "mate", text: `${mv.san} é xeque-mate`, concept: "seguranca-rei" };
    if (mv.promotion) return { tag: "promocao", text: `${mv.san} promove um peão`, concept: "promocao" };
    if (victim) {
      const back = MC.attackers(map, ...at(mv.to), g.turn()).length > 0;
      if (!back || MC.VALUE[victim.type] > MC.VALUE[mv.piece]) return { tag: "indefesa", text: `${mv.san} ganha ${NAME[victim.type]} em ${mv.to}`, concept: "peca-indefesa" };
    }
    const hit = targets(map, mv.to, mv.color), king = Object.keys(map).find((s) => map[s].type === "k" && map[s].color !== mv.color);
    if (g.in_check() && !hit.includes(king)) return { tag: "descoberto", text: `${mv.san} abre um xeque descoberto`, concept: "ataque-descoberto" };
    const real = worth(map, hit, mv.piece);
    if (safe(map, mv.to, mv.color) && real.length > 1) return { tag: "garfo", text: `${mv.san} ataca ${real.map((s) => NAME[map[s].type]).join(" e ")} ao mesmo tempo`, concept: "garfo" };
    return null;
  }

  const CENTRE = ["d4", "e4", "d5", "e5"];
  // What a move is good for, in words that follow "porque": the reasons seen on the board, the strongest first
  function motives(fen, uci) {
    const g = new Chess(fen), hung = MC.hangingSquares(fen), mv = g.move(parts(uci));
    if (!mv) return [];
    const me = mv.color, now = g.fen(), map = MC.pieceMap(now), still = MC.hangingSquares(now), ply = (+fen.split(" ")[5] - 1) * 2, out = [];
    const won = gain(fen, uci), loose = (list, sq) => list.some((h) => h.square === sq && h.color === me), real = safe(map, mv.to, me);
    if (won) out.push(won.text.replace(mv.san + " ", ""));
    if (loose(hung, mv.from) && !loose(still, mv.to)) out.push(`tira ${NAME[mv.piece]} do perigo`);
    const saved = hung.find((h) => h.color === me && h.square !== mv.from && map[h.square] && map[h.square].color === me && !loose(still, h.square));
    if (saved) out.push(`protege ${NAME[map[saved.square].type]} em ${saved.square}`);
    if (/^O/.test(mv.san)) out.push("põe o rei em segurança e traz a torre para o jogo");
    const seen = motifs(fen, mv);
    for (const [k, t] of [["cravada", "crava uma peça do adversário"], ["espeto", "ataca duas peças na mesma linha"], ["descoberto", "abre o ataque de outra peça"]]) if (seen.includes(k) && !won) out.push(t);
    if (!won && real) { const hit = worth(map, targets(map, mv.to, me), mv.piece).find((s) => map[s].type !== "k" && (map[s].type !== "p" || !out.length)); if (hit) out.push(`ataca ${NAME[map[hit].type]} em ${hit}`); }
    if (!won && mv.captured) out.push(`troca ${NAME[mv.piece]} pel${mv.captured === mv.piece ? NAME[mv.piece][0] + " do adversário" : NAME[mv.captured]}`);
    if (!won && g.in_check()) out.push("dá xeque e obriga uma resposta");
    const home = me === "w" ? "1" : "8";
    if ("nb".includes(mv.piece) && mv.from[1] === home && mv.to[1] !== home) out.push(`põe ${NAME[mv.piece]} em jogo`);
    if (mv.piece === "p" && CENTRE.includes(mv.to) && ply < 24) out.push("disputa o centro");
    if (mv.piece === "r" && mv.from[0] !== mv.to[0] && !Object.keys(map).some((s) => s[0] === mv.to[0] && map[s].type === "p" && map[s].color === me)) out.push("dá uma coluna aberta à torre");
    if (mv.piece === "p" && !Object.keys(map).some((s) => map[s].type === "p" && map[s].color !== me && Math.abs(at(s)[0] - at(mv.to)[0]) < 2 && (me === "w" ? s[1] > mv.to[1] : s[1] < mv.to[1]))) out.push("empurra um peão que ninguém mais barra com peões");
    if (mv.piece === "k" && !/^O/.test(mv.san) && MC.phaseOf(fen, ply) === "final") out.push("traz o rei para ajudar");
    return out;
  }
  const idea = (fen, uci) => motives(fen, uci).slice(0, 2).join(" e "); // "" when nothing on the board shows it
  // the move Magno would play, and why
  function suggest(fen, uci) {
    const san = MC.sanOf(fen, uci), why = idea(fen, uci);
    return why ? `Eu jogaria ${san}, porque ${why}.` : `Eu jogaria ${san}. Não ganha nada na hora: compare onde as suas peças ficam depois de cada lance.`;
  }
  // What the player says they wanted, and whether the move did it: x = {before, mv, after}
  const REASONS = [
    { id: "material", label: "Ganhar uma peça", did: (x) => !!x.mv.captured || x.hit.length > 0, yes: "A ideia existe mesmo na posição. O que faltou foi olhar a resposta.", no: "Só que esse lance não captura nem ameaça peça alguma sem defesa. A intenção não chegou ao tabuleiro." },
    { id: "ataque", label: "Atacar o rei", did: (x) => x.near, yes: "A direção está certa. Mas ataque só funciona se o resto da posição aguenta.", no: "Só que esse lance não chega perto do rei. Conte quantas peças suas miram nele antes de atacar." },
    { id: "defesa", label: "Me defender", did: (x) => MC.hangingSquares(x.before).some((h) => h.color === x.mv.color), yes: "Havia mesmo algo em perigo, bom olho. Faltou escolher a defesa certa.", no: "Não havia peça sua em perigo. Dava para usar esse lance em outra coisa." },
    { id: "plano", label: "Melhorar uma peça", did: () => true, yes: "É um bom plano para posição calma. Aqui havia algo mais urgente." },
    { id: "nada", label: "Não sei dizer", did: () => true, yes: "Tudo bem, e é bom saber disso. Antes de soltar a peça, olhe os xeques, as capturas e as ameaças do adversário." },
  ];

  // what the reasons look at
  function sight({ before, mv, after }) {
    const map = MC.pieceMap(after), king = at(Object.keys(map).find((s) => map[s].type === "k" && map[s].color !== mv.color)), [f, r] = at(mv.to);
    const near = new Chess(after).in_check() || (mv.piece !== "k" && Math.max(Math.abs(king[0] - f), Math.abs(king[1] - r)) <= 2);
    return { before, mv, after, near, hit: worth(map, targets(map, mv.to, mv.color), mv.piece) };
  }

  // ---------- positions with a goal ----------
  const GOALS = [
    { id: "g-dama", name: "Dar mate com a dama", fen: "4k3/8/8/8/8/8/8/3QK3 w - - 0 1", type: "mate", n: 15, concept: "mate-dama" },
    { id: "g-torre", name: "Dar mate com a torre", fen: "4k3/8/8/8/8/8/8/R3K3 w - - 0 1", type: "mate", n: 25, concept: "mate-torre" },
    { id: "g-duas-torres", name: "Dar mate em escada", fen: "4k3/8/8/8/8/8/8/RR2K3 w - - 0 1", type: "mate", n: 12, concept: "corredor" },
    { id: "g-promover", name: "Levar o peão até a dama", fen: "4k3/8/4K3/4P3/8/8/8/8 w - - 0 1", type: "promo", n: 12, concept: "rei-peoes" },
    { id: "g-lucena", name: "Vencer com torre e peão (Lucena)", fen: "1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1", type: "promo", n: 20, concept: "lucena" },
    { id: "g-oposicao", name: "Segurar o empate com a oposição", fen: "4k3/8/8/4K3/4P3/8/8/8 b - - 0 1", type: "draw", n: 15, concept: "oposicao" },
    { id: "g-philidor", name: "Segurar o empate com a torre (Philidor)", fen: "4k3/7R/r7/3KP3/8/8/8/8 b - - 0 1", type: "draw", n: 15, concept: "philidor" },
  ];

  // Minipartidas: one for each course, against the machine at full strength. win = points to be ahead of the start after n moves.
  // Stockfish against itself reached every one of these goals (tools/minipartidas.js)
  const MINIS = [
    { id: "m-regras", course: "regras", name: "Capture os peões", fen: "4k3/pp3p2/8/8/8/8/8/R2QK3 w - - 0 1", type: "material", n: 8, win: 3, concept: "valor" },
    { id: "m-rei-e-mate", course: "rei-e-mate", name: "Mate com dama e torre", fen: "4k3/8/8/8/8/8/8/Q5KR w - - 0 1", type: "mate", n: 10, concept: "corredor" },
    { id: "m-principios", course: "principios", name: "Saia bem e roque", fen: "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3", type: "castle", n: 8, concept: "roque" },
    { id: "m-tatica-um", course: "tatica-um", name: "Ache o golpe e guarde o ganho", fen: "r5r1/3k1b2/p1p4p/3p1N2/5P2/4R2P/PPP2bPK/1R6 w - - 1 34", type: "material", n: 6, win: 3, concept: "garfo" },
    { id: "m-mates", course: "mates", name: "Feche a rede de mate", fen: "r3r1k1/pp5p/1q1ppp1B/8/3pP3/1P1P4/P1P3PP/R2Q2K1 w - - 0 18", type: "mate", n: 4, concept: "xeque-mate" },
    { id: "m-tatica-dois", course: "tatica-dois", name: "Tire o defensor", fen: "4r1k1/3nq3/6p1/1p2PQ2/1PpBP3/2P4P/6P1/6K1 w - - 0 36", type: "material", n: 6, win: 3, concept: "desvio" },
    { id: "m-finais-um", course: "finais-um", name: "Leve o rei e promova", fen: "8/8/3k4/8/3K4/8/4P3/8 w - - 0 1", type: "promo", n: 25, concept: "oposicao" },
    { id: "m-aberturas-um", course: "aberturas-um", name: "Saia da abertura com o rei seguro", fen: "rnbqkb1r/ppp2ppp/4pn2/3p4/2PP4/2N5/PP2PPPP/R1BQKBNR w KQkq - 2 4", type: "castle", n: 12, concept: "desenvolvimento" },
    { id: "m-peoes", course: "peoes", name: "Corra com o peão passado", fen: "6k1/5ppp/8/P7/8/8/5PPP/6K1 w - - 0 1", type: "promo", n: 8, concept: "passado" },
    { id: "m-centro-pecas", course: "centro-pecas", name: "Prenda a peça sem saída", fen: "3r2r1/2kbq2p/Q4p1B/np2p3/8/2P2N2/PP3PPP/R3R2K b - - 0 22", type: "material", n: 6, win: 3, concept: "peca-presa" },
    { id: "m-aberturas-dois", course: "aberturas-dois", name: "Siciliana: desenvolva e roque", fen: "rnbqkb1r/1p2pppp/p2p1n2/8/3NP3/2N5/PPP2PPP/R1BQKB1R w KQkq - 0 6", type: "castle", n: 12, concept: "siciliana" },
    { id: "m-combinacoes", course: "combinacoes", name: "Sacrifique e dê mate", fen: "4r2k/pp3prp/5Q2/2pP1P2/8/1P3R2/P1P1q1PP/6RK b - - 6 24", type: "mate", n: 6, concept: "sacrificio" },
    { id: "m-planos", course: "planos", name: "Ganhe material e mantenha", fen: "4r2k/pp1q2pp/2p3p1/4B3/3P1n2/8/PP2QPPP/4R1K1 w - - 10 28", type: "material", n: 6, win: 3, concept: "simplificacao" },
    { id: "m-ataque-defesa", course: "ataque-defesa", name: "Conclua o ataque ao rei", fen: "r4r2/1pq2pk1/p2p1nb1/4p1Q1/4n2N/1BP5/P1P2PPP/R4RK1 w - - 11 23", type: "mate", n: 6, concept: "ataque-rei" },
    { id: "m-finais-dois", course: "finais-dois", name: "Decida o final de torres", fen: "8/p5p1/1p1r4/4k1KP/8/8/P7/6R1 w - - 2 45", type: "material", n: 8, win: 3, concept: "espeto" },
    { id: "m-competidor", course: "competidor", name: "Pense antes do lance óbvio", fen: "r4rk1/1b3p2/pq1p2p1/1p1Pp2Q/4R3/P7/1PP2PPP/R5K1 w - - 0 20", type: "material", n: 6, win: 3, concept: "comparar-candidatos" },
  ];
  const points = (fen, me) => Object.values(MC.pieceMap(fen)).reduce((t, p) => t + (p.color === me ? 1 : -1) * ({ p: 1, n: 3, b: 3, r: 5, q: 9 }[p.type] || 0), 0);

  const T = {
    BOTS, GOALS, MINIS, mini: (course) => MINIS.find((m) => m.course === course), goal: (id) => [...GOALS, ...MINIS].find((g) => g.id === id) || null, NAME, targets, motifs, gain, motives, idea, suggest, REASONS,
    // did the move do what the player said it was for?
    didIt(reason, x) { return REASONS.find((q) => q.id === reason).did(sight(x)); },
    // a question that leads to the move without telling it
    question(fen, uci) {
      const g = new Chess(fen), hung = MC.hangingSquares(fen), mv = g.move(parts(uci)), me = mv.color, won = gain(fen, uci), seen = motifs(fen, mv);
      if (won && won.tag === "mate") return "O rei dele tem para onde fugir? Procure o xeque que não deixa resposta.";
      if (won && won.tag === "promocao") return "Falta quanto para algum peão seu virar dama?";
      if (won && won.tag === "indefesa") return "Qual peça dele está com menos defesa do que ataque?";
      if (won && won.tag === "garfo") return "Existe uma casa de onde uma peça sua ataca duas ao mesmo tempo?";
      if (won || seen.includes("descoberto")) return "O que aparece na linha quando uma peça sua sai da frente?";
      if (seen.includes("cravada") || seen.includes("espeto")) return "Há duas peças dele na mesma linha, coluna ou diagonal?";
      if (hung.some((h) => h.color === me)) return "O que ele quer capturar no próximo lance?";
      if (g.in_check()) return "Que xeque obriga uma resposta que ajuda você?";
      if (/^O/.test(mv.san)) return "O seu rei está seguro onde está?";
      if (mv.captured) return "Alguma troca deixa você com as melhores peças?";
      return mv.piece === "p" ? "Que peão abre caminho para as suas peças?" : "Qual é a sua peça que trabalha menos? Onde ela faria mais?";
    },
    // Magno's lesson on a bad move, after hearing the reason: was it there, what goes wrong, what he would play and why
    lesson(reason, { before, mv, after, best, reply }) {
      const x = sight({ before, mv, after }), z = REASONS.find((q) => q.id === reason);
      const why = T.why(before, best, after, reply), then = reply && idea(after, reply);
      const wrong = why.tag === "chance" ? `${mv.san} deixa passar uma chance.` : why.tag === "plano" ? (then ? `Depois de ${mv.san}, o adversário tem ${MC.sanOf(after, reply)}, que ${then}.` : `Depois de ${mv.san}, a sua posição piora aos poucos.`) : `O problema: ${why.text[0].toLowerCase()}${why.text.slice(1)}`;
      return `${z.did(x) ? z.yes : z.no} ${wrong} ${suggest(before, best)}`;
    },
    bot: (id) => BOTS.find((b) => b.id === id),
    machine,
    // where the machine starts: the level test, or what the player said on arrival
    level: (p) => (p.machine ? p.machine.r : p.test ? p.test.r : T.START[(p.intro || {}).exp] || 250),
    // after a free game. Big steps in the first five, smaller later; a win with help does not make it stronger
    adapt(p, res, helped) {
      const r = T.level(p), n = p.machine ? p.machine.n : 0, step = n < 5 ? 100 : n < 15 ? 50 : 30;
      return { r: Math.min(2000, Math.max(50, r + (res === 1 ? (helped ? 0 : step) : res === 0 ? -step : 0))), n: n + 1 };
    },

    // the opponent's move from the engine lines (best first). Weak bots err like people: a loose move now and then, the rest close to good
    // only = moves it may choose from, when the rule of a floor asks for it (MC.tower.allowed)
    botMove(fen, lines, bot, rnd = Math.random, only = null) {
      const uci = (m) => m.from + m.to + (m.promotion || "");
      const g = new Chess(fen), legal = g.moves({ verbose: true }).filter((m) => !only || only.includes(uci(m)));
      if (!lines.length || rnd() < bot.casual) {
        const loose = legal.flatMap((m) => Array(m.captured ? 4 : m.san.includes("+") ? 2 : 1).fill(m)).filter((m) => !m.promotion || m.promotion === "q");
        return uci(pick(loose, rnd));
      }
      const cp = (l) => (l.mate !== undefined ? (l.mate > 0 ? 10000 - l.mate : -10000 - l.mate) : l.cp);
      const value = lines.map((l) => cp(l) + (bot.likes ? taste(fen, l.move, bot.likes) : 0)), best = Math.max(...value), w = value.map((v) => Math.exp((v - best) / bot.temp));
      let x = rnd() * w.reduce((a, b) => a + b, 0);
      return (lines.find((l, i) => (x -= w[i]) < 0) || lines[0]).move;
    },

    // after a bad move: what the reply wins, or what the better move would have won
    why(before, best, after, reply) {
      const lost = reply && gain(after, reply);
      if (lost) return { ...lost, text: "Agora " + lost.text + "." };
      const missed = best && gain(before, best);
      if (missed) return { ...missed, tag: "chance", text: "Havia algo melhor: " + missed.text + "." };
      return { tag: "plano", text: "A posição piora, sem uma perda imediata.", concept: "comparar-candidatos" };
    },
    TAGS: { mate: "Deixar levar mate", promocao: "Deixar um peão promover", indefesa: "Deixar peça solta", descoberto: "Xeque descoberto", garfo: "Cair em garfo", chance: "Perder uma chance", plano: "Piorar a posição sem perceber" },

    // badge of each move in the report. glyph = up to two signs, or the name of an icon; mark = sign in the scoresheet
    LABELS: {
      brilhante: { name: "Brilhante", glyph: "!!", mark: "!!" },
      otimo: { name: "Ótimo", glyph: "!", mark: "!" },
      melhor: { name: "Melhor", glyph: "star" },
      excelente: { name: "Excelente", glyph: "check" },
      bom: { name: "Bom", glyph: "+" },
      livro: { name: "Livro", glyph: "book" },
      imprecisao: { name: "Imprecisão", glyph: "?!", mark: "?!" },
      chance: { name: "Chance perdida", glyph: "x", mark: "?" },
      erro: { name: "Erro", glyph: "?", mark: "?" },
      capivarada: { name: "Capivarada", glyph: "??", mark: "??" },
    },
    // x: {fen, mv, k: from MC.classify, before, after, second: winning chances of the mover, gift: the opponent had just erred, book, prev: last move}
    label(x) {
      const legal = new Chess(x.fen).moves().length;
      if (x.book && x.k !== "mistake" && x.k !== "blunder") return "livro";
      if (x.gift && x.before - x.after >= .1) return "chance";
      if (x.k === "blunder") return "capivarada";
      if (x.k === "mistake") return "erro";
      if (x.k === "inacc") return "imprecisao";
      if (legal === 1) return "bom"; // no choice, no merit
      const top = x.k === "best" || x.k === "great";
      // gives up at least two points on the square and stands well, without being already won
      if (top && x.mv.piece !== "k" && !x.mv.promotion && x.after >= .5 && x.before < .95 && MC.drills.net(x.fen, { from: x.mv.from, to: x.mv.to }) <= -2) return "brilhante";
      const retake = x.prev && x.prev.captured && x.prev.to === x.mv.to;
      if (x.k === "best" && x.second !== null && x.before - x.second >= .15 && !retake) return "otimo";
      return { best: "melhor", great: "excelente", good: "bom" }[x.k];
    },

    // Everything the screens say about one player's moves. ev = White's centipawns for each position, best = engine move for each
    game({ fens, ev, best, alt = [], verbose, human, spent = [] }) {
      const mine = (w) => (human === "w" ? w : -w), prob = ev.map((e) => MC.winProb(mine(e)));
      const moves = [], tags = {}, punish = { ok: 0, n: 0 };
      verbose.forEach((m, i) => {
        if (m.color !== human) return;
        const uci = m.from + m.to + (m.promotion || "");
        const cl = MC.classify(mine(ev[i]), mine(ev[i + 1]), best[i] === uci), bad = cl.k === "mistake" || cl.k === "blunder";
        const why = bad ? T.why(fens[i], best[i], fens[i + 1], best[i + 1]) : null;
        if (why) tags[why.tag] = (tags[why.tag] || 0) + 1;
        if (i && prob[i] - prob[i - 1] >= .15) { punish.n++; if (!bad) punish.ok++; } // the opponent had just erred
        moves.push({ i, san: m.san, cl, bad, why, best: best[i], fen: fens[i], drop: Math.max(0, prob[i] - prob[i + 1]), phase: MC.phaseOf(fens[i], i), ms: spent[i] ?? null });
      });
      // both sides, with a badge for each move
      let book = true;
      const pr = (color, white) => MC.winProb(color === "w" ? white : -white);
      const all = verbose.map((m, i) => {
        const c = m.color, before = pr(c, ev[i]), after = pr(c, ev[i + 1]), uci = m.from + m.to + (m.promotion || ""), own = moves.find((x) => x.i === i), sign = c === "w" ? 1 : -1;
        book = book && i < 20 && !!MC.openingFor(fens[i + 1]);
        const k = MC.classify(sign * ev[i], sign * ev[i + 1], best[i] === uci).k;
        const label = T.label({ fen: fens[i], mv: m, k, before, after, second: alt[i] == null ? null : pr(c, alt[i]), gift: i > 0 && before - pr(c, ev[i - 1]) >= .15, book, prev: verbose[i - 1] });
        return { i, san: m.san, uci, color: c, label, best: best[i], fen: fens[i], after: fens[i + 1], drop: Math.max(0, before - after), why: own ? own.why : null };
      });
      const both = Object.fromEntries(["w", "b"].map((c) => {
        const list = all.filter((m) => m.color === c), count = {};
        list.forEach((m) => (count[m.label] = (count[m.label] || 0) + 1));
        return [c, { count, acc: list.length ? Math.round(list.reduce((t, m) => t + 100 * Math.exp(-5 * m.drop), 0) / list.length) : 0 }];
      }));
      const acc = moves.length ? Math.round(moves.reduce((t, m) => t + 100 * Math.exp(-5 * m.drop), 0) / moves.length) : 0;
      return { moves, all, both, tags, punish, acc, had: Math.max(...prob) >= .8, low: Math.min(...prob) <= .2 };
    },
    // the part of a game kept in the profile. res: 1 won, 0.5 drew, 0 lost, null = not finished
    record: (g, res) => ({ res, acc: g.acc, had: g.had, low: g.low, punish: g.punish, tags: g.tags, ...MC.gameReport(g.moves) }),

    // several games together; games saved before this existed have no `acc`
    report(all) {
      const games = all.filter((g) => Number.isFinite(g.acc)), over = games.filter((g) => g.res !== null);
      const share = (list, ok) => ({ ok: list.filter(ok).length, n: list.length });
      const add = (key) => games.reduce((o, g) => { for (const k in g[key]) o[k] = (o[k] || 0) + g[key][k]; return o; }, {});
      const phases = {};
      games.forEach((g) => Object.entries(g.phases).forEach(([k, v]) => { const p = (phases[k] = phases[k] || { n: 0, bad: 0 }); p.n += v.n; p.bad += v.bad; }));
      return {
        n: games.length,
        acc: games.length ? Math.round(games.reduce((t, g) => t + g.acc, 0) / games.length) : 0,
        convert: share(over.filter((g) => g.had), (g) => g.res === 1),
        resist: share(over.filter((g) => g.low), (g) => g.res > 0),
        punish: { ok: 0, n: 0, ...add("punish") },
        tags: Object.entries(add("tags")).sort((a, b) => b[1] - a[1]),
        weak: (Object.entries(phases).filter(([, v]) => v.n >= 10 && v.bad).sort(([, a], [, b]) => b.bad / b.n - a.bad / a.n)[0] || [null])[0],
      };
    },

    // ---------- level test ----------
    GAMES: 5, MOVES: 30, // after 30 moves of the player the engine decides the game, so the test stays short
    START: { nunca: 100, basico: 250, casual: 600, serio: 1000 },
    newTest: (exp) => ({ r: T.START[exp] || 250, games: [], end: 0 }),
    testBot: (t) => machine(t.r),
    // big steps first, smaller ones as the estimate settles
    scoreTest(t, bot, s) {
      const k = [440, 340, 250, 180, 130][t.games.length], e = 1 / (1 + Math.pow(10, (bot.r - t.r) / 400));
      const games = [...t.games, { b: bot.id, s }];
      return { r: Math.min(1700, Math.max(50, Math.round(t.r + k * (s - e)))), games, end: games.length === T.GAMES ? Date.now() : 0 };
    },
    verdict: (cp) => (cp >= 200 ? 1 : cp <= -200 ? 0 : .5),
    stageFor: (r) => (r < 500 ? 0 : r < 900 ? 1 : r < 1300 ? 2 : 3),

    // ---------- goal of an endgame: null = still playing, else true or false ----------
    goalResult(goal, game, human, moves) {
      const last = game.history({ verbose: true }).slice(-1)[0], mated = game.in_checkmate();
      if (mated) return game.turn() !== human;
      if (goal.type === "draw") return game.in_draw() || game.in_stalemate() ? true : last && last.color !== human && last.promotion ? false : moves >= goal.n ? true : null;
      if (game.game_over()) return false;
      if (goal.type === "promo" && last && last.color !== human) { // the new queen must survive the reply
        const own = Object.values(MC.pieceMap(game.fen())).filter((p) => p.color === human);
        if (own.some((p) => p.type === "q")) return true;
        if (!own.some((p) => p.type === "p")) return false;
      }
      const up = ["material", "castle"].includes(goal.type) && last && last.color !== human ? points(game.fen(), human) - points(goal.fen, human) : null; // counted only after the reply
      if (goal.type === "castle" && up !== null && up > -2 && game.history({ verbose: true }).some((m) => m.color === human && /[kq]/.test(m.flags))) return true;
      if (goal.type === "material" && moves >= goal.n) return up === null ? null : up >= goal.win;
      return moves >= goal.n ? false : null;
    },
    goalText: (g) => ({ mate: `Dê xeque-mate em até ${g.n} lances.`, promo: `Promova o peão em até ${g.n} lances, sem perder a dama.`, draw: `Não perca: segure o empate por ${g.n} lances.`,
      material: `Jogue ${g.n} lances e termine com pelo menos ${g.win} pontos a mais do que agora. Dar mate também vale.`, castle: `Roque em até ${g.n} lances, sem perder peças no caminho.` })[g.type],
  };
  MC.coach = T;
})(window.MC);

"use strict";
// The first Torre, eight floors each: kept only so that a climb begun before the new rules (tower.js) ends with its own.
// Points = (piece + bonus) x multiplier, an idea that comes from CHECKMUNCH. The multiplier grows with sound moves, so good chess scores more.
(function (MC) {
  const POINTS = { p: 10, n: 30, b: 30, r: 50, q: 90, k: 0 }, NAME = { p: "Peão", n: "Cavalo", b: "Bispo", r: "Torre", q: "Dama", k: "Rei" };
  const RULES = { // floors that change the game
    3: { name: "Sem damas", text: "O tabuleiro começa sem as damas. Cada troca pesa mais.", fen: "rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNB1KBNR w KQkq - 0 1" },
    7: { name: "Chefe final", text: "Muralha joga de brancas, e as cartas de ajuda não funcionam aqui.", human: "b", noHelp: true },
  };
  // Torre da Tática: the same strengths, but each opponent looks for one idea, and the game starts where that idea is in the air.
  // The theme of a floor is shown only after a defeat: before the fight there is just a joke, so nobody plans the win in advance.
  // likes = bonus in centipawns for a move with the idea (MC.coach.motifs, plus captura, xeque, rei, oferta)
  const strength = (i) => { const { r, casual, temp, depth } = MC.coach.BOTS[i]; return { r, casual, temp, depth }; };
  const TACTIC = [
    { id: "zuca", name: "Zuca", bio: "Pediu o cardápio e perguntou se as peças estavam incluídas.", likes: { captura: 120 },
      rule: { theme: "Trocas", concept: "peca-indefesa", fen: "r1bqkbnr/pppp1ppp/2n5/8/3pP3/5N2/PPP2PPP/RNBQKB1R w KQkq - 0 4" } },
    { id: "tridente", name: "Tridente", bio: "Nunca escolhe o almoço. Pede dois.", likes: { garfo: 200, xeque: 30 },
      rule: { theme: "Garfos", concept: "garfo", fen: "r1bqkb1r/pppp1ppp/2n2n2/4p1N1/2B1P3/8/PPPP1PPP/RNBQK2R b KQkq - 5 4" } },
    { id: "agulha", name: "Agulha", bio: "Costura para fora. Ninguém encomendou.", likes: { cravada: 180 },
      rule: { theme: "Cravadas", concept: "cravada-absoluta", fen: "rnbqk1nr/ppp2ppp/4p3/3p4/1b1PP3/2N5/PPP2PPP/R1BQKBNR w KQkq - 2 4" } },
    { id: "brasa", name: "Brasa", bio: "Sempre sabe onde é o churrasco.", likes: { espeto: 170, cravada: 60 },
      rule: { theme: "Espetos", concept: "espeto", fen: "r1bqkb1r/pppp1ppp/2n2n2/8/4P3/4Q3/PPP2PPP/RNB1KBNR w KQkq - 3 5" } },
    { id: "cortina", name: "Cortina", bio: "Jura que não tem nada ali atrás. Ninguém tinha perguntado.", likes: { descoberto: 150 },
      rule: { theme: "Ataque descoberto", concept: "ataque-descoberto", fen: "rnbqkb1r/pppp1ppp/8/4N3/4n3/8/PPPP1PPP/RNBQKB1R w KQkq - 0 4" } },
    { id: "tunel", name: "Túnel", bio: "Nunca usou a porta da frente.", likes: { corredor: 140, xeque: 30 },
      rule: { theme: "Corredor", concept: "corredor", human: "w", fen: "rnbq1rk1/ppp2ppp/3b1n2/3p4/3P4/3B1N2/PPP2PPP/RNBQ1RK1 w - - 6 7" } },
    { id: "oferta", name: "Oferta", bio: "Trouxe presente. Guarde a nota fiscal.", likes: { oferta: 90, rei: 30, xeque: 30 },
      rule: { theme: "Sacrifícios", concept: "sacrificio", human: "b", fen: "rnbqkbnr/pppp1ppp/8/8/4Pp2/8/PPPP2PP/RNBQKBNR w KQkq - 0 3" } },
    { id: "tormenta", name: "Tormenta", bio: "O guarda-chuva não vai ajudar.", likes: { rei: 25, xeque: 25, garfo: 30, descoberto: 30, oferta: 40 },
      rule: { name: "Chefe final", text: "Tormenta joga de brancas, e as cartas de ajuda não funcionam aqui.", theme: "Ataque ao rei", concept: "ataque-rei", human: "b", noHelp: true, fen: "r1bq1rk1/pp2ppbp/2np1np1/8/3NP3/2N1BP2/PPPQ2PP/R3KB1R w KQ - 3 9" } },
  ].map((b, i) => ({ ...b, ...strength(i) }));
  const TOWERS = {
    classica: { name: "Torre Clássica", text: "Partidas completas, do Pingo à Muralha.", bots: MC.coach.BOTS, rules: RULES },
    tatica: { name: "Torre da Tática", text: "Cada andar esconde um golpe: descubra qual jogando. A partida já começa no meio da ação, e golpes valem pontos.", bots: TACTIC, rules: TACTIC.map((b) => b.rule), ideas: true },
  };
  const IDEAS = { garfo: ["garfo", 25], cravada: ["cravada", 20], espeto: ["espeto", 25], descoberto: ["ataque descoberto", 25], corredor: ["corredor", 20] };
  const CARDS = [
    { id: "volta", kind: "ajuda", name: "Voltar no tempo", text: "Desfaz um lance, uma vez na subida.", once: true },
    { id: "olho", kind: "ajuda", name: "Olho do Magno", text: "Uma dica em duas partes, uma vez na subida.", once: true },
    { id: "ficha", kind: "ajuda", name: "Ficha extra", text: "Mais uma chance de repetir um andar.", now: true },
    { id: "cavalaria", kind: "pontos", name: "Cavalaria", text: "Captura com cavalo vale 20 pontos a mais." },
    { id: "marcha", kind: "pontos", name: "Marcha dos peões", text: "Captura com peão vale 20 pontos a mais." },
    { id: "folego", kind: "ritmo", name: "Fôlego", text: "O multiplicador vai até ×7, em vez de ×5." },
    { id: "embalo", kind: "ritmo", name: "Embalo", text: "Cada andar começa com o multiplicador em ×2." },
    { id: "xeque", kind: "pontos", name: "Pressão", text: "Xeque vale 15 pontos a mais." },
  ];
  const STEP = 3; // sound moves in a row for each step of the multiplier

  const W = {
    CARDS, TOWERS, FICHAS: 3,
    // run.t = which Torre; runs saved before there were two do not have it
    of: (run) => TOWERS[(run && run.t) || "classica"],
    bot: (run) => W.of(run).bots[run.floor],
    rule: (run) => W.of(run).rules[run.floor],
    card: (id) => CARDS.find((c) => c.id === id),
    size: (t = "classica") => TOWERS[t].bots.length,
    newRun: (t = "classica") => ({ t, floor: 0, fichas: W.FICHAS, score: 0, cards: [], offer: null }),
    human: (run) => (W.rule(run) && W.rule(run).human) || (run.floor % 2 ? "b" : "w"),
    // the counters of one fight
    fight: (run) => ({ points: 0, streak: run.cards.includes("embalo") ? STEP : 0, top: 1 }),
    mult: (run, f) => Math.min(run.cards.includes("folego") ? 7 : 5, 1 + Math.floor(f.streak / STEP)),

    // one move of the player: {f: new counters, gain, text, up: the multiplier grew, broke}
    move(run, f, before, mv) {
      const g = new Chess(before), color = mv.color;
      g.move(mv);
      const has = (id) => run.cards.includes(id), was = W.mult(run, f), bonus = [];
      const loose = !g.in_checkmate() && MC.hangingSquares(g.fen()).some((h) => h.color === color && MC.VALUE[g.get(h.square).type] >= 3); // a loose pawn is not a disaster
      if (g.in_check()) bonus.push(["xeque", 5 + (has("xeque") ? 15 : 0)]);
      if (mv.promotion) bonus.push(["promoção", 50]);
      if (/^O-O/.test(mv.san)) bonus.push(["roque", 15]);
      if (mv.captured && mv.piece === "n" && has("cavalaria")) bonus.push(["Cavalaria", 20]);
      if (mv.captured && mv.piece === "p" && has("marcha")) bonus.push(["Marcha dos peões", 20]);
      if (W.of(run).ideas && !loose) MC.coach.motifs(before, mv).forEach((k) => bonus.push(IDEAS[k]));
      const base = mv.captured ? POINTS[mv.captured] : 0, extra = bonus.reduce((t, b) => t + b[1], 0), gain = (base + extra) * was;
      const next = { streak: loose ? 0 : f.streak + 1, points: f.points + gain }, now = W.mult(run, next);
      next.top = Math.max(f.top, now);
      const what = [mv.captured && `${NAME[mv.captured]} ${base}`, ...bonus.map(([n, v]) => `${n} ${v}`)].filter(Boolean).join(" + ");
      return { f: next, gain, steps: [], up: now > was, broke: loose && was > 1, text: gain ? `${what}${was > 1 ? `, vezes ${was}` : ""} = ${gain}` : "" };
    },

    // end of a fight -> {run: what goes on, or null when it is over, prize, top: reached the top}
    end(run, f, res, moves, rnd = Math.random) {
      if (res === 1) {
        const speed = Math.max(0, 40 - moves) * 10, prize = f.points + W.bot(run).r + speed, next = { ...run, floor: run.floor + 1, score: run.score + prize };
        if (next.floor >= W.of(run).bots.length) return { run: null, score: next.score, prize, speed, top: true };
        return { run: { ...next, offer: W.offer(run, rnd) }, score: next.score, prize, speed };
      }
      if (res === .5) return { run, score: run.score, prize: 0 }; // a draw costs nothing: same floor again
      const fichas = run.fichas - 1;
      return { run: fichas ? { ...run, fichas } : null, score: run.score, prize: 0 };
    },
    // three different cards that the player does not hold
    offer(run, rnd = Math.random) {
      const left = CARDS.filter((c) => c.now || !run.cards.includes(c.id)).map((c) => c.id), out = [];
      while (out.length < 3 && left.length) out.push(left.splice(Math.floor(rnd() * left.length), 1)[0]);
      return out;
    },
    take: (run, id) => (id === "ficha" ? { ...run, fichas: run.fichas + 1, offer: null } : { ...run, cards: [...run.cards, id], offer: null }),
    spend: (run, id) => ({ ...run, cards: run.cards.filter((c) => c !== id) }),
    canHelp: (run, id) => !!run && run.cards.includes(id) && !(W.rule(run) || {}).noHelp,
    // pieces still standing, 0 to 1: the life bar anyone can count on the board
    life(fen, start, color) {
      const sum = (x) => Object.values(MC.pieceMap(x)).filter((p) => p.color === color).reduce((t, p) => t + POINTS[p.type], 0);
      return Math.min(1, sum(fen) / (sum(start) || 1));
    },
  };
  MC.towerOld = W;
})(window.MC);

"use strict";
// What makes one climb different from another: starting decks, special cards, blessings, contract, extra goals, prizes, and the story of each opponent.
// Only data, and the two sums the goals need. The rules that read it are in tower.js.
(function (MC) {
  // the deck the climb begins with. Each one gives and takes
  const DECKS = {
    livre: { name: "Livre", text: "Sem vantagem e sem custo." },
    cavalaria: { name: "Cavalaria", text: "Começa com a carta Cavalaria. As metas sobem 10%.", cards: ["cavalaria"], goal: 1.1 },
    finais: { name: "Finais", text: "Começa com a carta Último ato. Cada vitória rende 1 moeda a menos.", cards: ["ultimo"], pay: -1 },
    mercador: { name: "Mercador", text: "Começa com 8 moedas e uma ficha a menos.", coins: 8, fichas: -1 },
    estudioso: { name: "Estudioso", text: "Começa com Garfo e Cravada no nível 1. Um espaço de estilo a menos.", studies: { garfo: 1, cravada: 1 }, slots: -1 },
  };
  // a style card may come in a special version
  const FOILS = {
    brilho: { name: "brilhante", text: "Especial: mais 10 pontos em cada lance que pontua." },
    prisma: { name: "prismática", text: "Especial: mais 1 no multiplicador em cada lance que pontua." },
    leve: { name: "leve", text: "Especial: não ocupa espaço." },
  };
  // one champion helps for the rest of the climb
  const SAINTS = [
    { id: "tal", kind: "bencao", name: "Bênção de Tal", text: "Captura ou xeque que entrega a própria peça vale 40 pontos a mais e não zera o multiplicador." },
    { id: "petrosian", kind: "bencao", name: "Bênção de Petrosian", text: "A cada 5 lances seguidos sem deixar peça solta, 20 pontos." },
    { id: "capablanca", kind: "bencao", name: "Bênção de Capablanca", text: "No final da partida, lance que pontua soma 2 ao multiplicador." },
    { id: "morphy", kind: "bencao", name: "Bênção de Morphy", text: "Até o lance 15, lance que pontua vale 20 pontos a mais." },
    { id: "nimzowitsch", kind: "bencao", name: "Bênção de Nimzowitsch", text: "Cada cravada vale 40 pontos a mais." },
  ];
  // what the player accepts to make worse, and how much each one weighs
  const CLAUSES = [
    { id: "metas", name: "Metas altas", text: "Metas 20% maiores.", w: 1 },
    { id: "relogio", name: "Relógio curto", text: "10 minutos, ou metade do tempo que o andar já tem.", w: 1 },
    { id: "ajudas", name: "Sem ajudas", text: "Nenhuma carta de ajuda, e nenhum lance de volta.", w: 1 },
    { id: "forca", name: "Mais força", text: "Adversários 100 pontos mais fortes.", w: 2 },
    { id: "ficha", name: "Menos fichas", text: "Uma ficha a menos.", w: 2 },
  ];

  // ---------- one more goal in each fight, worth a star ----------
  const lost = (type) => (moves, me) => !moves.some((m) => m.color !== me && m.captured === type);
  const mine = (moves, me) => moves.filter((m) => m.color === me);
  const has = (type) => (fen, me) => fen.split(" ")[0].includes(me === "w" ? type.toUpperCase() : type);
  // fits: can it be asked here? holds: is it still possible? done: at the end, was it reached?
  const AIMS = [
    { id: "bispo", text: "Vença sem perder nenhum bispo.", fits: has("b"), holds: lost("b") },
    { id: "cavalo", text: "Vença sem perder nenhum cavalo.", fits: has("n"), holds: lost("n") },
    { id: "torre", text: "Vença sem perder nenhuma torre.", fits: has("r"), holds: lost("r") },
    { id: "dama", text: "Vença sem perder a dama.", fits: has("q"), holds: lost("q") },
    { id: "rapido", text: "Vença em até 30 lances.", fits: () => true, holds: (moves, me) => mine(moves, me).length <= 30 },
    { id: "roque", text: "Vença uma luta em que você rocou.", fits: (fen, me) => (me === "w" ? /[KQ]/ : /[kq]/).test(fen.split(" ")[2]), done: (moves, me) => mine(moves, me).some((m) => /^O/.test(m.san)) },
    { id: "promove", text: "Vença promovendo um peão.", fits: has("p"), done: (moves, me) => mine(moves, me).some((m) => m.promotion) },
  ];

  // what one gets for not entering the shop
  const SKIPS = {
    moedas: { name: "6 moedas", text: "para a próxima loja" },
    estudo: { name: "um Estudo", text: "sorteado, sobe um nível" },
    ritmo: { name: "a próxima luta em ×2", text: "já no primeiro lance" },
    bau: { name: "uma carta a mais no próximo baú", text: "para escolher" },
    ficha: { name: "uma ficha", text: "de volta" },
  };

  // ---------- who they are: one line after two fights, the other after five ----------
  const STORIES = {
    pingo: ["Aprendeu as regras ontem. Já ensinou errado para três pessoas.", "Guarda o primeiro peão que capturou. Era dele."],
    trote: ["A ferradura estava no bolso o tempo todo.", "Treina saltos no corredor quando o prédio dorme."],
    bento: ["Os trinta anos foram contra o mesmo vizinho. Perdeu quase todas.", "O vizinho se mudou. Bento ainda deixa o tabuleiro montado."],
    regua: ["Já parou uma partida para endireitar o tapete.", "Uma vez jogou torto de propósito. Dormiu mal, mas sorriu."],
    sombra: ["Mora no prédio desde o início. O aluguel nunca chegou.", "Diz que prefere ser esquecida. Gostou de você ter voltado."],
    muralha: ["Foi porta antes de ser chefe. Não gostava de abrir.", "Tem uma janela pequena nos fundos. Só os amigos sabem."],
    zuca: ["Come o biscoito e pergunta depois de quem era.", "Divide o último pedaço com quem perde bem."],
    tridente: ["Tem dois empregos, duas casas e um garfo só.", "O garfo foi presente da avó. Ela também atacava duas peças."],
    agulha: ["Costurou a própria manga na mesa durante uma final.", "Bordou o nome dos rivais que respeita. O seu está começado."],
    brasa: ["Queimou o próprio manual de aberturas. Foi sem querer.", "Acende a lareira do salão antes de todos chegarem."],
    cortina: ["Atrás dela tem outra cortina.", "Atrás da segunda há um palco. Queria ser atriz."],
    tormenta: ["Chora com facilidade. Os outros é que se molham.", "Depois da partida, sempre abre um sol tímido."],
    estaca: ["Foi plantada ali por engano e nunca reclamou.", "Tem raízes de verdade. Mostra só para quem senta perto."],
    mirante: ["Usa binóculo para ler o cardápio.", "Viu você ensaiando a abertura. Torceu em silêncio."],
    cabrito: ["Já ficou preso no telhado. Duas vezes.", "Sobe para ver a cidade onde nasceu."],
    toco: ["Um passarinho mora nele. Eles discutem finais.", "Já foi a árvore mais alta da rua. Não conta para ninguém."],
    bussola: ["Perde-se em rotatórias.", "Aponta para o norte e pensa em casa, que fica ao sul."],
    colina: ["Vende a vista por hora. Hoje, para você, é de graça.", "Lá de cima dá para ver todas as torres. Ela conhece cada chefe."],
    faisca: ["Dormiu quatro horas. Este mês.", "Tem medo de escuro. Por isso não apaga."],
    martelo: ["Consertou a porta que ele mesmo quebrou.", "Constrói casinhas de passarinho. Ficam ótimas."],
    vespa: ["Só pica quem fica parado.", "Decorou o lance que você jogou da última vez. Achou bonito."],
    tunel: ["Saiu no lugar errado e fingiu que era ali.", "Está cavando até o mar. Faltam onze quilômetros."],
    oferta: ["Dá tudo o que tem e nunca fica sem nada.", "Um dia alguém devolveu o presente. Ela ainda guarda."],
    carrilhao: ["Está sempre dois minutos adiantado.", "Parou uma vez, para um amigo dormir."],
    iris: ["Pisca uma vez por partida. Você perdeu.", "Usa óculos para longe e lembra de todos os rostos."],
    lanterna: ["As pilhas são emprestadas.", "Deixa a escada acesa para quem sobe tarde."],
    morcego: ["Lê o tabuleiro de ponta-cabeça. Para ele, é você que está torto.", "Canta afinado. Só os cães ouvem."],
    arapuca: ["Já caiu na própria armadilha. Elogiou o trabalho.", "O queijo era para dividir. Ninguém nunca perguntou."],
    assombro: ["Assusta-se com a campainha.", "Ficou no prédio porque aqui conversam com ele."],
    neblina: ["Perdeu as chaves em si mesma.", "Some quando gosta de alguém. Hoje demorou para sumir."],
    broto: ["Cresceu dois centímetros desde a última luta.", "Pediu para você avisar quando virar árvore."],
    tijolo: ["Veio com doze irmãos. Todos se chamam Tijolo.", "Sonha em ser parte de uma ponte."],
    lagarta: ["Come devagar porque presta atenção.", "Sabe que vai virar borboleta. Finge surpresa."],
    cupim: ["Pediu desculpas à mesa. Depois repetiu.", "Escreveu um livro sobre madeira. Comeu o rascunho."],
    casulo: ["Tem uma placa: volto logo.", "De dentro, ouve todas as partidas. Tem suas favoritas."],
    rainha: ["Sabe o nome das dezesseis filhas. Erra a ordem.", "Já foi a menor do formigueiro. Ninguém acredita."],
    vela: ["Apagou no meio de uma vitória.", "Acendeu outras vinte antes de diminuir."],
    jabuti: ["Está respondendo a uma carta de 1987.", "Anda devagar para ninguém ficar para trás."],
    farol: ["Já guiou um navio até a cozinha.", "Conta os barcos que voltam. Hoje voltaram todos."],
    ancora: ["Enjoa em barco.", "Segurou um amigo numa noite de vento. Não soltou mais."],
    abaco: ["Conta as escadas toda vez. Dá sempre diferente.", "Sabe quantas partidas vocês jogaram. Não disse por quê."],
    ampulheta: ["Atrasou-se uma vez. Culpou a areia.", "Vira-se de novo quando a conversa está boa."],
    mascara: ["O quarto nome era o verdadeiro.", "Tirou a máscara uma vez. Você não estava olhando."],
    vitrola: ["Só tem um disco. Gosta dele de verdade.", "A faixa era a preferida de quem lhe deu o disco."],
    espelho: ["Imita você até no bocejo.", "Quando está só, não sabe que cara fazer."],
    candelabro: ["Tem medo de vento encanado.", "Já iluminou um casamento. Chorou cera."],
    luva: ["A outra foi embora. Mandou um bilhete.", "O bilhete dizia: jogue por nós duas."],
    leque: ["Lembrou o seu nome. Errou a sílaba forte.", "Dançou com todos os chefes. Só Dom Glutão pisou no pé."],
    migalha: ["Segue uma trilha. Foi ele mesmo que deixou.", "Alimenta os pombos com metade do que ganha."],
    pimenta: ["Pôs açúcar no café por engano. Gostou, mas negou.", "É doce com quem perde a primeira."],
    queijo: ["Cada buraco tem uma história. Ele esqueceu as histórias.", "Arapuca é prima dele. Não se falam desde o episódio."],
    panela: ["Apita quando concorda.", "Faz sopa para o prédio inteiro às quintas."],
    cutelo: ["Fala pouco. Corta as pal.", "Aprendeu a cozinhar com Panela. Ainda leva bronca."],
    glutao: ["Pediu a conta e comeu a conta.", "Põe sempre um prato a mais na mesa. Caso alguém chegue."],
    arauto: ["Anunciou o próprio aniversário. Era no mês seguinte.", "Fica rouco quando a notícia é triste."],
    estandarte: ["Foi toalha de mesa por um verão.", "Num dia sem vento, os amigos correram com ele."],
    escudeiro: ["Anotou tudo. Emprestou o caderno ao Magno.", "Na última página há um lance seu, com um ponto de exclamação."],
    alquimista: ["Transformou ouro em chumbo. Queria mesmo chumbo.", "Procura a receita do pão que comia na infância."],
    carcereiro: ["A cela fica aberta. Ninguém quis sair.", "Dorme do lado de dentro. Diz que é mais quieto."],
    monarca: ["A cadeira era da Muralha. Ela ainda não percebeu.", "Começou como peão. Atravessou o tabuleiro sozinho."],
  };

  MC.towerExtra = { DECKS, FOILS, SAINTS, CLAUSES, AIMS, SKIPS, STORIES, MET: [2, 5] };
})(window.MC);

"use strict";
// Torre do Caderno: the floors come from the mistakes that repeat in the games of the player. Also the positions of the fantasma, and what a climb showed. No screen code here.
(function (MC) {
  const FLOORS = 6, ROUNDS = 5, LEAST = 3, COST = 50; // floors of a Torre, positions of a fight with the fantasma, fewest to have one, points that a slip costs
  const N = () => MC.notes, P = () => MC.profile.get();
  // who = opponents of the other Torres that live from this mistake, likes = what they do more here, slip = what counts, max = slips that end the fight with the boss
  const FLOOR = {
    mate: { who: ["vespa", "faisca"], likes: { xeque: 120, rei: 60 }, slip: "Cada xeque que você leva é um deslize.", now: "você levou um xeque", max: 3 },
    promocao: { who: ["broto", "casulo"], likes: { p: 50, final: 40 }, slip: "Cada peão dele que promove é um deslize.", now: "um peão dele promoveu", max: 1 },
    indefesa: { who: ["lanterna", "iris"], likes: { solta: 120 }, slip: "Cada peça solta que ele ganha é um deslize.", now: "ele ganhou uma peça solta", max: 3 },
    descoberto: { who: ["cortina", "assombro"], likes: { descoberto: 150 }, slip: "Cada xeque descoberto que você leva é um deslize.", now: "um xeque descoberto pegou você", max: 2 },
    garfo: { who: ["tridente", "cabrito"], likes: { garfo: 200 }, slip: "Cada garfo em que você cai é um deslize.", now: "você caiu em um garfo", max: 2 },
    chance: { who: ["pimenta", "queijo"], likes: { oferta: 50 }, slip: "Cada peça solta dele que você deixa passar é um deslize.", now: "ele tinha uma peça solta, e ela passou", max: 3 },
    plano: { who: ["espelho", "ancora"], likes: { calmo: 60 }, slip: "Antes do final, mover a mesma peça duas vezes seguidas, sem captura, xeque nem ataque contra ela, é um deslize.", now: "a mesma peça andou duas vezes seguidas", max: 4 },
  };
  const ORDER = ["indefesa", "garfo", "mate", "chance", "plano", "descoberto", "promocao"]; // while the Caderno says nothing: the commonest first
  const NTH = ["primeiro", "segundo", "terceiro", "quarto"];
  const usable = () => P().games.filter((g) => Number.isFinite(g.acc));

  const B = {
    FLOOR, COST, ROUNDS, LEAST,
    AIM: { id: "limpo", text: "Vença sem nenhum deslize.", holds: (moves, me, f) => !(f && f.slips) },
    name: "Torre do Caderno", theme: "Seus erros", text: "Cada andar treina um erro das suas partidas. O chefe é o que mais se repete.",
    // games still to be analysed before it opens
    missing: () => Math.max(0, N().REPEAT - usable().length),
    // the lesson of a mistake
    lesson: (tag) => (tag === "plano" ? "pior-peca" : N().KIND[tag].concept),

    // ---------- floors ----------
    // from the ground to the boss: one floor for each mistake already retired, and then the six of now, the most frequent on top
    tags() {
      const all = Object.keys(N().KIND), own = N().defects().map((d) => d.tag), last = usable().slice(0, N().WINDOW), n = (t) => last.filter((g) => g.tags[t]).length;
      const gone = all.filter((t) => P().retired[t] && !own.includes(t)), seen = ORDER.filter(n).sort((a, b) => n(b) - n(a));
      const now = [...new Set([...own, ...seen, ...ORDER])].filter((t) => !gone.includes(t)), rank = now.length ? now : ORDER;
      return [...gone, ...Array.from({ length: FLOORS }, (_, i) => rank[i % rank.length]).reverse()];
    },
    rule(tag, boss) {
      const f = FLOOR[tag];
      return { name: N().KIND[tag].name, kind: "erro", tag, concept: B.lesson(tag), max: boss ? f.max : 0, text: `${f.slip} Custa ${COST} pontos e zera o multiplicador.${boss ? ` O ${NTH[f.max - 1]} encerra a luta.` : ""}` };
    },
    // the opponents of these floors. find: id -> opponent of the other Torres
    bots(tags, find) {
      const met = {};
      return tags.map((tag, i) => {
        const f = FLOOR[tag], k = (met[tag] = (met[tag] ?? -1) + 1), b = find(f.who[k % f.who.length]), likes = { ...b.likes };
        for (const x in f.likes) likes[x] = Math.max(likes[x] || 0, f.likes[x]);
        return { ...b, likes, rule: B.rule(tag, i === tags.length - 1) };
      });
    },
    // did the last move of the player, now that it was answered, fall into the mistake? What happened, or ""
    slip(tag, start, moves, me) {
      const reply = moves[moves.length - 1], mine = moves[moves.length - 2], prev = moves[moves.length - 4];
      if (!mine || mine.color !== me) return "";
      const g = new Chess(start);
      moves.slice(0, -2).forEach((m) => g.move(m));
      const before = g.fen(), uci = (m) => m.from + m.to + (m.promotion || ""), foe = me === "w" ? "b" : "w", V = MC.VALUE;
      g.move(mine);
      const won = MC.coach.gain(g.fen(), uci(reply)), here = won && won.tag === tag;
      const hit = {
        mate: () => /[+#]/.test(reply.san),
        promocao: () => !!reply.promotion,
        // the end of an exchange is not a loose piece
        indefesa: () => here && V[reply.captured] >= 3 && !(mine.captured && mine.to === reply.to && V[mine.captured] >= V[reply.captured]),
        descoberto: () => here,
        garfo: () => here,
        chance() {
          const loose = MC.hangingSquares(before).filter((h) => h.color === foe).map((h) => h.square), can = new Chess(before).moves({ verbose: true }).some((m) => m.captured && V[m.captured] >= 3 && loose.includes(m.to));
          return can && !mine.captured && !/[+#]/.test(mine.san) && !MC.coach.gain(before, uci(mine));
        },
        plano() {
          if (!prev || prev.to !== mine.from || "kp".includes(mine.piece) || mine.captured || /[+#]/.test(mine.san) || MC.phaseOf(before, moves.length - 2) === "final") return false;
          return !MC.attackers(MC.pieceMap(before), MC.FILES.indexOf(mine.from[0]), +mine.from[1] - 1, foe).length;
        },
      }[tag]();
      return hit ? FLOOR[tag].now : "";
    },
    fall: (f) => ({ ...f, slips: (f.slips || 0) + 1, streak: 0, points: Math.max(0, f.points - COST) }),

    // ---------- the fantasma: positions of the player's own reports ----------
    // missed again first, then the kind of mistake that repeats most; what was found lately waits at the end
    ghost() {
      const all = MC.srs.mistakes().filter((m) => m.played && m.tag && N().KIND[m.tag]), srs = MC.srs.all(), n = {};
      all.forEach((m) => (n[m.tag] = (n[m.tag] || 0) + 1));
      const turn = (m) => { const s = srs[m.id]; return !s ? 1 : s.miss === s.at ? 0 : 1 + s.h; };
      return all.sort((a, b) => turn(a) - turn(b) || n[b.tag] - n[a.tag] || b.at - a.at).slice(0, ROUNDS);
    },
    // hits that decide a fight of n positions, for either side
    need: (n) => Math.ceil(n / 2),

    // ---------- what a climb showed ----------
    // c: {t, began, end}. {n: fights analysed, list: up to three of {tag, n: times, foes} or, from the Caderno, {tag, of: [games with it, games]}}
    climb(c) {
      const games = usable().filter((g) => g.mode === "torre-" + c.t && g.at >= c.began && g.at <= c.end), sum = {};
      for (const g of games) for (const t in g.tags) if (N().KIND[t]) { const s = (sum[t] = sum[t] || { tag: t, n: 0, foes: [] }); s.n += g.tags[t]; if (g.foe && !s.foes.includes(g.foe)) s.foes.unshift(g.foe); }
      const list = Object.values(sum).sort((a, b) => b.n - a.n), more = N().defects().filter((d) => !sum[d.tag]).map((d) => ({ tag: d.tag, of: [d.n, d.of] }));
      return { n: games.length, list: [...list, ...more].slice(0, 3) };
    },
  };
  MC.towerBook = B;
})(window.MC);

"use strict";
// The ten Torres: five opponents in a drawn order and a boss with a rule of its own. Score, cards, coins, shop and degrees. No screen code here.
// Points = (piece + bonus) x multiplier, an idea that comes from CHECKMUNCH; cards that combine come from Balatro. A card only counts when the move leaves nothing loose.
(function (MC) {
  const OLD = MC.towerOld, C = MC.coach, X = MC.towerExtra, B = MC.towerBook;
  const POINTS = { p: 10, n: 30, b: 30, r: 50, q: 90, k: 0 }, NAME = { p: "Peão", n: "Cavalo", b: "Bispo", r: "Torre", q: "Dama", k: "Rei" };
  const FLOORS = 6, STEP = 3, SLOTS = 5, ITEMS = 2; // STEP: sound moves in a row for each step of the multiplier
  const CENTRE = ["d4", "e4", "d5", "e5"], START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

  // ---------- opponents ----------
  // `how` is shown only after a defeat: before the fight there is just a joke, so nobody plans the win in advance. Weights: see taste in coach.js
  const who = (id, name, bio, how, likes, rule = null) => ({ id, name, bio, how, likes, rule });
  const TOWERS = {
    classica: { name: "Torre Clássica", theme: "Princípios", concept: "principios", text: "Os princípios do jogo, do começo ao fim.", bots: [
      who("pingo", "Pingo", "Achou o tabuleiro bonito e sentou.", "joga sem plano e captura o que aparece", { captura: 120 }),
      who("trote", "Trote", "Perdeu a ferradura e o horário. A pose, nunca.", "move os cavalos demais e atrasa as outras peças", { n: 90 }),
      who("bento", "Bento", "Diz que joga há trinta anos. Não diz como.", "troca peças quando fica em dúvida", { troca: 120, centro: 30 }),
      who("regua", "Régua", "Alinha as peças antes de começar. E durante. E depois.", "desenvolve tudo, roca cedo e evita riscos", { roque: 180, n: 25, b: 25, oferta: -120, q: -40 }),
      who("sombra", "Sombra", "Ninguém se lembra de ter convidado.", "espera em silêncio e pune a primeira peça solta", { calmo: 50, solta: 80 }),
      who("muralha", "Muralha", "Tentaram puxar conversa. Ela ganhou a conversa.", "joga fechado e espera o erro", { calmo: 40, p: 25, oferta: -80 },
        { name: "Fundo embaralhado", text: "A primeira fileira começa em outra ordem, igual para os dois, e ninguém roca.", kind: "embaralhado" }),
    ] },
    tatica: { name: "Torre da Tática", theme: "Golpes", concept: "sinais-tatica", text: "Cada adversário esconde um golpe. A partida já começa no meio da ação.", bots: [
      who("zuca", "Zuca", "Pediu o cardápio e perguntou se as peças estavam incluídas.", "troca tudo o que puder", { captura: 120, troca: 60 },
        { concept: "peca-indefesa", human: "w", fen: "r1bqkbnr/pppp1ppp/2n5/8/3pP3/5N2/PPP2PPP/RNBQKB1R w KQkq - 0 4" }),
      who("tridente", "Tridente", "Nunca escolhe o almoço. Pede dois.", "procura garfos", { garfo: 200, xeque: 30 },
        { concept: "garfo", human: "b", fen: "r1bqkb1r/pppp1ppp/2n2n2/4p1N1/2B1P3/8/PPPP1PPP/RNBQK2R b KQkq - 5 4" }),
      who("agulha", "Agulha", "Costura para fora. Ninguém encomendou.", "procura cravadas", { cravada: 180 },
        { concept: "cravada-absoluta", human: "w", fen: "rnbqk1nr/ppp2ppp/4p3/3p4/1b1PP3/2N5/PPP2PPP/R1BQKBNR w KQkq - 2 4" }),
      who("brasa", "Brasa", "Sempre sabe onde é o churrasco.", "procura espetos", { espeto: 170, cravada: 60 },
        { concept: "espeto", human: "b", fen: "r1bqkb1r/pppp1ppp/2n2n2/8/4P3/4Q3/PPP2PPP/RNB1KBNR w KQkq - 3 5" }),
      who("cortina", "Cortina", "Jura que não tem nada ali atrás. Ninguém tinha perguntado.", "prepara ataques descobertos", { descoberto: 150 },
        { concept: "ataque-descoberto", human: "w", fen: "rnbqkb1r/pppp1ppp/8/4N3/4n3/8/PPPP1PPP/RNBQKB1R w KQkq - 0 4" }),
      who("tormenta", "Tormenta", "O guarda-chuva não vai ajudar.", "abre linhas contra o rei e aceita sacrificar", { rei: 40, xeque: 40, oferta: 60, captura: 20 },
        { name: "Relâmpago", text: "Três minutos para cada lado, com dois segundos por lance.", kind: "relampago", concept: "ataque-rei", clock: [3, 2] }),
    ] },
    colina: { name: "Torre da Colina", theme: "Centro e rei ativo", concept: "centro", text: "Quem manda no meio do tabuleiro, inclusive com o rei.", bots: [
      who("estaca", "Estaca", "Chegou primeiro e não pretende sair.", "planta peões no centro e os defende até o fim", { p: 35, centro: 80 }),
      who("mirante", "Mirante", "Só aluga apartamento de frente.", "mira o centro de longe, com bispos e torres", { b: 60, r: 45, calmo: 20 }),
      who("cabrito", "Cabrito", "Nunca viu uma escada de que não gostasse.", "leva os cavalos para casas avançadas e protegidas", { n: 60, espaco: 60, oferta: -80 }),
      who("toco", "Toco", "Está ali desde antes do prédio.", "para uma peça na frente do seu peão e não sai mais", { n: 35, centro: 70, calmo: 40 }),
      who("bussola", "Bússola", "Todo caminho dela passa pelo meio.", "centraliza a dama e, sem damas, o rei", { q: 50, centro: 90, final: 60 }),
      who("colina", "Dona Colina", "Só quer um lugar com vista. O seu.", "troca cedo e marcha com o rei quando é seguro", { troca: 90, k: 50, centro: 60, final: 60 },
        { name: "Rei no centro", text: "Também vence quem levar o rei a d4, e4, d5 ou e5.", kind: "rei", concept: "rei-ativo" }),
    ] },
    sino: { name: "Torre do Sino", theme: "Ataque ao rei", concept: "ataque-rei", text: "Todos aqui olham para o mesmo lugar: o seu rei.", bots: [
      who("faisca", "Faísca", "Toma um café antes do café.", "ataca antes de terminar de se desenvolver", { rei: 70, espaco: 50, xeque: 50 }),
      who("martelo", "Martelo", "Para ele, tudo tem cara de prego.", "avança peões contra o seu roque", { p: 45, rei: 60, espaco: 30 }),
      who("vespa", "Vespa", "Entrou pela janela, e agora a reunião é dela.", "entra com a dama e dá xeques em sequência", { q: 70, xeque: 130 }),
      who("tunel", "Túnel", "Nunca usou a porta da frente.", "procura o mate na última fileira", { corredor: 180, r: 60, xeque: 30 }),
      who("oferta", "Oferta", "Trouxe presente. Guarde a nota fiscal.", "sacrifica peças para abrir o rei", { oferta: 110, rei: 40, xeque: 40 }),
      who("carrilhao", "Carrilhão", "Toca de hora em hora. E no meio também.", "prefere xeques seguros e esconde bem o próprio rei", { xeque: 160, roque: 120, oferta: -60 },
        { name: "Três xeques", text: "Também vence quem der o terceiro xeque da luta.", kind: "xeques", concept: "seguranca-rei" }),
    ] },
    nevoa: { name: "Torre da Névoa", theme: "Visão e peças soltas", concept: "peca-indefesa", text: "Aqui vence quem enxerga primeiro o que ficou sem defesa.", bots: [
      who("iris", "Íris", "Viu você chegar antes de você decidir vir.", "defende tudo e aproveita qualquer descuido", { solta: 90, oferta: -120 }),
      who("lanterna", "Lanterna", "Procura a chave onde tem luz.", "ataca sempre a peça com menos defesa", { solta: 150 }),
      who("morcego", "Morcego", "Dorme de cabeça para baixo e reclama do teto.", "ataca de longe, pelas diagonais compridas", { b: 90, solta: 40 }),
      who("arapuca", "Arapuca", "Deixou um queijo em cima da mesa. Só isso.", "oferece material que custa caro aceitar", { oferta: 80, solta: 40, calmo: 20 }),
      who("assombro", "Assombro", "Atravessa parede, mas prefere a porta.", "faz lances quietos que escondem uma ameaça", { calmo: 80, solta: 60 }),
      who("neblina", "Neblina", "Está logo ali. Ou não.", "ataca peças soltas", { solta: 110, captura: 30 },
        { name: "Névoa", text: "Você só vê as casas que as suas peças alcançam. O xeque é avisado.", kind: "nevoa", concept: "achar-ameaca", ease: 200 }),
    ] },
    formigueiro: { name: "Torre do Formigueiro", theme: "Peões", concept: "cadeia", text: "Peões, peões e mais peões. Eles não voltam, mas chegam.", bots: [
      who("broto", "Broto", "Está crescendo. Pergunte daqui a uma hora.", "cria um peão passado e empurra", { p: 60, espaco: 50, final: 40 }),
      who("tijolo", "Tijolo", "Sozinho não é nada. Nunca vem sozinho.", "monta cadeias de peões que se defendem", { p: 70, calmo: 25, oferta: -80 }),
      who("lagarta", "Lagarta", "Come uma folha por vez. Já foram três árvores.", "avança pela lateral e tira o seu espaço", { p: 60, espaco: 70, centro: -30 }),
      who("cupim", "Cupim", "Gostou muito da sua mesa.", "ataca a base da sua cadeia de peões", { p: 40, captura: 50, solta: 40 }),
      who("casulo", "Casulo", "Está ocupado virando outra coisa.", "fecha a posição e guarda tudo para promover", { calmo: 60, p: 40, troca: -60, final: 60 }),
      who("rainha", "Formiga-Rainha", "Trouxe a família. Toda.", "avança em bloco", { p: 60, espaco: 30 },
        { name: "Formigueiro", text: "Ela tem rei, dois cavalos e dezesseis peões. Você joga sem dama e sem torres.", kind: "formigueiro", concept: "ruptura", human: "b", fen: "1nb1kbn1/pppppppp/8/8/8/PPPPPPPP/PPPPPPPP/1N2K1N1 w - - 0 1" }),
    ] },
    poente: { name: "Torre do Poente", theme: "Finais", concept: "rei-ativo", text: "O tabuleiro esvazia, e cada passo do rei conta.", bots: [
      who("vela", "Vela", "Promete que só falta um pouquinho.", "troca as damas cedo e corre para o final", { troca: 120, final: 60 }),
      who("jabuti", "Jabuti", "Saiu antes de você. Vai chegar depois. Vai chegar.", "joga devagar e ativa o rei no final", { calmo: 60, final: 100 }),
      who("farol", "Farol", "Avisa do perigo e fica olhando.", "põe as torres em colunas abertas e na sétima fileira", { r: 80, espaco: 30 }),
      who("ancora", "Âncora", "Não vai a lugar nenhum, e você também não.", "bloqueia tudo e busca o empate", { calmo: 80, oferta: -120, espaco: -30 }),
      who("abaco", "Ábaco", "Sabe quanto falta. Não diz para quê.", "troca peças sempre que está na frente", { troca: 140, captura: 20 }),
      who("ampulheta", "Ampulheta", "Vira o tempo de cabeça para baixo. O seu.", "conta os passos e só corre quando chega antes", { p: 40, k: 20 },
        { name: "Corrida", text: "Só reis e peões. Também vence quem promover primeiro.", kind: "corrida", concept: "corrida-promocao", fen: "4k3/pppppppp/8/8/8/8/PPPPPPPP/4K3 w - - 0 1" }),
    ] },
    baile: { name: "Torre do Baile", theme: "A dama", concept: "dama-cedo", text: "A peça mais forte também é a que mais tem a perder.", bots: [
      who("mascara", "Máscara", "Já se apresentou com três nomes.", "sai cedo com a dama e muda de lado", { q: 90, espaco: 30 }),
      who("vitrola", "Vitrola", "Toca a mesma faixa até você sair.", "persegue a sua dama enquanto desenvolve", { cerca: 150, n: 25, b: 25 }),
      who("espelho", "Espelho", "Acha você muito bonito.", "mantém a posição quieta até você errar", { calmo: 60, troca: 40, solta: 40 }),
      who("candelabro", "Candelabro", "Ilumina a sala e pinga em todo mundo.", "alinha dama e bispo contra o roque", { q: 50, b: 50, rei: 60 }),
      who("luva", "Luva", "Não deixa digitais. Deixa bilhetes.", "oferece a troca de damas quando está melhor", { cerca: 80, troca: 100, q: 30 }),
      who("leque", "Madame Leque", "Já esqueceu o seu nome. A sua dama, não.", "protege a dama dela e cerca a sua", { cerca: 160, q: -20 },
        { name: "Caça à dama", text: "Também vence quem capturar primeiro a dama do outro.", kind: "dama", concept: "ataque-dama" }),
    ] },
    banquete: { name: "Torre do Banquete", theme: "Trocas e contagem", concept: "contagem", text: "Antes de cada captura, faça a conta: quem come por último?", bots: [
      who("migalha", "Migalha", "Fica com o que sobrar. Sempre sobra.", "recolhe peões e aceita ficar com as peças atrasadas", { captura: 90, solta: 40 }),
      who("pimenta", "Pimenta", "Disse que é fraquinha.", "entrega um peão para atacar primeiro", { oferta: 50, rei: 60, xeque: 50 }),
      who("queijo", "Queijo", "Tem mais buracos do que admite.", "joga ativo e deixa casas fracas para trás", { espaco: 80, p: 40 }),
      who("panela", "Panela", "Está fervendo há dois dias. É o ponto.", "mantém a tensão e não troca primeiro", { troca: -140, calmo: 50 }),
      who("cutelo", "Cutelo", "Corta a conversa pela metade.", "simplifica até sobrar quase nada", { troca: 160, captura: 40 }),
      who("glutao", "Dom Glutão", "Nunca deixou nada no prato. Nem no seu.", "oferece peças para abrir o seu rei", { oferta: 60, captura: 30 },
        { name: "Captura obrigatória", text: "Quem puder capturar tem de capturar; havendo mais de uma, escolhe qual. Depois de 40 lances, vence quem tiver mais peças.", kind: "captura", concept: "contagem", must: true, limit: 40 }),
    ] },
    coroa: { name: "Torre da Coroa", theme: "Tudo junto", concept: "escolher-plano", text: "Um pouco de cada torre, sem avisar qual.", bots: [
      who("arauto", "Arauto", "Anuncia a própria chegada duas vezes.", "ataca de frente e não esconde a intenção", { rei: 60, xeque: 60, captura: 30 }),
      who("estandarte", "Estandarte", "Só anda quando venta.", "ganha espaço e empurra você para trás", { espaco: 100, p: 30 }),
      who("escudeiro", "Escudeiro", "Carrega tudo e não reclama. Anota.", "defende bem e contra-ataca no seu primeiro excesso", { calmo: 40, solta: 90, roque: 100, oferta: -80 }),
      who("alquimista", "Alquimista", "Trocou a receita. Não contou para ninguém.", "busca trocas desiguais, como torre por bispo", { captura: 60, troca: -60, oferta: 40 }),
      who("carcereiro", "Carcereiro", "Perdeu a chave. A outra também.", "tira as casas das suas peças antes de atacar", { espaco: 60, calmo: 50, cerca: 40 }),
      who("monarca", "Monarca", "Sentou primeiro e perguntou depois de quem era a cadeira.", "muda de objetivo junto com a regra", { xeque: 60, k: 20, cerca: 60, centro: 30 },
        { name: "Rodízio", text: "A cada 10 lances muda a forma extra de vencer: rei no centro, três xeques, caça à dama.", kind: "rodizio", concept: "escolher-plano" }),
    ] },
  };
  const LIST = Object.keys(TOWERS);

  // ---------- extra ways of winning ----------
  const TURNS = ["rei", "xeques", "dama"], TURN = 20; // Rodízio: half-moves with each one
  const EXTRA = {
    rei: { name: "Rei no centro", end: "O rei chegou ao centro.", won: (m) => m.piece === "k" && CENTRE.includes(m.to) },
    xeques: { name: "Três xeques", end: "Terceiro xeque.", won: (m, checks) => /[+#]/.test(m.san) && checks >= 2 }, // checks given before this one
    dama: { name: "Caça à dama", end: "A dama caiu.", won: (m) => m.captured === "q" },
    corrida: { name: "Corrida", end: "O primeiro peão foi promovido.", won: (m) => !!m.promotion },
  };
  const kindAt = (rule, ply) => (rule.kind === "rodizio" ? TURNS[Math.floor(ply / TURN) % 3] : rule.kind);
  const checksOf = (rule, moves, color) => moves.slice(rule.kind === "rodizio" ? Math.floor(moves.length / TURN) * TURN : 0).filter((m) => m.color === color && /[+#]/.test(m.san)).length;
  const uci = (m) => m.from + m.to + (m.promotion || "");
  const worth = (fen, color) => Object.values(MC.pieceMap(fen)).reduce((t, p) => t + (p.color === color ? POINTS[p.type] : 0), 0);

  // ---------- cards ----------
  const IDEAS = { garfo: ["garfo", 25], cravada: ["cravada", 20], espeto: ["espeto", 25], descoberto: ["ataque descoberto", 25], corredor: ["corredor", 20], xeque: ["xeque", 5], roque: ["roque", 15], promocao: ["promoção", 50] };
  const card = (id, kind, price, name, text, more) => ({ id, kind, price, name, text, ...more });
  const study = (idea, title, concept) => card("est-" + idea, "estudo", 3, "Estudo: " + title, `Cada ${title} vale 15 pontos a mais por nível.`, { idea, concept });
  const CARDS = [
    card("cavalaria", "estilo", 5, "Cavalaria", "Captura com cavalo vale 30 pontos a mais."),
    card("estribo", "estilo", 7, "Estribo", "Lance de cavalo que pontua soma 2 ao multiplicador."),
    card("infantaria", "estilo", 5, "Infantaria", "Captura com peão vale 20 pontos a mais."),
    card("corrente", "estilo", 7, "Corrente", "Lance de peão que pontua soma 2 ao multiplicador."),
    card("sino", "estilo", 5, "Sino", "Xeque vale 20 pontos a mais."),
    card("balanca", "estilo", 5, "Balança", "Trocar peças de mesmo valor vale 20 pontos a mais."),
    card("ultimo", "estilo", 8, "Último ato", "No final da partida, o multiplicador dobra."),
    card("paciencia", "estilo", 7, "Paciência", "A cada 2 lances calmos guarda 1 de multiplicador, até 4. Solta na próxima captura ou xeque."),
    card("colecionador", "estilo", 6, "Colecionador", "Cada golpe da luta (garfo, cravada, espeto, descoberto) deixa 1 no multiplicador, até 5."),
    card("folego", "estilo", 6, "Fôlego", "A luta começa com o multiplicador em ×2."),
    card("maratona", "estilo", 8, "Maratona", "O multiplicador vai até ×8, em vez de ×5."),
    study("garfo", "garfo", "garfo"), study("cravada", "cravada", "cravada-absoluta"), study("espeto", "espeto", "espeto"),
    study("xeque", "xeque", "xeque"), study("roque", "roque", "roque"), study("promocao", "promoção", "promocao"),
    card("dourado", "reforco", 5, "Dourado", "As capturas da peça marcada valem o dobro."),
    card("escolta", "reforco", 5, "Escolta", "Se a peça marcada terminar viva uma luta vencida, 3 moedas a mais."),
    card("veterano", "reforco", 5, "Veterano", "Cada captura da peça marcada vale mais 5 pontos, para sempre."),
    card("exposto", "pacto", 0, "Rei exposto", "Você não pode rocar nas três próximas lutas, e elas começam em ×3.", { fights: 3 }),
    card("penhor", "pacto", 0, "Torre penhorada", "Você joga as três próximas lutas sem a torre da dama e recebe 10 moedas agora.", { fights: 3 }),
    card("promessa", "pacto", 0, "Promessa", "Vencer em até 35 lances dobra as moedas da luta. Passar disso gasta uma ficha, nunca a última. Vale até o fim da subida.", { fights: 1 }),
    card("volta", "ajuda", 4, "Voltar no tempo", "Desfaz um lance, uma vez."),
    card("olho", "ajuda", 4, "Olho do Magno", "Uma dica em duas partes, uma vez."),
    card("ficha", "ajuda", 4, "Ficha extra", "Na próxima derrota, ela é gasta no lugar de uma ficha."),
  ];
  const KINDS = { estilo: ["Estilo", 45], estudo: ["Estudo", 20], reforco: ["Reforço", 15], ajuda: ["Ajuda", 12], pacto: ["Pacto", 8], bencao: ["Bênção", 0] }; // name, how often it comes
  // pieces that a Reforço may mark: the first and the last of each kind along the rank
  const MARKS = { n0: "Cavalo da dama", n1: "Cavalo do rei", b0: "Bispo da dama", b1: "Bispo do rei", r0: "Torre da dama", r1: "Torre do rei", q0: "Dama" };

  // the same seed gives the same draw, on any computer: that is what the Subida da Semana needs, and reloading the page changes nothing
  function random(text) {
    let h = 2166136261;
    for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const shuffle = (list, rnd) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // ---------- numbers ----------
  const GOALS = [500, 650, 800, 1000, 1300, 1600], FORCE = [-200, -100, 0, 75, 150, 250]; // by floor: points to reach, strength next to the player's
  const GRADES = [
    { name: "I", text: "Regras básicas e 3 fichas." },
    { name: "II", text: "Adversários 100 pontos mais fortes e relógio de 10 minutos." },
    { name: "III", text: "Mais 100 pontos de força e só 2 fichas." },
    { name: "IV", text: "Mais 100 pontos de força e metas 25% maiores." },
    { name: "V", text: "Mais 100 pontos de força, 5 minutos e a regra do chefe já no andar 5." },
  ];
  const STRONG = 1400; // from this level a player may begin at the degree III, with every Torre open
  const MEDALS = [["Ouro", 1.5], ["Prata", 1], ["Bronze", .5]]; // share of the sum of the goals

  // chess with the pieces of the first rank in another order, the same for both sides; bishops on different colours, no castling
  function shuffled(rnd) {
    let a;
    do a = shuffle([..."rnbqkbnr"], rnd); while ((a.indexOf("b") + a.lastIndexOf("b")) % 2 === 0);
    const row = a.join("");
    return `${row}/pppppppp/8/8/8/8/PPPPPPPP/${row.toUpperCase()} w - - 0 1`;
  }
  // squares of the marked pieces at the start of a fight: {n0: "b1", ...}
  function homes(fen, color) {
    const map = MC.pieceMap(fen), out = {};
    for (const t of "nbrq") {
      const own = Object.keys(map).filter((s) => map[s].type === t && map[s].color === color).sort();
      if (own.length) { out[t + 0] = own[0]; if (own.length > 1 && t !== "q") out[t + 1] = own[own.length - 1]; }
    }
    return out;
  }

  const W = {
    ...X, CARDS, TOWERS, LIST, FICHAS: 3, FLOORS, SLOTS, ITEMS, GRADES, KINDS, MARKS, EXTRA, MEDALS, STRONG,
    card: (id, run) => (W.old(run) ? OLD.card(id) : [...CARDS, ...X.SAINTS].find((c) => c.id === id)),
    old: (run) => !!run && !run.v, // begun with the rules of tower-old.js
    of: (run) => (W.old(run) ? OLD.of(run) : run.tags ? { ...B, concept: B.lesson(run.tags[run.floor]), bots: B.bots(run.tags, W.known) } : TOWERS[run.at || run.t]), // at: the Torre behind the Subida da Semana. tags: the mistakes of the Torre do Caderno, one a floor
    known: (id) => LIST.flatMap((t) => TOWERS[t].bots).find((b) => b.id === id),
    size: (run) => (W.old(run) ? OLD.size(run.t) : run.tags ? run.tags.length : FLOORS),
    boss: (run) => run.floor === W.size(run) - 1,
    foe: (run) => W.of(run).bots[W.boss(run) ? W.size(run) - 1 : run.order[run.floor]],
    // place in GOALS and FORCE: floors won by retiring a mistake are at the bottom, as light as the first
    step: (run) => Math.max(0, run.floor - (W.size(run) - FLOORS)),

    // base = level of the player when the climb began, so that a free game in the middle of it changes nothing
    // deck: a key of DECKS. clauses: what the player accepted in the contract
    newRun(t, { base = C.level(MC.profile.get()), grade = 1, seed = String(Date.now()), at, deck = "livre", clauses = [] } = {}) {
      const d = X.DECKS[deck], fichas = W.tokens(grade, deck), less = clauses.includes("ficha") && fichas > 1;
      return { v: 2, t, ...(at ? { at } : {}), began: Date.now(), n: 0, grade, base, seed, order: shuffle([0, 1, 2, 3, 4], random(seed + "ordem")), floor: 0, fichas: fichas - (less ? 1 : 0), score: 0, coins: d.coins || 0,
        deck, clauses: clauses.filter((c) => c !== "ficha" || less), cards: [...(d.cards || [])], items: [], studies: { ...d.studies }, marks: {}, pacts: {}, vet: 0, foils: {}, boost: {}, bless: "", saints: null, box: null, offer: null, shop: null };
    },
    tokens: (grade, deck) => (grade >= 3 ? 2 : 3) + (W.kit({ deck }).fichas || 0), // before the contract
    // climbs begun before there were decks and contracts have neither
    kit: (run) => X.DECKS[run.deck] || X.DECKS.livre,
    signed: (run, id) => (run.clauses || []).includes(id),
    heat: (run) => X.CLAUSES.reduce((t, c) => t + (W.signed(run, c.id) ? c.w : 0), 0), // each point: 10% more score; each two, a coin in every win
    // Monday of the week: its climb is the same for everybody, except that the strength follows each player
    week(now = new Date()) { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)); return d.toLocaleDateString("en-CA"); },
    bookRun: (tags = B.tags(), opts) => ({ ...W.newRun("caderno", opts), tags, order: tags.slice(1).map((_, i) => i) }),
    weekRun(week = W.week()) { const rnd = random("semana" + week); return W.newRun("semana", { seed: "semana" + week, at: LIST[Math.floor(rnd() * LIST.length)] }); },

    bot(run) {
      if (W.old(run)) return OLD.bot(run);
      const boss = W.boss(run), b = W.foe(run);
      const m = C.machine(run.base + FORCE[W.step(run)] + 100 * (run.grade - 1) + (W.signed(run, "forca") ? 100 : 0) - (boss && b.rule.ease || 0)), k = Math.min(1, .2 + m.temp / 150); // the stronger, the less it pays for its taste
      return { ...m, id: b.id, name: b.name, bio: b.bio, how: b.how, boss, likes: Object.fromEntries(Object.entries(b.likes).map(([x, v]) => [x, v * k])) };
    },
    // what changes on this floor: {name, text, kind, concept, fen, clock: [minutes, seconds a move], must, limit}
    rule(run) {
      if (W.old(run)) return OLD.rule(run);
      const t = W.of(run), boss = W.boss(run) || (run.grade >= 5 && run.floor === W.size(run) - 2);
      const r = { concept: t.concept, ...(run.tags ? B.rule(run.tags[run.floor], boss) : boss ? t.bots[5].rule : W.foe(run).rule) };
      if (r.kind === "embaralhado") r.fen = shuffled(random(run.seed + "fundo" + run.floor));
      if (!r.clock && run.grade > 1) r.clock = [run.grade > 4 ? 5 : 10, 0];
      if (W.signed(run, "relogio")) r.clock = r.clock ? [Math.ceil(r.clock[0] / 2), r.clock[1]] : [10, 0];
      const me = W.human(run, r), f = (r.fen || START).split(" ");
      if (run.pacts.exposto) f[2] = f[2].replace(me === "w" ? /[KQ]/g : /[kq]/g, "") || "-";
      if (run.pacts.penhor) {
        const g = new Chess(f.join(" ")), sq = homes(f.join(" "), me).r0;
        if (sq) { g.remove(sq); f[0] = g.fen().split(" ")[0]; f[2] = f[2].replace(me === "w" ? "Q" : "q", "") || "-"; }
      }
      return { ...r, fen: f.join(" ") };
    },
    human: (run, r) => (W.old(run) ? OLD.human(run) : (r || {}).human || (W.foe(run).rule || {}).human || (run.floor % 2 ? "b" : "w")),
    goal: (run) => (W.old(run) ? 0 : Math.round(GOALS[W.step(run)] * (run.grade > 3 ? 1.25 : 1) * (W.kit(run).goal || 1) * (W.signed(run, "metas") ? 1.2 : 1))),
    // one more goal of this fight, or null with a boss, whose rule is enough
    aim(run) {
      if (!run || W.old(run) || W.boss(run)) return null;
      if (run.tags) return B.AIM;
      const r = W.rule(run), me = W.human(run, r), list = r.kind ? [] : X.AIMS.filter((a) => a.fits(r.fen || START, me));
      return list.length ? list[Math.floor(random(run.seed + "alvo" + run.floor)() * list.length)] : null;
    },
    // "" still possible, "feito" reached whatever comes next, "perdido"
    // f: the counters of the fight
    aimState: (aim, moves, me, f) => (aim.done ? (aim.done(moves, me) ? "feito" : "") : aim.holds(moves, me, f) ? "" : "perdido"),
    aimMet: (aim, moves, me, f) => !!aim && (aim.done || aim.holds)(moves, me, f),
    medal(score, grade, size = FLOORS) { const all = (GOALS.reduce((a, b) => a + b) + (size - FLOORS) * GOALS[0]) * (grade > 3 ? 1.25 : 1), m = MEDALS.find((x) => score >= all * x[1]); return m ? m[0] : ""; },

    // ---------- the extra rule of a floor ----------
    kindAt, checksOf,
    // moves the side to move may choose from, as uci, or null when nothing changes. It takes a win that is there, and does not hand one over
    allowed(rule, game) {
      const past = game.history({ verbose: true }), kind = kindAt(rule, past.length), fen = game.fen(), all = new Chess(fen).moves({ verbose: true });
      const list = rule.must && all.some((m) => m.captured) ? all.filter((m) => m.captured) : all, x = EXTRA[kind], me = game.turn(), foe = me === "w" ? "b" : "w";
      if (x) {
        const win = list.find((m) => x.won(m, checksOf(rule, past, me)));
        if (win) return [uci(win)];
        const next = EXTRA[kindAt(rule, past.length + 1)], checks = kindAt(rule, past.length + 1) === kind ? checksOf(rule, past, foe) : 0;
        const safe = next === EXTRA.xeques && checks < 2 ? list : list.filter((m) => { const g = new Chess(fen); g.move(m); return !g.moves({ verbose: true }).some((y) => next.won(y, checks)); });
        if (safe.length) return safe.length < all.length ? safe.map(uci) : null;
      }
      return list.length < all.length ? list.map(uci) : null;
    },
    // did the last move end the fight by the extra rule? {color: who won, "" for a draw, text}. f, me: the counters of the fight and the colour of the player
    ended(rule, game, f = {}, me = "w") {
      const past = game.history({ verbose: true }), m = past.pop();
      if (!m) return null;
      if (rule.max && f.slips >= rule.max) return { color: me === "w" ? "b" : "w", text: `Limite de deslizes: ${rule.name.toLowerCase()}.` };
      const x = EXTRA[kindAt(rule, past.length)];
      if (x && x.won(m, checksOf(rule, past, m.color))) return { color: m.color, text: x.end };
      if (rule.limit && past.length + 1 >= rule.limit * 2) {
        const d = worth(game.fen(), "w") - worth(game.fen(), "b");
        return { color: d > 0 ? "w" : d < 0 ? "b" : "", text: d ? "A conta chegou: vence quem tem mais peças." : "A conta chegou, e deu igual." };
      }
      return null;
    },
    // what the panel says about the extra rule now, or ""
    state(rule, game, me, f = {}) {
      if (rule.tag) return `Deslizes: ${f.slips || 0}${rule.max ? ` de ${rule.max}` : ""}.`;
      const past = game.history({ verbose: true }), kind = kindAt(rule, past.length), out = [], left = (n) => (n === 1 ? "Falta 1 lance" : `Faltam ${n} lances`);
      if (rule.kind === "rodizio") out.push(`Agora: ${EXTRA[kind].name.toLowerCase()}. ${left(Math.ceil((TURN - (past.length % TURN)) / 2))} para: ${EXTRA[kindAt(rule, past.length + TURN)].name.toLowerCase()}.`);
      if (kind === "xeques") out.push(`Xeques: você ${checksOf(rule, past, me)}, adversário ${checksOf(rule, past, me === "w" ? "b" : "w")}.`);
      if (rule.limit) out.push(`${left(Math.max(0, rule.limit - Math.floor(past.length / 2)))} para a conta.`);
      return out.join(" ");
    },
    // Névoa: squares that `me` occupies, attacks or can step on
    seen(fen, me) {
      const map = MC.pieceMap(fen), out = new Set(), up = me === "w" ? 1 : -1;
      for (let f = 0; f < 8; f++) for (let r = 0; r < 8; r++) {
        const sq = MC.FILES[f] + (r + 1), p = map[sq];
        if (!p || p.color !== me) { if (MC.attackers(map, f, r, me).length) out.add(sq); continue; }
        out.add(sq);
        if (p.type !== "p") continue;
        const one = MC.FILES[f] + (r + 1 + up);
        out.add(one);
        if (!map[one] && r === (me === "w" ? 1 : 6)) out.add(MC.FILES[f] + (r + 1 + 2 * up));
      }
      return out;
    },

    // ---------- one fight ----------
    fight(run) {
      if (W.old(run)) return OLD.fight(run);
      const streak = run.pacts.exposto ? 2 * STEP : run.cards.includes("folego") || (run.boost || {}).ritmo ? STEP : 0;
      return { points: 0, streak, top: 1, ideas: 0, calm: 0, vet: run.vet, back: W.signed(run, "ajudas") ? 0 : 1 }; // back: moves that may be taken back
    },
    // the multiplier before the cards that act on one move
    mult: (run, f) => (W.old(run) ? OLD.mult(run, f) : Math.min(run.cards.includes("maratona") ? 8 : 5, 1 + Math.floor(f.streak / STEP))),
    // where each marked piece of `me` stands now: {n0: "f3", r0: ""}, "" = captured
    track(start, moves, me) {
      const at = homes(start, me);
      for (const m of moves) {
        const gone = m.captured && (m.flags.includes("e") ? m.to[0] + m.from[1] : m.to);
        for (const k in at) if (at[k] && at[k] === gone && m.color !== me) at[k] = "";
        if (m.color !== me) continue;
        for (const k in at) if (at[k] === m.from) at[k] = m.to;
        if (/^O/.test(m.san)) { const rank = m.to[1], long = m.san.startsWith("O-O-O"); for (const k in at) if (at[k] === (long ? "a" : "h") + rank) at[k] = (long ? "d" : "f") + rank; }
      }
      return at;
    },
    // one move of the player: {f: new counters, gain, text, by: cards that acted, up: the multiplier grew, broke}. at: from track, before the move
    move(run, f, before, mv, at = {}) {
      if (W.old(run)) return { by: [], ...OLD.move(run, f, before, mv) };
      const g = new Chess(before), color = mv.color, was = W.mult(run, f), has = (id) => run.cards.includes(id), by = [], bonus = [], steps = []; // steps: the same sum, in the order the screen counts it
      g.move(mv);
      // a loose pawn is not a disaster, and neither is the piece that has just taken one of the same value
      const even = mv.captured && MC.VALUE[mv.captured] >= MC.VALUE[mv.piece];
      const loose = !g.in_checkmate() && MC.hangingSquares(g.fen()).some((h) => h.color === color && MC.VALUE[g.get(h.square).type] >= 3 && !(even && h.square === mv.to));
      // Tal: the piece that moved is the only one given, in a capture or a check
      const brave = loose && run.bless === "tal" && (mv.captured || g.in_check()) && !MC.hangingSquares(g.fen()).some((h) => h.color === color && h.square !== mv.to && MC.VALUE[g.get(h.square).type] >= 3);
      const seen = loose ? [] : C.motifs(before, mv), check = g.in_check(), hits = [...seen, check && "xeque", /^O/.test(mv.san) && "roque", mv.promotion && "promocao"].filter(Boolean);
      const foils = run.foils || {}, act = (id, name, v) => { by.push(id); bonus.push([name, v]); steps.push({ t: name, add: v, id }); };
      let base = mv.captured ? POINTS[mv.captured] : 0, vet = f.vet;
      const what = mv.captured ? [`${NAME[mv.captured]} ${base}`] : [];
      if (base) steps.push({ t: NAME[mv.captured], add: base });
      if (!loose) {
        for (const k of hits) {
          bonus.push(IDEAS[k]);
          steps.push({ t: IDEAS[k][0], add: IDEAS[k][1] });
          if (run.studies[k]) act("est-" + k, "Estudo", 15 * run.studies[k]);
        }
        if (mv.captured && mv.piece === "n" && has("cavalaria")) act("cavalaria", "Cavalaria", 30);
        if (mv.captured && mv.piece === "p" && has("infantaria")) act("infantaria", "Infantaria", 20);
        if (check && has("sino")) act("sino", "Sino", 20);
        if (mv.captured && MC.VALUE[mv.captured] === MC.VALUE[mv.piece] && has("balanca")) act("balanca", "Balança", 20);
        const mark = Object.keys(run.marks).find((k) => at[k] === mv.from);
        if (mv.captured && mark && run.marks[mark] === "dourado") { by.push("dourado"); what.push(`Dourado ${base}`); steps.push({ t: "Dourado", add: base, id: "dourado" }); base *= 2; }
        if (mv.captured && mark && run.marks[mark] === "veterano") { vet += 5; act("veterano", "Veterano", vet); }
        if (run.bless === "nimzowitsch" && seen.includes("cravada")) act("nimzowitsch", "Nimzowitsch", 40);
        if (run.bless === "petrosian" && (f.streak + 1) % 5 === 0) act("petrosian", "Petrosian", 20);
        if (steps.length) {
          if (run.bless === "morphy" && +before.split(" ")[5] <= 15) act("morphy", "Morphy", 20);
          for (const id of run.cards) if (foils[id] === "brilho") act(id, W.card(id).name + " brilhante", 10);
        }
      } else if (brave) act("tal", "Tal", 40);
      const sum = base + bonus.reduce((t, b) => t + b[1], 0), noisy = !!mv.captured || check;
      let mult = was, ideas = f.ideas, calm = f.calm;
      const times = (id, t) => { by.push(id); steps.push({ t, mult, id }); };
      if (was > 1) steps.push({ t: "Multiplicador", mult });
      if (!loose) {
        ideas = Math.min(5, ideas + (has("colecionador") ? seen.filter((k) => k !== "corredor").length : 0));
        if (sum) {
          if (mv.piece === "n" && has("estribo")) { mult += 2; times("estribo", "Estribo"); }
          if (mv.piece === "p" && has("corrente")) { mult += 2; times("corrente", "Corrente"); }
          if (ideas) { mult += ideas; times("colecionador", "Colecionador"); }
          if (run.bless === "capablanca" && W.late(before)) { mult += 2; times("capablanca", "Capablanca"); }
          for (const id of run.cards) if (foils[id] === "prisma") { mult += 1; times(id, W.card(id).name); }
        }
        if (has("paciencia")) {
          if (!noisy) calm = Math.min(8, calm + 1);
          else if (calm > 1) { mult += Math.floor(calm / 2); calm = 0; times("paciencia", "Paciência"); }
        }
        if (sum && has("ultimo") && W.late(before)) { mult *= 2; times("ultimo", "Último ato"); }
      }
      const gain = sum * mult, next = { ...f, streak: brave ? f.streak : loose ? 0 : f.streak + 1, points: f.points + gain, ideas, calm, vet }, now = W.mult(run, next);
      next.top = Math.max(f.top, now);
      return { f: next, gain, by, steps: gain ? steps : [], up: now > was, broke: loose && !brave && was > 1, text: gain ? `${[...what, ...bonus.map(([n, v]) => `${n} ${v}`)].join(" + ")}${mult > 1 ? `, vezes ${mult}` : ""} = ${gain}` : "" };
    },
    late: (fen) => MC.phaseOf(fen, 40) === "final",

    // ---------- between fights ----------
    // end of a fight -> {run: what goes on, or null when it is over, score, coins: list of [why, how many], met, top, saved: Ficha extra used, paid: the Promessa cost a token}
    // alive: marked pieces still on the board
    // star: the extra goal of the fight was reached
    end(run, f, res, moves, alive = [], star = false) {
      if (W.old(run)) return OLD.end(run, f, res, moves);
      if (res === .5) return { run, score: run.score, coins: [] }; // a draw costs nothing: same floor again
      const pacts = Object.fromEntries(Object.entries(run.pacts).map(([k, n]) => [k, k === "promessa" ? n : n - 1]).filter(([, n]) => n > 0)), base = { ...run, vet: f.vet, pacts };
      if (res !== 1) {
        const saved = run.items.includes("ficha"), fichas = run.fichas - (saved ? 0 : 1);
        return { run: fichas ? { ...(saved ? W.spend(base, "ficha") : base), fichas } : null, score: run.score, coins: [], saved };
      }
      const goal = W.goal(run), met = f.points >= goal, top = W.boss(run), heat = W.heat(run), score = run.score + Math.round(f.points * (1 + heat / 10)), coins = [["vitória", 4 + (W.kit(run).pay || 0)]];
      if (met) coins.push(["meta", 3]);
      const over = met ? Math.min(3, Math.floor((f.points - goal) / (goal * .25))) : 0, saved = Math.min(3, Math.floor(run.coins / 5));
      if (over) coins.push(["acima da meta", over]);
      if (star) coins.push(["objetivo", 2]);
      if (heat > 1) coins.push(["contrato", Math.floor(heat / 2)]);
      if (top) coins.push(["chefe", 3]);
      if (Object.keys(run.marks).some((k) => run.marks[k] === "escolta" && alive.includes(k))) coins.push(["escolta", 3]);
      const late = !!run.pacts.promessa && moves > 35;
      if (run.pacts.promessa && !late) coins.push(["promessa", coins.reduce((t, c) => t + c[1], 0)]);
      if (saved) coins.push(["guardadas", saved]);
      if (top) return { run: null, score, coins, met, top };
      const next = { ...base, floor: run.floor + 1, score, coins: run.coins + coins.reduce((t, c) => t + c[1], 0), fichas: late ? Math.max(1, run.fichas - 1) : run.fichas, shop: null, boost: {} };
      return { run: { ...next, offer: W.draw(next, "bau", (met ? 3 : 2) + ((run.boost || {}).bau ? 1 : 0)), box: W.box(next) }, score, coins, met, paid: late && run.fichas > 1 };
    },
    // what comes in the chest besides the card: nothing, two or four presents. {coins} or {idea: a level of this Estudo}
    box(run) {
      const rnd = random(`${run.seed}presente${run.floor}`), x = rnd(), ideas = CARDS.filter((c) => c.idea).map((c) => c.idea);
      return Array.from({ length: x < .07 ? 4 : x < .32 ? 2 : 0 }, () => (rnd() < .6 ? { coins: 2 } : { idea: ideas[Math.floor(rnd() * ideas.length)] }));
    },
    presents: (run, list) => list.reduce((r, x) => (x.idea ? { ...r, studies: { ...r.studies, [x.idea]: (r.studies[x.idea] || 0) + 1 } } : { ...r, coins: r.coins + x.coins }), run),
    // special version of a style card on this floor, or "": the same every time one looks
    foil(run, id) {
      if (W.old(run) || W.card(id).kind !== "estilo") return "";
      const x = random(`${run.seed}especial${run.floor}${id}`)();
      return x < .06 ? "brilho" : x < .11 ? "prisma" : x < .17 ? "leve" : "";
    },
    price: (run, id) => W.card(id).price + (W.foil(run, id) ? 2 : 0),
    // different cards that the player can use now
    draw(run, what, n) {
      const rnd = random(`${run.seed}${what}${run.floor}`), out = [];
      const open = CARDS.filter((c) => !run.cards.includes(c.id) && (c.kind !== "pacto" || (what === "bau" && !run.pact)) && (c.kind !== "reforco" || W.free(run).length) && (c.kind !== "ajuda" || !W.signed(run, "ajudas")));
      while (out.length < n && open.length > out.length) {
        const left = open.filter((c) => !out.includes(c.id)), kinds = Object.entries(KINDS).filter(([k]) => left.some((c) => c.kind === k));
        let x = rnd() * kinds.reduce((t, [, k]) => t + k[1], 0);
        const [kind] = kinds.find(([, k]) => (x -= k[1]) < 0) || kinds[0], list = left.filter((c) => c.kind === kind);
        out.push(list[Math.floor(rnd() * list.length)].id);
      }
      return out;
    },
    free: (run) => Object.keys(MARKS).filter((k) => !run.marks[k]), // pieces without a Reforço
    // why a card cannot be taken now, or ""
    slots: (run) => SLOTS + (W.kit(run).slots || 0) + run.cards.filter((id) => (run.foils || {})[id] === "leve").length,
    full: (run, id) => ({ estilo: run.cards.length >= W.slots(run) && W.foil(run, id) !== "leve" && `Seus ${W.slots(run)} espaços de estilo estão cheios. Venda uma carta antes.`, ajuda: run.items.length >= ITEMS && `Seus ${ITEMS} espaços de ajuda estão cheios.` }[W.card(id).kind] || ""),
    give(run, id, mark) {
      const c = W.card(id);
      if (c.kind === "estudo") return { ...run, studies: { ...run.studies, [c.idea]: (run.studies[c.idea] || 0) + 1 } };
      if (c.kind === "reforco") return { ...run, marks: { ...run.marks, [mark]: id } };
      if (c.kind === "pacto") return { ...run, pact: true, pacts: { ...run.pacts, [id]: c.fights }, coins: run.coins + (id === "penhor" ? 10 : 0) };
      return c.kind === "ajuda" ? { ...run, items: [...run.items, id] } : { ...run, cards: [...run.cards, id], foils: { ...run.foils, ...(W.foil(run, id) ? { [id]: W.foil(run, id) } : {}) } };
    },
    // the chest: one card, or none (id null); then the shop opens
    take(run, id, mark) {
      if (W.old(run)) return OLD.take(run, id);
      const next = W.presents(id ? W.give(run, id, mark) : run, run.box || []), saints = next.floor === 2 && !next.bless ? shuffle(X.SAINTS.map((x) => x.id), random(run.seed + "campeao")).slice(0, 3) : null;
      return { ...next, offer: null, box: null, saints, shop: { list: W.draw(next, "loja0", 3), rolls: 0 } };
    },
    bless: (run, id) => ({ ...run, bless: id, saints: null }),
    // the prize for passing by the shop, while nothing was bought or changed there
    skip(run) {
      if (W.old(run) || !run.shop || run.shop.rolls || run.shop.list.length < 3) return null;
      const list = Object.keys(X.SKIPS).filter((k) => (!W.boss(run) || !["moedas", "bau"].includes(k)) && (k !== "ficha" || run.fichas < W.tokens(run.grade, run.deck))), id = list[Math.floor(random(run.seed + "pular" + run.floor)() * list.length)];
      return { id, ...X.SKIPS[id] };
    },
    pass(run) {
      const { id } = W.skip(run), ideas = CARDS.filter((c) => c.idea).map((c) => c.idea), out = { ...run, shop: null };
      if (id === "moedas") return { ...out, coins: run.coins + 6 };
      if (id === "ficha") return { ...out, fichas: run.fichas + 1 };
      if (id === "estudo") return W.presents(out, [{ idea: ideas[Math.floor(random(run.seed + "pulado" + run.floor)() * ideas.length)] }]);
      return { ...out, boost: { ...run.boost, [id]: true } };
    },
    buy: (run, id, mark) => ({ ...W.give(run, id, mark), coins: run.coins - W.price(run, id), shop: { ...run.shop, list: run.shop.list.filter((x) => x !== id) } }),
    rollPrice: (run) => 2 + run.shop.rolls,
    roll(run) { const rolls = run.shop.rolls + 1; return { ...run, coins: run.coins - W.rollPrice(run), shop: { list: W.draw(run, "loja" + rolls, 3), rolls } }; },
    leave: (run) => ({ ...run, shop: null }),
    sellPrice: (id) => Math.floor(W.card(id).price / 2),
    sell: (run, id) => ({ ...W.spend(run, id), coins: run.coins + W.sellPrice(id) }),
    spend(run, id) {
      if (W.old(run)) return OLD.spend(run, id);
      const i = run.items.indexOf(id);
      return { ...run, cards: run.cards.filter((c) => c !== id), foils: Object.fromEntries(Object.entries(run.foils || {}).filter(([k]) => k !== id)), items: run.items.filter((_, k) => k !== i) };
    },
    // f: the counters of the fight. The first move taken back in it is free
    canHelp: (run, id, f) => (!run ? false : W.old(run) ? OLD.canHelp(run, id) : (id === "volta" && !!f && f.back > 0) || run.items.includes(id)),
    // everything the player holds: {id, n: level or fights left, mark}
    deck(run) {
      if (W.old(run)) return run.cards.map((id) => ({ id }));
      return [...(run.bless ? [{ id: run.bless }] : []), ...run.cards.map((id) => ({ id, foil: (run.foils || {})[id] })), ...Object.entries(run.studies).map(([k, n]) => ({ id: "est-" + k, n })), ...Object.entries(run.marks).map(([mark, id]) => ({ id, mark })), ...Object.entries(run.pacts).map(([id, n]) => ({ id, n })), ...run.items.map((id) => ({ id }))];
    },

    // ---------- what opens ----------
    // all = MC.profile towers by id. Three Torres to begin with, one more for each time at a top; who plays well has all
    open(all, level) { return level >= STRONG || Object.values(all).some((t) => t.grade > 2) ? LIST.length : Math.min(LIST.length, 3 + Object.values(all).reduce((n, t) => n + (t.tops || 0), 0)); },
    grades: (saved, level) => Math.max(saved.grade || 1, level >= STRONG ? 3 : 1),
    // how well one knows an opponent: lines of the story already told
    story: (id, foes) => { const f = foes[id], n = f ? f.w + f.d + f.l : 0; return (X.STORIES[id] || []).filter((_, i) => n >= X.MET[i]); },
    // pieces still standing, 0 to 1: the life bar anyone can count on the board
    life: OLD.life,
  };
  MC.tower = W;
})(window.MC);

"use strict";
// What the player collects by playing real games: blows landed, and what the favourite piece has lived. No screen code here.
(function (MC) {
  // concept = where the Biblioteca teaches it
  const LIST = [
    { id: "garfo", name: "Garfo", text: "Uma peça ataca duas ao mesmo tempo.", concept: "garfo" },
    { id: "cravada", name: "Cravada", text: "A peça da frente não pode sair: atrás há outra que vale mais.", concept: "cravada-absoluta" },
    { id: "espeto", name: "Espeto", text: "A peça de valor sai, e a de trás cai.", concept: "espeto" },
    { id: "descoberto", name: "Ataque descoberto", text: "Uma peça sai e abre o ataque de outra.", concept: "ataque-descoberto" },
    { id: "duplo", name: "Xeque duplo", text: "Duas peças dão xeque no mesmo lance.", concept: "xeque-duplo" },
    { id: "corredor", name: "Ataque no corredor", text: "Xeque na última fileira, com o rei preso.", concept: "corredor" },
    { id: "passant", name: "En passant", text: "O peão captura de passagem.", concept: "en-passant" },
    { id: "roque", name: "Roque", text: "O rei se esconde e a torre entra no jogo.", concept: "roque" },
    { id: "promocao", name: "Promoção", text: "O peão chega ao fim e vira outra peça.", concept: "promocao" },
    { id: "cavalo", name: "Promoção a cavalo", text: "Às vezes a dama não é a melhor escolha.", concept: "promocao" },
    { id: "mate", name: "Xeque-mate", text: "O rei está em xeque e não tem saída.", concept: "xeque-mate" },
    { id: "abafado", name: "Mate abafado", text: "Um cavalo dá mate em um rei cercado pelas próprias peças.", concept: "abafado" },
  ];
  // the favourite piece changes at each of these; the names agree with "peça"
  const RANKS = [[0, "Recruta"], [60, "Veterana"], [200, "Ilustre"], [500, "Lendária"]];

  const G = {
    LIST, RANKS,
    // blows of one move: a piece given away for nothing is not a blow
    seen(before, mv) {
      const g = new Chess(before), color = mv.color, out = [];
      if (!g.move({ from: mv.from, to: mv.to, promotion: mv.promotion })) return out;
      const after = g.fen(), mate = g.in_checkmate(), map = MC.pieceMap(after);
      if (mate || !MC.hangingSquares(after).some((h) => h.color === color && MC.VALUE[map[h.square].type] >= 3)) out.push(...MC.coach.motifs(before, mv));
      const king = Object.keys(map).find((s) => map[s].type === "k" && map[s].color !== color);
      if (MC.attackers(map, king.charCodeAt(0) - 97, +king[1] - 1, color).length > 1) out.push("duplo");
      if (mv.flags.includes("e")) out.push("passant");
      if (/^O/.test(mv.san)) out.push("roque");
      if (mv.promotion) out.push("promocao");
      if (mv.promotion === "n") out.push("cavalo");
      if (mate) {
        out.push("mate");
        const near = [-1, 0, 1].flatMap((f) => [-1, 0, 1].map((r) => (MC.FILES[king.charCodeAt(0) - 97 + f] || "") + (+king[1] + r))).filter((s) => /^[a-h][1-8]$/.test(s) && s !== king);
        if (map[mv.to].type === "n" && near.every((s) => map[s] && map[s].color !== color)) out.push("abafado");
      }
      return [...new Set(out)].filter((id) => LIST.some((x) => x.id === id));
    },
    // writes them down; returns the names of the new ones
    keep(ids, fen, san) {
      const all = { ...MC.profile.get().moves }, fresh = [];
      for (const id of ids) {
        if (!all[id]) fresh.push(LIST.find((x) => x.id === id).name);
        all[id] = all[id] ? { ...all[id], n: all[id].n + 1 } : { n: 1, at: Date.now(), fen, san };
      }
      if (ids.length) MC.profile.set("moves", all);
      return fresh;
    },
    // what each kind of piece lived in a game: a move 1, a check 2, a capture 3, the mate 10
    lived: (moves, me) => moves.filter((m) => m.color === me).reduce((t, m) => ({ ...t, [m.piece]: (t[m.piece] || 0) + 1 + (m.captured ? 3 : 0) + (/#$/.test(m.san) ? 10 : /\+$/.test(m.san) ? 2 : 0) }), {}),
    rank: (xp) => RANKS.filter(([n]) => xp >= n).length - 1, // 0 to 3
    // adds a game; returns the new rank of the favourite when it rose, or ""
    grow(moves, me) {
      const { type, xp } = MC.profile.get().fav, got = G.lived(moves, me), next = { ...xp };
      for (const t in got) next[t] = (next[t] || 0) + got[t];
      MC.profile.set("fav", { type, xp: next });
      return type && G.rank(next[type] || 0) > G.rank(xp[type] || 0) ? RANKS[G.rank(next[type])][1] : "";
    },
    // class of a piece on the board, for its owner
    look(type) { const f = MC.profile.get().fav, n = f.type === type ? G.rank(f.xp[type] || 0) : 0; return n ? "fav fav-" + n : ""; },
  };
  MC.golpes = G;
})(window.MC);

"use strict";
// Arena: a small set of chess rules for boards of any size, with or without kings, and what is played with it:
// the mini boards and the horde. No screen code here. The 8x8 game of the rest of the site is chess.js.
(function (MC) {
  const V = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
  const LINES = { r: [[0, 1], [0, -1], [1, 0], [-1, 0]], b: [[1, 1], [1, -1], [-1, 1], [-1, -1]] };
  LINES.q = LINES.k = [...LINES.r, ...LINES.b];
  const JUMPS = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
  const other = (c) => (c === "w" ? "b" : "w");

  // a position: {n: side of the board, cells: n*n of null or "wq", turn}. Cell 0 is the corner a8 of a common board
  const parse = (rows) => { const n = rows.length; return { n, turn: "w", cells: rows.flatMap((r) => [...r].map((c) => (c === "." ? null : (c < "a" ? "w" : "b") + c.toLowerCase()))) }; };
  const name = (s, i) => MC.FILES[i % s.n] + (s.n - Math.floor(i / s.n));

  // every move of a colour, the king left aside: [from, to]
  function raw(s, color, onlyTakes) {
    const { n, cells } = s, out = [];
    for (let i = 0; i < cells.length; i++) {
      const p = cells[i];
      if (!p || p[0] !== color) continue;
      const r = Math.floor(i / n), c = i % n, add = (y, x) => { if (y < 0 || x < 0 || y >= n || x >= n) return false; const q = cells[y * n + x]; if (q && q[0] === color) return false; if (q || !onlyTakes) out.push([i, y * n + x]); return !q; };
      if (p[1] === "p") {
        const d = color === "w" ? -1 : 1, y = r + d;
        if (y < 0 || y >= n) continue;
        if (!cells[y * n + c] && !onlyTakes) out.push([i, y * n + c]);
        for (const x of [c - 1, c + 1]) if (x >= 0 && x < n && cells[y * n + x] && cells[y * n + x][0] !== color) out.push([i, y * n + x]);
      } else if (p[1] === "n") for (const [y, x] of JUMPS) add(r + y, c + x);
      else for (const [y, x] of LINES[p[1]]) for (let k = 1; add(r + y * k, c + x * k) && p[1] !== "k"; k++);
    }
    return out;
  }
  const king = (s, color) => s.cells.indexOf(color + "k");
  const check = (s, color) => { const k = king(s, color); return k >= 0 && raw(s, other(color), true).some((m) => m[1] === k); };
  function make(s, [from, to]) {
    const cells = s.cells.slice(), p = cells[from], last = Math.floor(to / s.n);
    cells[from] = null;
    cells[to] = p[1] === "p" && (last === 0 || last === s.n - 1) ? p[0] + "q" : p;
    return { n: s.n, cells, turn: other(s.turn) };
  }
  const moves = (s) => raw(s, s.turn).filter((m) => !check(make(s, m), s.turn));
  // null while it goes on; {color: who won, or "" for a draw, text}
  function result(s) {
    if (moves(s).length) return s.cells.every((p) => !p || p[1] === "k") ? { color: "", text: "Só sobraram os reis. É empate." } : null;
    return check(s, s.turn) ? { color: other(s.turn), text: "Xeque-mate." } : { color: "", text: "O rei não está em xeque, mas não há lance. É empate." };
  }

  // ---------- the machine: looks a few moves ahead, then finishes the captures ----------
  const EDGE = 1e6;
  // for the side to move, in hundredths of a pawn
  function worth(s) {
    let t = 0;
    const mid = (s.n - 1) / 2;
    s.cells.forEach((p, i) => {
      if (!p) return;
      const r = Math.floor(i / s.n), c = i % s.n, near = s.n - Math.abs(r - mid) - Math.abs(c - mid), go = p[1] === "p" ? 6 * (p[0] === "w" ? s.n - 1 - r : r) : p[1] === "k" ? 0 : 3 * near;
      t += (p[0] === s.turn ? 1 : -1) * (V[p[1]] * 100 + go);
    });
    return t;
  }
  const first = (s, list) => list.map((m) => [m, s.cells[m[1]] ? 10 * V[s.cells[m[1]][1]] - V[s.cells[m[0]][1]] : 0]).sort((a, b) => b[1] - a[1]).map((x) => x[0]);
  function search(s, depth, low, high) {
    const own = king(s, s.turn);
    if (own < 0 && s.cells.some((p) => p === other(s.turn) + "k") && !s.cells.some((p) => p && p[0] === s.turn)) return -EDGE; // a horde with nobody left
    if (depth <= 0) {
      const now = worth(s);
      if (now >= high || depth < -3) return now;
      low = Math.max(low, now);
      for (const m of first(s, raw(s, s.turn, true))) {
        if (s.cells[m[1]][1] === "k") return EDGE;
        const v = -search(make(s, m), depth - 1, -high, -low);
        if (v >= high) return v;
        low = Math.max(low, v);
      }
      return low;
    }
    let any = false;
    for (const m of first(s, raw(s, s.turn))) {
      if (s.cells[m[1]] && s.cells[m[1]][1] === "k") return EDGE + depth;
      const next = make(s, m);
      if (own >= 0 && check(next, s.turn)) continue;
      any = true;
      const v = -search(next, depth - 1, -high, -low);
      if (v >= high) return v;
      low = Math.max(low, v);
    }
    return any ? low : own >= 0 && check(s, s.turn) ? -EDGE - depth : 0;
  }
  // miss = how much worse, in hundredths, a move may be and still be chosen
  function think(s, depth, miss = 0, rnd = Math.random) {
    const list = first(s, moves(s)).map((m) => [m, -search(make(s, m), depth - 1, -2 * EDGE, 2 * EDGE) + rnd() * 8]).sort((a, b) => b[1] - a[1]), good = list.filter((x) => x[1] >= list[0][1] - miss);
    return list.length ? good[Math.floor(rnd() * good.length)][0] : null;
  }

  // ---------- mini boards ----------
  const MINIS = {
    cinco: { name: "5 × 5", text: "Todas as peças, uma de cada. O peão anda uma casa por vez, e não há roque.", rows: ["rnbqk", "ppppp", ".....", "PPPPP", "RNBQK"] },
    seis: { name: "6 × 6", text: "Sem bispos, com dois cavalos. O peão anda uma casa por vez, e não há roque.", rows: ["rnqknr", "pppppp", "......", "......", "PPPPPP", "RNQKNR"] },
  };
  // strength by the level of the player: depth, and how much it may miss
  const LEVELS = [{ id: "leve", name: "Leve", depth: 1, miss: 120 }, { id: "normal", name: "Normal", depth: 2, miss: 40 }, { id: "firme", name: "Firme", depth: 3, miss: 0 }];

  // ---------- the horde: waves of different pieces, no king; the player keeps what survives ----------
  const ARMY = ["........", "........", "........", "........", "........", "........", "..PPPP..", "..RNKB.."];
  // each kind of wave: name and the pieces it is made of
  const WAVES = [["Cavalaria", "nnp"], ["Bispos", "bbp"], ["Infantaria", "ppp"], ["Torres", "rpp"], ["Mistura", "nbp"], ["Artilharia", "rbn"], ["Realeza", "qpn"]];
  const HELP = { p: "dois peões", n: "um cavalo", b: "um bispo", r: "uma torre" };
  // the wave that comes: {name, pieces}. Its weight grows slowly, and the heavy kinds wait
  function wave(k, rnd = Math.random) {
    const open = WAVES.slice(0, Math.min(WAVES.length, 2 + k)), [name, kinds] = k === 1 ? WAVES[2] : open[Math.floor(rnd() * open.length)], budget = Math.min(30, 2 + 2 * k), pieces = [];
    let left = budget;
    for (let i = 0; left > 0 && pieces.length < 12; i++) { const t = kinds[i % kinds.length], fit = V[t] <= left ? t : left >= 3 ? "n" : "p"; pieces.push(fit); left -= V[fit]; }
    return { name, pieces };
  }
  // places it on the two rows farthest away, never giving check nor taking for free at once
  function land(s, pieces, rnd = Math.random) {
    const cells = s.cells.slice();
    for (const t of pieces) {
      const free = [...Array(16).keys()].filter((i) => !cells[i]), ok = free.filter((i) => { const c = cells.slice(); c[i] = "b" + t; return !raw({ ...s, cells: c }, "b", true).some((m) => m[0] === i && s.cells[m[1]] && s.cells[m[1]][1] !== "p"); });
      const list = ok.length ? ok : free.filter((i) => { const c = cells.slice(); c[i] = "b" + t; return !check({ ...s, cells: c }, "w"); });
      if (list.length) cells[list[Math.floor(rnd() * list.length)]] = "b" + t;
    }
    return { ...s, cells, turn: "w" };
  }
  // help between waves, on the free squares nearest to home
  function help(s, t) {
    const cells = s.cells.slice(), rows = t === "p" ? [6, 5] : [7, 6];
    for (let k = 0; k < (t === "p" ? 2 : 1); k++) { const at = rows.flatMap((r) => [3, 4, 2, 5, 1, 6, 0, 7].map((c) => r * 8 + c)).find((i) => !cells[i]); if (at !== undefined) cells[at] = "w" + t; }
    return { ...s, cells };
  }
  const A = {
    parse, name, moves, make, check, king, result, think, wave, land, help, MINIS, LEVELS, HELP,
    army: () => parse(ARMY),
    alive: (s) => s.cells.filter((p) => p && p[0] === "b").length,
    // two offers of help, never the same
    offers: (k, rnd = Math.random) => { const all = ["p", "n", "b", ...(k % 3 ? [] : ["r"])], a = all[Math.floor(rnd() * all.length)], rest = all.filter((x) => x !== a); return [a, rest[Math.floor(rnd() * rest.length)]]; },
    // the horde lost, or the player did, or null. Without a legal move the player is out too
    horde: (s) => (!A.alive(s) ? "onda" : s.turn === "w" && !moves(s).length ? "fim" : null),
  };
  // ---------- save the position: three moves without losing anything ----------
  A.balance = (fen, me) => Object.values(MC.pieceMap(fen)).reduce((t, p) => t + (p.type === "k" ? 0 : V[p.type]) * (p.color === me ? 1 : -1), 0);
  A.TURNS = 3;
  A.FLEE = 6; // moves the last piece of a wave survives alone before it runs away: nobody chases a rook all night
  MC.arena = A;
})(window.MC);

"use strict";
// Time controls of real tournaments and the campeonato: 8 players, 5 rounds, the same clock for everyone. No screen code here.
(function (MC) {
  
  // steps: [what to do, screen, done?]. m = record of the player in this mode
  const MODES = {
    normal: {
      name: "Normal", icon: "clock", mins: [10, 5],
      about: "De 5 a 10 minutos por jogador. Dá para pensar em quase todo lance. É o melhor ritmo para aprender.",
      tips: ["Gaste pouco na abertura: guarde tempo para o meio-jogo.", "Pare nos momentos críticos: trocas, xeques e lances que não voltam atrás.", "Chegue ao final com pelo menos um quinto do tempo.", "Confira xeques, capturas e ameaças em todo lance, mesmo com pressa."],
      steps: [["Complete 5 linhas em Cálculo", "calculo", (p) => p.stats.calcSolved >= 5], ["Faça a aula Princípios da abertura", "aulas", (p) => !!p.lessons.abertura], ["Revise 1 partida", "revisao", (p) => p.stats.gamesReviewed >= 1], ["Jogue 3 partidas neste ritmo", "", (p, m) => m.n >= 3]],
    },
    blitz: {
      name: "Blitz", icon: "bolt", mins: [3],
      about: "3 minutos por jogador, cerca de 4 segundos por lance. Vence quem reconhece padrões e não se enrola.",
      tips: ["Jogue aberturas que você já conhece.", "Lance bom em 3 segundos vale mais que o melhor em 20.", "Se há só uma recaptura, planeje-a na vez do adversário.", "Com vantagem, troque peças: posição simples gasta menos relógio."],
      steps: [["Resolva 30 puzzles", "puzzles", (p) => p.stats.puzzlesSolved >= 30], ["Acerte 10 desafios contra o relógio", "desafios", (p) => p.evid.filter((e) => e.ok && (e.t || []).includes("relogio")).length >= 10], ["Acerte 30 perguntas em Reflexos", "reflexos", (p) => p.stats.drills >= 30], ["Jogue 5 partidas neste ritmo", "", (p, m) => m.n >= 5]],
    },
    bullet: {
      name: "Bullet", icon: "flame", mins: [1],
      about: "1 minuto por jogador. Treina o relógio e a mão, não o pensamento: jogue pouco e volte para os ritmos longos.",
      tips: ["Planeje o próximo lance enquanto o adversário pensa.", "Xeques e ameaças simples fazem o adversário gastar tempo.", "Não procure o melhor lance: procure um lance seguro.", "Saiba dar mate de dama e de torre sem pensar. É onde o tempo acaba."],
      steps: [["Acerte 60 perguntas em Reflexos", "reflexos", (p) => p.stats.drills >= 60], ["Cumpra 2 finais com objetivo", "treino", (p) => p.stats.goals >= 2], ["Jogue 5 partidas de Blitz", "", (p) => p.pace.blitz.n >= 5], ["Termine 3 partidas de Bullet sem perder no tempo", "", (p, m) => m.n - m.flag >= 3]],
    },
  };
  const ROUNDS = 5, FIELD = 8, YOU = "voce";
  const key = (a, b) => [a, b].sort().join("-");
  const MOVES = 40; // a typical game, to share the clock out

  // nobody plays the same rival twice: the best placed get the closest one still free
  function pair(list, met) {
    if (!list.length) return [];
    const [a, ...rest] = list;
    for (const b of rest) {
      if (met.includes(key(a.id, b.id))) continue;
      const more = pair(rest.filter((x) => x !== b), met);
      if (more) return [[a.id, b.id], ...more];
    }
    return null;
  }

  const C = {
    MODES, ROUNDS, YOU,
    // {mode, mins, round, live, first, met, players: [{id, r, pts}]}. live: a game of the current round has begun
    start(mode, mins, r, rnd = Math.random) {
      const from = Math.max(50, Math.min(2000 - 100 * (FIELD - 2), Math.round(r) - 300)), field = Array.from({ length: FIELD - 1 }, (_, i) => ({ id: "m" + (i + 1), r: from + 100 * i })); // seven machines around the player
      return { mode, mins, round: 0, live: false, first: rnd() < .5 ? "w" : "b", met: [], players: [{ id: YOU, r: Math.round(r), pts: 0 }, ...field.map((b) => ({ id: b.id, r: b.r, pts: 0 }))] };
    },
    over: (c) => c.round >= ROUNDS,
    color: (c) => ((c.first === "w") === (c.round % 2 === 0) ? "w" : "b"),
    pairs(c) { const list = [...c.players].sort((a, b) => b.pts - a.pts || b.r - a.r); return pair(list, c.met) || pair(list, []); },
    bot: (c, id) => ({ ...MC.coach.machine(c.players.find((p) => p.id === id).r, id), name: "Máquina " + id.slice(1) }),
    rival(c) { const [a, b] = C.pairs(c).find((p) => p.includes(YOU)); return a === YOU ? b : a; },
    // your result (1, .5, 0) closes the round: the other games are drawn by lot, following the ratings
    close(c, res, rnd = Math.random) {
      const pts = Object.fromEntries(c.players.map((p) => [p.id, p.pts])), R = Object.fromEntries(c.players.map((p) => [p.id, p.r])), pairs = C.pairs(c);
      for (const [a, b] of pairs) {
        let s = res;
        if (b === YOU) s = 1 - res;
        else if (a !== YOU) { const e = 1 / (1 + Math.pow(10, (R[b] - R[a]) / 400)), x = rnd(); s = x < e - .05 ? 1 : x < e + .05 ? .5 : 0; }
        pts[a] += s;
        pts[b] += 1 - s;
      }
      return { ...c, live: false, round: c.round + 1, met: [...c.met, ...pairs.map((p) => key(...p))], players: c.players.map((p) => ({ ...p, pts: pts[p.id] })) };
    },
    // best first. Equal points: who met stronger rivals (the sum of their points) stays ahead
    table(c) {
      const pts = Object.fromEntries(c.players.map((p) => [p.id, p.pts]));
      const buch = (id) => c.met.map((m) => m.split("-")).filter((m) => m.includes(id)).reduce((t, [a, b]) => t + pts[a === id ? b : a], 0);
      return c.players.map((p) => ({ ...p, tie: buch(p.id) })).sort((a, b) => b.pts - a.pts || b.tie - a.tie || b.r - a.r);
    },
    place: (c) => C.table(c).findIndex((p) => p.id === YOU) + 1,

    // how long an opponent thinks, in ms: its share of the clock, now more, now less
    think: (left, rnd = Math.random) => Math.max(120, Math.min(left * .25, (left / MOVES) * (.3 + 1.4 * rnd() * rnd()) + 100)),
    // the clock ran out, but the side with time left has a bare king, or king and one minor piece: a draw
    noMate(fen, winner) {
      const own = Object.values(MC.pieceMap(fen)).filter((p) => p.color === winner && p.type !== "k");
      return !own.length || (own.length === 1 && "nb".includes(own[0].type));
    },
    // what the clock says about a game. ms: time of each of the player's moves; left: time at the end
    clockTalk({ ms, mins, left, flagged, res }) {
      const n = ms.length;
      if (!n) return "";
      const secs = (x) => (x < 10000 ? (x / 1000).toFixed(1).replace(".", ",") : Math.round(x / 1000)) + " s", total = mins * 60000, goal = total / MOVES;
      const top = Math.max(...ms), avg = ms.reduce((a, b) => a + b, 0) / n;
      const facts = `Média de ${secs(avg)} por lance; o mais longo foi o ${ms.indexOf(top) + 1}º, com ${secs(top)}.`;
      if (flagged) return `O tempo acabou no lance ${n + 1}. ${facts} Neste ritmo, mire perto de ${secs(goal)}.`;
      if (res === 0 && left > total * .6) return `Sobrou mais da metade do relógio. ${facts} Você tinha tempo para conferir as respostas do adversário.`;
      if (left < total * .1) return `Terminou no aperto. ${facts} Jogue a abertura mais rápido e guarde o tempo para o fim.`;
      return `${facts} Bom uso do relógio.`;
    },
  };
  MC.cup = C;
})(window.MC);

"use strict";
// Daily goal, missions and what the player may put on the board. No screen code here.
(function (MC) {
  // `need` = [text, test]: shown while locked
  const level = (n) => [`Chegue ao nível ${n}`, () => MC.profile.level(MC.profile.xp()) >= n];
  MC.LOOKS = {
    pieces: [
      { id: "classico", name: "Clássicas" },
      { id: "silhueta", name: "Silhueta" },
      { id: "fichas", name: "Fichas com letras" },
      { id: "criaturas", name: "Criaturas", need: level(3) },
      { id: "ouro", name: "Ouro e vinho", need: ["Chegue ao topo da Torre Clássica", () => MC.profile.get().tower.tops >= 1] },
      { id: "holo", name: "Holográficas", need: ["Chegue ao topo da Torre da Tática", () => MC.profile.get().towers.tatica.tops >= 1] },
      { id: "neon", name: "Neon", need: ["Seja aprovado em uma prova do Curso", () => Object.values(MC.profile.get().exams).some((e) => e.pass)] },
    ],
    board: [
      { id: "azul", name: "Planilha" },
      { id: "madeira", name: "Madeira" },
      { id: "jardim", name: "Jardim" },
      { id: "obsidiana", name: "Obsidiana", need: ["Chegue ao topo da Torre Clássica", () => MC.profile.get().tower.tops >= 1] },
      { id: "feltro", name: "Mesa de feltro", need: ["Chegue ao topo da Torre da Tática", () => MC.profile.get().towers.tatica.tops >= 1] },
      { id: "cobre", name: "Cobre", need: ["Vença um desafio do mês: 15 dias de estudo", () => MC.habit.months() >= 1] },
      { id: "ameixa", name: "Ameixa", need: ["Chegue a uma sequência de 7 dias", () => MC.profile.streak() >= 7] },
    ],
    backdrop: [
      { id: "redemoinho", name: "Redemoinho" },
      { id: "mare", name: "Maré" },
      { id: "casas", name: "Casas" },
      { id: "arcada", name: "Arcada", need: ["Vença o 4º andar da Torre", () => MC.profile.get().tower.best >= 4] },
      { id: "brasas", name: "Brasas", need: ["Chegue ao topo da Torre Clássica", () => MC.profile.get().tower.tops >= 1] },
      { id: "naipes", name: "Losangos", need: ["Chegue ao topo da Torre da Tática", () => MC.profile.get().towers.tatica.tops >= 1] },
      { id: "liso", name: "Liso, sem desenho" },
    ],
    // colours of the whole site, dark ones; each is a line of css/tokens.css
    palette: [
      { id: "original", name: "Originais" },
      { id: "portatil", name: "Portátil verde", need: level(2) },
      { id: "fosforo", name: "Fósforo âmbar", need: level(5) },
      { id: "oito", name: "8 bits", need: ["Seja aprovado em três provas do Curso", () => Object.values(MC.profile.get().exams).filter((e) => e.pass).length >= 3] },
    ],
  };
  const saved = (k) => MC.profile.get().settings[k];
  const MISSIONS = [
    { key: "study", of: 3, text: "Acerte 3 exercícios do curso", go: "curso" },
    { key: "puzzles", of: 5, text: "Resolva 5 puzzles", go: "puzzles" },
    { key: "games", of: 1, text: "Jogue uma partida", go: "treino" },
    { key: "drills", of: 10, text: "Acerte 10 perguntas em Reflexos", go: "reflexos" },
  ];

  const MONTH = 15; // days of study that win the challenge of a month
  const inMonth = () => Object.keys(MC.profile.get().days).reduce((t, d) => ({ ...t, [d.slice(0, 7)]: (t[d.slice(0, 7)] || 0) + 1 }), {});

  const H = {
    // the challenge of the month is read from the calendar, so it never disagrees with it
    month: (date = new Date()) => ({ name: date.toLocaleDateString("pt-BR", { month: "long" }), now: inMonth()[date.toLocaleDateString("en-CA").slice(0, 7)] || 0, of: MONTH }),
    months: () => Object.values(inMonth()).filter((n) => n >= MONTH).length, // won so far
    open: (look) => !look.need || look.need[1](),
    // a look once in use stays, even if a streak ends
    free: (kind, look) => H.open(look) || saved(kind) === look.id,

    // looks opened since the last time, already marked as announced. The first time only takes note of what is open
    news() {
      const P = MC.profile, all = Object.entries(MC.LOOKS).flatMap(([kind, list]) => list.filter((x) => x.need && x.need[1]()).map((x) => ({ key: kind + ":" + x.id, name: x.name })));
      const old = P.get().freed, fresh = old ? all.filter((x) => !old.includes(x.key)) : [];
      if (!old || fresh.length) P.set("freed", [...(old || []), ...(old ? fresh : all).map((x) => x.key)]);
      return fresh.map((x) => x.name);
    },

    // three a day: the course always, two others that change with the date
    missions(date = new Date()) {
      const n = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000), today = MC.profile.today(), rest = MISSIONS.slice(1);
      return [MISSIONS[0], rest[n % 3], rest[(n + 1) % 3]].map((m) => ({ ...m, now: Math.min(m.of, today[m.key]) }));
    },
    // called after each gain; returns what has just been reached, once a day each
    check() {
      const P = MC.profile, today = P.today(), p = P.get(), out = [];
      if (MC.events.today() >= p.items && !p.hits[p.day.d]) { P.set("hits." + p.day.d, true); out.push("goal"); }
      if (p.stats.missions === p.day.missions && H.missions().every((m) => m.now >= m.of)) { P.set("stats.missions", p.stats.missions + 1); out.push("missions"); }
      return out;
    },
  };
  MC.habit = H;
})(window.MC);

"use strict";
// Caderno do Magno: what repeats over the games, what was overcome, the plan of the week, homework, sessions and the monthly report. No screen code here.
(function (MC) {
  const DAY = 86400000, WINDOW = 10, REPEAT = 3, CLEAN = 5; // a defect is one that shows up in 3 of the last 10 games; 5 games without it retire it
  const P = () => MC.profile, dayOf = (at) => new Date(at).toLocaleDateString("en-CA");
  // each kind of mistake: how it is said to the player, what trains it (theme of the puzzles, concept, mode of Pensar)
  const KIND = {
    mate: { name: "Deixar o rei levar mate", now: "o seu rei levou mate", focus: "Antes de cada lance, olhe os xeques do adversário.", theme: "mateIn2", concept: "seguranca-rei" },
    promocao: { name: "Deixar um peão promover", now: "um peão virou dama", focus: "Conte os passos de cada peão passado.", theme: "promotion", concept: "promocao" },
    indefesa: { name: "Deixar peça solta", now: "uma peça ficou solta", focus: "Antes de soltar a peça, pergunte quem defende a casa.", theme: "hangingPiece", concept: "peca-indefesa" },
    descoberto: { name: "Xeque descoberto", now: "um xeque descoberto pegou você", focus: "Olhe a peça que está atrás da peça que vai sair.", theme: "discoveredAttack", concept: "ataque-descoberto" },
    garfo: { name: "Cair em garfo", now: "você caiu em um garfo", focus: "Veja as casas de onde o cavalo e os peões atacam duas peças.", theme: "fork", concept: "garfo" },
    chance: { name: "Deixar passar uma chance", now: "o adversário errou e a chance passou", focus: "A cada lance dele, pergunte o que ficou solto.", theme: "hangingPiece", concept: "comparar-candidatos" },
    plano: { name: "Piorar a posição sem perceber", now: "a posição piorou aos poucos", focus: "Sem golpe na posição, melhore a sua pior peça.", mode: "plano", concept: "comparar-candidatos" },
  };
  const usable = (games) => games.filter((g) => Number.isFinite(g.acc)); // summaries from before the report existed have no kinds of mistake
  const list = (a) => new Intl.ListFormat("pt-BR").format(a);
  const times = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const thisWeek = (now) => { const d = new Date(now); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return dayOf(d); }; // the Monday

  const N = {
    KIND, WINDOW, REPEAT, CLEAN, list, times,

    // [{tag, n: games with it, of, games}] most frequent first. games: newest first
    defects(games = P().get().games) {
      const last = usable(games).slice(0, WINDOW), out = [];
      for (const tag in KIND) {
        const hit = last.filter((g) => g.tags[tag]);
        if (hit.length >= REPEAT && last.slice(0, CLEAN).some((g) => g.tags[tag])) out.push({ tag, n: hit.length, of: last.length, games: hit });
      }
      return out.sort((a, b) => b.n - a.n);
    },
    // was a defect, and the last 5 games are free of it
    overcome(games = P().get().games) {
      const all = usable(games), fresh = all.slice(0, CLEAN), old = all.slice(CLEAN, CLEAN + WINDOW);
      return fresh.length < CLEAN ? [] : Object.keys(KIND).filter((t) => !fresh.some((g) => g.tags[t]) && old.filter((g) => g.tags[t]).length >= REPEAT);
    },
    // writes down what was retired since the last time, and gives it back to be celebrated. One that returns leaves the shelf, without a word
    retire() {
      const r = { ...P().get().retired }, back = N.defects().map((d) => d.tag).filter((t) => r[t]), fresh = N.overcome().filter((t) => !r[t]);
      if (!back.length && !fresh.length) return [];
      back.forEach((t) => delete r[t]);
      fresh.forEach((t) => (r[t] = Date.now()));
      P().set("retired", r);
      return fresh;
    },

    // ---------- one remark and one invitation at the end of a game ----------
    // sum = MC.coach.game; {text, tag} — tag null when there was no serious mistake
    observe(sum) {
      const [tag] = Object.entries(sum.tags).sort((a, b) => b[1] - a[1])[0] || [];
      if (!tag) return { tag: null, text: sum.moves.length < 5 ? "Partida curta demais para tirar uma lição." : `Nenhum erro grave, com ${sum.acc}% de precisão.` };
      const d = N.defects().find((x) => x.tag === tag), at = sum.moves.find((m) => m.why && m.why.tag === tag);
      return { tag, text: `Notei uma coisa: no lance ${Math.floor(at.i / 2) + 1}, com ${at.san}, ${KIND[tag].now}.${d ? ` Aconteceu em ${d.n} das últimas ${d.of} partidas.` : ""}` };
    },
    // the position before the worst mistake of a game, to play again from there; and the ones worth converting or holding
    spots(d, sum) {
      const worst = sum.moves.filter((m) => m.bad).sort((a, b) => b.drop - a.drop)[0], out = [], base = { at: d.at, color: d.human, foe: d.names[d.human === "w" ? "b" : "w"] };
      const mine = d.ev.map((e) => MC.winProb(d.human === "w" ? e : -e)), turn = (i) => d.fens[i] && d.fens[i].split(" ")[1] === d.human && new Chess(d.fens[i]).moves().length > 0;
      if (worst && d.res !== 1) out.push({ ...base, kind: "revanche", fen: worst.fen });
      const won = mine.findIndex((p, i) => p >= .8 && p < .985 && turn(i)), hard = mine.findIndex((p, i) => p <= .3 && p > .06 && turn(i));
      if (won > 0 && d.res !== 1) out.push({ ...base, kind: "ganha", fen: d.fens[won] });
      if (hard > 0 && d.res === 0) out.push({ ...base, kind: "dificil", fen: d.fens[hard] });
      return out;
    },
    // where the game left the known openings: {name, i: half-move that left it, known: other moves that stay in the book}
    leave(d) {
      let last = -1, name = "";
      for (let i = 1; i < Math.min(d.fens.length, 31); i++) { const o = MC.openingFor(d.fens[i]); if (o) { last = i; name = o.name; } }
      if (last < 0 || last >= d.verbose.length) return { name, i: null, known: [] };
      const g = new Chess(d.fens[last]), known = g.moves().filter((san) => { g.move(san); const o = MC.openingFor(g.fen()); g.undo(); return !!o; });
      return { name, i: last, known: known.slice(0, 4) };
    },
    // everything a finished and analysed game leaves behind. d as in MC.openReport. Returns the sum
    file(d) {
      const sum = (d.sum = MC.coach.game(d)), p = P().get();
      const bad = sum.moves.filter((m) => m.bad && m.best).sort((a, b) => b.drop - a.drop).slice(0, d.few || Infinity).sort((a, b) => a.i - b.i);
      d.redo = bad.map((m) => MC.srs.addGameMistake(m.fen, m.best, { at: d.at || Date.now(), tag: m.why.tag, played: sum.all[m.i].uci, reply: d.best[m.i + 1] || "", concept: m.why.concept }));
      d.left = N.leave(d);
      if (sum.moves.length < 5 || !d.at) return sum; // fewer moves say nothing
      P().game({ at: d.at, flag: !!d.flag, ...MC.coach.record(sum, d.res), color: d.human, foe: d.names[d.human === "w" ? "b" : "w"], src: d.src || "site", mode: d.mode || "", open: d.left.name, out: d.left.i });
      const keep = (key, fresh, n) => fresh.length && P().set(key, [...fresh, ...p[key].filter((x) => !fresh.some((y) => y.fen === x.fen))].slice(0, n));
      keep("spots", N.spots(d, sum), 40);
      keep("album", sum.all.filter((m) => m.color === d.human && ["brilhante", "otimo"].includes(m.label)).map((m) => ({ at: d.at, fen: m.fen, uci: m.uci, label: m.label, foe: d.names[d.human === "w" ? "b" : "w"] })), 60);
      return sum;
    },

    // ---------- what was wanted against what happened ----------
    want(r, did) { P().set("wants", [{ at: Date.now(), r, did }, ...P().get().wants].slice(0, 200)); },
    intents() { return MC.coach.REASONS.filter((r) => r.id !== "nada").map((r) => { const all = P().get().wants.filter((w) => w.r === r.id); return { r, n: all.length, did: all.filter((w) => w.did).length }; }).filter((x) => x.n); },

    // ---------- plan of the week: three trainings, chosen on the first visit of the week and kept until Sunday ----------
    week(now = Date.now()) {
      const d = thisWeek(now), old = P().get().week;
      if (!old || old.d !== d) {
        const from = [...N.defects().map((x) => x.tag), ...MC.coach.report(P().get().games.slice(0, WINDOW)).tags.map(([t]) => t), "indefesa", "garfo", "mate", "plano"];
        const tags = [];
        for (const t of from) if (KIND[t] && tags.length < 3 && !tags.some((x) => KIND[x].theme === KIND[t].theme)) tags.push(t);
        P().set("week", { d, tags });
      }
      const w = P().get().week, since = new Date(w.d + "T00:00").getTime(), seen = P().get().evid.filter((e) => e.at >= since && e.ok && e.t);
      return w.tags.map((tag) => { const key = KIND[tag].theme || "pensar"; return { tag, ...KIND[tag], of: 8, now: Math.min(8, seen.filter((e) => e.t.includes(key)).length), own: N.defects().some((x) => x.tag === tag) }; });
    },

    // ---------- homework: one focus for the next five games ----------
    give(tag) { P().set("task", { tag, at: Date.now() }); },
    homework() {
      const t = P().get().task;
      if (!t || !KIND[t.tag]) return null;
      const games = usable(P().get().games).filter((g) => g.at > t.at).reverse().slice(0, CLEAN); // oldest first
      return { ...t, games: games.map((g) => ({ at: g.at, ok: !g.tags[t.tag] })), done: games.length === CLEAN, clean: games.filter((g) => !g.tags[t.tag]).length };
    },

    // ---------- "você de antes": a position missed a month ago or more ----------
    past(now = Date.now(), days = 30) {
      const all = MC.srs.mistakes().filter((m) => m.at && m.played), srs = MC.srs.all(), old = all.filter((m) => now - m.at >= days * DAY && !(srs[m.id] || {}).past);
      return { list: old.sort((a, b) => a.at - b.at), next: all.length && !old.length ? Math.min(...all.filter((m) => now - m.at < days * DAY).map((m) => m.at)) + days * DAY : null };
    },

    // ---------- bulletin of the month ----------
    month(y, m) {
      const games = usable(P().get().games).filter((g) => { const d = new Date(g.at); return d.getFullYear() === y && d.getMonth() === m; });
      const per = (f) => (games.length ? games.reduce((t, g) => t + f(g), 0) / games.length : 0);
      return { n: games.length, acc: Math.round(per((g) => g.acc)), bad: per((g) => g.bad), tags: Object.fromEntries(Object.keys(KIND).map((t) => [t, per((g) => (g.tags[t] ? 1 : 0))])) };
    },
    // what went up and what went down against the month before; both need three games to say anything
    bulletin(now = new Date()) {
      const a = N.month(now.getFullYear(), now.getMonth()), prev = new Date(now.getFullYear(), now.getMonth() - 1, 1), b = N.month(prev.getFullYear(), prev.getMonth()), up = [], down = [];
      if (a.n < 3) return { now: a, before: b, up, down, short: 3 - a.n };
      if (b.n < 3) return { now: a, before: b, up, down, short: 0 };
      if (Math.abs(a.acc - b.acc) >= 2) (a.acc > b.acc ? up : down).push(`Precisão: de ${b.acc}% para ${a.acc}%`);
      for (const t in KIND) { const x = Math.round(100 * a.tags[t]), z = Math.round(100 * b.tags[t]); if (Math.abs(x - z) >= 15) (x < z ? up : down).push(`${KIND[t].name}: de ${z}% para ${x}% das partidas`); }
      return { now: a, before: b, up, down, short: 0 };
    },

    // ---------- opponents ----------
    // res for the player: 1, 0.5 or 0
    met(id, res) {
      const all = P().get().foes, f = all[id] || { w: 0, d: 0, l: 0, last: [] }, k = res === 1 ? "w" : res === 0 ? "l" : "d";
      P().set("foes", { ...all, [id]: { ...f, [k]: f[k] + 1, last: [res, ...f.last].slice(0, 5) } });
    },
    rivalry(bot) {
      const f = P().get().foes[bot.id];
      if (!f || !f.last.length) return "";
      const run = f.last.findIndex((r) => r !== f.last[0]), n = run < 0 ? f.last.length : run, all = `No total: ${times(f.w, "vitória sua", "vitórias suas")}, ${times(f.l, "derrota", "derrotas")}${f.d ? ` e ${times(f.d, "empate", "empates")}` : ""}.`;
      const what = f.last[0] === 0 ? (n > 1 ? `${bot.name} venceu as últimas ${n}.` : `${bot.name} venceu a última.`) : f.last[0] === 1 ? (n > 1 ? `Você venceu as últimas ${n} contra ${bot.name}.` : `Você venceu a última contra ${bot.name}.`) : `A última com ${bot.name} terminou empatada.`;
      return `${what} ${all}`;
    },

    // ---------- coming back ----------
    // days since the last study before today; 0 for who never studied
    away(now = Date.now()) {
      const today = dayOf(now), last = Object.keys(P().get().days).filter((d) => d < today).sort().pop();
      return P().get().days[today] || !last ? 0 : Math.round((new Date(today + "T12:00") - new Date(last + "T12:00")) / DAY);
    },
    // how many exercises and puzzles wait for tomorrow
    tomorrow(now = Date.now()) {
      const d = new Date(now), end = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 2).getTime();
      return Object.values(MC.srs.all()).filter((s) => s.due > now && s.due < end).length;
    },

    // ---------- a session of 5, 15 or 30 minutes, made of what is pending ----------
    // due = reviews waiting; steps are ids that the screen knows how to open
    session(min, due) {
      const review = due ? ["rever"] : ["puzzles"];
      return { 5: review, 15: [...review, "curso", "pensar"], 30: [...review, "curso", "pensar", "partida"] }[min];
    },

    // ---------- Raio-X: one picture out of several games ----------
    xray(games) {
      const all = usable(games), r = MC.coach.report(all), res = (l) => ({ n: l.length, w: l.filter((g) => g.res === 1).length, d: l.filter((g) => g.res === .5).length, l: l.filter((g) => g.res === 0).length });
      const group = (key) => Object.entries(all.reduce((o, g) => { if (g[key]) (o[g[key]] = o[g[key]] || []).push(g); return o; }, {})).map(([k, l]) => ({ k, ...res(l), acc: Math.round(l.reduce((t, g) => t + g.acc, 0) / l.length) })).sort((a, b) => b.n - a.n);
      const bad = all.reduce((t, g) => t + g.bad, 0), timed = all.filter((g) => g.ms), rushed = timed.reduce((t, g) => t + g.fast, 0), slips = timed.reduce((t, g) => t + g.bad, 0);
      const share = Object.fromEntries(r.tags.map(([t]) => [t, all.filter((g) => g.tags[t]).length]));
      return { ...r, ...res(all), n: all.length, colors: group("color"), opens: group("open"), modes: group("mode"), share, bad: all.length ? bad / all.length : 0, fast: slips >= 5 ? Math.round((100 * rushed) / slips) : null, flags: all.filter((g) => g.flag).length, stage: N.enrol(all) };
    },
    // where to begin the course, by the mistakes and not by the rating of another site: loose pieces and mates first, then tactics, then plans
    enrol(games) {
      const all = usable(games);
      if (all.length < 5) return null;
      const per = (tags) => all.filter((g) => tags.some((t) => g.tags[t])).length / all.length;
      return per(["mate", "indefesa"]) >= .5 ? 0 : per(["garfo", "descoberto", "chance", "promocao"]) >= .4 ? 1 : per(["plano"]) >= .3 ? 2 : 3;
    },
    // openings of one player in public games, by colour. games: [{white: is he white, res for him, name}]
    lines(games) {
      return ["w", "b"].map((c) => {
        const mine = games.filter((g) => g.color === c), by = {};
        mine.forEach((g) => { const k = g.name || "Fora das aberturas conhecidas", o = (by[k] = by[k] || { name: k, moves: g.moves, n: 0, pts: 0 }); o.n++; o.pts += g.res ?? .5; });
        return { color: c, n: mine.length, list: Object.values(by).sort((a, b) => b.n - a.n).slice(0, 5) };
      });
    },
  };
  MC.notes = N;
})(window.MC);

"use strict";
// Revisão: what changed since the last look, each pattern over the games, the goal with its three steps, marked games and the lines against rivals. No screen code here.
(function (MC) {
  const WINDOW = 10, RECENT = 5, NEED = 8, ALLOW = 1, MARKS = 30, LINES = 20;
  const P = () => MC.profile.get(), usable = (games) => games.filter((g) => Number.isFinite(g.acc));
  const tagged = (games, tag) => games.filter((g) => g.tags[tag]).length;

  // what to ask before each move: the routine that takes the mistake away
  const HOW = {
    mate: ["Que xeques o adversário tem agora?", "Depois do meu lance, aparece algum xeque novo?", "O meu rei tem uma casa de fuga?"],
    promocao: ["Há um peão passado dele?", "Em quantos lances ele vira dama?", "O meu rei ou a minha torre chegam a tempo?"],
    indefesa: ["A casa para onde vou é atacada? Por quem?", "Quem defende a peça depois do lance?", "A peça que saiu deixou outra sozinha?"],
    descoberto: ["Que peça dele está atrás de outra?", "Se a da frente sair, o que fica na mira?", "O meu rei ou a minha dama estão nessa linha?"],
    garfo: ["De que casa o cavalo dele ataca duas peças minhas?", "Algum peão dele avança e ataca duas?", "As minhas peças valiosas ficaram no alcance de um mesmo salto?"],
    chance: ["O último lance dele deixou algo solto?", "Tenho xeque, captura ou ameaça?", "Antes de seguir o meu plano, vi o que ele largou?"],
    plano: ["Qual é a minha pior peça?", "Para que casa ela quer ir?", "O que ele quer fazer, e como impeço?"],
  };

  // moves of a line, as exercises: each position where it is the player's turn
  function items(line) {
    const g = new Chess(), out = [];
    for (const san of line.moves.split(" ")) {
      const fen = g.fen(), mine = g.turn() === line.color, m = g.move(san);
      if (!m) break;
      if (mine) out.push({ id: "riv:" + fen, fen, solution: [m.from + m.to + (m.promotion || "")], themes: ["rival"], theme: "rival", rating: null, meta: `Linha contra ${line.rival}: ${line.name}. Ache o lance da linha.` });
    }
    return out;
  }
  const lineId = (l) => `${l.rival.toLowerCase()}|${l.color}|${l.moves}`;
  const header = (pgn, k) => (new RegExp(`\\[${k} "([^"]*)"\\]`).exec(pgn) || [])[1] || "";

  const R = {
    HOW, WINDOW, RECENT, NEED, ALLOW, items, lineId,

    // ---------- since the last look ----------
    snapshot(games, now) {
      const w = usable(games).slice(0, WINDOW), per = (f) => (w.length ? w.reduce((t, g) => t + f(g), 0) / w.length : 0);
      return { at: now, ids: w.map((g) => g.at), acc: Math.round(per((g) => g.acc)), bad: per((g) => g.bad), tags: Object.fromEntries(Object.keys(MC.notes.KIND).map((t) => [t, tagged(w, t)]).filter((x) => x[1])) };
    },
    // {prev, cur}: it only moves when the analysed games changed, so the comparison stays until there is something new
    look(now = Date.now()) {
      const cur = R.snapshot(P().games, now), old = P().seenReview;
      if (!cur.ids.length) return null;
      if (old && old.cur.ids.join() === cur.ids.join()) return old;
      const next = { prev: old ? old.cur : null, cur };
      MC.profile.set("seenReview", next);
      return next;
    },
    // [{text, good}] from one look to the other
    changes({ prev, cur }) {
      if (!prev) return [];
      const out = [], fresh = cur.ids.filter((id) => !prev.ids.includes(id)).length, one = (x) => x.toFixed(1).replace(".", ",");
      if (fresh) out.push({ text: MC.notes.times(fresh, "partida nova analisada", "partidas novas analisadas"), good: true });
      if (cur.acc !== prev.acc) out.push({ text: `Precisão: de ${prev.acc}% para ${cur.acc}%`, good: cur.acc > prev.acc });
      if (one(cur.bad) !== one(prev.bad)) out.push({ text: `Erros por partida: de ${one(prev.bad)} para ${one(cur.bad)}`, good: cur.bad < prev.bad });
      for (const t in MC.notes.KIND) {
        const a = prev.tags[t] || 0, b = cur.tags[t] || 0;
        if (a >= MC.notes.REPEAT && b < MC.notes.REPEAT) out.push({ text: `${MC.notes.KIND[t].name}: deixou de se repetir`, good: true });
        if (a < MC.notes.REPEAT && b >= MC.notes.REPEAT) out.push({ text: `${MC.notes.KIND[t].name}: passou a se repetir`, good: false });
      }
      return out;
    },

    // ---------- each pattern over the games ----------
    studiedAt(tag) { const p = P(); return Math.max(p.studied[tag] || 0, (p.library[MC.notes.KIND[tag].concept] || {}).last || 0); },
    // state: gone (absent from the last five, present before), down, up, same, new (nothing older to compare)
    trends(games = P().games) {
      const all = usable(games), recent = all.slice(0, RECENT), old = all.slice(RECENT, RECENT + WINDOW), window = all.slice(0, WINDOW), out = [];
      for (const tag in MC.notes.KIND) {
        const n = tagged(window, tag), r = tagged(recent, tag), o = tagged(old, tag);
        if (!n && !o) continue;
        const now = recent.length ? r / recent.length : 0, before = old.length ? o / old.length : null;
        const state = !r && o && recent.length === RECENT ? "gone" : before === null ? "new" : now < before - .05 ? "down" : now > before + .05 ? "up" : "same";
        out.push({ tag, n, of: window.length, state, dots: window.map((g) => !!g.tags[tag]).reverse(), studied: R.studiedAt(tag) });
      }
      return out.sort((a, b) => (a.state === "gone") - (b.state === "gone") || b.n - a.n);
    },

    // ---------- the goal: learn, practise, apply ----------
    meta() { const m = P().meta; return m && MC.notes.KIND[m.tag] ? m : null; },
    setMeta(tag, now = Date.now()) { MC.profile.set("meta", { tag, at: now, done: 0 }); },
    dropMeta() { MC.profile.set("meta", null); },
    study(tag) { MC.profile.set("studied", { ...P().studied, [tag]: Date.now() }); },
    mistakesOf(tag) { return MC.srs.mistakes().filter((m) => m.tag === tag); },
    steps(meta = R.meta()) {
      const k = MC.notes.KIND[meta.tag], p = P(), theme = k.theme || "pensar", mine = new Set(R.mistakesOf(meta.tag).map((m) => m.id));
      const lesson = ((p.library[k.concept] || {}).last || 0) >= meta.at;
      const hits = new Set(p.evid.filter((e) => e.at >= meta.at && e.ok && (mine.has(e.id) || (e.t && e.t.includes(theme)))).map((e) => e.id)).size;
      const games = usable(p.games).filter((g) => g.at > meta.at).slice(0, RECENT), bad = tagged(games, meta.tag), ok = games.length === RECENT && bad <= ALLOW;
      const practice = Math.min(NEED, hits);
      return { lesson, practice, apply: { n: games.length, bad, ok, marks: games.map((g) => !g.tags[meta.tag]).reverse() }, reached: lesson && practice >= NEED && ok };
    },
    // true only the time the goal is reached
    check(now = Date.now()) {
      const m = R.meta();
      if (!m || m.done || !R.steps(m).reached) return false;
      MC.profile.set("meta", { ...m, done: now });
      return true;
    },

    // ---------- marked games, kept with the game itself so they open without searching ----------
    gameKey: (g) => [g.src, g.whiteName, g.blackName, header(g.pgn, "UTCDate") || header(g.pgn, "Date"), header(g.pgn, "UTCTime") || header(g.pgn, "EndTime") || g.pgn.slice(-60)].join("|"),
    marked(g) { const k = R.gameKey(g); return P().marks.some((x) => R.gameKey(x) === k); },
    // returns whether it is marked now
    mark(g) {
      const k = R.gameKey(g), rest = P().marks.filter((x) => R.gameKey(x) !== k), on = rest.length === P().marks.length;
      const { label, pgn, whiteName, blackName, user, mode, src } = g;
      MC.profile.set("marks", on ? [{ label, pgn, whiteName, blackName, user, mode, src }, ...rest].slice(0, MARKS) : rest);
      return on;
    },

    // ---------- lines against a rival ----------
    hasLine(l) { return P().lines.some((x) => lineId(x) === lineId(l)); },
    saveLine(l) {
      if (!items(l).length) return false;
      MC.profile.set("lines", [{ rival: l.rival, name: l.name, color: l.color, moves: l.moves }, ...P().lines.filter((x) => lineId(x) !== lineId(l))].slice(0, LINES));
      return true;
    },
    dropLine(l) { MC.profile.set("lines", P().lines.filter((x) => lineId(x) !== lineId(l))); },
    lineItems() { return [...new Map(P().lines.flatMap(items).map((x) => [x.id, x])).values()]; },
  };
  MC.reviewPlan = R;
})(window.MC);

"use strict";
// The openings of the player's own public games, as a tree: which moves were played in each position and how the games ended. No screen code here.
(function (MC) {
  const PLIES = 24, GAMES = 200, WEAK = 4, LOW = .4; // half-moves kept of each game; games kept; times a line needs before it says anything; share of the points that is low

  // the first moves of a PGN, without reading the whole game: only what the rules accept. "" when it starts from another position
  function opening(pgn) {
    if (/\[(SetUp "1"|FEN )/.test(pgn)) return "";
    const text = pgn.replace(/^\s*\[.*\]\s*$/gm, "").replace(/\{[^}]*\}/g, " "), g = new Chess();
    for (const word of text.split(/\s+/)) {
      const san = word.replace(/^\d+\.+/, "").replace(/[!?]+$/, "");
      if (!san || /^\$\d+$/.test(san)) continue;
      if (g.history().length >= PLIES || !g.move(san)) break;
    }
    return g.history().join(" ");
  }
  const RES = { "1-0": 1, "0-1": 0, "1/2-1/2": .5 };
  const starts = (line, path) => !path || line === path || line.startsWith(path + " ");
  const sum = (list) => { const t = { n: list.length, w: 0, d: 0, l: 0 }; list.forEach((g) => t[g.r === 1 ? "w" : g.r === .5 ? "d" : "l"]++); return { ...t, pts: t.n ? (t.w + t.d / 2) / t.n : 0 }; };

  const B = {
    PLIES, GAMES, WEAK, LOW, opening,
    // {c: colour, r: result for the player, m: moves} of a game as the search brings it; null when it does not count
    read(g, user) {
      const c = g.whiteName.toLowerCase() === user ? "w" : g.blackName.toLowerCase() === user ? "b" : null, res = RES[(/\[Result "([^"]*)"\]/.exec(g.pgn) || [])[1]];
      if (!c || res === undefined) return null;
      const m = opening(g.pgn);
      return m ? { c, r: c === "w" ? res : 1 - res, m } : null;
    },
    // what was kept in the browser is an outside value too
    clean(k) {
      if (!k || typeof k.user !== "string" || !Array.isArray(k.games)) return null;
      const games = k.games.filter((g) => g && ["w", "b"].includes(g.c) && [0, .5, 1].includes(g.r) && typeof g.m === "string" && g.m).slice(0, GAMES);
      return games.length ? { user: k.user.slice(0, 40), site: k.site === "chesscom" ? "chesscom" : "lichess", at: +k.at || 0, games } : null;
    },
    of: (games, c) => games.filter((g) => g.c === c),
    total: (games, path) => sum(games.filter((g) => starts(g.m, path))),
    // [{san, n, w, d, l, pts}] of a position, the most played first
    next(games, path) {
      const by = new Map(), at = path ? path.split(" ").length : 0;
      for (const g of games) {
        if (!starts(g.m, path)) continue;
        const san = g.m.split(" ")[at];
        if (san) by.set(san, [...(by.get(san) || []), g]);
      }
      return [...by].map(([san, list]) => ({ san, ...sum(list) })).sort((a, b) => b.n - a.n || b.pts - a.pts);
    },
    isLow: (x) => x.n >= WEAK && x.pts < LOW,
    // the line that costs most points against what the player usually makes: {path, n, pts} or null. Ends after a move of the player, from the third half-move on
    leak(games, color) {
      const mine = B.of(games, color), usual = sum(mine).pts, by = new Map();
      for (const g of mine) {
        const m = g.m.split(" ");
        for (let i = 3; i <= Math.min(m.length, 12); i++) if ((i % 2 === 1) === (color === "w")) { const k = m.slice(0, i).join(" "); by.set(k, [...(by.get(k) || []), g]); }
      }
      let best = null;
      for (const [path, list] of by) {
        const s = sum(list), cost = (usual - s.pts) * s.n;
        if (s.n < WEAK || s.pts >= Math.min(LOW + .1, usual - .05)) continue;
        if (!best || cost > best.cost + 1e-9 || (Math.abs(cost - best.cost) < 1e-9 && path.length > best.path.length)) best = { path, ...s, cost }; // the same games: the longer line says more
      }
      return best;
    },
  };
  MC.ownBook = B;
})(window.MC);

"use strict";
// Reflexos: the questions of each quick training. No screen code here.
(function (MC) {
  const pick = (a, rnd) => a[Math.floor(rnd() * a.length)];
  const uciOf = (m) => m.from + m.to + (m.promotion || "");

  // What the side to move wins, in points, by capturing on a square with both sides free to stop.
  function exchange(game, sq) {
    const m = game.moves({ verbose: true }).filter((x) => x.to === sq && x.captured).sort((a, b) => MC.VALUE[a.piece] - MC.VALUE[b.piece])[0];
    if (!m) return 0;
    game.move(m);
    const v = MC.VALUE[m.captured] - exchange(game, sq);
    game.undo();
    return Math.max(0, v);
  }
  // points won or lost on the arrival square of a move
  function net(fen, move) {
    const g = new Chess(fen), m = g.move(move);
    return (m.captured ? MC.VALUE[m.captured] : 0) - exchange(g, m.to);
  }

  const D = {
    exchange, net,
    // secs = the round has a clock; count = number of questions; neither = ends at the first error
    MODES: {
      casas: { name: "Coordenadas", secs: 45, text: "Magno diz a casa, você clica nela. O tabuleiro vira de lado sem avisar." },
      ameaca: { name: "Qual é a ameaça?", count: 10, text: "Não é a sua vez de atacar: ache o que o adversário quer fazer. É o hábito que mais salva peças." },
      seguro: { name: "Lance seguro?", count: 10, text: "A seta mostra um lance. Diga se a peça fica segura na casa nova, contando as trocas." },
      xeques: { name: "Xeques e capturas", count: 6, text: "Mostre no tabuleiro cada xeque e cada captura de quem joga. Só depois escolha o melhor lance." },
      corrida: { name: "Corrida", secs: 180, text: "Puzzles contra o relógio. Acertos seguidos dão tempo, erro tira 10 segundos." },
      semerro: { name: "Sem errar", text: "Puzzles cada vez mais difíceis, sem relógio. Termina no primeiro erro." },
    },
    // seconds won when the run of right answers reaches 5, 12, 20, 30, then every 10
    bonus: (run) => ({ 5: 3, 12: 5, 20: 7, 30: 10 })[run] || (run > 30 && run % 10 === 0 ? 10 : 0),

    square(last, rnd = Math.random) { // never the same column or row twice in a row
      const free = (all, c) => [...all].filter((x) => !last || x !== c);
      return pick(free(MC.FILES, last && last[0]), rnd) + pick(free("12345678", last && last[1]), rnd);
    },
    // positions where one move of the attacker decides at once
    threats: (set) => set.filter((p) => p.themes.includes("mateIn1") || (p.themes.includes("hangingPiece") && new Chess(p.fen).get(p.solution[0].slice(2, 4)))),
    // did the player point at the arrival square of a threat? any mate counts
    isThreat(p, sq) {
      if (sq === p.solution[0].slice(2, 4)) return true;
      if (!p.themes.includes("mateIn1")) return false;
      return new Chess(p.fen).moves({ verbose: true }).some((m) => m.to === sq && m.san.endsWith("#"));
    },
    // every check and capture of the side to move, one for each pair of squares: what to look at before anything else
    forcing(fen) {
      const all = new Map();
      for (const m of new Chess(fen).moves({ verbose: true })) {
        const check = /[+#]$/.test(m.san);
        if (!check && !m.captured) continue;
        const k = m.from + m.to, had = all.get(k);
        if (!had || (check && !had.check)) all.set(k, { uci: k, san: m.san, check, capture: !!m.captured }); // of the promotions, the one that checks
      }
      return [...all.values()];
    },
    // positions with enough to find, and not too much
    busy: (set, rnd = Math.random) => { const out = []; for (const p of [...set].sort(() => rnd() - .5)) { const n = D.forcing(p.fen).length; if (n >= 2 && n <= 6) out.push(p); if (out.length === D.MODES.xeques.count) break; } return out; },
    // {fen, uci, safe, net}: half of them safe; only moves with something to think about
    safety(set, rnd = Math.random) {
      const want = rnd() < .5;
      for (let i = 0; i < 60; i++) {
        const fen = pick(set, rnd).fen, g = new Chess(fen);
        if (g.in_check()) continue;
        const moves = g.moves({ verbose: true }).filter((m) => m.piece !== "k" && !m.promotion && !m.san.includes("#")).map((m) => ({ m, net: net(fen, m) }));
        const fit = moves.filter(({ m, net: n }) => (n >= 0) === want && (!want || m.captured || attacked(fen, m)));
        if (fit.length) { const x = pick(fit, rnd); return { fen, uci: uciOf(x.m), safe: want, net: x.net }; }
      }
      return null;
    },
  };
  // is the arrival square under the opponent's eye?
  function attacked(fen, move) { const g = new Chess(fen); g.move(move); return g.moves({ verbose: true }).some((x) => x.to === move.to && x.captured); }
  MC.drills = D;
})(window.MC);

"use strict";
// Magno's voice (recorded tips, murmur for the rest), and effects and one song for each area, both made here with no audio files.
// Nothing plays before the player accepts sound and touches the page.
(function (MC) {
  const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
  const set = () => MC.profile.get().settings;
  let ctx = null, out = null, band = null, noise = null;

  function wake() {
    if (!window.AudioContext) return false;
    if (!ctx) {
      ctx = new AudioContext();
      out = ctx.createGain();
      band = ctx.createGain(); // the music, lowered while Magno speaks
      band.connect(out);
      out.connect(ctx.destination);
      const b = (noise = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate)), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    out.gain.value = (set().volume / 100) ** 2;
    if (ctx.state === "suspended" && !document.hidden) ctx.resume().catch(() => {});
    return true;
  }

  // one note: opts {type, vol, attack, dur, low (lowpass), wob (pitch wobble, in cents, like a worn tape), to (bus)}
  function note(midi, at, o) {
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = o.type || "sine";
    osc.frequency.value = hz(midi);
    if (o.wob) { osc.detune.setValueAtTime(-o.wob, at); osc.detune.linearRampToValueAtTime(o.wob, at + o.dur * .4); osc.detune.linearRampToValueAtTime(-o.wob, at + o.dur); }
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(o.vol, at + (o.attack || .005));
    g.gain.exponentialRampToValueAtTime(.0001, at + o.dur);
    let end = osc.connect(g);
    if (o.low) { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = o.low; end = g.connect(f); }
    end.connect(o.to || out);
    osc.start(at);
    osc.stop(at + o.dur + .02);
  }
  function brush(at, vol, dur, to) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise;
    f.type = "highpass";
    f.frequency.value = 5000;
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(.0001, at + dur);
    s.connect(f).connect(g).connect(to || out);
    s.start(at, Math.random() * .2, dur + .02);
  }

  // ---------- Magno's voice: a low, slow murmur, one vowel per syllable ----------
  const VOWELS = { a: [700, 1150], e: [480, 1700], i: [300, 2050], o: [480, 850], u: [320, 750] };
  let talk = 0; // number of the current speech; a newer one silences the older
  // text -> [{v: vowel, at: seconds}] and the total length
  function syllables(text) {
    const list = [];
    let t = 0;
    for (const m of MC.plain(text).matchAll(/([aeiou])[aeiou]*|[.!?:]+|,/g)) {
      if (m[1]) { list.push({ v: m[1], at: t }); t += .17; } else t += m[0] === "," ? .16 : .34;
      if (list.length >= 36) break; // a long text is read by the eyes
    }
    return { list, end: t };
  }
  let voices = null;
  function murmur(text, done) {
    const { list, end } = syllables(text), start = ctx.currentTime + .05, id = ++talk, bus = ctx.createGain();
    murmur.bus = bus;
    bus.connect(out);
    list.forEach(({ v, at }, i) => {
      const t = start + at, osc = ctx.createOscillator(), left = list.length - i;
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(98 + 9 * Math.sin(i * 1.7) - (left < 4 ? 10 : 0), t); // sentences fall at the end
      osc.frequency.linearRampToValueAtTime(92 + 9 * Math.sin(i * 1.7) - (left < 4 ? 14 : 0), t + .15);
      VOWELS[v].forEach((f, k) => {
        const b = ctx.createBiquadFilter(), g = ctx.createGain();
        b.type = "bandpass";
        b.frequency.value = f;
        b.Q.value = 7;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(k ? .22 : .5, t + .04);
        g.gain.linearRampToValueAtTime(0, t + .16);
        osc.connect(b).connect(g).connect(bus);
      });
      osc.start(t);
      osc.stop(t + .18);
    });
    setTimeout(() => { if (talk === id) finish(done); }, (end + .1) * 1000);
  }
  function finish(done) { if (band) band.gain.setTargetAtTime(1, ctx.currentTime, .4); done(); }
  const ptVoice = () => (window.speechSynthesis ? speechSynthesis.getVoices().find((v) => /^pt/i.test(v.lang) && v.localService) : null); // local only: the text must not leave the device
  function read(text, done) {
    const u = new SpeechSynthesisUtterance(text), id = ++talk;
    u.voice = ptVoice();
    u.lang = u.voice.lang;
    u.rate = .85;
    u.pitch = .6;
    u.volume = (set().volume / 100);
    u.onend = u.onerror = () => { if (talk === id) finish(done); };
    speechSynthesis.speak(u);
  }

  // ---------- Music: one song for each area ----------
  // Four grooves of the same family, in D minor: a short hook that comes back, a bass off the beat, and layers that enter and leave every
  // 4 bars, so that the loop is easy to remember and slow to tire. All composed here.
  // chords: notes over C3 = 48, root first
  const CHORDS = {
    // Partida: only what everyone can see on the board changes it (phase, check, pieces won or lost). The engine's opinion would be a hint
    calm: [[50, 57, 60, 64, 65], [46, 57, 58, 62, 65], [43, 58, 62, 65, 69], [45, 55, 61, 64, 67]],
    ahead: [[53, 57, 60, 64, 67], [48, 55, 60, 62, 64], [46, 57, 58, 62, 65], [48, 58, 60, 64, 67]],
    behind: [[50, 57, 60, 62, 65], [51, 55, 58, 62, 65], [43, 58, 62, 64, 69], [45, 55, 58, 61, 64]],
    check: [[45, 55, 58, 61, 64]],
    estudar: [[48, 55, 60, 62, 64], [53, 57, 60, 64, 67], [50, 57, 60, 64, 65], [43, 58, 62, 65, 69]],
    praticar: [[43, 58, 62, 65, 69], [48, 58, 62, 64, 69], [53, 57, 60, 64, 67], [50, 57, 60, 64, 65]],
    torre: [[50, 57, 62, 65], [50, 58, 62, 65], [51, 58, 63, 67], [45, 57, 61, 64]],
    torreCheck: [[44, 56, 59, 62, 65]],
  };
  // gain: measured so that every song is heard as loud as Praticar (BS.1770). 16 steps a bar. bass: distance from the root; hook: 4 bars of [step, note]
  const _ = null, SONGS = {
    // lazy and sly: the bass answers the hook
    jogar: { bpm: 84, gain: .95, swing: .3, bass: [0, _, _, 0, _, _, 7, _, 10, _, 12, _, _, 7, _, _],
      hook: [[[0, 69], [3, 72], [6, 69], [10, 67], [12, 65]], [[2, 67], [4, 69], [7, 65], [10, 62]], [[0, 69], [3, 72], [6, 74], [10, 72], [12, 69]], [[2, 67], [4, 65], [7, 67], [11, 64]]] },
    // half asleep, for reading: no drums and a hook of three notes
    estudar: { bpm: 66, gain: 2.1, swing: .2, bass: [0, _, _, _, _, _, 7, _, _, _, _, _, _, _, _, _],
      hook: [[[4, 72], [7, 69], [10, 67]], [], [[4, 72], [7, 69], [10, 74]], []] },
    // light feet: stabs off the beat
    praticar: { bpm: 98, gain: 1, swing: .24, bass: [0, _, 0, _, _, 12, _, _, 7, _, _, 10, _, 12, _, 7],
      hook: [[[2, 74], [3, 72], [6, 69], [8, 70]], [[2, 74], [3, 72], [6, 69], [8, 67]], [[2, 72], [3, 69], [6, 67], [8, 69], [11, 72]], [[4, 65], [6, 67], [8, 69]]] },
    // the climb: the same steps over and over, and a half tone of menace in the third bar
    torre: { bpm: 108, gain: 1, swing: 0, bass: [0, _, 0, 12, _, 0, _, 0, 0, _, 0, 12, _, 10, 7, _],
      hook: [[[0, 74], [3, 77], [6, 74], [8, 81], [11, 79], [14, 77]], [[0, 74], [3, 77], [6, 74], [8, 70], [11, 72]], [[0, 75], [3, 79], [6, 75], [8, 82], [11, 79], [14, 75]], [[0, 73], [4, 76], [8, 81], [12, 79]]] },
  };
  // mood {song, phase, check, lead: pieces ahead or behind, hurry, floor 0-7} + bar number -> what to play
  MC.jazz = function (mood, bar) {
    const song = mood.song || "jogar", s = SONGS[song], end = song === "jogar" && mood.phase === "final", early = song === "jogar" && mood.phase === "abertura";
    const kind = song === "jogar" ? (mood.check ? "check" : mood.lead >= 3 ? "ahead" : mood.lead <= -3 ? "behind" : "calm") : song === "torre" && mood.check ? "torreCheck" : song, list = CHORDS[kind];
    const [root, ...chord] = list[bar % list.length], part = (bar >> 2) % 4; // 0 groove, 1 hook, 2 hook and answer, 3 almost nothing: the ear rests
    const checked = kind === "check" || kind === "torreCheck";
    return {
      song, kind, chord, root, part, swing: s.swing, gain: s.gain * (end ? 1.45 : 1),
      bpm: s.bpm + (end ? -14 : 0) + (song === "torre" ? 4 * (mood.floor || 0) : 0) + (mood.hurry ? 14 : 0),
      bass: s.bass.map((d, i) => (d === null || (end && i % 8) ? null : root + d)),
      hook: checked || part === 0 || part === 3 ? [] : s.hook[bar % 4], // in check the tune stops: only the pulse stays
      drums: song !== "estudar" && !end && !(part === 3 && song !== "torre") && !(early && part === 0),
    };
  };
  let timer = null, moodOf = null, playing = "", bar = 0, when = 0, bus = null; // bus: the bar being written, at the volume of its song
  function kick(at) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(130, at);
    o.frequency.exponentialRampToValueAtTime(42, at + .11);
    g.gain.setValueAtTime(.24, at);
    g.gain.exponentialRampToValueAtTime(.0001, at + .16);
    o.connect(g).connect(bus);
    o.start(at);
    o.stop(at + .18);
  }
  // One bar, in steps of a sixteenth. Every song has the same instruments; what changes is how each one plays
  const PLAY = {
    jogar(p, t, n) {
      p.chord.forEach((m, i) => { n(m, 0, { vol: .042, dur: t(13), attack: .03 + i * .015, wob: 9 }); if (p.drums) n(m, t(10), { vol: .022, dur: t(3) }); });
      if (p.drums) { [0, 7, 10].forEach((i) => kick(when + t(i))); [4, 12].forEach((i) => brush(when + t(i), .1, .16, bus)); for (let i = 0; i < 16; i += 2) brush(when + t(i), i % 4 ? .035 : .018, .045, bus); brush(when + t(15), .02, .03, bus); }
      p.hook.forEach(([i, m]) => n(m, t(i), { type: "triangle", vol: .075, dur: t(3.4), attack: .012, low: 1900, wob: 14 }));
      if (p.part === 2) p.hook.forEach(([i, m]) => n(m + 12, t(i + 2), { vol: .014, dur: t(4) })); // an echo
    },
    estudar(p, t, n) {
      [0, 3, 6, 8, 11, 14].forEach((i, k) => n(p.chord[[0, 2, 1, 3, 2, 1][k]] + (p.part === 2 && k === 3 ? 12 : 0), t(i), { vol: .036, dur: t(7), attack: .03, wob: 7 }));
      p.hook.forEach(([i, m]) => n(m, t(i), { type: "triangle", vol: .035, dur: t(6), attack: .05, low: 1300, wob: 10 }));
    },
    praticar(p, t, n) {
      [2, 5, 10, 13].forEach((i, k) => p.chord.forEach((m) => n(m, t(i), { type: "triangle", vol: k % 2 ? .022 : .032, dur: t(1.5), low: 1500 })));
      if (p.drums) { [0, 6, 8].forEach((i) => kick(when + t(i))); [4, 12].forEach((i) => brush(when + t(i), .09, .11, bus)); for (let i = 0; i < 16; i++) brush(when + t(i), i % 4 === 2 ? .035 : .012, .03, bus); }
      p.hook.forEach(([i, m]) => n(m, t(i), { type: "square", vol: .026, dur: t(1.8), low: 1700, wob: 8 }));
    },
    torre(p, t, n) {
      p.chord.forEach((m) => n(m, 0, { type: "sawtooth", vol: .012, dur: t(16), attack: .08, low: 700, wob: 12 }));
      if (p.part) for (let i = 0; i < 16; i += 2) n(p.chord[[0, 1, 2, 3, 2, 1, 3, 2][i / 2] % p.chord.length] + 12, t(i), { type: "square", vol: .013, dur: t(1.2), low: 2200 });
      for (let i = 0; i < 16; i += 4) { kick(when + t(i)); if (p.part !== 3) brush(when + t(i + 2), .035, .05, bus); }
      if (p.part !== 3) [4, 12].forEach((i) => brush(when + t(i), .11, .13, bus));
      p.hook.forEach(([i, m]) => n(m, t(i), { type: "square", vol: .03, dur: t(2.6), low: 2100, wob: 10 }));
    },
  };
  function playBar() {
    const p = MC.jazz(moodOf(), bar);
    bus = ctx.createGain();
    bus.gain.value = p.gain;
    bus.connect(band);
    const step = 15 / p.bpm, n = (m, at, o) => note(m, when + at, { ...o, to: bus });
    const t = (i) => (i + (i % 2 === 1 ? p.swing : 0)) * step; // steps to seconds; the odd ones come late
    p.bass.forEach((m, i) => m && n(m - 12, t(i), { type: "triangle", vol: p.song === "estudar" ? .13 : .21, dur: step * (p.song === "torre" ? 1.6 : 2.6), attack: .008, low: 520 }));
    PLAY[p.song](p, t, n);
    when += step * 16;
    bar++;
  }
  function tick() {
    if (document.hidden || ctx.state !== "running") return;
    if (when < ctx.currentTime) when = ctx.currentTime + .1;
    while (when < ctx.currentTime + 1.2) playBar(); // a change of mood is heard in the next bar
  }

  // ---------- Recorded lines of Magno, when they exist (made by tools/voz.py) ----------
  let takes = {}, tape = null;
  fetch("data/magno/vozes.json").then((r) => r.json()).then((t) => (takes = t)).catch(() => {});
  function playTake(file, text, done) {
    const id = ++talk;
    tape = new Audio(file);
    tape.volume = set().volume / 100;
    tape.onended = () => { if (talk === id) finish(done); };
    tape.onerror = () => { if (talk === id) murmur(text, done); };
    tape.play().catch(() => { if (talk === id) murmur(text, done); });
  }

  // short melodies: [notes, seconds between them, voice]; the effects made of noise are in fx()
  const TUNES = {
    no: [[45, 40], .06, { type: "square", vol: .06, dur: .06, low: 900 }], // a move that is not allowed
    pick: [[69], 0, { type: "triangle", vol: .07, dur: .05 }],
    plan: [[57, 64], .05, { type: "triangle", vol: .09, dur: .08 }],
    unlock: [[57, 64, 69, 73, 76, 81, 85, 88], .07, { type: "square", vol: .055, dur: .45, low: 3200 }],
    low: [[88, 88], .16, { type: "square", vol: .05, dur: .08, low: 3000 }],
    step: [[64, 71], .06, { type: "triangle", vol: .1, dur: .12 }],
    promo: [[67, 72, 76, 79, 84], .06, { type: "square", vol: .05, dur: .16, low: 2800 }],
    threat: [[63, 62], .09, { type: "triangle", vol: .15, dur: .14, low: 1400 }],
    check: [[81, 76, 81], .08, { type: "square", vol: .06, dur: .12, low: 2600 }],
    mate: [[69, 65, 62, 57], .13, { type: "square", vol: .07, dur: .4, low: 1800 }],
    right: [[72, 76], .09, { type: "triangle", vol: .16, dur: .22 }],
    wrong: [[55, 52], .13, { type: "triangle", vol: .16, dur: .26, low: 900 }],
    win: [ // the jingles have two voices, and last two seconds
      [[72, 72, 72, 76, _, 74, 76, 79, _, _, 76, 79, 84], .13, { type: "square", vol: .055, dur: .24, low: 3000 }],
      [[48, _, 55, 48, _, 53, _, 55, _, _, 55, _, 48], .13, { type: "triangle", vol: .2, dur: .3 }]],
    level: [
      [[69, 73, 76, 81, _, 78, _, 76, _, 81, 85, 88], .13, { type: "square", vol: .05, dur: .22, low: 3200 }],
      [[45, _, 52, _, 50, _, 52, _, _, 45, _, 45], .13, { type: "triangle", vol: .2, dur: .28 }]],
    passed: [
      [[67, _, 67, 72, _, _, 71, 72, 74, 76, _, _, 79, _], .13, { type: "square", vol: .055, dur: .26, low: 2800 }],
      [[48, _, _, 52, _, _, 43, _, _, 48, _, _, 48, _], .13, { type: "triangle", vol: .2, dur: .34 }]],
    cursor: [[76], 0, { type: "square", vol: .022, dur: .04, low: 2400 }],
    ok: [[72, 79], .05, { type: "square", vol: .03, dur: .07, low: 2600 }],
    back: [[71, 64], .05, { type: "square", vol: .028, dur: .07, low: 2000 }],
    draw: [[62, 62, 57], .17, { type: "triangle", vol: .14, dur: .32 }],
    lose: [[60, 57, 53, 48], .2, { type: "triangle", vol: .15, dur: .5, low: 1200 }],
    begin: [[57, 64, 69], .1, { type: "triangle", vol: .13, dur: .3 }],
    done: [[64, 69, 73, 76], .09, { type: "triangle", vol: .15, dur: .4 }],
    stage: [[45, 52, 57, 64], .12, { type: "square", vol: .06, dur: .4, low: 2000 }],
    stageEnd: [[57, 61, 64, 69, 64, 69, 73, 76], .12, { type: "square", vol: .06, dur: .4, low: 2600 }],
    magnoIn: [[57, 62], .07, { type: "triangle", vol: .07, dur: .14 }],
    magnoOut: [[62, 57], .07, { type: "triangle", vol: .06, dur: .12 }],
    combo: [[69, 72, 76, 81], .05, { type: "square", vol: .06, dur: .12, low: 3000 }],
    fall: [[57, 53, 50, 45, 41], .16, { type: "sawtooth", vol: .1, dur: .4, low: 700 }],
    climb: [[45, 52, 57, 60, 64, 69], .08, { type: "square", vol: .07, dur: .16, low: 2400 }],
    glint: [[93, 105, 100], .06, { type: "triangle", vol: .05, dur: .4 }],
    card: [[76, 83], .07, { type: "square", vol: .06, dur: .2, low: 3000 }],
    great: [[72, 76, 79, 84], .05, { type: "square", vol: .05, dur: .14, low: 3000 }], // brilhante, ótimo, melhor
    good: [[69, 76], .06, { type: "triangle", vol: .12, dur: .16 }], // excelente, bom
    slip: [[64, 58], .08, { type: "triangle", vol: .12, dur: .18, low: 900 }], // imprecisão, chance perdida
    miss: [[55, 50, 46], .1, { type: "square", vol: .07, dur: .2, low: 700 }], // erro
    blunder: [[36, 30], .14, { type: "sawtooth", vol: .2, dur: .5, low: 500 }], // capivarada: a peça cai
    note: [[81, 88], .07, { type: "triangle", vol: .1, dur: .18 }], // algo foi anotado
  };

  let played = 0; // when the last effect started
  let press = null; // what the shows play goes through here: many sounds at once, never too loud
  const S = {
    syllables,
    // for the shows of Magno (shows.js), which write their own sounds: a bus for each show. null = the player wants silence, or did not touch the page yet
    desk() {
      if (!set().voice || (navigator.userActivation && !navigator.userActivation.hasBeenActive) || !wake()) return null;
      if (!press) { press = ctx.createDynamicsCompressor(); press.threshold.value = -18; press.ratio.value = 16; press.attack.value = .001; press.connect(out); }
      return { ctx, noise, bus() { const g = ctx.createGain(); g.connect(press); return g; } };
    },
    canRead: () => !!ptVoice(),
    // done() runs when the voice ends, or at once when it is off
    say(text, done) {
      S.hush();
      if (!set().voice || !wake()) { done(); return; }
      band.gain.setTargetAtTime(.35, ctx.currentTime, .1);
      if (takes[text]) playTake(takes[text], text, done); else if (set().speech && ptVoice()) read(text, done); else murmur(text, done);
    },
    hush() {
      talk++;
      if (murmur.bus) { murmur.bus.disconnect(); murmur.bus = null; }
      if (tape) { tape.pause(); tape = null; }
      if (window.speechSynthesis) speechSynthesis.cancel();
      if (band) band.gain.setTargetAtTime(1, ctx.currentTime, .4);
    },
    // the music makes room for a recording played by js/screens/learn/listen.js
    duck(on) { if (band) band.gain.setTargetAtTime(on ? .25 : 1, ctx.currentTime, .3); },
    // a sound for each choice, as in the menus of old games. Only where the touch had no sound of its own
    keys() {
      const soon = (name) => { const before = played; setTimeout(() => { if (played === before) S.fx(name); }); };
      addEventListener("click", (e) => {
        const b = e.target.closest && e.target.closest("button, a[href], summary, input[type=checkbox]");
        if (b && !b.disabled) soon(b.matches("#mg-close, #li-close, #gu-close") ? "back" : b.matches(".primary, .title button") ? "ok" : "cursor");
      }, true);
      addEventListener("keydown", (e) => { if (e.key === "Escape") soon("back"); });
    },
    // `later`: seconds from now
    fx(name, later = 0) {
      if (!set().voice || (navigator.userActivation && !navigator.userActivation.hasBeenActive) || !wake()) return;
      const t = ctx.currentTime + .01 + later, tune = ([notes, gap, o]) => notes.forEach((m, i) => m && note(m, t + i * gap, o)), art = TUNES[name];
      played = performance.now();
      if (art) (Array.isArray(art[0][0]) ? art : [art]).forEach(tune);
      if (name === "move" || name === "take" || name === "castle") { note(name === "take" ? 50 : 57, t, { type: "triangle", vol: .3, dur: .09, low: 900 }); brush(t, name === "take" ? .12 : .05, .05); }
      if (name === "take") { note(38, t, { type: "square", vol: .12, dur: .12, low: 500 }); [74, 69, 65].forEach((m, i) => note(m, t + .03 + i * .035, { type: "square", vol: .035, dur: .06, low: 2600 })); } // the piece breaks
      if (name === "castle") note(52, t + .12, { type: "triangle", vol: .3, dur: .1, low: 900 });
      if (name === "mate") { note(29, t, { type: "sawtooth", vol: .2, dur: .8, low: 420 }); brush(t + .5, .25, .3); note(33, t + .5, { type: "square", vol: .16, dur: .2, low: 500 }); } // and the king hits the floor
      if (name === "stage" || name === "stageEnd") { note(33, t, { type: "sawtooth", vol: .14, dur: .9, low: 500 }); brush(t, .18, .3); }
      if (name === "magnoIn" || name === "magnoOut") note(name === "magnoIn" ? 38 : 33, t, { type: "triangle", vol: .22, dur: .16, low: 600 }); // stone on stone
      if (name === "fight") { [38, 45, 50, 57].forEach((m) => note(m, t, { type: "sawtooth", vol: .1, dur: 1.4, low: 700 })); brush(t, .25, .5); } // a gong
      if (name === "hit") { note(34, t, { type: "square", vol: .22, dur: .14, low: 500 }); brush(t, .28, .09); }
      if (name === "ko") { note(29, t, { type: "sawtooth", vol: .25, dur: .9, low: 420 }); brush(t, .35, .45); [57, 64, 69, 76, 81].forEach((m, i) => note(m, t + .45 + i * .09, { type: "square", vol: .07, dur: .5, low: 2600 })); }
    },
    // `mood` is asked again at every bar; `song` names the music, and another one starts at once
    music(mood, song = mood ? playing : "") {
      if (timer && song !== playing) { const m = moodOf; moodOf = null; S.music(null, playing); moodOf = m; }
      if (song !== playing) bar = 0;
      moodOf = mood;
      playing = song;
      const want = !!mood && set().music && wake();
      if (want && !timer) { when = 0; timer = setInterval(tick, 300); }
      if (!want && timer) {
        clearInterval(timer);
        timer = null;
        const old = band; // cuts what was already scheduled
        old.gain.setTargetAtTime(0, ctx.currentTime, .1);
        setTimeout(() => old.disconnect(), 600);
        band = ctx.createGain();
        band.connect(out);
      }
    },
    apply() { if (ctx) wake(); S.music(moodOf); if (!set().voice) S.hush(); },
  };
  // browsers only allow sound after a touch or a key
  ["pointerdown", "keydown"].forEach((e) => addEventListener(e, () => { if (set().voice || set().music) { wake(); S.music(moodOf); } }));
  document.addEventListener("visibilitychange", () => { if (!ctx) return; if (document.hidden) { S.hush(); ctx.suspend(); } else wake(); });
  MC.sound = S;
})(window.MC);

"use strict";
// The look of the site: moving backdrop, piece and board styles, and Magno's portrait with his speech.
(function (MC) {
  const $ = MC.$, SVG = "http://www.w3.org/2000/svg";
  const set = () => MC.profile.get().settings;

  // ---------- backdrop: 4 colours in big dots, drawn small and enlarged by the browser ----------
  const W = 128, H = 72, FRAME = 130, REST = 30000; // ms between drawings; stops after 30 s without use, to spare the battery
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  let ctx = null, img = null, clock = 0, timer = null, used = 0, polar = null;
  // value from 0 to 4 for a dot, at a time in seconds
  let scene = null; // a screen may ask for its own backdrop; "liso" is respected
  const kind = () => (scene && set().backdrop !== "liso" ? scene : set().backdrop);
  const DRAW = {
    redemoinho(i, x, y, t) {
      const [r, a] = polar[i], turn = a + 2.6 / (r + .35) + t * .12;
      return 2 + 1.1 * Math.sin(turn * 3 + Math.sin(r * 5 - t * .5) * 1.3) + .9 * Math.sin(r * 7 + turn * 2 - t * .35);
    },
    mare: (i, x, y, t) => 2 + 1.2 * Math.sin(y * .16 + Math.sin(x * .06 + t * .4) * 1.8 + t * .3) + .8 * Math.sin(x * .05 - y * .07 + t * .25),
    // rows of blocks falling, like an old arcade
    arcada: (i, x, y, t) => ((x >> 3) + (Math.floor(y - t * 3) >> 3)) % 3 ? .7 : 1.6 + ((Math.floor(y - t * 3) & 7) > 5 || (x & 7) > 5 ? 0 : 1.6),
    // the table of the Torre: slow smoke folding over itself
    mesa(i, x, y, t) {
      const u = x * .045 + 1.4 * Math.sin(y * .06 + t * .11), v = y * .07 + 1.4 * Math.sin(x * .04 - t * .09);
      return 2 + 1.5 * Math.sin(u + 1.7 * Math.sin(v + t * .07)) * Math.cos(v * .8 - u * .5 + t * .05);
    },
    // sparks going up over a glow
    brasas: (i, x, y, t) => (y / H) * 2.2 + .7 * Math.sin(x * .09 + t * .5 + Math.sin(y * .1 + t)) + ((x * 7 + Math.floor((y + t * 5) / 3) * 13) % 41 ? 0 : 2.4),
    // diamonds of a card back, breathing
    naipes(i, x, y, t) {
      const d = Math.abs(((x + t * 1.5) % 16) - 8) + Math.abs(((y + t * .8) % 16) - 8);
      return d < 4 + Math.sin(t * .6 + x * .04) ? 2.7 : d < 6.5 ? 1.5 : .8;
    },
    casas(i, x, y, t) {
      const u = x + 7 * Math.sin(y * .07 + t * .35), v = y + 7 * Math.sin(x * .06 + t * .3);
      return (Math.floor(u / 12) + Math.floor(v / 12)) & 1 ? 2.6 + Math.sin(x * .05 + t * .3) : .8;
    },
  };
  const rgb = (name) => { const h = getComputedStyle(document.documentElement).getPropertyValue(name).trim(); return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); };
  let colours = [], calm = false, room = null, walls = []; // calm: screens for reading and studying, where the drawing only hints
  function frame() {
    const f = DRAW[kind()], d = img.data, art = room, wide = art ? art[0].length : 1, from = art ? H - art.length : H;
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
      const at = y >= from ? art[y - from][x % wide] : "."; // the furniture of the area stands in front of the pattern
      if (at !== ".") { const c = walls[at]; d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = 255; continue; }
      const v = f(i, x, y, clock) + (BAYER[(y & 3) * 4 + (x & 3)] / 16 - .5) * .9, c = colours[v < 1 ? 0 : v < 2 ? 1 : v < 3 ? 2 : 3];
      d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  function step() {
    if (document.hidden || Date.now() - used > REST) { clearInterval(timer); timer = null; return; }
    clock += FRAME / 1000;
    frame();
  }
  function run() {
    used = Date.now();
    if (!timer && !document.hidden && DRAW[kind()] && MC.motion.on()) timer = setInterval(step, FRAME);
  }
  function backdrop() {
    const on = !!DRAW[kind()];
    $("backdrop").hidden = !on;
    clearInterval(timer);
    timer = null;
    if (!on) return;
    if (!ctx) {
      ctx = $("backdrop").getContext("2d");
      img = ctx.createImageData(W, H);
      polar = Array.from({ length: W * H }, (_, i) => { const x = ((i % W) - W / 2) / H, y = (Math.floor(i / W) - H / 2) / H; return [Math.hypot(x, y) * 2, Math.atan2(y, x)]; });
      ["pointermove", "pointerdown", "keydown", "scroll"].forEach((e) => addEventListener(e, run, { passive: true }));
    }
    const [bg, ...rest] = ["--bg", "--bd-1", "--bd-2", "--bd-3"].map(rgb), share = calm ? .25 : .6;
    walls = [bg, ...rest];
    colours = [bg, ...rest.map((c) => c.map((v, i) => Math.round(bg[i] + (v - bg[i]) * share)))];
    frame();
    run();
  }

  MC.look = {
    // area: what stands at the bottom (MC.ROOMS); none in the screens without an area
    scene(name, quiet, area) {
      const next = MC.ROOMS[area] ? area : "";
      if (name === scene && quiet === calm && next === MC.look.room) return;
      scene = name; calm = quiet; MC.look.room = next;
      room = next ? MC.ROOMS[next].split(" ") : null;
      requestAnimationFrame(backdrop);
    },
    room: "",
    apply() {
      const root = document.documentElement;
      MC.profile.applyTheme();
      root.dataset.palette = set().palette;
      root.dataset.letter = set().letter;
      root.toggleAttribute("data-tv", set().tv);
      root.dataset.board = set().board;
      root.dataset.pieces = set().pieces;
      MC.restyle();
      backdrop();
    },
    // also after a change of theme or of the animations, which the drawing depends on
    choose(kind, id) { MC.profile.set("settings." + kind, id); MC.look.apply(); },
  };

  // ---------- Magno ----------
  // Layers that move by themselves (css/motion.css): the head breathes, the scarf sways, the eyes look, the hand comes up to point
  const part = (name, cls) => { const e = document.createElementNS(SVG, name); if (cls) e.setAttribute("class", cls); return e; };
  const dots = (cls, d) => { const p = part("path", cls); p.setAttribute("d", d); return p; };
  const TONE = { "#": "mg-ink", s: "mg-stone", d: "mg-shade", w: "mg-lens", m: "mg-moss", y: "mg-scarf" };
  function portrait(mood) {
    const svg = part("svg", "magno"), A = MC.MAGNO, layer = (cls, paths) => { const g = part("g", cls); g.append(...Object.entries(paths).map(([c, d]) => dots(TONE[c], d))); return g; };
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const { chest, tail, hand, head, moss } = A.layers, face = part("g", "mg-face"), top = { lids: dots("mg-stone", ""), eyes: dots("mg-ink mg-eyes", ""), brows: dots("mg-moss mg-brows", ""), mouth: dots("mg-ink", "") };
    face.append(layer("", head), top.lids, top.eyes, layer("mg-lid", A.blink), top.brows, layer("mg-whiskers", moss), top.mouth);
    svg.append(layer("", chest), layer("mg-tail", tail), face, layer("mg-hand", hand));
    let now = mood;
    svg.mood = (m) => { now = m; for (const k in top) top[k].setAttribute("d", A.moods[m][k]); };
    svg.talk = (open) => { top.mouth.setAttribute("d", A.moods[open ? "fala" : now].mouth); svg.classList.toggle("talks", open); };
    svg.look = (x, y) => { top.eyes.style.transform = `translate(${x}px, ${y}px)`; };
    svg.mood(mood);
    return svg;
  }

  // He blinks and glances around while someone is there; after a while without a touch he stands still, to spare the battery
  const alive = { used: 0, timer: null, back: null }, IDLE = 45000;
  const all = (fn) => document.querySelectorAll(".magno").forEach(fn);
  const center = () => all((m) => m.look(0, 0));
  function lookAt(x, y, ms = 1500) {
    if (!MC.motion.on()) return;
    const side = (v) => (Math.abs(v) < 40 ? 0 : Math.sign(v));
    all((m) => { const r = m.getBoundingClientRect(); m.look(side(x - r.left - r.width / 2), side(y - r.top - r.height / 2)); });
    clearTimeout(alive.back);
    alive.back = setTimeout(center, ms);
  }
  function live() {
    if (document.hidden || !MC.motion.on() || Date.now() - alive.used > IDLE) { clearInterval(alive.timer); alive.timer = null; document.documentElement.classList.add("still"); return; }
    const luck = Math.random();
    if (luck < .16) { all((m) => m.classList.add("blinks")); setTimeout(() => all((m) => m.classList.remove("blinks")), 150); }
    else if (luck < .2) { all((m) => m.look(Math.random() < .5 ? -1 : 1, 0)); clearTimeout(alive.back); alive.back = setTimeout(center, 900); }
  }
  function wake() {
    alive.used = Date.now();
    if (alive.timer || !MC.motion.on()) return;
    document.documentElement.classList.remove("still");
    alive.timer = setInterval(live, 500);
  }

  let mouth = null; // timer of the moving mouth
  // only the mouth: the words come from a recording
  function talking(on) {
    clearInterval(mouth);
    if (!M.face) return;
    let open = false;
    if (on && MC.motion.on()) mouth = setInterval(() => M.face.talk((open = !open)), 170); else M.face.talk(false);
  }
  function speak(svg, text, mood) {
    if (set().voice) MC.listen.stop(); // one voice at a time
    clearInterval(mouth);
    let open = false;
    if (set().voice && MC.motion.on()) mouth = setInterval(() => svg.talk((open = !open)), 170);
    MC.sound.say(text, () => { clearInterval(mouth); svg.talk(false); svg.mood(mood); });
  }
  const buttons = (actions, after) => actions.map(([label, go, cls]) => Object.assign(document.createElement("button"), { textContent: label, className: cls || "", onclick: () => { after(); go(); } }));

  // Magno floats over every screen. Touching him brings his last words back, or a tip about the screen
  const M = { face: null, last: null, tips: {}, screen: "", nth: {}, seen: new Set(), timer: null, leaving: null };
  // quiet: no exit to watch, the whole screen is changing
  function open(on, quiet) {
    if (M.dock) { // his place is fixed: the last words stay, only the buttons leave
      clearTimeout(M.timer);
      $("mg-bubble").hidden = false;
      if (!on) $("mg-actions").replaceChildren();
      if (!$("mg-text").textContent) $("mg-text").textContent = "Antes de mover: xeques, capturas e ameaças.";
      return;
    }
    const bubble = $("mg-bubble"), was = !bubble.hidden && !M.leaving, whole = !set().mentor, node = whole ? $("mentor") : bubble;
    clearTimeout(M.timer);
    if (on) news(false);
    $("mg-face").setAttribute("aria-expanded", on);
    if (on || quiet) {
      if (M.leaving) M.leaving.cancel();
      M.leaving = null;
      bubble.hidden = !on;
      if (on && !was) MC.effects.magno(node, true, whole);
    } else if (was) {
      const a = (M.leaving = MC.effects.magno(node, false, whole)), end = () => { bubble.hidden = true; if (a) a.cancel(); M.leaving = null; };
      if (a) a.onfinish = end; else end();
    }
  }
  // on a phone he shares the screen: a remark leaves at the first touch elsewhere, and a question pushes the board up, out from under it
  const small = () => matchMedia("(max-width: 860px)").matches;
  function clear() {
    const board = document.querySelector(".section.on .board-stage");
    if (!board) return;
    const b = board.getBoundingClientRect(), over = b.bottom + 8 - $("mg-bubble").getBoundingClientRect().top, room = b.top - document.querySelector(".top").offsetHeight - 4;
    if (over > 0 && room > 0) scrollBy({ top: Math.min(over, room), behavior: MC.motion.on() ? "smooth" : "auto" });
  }
  // a mark on his face: he has something to say, and waits for the touch
  function news(on) {
    M.news = on;
    $("mg-face").classList.toggle("news", on);
    $("mg-face").setAttribute("aria-label", on ? "Ouvir o que o Magno tem a dizer" : "Falar com o Magno");
  }
  // his words appear little by little while the mouth moves. The whole text is there from the start, for screen readers; a touch shows it at once
  function write(text) {
    const p = $("mg-text"), rest = put("span", text, "unsaid"), said = document.createTextNode("");
    let i = 0, open = false;
    p.replaceChildren(said, rest);
    const end = () => { clearInterval(M.pen); removeEventListener("pointerdown", end); p.textContent = text; M.face.talk(false); };
    addEventListener("pointerdown", end);
    M.endPen = end;
    M.pen = setInterval(() => { i += 2; said.data = text.slice(0, i); rest.textContent = text.slice(i); if (i % 8 === 0) M.face.talk((open = !open)); if (i >= text.length) end(); }, 24);
  }
  function tell(text, opts = {}) {
    const mood = opts.mood || "calmo";
    if (M.endPen) M.endPen();
    M.endPen = null;
    clearTimeout(M.back); // a look from before must not undo this one
    M.last = { text, opts };
    M.face.mood(mood);
    M.face.classList.toggle("points", !!opts.actions);
    if (MC.motion.on()) write(text); else $("mg-text").textContent = text;
    $("mg-actions").replaceChildren(...buttons(opts.actions || [], () => open(false)));
    if (opts.quiet && small() && set().mentor && !M.dock) { open(false); news(true); return; } // on a phone only what was asked for, or needs an answer, opens by itself
    open(true);
    // without a question he goes quiet again after time to read twice; touching him brings the words back
    if (!opts.actions && !opts.stay && !M.dock) M.timer = setTimeout(() => open(false), small() ? 3000 + text.length * 60 : 5000 + text.length * 90);
    if (opts.actions && small() && !M.dock) clear();
    $("mg-face").classList.remove("bob");
    requestAnimationFrame(() => requestAnimationFrame(() => $("mg-face").classList.add("bob"))); // two frames: the animation starts again
    if (!opts.quiet) MC.scenes.then(() => { if (M.last && M.last.text === text) speak(M.face, text, mood); }); // during a show he has other lines
  }
  function tip() {
    const list = M.tips[M.screen] || [], n = (M.nth[M.screen] = (M.nth[M.screen] ?? -1) + 1);
    if (list.length) tell(list[n % list.length]);
  }
  // blocks of MC.explain: a title, paragraphs and one line for each move
  const put = (tag, text, cls) => Object.assign(document.createElement(tag), { textContent: text, className: cls || "" });
  const blocks = (list) => list.flatMap(({ h, p = [], ol = [] }) => {
    const line = (t) => { const li = put("li", ""), i = t.indexOf(": "); li.append(put("b", t.slice(0, i)), t.slice(i)); return li; }, box = document.createElement("ol");
    box.append(...ol.map(line));
    return [put("h3", h), ...p.map((t) => put("p", t)), ...(ol.length ? [box] : [])];
  });
  // his explanation, in the page and beside the exercise: it covers nothing and does not go away by itself.
  // Where he has a place of his own he says the one thing that matters now, and the whole text waits folded
  function card(node, list, mood = "calmo") {
    node.hidden = !list || !list.length;
    node.classList.remove("folded");
    if (node.hidden) return node.replaceChildren();
    const lead = M.dock && !node.closest(".foot") && MC.explain.lead(list);
    if (lead) {
      tell(lead.text, { quiet: true, stay: true, mood });
      node.hidden = !lead.more;
      node.classList.add("folded");
      const box = put("details", ""), text = put("div", "", "said");
      text.append(...blocks(list));
      box.append(put("summary", lead.more), text);
      return node.replaceChildren(...(lead.more ? [box] : []));
    }
    const body = put("div", "", "said"), top = put("div", "", "row");
    top.append(...(set().mentor ? [portrait(mood)] : []), put("h2", "Magno explica"));
    body.append(...blocks(list));
    node.replaceChildren(top, body);
  }
  MC.magno = {
    portrait, tell, blocks, card,
    // he has a column of his own (style.css): what he says covers nothing
    wide: () => !!M.dock || (matchMedia("(min-width: 1180px)").matches && set().mentor),
    close: () => open(false),
    // a new screen: he introduces it once a visit, and then waits to be called
    enter(screen, silent) {
      if (M.endPen) M.endPen(); // words still being written belong to the screen left behind
      M.endPen = null;
      M.screen = screen;
      M.silent = silent;
      const away = $("mentor").hidden || !M.last && !M.seen.size;
      $("mentor").hidden = screen === "chegada"; // there he is already on the page
      M.last = null;
      M.dock = set().mentor && document.querySelector(`#tab-${screen} .talk`); // a screen may keep a place for him, beside the board
      (M.dock || document.body).append($("mentor"));
      $("mg-text").textContent = "";
      news(false);
      open(false, true);
      if (away && screen !== "chegada" && set().mentor) MC.effects.magno($("mentor"), true, true);
      if (M.face) { M.face.mood("calmo"); M.face.classList.remove("points"); }
      const list = M.tips[screen];
      if (silent || !list || M.seen.has(screen)) return;
      M.seen.add(screen);
      M.nth[screen] = 0;
      tell(list[0], { quiet: true });
    },
    // news on top of what he is already saying, so its buttons and his face are not lost
    add(text, action) {
      const l = !$("mg-bubble").hidden && M.last && (M.last.opts.actions || M.last.opts.stay) ? M.last : null, actions = [...(l && l.opts.actions || []), ...(action ? [action] : [])];
      tell(l ? l.text + " " + text : text, { mood: "feliz", ...(l && l.opts), actions: actions.length ? actions : null });
    },
    // a look, without words
    react(ok) {
      if (!M.face) return;
      M.face.mood(ok ? "feliz" : "estranha");
      if (MC.motion.on()) M.face.animate(ok ? [{ translate: "0" }, { translate: "0 -22%", scale: "1 1.08" }, { translate: "0 4%", scale: "1.06 .94" }, { translate: "0" }] : [{ rotate: "0deg" }, { rotate: "-9deg", offset: .3 }, { rotate: "-9deg", offset: .75 }, { rotate: "0deg" }], { duration: ok ? 420 : 900, easing: "steps(6)" });
      clearTimeout(M.back); M.back = setTimeout(() => M.face.mood("calmo"), 1800);
    },
    look: lookAt, talk: talking,
    // while the engine checks a move
    think(on) { if (M.face) { clearTimeout(M.back); M.face.mood(on ? "pensa" : "calmo"); } },
    apply() { $("mentor").classList.toggle("away", !set().mentor); },
    async init() {
      M.face = portrait("calmo");
      ["pointermove", "pointerdown", "keydown", "scroll"].forEach((e) => addEventListener(e, wake, { passive: true }));
      wake();
      $("mg-face").append(M.face);
      $("mg-face").onclick = () => {
        const shown = !$("mg-bubble").hidden, l = M.last;
        if (M.dock) return l ? tell(l.text, { ...l.opts, quiet: false }) : tip();
        if (!shown && l && (l.opts.actions || M.news)) return tell(l.text, { ...l.opts, quiet: false });
        if (shown && l && l.opts.quiet) { l.opts.quiet = false; return tell(l.text, l.opts); } // written only: now he says it
        if (shown && l && l.opts.actions) return open(false);
        tip();
      };
      addEventListener("pointerdown", (e) => { if (small() && !$("mentor").contains(e.target) && !$("mg-bubble").hidden && !(M.last && M.last.opts.actions)) open(false); });
      $("mg-close").onclick = () => { open(false); MC.sound.hush(); $("mg-face").focus(); };
      MC.magno.apply();
      M.tips = await fetch("data/magno/falas.json").then((r) => r.json()).catch(() => ({}));
      if (!M.last && M.screen) MC.magno.enter(M.screen, M.silent); // the first screen opened before the lines arrived
    },
    // the large Magno inside a screen (Chegada)
    say(box, text, opts = {}) {
      const mood = opts.mood || "calmo", svg = portrait(mood), b = document.createElement("button"), bubble = document.createElement("div"), p = document.createElement("p"), row = document.createElement("div");
      box.classList.add("teacher");
      svg.classList.toggle("points", !!(opts.actions || []).length);
      const first = !box.firstChild;
      b.className = "face";
      b.setAttribute("aria-label", "Ouvir o Magno");
      b.append(svg);
      b.onclick = () => speak(svg, text, mood);
      bubble.className = "bubble";
      p.textContent = text;
      p.setAttribute("role", "status");
      row.className = "row";
      row.append(...buttons(opts.actions || [], () => {}));
      bubble.append(p, row);
      box.replaceChildren(b, bubble);
      if (first) MC.effects.magno(b, true);
      speak(svg, text, mood);
    },
  };

  // face of an opponent of the Torre, and the drawing of a card (MC.cardArt)
  MC.botFace = (id) => drawing(MC.FACES[id], "bot-face", (c) => ({ "#": "--mg-ink", w: "--pc-white" }[c] || `--bt-${id}-${c}`));
  // one of the ten Torres on the horizon, in the colour --tw of whoever shows it
  MC.skyline = (id) => {
    const art = MC.SKYLINE[id], svg = drawing({ a: art.a, b: art.b, c: art.c, w: art.w }, "skyline", (c) => ({ a: "--tw", b: "--tw-2", c: "--tw-3", w: "--tw-lit" })[c]);
    svg.setAttribute("viewBox", `0 ${art.size[1] - 18} 16 18`); // all stand on the same ground
    return svg;
  };
  MC.cardArt = (id) => drawing(MC.CARD_ART[id], "card-art", (c) => ({ "#": "--mg-ink", w: "--mg-lens", c: "--mg-scarf", a: "--kind", b: "--kind-2" })[c]);
  MC.badge = (stage) => drawing(MC.BADGE, "badge-art", (c) => ({ "#": "--mg-ink", w: "--mg-lens", c: "--mg-scarf", a: `--st-${stage}`, b: `--st-${stage}-2` })[c]);
  // the box of pieces of the trail, for other screens
  MC.scenery = (name, cls) => { const { size, ...art } = MC.SCENE[name], svg = drawing(art, cls, (c) => ({ "#": "--mg-ink", a: "--mg-scarf", b: "--mp-now-2", c: "--mg-shade", w: "--mg-lens" })[c]); svg.setAttribute("viewBox", `0 0 ${size[0]} ${size[1]}`); return svg; };
  function drawing(parts, cls, color) {
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", "0 0 16 16");
    svg.setAttribute("class", cls);
    svg.setAttribute("aria-hidden", "true");
    for (const [c, d] of Object.entries(parts)) {
      const p = document.createElementNS(SVG, "path");
      p.setAttribute("d", d);
      p.style.fill = `var(${color(c)})`;
      svg.append(p);
    }
    return svg;
  }
})(window.MC);

"use strict";
// What the player sees and hears when something happens: moves, captures, threats, check and mate on any board,
// and the short scenes for the start and the end of a game, a lesson or a stage. Nothing here repeats or blocks a click.
// With animations off only the sounds remain; the screens already say everything in text.
(function (MC) {
  const SLIDE = 190, GAP = 420; // ms: one move, and from one move to the next when several are shown
  let until = 0; // when the effects now on a board end: what follows waits for it
  const still = () => !MC.motion.on();
  const at = (sq, flip) => { const f = sq.charCodeAt(0) - 97, r = +sq[1]; return flip ? [7 - f, r - 1] : [f, 8 - r]; };
  const after = (fn) => setTimeout(() => setTimeout(fn, Math.max(0, until - performance.now())), 40); // 40: the board draws first

  // Pieces that move or fall between two positions: {type, color, hops: [{t, from, to}], sq, dead (ms)}.
  // null when these moves do not lead from one to the other (the player jumped to another position).
  function plan(before, moves, now) {
    const g = new Chess(), tokens = [];
    if (!g.load(before)) return null;
    const on = {}, token = (sq, p) => { if (!on[sq]) tokens.push((on[sq] = { ...p, hops: [], sq })); return on[sq]; };
    const hop = (t, from, to, p) => { const k = token(from, p); delete on[from]; k.hops.push({ t, from, to }); k.sq = to; on[to] = k; return k; };
    for (const [i, m] of moves.entries()) {
      const t = i * GAP, p = g.get(m.from), hit = m.flags.includes("e") ? m.to[0] + m.from[1] : m.to, prey = m.captured && g.get(hit);
      if (!p || !g.move({ from: m.from, to: m.to, promotion: m.promotion })) return null;
      if (prey) { token(hit, prey).dead = t + SLIDE; delete on[hit]; }
      const k = hop(t, m.from, m.to, p);
      if (m.promotion) k.type = m.promotion;
      const row = m.from[1];
      if (m.flags.includes("k")) hop(t, "h" + row, "f" + row, { type: "r", color: p.color });
      if (m.flags.includes("q")) hop(t, "a" + row, "d" + row, { type: "r", color: p.color });
    }
    return g.fen() === now ? tokens : null;
  }

  // one animation for all the hops of a piece, measured from the square where it ends
  function travel(node, k, flip, size, end) {
    const [x, y] = at(k.sq, flip), place = (sq) => { const [a, b] = at(sq, flip); return `translate(${(a - x) * size}px, ${(b - y) * size}px)`; };
    const frames = [{ offset: 0, transform: place(k.hops[0].from) }];
    for (const h of k.hops) frames.push({ offset: h.t / end, transform: place(h.from), easing: "steps(6)" }, { offset: Math.min(1, (h.t + SLIDE) / end), transform: place(h.to) });
    node.animate(frames, { duration: end });
  }
  function dot(box, x, y, color, size) {
    const d = document.createElement("i");
    d.className = "bit";
    d.style.cssText = `left:${x}px;top:${y}px;width:${size}px;height:${size}px;background:var(--${color})`;
    box.append(d);
    return d;
  }
  // a piece breaks into its own dots
  function shatter(box, x, y, size, color, delay) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 2 * Math.PI, far = size * (.5 + Math.random() * .6), d = dot(box, x, y, i % 3 ? color : "accent", Math.max(4, size / 9));
      d.animate([{ opacity: 1, transform: "none" }, { opacity: 1, offset: .6 }, { opacity: 0, transform: `translate(${Math.cos(a) * far}px, ${Math.sin(a) * far + size * .4}px)` }], { duration: 420, delay, easing: "steps(9)", fill: "both" });
    }
  }
  // a capture lights its square for a couple of frames
  function flash(box, x, y, size, delay) {
    const d = dot(box, x - size / 2, y - size / 2, "pc-white", size);
    d.animate([{ opacity: .9 }, { opacity: .9, offset: .6 }, { opacity: 0 }], { duration: 90, delay, easing: "steps(1)", fill: "both" });
  }
  // the two squares of a move blink twice, two frames each: where it came from, then where it landed
  function blink(box, x, y, size, delay) {
    const d = dot(box, x - size / 2, y - size / 2, "accent", size);
    d.animate([{ opacity: .8 }, { opacity: 0 }, { opacity: .8 }, { opacity: 0 }, { opacity: 0 }], { duration: 132, delay, easing: "steps(1)", fill: "both" });
  }
  function ring(box, x, y, size, delay) {
    const d = document.createElement("i");
    d.className = "ring";
    d.style.cssText = `left:${x - size / 2}px;top:${y - size / 2}px;width:${size}px;height:${size}px`;
    box.append(d);
    d.animate([{ opacity: 0, scale: 2.4 }, { opacity: 1, scale: 1, offset: .4 }, { opacity: 1, scale: 1.15, offset: .7 }, { opacity: 0, scale: 1 }], { duration: 560, delay, easing: "steps(10)", fill: "both" });
  }
  const shiver = (node, delay) => node && node.animate([{ translate: "0" }, { translate: "-3px" }, { translate: "3px" }, { translate: "-3px" }, { translate: "0" }], { duration: 320, delay, easing: "steps(4)" });

  function play(board) {
    const game = board.opts.getGame(), now = game.fen(), before = board.shownFen, moves = board.queue.splice(0), fresh = board.fresh || [], dropped = board.dropped;
    board.shownFen = now;
    board.fresh = [];
    board.dropped = false;
    if (!before || !moves.length || !board.el.offsetParent) return;
    const tokens = plan(before, moves, now);
    if (!tokens) return;
    const end = (moves.length - 1) * GAP + SLIDE, last = moves[moves.length - 1], mate = last.san.endsWith("#"), check = last.san.endsWith("+");
    const me = board.opts.me && board.opts.me(), scared = !mate && fresh.some((h) => h.color === me);
    moves.forEach((m, i) => {
      const t = (i * GAP + (m.captured ? SLIDE : 40)) / 1000;
      MC.sound.fx(m.captured ? (board.opts.heavy && board.opts.heavy() ? "hit" : "take") : /[kq]/.test(m.flags) ? "castle" : "move", t);
      if (m.promotion) MC.sound.fx("promo", t + .1);
    });
    if (mate || check) MC.sound.fx(mate ? "mate" : "check", end / 1000 + .06);
    else if (scared) MC.sound.fx("threat", end / 1000 + .1);
    until = performance.now() + (still() ? 0 : end) + (mate ? 1000 : check || scared ? 400 : last.captured ? 250 : 0);
    if (still()) return;
    const [col, line] = at(last.to, board.flip), area = board.el.getBoundingClientRect();
    MC.magno.look(area.left + ((col + .5) * area.width) / 8, area.top + ((line + .5) * area.height) / 8, end + 1500);

    const size = board.el.clientWidth / 8, stage = board.el.parentNode, box = document.createElement("div"), centre = (sq) => at(sq, board.flip).map((v) => (v + .5) * size);
    const piece = (sq) => board.el.querySelector(`[data-sq="${sq}"] .pc`);
    box.className = "fx";
    box.setAttribute("aria-hidden", "true");
    stage.append(box);
    setTimeout(() => box.remove(), end + 1300);
    blink(box, ...centre(last.from), size, Math.max(0, end - SLIDE));
    blink(box, ...centre(last.to), size, dropped ? 0 : end);
    for (const k of tokens) {
      if (dropped && k.hops.length && !k.hops[0].t && k.hops[0].to === moves[0].to) k.hops.shift(); // the hand already took it there
      if (!k.dead) { if (k.hops.length && piece(k.sq)) travel(piece(k.sq), k, board.flip, size, end); continue; }
      const [x, y] = centre(k.sq), ghost = document.createElement("div");
      ghost.className = "ghost";
      ghost.style.cssText = `left:${x - size / 2}px;top:${y - size / 2}px;width:${size}px;height:${size}px`;
      ghost.append(MC.piece(k.type, k.color));
      box.append(ghost);
      if (k.hops.length) travel(ghost, k, board.flip, size, end);
      flash(box, x, y, size, k.dead - 60);
      ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 60, delay: k.dead - 60, fill: "forwards" });
      shatter(box, x, y, size, k.color === "w" ? "pc-white" : "pc-black", k.dead - 40);
    }
    if (last.captured) board.el.animate([{ translate: "0" }, { translate: "3px 2px" }, { translate: "-2px -2px" }, { translate: "0" }], { duration: 160, delay: end, easing: "steps(3)" });
    fresh.forEach((h) => shiver(piece(h.square), end + 80));
    if (!mate && !check) return;
    const king = Object.entries(MC.pieceMap(now)).find(([, p]) => p.type === "k" && p.color === game.turn())[0], [x, y] = centre(king);
    ring(box, x, y, size, end);
    shiver(piece(king), end + 60);
    if (!mate) return;
    crumble(box, piece(king), x, y, size, end + 300);
  }

  // mate: the crown drops and the king comes apart, dot by dot, in 0.6 s. Then he is back on the red square: the final position stays there to be read
  function crumble(box, king, x, y, size, delay) {
    const LIFE = 600, c = document.createElement("canvas"), css = getComputedStyle(king), n = king.viewBox.baseVal.width, u = king.getBoundingClientRect().width / n, dots = [];
    c.width = c.height = box.clientWidth || size * 8;
    c.style.cssText = "position:absolute;inset:0";
    for (const [part, name] of [["pc-edge", "--pc-black"], ["pc-body", king.classList.contains("w") ? "--pc-white" : "--pc-black"]])
      for (const [, col, row, w] of (king.querySelector("." + part).getAttribute("d") || "").matchAll(/M(\d+) (\d+)h(\d+)/g))
        for (let i = 0; i < +w; i++) dots.push({ x: x + (+col + i - n / 2) * u, y: y + (+row - n / 2) * u, color: css.getPropertyValue(name), crown: +row < n * .38, wait: (+row / n) * .45, side: Math.random() - .5, up: Math.random() });
    king.animate([{ opacity: 0 }, { opacity: 0, offset: .85 }, { opacity: 1 }], { duration: LIFE + 200, delay, easing: "steps(4, end)" });
    const paint = c.getContext("2d"), t0 = performance.now() + delay;
    box.append(c);
    const draw = (now) => {
      const t = Math.round(((now - t0) / LIFE) * 14) / 14; // in steps, as everything here
      if (t > 1 || !c.isConnected) return c.remove();
      paint.clearRect(0, 0, c.width, c.height);
      if (t >= 0) for (const d of dots) {
        const k = Math.max(0, (t - d.wait - .2) / (.8 - d.wait)), dx = d.crown ? size * .5 * t : d.side * size * 1.6 * k, dy = d.crown ? size * (1.7 * t * t - .5 * t) : size * (1.3 * k * k - d.up * .7 * k);
        paint.globalAlpha = d.crown ? 1 - Math.max(0, t - .7) * 3.3 : 1 - k;
        paint.fillStyle = d.color;
        paint.fillRect(d.x + dx, d.y + dy, u + .5, u + .5);
      }
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  }

  // ---------- Scenes: a band across the screen for a second and a half ----------
  // kind: [sound, what falls, how many]
  const KINDS = {
    begin: ["begin"], done: ["done", ["success", "accent"], 14],
    stage: ["stage"], stageEnd: ["stageEnd", ["accent", "success", "primary", "cl-chance"], 30],
    unlock: ["unlock", ["accent", "cl-chance", "cl-brilhante", "success"], 36],
    level: ["level", ["accent", "primary", "cl-brilhante"], 26], passed: ["passed", ["success", "accent", "primary"], 30],
    win: ["win", ["accent", "success", "primary"], 26], lose: ["lose", ["control", "line"], 12], draw: ["draw", ["primary", "control"], 12],
  };
  const waiting = [];
  let now = null, turn = 0, busy = false; // turn: a cleared scene must not start later

  function rain(colors, count, slow) {
    const box = document.createElement("div");
    box.className = "fx rain";
    box.setAttribute("aria-hidden", "true");
    document.body.append(box);
    const w = innerWidth, h = innerHeight;
    for (let i = 0; i < count; i++) {
      const d = dot(box, Math.random() * w, -20, colors[i % colors.length], 6 + (i % 3) * 3), side = (Math.random() - .5) * 160;
      d.animate([{ transform: "none", opacity: 1 }, { opacity: 1, offset: .8 }, { transform: `translate(${side}px, ${h * (.55 + Math.random() * .45)}px) rotate(${slow ? 0 : 360}deg)`, opacity: 0 }], { duration: (slow ? 1400 : 1200) + Math.random() * 350, delay: Math.random() * 250, easing: "steps(24)", fill: "both" });
    }
    setTimeout(() => box.remove(), 2000);
    return box;
  }
  const party = (kind) => { const [, colors, count] = KINDS[kind]; return colors && !still() ? rain(colors, count, kind === "lose") : null; };
  function next(id) {
    if (id !== turn) return;
    const s = waiting.shift();
    busy = !!s;
    if (!s) return;
    MC.sound.fx(KINDS[s.kind][0]);
    if (!still()) {
      const band = document.createElement("div"), b = document.createElement("b"), t = document.createElement("span");
      band.className = "scene " + s.kind;
      band.setAttribute("aria-hidden", "true");
      b.textContent = s.title;
      t.textContent = s.text || "";
      band.append(b, t);
      document.body.append(band);
      band.onanimationend = (e) => { if (e.target === band) band.remove(); };
      now = [band, party(s.kind)];
    }
    setTimeout(next, still() ? 700 : 1450, id);
  }

  // ---------- Shows: one at a time, never longer than two seconds, ended by any touch or key ----------
  let ending = null;
  // end(left): left = the player went to another screen
  function show(ms, end) {
    if (ending) ending();
    const skip = () => stop(), stop = (left) => { if (ending !== stop) return; ending = null; clearTimeout(timer); removeEventListener("pointerdown", skip, true); removeEventListener("keydown", skip, true); end(!!left); }, timer = setTimeout(skip, ms);
    ending = stop;
    addEventListener("pointerdown", skip, true);
    addEventListener("keydown", skip, true);
  }
  const tag = (name, cls, text) => { const e = document.createElement(name); e.className = cls; if (text !== undefined) e.textContent = text; return e; };

  // the boss: the screen goes dark and the face comes in; then `done`
  function boss(face, name, done) {
    if (still()) return done();
    const box = tag("div", "boss-in");
    box.setAttribute("aria-hidden", "true");
    box.append(tag("span", "", "Chefe"), face, tag("b", "", name));
    document.body.append(box);
    show(1250, (left) => { box.remove(); done(left); });
  }
  // the chest: it shakes once for each prize inside, and opens. Then `done`
  function chest(art, n, done) {
    if (still()) return done();
    const each = 260, timers = Array.from({ length: n }, (_, i) => setTimeout(() => { MC.sound.fx("card"); art.animate([{ translate: "0" }, { translate: "-6px -4px" }, { translate: "6px 0" }, { translate: "-3px -2px" }, { translate: "0" }], { duration: 220, easing: "steps(4)" }); }, i * each));
    timers.push(setTimeout(() => art.replaceWith(MC.scenery("caixa-aberta", "chest-art open")), n * each));
    show(n * each + 420, (left) => { timers.forEach(clearTimeout); if (left) return; MC.sound.fx(n > 1 ? "unlock" : "climb"); rain(["accent", "cl-chance", "success"], 8 * n + 6); done(); });
  }
  // the points of a move, one step after the other: the piece, each card in its turn, the multiplier, the total.
  // steps: [{t: name, add} or {t, mult: the multiplier from here on}, with the id of the card that did it]; card(id) = its node now
  // goal: the numbers shake when this move alone is worth a third of it, and catch fire when it is worth all of it
  function count(box, steps, gain, card, done, goal = 0) {
    if (still() || !steps.length) return done();
    const sum = tag("b", ""), what = tag("span", ""), each = Math.min(280, 640 / steps.length), timers = [];
    let points = 0, mult = 1;
    box.replaceChildren(sum, what);
    box.parentNode.classList.add("counting");
    const heat = () => { const x = goal ? (points * mult) / goal : 0; box.classList.toggle("warm", x >= 1 / 3); box.classList.toggle("fire", x >= 1); };
    heat();
    steps.forEach((s, i) => timers.push(setTimeout(() => {
      if (s.add) points += s.add; else mult = s.mult;
      sum.textContent = `${points} × ${mult}`;
      heat();
      what.textContent = s.add ? `${s.t} +${s.add}` : `${s.t} ×${s.mult}`;
      MC.sound.fx(s.id ? "card" : "step");
      const c = s.id && card(s.id);
      if (!c) return;
      c.classList.add("act");
      c.append(tag("em", "", s.add ? "+" + s.add : "×" + s.mult));
      timers.push(setTimeout(() => { c.classList.remove("act"); c.querySelectorAll("em").forEach((x) => x.remove()); }, 420));
    }, i * each)));
    timers.push(setTimeout(() => { sum.textContent = "+" + gain; what.textContent = "pontos"; }, steps.length * each));
    show(steps.length * each + 340, (left) => {
      timers.forEach(clearTimeout);
      steps.forEach((s) => { const c = s.id && card(s.id); if (c) { c.classList.remove("act"); c.querySelectorAll("em").forEach((x) => x.remove()); } });
      box.parentNode.classList.remove("counting");
      box.classList.remove("warm", "fire");
      if (!left) done();
    });
  }

  // the sound of each mark of the report; "livro" (book move) stays silent
  const STAMP = { brilhante: "great", otimo: "great", melhor: "great", excelente: "good", bom: "good", imprecisao: "slip", chance: "slip", erro: "miss", capivarada: "blunder" };
  let stamped = 0; // when the last mark sounded: going through moves quickly, the sound does not pile up
  MC.effects = {
    plan, after, party, show, boss, count, chest, STAMP,
    // the mark of a move hits its square: too big, then it settles. label = the name of the mark
    stamp(node, label) {
      const name = STAMP[label];
      if (!node || !name) return;
      if (performance.now() - stamped > 350) MC.sound.fx(name);
      stamped = performance.now();
      if (still()) return;
      node.classList.remove("stamp"); void node.offsetWidth; node.classList.add("stamp");
    },
    // the lines of a report fall one after the other; each part of it (a list, a title, a paragraph) plays one card sound.
    // gap = ms between parts: short where there are many. Only the first five parts sound
    cascade(box, gap = 250) {
      let part = 0;
      for (const block of [...box.children]) {
        const rows = block.matches("dl, ul") ? [...block.children] : [block];
        rows.forEach((r, i) => { r.classList.add("fall"); r.style.setProperty("--d", part * gap + i * 90 + "ms"); });
        if (part < 5) MC.sound.fx("card", (part * gap) / 1000);
        part++;
      }
    },
    // a message that stays on screen: it pops in, and the sound says that something was saved
    note(node, text) {
      node.textContent = text;
      node.hidden = false;
      MC.sound.fx("note");
      if (still()) return;
      node.classList.remove("pop"); void node.offsetWidth; node.classList.add("pop");
    },
    // something changed state: it jumps into place, with its sound
    pop(node, sound) {
      if (sound) MC.sound.fx(sound);
      if (still() || !node) return;
      node.classList.remove("pop"); void node.offsetWidth; node.classList.add("pop");
    },
    // called by every drawing of a board; one look per frame, when all is drawn
    watch(board) { board.frame = board.frame || requestAnimationFrame(() => { board.frame = 0; play(board); }); },
    // a right or a wrong answer, on the board where it was given
    answer(board, ok) {
      MC.magno.react(ok);
      MC.scenes.answered(ok);
      after(() => {
        MC.sound.fx(ok ? "right" : "wrong");
        if (still()) return;
        const stage = board.el.parentNode;
        if (!ok) shiver(stage, 0);
        stage.classList.remove("yes", "no");
        void stage.offsetWidth; // restart the animation
        stage.classList.add(ok ? "yes" : "no");
      });
    },
    // the same kind again replaces the one still waiting
    scene(kind, title, text) {
      if (MC.scenes.busy()) return MC.scenes.then(() => MC.effects.scene(kind, title, text)); // under a show nobody would see it
      const i = waiting.findIndex((s) => s.kind === kind);
      if (i >= 0) waiting.splice(i, 1);
      waiting.push({ kind, title, text });
      if (!busy) { busy = true; const id = ++turn; after(() => next(id)); }
    },
    // another screen: what was about the last one goes away
    clear() { MC.scenes.stop(); if (ending) ending(true); waiting.length = 0; turn++; busy = false; if (now) now.forEach((n) => n && n.remove()); now = null; },
    // Magno, or only his bubble, comes in (true) or leaves. Returns the animation, or null when nothing moves
    magno(node, on, whole) {
      MC.sound.fx(on ? "magnoIn" : "magnoOut");
      if (still()) return null;
      const out = whole ? { translate: "0 130%" } : { scale: .15, opacity: 0 }, home = whole ? { translate: "0" } : { scale: 1, opacity: 1 };
      return node.animate(on ? [out, home] : [home, out], { duration: on ? 260 : 180, easing: `steps(${on ? 6 : 4})`, fill: on ? "none" : "forwards" });
    },
  };
})(window.MC);

"use strict";
// When Magno puts on a show, and when he does not. The shows are in js/world/shows.js: that file (dist/cenas.js) is asked for only before the first one.
// None in the middle of a game or of an exam. Every one ends with a touch, and with the animations off nothing here plays.
(function (MC) {
  const NAP = 180000, ROW = 3; // ms without a touch until he sleeps; right answers in a row that deserve applause
  const QUIET = ["inicio", "curso", "torre", "campeonato", "perfil", "competencias", "caderno"]; // only here he sleeps: no board and nothing long to read
  const HIS = ["entrada", "brilho", "aplauso", "cochilo"]; // these are about him: not for who keeps him off the screen
  const S = { now: null, screen: "", used: Date.now(), row: 0, seen: new Set(), wait: [], star: null };
  let file = null;
  const load = () => (file = file || new Promise((ok, no) => {
    const s = document.createElement("script");
    s.src = "dist/cenas.js";
    s.onload = ok;
    s.onerror = () => { file = null; s.remove(); no(new Error("cenas.js")); };
    document.head.append(s);
  }));

  // what was waiting for the end of the show
  function over(run) {
    if (S.now !== run) return;
    S.now = null;
    S.used = Date.now();
    MC.sound.duck(false);
    S.wait.splice(0).forEach((fn) => fn());
  }

  MC.scenes = {
    busy: () => !!S.now,
    row: () => Math.max(ROW, S.row), // right answers in a row, for the applause to count
    // now, or when the show ends
    then(fn) { if (S.now) S.wait.push(fn); else fn(); },
    // false: it will not play, and the caller goes on as if there were no shows
    play(name) {
      if (S.now || !MC.motion.on() || document.hidden || (HIS.includes(name) && !MC.profile.get().settings.mentor)) return false;
      const run = (S.now = { end: null });
      MC.scenes.star(false);
      MC.sound.hush();
      // after what is still moving on the board
      MC.effects.after(() => load().then(() => {
        if (S.now !== run) return;
        MC.sound.duck(true);
        run.end = MC.playScene(name, () => over(run));
      }).catch(() => over(run)));
      return true;
    },
    // another screen: the show goes away, with what waited for it
    stop() {
      const run = S.now;
      S.wait.length = 0;
      MC.scenes.star(false);
      if (run && run.end) run.end(); else if (run) over(run);
    },
    // once in each visit
    once(name) { if (S.seen.has(name) || !MC.scenes.play(name)) return false; S.seen.add(name); return true; },
    // once a day
    daily(name) {
      const today = MC.profile.day();
      if (MC.profile.get().shows[name] === today || !MC.scenes.play(name)) return false;
      MC.profile.set("shows." + name, today);
      return true;
    },
    // called by every answer on a board. Reflexos runs against the clock: no applause there
    answered(ok) {
      MC.scenes.star(false);
      S.row = ok && S.screen !== "reflexos" ? S.row + 1 : 0;
      if (S.row === ROW) MC.scenes.once("aplauso"); else if (S.row && S.row % 10 === 0) MC.scenes.play("aplauso");
    },
    // there is something to find on this board: the whole show in the first puzzle of the visit, and a star on his glasses in every one
    find() { MC.scenes.once("brilho"); MC.scenes.then(() => MC.scenes.star(true)); },
    star(on) {
      if (S.star) { S.star.remove(); S.star = null; }
      if (!on || !MC.motion.on() || !MC.profile.get().settings.mentor) return;
      const star = (S.star = document.createElement("i"));
      star.className = "glint";
      star.onanimationend = () => { if (S.star === star) MC.scenes.star(false); };
      document.getElementById("mg-face").append(star);
      [0, 1, 2].forEach((i) => MC.sound.fx("glint", i + .35)); // it blinks on in silence: the player is thinking
    },
    enter(screen) { S.screen = screen; S.used = Date.now(); },
    // nobody there: he sleeps until somebody touches the page. Coming back to a tab left open also finds him asleep
    nap(now = Date.now()) { return now - S.used >= NAP && QUIET.includes(S.screen) && MC.scenes.play("cochilo"); },
  };
  ["pointerdown", "pointermove", "keydown", "wheel", "scroll"].forEach((e) => addEventListener(e, () => { S.used = Date.now(); }, { passive: true }));
  setInterval(() => MC.scenes.nap(), 5000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) MC.scenes.nap(); });
})(window.MC);

"use strict";
// Academia content. Lesson: use = what to take to the next game. Step: { text, fen, arrow?, ok?, win?, see? }.
// With `ok` (accepted SAN moves) the step is an exercise; without it, reading, and `see` tells what to look at.
// Every exercise is checked by test/academia.js.
(function (MC) {
  MC.LESSONS = [
    // ---------- Iniciante ----------
    { id: "valor", level: "Iniciante", title: "Valor das peças",
      use: "Antes de trocar, faça a conta em voz baixa: o que sai de mim, o que sai dele. Só troque se a conta fechar ou se o lance ganhar outra coisa.",
      steps: [
      { fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        text: "Cada peça tem um valor aproximado: peão 1, cavalo 3, bispo 3, torre 5, dama 9. O rei não tem preço: perdê-lo encerra o jogo. Use esses números para decidir se uma troca vale a pena.",
        see: "Compare os dois exércitos: cada lado começa com 39 pontos, sem contar o rei. Uma torre por um cavalo custa 2 pontos; dama por torre custa 4. Guarde só os números 1, 3, 3, 5 e 9." },
      { fen: "6k1/r4ppp/5n2/8/3B4/8/5PPP/6K1 w - - 0 1", ok: ["Bxa7"],
        text: "Seu bispo ataca duas peças: a torre em a7 e o cavalo em f6. Faça a captura que ganha mais.",
        win: "A torre vale 5 e estava sem defesa. O cavalo vale 3 e ainda era defendido pelo peão de g7." },
      { fen: "5rk1/5ppp/n3p3/3n4/8/3Q4/5PPP/6K1 w - - 0 1", ok: ["Qxa6"],
        text: "Dois cavalos ao alcance da dama, mas só um está sem defesa. Capture o certo.",
        win: "O cavalo de d5 é defendido pelo peão de e6: capturá-lo trocaria 9 pontos por 3. O de a6 saiu de graça." },
    ] },
    { id: "pendurada", level: "Iniciante", title: "Peças penduradas",
      use: "Depois de cada lance dele, dê uma volta pelo tabuleiro: qual peça ficou sem defesa? Depois faça a mesma volta pelas suas.",
      steps: [
      { fen: "6k1/pp3ppp/8/3n4/8/8/PP3PPP/3R2K1 w - - 0 1", arrow: "d1d5",
        text: "Peça pendurada é a que pode ser capturada sem que você consiga recapturar. Entre iniciantes, isso decide a maioria das partidas. Antes de cada lance, pergunte: o que está sem defesa, dos dois lados?",
        see: "Siga a seta: a torre de d1 enxerga o cavalo de d5 pela coluna aberta. Agora procure quem defende d5. Nenhum peão, nenhuma peça. É isso que torna o cavalo de graça." },
      { fen: "6k1/pp3ppp/8/3n4/8/8/PP3PPP/3R2K1 w - - 0 1", ok: ["Rxd5"],
        text: "Capture a peça pendurada.", win: "Nenhuma peça preta defendia d5." },
      { fen: "6k1/5ppp/3pb3/n7/2N5/8/5PPP/4R1K1 w - - 0 1", ok: ["Nxa5"],
        text: "Agora com mais opções: bispo em e6, peão em d6, cavalo em a5. Qual captura ganha uma peça inteira?",
        win: "O bispo de e6 é defendido por f7, e o peão vale só 1. O cavalo de a5 estava solto." },
    ] },
    { id: "xeque", level: "Iniciante", title: "Três saídas do xeque",
      use: "Em xeque, siga sempre esta ordem: dá para capturar? Dá para tapar? Se não, para onde fujo? Capturar costuma ser o melhor.",
      steps: [
      { fen: "6k1/5ppp/8/8/8/7P/5PP1/4r1K1 w - - 0 1", arrow: "e1g1",
        text: "Em xeque, você só tem três saídas: fugir com o rei, bloquear o caminho ou capturar quem ataca. Se nenhuma existir, é xeque-mate.",
        see: "A torre de e1 ataca o rei pela primeira fileira. Teste as três saídas nesta ordem: alguém captura a torre? Alguém entra em f1? O rei tem casa? Aqui, só o rei resolve." },
      { fen: "6k1/5ppp/8/8/8/7P/5PP1/4r1K1 w - - 0 1", ok: ["Kh2"],
        text: "Fuja com o rei.", win: "O peão em h3 abriu essa saída. Por isso ele costuma evitar mates na primeira fileira." },
      { fen: "6k1/5ppp/8/8/8/3B4/5PPP/4r1K1 w - - 0 1", ok: ["Bf1"],
        text: "O rei não tem para onde ir. Bloqueie.", win: "O bispo cobre o rei e está defendido por ele." },
      { fen: "6k1/5ppp/8/8/8/2B5/5PPP/4r1K1 w - - 0 1", ok: ["Bxe1"],
        text: "Capture quem dá o xeque.", win: "É a melhor saída quando a peça está solta: acaba o xeque e você ganha material." },
    ] },
    { id: "mates", level: "Iniciante", title: "Mates básicos",
      use: "Quando o rei dele tiver poucas casas, procure mate em todo lance. E antes de um lance sem xeque com muita vantagem, confira se ele ainda pode se mover.",
      steps: [
      { fen: "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1", ok: ["Rd8#"],
        text: "Mate do corredor: o rei preto está preso atrás dos próprios peões. Dê mate em 1.",
        win: "Torre na última fileira e nenhuma casa de fuga." },
      { fen: "4k3/R7/8/8/8/8/8/1R4K1 w - - 0 1", ok: ["Rb8#"],
        text: "Mate da escada: uma torre fecha a 7ª fileira, a outra dá o golpe na 8ª.",
        win: "As duas torres empurram o rei fileira por fileira até a borda." },
      { fen: "6k1/Q7/5K2/8/8/8/8/8 w - - 0 1", ok: ["Qg7#"],
        text: "Mate com dama apoiada: a dama encosta no rei, protegida pelo seu próprio rei.",
        win: "O rei preto não pode capturar a dama porque ela está defendida." },
      { fen: "7k/5Q2/6K1/8/8/8/8/8 b - - 0 1",
        text: "Cuidado com o afogamento. Aqui é a vez das pretas: o rei não está em xeque, mas não tem nenhum lance legal. É empate, mesmo com uma dama a mais. Antes de um lance sem xeque, confira se o rei adversário ainda pode se mover.",
        see: "Veja as casas em volta do rei em h8: g8, g7 e h7 estão na mira da dama ou do rei branco. Ele não pode se mexer, mas também não está em xeque. Por isso é empate, e não mate." },
    ] },
    { id: "abertura", level: "Iniciante", title: "Princípios da abertura",
      use: "Nos dez primeiros lances, três tarefas: peão no centro, cavalos e bispos para fora, roque. Se o seu lance não faz nenhuma das três, desconfie dele.",
      steps: [
      { fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", ok: ["e4", "d4"],
        text: "Primeiro princípio: ocupe o centro. Avance duas casas um dos peões centrais (rei ou dama).",
        win: "O peão controla casas centrais e abre caminho para o bispo." },
      { fen: "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2", ok: ["Nf3"],
        text: "Segundo princípio: desenvolva peças, de preferência criando ameaça. Desenvolva um cavalo atacando o peão de e5.",
        win: "Uma peça nova em jogo e as pretas já precisam responder à ameaça." },
      { fen: "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3", ok: ["Bc4", "Bb5"],
        text: "Agora o bispo do rei. Leve-o a uma casa ativa: mirando f7 ou pressionando o cavalo de c6.",
        win: "Em c4 é a Italiana; em b5, a Ruy Lopez (Espanhola). As duas liberam o roque." },
      { fen: "r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4", ok: ["O-O"],
        text: "Terceiro princípio: rei seguro. Faça o roque (clique no rei e depois em g1).",
        win: "O rei sai do centro e a torre entra no jogo. Evite repetir peças e sair cedo com a dama." },
    ] },
    { id: "antes", level: "Iniciante", title: "Antes de soltar a peça",
      use: "Com a mão parada, pergunte: se eu jogar isso, qual é o lance mais chato que ele tem? Se a resposta assustar, escolha outro.",
      steps: [
      { fen: "r1bqkbnr/pppp1ppp/8/4p3/2BnP3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4", arrow: "f3e5",
        text: "O peão de e5 parece de graça. Antes de tomar, faça a pergunta que evita metade das derrotas: se eu jogar isso, qual é a pior resposta? Aqui é a dama em g5, que ataca o cavalo e o peão de g2 ao mesmo tempo.",
        see: "Imagine a sequência: o cavalo toma e5 e a dama preta vai para g5. Ela ataca o cavalo em e5 e o peão em g2 ao mesmo tempo. Você só salva um. O peão grátis custou caro." },
      { fen: "r1bqkbnr/pppp1ppp/8/4p3/2BnP3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4", ok: ["Nxd4"],
        text: "Resolva sem cair na isca: tire do tabuleiro a peça que veio atacar.", win: "Trocar o cavalo de d4 acaba com a armadilha. Presente que o rival deixa à vista merece uma segunda olhada." },
      { fen: "6k1/p4ppp/4pn2/3p4/8/2N5/5PPP/R2R2K1 w - - 0 1", ok: ["Rxa7"],
        text: "Dois peões ao alcance. Conte: em d5 você ataca com duas peças e as pretas defendem com duas. Em a7, quantas defendem? Tome o certo.",
        win: "Com ataque igual à defesa, a troca em d5 perderia uma peça por um peão. O de a7 não tinha defensor." },
    ] },
    { id: "pastor", level: "Iniciante", title: "Defender o mate do pastor",
      use: "Viu dama e bispo mirando f7, ou f2 se você joga de brancas? Tape o caminho com um peão ou uma peça nova, e depois ataque a dama que saiu cedo.",
      steps: [
      { fen: "r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3", arrow: "h5f7",
        text: "Dama em h5 e bispo em c4 miram f7. Se você não reagir, vem Qxf7 mate. É a armadilha mais comum contra iniciantes.",
        see: "Conte quem ataca e quem defende f7: atacam a dama e o bispo; defende só o rei. Como o bispo protege a dama, o rei nem pode capturá-la. Por isso f7 é o ponto fraco da abertura." },
      { fen: "r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3", ok: ["g6"],
        text: "Você joga de pretas. Avance um peão que tapa o caminho até f7 e ainda ataca a dama.",
        win: "A dama precisa recuar e você ganhou tempo. Defender com a dama em e7 também seguraria." },
      { fen: "r1bqkbnr/pppp1p1p/2n3p1/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR b KQkq - 1 4", ok: ["Nf6"],
        text: "A dama foi para f3 e ameaça f7 de novo. Defenda bloqueando a coluna f com uma peça nova.",
        win: "Ameaça parada e um cavalo desenvolvido. A dama branca saiu cedo e virou alvo." },
    ] },
    // ---------- Intermediário ----------
    { id: "garfo", level: "Intermediário", title: "Garfo",
      use: "Procure duas peças dele em casas da mesma cor: um cavalo pode atacar as duas. Se uma delas for o rei, ele não tem tempo de salvar a outra.",
      steps: [
      { fen: "r3k3/pp3ppp/8/3N4/8/8/PP3PPP/6K1 w - - 0 1", ok: ["Nc7+"],
        text: "Garfo: uma peça ataca duas ao mesmo tempo. Ache o salto do cavalo que ataca rei e torre.",
        win: "O rei tem de sair do xeque e a torre de a8 cai." },
      { fen: "r5k1/ppp2ppp/2n1b3/8/3PP3/8/PP3PPP/R4RK1 w - - 0 1", ok: ["d5"],
        text: "Peões também fazem garfo. Ataque duas peças com um único avanço.",
        win: "Cavalo e bispo atacados pelo peão, que está protegido por e4. Um dos dois se perde." },
    ] },
    { id: "cravada", level: "Intermediário", title: "Cravada",
      use: "Cravou? Não capture correndo. Ataque de novo a peça presa, de preferência com um peão: ela não pode fugir.",
      steps: [
      { fen: "4k3/pp3ppp/8/4q3/8/8/PP3PPP/3R1K2 w - - 0 1", ok: ["Re1"],
        text: "Cravada: a peça não pode sair porque há algo mais valioso atrás dela. Crave a dama contra o rei.",
        win: "A dama não pode sair da coluna e. No melhor caso ela captura a torre, e seu rei recaptura." },
      { fen: "r3k2r/ppp2ppp/2n5/1B6/3P4/8/PPP2PPP/R3K2R w KQkq - 0 1", ok: ["d5"],
        text: "O cavalo de c6 está cravado pelo bispo de b5. Peça cravada não foge: ataque-a com um peão.",
        win: "Regra prática: cravou, ataque de novo a peça cravada." },
    ] },
    { id: "espeto", level: "Intermediário", title: "Espeto",
      use: "Quando o rei e outra peça dele ficarem na mesma linha, procure um xeque por essa linha. O rei sai e você toma a de trás.",
      steps: [
      { fen: "4q3/pp4pp/8/4k3/8/8/PP3PPP/R5K1 w - - 0 1", ok: ["Re1+"],
        text: "Espeto é a cravada ao contrário: a peça mais valiosa está na frente e, ao sair, expõe a de trás. Dê o xeque que ganha a dama.",
        win: "O rei sai da coluna e a torre captura em e8." },
      { fen: "8/1q3ppp/8/3k4/8/6P1/5P1P/5BK1 w - - 0 1", ok: ["Bg2+"],
        text: "O mesmo na diagonal, com o bispo.", win: "Rei em d5 e dama em b7 na mesma diagonal: sinal clássico de espeto." },
    ] },
    { id: "descoberto", level: "Intermediário", title: "Xeque descoberto",
      use: "Olhe as suas torres, bispos e dama: há uma peça sua na frente, e o rei ou a dama dele no fim da linha? Tire a da frente fazendo outra ameaça.",
      steps: [
      { fen: "r2qk2r/pp3ppp/8/4N3/8/8/PP3PPP/4R1K1 w kq - 0 1", ok: ["Nc6+"],
        text: "A torre de e1 mira o rei, mas seu cavalo está no meio. Quando ele sai, é xeque, e ele pode ir aonde quiser. Escolha a casa que ataca a dama.",
        win: "As pretas precisam cuidar do xeque e não podem salvar a dama." },
    ] },
    { id: "atracao", level: "Intermediário", title: "Atração",
      use: "Quando um golpe quase dá certo, pergunte que peça dele está na casa errada. Depois procure uma oferta que a leve para a casa certa.",
      steps: [
      { fen: "6k1/1p1q1ppp/8/5N2/8/8/5PPP/2R3K1 w - - 0 1", ok: ["Rc8+"],
        text: "Se a dama preta estivesse em c8, o cavalo daria garfo em e7. Então faça-a ir para lá.", win: "Entregar a torre para trazer a dama à casa ruim é uma atração." },
      { fen: "2q3k1/1p3ppp/8/5N2/8/8/5PPP/6K1 w - - 0 2", ok: ["Ne7+"],
        text: "A dama veio. Cobre a conta.", win: "Garfo no rei e na dama. Quando um golpe quase funciona, pergunte que peça precisaria estar em outra casa." },
    ] },
    { id: "desvio", level: "Intermediário", title: "Desvio e sobrecarga",
      use: "Pergunte de cada defensor dele: quantas coisas você segura? Se forem duas, ataque uma delas e a outra cai.",
      steps: [
      { fen: "3r2k1/3q1ppp/8/8/Q7/8/5PPP/4R1K1 w - - 0 1", ok: ["Qxd7"],
        text: "A torre de d8 tem dois empregos: defende a dama e guarda a última fileira. Obrigue-a a escolher.", win: "Se a torre toma em d7, a última fileira fica vazia." },
      { fen: "6k1/3r1ppp/8/8/8/8/5PPP/4R1K1 w - - 0 2", ok: ["Re8#"], text: "Ela escolheu a dama. Termine.", win: "Peça com duas tarefas é uma fraqueza, mesmo bem colocada." },
      { fen: "3q2k1/5ppp/8/3b4/8/8/3Q1PPP/4R1K1 w - - 0 1", ok: ["Qxd5"],
        text: "Outra peça sobrecarregada, agora a dama preta. Aproveite.", win: "Se a dama recaptura, a torre dá mate em e8. O bispo parecia defendido, e não estava." },
    ] },
    { id: "intermediario", level: "Intermediário", title: "Lance intermediário",
      use: "Antes de recapturar no automático, olhe se há um xeque ou uma ameaça maior no meio do caminho. A recaptura quase sempre espera um lance.",
      steps: [
      { fen: "r4rk1/ppp1bppp/8/3N4/3q4/8/PPP2PPP/3R1RK1 w - - 0 1", ok: ["Nxe7+"],
        text: "A dama preta acabou de tomar a sua em d4, e a torre pode recapturar. A recaptura vai fugir? Procure antes um lance com xeque.",
        win: "O rei precisa responder, e só então a torre toma a dama: um bispo a mais. Recapturar não é obrigatório na mesma hora." },
      { fen: "r4r1k/ppp1Nppp/8/8/3q4/8/PPP2PPP/3R1RK1 w - - 1 2", ok: ["Rxd4"], text: "Agora sim.", win: "Regra prática: antes de toda recaptura automática, olhe os xeques." },
    ] },
    { id: "legal", level: "Intermediário", title: "Cravada que não segura",
      use: "Uma cravada contra a dama pode ser quebrada se o que vem depois for mate ou mais material. Confira a linha até o fim antes de entregar a dama.",
      steps: [
      { fen: "rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5", ok: ["Nxe5"],
        text: "O cavalo de f3 está cravado na dama, mas essa cravada é relativa: ele pode sair, se o que vem depois valer mais. O rei preto está no centro e só o bispo de g4 já se desenvolveu. Ouse.",
        win: "Se as pretas tomam a dama, levam mate. Se tomam o cavalo, a sua dama toma o bispo de g4 e você fica com um peão a mais." },
      { fen: "rn1qkbnr/ppp2p1p/3p2p1/4N3/2B1P3/2N5/PPPP1PPP/R1BbK2R w KQkq - 0 6", ok: ["Bxf7+"], text: "Elas tomaram a dama. Xeque.", win: "O rei só tem e7." },
      { fen: "rn1q1bnr/ppp1kB1p/3p2p1/4N3/4P3/2N5/PPPP1PPP/R1BbK2R w KQ - 1 7", ok: ["Nd5#"], text: "Três peças leves contra um rei. Dê mate.", win: "É o mate de Légal. O recado para o outro lado: com o rei no centro, não conte com cravadas relativas." },
    ] },
    // ---------- Avançado ----------
    { id: "defensor", level: "Avançado", title: "Eliminar o defensor",
      use: "Ao atacar, diga qual peça dele impede o seu golpe. Troque, expulse ou capture essa peça, e só então golpeie.",
      steps: [
      { fen: "r4rk1/ppq2ppp/5n2/6B1/8/2PQ4/PPB2PPP/4R1K1 w - - 0 1", arrow: "d3h7",
        text: "Dama e bispo miram h7. Só uma peça preta impede o mate ali: o cavalo de f6.",
        see: "Faça a conta em h7: dama e bispo atacam, o rei e o cavalo de f6 defendem. Sem o cavalo, a dama entra em h7 apoiada pelo bispo, e o rei não consegue tomar." },
      { fen: "r4rk1/ppq2ppp/5n2/6B1/8/2PQ4/PPB2PPP/4R1K1 w - - 0 1", ok: ["Bxf6"],
        text: "Elimine o defensor.",
        win: "Se as pretas recapturam em f6, vem Qxh7. Ao planejar um ataque, pergunte qual peça segura a posição." },
    ] },
    { id: "ruptura", level: "Avançado", title: "Ruptura de peões",
      use: "Num final de peões, com os reis longe, conte se entregar um peão faz outro passar. Quem promove primeiro ganha.",
      steps: [
      { fen: "6k1/ppp5/8/PPP5/8/8/8/6K1 w - - 0 1", ok: ["b6"],
        text: "Três peões contra três, reis longe. Entregue um peão para que outro passe. Qual avança primeiro?",
        win: "Capture como capturar, um dos seus peões vai passar." },
      { fen: "6k1/1pp5/1p6/P1P5/8/8/8/6K1 w - - 0 2", ok: ["c6"],
        text: "As pretas capturaram com o peão a. Continue a ruptura.",
        win: "Se bxc6, a coluna a fica livre para o seu peão." },
      { fen: "6k1/2p5/1pp5/P7/8/8/8/6K1 w - - 0 3", ok: ["a6"],
        text: "Finalize: qual peão corre para a promoção?",
        win: "O rei preto está longe demais para alcançá-lo." },
    ] },
    { id: "abafado", level: "Avançado", title: "Mate abafado",
      use: "Rei no canto, cercado pelas próprias peças: procure um cavalo que chegue à casa do xeque. Se falta tapar uma casa, ofereça algo ali.",
      steps: [
      { fen: "5r1k/6pp/7N/8/2Q5/8/1q3PPP/6K1 w - - 0 1", ok: ["Qg8+"],
        text: "O rei preto tem uma casa livre, g8. Tape-a com uma peça dele.", win: "O rei não pode tomar a dama, porque o cavalo a defende. Só a torre pode." },
      { fen: "6rk/6pp/7N/8/8/8/1q3PPP/6K1 w - - 0 2", ok: ["Nf7#"], text: "O rei ficou cercado pelas próprias peças. Termine.", win: "O cavalo é a única peça que ataca por cima da muralha." },
    ] },
    { id: "presente", level: "Avançado", title: "Presente grego",
      use: "Antes de entregar o bispo em h7, confira três coisas: cavalo pronto para g5, dama pronta para h5 e nenhum cavalo dele em f6. Faltou uma, não entregue.",
      steps: [
      { fen: "rnbq1rk1/pp3ppp/4p3/2ppP3/1b1P4/2NB1N2/PPP2PPP/R1BQK2R w KQ - 0 8",
        text: "Confira três sinais antes de sacrificar em h7: seu bispo mira a casa, o cavalo chega a g5 com apoio, e a dama chega a h5. Falta ainda ver quem defende: o cavalo preto não está em f6. Tudo certo aqui.",
        see: "Siga as linhas: o bispo de d3 chega a h7, o cavalo de f3 pula para g5 e a dama de d1 tem a diagonal até h5 assim que o cavalo sair. São três peças contra um rei com poucos ajudantes." },
      { fen: "rnbq1rk1/pp3ppp/4p3/2ppP3/1b1P4/2NB1N2/PPP2PPP/R1BQK2R w KQ - 0 8", ok: ["Bxh7+"], text: "Então entregue o bispo.", win: "O rei sai de trás dos peões." },
      { fen: "rnbq1r2/pp3ppk/4p3/2ppP3/1b1P4/2N2N2/PPP2PPP/R1BQK2R w KQ - 0 9", ok: ["Ng5+"], text: "O rei tomou. Traga a segunda peça com xeque.", win: "Cada lance do ataque deve trazer uma peça nova, sem dar tempo ao rei." },
      { fen: "rnbq1rk1/pp3pp1/4p3/2ppP1N1/1b1P4/2N5/PPP2PPP/R1BQK2R w KQ - 2 10", ok: ["Qh5"], text: "O rei voltou para g8. Chame a dama.", win: "Ameaça mate em h7. As pretas precisam abrir f8 para o rei fugir, e a dama e o cavalo vão atrás." },
    ] },
    // ---------- Estratégia ----------
    { id: "setima", level: "Estratégia", title: "Coluna aberta e sétima fileira",
      use: "Abriu uma coluna? Ponha a torre nela primeiro. Depois procure entrar na sétima fileira, onde estão os peões e o rei dele.",
      steps: [
      { fen: "5rk1/pp3ppp/4p3/8/8/4P3/PP3PPP/2R3K1 w - - 0 1",
        text: "Coluna aberta não tem peões. A torre que a ocupa primeiro ganha uma estrada, e o destino costuma ser a sétima fileira: ali os peões ainda estão em casa e o rei fica preso atrás deles.",
        see: "A coluna c não tem peão nenhum, e a torre branca já está nela. Suba com os olhos até c7: dali ela ataca b7 de lado, onde nenhum peão a expulsa." },
      { fen: "5rk1/pp3ppp/4p3/8/8/4P3/PP3PPP/2R3K1 w - - 0 1", ok: ["Rc7"], text: "Siga a estrada até o fim.", win: "A torre ataca b7, e a torre preta vira guarda de peão. Uma peça ativa e outra passiva valem mais do que parece na contagem." },
      { fen: "5rk1/1R1R2pp/8/8/8/8/r4PPP/6K1 w - - 0 1", ok: ["Rxg7+"], text: "Duas torres na sétima. Cuidado: as pretas ameaçam mate na sua primeira fileira. Ataque com xeques.", win: "O rei vai para h8, a torre toma h7 com xeque e a outra dá mate em g7." },
    ] },
    { id: "posto", level: "Estratégia", title: "Casa forte para o cavalo",
      use: "Antes de avançar um peão, veja que casa ele deixa de proteger para sempre. E quando ele fizer isso, leve um cavalo para lá.",
      steps: [
      { fen: "r2q1rk1/pp2bppp/3p4/4p3/4P3/2N5/PPP2PPP/R2Q1RK1 w - - 0 1",
        text: "Olhe para d5: nenhum peão preto pode mais atacar essa casa, porque o peão c saiu e o peão e já passou. Um buraco assim é permanente. Peão não anda para trás.",
        see: "Procure quem poderia expulsar uma peça em d5: só os peões c e e das pretas. O c não existe mais e o e já está em e5. A casa é sua enquanto durar a partida." },
      { fen: "r2q1rk1/pp2bppp/3p4/4p3/4P3/2N5/PPP2PPP/R2Q1RK1 w - - 0 1", ok: ["Nd5"], text: "Ocupe o buraco com a peça que mais gosta dele.", win: "No centro, o cavalo alcança oito casas e nenhum peão o expulsa. Antes de avançar um peão seu, veja que casa ele deixa de defender." },
    ] },
    { id: "passado", level: "Estratégia", title: "Peão passado",
      use: "Peão passado pede companhia: torre atrás dele, e avance um passo sempre que for seguro. Cada passo prende mais uma peça do rival.",
      steps: [
      { fen: "6k1/5pp1/7p/8/P7/4R2P/1r3PP1/6K1 w - - 0 1",
        text: "Peão passado não tem peão rival à frente nem nas colunas ao lado. Quanto mais ele avança, mais peças o adversário gasta para vigiá-lo. A melhor companhia é a torre atrás dele: cada passo do peão aumenta o alcance dela.",
        see: "O peão de a4 tem o caminho livre: não há peão preto nas colunas a e b. Falta alguém que o empurre. Olhe a torre de e3 e pense em como ela chega atrás dele." },
      { fen: "6k1/5pp1/7p/8/P7/4R2P/1r3PP1/6K1 w - - 0 1", ok: ["Ra3"], text: "Ponha a torre atrás do peão.", win: "Se a torre preta chegasse antes a a2, a sua teria de ficar na frente do próprio peão." },
      { fen: "2r3k1/P4ppp/8/8/8/8/1R3PPP/6K1 w - - 0 1", ok: ["Rb8"], text: "O peão chegou à sétima e a torre preta está presa a ele. Ache o lance que decide.", win: "Se a torre toma, o peão toma e promove com mate. Se não toma, o peão promove do mesmo jeito." },
    ] },
    { id: "trocar", level: "Estratégia", title: "Trocar quando se está ganhando",
      use: "Com peça a mais, ofereça trocas de peças e guarde os peões. Com peça a menos, faça o contrário: troque peões e fuja das trocas de peças.",
      steps: [
      { fen: "6k1/5ppp/8/8/8/3Q1B1P/5PP1/4q1K1 w - - 0 1", ok: ["Qf1"],
        text: "Você tem um bispo a mais, e a dama é a única peça preta que ainda pode complicar a sua vida. Saia do xeque oferecendo a troca das damas.",
        win: "Com vantagem de peças, troque peças. Com vantagem menor, guarde os seus peões: são eles que viram dama no fim." },
      { fen: "8/8/1k6/p7/Pp6/1P2B3/6K1/8 b - - 0 1",
        text: "O outro lado da regra: quem está atrás troca peões, não peças. Se todos os peões somem, um bispo sozinho não dá mate, e meio ponto foi salvo.",
        see: "As brancas têm bispo a mais, mas só um peão em b3 além do de a4. As pretas querem trocar esses peões. Se conseguirem, o bispo sozinho não ganha." },
    ] },
    // ---------- Finais ----------
    { id: "f-dama", level: "Finais", title: "Rei e dama contra rei",
      use: "Feche o rei com a dama a um salto de cavalo dele, traga o seu rei e só então procure mate. Antes de cada lance, confira se ele tem para onde ir.",
      play: ["4k3/8/8/8/8/8/8/3QK3 w - - 0 1", "w"], steps: [
      { fen: "4k3/8/8/8/8/8/8/3QK3 w - - 0 1",
        text: "Método: 1) use a dama para encurtar o espaço do rei até a borda, sem dar xeques à toa; 2) deixe-lhe ao menos uma casa, para não afogar; 3) traga o seu rei; 4) dê mate com a dama apoiada.",
        see: "O rei preto ainda tem o tabuleiro quase inteiro. O trabalho da dama é diminuir essa caixa a cada lance, sem capturar a última casa livre. O mate só vem com o seu rei por perto." },
      { fen: "3k4/7Q/3K4/8/8/8/8/8 w - - 0 1", ok: ["Qd7#", "Qh8#", "Qg8#"],
        text: "Rei preto na borda e o seu rei em frente. Dê mate.", win: "Sem a ajuda do rei branco, a dama sozinha não dá mate." },
    ] },
    { id: "f-torre", level: "Finais", title: "Rei e torre contra rei",
      use: "Corte uma fileira com a torre, leve o seu rei para a frente do dele e dê o xeque de lado. Se não estiver frente a frente, espere um lance com a torre.",
      play: ["4k3/8/8/8/8/8/8/4K2R w - - 0 1", "w"], steps: [
      { fen: "4k3/8/8/8/8/8/8/4K2R w - - 0 1",
        text: "A torre corta fileiras e o rei empurra. Quando os reis ficam frente a frente com uma casa no meio (oposição), o xeque lateral da torre obriga o rei a recuar uma fileira. Repita até a borda.",
        see: "Imagine a torre como uma cerca: o rei preto não atravessa a fileira que ela vigia. Seu rei empurra, a cerca sobe, e a caixa vai ficando menor." },
      { fen: "4k3/8/4K3/8/8/8/8/R7 w - - 0 1", ok: ["Ra8#"],
        text: "Reis em oposição e rei preto na borda. Dê mate.", win: "Seu rei cobre d7, e7 e f7; a torre cobre a 8ª fileira." },
    ] },
    { id: "f-peao", level: "Finais", title: "Rei e peão: casas-chave",
      use: "O rei vai na frente, o peão vai atrás. Antes de empurrar o peão, pergunte se o rei já está numa casa-chave.",
      play: ["4k3/8/8/4K3/4P3/8/8/8 w - - 0 1", "w"], steps: [
      { fen: "4k3/8/8/4K3/4P3/8/8/8 w - - 0 1", ok: ["Kd6", "Ke6", "Kf6"],
        text: "O rei vai na frente do peão. Com o peão em e4, as casas-chave são d6, e6 e f6: se o seu rei chega a uma delas, o peão promove. Ocupe uma.",
        win: "Avançar o peão antes do rei costuma entregar o empate." },
      { fen: "8/4k3/4P3/4K3/8/8/8/8 b - - 0 1", ok: ["Ke8"],
        text: "Agora defenda de pretas. Só um recuo empata.",
        win: "Recue em linha reta: se Kd6, responda Kd8; se Kf6, Kf8. Você mantém a oposição e o final é empate." },
    ] },
    { id: "f-quadrado", level: "Finais", title: "Regra do quadrado",
      use: "Trace o quadrado do peão até a última fileira. Rei dele fora e vez sua: corra. Rei dele dentro: traga o seu rei antes.",
      steps: [
      { fen: "8/8/8/2k5/7P/8/8/K7 w - - 0 1",
        text: "Imagine um quadrado com lado igual à distância do peão até a promoção: aqui, de h4 a h8 e de h4 a d4. Se o rei adversário consegue entrar nele, alcança o peão. Se não, o peão corre sozinho.",
        see: "Conte: o peão de h4 precisa de 4 lances para promover. O rei preto está em c5, uma coluna fora do quadrado que vai de d4 a h8. Quem joga primeiro decide se ele entra." },
      { fen: "8/8/8/2k5/7P/8/8/K7 w - - 0 1", ok: ["h5"],
        text: "Você joga primeiro e o rei preto está fora do quadrado.", win: "O quadrado encolheu e o rei continua de fora. O peão promove." },
      { fen: "8/8/8/2k5/7P/8/8/K7 b - - 0 1", ok: ["Kd6", "Kd5", "Kd4"],
        text: "Mesma posição, vez das pretas. Entre no quadrado.", win: "Chegando à coluna d a tempo, o rei alcança o peão." },
    ] },
    { id: "f-oposicao", level: "Finais", title: "Oposição",
      use: "Final de peões: conte as casas entre os reis. Se sobrar uma e for a vez dele, a oposição é sua. Procure chegar aí.",
      play: ["8/8/3k4/8/2K5/3P4/8/8 b - - 0 1", "b"], steps: [
      { fen: "8/8/3k4/8/3K4/3P4/8/8 b - - 0 1", text: "Os reis estão frente a frente, com uma casa no meio. Quem precisa jogar tem de abrir passagem. Por isso, em final de peões, ser a sua vez pode ser um problema.",
        see: "Entre d4 e d6 sobra só d5. As pretas têm de jogar, e qualquer passo do rei abre um lado para o rei branco. Não ter lance bom, aqui, é o problema." },
      { fen: "8/8/3k4/8/2K5/3P4/8/8 b - - 0 1", ok: ["Kc6"], text: "Você joga de pretas e quer empatar. Fique de frente para o rei branco.", win: "Agora é ele quem precisa ceder. Onde ele for, fique de frente outra vez." },
    ] },
    { id: "f-bispo", level: "Finais", title: "Bispo da cor errada",
      use: "Antes de trocar tudo, veja se o seu bispo anda na cor da casa em que o peão da torre promove. Se não anda, guarde outro peão.",
      steps: [
      { fen: "7k/8/6KP/8/8/3B4/8/8 b - - 0 1", text: "Bispo e peão a mais, e mesmo assim é empate. O peão da torre promove em h8, uma casa escura, e o bispo anda pelas claras: ninguém tira o rei do canto.",
        see: "O bispo de d3 anda em casas claras, e h8 é escura. Ele nunca poderá expulsar o rei desse canto. Se as brancas apertarem demais, ainda afogam o rei." },
      { fen: "8/5k2/7P/8/8/3B1K2/8/8 b - - 0 1", ok: ["Kg8"], text: "Salve meio ponto: corra para o canto certo.", win: "De g8 o rei chega a h8 e não sai mais. Perdendo, procure este final. Ganhando, evite-o." },
    ] },
    { id: "f-lucena", level: "Finais", title: "Torres: posição de Lucena",
      use: "Com o rei na frente do peão na sétima, faça a ponte: torre na quarta fileira primeiro, rei para fora depois, e a torre tapa o último xeque.",
      play: ["6K1/4k1P1/8/8/8/8/7r/5R2 w - - 0 1", "w"], steps: [
      { fen: "6K1/4k1P1/8/8/8/8/7r/5R2 w - - 0 1",
        text: "Peão na 7ª, seu rei na frente dele e o rei adversário cortado. É vitória, mas ao sair o rei leva xeques da torre. A solução é construir uma ponte: usar a sua torre como escudo.",
        see: "O rei branco em g8 tapa o próprio peão, a torre preta vigia a coluna h e o rei preto está perto. Se o rei sair agora, leva xeques sem fim. Falta um escudo, e ele será a sua torre." },
      { fen: "6K1/4k1P1/8/8/8/8/7r/5R2 w - - 0 1", ok: ["Rf4"],
        text: "Leve a torre à 4ª fileira.", win: "Depois o rei sai por h7, g6 e g5 (os xeques vêm pela coluna) e a torre bloqueia o último xeque em g4." },
    ] },
    { id: "f-philidor", level: "Finais", title: "Torres: defesa de Philidor",
      use: "Defendendo com torre contra torre e peão: torre na sexta fileira até o peão chegar lá. Depois, torre bem longe, dando xeques por trás.",
      play: ["4k3/7R/8/3KP3/8/r7/8/8 b - - 0 1", "b"], steps: [
      { fen: "4k3/7R/8/3KP3/8/r7/8/8 b - - 0 1", ok: ["Ra6"],
        text: "Um peão a menos, mas empatado. Impeça o rei branco de avançar: ponha a torre na 6ª fileira.",
        win: "Espere ali. Quando o peão chegar à 6ª, desça a torre e dê xeques por trás: o rei branco não terá abrigo." },
    ] },
  ];

  // moves: SAN path in data/openings/openings-tree.json
  MC.OPENING_IDEAS = [
    { name: "Italiana", moves: "e4 e5 Nf3 Nc6 Bc4", line: "e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6", idea: "Desenvolvimento rápido, bispo mirando f7 e roque cedo. A melhor porta de entrada para iniciantes." },
    { name: "Ruy Lopez (Espanhola)", moves: "e4 e5 Nf3 Nc6 Bb5", line: "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7", idea: "Pressiona o cavalo que defende e5. Leva a jogos longos de manobra no centro." },
    { name: "Escocesa", moves: "e4 e5 Nf3 Nc6 d4", line: "e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6", idea: "Abre o centro logo. Posições claras, com peças ativas para os dois lados." },
    { name: "Siciliana", moves: "e4 c5", line: "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6", idea: "As pretas disputam d4 com um peão lateral e buscam jogo assimétrico. Rica e cheia de teoria." },
    { name: "Francesa", moves: "e4 e6", line: "e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7", idea: "As pretas preparam d5 com estrutura sólida. O preço é o bispo de c8, preso atrás dos peões." },
    { name: "Caro-Kann", moves: "e4 c6", line: "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5", idea: "Prepara d5 sem prender o bispo de c8. Sólida e com pouca teoria no começo." },
    { name: "Gambito da Dama", moves: "d4 d5 c4", line: "d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7", idea: "Oferece o peão c para desviar o peão central preto. Raramente é um sacrifício real: ele costuma ser recuperado." },
    { name: "Sistema Londres", moves: "d4 d5 Bf4", line: "d4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 e6", idea: "Mesmo esquema contra quase tudo: Bf4, e3, Nf3, c3. Poucas linhas para decorar." },
    { name: "Índia do Rei", moves: "d4 Nf6 c4 g6 Nc3 Bg7", line: "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O", idea: "As pretas cedem o centro, fazem roque rápido e depois o atacam com e5 ou c5." },
    { name: "Inglesa", moves: "c4", line: "c4 e5 Nc3 Nf6 Nf3 Nc6 g3 d5", idea: "Controla d5 pelo flanco. Flexível, muitas vezes transpõe para linhas de d4." },
  ];

  // offline puzzle themes
  MC.THEMES = {
    mateIn1: "Mate em 1", mateIn2: "Mate em 2", mateIn3: "Mate em 3", hangingPiece: "Peças penduradas",
    fork: "Garfo", pin: "Cravada", skewer: "Espeto", discoveredAttack: "Ataque descoberto",
    discoveredCheck: "Xeque descoberto", deflection: "Desvio", attraction: "Atração", sacrifice: "Sacrifício",
    trappedPiece: "Peça sem saída", backRankMate: "Mate do corredor", promotion: "Promoção", defensiveMove: "Defesa",
    quietMove: "Lance silencioso", zugzwang: "Zugzwang", pawnEndgame: "Finais de peões", rookEndgame: "Finais de torres",
  };

  // theme -> its entry in the glossary, when the name is not the same
  const TERM = { mateIn1: "Mate em 1, 2 ou 3", mateIn2: "Mate em 1, 2 ou 3", mateIn3: "Mate em 1, 2 ou 3", hangingPiece: "Peça pendurada", pawnEndgame: "Final de peões", rookEndgame: "Final de torres" };
  MC.themeTerm = (t) => TERM[t] || MC.THEMES[t];
  MC.GLOSSARY = {
    "Abertura": "Fase inicial: ocupar o centro, desenvolver peças e proteger o rei.",
    "Afogamento": "O lado da vez não está em xeque, mas não tem lance legal. É empate.",
    "Ataque descoberto": "Uma peça sai do caminho e abre o ataque da que estava atrás.",
    "Ataque duplo": "Um lance que cria duas ameaças ao mesmo tempo.",
    "Atração": "Sacrifício que puxa uma peça, quase sempre o rei, para uma casa ruim.",
    "Bispo mau": "Bispo limitado pelos próprios peões, fixos em casas da cor dele.",
    "Blunder (capivarada)": "Erro grave que perde material importante ou a partida.",
    "Casa forte": "Casa avançada, protegida por peão seu, de onde peões inimigos não expulsam a peça.",
    "Casas-chave": "Casas que, ocupadas pelo rei atacante, garantem a promoção do peão.",
    "Centipeão": "Um centésimo de peão. Unidade da avaliação do motor: +100 equivale a um peão de vantagem.",
    "Centro": "As casas d4, e4, d5 e e5. Quem as controla move as peças com mais liberdade.",
    "Coluna": "Linha vertical do tabuleiro, de a até h.",
    "Coluna aberta": "Coluna sem peões. Lugar ideal para as torres.",
    "Cravada": "Peça que não pode ou não deve sair porque exporia outra mais valiosa atrás.",
    "Defesa": "O lance que segura a posição quando o adversário ameaça ganhar algo.",
    "Desenvolvimento": "Tirar as peças das casas iniciais para posições úteis.",
    "Desvio": "Obrigar uma peça a largar a casa ou a peça que ela protege.",
    "ECO": "Código de letra e número que classifica as aberturas, de A00 a E99.",
    "Elo": "Número que estima a força do jogador a partir dos resultados. O Elo de treino é a estimativa deste site, pelos seus exercícios.",
    "En passant": "Captura especial: um peão que avançou duas casas pode ser tomado, só no lance seguinte, como se tivesse avançado uma.",
    "Espeto": "Ataque em linha em que a peça mais valiosa está na frente e, ao sair, expõe a de trás.",
    "FEN": "Texto curto que descreve uma posição completa do tabuleiro.",
    "Fianqueto": "Desenvolver o bispo em b2, g2, b7 ou g7, na grande diagonal.",
    "Fileira": "Linha horizontal do tabuleiro, de 1 a 8.",
    "Final": "Fase com poucas peças, em que o rei vira peça de ataque.",
    "Final de peões": "Só reis e peões no tabuleiro. Contam a oposição e quem promove primeiro.",
    "Final de torres": "Reis, torres e peões. É o final mais comum; a torre ativa vale mais que um peão.",
    "Gambito": "Entrega de material na abertura em troca de tempo ou ataque.",
    "Garfo": "Uma peça ataca duas ou mais ao mesmo tempo.",
    "Iniciativa": "Estar criando ameaças que o adversário precisa responder.",
    "Lance silencioso": "Lance sem xeque nem captura que cria uma ameaça difícil de parar.",
    "Mate do corredor": "Torre ou dama dá mate na última fileira, com o rei preso atrás dos próprios peões.",
    "Mate em 1, 2 ou 3": "O número diz quantos lances seus faltam para o mate, contra qualquer defesa.",
    "Meio-jogo": "Fase entre a abertura e o final, com planos e táticas.",
    "Oposição": "Reis frente a frente com uma casa entre eles. Quem não tem a vez leva vantagem.",
    "Peão atrasado": "Peão que ficou para trás dos vizinhos e não pode ser defendido por eles.",
    "Peão dobrado": "Dois peões da mesma cor na mesma coluna.",
    "Peão isolado": "Peão sem peões da mesma cor nas colunas vizinhas.",
    "Peão passado": "Peão sem peões inimigos à frente nem nas colunas vizinhas.",
    "Peça pendurada": "Peça que pode ser capturada sem compensação.",
    "Peça sem saída": "Peça atacada que não tem casa segura para fugir.",
    "PGN": "Formato de texto que registra a partida inteira, lance a lance.",
    "Promoção": "Peão que chega à última fileira vira dama, torre, bispo ou cavalo.",
    "Qualidade": "Diferença entre uma torre e uma peça menor (bispo ou cavalo).",
    "Roque": "Lance conjunto de rei e torre. Exige que nenhum dos dois tenha se movido, caminho livre e rei fora de xeque, inclusive nas casas por onde passa.",
    "Sacrifício": "Entrega proposital de material por algo maior: mate, ataque ou promoção.",
    "SAN": "Notação dos lances. Letras em inglês: K rei, Q dama, R torre, B bispo, N cavalo. O x é captura, + xeque, # mate.",
    "Tempo": "Unidade de um lance. Ganhar tempo é avançar o seu plano enquanto o rival responde.",
    "Transposição": "Chegar à mesma posição por outra ordem de lances.",
    "Tripla repetição": "A mesma posição três vezes permite pedir empate.",
    "Xeque descoberto": "Xeque dado pela peça de trás quando a da frente sai do caminho.",
    "Xeque-mate": "Rei em xeque sem nenhuma saída. Fim da partida.",
    "Zugzwang": "Situação em que qualquer lance piora a posição, mas é obrigatório jogar.",
  };
})(window.MC);

"use strict";
// Export and import of all progress as one JSON file.
(function (MC) {
  const $ = MC.$;
  const KEYS = { profile: "mc_profile_v1", srs: "mc_srs_v1", mistakes: "mc_mistakes_v1", events: "mc_events_v1" };

  // A backup is an outside file: copy only known fields, with the expected types.
  const num = (v, def) => (Number.isFinite(v) && v >= 0 ? v : def || 0);
  const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
  const arr = (v) => (Array.isArray(v) ? v : []);
  const mapObj = (o, keep, conv) => Object.fromEntries(Object.entries(obj(o)).filter(([k, v]) => keep(k, v)).map(([k, v]) => [k, conv(v)]));
  const score = (v) => ({ ok: num(obj(v).ok), n: num(obj(v).n) });

  const cleanAnswers = (list) => list.filter((e) => e && typeof e.id === "string" && Number.isFinite(e.at) && ["lib", "puz", "vis", "calc", "diag", "pen"].includes(e.by))
    .map((e) => ({ at: e.at, id: e.id, ok: e.ok === true, by: e.by, ...(e.by === "lib" ? {} : { d: Math.min(5, Math.max(1, Math.round(num(e.d, 1)))), t: arr(e.t).filter((t) => typeof t === "string") }) }));

  // the summary for the report of several games; older games do not have it
  const cleanGame = (g) => (!Number.isFinite(g.acc) ? {} : { res: [0, .5, 1].includes(g.res) ? g.res : null, acc: Math.min(100, num(g.acc)), had: g.had === true, low: g.low === true, punish: score(g.punish), tags: mapObj(g.tags, (k, v) => k in MC.coach.TAGS && num(v) > 0, (v) => num(v)) });

  const isUci = (u) => /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(u), isFen = (f) => typeof f === "string" && new Chess().load(f), str = (v, n = 60) => (typeof v === "string" ? v.slice(0, n) : "");
  const lines = (l) => arr(l).filter((x) => { const g = new Chess(); return typeof x === "string" && x && x.split(" ").every((m) => g.move(m)); }).slice(0, 5);
  // where an analysed game came from; games from before the notebook do not say
  const cleanWhere = (g) => (!["site", "lichess", "chesscom"].includes(g.src) ? {} : { color: g.color === "b" ? "b" : "w", foe: str(g.foe), src: g.src, mode: str(g.mode, 20), open: str(g.open, 120), out: Number.isInteger(g.out) ? g.out : null });

  function cleanRun(r, t) {
    if (r && r.v === 2) return cleanClimb(r, t);
    if (!r || !["classica", "tatica"].includes(t) || !Number.isInteger(r.floor) || r.floor < 0 || r.floor >= MC.towerOld.size(t)) return null;
    const cards = (list) => [...new Set(arr(list))].filter((id) => MC.towerOld.card(id)), offer = cards(r.offer);
    return { t, floor: r.floor, fichas: Math.min(20, Math.max(1, Math.round(num(r.fichas, 1)))), score: num(r.score), cards: cards(r.cards), offer: offer.length ? offer.slice(0, 3) : null };
  }

  function cleanClimb(r, t) {
    const T = MC.tower, int = (v, min, max) => Math.min(max, Math.max(min, Math.round(num(v, min)))), at = t === "semana" ? r.at : undefined, order = arr(r.order), tags = t === "caderno" ? arr(r.tags).filter((x) => Object.hasOwn(MC.notes.KIND, x)) : null, size = tags ? tags.length : T.FLOORS;
    if (tags && (size < T.FLOORS || size > T.FLOORS + Object.keys(MC.notes.KIND).length)) return null;
    if (!Number.isInteger(r.floor) || r.floor < 0 || r.floor >= size || order.length !== size - 1 || !Array.from({ length: size - 1 }, (_, i) => i).every((i) => order.includes(i)) || (t === "semana" && !T.LIST.includes(at))) return null;
    const ids = (list, ...kinds) => arr(list).filter((id) => T.CARDS.some((c) => c.id === id && (!kinds.length || kinds.includes(c.kind)))), once = (list) => [...new Set(list)], offer = once(ids(r.offer)).slice(0, 4);
    const fresh = Object.hasOwn(T.DECKS, r.deck), deck = fresh ? r.deck : "livre", clauses = T.CLAUSES.map((c) => c.id).filter((c) => arr(r.clauses).includes(c)), saint = (id) => T.SAINTS.some((x) => x.id === id), idea = (k) => !!k && T.CARDS.some((c) => c.idea === k);
    const styles = once(ids(r.cards, "estilo")), foils = mapObj(r.foils, (k, v) => styles.includes(k) && Object.hasOwn(T.FOILS, v), (v) => v), saints = once(arr(r.saints).filter(saint)).slice(0, 3);
    return { v: 2, t, ...(at ? { at } : {}), ...(tags ? { tags } : {}), began: num(r.began), n: Math.round(num(r.n)), grade: int(r.grade, 1, T.GRADES.length), base: int(r.base, 50, 2000), seed: str(r.seed), order, floor: r.floor, fichas: int(r.fichas, 1, 3), score: num(r.score), coins: int(r.coins, 0, 999),
      deck, clauses, foils, bless: saint(r.bless) ? r.bless : "", saints: saints.length && !offer.length ? saints : null, boost: mapObj(r.boost, (k, v) => ["ritmo", "bau"].includes(k) && v === true, () => true),
      box: offer.length && Array.isArray(r.box) ? r.box.filter((x) => x && (x.coins === 2 || idea(x.idea))).slice(0, 4).map((x) => (x.idea ? { idea: x.idea } : { coins: 2 })) : null,
      cards: styles.slice(0, T.slots({ deck, cards: styles, foils })), items: ids(r.items, "ajuda").slice(0, T.ITEMS),
      studies: mapObj(r.studies, (k, v) => T.CARDS.some((c) => c.idea === k) && num(v) > 0, (v) => int(v, 1, 99)), marks: mapObj(r.marks, (k, v) => Object.hasOwn(T.MARKS, k) && ids([v], "reforco").length > 0, (v) => v),
      pacts: mapObj(r.pacts, (k, v) => ids([k], "pacto").length > 0 && num(v) > 0, (v) => int(v, 1, 3)), ...(r.pact === true ? { pact: true } : {}), vet: num(r.vet),
      offer: offer.length ? offer : null, shop: !offer.length && r.shop ? { list: once(ids(obj(r.shop).list)).slice(0, 3), rolls: int(obj(r.shop).rolls, 0, 99) } : null };
  }
  function cleanTower(v, t) {
    const o = obj(v), T = MC.tower, tops = num(o.tops), grade = Math.min(T.GRADES.length, Math.max(1, Math.round(num(o.grade, tops ? 2 : 1)))), last = obj(o.last), c = obj(o.climb), high = t === "caderno" ? T.FLOORS + Object.keys(MC.notes.KIND).length : T.FLOORS, day = (d) => /^\d{4}-\d\d-\d\d$/.test(d);
    return { run: cleanRun(o.run, t), best: Math.min(tops ? high : high - 1, Math.round(num(o.best))), score: num(o.score), tops, grade, medals: mapObj(o.medals, (k, m) => /^[1-5]$/.test(k) && T.MEDALS.some((x) => x[0] === m), (m) => m),
      ...(num(c.end) ? { climb: { began: num(c.began), end: num(c.end), n: Math.round(num(c.n)), size: Math.min(high, Math.max(T.FLOORS, Math.round(num(c.size)))), top: c.top === true, floor: Math.min(high, Math.round(num(c.floor))), score: num(c.score) } } : {}),
      ...(t === "semana" && day(o.week) ? { week: o.week } : {}), ...(t === "semana" && day(last.week) && T.LIST.includes(last.at) ? { last: { week: last.week, at: last.at, score: num(last.score), floor: Math.min(T.FLOORS, num(last.floor)), top: last.top === true, level: num(last.level) } } : {}) };
  }

  function cleanCup(c) {
    const C = MC.cup, mode = c && Object.hasOwn(C.MODES, c.mode) && C.MODES[c.mode], ids = arr(obj(c).players).map((x) => obj(x).id);
    if (!mode || !mode.mins.includes(c.mins) || !Number.isInteger(c.round) || c.round < 0 || c.round > C.ROUNDS || ids.length !== 8 || new Set(ids).size !== 8 || !ids.includes(C.YOU) || !ids.every((id) => id === C.YOU || /^m[1-7]$/.test(id))) return null;
    return { mode: c.mode, mins: c.mins, round: c.round, live: c.live === true, first: c.first === "b" ? "b" : "w", met: arr(c.met).filter((m) => typeof m === "string" && m.split("-").length === 2 && m.split("-").every((id) => ids.includes(id))).slice(0, 40),
      players: c.players.map((x) => ({ id: x.id, r: num(x.r), pts: Math.min(C.ROUNDS, num(x.pts)) })) };
  }

  function cleanProfile(p) {
    const stats = obj(p.stats), elo = obj(p.elo), themes = new Set(Object.keys(MC.THEMES));
    return {
      name: typeof p.name === "string" ? p.name : "",
      settings: { theme: obj(p.settings).theme === "light" ? "light" : "dark", motion: typeof obj(p.settings).motion === "boolean" ? p.settings.motion : null,
        ...Object.fromEntries(["voice", "speech", "music"].map((k) => [k, obj(p.settings)[k] === true])), volume: Math.min(100, num(obj(p.settings).volume, 60)), mentor: obj(p.settings).mentor !== false, letter: obj(p.settings).letter === "leitura" ? "leitura" : "pixel", tv: obj(p.settings).tv === true, threats: typeof obj(p.settings).threats === "boolean" ? p.settings.threats : null,
        ...Object.fromEntries(Object.entries(MC.LOOKS).map(([k, list]) => [k, (list.find((x) => x.id === obj(p.settings)[k]) || list[0]).id])) },
      intro: p.intro && Number.isFinite(p.intro.at) ? { at: p.intro.at, exp: Object.keys(MC.coach.START).includes(p.intro.exp) ? p.intro.exp : "basico" } : null,
      items: MC.events.GOALS.includes(p.items) ? p.items : { 20: 5, 60: 30 }[p.goal] || 15, // backups from before counted XP
      day: p.day && /^\d{4}-\d\d-\d\d$/.test(p.day.d) ? { d: p.day.d, ...Object.fromEntries(["xp", "puzzles", "study", "games", "drills", "missions"].map((k) => [k, num(p.day[k])])) } : null,
      hits: mapObj(p.hits, (k, v) => v === true && /^\d{4}-\d\d-\d\d$/.test(k), () => true),
      test: p.test && Number.isFinite(p.test.r) ? { r: Math.min(1700, Math.max(50, p.test.r)), end: num(p.test.end),
        games: arr(p.test.games).filter((g) => g && (g.b === "maquina" || MC.coach.bot(g.b)) && [0, .5, 1].includes(g.s)).slice(0, MC.coach.GAMES).map((g) => ({ b: g.b, s: g.s })) } : null,
      tower: cleanTower(p.tower, "classica"),
      towers: { tatica: cleanTower(obj(p.towers).tatica, "tatica"), ...Object.fromEntries([...MC.tower.LIST.slice(2), "caderno", "semana"].filter((t) => obj(p.towers)[t]).map((t) => [t, cleanTower(p.towers[t], t)])) },
      freed: Array.isArray(p.freed) ? p.freed.filter((x) => typeof x === "string" && /^[a-z]+:[a-z]+$/.test(x)).slice(0, 50) : null,
      cup: cleanCup(p.cup),
      pace: Object.fromEntries(["normal", "blitz", "bullet"].map((m) => [m, Object.fromEntries(["n", "w", "d", "l", "flag", "cups", "best"].map((k) => [k, Math.round(num(obj(obj(p.pace)[m])[k]))]))])),
      towerAt: [...MC.tower.LIST, "caderno", "semana"].includes(p.towerAt) ? p.towerAt : "classica",
      puz: /^\d{4}-\d\d-\d\d$/.test(obj(p.puz).d) && Number.isInteger(p.puz.n) && p.puz.n > 0 ? { d: p.puz.d, n: p.puz.n } : { d: "", n: 0 },
      best: mapObj(p.best, (k, v) => /^[a-z]+$/.test(k) && num(v) > 0, (v) => num(v)),
      stats: Object.fromEntries(["puzzlesSolved", "puzzlesTried", "gamesReviewed", "gamesPlayed", "visSolved", "calcSolved", "drills", "think", "goals", "missions", "stars", "arena"].map((k) => [k, num(stats[k])])),
      lessons: mapObj(p.lessons, (k, v) => v === true && MC.LESSONS.some((l) => l.id === k), () => true),
      library: mapObj(p.library, (k, v) => /^[a-z0-9-]+$/.test(k) && num(obj(v).n) > 0, (v) => ({ ...score(v), ms: num(v.ms), last: num(v.last) })),
      libLog: arr(p.libLog).filter((e) => e && typeof e.ex === "string" && Number.isFinite(e.at)).slice(0, 200).map((e) => ({ at: e.at, ex: e.ex, ok: e.ok === true })),
      // absent in backups older than the competencies: then the profile rebuilds it from libLog
      ...(Array.isArray(p.evid) ? { evid: cleanAnswers(p.evid).slice(-2000) } : {}),
      cards: mapObj(p.cards, (k) => [...MC.tower.CARDS, ...MC.tower.SAINTS].some((c) => c.id === k), (v) => [...new Set(arr(v))].filter((f) => Object.hasOwn(MC.tower.FOILS, f))),
      moves: mapObj(p.moves, (k, v) => MC.golpes.LIST.some((g) => g.id === k) && num(obj(v).n) > 0 && isFen(obj(v).fen), (v) => ({ n: Math.round(num(v.n)), at: num(v.at), fen: v.fen, san: str(v.san, 10) })),
      fav: { type: /^[pnbrqk]$/.test(obj(p.fav).type) ? p.fav.type : "", xp: mapObj(obj(p.fav).xp, (k, v) => /^[pnbrqk]$/.test(k) && num(v) > 0, (v) => Math.round(num(v))) },
      shows: mapObj(p.shows, (k, v) => /^[a-z]+$/.test(k) && /^\d{4}-\d\d-\d\d$/.test(v), (v) => v),
      seen: mapObj(p.seen, (k, v) => v === true && /^[a-z0-9-]+$/.test(k), () => true),
      games: arr(p.games).filter((g) => g && Number.isFinite(g.at) && num(g.n) > 0).slice(0, 200).map((g) => ({ ...cleanWhere(g), at: g.at, flag: g.flag === true, ...cleanGame(g), ...Object.fromEntries(["n", "ms", "bad", "fast", "again"].map((k) => [k, num(g[k])])),
        phases: mapObj(g.phases, (k) => ["abertura", "meio-jogo", "final"].includes(k), (v) => ({ n: num(obj(v).n), bad: num(obj(v).bad) })) })),
      wants: arr(p.wants).filter((w) => w && Number.isFinite(w.at) && MC.coach.REASONS.some((r) => r.id === w.r)).slice(0, 200).map((w) => ({ at: w.at, r: w.r, did: w.did === true })),
      retired: mapObj(p.retired, (k, v) => Object.hasOwn(MC.notes.KIND, k) && num(v) > 0, (v) => v),
      week: p.week && /^\d{4}-\d\d-\d\d$/.test(p.week.d) ? { d: p.week.d, tags: arr(p.week.tags).filter((t) => Object.hasOwn(MC.notes.KIND, t)).slice(0, 3) } : null,
      task: p.task && Object.hasOwn(MC.notes.KIND, p.task.tag) && Number.isFinite(p.task.at) ? { tag: p.task.tag, at: p.task.at } : null,
      machine: p.machine && Number.isFinite(p.machine.r) ? { r: Math.min(2000, Math.max(50, Math.round(p.machine.r))), n: Math.round(num(p.machine.n)) } : null,
      foes: mapObj(p.foes, (k) => /^[a-z]+$/.test(k), (v) => ({ w: num(obj(v).w), d: num(obj(v).d), l: num(obj(v).l), last: arr(obj(v).last).filter((r) => [0, .5, 1].includes(r)).slice(0, 5) })),
      album: arr(p.album).filter((a) => a && Number.isFinite(a.at) && isFen(a.fen) && isUci(a.uci) && Object.hasOwn(MC.coach.LABELS, a.label)).slice(0, 60).map((a) => ({ at: a.at, fen: a.fen, uci: a.uci, label: a.label, foe: str(a.foe) })),
      spots: arr(p.spots).filter((a) => a && Number.isFinite(a.at) && isFen(a.fen) && ["revanche", "ganha", "dificil"].includes(a.kind)).slice(0, 40).map((a) => ({ at: a.at, fen: a.fen, color: a.color === "b" ? "b" : "w", kind: a.kind, foe: str(a.foe) })),
      sure: mapObj(p.sure, (k, v) => ["certeza", "acho", "chute"].includes(k) && num(obj(v).n) > 0, score),
      rep: { w: lines(obj(p.rep).w), b: lines(obj(p.rep).b) },
      studies: arr(p.studies).filter((a) => a && Number.isFinite(a.at) && isFen(a.fen)).slice(0, 200).map((a) => ({ at: a.at, fen: a.fen, text: str(a.text, 2000) })),
      thesis: arr(p.thesis).filter((a) => a && Number.isFinite(a.at)).slice(0, 20).map((a) => ({ at: a.at, items: arr(a.items).filter((x) => x && isFen(x.fen)).slice(0, 3).map((x) => ({ fen: x.fen, text: str(x.text, 2000), best: isUci(x.best) ? x.best : "" })) })),
      texts: mapObj(p.texts, (k, v) => /^[a-z0-9-]+$/.test(k) && num(obj(v).at) > 0, (v) => ({ ...score(v), at: v.at })),
      exams: mapObj(p.exams, (k, v) => /^[a-z0-9-]+$/.test(k) && num(obj(v).n) > 0, (v) => ({ ...score(v), pass: v.pass === true, at: num(v.at) })),
      goals: arr(p.goals).filter((g) => g && typeof g.c === "string" && Number.isInteger(g.i) && Number.isFinite(g.at)).map((g) => ({ c: g.c, i: g.i, at: g.at, done: num(g.done) })),
      elo: { r: num(elo.r, 800), n: num(elo.n) },
      themes: mapObj(p.themes, (k, v) => themes.has(k) && num(obj(v).n) > 0, score),
      minis: mapObj(p.minis, (k, v) => v === true && MC.coach.MINIS.some((m) => m.id === k), () => true),
      mended: mapObj(p.mended, (k, v) => v === true && /^\d{4}-\d\d-\d\d$/.test(k), () => true),
      lessonDay: p.lessonDay && /^\d{4}-\d\d-\d\d$/.test(p.lessonDay.d) ? { d: p.lessonDay.d, n: Math.round(num(p.lessonDay.n)) } : null,
      days: mapObj(p.days, (k, v) => v === true && /^\d{4}-\d\d-\d\d$/.test(k), () => true),
      backup: p.backup && Number.isFinite(p.backup.at) ? { at: p.backup.at, xp: num(p.backup.xp) } : null,
      diary: arr(p.diary).filter((e) => e && typeof e.text === "string" && Number.isFinite(e.at)).map((e) => ({ at: e.at, text: e.text })),
      diag: !p.diag || !Number.isFinite(p.diag.at) ? null
        : Array.isArray(p.diag.answers) ? { at: p.diag.at, end: num(p.diag.end), answers: cleanAnswers(p.diag.answers).slice(0, 100) }
        : arr(p.diag.areas).length ? { at: p.diag.at, areas: p.diag.areas.map((a) => Object.assign({ title: String(obj(a).title) }, score(a))) } : null,
      marks: arr(p.marks).filter(okMark).slice(0, 30).map(cleanMark),
      seenReview: cleanLook(obj(p.seenReview).cur) ? { prev: cleanLook(p.seenReview.prev), cur: cleanLook(p.seenReview.cur) } : null,
      studied: mapObj(p.studied, (k, v) => Object.hasOwn(MC.notes.KIND, k) && num(v) > 0, (v) => v),
      meta: p.meta && Object.hasOwn(MC.notes.KIND, p.meta.tag) && Number.isFinite(p.meta.at) ? { tag: p.meta.tag, at: p.meta.at, done: num(p.meta.done) } : null,
      lines: arr(p.lines).filter(okLine).slice(0, 20).map((l) => ({ rival: str(l.rival), name: str(l.name, 120), color: l.color, moves: l.moves })),
      habits: mapObj(p.habits, (k, v) => /^[a-z-]+$/.test(k) && Array.isArray(v), (v) => v.slice(0, 10).map((x) => ([0, 1, 2].includes(x) ? x : null))),
    };
  }
  const cleanSrs = (s) => mapObj(s, (k, v) => v && Number.isFinite(v.due), (x) => cleanItem(MC.srs.upgrade({ ...x, ...(x.box === undefined ? {} : { box: Math.max(1, Math.round(num(x.box, 1))) }) })));
  const cleanItem = (v) => ({ h: Math.min(MC.srs.MAX, Math.max(MC.srs.MIN, num(v.h, 1))), at: num(v.at), due: v.due, seen: num(v.seen),
    ...(typeof v.first === "boolean" ? { first: v.first } : {}), ...(num(v.miss) > 0 ? { miss: v.miss } : {}), ...(v.won === true ? { won: true } : {}), ...(v.past === true ? { past: true } : {}) });
  const cleanEvents = (l) => arr(l).filter((e) => e && Number.isFinite(e.at) && MC.events.KINDS.includes(e.k)).slice(-3000)
    .map((e) => ({ at: e.at, k: e.k, ...(typeof e.id === "string" ? { id: str(e.id, 120) } : {}), ...(typeof e.ok === "boolean" ? { ok: e.ok } : {}), ...(e.r === true ? { r: true } : {}) }));
  const cleanMistakes = (list) => arr(list)
    .filter((m) => m && typeof m.id === "string" && typeof m.fen === "string" && new Chess().load(m.fen) &&
      arr(m.solution).length && m.solution.every((u) => /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(u)))
    .slice(0, 200)
    .map((m) => ({ id: m.id, fen: m.fen, solution: m.solution, themes: ["meusErros"], theme: "meusErros", rating: null,
      ...(Number.isFinite(m.at) && isUci(m.played) ? { at: m.at, tag: Object.hasOwn(MC.notes.KIND, m.tag) ? m.tag : "plano", played: m.played, reply: isUci(m.reply) ? m.reply : "", concept: str(m.concept) } : {}) }));

  const cleanMark = (g) => ({ label: str(g.label, 120), pgn: g.pgn, whiteName: str(g.whiteName), blackName: str(g.blackName), user: str(g.user), mode: str(g.mode, 20), src: g.src });
  const okMark = (g) => g && ["lichess", "chesscom"].includes(g.src) && typeof g.pgn === "string" && g.pgn.length <= 30000 && new Chess().load_pgn(g.pgn) && typeof g.whiteName === "string" && typeof g.blackName === "string";
  const cleanLook = (l) => (!l || !Number.isFinite(l.at) ? null : { at: l.at, ids: arr(l.ids).filter(Number.isFinite).slice(0, MC.reviewPlan.WINDOW), acc: Math.min(100, num(l.acc)), bad: num(l.bad), tags: mapObj(l.tags, (k, v) => Object.hasOwn(MC.notes.KIND, k) && num(v) > 0, (v) => v) });
  const okLine = (l) => l && typeof l.rival === "string" && typeof l.name === "string" && ["w", "b"].includes(l.color) && typeof l.moves === "string" && l.moves.length <= 300 && ((g) => l.moves.split(" ").every((m) => g.move(m)))(new Chess());

  // text -> {profile, srs, mistakes, events}; throws if it is not a MagnumChess backup
  MC.parseBackup = function (text) {
    const b = JSON.parse(text.replace(/^\uFEFF/, ""));
    if (!b || b.app !== "magnumchess" || !b.profile) throw new Error("not a backup");
    return { profile: cleanProfile(obj(b.profile)), srs: cleanSrs(b.srs), mistakes: cleanMistakes(b.mistakes), events: cleanEvents(b.events) };
  };

  MC.makeBackup = function () {
    const out = { app: "magnumchess", savedAt: new Date().toISOString() };
    for (const k in KEYS) out[k] = JSON.parse(localStorage.getItem(KEYS[k]));
    out.profile = MC.profile.get(); // exists even before the first save
    return JSON.stringify(out, null, 1);
  };

  // all or nothing: a full storage must not leave half a backup behind
  MC.restoreBackup = function (data) {
    const before = Object.values(KEYS).map((k) => [k, localStorage.getItem(k)]);
    try {
      for (const k in KEYS) localStorage.setItem(KEYS[k], JSON.stringify(data[k]));
      return true;
    } catch (e) {
      before.forEach(([k, v]) => (v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v)));
      return false;
    }
  };

  // Kept only to go back: the unfinished game (play), the unfinished exam (exam), the session of the day (session), the lesson left halfway (unit), the openings of the own public games (games) and the copy made before replacing the progress (undo)
  const LATER = { play: "mc_play_v1", exam: "mc_exam_v1", session: "mc_session_v1", unit: "mc_unit_v1", games: "mc_games_v1", undo: "mc_undo_v1" }, UNDO_DAYS = 7;
  MC.keep = {
    get(k) {
      try {
        const v = JSON.parse(localStorage.getItem(LATER[k]));
        if (k !== "undo" || !v || Date.now() - v.at < UNDO_DAYS * 86400000) return v;
      } catch (e) {} // damaged: the same as nothing kept
      MC.keep.drop(k);
      return null;
    },
    set(k, v) { if (MC.profile.wiped()) return false; try { localStorage.setItem(LATER[k], JSON.stringify(v)); return true; } catch (e) { return false; } },
    drop(k) { try { localStorage.removeItem(LATER[k]); } catch (e) {} },
  };
  MC.keepCopy = () => MC.keep.set("undo", { at: Date.now(), data: JSON.parse(MC.makeBackup()) });
  MC.undoCopy = function () {
    const copy = MC.keep.get("undo");
    if (!copy || !MC.restoreBackup(copy.data)) return false;
    MC.profile.wipe(); // the copy in memory is the old one: it must not be written back
    MC.keep.drop("undo");
    return true;
  };

  // every key of the site, and only them: other projects may live at the same address
  MC.wipe = function () {
    try { [...Object.values(KEYS), ...Object.values(LATER)].forEach((k) => localStorage.removeItem(k)); } catch (e) { return false; }
    MC.profile.wipe();
    return true;
  };
  // deleted, restored or changed in another tab: this one must not write its old copy back
  if (window.addEventListener) {
    addEventListener("storage", (e) => {
      if (e.key === null || (e.key === KEYS.profile && e.newValue === null)) { MC.profile.wipe(); location.reload(); }
      else if (e.key === KEYS.profile) MC.profile.reload();
    });
    addEventListener("pageshow", (e) => { if (e.persisted) MC.profile.reload(); }); // back button: the page slept and heard nothing
  }

  MC.saveBackup = async function () {
    const old = MC.profile.get().backup;
    MC.profile.set("backup", { at: Date.now(), xp: MC.profile.xp() });
    const ok = await MC.saveFile(new Blob([MC.makeBackup()], { type: "application/json" }), `magnumchess-${new Date().toLocaleDateString("en-CA")}.json`);
    if (!ok) MC.profile.set("backup", old); // given up in the app: the reminder must come back
    return ok;
  };

  let pending = null;
  const say = (t) => { $("bk-status").textContent = t; };

  MC.initBackup = function () {
    pending = null;
    $("bk-apply").hidden = true;
    $("bk-export").onclick = async () => {
      say(await MC.saveBackup() ? "Backup baixado. Guarde o arquivo: ele contém o seu diário." : "O backup não foi salvo.");
    };
    $("bk-import").onclick = () => $("bk-file").click();
    $("bk-file").onchange = async () => {
      const file = $("bk-file").files[0];
      $("bk-file").value = ""; // choosing the same file again must fire
      if (!file) return;
      try {
        pending = MC.parseBackup(await file.text());
      } catch (e) {
        pending = null;
        $("bk-apply").hidden = true;
        say("Este arquivo não é um backup do MagnumChess. Escolha um .json baixado por esta tela.");
        return;
      }
      const p = pending.profile;
      say(`No backup há aulas: ${Object.keys(p.lessons).length}, puzzles resolvidos: ${p.stats.puzzlesSolved}, anotações: ${p.diary.length}. ` +
        "Restaurar substitui todo o progresso e o diário atuais. Dá para desfazer por 7 dias.");
      $("bk-apply").hidden = false;
    };
    MC.motion.hold($("bk-apply"), "Substituir meu progresso", () => {
      if (!pending) return;
      if (MC.keepCopy() && MC.restoreBackup(pending)) location.reload();
      else say("Não foi possível restaurar: o navegador recusou o armazenamento. Nada mudou.");
    });
  };
})(window.MC);

"use strict";
// What a move does, in plain Portuguese: used in every example, so that no move goes by without a reason. No screen code here.
(function (MC) {
  const NAME = { p: "o peão", n: "o cavalo", b: "o bispo", r: "a torre", q: "a dama", k: "o rei" }, WORTH = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 99 };
  const HOME = { n: ["b", "g"], b: ["c", "f"] }, CENTER = ["d4", "e4", "d5", "e5"];
  const cap = (t) => t[0].toUpperCase() + t.slice(1);
  const list = (a) => new Intl.ListFormat("pt-BR").format(a);
  // captures the piece on a square could make if it moved again
  function targets(after, sq) {
    const f = after.fen().split(" "), g = new Chess();
    f[1] = f[1] === "w" ? "b" : "w";
    f[3] = "-";
    if (!g.load(f.join(" "))) return [];
    return g.moves({ square: sq, verbose: true }).filter((m) => m.captured && m.captured !== "k");
  }
  // can the side to move take back on a square?
  const defended = (after, m) => { const g = new Chess(after.fen().replace(/ [wb] (\S+) \S+/, (_, c) => ` ${m.color} ${c} -`)); const x = g.move({ from: m.from, to: m.to, promotion: "q" }); return !!x && g.moves({ verbose: true }).some((y) => y.to === m.to); };

  // g = position before the move
  MC.tellMove = function (g, san) {
    const after = new Chess(g.fen()), m = after.move(san);
    if (!m) return "";
    const out = [], end = after.in_checkmate() ? "É xeque-mate." : after.in_check() ? "Dá xeque." : "";
    if (m.flags.includes("k") || m.flags.includes("q")) out.push(`Roque ${m.flags.includes("k") ? "curto" : "longo"}: o rei sai do centro e a torre entra no jogo.`);
    else {
      const who = cap(NAME[m.piece]);
      let t = m.captured ? `${who} captura ${NAME[m.captured]} ${m.flags.includes("e") ? "ao passar por" : "em"} ${m.to}` : `${who} vai para ${m.to}`;
      if (m.promotion) t += ` e vira ${{ q: "dama", r: "torre", b: "bispo", n: "cavalo" }[m.promotion]}`;
      out.push(t + ".");
      const first = m.color === "w" ? "1" : "8";
      if (!m.captured && !end) {
        if (m.piece === "p" && CENTER.includes(m.to)) out.push("Ocupa o centro.");
        else if (HOME[m.piece] && m.from[1] === first && HOME[m.piece].includes(m.from[0]) && m.to[1] !== first) out.push("Mais uma peça em jogo.");
      }
    }
    if (end) out.push(end);
    if (!after.in_checkmate()) {
      const hit = targets(after, m.to).filter((x) => WORTH[x.captured] > WORTH[m.piece] || !defended(after, x));
      const seen = [...new Map(hit.map((x) => [x.to, `${NAME[x.captured]} em ${x.to}`])).values()];
      if (seen.length) out.push(`${end ? "Também ataca" : "Ataca"} ${list(seen)}.`);
    }
    return out.join(" ");
  };
})(window.MC);

"use strict";
// Biblioteca: loads data/library/*.json and keeps the study rules (progress, review, search). No screen code here.
(function (MC) {
  const DAY = 86400000;
  // challenge number -> offline puzzle themes that train the same thing
  const PUZZLES = { 1: ["mateIn1"], 3: ["hangingPiece"], 4: ["fork"], 5: ["pin"], 8: ["skewer", "discoveredAttack", "trappedPiece"], 10: ["promotion"], 11: ["mateIn2"], 20: ["mateIn3"] };
  const PIECES = { P: "peão", N: "cavalo", B: "bispo", R: "torre", Q: "dama", K: "rei" };
  const HANDS = ["move", "square", "line", "stars"], hands = (x) => HANDS.includes(x.kind); // answered on the board, and not by marking an option
  const LEAST = 4; // board exercises a topic should have; those with fewer practise their own example too
  const sid = (x) => "lib:" + x.id; // key in the spaced-repetition store
  let loading = null;

  // Each example again, without arrow or text: first the shuffled moves are put in order, then the whole line is played from memory
  function replays(c) {
    return c.examples.flatMap((e, i) => {
      const moves = e.game ? L.index.games[e.game].moves.split(" ") : e.line, line = e.game ? moves.slice(e.ply, e.ply + 8) : moves.slice(0, 10), n = i ? i + 1 : "";
      if (line.length < 2) return [];
      const base = { concept: c, level: c.level, extra: true, drill: true, task: 0, start: e.game ? moves.slice(0, e.ply).join(" ") : e.start, line, why: `Sequência: ${line.join(" ")}. ${c.summary[i % c.summary.length]}.` };
      const from = c.examples.length > 1 ? `o exemplo ${i + 1}` : "o exemplo";
      return [...(line.length > 3 ? [{ ...base, id: c.id + "-ordem" + n, kind: "order", ask: `Ponha em ordem os lances d${from}. Clique no primeiro, depois no segundo, até o fim.` }] : []),
        { ...base, id: c.id + "-memoria" + n, kind: "line", ask: `De memória: repita ${from} no tabuleiro, com os lances dos dois lados.` }];
    });
  }
  // "1. e4 e5 2. Nf3", from the move number `from` of the game
  const numbered = (moves, from) => moves.slice(from).map((m, i) => ((from + i) % 2 ? (i ? "" : `${(from + i + 1) / 2}… `) : `${(from + i) / 2 + 1}. `) + m).join(" ");
  // For a topic with few board exercises, taken from its examples: each move (but not the mistake it shows, `slip`), the way to the position, and the squares that matter
  function fromExamples(c) {
    const out = [];
    c.examples.forEach((e, i) => {
      const moves = e.game ? L.index.games[e.game].moves.split(" ") : [], start = e.game ? moves.slice(0, e.ply).join(" ") : e.start, line = (e.game ? moves.slice(e.ply) : e.line).slice(0, LEAST), n = i ? i + 1 : "";
      const base = { concept: c, level: c.level, extra: true, drill: true, task: 0, rule: true, why: e.text }, g = L.game(start), side = () => (g.turn() === "w" ? "as brancas" : "as pretas");
      line.forEach((san, k) => { if (k !== e.slip) out.push({ ...base, id: `${c.id}-lance${n}-${k + 1}`, kind: "move", start: g.fen(), accept: [san], then: [], ask: `No exemplo, o que ${side()} jogaram aqui? Faça o lance.` }); g.move(san); });
      const way = start.includes("/") ? [] : start.split(" ").filter(Boolean), skip = Math.max(0, way.length - 8);
      if (way.length > 1) out.push({ ...base, id: `${c.id}-caminho${n}`, kind: "line", start: way.slice(0, skip).join(" "), line: way.slice(skip), ask: `Leia e jogue: ${numbered(way, skip)}.` });
      if ((e.marks || []).length) out.push({ ...base, id: `${c.id}-casas${n}`, kind: "square", start, squares: e.marks, ask: "O exemplo destacou algumas casas. Clique em uma delas." });
    });
    return out;
  }
  // idea, board, board, idea, board...: never two talks in a row while there is something to play
  function arrange(c, asks, again) {
    const e = c.examples[0], g = e.game && L.index.games[e.game], start = g ? g.moves.split(" ").slice(0, e.ply).join(" ") : e.start;
    const talk = asks.map((x) => ({ ...x, concept: c, level: c.level, extra: true, drill: true, idea: true, task: 0, kind: "choice", start })), play = [...c.extra, ...again], out = [];
    const each = Math.max(1, Math.round(play.length / (talk.length + 1)));
    while (talk.length || play.length) out.push(...play.splice(0, talk.length ? each : play.length), ...talk.splice(0, 1));
    return out;
  }

  // what a lesson shows before it asks: each example, one move at a time, with the scale where a trade is weighed;
  // a sum of pieces to build; and the way to think, in short steps
  function looks(c, toys) {
    const shows = c.examples.map((e, i) => {
      const g = e.game && L.index.games[e.game], moves = g ? g.moves.split(" ") : e.line, trade = !i && toys.trade[c.id];
      return { id: `${c.id}:ver${i || ""}`, kind: "show", concept: c, start: g ? moves.slice(0, e.ply).join(" ") : e.start, line: g ? moves.slice(e.ply, e.ply + 6) : e.line, marks: e.marks || [], first: i ? "Mais um exemplo da mesma ideia." : c.def, last: (g ? `${g.title}: ${g.players}. ` : "") + e.text, ...(trade && { trade }) };
    });
    return [...shows, ...(toys.build[c.id] ? [{ ...toys.build[c.id], id: c.id + ":montar", kind: "build", concept: c }] : []), ...(c.steps.length ? [{ id: c.id + ":pensar", kind: "think", concept: c, list: c.steps }] : [])];
  }
  const LESSON = 8; // exercises in one lesson: first the new ones and those due for review
  function lesson(c) {
    const srs = MC.srs.all(), due = (x) => { const s = srs[sid(x)]; return !s || s.miss || s.due <= Date.now(); };
    const now = new Set([...c.path.filter(due), ...c.path.filter((x) => !due(x))].slice(0, LESSON)), ask = c.path.filter((x) => now.has(x)), [first, ...rest] = c.looks, again = rest.filter((x) => x.kind === "show"), half = Math.ceil(ask.length / 2);
    return [first, ...rest.filter((x) => x.kind !== "show"), ...ask.slice(0, half), ...again, ...ask.slice(half)];
  }

  const L = {
    hands,
    index: null, all: [], byId: {}, exercises: [], exById: {}, integrated: [], PIECES,

    // practice = extra exercises of a concept, each with its own level: they train, but the concept page and its mastery do not ask for them
    // integrated = one position asked in steps, each step measuring one competency
    // units = topics whose lesson (screen #licao) was made by hand: its exercises in order, some of them with stars, which live only there. The others are put together by lesson()
    // toys = where the scale helps (js/screens/learn/scale.js): trade, build and side
    // training = board exercises made by tools/treino.js; fixing = steps and quick questions of tools/fixacao
    fill(index, lists, practice, integrated, training = [], fixing = {}, units = {}, toys = { trade: {}, build: {}, side: {} }) {
      L.index = index;
      L.all = index.modules.flatMap((m, i) => lists[i].map((c) => Object.assign(c, { module: m })));
      L.byId = Object.fromEntries(L.all.map((c) => [c.id, c]));
      L.all.forEach((c) => c.exercises.forEach((x) => Object.assign(x, { concept: c, level: c.level })));
      practice.forEach((x) => (x.concept = L.byId[x.concept]));
      L.all.forEach((c) => { c.steps = (fixing[c.id] || {}).steps || []; c.extra = []; });
      training.forEach((x) => { const c = L.byId[x.concept]; c.extra.push(Object.assign(x, { concept: c, level: c.level, extra: true, drill: x.kind === "line", task: x.task ?? (x.kind !== "move" ? 0 : x.accept[0].endsWith("#") && !x.then.length ? 1 : 2) })); });
      L.all.forEach((c) => {
        c.extra = arrange(c, ((fixing[c.id] || {}).ask || []), replays(c)); const more = practice.filter((x) => x.concept === c && hands(x)).slice(0, 4), n = [...c.exercises, ...c.extra, ...more].filter(hands).length;
        if (n < LEAST) c.extra.push(...fromExamples(c).slice(0, LEAST - n));
        c.path = [...c.exercises, ...c.extra, ...more].filter(hands); // what the lesson and the page of the topic ask: only the board
      });
      L.exercises = [...L.all.flatMap((c) => [...c.exercises, ...c.extra]), ...practice];
      L.integrated = integrated.map((g) => ({ ...g, steps: g.steps.map((s) => ({ ...s, id: `${g.id}-${s.comp}`, start: g.start, level: g.level, comps: [s.comp], step: true })) }));
      L.exById = Object.fromEntries([...L.exercises, ...L.integrated.flatMap((g) => g.steps)].map((x) => [x.id, x]));
      Object.entries(units).forEach(([id, u]) => {
        const c = L.byId[id];
        u.stars.forEach((x) => (L.exById[x.id] = Object.assign(x, { concept: c, level: c.level, kind: "stars", extra: true, drill: true, task: 0 })));
        c.unit = { name: u.name, own: true, steps: [...new Set([...u.steps.map((k) => L.exById[k]).filter(hands), ...c.path])].slice(0, Math.max(6, u.steps.filter((k) => hands(L.exById[k])).length)) };
      });
      Object.entries(toys.side).forEach(([id, x]) => (L.exById[id].side = x));
      L.all.forEach((c) => { c.looks = looks(c, toys); if (!c.unit) c.unit = { name: c.name, get steps() { return lesson(c); } }; });
    },
    load() {
      const json = async (f) => { const r = await fetch(f); if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); };
      return (loading = loading || json("data/library/index.json")
        .then(async (index) => {
          const [toys, units, skills, training, fixing, practice, integrated, course, ...lists] = await Promise.all([json("data/library/balanca.json"), json("data/library/licoes.json"), json("data/library/competencies.json"), json("data/library/treino.json"), json("data/library/fixacao.json"), json("data/library/pratica.json"), json("data/library/integrados.json"), json("data/library/curso.json"), ...index.modules.map((m) => json("data/library/" + m.file))]);
          L.fill(index, lists, practice, integrated, training, fixing, units, toys);
          MC.skills.fill(skills);
          MC.course.fill(course);
        })
        .catch((e) => { loading = null; throw e; })); // the next visit retries
    },

    // start = FEN, or SAN moves from the initial position
    game(start) {
      const g = new Chess();
      if (start.includes("/")) g.load(start);
      else start.split(" ").filter(Boolean).forEach((s) => g.move(s));
      return g;
    },

    // exercises from the easiest to the hardest, or the other way: a square to click, then a move, then a whole line
    sorted(list, down) {
      const hard = (x) => x.level * 10 + { square: 0, stars: 1, move: 3, line: 6 }[x.kind] + (x.then || []).length;
      return list.map((x, i) => [hard(x) * (down ? -1 : 1), i, x]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
    },

    // what is left of a lesson in the new order; an explanation keeps its place, and what comes after it stays after
    reorder(list, down) {
      const stop = list.findIndex((x) => !x.level), n = stop < 0 ? list.length : stop;
      return [...L.sorted(list.slice(0, n), down), ...list.slice(n)];
    },

    // Stars: one piece alone, no opponent. The game in which only that piece moves, and always it
    solo(fen) {
      const g = L.game(fen), all = g.moves, piece = (fen.match(/[RBNQK]/) || [])[0].toLowerCase();
      g.moves = (o = {}) => { const list = all({ ...o, verbose: true }).filter((m) => m.piece === piece); return o.verbose ? list : list.map((m) => m.san); };
      return g;
    },
    // the shortest way to every star, as moves
    route(fen, stars) {
      const still = (f) => { const p = f.split(" "); p[1] = "w"; p[3] = "-"; p[4] = 0; p[5] = 1; return p.join(" "); }, seen = new Set();
      let front = [{ fen: still(fen), left: stars, way: [] }];
      while (front.length) {
        const next = [];
        for (const s of front) for (const m of L.solo(s.fen).moves({ verbose: true })) {
          const g = L.game(s.fen); g.move(m);
          const n = { fen: still(g.fen()), left: s.left.filter((x) => x !== m.to), way: [...s.way, m] }, key = n.fen + n.left;
          if (!n.left.length) return n.way;
          if (!seen.has(key)) { seen.add(key); next.push(n); }
        }
        front = next;
      }
      return [];
    },

    // An answer counts only the first time and when its review is due: repeating at once proves nothing.
    counts(x) { const st = MC.srs.state(sid(x)); return !st || st.due <= Date.now(); },
    // ok = right at the first try, without help. Returns {counted, days until it comes back}
    record(x, ok, ms) {
      if (x.puzzle) {
        if (!MC.srs.state(x.id)) MC.profile.rate(x.puzzle.themes, x.puzzle.rating, ok);
        MC.profile.bump("puzzlesTried");
        MC.profile.bump("puzzlesSolved");
        MC.srs.record(x.id, ok);
        MC.profile.evidence({ id: x.id, ok, by: "puz", d: MC.ratingLevel(x.puzzle.rating), t: x.puzzle.themes });
        return { counted: true };
      }
      if (x.step) { MC.events.add("lib", { id: x.id, ok }); MC.profile.evidence({ id: x.id, ok, by: "lib" }); return { counted: true }; } // not in the spaced review: a step alone makes no sense
      const counted = L.counts(x);
      if (counted) { MC.srs.record(sid(x), ok, x.extra ? MC.srs.EXTRA : undefined); MC.profile.study(x.concept.id, x.id, ok, ms); }
      MC.profile.evidence({ id: x.id, ok, by: "lib" });
      return { counted, days: Math.max(0, Math.ceil((MC.srs.state(sid(x)).due - Date.now()) / DAY)) };
    },

    // "novo", "estudando", "rever" (something is due) or "dominado" (every exercise right twice, on different days)
    state(c, srs = MC.srs.all()) {
      const own = c.exercises.filter(hands), all = [...c.exercises, ...c.extra], got = (list) => list.every((x) => MC.srs.firm(srs[sid(x)]));
      if (!all.some((x) => srs[sid(x)])) return "novo";
      if (all.some((x) => hands(x) && srs[sid(x)] && srs[sid(x)].due <= Date.now())) return "rever";
      // a topic mastered when it still asked questions with options stays mastered
      return got(own.length ? own : c.path.slice(0, LEAST)) || got(c.exercises) ? "dominado" : "estudando";
    },
    // how many exercises of the topic were done, and whether a missed one still waits
    done(c, srs = MC.srs.all()) { const st = c.path.map((x) => srs[sid(x)]).filter(Boolean); return { n: st.length, of: c.path.length, open: st.some((s) => s.miss) }; },
    // the right answer, in words
    answer: (x) => (x.kind === "move" ? x.accept.join(" ou ") : x.kind === "square" ? x.squares.join(", ") : x.kind === "choice" ? x.options[x.right] : x.line.join(" ")),
    // missed and not recovered yet, ready to be tried again
    errors: () => MC.srs.errors(L.exercises, sid),
    // of those, what belongs to the review of the day
    review() { const srs = MC.srs.all(); return L.due().filter((x) => hands(x) && MC.srs.ready(srs[sid(x)])); },
    due() { const srs = MC.srs.all(); return L.exercises.filter((x) => srs[sid(x)] && srs[sid(x)].due <= Date.now()); },

    // what to study now: reviews first, then the easiest new concept whose prerequisites were started
    suggest() {
      const srs = MC.srs.all(), is = (c, s) => L.state(c, srs) === s;
      const review = L.all.find((c) => is(c, "rever"));
      if (review) return { c: review, why: "Está na hora de rever" };
      const next = L.all.filter((c) => is(c, "novo") && c.requires.every((id) => !is(L.byId[id], "novo"))).sort((a, b) => a.level - b.level)[0];
      return next ? { c: next, why: "Próximo conceito novo" } : null;
    },

    // f = {q, module, level, piece, type, state}; empty = any. Name matches come first.
    search(f) {
      const q = MC.plain((f.q || "").trim()), srs = MC.srs.all();
      const names = (c) => MC.plain([c.name, c.intl, ...c.aka].join(" "));
      const rest = (c) => MC.plain([c.module.title, c.module.subs[c.sub], c.type, ...c.pieces.map((p) => PIECES[p]), L.index.levels[c.level - 1], c.def].join(" "));
      const hits = L.all.filter((c) => (!f.module || c.module.id === f.module) && (!f.level || c.level === +f.level) && (!f.piece || c.pieces.includes(f.piece)) &&
        (!f.type || c.type === f.type) && (!f.state || L.state(c, srs) === f.state));
      return q ? [...hits.filter((c) => names(c).includes(q)), ...hits.filter((c) => !names(c).includes(q) && rest(c).includes(q))] : hits;
    },

    // exercises of one challenge (null = every one), up to a level, with the offline puzzles of the same theme
    pool(task, level, puzzles) { // puzzles come unconverted: fromPuzzle only for the one shown
      const own = L.exercises.filter((x) => !x.drill && (!level || x.level <= level) && (task === null || x.task === task));
      const themes = PUZZLES[task] || [];
      return own.concat(puzzles.filter((p) => (!level || MC.ratingLevel(p.rating) <= level) && p.themes.some((t) => themes.includes(t))).map((p) => ({ id: p.id, puzzle: p, level: MC.ratingLevel(p.rating), task })));
    },
    // the challenge a puzzle belongs to, from its theme
    taskOf: (p) => +Object.keys(PUZZLES).find((t) => PUZZLES[t].some((h) => p.themes.includes(h))),
    fromPuzzle(p, task) {
      const g = new Chess(p.fen);
      const sans = p.solution.map((u) => g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || "q" }).san);
      return { id: p.id, puzzle: p, level: MC.ratingLevel(p.rating), task, kind: "move", start: p.fen, accept: [sans[0]], then: sans.slice(1), ask: `${L.index.challenges[task]}. ${p.fen.split(" ")[1] === "w" ? "Brancas" : "Pretas"} jogam.`, why: "Solução: " + sans.join(" ") + "." };
    },
  };
  MC.library = L;
})(window.MC);

"use strict";
// Magno explains: what was going on, why each move works, why the player's move did not, and what to take to the next game.
// Everything about the board is computed from the position, so the text always matches it. No screen code here.
// A block is {h: title, p: [paragraphs]} or {h: title, ol: [one line for each move]}.
(function (MC) {
  const T = MC.coach, D = MC.drills, V = { ...MC.VALUE, k: 0 }, NAME = T.NAME;
  const list = (a) => new Intl.ListFormat("pt-BR").format(a);
  const cap = (t) => (/^[a-h][1-8x]/.test(t) ? t : t[0].toUpperCase() + t.slice(1)); // a move or a square stays as it is written
  const low = (t) => (/^[KQRBN][a-h1-8x]|^O-O|^[A-Z]{2}/.test(t) ? t : t[0].toLowerCase() + t.slice(1));
  const dot = (t) => (/[.!?]$/.test(t) ? t : t + ".");
  const at = (s) => [MC.FILES.indexOf(s[0]), +s[1] - 1];
  const foe = (c) => (c === "w" ? "b" : "w");
  const side = (c) => (c === "w" ? "as brancas" : "as pretas");
  const of = (c) => (c === "w" ? "das brancas" : "das pretas");
  const points = (n) => `${n} ${n === 1 ? "ponto" : "pontos"}`;
  const piece = (map, s) => `${NAME[map[s].type]} em ${s}`;
  const uci = (m) => m.from + m.to + (m.promotion || "");
  const isSan = (t) => /^([KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](=[QRBN])?|O-O(-O)?)[+#]?$/.test(t);
  const kingOf = (map, c) => Object.keys(map).find((s) => map[s].type === "k" && map[s].color === c);
  const hits = (map, s, c) => MC.attackers(map, ...at(s), c).map((a) => MC.FILES[a.f] + (a.r + 1));
  const material = (map, c) => Object.values(map).reduce((n, p) => n + (p.color === c ? V[p.type] : -V[p.type]), 0);

  // the squares around a king: taken by its own pieces, watched by the other side, or free
  function around(map, king) {
    const me = map[king].color, [f, r] = at(king), open = { ...map }, out = { own: [], hit: [], free: [] };
    delete open[king]; // a line goes on through the square the king leaves
    for (let df = -1; df < 2; df++) for (let dr = -1; dr < 2; dr++) {
      const x = f + df, y = r + dr, s = MC.FILES[x] + (y + 1);
      if ((!df && !dr) || x < 0 || x > 7 || y < 0 || y > 7) continue;
      if (map[s] && map[s].color === me) out.own.push(s);
      else if (hits(open, s, foe(me)).length) out.hit.push(s);
      else out.free.push(s);
    }
    return { ...out, open };
  }

  // why a mate is a mate: who gives it, what closes each way out, and why nobody helps
  function mate(g) {
    const map = MC.pieceMap(g.fen()), lost = g.turn(), king = kingOf(map, lost), by = hits(map, king, foe(lost)), a = around(map, king), out = [];
    out.push(by.length > 1 ? `Por que é mate: ${list(by.map((s) => piece(map, s)))} dão xeque ao mesmo tempo. Contra dois xeques, só o rei poderia sair.` : `Por que é mate: ${piece(map, by[0])} dá o xeque.`);
    const ways = [], left = new Set(a.hit);
    if (a.own.length) ways.push(a.own.length === 1 ? `${a.own[0]} está ocupada por uma peça dele mesmo` : `${list(a.own)} estão ocupadas por peças dele mesmo`);
    while (left.size) { // the piece that closes the most squares first
      const watch = {};
      left.forEach((s) => hits(a.open, s, foe(lost)).forEach((p) => (watch[p] = [...(watch[p] || []), s])));
      const [p, s] = Object.entries(watch).sort((x, y) => y[1].length - x[1].length)[0];
      ways.push(`${piece(map, p)} vigia ${list(s)}`);
      s.forEach((x) => left.delete(x));
    }
    out.push(`O rei em ${king} não tem casa: ${ways.join("; ")}.`);
    if (by.length === 1) {
      const [f, r] = at(king), [x, y] = at(by[0]), near = Math.max(Math.abs(f - x), Math.abs(r - y)) === 1, back = hits(a.open, by[0], foe(lost)), n = NAME[map[by[0]].type];
      out.push(near && back.length ? `Ele também não pode tomar ${n}, porque ${piece(map, back[0])} ${n[0] === "a" ? "a" : "o"} defende.` : `Nenhuma peça ${of(lost)} consegue capturar ${n}${near || map[by[0]].type === "n" ? "" : " nem entrar na frente"}.`);
    }
    return out;
  }

  // the best capture of the side to move, counting the whole exchange on that square
  function loot(g) {
    return g.moves({ verbose: true }).filter((m) => m.captured).map((m) => ({ m, n: V[m.captured] - (() => { g.move(m); const back = D.exchange(g, m.to); g.undo(); return back; })() })).sort((a, b) => b.n - a.n)[0];
  }
  const matesIn1 = (g) => g.moves().find((s) => s.endsWith("#"));
  // the same position with the other side to move, or null when that is not legal
  function pass(g) {
    if (g.in_check()) return null;
    const f = g.fen().split(" "), x = new Chess();
    f[1] = foe(f[1]); f[3] = "-";
    return x.load(f.join(" ")) ? x : null;
  }

  // what anyone can see before the first move. after = the answer is known, so the squares may be named
  function scene(fen, after) {
    const g = new Chess(fen), map = MC.pieceMap(fen), me = g.turn(), n = material(map, me), out = [], a = around(map, kingOf(map, foe(me)));
    const mine = MC.hangingSquares(fen).filter((h) => h.color === me && map[h.square].type !== "k").map((h) => h.square);
    out.push(`Você joga com ${side(me)}. ${n ? `Está com ${points(Math.abs(n))} a ${n > 0 ? "mais" : "menos"} no material.` : "O material está igual."}`);
    if (g.in_check()) out.push("O seu rei está em xeque. Só há três saídas: fugir, tapar o caminho ou capturar quem ataca.");
    else if (mine.length) out.push(after ? `Atenção ao que estava em perigo: ${list(mine.map((s) => piece(map, s)))}.` : `Cuidado: ${mine.length === 1 ? "há uma peça ou peão seu que pode ser capturado" : `há ${mine.length} peças ou peões seus que podem ser capturados`} com lucro. Ache antes de decidir.`);
    if (a.free.length < 2) out.push(`O rei ${of(foe(me))} ${a.free.length ? `só tem uma casa livre${after ? `, ${a.free[0]}` : ""}` : "não tem casa livre"}: um xeque ali pode ser forte.`);
    if (after) {
      const theirs = MC.hangingSquares(fen).filter((h) => h.color !== me && map[h.square].type !== "k").map((h) => h.square);
      if (theirs.length && theirs.length < 4) out.push(`Do outro lado, faltava defesa para ${list(theirs.map((s) => piece(map, s)))}.`);
      return out;
    }
    const all = g.moves({ verbose: true }), checks = all.filter((m) => /[+#]/.test(m.san)).length, takes = all.filter((m) => m.captured).length;
    if (!g.in_check()) out.push(checks || takes ? `Você tem ${[checks && `${checks} ${checks === 1 ? "xeque" : "xeques"}`, takes && `${takes} ${takes === 1 ? "captura" : "capturas"}`].filter(Boolean).join(" e ")} à disposição. Olhe cada um antes dos lances calmos, e imagine a resposta.` : "Não há xeque nem captura. O lance certo melhora uma peça, avança um peão ou impede um plano: compare onde cada peça ajuda mais.");
    else out.push(`Você tem ${all.length} ${all.length === 1 ? "lance legal" : "lances legais"}. Compare um por um.`);
    return out;
  }

  // reasons that MC.tellMove did not give; a king only "helps" when it goes forward
  const fresh = (t, m) => !/^(dá xeque|ataca (o|a) |promove|põe|disputa|abre um xeque)/.test(t) && !(m.piece === "k" && /ajudar$/.test(t) && (m.color === "w" ? m.to[1] <= m.from[1] : m.to[1] >= m.from[1]));
  // one move of the line, in words. who: "eu" (the player), "ele" (the reply) or "os dois" (a sequence by heart). more = the line goes on
  function step(g, san, who, more) {
    const before = new Chess(g.fen()), legal = before.moves(), m = g.move(san), out = [];
    if (!m) return "";
    if (who !== "eu") {
      if (legal.length === 1) out.push(`É o único lance d${side(m.color)}.`);
      else if (before.in_check()) out.push(`Havia ${legal.length} respostas ao xeque.`);
    }
    out.push(MC.tellMove(before, san));
    if (who !== "ele" && before.in_check() && !g.in_checkmate()) out.push(m.piece === "k" ? "O rei sai do xeque." : m.captured ? "Acaba com o xeque capturando quem atacava." : "Tapa o caminho do xeque.");
    if (m.captured && !g.in_checkmate()) {
      const back = g.moves({ verbose: true }).some((x) => x.to === m.to), gave = V[m.piece], got = V[m.captured];
      if (who !== "ele") out.push(!back ? "Ninguém consegue recapturar." : got > gave ? `Mesmo com a recaptura, vale: entram ${got}, saem ${gave}.` : got === gave ? "É uma troca de valores iguais." : more ? `Na conta fria sai caro, ${gave} por ${got}. O que paga vem nos próximos lances.` : "");
    } else if (who !== "ele" && !g.game_over()) {
      const again = pass(g), win = again && matesIn1(again), why = T.motives(before.fen(), uci(m)).filter((t) => fresh(t, m)).slice(0, 2).join(" e ");
      if (win) out.push(`Ameaça ${win}, mate.`);
      else if (why && !before.in_check()) out.push(who === "eu" ? `Com isso, você ${why}.` : `É um lance que ${why}.`);
    }
    return `${m.san}: ${out.filter(Boolean).join(" ")}`;
  }
  // every move of a line; the player has the first, the third...
  function moves(fen, sans, both) {
    const g = new Chess(fen);
    return { ol: sans.map((s, i) => step(g, s, both ? "os dois" : i % 2 ? "ele" : "eu", i < sans.length - 1)).filter(Boolean), g };
  }
  // what the player wins next, whatever the reply: the worst case over every legal reply
  function promise(g) {
    let least = 99, mates = true;
    const idle = pass(g), sure = idle && loot(idle);
    if (idle && !(sure && sure.n > 1) && !matesIn1(idle)) return []; // no threat even against a move that does nothing: spares the slow part
    for (const r of g.moves({ verbose: true })) {
      g.move(r);
      if (!matesIn1(g)) { const p = loot(g); mates = false; least = Math.min(least, (p ? p.n : 0) - (r.captured ? V[r.captured] : 0) - (r.promotion ? 8 : 0)); }
      g.undo();
      if (least < 2) return [];
    }
    return [mates ? "Qualquer que seja a resposta, você dá mate no lance seguinte." : `Qualquer que seja a resposta, no lance seguinte há uma captura que rende pelo menos ${points(least)}.`];
  }
  // where the line ends: the mate, the draw or the balance of the captures
  function end(fen, sans, g) {
    if (g.in_checkmate()) return mate(g);
    if (g.in_stalemate()) return [`${cap(side(g.turn()))} não estão em xeque e não têm lance legal. É afogamento: empate.`];
    if (g.insufficient_material()) return ["Não sobra material para dar mate. É empate."];
    const x = new Chess(fen), me = x.turn(), got = [], lost = [];
    let n = 0;
    sans.forEach((s) => { const m = x.move(s); if (m.captured) { (m.color === me ? got : lost).push(NAME[m.captured]); n += m.color === me ? V[m.captured] : -V[m.captured]; } if (m.promotion) n += (m.color === me ? 1 : -1) * (V[m.promotion] - 1); });
    const last = g.turn() !== me && loot(g), risk = last && last.m.to === x.history({ verbose: true }).pop().to ? Math.max(0, last.n) : 0;
    const next = g.turn() !== me ? promise(g) : [];
    if (!got.length && !n) return next;
    if (risk) { // taking back may cost more than the piece
      g.move(last.m);
      const win = matesIn1(g);
      g.undo();
      if (win) return [`E se ${last.m.san}, tomando de volta? Você joga ${win}, mate. A recaptura não existe de verdade.`];
    }
    const count = `${got.length ? `Você capturou ${list(got)}` : "Você não capturou nada"}${lost.length ? ` e entregou ${list(lost)}` : ""}.`;
    n -= risk;
    const map = MC.pieceMap(g.fen()), to = x.history({ verbose: true }).pop(), prize = T.targets(map, to.to, me).filter((s) => map[s].type !== "k" && V[map[s].type] > V[map[to.to].type]).map((s) => piece(map, s))[0];
    return [...next, `Conta final: ${count.replace("Você", "você")} ${n > 0 ? `Saldo de ${points(n)} a seu favor${risk ? ", já contando a recaptura" : ""}.` : n < 0 ? `Você investiu ${points(-n)}. É um sacrifício: vale pelo que o último lance prepara${prize ? `, porque ele ataca ${prize}` : ""}.` : "O material fica igual."}`];
  }

  // Why a move does not work, by what the board shows: {why, ask}. ask leads to the right move without telling it
  function wrong(fen, san, want) {
    const g = new Chess(fen), m = g.move(san), h = new Chess(fen), w = want && h.move(want), ask = w ? T.question(fen, uci(w)) : "";
    if (!m) return { why: "", ask };
    if (g.in_stalemate()) return { why: `${m.san} deixa o adversário sem lance e sem xeque. É afogamento: a partida empata.`, ask };
    const bad = matesIn1(g), prey = loot(g), got = m.captured ? V[m.captured] : 0, map = MC.pieceMap(g.fen()), out = g.moves({ verbose: true });
    let why;
    if (bad) why = `Depois de ${m.san}, o adversário joga ${bad} e dá mate.`;
    else if (prey && prey.n - got >= 1) why = `Depois de ${m.san}, o adversário joga ${prey.m.san} e captura ${prey.m.to === m.to ? `justamente ${NAME[map[m.to].type]} que você moveu` : NAME[prey.m.captured]}. Você perde ${points(prey.n - got)}.`;
    else if (w && h.in_checkmate()) {
      const run = out.find((x) => x.piece === "k"), eat = out.find((x) => x.captured);
      why = !g.in_check() ? `${m.san} não dá xeque, e aqui existe mate. O adversário ganha um lance de folga.` : run ? `${m.san} dá xeque, mas o rei ainda foge com ${run.san}.` : eat ? `${m.san} dá xeque, mas o adversário resolve com ${eat.san}.` : `${m.san} dá xeque, mas o adversário tapa o caminho com ${out[0].san}.`;
    } else if (g.in_check()) why = `${m.san} dá xeque, mas o adversário responde ${out[0].san} e o melhor momento passa. Xeque só vale quando a resposta ajuda você.`;
    else if (got && prey && prey.m.to === m.to && got === V[m.piece]) why = `${m.san} só troca peças de mesmo valor. A posição permite mais.`;
    else if (got) why = `${m.san} ganha ${NAME[m.captured]}, mas deixa passar algo melhor.`;
    else if (w && (h.in_check() || w.captured)) why = `${m.san} não obriga nada: o adversário escolhe entre ${out.length} respostas. Aqui existe um lance que não dá essa liberdade.`;
    else { const good = T.idea(fen, uci(m)); why = good ? `${m.san} tem uma ideia, porque ${good}. Só que não é o que a posição mais pede.` : `${m.san} não cria ameaça nem resolve o que a posição pede. Compare onde cada peça fica depois de cada lance.`; }
    return { why, ask };
  }

  // ---------- advice for the next game, when the exercise has no concept of its own ----------
  const TIPS = {
    mateIn1: "Antes de qualquer lance, teste todos os seus xeques. Para cada um, pergunte: ele foge, captura ou tapa? Se as três respostas forem não, acabou.",
    mateIn2: "Procure primeiro o xeque que deixa uma única resposta. Com a resposta forçada, o segundo lance fica fácil de ver.",
    mateIn3: "Escreva a linha na cabeça: xeque, única resposta, xeque. Se em algum ponto ele tiver duas saídas, confira as duas.",
    hangingPiece: "A cada lance do adversário, pergunte: o que essa peça deixou de defender? É assim que se acham peças de graça.",
    fork: "Procure duas peças dele a um salto de cavalo ou na mira de uma só peça sua. Se uma delas for o rei, a outra cai.",
    pin: "Viu duas peças dele na mesma linha, com a mais valiosa atrás? Ponha torre, bispo ou dama nessa linha. Depois ataque de novo a peça presa.",
    skewer: "Rei ou dama na frente de outra peça, na mesma linha: dê o xeque ou ataque. A da frente sai e você toma a de trás.",
    discoveredAttack: "Quando uma peça sua está na frente de uma torre, bispo ou dama sua, ela é uma mola. Escolha para ela o salto que faz mais estrago.",
    discoveredCheck: "No xeque descoberto, a peça que sai joga de graça: ele precisa cuidar do rei. Mande-a capturar o que houver de mais valioso.",
    deflection: "Ache a peça que segura tudo e ofereça a ela algo que não dá para recusar. Quando ela sair, o que ela guardava cai.",
    attraction: "Pense ao contrário: em que casa o rei ou a dama dele cairia num golpe? Entregue algo para levá-los até lá.",
    sacrifice: "Antes de entregar material, veja a linha até o fim: cada resposta dele precisa ser forçada, e o último lance precisa pagar a conta.",
    trappedPiece: "Conte as casas de fuga da peça dele. Se forem zero ou uma, não tenha pressa de capturar: tire a última casa e ataque.",
    backRankMate: "Olhe a última fileira: rei preso atrás dos próprios peões e pouca defesa pedem torre ou dama lá. E abra uma janela para o seu rei.",
    promotion: "Com um peão perto do fim, conte os lances dele contra os do rei adversário. Se faltar um, dê um xeque que ganhe tempo.",
    defensiveMove: "Primeiro diga qual é a ameaça. Depois compare: capturar quem ameaça, tapar, fugir ou responder com ameaça maior.",
    quietMove: "Quando nenhum xeque funciona, procure o lance calmo que tira a última saída dele. Ele joga e o golpe continua lá.",
    zugzwang: "Em finais, pergunte: se fosse a vez dele, o que ele estragaria? Às vezes basta passar a vez para ele.",
    pawnEndgame: "Em final de peões, o rei vai na frente. Conte casa por casa e confira quem fica com a oposição.",
    rookEndgame: "Torre atrás do peão passado, seu ou dele. E prefira a torre ativa a um peão a mais com a torre presa.",
    // steps of a complete position
    visao: "Em cada posição nova, faça a ronda: quais peças não têm defesa, das duas cores? Dez segundos bastam.",
    padroes: "Dê nome ao que vê: garfo, cravada, espeto, descoberto. Com o nome vem o lance.",
    decisao: "Escolha sempre entre dois ou três candidatos, e descarte pela pior resposta de cada um.",
    calculo: "Calcule até a posição se acalmar: sem xeque, sem captura e sem ameaça no ar. Só ali se avalia.",
    avaliacao: "No fim da linha, conte o que saiu de cada lado. Se a conta não fecha, volte e escolha outro candidato.",
  };
  const tip = (themes) => { const all = (themes || []).filter((t) => TIPS[t]), k = all.find((t) => /^mateIn/.test(t)) || all[0]; return k && TIPS[k]; }; // a mate comes before the way it was reached
  // The advice of a concept changes from one exercise to the next, so that nine exercises do not end with the same sentence
  function advice(x) {
    if (x.tip) return x.tip;
    const c = x.concept;
    if (!c || !c.how) return tip(x.puzzle ? x.puzzle.themes : x.comps) || "Repita a pergunta de sempre: o que o último lance dele mudou, e o que está sem defesa agora?";
    const all = [c.how, `O erro comum é este: ${low(c.mistakes)}`, ...(c.steps && c.steps.length ? [order(c)] : [])], i = c.path ? c.path.indexOf(x) : 0;
    return `${c.name}. ${dot(all[(i < 0 ? 0 : i) % all.length])}`;
  }

  const order = (c) => `Siga a ordem: ${c.steps.map((t) => low(t).replace(/\.$/, "")).join("; ")}.`;
  // the same sentence before every question stops being read
  const turn = (x, all) => all[(x.concept && x.concept.path ? Math.max(0, x.concept.path.indexOf(x)) : x.id ? x.id.length : 0) % all.length];

  // does a hint carry the answer? half of its longer words is too much
  function leaks(text, answer) {
    const words = MC.plain(answer).match(/[a-z0-9]{4,}/g) || [], t = MC.plain(text);
    return MC.plain(answer).length < 4 ? t.includes(MC.plain(answer)) : words.filter((w) => t.includes(w.slice(0, 6))).length * 2 >= Math.max(1, words.length);
  }
  const GENERIC = /Solução: |^Linha: /; // written by tools/treino.js from the same moves told here
  // questions whose options are moves: the best one, the one to avoid, or the threat of the other side. In the others the move is only a name
  const BEST = /candidatos|^(Brancas|Pretas) jogam\. Capturar com qual/, AVOID = /vitória fora|perde a partida/, THREAT = /Se elas não fizerem nada/;
  const start = (x) => MC.library.game(x.start).fen();

  // the situation as one question. Only the count of checks and captures would be read once and never again
  function ask(p) {
    const n = p.join().length, line = p.length > 1 ? p[1 + (n % (p.length - 1))] : p[0], has = /^Você tem (.+) à disposição/.exec(line);
    if (!has) return line;
    const one = !/ e |s$/.test(has[1]), what = `Você tem ${has[1]}.`;
    return one ? `${what} O que ele responde se você jogar isso agora?` : [`${what} Qual deles ele não pode ignorar?`, `${what} Qual cria duas ameaças de uma vez?`, `${what} Imagine a resposta dele a cada um, antes de mover.`, `Qual peça dele está com menos defesa? ${what}`][n % 4];
  }

  const E = {
    TIPS, wrong, mate, leaks, advice,
    // the one thing Magno says now, from a whole explanation, and the name of the rest. null = every part matters the same
    lead(list) {
      const first = list[0], last = list[list.length - 1], one = (p) => p && p.length;
      if (list.length > 1) return last.h === "Na sua partida" && one(last.p) ? { text: last.p[0], more: "Por que funciona, lance a lance" } : null;
      if (!one(first.p)) return null;
      if (first.h === "A situação") return { text: ask(first.p), more: first.p.length > 1 ? "Olhar a posição comigo" : "" };
      if (first.h === "Por onde começar") return { text: first.p[0], more: first.p.length > 1 ? "Mais uma ajuda, sem a resposta" : "" };
      return { text: first.p.join(" "), more: "" };
    },
    // before the answer: the situation and where to begin. known = the player already knows the topic
    before(x, known) {
      if (x.kind === "stars") return [{ h: "Por onde começar", p: ["Aqui só a sua peça anda, e não há adversário. Siga cada linha com os olhos e veja onde ela para.", dot(x.concept.def)] }];
      const c = known && x.concept, p = [];
      if (x.kind === "move" && !x.idea) return [{ h: "A situação", p: scene(start(x)) }];
      const answer = MC.library.answer(x), help = c ? [c.why, c.steps && c.steps.length ? order(c) : "", c.def].find((t) => t && !leaks(t, answer)) : "";
      if (x.kind === "square") p.push(turn(x, ["Antes de clicar, passe por todas as peças do lado que a pergunta cita. A primeira que parece certa nem sempre é.", "Leia a pergunta de novo e diga em voz baixa o que está procurando. Só depois olhe o tabuleiro.", "Vá coluna por coluna, da esquerda para a direita. Quem procura em ordem não pula casa."]));
      else if (x.line) p.push(turn(x, ["Não decore só a ordem: para cada lance, diga o que ele faz. Quem sabe o motivo lembra do lance.", "Antes de cada lance, pergunte o que o lance anterior ameaçou ou deixou. O próximo responde a isso."]));
      else if (x.options.every(isSan) && !x.idea) p.push("Imagine cada lance já feito no tabuleiro. Depois pergunte: qual é a pior resposta que ele permite?");
      else if (x.start.includes("/") && !x.idea) p.push(turn(x, ["Olhe primeiro o tabuleiro e responda com as suas palavras. Só então procure a opção que combina.", "Conte no tabuleiro, peça por peça, dos dois lados. Contar evita a resposta de memória."]));
      else p.push(turn(x, ["Responda com as suas palavras antes de ler as opções. Assim a opção bem escrita não engana você.", "Corte primeiro a opção que com certeza está errada. Entre duas, a escolha é outra.", "Lembre de uma posição em que isso aconteceu. A resposta costuma estar nela."]));
      if (help) p.push(dot(help));
      return [{ h: "Por onde começar", p }];
    },
    // after a miss, with the exercise still open: nothing here tells the answer
    miss(x, fen, given, want) {
      if (x.kind === "square") return [{ h: `Por que não ${given}`, p: [square(fen, given), "Releia a pergunta e compare com as outras casas."] }];
      if (isSan(given) && (x.kind === "move" || BEST.test(x.ask))) {
        const w = wrong(fen, given, want);
        if (w.why) return [{ h: `Por que não ${given}`, p: [w.why, w.ask].filter(Boolean) }];
      }
      if (x.line) { const g = new Chess(fen), m = g.move(want), why = T.idea(fen, uci(m)); return [{ h: "O que procurar", p: [`O lance que falta é d${NAME[m.piece]}.${why ? ` Ele ${why}.` : ""}`] }]; }
      const c = x.concept, answer = MC.library.answer(x), help = c ? [c.def, c.why, c.how].find((t) => t && !leaks(t, answer)) : "";
      return [{ h: "Pense de novo", p: [help ? `Teste cada opção contra esta ideia. ${dot(help)}` : "Essa opção não bate com o tabuleiro. Confira de novo, contando peça por peça."] }];
    },
    // the whole explanation. o = {played: moves made on the board, missed: a wrong move, fen: where it was tried, want: the right move there}
    after(x, o = {}) {
      if (x.kind === "stars") {
        const way = MC.library.route(x.start, x.stars);
        return [{ h: "Por que funciona", p: [dot(x.why)] }, { h: "O caminho mais curto", p: [`${way.length === 1 ? "Um lance" : way.length + " lances"}: ${way.map((m) => m.to).join(", ")}.`] }, { h: "Na sua partida", p: [dot(x.use)] }];
      }
      const fen = start(x), out = [], said = (x.why || "").replace(/^Sequência: [^.]*\. ?/, ""), why = said && !GENERIC.test(said) ? [dot(said)] : [];
      if (x.kind === "move") {
        const sans = o.played && o.played.length ? o.played : [x.accept[0], ...(x.then || [])], { ol, g } = moves(fen, sans);
        out.push({ h: "O que estava acontecendo", p: scene(fen, true) }, { h: "Por que funciona", p: why, ol }, { h: "Onde isso termina", p: end(fen, sans, g) });
      } else if (x.line) out.push({ h: "A ideia da sequência", p: why, ol: moves(fen, x.line, true).ol });
      else {
        const p = [...new Set([dot(cap(MC.library.answer(x))), ...why])], term = MC.GLOSSARY[{ "Peça sem defesa": "Peça pendurada" }[MC.library.answer(x)] || MC.library.answer(x)], right = x.kind === "choice" && x.options[x.right], g = new Chess(fen);
        if (x.kind === "square") p.push(...x.squares.slice(0, 2).map((s) => square(fen, s)));
        if (term && !x.concept) p.push(term);
        if (x.step && x.kind === "choice") out.push({ h: "O que estava no tabuleiro", p: scene(fen, true) });
        out.push({ h: "A resposta", p });
        if (right && AVOID.test(x.ask) && isSan(right)) out.push({ h: "O que ele estraga", p: [wrong(fen, right).why] });
        const from = right && isSan(right) && (BEST.test(x.ask) ? g : THREAT.test(x.ask) && pass(g));
        if (from) { const f = from.fen(), l = moves(f, [right]); out.push({ h: from === g ? "Por que funciona" : "Por que essa ameaça é forte", ol: l.ol, p: end(f, [right], l.g) }); }
        if (x.concept && x.concept.def) out.push({ h: "A ideia", p: [dot(x.concept.def), dot(x.concept.why)] });
      }
      if (o.missed && isSan(o.missed) && (x.kind === "move" || BEST.test(x.ask))) { const w = wrong(o.fen || fen, o.missed, o.want || (x.kind === "move" ? x.accept[0] : x.options[x.right])); if (w.why) out.push({ h: `Por que não ${o.missed}`, p: [w.why] }); }
      out.push({ h: "Na sua partida", p: [advice(x)] });
      return out.filter((b) => (b.p && b.p.length) || (b.ol && b.ol.length));
    },
    // a puzzle {fen, solution, themes}, in any screen
    puzzle: (p, o) => E.after(E.asExercise(p), o),
    asExercise(p) {
      const g = new Chess(p.fen), sans = p.solution.map((u) => g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || "q" }).san);
      return { kind: "move", start: p.fen, accept: [sans[0]], then: sans.slice(1), puzzle: p };
    },
    // a step of a lesson: reading steps carry their own note
    lesson: (l, s) => (s.ok ? E.before({ kind: "move", start: s.fen }) : [{ h: "O que ver no tabuleiro", p: [s.see] }]),
    lessonDone: (l, s, o) => E.after({ kind: "move", start: s.fen, accept: s.ok, why: s.win, tip: l.use }, o),
  };
  // "is the piece safe there?" {fen, uci, safe, net}: the exchange, capture by capture
  E.safety = (q) => {
    const san = MC.sanOf(q.fen, q.uci), to = q.uci.slice(2, 4), g = new Chess(q.fen), first = g.move(san), line = [], back = V[first.captured] || 0;
    for (;;) {
      const m = g.moves({ verbose: true }).filter((x) => x.to === to && x.captured).sort((a, b) => V[a.piece] - V[b.piece])[0];
      if (!m) break;
      const before = new Chess(g.fen());
      if (V[m.captured] < (g.move(m), D.exchange(g, to))) { g.undo(); break; } // this side stops here
      line.push(`${m.san}: ${MC.tellMove(before, m.san)}`);
    }
    return [{ h: `${san}: ${q.safe ? "era seguro" : "perdia material"}`, p: [`${back ? `O lance captura ${NAME[first.captured]} (${points(back)}). ` : ""}${line.length ? `Depois, em ${to}, as trocas seguem assim:` : `Ninguém ganha nada capturando em ${to}.`}`], ol: line },
      { h: "A conta", p: [q.net > 0 ? `Você ganha ${points(q.net)}.` : q.net < 0 ? `Você perde ${points(-q.net)}.` : "Sai o mesmo dos dois lados. A peça fica segura."] }];
  };
  // what stands on a square and who looks at it
  function square(fen, s) {
    const map = MC.pieceMap(fen), p = map[s], w = hits(map, s, "w").length, b = hits(map, s, "b").length, n = (k) => (!k ? "nenhuma vez" : k === 1 ? "1 vez" : `${k} vezes`);
    if (!p) return w + b ? `${s} está vazia. As brancas a controlam ${n(w)}, as pretas ${n(b)}.` : `${s} está vazia, e nenhuma peça a controla.`;
    if (p.type === "k") return `Em ${s} está o rei ${of(p.color)}.`;
    const [att, def] = p.color === "w" ? [b, w] : [w, b], o = NAME[p.type][0];
    return `Em ${s} está ${NAME[p.type]} ${of(p.color)}: atacad${o} ${n(att)} e defendid${o} ${n(def)}.`;
  }
  MC.explain = E;
})(window.MC);

"use strict";
// The 15 competencies: evidence, score, stages, goals and recommendations. No screen code here.
// Every number comes from answers kept in the profile (`evid`); the method is described in docs/competencias.md.
(function (MC) {
  const DAY = 86400000;
  const MIN = 5, PROOF = { items: 12, days: 3, gap: 7, score: 70 };
  const CEILING = [25, 40, 55, 70, 85, 100]; // best possible score by hardest level already cleared (0 = none)
  const HALF_LIFE = 60 * DAY; // an answer from two months ago weighs half
  const dayOf = (at) => new Date(at).toLocaleDateString("en-CA");
  const distinct = (a) => new Set(a).size;

  let rows = { src: null, by: {} }; // answers already read, by competency

  const S = {
    levels: [], list: [], byId: {}, MIN, PROOF, CEILING,

    fill(data) {
      rows.src = null;
      S.levels = data.levels;
      S.list = data.list;
      S.byId = Object.fromEntries(S.list.map((c) => [c.id, c]));
      const all = MC.library.exercises;
      const stars = Object.values(MC.library.exById).filter((x) => x.kind === "stars"); // of the lessons: they are not in the list, and their answers count too
      [...all, ...stars].forEach((x) => (x.comps = S.list.filter((c) => c.concepts.includes(x.concept.id) || c.tasks.includes(x.task)).map((c) => c.id)));
      S.list.forEach((c) => (c.items = all.filter((x) => !x.drill && x.comps.includes(c.id))));
    },
    measurable: (c) => c.items.length + c.themes.length > 0,

    // saved answer -> {at, id, ok, by, level, kind: "r" recognise | "a" apply, comps}; null = content that no longer exists
    read(e) {
      if (e.by === "lib") {
        const x = MC.library.exById[e.id];
        return x ? { ...e, level: x.level, kind: x.kind === "move" || x.kind === "line" ? "a" : "r", comps: x.comps } : null;
      }
      return { ...e, level: e.d, kind: e.by === "vis" ? "r" : "a", comps: S.list.filter((c) => c.themes.some((t) => e.t.includes(t))).map((c) => c.id) };
    },
    // the profile replaces the list at every answer, so the same list means the same rows
    evidence(c, until = Infinity) {
      const src = MC.profile.get().evid;
      if (rows.src !== src) {
        rows = { src, by: Object.fromEntries(S.list.map((k) => [k.id, []])) };
        src.map(S.read).filter(Boolean).forEach((e) => { e.day = dayOf(e.at); e.comps.forEach((id) => rows.by[id].push(e)); });
      }
      return rows.by[c.id].filter((e) => e.at <= until);
    },

    // everything known about one competency at a moment
    stats(c, until = Date.now()) {
      const all = S.evidence(c, until), first = {}, last = new Map();
      let kept = false;
      for (const e of all) { // oldest first
        first[e.id] = first[e.id] || e.at;
        if (e.ok && e.at - first[e.id] >= PROOF.gap * DAY) kept = true;
        last.delete(e.id);
        last.set(e.id, e); // only the latest answer to each exercise counts, so repeating one adds nothing
      }
      const items = [...last.values()].slice(-60);
      let sum = 0, right = 0;
      items.forEach((e) => { const w = (1 + (e.level - 1) / 4) * Math.pow(0.5, (until - e.at) / HALF_LIFE); sum += w; if (e.ok) right += w; });
      let cleared = 0;
      for (let d = 1; d <= 5; d++) {
        const hard = items.filter((e) => e.level >= d), ok = hard.filter((e) => e.ok).length;
        if (ok >= 3 && ok / hard.length >= 0.6) cleared = d;
      }
      const score = items.length >= MIN ? Math.round((CEILING[cleared] * right) / sum) : null;
      const days = distinct(all.map((e) => e.day));
      const proven = items.length >= PROOF.items && days >= PROOF.days && kept;
      const state = !S.measurable(c) ? "planejada" : score === null ? "sem dados" : proven && score >= PROOF.score ? "dominada" : "em desenvolvimento";
      const recent = all.slice(-5);
      return { items, n: items.length, ok: items.filter((e) => e.ok).length, score, cleared, days, kept, proven, state, recent: recent.length, wrong: recent.filter((e) => !e.ok).length };
    },

    // [{at, score}] one point for each day with answers
    history(c) {
      const ends = new Map(S.evidence(c).map((e) => [e.day, e.at]));
      return [...ends.values()].slice(-30).map((at) => ({ at, score: S.stats(c, at).score })).filter((p) => p.score !== null);
    },

    // learn, recognise, apply: half of the available content, at most 10. The fourth stage is the proof.
    stages(c, st = S.stats(c)) {
      const p = MC.profile.get(), target = (n) => Math.min(10, Math.ceil(n / 2));
      const seen = c.concepts.filter((id) => p.seen[id] || p.library[id]).length + c.lessons.filter((id) => p.lessons[id]).length;
      const right = (kind) => st.items.filter((e) => e.ok && e.kind === kind).length;
      const own = (move) => c.items.filter((x) => (x.kind === "move") === move).length;
      const row = (id, title, done, need) => ({ id, title, done: Math.min(done, need), need, ok: done >= need });
      return [
        row("aprender", "Aprender", seen, target(c.concepts.length + c.lessons.length)),
        row("reconhecer", "Reconhecer", right("r"), target(own(false))),
        row("aplicar", "Aplicar", right("a"), target(own(true) + (c.themes.length ? 20 : 0))),
        { id: "dominar", title: "Dominar", ok: st.state === "dominada" },
      ].filter((s) => s.need !== 0);
    },

    // easiest concept of this competency not seen yet, prerequisites first
    nextConcept(c) {
      const p = MC.profile.get(), seen = (id) => p.seen[id] || p.library[id];
      const left = c.concepts.map((id) => MC.library.byId[id]).filter((k) => !seen(k.id)).sort((a, b) => a.level - b.level);
      return left.find((k) => k.requires.every(seen)) || left[0] || null;
    },

    // level to train now: one above the hardest already cleared
    target: (c) => Math.min(5, S.stats(c).cleared + 1),
    pool(c, level, puzzles) {
      return c.items.concat(puzzles.filter((p) => p.themes.some((t) => c.themes.includes(t))).map((p) => ({ id: p.id, puzzle: p, level: MC.ratingLevel(p.rating) })))
        .filter((x) => !level || x.level <= level);
    },

    // first development level with a competency still below 40; planned ones do not hold anyone back
    levelNow() {
      const low = S.list.filter((c) => S.measurable(c) && (S.stats(c).score || 0) < 40).map((c) => c.level);
      return low.length ? Math.min(...low) : S.levels.length;
    },
    overall() {
      const scores = S.list.map((c) => S.stats(c).score).filter((s) => s !== null);
      return { n: scores.length, score: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null };
    },

    // up to three [{c, why}], most urgent first, each competency once
    recommend() {
      const now = S.levelNow(), due = MC.library.due();
      const rows = S.list.filter(S.measurable).map((c) => ({ c, st: S.stats(c), due: due.filter((x) => x.comps.includes(c.id)).length }));
      const urgent = (r) => r.c.level <= now && r.st.score < 40; // holds back the current level
      const picks = [
        ...rows.filter((r) => r.st.wrong >= 2).sort((a, b) => b.st.wrong - a.st.wrong || a.c.level - b.c.level).slice(0, 1)
          .map((r) => ({ c: r.c, why: `Você errou ${r.st.wrong} das últimas ${r.st.recent} respostas.` })),
        ...rows.filter((r) => r.due).sort((a, b) => b.due - a.due).slice(0, 1)
          .map((r) => ({ c: r.c, why: r.due > 1 ? `${r.due} exercícios já podem ser revistos.` : "Um exercício já pode ser revisto." })),
        ...rows.filter((r) => r.st.score === null && r.c.level <= now)
          .map((r) => ({ c: r.c, why: `${r.st.n ? (MIN - r.st.n === 1 ? "Falta 1 resposta para ter nota" : `Faltam ${MIN - r.st.n} respostas para ter nota`) : "Ainda sem dados"}. Faz parte de: ${S.levels[r.c.level - 1].title.toLowerCase()}.` })),
        ...rows.filter((r) => r.st.score !== null && r.st.state !== "dominada").sort((a, b) => urgent(b) - urgent(a) || a.st.score - b.st.score)
          .map((r) => ({ c: r.c, why: `Está entre as suas notas mais baixas: ${r.st.score} de 100.` })),
      ];
      return picks.filter((p, i) => picks.findIndex((x) => x.c === p.c) === i).slice(0, 3);
    },

    // ---- diagnostic: 4 blocks, one per development level. diag = {at, end, answers}, answers in the format of `evid` ----
    // {n, ok, level} for each competency in the diagnostic; level = difficulty of its next question
    tally(answers) {
      const t = {};
      answers.map(S.read).filter(Boolean).forEach((e) => e.comps.forEach((id) => {
        const r = (t[id] = t[id] || { n: 0, ok: 0, level: e.level });
        r.n++;
        if (e.ok) r.ok++;
        r.level = Math.min(5, Math.max(1, e.ok ? Math.max(r.level, e.level) + 1 : Math.min(r.level, e.level) - 1));
      }));
      return t;
    },
    // next question of a block (1 to 4), or null when each of its competencies has MIN answers or no exercise left
    question(answers, block, puzzles) {
      const t = S.tally(answers), used = new Set(answers.map((e) => e.id)), count = (id) => (t[id] ? t[id].n : 0);
      const open = S.list.filter((c) => c.level === block && S.measurable(c) && count(c.id) < MIN)
        .map((c) => ({ c, pool: S.pool(c, 0, puzzles).filter((x) => !used.has(x.id)) })).filter((r) => r.pool.length);
      if (!open.length) return null;
      const { c, pool } = open.sort((a, b) => count(a.c.id) - count(b.c.id))[0];
      const levels = Object.values(t).map((r) => r.level);
      const want = t[c.id] ? t[c.id].level : levels.length ? Math.round(levels.reduce((a, b) => a + b, 0) / levels.length) : 1;
      const best = (list, f) => { const v = list.map(f), m = Math.max(...v); return list.filter((x, i) => v[i] === m); };
      const known = new Set(MC.profile.get().evid.map((e) => e.id));
      const comps = (x) => x.comps || S.list.filter((k) => k.themes.some((h) => x.puzzle.themes.includes(h))).map((k) => k.id);
      let left = best(pool, (x) => -Math.abs(x.level - want)); // right difficulty, then not seen before, then useful to more competencies
      left = best(left, (x) => (known.has(x.id) ? 0 : 1));
      left = best(left, (x) => comps(x).filter((id) => count(id) < MIN).length);
      return left[(Math.random() * left.length) | 0];
    },
    // competencies with a score, best first
    ranking: () => S.list.map((c) => ({ c, st: S.stats(c) })).filter((r) => r.st.score !== null).sort((a, b) => b.st.score - a.st.score),

    // ---- goals: profile.goals = [{c, i, at, done}], i = position in the competency's list ----
    goal(g) {
      const def = S.byId[g.c].goals[g.i];
      const right = [...new Map(S.evidence(S.byId[g.c], g.done || Infinity).filter((e) => e.at >= g.at && e.ok && e.level >= def.level).map((e) => [e.id, e])).values()];
      const days = right.map((e) => e.day);
      const perDay = [...new Set(days)].map((d) => ({ day: d, n: days.filter((x) => x === d).length }));
      return { def, right: right.length, perDay, reached: right.length >= def.right && perDay.length >= def.days };
    },
    goals() {
      const list = MC.profile.get().goals.filter((g) => S.byId[g.c] && S.byId[g.c].goals[g.i]);
      const fresh = list.filter((g) => !g.done && S.goal(g).reached);
      if (fresh.length) { fresh.forEach((g) => (g.done = Date.now())); MC.profile.save(); }
      return list;
    },
    addGoal(c, i) { MC.profile.set("goals", [{ c: c.id, i, at: Date.now(), done: 0 }, ...MC.profile.get().goals]); },
    dropGoal(g) { MC.profile.set("goals", MC.profile.get().goals.filter((x) => x !== g)); },
  };
  MC.skills = S;
})(window.MC);

"use strict";
// Curso: four stages of courses built from the Biblioteca, each closed by an exam. No screen code here.
(function (MC) {
  const STOP = 3; // topics in one stop of the trail, at most
  // one course as a trail: stops of two or three topics, a review of the whole course, and the exam
  function split(course) {
    const all = course.concepts, n = Math.ceil(all.length / STOP), stops = [];
    for (let i = 0; i < n; i++) {
      const concepts = all.slice(Math.round((i * all.length) / n), Math.round(((i + 1) * all.length) / n));
      const s = { course, kind: "topicos", concepts, lessons: [...new Set(concepts.map((c) => c.lesson).filter(Boolean))] };
      concepts.forEach((c) => (c.stop = s));
      stops.push(s);
    }
    return [...stops, { course, kind: "revisao" }, { course, kind: "prova" }];
  }

  // answers that counted in the topics of a stop
  function sums(s) {
    const lib = MC.profile.get().library, all = s.concepts.map((c) => lib[c.id]).filter(Boolean), add = (k) => all.reduce((t, x) => t + x[k], 0);
    return { ok: add("ok"), n: add("n"), min: Math.max(1, Math.round(add("ms") / 60000)) };
  }

  // a topic still asks for the player: never begun, or with its lesson left halfway
  const waits = (c, srs) => MC.library.state(c, srs) === "novo" || (!!c.unit && !!MC.keep && (MC.keep.get("unit") || {}).id === c.id);

  const K = {
    ROOK: ["finais-torre", "corte-rei", "torre-atras", "lucena", "philidor", "vancura", "lado-longo", "torre-vs-peao", "quatro-tres"],
    stages: [], free: [], list: [], byId: {}, books: [], pass: 0, questions: 0,

    // a topic entry is a whole subcategory ("taticas/linhas") or one concept ("centro"), which then leaves its subcategory
    fill(data) {
      const L = MC.library, single = new Set(data.stages.flatMap((s) => s.courses).flatMap((c) => c.topics).filter((t) => !t.includes("/")));
      const topics = (t) => (t.includes("/") ? L.all.filter((c) => c.module.id + "/" + c.sub === t && !single.has(c.id)) : [L.byId[t]]);
      Object.assign(K, { stages: data.stages, books: data.books, pass: data.pass, questions: data.questions, list: data.stages.flatMap((s) => s.courses) });
      K.byId = Object.fromEntries(K.list.map((c) => [c.id, c]));
      K.list.forEach((course) => {
        const all = course.topics.flatMap(topics), out = new Set();
        const add = (c) => { if (out.has(c)) return; c.requires.map((id) => L.byId[id]).filter((r) => all.includes(r)).forEach(add); out.add(c); };
        all.forEach(add); // what a topic needs comes before it
        course.concepts = [...out];
        course.concepts.forEach((c) => (c.course = course));
        course.stops = split(course);
      });
      // one exam for a whole stage, for those who already know it
      K.stages.forEach((y, i) => (y.exam = { id: `etapa-${i + 1}`, name: y.title, stage: y, size: 20, pass: .8, concepts: y.courses.flatMap((c) => c.concepts) }));
      K.free = [{ id: "especial-torre", name: "Finais de torre", free: true, size: 12, pass: .8, concepts: K.ROOK.map((id) => L.byId[id]) },
        ...K.list.map((c) => ({ id: "rever-" + c.id, name: c.name + ", de novo", free: true, of: c, size: 6, pass: .8, concepts: c.concepts }))];
    },

    // free = an exam that belongs to no stage: the specialisation, and the short one that checks an old subject again
    find: (id) => K.byId[id] || [...K.stages.map((y) => y.exam), ...K.free].find((e) => e.id === id),
    // subjects passed two months ago or more, and not checked since; oldest first
    recycle: (now = Date.now()) => K.free.filter((e) => e.of && K.passed(e.of)).map((e) => ({ e, at: Math.max(K.result(e.of).at, (K.result(e) || { at: 0 }).at) })).filter((x) => now - x.at >= 60 * 86400000).sort((a, b) => a.at - b.at),
    result: (course) => MC.profile.get().exams[course.id],
    passed: (course) => (course.stage ? course.stage.courses.every(K.passed) : !!(K.result(course) || {}).pass),
    // 1 = every topic begun, 2 = more than half of the exercises, 3 = all of them, with nothing missed left open
    stars(s, srs = MC.srs.all()) {
      const d = s.concepts.map((c) => MC.library.done(c, srs)), n = d.reduce((t, x) => t + x.n, 0), of = d.reduce((t, x) => t + x.of, 0);
      return s.concepts.some((c) => MC.library.state(c, srs) === "novo") ? 0 : 1 + (n > of / 2) + (n === of && !d.some((x) => x.open));
    },
    waits,
    // A course opens by mastery: the one before it passed in the exam, or with every topic begun and OPEN of the answers right.
    // What was already begun never closes, and the exam of a closed course is the way in for those who know it
    OPEN: .7,
    rate(course) { const lib = MC.profile.get().library, all = course.concepts.map((c) => lib[c.id]).filter(Boolean), n = all.reduce((t, x) => t + x.n, 0); return n ? all.reduce((t, x) => t + x.ok, 0) / n : 0; },
    unlocked(course, srs = MC.srs.all()) {
      const prev = K.list[K.list.indexOf(course) - 1];
      return !prev || K.passed(course) || K.passed(prev) || K.started(course, srs) > 0 || (K.started(prev, srs) === prev.concepts.length && K.rate(prev) >= K.OPEN);
    },
    started(course, srs = MC.srs.all()) { return course.concepts.filter((c) => MC.library.state(c, srs) !== "novo").length; },

    // first course without a passed exam: its next new topic, or the exam when none is left. null = every exam passed
    next() {
      const course = K.list.find((c) => !K.passed(c));
      if (!course) return null;
      const srs = MC.srs.all();
      return { course, c: course.concepts.find((c) => waits(c, srs)) || null };
    },
    // the answers of one course whose review is due, missed ones included
    due: (course) => MC.library.due().filter((x) => MC.library.hands(x) && x.concept.course === course),
    // "feita", "atual" (the one next step) or "adiante". A passed exam closes every stop before it; a review is only an offer, never the next step
    stopState(s, srs = MC.srs.all(), n = K.next()) {
      const novo = (c) => waits(c, srs);
      if (n && n.course === s.course && (n.c ? n.c.stop === s : s.kind === "prova")) return "atual";
      if (K.passed(s.course)) return "feita";
      return s.kind === "topicos" && !s.concepts.some(novo) ? "feita" : "adiante";
    },
    // what a closed stop gives: "reconhecer Garfo e Espeto; usar Cálculo". missed = exercises that will come back
    gain(s) {
      const VERB = { "padrão": "reconhecer", regra: "aplicar", "técnica": "usar", final: "jogar", abertura: "jogar", "princípio": "seguir", conceito: "explicar", pensamento: "usar" }, by = {}, srs = MC.srs.all();
      s.concepts.forEach((c) => (by[VERB[c.type]] = by[VERB[c.type]] || []).push(c.name));
      const list = new Intl.ListFormat("pt-BR");
      return { text: Object.entries(by).map(([v, names]) => `${v} ${list.format(names)}`).join("; "), ...sums(s), missed: s.concepts.flatMap((c) => c.path).filter((x) => (srs["lib:" + x.id] || {}).miss).length };
    },
    after: (c) => c.course.concepts[c.course.concepts.indexOf(c) + 1] || null,

    // questions spread over the topics: a second one from a topic only after every topic gave one
    exam(course, rnd = Math.random) {
      const mix = (a) => a.map((x) => [rnd(), x]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
      const piles = mix(course.concepts).map((c) => mix(MC.library.exercises.filter((x) => x.concept === c && !x.drill && MC.library.hands(x)))), out = [];
      for (let i = 0; piles.some((p) => p[i]); i++) piles.forEach((p) => p[i] && out.push(p[i]));
      return out.slice(0, course.size || K.questions);
    },
    needed: (n, course = K) => Math.ceil(n * (course.pass || K.pass)),
    // a passed exam stays passed
    finish(course, ok, n) {
      const pass = ok >= K.needed(n, course);
      if (course.of) MC.profile.set("exams." + course.id, { ok, n, pass, at: Date.now() }); // every check counts from its own day
      else if (course.stage) { if (pass) course.stage.courses.filter((c) => !K.passed(c)).forEach((c) => MC.profile.set("exams." + c.id, { ok, n, pass, at: Date.now() })); }
      else if (pass || !K.passed(course)) MC.profile.set("exams." + course.id, { ok, n, pass, at: Date.now() });
      return pass;
    },
  };
  MC.course = K;
})(window.MC);

"use strict";
// Problems of mate in 1 or 2: is the position possible, does it have a solution, and only one? No screen code here.
(function (MC) {
  const mates = (g) => g.moves().filter((s) => s.endsWith("#"));
  const C = {
    // what is wrong with the position; "" when it can be a problem
    legal(fen) {
      const g = new Chess();
      if (!g.load(fen)) return "Falta um rei de cada cor, ou há peão na primeira ou na última fileira.";
      const f = fen.split(" "), kings = [f[0].replace(/[^K]/g, ""), f[0].replace(/[^k]/g, "")];
      if (kings.some((k) => k.length !== 1)) return "A posição precisa de um rei de cada cor.";
      f[1] = f[1] === "w" ? "b" : "w"; f[3] = "-";
      const o = new Chess(f.join(" "));
      if (o.in_check()) return "O lado que joga já poderia capturar o rei.";
      return g.game_over() ? "A partida já terminou nesta posição." : "";
    },
    // {mate: 1, 2 or 0 when there is none, keys: first moves that work, replies: answers to the first key}
    solve(fen, max = 2) {
      const g = new Chess(fen), one = mates(g);
      if (one.length || max < 2) return { mate: one.length ? 1 : 0, keys: one, replies: 0 };
      const keys = []; let replies = 0;
      for (const san of g.moves()) {
        g.move(san);
        const all = g.moves();
        const ok = all.length > 0 && !g.in_draw() && all.every((r) => { g.move(r); const m = g.moves().some((s) => s.endsWith("#")); g.undo(); return m; });
        g.undo();
        if (ok) { if (!keys.length) replies = all.length; keys.push(san); }
      }
      return { mate: keys.length ? 2 : 0, keys, replies };
    },
    // the opinion of a judge, in one sentence
    verdict(r) {
      if (!r.mate) return "Não há mate em até 2 lances. Aproxime uma peça ou tire uma casa de fuga do rei.";
      if (r.keys.length > 1) return `Mate em ${r.mate}, mas com ${r.keys.length} soluções (${r.keys.slice(0, 4).join(", ")}). Um bom problema tem só uma: ponha uma peça que estrague as outras.`;
      return `Problema correto: mate em ${r.mate} com solução única.${r.mate === 2 && /[+x]/.test(r.keys[0]) ? " Para ficar mais bonito, procure uma chave sem xeque nem captura." : ""}`;
    },
  };
  MC.compose = C;
})(window.MC);
