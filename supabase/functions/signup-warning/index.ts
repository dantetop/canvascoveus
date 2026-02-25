import { serve } from "https://deno.land/std@0.203.0/http/server.ts";

serve(async (req) => {
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  return new Response(
    JSON.stringify({
      error:
        "Hang in there — there is a problem creating accounts right now, and we’re aware of it.",
    }),
    { status: 503, headers: { "Content-Type": "application/json" } }
  );
});

