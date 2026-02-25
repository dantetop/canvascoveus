// functions/grantClassroomAccess/index.ts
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
      return new Response(
        JSON.stringify({ success: false, message: 'Missing token' }),
        { status: 401, headers: corsHeaders }
      );
    }

    const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Get request body
    const body = await req.json();
    const { sessionId } = body;
    if (!sessionId) {
      return new Response(
        JSON.stringify({ success: false, message: 'Missing sessionId' }),
        { status: 400, headers: corsHeaders }
      );
    }

    // Get user from token
    const { data: { user }, error: userError } = await supabase.auth.getUser(token);
    if (userError || !user) {
      return new Response(
        JSON.stringify({ success: false, message: 'Unauthorized' }),
        { status: 401, headers: corsHeaders }
      );
    }

    // Check if user already has access
    const { data: existing, error: checkError } = await supabase
      .from('classroom_access')
      .select('id')
      .eq('user_id', user.id)
      .eq('session_id', sessionId)
      .single();

    if (checkError && checkError.code !== 'PGRST116') {
      return new Response(
        JSON.stringify({ success: false, message: checkError.message }),
        { status: 500, headers: corsHeaders }
      );
    }

    if (existing) {
      return new Response(
        JSON.stringify({ message: 'User already has access', data: existing }),
        { status: 200, headers: corsHeaders }
      );
    }

    // Grant access
    const { data, error } = await supabase
      .from('classroom_access')
      .insert([{ user_id: user.id, session_id: sessionId, paid: true }])
      .select()
      .single();

    if (error) {
      return new Response(
        JSON.stringify({ success: false, message: error.message }),
        { status: 500, headers: corsHeaders }
      );
    }

    return new Response(
      JSON.stringify({ message: 'Access granted', data }),
      { status: 200, headers: corsHeaders }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({ success: false, message: err.message }),
      { status: 500, headers: corsHeaders }
    );
  }
});
