import type { Lang } from "../cv/schema";
import { conceptsIn, moreIgnored, morePhrases, splitCompound, type NewLang } from "./lexicon-more";

/**
 * Spanish and English words for the same thing in job titles, degrees and
 * institutions. An English word may sit in several lists ("manager" is gerente,
 * jefe or encargado), but two Spanish words in different lists stay different:
 * turning "jefe" into "gerente" is a claim, not a translation.
 */
const concepts: Record<string, string> = {
  // Rank and trade. The person's level or occupation: checked in the headline too.
  gerente: "gerente gerencia manager",
  jefe: "jefe jefa manager head boss chief",
  encargado: "encargado manager attendant",
  director: "director head chief",
  subgerente: "subgerente",
  lider: "lider lead leader",
  supervisor: "supervisor",
  coordinador: "coordinador coordinator",
  senior: "senior sr",
  junior: "junior jr",
  presidente: "presidente president",
  vicepresidente: "vicepresidente vp",
  socio: "socio partner",
  fundador: "fundador cofundador founder cofounder",
  dueno: "dueno propietario owner",
  auxiliar: "auxiliar assistant aide clerk associate",
  asistente: "asistente assistant",
  ayudante: "ayudante assistant helper",
  asociado: "asociado associate",
  empleado: "empleado employee clerk",
  becario: "becario practicante pasante intern internship trainee practicas",
  analista: "analista analyst",
  especialista: "especialista specialist",
  consultor: "consultor consultant asesor advisor adviser",
  ejecutivo: "ejecutivo executive",
  representante: "representante representative rep",
  administrador: "administrador administrator manager",
  ingeniero: "ingeniero engineer",
  desarrollador: "desarrollador programador developer programmer",
  arquitecto: "arquitecto architect",
  disenador: "disenador designer",
  cientifico: "cientifico scientist",
  investigador: "investigador researcher",
  contador: "contador accountant",
  abogado: "abogado lawyer attorney",
  medico: "medico doctor physician",
  enfermero: "enfermero enfermera nurse",
  profesor: "profesor docente maestro teacher professor instructor",
  tecnico: "tecnico technician technical",
  vendedor: "vendedor salesperson seller salesman saleswoman",
  cajero: "cajero cashier teller",
  mesero: "mesero camarero waiter waitress server",
  cocinero: "cocinero cook",
  chef: "chef",
  chofer: "chofer conductor driver",
  repartidor: "repartidor courier driver",
  recepcionista: "recepcionista receptionist",
  secretaria: "secretaria secretario secretary ministry",
  almacenista: "almacenista warehouseman",
  obrero: "obrero operario worker laborer",
  operador: "operador operator",
  guardia: "guardia vigilante guard",
  electricista: "electricista electrician",
  plomero: "plomero fontanero plumber",
  carpintero: "carpintero carpenter",
  albanil: "albanil bricklayer mason",
  mecanico: "mecanico mechanic mechanical",
  limpieza: "limpieza intendencia cleaning cleaner janitor",
  ninera: "ninera nanny babysitter",
  cuidador: "cuidador caregiver",
  panadero: "panadero baker",
  psicologo: "psicologo psychologist",
  farmaceutico: "farmaceutico pharmacist pharmaceutical",
  dentista: "dentista odontologo dentist",
  traductor: "traductor translator",
  periodista: "periodista journalist reporter reportero",
  escritor: "escritor redactor writer copywriter",
  editor: "editor",
  fotografo: "fotografo photographer",
  reclutador: "reclutador recruiter",
  comprador: "comprador buyer",
  voluntario: "voluntario volunteer",
  freelance: "freelance freelancer",
  // Fields and places of work.
  ventas: "ventas venta sales",
  compras: "compras purchasing procurement",
  mercadotecnia: "mercadotecnia mercadeo marketing",
  contabilidad: "contabilidad contaduria contable accounting",
  finanzas: "finanzas financiero finance financial",
  administracion: "administracion administrativo administration administrative management",
  negocios: "negocios empresas business",
  comercio: "comercio comercial trade commercial commerce",
  proyecto: "proyecto project",
  producto: "producto product",
  datos: "datos data",
  sistemas: "sistemas systems",
  computo: "computo computacion computacional informatica computer computing",
  redes: "redes network networking",
  desarrollo: "desarrollo development",
  diseno: "diseno design",
  investigacion: "investigacion research",
  ingenieria: "ingenieria engineering",
  calidad: "calidad quality",
  produccion: "produccion production manufacturing manufactura",
  mantenimiento: "mantenimiento maintenance",
  almacen: "almacen bodega warehouse",
  tienda: "tienda store shop",
  sucursal: "sucursal branch",
  piso: "piso floor",
  turno: "turno shift",
  cocina: "cocina kitchen",
  restaurante: "restaurante restaurant",
  cuenta: "cuentas cuenta account",
  clave: "clave key",
  cliente: "cliente customer client",
  equipo: "equipo team",
  oficina: "oficina office",
  planta: "planta plant",
  linea: "linea line",
  cadena: "cadena chain",
  suministro: "suministro abastecimiento supply",
  seguridad: "seguridad security safety",
  salud: "salud health healthcare",
  enfermeria: "enfermeria nursing",
  medicina: "medicina medicine medical",
  derecho: "derecho leyes law",
  legal: "legal juridico",
  psicologia: "psicologia psychology",
  educacion: "educacion education pedagogia pedagogy",
  ensenanza: "ensenanza teaching",
  primaria: "primaria primary elementary",
  economia: "economia economics economy",
  comunicacion: "comunicacion communication",
  relaciones: "relaciones relations",
  matematicas: "matematicas mathematics math",
  fisica: "fisica physics",
  quimica: "quimica quimico chemistry chemical chemist",
  biologia: "biologia biology",
  estadistica: "estadistica statistics",
  ciencia: "ciencia science",
  artes: "arte arts",
  letras: "letras literatura literature",
  historia: "historia history",
  arquitectura: "arquitectura architecture",
  turismo: "turismo tourism",
  gastronomia: "gastronomia gastronomy culinary",
  industrial: "industrial",
  civil: "civil",
  electrico: "electrico electronica electrical electronics electronic",
  ambiental: "ambiental environmental",
  internacional: "internacional international",
  social: "social",
  redessociales: "media",
  trabajo: "trabajo work",
  impuestos: "impuestos fiscal tax",
  nomina: "nomina payroll",
  auditoria: "auditoria audit auditing",
  inventario: "inventario inventory",
  web: "web",
  nube: "nube cloud",
  inteligencia: "inteligencia intelligence",
  campo: "campo field",
  // Institutions.
  universidad: "universidad university",
  instituto: "instituto institute",
  escuela: "escuela school",
  colegio: "colegio college school",
  facultad: "facultad faculty school",
  centro: "centro center centre",
  academia: "academia academy",
  tecnologico: "tecnologico tecnologia technological technology",
  politecnico: "politecnico polytechnic",
  nacional: "nacional national",
  autonomo: "autonomo autonomous",
  estatal: "estatal estado state",
  publico: "publico public",
  privado: "privado private",
  superior: "superior higher",
  banco: "banco bank",
  hospital: "hospital",
  grupo: "grupo group",
  gobierno: "gobierno government",
  consejo: "consejo council board",
  servicio: "servicio service",
  general: "general",
  regional: "regional",
  norte: "norte north northern",
  sur: "sur south southern",
  este: "oriente east eastern",
  oeste: "poniente occidente west western",
};

