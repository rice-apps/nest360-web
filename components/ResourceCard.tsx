import Image from 'next/image';
import Link from 'next/link';
import React from 'react';

import type { Resource } from '@/app/(frontend)/resources/types';
import { AUDIENCE_TAGS, tagColor } from '@/lib/tagColors';

import { ClickableCard } from './ClickableCard';
import { ResourceIconTile } from './ResourceIcon';

export type ResourceCardProps = Omit<Resource, 'id'>;

export function ResourceCard({
  category,
  title,
  description,
  image,
  iconName = 'document',
  iconLabel,
  languageLabel,
  matchedTitles,
  badgeText,
  tags,
  linkUrl,
  linkIsPage,
  opensInNewTab,
}: ResourceCardProps) {
  // Next's Link only for pages of this app; it would prefetch a file URL, downloading the whole file
  const TitleLink = linkIsPage ? Link : 'a';
  const picture = image
    ? typeof image === 'string'
      ? { url: image, alt: title }
      : { ...image, alt: image.alt ?? title }
    : null;

  const audience = AUDIENCE_TAGS[category];

  return (
    // With a link, clicking anywhere on the card opens it but the text can still be highlighted and copied
    // (see ClickableCard). The title is the real link, for keyboard and screen-reader users.
    <ClickableCard
      linked={Boolean(linkUrl)}
      className="group relative flex h-full flex-col overflow-hidden rounded-lg border border-gray-200 bg-white transition-shadow hover:shadow-md focus-within:shadow-md"
    >

      {/* Image area */}
      {picture ? (
        <div className="relative h-36 w-full">
          <Image
            src={picture.url}
            alt={picture.alt ?? title}
            fill
            sizes="(max-width: 768px) 100vw, 33vw"
            className="object-cover"
          />
        </div>
      ) : (
        // No picture: the icon for its kind of resource. A "Video" badge would only repeat the video icon.
        <ResourceIconTile name={iconName} label={iconLabel} className="h-36">
          {badgeText && badgeText !== iconLabel && !(badgeText === 'Video' && iconName === 'video') && (
            <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-semibold text-nest-blue">
              {badgeText}
            </span>
          )}
        </ResourceIconTile>
      )}

      {/* Card content */}
      <div className="flex flex-1 flex-col gap-3 p-4">
        {/* Audience and resource tags */}
        <div className="flex cursor-text flex-wrap gap-1.5 self-start">
          {audience && (
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-1 text-[10px] font-medium ${audience.className}`}
            >
              {audience.label}
            </span>
          )}

          {tags?.map((tag) => (
            <span
              key={tag}
              className={`inline-flex items-center rounded-full px-2.5 py-1 text-[10px] font-medium ${tagColor(tag)}`}
            >
              {tag}
            </span>
          ))}
        </div>

        {/* Underlined while the card is hovered, since clicking the card opens it */}
        <h3 className="text-base font-semibold text-nest-neutral-900">
          {linkUrl ? (
            <TitleLink
              href={linkUrl}
              data-card-link
              {...(opensInNewTab ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
              className="rounded group-hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              {title}
            </TitleLink>
          ) : (
            title
          )}
        </h3>

        {/* A text cursor over the text, which can be selected; the hand everywhere else */}
        <p className="cursor-text text-sm leading-relaxed text-nest-neutral-700">
          {description}
        </p>

        {/* In search results, the files on this page that matched: why the page was found */}
        {matchedTitles && matchedTitles.length > 0 && (
          <p className="cursor-text text-xs leading-relaxed text-nest-neutral-700">
            <span className="font-semibold text-nest-blue">Includes: </span>
            {matchedTitles.slice(0, 3).join(', ')}
            {matchedTitles.length > 3 && ` and ${matchedTitles.length - 3} more`}
          </p>
        )}

        {/* No date here: it took a line for little gain, and the project page shows it. Only the language,
            when it isn't English. */}
        <div className="mt-auto flex flex-col gap-3 pt-3">
          {languageLabel && (
            <span className="cursor-text self-start text-xs text-nest-neutral-500">{languageLabel}</span>
          )}

          {/* No buttons: the whole card opens the project page, where each file can be viewed or downloaded */}
        </div>
      </div>
    </ClickableCard>
  );
}