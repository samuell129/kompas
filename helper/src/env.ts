/** The helper's secrets, set by the owner with `npx wrangler@4 secret put <NAME>`. */
export interface Env {
  OWNER_DRIVE_ID?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_REFRESH_TOKEN?: string;
}
