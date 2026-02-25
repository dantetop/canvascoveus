// canvascove/supabase/functions/boost-artworks/index.ts
import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    // CORS preflight
    return new Response('ok', { status: 204, headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405, headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization') || '';
    const token = authHeader.replace('Bearer ', '');

    if (!token) {
      return new Response(JSON.stringify({ success: false, message: 'Missing token' }), {
        status: 401,
        headers: corsHeaders,
      });
    }

    const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Get user from JWT
    const { data: { user }, error: userError } = await supabase.auth.getUser(token);
    if (userError || !user) {
      return new Response(JSON.stringify({ success: false, message: 'Unauthorized' }), {
        status: 401,
        headers: corsHeaders,
      });
    }

    // Fetch user's boosts_remaining
    const { data: userData, error: userDataError } = await supabase
      .from('users')
      .select('boosts_remaining, is_pro')
      .eq('id', user.id)
      .single();

    if (userDataError || !userData) {
      return new Response(JSON.stringify({ success: false, message: 'User not found' }), {
        status: 404,
        headers: corsHeaders,
      });
    }

    if (userData.boosts_remaining <= 0) {
      return new Response(
        JSON.stringify({ success: false, message: 'No free boosts remaining' }),
        { status: 403, headers: corsHeaders }
      );
    }

    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

    // Update user: decrement boost, set Pro
    const { error: updateUserError } = await supabase
      .from('users')
      .update({
        boosts_remaining: userData.boosts_remaining - 1,
        is_pro: true,
        boost_expires_at: expiresAt.toISOString(),
      })
      .eq('id', user.id);

    if (updateUserError) {
      return new Response(
        JSON.stringify({ success: false, message: updateUserError.message }),
        { status: 500, headers: corsHeaders }
      );
    }

    // Update all user's artworks to have boost_expires_at
    const { error: updateArtworksError } = await supabase
      .from('artworks')
      .update({ boost_expires_at: expiresAt.toISOString() })
      .eq('user_id', user.id);

    if (updateArtworksError) {
      return new Response(
        JSON.stringify({ success: false, message: updateArtworksError.message }),
        { status: 500, headers: corsHeaders }
      );
    }

    return new Response(
      JSON.stringify({ success: true, message: 'Boost activated for 24 hours', expires_at: expiresAt }),
      { status: 200, headers: corsHeaders }
    );
  } catch (error) {
    return new Response(
      JSON.stringify({ success: false, message: 'Internal Server Error' }),
      { status: 500, headers: corsHeaders }
    );
  }
});
