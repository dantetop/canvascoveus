import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.95.0";
import { corsHeaders } from "../_shared/cors.ts";

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("OK", { headers: corsHeaders });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    {
      global: {
        headers: {
          Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!}`,
        },
      },
    }
  );

  const authHeader = req.headers.get("Authorization");
  const token = authHeader?.replace("Bearer ", "");

  if (!token) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      headers: corsHeaders,
      status: 401,
    });
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser(token);

  if (authError || !user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      headers: corsHeaders,
      status: 401,
    });
  }

  const { recipient_id, created_at, content, image_url } = await req.json();

  if (!recipient_id || recipient_id === user.id) {
    return new Response(JSON.stringify({ error: "Invalid recipient" }), {
      headers: corsHeaders,
      status: 400,
    });
  }

  const { data: existing } = await supabase
    .from("conversations")
    .select("id")
    .or(
      `and(participant1_id.eq.${user.id},participant2_id.eq.${recipient_id}),` +
        `and(participant1_id.eq.${recipient_id},participant2_id.eq.${user.id})`
    )
    .limit(1);

  let conversation_id = existing?.[0]?.id;

  if (!conversation_id) {
    const { data: newConvo, error: insertError } = await supabase
      .from("conversations")
      .insert([
        {
          participant1_id: user.id,
          participant2_id: recipient_id,
        },
      ])
      .select("id")
      .single();

    if (insertError || !newConvo) {
      return new Response(JSON.stringify({ error: "Failed to create conversation" }), {
        headers: corsHeaders,
        status: 500,
      });
    }

    conversation_id = newConvo.id;
  }

  if (
    (content && typeof content === "string") ||
    (image_url && typeof image_url === "string")
  ) {
    const { error: msgError } = await supabase.from("messages").insert([
      {
        conversation_id,
        sender_id: user.id,
        recipient_id,
        created_at,
        content: content || "",
        image_url: image_url || null,
      },
    ]);

    if (msgError) {
      return new Response(JSON.stringify({ error: "Failed to send message" }), {
        headers: corsHeaders,
        status: 500,
      });
    }
  }

  return new Response(JSON.stringify({ conversation_id }), {
    headers: corsHeaders,
    status: 200,
  });
});
