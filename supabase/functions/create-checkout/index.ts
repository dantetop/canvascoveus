// supabase/functions/pro-upgrade/index.ts

import { serve } from 'https://deno.land/std/http/server.ts'
import Stripe from 'https://esm.sh/stripe@12.18.0'

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, {
  apiVersion: '2022-11-15',
})

const endpointSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET')!
const supabaseUrl = Deno.env.get('SUPABASE_URL')!
const supabaseServiceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

serve(async (req) => {
  // Webhook request from Stripe
  if (req.method === 'POST' && req.headers.get('stripe-signature')) {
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
        const res = await fetch(`${supabaseUrl}/rest/v1/users?id=eq.${user_id}`, {
          method: 'PATCH',
          headers: {
            apikey: supabaseServiceRoleKey,
            Authorization: `Bearer ${supabaseServiceRoleKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ is_pro: true }),
        })

        if (!res.ok) {
          console.error(`❌ Failed to mark user ${user_id} as Pro`)
        } else {
          console.log(`✅ User ${user_id} marked as Pro`)
        }
      }
    }

    return new Response('Webhook handled', { status: 200 })
  }

  // App request to create checkout session
  if (req.method === 'POST') {
    try {
      const body = await req.json()
      const { user_id, email } = body

      if (!user_id || !email) {
        return new Response(JSON.stringify({ error: 'Missing user_id or email' }), { status: 400 })
      }

      const session = await stripe.checkout.sessions.create({
        payment_method_types: ['card'],
        mode: 'subscription',
        line_items: [
          {
            price: 'price_1RjkYqKwtt2JzBijfxbLVery', // <— your Stripe Price ID
            quantity: 1,
          },
        ],
        success_url: 'canvascove://prosuccess',
        cancel_url: 'canvascove://index',
        customer_email: email,
        metadata: { user_id },
      })

      return new Response(JSON.stringify({ url: session.url }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    } catch (err) {
      console.error('Stripe Checkout Error:', err)
      return new Response(JSON.stringify({ error: 'Failed to create checkout session' }), { status: 500 })
    }
  }

  return new Response('Method not allowed', { status: 405 })
})
