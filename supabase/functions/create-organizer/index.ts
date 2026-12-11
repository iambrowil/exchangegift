// Supabase Edge Function: create-organizer
// Creates a new party event and primary organizer (+ optional co-organizer) account
// with hashed access codes and returns a scoped JWT for the primary organizer.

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

function generateAccessCode(): string {
  const words = ["SNOW", "STAR", "GIFT", "BELL", "TREE", "MINT", "COZY", "PINE"];
  const arr = new Uint32Array(2);
  crypto.getRandomValues(arr);
  return `${words[arr[0] % words.length]}-${100 + (arr[1] % 900)}`;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const organizerName = String(body.organizerName ?? "").trim();
    const accessCode = String(body.accessCode ?? "").trim().toUpperCase();
    const coOrganizerName = String(body.coOrganizerName ?? "").trim();
    const eventName = String(body.eventName ?? "").trim();
    const eventDate = String(body.eventDate ?? "").trim();
    const venue = String(body.venue ?? "").trim();
    const giftBudget = String(body.giftBudget ?? "500").trim();

    if (!organizerName || accessCode.length < 4 || !eventName || !eventDate || !venue) {
      return new Response(JSON.stringify({ error: "Missing required organizer or event details." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const { data: eventRow, error: evtErr } = await admin
      .from("events")
      .insert({
        name: eventName,
        description: `Welcome to ${eventName}!`,
        event_date: new Date(eventDate).toISOString(),
        venue,
        gift_budget: giftBudget,
        event_status: "open",
      })
      .select()
      .single();

    if (evtErr || !eventRow) {
      throw evtErr || new Error("Could not create event.");
    }

    const orgHash = await sha256Hex(`ssk_salt_${accessCode}`);
    const { data: orgRow, error: orgErr } = await admin
      .from("participants")
      .insert({
        event_id: eventRow.id,
        display_name: organizerName,
        access_code_hash: orgHash,
        share_code: accessCode,
        role: "organizer",
        avatar: "elf",
      })
      .select()
      .single();

    if (orgErr || !orgRow) {
      throw orgErr || new Error("Could not create organizer account.");
    }

    await admin.from("events").update({ organizer_id: orgRow.id }).eq("id", eventRow.id);

    let coOrganizer = null;
    if (coOrganizerName && coOrganizerName.toLowerCase() !== organizerName.toLowerCase()) {
      const coCode = generateAccessCode();
      const coHash = await sha256Hex(`ssk_salt_${coCode}`);
      await admin.from("participants").insert({
        event_id: eventRow.id,
        display_name: coOrganizerName,
        access_code_hash: coHash,
        share_code: coCode,
        role: "organizer",
        avatar: "bear",
      });
      coOrganizer = { displayName: coOrganizerName, generatedCode: coCode };
    }

    const jwtSecret = Deno.env.get("SUPABASE_JWT_SECRET")!;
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
        sub: orgRow.id,
        participant_id: orgRow.id,
        event_id: eventRow.id,
        app_role: "organizer",
        exp: getNumericDate(60 * 60 * 24 * 7),
      },
      key
    );

    return new Response(
      JSON.stringify({
        token,
        organizerCode: accessCode,
        coOrganizer,
        session: {
          participantId: orgRow.id,
          eventId: eventRow.id,
          displayName: orgRow.display_name,
          role: "organizer",
        },
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message || "Setup failed." }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
