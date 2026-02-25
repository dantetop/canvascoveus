// canvascove/supabase/functions/conversation/index.ts

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return new Response('Only POST requests allowed', {
      status: 405,
      headers: corsHeaders,
    });
  }

  try {
    const { participant1_id, participant2_id } = await req.json();

    if (!participant1_id || !participant2_id) {
      return new Response(JSON.stringify({ error: 'Missing participant IDs' }), {
        status: 400,
        headers: corsHeaders,
      });
    }

    if (participant1_id === participant2_id) {
      return new Response(JSON.stringify({ error: 'Cannot start a conversation with yourself' }), {
        status: 400,
        headers: corsHeaders,
      });
    }

    console.log('Start conversation request:', { participant1_id, participant2_id });

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
      {
        global: {
          headers: {
            Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!}`
          }
        }
      }
    );

    // ✅ Use admin check to bypass RLS on users table
    const { data: user1, error: error1 } = await supabase.auth.admin.getUserById(participant1_id);
    const { data: user2, error: error2 } = await supabase.auth.admin.getUserById(participant2_id);

    if (!user1 || !user2 || error1 || error2) {
      console.error('One or both users not found.', { error1, error2 });
      return new Response(JSON.stringify({ error: 'One or both users not found.' }), {
        status: 400,
        headers: corsHeaders,
      });
    }

    // 🔄 Check if conversation already exists (in either direction)
    const { data: existing, error: existingError } = await supabase
      .from('conversations')
      .select('id')
      .or(
        `and(participant1_id.eq.${participant1_id},participant2_id.eq.${participant2_id}),` +
        `and(participant1_id.eq.${participant2_id},participant2_id.eq.${participant1_id})`
      )
      .limit(1)
      .single();

    if (existingError && existingError.code !== 'PGRST116') {
      console.error('Error checking existing conversation:', existingError);
      return new Response(JSON.stringify({ error: existingError.message }), {
        status: 500,
        headers: corsHeaders,
      });
    }

    if (existing) {
      console.log('Returning existing conversation:', existing.id);
      return new Response(
        JSON.stringify({ conversation_id: existing.id }),
        { status: 200, headers: corsHeaders }
      );
    }

    // 🆕 Insert new conversation
    const { data: newConv, error: insertError } = await supabase
      .from('conversations')
      .insert({ participant1_id, participant2_id })
      .select('id')
      .single();

    if (insertError) {
      console.error('Error inserting new conversation:', insertError);
      return new Response(
        JSON.stringify({ error: insertError.message }),
        { status: 500, headers: corsHeaders }
      );
    }

    console.log('New conversation created:', newConv.id);

    return new Response(
      JSON.stringify({ conversation_id: newConv.id }),
      { status: 200, headers: corsHeaders }
    );

  } catch (err) {
    console.error('Unexpected error creating conversation:', err);
    return new Response(
      JSON.stringify({ error: err.message || String(err) }),
      { status: 500, headers: corsHeaders }
    );
  }
});
