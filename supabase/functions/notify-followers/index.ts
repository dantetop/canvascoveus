// canvascove/supabase/functions/notify-followers/index.ts

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';

serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Only POST requests allowed', { status: 405, headers: corsHeaders });
  }

  try {
    const { sender_id, message } = await req.json();

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    const { data: followers, error: followErr } = await supabase
      .from('follows')
      .select('follower_id')
      .eq('followed_id', sender_id);

    if (followErr) throw followErr;

    for (const follower of followers) {
      await supabase
        .from('notifications')
        .insert({ user_id: follower.follower_id, message });
    }

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: corsHeaders,
    });
  } catch (err) {
    console.error('Notify error:', err);
    return new Response(JSON.stringify({ error: 'Failed to notify followers' }), {
      status: 500,
      headers: corsHeaders,
    });
  }
});
