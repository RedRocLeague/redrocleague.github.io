import { createClient } from '@supabase/supabase-js'

const supabaseUrl =
  'https://vjhucvoyblrsxtmyhlab.supabase.co'

const supabasePublishableKey =
  'sb_publishable_rqu4Uzl-031-iCo__5MXuQ_DLGQgg5Z'

export const supabase = createClient(
  supabaseUrl,
  supabasePublishableKey
)