/* Public database settings (safe to expose: the anon key is protected by Row Level Security).
   Leave empty to run in local-only mode. Fill after creating the Supabase project (see DATABASE.md). */
window.NX_CONFIG = { supabaseUrl: '', anonKey: '', aiUrl: '' };   // aiUrl: only if the AI gateway runs on its own server (see SELF_HOSTED_MODEL.md)
