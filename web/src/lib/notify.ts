/** Prefer service-worker notifications (works better on mobile PWAs). */

export type NotifyOptions = {
  title?: string
  body?: string
  conversationId?: string
  tag?: string
}

export async function ensureNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported'
  if (Notification.permission === 'granted' || Notification.permission === 'denied') {
    return Notification.permission
  }
  try {
    return await Notification.requestPermission()
  } catch {
    return Notification.permission
  }
}

export async function showAppNotification(options: NotifyOptions = {}): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false
  if (Notification.permission !== 'granted') return false

  const title = options.title || 'CYPHER'
  const body = options.body || 'New message'
  const tag = options.tag || (options.conversationId ? `chat-${options.conversationId}` : 'cypher-message')
  const icon = '/icons/icon-192.png?v=cypher1'
  const data = { url: options.conversationId ? `/app?c=${encodeURIComponent(options.conversationId)}` : '/app' }

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready
      await reg.showNotification(title, {
        body,
        icon,
        badge: icon,
        tag,
        renotify: true,
        data,
        // @ts-expect-error vibrate is supported on many mobile browsers
        vibrate: [120, 60, 120],
      })
      try {
        navigator.vibrate?.([120, 60, 120])
      } catch {
        /* ignore */
      }
      return true
    }
  } catch {
    /* fall through to page Notification */
  }

  try {
    const n = new Notification(title, {
      body,
      icon,
      badge: icon,
      tag,
      renotify: true,
      data,
    })
    n.onclick = () => {
      window.focus()
      n.close()
    }
    try {
      navigator.vibrate?.([120, 60, 120])
    } catch {
      /* ignore */
    }
    return true
  } catch {
    return false
  }
}
