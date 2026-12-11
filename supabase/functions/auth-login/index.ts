// Supabase Edge Function: auth-login
// Validates participant display_name + private access_code against hashed code,
// enforces server-side rate limiting, and returns a scoped JWT for RLS.

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { create, getNumericDate } from "https://deno.land/x/djwt@v3.0.2/mod.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { display_name, access_code, event_id } = await req.json();
    const cleanName = String(display_name ?? "").trim();
    const cleanCode = String(access_code ?? "").trim().toUpperCase();

    if (!cleanName || !cleanCode) {
      return new Response(JSON.stringify({ error: "Name and access code are required." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const jwtSecret = Deno.env.get("SUPABASE_JWT_SECRET")!;
    const admin = createClient(supabaseUrl, serviceKey);

    const rateKey = `login:${cleanName.toLowerCase()}`;
    const { data: rateRow } = await admin
      .from("login_rate_limits")
      .select("*")
      .eq("key", rateKey)
      .maybeSingle();

    if (rateRow?.locked_until && new Date(rateRow.locked_until).getTime() > Date.now()) {
      return new Response(JSON.stringify({ error: "Too many attempts. Please wait a minute." }), {
        status: 429,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let query = admin
      .from("participants")
      .select("id, event_id, display_name, role, avatar, access_code_hash, is_active")
      .ilike("display_name", cleanName)
      .eq("is_active", true);

    if (event_id) {
      query = query.eq("event_id", event_id);
    }

    const { data: participant } = await query.maybeSingle();
    const candidateHash = await sha256Hex(`ssk_salt_${cleanCode}`);

    if (!participant || participant.access_code_hash !== candidateHash) {
      const nextAttempts = (rateRow?.attempts ?? 0) + 1;
      const lockedUntil = nextAttempts >= 5 ? new Date(Date.now() + 60_000).toISOString() : null;
      await admin.from("login_rate_limits").upsert({
        key: rateKey,
        attempts: nextAttempts,
        locked_until: lockedUntil,
        updated_at: new Date().toISOString(),
      });

      return new Response(JSON.stringify({ error: "Invalid name or access code." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    await admin.from("login_rate_limits").delete().eq("key", rateKey);

    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(jwtSecret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );

    const token = await create(
      { alg: "HS256", typ: "JWT" },
      {
        role: "authenticated",
        sub: participant.id,
        participant_id: participant.id,
        event_id: participant.event_id,
        app_role: participant.role,
        exp: getNumericDate(60 * 60 * 24 * 7),
      },
      key
    );

    return new Response(
      JSON.stringify({
        token,
        session: {
          participantId: participant.id,
          eventId: participant.event_id,
          displayName: participant.display_name,
          role: participant.role,
        },
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message || "Login failed." }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
