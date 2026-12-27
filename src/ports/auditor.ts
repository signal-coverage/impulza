export interface SiteAuditor {
  /** Performance score 0-100 and up to 3 problems, worded for the client. */
  audit(url: string): Promise<{ score: number; findings: string[] }>;
}
