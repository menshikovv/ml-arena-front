import { Link } from "react-router-dom";
import { ArrowRight, CalendarDays, Clock3 } from "lucide-react";
import BlogCover, { blogCoverVisual } from "@/components/ml/BlogCover";
import { formatBlogDate } from "@/lib/blog-data";

export default function BlogArticleCard({ post }) {
  const category = post.category?.name || post.primary_category?.name || post.category_name;
  const publishedAt = post.published_at || post.publishedAt;
  const published = formatBlogDate(publishedAt);
  const readingTime = post.reading_time_minutes ?? post.reading_time ?? post.readingTime;

  return (
    <article className="flex min-w-0 flex-col">
      <Link to={`/blog/${encodeURIComponent(post.slug)}`} className="group flex h-full flex-col overflow-hidden rounded-md border border-border bg-card transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
        <BlogCover visual={post.visual || blogCoverVisual(post)} compact className="aspect-video w-full shrink-0 border-b border-border" />
        <div className="flex flex-1 flex-col p-4 xl:p-5">
          <div className="flex min-h-6 flex-wrap items-center justify-between gap-2 text-xs">
            {category && <span className="rounded-sm bg-primary/10 px-2 py-1 font-semibold text-primary [overflow-wrap:anywhere]">{category}</span>}
            {readingTime != null && <span className="ml-auto inline-flex shrink-0 items-center gap-1.5 text-muted-foreground"><Clock3 size={14} aria-hidden="true" />{readingTime} мин</span>}
          </div>
          <h3 className="mt-3 font-heading text-base font-extrabold leading-snug [overflow-wrap:anywhere] group-hover:text-primary xl:text-lg">{post.title}</h3>
          {post.excerpt && <p className="mt-2 line-clamp-3 text-sm leading-6 text-muted-foreground [overflow-wrap:anywhere]">{post.excerpt}</p>}
          <div className="mt-auto pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs">
              {published && <time dateTime={publishedAt} className="inline-flex items-center gap-1.5 text-muted-foreground"><CalendarDays size={14} aria-hidden="true" />{published}</time>}
              <span className="ml-auto inline-flex items-center gap-1.5 font-bold text-primary">Читать <ArrowRight size={15} aria-hidden="true" /></span>
            </div>
          </div>
        </div>
      </Link>
    </article>
  );
}
