// Fade/slide elements in as they enter the viewport
const io = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) { e.target.dataset.shown = "true"; io.unobserve(e.target); }
}, { threshold: 0.12 });
document.querySelectorAll(".reveal").forEach((el) => io.observe(el));

// Parallax: expose scroll position to the aurora layers
let ticking = false;
addEventListener("scroll", () => {
  if (ticking) return; ticking = true;
  requestAnimationFrame(() => { document.documentElement.style.setProperty("--scroll", scrollY); ticking = false; });
}, { passive: true });
