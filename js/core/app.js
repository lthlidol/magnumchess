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
