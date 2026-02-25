const SUPABASE_EDGE_FUNCTIONS = 'https://vbgeyjtjfxvajhscqazh.supabase.co/functions/v1';

export async function sendNotification(payload: {
  type: string;
  sender_id: string;
  recipient_id: string;
  message: string;
  artwork_id?: string;
}) {
  try {
    const res = await fetch(`${SUPABASE_EDGE_FUNCTIONS}/send-notification`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      console.error('Failed to send notification', await res.text());
    }
  } catch (error) {
    console.error('Error sending notification', error);
  }
}