'use client';

// One shared "loading" state for /resources. The search box, the filter sidebar and the sort menu each change
// the URL, and the server sends back new results. They all start that change through the transition kept
// here, so the results (wrapped in PendingResults) can show they're updating, whichever control was used,
// while the controls themselves respond at once.

import React, { createContext, useContext, useTransition, type TransitionStartFunction } from 'react';

const ResourcesTransitionContext = createContext<readonly [boolean, TransitionStartFunction] | null>(null);

export function ResourcesTransitionProvider({ children }: { children: React.ReactNode }) {
  const transition = useTransition();
  return <ResourcesTransitionContext.Provider value={transition}>{children}</ResourcesTransitionContext.Provider>;
}

// [isPending, startTransition], shared across the page. Outside the provider, a transition of its own.
export function useResourcesTransition() {
  const shared = useContext(ResourcesTransitionContext);
  const own = useTransition();
  return shared ?? own;
}

// The results area: faded, and announced to screen readers, while new results are on their way
export function PendingResults({ children }: { children: React.ReactNode }) {
  const [isPending] = useResourcesTransition();
  return (
    <div aria-busy={isPending} className={`relative transition-opacity duration-150 ${isPending ? 'opacity-50' : ''}`}>
      {/* A thin bar across the top of the results, so the change is visible even when they're scrolled out of view */}
      <div
        aria-hidden="true"
        className={`absolute inset-x-0 top-0 h-0.5 origin-left bg-nest-accent transition-transform duration-700 ease-out ${
          isPending ? 'scale-x-90' : 'scale-x-0 duration-0'
        }`}
      />
      <p role="status" className="sr-only">
        {isPending ? 'Updating results…' : ''}
      </p>
      {children}
    </div>
  );
}
