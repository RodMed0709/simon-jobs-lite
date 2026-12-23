import { memo, type CSSProperties } from "react";
import type { Cv, SectionKey } from "@/lib/cv/schema";
import { customOf, isEmptySection, isFixed, sectionTitle } from "@/lib/cv/sections";
import type { CvStyle } from "@/lib/export/styles";
import { Icon } from "../icons";

/** The person's own CV, small and still. It shares the page's classes, so both change together. */
export const Miniature = memo(function Miniature({ cv, style, accent, picture }: { cv: Cv; style: CvStyle; accent: string; picture?: string }) {
  const dated = (id: string, title: string, start: string, end: string, sub: string, lines: string[]) => (
    <div className="block" key={id}>
      <div className="line">
        <span className="strong">{title}</span>
        <span className="dates">{[start, end].filter(Boolean).join(" - ")}</span>
      </div>
      <div className="line line-sub">{sub}</div>
      <ul className="bullets">{lines.map((line, i) => <li key={i}>{line}</li>)}</ul>
    </div>
  );
  const pair = (id: string, label: string, text: string) => (
    <div className="block" key={id}><span className="strong">{label}</span> {text}</div>
  );
  const body: Record<SectionKey, () => React.ReactNode> = {
    summary: () => (cv.summary ? <div className="block">{cv.summary}</div> : null),
    experience: () => cv.experience.map((e) => dated(e.id, e.role, e.start, e.end, [e.company, e.location].filter(Boolean).join(", "), e.bullets)),
    education: () => cv.education.map((e) => dated(e.id, e.degree, e.start, e.end, e.school, [])),
    certifications: () => cv.certifications.map((c) => dated(c.id, c.name, c.date, "", c.issuer, [])),
    skills: () => cv.skills.map((s) => pair(s.id, s.label, s.items.join(", "))),
    languages: () => cv.languages.map((l) => pair(l.id, l.name, l.level)),
  };

  const own = (ref: string) => customOf(cv, ref)?.entries.map((e) => dated(e.id, e.title, e.start, e.end, [e.subtitle, e.location].filter(Boolean).join(", "), e.bullets));

  return (
    <span className="mini" aria-hidden="true">
      <div className={`sheet sheet-${style}`} style={{ "--accent": accent } as CSSProperties}>
        <div className="sheet-head">
          {style === "photo" ? (
            <span className="mini-photo">
              {/* eslint-disable-next-line @next/next/no-img-element -- it only exists in this browser */}
              {picture ? <img src={picture} alt="" /> : <Icon name="person" size={90} />}
            </span>
          ) : null}
          <span className="cv-name">{cv.person.name || "CV"}</span>
          <span className="cv-headline">{cv.person.headline}</span>
          <div className="contact">
            {[cv.person.email, cv.person.phone, cv.person.location].filter(Boolean).map((text) => <span key={text}>{text}</span>)}
          </div>
        </div>
        {cv.sectionOrder
          .filter((key) => !isEmptySection(cv, key))
          .map((key) => (
            <div className="section" key={key}>
              <div className="section-head"><p className="h2">{sectionTitle(cv, key)}</p></div>
              <div className="section-body">{isFixed(key) ? body[key]() : own(key)}</div>
            </div>
          ))}
      </div>
    </span>
  );
});
