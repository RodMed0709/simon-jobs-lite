import { MockLanguageModelV4 } from "ai/test";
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

/** A model that gives these answers in order. */
export function answering(...answers: unknown[]) {
  return new MockLanguageModelV4({
    doGenerate: answers.map((answer) => ({
      content: [{ type: "text" as const, text: JSON.stringify(answer) }],
      finishReason: { unified: "stop" as const, raw: undefined },
      usage: {
        inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
        outputTokens: { total: 1, text: 1, reasoning: 0 },
      },
      warnings: [],
    })),
  });
}
