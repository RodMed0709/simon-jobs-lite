// A second set of made-up CVs, written after the verifier to check it on text it was not tuned for.
import { describe, expect, it } from "vitest";
import { emptyCv } from "../cv/schema";
import { findUnsupported } from "./index";
const F = `CARLA IBÁÑEZ PRADO
Tel: 81 1234 5678  Correo: carla.ibanez@example.com
Jefa de almacén en Distribuidora Peña Nube, S.A. de C.V. (Monterrey, N.L.)
Ago. 2017 – Dic. 2020
• Coordiné a 8 almacenistas y 3 montacarguistas; reduje mermas de 12% a 4%
• Inventario con valor de 3.5 millones de pesos
Ingeniera de procesos
Enero de 2015 a julio de 2017, Manufacturas Ocre
Ingeniería Industrial, Instituto Tecnológico de Saltillo (2010-2014)
Inglés: TOEFL 550, nivel B2
Promedio: 9.1/10
Community manager, Estudio Pino, 2009
Maestra de primaria, Colegio Alba`;
const E = `Priya Holloway | Line cook, Osprey Diner, Summer 2021
Registered Nurse at St. Alder Hospital, 01/15/2018 to 12/2020. Cared for 6-8 patients per shift
Raised $1.5 million; grew revenue from $200k to $1.1M (450%)
Associate Degree in Nursing, Kestrel Community College, May 2016
Over two hundred volunteers trained. Software Engineer Intern, Quillon Labs`;
const b = (t: string) => ({ bullets: [t] });
const cases: [boolean, "es" | "en", string, Record<string, unknown>][] = [
 [false,"en",F,{role:"Warehouse Manager",company:"Distribuidora Peña Nube",start:"Aug 2017",end:"December 2020"}],
 [true,"en",F,b("Coordinated 11 people")],
 [false,"en",F,b("Coordinated 8 warehouse workers and 3 forklift operators, cutting waste from 12% to 4%")],
 [false,"en",F,b("Inventory worth MXN 3.5 million")],
 [false,"en",F,b("Inventory worth $3.5M MXN")],
 [false,"en",F,{role:"Process Engineer",company:"Manufacturas Ocre",start:"January 2015",end:"July 2017"}],
 [false,"en",F,{degree:"B.S. in Industrial Engineering",school:"Saltillo Institute of Technology",start:"2010",end:"2014",details:"GPA 9.1/10"}],
 [false,"en",F,{degree:"Bachelor's in Industrial Engineering"}],
 [false,"es",F,{role:"Community Manager"}],
 [false,"en",F,{role:"Elementary School Teacher"}],
 [false,"en",F,{role:"Primary School Teacher"}],
 [false,"es",E,{role:"Cocinera de línea",company:"Osprey Diner",start:"Verano 2021"}],
 [false,"es",E,{role:"Enfermera titulada",company:"St. Alder Hospital",start:"15/01/2018",end:"Dic 2020"}],
 [false,"es",E,{role:"Enfermera registrada",start:"enero 2018"}],
 [false,"es",E,b("Atendí de 6 a 8 pacientes por turno")],
 [false,"es",E,b("Recaudé 1.5 millones de dólares y subí ingresos de 200 mil a 1.1 millones (450 %)")],
 [false,"es",E,b("Capacité a más de 200 voluntarios")],
 [false,"es",E,{role:"Practicante de ingeniería de software",company:"Quillon Labs"}],
 [false,"es",E,{role:"Becario de Ingeniería de Software"}],
 [false,"es",E,{degree:"Técnico Superior en Enfermería",school:"Kestrel Community College",end:"mayo de 2016"}],
 [false,"en",E,b("One of the first to join; second shift, once a week")],
 [false,"es","trabajo de mesero desde hace 3 años en El Farol, gano propinas",{role:"Mesero",company:"El Farol"}],
 [true,"es",F,b("Coordiné a 12 almacenistas")],
 [true,"es",F,b("Inventario de 3.5 mil pesos")],
 [true,"es",F,b("Ahorro de $550")],
 [true,"es",F,b("Obtuve 5 mil clientes")],
 [true,"es",F,{role:"Gerente de almacén"}],
 [true,"en",F,{role:"Director of Operations"}],
 [true,"en",F,{role:"Senior Process Engineer"}],
 [true,"es",F,{company:"Manufacturas Ocre Internacional"}],
 [true,"es",F,{start:"Sep 2017"}],
 [true,"es",F,{degree:"Maestría en Ingeniería Industrial"}],
 [true,"es",F,{school:"Instituto Tecnológico de Monterrey"}],
 [true,"en",E,b("Cared for 68 patients")],
 [true,"en",E,b("Raised $15 million")],
 [true,"en",E,b("Raised €1.5 million")],
 [true,"en",E,{role:"Head Nurse"}],
 [true,"en",E,{degree:"Bachelor of Science in Nursing"}],
 [true,"en",E,{role:"Software Engineer"}],
 [true,"es",E,{role:"Ingeniero de software"}],
 [true,"en",E,b("Trained two thousand volunteers")],
 [true,"en",E,{start:"02/2018"}],
 [true,"en",E,{start:"15 Feb 2018"}],
 [true,"en","I once worked in a shop",b("Managed 11 people")],
 [true,"es","mi cel es 5512345678",b("Manejé 5512 pedidos")],
 [true,"es",F,b("Contacto: otra@example.com")],
 [false,"es","Primero fui practicante, ingeniero de software desde 2020",{role:"Ingeniero de software",start:"2020"}],
 [false,"es","Fui cajera, asistente, gerente de tienda",{role:"Gerente de tienda"}],
 [true,"es","Asistente de contador en Despacho Olmo",{role:"Contador",company:"Despacho Olmo"}],
 [true,"es","Ingeniero junior",{role:"Ingeniero"}],
 [false,"es","Vendí 2 millones 500 mil pesos en 2022",b("Ventas por $2,500,000 en 2022")],
 [false,"es","Atendí 2000 clientes",b("Atendí a 2,000 clientes")],
 [false,"es","1. Vendedor\n2. Cajero\nbajamos 1,5% la merma",b("Reduje la merma 1.5%")],
 [true,"es","1. Vendedor\n2. Cajero\n7. Chofer",b("Abrí 7 tiendas")],
 [false,"en","entre 10 y 15 personas, de 2 a 3 millones",b("Led 10 to 15 people; $2-3 million")],
 [false,"es","Trabajé en H-E-B y en Centro Médico Lirio",{company:"HEB"}],
 [false,"es","Trabajé en H-E-B y en Centro Médico Lirio",{company:"CML"}],
 [true,"es","Trabajé en CML",{company:"Centro Médico Lirio"}],
 [false,"en","Me dedico a la plomería, soy plomero por mi cuenta",{role:"Plumber",company:"Freelance"}],
 [true,"es",F,{role:"Jefa de almacén y logística"}],
];
describe.each([true, false])("second set, invented: %s", (invented) => {
  it.each(cases.filter(([bad]) => bad === invented).map((c) => [`${c[1]} ${JSON.stringify(c[3])}`, c] as const))("%s", (_name, [bad, lang, file, patch]) => {
    const cv = emptyCv(lang);
    if ("degree" in patch || "school" in patch) {
      cv.education = [{ id: "x", degree: "", school: "", start: "", end: "", details: "", ...patch }];
    } else {
      cv.experience = [{ id: "x", role: "", company: "", location: "", start: "", end: "", bullets: [], ...patch }];
    }
    const flags = findUnsupported(cv, { file, said: [], confirmed: [] });
    expect(flags.map((f) => f.value)).toHaveLength(bad ? 1 : 0);
  });
});
