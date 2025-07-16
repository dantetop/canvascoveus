-- Supabase JS equivalent query
const { data, error } = await supabase
  .from('bookmarks')
  .select(\`
    id,
    post_id,
    created_at,
    artworks (
      id,
      title,
      image_url,
      user_id,
      description,
      users (
        username,
        avatar_url
      )
    )
  \`)
  .eq('user_id', user.id)
  .order('created_at', { ascending: false });