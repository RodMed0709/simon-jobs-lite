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
const messages: Partial<Record<Lang, (code: string) => { subject: string; text: string }>> & Record<"en", (code: string) => { subject: string; text: string }> = {
  es: (code) => ({
    subject: `${code} es tu código de Simón Jobs Lite`,
    text: `Tu código es ${code}\n\nEscríbelo en la página donde lo pediste. Sirve una sola vez y dura ${CODE_MINUTES} minutos. No se lo pases a nadie: nosotros nunca te lo vamos a pedir.\n\nSi no fuiste tú, alguien escribió tu correo por error. No hagas nada y no se guarda ningún dato tuyo.\n\nSimón Jobs Lite`,
  }),
  en: (code) => ({
    subject: `${code} is your Simón Jobs Lite code`,
    text: `Your code is ${code}\n\nType it on the page where you asked for it. It works once and lasts ${CODE_MINUTES} minutes. Don't share it: we will never ask you for it.\n\nIf this wasn't you, somebody typed your address by mistake. Do nothing and none of your details are kept.\n\nSimón Jobs Lite`,
  }),
};

export const codeMessage = (code: string, lang: Lang) => (messages[lang] ?? messages.en)(code);

export class SesMailer implements Mailer {
  constructor(
    private readonly from: string,
    private readonly client: Pick<SESv2Client, "send">,
  ) {}

  async sendCode(to: string, code: string, lang: Lang) {
    const { subject, text } = codeMessage(code, lang);
    // Fields, not a raw message: SES writes the headers.
    await this.client.send(
      new SendEmailCommand({
        FromEmailAddress: this.from,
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
