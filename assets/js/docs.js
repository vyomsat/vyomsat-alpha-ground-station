/*
 * VyomSat Alpha Ground Station: documentation renderer
 * Shared by the Basic and Advanced editions. Keep both copies identical. A page with a public
 * GitHub repository names it in <html data-repo>.
 * Fetches README.md from the site root, renders it with marked, cleans it with DOMPurify, and builds the
 * hero, the numbered contents sidebar, section panels, callouts, step lists, code blocks, tables and
 * Mermaid diagrams.
 * Classic script, loaded after marked, DOMPurify and highlight.js.
 */
/* Renders README.md into this page. The README stays the single source of truth. */
(function () {
  "use strict";
  var SOURCE = "README.md";
  /* folder that README-relative links resolve from, as seen from this page ("" = same folder) */
  var README_DIR = "";
  var REPO = document.documentElement.getAttribute("data-repo") || "";
  var MERMAID = { src: "https://cdn.jsdelivr.net/npm/mermaid@10.9.1/dist/mermaid.min.js", sri: "sha384-WmdflGW9aGfoBdHc4rRyWzYuAjEmDwMdGdiPNacbwfGKxBW/SO6guzuQ76qjnSlr" };
  var doc = document.documentElement;
  var article = document.getElementById("doc");
  var header = document.querySelector(".site-header");
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* ---------- theme ----------
     The choice is kept in a cookie shared by every vyomsat.com address (www, station, station-v2), so it follows the
     reader between vyomsat.com and both stations, and in local storage as before. The head script reads the cookie first. */
  function saveTheme(t) {
    try { localStorage.setItem("vs-theme", t); } catch (e) { /* storage blocked */ }
    var shared = /(^|\.)vyomsat\.com$/.test(location.hostname) ? "; domain=vyomsat.com" : "";
    document.cookie = "vs-theme=" + t + "; path=/; max-age=31536000; samesite=lax" + shared + (location.protocol === "https:" ? "; secure" : "");
  }
  function setTheme(t) {
    doc.setAttribute("data-theme", t);
    doc.setAttribute("data-bs-theme", t);
    $$("[data-theme-toggle]").forEach(function (b) {
      b.setAttribute("aria-pressed", t === "light" ? "true" : "false");
      b.setAttribute("aria-label", t === "light" ? "Switch to dark mode" : "Switch to light mode");
    });
    renderDiagrams();
  }
  $$("[data-theme-toggle]").forEach(function (b) {
    b.addEventListener("click", function () {
      var next = doc.getAttribute("data-theme") === "light" ? "dark" : "light";
      saveTheme(next);
      setTheme(next);
    });
  });

  /* ---------- helpers ---------- */
  function slugger() {
    var seen = {};
    return function (text) {
      var base = text.toLowerCase().trim().replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/\s/g, "-");
      var slug = base, n = seen[base] || 0;
      if (n) slug = base + "-" + n;
      seen[base] = n + 1;
      return slug;
    };
  }
  function isRelative(url) { return url && !/^([a-z][a-z0-9+.-]*:|#|\/|\?)/i.test(url); }
  function svgIcon(id) { return '<svg class="i" aria-hidden="true"><use href="#' + id + '"/></svg>'; }
  function failed(reason) {
    article.setAttribute("aria-busy", "false");
    article.innerHTML = '<div class="state"><h2>The documentation could not load here</h2>' +
      '<p>This page reads the project README from the server, which browsers block when the file is opened straight from a folder. ' +
      'Run the station from a local server or open the live site' +
      (REPO ? ', or read the README on <a href="' + REPO + '#readme" target="_blank" rel="noopener">GitHub</a>' : '') + '.</p>' +
      '<p class="state-note"></p></div>';
    article.querySelector(".state-note").textContent = reason;
  }

  /* ---------- build ---------- */
  function build(md) {
    var html = marked.parse(md, { gfm: true });
    var clean = DOMPurify.sanitize(html, { ADD_ATTR: ["target", "align"] });
    var tmp = document.createElement("div");
    tmp.innerHTML = clean;

    /* links and images: resolve README-relative paths, open external links in a new tab */
    $$("img[src]", tmp).forEach(function (img) {
      var src = img.getAttribute("src");
      if (isRelative(src)) img.setAttribute("src", README_DIR + src);
      img.setAttribute("loading", "lazy");
    });
    $$("a[href]", tmp).forEach(function (a) {
      var href = a.getAttribute("href");
      if (isRelative(href)) a.setAttribute("href", README_DIR + href);
      /* vyomsat.com and both stations open in the same tab, as one site; every other address opens in a new tab */
      else if (/^https?:/i.test(href) && !/^https:\/\/([\w-]+\.)?vyomsat\.com(\/|$)/i.test(href)) { a.setAttribute("target", "_blank"); a.setAttribute("rel", "noopener"); }
    });

    /* the README's centred header (logo, title, lead, badges) becomes the hero */
    var firstH2 = tmp.querySelector("h2");
    var intro = [];
    for (var n = tmp.firstChild; n && n !== firstH2; n = n.nextSibling) intro.push(n);
    var leadDone = false;
    intro.forEach(function (node) {
      if (node.nodeType !== 1) { node.remove(); return; }
      if (node.matches("h1")) { node.remove(); return; }
      if (node.querySelector && node.querySelector('img[src*="shields.io"]')) {
        document.getElementById("heroBadges").appendChild(node);
        return;
      }
      if (node.matches("p") && !node.querySelector("img") && !leadDone) {
        var lead = document.getElementById("heroLead");
        lead.innerHTML = "";
        var p = document.createElement("p");
        p.textContent = node.textContent.replace(/\s+/g, " ").trim();
        lead.appendChild(p);
        leadDone = true;
        node.remove();
        return;
      }
      node.remove(); /* logo block: the page header already shows it */
    });

    /* the README's own "Contents" list is replaced by the sidebar */
    var slug = slugger();
    $$("h1,h2,h3,h4,h5,h6", tmp).forEach(function (h) { h.id = slug(h.textContent); });
    var contents = tmp.querySelector("h2#contents");
    if (contents) {
      var el = contents.nextElementSibling;
      while (el && el.tagName !== "H2") { var nx = el.nextElementSibling; el.remove(); el = nx; }
      contents.remove();
    }

    /* heading anchors */
    $$("h2,h3,h4", tmp).forEach(function (h) {
      h.setAttribute("data-label", h.textContent.replace(/\s+/g, " ").trim());
      var a = document.createElement("a");
      a.className = "anchor"; a.href = "#" + h.id; a.setAttribute("aria-label", "Link to this section"); a.textContent = "#";
      h.appendChild(a);
    });

    /* GitHub alerts: > [!NOTE], [!TIP], [!IMPORTANT], [!WARNING], [!CAUTION] */
    var ALERT = { note: ["Note", "i-info"], tip: ["Tip", "i-bulb"], important: ["Important", "i-info"], warning: ["Warning", "i-alert"], caution: ["Caution", "i-alert"] };
    $$("blockquote", tmp).forEach(function (bq) {
      var p = bq.querySelector("p");
      var m = p && p.innerHTML.match(/^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(<br>)?\s*/i);
      if (!m) return;
      var kind = m[1].toLowerCase();
      p.innerHTML = p.innerHTML.slice(m[0].length);
      if (!p.textContent.trim()) p.remove();
      var box = document.createElement("div");
      box.className = "callout callout-" + kind;
      box.setAttribute("role", "note");
      box.innerHTML = '<div class="callout-title">' + svgIcon(ALERT[kind][1]) + ALERT[kind][0] + "</div>";
      while (bq.firstChild) box.appendChild(bq.firstChild);
      bq.replaceWith(box);
    });

    /* code blocks: mermaid diagrams, syntax colour, language label and copy button */
    $$("pre > code", tmp).forEach(function (code) {
      var pre = code.parentNode;
      var lang = ((code.className.match(/language-([\w-]+)/) || [])[1] || "").toLowerCase();
      if (lang === "mermaid") {
        var fig = document.createElement("figure");
        fig.className = "diagram";
        var d = document.createElement("div");
        d.className = "mermaid";
        d.dataset.src = code.textContent;
        d.textContent = code.textContent;
        fig.appendChild(d);
        pre.replaceWith(fig);
        return;
      }
      if (window.hljs && lang && lang !== "text" && hljs.getLanguage(lang)) {
        try { code.innerHTML = hljs.highlight(code.textContent, { language: lang, ignoreIllegals: true }).value; } catch (e) { /* plain text */ }
      }
      var box = document.createElement("div");
      box.className = "code-block";
      box.innerHTML = '<div class="code-head"><span class="code-lang">' + (lang || "code") + '</span>' +
        '<button class="copy-btn" type="button" aria-label="Copy code"><i class="ph ph-copy" aria-hidden="true"></i><span>Copy</span></button></div>';
      pre.replaceWith(box);
      box.appendChild(pre);
    });

    /* tables scroll sideways on small screens */
    $$("table", tmp).forEach(function (t) {
      var w = document.createElement("div");
      w.className = "table-wrap";
      t.replaceWith(w); w.appendChild(t);
    });

    /* ordered lists read as numbered steps; keep a list's own starting number */
    $$("ol[start]", tmp).forEach(function (ol) {
      var start = parseInt(ol.getAttribute("start"), 10);
      if (start > 1) ol.style.counterReset = "step " + (start - 1);
    });

    /* every h2 and what follows it becomes a numbered section panel */
    $$("h2", tmp).forEach(function (h, i) {
      var num = (i < 9 ? "0" : "") + (i + 1);
      var sec = document.createElement("section");
      sec.className = "doc-sec";
      if (h.id === "key-features") sec.className += " is-features";
      h.setAttribute("data-num", num);
      var tile = document.createElement("span");
      tile.className = "sec-num"; tile.setAttribute("aria-hidden", "true"); tile.textContent = num;
      h.insertBefore(tile, h.firstChild);
      h.parentNode.insertBefore(sec, h);
      var node = h;
      while (node) {
        var next = node.nextSibling;
        sec.appendChild(node);
        node = next;
        if (node && node.nodeType === 1 && node.tagName === "H2") break;
      }
    });

    /* diagrams are captioned with the heading they sit under */
    $$(".diagram", tmp).forEach(function (fig, i) {
      var head = fig.previousElementSibling;
      while (head && !/^H[23]$/.test(head.tagName)) head = head.previousElementSibling;
      var cap = document.createElement("figcaption");
      cap.innerHTML = '<b></b><span></span>';
      cap.firstChild.textContent = "Figure " + (i + 1);
      cap.lastChild.textContent = head ? head.getAttribute("data-label") : "Diagram";
      fig.appendChild(cap);
    });

    article.innerHTML = "";
    while (tmp.firstChild) article.appendChild(tmp.firstChild);
    article.setAttribute("aria-busy", "false");

    buildToc();
    initCopy();
    loadMermaid();
    jumpToHash();
  }

  /* open on the section named in the address; called again once diagrams have drawn and moved the content */
  var hashPending = !!location.hash;
  ["wheel", "touchstart", "keydown"].forEach(function (ev) {
    window.addEventListener(ev, function () { hashPending = false; }, { once: true, passive: true });
  });
  function jumpToHash() {
    if (!hashPending) return;
    var target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (target) target.scrollIntoView();
  }

  /* ---------- contents sidebar with scroll highlight ---------- */
  var heads = [], links = [], secItems = [], tocCount = null, tocBar = null;
  function buildToc() {
    var desk = document.getElementById("tocList"), mob = document.getElementById("tocListMobile");
    /* sidebar header: title, position count and a reading progress bar */
    var title = document.querySelector(".toc .toc-title");
    if (title && !title.parentNode.classList.contains("toc-head")) {
      var head = document.createElement("div");
      head.className = "toc-head";
      title.parentNode.insertBefore(head, title);
      head.appendChild(title);
      tocCount = document.createElement("span"); tocCount.className = "toc-count"; head.appendChild(tocCount);
      var prog = document.createElement("div"); prog.className = "toc-progress"; prog.setAttribute("aria-hidden", "true");
      tocBar = document.createElement("span"); prog.appendChild(tocBar); head.appendChild(prog);
    }
    heads = $$("h2,h3", article);
    var parents = [null, null];
    heads.forEach(function (h) {
      var label = h.getAttribute("data-label") || h.textContent.trim();
      [desk, mob].forEach(function (list, k) {
        if (!list) return;
        var li = document.createElement("li");
        var a = document.createElement("a");
        a.href = "#" + h.id;
        if (h.tagName === "H2") {
          li.className = "sec";
          a.innerHTML = '<span class="n"></span><span class="t"></span>';
          a.firstChild.textContent = h.getAttribute("data-num") || "";
          a.lastChild.textContent = label;
          li.appendChild(a);
          var wrap = document.createElement("div"); wrap.className = "subs-wrap";
          var subs = document.createElement("ol"); subs.className = "subs";
          wrap.appendChild(subs); li.appendChild(wrap);
          list.appendChild(li);
          parents[k] = li;
          if (k === 0) secItems.push(li);
        } else {
          li.className = "sub";
          a.textContent = label;
          li.appendChild(a);
          (parents[k] ? parents[k].querySelector(".subs") : list).appendChild(li);
        }
        if (k === 0) links.push(a);
        else a.addEventListener("click", function () { document.querySelector(".toc-mobile").removeAttribute("open"); });
      });
    });
    $$(".toc li.sec, .toc-mobile li.sec").forEach(function (li) {
      if (!li.querySelector(".subs li")) li.querySelector(".subs-wrap").remove();
      else li.classList.add("has-subs");
    });
    onScroll();
  }
  var toTop = document.querySelector(".to-top"), bar = toTop.querySelector(".bar"), ticking = false;
  function onScroll() {
    ticking = false;
    var y = window.scrollY, max = document.documentElement.scrollHeight - window.innerHeight;
    header.classList.toggle("is-scrolled", y > 20);
    toTop.classList.toggle("show", y > 600);
    bar.style.strokeDashoffset = String(157 - 157 * (max > 0 ? Math.min(y / max, 1) : 0));
    if (!heads.length) return;
    var line = header.offsetHeight + 40, cur = -1;
    for (var i = 0; i < heads.length; i++) { if (heads[i].getBoundingClientRect().top <= line) cur = i; else break; }
    if (max - y < 4) cur = heads.length - 1;
    links.forEach(function (a, k) { a.classList.toggle("active", k === cur); });
    var act = links[cur], openSec = act ? act.closest("li.sec") : null, si = secItems.indexOf(openSec);
    secItems.forEach(function (li, k) { li.classList.toggle("open", k === si); li.classList.toggle("done", si > -1 && k < si); });
    if (tocCount) {
      var total = secItems.length, pad = function (n) { return (n < 10 ? "0" : "") + n; };
      tocCount.textContent = si > -1 ? pad(si + 1) + " / " + pad(total) : total + " sections";
    }
    if (tocBar) {
      var ar = article.getBoundingClientRect(), span = ar.height - (window.innerHeight - line);
      tocBar.style.width = (span > 0 ? Math.min(Math.max((line - ar.top) / span, 0), 1) * 100 : 0).toFixed(1) + "%";
    }
    if (act) {
      var box = act.closest(".toc"), r = act.getBoundingClientRect(), br = box.getBoundingClientRect();
      if (r.top < br.top + 40 || r.bottom > br.bottom - 40) box.scrollTop += r.top - br.top - br.height / 2;
    }
  }
  window.addEventListener("scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  window.addEventListener("resize", onScroll);
  toTop.addEventListener("click", function () { window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" }); });
  onScroll();

  /* ---------- copy buttons ---------- */
  function initCopy() {
    $$(".copy-btn", article).forEach(function (btn) {
      btn.addEventListener("click", function () {
        var text = btn.closest(".code-block").querySelector("pre").innerText.replace(/\n$/, "");
        var done = function () {
          btn.classList.add("copied"); btn.innerHTML = '<i class="ph ph-check" aria-hidden="true"></i><span>Copied</span>';
          setTimeout(function () { btn.classList.remove("copied"); btn.innerHTML = '<i class="ph ph-copy" aria-hidden="true"></i><span>Copy</span>'; }, 1600);
        };
        if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback);
        else fallback();
        function fallback() {
          var ta = document.createElement("textarea");
          ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
          document.body.appendChild(ta); ta.select();
          try { document.execCommand("copy"); done(); } catch (e) { /* nothing to do */ }
          ta.remove();
        }
      });
    });
  }

  /* ---------- mermaid diagrams (loaded only when the README has one) ---------- */
  var mermaidReady = false;
  function loadMermaid() {
    if (!article.querySelector(".mermaid")) return;
    var s = document.createElement("script");
    s.src = MERMAID.src; s.integrity = MERMAID.sri; s.crossOrigin = "anonymous"; s.async = true;
    s.onload = function () { mermaidReady = true; renderDiagrams(); };
    document.head.appendChild(s);
  }
  function renderDiagrams() {
    if (!mermaidReady || !window.mermaid) return;
    var light = doc.getAttribute("data-theme") === "light";
    window.mermaid.initialize({
      startOnLoad: false, securityLevel: "strict", theme: "base",
      fontFamily: '"Instrument Sans", system-ui, sans-serif',
      flowchart: { curve: "basis", padding: 14, nodeSpacing: 40, rankSpacing: 46 },
      themeVariables: light ? {
        background: "transparent", fontSize: "14px",
        primaryColor: "#FFFFFF", primaryTextColor: "#0A1628", primaryBorderColor: "#1C8FD6",
        secondaryColor: "#F7F8FA", tertiaryColor: "#EEF1F5", lineColor: "#7A8899", textColor: "#26374D",
        clusterBkg: "#F7F8FA", clusterBorder: "#E2E7EE", edgeLabelBackground: "#FFFFFF"
      } : {
        background: "transparent", fontSize: "14px",
        primaryColor: "#141A23", primaryTextColor: "#E2E7ED", primaryBorderColor: "#2E9BE0",
        secondaryColor: "#1C222B", tertiaryColor: "#161B22", lineColor: "#7D8A99", textColor: "#BDC6D0",
        clusterBkg: "#161B22", clusterBorder: "#30363D", edgeLabelBackground: "#1C222B"
      }
    });
    var nodes = $$(".mermaid", article);
    nodes.forEach(function (n) { n.removeAttribute("data-processed"); n.textContent = n.dataset.src; });
    window.mermaid.run({ nodes: nodes })
      .then(function () { jumpToHash(); hashPending = false; })
      .catch(function () { hashPending = false; /* leaves the diagram source visible */ });
  }

  /* ---------- starfield behind the page (dark theme only), as on vyomsat.com ---------- */
  function initStarfield() {
    var sky = document.getElementById("sky");
    if (!sky || !sky.getContext) return;
    var ctx = sky.getContext("2d"), stars = [], W = 0, H = 0, t0 = 0, raf = 0, shooting = null;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    function size() {
      W = window.innerWidth; H = window.innerHeight;
      sky.width = W * dpr; sky.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var count = Math.round(W * H / 5200);
      stars = [];
      for (var i = 0; i < count; i++) {
        var hue = Math.random();
        stars.push({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.15 + 0.2, a: Math.random() * 0.6 + 0.25,
          tw: Math.random() * 0.02 + 0.004, ph: Math.random() * 6.28, z: Math.random() * 0.6 + 0.2,
          c: hue > 0.93 ? "255,170,110" : hue > 0.84 ? "140,205,255" : "235,242,250" });
      }
    }
    function frame(t) {
      raf = requestAnimationFrame(frame);
      if (doc.getAttribute("data-theme") === "light") { ctx.clearRect(0, 0, W, H); return; }
      if (t - t0 < 33) return; /* about 30 fps is plenty for twinkling */
      t0 = t;
      ctx.clearRect(0, 0, W, H);
      var sy = window.scrollY || 0;
      for (var i = 0; i < stars.length; i++) {
        var st = stars[i]; st.ph += st.tw;
        var y = (st.y - sy * st.z * 0.15) % H; if (y < 0) y += H;
        ctx.globalAlpha = st.a * (0.65 + 0.35 * Math.sin(st.ph));
        ctx.fillStyle = "rgb(" + st.c + ")";
        ctx.beginPath(); ctx.arc(st.x, y, st.r, 0, 6.283); ctx.fill();
      }
      if (!shooting && Math.random() < 0.004) shooting = { x: Math.random() * W * 0.8 + W * 0.2, y: Math.random() * H * 0.4, l: 0 };
      if (shooting) {
        shooting.l += 14;
        var g = ctx.createLinearGradient(shooting.x, shooting.y, shooting.x - 120, shooting.y + 50);
        g.addColorStop(0, "rgba(255,255,255,.85)"); g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.globalAlpha = Math.max(0, 1 - shooting.l / 420); ctx.strokeStyle = g; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(shooting.x - shooting.l, shooting.y + shooting.l * 0.42);
        ctx.lineTo(shooting.x - shooting.l - 120, shooting.y + shooting.l * 0.42 + 50); ctx.stroke();
        if (shooting.l > 420) shooting = null;
      }
      ctx.globalAlpha = 1;
    }
    size(); window.addEventListener("resize", size);
    if (reduce) { frame(100); cancelAnimationFrame(raf); } else raf = requestAnimationFrame(frame);
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) cancelAnimationFrame(raf); else if (!reduce) raf = requestAnimationFrame(frame);
    });
  }

  /* ---------- go ---------- */
  $$("[data-year]").forEach(function (el) { el.textContent = new Date().getFullYear(); });
  initStarfield();
  setTheme(doc.getAttribute("data-theme") === "light" ? "light" : "dark");
  if (!window.marked || !window.DOMPurify) { failed("The Markdown renderer did not load. Check the internet connection."); return; }
  fetch(SOURCE, { cache: "no-cache" })
    .then(function (r) { if (!r.ok) throw new Error("README request returned " + r.status); return r.text(); })
    .then(function (md) {
      if (/^\s*<!doctype html/i.test(md)) throw new Error("The server returned a web page instead of README.md");
      build(md);
    })
    .catch(function (e) { failed(e.message || String(e)); });
})();
