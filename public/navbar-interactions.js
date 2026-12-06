(() => {
  const lastScrollByTarget = new WeakMap();
  let lastUrl = location.href;
  let lastTouchY = null;
  let lockedScrollY = 0;
  let scrollLocked = false;
  let originalBodyStyles;
  let originalRootOverflow;

  const getPageScrollY = () =>
    Math.max(
      window.scrollY ||
        window.pageYOffset ||
        document.documentElement.scrollTop ||
        document.body.scrollTop ||
        (document.scrollingElement && document.scrollingElement.scrollTop) ||
        0,
      0,
    );

  const getScrollTarget = (target) => {
    if (
      target instanceof HTMLElement &&
      target !== document.documentElement &&
      target !== document.body
    ) {
      return target;
    }

    return document;
  };

  const getScrollY = (target) =>
    target instanceof HTMLElement ? Math.max(target.scrollTop, 0) : getPageScrollY();

  const setNavbarHidden = (hidden) => {
    const navbar = document.querySelector("[data-navbar-shell]");
    if (navbar) {
      navbar.dataset.hidden = String(hidden && !navbar.contains(document.activeElement));
    }
  };

  const syncPageScrollLock = () => {
    const menu = document.querySelector("[data-mobile-menu][open]");
    const shouldLock = Boolean(menu && getComputedStyle(menu).display !== "none");
    if (shouldLock === scrollLocked) return;

    const body = document.body;
    const root = document.documentElement;

    if (shouldLock) {
      lockedScrollY = getPageScrollY();
      originalBodyStyles = {
        position: body.style.position,
        top: body.style.top,
        left: body.style.left,
        right: body.style.right,
        width: body.style.width,
        overflow: body.style.overflow,
      };
      originalRootOverflow = root.style.overflow;
      body.style.position = "fixed";
      body.style.top = `-${lockedScrollY}px`;
      body.style.left = "0";
      body.style.right = "0";
      body.style.width = "100%";
      body.style.overflow = "hidden";
      root.style.overflow = "hidden";
      scrollLocked = true;
      return;
    }

    body.style.position = originalBodyStyles.position;
    body.style.top = originalBodyStyles.top;
    body.style.left = originalBodyStyles.left;
    body.style.right = originalBodyStyles.right;
    body.style.width = originalBodyStyles.width;
    body.style.overflow = originalBodyStyles.overflow;
    root.style.overflow = originalRootOverflow;
    scrollLocked = false;
    window.scrollTo(0, lockedScrollY);
  };

  const onScroll = (event) => {
    if (document.querySelector("[data-mobile-menu][open]")) return;

    // A scroll that lands on a new URL is the page changing, not the visitor
    // scrolling: Back restoring their place, or a link like /#faq jumping down.
    // Show the bar and measure from where the page landed, instead of reading
    // the jump as a scroll down.
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      const y = getPageScrollY();
      lastScrollByTarget.set(document, { previousY: y, anchorY: y, direction: 0 });
      setNavbarHidden(false);
      return;
    }

    const target = getScrollTarget(event.target);
    const y = getScrollY(target);
    let state = lastScrollByTarget.get(target);
    if (!state) {
      state = { previousY: y, anchorY: y, direction: 0 };
      lastScrollByTarget.set(target, state);
    }
    const direction = Math.sign(y - state.previousY);
    // Accumulate small steps, restarting the threshold when direction changes.
    // A duplicate event from the other scroll listener must not reset it.
    if (direction && direction !== state.direction) {
      state.anchorY = state.previousY;
    }
    state.previousY = y;
    if (direction) state.direction = direction;

    // Scrolling down tucks the bar away; it only comes back at the top
    // (or from hovering the top edge, keyboard focus, or a page change).
    if (y <= 64) {
      setNavbarHidden(false);
      state.anchorY = y;
    } else if (direction > 0 && Math.abs(y - state.anchorY) >= 8) {
      setNavbarHidden(true);
      state.anchorY = y;
    }
  };

  const onMouseMove = (event) => {
    if (event.clientY <= 50) {
      setNavbarHidden(false);
    } else if (getPageScrollY() > 64 && lastScrollByTarget.get(document)?.direction > 0) {
      setNavbarHidden(true);
    }
  };

  const onTouchStart = (event) => {
    lastTouchY = event.touches.length === 1 ? event.touches[0].clientY : null;
  };

  const onTouchMove = (event) => {
    if (event.touches.length !== 1 || lastTouchY === null) return;

    const touchY = event.touches[0].clientY;
    const delta = touchY - lastTouchY;

    if (Math.abs(delta) <= 8) return;

    const target = event.target;
    const drawer =
      target instanceof Element && target.closest("[data-mobile-page-navigation]");
    if (document.querySelector("[data-mobile-menu][open]")) {
      if (!drawer) {
        event.preventDefault();
      } else {
        const atTop = drawer.scrollTop <= 0;
        const atBottom =
          drawer.scrollTop + drawer.clientHeight >= drawer.scrollHeight - 1;
        if ((atTop && delta > 0) || (atBottom && delta < 0)) {
          event.preventDefault();
        }
      }
      lastTouchY = touchY;
      return;
    }

    // Only a swipe that scrolls down hides it, and not near the top (or on a
    // page too short to scroll), where no scroll event follows to bring it back.
    if (delta < 0 && getPageScrollY() > 64 && !(target instanceof Element && target.closest("[data-mobile-page-navigation]"))) {
      setNavbarHidden(true);
    }
    lastTouchY = touchY;
  };

  const onTouchEnd = () => {
    lastTouchY = null;
  };

  const closeMenuFor = (target) => {
    if (!(target instanceof Element)) return;
    const details = target.closest("details");
    if (details) {
      details.open = false;
      syncPageScrollLock();
    }
  };

  // The id a #hash points at. A broken escape (#%E0%A4, #%) makes decodeURIComponent throw, so
  // fall back to the raw text rather than letting the error escape the click handler.
  const decodeHash = (hash) => {
    try {
      return decodeURIComponent(hash);
    } catch {
      return hash;
    }
  };

  // Next.js treats a link to the URL you're already on as a no-op, so once the address ends in
  // #top a second click on Home (or on a section whose #hash is already in the address) went
  // nowhere. Scroll there ourselves. Runs after the mobile menu has closed and restored the page.
  const scrollToSameHash = (event) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest("a[href*='#']");
    if (!link || (link.target && link.target !== "_self")) return;

    const url = new URL(link.href, location.href);
    const here = new URL(location.href);
    if (url.origin !== here.origin || url.pathname !== here.pathname || url.search !== here.search) return;
    if (!url.hash || url.hash !== here.hash) return;

    const section = document.getElementById(decodeHash(url.hash.slice(1)));
    if (!section) return;
    event.preventDefault();
    section.scrollIntoView();
  };

  document.addEventListener("toggle", syncPageScrollLock, true);
  window.addEventListener("resize", syncPageScrollLock, { passive: true });
  window.addEventListener("scroll", onScroll, { passive: true });
  document.addEventListener("scroll", onScroll, { capture: true, passive: true });
  document.addEventListener("mousemove", onMouseMove, { passive: true });
  document.addEventListener("focusin", (event) => {
    if (event.target instanceof Element && event.target.closest("[data-navbar-shell]")) {
      setNavbarHidden(false);
    }
  });
  document.addEventListener(
    "touchstart",
    onTouchStart,
    { capture: true, passive: true },
  );
  document.addEventListener(
    "touchmove",
    onTouchMove,
    { capture: true, passive: false },
  );
  document.addEventListener("touchend", onTouchEnd, { capture: true, passive: true });
  document.addEventListener("touchcancel", onTouchEnd, { capture: true, passive: true });
  document.addEventListener(
    "click",
    (event) => {
      if (!(event.target instanceof Element)) return;
      if (event.target.closest("[data-mobile-menu] > summary")) {
        window.setTimeout(syncPageScrollLock, 0);
      }
      if (event.target.closest("[data-mobile-nav-close], [data-mobile-page-navigation] a")) {
        closeMenuFor(event.target);
      }
      scrollToSameHash(event);
    },
    true,
  );
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      document.querySelectorAll("details[open]").forEach((details) => {
        if (details.querySelector("[data-mobile-page-navigation]")) details.open = false;
      });
      syncPageScrollLock();
    }
  });

  const initialY = getPageScrollY();
  lastScrollByTarget.set(document, { previousY: initialY, anchorY: initialY, direction: 0 });
})();
