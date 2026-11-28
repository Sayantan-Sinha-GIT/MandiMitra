() => {
  "use strict";
  const findings = [];
  const root = document.documentElement;
  const body = document.body;
  const rounded = (n) => Math.round(n * 10) / 10;
  let checksExecuted = 0;

  const label = (el) => {
    if (!el || !el.tagName) return "document";
    if (el.id) return "#" + el.id;
    const testId = el.getAttribute("data-testid");
    if (testId) return "[data-testid=" + JSON.stringify(testId) + "]";
    const classes = Array.from(el.classList || [])
      .filter((c) => /^[a-zA-Z_-][\w-]*$/.test(c))
      .slice(0, 2);
    return el.tagName.toLowerCase() + (classes.length ? "." + classes.join(".") : "");
  };

  const add = (kind, severity, el, detail) => {
    if (findings.length < 200) {
      findings.push({ kind, severity, selector: el ? label(el) : "document", detail });
    }
  };

  const rendered = (el) => {
    for (let node = el; node; node = node.parentElement) {
      const s = getComputedStyle(node);
      if (
        node.hidden ||
        s.display === "none" ||
        s.visibility === "hidden" ||
        s.visibility === "collapse" ||
        s.contentVisibility === "hidden"
      ) {
        return false;
      }
    }
    return el.getClientRects().length > 0;
  };

  const effectiveOpacity = (el) => {
    let op = 1;
    for (let node = el; node; node = node.parentElement) {
      const val = parseFloat(getComputedStyle(node).opacity);
      if (!Number.isNaN(val)) op *= val;
      if (op <= 0.01) return op;
    }
    return op;
  };

  const opacityHidden = (el) => effectiveOpacity(el) <= 0.01;
  const inert = (el) => !!el.closest("[inert]");
  const rect = (el) => {
    const r = el.getBoundingClientRect();
    return {
      x: rounded(r.x),
      y: rounded(r.y),
      width: rounded(r.width),
      height: rounded(r.height),
      top: rounded(r.top),
      right: rounded(r.right),
      bottom: rounded(r.bottom),
      left: rounded(r.left)
    };
  };

  const isSrOnly = (el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return (
      (r.width <= 2 && r.height <= 2 && s.overflow === "hidden") ||
      (s.position === "absolute" && s.clip === "rect(0px, 0px, 0px, 0px)")
    );
  };

  const parseColor = (str) => {
    if (!str) return null;
    const m = str.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,/\s]+([\d.]+))?\s*\)/i);
    if (!m) return null;
    return {
      r: Number(m[1]),
      g: Number(m[2]),
      b: Number(m[3]),
      a: m[4] !== undefined ? Number(m[4]) : 1
    };
  };

  const blendOver = (fg, bg) => {
    const a = fg.a;
    return {
      r: fg.r * a + bg.r * (1 - a),
      g: fg.g * a + bg.g * (1 - a),
      b: fg.b * a + bg.b * (1 - a),
      a: 1
    };
  };

  const luminance = (c) => {
    const ch = [c.r, c.g, c.b].map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  };

  const contrastRatio = (c1, c2) => {
    const l1 = luminance(c1);
    const l2 = luminance(c2);
    const hi = Math.max(l1, l2);
    const lo = Math.min(l1, l2);
    return (hi + 0.05) / (lo + 0.05);
  };

  const resolveBgInfo = (el) => {
    const layers = [];
    let hasBgImage = false;
    for (let node = el; node; node = node.parentElement) {
      const s = getComputedStyle(node);
      if (s.backgroundImage && s.backgroundImage !== "none") {
        hasBgImage = true;
      }
      const c = parseColor(s.backgroundColor);
      if (c && c.a > 0.01) layers.push(c);
    }
    let bg = { r: 255, g: 255, b: 255, a: 1 };
    for (let i = layers.length - 1; i >= 0; i--) {
      bg = blendOver(layers[i], bg);
    }
    return { bg, hasBgImage };
  };

  // 1. Viewport & Horizontal Overflow
  checksExecuted++;
  const viewport = {
    innerWidth,
    innerHeight,
    scrollY: rounded(window.scrollY || window.pageYOffset || 0),
    scrollHeight: Math.max(root.scrollHeight, body ? body.scrollHeight : 0),
    clientWidth: root.clientWidth,
    scrollWidth: root.scrollWidth,
    bodyScrollWidth: body ? body.scrollWidth : 0
  };
  if (
    viewport.scrollWidth > viewport.clientWidth + 2 ||
    viewport.bodyScrollWidth > viewport.clientWidth + 2
  ) {
    const offenders = [];
    for (const el of Array.from(document.querySelectorAll("body *")).slice(0, 600)) {
      if (!rendered(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && (r.right > viewport.clientWidth + 2 || r.left < -2)) {
        const anc = el.closest('[style*="overflow"], [class*="overflow"]');
        if (!anc || (getComputedStyle(anc).overflowX !== "hidden" && getComputedStyle(anc).overflowX !== "clip")) {
          offenders.push({ selector: label(el), right: rounded(r.right), left: rounded(r.left) });
          if (offenders.length >= 6) break;
        }
      }
    }
    add("horizontal_overflow", "critical", null, { ...viewport, offenders });
  }

  // 2. Headings & Typography Proportions
  const allHeadings = Array.from(document.querySelectorAll("h1,h2,h3"));
  const visibleH1s = [];
  const headings = allHeadings
    .slice(0, 120)
    .filter(rendered)
    .map((el) => {
      checksExecuted++;
      const s = getComputedStyle(el);
      const box = rect(el);
      const text = (el.textContent || "").replace(/\s+/g, " ").trim();
      const fontSize = parseFloat(s.fontSize) || 16;
      const lineHeight = parseFloat(s.lineHeight) || fontSize * 1.2;
      if (el.tagName === "H1") {
        visibleH1s.push({ el, fontSize, box, text });
        if ((innerWidth <= 1500 && fontSize > 116) || (innerWidth <= 480 && fontSize > 60)) {
          add("oversized_typography", "high", el, { fontSize, innerWidth, text: text.slice(0, 80) });
        }
      }
      if (
        text.length > 8 &&
        s.writingMode === "horizontal-tb" &&
        box.width < Math.min(160, fontSize * 3) &&
        box.height > lineHeight * 4
      ) {
        add("collapsed_heading", "high", el, { text: text.slice(0, 96), box, fontSize, lineHeight });
      }
      if (
        (s.overflowX === "hidden" || s.overflowX === "clip") &&
        el.scrollWidth > el.clientWidth + 6 &&
        s.textOverflow !== "ellipsis"
      ) {
        add("clipped_control", "high", el, { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, text: text.slice(0, 80) });
      }
      return {
        selector: label(el),
        tag: el.tagName.toLowerCase(),
        text: text.slice(0, 96),
        box,
        fontFamily: s.fontFamily,
        fontSize: s.fontSize,
        fontWeight: s.fontWeight,
        lineHeight: s.lineHeight,
        marginTop: s.marginTop,
        marginBottom: s.marginBottom
      };
    });

  checksExecuted++;
  if (visibleH1s.length === 0) {
    add("missing_h1", "medium", null, { message: "No visible <h1> heading found on page." });
  } else if (visibleH1s.length > 1) {
    add("multiple_h1", "medium", visibleH1s[1].el, { count: visibleH1s.length });
  }

  // 3. Media Integrity: Images, Videos, SVGs, Canvases (3D / WebGL / Charts)
  const allImages = Array.from(document.querySelectorAll("img"));
  let brokenImages = 0;
  for (const img of allImages.slice(0, 200)) {
    if (!rendered(img)) continue;
    checksExecuted++;
    const r = rect(img);
    if (!img.complete || img.naturalWidth === 0 || img.naturalHeight === 0) {
      brokenImages++;
      add("broken_image", "critical", img, { src: img.getAttribute("src") || "", alt: img.getAttribute("alt") || "", box: r });
    } else if (r.width >= 40 && r.height >= 40) {
      const s = getComputedStyle(img);
      const natRatio = img.naturalWidth / img.naturalHeight;
      const renRatio = r.width / r.height;
      const ratioDiff = Math.abs(natRatio - renRatio) / Math.max(natRatio, renRatio);
      if (s.objectFit === "fill" && ratioDiff > 0.35) {
        add("distorted_image", "medium", img, {
          src: img.getAttribute("src") || "",
          natural: { w: img.naturalWidth, h: img.naturalHeight },
          rendered: { w: r.width, h: r.height }
        });
      }
    }
  }

  const allVideos = Array.from(document.querySelectorAll("video"));
  for (const v of allVideos.slice(0, 50)) {
    if (!rendered(v)) continue;
    checksExecuted++;
    const r = rect(v);
    if (v.error || (v.networkState === 3 && !v.poster) || r.width < 10 || r.height < 10) {
      add("broken_video", "high", v, {
        src: v.currentSrc || v.getAttribute("src") || "",
        networkState: v.networkState,
        errorCode: v.error ? v.error.code : null,
        box: r
      });
    }
  }

  const allCanvases = Array.from(document.querySelectorAll("canvas"));
  for (const c of allCanvases.slice(0, 40)) {
    if (!rendered(c)) continue;
    checksExecuted++;
    const r = rect(c);
    if (c.width === 0 || c.height === 0 || r.width < 10 || r.height < 10) {
      add("empty_canvas", "critical", c, { attrWidth: c.width, attrHeight: c.height, box: r });
    }
  }

  const allSvgs = Array.from(document.querySelectorAll("svg"));
  for (const svg of allSvgs.slice(0, 120)) {
    if (!rendered(svg) || svg.closest('[aria-hidden="true"]')) continue;
    checksExecuted++;
    const r = rect(svg);
    if ((r.width > 0 && r.height > 0 && svg.children.length === 0) || (r.width === 0 && r.height === 0)) {
      add("empty_svg", "medium", svg, { box: r, childCount: svg.children.length });
    }
  }

  // 4. Links, Dead Hash Anchors, & Interactive Controls
  const allLinks = Array.from(document.querySelectorAll("a[href]"));
  for (const el of allLinks.slice(0, 500)) {
    if (!rendered(el) || inert(el) || el.closest('[aria-hidden="true"]')) continue;
    checksExecuted++;
    const rawHref = (el.getAttribute("href") || "").trim();
    if (
      (rawHref === "#" || rawHref === "" || /^javascript:/i.test(rawHref)) &&
      !el.hasAttribute("role") &&
      !el.hasAttribute("aria-controls") &&
      !el.hasAttribute("aria-expanded") &&
      typeof el.onclick !== "function"
    ) {
      add("dead_hash_link", "high", el, { href: rawHref, text: (el.textContent || "").trim().slice(0, 60) });
      continue;
    }
    let url;
    try {
      url = new URL(rawHref, location.href);
    } catch {
      add("invalid_link", "high", el, { href: rawHref });
      continue;
    }
    if (
      url.origin === location.origin &&
      url.pathname === location.pathname &&
      url.search === location.search &&
      url.hash &&
      url.hash !== "#"
    ) {
      let target;
      try {
        target = decodeURIComponent(url.hash.slice(1));
      } catch {
        add("invalid_anchor_encoding", "medium", el, { hash: url.hash });
        continue;
      }
      if (!document.getElementById(target) && !document.getElementsByName(target).length) {
        add("missing_anchor", "high", el, { hash: url.hash });
      }
    }
  }

  const allControls = Array.from(
    document.querySelectorAll('a[href],button,input,select,textarea,summary,[role="button"],[role="tab"],[tabindex],[contenteditable="true"]')
  );
  const interactiveBoxes = [];
  for (const el of allControls.slice(0, 600)) {
    if (el.matches(":disabled") || el.getAttribute("type") === "hidden" || el.tabIndex < 0 || inert(el) || !rendered(el)) {
      continue;
    }
    checksExecuted++;
    const s = getComputedStyle(el);
    const r = rect(el);
    const dialog = el.closest('[role="dialog"],[role="alertdialog"],dialog');
    const dialogRect = dialog ? dialog.getBoundingClientRect() : null;
    const offscreenDialog =
      dialogRect &&
      (dialogRect.left >= innerWidth || dialogRect.right <= 0 || dialogRect.top >= innerHeight || dialogRect.bottom <= 0);
    if (el.closest('[aria-hidden="true"]') || opacityHidden(el) || offscreenDialog) {
      add("hidden_focusable", "high", el, {
        reason: el.closest('[aria-hidden="true"]')
          ? "aria-hidden without focus isolation"
          : opacityHidden(el)
            ? "transparent but tabbable"
            : "offscreen dialog but tabbable"
      });
    }

    if (r.width > 0 && r.height > 0 && !isSrOnly(el)) {
      if (r.right > innerWidth + 4 || r.left < -4) {
        const anc = el.closest('[style*="overflow"]');
        if (!anc || getComputedStyle(anc).overflowX === "visible") {
          add("offscreen_control", "high", el, { box: r, innerWidth });
        }
      }
      if (
        (el.tagName === "BUTTON" || el.getAttribute("role") === "button" || el.getAttribute("role") === "tab") &&
        (s.overflowX === "hidden" || s.overflowX === "clip") &&
        el.scrollWidth > el.clientWidth + 6 &&
        s.textOverflow !== "ellipsis"
      ) {
        add("clipped_control", "high", el, {
          scrollWidth: el.scrollWidth,
          clientWidth: el.clientWidth,
          text: (el.textContent || "").trim().slice(0, 60)
        });
      }
      if (el.tagName === "BUTTON" || el.tagName === "A") {
        const accName = (
          el.getAttribute("aria-label") ||
          el.getAttribute("title") ||
          el.textContent ||
          (el.querySelector("img[alt]") ? el.querySelector("img[alt]").getAttribute("alt") : "") ||
          ""
        ).replace(/\s+/g, " ").trim();
        if (!accName && !el.querySelector("svg[aria-label], svg title")) {
          add("unlabeled_control", "high", el, { tag: el.tagName.toLowerCase(), box: r });
        }
      }
      if (innerWidth <= 480 && (el.tagName === "BUTTON" || el.getAttribute("role") === "button" || el.tagName === "INPUT" || el.tagName === "SELECT")) {
        if (r.width < 36 || r.height < 36) {
          add("small_touch_target", r.width < 28 || r.height < 28 ? "high" : "medium", el, {
            width: r.width,
            height: r.height,
            text: (el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 40)
          });
        }
      }
      if (el.tagName === "BUTTON" || el.tagName === "A") {
        interactiveBoxes.push({ el, box: r, text: (el.textContent || "").trim() });
      }
    }
  }

  // 5. Modal Focus Containment
  const modals = Array.from(
    document.querySelectorAll('[role="dialog"][aria-modal="true"],[role="alertdialog"][aria-modal="true"],dialog[open]')
  ).filter((el) => rendered(el) && !el.closest('[aria-hidden="true"]') && !opacityHidden(el) && !inert(el));
  for (const el of modals) {
    checksExecuted++;
    if (!el.contains(document.activeElement)) {
      add("modal_focus_outside", "high", el, { active: document.activeElement ? label(document.activeElement) : null });
    }
  }

  // 6. Sticky / Fixed Headers, Header Occlusion & Sticky Transparent Bleed
  const headers = Array.from(document.querySelectorAll("header,[role='banner']"))
    .filter(rendered)
    .slice(0, 12)
    .map((el) => {
      checksExecuted++;
      const s = getComputedStyle(el);
      return {
        el,
        selector: label(el),
        box: rect(el),
        position: s.position,
        paddingTop: s.paddingTop,
        paddingBottom: s.paddingBottom
      };
    });

  for (const hdr of headers) {
    if (hdr.position !== "fixed" && hdr.position !== "sticky") continue;
    if (hdr.box.height <= 0 || hdr.box.bottom <= 0) continue;
    const targets = [
      ...visibleH1s.map((h) => ({ el: h.el, box: h.box })),
      ...interactiveBoxes.filter((b) => b.box.top >= 0 && b.box.top < innerHeight && !hdr.el.contains(b.el)).slice(0, 6)
    ];
    for (const tgt of targets) {
      if (hdr.el.contains(tgt.el) || tgt.el.contains(hdr.el)) continue;
      const ox = Math.max(0, Math.min(hdr.box.right, tgt.box.right) - Math.max(hdr.box.left, tgt.box.left));
      const oy = Math.max(0, Math.min(hdr.box.bottom, tgt.box.bottom) - Math.max(hdr.box.top, tgt.box.top));
      const minArea = Math.max(1, Math.min(hdr.box.width * hdr.box.height, tgt.box.width * tgt.box.height));
      if (ox > 10 && oy > 8 && (ox * oy) / minArea > 0.2) {
        add("header_occludes_content", "high", tgt.el, { header: hdr.selector, headerBox: hdr.box, targetBox: tgt.box });
      }
    }
  }

  for (const el of Array.from(document.querySelectorAll("section,article,div")).slice(0, 350)) {
    if (!rendered(el) || el.closest("header,nav,[role='banner']")) continue;
    const s = getComputedStyle(el);
    if (s.position !== "sticky") continue;
    checksExecuted++;
    const r = rect(el);
    if (r.height > 120 && r.width > 160 && !s.pointerEvents.includes("none")) {
      const bg = parseColor(s.backgroundColor);
      const op = parseFloat(s.opacity);
      const hasBgImg = s.backgroundImage && s.backgroundImage !== "none";
      if (op < 0.98 || (!hasBgImg && (!bg || bg.a < 0.92))) {
        add("sticky_transparent_bleed", "high", el, { opacity: op, backgroundColor: s.backgroundColor, box: r });
      }
    }
  }

  // 7. Text Overlap, Stuck Invisible Content, Contrast, Placeholder Leaks & Density
  const mediaRects = [...allImages, ...allCanvases, ...allVideos]
    .filter(rendered)
    .slice(0, 60)
    .map((m) => rect(m));

  const textCandidates = Array.from(document.querySelectorAll("h1,h2,h3,h4,h5,h6,p,a,button,li,label,span"))
    .filter((el) => {
      if (!rendered(el) || isSrOnly(el) || el.closest('[aria-hidden="true"]')) return false;
      const s = getComputedStyle(el);
      if (s.pointerEvents === "none") return false;
      const txt = (el.textContent || "").replace(/\s+/g, " ").trim();
      if (!txt) return false;
      // Prefer leaf or near-leaf text nodes to avoid double-counting wrappers
      const hasBlockChild = Array.from(el.children).some((ch) => {
        const d = getComputedStyle(ch).display;
        return d === "block" || d === "flex" || d === "grid";
      });
      return !hasBlockChild;
    })
    .slice(0, 180);

  const visibleTextBoxes = [];
  for (const el of textCandidates) {
    checksExecuted++;
    const r = rect(el);
    if (r.width < 4 || r.height < 4) continue;
    const s = getComputedStyle(el);
    const txt = (el.textContent || "").replace(/\s+/g, " ").trim();
    const fontSize = parseFloat(s.fontSize) || 16;

    if (fontSize < 11.5 && txt.length > 10) {
      add("tiny_typography", "medium", el, { fontSize, text: txt.slice(0, 60) });
    }

    if (
      /\blorem ipsum\b|\bTODO:\b|\bTBD\b|\[object Object\]/i.test(txt) ||
      /(?:^|\s)(?:undefined|NaN)(?:\s|$)/.test(txt)
    ) {
      add("placeholder_copy", "high", el, { text: txt.slice(0, 100) });
    }

    // Contrast check on solid computed backgrounds (skip elements over bg-images or media)
    if (!opacityHidden(el) && r.top < innerHeight * 2 && r.bottom > -200) {
      const { bg, hasBgImage } = resolveBgInfo(el);
      const overlapsMedia = mediaRects.some(
        (m) => m.right > r.left && m.left < r.right && m.bottom > r.top && m.top < r.bottom
      );
      if (!hasBgImage && !overlapsMedia) {
        const fg = parseColor(s.color);
        if (fg && fg.a > 0.2) {
          const blendedFg = blendOver(fg, bg);
          const ratio = contrastRatio(blendedFg, bg);
          const weight = parseInt(s.fontWeight, 10) || 400;
          const isLarge = fontSize >= 24 || (fontSize >= 18.66 && weight >= 700);
          const minRatio = isLarge ? 3.0 : 4.5;
          if (ratio < minRatio) {
            add("low_contrast_text", "high", el, {
              ratio: rounded(ratio),
              required: minRatio,
              fg: s.color,
              bg: `rgb(${Math.round(bg.r)}, ${Math.round(bg.g)}, ${Math.round(bg.b)})`,
              text: txt.slice(0, 60)
            });
          }
        }
      }
    }

    visibleTextBoxes.push({ el, box: r, text: txt, s });
  }

  // Pairwise text overlap check
  for (let i = 0; i < visibleTextBoxes.length; i++) {
    const a = visibleTextBoxes[i];
    if (opacityHidden(a.el)) continue;
    for (let j = i + 1; j < visibleTextBoxes.length; j++) {
      const b = visibleTextBoxes[j];
      if (opacityHidden(b.el)) continue;
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const ox = Math.max(0, Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left));
      const oy = Math.max(0, Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top));
      if (ox <= 4 || oy <= 4) continue;
      const minArea = Math.min(a.box.width * a.box.height, b.box.width * b.box.height);
      if (minArea > 0 && (ox * oy) / minArea > 0.22) {
        add("text_overlap", "high", a.el, {
          other: label(b.el),
          aText: a.text.slice(0, 40),
          bText: b.text.slice(0, 40),
          overlapRatio: rounded((ox * oy) / minArea)
        });
      }
    }
  }

  // Stuck invisible sections in active viewport
  for (const el of Array.from(document.querySelectorAll("main section, section, article, h1, h2, h3, [data-animate]")).slice(0, 150)) {
    if (!rendered(el) || el.closest('[aria-hidden="true"],[role="dialog"],dialog') || isSrOnly(el)) continue;
    const r = rect(el);
    if (r.height < 24 || r.width < 60) continue;
    if (r.top < innerHeight - 40 && r.bottom > 40) {
      checksExecuted++;
      const op = effectiveOpacity(el);
      if (op <= 0.05) {
        add("stuck_invisible_content", "high", el, {
          opacity: rounded(op),
          box: r,
          text: (el.textContent || "").trim().slice(0, 60)
        });
      }
    }
  }

  // Empty hero void & large vertical gaps
  const contentBlocks = Array.from(
    document.querySelectorAll("h1,h2,h3,p,img,svg,canvas,video,button,a,form,table,ul,ol,article,section > div")
  )
    .filter((el) => rendered(el) && !opacityHidden(el) && !isSrOnly(el) && !el.closest("header,nav,[role='banner']"))
    .slice(0, 300)
    .map((el) => ({ el, box: rect(el) }))
    .filter((item) => item.box.width >= 16 && item.box.height >= 12);

  let aboveFoldArea = 0;
  let hasAboveFoldContent = false;
  for (const item of contentBlocks) {
    if (item.box.top < innerHeight && item.box.bottom > 0) {
      hasAboveFoldContent = true;
      const cw = Math.max(0, Math.min(innerWidth, item.box.right) - Math.max(0, item.box.left));
      const ch = Math.max(0, Math.min(innerHeight, item.box.bottom) - Math.max(0, item.box.top));
      aboveFoldArea += cw * ch;
    }
  }
  const viewportArea = Math.max(1, innerWidth * innerHeight);
  const aboveFoldCoverageRatio = Math.min(1, rounded(aboveFoldArea / viewportArea));
  if (viewport.scrollY < 40) {
    checksExecuted++;
    if (!hasAboveFoldContent || aboveFoldCoverageRatio < 0.08) {
      add("empty_hero_void", "high", null, {
        aboveFoldCoverageRatio,
        hasAboveFoldContent,
        innerWidth,
        innerHeight
      });
    }
  }

  // Detect large vertical blank gaps across document
  const docBlocks = contentBlocks
    .map((item) => ({
      top: item.box.top + viewport.scrollY,
      bottom: item.box.bottom + viewport.scrollY
    }))
    .filter((b) => b.bottom > b.top)
    .sort((a, b) => a.top - b.top);
  if (docBlocks.length > 1) {
    checksExecuted++;
    let maxEnd = docBlocks[0].bottom;
    const gapThreshold = Math.max(460, innerHeight * 0.6);
    for (let i = 1; i < docBlocks.length; i++) {
      const gap = docBlocks[i].top - maxEnd;
      if (gap > gapThreshold) {
        add("large_vertical_void", "medium", null, {
          gapPx: rounded(gap),
          fromY: rounded(maxEnd),
          toY: rounded(docBlocks[i].top)
        });
      }
      if (docBlocks[i].bottom > maxEnd) maxEnd = docBlocks[i].bottom;
    }
  }

  let criticalCount = 0;
  let highCount = 0;
  let mediumCount = 0;
  for (const f of findings) {
    if (f.severity === "critical") criticalCount++;
    else if (f.severity === "high") highCount++;
    else mediumCount++;
  }

  return {
    purpose: "Automated layout, contrast, media, and DOM smoke audit; pair with screenshot vision review.",
    page: location.origin + location.pathname,
    title: document.title,
    viewport,
    fontLoadingStatus: document.fonts ? document.fonts.status : "unknown",
    summary: {
      totalFindings: findings.length,
      critical: criticalCount,
      high: highCount,
      medium: mediumCount,
      pass: criticalCount === 0 && highCount === 0,
      checksExecuted
    },
    metrics: {
      scrollHeight: viewport.scrollHeight,
      headingCount: allHeadings.length,
      h1Count: visibleH1s.length,
      imageCount: allImages.length,
      brokenImages,
      canvasCount: allCanvases.length,
      svgCount: allSvgs.length,
      videoCount: allVideos.length,
      buttonCount: document.querySelectorAll("button,[role='button']").length,
      linkCount: allLinks.length,
      aboveFoldCoverageRatio,
      loadedFontsCount: document.fonts ? document.fonts.size : 0
    },
    findings,
    headings: headings.slice(0, 30),
    headers: headers.map(({ el, ...rest }) => rest),
    limitsReached: {
      headings: allHeadings.length > 120,
      links: allLinks.length > 500,
      controls: allControls.length > 600,
      findings: findings.length >= 200
    }
  };
}
