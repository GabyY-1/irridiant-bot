const { createClient } = require('@supabase/supabase-js');

let client;

function getSupabase() {
    if (client) return client;

    const url = process.env.SUPABASE_URL;
    const secretKey = process.env.SUPABASE_SECRET_KEY;

    if (!url || !secretKey) {
        throw new Error('Les variables SUPABASE_URL et SUPABASE_SECRET_KEY sont requises.');
    }

    client = createClient(url, secretKey, {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    });

    return client;
}

module.exports = { getSupabase };
