import "server-only";

function req(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}. See README → Environment variables.`);
  return v;
}

export const env = {
  get supabaseUrl() {
    return req("NEXT_PUBLIC_SUPABASE_URL");
  },
  get supabaseServiceKey() {
    return req("SUPABASE_SERVICE_ROLE_KEY");
  },
  get lastfmKey() {
    return req("LASTFM_API_KEY");
  },
  get lastfmSecret() {
    return req("LASTFM_SHARED_SECRET");
  },
  get sessionSecret() {
    return req("SESSION_SECRET");
  },
  get encryptionKey() {
    return req("ENCRYPTION_KEY");
  },
  get appUrl() {
    return (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
  },
  get spotifyClientId() {
    return process.env.SPOTIFY_CLIENT_ID || "";
  },
  get spotifyClientSecret() {
    return process.env.SPOTIFY_CLIENT_SECRET || "";
  },
  get spotifyEnabled() {
    return !!(process.env.SPOTIFY_CLIENT_ID && process.env.SPOTIFY_CLIENT_SECRET);
  },
  get cronSecret() {
    return process.env.CRON_SECRET || "";
  },
};
