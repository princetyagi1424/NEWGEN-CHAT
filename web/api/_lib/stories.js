import { getDb, readBearer, sendError, isTokenRevoked, randomUUID } from './auth.js'

const STORY_BUCKET = 'newgen-story-media'
const PROFILE_BUCKET = 'newgen-profile-media'
const STORY_IMAGE_MAX_BYTES = 2 * 1024 * 1024

async function currentUser(req, db) {
  const token = readBearer(req)
  if (!token?.sub) return null
  const { data, error } = await db.from('app_users')
    .select('id,username,token_version')
    .eq('id', token.sub)
    .maybeSingle()
  if (error) throw error
  if (!data || Number(data.token_version) !== Number(token.ver || 0) || await isTokenRevoked(db, token)) return null
  return data
}

function decodeImageDataUrl(value) {
  if (typeof value !== 'string' || value.length > Math.ceil(STORY_IMAGE_MAX_BYTES * 4 / 3) + 128) {
    throw new Error('Story photo must be 2 MB or smaller.')
  }
  const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value)
  if (!match || match[2].length % 4 !== 0) throw new Error('Choose a valid PNG, JPG or WebP image.')
  const bytes = Buffer.from(match[2], 'base64')
  if (!bytes.length || bytes.length > STORY_IMAGE_MAX_BYTES) throw new Error('Story photo must be 2 MB or smaller.')
  const mime = 'image/' + match[1]
  const valid = mime === 'image/jpeg' ? bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
    : mime === 'image/png' ? bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      : bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP'
  if (!valid) throw new Error('Image content does not match its file type.')
  const ext = match[1] === 'jpeg' ? 'jpg' : match[1]
  return { bytes, mime, ext }
}

