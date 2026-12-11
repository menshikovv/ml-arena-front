import { useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, EyeOff, ExternalLink, Timer } from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "@/api/mlArenaApi";
import { Button } from "@/components/ui/button";

const DURATIONS = [[1, "1 час"], [24, "1 день"], [72, "3 дня"], [168, "7 дней"]];
const dateFormat = new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium", timeStyle: "short" });

export default function DiscussionReportContext({ report, canResolve, onDecide }) {
  const fieldId = useId();
  const [expanded, setExpanded] = useState(false);
  const [duration, setDuration] = useState(24);
  const context = useQuery({
    queryKey: ["admin", "moderation", "discussion-context", report.id],
    queryFn: () => api.admin.discussionReportContext(report.id),
    enabled: expanded,
    retry: false,
  });
  const target = context.data;
  const restrictedUntil = Date.parse(target?.posting_restricted_until || "");
  const scope = "Только обсуждение этого соревнования. Участие и отправка решений сохранятся.";

  return (
    <div className="mt-4">
      <Button type="button" variant="outline" size="sm" aria-expanded={expanded} aria-controls={fieldId} onClick={() => setExpanded(!expanded)}>
        <ChevronDown className={expanded ? "rotate-180" : undefined} size={16} /> Контекст сообщения
      </Button>
      {expanded && <div id={fieldId} className="mt-3 space-y-3 rounded-md border border-border p-3 sm:p-4">
        {context.isPending && <p role="status" className="text-sm text-muted-foreground">Загружаем контекст…</p>}
        {context.isError && <p role="alert" className="text-sm text-muted-foreground">Не удалось загрузить сообщение. <button type="button" onClick={() => context.refetch()} className="font-semibold text-primary">Повторить</button></p>}
        {!context.isError && target && <>
          <Link to={`/competitions/${target.competition_id}/discussion`} className="inline-flex max-w-full items-center gap-2 text-sm font-semibold text-primary [overflow-wrap:anywhere]">
            <ExternalLink size={15} className="shrink-0" /> {target.competition_title}
          </Link>
          {target.thread_title && <div className="border-l-2 border-border pl-3 text-sm text-muted-foreground [overflow-wrap:anywhere]">
            <p className="font-semibold">Тема: {target.thread_title}</p>
            <p className="mt-1 whitespace-pre-wrap">{target.thread_content}</p>
          </div>}
          <blockquote className="border-l-2 border-primary/40 bg-secondary/30 p-3 text-sm [overflow-wrap:anywhere]">
            <p className="text-xs font-semibold text-muted-foreground">{target.author_name || "Автор неизвестен"}{target.hidden ? " · Сообщение скрыто" : ""}</p>
            {target.title && <p className="mt-1 font-semibold">{target.title}</p>}
            <p className="mt-1 whitespace-pre-wrap">{target.content}</p>
          </blockquote>
          {Number.isFinite(restrictedUntil) && <p className="text-xs text-muted-foreground">Автор не может писать до {dateFormat.format(restrictedUntil)}.</p>}
          {canResolve && <div className="flex flex-wrap items-end gap-2 border-t border-border pt-3">
            {!target.hidden && <Button type="button" variant="outline" size="sm" onClick={() => onDecide("hide_content", "Скрыть сообщение", "Сообщение исчезнет из обсуждения.", true)}>
              <EyeOff size={16} /> Скрыть сообщение
            </Button>}
            {target.can_mute_author && <>
              <label className="flex flex-col gap-1 text-xs font-medium">
                Срок запрета
                <select value={duration} onChange={(event) => setDuration(Number(event.target.value))} className="h-9 rounded-md border border-input bg-background px-2">
                  {DURATIONS.map(([hours, label]) => <option key={hours} value={hours}>{label}</option>)}
                </select>
              </label>
              <Button type="button" variant="destructive" size="sm" onClick={() => onDecide(
                "hide_and_mute_discussion",
                target.hidden ? "Запретить писать" : "Скрыть и запретить писать",
                `Срок: ${DURATIONS.find(([hours]) => hours === duration)[1]}. ${scope}`,
                true,
                { duration_hours: duration },
              )}><Timer size={16} /> {target.hidden ? "Запретить писать" : "Скрыть и запретить писать"}</Button>
            </>}
          </div>}
        </>}
      </div>}
    </div>
  );
}
