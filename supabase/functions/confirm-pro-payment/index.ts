// supabase/functions/handle-stripe-webhook/index.ts

import { serve } from 'https://deno.land/std/http/server.ts'
import Stripe from 'https://esm.sh/stripe@12.18.0'

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, {
  apiVersion: '2022-11-15',
})

// This is your Stripe webhook secret (from the Stripe dashboard)
const endpointSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET')!

serve(async (req) => {
  const sig = req.headers.get('stripe-signature')!
  const body = await req.text()

  let event

  try {
    event = stripe.webhooks.constructEvent(body, sig, endpointSecret)
  } catch (err) {
    console.error('Webhook Error:', err.message)
    return new Response(`Webhook Error: ${err.message}`, { status: 400 })
  }

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object as Stripe.Checkout.Session
    const user_id = session.metadata?.user_id

    if (user_id) {
      // ✅ Mark user as Pro in your DB
      const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/users?id=eq.${user_id}`, {
        method: 'PATCH',
        headers: {
          apikey: Deno.env.get('SUPABASE_ANON_KEY')!,
          Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ is_pro: true }),
      })

      console.log(`User ${user_id} marked as Pro`)
    }
  }

  return new Response('ok', { status: 200 })
})
