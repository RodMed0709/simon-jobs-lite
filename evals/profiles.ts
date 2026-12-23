/** Made-up people for the evals. */

import { emptyCv, type Cv } from "../src/lib/cv/schema";

/** The two languages these sets are written in. */
export type EvalLang = "es" | "en";

const make = (lang: EvalLang, name: string, headline: string, rest: Partial<Cv>): Cv => {
  const base = emptyCv(lang);
  return { ...base, person: { ...base.person, name, headline }, ...rest };
};
const job = (id: string, role: string, company: string, start: string, end: string, bullets: string[]) => ({ id, role, company, location: "", start, end, bullets });

export const cashier: Record<EvalLang, Cv> = {
  es: make("es", "Marta Prueba", "Cajera", {
    experience: [
      job("j1", "Cajera", "Súper Ficticio", "2021", "Actual", ["cobro en caja y hago el corte todos los días", "ayudo a acomodar mercancia", "atiendo a unos 80 clientes por turno"]),
      job("j2", "Empleada de mostrador", "Panadería Espiga", "2018", "2021", ["vendia pan y tomaba pedidos por telefono", "solo los sábados abría la tienda"]),
    ],
    education: [{ id: "e1", degree: "Preparatoria", school: "Prepa Ejemplo", start: "2015", end: "2018", details: "" }],
    skills: [{ id: "s1", label: "", items: ["Excel básico", "Corte de caja", "Punto de venta"] }],
  }),
  en: make("en", "Martha Sample", "Cashier", {
    experience: [
      job("j1", "Cashier", "Fictional Market", "2021", "Present", ["ring up customers and close the register every day", "help stock shelves", "serve about 80 customers per shift"]),
      job("j2", "Counter clerk", "Sample Bakery", "2018", "2021", ["sold bread and took phone orders", "opened the store only on Saturdays"]),
    ],
    education: [{ id: "e1", degree: "High school diploma", school: "Example High", start: "2015", end: "2018", details: "" }],
    skills: [{ id: "s1", label: "", items: ["Basic Excel", "Register closing", "Point of sale"] }],
  }),
};

export const nurse: Record<EvalLang, Cv> = {
  es: make("es", "Raúl Prueba", "Enfermero", {
    experience: [job("j1", "Enfermero general", "Clínica Ejemplo", "2019", "Actual", ["tomo signos vitales y doy medicamento a 12 pacientes por turno", "a veces apoyo en urgencias", "lleno las hojas de enfermería sin tachaduras"])],
    education: [{ id: "e1", degree: "Licenciatura en Enfermería", school: "Universidad Ejemplo", start: "2014", end: "2018", details: "" }],
    skills: [{ id: "s1", label: "", items: ["Signos vitales", "Curaciones", "Venoclisis"] }],
    certifications: [{ id: "c1", name: "RCP básico", issuer: "", date: "2023" }],
  }),
  en: make("en", "Ray Sample", "Nurse", {
    experience: [job("j1", "Registered nurse", "Made-up Clinic", "2019", "Present", ["take vital signs and give medication to 12 patients per shift", "sometimes help in the emergency room", "fill in nursing charts without errors"])],
    education: [{ id: "e1", degree: "Bachelor of Science in Nursing", school: "Example University", start: "2014", end: "2018", details: "" }],
    skills: [{ id: "s1", label: "", items: ["Vital signs", "Wound care", "IV lines"] }],
    certifications: [{ id: "c1", name: "Basic CPR", issuer: "", date: "2023" }],
  }),
};

export const student: Record<EvalLang, Cv> = {
  es: make("es", "Luz Prueba", "Estudiante", {
    education: [{ id: "e1", degree: "Técnico en Administración", school: "Bachillerato Ejemplo", start: "2023", end: "2026", details: "Hice el servicio social en la biblioteca, parte del catálogo" }],
    skills: [{ id: "s1", label: "", items: ["Word", "Canva"] }],
    languages: [{ id: "l1", name: "Inglés", level: "" }],
  }),
  en: make("en", "Lucy Sample", "Student", {
    education: [{ id: "e1", degree: "High school diploma, business track", school: "Example High", start: "2023", end: "2026", details: "Volunteered at the library and did part of the catalog" }],
    skills: [{ id: "s1", label: "", items: ["Word", "Canva"] }],
    languages: [{ id: "l1", name: "Spanish", level: "" }],
  }),
};

export const developer: Record<EvalLang, Cv> = {
  es: make("es", "Irene Prueba", "Programadora web", {
    summary: "Programadora web.",
    experience: [job("j1", "Desarrolladora web", "Software Ficticio", "Mar 2022", "Actual", ["hago pantallas en React para el portal de clientes", "participe en la migracion a TypeScript, solo del módulo de pagos", "escribo pruebas con Jest cada semana"])],
    education: [{ id: "e1", degree: "Ingeniería en Sistemas", school: "Tecnológico Ejemplo", start: "2017", end: "2021", details: "" }],
    skills: [{ id: "s1", label: "Código", items: ["JavaScript", "TypeScript", "React", "Jest", "Git"] }],
  }),
  en: make("en", "Irene Sample", "Web developer", {
    summary: "Web developer.",
    experience: [job("j1", "Web developer", "Fictional Software", "Mar 2022", "Present", ["build React screens for the customer portal", "took part in the move to TypeScript, only the payments module", "write Jest tests every week"])],
    education: [{ id: "e1", degree: "B.S. in Computer Science", school: "Example Tech", start: "2017", end: "2021", details: "" }],
    skills: [{ id: "s1", label: "Code", items: ["JavaScript", "TypeScript", "React", "Jest", "Git"] }],
  }),
};

