import { emptyCv, type Cv } from "../cv/schema";

/** Invented people, used only by the tests. */
export const shortCv: Cv = {
  ...emptyCv("es"),
  person: {
    name: "Íñigo Peña Agüero",
    headline: "Diseñador gráfico",
    email: "inigo.pena@example.com",
    phone: "+52 999 555 0134",
    location: "Mérida, Yucatán",
    links: ["https://www.linkedin.com/in/inigo-pena-ejemplo/", "inigopena.example.com"],
  },
  summary:
    "Diseño identidad de marca y empaque para negocios de alimentos. Me ocupo del proyecto completo, del primer boceto a la supervisión en imprenta.",
  experience: [
    {
      id: "e1", role: "Diseñador gráfico", company: "Taller Cigüeña", location: "Mérida, Yucatán", start: "Mar 2022", end: "Actual",
      bullets: [
        "Rediseñé el empaque de 14 productos de una marca de miel; la línea entró a 60 tiendas.",
        "Preparé originales para offset, flexografía y corte láser.",
        "Coordiné a dos ilustradoras y a un fotógrafo en el catálogo «Sabores del sur».",
      ],
    },
    {
      id: "e2", role: "Auxiliar de diseño", company: "Imprenta El Pingüino", location: "Campeche", start: "2020", end: "2022",
      bullets: ["Revisé archivos de clientes antes de impresión.", "Armé volantes, menús y lonas para comercios locales."],
    },
  ],
  education: [
    { id: "d1", degree: "Licenciatura en Diseño Gráfico", school: "Universidad Ficticia del Mayab", start: "2016", end: "2020", details: "" },
  ],
  skills: [
    { id: "s1", label: "Programas", items: ["Illustrator", "InDesign", "Photoshop", "Figma"] },
    { id: "s2", label: "Oficio", items: ["Preprensa", "Tipografía", "Fotografía de producto"] },
  ],
  languages: [
    { id: "l1", name: "Español", level: "nativo" },
    { id: "l2", name: "Inglés", level: "B2" },
  ],
};

const jobs = [
  ["Director of Supply Chain", "Northwind Example Foods", "Austin, TX", "Jan 2021", "Present"],
  ["Senior Operations Manager", "Contoso Sample Logistics", "Dallas, TX", "Jun 2017", "Dec 2020"],
  ["Operations Manager", "Fabrikam Test Retail", "Monterrey, Mexico", "Feb 2014", "May 2017"],
  ["Logistics Analyst", "Placeholder Freight Co.", "Monterrey, Mexico", "Aug 2011", "Jan 2014"],
  ["Warehouse Supervisor", "Demo Distribution", "Saltillo, Mexico", "2009", "2011"],
];
const work = [
  "Moved 38% of inbound freight from spot rates to annual contracts, which cut transport spend by $2.4 million in the first year.",
  "Led a team of 26 planners, buyers and warehouse leads across four sites.",
  "Replaced three spreadsheets with one demand plan that sales and finance review together every Monday; forecast error went from 31% to 18%.",
  "Opened a cross-dock near Laredo in five months, on budget, with no missed deliveries during the move.",
  "Wrote the supplier scorecard still in use today and dropped 11 vendors that missed it two quarters in a row.",
  "Trained 40 supervisors on cycle counting. Inventory accuracy reached 99.1%.",
];

/** Two to three pages. */
export const longCv: Cv = {
  ...emptyCv("en"),
  person: {
    name: "Margaret O’Donnell-Ruiz",
    headline: "Supply Chain Director, Food and Retail",
    email: "margaret.odonnell@example.com",
    phone: "(512) 555-0172",
    location: "Austin, TX",
    links: ["linkedin.com/in/margaret-odonnell-example"],
  },
  summary:
    "Supply chain leader with 15 years in food and retail distribution in the United States and Mexico. I run planning, purchasing, warehousing and transport as one operation.\nBilingual. Comfortable on the warehouse floor and in front of a board.",
  experience: jobs.map(([role, company, location, start, end], i) => ({
    id: `e${i}`, role, company, location, start, end,
    bullets: work.slice(0, 6 - (i % 3)).map((b, n) => (i === 0 ? b : `${b} (${company}, item ${n + 1}.)`)),
  })),
  education: [
    { id: "d1", degree: "MBA, Operations", school: "Sample State University", start: "2015", end: "2017", details: "Thesis on perishable inventory across borders." },
    { id: "d2", degree: "B.S. Industrial Engineering", school: "Instituto Ejemplo de Monterrey", start: "2005", end: "2009", details: "" },
  ],
  certifications: [
    { id: "c1", name: "Certified Supply Chain Professional (CSCP)", issuer: "ASCM", date: "2018" },
    { id: "c2", name: "Lean Six Sigma Black Belt", issuer: "ASQ", date: "2016" },
    { id: "c3", name: "Forklift Safety Instructor", issuer: "", date: "2010" },
  ],
  skills: [
    { id: "s1", label: "Planning", items: ["Demand planning", "S&OP", "Inventory optimization", "Network design"] },
    { id: "s2", label: "Systems", items: ["SAP S/4HANA", "Blue Yonder", "Oracle Transportation Management", "SQL", "Power BI"] },
    { id: "s3", label: "Leadership", items: ["Budgeting", "Contract negotiation", "Hiring", "Union relations"] },
  ],
  languages: [
    { id: "l1", name: "English", level: "native" },
    { id: "l2", name: "Spanish", level: "native" },
    { id: "l3", name: "Portuguese", level: "basic" },
  ],
  sectionOrder: ["summary", "skills", "experience", "certifications", "education", "languages"],
};

