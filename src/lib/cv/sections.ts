/** What is common to the fixed sections and the ones the person makes: their title, where they are and what they hold. */

import { plain } from "../text";
import { sectionKeys, type Cv, type CustomSection, type Lang, type SectionKey, type SectionRef } from "./schema";

/** Printed on the CV when the person did not choose another title. */
export const defaultHeadings: Record<Lang, Record<SectionKey, string>> = {
  es: {
    summary: "Perfil profesional",
    experience: "Experiencia profesional",
    education: "Educación",
    certifications: "Certificaciones",
    skills: "Habilidades",
    languages: "Idiomas",
  },
  en: {
    summary: "Professional Summary",
    experience: "Work Experience",
    education: "Education",
    certifications: "Certifications",
    skills: "Skills",
    languages: "Languages",
  },
  fr: {
    summary: "Profil professionnel",
    experience: "Expérience professionnelle",
    education: "Formation",
    certifications: "Certifications",
    skills: "Compétences",
    languages: "Langues",
  },
  de: {
    summary: "Profil",
    experience: "Berufserfahrung",
    education: "Ausbildung",
    certifications: "Zertifikate",
    skills: "Kenntnisse",
    languages: "Sprachen",
  },
  pt: {
    summary: "Resumo profissional",
    experience: "Experiência profissional",
    education: "Formação acadêmica",
    certifications: "Certificações",
    skills: "Habilidades",
    languages: "Idiomas",
  },
  it: {
    summary: "Profilo professionale",
    experience: "Esperienza lavorativa",
    education: "Istruzione e formazione",
    certifications: "Certificazioni",
    skills: "Competenze",
    languages: "Lingue",
  },
};

/** What "Add section" offers, in the language of the CV because the title is printed on it. */
export const suggestedSections: Record<Lang, string[]> = {
  es: ["Proyectos", "Voluntariado", "Premios", "Publicaciones", "Intereses"],
  en: ["Projects", "Volunteering", "Awards", "Publications", "Interests"],
  fr: ["Projets", "Bénévolat", "Prix et distinctions", "Publications", "Centres d'intérêt"],
  de: ["Projekte", "Ehrenamt", "Auszeichnungen", "Veröffentlichungen", "Interessen"],
  pt: ["Projetos", "Trabalho voluntário", "Prêmios", "Publicações", "Interesses"],
  it: ["Progetti", "Volontariato", "Premi", "Pubblicazioni", "Interessi"],
};

/** Other names people give to the fixed sections, so "the languages part" is found in any language. */
const alsoCalled: Record<SectionKey, string[]> = {
  summary: ["summary", "profile", "perfil", "resumen", "profil", "resume", "zusammenfassung", "kurzprofil", "resumo", "profilo", "sommario"],
  experience: ["experience", "experiencia", "experiencia laboral", "experiences", "parcours professionnel", "erfahrung", "berufspraxis", "beruflicher werdegang", "esperienza", "esperienze", "esperienza professionale", "esperienze professionali"],
  education: ["education", "educacion", "estudios", "formacion", "formation", "formations", "etudes", "diplomes", "bildung", "studium", "bildungsweg", "ausbildung", "formacao", "escolaridade", "istruzione", "formazione", "studi"],
  certifications: ["certifications", "certificates", "certificaciones", "certificados", "certificats", "zertifikate", "zertifizierungen", "certificacoes", "certificazioni", "certificati"],
  skills: ["skills", "habilidades", "competences", "fahigkeiten", "kompetenzen", "competencias", "competenze", "abilita"],
  languages: ["languages", "idiomas", "langues", "sprachkenntnisse", "linguas", "lingue"],
};

export const refOf = (section: Pick<CustomSection, "id">): SectionRef => `custom.${section.id}`;

export const isFixed = (name: string): name is SectionKey => (sectionKeys as readonly string[]).includes(name);

export function customOf(cv: Cv, ref: string): CustomSection | undefined {
  return cv.custom.find((section) => refOf(section) === ref);
}

/** Path of the items of a section, for lib/state/paths.ts. The summary has none. */
export const listOf = (ref: SectionRef): string => (isFixed(ref) ? ref : `${ref}.entries`);

/** The title printed on the CV. */
export function sectionTitle(cv: Cv, ref: string): string {
  if (isFixed(ref)) return cv.headings[ref]?.trim() || defaultHeadings[cv.lang][ref];
  return customOf(cv, ref)?.title ?? "";
}

export function isEmptySection(cv: Cv, ref: string): boolean {
  if (ref === "summary") return cv.summary.trim() === "";
  return isFixed(ref) ? cv[ref].length === 0 : (customOf(cv, ref)?.entries.length ?? 0) === 0;
}

export const allSections = (cv: Cv): SectionRef[] => [...sectionKeys, ...cv.custom.map(refOf)];

export const hiddenSections = (cv: Cv): SectionRef[] => allSections(cv).filter((ref) => !cv.sectionOrder.includes(ref));

/** Finds a section by its key, its id or the title it shows, in that order. */
export function findSection(cv: Cv, name: string): SectionRef | null {
  const wanted = plain(name).trim();
  const refs = allSections(cv);
  return (
    refs.find((ref) => ref === name || ref === `custom.${name}`) ??
    refs.find((ref) => plain(sectionTitle(cv, ref)).trim() === wanted) ??
    sectionKeys.find((key) => alsoCalled[key].includes(wanted) || Object.values(defaultHeadings).some((names) => plain(names[key]) === wanted)) ??
    null
  );
}
