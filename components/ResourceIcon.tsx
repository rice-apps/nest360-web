import React from 'react';

import type { ResourceIconName } from '@/lib/resourceIcons';

// The default pictures for resources without a thumbnail, one per kind of resource (which one a resource
// gets: lib/resourceIcon.ts). Drawn here rather than loaded as images, so they cost no requests: all on a
// 24×24 grid, 1.75 strokes with round ends and no fills, coloured by the text colour around them.
const ICONS: Record<ResourceIconName, React.ReactNode> = {
  document: (
    <>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5M9 13h6M9 17h4" />
    </>
  ),
  spreadsheet: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <path d="M4 10h16M4 15h16M10 4v16" />
    </>
  ),
  slides: (
    <>
      <rect x="3" y="4" width="18" height="12" rx="1.5" />
      <path d="M12 16v4M8 20h8M7 12l3-3 2 2 4-4" />
    </>
  ),
  video: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M10 8.5v7l5.5-3.5z" />
    </>
  ),
  link: <path d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4" />,
  publication: (
    <path d="M12 6.5C10.5 5 8 4.5 4 4.5v13c4 0 6.5.5 8 2 1.5-1.5 4-2 8-2v-13c-4 0-6.5.5-8 2zM12 6.5v13" />
  ),
  module: <path d="M12 3 3 8l9 5 9-5zM3 12l9 5 9-5M3 16l9 5 9-5" />,
  'job-aid': (
    <>
      <path d="M9 4H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2" />
      <rect x="9" y="2.5" width="6" height="3" rx="1" />
      <path d="m9 13 2 2 4-4" />
    </>
  ),
  poster: (
    <>
      <rect x="4" y="3" width="16" height="18" rx="2" />
      <circle cx="9.5" cy="8.5" r="1.5" />
      <path d="m20 15-4.5-4.5L6 20" />
    </>
  ),
  scenario: (
    <path d="M4 5h11a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H9l-4 3v-3H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM16 9h4a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-1v3l-4-3h-4a1 1 0 0 1-1-1v-1" />
  ),
  guideline: <path d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6zM9 12l2 2 4-4" />,
  course: <path d="M12 4 2 9l10 5 10-5zM6 11v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5M22 9v6" />,
  form: (
    <>
      <path d="M9 4H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2" />
      <rect x="9" y="2.5" width="6" height="3" rx="1" />
      <path d="M9 11h6M9 14.5h6M9 18h3" />
    </>
  ),
  dashboard: <path d="M4 20h16M7 16v-5M12 16V6M17 16V9" />,
  toolkit: (
    <path d="M14.7 6.3a4 4 0 0 0-5.4 5.1L4 16.7V20h3.3l5.3-5.3a4 4 0 0 0 5.1-5.4l-2.5 2.5-2.4-.6-.6-2.4z" />
  ),
};

export function ResourceIcon({ name, className = 'h-6 w-6' }: { name: ResourceIconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {ICONS[name]}
    </svg>
  );
}

// A soft brand tint behind each family of icons, so a grid of them reads at a glance
const TINTS: Partial<Record<ResourceIconName, string>> = {
  video: 'bg-nest-coral/15',
  module: 'bg-nest-accent/20',
  course: 'bg-nest-accent/20',
  scenario: 'bg-nest-accent/20',
  'job-aid': 'bg-nest-lavender/20',
  poster: 'bg-nest-lavender/20',
  form: 'bg-nest-lavender/20',
  guideline: 'bg-nest-lavender/20',
  dashboard: 'bg-nest-yellow/20',
  spreadsheet: 'bg-nest-yellow/20',
  toolkit: 'bg-nest-yellow/20',
};

// The picture area of a card or tile without a thumbnail: the icon, with what it is written under it.
// The parent sets the size (e.g. h-36); hover colours come from a `group` around it.
export function ResourceIconTile({
  name,
  label,
  className = '',
  children,
}: {
  name: ResourceIconName;
  label?: string;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center gap-2 text-nest-blue ${TINTS[name] ?? 'bg-nest-light-blue/15'} ${className}`}
    >
      <ResourceIcon name={name} className="h-10 w-10" />
      {label && <span className="text-xs font-medium text-nest-neutral-700">{label}</span>}
      {children}
    </div>
  );
}
