import type { Metadata } from 'next';
import React from 'react';
import Link from 'next/link';
import { connection } from 'next/server';

import { Pagination } from '@/components/Pagination';
import { ResourceGrid } from '@/components/ResourceGrid';
import { ResourceFiltersPanel } from '@/components/ResourceFiltersPanel';
import { ResourceSearchBox } from '@/components/ResourceSearchBox';
import { ResourceSortSelect } from '@/components/ResourceSortSelect';
import { PendingResults, ResourcesTransitionProvider } from '@/components/ResourcesTransition';
import type { Resource } from './types';
import { getResourcePage } from '@/lib/data/resources';
import { TOPICS, filtersToQuery, parseFilters } from '@/lib/resourceFilters';

// Browser tab: "Resources - NEST360" (the layout adds the site name)
export const metadata: Metadata = { title: 'Resources' };

export default async function ResourcesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();

  const params = await searchParams;
  // Resources have no audience, so any stale ?audience= in the URL is ignored
  const filters = { ...parseFilters(params), audiences: [] };
  const q = filters.query;
  const requestedPage = Number(typeof params.page === 'string' ? params.page : 1);
  const page = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;

  let resources: Resource[] = [];
  let totalDocs = 0;
  let totalPages = 0;
  let tagNames: string[] = [];
  let failed = false;

  try {
    // One list of resources and curated collections together: search, filters, sort and the page cover
    // everything published (see getResourcePage)
    ({ cards: resources, totalDocs, totalPages, tagNames } = await getResourcePage({
      query: q,
      tags: filters.tags,
      topics: filters.topics,
      sort: filters.sort,
      page,
    }));
  } catch (error) {
    console.error('Failed to load /resources', error);
    failed = true;
  }

  // Offer the tags of everything matching the search, A–Z, plus any ticked ones (so a ticked filter can
  // always be unticked, even when the search no longer matches it). Tags named like a topic go
  // under Topic / Focus; every other tag goes under Content Type, so no tag is left out.
  const allTags = [...new Set([...tagNames, ...filters.tags, ...filters.topics])].sort((a, b) =>
    a.localeCompare(b),
  );
  const isTopic = (tag: string) =>
    TOPICS.some((topic) => topic.toLowerCase() === tag.toLowerCase());

  const filteredView = Boolean(q) || filters.tags.length > 0 || filters.topics.length > 0;
  const hrefFor = (target: number) => {
    const query = filtersToQuery(filters);
    if (target === 1) return `/resources${query}`;
    return `/resources${query}${query ? '&' : '?'}page=${target}`;
  };

  const count = `${totalDocs} resource${totalDocs === 1 ? '' : 's'}`;

  // The same layout as /publications: a centred title and search box, then the filter sidebar against the
  // left edge and the results beside it, up to 1440px wide so the cards have room
  return (
    <main className="pb-16">
      <header className="px-4 pb-6 pt-10 text-center sm:pt-14">
        <h1 className="font-heading text-3xl font-bold text-nest-blue sm:text-5xl">Resources</h1>
        <p className="mx-auto mt-4 max-w-2xl text-base text-nest-neutral-900">
          Our resources support clinicians, engineers, and administrators to implement an evidence-based model for sustainable, high-quality hospital-based newborn care in limited-resource settings.
        </p>
      </header>

      {/* One shared loading state: whichever control changes the results, the results show they're updating */}
      <ResourcesTransitionProvider>
        {/* Not keyed on q, so it keeps focus and the cursor while you type */}
        <ResourceSearchBox initialQuery={q} />

        <div className="mx-auto max-w-[1440px] border-t border-gray-200 md:flex md:items-stretch">
          {/* Rendered once: the sidebar folds itself with its own Expand/Collapse toggle,
              and FILTER_FORM_ID must only appear once on the page */}
          <aside className="border-b border-gray-200 md:w-64 md:shrink-0 md:border-b-0 md:border-r">
            <ResourceFiltersPanel
              key={JSON.stringify(filters)}
              initial={filters}
              contentTypes={allTags.filter((tag) => !isTopic(tag))}
              topics={allTags.filter(isTopic)}
            />
          </aside>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 px-4 py-4 sm:px-6">
              <h2 className="text-xl font-bold text-nest-neutral-900 sm:text-2xl" aria-live="polite">
                {failed ? 'Resources' : `${count} found`}
                {!failed && q ? <span className="font-normal text-gray-600"> for &ldquo;{q}&rdquo;</span> : null}
                {!failed && totalPages > 1 && (
                  <span className="ml-2 text-sm font-normal text-gray-600">
                    · page {Math.min(page, totalPages)} of {totalPages}
                  </span>
                )}
              </h2>
              <ResourceSortSelect key={filters.sort} sort={filters.sort} />
            </div>

            <PendingResults>
              <div className="px-4 py-6 sm:px-6">
                {/* Error state: the data couldn't be loaded, which is different from "nothing matched" */}
                {failed && (
                  <div role="alert" className="rounded-lg border border-red-200 bg-white p-8 text-center">
                    <p className="font-semibold text-red-700">We couldn&apos;t load resources right now.</p>
                    <p className="mt-1 text-sm text-gray-600">Please try again in a moment.</p>
                    <Link href="/resources" className="mt-2 inline-block text-nest-blue underline">
                      Try again
                    </Link>
                  </div>
                )}

                {/* Empty state */}
                {!failed && totalDocs === 0 && (
                  <div className="rounded-lg border border-gray-200 bg-white p-8 text-center text-gray-600">
                    <p>
                      {q
                        ? `No resources match "${q}".`
                        : filteredView
                          ? 'No resources match these filters.'
                          : 'No resources have been published yet.'}
                    </p>
                    {filteredView && (
                      <Link href="/resources" className="mt-2 inline-block text-nest-blue underline">
                        Show all resources
                      </Link>
                    )}
                  </div>
                )}

                {!failed && totalDocs > 0 && (
                  <>
                    {resources.length > 0 ? (
                      <ResourceGrid columns="sidebar" resources={resources} />
                    ) : (
                      // A page past the end, e.g. an old link after resources were removed
                      <p className="rounded-lg border border-gray-200 bg-white p-8 text-center text-gray-600">
                        This page is past the end of the results.{' '}
                        <Link href={hrefFor(1)} className="text-nest-blue underline">
                          Go to page 1
                        </Link>
                      </p>
                    )}
                    <Pagination page={page} totalPages={totalPages} hrefFor={hrefFor} />
                  </>
                )}
              </div>
            </PendingResults>
          </div>
        </div>
      </ResourcesTransitionProvider>
    </main>
  );
}
