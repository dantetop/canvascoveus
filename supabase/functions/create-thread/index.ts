import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts'

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
  const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  try {
    const { userId1, userId2 } = await req.json();

    if (!userId1 || !userId2) {
      return new Response(JSON.stringify({ error: 'Missing userId1 or userId2' }, { headers: corsHeaders }), {
        status: 400,
      });
    }

    // Check for existing conversation (order-insensitive)
    const { data: existing, error: fetchError } = await supabase
      .from('conversations')
      .select('id')
      .or(
        `and(participant1_id.eq.${userId1},participant2_id.eq.${userId2}),and(participant1_id.eq.${userId2},participant2_id.eq.${userId1})`
      )
      .maybeSingle();

    if (fetchError) throw fetchError;

    if (existing) {
      return new Response(JSON.stringify({ conversation_id: existing.id }, { headers: corsHeaders }), {
        status: 200,
      });
    }

    // Create new conversation
    const { data, error: insertError } = await supabase
      .from('conversations')
      .insert([{ participant1_id: userId1, participant2_id: userId2 }])
      .select('id')
      .single();

    if (insertError) throw insertError;

    return new Response(JSON.stringify({ conversation_id: data.id }, { headers: corsHeaders }), {
      status: 200,
    });
  } catch (err) {
    console.error('create-thread error:', err);
    return new Response(JSON.stringify({ error: err.message }, { headers: corsHeaders }), {
      status: 500,
    });
  }
});
