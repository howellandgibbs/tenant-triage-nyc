// ============================================
// SITE NAV
//
// Wide screens: each group button opens its dropdown (one at a time), and
// Escape or a click elsewhere closes it.
// Under 1100px: the Menu button opens the nav as a drawer. Focus moves into
// the drawer and stays there until it closes; Escape, the Close button, the
// backdrop, or following a link closes it.
//
// Markup comes from scripts/apply_nav.py. Styles are in nav.css. Without this
// script the nav still works: see the html:not(.nav-js) rules there.
// ============================================
(function () {
  var nav = document.getElementById('site-nav');
  var toggle = document.querySelector('.nav-toggle');
  if (!nav || !toggle) return;

  var root = document.documentElement;
  var closeBtn = nav.querySelector('.nav-close');
  var groups = Array.prototype.slice.call(nav.querySelectorAll('.nav-group-btn'));
  var narrow = window.matchMedia('(max-width: 1099px)');
  var backdrop = document.createElement('div');
  backdrop.className = 'nav-backdrop';
  document.body.appendChild(backdrop);

  root.classList.add('nav-js');
  toggle.hidden = false;

  function setGroup(btn, open) { btn.setAttribute('aria-expanded', open ? 'true' : 'false'); }
  function closeGroups(except) {
    groups.forEach(function (btn) { if (btn !== except) setGroup(btn, false); });
  }
  function drawerOpen() { return root.classList.contains('nav-open'); }

  function openDrawer() {
    root.classList.add('nav-open');
    toggle.setAttribute('aria-expanded', 'true');
    closeBtn.focus();
  }
  function closeDrawer(returnFocus) {
    if (!drawerOpen()) return;
    root.classList.remove('nav-open');
    toggle.setAttribute('aria-expanded', 'false');
    if (returnFocus) toggle.focus();
  }

  // In the drawer the group holding the current page starts open and the
  // rest start closed, so the three headings fit on one screen. On wide
  // screens every dropdown starts closed.
  function applyMode() {
    closeDrawer(false);
    groups.forEach(function (btn) {
      setGroup(btn, narrow.matches && btn.parentNode.classList.contains('has-current'));
    });
    if (narrow.matches) {
      nav.setAttribute('role', 'dialog');
      nav.setAttribute('aria-modal', 'true');
      nav.setAttribute('aria-label', 'Menu');
    } else {
      nav.removeAttribute('role');
      nav.removeAttribute('aria-modal');
      nav.setAttribute('aria-label', 'Main');
    }
  }
  applyMode();
  if (narrow.addEventListener) narrow.addEventListener('change', applyMode);
  else narrow.addListener(applyMode);

  groups.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var open = btn.getAttribute('aria-expanded') !== 'true';
      if (!narrow.matches) closeGroups(btn);
      setGroup(btn, open);
    });
  });

  toggle.addEventListener('click', function () { drawerOpen() ? closeDrawer(true) : openDrawer(); });
  closeBtn.addEventListener('click', function () { closeDrawer(true); });
  backdrop.addEventListener('click', function () { closeDrawer(true); });
  nav.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('a')) closeDrawer(false);
  });

  document.addEventListener('click', function (e) {
    if (!narrow.matches && !nav.contains(e.target)) closeGroups(null);
  });
  // Tabbing out of an open dropdown closes it
  nav.addEventListener('focusout', function (e) {
    if (narrow.matches) return;
    var group = e.target.closest && e.target.closest('.nav-group');
    if (group && !group.contains(e.relatedTarget)) setGroup(group.querySelector('.nav-group-btn'), false);
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (drawerOpen()) { closeDrawer(true); return; }
      var open = groups.filter(function (btn) { return btn.getAttribute('aria-expanded') === 'true'; })[0];
      if (open && !narrow.matches) { setGroup(open, false); open.focus(); }
      return;
    }
    // Keep Tab inside the open drawer
    if (e.key === 'Tab' && drawerOpen()) {
      var items = Array.prototype.filter.call(nav.querySelectorAll('a[href], button'), function (el) {
        return el.offsetParent !== null;
      });
      if (!items.length) return;
      var first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      else if (!nav.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    }
  });
})();
