"use strict";
// The scale of a lesson: pieces on two pans, by their worth; a star is a weight that the points do not show.
// Which topics use it, and with what words: data/library/balanca.json
(function (MC) {
  const WORTH = { p: 1, n: 3, b: 3, r: 5, q: 9, "*": 0 }, NAME = { p: "peão", n: "cavalo", b: "bispo", r: "torre", q: "dama" }, SIDES = ["left", "right"];
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const drawn = (k, color) => (k === "*" ? MC.icon("star") : MC.piece(k, color));

  MC.scale = function (box) {
    const load = { left: [], right: [] }, pans = {}, names = { left: "", right: "" };
    for (const s of SIDES) { const pan = (pans[s] = el("div", "pan " + s)); pan.append(el("b"), el("div", "load"), el("small")); }
    box.replaceChildren(el("div", "beam"), el("div", "post"), pans.left, pans.right);
    const pile = (s) => pans[s].querySelector(".load"), sum = (s) => load[s].reduce((t, k) => t + WORTH[k], 0), stars = (s) => load[s].filter((k) => k === "*").length;

    const S = {
      // points of the right side less those of the left, without the stars
      diff: () => sum("right") - sum("left"),
      weigh() {
        const lean = S.diff() + stars("right") - stars("left");
        box.style.setProperty("--lean", Math.max(-1, Math.min(1, lean / 5)));
        box.classList.toggle("level", !lean && !!load.left.length);
        for (const s of SIDES) pans[s].querySelector("b").textContent = load[s].length ? sum(s) : "";
        box.setAttribute("aria-label", "Balança. " + SIDES.map((s) => `${names[s]}: ${sum(s)}${stars(s) ? ` e ${stars(s)} de peso extra` : ""}`).join("; ") + ".");
      },
      clear(left, right) {
        Object.assign(names, { left, right });
        for (const s of SIDES) { load[s].length = 0; pile(s).replaceChildren(); pans[s].querySelector("small").textContent = names[s]; }
        S.weigh();
      },
      // onTake: the piece may be touched, and leaves the pan
      put(s, k, color, onTake) {
        const item = el(onTake ? "button" : "span", "land");
        item.append(drawn(k, color));
        if (onTake) { item.setAttribute("aria-label", "Tirar " + NAME[k]); item.onclick = () => { load[s].splice([...pile(s).children].indexOf(item), 1); item.remove(); S.weigh(); onTake(); }; }
        load[s].push(k);
        pile(s).append(item);
        MC.sound.fx(k === "*" ? "glint" : "take");
        S.weigh();
      },
      // the same, coming through the air from where the piece was
      async fly(from, s, k, color) {
        if (MC.motion.on() && from) {
          const a = from.getBoundingClientRect(), b = pile(s).getBoundingClientRect(), size = Math.min(a.width, 52), item = el("div", "flying");
          item.style.width = item.style.height = size + "px";
          item.append(drawn(k, color));
          document.body.append(item);
          const x0 = a.left + (a.width - size) / 2, y0 = a.top + (a.height - size) / 2, x1 = b.left + (b.width - size) / 2, y1 = b.bottom - size, at = (x, y, more) => ({ transform: `translate(${x}px, ${y}px) ${more}` });
          await item.animate([at(x0, y0, "scale(1)"), at((x0 + x1) / 2, Math.min(y0, y1) - 50, "scale(1.4) rotate(160deg)"), at(x1, y1, "scale(1) rotate(360deg)")], { duration: 560, easing: "ease-in" }).finished.catch(() => {});
          item.remove();
        }
        S.put(s, k, color);
      },
    };
    return S;
  };
  MC.scale.WORTH = WORTH;
  MC.scale.NAME = NAME;
})(window.MC);
