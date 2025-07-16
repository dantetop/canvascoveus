// canvascove/supabase/functions/message/index.ts
import { serve } from 'https://deno.land/std@0.177.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'

serve(async (req) => {
  // ✅ Handle preflight request
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  // ✅ Only allow POST requests
  if (req.method !== 'POST') {
    return new Response('Only POST requests allowed', { status: 405, headers: corsHeaders });
  }


  const { conversation_id, content } = await req.json()
  const authHeader = req.headers.get('Authorization') || ''
  const jwt = authHeader.replace('Bearer ', '')

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { global: { headers: { Authorization: `Bearer ${jwt}` } } }
  )

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (userError || !user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }, { headers: corsHeaders }), {
      status: 401,
      headers: corsHeaders,
    })
  }

  const user_id = user.id

  // Check if user is a participant in the conversation
  const { data: convo, error: convoError } = await supabase
    .from('conversations')
    .select('id')
    .eq('id', conversation_id)
    .or(`participant1_id.eq.${user_id},participant2_id.eq.${user_id}`)
    .maybeSingle()

  if (convoError || !convo) {
    return new Response(JSON.stringify({ error: 'Unauthorized or conversation not found' }, { headers: corsHeaders }), {
      status: 403,
      headers: corsHeaders,
    })
  }

  // Insert the message
  const { data: message, error: messageError } = await supabase
    .from('messages')
    .insert({
      conversation_id,
      sender_id: user_id,
      content,
      created_at: new Date().toISOString(),
    })
    .select()
    .single()

  if (messageError) {
    return new Response(JSON.stringify({ error: messageError.message }, { headers: corsHeaders }), {
      status: 500,
      headers: corsHeaders,
    })
  }

  return new Response(JSON.stringify({ message }, { headers: corsHeaders }), {
    status: 200,
    headers: corsHeaders,
  })
})
