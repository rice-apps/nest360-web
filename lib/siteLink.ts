// Links typed in the admin's Header and Footer. "resources" is relative to the page it's on, so from
// /stories/some-story it would go to /stories/resources; it's treated as "/resources" so it works on
// every page. Web, email and phone links (https:, http:, mailto:, tel:), site paths, #anchors and
// ?queries are kept as typed, and "www.example.org" gets https://. Any other scheme (javascript:,
// data:, ...) is never followed: a link typed in the admin can't run code on the public site.
export function siteLink(url: string): string {
  const link = url.trim()
  if (/^(https?:|mailto:|tel:|[/#?])/i.test(link)) return link
  if (/^[a-z][a-z0-9+.-]*:/i.test(link)) return '#'
  if (/^www\./i.test(link)) return `https://${link}`
  return `/${link}`
}
