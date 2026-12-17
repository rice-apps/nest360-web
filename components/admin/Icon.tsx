// The small NEST360 icon at the top of the admin navigation, in place of Payload's
// (admin.components.graphics.Icon in payload.config.ts). Same file as the site's browser-tab icon.
export function Icon() {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- next/image adds nothing for a 32px icon
    <img src="/nest360-icon.png" alt="NEST360" width={32} height={32} />
  )
}
