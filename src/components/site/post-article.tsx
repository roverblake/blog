import Link from "next/link";
import { ArticleBody } from "@/components/article-body";
import { readingMinutes } from "@/lib/content/text";
import type { Doc } from "@/lib/content/types";
import { fullDate, longDate } from "@/lib/dates";
import type { Image, PostListItem } from "@/lib/posts";
import type { posts } from "@/db/schema";
import { postPath } from "@/lib/urls";
import { getCategories } from "@/lib/categories";
import { siteUrl } from "@/lib/env";
import { getSiteIdentity } from "@/lib/site-identity";
import { ESV_NOTICE, quotesEsv } from "@/lib/scripture";
import { MoreToRead } from "./post-rows";
import { SubscriberGate } from "./subscriber-gate";
import { NewsletterBox } from "./newsletter-box";

/** A post without its full text; pass the gated document separately. */
export type PostMeta = Omit<typeof posts.$inferSelect, "content" | "contentText">;

/**
 * The public post layout (§4 Post page). It only ever receives the already
 * gated document (see viewablePost), so text past the paywall line cannot
 * reach readers without access. Also used by the Studio preview.
 */
export async function PostArticle({
  post,
  doc,
  truncated,
  image,
  tags,
  more,
}: {
  post: PostMeta;
  doc: Doc;
  truncated: boolean;
  image: Image | null;
  tags: { name: string; slug: string }[];
  more: PostListItem[];
}) {
  const date = post.publishedAt ?? post.publishAt ?? post.updatedAt;
  const kicker = post.kicker || (await getCategories())[post.type].singular;
  const minutes = readingMinutes(post.wordCount);
  const site = await getSiteIdentity();

  // Notes have no title: the date, then the note itself (Nov 26 amendment).
  if (post.type === "commonplace") {
    return (
      <article>
        <div className="mx-auto max-w-reading px-6 pt-14 sm:pt-20">
          <div className="smallcaps text-[17px] text-slate sm:text-[18px]">
            <span className="text-accent">{post.kicker || (await getCategories()).commonplace.singular}</span> · <time dateTime={date.toISOString()}>{longDate(date)}</time>
          </div>
        </div>
        <div className="article-body note-body mx-auto max-w-reading px-6 pt-6 pb-6">
          <ArticleBody doc={doc} dropCap={false} fadeLast={truncated} />
          {!truncated && quotesEsv(doc) && <p className="esv-notice">{ESV_NOTICE}</p>}
          {truncated && <SubscriberGate list="essays" returnTo={postPath(post)} />}
          {tags.length > 0 && (
            <div className="mt-6 flex flex-wrap items-baseline gap-x-2 border-t border-rule pt-4.5 text-[17px] leading-normal">
              <span className="smallcaps mr-1 text-[16px] text-slate">Filed under</span>
              {tags.map((t, i) => (
                <span key={t.slug}>
                  <Link href={`/tags/${t.slug}`} className="text-ink no-underline hover:text-navy">{t.name}</Link>
                  {i < tags.length - 1 && <span aria-hidden="true" className="text-slate">&nbsp;·</span>}
                </span>
              ))}
            </div>
          )}
          <p className="mt-8 mb-0 text-[16px] italic"><Link href="/notes" className="text-slate no-underline hover:text-navy">← All notes</Link></p>
        </div>
        {!truncated && (
          <div className="mx-auto box-border max-w-reading px-6 pt-4 pb-6">
            <NewsletterBox />
          </div>
        )}
        <MoreToRead items={more} />
      </article>
    );
  }

  return (
    <article>
      <div className="mx-auto flex max-w-title flex-col items-center gap-4.5 px-6 pt-12 pb-10 text-center sm:pt-16">
        <div className="kicker">{kicker}</div>
        <h1 className="m-0 font-display text-[44px] leading-[1.05] font-normal tracking-[-0.005em] sm:text-[60px] lg:text-[72px] lg:leading-[1.02]">
          {post.title}
        </h1>
        {post.subtitle && (
          <p className="m-0 max-w-[640px] text-[21px] leading-[1.4] text-subtle italic sm:text-[26px]">{post.subtitle}</p>
        )}
        <div className="my-1.5 h-px w-12 bg-ink" aria-hidden="true" />
        <div className="smallcaps text-[17px] text-slate sm:text-[19px]">
          by <span className="text-ink">Blake Johnson</span> · <time dateTime={date.toISOString()}>{fullDate(date)}</time> · {minutes}{" "}
          min read
          {post.visibility === "subscribers" && <> · {post.fullyLocked ? "Subscribers only" : "Subscribers"}</>}
        </div>
      </div>

      {image && (
        <figure className="mx-auto box-border max-w-site px-0 sm:px-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={image.src}
            srcSet={image.srcSet}
            sizes="(min-width: 1180px) 1132px, 100vw"
            alt={image.alt}
            width={image.width}
            height={image.height}
            className="block aspect-[21/9] w-full object-cover"
            fetchPriority="high"
          />
          {(post.headerCaption || post.headerCredit) && (
            <figcaption className="caption-row px-6 sm:px-0">
              <span className="caption">{post.headerCaption}</span>
              {post.headerCredit && <span className="credit">{post.headerCredit}</span>}
            </figcaption>
          )}
        </figure>
      )}

      <div className="article-body mx-auto max-w-reading px-6 pt-12 pb-6">
        <ArticleBody doc={doc} dropCap={post.type === "essay"} fadeLast={truncated} />
        {!truncated && quotesEsv(doc) && <p className="esv-notice">{ESV_NOTICE}</p>}

        {truncated && <SubscriberGate list={post.type === "parish_letter" ? "parish" : "essays"} returnTo={postPath(post)} />}

        {tags.length > 0 && (
          <div className="mt-6 flex flex-wrap items-baseline gap-x-2 border-t border-rule pt-4.5 text-[17px] leading-normal">
              <span className="smallcaps mr-1 text-[16px] text-slate">Filed under</span>
              {tags.map((t, i) => (
                <span key={t.slug}>
                  <Link href={`/tags/${t.slug}`} className="text-ink no-underline hover:text-navy">{t.name}</Link>
                  {i < tags.length - 1 && <span aria-hidden="true" className="text-slate">&nbsp;·</span>}
                </span>
              ))}
          </div>
        )}

        {!truncated && (
          <section aria-label="How to cite this" className="mt-6 text-[16px] leading-[1.55] text-slate">
            <div className="smallcaps text-[17px] text-accent">To cite this {kicker.toLowerCase()}</div>
            <p className="mt-1">
              Johnson, Blake. “{post.title}.” <i>{site.title}</i>, {fullDate(date)}. {siteUrl()}
              {postPath(post)}.
            </p>
          </section>
        )}
      </div>

      {!truncated && (
        <div className="mx-auto box-border max-w-reading px-6 pt-10 pb-6">
          <NewsletterBox />
        </div>
      )}
      <MoreToRead items={more} />
    </article>
  );
}
