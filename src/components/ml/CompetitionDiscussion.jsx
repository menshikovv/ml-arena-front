import { useId, useState } from "react";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Loader2, MessageSquare, RefreshCw, Send, Trash2 } from "lucide-react";
import { api } from "@/api/mlArenaApi";
import Avatar from "@/components/ml/Avatar";
import CompetitionSectionHeader from "@/components/ml/CompetitionSectionHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const PAGE_SIZE = 20;
const dateFormat = new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium", timeStyle: "short" });

function discussionError(error, fallback) {
  if ([401, 403].includes(error?.status)) return "У вас нет доступа к этому действию.";
  if (error?.status === 404) return "Обсуждение или сообщение больше недоступно.";
  if (error?.status === 409) return "Обсуждение доступно только для чтения.";
  if (error?.status === 422) return "Проверьте текст сообщения.";
  if (error?.status === 429) return "Слишком много запросов. Попробуйте чуть позже.";
  return fallback;
}

function useDiscussionPage(competitionId, viewerId, threadId = null) {
  return useInfiniteQuery({
    queryKey: ["competition-discussion", competitionId, viewerId, threadId],
    queryFn: ({ pageParam }) => {
      const params = { limit: PAGE_SIZE, offset: pageParam };
      return threadId
        ? api.competitions.discussionReplies(competitionId, threadId, params)
        : api.competitions.discussion(competitionId, params);
    },
    initialPageParam: 0,
    getNextPageParam: (last, _pages, offset) => last?.has_more ? offset + PAGE_SIZE : undefined,
    retry: false,
  });
}

function Composer({ competitionId, threadId, onPublish }) {
  const fieldId = useId();
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const client = useQueryClient();
  const publication = useMutation({
    mutationFn: () => threadId
      ? api.competitions.createDiscussionReply(competitionId, threadId, { content: content.trim() })
      : api.competitions.createDiscussionThread(competitionId, { title: title.trim(), content: content.trim() }),
    onSuccess: async () => {
      setTitle("");
      setContent("");
      onPublish?.();
      await client.invalidateQueries({ queryKey: ["competition-discussion", competitionId] });
    },
  });
  const valid = content.trim() && (threadId || title.trim());
  return (
    <form className="space-y-3" onSubmit={(event) => {
      event.preventDefault();
      if (valid && !publication.isPending) publication.mutate();
    }}>
      {!threadId && <div className="space-y-1.5">
        <label className="block text-sm font-medium" htmlFor={`${fieldId}-title`}>Заголовок</label>
        <Input id={`${fieldId}-title`} value={title} onChange={(event) => setTitle(event.target.value)} maxLength={160} required disabled={publication.isPending} />
      </div>}
      <div className="space-y-1.5">
        <label className="block text-sm font-medium" htmlFor={fieldId}>{threadId ? "Ответ" : "Сообщение"}</label>
        <Textarea id={fieldId} value={content} onChange={(event) => setContent(event.target.value)} rows={3} maxLength={4000} required disabled={publication.isPending} />
      </div>
      {publication.isError && <p role="alert" className="text-sm text-destructive">{discussionError(publication.error, "Не удалось опубликовать сообщение.")}</p>}
      <Button type="submit" disabled={!valid || publication.isPending}>
        {publication.isPending ? <Loader2 className="animate-spin" /> : <Send />}
        {threadId ? "Отправить ответ" : "Опубликовать тему"}
      </Button>
    </form>
  );
}

