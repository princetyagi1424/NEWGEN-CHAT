import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { formatDistanceToNow } from 'date-fns'
import { ChevronLeft, ChevronRight, ImagePlus, LoaderCircle, Plus, X } from 'lucide-react'
import { getAuthToken, useAuth } from '../lib/auth'

type StoryAuthor = { id: string; username: string; display_name: string | null; avatar_url: string | null; bio?: string | null }
type Story = {
  id: string
  user_id: string
  story_type: 'text' | 'image'
  caption: string
  media_url: string | null
  created_at: string
  expires_at?: string
  author: StoryAuthor
}

async function compressStoryImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Choose an image file.')
  if (file.size > 12 * 1024 * 1024) throw new Error('Choose an image smaller than 12 MB.')
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Your browser could not process this image.')
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()

  async function toDataUrl(type: string, quality: number) {
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(value => (value ? resolve(value) : reject(new Error('Could not compress image'))), type, quality)
    })
    if (blob.size > 2 * 1024 * 1024) throw new Error('too-large')
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => (typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Could not read image')))
      reader.onerror = () => reject(new Error('Could not read image'))
      reader.readAsDataURL(blob)
    })
  }

  try {
    return await toDataUrl('image/webp', 0.78)
  } catch {
    try {
      return await toDataUrl('image/jpeg', 0.82)
    } catch {
      throw new Error('Image is still too large. Choose a smaller photo.')
    }
  }
}

function Avatar({ author, size = 'h-14 w-14' }: { author: StoryAuthor; size?: string }) {
  return (
    <span className={size + ' grid shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-violet-100 to-fuchsia-100 text-sm font-black text-violet-700'}>
      {author.avatar_url
        ? <img src={author.avatar_url} alt="" className="h-full w-full object-cover" />
        : (author.display_name || author.username || '?').slice(0, 1).toUpperCase()}
    </span>
  )
}

