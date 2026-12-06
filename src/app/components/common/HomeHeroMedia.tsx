import { useEffect, useRef, useState } from "react";

export function HomeHeroMedia() {
  const layer = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [visible, setVisible] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(preference.matches);
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const intro = layer.current?.closest<HTMLElement>(".home-intro");
    const header = document.querySelector("header");
    if (!intro || !header) return;
    const measureHeader = () => intro.style.setProperty("--home-header-height", `${header.getBoundingClientRect().height}px`);
    measureHeader();
    const resize = new ResizeObserver(measureHeader);
    resize.observe(header);
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(intro);
    return () => { resize.disconnect(); observer.disconnect(); };
  }, []);

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    if (!visible || reducedMotion || failed) {
      element.pause();
      return;
    }
    let active = true;
    element.play().catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [visible, reducedMotion, failed]);

  return <div ref={layer} className="home-hero-media" data-visible={visible} aria-hidden="true">
    <img className="home-hero-poster" src="/videos/hero-bokeh-poster.webp" alt="" fetchPriority="high" />
    {!reducedMotion && !failed && <video ref={video} className="home-hero-video" src="/videos/hero-bokeh.mp4"
      poster="/videos/hero-bokeh-poster.webp" autoPlay muted loop playsInline preload="metadata"
      tabIndex={-1} onError={() => setFailed(true)} />}
    <div className="home-hero-shade" />
  </div>;
}
