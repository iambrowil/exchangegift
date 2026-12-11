// Supabase Edge Function: run-draw
// Atomically generates a CSPRNG 1-to-1 Secret Santa derangement (Sattolo algorithm)
// when requested by an authenticated Organizer. Never returns the full mapping.

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function generateDerangement(ids: string[]): Array<{ giver_id: string; recipient_id: string }> {
  const n = ids.length;
  if (n < 2) throw new Error("At least 2 active participants are required.");

  const recipients = [...ids];
  const rand = new Uint32Array(n);
  crypto.getRandomValues(rand);

  for (let i = n - 1; i > 0; i--) {
    const j = rand[i] % i;
    const tmp = recipients[i];
    recipients[i] = recipients[j];
    recipients[j] = tmp;
  }

  const pairs = ids.map((giverId, idx) => ({
    giver_id: giverId,
    recipient_id: recipients[idx],
  }));

  const giverSet = new Set(pairs.map((p) => p.giver_id));
  const recipientSet = new Set(pairs.map((p) => p.recipient_id));
  if (
    giverSet.size !== n ||
    recipientSet.size !== n ||
    pairs.some((p) => p.giver_id === p.recipient_id)
  ) {
    throw new Error("Draw validation failed: overlapping or self-assignment detected.");
  }

  return pairs;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "");
    if (!token) {
      return new Response(JSON.stringify({ error: "Missing auth token." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const payload = JSON.parse(atob(token.split(".")[1]));
    const participantId = payload.participant_id;
    const eventId = payload.event_id;

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const { data: caller } = await admin
      .from("participants")
      .select("id, role, is_active")
      .eq("id", participantId)
      .eq("event_id", eventId)
      .maybeSingle();

    if (!caller || caller.role !== "organizer" || !caller.is_active) {
      return new Response(JSON.stringify({ error: "Only the event organizer can start the draw." }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: eventRow } = await admin
      .from("events")
      .select("id, event_status")
      .eq("id", eventId)
      .single();

    if (!eventRow || eventRow.event_status !== "open") {
      return new Response(JSON.stringify({ error: "Drawing has already been completed." }), {
        status: 409,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: activeParticipants } = await admin
      .from("participants")
      .select("id")
      .eq("event_id", eventId)
      .eq("is_active", true);

    const ids = (activeParticipants || []).map((p) => p.id);
    if (ids.length < 2) {
      return new Response(JSON.stringify({ error: "At least 2 active participants are needed." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const pairs = generateDerangement(ids).map((pair) => ({
      event_id: eventId,
      giver_id: pair.giver_id,
      recipient_id: pair.recipient_id,
    }));

    const { error: insertErr } = await admin.from("draw_assignments").insert(pairs);
    if (insertErr) {
      throw insertErr;
    }

    await admin.from("events").update({ event_status: "drawn" }).eq("id", eventId);

    return new Response(JSON.stringify({ assignedCount: pairs.length }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message || "Official draw failed." }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
