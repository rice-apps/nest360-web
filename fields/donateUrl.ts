import type { TextField } from 'payload'

// NEST360's donation page on every.org. The Header's Donate button is set to it by the
// 20261217_donate_link migration; editors can change it under Globals → Header / Footer → Donate.
export const DONATE_URL =
  'https://www.every.org/nest360?theme_color=094267&designation=NEST360+Website&utm_campaign=donate-link#/donate'

// The Donate button's link, shared by the Header and Footer
export const donateUrl: TextField = {
  name: 'url',
  type: 'text',
  label: 'Link',
  admin: {
    placeholder: DONATE_URL,
    description:
      'Where the button goes: a full link (e.g. the every.org donation page shown when this is empty) or a page on this site such as /support. Leave empty to hide the button.',
  },
}
