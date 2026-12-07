/*
 * VyomSat Alpha Ground Station: header menus and mobile drawer
 * Shared by the Basic and Advanced editions. Keep both copies identical.
 * The two functions below are copied from vyomsat.com static/js/main.js (v69), so the header and drawer
 * behave as they do there. Classic script, loaded after Bootstrap and before docs.js.
 */
(function () {
  "use strict";

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* ---------- desktop menus open on hover ---------- */
  function initHoverMenus() {
    var hoverMQ = window.matchMedia ? window.matchMedia("(hover: hover) and (pointer: fine) and (min-width: 1200px)") : null;
    if (!window.bootstrap || !hoverMQ) return;
    var items = $$(".site-header .nav-item.dropdown");
    items.forEach(function (item) {
      var toggle = $(".dropdown-toggle", item);
      if (!toggle) return;
      var dd = bootstrap.Dropdown.getOrCreateInstance(toggle);
      var timer = null;
      item.addEventListener("mouseenter", function () {
        if (!hoverMQ.matches) return;
        clearTimeout(timer);
        items.forEach(function (other) {
          var t = $(".dropdown-toggle.show", other);
          if (t && t !== toggle) bootstrap.Dropdown.getOrCreateInstance(t).hide();
        });
        if (!toggle.classList.contains("show")) {
          var had = document.activeElement === toggle;
          dd.show();
          if (!had) toggle.blur(); /* opened by the pointer: no keyboard focus ring */
        }
      });
      item.addEventListener("mouseleave", function () {
        if (!hoverMQ.matches) return;
        clearTimeout(timer);
        timer = setTimeout(function () { dd.hide(); }, 200);
      });
    });
    /* a click on a menu that hover already opened keeps it open.
       Bootstrap listens in the capture phase on document, so stop the click at window. */
    window.addEventListener("click", function (ev) {
      if (!hoverMQ.matches || !ev.target.closest) return;
      var t = ev.target.closest(".site-header .nav-item.dropdown > .dropdown-toggle");
      if (t && t.classList.contains("show") && t.matches(":hover")) { ev.preventDefault(); ev.stopPropagation(); }
    }, true);
  }

  /* ---------- mobile drawer ---------- */
  function initDrawer() {
    var drawer = document.getElementById("drawer");
    var scrim = $(".drawer-scrim");
    var opener = $("[data-drawer-open]");
    if (!drawer || !scrim) return;
    function open() {
      scrim.hidden = false; drawer.removeAttribute("inert"); drawer.setAttribute("aria-hidden", "false");
      requestAnimationFrame(function () { drawer.classList.add("open"); scrim.classList.add("show"); });
      if (opener) opener.setAttribute("aria-expanded", "true");
      document.body.style.overflow = "hidden";
      var f = $("button, a", drawer); if (f) f.focus();
    }
    function close() {
      if (!drawer.classList.contains("open")) return;
      drawer.classList.remove("open"); scrim.classList.remove("show");
      drawer.setAttribute("aria-hidden", "true"); drawer.setAttribute("inert", "");
      if (opener) { opener.setAttribute("aria-expanded", "false"); opener.focus(); }
      document.body.style.overflow = "";
      setTimeout(function () { scrim.hidden = true; }, 380);
    }
    if (opener) opener.addEventListener("click", open);
    $$("[data-drawer-close]").forEach(function (b) { b.addEventListener("click", close); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });
    $$(".dr-sub-toggle").forEach(function (b) {
      b.addEventListener("click", function () {
        var isOpen = b.getAttribute("aria-expanded") === "true";
        b.setAttribute("aria-expanded", isOpen ? "false" : "true");
        b.nextElementSibling.classList.toggle("open", !isOpen);
      });
    });
    $$("a[href^='#']", drawer).forEach(function (a) { a.addEventListener("click", close); });
  }

  initHoverMenus();
  initDrawer();
})();
