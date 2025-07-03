import { createClient } from '@supabase/supabase-js';


// Initialize Supabase client
// Using direct values from project configuration
const supabaseUrl = 'https://vbgeyjtjfxvajhscqazh.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZiZ2V5anRqZnh2YWpoc2NxYXpoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTAxMTE3OTgsImV4cCI6MjA2NTY4Nzc5OH0.OM6D1KORFKPoYprEHx9c3JJFFefrrFWIjvVPPLd_NRE';
const supabase = createClient(supabaseUrl, supabaseKey);


export { supabase };