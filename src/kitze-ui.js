/**
 * barecn — Zero-React Web Platform UI Runtime
 * Pure HTML + Tailwind v4 + Native <dialog> + Popover API + data-bare-*
 * Zero Shadow DOM, Zero React, Zero Framer Motion, Zero Radix, Zero Vaul.
 * Full backwards-compatible aliases for data-kitze-*, <kitze-*>, and window.kitzeUI.
 */

const MOBILE_MQ = "(max-width: 767.98px)";
const INIT = new WeakSet();
const CTRL = new WeakMap();
const SAVED = new WeakMap();

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const h = (tag, cls, html) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html !== undefined) n.innerHTML = html;
  return n;
};
const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const resolveEl = (x) => (typeof x === "string" ? document.getElementById(x) : x);
const getCtrl = (el) => (el ? CTRL.get(el) || CTRL.get($("dialog", el)) || null : null);
const emitDual = (target, name, detail, bubbles = true) => {
  target.dispatchEvent(new CustomEvent(`bare:${name}`, { bubbles, detail }));
  target.dispatchEvent(new CustomEvent(`kitze:${name}`, { bubbles, detail }));
};
const CLOSE_SEL = "[data-bare-close], [data-kitze-close]";
const MOBILE_TOGGLE_SEL = "[data-bare-mobile-toggle], [data-kitze-mobile-toggle]";
const SEARCH_INPUT_SEL = ".bare-select-search input, .kitze-select-search input";

/* 1. Global Responsive Mode Helper */
const isForcedMobile = () =>
  document.documentElement.dataset.bareForceMobile === "true" ||
  document.documentElement.dataset.kitzeForceMobile === "true";

export const isMobile = () => isForcedMobile() || window.matchMedia(MOBILE_MQ).matches;

function emitMobileChange() {
  const forceMobile = isForcedMobile();
  $$(MOBILE_TOGGLE_SEL).forEach((b) => {
    b.setAttribute("aria-pressed", String(forceMobile));
    b.dataset.active = String(forceMobile);
  });
  emitDual(window, "mobile-mode-change", { forceMobile, isMobile: isMobile() }, false);
}

export function setForceMobile(on) {
  if (on) {
    document.documentElement.dataset.bareForceMobile = "true";
    document.documentElement.dataset.kitzeForceMobile = "true";
  } else {
    delete document.documentElement.dataset.bareForceMobile;
    delete document.documentElement.dataset.kitzeForceMobile;
  }
  emitMobileChange();
}
export const toggleForceMobile = () => setForceMobile(!isForcedMobile());
window.matchMedia(MOBILE_MQ).addEventListener?.("change", emitMobileChange);

