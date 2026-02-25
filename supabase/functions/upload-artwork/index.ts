import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

serve(async (req) => {
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceRole = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response("Missing auth", { status: 401 });
    }

    const jwt = authHeader.replace("Bearer ", "");

    // User client
    const supabaseUser = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${jwt}` } },
    });

    const {
      data: { user },
    } = await supabaseUser.auth.getUser();

    if (!user) {
      return new Response("Unauthorized", { status: 401 });
    }

    // Admin client
    const supabaseAdmin = createClient(supabaseUrl, serviceRole);

    const formData = await req.formData();
    const file = formData.get("file") as File;
    if (!file) {
      return new Response("No file", { status: 400 });
    }

    const title = formData.get("title")?.toString() || "";
    const description = formData.get("description")?.toString() || "";
    const mediaType = formData.get("media_type")?.toString() || "image";
    const visibility = formData.get("visibility")?.toString() || "public";
    const isStory = formData.get("is_story") === "true";
    const isReel = formData.get("is_reel") === "true";

    const ext = file.name.split(".").pop();
    const filePath = `${user.id}/${crypto.randomUUID()}.${ext}`;

    // Upload media
    const { error: uploadError } = await supabaseAdmin.storage
      .from("artworks")
      .upload(filePath, file, { upsert: false });

    if (uploadError) throw uploadError;

    const { data: urlData } = supabaseAdmin.storage
      .from("artworks")
      .getPublicUrl(filePath);

    const mediaUrl = urlData.publicUrl;

    // Insert artwork
    const { error: insertError } = await supabaseAdmin
      .from("artworks")
      .insert({
        user_id: user.id,
        title,
        description,
        media_url: mediaUrl,
        media_type: mediaType,
        visibility,
        is_story: isStory,
        is_reel: isReel,
        is_boosted: false,
        media_urls: [],
        image_urls: [],
      });

    if (insertError) throw insertError;

    return new Response(JSON.stringify({ mediaUrl }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("Edge error:", err);
    return new Response("Internal server error", { status: 500 });
  }
});
