// canvascove/supabase/functions/marketbookmark/index.ts

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';

serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405, headers: corsHeaders });
  }

  try {
    const { item_id, type } = await req.json(); // updated keys
    const authHeader = req.headers.get('Authorization');
    const token = authHeader?.replace('Bearer ', '');

    if (!token || !item_id || type !== 'marketplace') {
      return new Response(JSON.stringify({ success: false, message: 'Missing token, item_id, or wrong type' }), {
        status: 400,
        headers: corsHeaders,
      });
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      {
        global: { headers: { Authorization: `Bearer ${token}` } },
      }
    );

    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      return new Response(JSON.stringify({ success: false, message: 'Unauthorized' }), {
        status: 401,
        headers: corsHeaders,
      });
    }

    const user_id = user.id;

    const { data: existing } = await supabase
      .from('bookmarks')
      .select('id')
      .eq('user_id', user_id)
      .eq('item_id', item_id)
      .eq('type', 'marketplace')
      .maybeSingle();

    let result;
    if (existing) {
      const { error: deleteError } = await supabase
        .from('bookmarks')
        .delete()
        .eq('id', existing.id);
      if (deleteError) throw deleteError;
      result = { success: true, bookmarked: false };
    } else {
      const { error: insertError } = await supabase
        .from('bookmarks')
        .insert({ user_id, item_id, type: 'marketplace' });
      if (insertError) throw insertError;
      result = { success: true, bookmarked: true };
    }

    return new Response(JSON.stringify(result), {
      status: 200,
      headers: corsHeaders,
    });

  } catch (err) {
    return new Response(JSON.stringify({ success: false, message: err.message }), {
      status: 500,
      headers: corsHeaders,
    });
  }
});