const occupations = Object.keys(concepts).slice(0, Object.keys(concepts).indexOf("ventas"));

/** Rough stem: plural, gender and the most regular Spanish/English endings. */
export function stem(word: string): string {
  let out = word;
  if (out.length > 5 && /[^aeiou]es$/.test(out)) out = out.slice(0, -2);
  else if (out.length > 4 && /[^s]s$/.test(out)) out = out.slice(0, -1);
  if (out.length > 4) out = out.replace(/[aoe]$/, "");
  return out.replace(/cion$/, "tion").replace(/dor$/, "tor");
}

const byStem = new Map<string, string[]>();
for (const [concept, list] of Object.entries(concepts)) {
  for (const word of list.split(" ")) {
    const key = stem(word);
    byStem.set(key, [...(byStem.get(key) ?? []), concept]);
  }
}

/** Several words that mean one thing. Runs on `words()` output, in order. */
const phrases: [RegExp, string][] = [
  [/\b(?:unam|(?:universidad )?nacional autonoma de mexico|national autonomous university of mexico)\b/g, "qunam"],
  [/\b(?:ipn|instituto politecnico nacional|national polytechnic institute)\b/g, "qipn"],
  [/\b(?:itesm|(?:instituto )?tecnologico (?:y de estudios superiores )?de monterrey|tec de monterrey|monterrey institute of technology)\b/g, "qitesm"],
  [/\b(?:mit|massachusetts institute of technology)\b/g, "qmit"],
  [/\b(?:imss|instituto mexicano del seguro social|mexican social security institute)\b/g, "qimss"],
  [/\b(?:recursos humanos|human resources|rrhh|rh|hr|capital humano|human capital)\b/g, "qhr"],
  [/\b(?:(?:atencion|servicio) (?:a|al|a los) clientes?|(?:customer|client) (?:service|support|care))\b/g, "qcustomerservice"],
  [/\b(?:sales (?:associate|assistant|representative|rep|person|clerk)|representante de ventas)\b/g, "vendedor"],
  [/\b(?:por (?:mi|su) cuenta|por cuenta propia|trabajador independiente|independiente|self employed|on my own|freelancer?)\b/g, "freelance"],
  [/\b(?:vice president)\b/g, "vicepresidente"],
  [/\b(?:assistant manager)\b/g, "subgerente"],
  [/\b(?:mba|master(?: s)? (?:of|in) business administration|maestria en administracion de (?:empresas|negocios))\b/g, "qmba"],
  [/\b(?:ph d|phd|doctorado|doctorate|doctor of philosophy)\b/g, "qphd"],
  [/\b(?:bachelor(?: s)?(?: of (?:science|arts))?(?: degree)?|b ?sc|b ?[as](?= in\b)|licenciatura|licenciad[oa]|lic)\b/g, "qbachelor"],
  [/(?<!\bscrum )\b(?:maestria|master(?: s)?(?: of (?:science|arts))?(?: degree)?|m ?sc)\b/g, "qmaster"],
  [/\b(?:associate(?: s)? degree|tecnico superior(?: universitario)?|tsu)\b/g, "qassociate"],
  [/\b(?:preparatoria|prepa|bachillerato|high school(?: diploma)?)\b/g, "qhighschool"],
  [/\b(?:secundaria|middle school)\b/g, "qmiddleschool"],
];
const degreeConcepts = ["qmba", "qphd", "qbachelor", "qmaster", "qassociate", "qhighschool", "qmiddleschool"];

