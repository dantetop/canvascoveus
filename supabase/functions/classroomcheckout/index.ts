import { serve } from 'https://deno.land/std/http/server.ts'
import Stripe from 'https://esm.sh/stripe@12.18.0'

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, {
  apiVersion: '2022-11-15',
})

serve(async (req) => {
  if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405 });

  try {
    const { userId, sessionId, price } = await req.json();
    if (!userId || !sessionId || !price) {
      return new Response(JSON.stringify({ error: "Missing parameters" }), { status: 400 });
    }

    const checkoutSession = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      line_items: [
        { price_data: { currency: "usd", product_data: { name: `Classroom Session` }, unit_amount: price * 100 }, quantity: 1 }
      ],
      success_url: `${Deno.env.get("canvascove://")}/classroom/classpaysuccess?sessionId=${sessionId}&userId=${userId}`,
      cancel_url: `${Deno.env.get("canvascove://")}/classroom/cancel`,
    });

    return new Response(JSON.stringify({ url: checkoutSession.url }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers: { "Content-Type": "application/json" } });
  }
});
