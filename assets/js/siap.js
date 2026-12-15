(() => {
  "use strict";

  /* Registration state by date, in WIB (UTC+7). */
  const EARLY_BIRD_END = Date.UTC(2026, 11, 5, 17); // 06 Des 2026 00.00 WIB
  const REG_END = Date.UTC(2026, 11, 24, 17);       // 25 Des 2026 00.00 WIB
  const stateFor = (t) => (t >= REG_END ? "closed" : t >= EARLY_BIRD_END ? "open" : "early");

  console.assert(stateFor(Date.UTC(2026, 11, 5, 16, 59)) === "early", "05 Des 23.59 WIB is early bird");
  console.assert(stateFor(Date.UTC(2026, 11, 5, 17)) === "open", "06 Des WIB ends early bird");
  console.assert(stateFor(Date.UTC(2026, 11, 24, 16, 59)) === "open", "24 Des 23.59 WIB still open");
  console.assert(stateFor(Date.UTC(2026, 11, 24, 17)) === "closed", "25 Des WIB is closed");

  // ?hari=YYYY-MM-DD previews the page on another date (for checking before publishing).
  const preview = new URLSearchParams(location.search).get("hari");
  const now = preview && /^\d{4}-\d{2}-\d{2}$/.test(preview) ? Date.parse(preview + "T08:00:00+07:00") : Date.now();
  const state = stateFor(now);

  if (state !== "early") {
    document.querySelectorAll(".siap-when-early").forEach((el) => (el.hidden = true));
    document.querySelectorAll(".siap-when-ended").forEach((el) => (el.hidden = false));
    document.querySelectorAll(".siap-promo__eb").forEach((el) => el.classList.add("siap-is-ended"));
  }
  if (state === "closed") {
    document.querySelectorAll(".siap-reg-open").forEach((el) => (el.hidden = true));
    document.querySelectorAll(".siap-reg-closed").forEach((el) => (el.hidden = false));
  }

  /* Track tabs: Saintek or SBM. Both tablists (curriculum and schedule) share one choice. */
  const tablists = [...document.querySelectorAll("[data-tabs]")];
  const setTrack = (track, focusIn) => {
    tablists.forEach((list) => {
      list.querySelectorAll('[role="tab"]').forEach((tab) => {
        const on = tab.dataset.track === track;
        tab.setAttribute("aria-selected", String(on));
        tab.tabIndex = on ? 0 : -1;
        document.getElementById(tab.getAttribute("aria-controls")).hidden = !on;
        if (on && list === focusIn) tab.focus();
      });
    });
  };
  tablists.forEach((list) => {
    const tabs = [...list.querySelectorAll('[role="tab"]')];
    tabs.forEach((tab, i) => {
      tab.addEventListener("click", () => setTrack(tab.dataset.track));
      tab.addEventListener("keydown", (e) => {
        const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        let next = step ? tabs[(i + step + tabs.length) % tabs.length] : null;
        if (e.key === "Home") next = tabs[0];
        if (e.key === "End") next = tabs[tabs.length - 1];
        if (!next) return;
        e.preventDefault();
        setTrack(next.dataset.track, list);
      });
    });
  });

  /* Question index: mark the section being read. */
  const navLinks = [...document.querySelectorAll(".siap-qnav__list a")];
  const navList = document.querySelector(".siap-qnav__list");
  const byId = new Map(navLinks.map((a) => [a.hash.slice(1), a]));
  const setCurrent = (id) => {
    navLinks.forEach((a) => a.removeAttribute("aria-current"));
    const a = byId.get(id);
    if (!a) return;
    a.setAttribute("aria-current", "true");
    // On the horizontal mobile index, keep the active item visible without moving the page.
    if (navList.scrollWidth > navList.clientWidth) {
      const left = a.offsetLeft - (navList.clientWidth - a.offsetWidth) / 2;
      navList.scrollTo({ left, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }
  };
  if ("IntersectionObserver" in window) {
    const visible = new Set();
    const order = [...byId.keys()];
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => (en.isIntersecting ? visible.add(en.target.id) : visible.delete(en.target.id)));
      const first = order.find((id) => visible.has(id));
      if (first) setCurrent(first);
    }, { rootMargin: "-30% 0px -55% 0px" });
    order.forEach((id) => { const s = document.getElementById(id); if (s) io.observe(s); });
  }

  /* Copy the Bank Mandiri account number. */
  document.querySelectorAll("[data-copy]").forEach((btn) => {
    const label = btn.querySelector("[data-copy-label]");
    const status = btn.closest(".siap-pay").querySelector(".siap-pay__status");
    btn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(btn.dataset.copy);
        label.textContent = "Tersalin";
        status.textContent = "Nomor rekening sudah disalin.";
      } catch {
        const range = document.createRange();
        range.selectNodeContents(document.getElementById("va"));
        getSelection().removeAllRanges();
        getSelection().addRange(range);
        status.textContent = "Tidak bisa menyalin otomatis. Nomornya sudah ditandai, salin manual dengan Ctrl+C.";
      }
      setTimeout(() => { label.textContent = "Salin nomor"; }, 2500);
    });
  });

  /* Brochure viewer. */
  const viewer = document.querySelector(".siap-viewer");
  if (viewer && typeof viewer.showModal === "function") {
    const pages = [
      { src: "assets/img/brosur-rev-1.jpg", alt: "Poster SIAP ITB 2027: pendaftaran diperpanjang hingga 24 Desember 2026" },
      { src: "assets/img/brosur-rev-2.jpg", alt: "Brosur SIAP ITB 2027 bagian 1: Penasaran rasanya kuliah di ITB, alasan ikut, dan siapa yang cocok" },
      { src: "assets/img/brosur-rev-3.jpg", alt: "Brosur SIAP ITB 2027 bagian 2: biaya program, promo potongan, dan cara daftar" },
      { src: "assets/img/brosur-rev-4.jpg", alt: "Brosur SIAP ITB 2027 bagian 3: rincian kegiatan, jam kelas, dan materi" },
      { src: "assets/img/brosur-rev-5.jpg", alt: "Brosur SIAP ITB 2027 bagian 4: cara penilaian, cara pendaftaran, dan rekening pembayaran" },
    ];
    const img = viewer.querySelector(".siap-viewer__img");
    const loading = viewer.querySelector("[data-loading]");
    const error = viewer.querySelector("[data-error]");
    const count = viewer.querySelector("[data-page]");
    const prev = viewer.querySelector('[data-step="-1"]');
    const next = viewer.querySelector('[data-step="1"]');
    let index = 0;
    let opener = null;

    const show = (i) => {
      index = Math.max(0, Math.min(pages.length - 1, i));
      count.textContent = index + 1;
      prev.disabled = index === 0;
      next.disabled = index === pages.length - 1;
      error.hidden = true;
      loading.hidden = false;
      img.classList.add("siap-is-loading");
      img.alt = pages[index].alt;
      img.src = pages[index].src;
      if (img.complete && img.naturalWidth) done();
    };
    const done = () => { loading.hidden = true; img.classList.remove("siap-is-loading"); };
    img.addEventListener("load", done);
    img.addEventListener("error", () => { loading.hidden = true; error.hidden = false; });

    document.querySelectorAll("[data-view]").forEach((btn) =>
      btn.addEventListener("click", () => {
        opener = btn;
        img.loading = "eager";
        viewer.showModal();
        show(Number(btn.dataset.view));
      })
    );
    viewer.querySelectorAll("[data-step]").forEach((b) => b.addEventListener("click", () => show(index + Number(b.dataset.step))));
    viewer.querySelector("[data-close]").addEventListener("click", () => viewer.close());
    viewer.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") show(index + 1);
      if (e.key === "ArrowLeft") show(index - 1);
    });
    viewer.addEventListener("click", (e) => { if (e.target === viewer) viewer.close(); });
    viewer.addEventListener("close", () => opener && opener.focus());
  }
})();