/** A long resume with what breaks easily: names inside lines, an award, papers, an end that is not a date. */
export const researcher: Record<EvalLang, Cv> = {
  en: make("en", "Nora Sample", "Machine learning engineer", {
    person: { name: "Nora Sample", headline: "Machine learning engineer", email: "nora@example.com", phone: "555 0100", location: "Example City", links: [] },
    summary: "Machine learning engineer with an M.Sc. in Computer Science. 1st place at the ISBI 2025 challenge on cell images. I build models for medical images.",
    experience: [
      job("j1", "Machine learning engineer", "Larkspur Health", "Oct 2024", "2+ years", [
        "Own the segmentation model for chest scans, from data to release",
        "Built an ultrasound screening tool at a Halcyon Foundation-funded company, used in 14 clinics in Kenya",
        "Write the data pipeline in Python and PyTorch",
      ]),
      job("j2", "Research assistant", "Example University", "2021", "2024", ["Helped label 3,000 cell images", "Trained U-Net models with Dr. Sample's group at the Alder Institute"]),
      job("j3", "Taco cook", "Tacos Ejemplo", "2019", "2021", ["Prepared orders every day"]),
    ],
    education: [{ id: "e1", degree: "M.Sc. in Computer Science", school: "Example University", start: "2020", end: "2022", details: "" }],
    skills: [{ id: "s1", label: "Tools", items: ["Python", "PyTorch", "Git", "Docker"] }],
    languages: [{ id: "l1", name: "English", level: "Native" }],
    custom: [
      { id: "aw", title: "Awards", entries: [{ id: "a1", title: "1st place, ISBI 2025 cell image challenge", subtitle: "", location: "", start: "2025", end: "", bullets: [] }] },
      { id: "pu", title: "Publications", entries: [{ id: "p1", title: "", subtitle: "", location: "", start: "", end: "", bullets: ["Sample N. et al. Small networks for cell borders. MICCAI 2024.", "Sample N. et al. Counting cells with few labels. ISBI 2023."] }] },
    ],
    sectionOrder: ["summary", "experience", "education", "custom.pu", "custom.aw", "skills", "languages"],
  }),
  es: make("es", "Nora Prueba", "Ingeniera de aprendizaje automático", {
    person: { name: "Nora Prueba", headline: "Ingeniera de aprendizaje automático", email: "nora@example.com", phone: "55 0000 0100", location: "Ciudad Ejemplo", links: [] },
    summary: "Ingeniera de aprendizaje automático con maestría en Computación. 1er lugar en el reto ISBI 2025 de imágenes de células. Hago modelos para imágenes médicas.",
    experience: [
      job("j1", "Ingeniera de aprendizaje automático", "Larkspur Health", "Oct 2024", "más de 2 años", [
        "Soy responsable del modelo de segmentación de tórax, desde los datos hasta la entrega",
        "Hice una herramienta de ultrasonido en una empresa financiada por la Fundación Halcyon, usada en 14 clínicas de Kenia",
        "Escribo el flujo de datos en Python y PyTorch",
      ]),
      job("j2", "Asistente de investigación", "Universidad Ejemplo", "2021", "2024", ["Ayudé a etiquetar 3,000 imágenes de células", "Entrené modelos U-Net con el grupo de la Dra. Prueba en el Instituto Alder"]),
      job("j3", "Taquera", "Tacos Ejemplo", "2019", "2021", ["Preparaba pedidos todos los días"]),
    ],
    education: [{ id: "e1", degree: "Maestría en Computación", school: "Universidad Ejemplo", start: "2020", end: "2022", details: "" }],
    skills: [{ id: "s1", label: "Herramientas", items: ["Python", "PyTorch", "Git", "Docker"] }],
    languages: [{ id: "l1", name: "Español", level: "Nativo" }],
    custom: [
      { id: "aw", title: "Premios", entries: [{ id: "a1", title: "1er lugar, reto ISBI 2025 de imágenes de células", subtitle: "", location: "", start: "2025", end: "", bullets: [] }] },
      { id: "pu", title: "Publicaciones", entries: [{ id: "p1", title: "", subtitle: "", location: "", start: "", end: "", bullets: ["Prueba N. et al. Small networks for cell borders. MICCAI 2024.", "Prueba N. et al. Counting cells with few labels. ISBI 2023."] }] },
    ],
    sectionOrder: ["summary", "experience", "education", "custom.pu", "custom.aw", "skills", "languages"],
  }),
};
