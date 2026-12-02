// Connect Trip Planner to your Supabase database.
//
// Leave both blank to run in practice mode (trips saved only in your browser).
//
// Both values below are SAFE TO PUBLISH. The database only answers the five
// trip functions, and each one needs a trip's secret link. See supabase/setup.sql.
//
// Use the PUBLISHABLE key (starts with sb_publishable_). NEVER put the
// "secret" key (sb_secret_...) or the old "service_role" key here. The app
// refuses to start if you do, and the automated tests fail.

export const SUPABASE_URL = 'https://xltdbakddcbdtboaicqb.supabase.co';   // like https://abcdefghijklmnop.supabase.co
export const SUPABASE_KEY = 'sb_publishable_dBQpzjorI_0_GO4oz7q6Tw_XTmQtXD7';   // like sb_publishable_...
