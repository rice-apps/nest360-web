'use client';

// Connects ResourceFilters to the URL. The choices live in the URL
// (/resources?q=oxygen&audience=healthcare&type=job-aids), the page filters on the
// server, and a filtered view can be shared. Ticking a box updates the URL with
// router.replace (no reload) and keeps the search term and sort.

import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { useResourcesTransition } from '@/components/ResourcesTransition';
import { ResourceFilters } from '@/components/ResourceFilters';
import {
  NO_FILTERS,
  USER_TYPES,
  filtersToQuery,
  type FilterOption,
  type Filters,
} from '@/lib/resourceFilters';

interface ResourceFiltersPanelProps {
  initial: Filters;
  // Found among the matching resources (getResourcePage); the user types are always offered
  contentTypes: FilterOption[];
  languages: FilterOption[];
  tags: string[];
}

export function ResourceFiltersPanel({ initial, contentTypes, languages, tags }: ResourceFiltersPanelProps) {
  const router = useRouter();
  const [filters, setFilters] = useState(initial);
  // Shared with the results, which show they're updating; the boxes themselves stay as ticked
  const [, startTransition] = useResourcesTransition();

  function navigate(next: Filters) {
    // Update the boxes straight away; the results follow when the server responds
    setFilters(next);
    startTransition(() => {
      router.replace(`/resources${filtersToQuery(next)}`, { scroll: false });
    });
  }

  return (
    <ResourceFilters
      options={{
        audiences: USER_TYPES,
        types: contentTypes,
        languages,
        tags: tags.map((tag) => ({ value: tag, label: tag })),
      }}
      selected={{ audiences: filters.audiences, types: filters.types, languages: filters.languages, tags: filters.tags }}
      q={filters.query}
      onToggle={(group, value) => {
        const current = filters[group];
        navigate({
          ...filters,
          [group]: current.includes(value)
            ? current.filter((v) => v !== value)
            : [...current, value],
        });
      }}
      onSubmit={() => navigate(filters)}
      // Reset clears the filters and sort but keeps the search term
      onReset={() => navigate({ ...NO_FILTERS, query: filters.query })}
    />
  );
}
