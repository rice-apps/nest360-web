'use client'
import { RefreshRouteOnSave as PayloadLivePreview } from '@payloadcms/live-preview-react'
import { useRouter } from 'next/navigation'
import { useSyncExternalStore } from 'react'

// The page's origin never changes, so there is nothing to subscribe to
const subscribe = () => () => {}

// Re-runs the page's server components whenever the admin saves or autosaves
export function RefreshRouteOnSave() {
  const router = useRouter()
  // Admin and site share an origin, so this is right on localhost, Vercel previews and production.
  // Unknown while rendering on the server, so nothing is rendered until the browser takes over.
  const origin = useSyncExternalStore(subscribe, () => window.location.origin, () => undefined)
  if (!origin) return null

  return <PayloadLivePreview refresh={() => router.refresh()} serverURL={origin} />
}