async function signedUrl(db, bucket, path, seconds) {
  if (!path) return null
  if (/^https?:\/\//i.test(path)) return path
  const { data, error } = await db.storage.from(bucket).createSignedUrl(path, seconds)
  if (error) {
    console.error('signedUrl error', bucket, path, error.message || error)
    return null
  }
  return data?.signedUrl || null
}

async function storyAuthor(db, userId, fallbackUsername) {
  const { data: author, error } = await db.from('profiles')
    .select('id,username,display_name,avatar_url,bio')
    .eq('id', userId)
    .maybeSingle()
  if (error) throw error
  let avatar = null
  try {
    avatar = author?.avatar_url
      ? await signedUrl(db, PROFILE_BUCKET, author.avatar_url, 60 * 60 * 12)
      : null
  } catch {
    avatar = null
  }
  return {
    id: userId,
    username: author?.username || fallbackUsername || 'unknown',
    display_name: author?.display_name || author?.username || fallbackUsername || 'unknown',
    avatar_url: avatar,
    bio: author?.bio || null,
  }
}

function toStory(row, author, mediaUrl) {
  return {
    id: row.id,
    user_id: row.user_id,
    story_type: row.kind === 'image' ? 'image' : 'text',
    caption: row.caption || '',
    media_url: mediaUrl,
    created_at: row.created_at,
    expires_at: row.expires_at,
    author,
  }
}

/** Friends + people you already chat with + yourself. */
async function visibleUserIds(db, userId) {
  const allowed = new Set([userId])

  try {
    const { data: friendships, error } = await db.from('friendships')
      .select('user_low,user_high')
      .or(`user_low.eq.${userId},user_high.eq.${userId}`)
    if (!error && friendships) {
      for (const row of friendships) {
        allowed.add(row.user_low === userId ? row.user_high : row.user_low)
      }
    }
  } catch (e) {
    console.error('friendships lookup failed', e?.message || e)
  }

  try {
    const { data: myMemberships, error: mErr } = await db.from('conversation_members')
      .select('conversation_id')
      .eq('user_id', userId)
      .limit(200)
    if (!mErr && myMemberships?.length) {
      const convIds = [...new Set(myMemberships.map(r => r.conversation_id).filter(Boolean))]
      if (convIds.length) {
        const { data: peers, error: pErr } = await db.from('conversation_members')
          .select('user_id')
          .in('conversation_id', convIds)
          .limit(500)
        if (!pErr && peers) {
          for (const row of peers) {
            if (row.user_id) allowed.add(row.user_id)
          }
        }
      }
    }
  } catch (e) {
    console.error('conversation peers lookup failed', e?.message || e)
  }

  return [...allowed]
}

function readQuery(req) {
  const fromReq = req?.query && typeof req.query === 'object' ? { ...req.query } : {}
  try {
    const url = new URL(req.url || '/', 'http://localhost')
    for (const [key, value] of url.searchParams.entries()) {
      if (fromReq[key] === undefined) fromReq[key] = value
    }
  } catch {
    /* ignore */
  }
  return fromReq
}

export default async function storiesHandler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (!['GET', 'POST', 'DELETE'].includes(req.method)) return sendError(res, 405, 'Method not allowed')
  try {
    const db = getDb()
    const user = await currentUser(req, db)
    if (!user) return sendError(res, 401, 'Authentication required')

    if (req.method === 'GET') {
      const now = new Date().toISOString()
      const allowedIds = await visibleUserIds(db, user.id)

      try {
        const { data: expired } = await db.from('stories')
          .select('id,kind,media')
          .in('user_id', allowedIds)
          .lte('expires_at', now)
          .limit(100)
        if (expired?.length) {
          await db.from('stories').delete().in('id', expired.map(row => row.id))
          const paths = expired
            .filter(row => row.kind === 'image' && row.media && !/^https?:\/\//i.test(row.media))
            .map(row => row.media)
          if (paths.length) await db.storage.from(STORY_BUCKET).remove(paths).catch(() => undefined)
        }
      } catch (e) {
        console.error('expired story cleanup failed', e?.message || e)
      }

      const { data: rows, error: storiesError } = await db.from('stories')
        .select('id,user_id,kind,media,caption,bg,created_at,expires_at')
        .in('user_id', allowedIds)
        .gt('expires_at', now)
        .order('created_at', { ascending: false })
        .limit(100)
      if (storiesError) throw storiesError

      const authors = new Map()
      const stories = await Promise.all((rows || []).map(async row => {
        let author = authors.get(row.user_id)
        if (!author) {
          author = await storyAuthor(db, row.user_id, row.user_id === user.id ? user.username : undefined)
          authors.set(row.user_id, author)
        }
        let mediaUrl = null
        if (row.kind === 'image' && row.media) {
          mediaUrl = await signedUrl(db, STORY_BUCKET, row.media, 60 * 60)
        }
        return toStory(row, author, mediaUrl)
      }))
      return res.status(200).json({ stories })
    }

    if (req.method === 'POST') {
      const body = req.body && typeof req.body === 'object' ? req.body : {}
      const caption = typeof body.caption === 'string' ? body.caption.trim().slice(0, 280) : ''
      const imageDataUrl = typeof body.imageDataUrl === 'string' ? body.imageDataUrl : ''
      if (!caption && !imageDataUrl) return sendError(res, 400, 'Add a caption or a photo.')

      let kind = 'text'
      let mediaPath = null
      if (imageDataUrl) {
        const image = decodeImageDataUrl(imageDataUrl)
        mediaPath = `${user.id}/${randomUUID()}.${image.ext}`
        const { error: uploadError } = await db.storage.from(STORY_BUCKET).upload(mediaPath, image.bytes, {
          contentType: image.mime,
          upsert: false,
          cacheControl: '3600',
        })
        if (uploadError) {
          if (String(uploadError.message || '').includes('Bucket not found') || uploadError.statusCode === '404') {
            return sendError(res, 503, 'Stories storage is not ready. Create the newgen-story-media bucket (migration 010).')
          }
          throw uploadError
        }
        kind = 'image'
      }

      const createdAt = new Date()
      const { data: story, error: insertError } = await db.from('stories').insert({
        user_id: user.id,
        kind,
        caption: caption || null,
        media: mediaPath,
        created_at: createdAt.toISOString(),
        expires_at: new Date(createdAt.getTime() + 24 * 60 * 60 * 1000).toISOString(),
      }).select('id,user_id,kind,media,caption,bg,created_at,expires_at').single()

      if (insertError) {
        if (mediaPath) await db.storage.from(STORY_BUCKET).remove([mediaPath]).catch(() => undefined)
        if (insertError.code === '42P01' || insertError.code === 'PGRST205') {
          return sendError(res, 503, 'Stories table is missing. Apply migration 010_profile_stories.sql in Supabase.')
        }
        throw insertError
      }
      const author = await storyAuthor(db, user.id, user.username)
      const mediaUrl = mediaPath ? await signedUrl(db, STORY_BUCKET, mediaPath, 60 * 60) : null
      return res.status(201).json({ story: toStory(story, author, mediaUrl) })
    }

    const query = readQuery(req)
    const body = req.body && typeof req.body === 'object' ? req.body : {}
    const storyId = (typeof query.id === 'string' && query.id) || (typeof body.id === 'string' && body.id) || ''
    if (!storyId) return sendError(res, 400, 'Story ID is required')

    const { data: story, error: findError } = await db.from('stories')
      .select('id,kind,media')
      .eq('id', storyId)
      .eq('user_id', user.id)
      .maybeSingle()
    if (findError) throw findError
    if (!story) return sendError(res, 404, 'Story not found')

    const { error: deleteError } = await db.from('stories').delete()
      .eq('id', storyId).eq('user_id', user.id)
    if (deleteError) throw deleteError
    if (story.kind === 'image' && story.media && !/^https?:\/\//i.test(story.media)) {
      await db.storage.from(STORY_BUCKET).remove([story.media]).catch(() => undefined)
    }
    return res.status(200).json({ deleted: true })
  } catch (error) {
    if (error instanceof Error && /Story photo|Choose a valid|Image content|Add a caption/.test(error.message)) {
      return sendError(res, 400, error.message)
    }
    if (error?.message?.includes('Bucket not found') || error?.code === '42P01' || error?.code === 'PGRST205') {
      return sendError(res, 503, 'Stories are not initialized yet. Apply migration 010_profile_stories.sql in Supabase.')
    }
    console.error('Stories API error:', error?.message || error?.code || error?.name || 'story_request_failed')
    return sendError(res, 500, 'Could not process stories')
  }
}