/** Sections of the person's own, a fixed one renamed and one hidden. */
export const sectionsCv: Cv = {
  ...shortCv,
  headings: { experience: "Trayectoria" },
  custom: [
    {
      id: "p", title: "Proyectos",
      entries: [
        { id: "p1", title: "Tipografía Mayab", subtitle: "Taller Cigüeña", location: "Mérida", start: "2021", end: "2023", bullets: ["Dibujé 214 signos para letreros de mercado.", "Publiqué la familia con licencia libre."] },
        { id: "p2", title: "Mapa de imprentas antiguas", subtitle: "", location: "", start: "", end: "2020", bullets: [] },
      ],
    },
    { id: "v", title: "Voluntariado", entries: [{ id: "v1", title: "Tallerista de grabado", subtitle: "Casa de Cultura Ejemplo", location: "Campeche", start: "2019", end: "Actual", bullets: ["Doy clases a niños los sábados."] }] },
    { id: "i", title: "Intereses", entries: [{ id: "i1", title: "", subtitle: "", location: "", start: "", end: "", bullets: ["Encuadernación", "Ciclismo de montaña"] }] },
    { id: "e", title: "Sección sin contenido", entries: [] },
    { id: "h", title: "Premios", entries: [{ id: "h1", title: "No debe aparecer", subtitle: "", location: "", start: "", end: "", bullets: [] }] },
  ],
  sectionOrder: ["summary", "experience", "custom.p", "education", "custom.v", "skills", "custom.e", "custom.i"],
};

/** Long words, empty fields, odd characters, sections out of order and one left out. */
export const extremeCv: Cv = {
  ...emptyCv("es"),
  person: {
    name: "María de los Ángeles Guadalupe Fernández-Villavicencio y Etxeberria Goikoetxea",
    headline: "Técnica en otorrinolaringología & “comillas” ‘simples’ — señalización <b>no es HTML</b> &amp;",
    email: "una.direccion.de.correo.extraordinariamente.larga.para.probar.el.ajuste@subdominio.ejemplo.example.com",
    phone: "",
    location: "San Juan Ñumí, Oaxaca",
    links: ["https://example.com/ruta/muy/larga/que/no/tiene/espacios/y/sigue/hasta/ocupar/mas/de/una/linea?consulta=valor&otra=1", "javascript:alert(1)", "", "  "],
  },
  summary: "Línea uno con tabulador\taquí.\r\n\r\nLínea dos: 25 °C ± 0.5, ½ jornada, €1,200, 100 % ≥ 90 %, Œuvre, Łódź, Dvořák, Ångström, İstanbul.\u0000\u0007",
  experience: [
    {
      id: "x1", role: "", company: "Empresa sin puesto, S.A. de C.V.", location: "", start: "", end: "Actual",
      bullets: ["", "   ", "• Viñeta escrita con su propia viñeta", "Electroencefalografistasinespaciosqueseextiendemuchomasalladelmargenderechodelapaginayobligaacortarlapalabraenvariaslineasporqueno cabe"],
    },
    { id: "x2", role: "", company: "", location: "", start: "", end: "", bullets: [] },
    {
      id: "x3",
      role: "Coordinadora general de planeación estratégica, vinculación interinstitucional y seguimiento de proyectos especiales de la subdirección",
      company: "Secretaría de Asuntos Ficticios y Desarrollo de Nombres Exageradamente Largos del Estado de Ejemplo",
      location: "Heroica Ciudad de Ejemplo de Zaragoza", start: "Septiembre de 2019", end: "Diciembre de 2023 (medio tiempo)",
      bullets: ["Texto con flecha → y palomita ✓, emoji 🚀, comillas „bajas“ y puntos suspensivos…"],
    },
    { id: "x4", role: "Voluntaria", company: "", location: "Tlaxiaco", start: "2018", end: "", bullets: [] },
  ],
  education: [{ id: "y1", degree: "", school: "Escuela Ñandú", start: "", end: "", details: "Promedio: 9.8/10\nMención honorífica" }],
  certifications: [{ id: "z1", name: "No debe aparecer: la sección está oculta", issuer: "", date: "" }],
  skills: [
    { id: "k1", label: "", items: ["C++", "C#", "", "Node.js"] },
    { id: "k2", label: "Grupo vacío", items: [] },
    { id: "k3", label: "Equipo:", items: ["Resonancia"] },
  ],
  languages: [{ id: "m1", name: "Mixteco", level: "" }, { id: "m2", name: "", level: "C1" }],
  sectionOrder: ["languages", "skills", "experience", "summary", "education"],
};
