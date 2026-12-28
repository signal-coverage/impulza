/** Email to the owner of the panel. Nobody else is ever written to. */
export interface Mail {
  subject: string;
  text: string;
  /** Repeating a send with the same key within a day delivers one email. */
  key?: string;
}

export interface Mailer {
  /** Throws when the email was not accepted. */
  send(mail: Mail): Promise<void>;
}
