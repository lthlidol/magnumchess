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
