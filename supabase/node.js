import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://vbgeyjtjfxvajhscqazh.supabase.co';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY; // use a service role key with full privileges here
const supabase = createClient(supabaseUrl, supabaseKey);

async function sendPushNotification(notification) {
  try {
    const response = await fetch('https://vbgeyjtjfxvajhscqazh.supabase.co/functions/v1/send-push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user_id: notification.user_id,
        type: notification.type,
        title: notification.title,
        body: notification.body,
        payload: notification.payload,
      }),
    });
    if (!response.ok) {
      throw new Error(`Failed to send push: ${response.statusText}`);
    }
  } catch (error) {
    console.error('Push send error:', error);
    throw error; // optionally retry or log
  }
}

async function processNotifications() {
  const { data: notifications, error } = await supabase
    .from('notifications_queue')
    .select('*')
    .eq('processed', false)
    .limit(10)
    .order('created_at', { ascending: true });

  if (error) {
    console.error('Error fetching notifications:', error);
    return;
  }

  for (const notification of notifications) {
    try {
      await sendPushNotification(notification);

      // Mark processed
      await supabase
        .from('notifications_queue')
        .update({ processed: true })
        .eq('id', notification.id);
    } catch (err) {
      // Optionally handle retry or leave unprocessed for next poll
    }
  }
}

// Poll every 10 seconds or use a more sophisticated job scheduler
setInterval(processNotifications, 10000);
