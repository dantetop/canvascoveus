import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';

serve(async (req) => {
  if (req.method !== 'POST') {
    console.log('Invalid method:', req.method);
    return new Response('Method Not Allowed', {
      status: 405,
      headers: corsHeaders,
    });
  }

  try {
    console.log('Parsing request body...');
    const { artworkId } = await req.json();

    const authHeader = req.headers.get('Authorization');
    const token = authHeader?.replace('Bearer ', '');

    if (!token || !artworkId) {
      console.log('Missing token or artwork ID');
      return new Response(JSON.stringify({
        success: false,
        message: 'Missing token or artwork ID',
      }), {
        status: 400,
        headers: corsHeaders,
      });
    }

    console.log('Creating Supabase client...');
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      {
        global: {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      }
    );

    console.log('Fetching user from session...');
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      console.log('User fetch failed:', userError);
      return new Response(JSON.stringify({
        success: false,
        message: 'Invalid user session',
      }), {
        status: 401,
        headers: corsHeaders,
      });
    }

    const userId = user.id;
    console.log('Authenticated user ID:', userId);

    console.log('Checking if artwork is already liked...');
    const { data: existingLike, error: existingLikeError } = await supabase
      .from('artwork_likes')
      .select('*')
      .eq('artwork_id', artworkId)
      .eq('user_id', userId)
      .maybeSingle();

    if (existingLikeError) {
      console.log('Error fetching existing like:', existingLikeError);
      throw existingLikeError;
    }

    let isLiked = false;

    if (existingLike) {
      console.log('Already liked. Deleting like...');
      const { error: deleteError } = await supabase
        .from('artwork_likes')
        .delete()
        .eq('id', existingLike.id);
      if (deleteError) {
        console.log('Error deleting like:', deleteError);
        throw deleteError;
      }
    } else {
      console.log('Not yet liked. Inserting new like...');
      const { error: likeError } = await supabase
        .from('artwork_likes')
        .insert({ artwork_id: artworkId, user_id: userId });
      if (likeError) {
        console.log('Error inserting like:', likeError);
        throw likeError;
      }
      isLiked = true;

      console.log('Fetching artwork to notify artist...');
      const { data: artwork, error: artworkError } = await supabase
        .from('artworks')
        .select('user_id')
        .eq('id', artworkId)
        .maybeSingle();

      if (artworkError) {
        console.log('Error fetching artwork:', artworkError);
        throw artworkError;
      }

      if (artwork && artwork.user_id && artwork.user_id !== userId) {
        console.log(`Creating notification for user ${artwork.user_id}`);
        const { error: notifError } = await supabase
          .from('notifications')
          .insert({
            user_id: artwork.user_id,
            message: `${user.user_metadata?.username ?? 'Someone'} liked your post.`,
            seen: false,
          });

        if (notifError) {
          console.log('Error inserting notification:', notifError);
          throw notifError;
        }
      }
    }

    // Wait briefly for Supabase replication to catch up
    await new Promise((resolve) => setTimeout(resolve, 300));


    console.log('Fetching updated like count...');
    const { count: likeCount, error: countError } = await supabase
      .from('artwork_likes')
      .select('*', { count: 'exact', head: true })
      .eq('artwork_id', artworkId);

    if (countError) {
      console.log('Error counting likes:', countError);
      throw countError;
    }

    console.log('Like operation complete.');
    return new Response(JSON.stringify({
      success: true,
      isLiked,
      likeCount,
    }), {
      status: 200,
      headers: corsHeaders,
    });
  } catch (err) {
    console.error('LIKE ERROR:', err);
    return new Response(JSON.stringify({
      success: false,
      message: err?.message || 'Unexpected server error',
      stack: err?.stack || null,
    }), {
      status: 500,
      headers: corsHeaders,
    });
  }
});
