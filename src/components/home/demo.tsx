import { useEffect, useRef } from "react";
import type { Dictionary } from "@/i18n";

/** Recordings of the page: the whole tour, and a short one for each thing people ask about. */
export function Demo({ t }: { t: Dictionary }) {
  return (
    <section className="demo" aria-labelledby="demo">
      <h2 id="demo">{t.home.demo}</h2>
      <Clip name="demo" label={t.home.demoLabel} />
      <ul className="demo-clips">
        {t.clips.map(({ name, title, text }) => (
          <li key={name}>
            <Clip name={name} label={title} />
            <h3>{title}</h3>
            <p>{text}</p>
          </li>
        ))}
      </ul>
      <p className="demo-note">{t.clipsNote}</p>
    </section>
  );
}

/** Nothing is downloaded until it is on screen, and it waits for a click if the person asked for less motion. */
function Clip({ name, label }: { name: string; label: string }) {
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

  return <video ref={video} src={`/${name}.mp4`} poster={`/${name}.jpg`} width={1080} height={720} aria-label={label} preload="none" muted loop playsInline controls />;
}
