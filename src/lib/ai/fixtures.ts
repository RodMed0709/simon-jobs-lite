import { emptyCv, type Cv } from "../cv/schema";

/** A made-up CV for tests. */
export function sampleCv(): Cv {
  return {
    ...emptyCv("es"),
    person: {
      name: "Laura Prueba",
      headline: "Supervisora de tienda",
      email: "laura@example.com",
      phone: "55 0000 1234",
      location: "Puebla, México",
      links: ["linkedin.com/in/laura-prueba"],
    },
    experience: [
      {
        id: "job1",
        role: "Supervisora",
        company: "Abarrotes Ficticios",
        location: "Puebla",
        start: "Mar 2021",
        end: "Actual",
        bullets: ["Ayudé con el inventario de 1,200 productos", "Capacité a 4 cajeros"],
      },
    ],
    skills: [{ id: "sk1", label: "Herramientas", items: ["Excel"] }],
  };
}
