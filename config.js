const SUPABASE_URL = "https://xvcrghywwuztfedcaity.supabase.co";

const SUPABASE_ANON_KEY = "sb_publishable_dvpukoxDCLkh-3h9RGc62w_6er1rzBC";

const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY
);

window.workSupabase = supabaseClient;

console.log("Work conectado ao Supabase!");
