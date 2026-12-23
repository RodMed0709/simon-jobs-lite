import { useEffect, useRef } from "react";
import type { Dictionary } from "@/i18n";

/** A recording of the page. Nothing is downloaded until it is on screen, and it waits for a click if the person asked for less motion. */
export function Demo({ t }: { t: Dictionary }) {
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const element = video.current;
    if (!element || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) void element.play().catch(() => {});
        else element.pause();
      },
      { threshold: 0.4 },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <section className="demo" aria-labelledby="demo">
      <h2 id="demo">{t.home.demo}</h2>
      <video ref={video} src="/demo.mp4" poster="/demo.jpg" width={1080} height={720} aria-label={t.home.demoLabel} preload="none" muted loop playsInline controls />
    </section>
  );
}