function Post({ post, competitionId }) {
  const client = useQueryClient();
  const [confirm, setConfirm] = useState(false);
  const deletion = useMutation({
    mutationFn: () => api.competitions.deleteDiscussionPost(competitionId, post.id),
    onSuccess: () => client.invalidateQueries({ queryKey: ["competition-discussion", competitionId] }),
  });
  const name = post.author_name || "Участник";
  const date = new Date(post.created_at);
  return (
    <div className="flex min-w-0 items-start gap-3">
      <Avatar name={name} size={32} className="shrink-0" />
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span className="break-all font-medium">{name}</span>
          {post.created_at && Number.isFinite(date.getTime()) && <time dateTime={post.created_at}>{dateFormat.format(date)}</time>}
        </div>
        {post.title && <h3 className="break-words font-heading text-base font-semibold [overflow-wrap:anywhere]">{post.title}</h3>}
        <p className="whitespace-pre-wrap break-words text-sm leading-6 [overflow-wrap:anywhere]">{post.content}</p>
        {post.can_delete && !confirm && <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground" aria-label="Удалить сообщение" title="Удалить сообщение" onClick={() => setConfirm(true)}><Trash2 /></Button>}
        {confirm && <div className="space-y-2 border-l-2 border-destructive/40 pl-3">
          <p className="text-sm">{post.title ? "Удалить тему вместе с ответами?" : "Удалить ответ?"}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="destructive" onClick={() => deletion.mutate()} disabled={deletion.isPending}><Trash2 /> Удалить</Button>
            <Button size="sm" variant="outline" onClick={() => { deletion.reset(); setConfirm(false); }} disabled={deletion.isPending}>Отмена</Button>
          </div>
          {deletion.isError && <p role="alert" className="text-sm text-destructive">{discussionError(deletion.error, "Не удалось удалить сообщение.")}</p>}
        </div>}
      </div>
    </div>
  );
}

function PageStatus({ query, moreLabel }) {
  if (query.isPending) return <p role="status" className="text-sm text-muted-foreground">Загрузка…</p>;
  if (query.isError && !query.data) return <div className="space-y-3">
    <p role="alert" className="text-sm text-muted-foreground">{discussionError(query.error, "Не удалось загрузить обсуждение.")}</p>
    <Button size="sm" variant="outline" onClick={() => query.refetch()}><RefreshCw /> Повторить</Button>
  </div>;
  return <>
    {query.isError && <p role="alert" className="text-sm text-destructive">Не удалось обновить список.</p>}
    {query.hasNextPage && <Button size="sm" variant="outline" disabled={query.isFetching} onClick={() => query.fetchNextPage()}><ChevronDown /> {moreLabel}</Button>}
  </>;
}

function discussionItems(query) {
  if ([401, 403, 404].includes(query.error?.status)) return [];
  return [...new Map(query.data?.pages.flatMap((page) => page?.items ?? []).map((post) => [post.id, post])).values()];
}

function Replies({ competitionId, viewerId, threadId }) {
  const query = useDiscussionPage(competitionId, viewerId, threadId);
  const items = discussionItems(query);
  return <section aria-label="Ответы" className="mt-4 space-y-4 border-l border-border pl-3 sm:pl-5">
    {items.map((post) => <Post key={post.id} post={post} competitionId={competitionId} />)}
    {query.isSuccess && !items.length && <p className="text-sm text-muted-foreground">Ответов пока нет.</p>}
    <PageStatus query={query} moreLabel="Ещё ответы" />
    {query.data?.pages[0]?.can_post && !query.isError && <Composer competitionId={competitionId} threadId={threadId} />}
  </section>;
}

function Thread({ post, competitionId, viewerId }) {
  const [open, setOpen] = useState(false);
  return <article className="py-5">
    <Post post={post} competitionId={competitionId} />
    <Button className="mt-3" size="sm" variant="outline" aria-expanded={open} onClick={() => setOpen(!open)}>
      <MessageSquare /> {open ? "Свернуть ответы" : `Ответы: ${post.comments_count}`}
    </Button>
    {open && <Replies competitionId={competitionId} threadId={post.id} viewerId={viewerId} />}
  </article>;
}

export default function CompetitionDiscussion({ competitionId, viewerId }) {
  const query = useDiscussionPage(competitionId, viewerId);
  const [compose, setCompose] = useState(false);
  const first = query.data?.pages[0];
  const items = discussionItems(query);
  return <section className="min-w-0 space-y-4">
    <CompetitionSectionHeader title="Обсуждение">
      {first?.can_post && !query.isError && <Button variant="outline" aria-expanded={compose} onClick={() => setCompose(!compose)}><MessageSquare /> {compose ? "Закрыть форму" : "Новая тема"}</Button>}
    </CompetitionSectionHeader>
    {compose && first?.can_post && ![401, 403, 404].includes(query.error?.status) && <div className="rounded-md border border-border bg-card p-4">
      <Composer competitionId={competitionId} onPublish={() => setCompose(false)} />
    </div>}
    {first?.available === false ? <p className="text-sm text-muted-foreground">{first.message || "Обсуждение недоступно."}</p> : <>
      {query.isSuccess && !items.length && <p className="border-y border-border py-8 text-center text-sm text-muted-foreground">Тем пока нет.</p>}
      {first?.available && !first.can_post && <p className="text-sm text-muted-foreground">Только чтение</p>}
      {!!items.length && <div className="divide-y divide-border border-y border-border">
        {items.map((post) => <Thread key={post.id} post={post} competitionId={competitionId} viewerId={viewerId} />)}
      </div>}
    </>}
    <PageStatus query={query} moreLabel="Ещё темы" />
  </section>;
}
