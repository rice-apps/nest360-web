'use client';

// The "Sort by" menu on /resources. Like the filters (ResourceFiltersPanel), the choice lives in the URL
// (?sort=az) and the server page sorts; choosing one goes back to page 1 and keeps the search and filters.

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import React, { useState } from 'react';

import { useResourcesTransition } from '@/components/ResourcesTransition';
import { SortSelect } from '@/components/SortSelect';
import type { Sort } from '@/lib/resourceFilters';

export function ResourceSortSelect({ sort }: { sort: Sort }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  // Shared with the results, which show they're updating
  const [, startTransition] = useResourcesTransition();

  // Shows the choice at once; the page re-renders this (keyed on the sort) once the results arrive
  const [value, setValue] = useState(sort);

  return (
    <SortSelect
      sort={value}
      onChange={(next) => {
        setValue(next);
        const params = new URLSearchParams(searchParams.toString());
        if (next === 'newest') params.delete('sort');
        else params.set('sort', next);
        params.delete('page');
        const query = params.toString();
        startTransition(() => router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false }));
      }}
    />
  );
}
