import { useEffect, useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { ArrowDown, FileText, RotateCcw, Search, Send, X } from "lucide-react";
import { api } from "@/api/mlArenaApi";
import BlogArticleCard from "@/components/ml/BlogArticleCard";
import { PageFrame } from "@/components/ml/PageFrame";
import { Reveal } from "@/components/ml/PageReveal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/AuthContext";
import "./Blog.css";

const PAGE_SIZE = 6;

function materialWord(count) {
  const last = count % 10;
  const lastTwo = count % 100;
  if (lastTwo >= 11 && lastTwo <= 14) return "материалов";
  if (last === 1) return "материал";
  return last >= 2 && last <= 4 ? "материала" : "материалов";
}

function postRows(response) {
  const rows = response?.data ?? response?.items;
  return Array.isArray(rows) ? rows : [];
}

function BlogLoading() {
  return <div className="blog-card-grid" aria-hidden="true">
    {[0, 1, 2].map((item) => <div key={item} className="overflow-hidden rounded-md border border-border bg-card">
      <div className="aspect-video bg-secondary/60" />
      <div className="space-y-4 p-5 motion-safe:animate-pulse">
        <div className="h-4 w-24 rounded-sm bg-secondary" />
        <div className="h-5 w-4/5 rounded-sm bg-secondary" />
        <div className="h-4 w-full rounded-sm bg-secondary" />
      </div>
    </div>)}
  </div>;
}

function BlogSearch({ value, onSearch }) {
  const [draft, setDraft] = useState(value);
  return <form role="search" aria-label="Блог" className="blog-search" onSubmit={(event) => {
    event.preventDefault();
    const term = draft.trim();
    if (!term || term.length >= 2) onSearch(term);
  }}>
    <Input type="text" value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={100} placeholder="Поиск по блогу" aria-label="Поиск по блогу" className="h-11 bg-card pr-20 text-sm" />
    <div className="absolute inset-y-0 right-1 flex items-center gap-1">
      {draft && <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground" aria-label="Очистить поиск" title="Очистить поиск" onClick={() => { setDraft(""); onSearch(""); }}><X size={16} /></Button>}
      <Button type="submit" variant="ghost" size="icon" className="h-8 w-8 text-primary" disabled={draft.trim().length === 1} aria-label="Найти материалы" title="Найти материалы"><Search size={17} /></Button>
    </div>
  </form>;
}

export default function Blog() {
  const { appPublicSettings } = useAuth();
  const telegramUrl = appPublicSettings?.telegram_url;
  const [searchParams, setSearchParams] = useSearchParams();
  const activeCategory = searchParams.get("category") || "all";
  const queryParam = (searchParams.get("query") || "").trim().slice(0, 100);
  const query = queryParam.length >= 2 ? queryParam : "";
  const filtered = Boolean(query || activeCategory !== "all");
  const postsQuery = useInfiniteQuery({
    queryKey: ["blog-catalog", activeCategory, query],
    queryFn: ({ pageParam }) => api.blog.posts({ category: activeCategory === "all" ? undefined : activeCategory, q: query || undefined, limit: PAGE_SIZE, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (last, _pages, offset) => last?.meta?.has_more && postRows(last).length ? offset + postRows(last).length : undefined,
    staleTime: 300000,
  });
  const categoriesQuery = useQuery({ queryKey: ["blog-categories"], queryFn: api.blog.categories, staleTime: 300000 });
  const categories = [{ slug: "all", name: "Все" }, ...(Array.isArray(categoriesQuery.data) ? categoriesQuery.data : [])];
  const posts = [...new Map(postsQuery.data?.pages.flatMap(postRows).map((post) => [post.slug, post])).values()];
  const total = postsQuery.data?.pages[0]?.meta?.total ?? posts.length;

  useEffect(() => {
    const canonical = document.createElement("link");
    canonical.rel = "canonical";
    canonical.href = `${window.location.origin}/blog`;
    document.head.appendChild(canonical);
    let robots = document.querySelector('meta[name="robots"]');
    const createdRobots = !robots;
    const previousRobots = robots?.getAttribute("content");
    if (!robots) {
      robots = document.createElement("meta");
      robots.name = "robots";
      document.head.appendChild(robots);
    }
    robots.setAttribute("content", query ? "noindex,follow" : "index,follow");
    return () => {
      canonical.remove();
      if (createdRobots) robots.remove();
      else if (previousRobots) robots.setAttribute("content", previousRobots);
      else robots.removeAttribute("content");
    };
  }, [query]);

  const changeFilter = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    if (next.toString() !== searchParams.toString()) setSearchParams(next);
  };
  const resetFilters = () => setSearchParams({});
  const loadError = postsQuery.isError && !posts.length;

  return <PageFrame>
    <Reveal>
      <header className="blog-hero">
        <div className="blog-hero__art" aria-hidden="true" />
        <div className="blog-hero__copy">
          <h1 className="font-heading font-extrabold">Блог ML-Арены</h1>
          <p>Новости платформы, разборы соревнований и практические материалы по машинному обучению.</p>
        </div>
      </header>
    </Reveal>

    <section aria-labelledby="blog-results-title">
      <div className="blog-toolbar">
        <div className="blog-categories" role="group" aria-label="Категории материалов">
          {categories.map(({ slug, name }) => <button key={slug} type="button" onClick={() => changeFilter("category", slug === "all" ? "" : slug)} aria-pressed={activeCategory === slug}>{name}</button>)}
        </div>
        <BlogSearch key={queryParam} value={query} onSearch={(value) => changeFilter("query", value)} />
      </div>
      {categoriesQuery.isError && <p className="mt-3 text-xs text-muted-foreground">Категории недоступны. <button type="button" onClick={() => categoriesQuery.refetch()} className="font-semibold text-primary hover:underline">Повторить</button></p>}

      <div className="mb-4 mt-6 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 id="blog-results-title" className="font-heading text-xl font-extrabold [overflow-wrap:anywhere] sm:text-2xl">{query ? "Результаты поиска" : "Последние материалы"}</h2>
          <p role="status" className="mt-1 min-h-5 text-xs text-muted-foreground">{postsQuery.isPending ? "Загрузка…" : loadError ? "Материалы недоступны" : `${total} ${materialWord(total)}`}</p>
        </div>
        {filtered && <Button variant="ghost" size="sm" onClick={resetFilters}><RotateCcw size={14} /> Сбросить фильтры</Button>}
      </div>

      <div aria-busy={postsQuery.isFetching}>
        {postsQuery.isPending ? <BlogLoading /> : loadError ? (
          <div className="blog-empty" role="alert">
            <h3 className="font-heading text-base font-bold">Не удалось загрузить материалы</h3>
            <Button type="button" variant="outline" className="mt-4" onClick={() => postsQuery.refetch()}><RotateCcw size={15} /> Повторить</Button>
          </div>
        ) : posts.length ? (
          <>
            <div className="blog-card-grid">{posts.map((post) => <BlogArticleCard key={post.slug} post={post} />)}</div>
            {postsQuery.isFetchNextPageError && <p role="alert" className="mt-4 text-center text-sm text-destructive">Не удалось загрузить следующие материалы.</p>}
            {postsQuery.hasNextPage && <div className="mt-6 text-center">
              <Button variant="outline" disabled={postsQuery.isFetching} onClick={() => postsQuery.fetchNextPage()}>{postsQuery.isFetchingNextPage ? "Загрузка…" : "Показать ещё"} <ArrowDown size={16} /></Button>
            </div>}
          </>
        ) : (
          <div className="blog-empty">
            <FileText size={23} className="mx-auto mb-3 text-muted-foreground" aria-hidden="true" />
            <h3 className="font-heading text-base font-bold">{query ? "Ничего не найдено" : filtered ? "В этой категории пока нет материалов" : "Материалов пока нет"}</h3>
          </div>
        )}
      </div>
    </section>

    {telegramUrl && <aside className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
      <p className="text-sm font-bold">Новости ML-Арены в Telegram</p>
      <Button asChild variant="outline"><a href={telegramUrl} target="_blank" rel="noopener noreferrer"><Send size={16} /> Открыть канал</a></Button>
    </aside>}
  </PageFrame>;
}
