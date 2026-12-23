import { SendEmailCommand, type SESv2Client } from "@aws-sdk/client-sesv2";
import type { Lang } from "../cv/schema";

export interface Mailer {
  sendCode(to: string, code: string, lang: Lang): Promise<void>;
}

/** How long a code works. The message says it. */
export const CODE_MINUTES = 10;

/**
 * The name the person typed is left out on purpose: anybody can type anything there next to somebody else's address,
 * and the message would carry it. There is no link either, so there is nothing to imitate or click.
 */
const messages: Record<Lang, (code: string) => { subject: string; text: string }> = {
  es: (code) => ({
    subject: `${code} es tu código de Simón Jobs Lite`,
    text: `Tu código es ${code}\n\nEscríbelo en la página donde lo pediste. Sirve una sola vez y dura ${CODE_MINUTES} minutos. No se lo pases a nadie: nosotros nunca te lo vamos a pedir.\n\nSi no fuiste tú, alguien escribió tu correo por error. No hagas nada y no se guarda ningún dato tuyo.\n\nSimón Jobs Lite`,
  }),
  en: (code) => ({
    subject: `${code} is your Simón Jobs Lite code`,
    text: `Your code is ${code}\n\nType it on the page where you asked for it. It works once and lasts ${CODE_MINUTES} minutes. Don't share it: we will never ask you for it.\n\nIf this wasn't you, somebody typed your address by mistake. Do nothing and none of your details are kept.\n\nSimón Jobs Lite`,
  }),
  fr: (code) => ({
    subject: `${code} est ton code Simón Jobs Lite`,
    text: `Ton code est ${code}\n\nÉcris-le sur la page où tu l'as demandé. Il sert une seule fois et dure ${CODE_MINUTES} minutes. Ne le donne à personne : nous ne te le demanderons jamais.\n\nSi ce n'était pas toi, quelqu'un a tapé ton adresse par erreur. Ne fais rien et aucune de tes données ne sera gardée.\n\nSimón Jobs Lite`,
  }),
  de: (code) => ({
    subject: `${code} ist dein Code für Simón Jobs Lite`,
    text: `Dein Code ist ${code}\n\nGib ihn auf der Seite ein, auf der du ihn angefordert hast. Er gilt einmal und ${CODE_MINUTES} Minuten lang. Gib ihn niemandem: Wir werden dich nie danach fragen.\n\nWenn du das nicht warst, hat jemand deine Adresse aus Versehen eingetippt. Tu nichts, dann werden keine Daten von dir gespeichert.\n\nSimón Jobs Lite`,
  }),
  pt: (code) => ({
    subject: `${code} é seu código do Simón Jobs Lite`,
    text: `Seu código é ${code}\n\nDigite na página em que você o pediu. Ele serve uma única vez e vale por ${CODE_MINUTES} minutos. Não passe para ninguém: nós nunca vamos pedir.\n\nSe não foi você, alguém digitou seu endereço por engano. Não faça nada e nenhum dado seu será guardado.\n\nSimón Jobs Lite`,
  }),
  it: (code) => ({
    subject: `${code} è il tuo codice di Simón Jobs Lite`,
    text: `Il tuo codice è ${code}\n\nScrivilo nella pagina in cui l'hai chiesto. Vale una sola volta e dura ${CODE_MINUTES} minuti. Non darlo a nessuno: noi non te lo chiederemo mai.\n\nSe non sei stato tu, qualcuno ha scritto il tuo indirizzo per errore. Non fare nulla e nessun tuo dato verrà conservato.\n\nSimón Jobs Lite`,
  }),
};

export const codeMessage = (code: string, lang: Lang) => messages[lang](code);

/**
 * "Simón <a@b.co>" with the name as RFC 2047 asks, because headers only carry ASCII and SES does not translate this one.
 * Each piece holds at most 45 bytes and never half a letter.
 */
export function encodeSender(from: string): string {
  const [, name, address] = /^\s*"?(.*?)"?\s*<([^<>]+)>\s*$/.exec(from) ?? [];
  if (!name || /^[\x20-\x7e]*$/.test(name)) return from.trim();
  const pieces = [""];
  for (const letter of name) {
    if (Buffer.byteLength(pieces.at(-1) + letter) > 45) pieces.push("");
    pieces[pieces.length - 1] += letter;
  }
  return `${pieces.map((piece) => `=?UTF-8?B?${Buffer.from(piece).toString("base64")}?=`).join(" ")} <${address.trim()}>`;
}

/** True when SES answered that it did not take the message. After a timeout nobody knows, so that is false. */
export const notSent = (error: unknown) => (error as { $metadata?: { httpStatusCode?: number } } | null)?.$metadata?.httpStatusCode !== undefined;

/** `tenant` names both the SES tenant and its configuration set (see infra/app.yaml), which keep other senders of the account safe. */
export class SesMailer implements Mailer {
  private readonly from: string;

  constructor(
    from: string,
    private readonly tenant: string,
    private readonly client: Pick<SESv2Client, "send">,
  ) {
    this.from = encodeSender(from);
  }

  async sendCode(to: string, code: string, lang: Lang) {
    const { subject, text } = codeMessage(code, lang);
    // Fields, not a raw message: SES writes the headers.
    await this.client.send(
      new SendEmailCommand({
        FromEmailAddress: this.from,
        TenantName: this.tenant,
        ConfigurationSetName: this.tenant,
        Destination: { ToAddresses: [to] },
        Content: { Simple: { Subject: { Data: subject, Charset: "UTF-8" }, Body: { Text: { Data: text, Charset: "UTF-8" } } } },
      }),
      { abortSignal: AbortSignal.timeout(8000) },
    );
  }
}

/** For development: the code shows up in the terminal, without the address. Nothing is sent. */
export class TerminalMailer implements Mailer {
  async sendCode(_to: string, code: string) {
    console.info(`[development] No email was sent. The code is ${code}`);
  }
}