export default function StoriesHub() {
  const { user, profile } = useAuth()
  const [stories, setStories] = useState<Story[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [composerOpen, setComposerOpen] = useState(false)
  const [caption, setCaption] = useState('')
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null)
  const [imagePreview, setImagePreview] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [activeIndex, setActiveIndex] = useState<number | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const apiRequest = useCallback(async (method: 'GET' | 'POST' | 'DELETE', body?: unknown) => {
    const token = getAuthToken()
    if (!token) throw new Error('Please sign in again.')
    const response = await fetch('/api/me?resource=stories', {
      method,
      headers: {
        Authorization: 'Bearer ' + token,
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      cache: 'no-store',
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(data.error || 'Could not load stories.')
    return data
  }, [])

  const loadStories = useCallback(async () => {
    setLoading(true)
    try {
      const data = await apiRequest('GET')
      setStories(Array.isArray(data.stories) ? data.stories : [])
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load stories.')
      setStories([])
    } finally {
      setLoading(false)
    }
  }, [apiRequest])

  useEffect(() => { void loadStories() }, [loadStories])

  useEffect(() => {
    const timer = window.setInterval(() => { void loadStories() }, 45000)
    return () => window.clearInterval(timer)
  }, [loadStories])

  useEffect(() => {
    const open = composerOpen || activeIndex !== null
    if (!open) return
    const body = document.body
    const html = document.documentElement
    const prevBodyOverflow = body.style.overflow
    const prevHtmlOverflow = html.style.overflow
    const prevBodyPos = body.style.position
    const prevBodyTop = body.style.top
    const prevBodyWidth = body.style.width
    const scrollY = window.scrollY || window.pageYOffset || 0
    body.style.overflow = 'hidden'
    html.style.overflow = 'hidden'
    body.style.position = 'fixed'
    body.style.top = `-${scrollY}px`
    body.style.width = '100%'
    const prevent = (e: TouchEvent) => {
      const target = e.target as HTMLElement | null
      if (target?.closest?.('[data-story-scroll]')) return
      e.preventDefault()
    }
    document.addEventListener('touchmove', prevent, { passive: false })
    return () => {
      document.removeEventListener('touchmove', prevent)
      body.style.overflow = prevBodyOverflow
      html.style.overflow = prevHtmlOverflow
      body.style.position = prevBodyPos
      body.style.top = prevBodyTop
      body.style.width = prevBodyWidth
      window.scrollTo(0, scrollY)
    }
  }, [composerOpen, activeIndex])

  const groups = useMemo(() => {
    const map = new Map<string, { author: StoryAuthor; stories: Story[] }>()
    for (const story of stories) {
      if (!story?.user_id || !story.author) continue
      const current = map.get(story.user_id) || { author: story.author, stories: [] }
      current.stories.push(story)
      map.set(story.user_id, current)
    }
    return Array.from(map.entries()).map(([id, value]) => ({ id, ...value }))
      .sort((a, b) => {
        if (a.id === user?.id) return -1
        if (b.id === user?.id) return 1
        return new Date(b.stories[0].created_at).getTime() - new Date(a.stories[0].created_at).getTime()
      })
  }, [stories, user?.id])

  const otherGroups = useMemo(() => groups.filter(g => g.id !== user?.id), [groups, user?.id])
  const ownGroup = useMemo(() => groups.find(g => g.id === user?.id) || null, [groups, user?.id])
  const flatStories = useMemo(() => groups.flatMap(g => g.stories.map(s => ({ ...s, groupId: g.id }))), [groups])
  const activeStory = activeIndex === null ? null : flatStories[activeIndex]

  async function chooseImage(file?: File) {
    if (!file) return
    try {
      const data = await compressStoryImage(file)
      setImageDataUrl(data)
      setImagePreview(data)
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not use this image.')
    }
  }

  async function publishStory(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!caption.trim() && !imageDataUrl) { setError('Add a short note or choose a photo.'); return }
    setSaving(true)
    setError('')
    try {
      await apiRequest('POST', { caption: caption.trim(), ...(imageDataUrl ? { imageDataUrl } : {}) })
      setCaption('')
      setImageDataUrl(null)
      setImagePreview(null)
      setComposerOpen(false)
      await loadStories()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not publish story.')
    } finally {
      setSaving(false)
    }
  }

  async function deleteStory(story: Story) {
    if (!window.confirm('Delete this story?')) return
    try {
      await apiRequest('DELETE', { id: story.id })
      setActiveIndex(null)
      await loadStories()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete story.')
    }
  }

  function resetComposer() {
    setComposerOpen(false)
    setCaption('')
    setImageDataUrl(null)
    setImagePreview(null)
    setError('')
  }

  function openGroup(groupId: string) {
    const index = flatStories.findIndex(s => s.groupId === groupId)
    if (index >= 0) setActiveIndex(index)
  }

  const selfAuthor: StoryAuthor = {
    id: user?.id || '',
    username: profile?.username || 'you',
    display_name: profile?.display_name || profile?.username || 'You',
    avatar_url: profile?.avatar_url || null,
  }

  return (
    <div className="ng-fade-up shrink-0 border-b border-white/35 bg-white/20 px-3 py-3 backdrop-blur-md sm:px-4">
      <div className="flex items-center gap-3 overflow-x-auto overscroll-x-contain pb-1 scrollbar-none" style={{ scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch' }}>
        <button type="button" onClick={() => { if (ownGroup) openGroup(ownGroup.id); else { setComposerOpen(true); setError('') } }} className="flex w-[72px] shrink-0 flex-col items-center gap-1.5">
          <span className="relative">
            <span className={`grid place-items-center rounded-full p-[2.5px] ${ownGroup ? 'ng-story-ring' : 'bg-white/50'}`}>
              <span className="rounded-full bg-white/90 p-[2px]"><Avatar author={selfAuthor} size="h-14 w-14" /></span>
            </span>
          </span>
          <span className="w-full truncate text-center text-[11px] font-semibold text-slate-700">{ownGroup ? 'Your story' : 'Add story'}</span>
        </button>
        <button type="button" onClick={() => { setComposerOpen(true); setError('') }} className="flex w-[72px] shrink-0 flex-col items-center gap-1.5">
          <span className="grid h-[60px] w-[60px] place-items-center rounded-full border border-dashed border-violet-300/80 bg-white/40 text-violet-600"><Plus className="h-6 w-6" strokeWidth={2.5} /></span>
          <span className="w-full truncate text-center text-[11px] font-semibold text-slate-700">New</span>
        </button>
        {loading && stories.length === 0 && (
          <div className="flex items-center gap-2 px-2 text-xs font-semibold text-slate-400"><LoaderCircle className="h-4 w-4 animate-spin" /> Loading…</div>
        )}
        {otherGroups.map(group => (
          <button key={group.id} type="button" onClick={() => openGroup(group.id)} className="flex w-[72px] shrink-0 flex-col items-center gap-1.5">
            <span className="grid place-items-center rounded-full p-[2.5px] ng-story-ring">
              <span className="rounded-full bg-white/90 p-[2px]"><Avatar author={group.author} size="h-14 w-14" /></span>
            </span>
            <span className="w-full truncate text-center text-[11px] font-semibold text-slate-700">{group.author.display_name || group.author.username}</span>
          </button>
        ))}
      </div>

      {error && !composerOpen && (
        <p className="mt-2 rounded-xl border border-rose-200/70 bg-rose-50/80 px-3 py-2 text-[11px] font-medium text-rose-700">{error}</p>
      )}

      {composerOpen && createPortal(
        <div className="fixed inset-0 z-[100000] flex flex-col overscroll-none bg-slate-950/70" style={{ height: '100dvh', maxHeight: '100dvh', width: '100vw' }}>
          <div className="min-h-0 flex-1" onClick={resetComposer} />
          <section role="dialog" aria-modal="true" data-story-scroll className="relative w-full max-h-[min(90dvh,620px)] overflow-y-auto overscroll-contain rounded-t-[28px] border border-white bg-white p-5 shadow-2xl sm:mx-auto sm:mb-6 sm:max-w-md sm:rounded-[28px]" style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-black text-slate-900">New story</h2>
              <button type="button" onClick={resetComposer} className="rounded-full p-2 text-slate-400 hover:bg-slate-100" aria-label="Close"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={e => void publishStory(e)} className="space-y-3">
              {imagePreview ? (
                <div className="relative overflow-hidden rounded-2xl bg-slate-50">
                  <img src={imagePreview} alt="" className="max-h-48 w-full object-contain" />
                  <button type="button" onClick={() => { setImageDataUrl(null); setImagePreview(null) }} className="absolute right-2 top-2 rounded-full bg-black/50 p-1.5 text-white"><X className="h-4 w-4" /></button>
                </div>
              ) : (
                <button type="button" onClick={() => fileRef.current?.click()} className="flex w-full flex-col items-center gap-2 rounded-2xl border border-dashed border-violet-200 bg-violet-50/50 py-8 text-slate-500">
                  <ImagePlus className="h-8 w-8 text-violet-500" /><span className="text-sm font-bold">Add a photo</span>
                </button>
              )}
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={e => void chooseImage(e.target.files?.[0])} />
              <textarea value={caption} onChange={e => setCaption(e.target.value)} placeholder="Write a caption…" rows={3} className="w-full resize-none rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none focus:border-violet-400 focus:bg-white" />
              {error && <p className="text-xs font-medium text-rose-600">{error}</p>}
              <div className="flex gap-2 pt-1">
                <button type="button" onClick={resetComposer} className="flex-1 rounded-2xl border border-slate-200 bg-white py-3.5 text-sm font-bold text-slate-600">Cancel</button>
                <button type="submit" disabled={saving} className="flex-1 rounded-2xl bg-gradient-to-r from-violet-600 to-fuchsia-500 py-3.5 text-sm font-extrabold text-white disabled:opacity-50">{saving ? 'Posting…' : 'Share'}</button>
              </div>
            </form>
          </section>
        </div>,
        document.body,
      )}

      {activeStory && createPortal(
        <div className="fixed inset-0 z-[100000] flex flex-col overscroll-none bg-black" style={{ height: '100dvh', maxHeight: '100dvh', width: '100vw' }}>
          <section role="dialog" aria-modal="true" className="flex h-full min-h-0 w-full flex-col overflow-hidden text-white" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
            <div className="shrink-0 px-4 pb-3 pt-3">
              <div className="mb-3 flex gap-1">
                {groups.find(g => g.id === activeStory.groupId)?.stories.map((_, i) => (
                  <span key={i} className="h-1 flex-1 rounded-full bg-white/30">
                    <span className={`block h-full rounded-full ${i <= (groups.find(g => g.id === activeStory.groupId)?.stories.findIndex(s => s.id === activeStory.id) ?? 0) ? 'bg-white' : 'bg-transparent'}`} />
                  </span>
                ))}
              </div>
              <div className="flex items-center gap-3">
                <Avatar author={activeStory.author} size="h-10 w-10" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-extrabold">{activeStory.author.display_name || activeStory.author.username}</p>
                  <p className="text-[11px] text-white/55">{formatDistanceToNow(new Date(activeStory.created_at), { addSuffix: true })}</p>
                </div>
                {activeStory.user_id === user?.id && (
                  <button type="button" onClick={() => void deleteStory(activeStory)} className="rounded-full bg-white/15 px-3 py-1.5 text-xs font-bold">Delete</button>
                )}
                <button type="button" onClick={() => setActiveIndex(null)} className="rounded-full bg-white/15 p-2" aria-label="Close"><X className="h-5 w-5" /></button>
              </div>
            </div>
            <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-gradient-to-br from-violet-950 via-black to-fuchsia-950 px-4">
              {activeStory.media_url
                ? <img src={activeStory.media_url} alt="Story" className="max-h-full max-w-full object-contain" draggable={false} />
                : <p className="max-w-sm text-center text-xl font-bold leading-8">{activeStory.caption || 'Story'}</p>}
            </div>
            {activeStory.media_url && activeStory.caption && (
              <div className="shrink-0 px-5 py-3 text-center text-sm font-medium text-white/90">{activeStory.caption}</div>
            )}
            <div className="flex shrink-0 items-center justify-between border-t border-white/10 px-4 py-3">
              <button type="button" onClick={() => setActiveIndex(i => i === null ? null : Math.max(0, i - 1))} disabled={activeIndex === 0} className="rounded-full bg-white/15 p-3 disabled:opacity-30"><ChevronLeft className="h-5 w-5" /></button>
              <span className="text-xs font-semibold text-white/65">{(activeIndex || 0) + 1} / {flatStories.length}</span>
              <button type="button" onClick={() => setActiveIndex(i => i === null ? null : Math.min(flatStories.length - 1, i + 1))} disabled={activeIndex === flatStories.length - 1} className="rounded-full bg-white/15 p-3 disabled:opacity-30"><ChevronRight className="h-5 w-5" /></button>
            </div>
          </section>
        </div>,
        document.body,
      )}
    </div>
  )
}