/* Shared inline SVGs */
const svg = (inner, w = 14, cls = "") =>
  `<svg${cls ? ` class="${cls}"` : ""} width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
const SVG_CHECK = svg('<path d="M20 6 9 17l-5-5"/>', 16, "bare-select-check");
const SVG_CHEV = svg('<path d="m6 9 6 6 6-6"/>', 14);
const SVG_SEARCH = svg('<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>', 15);
const SVG_X = svg('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>', 14);
const SUN_P = '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>';
const MOON_P = '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>';

/* 2. ResponsiveDrawer / BottomDrawer / SimpleDialog */
function initResponsiveDrawer(dialog, eventTarget = dialog) {
  if (!dialog || dialog.tagName !== "DIALOG" || INIT.has(dialog)) return;
  INIT.add(dialog);
  dialog.classList.add("bare-responsive-drawer");

  const panel = $(".bare-drawer-panel, .kitze-drawer-panel", dialog);
  const body = $(".bare-drawer-body, .kitze-drawer-body", dialog);

  const open = (opts = {}) => {
    if (dialog.open) return;
    if (opts.forceMobile === true) {
      dialog.dataset.forceMobile = "true";
      dialog.dataset.forceMobileTemp = "true";
    } else if (opts.forceMobile === false) {
      delete dialog.dataset.forceMobile;
    }
    delete dialog.dataset.closing;
    dialog.style.setProperty("--drawer-swipe-y", "0px");
    dialog.style.setProperty("--drawer-swipe-progress", "0");
    dialog.showModal();
    emitDual(eventTarget, "open", undefined, true);
  };

  const close = () => {
    if (!dialog.open || dialog.dataset.closing !== undefined) return;
    dialog.dataset.closing = "";
    const finish = () => {
      if (dialog.open) dialog.close();
      delete dialog.dataset.closing;
      if (dialog.dataset.forceMobileTemp === "true") {
        delete dialog.dataset.forceMobile;
        delete dialog.dataset.forceMobileTemp;
      }
      dialog.style.setProperty("--drawer-swipe-y", "0px");
      dialog.style.setProperty("--drawer-swipe-progress", "0");
      emitDual(eventTarget, "close", undefined, true);
    };
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ? finish() : setTimeout(finish, 260);
  };

  const ctrl = { open, close, toggle: (o) => (dialog.open ? close() : open(o)) };
  CTRL.set(dialog, ctrl);
  if (eventTarget !== dialog) CTRL.set(eventTarget, ctrl);

  dialog.addEventListener("click", (e) => {
    if (e.target === dialog || e.target.closest(CLOSE_SEL)) close();
  });
  dialog.addEventListener("cancel", (e) => {
    e.preventDefault();
    close();
  });

  if (panel) {
    let drag = false, y0 = 0, dy = 0, t0 = 0, pid = null;
    const isSheet = () => dialog.dataset.mobileView !== "keep" && (dialog.dataset.forceMobile === "true" || isMobile());

    const end = (dismiss) => {
      if (!drag) return;
      drag = false;
      delete dialog.dataset.swiping;
      if (pid !== null) {
        panel.releasePointerCapture?.(pid);
        pid = null;
      }
      const v = dy / Math.max(1, performance.now() - t0);
      const mh = Math.max(panel.offsetHeight, 240);
      if (dismiss && (dy > mh * 0.3 || (dy > 40 && v > 0.45))) close();
      else {
        dialog.style.setProperty("--drawer-swipe-y", "0px");
        dialog.style.setProperty("--drawer-swipe-progress", "0");
      }
    };

    panel.addEventListener("pointerdown", (e) => {
      if (!isSheet() || e.button > 0) return;
      const onHandle = Boolean(e.target.closest(".bare-drawer-handle-bar, .bare-drawer-header, .kitze-drawer-handle-bar, .kitze-drawer-header"));
      if (!onHandle && body && body.scrollTop > 0) return;
      if (e.target.closest("a, button, input, textarea, select, [role='button']")) return;
      drag = true;
      y0 = e.clientY;
      dy = 0;
      t0 = performance.now();
      pid = e.pointerId;
      dialog.dataset.swiping = "";
      panel.setPointerCapture?.(pid);
    });
    panel.addEventListener("pointermove", (e) => {
      if (!drag || e.pointerId !== pid) return;
      const d = e.clientY - y0;
      if (d < 0 && body && body.scrollTop > 0) return end(false);
      dy = d < 0 ? d * 0.18 : d;
      const p = Math.max(0, Math.min(1, dy / Math.max(panel.offsetHeight, 240)));
      dialog.style.setProperty("--drawer-swipe-y", `${dy}px`);
      dialog.style.setProperty("--drawer-swipe-progress", p.toFixed(3));
    });
    panel.addEventListener("pointerup", () => end(true));
    panel.addEventListener("pointercancel", () => end(false));
  }
}

export function openDialog({
  title = "",
  description = "",
  content = "",
  html,
  footer = null,
  size = "md",
  mobileView = "bottom-drawer",
  forceMobile = false,
  menuMode = false,
  onMount,
  onClose,
} = {}) {
  const dialog = h("dialog");
  dialog.dataset.bareResponsiveDrawer = "";
  dialog.dataset.size = size;
  if (forceMobile) dialog.dataset.forceMobile = "true";
  if (mobileView === "keep") dialog.dataset.mobileView = "keep";

  const panel = h("div", "bare-drawer-panel");
  panel.append(h("div", "bare-drawer-handle-bar", '<div class="bare-drawer-handle"></div>'));

  if (title || description) {
    const hdr = h(
      "div",
      "bare-drawer-header",
      `<div>${title ? `<h3 class="bare-drawer-title">${esc(title)}</h3>` : ""}${
        description ? `<p class="bare-drawer-desc">${esc(description)}</p>` : ""
      }</div><button type="button" class="bare-drawer-close" data-bare-close aria-label="Close">${SVG_X}</button>`
    );
    panel.append(hdr);
  }

  const body = h("div", menuMode ? "bare-drawer-body bare-drawer-menu" : "bare-drawer-body");
  const bodyContent = html ?? content;
  if (typeof bodyContent === "string") body.innerHTML = bodyContent;
  else if (bodyContent instanceof Node) body.append(bodyContent);
  panel.append(body);

  if (footer) {
    const f = h("div", "bare-drawer-footer");
    if (typeof footer === "string") f.innerHTML = footer;
    else if (footer instanceof Node) f.append(footer);
    panel.append(f);
  }

  dialog.append(panel);
  document.body.append(dialog);
  initResponsiveDrawer(dialog);
  const ctrl = CTRL.get(dialog);

  let done = false;
  dialog.addEventListener(
    "bare:close",
    () => {
      if (done) return;
      done = true;
      onClose?.(body, dialog);
      dialog.remove();
    },
    { once: true }
  );

  onMount?.(body, ctrl, dialog);
  ctrl.open();
  return { dialog, body, close: ctrl.close };
}

function openSurfaceAsSheet(owner, surface, opts = {}) {
  const nodes = Array.from(surface.childNodes);
  return openDialog({
    title: opts.title || owner.dataset.title || "",
    forceMobile: true,
    menuMode: opts.menuMode,
    onMount: (body, ctrl) => {
      body.append(...nodes);
      opts.onOpen?.(body, ctrl.close);
    },
    onClose: (body) => {
      $$("[data-confirming='true']", body).forEach(resetConfirmItem);
      surface.append(...Array.from(body.childNodes));
      opts.onClose?.();
    },
  });
}

/* 3. UIAlert: alert / confirm / confirmDelete */
export function kitzeConfirm({
  title = "Are you sure?",
  description = "",
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "default",
  confirmationText = "",
  alertOnly = false,
} = {}) {
  return new Promise((resolve) => {
    let settled = false;
    let inp = null;
    const bodyEl = confirmationText
      ? h(
          "div",
          "space-y-2",
          `<label class="label text-xs text-muted-foreground">Type <code class="font-mono font-semibold text-foreground select-all">${esc(
            confirmationText
          )}</code> to confirm</label><input type="text" class="input" placeholder="${esc(confirmationText)}" autocomplete="off" />`
        )
      : "";
    if (bodyEl) inp = $("input", bodyEl);

    const foot = document.createDocumentFragment();
    let cancelBtn = null;
    if (!alertOnly) {
      cancelBtn = h("button", "btn");
      cancelBtn.type = "button";
      cancelBtn.dataset.variant = "outline";
      cancelBtn.textContent = cancelLabel;
      foot.append(cancelBtn);
    }
    const okBtn = h("button", "btn");
    okBtn.type = "button";
    if (variant === "destructive") okBtn.dataset.variant = "destructive";
    okBtn.textContent = confirmLabel;
    if (confirmationText) okBtn.disabled = true;
    foot.append(okBtn);

    const finish = (val, closeFn) => {
      if (settled) return;
      settled = true;
      closeFn?.();
      resolve(val);
    };

    const { close } = openDialog({
      title,
      description,
      size: "sm",
      content: bodyEl,
      footer: foot,
      onMount: (b) => {
        if (!confirmationText) b.style.display = "none";
      },
      onClose: () => finish(alertOnly ? true : false),
    });

    inp?.addEventListener("input", () => (okBtn.disabled = inp.value !== confirmationText));
    inp?.addEventListener("keydown", (e) => e.key === "Enter" && !okBtn.disabled && okBtn.click());
    cancelBtn?.addEventListener("click", () => finish(false, close));
    okBtn.addEventListener("click", () => !okBtn.disabled && finish(true, close));
    requestAnimationFrame(() => (inp || okBtn).focus());
  });
}

export const kitzeAlert = ({ title = "Notice", description = "", okLabel = "OK" } = {}) =>
  kitzeConfirm({ title, description, confirmLabel: okLabel, alertOnly: true });

export const kitzeConfirmDelete = ({
  title = "Confirm Delete",
  itemName = "",
  description = "",
  confirmLabel = "Delete",
  cancelLabel = "Cancel",
  confirmationText = "",
} = {}) =>
  kitzeConfirm({
    title,
    description:
      description ||
      `Are you sure you want to delete ${itemName ? `"${itemName}"` : "this item"}? This action cannot be undone.`,
    confirmLabel,
    cancelLabel,
    variant: "destructive",
    confirmationText,
  });

/* 4. Anchored positioning & menu helpers */
function placeAnchored(trigger, surface, align = "start", prefSide = "bottom") {
  const r = trigger.getBoundingClientRect();
  const s = surface.getBoundingClientRect();
  const pad = 8;
  let top = prefSide === "top" ? r.top - s.height - 6 : r.bottom + 6;
  let side = prefSide;
  if (side === "bottom" && top + s.height > innerHeight - pad && r.top - s.height - 6 > pad) {
    top = r.top - s.height - 6;
    side = "top";
  } else if (side === "top" && top < pad && r.bottom + s.height + 6 < innerHeight - pad) {
    top = r.bottom + 6;
    side = "bottom";
  }
  let left = align === "end" ? r.right - s.width : align === "center" ? r.left + (r.width - s.width) / 2 : r.left;
  surface.style.position = "fixed";
  surface.style.top = `${Math.max(pad, Math.min(top, innerHeight - s.height - pad))}px`;
  surface.style.left = `${Math.max(pad, Math.min(left, innerWidth - s.width - pad))}px`;
  surface.dataset.side = side;
}

function resetConfirmItem(item) {
  delete item.dataset.confirming;
  const nodes = SAVED.get(item);
  if (nodes) item.replaceChildren(...nodes.map((n) => n.cloneNode(true)));
}

function wireMenu(box, owner, closeFn) {
  const onClick = (e) => {
    if (e.target.closest(CLOSE_SEL)) return closeFn();
    const item = e.target.closest("[data-confirm-inline]");
    if (item) {
      const bypass = e.metaKey || e.ctrlKey;
      if (!bypass && item.dataset.confirming !== "true") {
        e.preventDefault();
        e.stopPropagation();
        if (!SAVED.has(item)) SAVED.set(item, Array.from(item.childNodes).map((n) => n.cloneNode(true)));
        item.dataset.confirming = "true";
        item.textContent = item.dataset.confirmLabel || "Sure? Click again";
        return;
      }
      resetConfirmItem(item);
      const detail = { bypassed: bypass, item };
      if (owner.contains(item)) emitDual(item, "confirmed-delete", detail, true);
      else {
        emitDual(item, "confirmed-delete", detail, false);
        emitDual(owner, "confirmed-delete", detail, true);
      }
      return closeFn();
    }
    if (e.target.closest('[role="menuitem"]')) closeFn();
  };
  const onKey = (e) => {
    const items = $$('[role="menuitem"]:not([disabled])', box);
    if (!items.length) return;
    const i = items.indexOf(document.activeElement);
    const map = { ArrowDown: (i + 1) % items.length, ArrowUp: (i - 1 + items.length) % items.length, Home: 0, End: items.length - 1 };
    if (e.key in map) {
      e.preventDefault();
      items[map[e.key]].focus();
    }
  };
  box.addEventListener("click", onClick);
  box.addEventListener("keydown", onKey);
  return () => {
    box.removeEventListener("click", onClick);
    box.removeEventListener("keydown", onKey);
  };
}

/* 5. ResponsiveDropdownMenu / PickerPopover / SimplePopover */
function initPopover(el) {
  if (!el || INIT.has(el)) return;
  INIT.add(el);
  const trigger = $("[data-popover-trigger]", el);
  const surface = $("[popover]", el);
  if (!trigger || !surface) return;

  surface.classList.add("bare-popover-surface");
  const isDropdown = el.hasAttribute("data-bare-dropdown") || el.hasAttribute("data-kitze-dropdown") || el.tagName === "BARE-DROPDOWN" || el.tagName === "KITZE-DROPDOWN";
  const isPicker = el.hasAttribute("data-bare-picker-popover") || el.hasAttribute("data-kitze-picker-popover");
  const align = el.dataset.align || el.getAttribute("align") || "start";
  const responsive = () =>
    el.dataset.responsive !== "false" && el.dataset.mobileView !== "keep" && (el.dataset.responsive === "true" || isDropdown || isPicker);

  let sheet = null;
  const place = () => placeAnchored(trigger, surface, align);
  const onVP = () => surface.matches(":popover-open") && place();
  const close = () => {
    if (sheet) {
      sheet.close();
      sheet = null;
    } else if (surface.matches(":popover-open")) surface.hidePopover();
  };

  wireMenu(surface, el, () => surface.matches(":popover-open") && surface.hidePopover());

  const open = () => {
    if (responsive() && isMobile()) {
      trigger.setAttribute("aria-expanded", "true");
      let off;
      sheet = openSurfaceAsSheet(el, surface, {
        menuMode: isDropdown,
        onOpen: (body, c) => {
          off = wireMenu(body, el, c);
          $('[role="menuitem"], input, button, a', body)?.focus();
        },
        onClose: () => {
          off?.();
          sheet = null;
          trigger.setAttribute("aria-expanded", "false");
        },
      });
    } else {
      surface.showPopover();
      place();
    }
  };

  trigger.addEventListener("click", (e) => {
    e.stopPropagation();
    sheet || surface.matches(":popover-open") ? close() : open();
  });
  surface.addEventListener("toggle", (e) => {
    const on = e.newState === "open";
    trigger.setAttribute("aria-expanded", String(on));
    if (on) {
      place();
      window.addEventListener("scroll", onVP, true);
      window.addEventListener("resize", onVP);
      $('[role="menuitem"], input, button, a', surface)?.focus();
    } else {
      window.removeEventListener("scroll", onVP, true);
      window.removeEventListener("resize", onVP);
      $$("[data-confirming='true']", surface).forEach(resetConfirmItem);
    }
  });
  CTRL.set(el, { open, close, toggle: () => (sheet || surface.matches(":popover-open") ? close() : open()) });
}

/* 6. ResponsiveContextMenu / SimpleContextMenu */
function initContextMenu(el) {
  if (!el || INIT.has(el)) return;
  INIT.add(el);
  const surface = $("[popover]", el);
  if (!surface) return;
  surface.setAttribute("popover", "manual");
  surface.classList.add("bare-popover-surface");
  const zone = $("[data-context-trigger]", el) || el;
  zone.classList.add("bare-context-zone");

  let sheet = null;
  const onDocDown = (e) => {
    if (!surface.contains(e.target)) close();
  };
  const onDocKey = (e) => {
    if (e.key === "Escape") close();
  };
  const detachDoc = () => {
    document.removeEventListener("pointerdown", onDocDown, true);
    document.removeEventListener("keydown", onDocKey, true);
  };
  const close = () => {
    detachDoc();
    if (sheet) {
      sheet.close();
      sheet = null;
    } else if (surface.matches(":popover-open")) surface.hidePopover();
  };
  wireMenu(surface, el, close);

  const openSheet = () => {
    if (sheet) return;
    let off;
    sheet = openSurfaceAsSheet(el, surface, {
      title: el.dataset.title || "Actions",
      menuMode: true,
      onOpen: (b, c) => (off = wireMenu(b, el, c)),
      onClose: () => {
        off?.();
        sheet = null;
      },
    });
  };

  const openAt = (x, y) => {
    if (el.dataset.responsive !== "false" && isMobile()) return openSheet();
    if (!surface.matches(":popover-open")) surface.showPopover();
    const s = surface.getBoundingClientRect();
    surface.style.position = "fixed";
    surface.style.left = `${Math.max(8, Math.min(x, innerWidth - s.width - 8))}px`;
    surface.style.top = `${Math.max(8, Math.min(y, innerHeight - s.height - 8))}px`;
    $('[role="menuitem"]', surface)?.focus();
    setTimeout(() => {
      if (surface.matches(":popover-open")) {
        document.addEventListener("pointerdown", onDocDown, true);
        document.addEventListener("keydown", onDocKey, true);
      }
    }, 0);
  };

  zone.addEventListener("contextmenu", (e) => {
    if (e.target.closest("[popover]")) return;
    e.preventDefault();
    openAt(e.clientX, e.clientY);
  });

  el.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-context-open]");
    if (!btn) return;
    e.stopPropagation();
    if (el.dataset.responsive !== "false" && isMobile()) openSheet();
    else {
      const r = btn.getBoundingClientRect();
      openAt(r.left, r.bottom + 4);
    }
  });

  let timer = null, x0 = 0, y0 = 0, fired = false;
  const cancel = () => timer && (clearTimeout(timer), (timer = null));
  zone.addEventListener("pointerdown", (e) => {
    if (!isMobile() || e.button > 0 || e.target.closest("[popover], button, a, input")) return;
    fired = false;
    x0 = e.clientX;
    y0 = e.clientY;
    cancel();
    timer = setTimeout(() => {
      timer = null;
      fired = true;
      openSheet();
    }, 450);
  });
  zone.addEventListener("pointermove", (e) => timer && Math.hypot(e.clientX - x0, e.clientY - y0) > 10 && cancel());
  zone.addEventListener("pointerup", cancel);
  zone.addEventListener("pointercancel", cancel);
  zone.addEventListener("click", (e) => fired && ((fired = false), e.preventDefault(), e.stopPropagation()), true);
  surface.addEventListener("toggle", (e) => e.newState !== "open" && $$("[data-confirming='true']", surface).forEach(resetConfirmItem));
  CTRL.set(el, { open: openSheet, close });
}

/* 7. Shared Select & Multi-Select helpers */
function enhanceOptions(surface) {
  $$('[role="option"]', surface).forEach((o) => {
    o.classList.add("bare-select-option");
    if (!$(".bare-select-check, .kitze-select-check", o)) {
      const s = h("span");
      s.style.cssText = "display:inline-flex;align-items:center;gap:.5rem";
      s.append(...Array.from(o.childNodes));
      o.append(s);
      o.insertAdjacentHTML("beforeend", SVG_CHECK);
    }
  });
}

function filterOptions(q, root) {
  const n = q.trim().toLowerCase();
  $$('[role="option"]', root).forEach((o) => {
    const hay = `${o.dataset.label || ""} ${o.textContent} ${o.dataset.value || ""}`.toLowerCase();
    o.hidden = Boolean(n && !hay.includes(n));
  });
}

function ensureSearch(surface, placeholder) {
  let inp = $(SEARCH_INPUT_SEL, surface);
  if (!inp) {
    const w = h("div", "bare-select-search", `${SVG_SEARCH}<input type="text" placeholder="${esc(placeholder)}" aria-label="Filter options" />`);
    surface.prepend(w);
    inp = $("input", w);
  }
  return inp;
}

/* ResponsiveSelect / SimpleSelect ([data-bare-select]) */
function initSelect(el) {
  if (!el || INIT.has(el)) return;
  INIT.add(el);
  const trigger = $("[data-select-trigger]", el);
  const surface = $("[popover]", el);
  if (!trigger || !surface) return;

  surface.classList.add("bare-popover-surface");
  const placeholder = el.dataset.placeholder || "Select an option...";
  const searchInput = el.dataset.searchable === "true" ? ensureSearch(surface, el.dataset.searchPlaceholder || "Search...") : null;
  enhanceOptions(surface);

  let hidden = $('input[type="hidden"]', el);
  if (el.dataset.name && !hidden) {
    hidden = h("input");
    hidden.type = "hidden";
    hidden.name = el.dataset.name;
    el.append(hidden);
  }

  let val = el.dataset.value || "", sheet = null, box = surface;

  const render = () => {
    const opts = $$('[role="option"]', box);
    const sel = opts.find((o) => (o.dataset.value ?? "") === val);
    const lbl = sel ? sel.dataset.label || sel.textContent.trim() : "";
    trigger.innerHTML = lbl
      ? `<span class="truncate">${esc(lbl)}</span>${SVG_CHEV}`
      : `<span class="bare-select-placeholder truncate">${esc(placeholder)}</span>${SVG_CHEV}`;
    opts.forEach((o) => o.setAttribute("aria-selected", String(o === sel)));
    if (hidden) hidden.value = val;
    el.dataset.value = val;
  };

  const close = () => (sheet ? (sheet.close(), (sheet = null)) : surface.matches(":popover-open") && surface.hidePopover());
  const pick = (o) => {
    if (!o || o.disabled) return;
    val = o.dataset.value ?? o.textContent.trim();
    render();
    hidden?.dispatchEvent(new Event("change", { bubbles: true }));
    emitDual(el, "change", { value: val, label: o.dataset.label || o.textContent.trim() }, true);
    close();
  };

  const wire = (r) => {
    const onC = (e) => pick(e.target.closest('[role="option"]'));
    const onI = (e) => e.target.matches(SEARCH_INPUT_SEL) && filterOptions(e.target.value, r);
    const onK = (e) => {
      const vis = $$('[role="option"]:not([hidden]):not([disabled])', r);
      if (!vis.length) return;
      const cur = vis.findIndex((o) => o.dataset.highlighted === "true" || o === document.activeElement);
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const next = e.key === "ArrowDown" ? (cur + 1) % vis.length : (cur - 1 + vis.length) % vis.length;
        vis.forEach((o, i) => (o.dataset.highlighted = String(i === next)));
        if (!e.target.matches("input")) vis[next].focus();
        vis[next].scrollIntoView({ block: "nearest" });
      } else if (e.key === "Enter" && cur >= 0) {
        e.preventDefault();
        pick(vis[cur]);
      }
    };
    r.addEventListener("click", onC);
    r.addEventListener("input", onI);
    r.addEventListener("keydown", onK);
    return () => {
      r.removeEventListener("click", onC);
      r.removeEventListener("input", onI);
      r.removeEventListener("keydown", onK);
    };
  };
  wire(surface);

  const open = () => {
    if (searchInput) searchInput.value = "";
    filterOptions("", surface);
    if (el.dataset.responsive !== "false" && isMobile()) {
      trigger.setAttribute("aria-expanded", "true");
      let off;
      sheet = openSurfaceAsSheet(el, surface, {
        title: el.dataset.title || placeholder,
        menuMode: true,
        onOpen: (b) => {
          box = b;
          off = wire(b);
          $(SEARCH_INPUT_SEL, b)?.focus();
        },
        onClose: () => {
          off?.();
          box = surface;
          sheet = null;
          trigger.setAttribute("aria-expanded", "false");
        },
      });
    } else {
      surface.style.minWidth = `${Math.max(trigger.offsetWidth, 192)}px`;
      surface.showPopover();
      placeAnchored(trigger, surface, el.dataset.align || "start");
      (searchInput || $('[role="option"][aria-selected="true"], [role="option"]', surface))?.focus();
    }
  };

  trigger.addEventListener("click", (e) => (e.stopPropagation(), sheet || surface.matches(":popover-open") ? close() : open()));
  surface.addEventListener("toggle", (e) => trigger.setAttribute("aria-expanded", String(e.newState === "open")));
  render();
  CTRL.set(el, { open, close, getValue: () => val });
}

/* AdvancedSelect / Multi-Select ([data-bare-multi-select]) */
function initMultiSelect(el) {
  if (!el || INIT.has(el)) return;
  INIT.add(el);
  const trigger = $("[data-select-trigger]", el);
  const surface = $("[popover]", el);
  if (!trigger || !surface) return;

  surface.classList.add("bare-popover-surface");
  const placeholder = el.dataset.placeholder || "Select items...";
  const maxBadges = Number(el.dataset.maxBadges || 3);
  const hiddenWrap = h("div");
  hiddenWrap.hidden = true;
  el.append(hiddenWrap);

  ensureSearch(surface, "Search options...");
  if (!$(".bare-multi-footer, .kitze-multi-footer", surface)) {
    surface.append(
      h(
        "div",
        "bare-multi-footer",
        '<div class="flex gap-1.5"><button type="button" class="btn" data-variant="ghost" data-size="xs" data-multi-all>Select all</button><button type="button" class="btn" data-variant="ghost" data-size="xs" data-multi-clear>Clear</button></div><button type="button" class="btn" data-variant="secondary" data-size="xs" data-bare-close>Done</button>'
      )
    );
  }
  enhanceOptions(surface);

  const selected = new Set((el.dataset.value || "").split(",").map((s) => s.trim()).filter(Boolean));
  let box = surface, sheet = null;

  const sync = (emit = false) => {
    const labels = [];
    $$('[role="option"]', box).forEach((o) => {
      const v = o.dataset.value ?? o.textContent.trim();
      const on = selected.has(v);
      o.setAttribute("aria-selected", String(on));
      if (on) labels.push({ v, l: o.dataset.label || o.textContent.trim() });
    });
    hiddenWrap.innerHTML = el.dataset.name
      ? Array.from(selected)
          .map((v) => `<input type="hidden" name="${esc(el.dataset.name)}" value="${esc(v)}" />`)
          .join("")
      : "";
    el.dataset.value = Array.from(selected).join(",");

    const wrap = h("span", "bare-multi-badges");
    if (!labels.length) wrap.innerHTML = `<span class="bare-select-placeholder">${esc(placeholder)}</span>`;
    else {
      labels.slice(0, maxBadges).forEach(({ v, l }) =>
        wrap.append(h("span", "bare-multi-chip", `<span>${esc(l)}</span><button type="button" class="bare-multi-chip-x" data-rm="${esc(v)}" aria-label="Remove ${esc(l)}">×</button>`))
      );
      if (labels.length > maxBadges) wrap.append(h("span", "bare-multi-chip", `+${labels.length - maxBadges} more`));
    }
    trigger.replaceChildren(wrap);
    trigger.insertAdjacentHTML("beforeend", SVG_CHEV);
    if (emit) emitDual(el, "change", { values: Array.from(selected), labels: labels.map((x) => x.l) }, true);
  };

  const close = () => (sheet ? (sheet.close(), (sheet = null)) : surface.matches(":popover-open") && surface.hidePopover());
  const wire = (r) => {
    const onC = (e) => {
      if (e.target.closest(CLOSE_SEL)) return close();
      if (e.target.closest("[data-multi-all]")) {
        $$('[role="option"]:not([hidden]):not([disabled])', r).forEach((o) => selected.add(o.dataset.value ?? o.textContent.trim()));
        return sync(true);
      }
      if (e.target.closest("[data-multi-clear]")) {
        selected.clear();
        return sync(true);
      }
      const o = e.target.closest('[role="option"]');
      if (o && !o.disabled) {
        const v = o.dataset.value ?? o.textContent.trim();
        selected.has(v) ? selected.delete(v) : selected.add(v);
        sync(true);
      }
    };
    const onI = (e) => e.target.matches(SEARCH_INPUT_SEL) && filterOptions(e.target.value, r);
    r.addEventListener("click", onC);
    r.addEventListener("input", onI);
    return () => {
      r.removeEventListener("click", onC);
      r.removeEventListener("input", onI);
    };
  };
  wire(surface);

  const open = () => {
    const inp = $(SEARCH_INPUT_SEL, surface);
    if (inp) inp.value = "";
    filterOptions("", surface);
    if (el.dataset.responsive !== "false" && isMobile()) {
      trigger.setAttribute("aria-expanded", "true");
      let off;
      sheet = openSurfaceAsSheet(el, surface, {
        title: el.dataset.title || placeholder,
        menuMode: true,
        onOpen: (b) => {
          box = b;
          off = wire(b);
          $(SEARCH_INPUT_SEL, b)?.focus();
        },
        onClose: () => {
          off?.();
          box = surface;
          sheet = null;
          trigger.setAttribute("aria-expanded", "false");
        },
      });
    } else {
      surface.style.minWidth = `${Math.max(trigger.offsetWidth, 240)}px`;
      surface.showPopover();
      placeAnchored(trigger, surface, el.dataset.align || "start");
      $(SEARCH_INPUT_SEL, surface)?.focus();
    }
  };

  trigger.addEventListener("click", (e) => {
    const rm = e.target.closest("[data-rm]");
    if (rm) {
      e.stopPropagation();
      selected.delete(rm.dataset.rm);
      return sync(true);
    }
    e.stopPropagation();
    sheet || surface.matches(":popover-open") ? close() : open();
  });
  surface.addEventListener("toggle", (e) => trigger.setAttribute("aria-expanded", String(e.newState === "open")));
  sync(false);
  CTRL.set(el, { open, close, getValues: () => Array.from(selected) });
}

/* 8. SimpleTooltip / ConditionalTooltip / HelpInfoCircle */
let tipEl = null;
const getTip = () => {
  if (!tipEl) {
    tipEl = h("div", "bare-tooltip-surface");
    tipEl.setAttribute("popover", "manual");
    tipEl.setAttribute("role", "tooltip");
    document.body.append(tipEl);
  }
  return tipEl;
};

function initTooltip(el) {
  if (!el || INIT.has(el)) return;
  INIT.add(el);
  const text = () => (el.dataset.tooltipDisabled === "true" ? "" : (el.dataset.bareTooltip || el.dataset.kitzeTooltip || "").trim());
  const side = el.dataset.side || "top";

  const show = () => {
    const t = text();
    if (!t || isMobile()) return;
    const tip = getTip();
    delete tip.dataset.interactive;
    tip.textContent = t;
    if (!tip.matches(":popover-open")) tip.showPopover();
    placeAnchored(el, tip, "center", side);
  };
  const hide = () => tipEl && !tipEl.dataset.interactive && tipEl.matches(":popover-open") && tipEl.hidePopover();

  el.addEventListener("mouseenter", show);
  el.addEventListener("mouseleave", hide);
  el.addEventListener("focusin", show);
  el.addEventListener("focusout", hide);
  el.addEventListener("click", (e) => {
    const t = text();
    if (!t || !isMobile()) return;
    const mv = el.dataset.mobileView || "bottom-drawer";
    if (mv === "keep") return;
    e.preventDefault();
    e.stopPropagation();
    if (mv === "popover") {
      const tip = getTip();
      tip.dataset.interactive = "true";
      tip.textContent = t;
      if (!tip.matches(":popover-open")) tip.showPopover();
      placeAnchored(el, tip, "center", side);
      const off = (ev) => {
        if (!tip.contains(ev.target) && !el.contains(ev.target)) {
          tip.matches(":popover-open") && tip.hidePopover();
          delete tip.dataset.interactive;
          document.removeEventListener("pointerdown", off, true);
        }
      };
      document.addEventListener("pointerdown", off, true);
    } else {
      openDialog({ title: el.dataset.title || "Info", html: `<p class="text-sm leading-relaxed">${esc(t)}</p>`, forceMobile: true, size: "sm" });
    }
  });
}

/* 9. ResponsiveSegmentedControl / SegmentedControl */
function initSegmentedControl(el) {
  if (!el || INIT.has(el)) return;
  INIT.add(el);
  if (!el.getAttribute("role")) el.setAttribute("role", "tablist");
  if (!$(":scope > .bare-seg-indicator, :scope > .kitze-seg-indicator", el)) {
    const ind = h("span", "bare-seg-indicator");
    ind.setAttribute("aria-hidden", "true");
    el.prepend(ind);
  }

  const mobSel = el.dataset.mobileSelect === "true";
  const mobBtn = mobSel ? h("button", "bare-seg-mobile-trigger") : null;
  if (mobBtn) {
    mobBtn.type = "button";
    mobBtn.setAttribute("aria-haspopup", "listbox");
    el.append(mobBtn);
  }

  const tabs = () => $$(":scope > [role='tab']", el);
  const pos = (t) => {
    if (!t || el.dataset.mobileActive === "true") return;
    el.style.setProperty("--seg-x", `${t.offsetLeft}px`);
    el.style.setProperty("--seg-w", `${t.offsetWidth}px`);
  };
  const select = (t, emit = true) => {
    if (!t) return;
    tabs().forEach((x) => {
      x.setAttribute("aria-selected", String(x === t));
      x.tabIndex = x === t ? 0 : -1;
    });
    pos(t);
    if (mobBtn) mobBtn.innerHTML = `<span>${esc(t.textContent.trim())}</span>${SVG_CHEV}`;
    if (emit) emitDual(el, "change", { value: t.dataset.value ?? t.textContent.trim() }, true);
  };
  const syncMob = () => {
    if (!mobSel) return;
    const on = isMobile();
    el.dataset.mobileActive = String(on);
    if (!on) requestAnimationFrame(() => pos(tabs().find((t) => t.getAttribute("aria-selected") === "true")));
  };

  mobBtn?.addEventListener("click", () => {
    const list = h("div");
    list.setAttribute("role", "listbox");
    list.style.cssText = "display:flex;flex-direction:column;gap:.125rem";
    let closeFn;
    tabs().forEach((tab) => {
      const o = h("button", "bare-select-option", `<span>${esc(tab.textContent.trim())}</span>${SVG_CHECK}`);
      o.type = "button";
      o.setAttribute("role", "option");
      o.setAttribute("aria-selected", tab.getAttribute("aria-selected") || "false");
      o.disabled = tab.disabled;
      o.addEventListener("click", () => (select(tab, true), closeFn?.()));
      list.append(o);
    });
    closeFn = openDialog({ title: el.dataset.title || "Choose option", content: list, forceMobile: true, menuMode: true }).close;
  });
  if (mobSel) window.addEventListener("bare:mobile-mode-change", syncMob);

  el.addEventListener("click", (e) => {
    const t = e.target.closest('[role="tab"]');
    if (t && t.parentElement === el && !t.disabled) select(t);
  });
  el.addEventListener("keydown", (e) => {
    const list = tabs().filter((t) => !t.disabled);
    const i = list.indexOf(document.activeElement);
    if (i === -1) return;
    const map = { ArrowRight: (i + 1) % list.length, ArrowLeft: (i - 1 + list.length) % list.length, Home: 0, End: list.length - 1 };
    if (e.key in map) {
      e.preventDefault();
      list[map[e.key]].focus();
      select(list[map[e.key]]);
    }
  });

  const initial = tabs().find((t) => t.getAttribute("aria-selected") === "true") || tabs()[0];
  syncMob();
  if (initial) requestAnimationFrame(() => select(initial, false));
  new ResizeObserver(() => pos(tabs().find((t) => t.getAttribute("aria-selected") === "true"))).observe(el);
}

/* 10. TabPanels & Tabs */
function initTabs(el) {
  if (!el || INIT.has(el)) return;
  INIT.add(el);
  const scope = "[data-bare-tabs], [data-bare-tab-panels], bare-tabs, [data-kitze-tabs], [data-kitze-tab-panels], kitze-tabs";
  const tl = $('[role="tablist"], [data-bare-segmented-control], [data-kitze-segmented-control]', el);
  const tabs = () => $$('[role="tab"]', tl || el).filter((t) => t.closest(scope) === el);
  const panels = () => $$('[role="tabpanel"]', el).filter((p) => p.closest(scope) === el);

  const show = (k, emit = true) => {
    panels().forEach((p) => (p.hidden = !(p.id === k || p.dataset.panel === k)));
    if (emit) emitDual(el, "tab-change", { value: k }, true);
  };
  const activate = (t, emit = true) => {
    const k = t.getAttribute("aria-controls") || t.dataset.tab || t.dataset.value;
    tabs().forEach((x) => {
      x.setAttribute("aria-selected", String(x === t));
      x.tabIndex = x === t ? 0 : -1;
    });
    show(k, emit);
  };

  if (tl?.hasAttribute("data-bare-segmented-control") || tl?.hasAttribute("data-kitze-segmented-control")) {
    tl.addEventListener("bare:change", (e) => show(e.detail.value, true));
  } else {
    el.addEventListener("click", (e) => {
      const t = e.target.closest('[role="tab"]');
      if (t && tabs().includes(t)) activate(t);
    });
    el.addEventListener("keydown", (e) => {
      const list = tabs(), i = list.indexOf(document.activeElement);
      if (i === -1) return;
      const map = { ArrowRight: (i + 1) % list.length, ArrowLeft: (i - 1 + list.length) % list.length, Home: 0, End: list.length - 1 };
      if (e.key in map) {
        e.preventDefault();
        list[map[e.key]].focus();
        activate(list[map[e.key]]);
      }
    });
  }
  const initTab = tabs().find((t) => t.getAttribute("aria-selected") === "true") || tabs()[0];
  if (initTab) activate(initTab, false);
}

/* 11. Command / Spotlight */
function initCommand(dialog, host = dialog) {
  if (!dialog || dialog.tagName !== "DIALOG" || INIT.has(dialog)) return;
  INIT.add(dialog);
  dialog.classList.add("bare-command-dialog");
  const input = $("input", dialog);
  const empty = $("[data-command-empty]", dialog);
  if (!input) return;

  const ITEM_SEL = ".bare-command-item, .kitze-command-item";
  const GROUP_SEL = ".bare-command-group, .kitze-command-group";
  const vis = () => $$(ITEM_SEL, dialog).filter((e) => !e.hidden);
  const setActive = (idx) =>
    vis().forEach((e, i) => {
      e.setAttribute("aria-selected", String(i === idx));
      if (i === idx) e.scrollIntoView({ block: "nearest" });
    });
  const filter = () => {
    const q = input.value.trim().toLowerCase();
    let n = 0;
    $$(ITEM_SEL, dialog).forEach((e) => {
      const m = !q || `${e.textContent} ${e.dataset.keywords || ""}`.toLowerCase().includes(q);
      e.hidden = !m;
      if (m) n++;
    });
    $$(GROUP_SEL, dialog).forEach((g) => (g.hidden = !$(`${ITEM_SEL.split(", ").map((s) => `${s}:not([hidden])`).join(", ")}`, g)));
    if (empty) empty.hidden = n > 0;
    setActive(0);
  };

  const open = () => (input.value = "", filter(), dialog.showModal(), input.focus());
  const close = () => dialog.open && dialog.close();
  const ctrl = { open, close, toggle: () => (dialog.open ? close() : open()) };
  CTRL.set(dialog, ctrl);
  if (host !== dialog) CTRL.set(host, ctrl);

  input.addEventListener("input", filter);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") return (e.preventDefault(), close());
    const list = vis();
    if (!list.length) return;
    const c = Math.max(0, list.findIndex((x) => x.getAttribute("aria-selected") === "true"));
    if (e.key === "ArrowDown") (e.preventDefault(), setActive((c + 1) % list.length));
    else if (e.key === "ArrowUp") (e.preventDefault(), setActive((c - 1 + list.length) % list.length));
    else if (e.key === "Enter") (e.preventDefault(), close(), list[c]?.click());
  });
  dialog.addEventListener("click", (e) => (e.target === dialog || e.target.closest(ITEM_SEL)) && close());
  if (dialog.hasAttribute("data-shortcut") || host.hasAttribute("shortcut") || host.hasAttribute("data-shortcut")) {
    window.addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        ctrl.toggle();
      }
    });
  }
}

/* 12. SearchBar, WithSearchBar, ScrollingHeader, InputClear */
function initSearchBar(el) {
  if (!el || INIT.has(el)) return;
  INIT.add(el);
  el.classList.add("bare-search-bar");
  const input = $("input", el);
  if (!input) return;
  let clr = $(".bare-search-clear, .kitze-search-clear", el);
  if (!clr) {
    clr = h("button", "bare-search-clear", SVG_X);
    clr.type = "button";
    clr.setAttribute("aria-label", "Clear search");
    el.append(clr);
  }
  const sync = () => {
    clr.hidden = !input.value;
    emitDual(el, "search", { value: input.value }, true);
  };
  clr.addEventListener("mousedown", (e) => e.preventDefault());
  clr.addEventListener("click", () => ((input.value = ""), sync(), input.focus()));
  input.addEventListener("input", sync);
  input.addEventListener("keydown", (e) => e.key === "Escape" && input.value && (e.preventDefault(), (input.value = ""), sync()));
  clr.hidden = !input.value;
}

function initWithSearchBar(el) {
  if (!el || INIT.has(el)) return;
  INIT.add(el);
  const trigger = $("[data-search-trigger]", el);
  const input = $("[data-search-panel] input", el);
  const clr = $("[data-search-clear]", el);
  if (!trigger || !input) return;

  const set = (on, focusBack) => {
    el.dataset.searching = String(on);
    on ? requestAnimationFrame(() => input.focus()) : focusBack && trigger.focus();
  };
  const sync = () => {
    if (clr) clr.hidden = !input.value;
    emitDual(el, "search", { value: input.value }, true);
  };
  trigger.addEventListener("click", () => set(true));
  clr?.addEventListener("mousedown", (e) => e.preventDefault());
  clr?.addEventListener("click", () => ((input.value = ""), sync(), input.focus()));
  if (clr) clr.hidden = !input.value;
  input.addEventListener("input", sync);
  input.addEventListener("blur", () => !input.value && set(false));
  input.addEventListener("keydown", (e) => e.key === "Escape" && (e.preventDefault(), (input.value = ""), sync(), set(false, true)));
}

function initScrollingHeader(el) {
  if (!el || INIT.has(el)) return;
  INIT.add(el);
  const th = Number(el.dataset.threshold || 24);
  const upd = () => (el.dataset.scrolled = String(window.scrollY > th));
  window.addEventListener("scroll", upd, { passive: true });
  upd();
}

function initInputClear(wrap) {
  if (!wrap || INIT.has(wrap)) return;
  INIT.add(wrap);
  const inp = $("input", wrap), clr = $("[data-clear-btn]", wrap);
  if (!inp || !clr) return;
  const sync = () => (clr.hidden = !inp.value);
  clr.addEventListener("mousedown", (e) => e.preventDefault());
  clr.addEventListener("click", () => ((inp.value = ""), sync(), inp.dispatchEvent(new Event("input", { bubbles: true })), inp.focus()));
  inp.addEventListener("input", sync);
  sync();
}

/* 13. EmojiIconPicker / EmojiPicker / IconPicker */
const EMOJIS = [
  ["🚀", "rocket launch"], ["⚡", "zap fast"], ["🔥", "fire hot"], ["✨", "sparkles ai"],
  ["🎯", "target goal"], ["💡", "idea bulb"], ["🎨", "palette art"], ["🧩", "puzzle"],
  ["🛠️", "tools build"], ["📦", "package box"], ["🔐", "lock secure"], ["🌍", "globe web"],
  ["💬", "chat msg"], ["📣", "announce"], ["📊", "chart stats"], ["📅", "calendar"],
  ["⏰", "clock time"], ["🔔", "bell alert"], ["❤️", "heart love"], ["⭐", "star fav"],
  ["🎉", "party"], ["🧠", "brain ai"], ["💻", "code dev"], ["📱", "mobile phone"],
  ["🏠", "home"], ["📁", "folder"], ["📝", "note edit"], ["🔍", "search"],
  ["⚙️", "settings"], ["🧪", "test lab"], ["🌈", "rainbow"], ["☕", "coffee"],
];

const ICONS = {
  rocket: '<path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/>',
  zap: '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
  flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
  sparkles: '<path d="M10 15.5a2 2 0 0 0-1.5-1.5L2.4 12.5a.5.5 0 0 1 0-1l6.1-1.5A2 2 0 0 0 10 8.5l1.5-6.1a.5.5 0 0 1 1 0L14 8.5a2 2 0 0 0 1.5 1.5l6.1 1.5a.5.5 0 0 1 0 1L15.5 14a2 2 0 0 0-1.5 1.5l-1.5 6.1a.5.5 0 0 1-1 0z"/>',
  star: '<polygon points="12 2 15.1 8.3 22 9.3 17 14.1 18.2 21 12 17.8 5.8 21 7 14.1 2 9.3 8.9 8.3 12 2"/>',
  heart: '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z"/>',
  home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
  folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9l-2.5-3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  code: '<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>',
  terminal: '<polyline points="4 17 10 11 4 5"/><line x1="12" x2="20" y1="19" y2="19"/>',
  database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14a9 3 0 0 0 18 0V5M3 12a9 3 0 0 0 18 0"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.7 9-4.2-1.5-8.3-4-8.3-9V6l8-3 8 3z"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9m4.3 13a2 2 0 0 0 3.4 0"/>',
  calendar: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20M2 12h20"/>',
  layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
  box: '<path d="M21 8l-9-5-9 5v8l9 5 9-5zM3 8l9 5 9-5M12 21v-8"/>',
  cpu: '<rect width="16" height="16" x="4" y="4" rx="2"/><rect width="6" height="6" x="9" y="9" rx="1"/>',
  bookmark: '<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/>',
};
const COLORS = ["#6366f1", "#2563eb", "#059669", "#d97706", "#e11d48", "#7c3aed", "#0891b2", "#52525b"];

function initEmojiIconPicker(el) {
  if (!el || INIT.has(el)) return;
  INIT.add(el);
  const mode = el.hasAttribute("data-bare-emoji-picker") || el.hasAttribute("data-kitze-emoji-picker")
    ? "emoji"
    : el.hasAttribute("data-bare-icon-picker") || el.hasAttribute("data-kitze-icon-picker")
      ? "icon"
      : "both";
  const st = {
    tab: el.dataset.kind || (mode === "icon" ? "icon" : "emoji"),
    kind: el.dataset.kind || (mode === "icon" ? "icon" : "emoji"),
    value: el.dataset.value || (mode === "icon" ? "rocket" : "🚀"),
    color: el.dataset.color || COLORS[0],
    q: "",
  };

  let trigger = $("[data-picker-trigger]", el);
  if (!trigger) {
    trigger = h("button", "btn");
    trigger.type = "button";
    trigger.dataset.variant = "outline";
    trigger.dataset.pickerTrigger = "";
    el.append(trigger);
  }
  let hidden = $('input[type="hidden"]', el);
  if (el.dataset.name && !hidden) {
    hidden = h("input");
    hidden.type = "hidden";
    hidden.name = el.dataset.name;
    el.append(hidden);
  }
  const surface = h("div", "bare-popover-surface");
  surface.setAttribute("popover", "auto");
  el.append(surface);

  const renderTrigger = () => {
    trigger.innerHTML =
      st.kind === "icon"
        ? `<span class="bare-picked-preview" style="background:${st.color}22;color:${st.color}">${svg(ICONS[st.value] || ICONS.sparkles, 16)}</span><span>${esc(st.value)}</span>${SVG_CHEV}`
        : `<span class="bare-picked-preview">${st.value}</span><span>${esc(el.dataset.label || "Pick")}</span>${SVG_CHEV}`;
    if (hidden) hidden.value = `${st.kind}:${st.value}`;
    Object.assign(el.dataset, { kind: st.kind, value: st.value, color: st.color });
  };

  let sheet = null;
  const close = () => (sheet ? (sheet.close(), (sheet = null)) : surface.matches(":popover-open") && surface.hidePopover());

  const build = () => {
    const panel = h("div", "bare-picker-panel");
    if (mode === "both") {
      const seg = h("div", "", `<button type="button" role="tab" style="flex:1" data-value="emoji" aria-selected="${st.tab === "emoji"}">Emoji</button><button type="button" role="tab" style="flex:1" data-value="icon" aria-selected="${st.tab === "icon"}">Icon</button>`);
      seg.dataset.bareSegmentedControl = "";
      seg.style.width = "100%";
      seg.addEventListener("bare:change", (e) => ((st.tab = e.detail.value), renderGrid()));
      panel.append(seg);
      initSegmentedControl(seg);
    }
    const sb = h("div", "bare-search-bar", `<span class="bare-search-bar-icon">${SVG_SEARCH}</span><input type="text" placeholder="Search..." aria-label="Search picker" />`);
    const si = $("input", sb);
    const grid = h("div", "bare-picker-grid");
    const sw = h("div", "bare-swatch-row");
    COLORS.forEach((c) => {
      const b = h("button", "bare-swatch");
      b.type = "button";
      b.style.background = c;
      b.setAttribute("aria-label", `Color ${c}`);
      b.setAttribute("aria-selected", String(st.color === c));
      b.addEventListener("click", () => {
        st.color = c;
        $$(".bare-swatch", sw).forEach((x) => x.setAttribute("aria-selected", String(x === b)));
        renderGrid();
        if (st.kind === "icon") (renderTrigger(), emitDual(el, "change", { ...st }, true));
      });
      sw.append(b);
    });
    panel.append(sb, grid, sw);

    const renderGrid = () => {
      const q = st.q.trim().toLowerCase();
      grid.innerHTML = "";
      sw.hidden = st.tab !== "icon";
      if (st.tab === "emoji") {
        EMOJIS.filter(([, kw]) => !q || kw.includes(q)).forEach(([em, kw]) => {
          const b = h("button", "bare-picker-cell", em);
          b.type = "button";
          b.title = kw;
          b.setAttribute("aria-selected", String(st.kind === "emoji" && st.value === em));
          b.addEventListener("click", () => {
            st.kind = "emoji";
            st.value = em;
            renderTrigger();
            emitDual(el, "change", { ...st }, true);
            close();
          });
          grid.append(b);
        });
      } else {
        Object.keys(ICONS).filter((k) => !q || k.includes(q)).forEach((k) => {
          const b = h("button", "bare-picker-cell", svg(ICONS[k], 18));
          b.type = "button";
          b.title = k;
          b.style.color = st.color;
          b.setAttribute("aria-selected", String(st.kind === "icon" && st.value === k));
          b.addEventListener("click", () => {
            st.kind = "icon";
            st.value = k;
            renderTrigger();
            emitDual(el, "change", { ...st }, true);
            close();
          });
          grid.append(b);
        });
      }
    };
    si.addEventListener("input", () => ((st.q = si.value), renderGrid()));
    renderGrid();
    return { panel, si };
  };

  const open = () => {
    st.q = "";
    const { panel, si } = build();
    if (el.dataset.responsive !== "false" && isMobile()) {
      sheet = openDialog({
        title: el.dataset.title || (mode === "emoji" ? "Choose Emoji" : mode === "icon" ? "Choose Icon" : "Emoji or Icon"),
        content: panel,
        forceMobile: true,
        onClose: () => (sheet = null),
      });
    } else {
      surface.replaceChildren(panel);
      surface.showPopover();
      placeAnchored(trigger, surface, el.dataset.align || "start");
      requestAnimationFrame(() => si.focus());
    }
  };

  trigger.addEventListener("click", (e) => (e.stopPropagation(), sheet || surface.matches(":popover-open") ? close() : open()));
  renderTrigger();
  CTRL.set(el, { open, close, getState: () => ({ ...st }) });
}

/* 14. ThemeSwitch */
function initThemeSwitch(btn) {
  if (!btn || INIT.has(btn)) return;
  INIT.add(btn);
  const v = btn.dataset.variant || btn.getAttribute("variant") || "slider";
  if (btn.tagName === "BUTTON" && !btn.getAttribute("type")) btn.type = "button";
  if (!btn.children.length) {
    if (v === "minimal") {
      btn.classList.add("bare-theme-minimal");
      btn.innerHTML = svg(SUN_P, 16, "bare-icon-sun") + svg(MOON_P, 16, "bare-icon-moon");
    } else {
      btn.classList.add("bare-theme-slider");
      btn.innerHTML =
        '<span class="bare-theme-stars" aria-hidden="true">' +
        [[10, 6, 2, 0], [5, 14, 1.5, 0.3], [13, 22, 2, 0.6], [19, 11, 1.5, 0.9], [24, 19, 2, 1.2]]
          .map(([l, t, s, d]) => `<span style="left:${l}px;top:${t}px;width:${s}px;height:${s}px;animation-delay:${d}s"></span>`)
          .join("") +
        `</span><span class="bare-theme-knob">${svg(SUN_P, 14, "bare-icon-sun")}${svg(MOON_P, 14, "bare-icon-moon")}</span>`;
    }
  } else btn.classList.add(v === "minimal" ? "bare-theme-minimal" : "bare-theme-slider");

  const sync = () => {
    const dark = document.documentElement.classList.contains("dark");
    btn.setAttribute("aria-pressed", String(dark));
    btn.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
  };
  btn.addEventListener("click", () => (toggleTheme(), sync()));
  window.addEventListener("bare:theme-change", sync);
  sync();
}

/* 15. Toast API */
const T_ICONS = {
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4m0-4h.01"/>',
  success: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  warning: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3ZM12 9v4m0 4h.01"/>',
  error: '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6m0-6 6 6"/>',
};

function layoutToaster(host) {
  const active = $$('.toast:not([aria-hidden="true"])', host).reverse();
  const fh = active[0]?.scrollHeight || 0;
  let off = 0;
  active.forEach((t, i) => {
    const th = t.scrollHeight;
    t.style.setProperty("--toast-index", String(i));
    t.style.setProperty("--toast-height", `${th}px`);
    t.style.setProperty("--toast-front-height", `${fh}px`);
    t.style.setProperty("--toast-offset", `${off}px`);
    i >= 3 ? (t.dataset.toastStackOverflow = "") : delete t.dataset.toastStackOverflow;
    off += th + 12;
  });
}

export function kitzeToast({ title = "", description = "", variant, category, duration = 4000, action } = {}) {
  let host = $(".toaster[data-bare-toaster], .toaster[data-kitze-toaster], .toaster");
  if (!host) {
    host = h("ol", "toaster");
    host.dataset.bareToaster = "";
    host.setAttribute("role", "region");
    host.setAttribute("aria-label", "Notifications");
    document.body.append(host);
  }
  const raw = category || variant || "info";
  const cat = raw === "destructive" ? "error" : raw === "default" ? "info" : raw;
  const li = h("li", "toast");
  li.dataset.category = cat;
  li.setAttribute("role", cat === "error" ? "alert" : "status");
  li.setAttribute("aria-live", cat === "error" ? "assertive" : "polite");

  const dismiss = () => {
    if (li.getAttribute("aria-hidden") === "true") return;
    li.setAttribute("aria-hidden", "true");
    layoutToaster(host);
    setTimeout(() => (li.remove(), layoutToaster(host)), 420);
  };

  const content = h(
    "div",
    "toast-content",
    `${svg(T_ICONS[cat] || T_ICONS.info, 20)}<section><h2>${esc(title)}</h2>${description ? `<p>${esc(description)}</p>` : ""}</section><footer></footer>`
  );
  const foot = $("footer", content);
  if (action?.label) {
    const ab = h("button", "btn");
    ab.type = "button";
    ab.dataset.variant = "outline";
    ab.dataset.toastAction = "";
    ab.textContent = action.label;
    ab.addEventListener("click", () => (action.onClick?.(), dismiss()));
    foot.append(ab);
  }
  const cb = h("button", "btn");
  cb.type = "button";
  cb.dataset.variant = "ghost";
  cb.dataset.size = "icon-sm";
  cb.setAttribute("aria-label", "Dismiss notification");
  cb.textContent = "×";
  cb.addEventListener("click", dismiss);
  foot.append(cb);
  li.append(content);
  host.append(li);
  requestAnimationFrame(() => layoutToaster(host));

  if (duration > 0) {
    let tm = setTimeout(dismiss, duration);
    li.addEventListener("mouseenter", () => clearTimeout(tm));
    li.addEventListener("mouseleave", () => (tm = setTimeout(dismiss, 1800)));
  }
  return dismiss;
}

/* 16. Theme, global delegation, overlay helpers */
export function setTheme(mode) {
  document.documentElement.classList.toggle("dark", mode === "dark");
  try {
    localStorage.setItem("barecn-theme", mode);
    localStorage.setItem("kitze-theme", mode);
  } catch {}
  emitDual(window, "theme-change", { mode }, false);
}
export const toggleTheme = () => setTheme(document.documentElement.classList.contains("dark") ? "light" : "dark");

export function closeClosest(el) {
  const pop = el?.closest?.("[popover]");
  if (pop?.matches(":popover-open")) return pop.hidePopover();
  const dlg = el?.closest?.("dialog");
  if (dlg) closeKitze(dlg);
}

export const openKitze = (x, o) => {
  const el = resolveEl(x);
  if (!el) return;
  const c = getCtrl(el);
  c ? c.open(o) : typeof el.open === "function" ? el.open(o) : el.tagName === "DIALOG" && el.showModal();
};
export const closeKitze = (x) => {
  const el = resolveEl(x);
  if (!el) return;
  const c = getCtrl(el);
  c ? c.close() : typeof el.close === "function" && el.close();
};
export const toggleKitze = (x, o) => {
  const el = resolveEl(x);
  if (!el) return;
  const c = getCtrl(el);
  c ? c.toggle(o) : typeof el.toggle === "function" && el.toggle(o);
};

document.addEventListener("click", (e) => {
  if (e.target.closest(MOBILE_TOGGLE_SEL)) return toggleForceMobile();
  const trig = e.target.closest("[data-bare-open], [data-kitze-open]");
  if (!trig) return;
  const targetId = trig.dataset.bareOpen || trig.dataset.kitzeOpen;
  const target = document.getElementById(targetId);
  if (!target) return;
  const forceMob = trig.dataset.bareForceMobile === "true" || trig.dataset.kitzeForceMobile === "true";
  openKitze(target, forceMob ? { forceMobile: true } : undefined);
});

/* 17. Auto-init + MutationObserver */
const SELECTORS = [
  ["[data-bare-responsive-drawer], [data-kitze-responsive-drawer]", (e) => initResponsiveDrawer(e)],
  ["[data-bare-dropdown], [data-bare-popover], [data-bare-picker-popover], [data-kitze-dropdown], [data-kitze-popover], [data-kitze-picker-popover]", initPopover],
  ["[data-bare-context-menu], [data-kitze-context-menu]", initContextMenu],
  ["[data-bare-select], [data-kitze-select]", initSelect],
  ["[data-bare-multi-select], [data-kitze-multi-select]", initMultiSelect],
  ["[data-bare-tooltip], [data-kitze-tooltip]", initTooltip],
  ["[data-bare-segmented-control], [data-kitze-segmented-control]", initSegmentedControl],
  ["[data-bare-tabs], [data-bare-tab-panels], [data-kitze-tabs], [data-kitze-tab-panels]", initTabs],
  ["[data-bare-command], [data-kitze-command]", (e) => initCommand(e)],
  ["[data-bare-search-bar], [data-kitze-search-bar]", initSearchBar],
  ["[data-bare-with-search-bar], [data-kitze-with-search-bar]", initWithSearchBar],
  ["[data-bare-scrolling-header], [data-kitze-scrolling-header]", initScrollingHeader],
  ["[data-bare-emoji-icon-picker], [data-bare-emoji-picker], [data-bare-icon-picker], [data-kitze-emoji-icon-picker], [data-kitze-emoji-picker], [data-kitze-icon-picker]", initEmojiIconPicker],
  ["[data-bare-theme-switch], [data-kitze-theme-switch]", initThemeSwitch],
  ["[data-bare-input-clear], [data-kitze-input-clear]", initInputClear],
];

export function init(root = document) {
  if (!root || (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11)) return;
  for (const [sel, fn] of SELECTORS) {
    if (root.nodeType === 1 && root.matches(sel)) fn(root);
    root.querySelectorAll?.(sel).forEach(fn);
  }
  const forced = isForcedMobile();
  $$(MOBILE_TOGGLE_SEL, root).forEach((b) => {
    b.setAttribute("aria-pressed", String(forced));
    b.dataset.active = String(forced);
  });
}

const boot = () => {
  init(document);
  if (typeof MutationObserver !== "undefined" && document.documentElement) {
    new MutationObserver((ms) => {
      for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) init(n);
    }).observe(document.documentElement, { childList: true, subtree: true });
  }
};
document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", boot, { once: true }) : boot();

/* 18. Custom Element aliases (<bare-*> primary + <kitze-*> backwards-compatible) */
const def = (t, c) => !customElements.get(t) && customElements.define(t, c);
for (const prefix of ["bare", "kitze"]) {
  def(`${prefix}-responsive-drawer`, class extends HTMLElement {
    connectedCallback() {
      const d = $("dialog", this);
      if (!d) return;
      if (this.hasAttribute("size") && !d.dataset.size) d.dataset.size = this.getAttribute("size");
      if (this.hasAttribute("data-force-mobile") && !d.dataset.forceMobile) d.dataset.forceMobile = this.getAttribute("data-force-mobile");
      initResponsiveDrawer(d, this);
    }
    open(o) { getCtrl(this)?.open(o); }
    close() { getCtrl(this)?.close(); }
    toggle(o) { getCtrl(this)?.toggle(o); }
  });
  def(`${prefix}-theme-switch`, class extends HTMLElement {
    connectedCallback() {
      if (this._w) return;
      this._w = true;
      const b = h("button");
      b.type = "button";
      b.dataset.variant = this.getAttribute("variant") || "slider";
      this.append(b);
      initThemeSwitch(b);
    }
  });
  def(`${prefix}-segmented-control`, class extends HTMLElement { connectedCallback() { initSegmentedControl(this); } });
  def(`${prefix}-tabs`, class extends HTMLElement { connectedCallback() { initTabs(this); } });
  def(`${prefix}-popover`, class extends HTMLElement { connectedCallback() { initPopover(this); } });
  def(`${prefix}-dropdown`, class extends HTMLElement { connectedCallback() { initPopover(this); } });
  def(`${prefix}-command`, class extends HTMLElement {
    connectedCallback() { const d = $("dialog", this); if (d) initCommand(d, this); }
    open() { getCtrl(this)?.open(); }
    close() { getCtrl(this)?.close(); }
    toggle() { getCtrl(this)?.toggle(); }
  });
}

const api = {
  init, isMobile, setForceMobile, toggleForceMobile,
  dialog: openDialog, alert: kitzeAlert, confirm: kitzeConfirm, confirmDelete: kitzeConfirmDelete,
  toast: kitzeToast, setTheme, toggleTheme, open: openKitze, close: closeKitze, toggle: toggleKitze, closeClosest,
};
export const barecn = api;
window.barecn = api;
window.kitzeUI = api;
