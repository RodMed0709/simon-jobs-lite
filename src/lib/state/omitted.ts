import type { Cv } from "../cv/schema";
import { plain, strings } from "../text";

const MAX_SHOWN = 12;
/** Words of the titles of a CV. A line made only of these is a heading, and the page has its own. */
const HEADING_WORDS = new Set(
  `academic academica academico accepted achievements appointments certificaciones certificados certifications competencias competences competencies
   complementaria complementarios core curriculum vitae cursos courses datos education employment estudios experience experiencia experiences formacion
   formation habilidades history idiomas information informacion laboral languages langues licenses personal personales perfil profesional profesionales
   professional professionnelle profile profil published relevant resume skills summary technical tecnicas trayectoria work
   where have worked what good from with
   parcours professionnel experiences competence competences formations diplomes langues centres interet loisirs coordonnees informations personnelles certificats
   lebenslauf berufserfahrung beruflicher werdegang ausbildung bildungsweg kenntnisse fahigkeiten kompetenzen sprachen sprachkenntnisse personliche angaben zertifikate weiterbildung interessen kurzprofil
   curriculo dados pessoais resumo experiencias profissional profissionais formacao academica competencias certificacoes cursos idiomas objetivo
   esperienza esperienze lavorativa lavorative professionale professionali istruzione formazione competenze lingue certificazioni dati profilo corsi`.split(/\s+/),
);
const tokens = (text: string) =>
  (plain(text).match(/[\p{L}\p{N}]+/gu) ?? []).filter((word) => word.length > 3 || /\d/.test(word));

/** Lines of the file that did not make it to the CV, so nothing goes missing in silence. */
export function omittedLines(file: string, cv: Cv): string[] {
  const known = new Set(strings({ ...cv, sectionOrder: [] }).flatMap(tokens));
  const lines = file.split(/\n+/).map((line) => line.replace(/\s+/g, " ").trim()).filter((line) => {
    const words = tokens(line);
    // One or two loose words are a heading or a page number.
    if (words.length < 2 || words.every((word) => HEADING_WORDS.has(word)) || /^(?:p[aá]gina|page|seite)\s+\d+/i.test(line)) return false;
    return words.filter((word) => known.has(word)).length < words.length / 2;
  });
  return [...new Set(lines)].slice(0, MAX_SHOWN).map((line) => line.slice(0, 200));
}
