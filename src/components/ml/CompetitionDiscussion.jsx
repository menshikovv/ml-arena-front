import { useId, useState } from "react";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import * as Dialog from "@radix-ui/react-dialog";
import { ChevronDown, Flag, Loader2, MessageSquare, RefreshCw, Send, Trash2, X } from "lucide-react";
import { api } from "@/api/mlArenaApi";
import Avatar from "@/components/ml/Avatar";
import CompetitionSectionHeader from "@/components/ml/CompetitionSectionHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const PAGE_SIZE = 20;
const dateFormat = new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium", timeStyle: "short" });
const REPORT_REASONS = ["Оскорбления или травля", "Спам", "Другое нарушение"];

function discussionError(error, fallback) {
  if (error?.code === "DISCUSSION_MUTED") return "Вы временно не можете писать в этом обсуждении.";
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
    refetchInterval: (query) => {
      const until = Date.parse(query.state.data?.pages[0]?.posting_restricted_until || "");
      return Number.isFinite(until) ? Math.max(1000, until - Date.now() + 100) : false;
    },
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
    onError: (error) => {
      if (error.code === "DISCUSSION_MUTED") {
        return client.invalidateQueries({ queryKey: ["competition-discussion", competitionId] });
      }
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

function ReportMessage({ postId }) {
  const fieldId = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [text, setText] = useState("");
  const report = useMutation({
    mutationFn: () => api.moderation.report({
      object_type: "competition_discussion_post",
      object_id: postId,
      reason,
      text: text.trim() || null,
    }),
    onSuccess: () => setOpen(false),
    onError: (error) => { if (error.code === "REPORT_ALREADY_OPEN") setOpen(false); },
  });
  if (report.isSuccess || report.error?.code === "REPORT_ALREADY_OPEN") {
    return <span role="status" className="text-xs text-muted-foreground">Жалоба отправлена</span>;
  }
  return (
    <Dialog.Root open={open} onOpenChange={(next) => {
      if (report.isPending) return;
      if (next) report.reset();
      setOpen(next);
    }}>
      <Dialog.Trigger asChild><Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground" aria-label="Пожаловаться" title="Пожаловаться"><Flag size={16} /></Button></Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[110] bg-black/55 backdrop-blur-sm" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[111] max-h-[92dvh] w-[calc(100%_-_2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg border border-border bg-card p-5 text-foreground shadow-xl sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div><Dialog.Title className="font-heading text-lg font-bold">Жалоба на сообщение</Dialog.Title><Dialog.Description className="mt-1 text-sm text-muted-foreground">В обсуждении соревнования</Dialog.Description></div>
            <Dialog.Close asChild><Button type="button" size="icon" variant="ghost" aria-label="Закрыть" disabled={report.isPending}><X size={17} /></Button></Dialog.Close>
          </div>
          <form className="mt-4 space-y-3" onSubmit={(event) => {
            event.preventDefault();
            if (reason && !report.isPending) report.mutate();
          }}>
            <label htmlFor={`${fieldId}-reason`} className="block text-sm font-medium">Причина жалобы</label>
            <select id={`${fieldId}-reason`} value={reason} onChange={(event) => setReason(event.target.value)} required disabled={report.isPending} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
              <option value="" disabled>Выберите причину</option>
              {REPORT_REASONS.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
            <label htmlFor={`${fieldId}-text`} className="block text-sm font-medium">Подробности (необязательно)</label>
            <Textarea id={`${fieldId}-text`} value={text} onChange={(event) => setText(event.target.value)} maxLength={2000} rows={3} disabled={report.isPending} />
            {report.isError && <p role="alert" className="text-sm text-destructive">{discussionError(report.error, "Не удалось отправить жалобу.")}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <Dialog.Close asChild><Button type="button" variant="outline" disabled={report.isPending}>Отмена</Button></Dialog.Close>
              <Button type="submit" disabled={!reason || report.isPending}>Отправить жалобу</Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Post({ post, competitionId }) {
  const client = useQueryClient();
  const [confirm, setConfirm] = useState(false);
  const [deleteReason, setDeleteReason] = useState("");
  const deletion = useMutation({
    mutationFn: () => api.competitions.deleteDiscussionPost(competitionId, post.id, post.delete_requires_reason ? deleteReason.trim() : undefined),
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
        {(post.can_report || post.can_delete) && <div className="flex flex-wrap items-center gap-2">
          {post.can_report && <ReportMessage postId={post.id} />}
          {post.can_delete && !confirm && <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground" aria-label="Удалить сообщение" title="Удалить сообщение" onClick={() => setConfirm(true)}><Trash2 /></Button>}
        </div>}
        {confirm && <div className="space-y-2 border-l-2 border-destructive/40 pl-3">
          <p className="text-sm">{post.title ? "Удалить тему вместе с ответами?" : "Удалить ответ?"}</p>
          {post.delete_requires_reason && <label className="block space-y-1.5 text-sm">
            <span>Причина удаления</span>
            <Textarea value={deleteReason} onChange={(event) => setDeleteReason(event.target.value)} rows={2} maxLength={1000} disabled={deletion.isPending} />
          </label>}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="destructive" onClick={() => deletion.mutate()} disabled={deletion.isPending || (post.delete_requires_reason && deleteReason.trim().length < 3)}><Trash2 /> Удалить</Button>
            <Button size="sm" variant="outline" onClick={() => { deletion.reset(); setDeleteReason(""); setConfirm(false); }} disabled={deletion.isPending}>Отмена</Button>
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
  const restrictedUntil = Date.parse(first?.posting_restricted_until || "");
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
      {first?.available && !first.can_post && <p role="status" className="text-sm text-muted-foreground">
        {Number.isFinite(restrictedUntil) ? <>Вы можете читать обсуждение. Публикация недоступна до <time dateTime={first.posting_restricted_until}>{dateFormat.format(restrictedUntil)}</time>.</> : "Только чтение"}
      </p>}
      {!!items.length && <div className="divide-y divide-border border-y border-border">
        {items.map((post) => <Thread key={post.id} post={post} competitionId={competitionId} viewerId={viewerId} />)}
      </div>}
    </>}
    <PageStatus query={query} moreLabel="Ещё темы" />
  </section>;
}
