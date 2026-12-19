declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    ADMIN_PASSWORD?: string;
    DEFAULT_TIME_ZONE?: string;
    DEFAULT_PHONE_REGION?: string;
  }
}
