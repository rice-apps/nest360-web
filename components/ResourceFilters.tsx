'use client';

// The filter sidebar on /resources. The parent owns the selected filters and decides what
// happens on change (e.g. updating the URL with router.replace). Without JavaScript the form
// still works as a plain GET form to /resources.

import React, { useEffect, useState } from 'react';
import { FILTER_FORM_ID, type FilterOption } from '@/lib/resourceFilters';

export type FilterGroup = 'audiences' | 'types' | 'languages' | 'tags';

// Each group's title, its name in the URL (/resources?type=job-aids&tag=Malawi), and whether it starts open.
// A closed group opens when one of its boxes is ticked, so a ticked filter is never hidden.
const GROUPS: { group: FilterGroup; title: string; name: string; open: boolean }[] = [
  { group: 'audiences', title: 'Filter by User Type', name: 'audience', open: true },
  { group: 'types', title: 'Filter by Content Type', name: 'type', open: true },
  { group: 'languages', title: 'Filter by Language', name: 'language', open: false },
  { group: 'tags', title: 'Filter by Tag', name: 'tag', open: false },
];

// What the visitor opened or closed, kept for the visit. The sidebar is drawn again after every filter change
// (ResourceFiltersPanel is keyed on the filters), which would otherwise undo it.
const remembered: { sidebar?: boolean; groups: Partial<Record<FilterGroup, boolean>> } = { groups: {} };

// A <details> that starts as given, or as the visitor last left it
function useRememberedOpen(initial: boolean, read: () => boolean | undefined, write: (open: boolean) => void) {
  const [open, setOpen] = useState(() => read() ?? initial);
  const onToggle = (event: React.SyntheticEvent<HTMLDetailsElement>) => {
    write(event.currentTarget.open);
    setOpen(event.currentTarget.open);
  };
  return { open, setOpen, onToggle };
}

interface ResourceFiltersProps {
  // The choices in each group; a group with none is left out
  options: Record<FilterGroup, FilterOption[]>;
  selected: Record<FilterGroup, string[]>;
  onToggle: (group: FilterGroup, value: string) => void;
  onSubmit: () => void;
  onReset: () => void;
  // Current search term, kept for the no-JavaScript fallback
  q?: string;
  // True while the results are reloading
  isPending?: boolean;
}

// From this width (Tailwind's md) the sidebar sits beside the results rather than above them
const SIDE_BY_SIDE = '(min-width: 768px)';

function Option({
  name,
  value,
  label,
  checked,
  onChange,
}: {
  name: string;
  value: string;
  label: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-2 py-1.5 text-xs text-nest-neutral-900 hover:text-nest-blue">
      <input
        type="checkbox"
        name={name}
        value={value}
        checked={checked}
        onChange={onChange}
        className="mt-px h-3.5 w-3.5 shrink-0 accent-nest-blue"
      />
      {label}
    </label>
  );
}

function Group({
  group,
  title,
  open: startOpen,
  children,
}: {
  group: FilterGroup;
  title: string;
  open: boolean;
  children: React.ReactNode;
}) {
  const { open, onToggle } = useRememberedOpen(
    startOpen,
    () => remembered.groups[group],
    (value) => { remembered.groups[group] = value; },
  );
  return (
    <details open={open} onToggle={onToggle} className="group border-b border-gray-200">
      <summary className="flex cursor-pointer list-none items-center justify-between border-b border-gray-200 px-4 py-3 text-sm font-semibold text-nest-neutral-900 group-[:not([open])]:border-b-0 [&::-webkit-details-marker]:hidden">
        {title}
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          className="h-3.5 w-3.5 rotate-180 transition-transform group-open:rotate-0"
        >
          <path
            d="M5 12.5l5-5 5 5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </summary>

      <fieldset className="px-4 py-2">
        <legend className="sr-only">{title}</legend>
        {children}
      </fieldset>
    </details>
  );
}

export function ResourceFilters({
  options,
  selected,
  onToggle,
  onSubmit,
  onReset,
  q,
  isPending = false,
}: ResourceFiltersProps) {
  // The sidebar starts closed, as it stays on small screens, where it would push the results down. On wider
  // ones it opens once loaded: it has its own column there, so nothing moves.
  const sidebar = useRememberedOpen(
    false,
    () => remembered.sidebar,
    (value) => { remembered.sidebar = value; },
  );
  const { setOpen } = sidebar;
  useEffect(() => {
    if (remembered.sidebar === undefined && window.matchMedia(SIDE_BY_SIDE).matches) setOpen(true);
  }, [setOpen]);
  return (
    <form
      id={FILTER_FORM_ID}
      action="/resources"
      method="get"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
      className={isPending ? 'opacity-70 transition-opacity' : undefined}
    >
      {/* Only used by the no-JavaScript fallback, so a plain GET keeps the search term */}
      {q ? <input type="hidden" name="q" value={q} /> : null}

      <details open={sidebar.open} onToggle={sidebar.onToggle} className="group/sidebar">
        <summary className="flex cursor-pointer list-none items-center justify-between border-b border-gray-200 px-4 py-3 [&::-webkit-details-marker]:hidden">
          <h2 className="text-sm font-semibold text-nest-neutral-900">
            Filters
          </h2>

          <span className="flex items-center gap-1 text-sm font-medium text-nest-accent">
            <span className="group-open/sidebar:hidden">Expand</span>
            <span className="hidden group-open/sidebar:inline">Collapse</span>
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              className="h-3.5 w-3.5 rotate-180 transition-transform group-open/sidebar:rotate-0"
            >
              <path
                d="M5 12.5l5-5 5 5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
        </summary>

        {GROUPS.filter(({ group }) => options[group].length > 0).map(({ group, title, name, open }) => (
          <Group key={group} group={group} title={title} open={open || selected[group].length > 0}>
            {options[group].map(({ value, label }) => (
              <Option
                key={value}
                name={name}
                value={value}
                label={label}
                checked={selected[group].includes(value)}
                onChange={() => onToggle(group, value)}
              />
            ))}
          </Group>
        ))}

        <div className="px-4 py-5">
          <button
            type="reset"
            onClick={(event) => {
              event.preventDefault();
              onReset();
            }}
            className="w-full rounded-[30px] border border-nest-neutral-900 px-4 py-2 text-sm font-medium text-nest-neutral-900 transition-colors hover:bg-nest-neutral-100"
          >
            Reset
          </button>
        </div>
      </details>
    </form>
  );
}