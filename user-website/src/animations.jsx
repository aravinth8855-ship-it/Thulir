import React, { useRef } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";

// Shared easing and timing so every reveal moves with the same rhythm.
export const EASE = [0.22, 1, 0.36, 1];

// Fade and slide a block in whenever it scrolls into view.
// Under reduced motion the element simply renders in place.
export function Reveal({ as = "div", delay = 0, y = 24, className, children, ...rest }) {
  const reduce = useReducedMotion();
  const Tag = motion[as] || motion.div;
  return (
    <Tag
      className={className}
      initial={reduce ? false : { opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: false, amount: 0.15 }}
      transition={{ duration: 0.7, ease: EASE, delay }}
      {...rest}
    >
      {children}
    </Tag>
  );
}

// Heading whose words rise in one after another.
export function SectionHeading({ as = "h2", text, className }) {
  const reduce = useReducedMotion();
  const Tag = motion[as] || motion.h2;
  const words = String(text || "").split(" ");
  return (
    <Tag className={className} aria-label={text}>
      {words.map((w, i) => (
        <motion.span
          key={i}
          aria-hidden="true"
          style={{ display: "inline-block", marginRight: "0.25em" }}
          initial={reduce ? false : { opacity: 0, y: "0.6em" }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: false, amount: 0.6 }}
          transition={{ duration: 0.6, ease: EASE, delay: i * 0.06 }}
        >
          {w}
        </motion.span>
      ))}
    </Tag>
  );
}

// Gentle vertical drift for banner imagery as the page scrolls.
// The wrapper clips overflow so the image never leaks outside its box.
export function Parallax({ distance = 48, className, children }) {
  const ref = useRef(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], [-distance, distance]);
  return (
    <div ref={ref} className={className} style={{ overflow: "hidden" }}>
      <motion.div style={{ y: reduce ? 0 : y }}>{children}</motion.div>
    </div>
  );
}

// Placeholder grid shown while product data is being fetched.
export function ProductSkeleton({ count = 8 }) {
  return (
    <div className="grid skeleton-grid" aria-busy="true" aria-label="Loading products">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="skel-card" style={{ animationDelay: `${i * 0.08}s` }}>
          <div className="skel skel-image" />
          <div className="skel skel-line short" />
          <div className="skel skel-line" />
        </div>
      ))}
    </div>
  );
}

// ---- Page-level scroll reveal and parallax ----
// Works on any element marked with data-reveal, including content React renders later.
// It uses IntersectionObserver rather than CSS scroll-driven timelines, so Firefox is covered too.
// Content stays visible unless JavaScript runs and reduced motion is not requested.
export function initMotionEnhancements() {
  if (typeof window === "undefined" || !document.body) return;
  if (!("IntersectionObserver" in window)) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  document.documentElement.classList.add("js-reveal");

  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting && entry.intersectionRatio >= 0.12) {
          entry.target.setAttribute("data-revealed", "");
        } else if (!entry.isIntersecting) {
          // Re-arm only after the block fully leaves the viewport.
          // The next entrance uses exactly the original reveal transition.
          entry.target.removeAttribute("data-revealed");
        }
      }
    },
    { threshold: [0, 0.12], rootMargin: "0px" },
  );

  const observe = (el) => {
    if (el.hasAttribute("data-rv")) return;
    el.setAttribute("data-rv", "");
    io.observe(el);
  };
  const scan = (root) => {
    if (root.matches?.("[data-reveal]")) observe(root);
    root.querySelectorAll?.("[data-reveal]").forEach(observe);
  };

  scan(document.body);
  new MutationObserver((mutations) => {
    for (const m of mutations) {
      m.addedNodes.forEach((node) => {
        if (node.nodeType === 1) scan(node);
      });
      m.removedNodes.forEach((node) => {
        if (node.nodeType !== 1 || node.isConnected) return;
        const release=el=>{io.unobserve(el);el.removeAttribute("data-rv");el.removeAttribute("data-revealed")};
        if(node.matches?.("[data-reveal]"))release(node);
        node.querySelectorAll?.("[data-reveal]").forEach(release);
      });
    }
  }).observe(document.body, { childList: true, subtree: true });

  // Gentle vertical parallax for images marked data-parallax.
  let ticking = false;
  const update = () => {
    ticking = false;
    const vh = window.innerHeight;
    document.querySelectorAll(".market-hero img[data-parallax], .market-offer img[data-parallax]").forEach((img) => {
      const box = img.parentElement?.getBoundingClientRect();
      if (!box || box.bottom < 0 || box.top > vh) return;
      const progress = (box.top + box.height / 2 - vh / 2) / (vh / 2 + box.height / 2);
      const shift = Math.max(-1, Math.min(1, progress)) * -14;
      img.style.setProperty("--py", shift.toFixed(1) + "px");
    });
  };
  const request = () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(update);
    }
  };
  window.addEventListener("scroll", request, { passive: true });
  window.addEventListener("resize", request);
  update();
}
