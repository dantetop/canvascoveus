// supabase/functions/download-user-info/index.ts
import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';
import sendgrid from 'https://esm.sh/@sendgrid/mail@7.7.0';

sendgrid.setApiKey(Deno.env.get('SENDGRID_API_KEY')!);

serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405, headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    const token = authHeader?.replace('Bearer ', '');
    if (!token) {
      return new Response(JSON.stringify({ error: 'Missing authorization token' }), {
        status: 401,
        headers: corsHeaders,
      });
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: `Bearer ${token}` } } }
    );

    // Get user from auth
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: corsHeaders,
      });
    }

    const userId = user.id;

    // Fetch all related tables
    const [users, artworks, messages] =
      await Promise.all([
        supabase.from('users').select('*').eq('id', userId),
        supabase.from('artworks').select('*').eq('user_id', userId), 
        supabase.from('messages').select('*').or(`sender_id.eq.${userId},recipient_id.eq.${userId}`),
      ]);

    const exportData = {
      users: users.data ?? [],
      artworks: artworks.data ?? [],
      messages: messages.data ?? [],
    };

    // Send email via SendGrid
    await sendgrid.send({
      to: user.email!,
      from: 'canvascovecontact@gmail.com',
      subject: 'Your Canvas Cove Data Export',
      html: `<p>Hello ${user.email},</p><p>Attached is your Canvas Cove account data export.</p>`,
      attachments: [
        {
          content: btoa(JSON.stringify(exportData, null, 2)),
          filename: `canvascove_user_${userId}.json`,
          type: 'application/json',
          disposition: 'attachment',
        },
      ],
    });

    return new Response(JSON.stringify({ success: true, message: 'Your data will be emailed shortly.' }), {
      status: 200,
      headers: corsHeaders,
    });

  } catch (err) {
    console.error('Error exporting user data:', err);
    return new Response(JSON.stringify({ error: 'Internal Server Error' }), {
      status: 500,
      headers: corsHeaders,
    });
  }
});