const ignored = new Set(
  ("de del la el los las lo en y e o a al un una con para por su mi of the and in for an at on with to s " +
    "degree grado titulo carrera").split(" "),
);

export type Term = { concepts: string[]; known: boolean };

const isNew = (lang: Lang | null): lang is NewLang => lang !== null && lang !== "es" && lang !== "en";
const allPhrases = [...phrases, ...Object.values(morePhrases).flat()];

/** Meaningful words of a phrase, each with every concept it may stand for. `lang` is the one the text is written in. */
export function terms(plainWords: string, lang: Lang | null = null): Term[] {
  const own = isNew(lang) ? lang : null;
  let text = plainWords;
  for (const [pattern, name] of [...(own ? morePhrases[own] : []), ...phrases]) text = text.replace(pattern, name);
  const all = text.split(" ").filter(Boolean).flatMap((word) => (own === "de" ? splitCompound(word) : [word]));
  const skipped = own ? moreIgnored[own] : ignored;
  const kept = all.filter((word) => !skipped.has(word));
  return (kept.length > 0 ? kept : all).map((word) => {
    if (/^q[a-z]+$/.test(word) && allPhrases.some(([, name]) => name === word)) return { concepts: [word], known: true };
    const found = (own && conceptsIn(own, word)) ?? byStem.get(stem(word));
    if (!found) return { concepts: [stem(word)], known: false };
    // With the word itself last: a name reads the same in every language.
    return { concepts: own ? [...found, stem(word)] : found, known: true };
  });
}

export function isOccupation(term: Term): boolean {
  return term.concepts.some((concept) => occupations.includes(concept) || degreeConcepts.includes(concept));
}
