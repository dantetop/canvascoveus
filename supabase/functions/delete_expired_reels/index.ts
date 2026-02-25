import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  );

  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  const { error } = await supabase
    .from('artworks')
    .delete()
    .lt('created_at', cutoff)
    .eq('is_story', true);

  if (error) {
    console.error('Error deleting expired reels:', error.message);
    return new Response('Failed to delete expired reels', { status: 500 });
  }

  return new Response('Expired reels deleted', { status: 200 });
});

