// The NEST360 logo on the admin login page, in place of Payload's (admin.components.graphics.Logo in
// payload.config.ts). A plain <img>: the file is in public/, which the admin shares with the site.
export function Logo() {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- next/image adds nothing for one fixed admin image
    <img src="/nest360-logo.png" alt="NEST360" width={240} height={198} style={{ height: 'auto', maxWidth: '100%' }} />
  )
}
