import { serve } from 'https://deno.land/std/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { RtcTokenBuilder, RtcRole } from 'https://esm.sh/agora-access-token';
import { corsHeaders } from '../_shared/cors.ts';

serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405, headers: corsHeaders });
  }

  try {
    const { channelName, uid, role } = await req.json();

    console.log('Request received:', { channelName, uid, role });

    const authHeader = req.headers.get('Authorization');
    const token = authHeader?.replace('Bearer ', '');

    if (!token || !channelName || !uid || !role) {
      console.error('Missing input:', { token, channelName, uid, role });
      return new Response(
        JSON.stringify({ success: false, message: 'Missing parameters or auth token' }),
        { status: 400, headers: corsHeaders }
      );
    }

    const supabase = createClient(
      Deno.env.get('SB_URL')!,
      Deno.env.get('SB_ANON_KEY')!,
      { global: { headers: { Authorization: `Bearer ${token}` } } }
    );

    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      console.error('User not authenticated', error);
      return new Response(JSON.stringify({ success: false, message: 'User not authenticated' }), {
        status: 401,
        headers: corsHeaders,
      });
    }

    const agoraAppId = Deno.env.get('AGORA_APP_ID');
    const agoraAppCert = Deno.env.get('AGORA_APP_CERTIFICATE');

    if (!agoraAppId || !agoraAppCert) {
      console.error('Missing Agora environment variables:', { agoraAppId, agoraAppCert });
      return new Response(
        JSON.stringify({ success: false, message: 'Missing Agora credentials' }),
        { status: 500, headers: corsHeaders }
      );
    }

    const expirationTimeInSeconds = 3600;
    const currentTimestamp = Math.floor(Date.now() / 1000);
    const privilegeExpireTs = currentTimestamp + expirationTimeInSeconds;

    const rtcRole = role === 'host' ? RtcRole.PUBLISHER : RtcRole.SUBSCRIBER;

    const rtcToken = RtcTokenBuilder.buildTokenWithUid(
      agoraAppId,
      agoraAppCert,
      channelName,
      uid,
      rtcRole,
      privilegeExpireTs
    );

    console.log('Token generated successfully');

    return new Response(JSON.stringify({ token: rtcToken }), {
      status: 200,
      headers: corsHeaders,
    });
  } catch (err) {
    console.error('Error generating Agora token:', err);
    return new Response(
      JSON.stringify({ success: false, message: 'Failed to generate token' }),
      { status: 500, headers: corsHeaders }
    );
  }
});
