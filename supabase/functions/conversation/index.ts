// canvascove/supabase/functions/conversation/index.ts

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return new Response('Only POST requests allowed', { status: 405, headers: corsHeaders });
  }

  try {
    const { participant1_id, participant2_id } = await req.json();

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    const { data: existing } = await supabase
      .from('conversations')
      .select('id')
      .or(`participant1_id.eq.${participant1_id},participant2_id.eq.${participant2_id}`)
      .eq('participant2_id', participant2_id)
      .eq('participant1_id', participant1_id)
      .maybeSingle();

    if (existing) {
      return new Response(JSON.stringify({ conversation_id: existing.id }, { headers: corsHeaders }), {
        status: 200,
        headers: corsHeaders,
      });
    }

    const { data, error } = await supabase
      .from('conversations')
      .insert({ participant1_id, participant2_id })
      .select()
      .single();

    if (error) throw error;

    return new Response(JSON.stringify({ conversation_id: data.id }, { headers: corsHeaders }), {
      status: 200,
      headers: corsHeaders,
    });
  } catch (err) {
    console.error('Error creating conversation:', err);
    return new Response(JSON.stringify({ error: 'Failed to create conversation' }, { headers: corsHeaders }), {
      status: 500,
      headers: corsHeaders,
    });
  }
});
