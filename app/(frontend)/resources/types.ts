import type { ResourceIconName } from '@/lib/resourceIcons';

export type ResourceCategory =
  | 'healthcare'
  | 'innovators'
  | 'families'
  | 'implementors'
  | 'dashboards'
  | 'library'; // individual resources from the Resources collection (they have no audience)

export interface ResourceMedia {
  url: string;
  alt?: string;
  width?: number;
  height?: number;
}

export interface Resource {
  id: string;
  title: string;
  description: string;
  category: ResourceCategory;

  badgeText?: string;
  image?: ResourceMedia | string;
  // The picture shown when there's no image (components/ResourceIcon.tsx), and the words under it
  iconName?: ResourceIconName;
  iconLabel?: string;
  // Shown on the card when it isn't English, e.g. "Portuguese"
  languageLabel?: string;

  linkUrl?: string;
  // True when linkUrl is a page of this app (e.g. /resources/<project>), opened with Next's Link. Otherwise
  // it's a file or an outside site and gets a plain <a>: Link would prefetch it, downloading whole PDFs.
  linkIsPage?: boolean;
  opensInNewTab?: boolean; // for files and outside links, rather than pages on this site
  publishedDate?: string;
  authorOrOrganization?: string;
  tags?: string[];

  searchText?: string;
  // On a project page's card in search results: the resources on it that matched, e.g. a job aid's title
  matchedTitles?: string[]; // extra words the search box matches but the card doesn't show (e.g. a paper's authors and DOI)

  // What the gallery filters on: audience values (none means everyone), content type slugs and language codes.
  // A project page has those of the resources it lists, and its own audience.
  audiences?: string[];
  contentTypes?: string[];
  languages?: string[];
}
