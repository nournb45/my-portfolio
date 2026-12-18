/*
 * Supabase settings for the Recommendations section.
 *
 * Find both values in your Supabase project under
 * Project Settings → API (Project URL, and the "anon" / "publishable" key).
 *
 * The anon key is safe to publish in a public repo ONLY because Row Level
 * Security (RLS) is enabled on the `recommendations` table (see setup.sql).
 * With RLS on, this key can only insert unapproved recommendations and read
 * approved ones. NEVER put the "service_role" / secret key here.
 */
const SUPABASE_URL = "https://quxlvnjsoruxclrbmzkf.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_6NV8uHkd_zZcxSuFd1aPAg_cq9rt28c";
