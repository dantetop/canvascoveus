// utils/markUserAsPro.ts
import { supabase } from 'lib/supabase';
import { SUPABASE_EDGE_FUNCTIONS } from 'supabase/functions/constants';

export const markUserAsPro = async () => {
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.access_token) {
    console.error('No access token');
    return;
  }

  const response = await fetch(SUPABASE_EDGE_FUNCTIONS.markProFunction, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.access_token}`,
    },
  });

  const result = await response.json();
  if (!response.ok) {
    console.error('Pro upgrade failed:', result.error);
  } else {
    console.log('User is now Pro!');
  }
};
