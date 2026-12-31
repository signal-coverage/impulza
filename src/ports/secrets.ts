/** The encrypted keys of one user. It never sees a value in the clear. */
export interface SealedSecret {
  /** The name of the variable it replaces. */
  name: string;
  value: string;
  keyVersion: number;
}

export interface SecretStore {
  /** Null when the database has no place for them yet (migration not run). */
  list(): Promise<SealedSecret[] | null>;
  /** Adds it, or replaces the one with this name. */
  put(secret: SealedSecret): Promise<void>;
  remove(name: string): Promise<void>;
}
