// File: supabase/functions/mark-pro/index.ts

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@12.0.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from '../_shared/cors.ts'

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY")!, {
  apiVersion: "2022-11-15",
});

const supabase = createClient(
  Deno.env.get("https://vbgeyjtjfxvajhscqazh.supabase.co")!,
  Deno.env.get("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZiZ2V5anRqZnh2YWpoc2NxYXpoIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1MDExMTc5OCwiZXhwIjoyMDY1Njg3Nzk4fQ.DIbUmfijjuEfmou3_BGSK1rGQxe0g1sdNDWNBRV3_2s")!
);

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  const sig = req.headers.get("stripe-signature");
  const body = await req.text();

  let event;
  try {
    event = stripe.webhooks.constructEvent(
      body,
      sig!,
      Deno.env.get("whsec_xRVOA3UhweSMj8MVz3ByiFJgjptCxANi")!
    );
  } catch (err) {
    console.error("Webhook signature verification failed.", err.message);
    return new Response(`Webhook Error: ${err.message}`, { status: 400 }, { headers: corsHeaders });
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object;
    const user_id = session.metadata?.user_id;

    if (user_id) {
      const { error } = await supabase
        .from("profiles")
        .update({ is_pro: true })
        .eq("id", user_id);

      if (error) {
        console.error("Supabase update error:", error);
        return new Response("Error updating user.", { status: 500 }, { headers: corsHeaders });
      }
    } else {
      return new Response("Missing user_id in metadata.", { status: 400 }, { headers: corsHeaders });
    }
  }

  return new Response(JSON.stringify({ received: true }, { headers: corsHeaders }), { status: 200 });
});
















import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js';

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  const { user_id } = await req.json();

  const supabase = createClient(
    Deno.env.get('https://vbgeyjtjfxvajhscqazh.supabase.co')!,
    Deno.env.get('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZiZ2V5anRqZnh2YWpoc2NxYXpoIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1MDExMTc5OCwiZXhwIjoyMDY1Njg3Nzk4fQ.DIbUmfijjuEfmou3_BGSK1rGQxe0g1sdNDWNBRV3_2s')! // ⚠️ must be set in Supabase project env vars
  );

  const { error } = await supabase
    .from('profiles')
    .update({ is_pro: true })
    .eq('id', user_id);

  if (error) {
    return new Response(JSON.stringify({ error: error.message }, { headers: corsHeaders }), { status: 500 });
  }

  return new Response(JSON.stringify({ success: true }, { headers: corsHeaders }), { status: 200 });
});
