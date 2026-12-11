import { memo, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import {
  Activity, Archive, ArrowUpRight, BadgeCheck, Ban, Building2, CalendarClock, CheckCircle2, CircleAlert,
  ClipboardCheck, Database, Download, FileClock, FileText, Gauge, History, LayoutDashboard, Loader2,
  Award, Bold, Copy, Crown, EyeOff, Flame, Heading1, Heading2, Heading3, ImageIcon, Italic, Link2, List, ListOrdered, LockKeyhole, Medal, Newspaper, Pause, Pencil, Play, Plus, Quote, RefreshCw, RotateCcw,
  Save, Search, Send, Settings2, ShieldAlert, SlidersHorizontal, Strikethrough, Trash2, Inbox,
  Sparkles, Star, Swords, Target, Trophy, Undo2, Upload, UserCheck, Users, X,
} from "lucide-react";
import { api, uploadFile } from "@/api/mlArenaApi";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import CustomMetricDialog from "@/components/ml/CustomMetricDialog";
import DiscussionReportContext from "@/components/ml/DiscussionReportContext";
import ProfileAchievementModeration from "@/components/ml/ProfileAchievementModeration";
import AdminInquiries from "@/components/ml/AdminInquiries";
import CompetitionPublicationReadiness, { PublicationBlockers } from "@/components/ml/CompetitionPublicationReadiness";
import { publicationError, publicationReady, sourceCodePolicyPayload, sourceCodeDeadlineInput } from "@/lib/competitionPublication";
import { useToast } from "@/components/ui/use-toast";
import { cn } from "@/lib/utils";
import { downloadMetricImplementation } from "@/lib/downloadMetricImplementation";
import { CompetitionContent } from "@/components/ml/CompetitionContent";
import { COMPETITION_DESCRIPTION_MAX_LENGTH, composeCompetitionDescription, splitCompetitionDescription } from "@/lib/competitionMetricContent";
import { canChangeCompetitionTask, getCompetitionTaskPayload, getAdminCompetitionStatus, getCompetitionDeadlineTime, isPrivateLeaderboardPublished } from "@/lib/ml-arena";
import { useCompetitionClock } from "@/hooks/use-competition-clock";

const STATUS_LABELS = {
  active: "Активен", pending: "Ожидает", pending_email: "Не подтверждён", banned: "Заблокирован",
  deleted: "Удалён", suspended: "Приостановлена", archived: "В архиве", draft: "Черновик",
  moderation: "На модерации", scheduled: "Запланировано", paused: "На паузе", finalizing: "Финализация",
  completed: "Завершено", finished: "Завершено", closed: "Приём завершён", published: "Опубликовано", review: "На проверке", new: "Новая",
  in_review: "На рассмотрении", escalated: "Передана выше", resolved: "Решена", rejected: "Отклонена", failed: "Ошибка",
  disqualified: "Дисквалифицирована", scored: "Оценена", queued: "В очереди", validating: "Проверяется",
  uploaded: "Загружена", scoring: "Расчёт оценки", invalid: "Некорректный файл", cancelled: "Отменена", evaluated: "Оценена", error: "Ошибка",
  pending_tests: "Тестируется", tests_failed: "Тесты не пройдены", pending_review: "Ожидает решения",
  changes_requested: "Нужны изменения", approved: "Одобрена", disabled: "Отключена",
};

const BADGE_EDITOR_ICONS = [
  ["award", "Награда", Award], ["badge_check", "Знак", BadgeCheck], ["crown", "Корона", Crown],
  ["flame", "Серия", Flame], ["medal", "Медаль", Medal], ["sparkles", "Особое", Sparkles],
  ["star", "Звезда", Star], ["swords", "Дуэль", Swords], ["target", "Цель", Target], ["trophy", "Кубок", Trophy],
];

const BADGE_EDITOR_COLORS = [
  ["blue-500", "Синий", "bg-blue-500", "border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-300"],
  ["cyan-500", "Бирюзовый", "bg-cyan-500", "border-cyan-500/30 bg-cyan-500/10 text-cyan-600 dark:text-cyan-300"],
  ["emerald-500", "Зелёный", "bg-emerald-500", "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300"],
  ["amber-500", "Золотой", "bg-amber-500", "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-300"],
  ["orange-500", "Оранжевый", "bg-orange-500", "border-orange-500/30 bg-orange-500/10 text-orange-600 dark:text-orange-300"],
  ["rose-500", "Красный", "bg-rose-500", "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300"],
  ["violet-500", "Фиолетовый", "bg-violet-500", "border-violet-500/30 bg-violet-500/10 text-violet-600 dark:text-violet-300"],
];

const SECTIONS = [
  { id: "dashboard", label: "Обзор", icon: LayoutDashboard, permission: "admin.dashboard.read" },
  { id: "users", label: "Пользователи", icon: Users, permission: "users.read" },
  { id: "organizations", label: "Организации", icon: Building2, any: ["settings.manage", "competitions.read"] },
  { id: "competitions", label: "Соревнования", icon: Trophy, permission: "competitions.read" },
  { id: "rating", label: "Сезоны рейтинга", icon: Award, permission: "settings.manage" },
  { id: "submissions", label: "Отправки", icon: FileClock, permission: "submissions.read" },
  { id: "inquiries", label: "Обращения", icon: Inbox, permission: "inquiries.read" },
  { id: "moderation", label: "Модерация", icon: ShieldAlert, any: ["moderation.read", "metrics.read"] },
  { id: "content", label: "Блог", icon: Newspaper, permission: "content.read" },
  { id: "resources", label: "Ресурсы", icon: Database, any: ["datasets.read", "settings.manage", "subscriptions.read"] },
  { id: "audit", label: "Журнал действий", icon: History, permission: "audit.read" },
];

function listRows(response) {
  const items = Array.isArray(response) ? response : Array.isArray(response?.data) ? response.data : response?.items || response?.data?.items || [];
  return Array.isArray(items) ? items.filter((item) => item && typeof item === "object") : [];
}

function listTotal(response) {
  return response?.meta?.total ?? listRows(response).length;
}

function can(permissions, permission) {
  return permissions.has(permission) || permissions.has("*");
}

function canOpen(permissions, section) {
  if (section.permission) return can(permissions, section.permission);
  return section.any?.some((permission) => can(permissions, permission));
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("ru-RU", { dateStyle: "short", timeStyle: "short" }).format(date);
}

function apiErrorMessage(error) {
  const validationErrors = Array.isArray(error?.details?.errors) ? error.details.errors : [];
  if (!validationErrors.length) {
    const messages = {
      TASK_PURPOSE_LOCKED: "Назначение этой версии уже закреплено. Создайте новую версию задачи.",
      TASK_PURPOSE_MISMATCH: "Назначение версии не подходит для этой операции.",
      DATASET_PURPOSE_CONFLICT: "Датасет уже закреплён за другим типом использования. Выберите или создайте совместимую версию датасета.",
      TASK_ALREADY_USED_BY_COMPETITION: "Эта версия задачи уже используется другим соревнованием.",
      PARTICIPANT_BUNDLE_REQUIRED: "Для duel-версии нужен participant_bundle с доступом participant.",
      DATASET_VALIDATION_REQUIRED: "Перед использованием повторно запустите и успешно завершите проверку датасета.",
      SOURCE_CODE_POLICY_LOCKED: "Правила итогового кода уже закреплены. На этом этапе их нельзя менять.",
    };
    return messages[error?.code] || error?.message || "Не удалось сохранить данные";
  }
  return validationErrors.map((item) => {
    const field = Array.isArray(item.loc) ? item.loc.filter((part) => part !== "body").join(".") : "";
    return `${field ? `${field}: ` : ""}${item.msg || "Некорректное значение"}`;
  }).join("; ");
}

function normalizeWebsite(value) {
  const website = value.trim();
  if (!website) return null;
  return /^https?:\/\//i.test(website) ? website : `https://${website}`;
}

function displayName(item) {
  if (!item || typeof item !== "object") return "Запись без данных";
  return item.user_name || item.username || item.full_name || item.name || item.title || item.email_masked || item.email || item.id || "Запись без имени";
}

function submissionParticipant(submission) {
  if (!submission || typeof submission !== "object") return "Участник";
  const user = submission.user && typeof submission.user === "object" ? submission.user : null;
  return submission.username || submission.user_name || user?.username || user?.name || user?.full_name || submission.user_id || "Участник";
}

function Status({ value }) {
  const critical = ["banned", "failed", "rejected", "disqualified", "suspended"].includes(value);
  const positive = ["active", "published", "completed", "finished", "scored", "resolved"].includes(value);
  return <span className={`inline-flex min-h-6 items-center border px-2 py-1 text-[11px] font-semibold ${critical ? "border-destructive/25 bg-destructive/10 text-destructive" : positive ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300" : "border-border bg-secondary text-muted-foreground"}`}>{STATUS_LABELS[value] || value || "—"}</span>;
}

function ErrorState({ error, compact = false }) {
  return <div className={`border border-destructive/25 bg-destructive/5 ${compact ? "p-4" : "p-8"}`}><div className="flex items-start gap-3"><CircleAlert className="mt-0.5 shrink-0 text-destructive" size={20} /><div><p className="font-semibold">Не удалось получить данные</p><p className="mt-1 text-sm text-muted-foreground">{error?.message || "Проверьте соединение и права доступа."}</p>{error?.requestId && <p className="mt-2 font-mono text-xs text-muted-foreground">ID запроса: {error.requestId}</p>}</div></div></div>;
}

function LoadingRows() {
  return <div className="space-y-2 p-5">{[0, 1, 2, 3].map((item) => <div key={item} className="h-14 animate-pulse bg-secondary" />)}</div>;
}

function EmptyState({ icon: Icon = Database, title = "Ничего не найдено", text = "Измените фильтры или попробуйте позже." }) {
  return <div className="flex min-h-56 flex-col items-center justify-center px-6 text-center"><span className="flex h-12 w-12 items-center justify-center border border-border bg-secondary text-muted-foreground"><Icon size={22} /></span><p className="mt-4 font-semibold">{title}</p><p className="mt-1 max-w-sm text-sm text-muted-foreground">{text}</p></div>;
}

function SectionHeading({ title, description, count, action }) {
  return <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div className="min-w-0"><div className="flex min-w-0 items-start gap-3"><h2 className="min-w-0 break-words font-heading text-2xl font-extrabold sm:text-3xl">{title}</h2>{Number.isFinite(count) && <span className="mt-0.5 shrink-0 border border-border bg-secondary px-2 py-1 text-xs font-bold text-muted-foreground">{count}</span>}</div><p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{description}</p></div>{action && <div className="w-full shrink-0 sm:w-auto [&>button]:w-full sm:[&>button]:w-auto">{action}</div>}</div>;
}

function FilterSelect({ value, onChange, label, options }) {
  return <label className="relative block w-full sm:w-auto"><span className="sr-only">{label}</span><select value={value} onChange={(event) => onChange(event.target.value)} className="h-11 w-full min-w-0 appearance-none border border-border bg-card px-3 pr-9 text-sm font-medium outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/10 sm:min-w-40"><option value="all">{label}</option>{options.map(([optionValue, optionLabel]) => <option key={optionValue} value={optionValue}>{optionLabel}</option>)}</select><SlidersHorizontal size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" /></label>;
}

function SearchField({ value, onChange, placeholder }) {
  return <label className="relative block min-w-0 flex-1"><Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" /><Input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className="h-11 rounded-none bg-card pl-10" /></label>;
}

function TableShell({ children, loading, error, empty, emptyText }) {
  if (error) return <ErrorState error={error} />;
  return <div className="overflow-hidden border border-border bg-card shadow-sm">{loading ? <LoadingRows /> : empty ? <EmptyState text={emptyText} /> : <div className="admin-table-scroll overflow-x-auto" role="region" aria-label="Таблица данных" tabIndex={0}>{children}</div>}</div>;
}

function ActionMenu({ children }) {
  return <div className="flex flex-wrap items-center justify-start gap-2 sm:justify-end">{children}</div>;
}

function ActionButton({ children, onClick, tone = "default", disabled = false, title }) {
  return <button type="button" onClick={onClick} disabled={disabled} title={title} className={`inline-flex min-h-10 items-center gap-1.5 border px-3 text-xs font-semibold transition-colors disabled:pointer-events-none disabled:opacity-45 ${tone === "danger" ? "border-destructive/25 text-destructive hover:bg-destructive/10" : tone === "primary" ? "border-primary/25 text-primary hover:bg-primary/10" : "border-border text-muted-foreground hover:border-primary/25 hover:text-primary"}`}>{children}</button>;
}

function ConfirmDialog({ action, onClose, onConfirm, pending }) {
  const [reason, setReason] = useState("");
  const needsReason = action?.reason !== false;
  const valid = !needsReason || reason.trim().length >= 3;
  return <Dialog.Root open={Boolean(action)} onOpenChange={(open) => !open && !pending && onClose()}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-[100] bg-slate-950/55 backdrop-blur-sm" /><Dialog.Content className="fixed left-1/2 top-1/2 z-[101] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 border border-border bg-card p-6 shadow-2xl focus:outline-none"><div className="flex items-start justify-between gap-5"><div><Dialog.Title className="font-heading text-xl font-extrabold">{action?.title}</Dialog.Title><Dialog.Description className="mt-2 text-sm leading-6 text-muted-foreground">{action?.description}</Dialog.Description></div><button type="button" onClick={onClose} disabled={pending} className="flex h-9 w-9 shrink-0 items-center justify-center border border-border text-muted-foreground hover:text-foreground" aria-label="Закрыть"><X size={17} /></button></div>{needsReason && <label className="mt-6 block"><span className="mb-2 block text-sm font-semibold">Причина действия</span><Textarea autoFocus value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Минимум 3 символа. Причина попадёт в журнал аудита." className="min-h-28 rounded-none" /></label>}<div className="mt-6 flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose} disabled={pending}>Отмена</Button><Button type="button" variant={action?.danger ? "destructive" : "default"} disabled={!valid || pending} onClick={() => onConfirm(reason.trim())}>{pending && <Loader2 size={16} className="animate-spin" />}{action?.confirm || "Подтвердить"}</Button></div></Dialog.Content></Dialog.Portal></Dialog.Root>;
}

const DashboardSection = memo(function DashboardSection() {
  const { data, isLoading, error, refetch, isFetching } = useQuery({ queryKey: ["admin", "dashboard"], queryFn: api.admin.dashboard, staleTime: 30000 });
  const stats = [["Пользователей", data?.users_total, Users], ["Активны за 30 дней", data?.users_active_30d, Activity], ["Активных соревнований", data?.competitions_active, Trophy], ["Отправок за сутки", data?.submissions_24h, Send], ["Ошибок проверки", data?.failed_submissions_24h, CircleAlert], ["Открытых жалоб", data?.open_reports, ShieldAlert], ["Статей запланировано", data?.scheduled_posts, Newspaper]];
  return <><SectionHeading title="Состояние платформы" description="Операционные показатели и последние административные события." action={<Button variant="outline" onClick={() => refetch()} disabled={isFetching}><RefreshCw size={16} className={isFetching ? "animate-spin" : ""} /> Обновить</Button>} />{error ? <ErrorState error={error} /> : <><div className="grid gap-px border border-border bg-border sm:grid-cols-2 xl:grid-cols-4">{stats.map(([label, value, Icon]) => <div key={label} className="min-h-36 bg-card p-5"><div className="flex items-start justify-between"><span className="flex h-10 w-10 items-center justify-center bg-primary/10 text-primary"><Icon size={19} /></span><span className="text-[10px] font-bold uppercase text-muted-foreground">сейчас</span></div><p className="mt-5 font-heading text-3xl font-extrabold">{isLoading ? "—" : (value ?? 0).toLocaleString("ru-RU")}</p><p className="mt-1 text-sm text-muted-foreground">{label}</p></div>)}</div><div className="mt-6 border border-border bg-card"><div className="flex items-center justify-between border-b border-border px-5 py-4"><h3 className="font-heading font-bold">Последние действия</h3><History size={17} className="text-muted-foreground" /></div>{data?.recent_audit_events?.length ? <div className="divide-y divide-border">{data.recent_audit_events.slice(0, 8).map((event) => <div key={event.id} className="grid gap-2 px-5 py-4 text-sm sm:grid-cols-[1fr_180px]"><div><p className="font-semibold">{event.action}</p><p className="mt-1 font-mono text-xs text-muted-foreground">{event.target_type} · {event.target_id}</p></div><p className="text-muted-foreground sm:text-right">{formatDate(event.created_at)}</p></div>)}</div> : <EmptyState icon={History} title="Событий пока нет" text="Новые административные действия появятся здесь." />}</div></>}</>;
});

function UserManageDialog({ userId, permissions, onClose, onChanged }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [note, setNote] = useState("");
  const [selectedBadge, setSelectedBadge] = useState("");
  const [revokeReason, setRevokeReason] = useState("");
  const [selectedRoles, setSelectedRoles] = useState([]);
  const [planCode, setPlanCode] = useState("");
  const [subscriptionEndsAt, setSubscriptionEndsAt] = useState("");
  const detail = useQuery({ queryKey: ["admin", "user", userId], queryFn: () => api.admin.user(userId, { reveal_pii: can(permissions, "users.pii.read") }), enabled: Boolean(userId) });
  const notes = useQuery({ queryKey: ["admin", "user", userId, "notes"], queryFn: () => api.admin.userNotes(userId), enabled: Boolean(userId) });
  const badges = useQuery({ queryKey: ["admin", "badges", "catalog"], queryFn: () => api.admin.badges({ limit: 50, offset: 0 }), enabled: Boolean(userId) });
  const grants = useQuery({ queryKey: ["admin", "user", userId, "badges"], queryFn: () => api.profiles.badges(userId), enabled: Boolean(userId) });
  const roles = useQuery({ queryKey: ["admin", "roles"], queryFn: api.admin.roles, enabled: Boolean(userId) && can(permissions, "settings.manage") });
  const mutation = useMutation({
    mutationFn: async ({ type, value }) => {
      if (type === "note") return api.admin.addUserNote(userId, value);
      if (type === "grant") return api.admin.grantBadge(userId, value);
      if (type === "revoke") return api.admin.revokeBadge(userId, value, revokeReason.trim());
      if (type === "roles") return api.admin.setStaffRoles(userId, value);
      if (type === "subscription") return api.admin.createSubscription(userId, value);
      return null;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["admin", "user", userId] });
      if (["grant", "revoke"].includes(variables.type)) queryClient.invalidateQueries({ queryKey: ["admin", "user", userId, "badges"] });
      if (variables.type === "note") { setNote(""); queryClient.invalidateQueries({ queryKey: ["admin", "user", userId, "notes"] }); }
      toast({ title: "Изменения сохранены" });
      onChanged();
    },
    onError: (error) => toast({ title: "Операция отклонена", description: error.message, variant: "destructive" }),
  });
  useEffect(() => {
    const userRoles = detail.data?.roles || detail.data?.staff_roles || [];
    if (Array.isArray(userRoles)) setSelectedRoles(userRoles);
  }, [detail.data]);
  if (!userId) return null;
  const user = detail.data;
  const badgeRows = listRows(badges.data).filter((badge) => badge.status === "active");
  const grantRows = listRows(grants.data);
  const roleRows = listRows(roles.data);
  return <Dialog.Root open onOpenChange={(open) => !open && !mutation.isPending && onClose()}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm" /><Dialog.Content className="fixed left-1/2 top-1/2 z-[101] flex max-h-[94vh] w-[calc(100%-2rem)] max-w-4xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden border border-border bg-card shadow-2xl focus:outline-none"><div className="flex items-start justify-between border-b border-border p-5 md:px-6"><div><Dialog.Title className="font-heading text-2xl font-extrabold">{displayName(user || { id: userId })}</Dialog.Title><Dialog.Description className="mt-1 text-sm text-muted-foreground">{user?.email || user?.email_masked || userId}</Dialog.Description></div><button type="button" onClick={onClose} className="flex h-9 w-9 items-center justify-center border border-border"><X size={17} /></button></div><div className="min-h-0 flex-1 overflow-y-auto p-5 md:p-6">{detail.isLoading ? <LoadingRows /> : detail.error ? <ErrorState error={detail.error} /> : <div className="space-y-8">
    <section><h3 className="font-heading text-lg font-bold">Аккаунт</h3><div className="mt-4 grid gap-px bg-border sm:grid-cols-3">{[["Статус", user.status], ["Рейтинг", user.rating ?? "—"], ["Последний вход", formatDate(user.last_login_at)], ["Соревнований", user.competitions_count ?? 0], ["Отправок", user.submissions_count ?? 0], ["Дуэлей", user.duels_count ?? 0]].map(([label, value]) => <div key={label} className="bg-background p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 font-semibold">{value}</p></div>)}</div></section>
    <section><div className="flex items-center justify-between"><h3 className="font-heading text-lg font-bold">Внутренние заметки</h3><span className="text-xs text-muted-foreground">Пользователь их не видит</span></div><div className="mt-4 divide-y divide-border border border-border">{listRows(notes.data).length ? listRows(notes.data).map((entry) => <div key={entry.id} className="p-4"><p className="text-sm leading-6">{entry.note}</p><p className="mt-2 text-xs text-muted-foreground">{formatDate(entry.created_at)}</p></div>) : <p className="p-4 text-sm text-muted-foreground">Заметок пока нет.</p>}</div>{can(permissions, "users.ban") && <div className="mt-3 flex gap-2"><Input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Добавить внутреннюю заметку" className="rounded-none" /><Button onClick={() => mutation.mutate({ type: "note", value: note.trim() })} disabled={note.trim().length < 3 || mutation.isPending}>Добавить</Button></div>}</section>
    <section><h3 className="font-heading text-lg font-bold">Бейджи</h3><div className="mt-4 divide-y divide-border border border-border">{grantRows.length ? grantRows.map((grant) => <div key={grant.id || grant.badge?.id} className="flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="font-semibold">{grant.badge?.name || grant.name}</p><p className="mt-1 text-xs text-muted-foreground">{grant.badge?.code || grant.code}</p></div><div className="flex items-center gap-2"><Status value={grant.status || "active"} />{can(permissions, "settings.manage") && (grant.status || "active") === "active" && <ActionButton tone="danger" disabled={revokeReason.trim().length < 3} title="Сначала укажите причину ниже" onClick={() => mutation.mutate({ type: "revoke", value: grant.badge?.id || grant.id })}>Отозвать</ActionButton>}</div></div>) : <p className="p-4 text-sm text-muted-foreground">Активных бейджей нет.</p>}</div>{can(permissions, "settings.manage") && <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]"><select value={selectedBadge} onChange={(event) => setSelectedBadge(event.target.value)} className="h-10 border border-border bg-background px-3 text-sm"><option value="">Выберите бейдж</option>{badgeRows.map((badge) => <option key={badge.id} value={badge.id}>{badge.name}</option>)}</select><Input value={revokeReason} onChange={(event) => setRevokeReason(event.target.value)} placeholder="Причина отзыва бейджа" className="rounded-none" /><Button onClick={() => mutation.mutate({ type: "grant", value: selectedBadge })} disabled={!selectedBadge || mutation.isPending}><Award size={15} /> Выдать</Button></div>}</section>
    {can(permissions, "settings.manage") && <section><h3 className="font-heading text-lg font-bold">Роли сотрудника</h3><div className="mt-4 flex flex-wrap gap-2">{roleRows.map((role) => { const checked = selectedRoles.includes(role.code); return <button key={role.code} type="button" onClick={() => setSelectedRoles(checked ? selectedRoles.filter((item) => item !== role.code) : [...selectedRoles, role.code])} className={cn("border px-3 py-2 text-sm font-semibold", checked ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground")}>{role.name || role.code}</button>; })}</div><Button className="mt-3" onClick={() => mutation.mutate({ type: "roles", value: selectedRoles })} disabled={!selectedRoles.length || mutation.isPending}><Save size={15} /> Сохранить роли</Button></section>}
    {can(permissions, "subscriptions.write") && <section><h3 className="font-heading text-lg font-bold">Назначить подписку</h3><div className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto]"><Input value={planCode} onChange={(event) => setPlanCode(event.target.value)} placeholder="Код активного тарифа" className="rounded-none" /><Input type="datetime-local" value={subscriptionEndsAt} onChange={(event) => setSubscriptionEndsAt(event.target.value)} className="rounded-none" /><Button onClick={() => mutation.mutate({ type: "subscription", value: { plan_code: planCode, starts_at: null, ends_at: subscriptionEndsAt ? new Date(subscriptionEndsAt).toISOString() : null } })} disabled={!planCode || mutation.isPending}><Plus size={15} /> Назначить</Button></div></section>}
  </div>}</div></Dialog.Content></Dialog.Portal></Dialog.Root>;
}

function UsersSection({ permissions, requestAction }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [role, setRole] = useState("all");
  const [selectedUserId, setSelectedUserId] = useState(null);
  const queryClient = useQueryClient();
  const deferredSearch = useDeferredValue(search);
  const query = useQuery({ queryKey: ["admin", "users", deferredSearch, status, role], queryFn: () => api.admin.users({ q: deferredSearch, status, role, limit: 50, offset: 0 }), placeholderData: keepPreviousData });
  const rows = listRows(query.data);
  return <><SectionHeading title="Пользователи" description="Аккаунты, статусы проверки, заметки, роли, подписки и ручные достижения." count={listTotal(query.data)} /><div className="mb-4 flex flex-col gap-2 lg:flex-row"><SearchField value={search} onChange={setSearch} placeholder="Email, ник или имя" /><FilterSelect value={status} onChange={setStatus} label="Все статусы" options={[["active", "Активные"], ["pending_email", "Без подтверждения"], ["banned", "Заблокированные"], ["deleted", "Удалённые"]]} /><FilterSelect value={role} onChange={setRole} label="Все роли" options={[["user", "Участники"], ["organization", "Организации"], ["admin", "Администраторы"]]} /></div><TableShell loading={query.isLoading} error={query.error} empty={!rows.length}><table className="w-full min-w-[980px] text-left text-sm"><thead className="border-b border-border bg-secondary/70 text-xs uppercase text-muted-foreground"><tr><th className="px-5 py-3">Пользователь</th><th className="px-4 py-3">Роль</th><th className="px-4 py-3">Статус</th><th className="px-4 py-3">Рейтинг</th><th className="px-4 py-3">Создан</th><th className="px-5 py-3 text-right">Действия</th></tr></thead><tbody className="divide-y divide-border">{rows.map((user) => <tr key={user.id} className="transition-colors hover:bg-secondary/35"><td className="px-5 py-4"><button type="button" onClick={() => setSelectedUserId(user.id)} className="text-left hover:text-primary"><span className="block font-semibold">{displayName(user)}</span><span className="mt-1 block text-xs text-muted-foreground">{user.email_masked || user.email || user.id}</span></button></td><td className="px-4 py-4">{user.role}</td><td className="px-4 py-4"><Status value={user.status} /></td><td className="px-4 py-4 font-semibold">{user.rating ?? "—"}</td><td className="px-4 py-4 text-muted-foreground">{formatDate(user.created_at)}</td><td className="px-5 py-4"><ActionMenu><ActionButton onClick={() => setSelectedUserId(user.id)}><Settings2 size={13} /> Управлять</ActionButton>{can(permissions, "users.ban") && !user.admin_verified && <ActionButton tone="primary" onClick={() => requestAction({ title: "Подтвердить пользователя", description: `${displayName(user)} получит отметку ручной проверки. Email при этом не подтверждается.`, confirm: "Подтвердить", reason: false, run: () => api.admin.verifyUser(user.id), invalidate: ["admin", "users"] })}><UserCheck size={13} /> Проверить</ActionButton>}{can(permissions, "users.ban") && user.status === "banned" && <ActionButton onClick={() => requestAction({ title: "Снять блокировку", description: `Вернуть доступ пользователю ${displayName(user)}?`, confirm: "Разблокировать", reason: false, run: () => api.admin.unbanUser(user.id), invalidate: ["admin", "users"] })}><CheckCircle2 size={13} /> Разблокировать</ActionButton>}{can(permissions, "users.ban") && !["banned", "deleted"].includes(user.status) && user.role !== "organization" && <ActionButton tone="danger" onClick={() => requestAction({ title: "Заблокировать пользователя", description: `Все refresh-сессии ${displayName(user)} будут отозваны.`, confirm: "Заблокировать", danger: true, run: (reason) => api.admin.banUser(user.id, { reason }), invalidate: ["admin", "users"] })}><Ban size={13} /> Заблокировать</ActionButton>}</ActionMenu></td></tr>)}</tbody></table></TableShell><UserManageDialog userId={selectedUserId} permissions={permissions} onClose={() => setSelectedUserId(null)} onChanged={() => queryClient.invalidateQueries({ queryKey: ["admin", "users"] })} /></>;
}

function OrganizationEditorDialog({ item, onClose, onSaved }) {
  const creating = !item;
  const [form, setForm] = useState({ email: "", password: "", username: "", name: item?.name || "", slug: item?.slug || "", description: item?.description || "", website: item?.website || "" });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const save = async () => {
    setPending(true); setError("");
    try {
      const website = normalizeWebsite(form.website);
      const body = creating ? { ...form, website, description: form.description || null } : { name: form.name, description: form.description || null, website };
      await (creating ? api.admin.createOrganization(body) : api.admin.updateOrganization(item.id, body));
      onSaved();
    } catch (saveError) { setError(apiErrorMessage(saveError)); } finally { setPending(false); }
  };
  return <Dialog.Root open onOpenChange={(open) => !open && !pending && onClose()}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm" /><Dialog.Content className="fixed left-1/2 top-1/2 z-[101] max-h-[90vh] w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto border border-border bg-card p-6 shadow-2xl focus:outline-none"><div className="flex items-start justify-between"><div><Dialog.Title className="font-heading text-2xl font-extrabold">{creating ? "Создать организацию" : "Редактировать организацию"}</Dialog.Title><Dialog.Description className="mt-1 text-sm text-muted-foreground">{creating ? "Будет создан связанный аккаунт организации." : "Доступны публичные данные организации."}</Dialog.Description></div><button type="button" onClick={onClose} className="flex h-9 w-9 items-center justify-center border border-border"><X size={17} /></button></div><div className="mt-6 grid gap-5 sm:grid-cols-2">{creating && <><AdminField label="Email"><Input type="email" value={form.email} onChange={(event) => update("email", event.target.value)} className="rounded-none" /></AdminField><AdminField label="Пароль"><Input type="password" value={form.password} onChange={(event) => update("password", event.target.value)} className="rounded-none" /></AdminField><AdminField label="Никнейм аккаунта"><Input value={form.username} onChange={(event) => update("username", event.target.value)} className="rounded-none" /></AdminField><AdminField label="Slug"><Input value={form.slug} onChange={(event) => update("slug", event.target.value.toLowerCase())} className="rounded-none" /></AdminField></>}<AdminField label="Название" wide><Input value={form.name} onChange={(event) => update("name", event.target.value)} className="rounded-none" /></AdminField><AdminField label="Сайт" wide><Input type="url" value={form.website} onChange={(event) => update("website", event.target.value)} placeholder="https://company.ru" className="rounded-none" /></AdminField><AdminField label="Описание" wide><Textarea value={form.description} onChange={(event) => update("description", event.target.value)} className="min-h-28 rounded-none" /></AdminField></div>{error && <div className="mt-5 border border-destructive/25 bg-destructive/5 p-3 text-sm text-destructive">{error}</div>}<div className="mt-6 flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Отмена</Button><Button onClick={save} disabled={pending}>{pending ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Сохранить</Button></div></Dialog.Content></Dialog.Portal></Dialog.Root>;
}

function OrganizationsSection({ permissions, requestAction }) {
  const [editor, setEditor] = useState(undefined);
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const query = useQuery({ queryKey: ["admin", "organizations"], queryFn: () => api.admin.organizations({ limit: 50, offset: 0 }), placeholderData: keepPreviousData });
  const rows = listRows(query.data);
  const writable = can(permissions, "settings.manage") || can(permissions, "competitions.write");
  const action = (organization, type, title, description, options = {}) => requestAction({ title, description, confirm: options.confirm || title, danger: options.danger, reason: options.reason, run: (reason) => api.admin.organizationAction(organization.id, type, options.reason === false ? undefined : { reason }), invalidate: ["admin", "organizations"] });
  const saved = () => { queryClient.invalidateQueries({ queryKey: ["admin", "organizations"] }); setEditor(undefined); toast({ title: "Организация сохранена" }); };
  return <><SectionHeading title="Организации" description="Создание партнёров, верификация и управление доступом корпоративных аккаунтов." count={listTotal(query.data)} action={writable ? <Button onClick={() => setEditor(null)}><Plus size={16} /> Создать организацию</Button> : null} /><TableShell loading={query.isLoading} error={query.error} empty={!rows.length}><table className="w-full min-w-[920px] text-left text-sm"><thead className="border-b border-border bg-secondary/70 text-xs uppercase text-muted-foreground"><tr><th className="px-5 py-3">Организация</th><th className="px-4 py-3">Сайт</th><th className="px-4 py-3">Статус</th><th className="px-4 py-3">Создана</th><th className="px-5 py-3 text-right">Действия</th></tr></thead><tbody className="divide-y divide-border">{rows.map((organization) => <tr key={organization.id} className="hover:bg-secondary/35"><td className="px-5 py-4"><p className="font-semibold">{displayName(organization)}</p><p className="mt-1 text-xs text-muted-foreground">{organization.slug || organization.id}</p></td><td className="px-4 py-4">{organization.website ? <a href={organization.website} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">Открыть <ArrowUpRight size={13} /></a> : "—"}</td><td className="px-4 py-4"><Status value={organization.status} /></td><td className="px-4 py-4 text-muted-foreground">{formatDate(organization.created_at)}</td><td className="px-5 py-4"><ActionMenu>{writable && <ActionButton onClick={() => setEditor(organization)}><Pencil size={13} /> Изменить</ActionButton>}{writable && organization.status === "pending" && <ActionButton tone="primary" onClick={() => action(organization, "verify", "Подтвердить организацию", "Аккаунт организации станет активным.", { reason: false })}><BadgeCheck size={13} /> Подтвердить</ActionButton>}{writable && organization.status === "suspended" && <ActionButton onClick={() => action(organization, "restore", "Восстановить организацию", "Корпоративный аккаунт снова станет активным. Соревнования останутся на паузе.", { reason: false })}><Play size={13} /> Восстановить</ActionButton>}{writable && !["suspended", "archived"].includes(organization.status) && <ActionButton tone="danger" onClick={() => action(organization, "suspend", "Приостановить организацию", "Аккаунт будет заблокирован, а текущие соревнования поставлены на паузу.", { danger: true })}><Pause size={13} /> Приостановить</ActionButton>}{writable && organization.status !== "archived" && <ActionButton tone="danger" onClick={() => action(organization, "archive", "Архивировать организацию", "Это логически удалит связанный аккаунт и отзовёт его сессии.", { danger: true })}><Archive size={13} /> В архив</ActionButton>}</ActionMenu></td></tr>)}</tbody></table></TableShell>{editor !== undefined && <OrganizationEditorDialog item={editor} onClose={() => setEditor(undefined)} onSaved={saved} />}</>;
}

function dateTimeInput(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function competitionForm(item = {}) {
  const content = splitCompetitionDescription(item.description);
  return {
    organization_id: item.organization_id || "",
    task_version_id: item.task_version_id || "",
    slug: item.slug || "",
    title: item.title || "",
    short_description: item.short_description || "",
    description: content.description,
    metric_description: content.metricDescription,
    domain: item.domain || "",
    rated: Boolean(item.rated),
    season_id: item.season_id || "",
    access: item.access || "open",
    max_participants: item.max_participants == null ? "" : String(item.max_participants),
    starts_at: dateTimeInput(item.starts_at),
    submission_deadline: dateTimeInput(item.submission_deadline || item.deadline),
    final_results_at: dateTimeInput(item.final_results_at),
    source_code_required: item.source_code_required === true,
    source_code_deadline: sourceCodeDeadlineInput(item.source_code_deadline),
    daily_submission_limit: String(item.daily_submission_limit ?? 5),
    prize_type: item.prize_type || (Number(item.cash_prize_amount_rub || item.prize_amount) > 0 ? "cash" : item.prize_description ? "non_cash" : "none"),
    cash_prize_amount_rub: String(item.cash_prize_amount_rub ?? (Number(item.prize_amount || 0) / 100)),
    prize_description: item.prize_description || "",
    rules: item.rules || "",
    external_data_policy: item.external_data_policy || "",
    ai_tools_policy: item.ai_tools_policy || "",
    rules_version: item.rules_version || "v1",
    banner_color: item.banner_color || "#2563EB",
  };
}

function nullable(value) {
  return value === "" ? null : value;
}

function competitionPayload(form, creating, original) {
  const common = {
    ...getCompetitionTaskPayload(form.task_version_id, creating ? null : original),
    title: form.title.trim(),
    short_description: nullable(form.short_description.trim()),
    description: composeCompetitionDescription(form.description, form.metric_description),
    domain: nullable(form.domain.trim()),
    starts_at: form.starts_at ? new Date(form.starts_at).toISOString() : null,
    submission_deadline: form.submission_deadline ? new Date(form.submission_deadline).toISOString() : null,
    ...sourceCodePolicyPayload(form, creating ? null : original),
    daily_submission_limit: Number(form.daily_submission_limit),
    prize_type: form.prize_type,
    cash_prize_amount_rub: form.prize_type === "cash" ? Math.round(Number(form.cash_prize_amount_rub || 0)) : null,
    prize_description: form.prize_type === "non_cash" ? nullable(form.prize_description.trim()) : null,
    rules: nullable(form.rules.trim()),
    external_data_policy: nullable(form.external_data_policy.trim()),
    ai_tools_policy: nullable(form.ai_tools_policy.trim()),
    rules_version: form.rules_version.trim(),
    banner_color: form.banner_color,
    rated: form.rated,
    season_id: form.rated ? nullable(form.season_id) : null,
    max_participants: form.max_participants === "" ? null : Number(form.max_participants),
  };
  if (!creating) return { ...common, slug: form.slug.trim(), access: form.access };
  return {
    ...common,
    organization_id: nullable(form.organization_id),
    access: form.access,
    slug: nullable(form.slug.trim()),
  };
}

function CompetitionEditorDialog({ competitionId, creating, onClose, onSaved }) {
  const detail = useQuery({ queryKey: ["admin", "competition", competitionId], queryFn: () => api.admin.competition(competitionId), enabled: Boolean(competitionId) });
  const organizationsQuery = useQuery({ queryKey: ["admin", "competition-organization-options"], queryFn: () => api.admin.organizations({ limit: 50, offset: 0 }) });
  const tasksQuery = useQuery({ queryKey: ["admin", "competition-task-options"], queryFn: () => api.admin.tasks({ limit: 50, offset: 0 }) });
  const metricsQuery = useQuery({ queryKey: ["admin", "competition-metric-options"], queryFn: () => api.admin.metrics({ limit: 50, offset: 0 }) });
  const seasonsQuery = useQuery({ queryKey: ["rating-seasons"], queryFn: api.rating.seasons });
  const [form, setForm] = useState(() => competitionForm());
  const [error, setError] = useState("");
  const mutation = useMutation({
    mutationFn: (body) => creating ? api.admin.createCompetition(body) : api.admin.updateCompetition(competitionId, body),
    onSuccess: onSaved,
    onError: (mutationError) => setError(apiErrorMessage(mutationError)),
  });
  useEffect(() => { if (detail.data) setForm(competitionForm(detail.data)); }, [detail.data]);
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const organizations = listRows(organizationsQuery.data);
  const taskOptions = listRows(tasksQuery.data).filter((item) => {
    const version = item.current_version;
    return version?.id === form.task_version_id
      || (item.status !== "archived" && version?.exposure_status === "private" && version?.purpose === "competition");
  });
  const selectedTask = taskOptions.find((item) => item.current_version?.id === form.task_version_id);
  const taskLocked = !creating && (!detail.data || !canChangeCompetitionTask(detail.data));
  const metrics = listRows(metricsQuery.data);
  const selectedMetric = metrics.find((item) => item.current_version?.id === selectedTask?.current_version?.metric_version_id);
  const seasons = Array.isArray(seasonsQuery.data) ? seasonsQuery.data : seasonsQuery.data?.items || [];
  const requiredReady = form.title.trim().length >= 3 && form.description.trim() && form.task_version_id && form.submission_deadline && (!creating || selectedTask);
  const submit = () => {
    setError("");
    if (composeCompetitionDescription(form.description, form.metric_description).length > COMPETITION_DESCRIPTION_MAX_LENGTH) return setError("Общее описание и пояснение метрики вместе не должны превышать 30 000 символов.");
    const startsAt = form.starts_at ? new Date(form.starts_at).getTime() : null;
    const deadline = new Date(form.submission_deadline).getTime();
    if (startsAt && startsAt >= deadline) return setError("Дедлайн отправок должен быть позже начала соревнования.");
    if (Number(form.daily_submission_limit) < 0) return setError("Лимит отправок не может быть отрицательным.");
    if (form.max_participants !== "" && Number(form.max_participants) < 1) return setError("Вместимость должна быть не меньше одного участника.");
    if (form.rated && !form.season_id) return setError("Для рейтингового соревнования выберите сезон.");
    if (form.prize_type === "cash" && Number(form.cash_prize_amount_rub) < 1) return setError("Укажите денежный приз в рублях.");
    if (form.prize_type === "non_cash" && !form.prize_description.trim()) return setError("Опишите неденежные призы.");
    if (creating && !selectedTask) return setError("Выберите доступную private-версию задачи.");
    try { mutation.mutate(competitionPayload(form, creating, detail.data)); }
    catch (payloadError) { setError(apiErrorMessage(payloadError)); }
  };
  return <Dialog.Root open onOpenChange={(open) => !open && !mutation.isPending && onClose()}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm" /><Dialog.Content className="fixed left-1/2 top-1/2 z-[101] flex max-h-[94vh] w-[calc(100%-2rem)] max-w-5xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden border border-border bg-card shadow-2xl focus:outline-none"><div className="flex items-start justify-between border-b border-border p-5 md:px-7"><div><Dialog.Title className="font-heading text-2xl font-extrabold">{creating ? "Новое соревнование" : "Редактирование соревнования"}</Dialog.Title><Dialog.Description className="mt-1 text-sm text-muted-foreground">Содержимое, ресурсы, сроки и правила события.</Dialog.Description></div><button type="button" onClick={onClose} className="flex h-9 w-9 items-center justify-center border border-border"><X size={17} /></button></div><div className="min-h-0 flex-1 overflow-y-auto p-5 md:p-7">{detail.isLoading && !creating ? <LoadingRows /> : detail.error ? <ErrorState error={detail.error} /> : <div className="space-y-8">
    <section className="grid gap-6 border-b border-border pb-8 lg:grid-cols-[minmax(0,1fr)_300px]"><div><h3 className="font-heading text-lg font-bold">Карточка соревнования</h3><div className="mt-4 grid gap-4 md:grid-cols-2"><AdminField label="Название" wide><Input maxLength={200} value={form.title} onChange={(event) => update("title", event.target.value)} className="rounded-none" /></AdminField><AdminField label="Краткое описание" wide><Textarea maxLength={500} value={form.short_description} onChange={(event) => update("short_description", event.target.value)} placeholder="Коротко: задача, аудитория и результат" className="min-h-20 rounded-none" /></AdminField><AdminField label="Полное описание" wide><Textarea maxLength={30000} value={form.description} onChange={(event) => update("description", event.target.value)} className="min-h-36 rounded-none" /></AdminField><AdminField label="Тематическое направление"><Input maxLength={100} value={form.domain} onChange={(event) => update("domain", event.target.value)} placeholder="Например, рекомендательные системы" className="rounded-none" /></AdminField><AdminField label="Адрес страницы"><Input maxLength={200} value={form.slug} onChange={(event) => update("slug", event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))} placeholder="Будет создан из названия" className="rounded-none font-mono text-xs" /></AdminField></div></div><div className="self-start border border-border bg-secondary/25 p-5" style={{ borderTopColor: form.banner_color, borderTopWidth: 4 }}><div className="flex items-start justify-between gap-3"><h4 className="break-words font-heading text-xl font-extrabold leading-tight">{form.title.trim() || "Название соревнования"}</h4><span className="h-4 w-4 shrink-0 border border-border" style={{ backgroundColor: form.banner_color }} /></div><div className="mt-3 flex items-center gap-2 text-xs font-semibold text-primary"><Trophy size={15} /> {form.rated ? "Рейтинговое" : "Соревнование"}</div><p className="mt-3 break-words text-xs leading-5 text-muted-foreground">{form.short_description.trim() || "Короткое описание появится в каталоге и в шапке страницы."}</p><div className="mt-5 grid grid-cols-2 gap-3 border-t border-border pt-4 text-xs"><div><span className="text-muted-foreground">Призы</span><p className="mt-1 line-clamp-2 font-bold">{form.prize_type === "cash" ? `${Number(form.cash_prize_amount_rub || 0).toLocaleString("ru-RU")} ₽` : form.prize_type === "non_cash" ? form.prize_description || "Не указаны" : "Без призов"}</p></div><div><span className="text-muted-foreground">Лимит</span><p className="mt-1 font-bold">{form.max_participants || "Без лимита"}</p></div></div></div></section>
    <section className="border-b border-border pb-8">
      <div className="flex items-center gap-3"><span className="font-mono text-xs font-bold text-primary">02</span><h3 className="font-heading text-lg font-bold">Задача, доступ и рейтинг</h3></div>
      <p className="mt-1 text-xs leading-5 text-muted-foreground">Соревнование принимает только private-версию. Released-задачи для дуэлей здесь не показываются.</p>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <AdminField label="Организатор"><select value={form.organization_id} onChange={(event) => update("organization_id", event.target.value)} disabled={!creating} className="h-10 w-full border border-border bg-background px-3 text-sm disabled:opacity-60"><option value="">Платформа ML-Арена</option>{organizations.map((item) => <option key={item.id} value={item.id}>{item.name || item.slug || item.id}</option>)}</select></AdminField>
        <AdminField label="Private-версия задачи">
          <select value={form.task_version_id} onChange={(event) => update("task_version_id", event.target.value)} disabled={taskLocked} title={taskLocked ? "Версия задачи закреплена после публикации" : undefined} className="h-10 w-full border border-border bg-background px-3 text-sm disabled:cursor-not-allowed disabled:opacity-60">
            <option value="">Выберите задачу</option>
            {form.task_version_id && !selectedTask && <option value={form.task_version_id}>Текущая версия задачи</option>}
            {taskOptions.map((item) => <option key={item.current_version.id} value={item.current_version.id}>{item.current_version.title || item.slug} · v{item.current_version.version}</option>)}
          </select>
          {taskLocked && <span className="mt-2 block text-xs text-muted-foreground">Версия задачи закреплена после публикации.</span>}
        </AdminField>
        <AdminField label="Кто может участвовать"><AdminSelect value={form.access} onChange={(value) => update("access", value)} options={[["open", "Все пользователи"], ["invite_only", "Только по приглашению"], ["partner", "Участники партнёра"], ["premium", "Только Premium"]]} /></AdminField>
        <AdminField label="Максимум участников"><Input type="number" min="1" value={form.max_participants} onChange={(event) => update("max_participants", event.target.value)} placeholder="Без ограничения" className="rounded-none" /></AdminField>
      </div>
      <div className="mt-4 border border-border bg-secondary/20 p-4"><AdminCheckbox checked={form.rated} onChange={(value) => update("rated", value)} label="Учитывать результаты в сезонном рейтинге" />{form.rated && <div className="mt-4 max-w-md"><AdminField label="Сезон"><AdminSelect value={form.season_id} onChange={(value) => update("season_id", value)} options={[["", "Выберите сезон"], ...seasons.filter((season) => season.status !== "archived").map((season) => [season.id, season.name || season.slug])]} /></AdminField></div>}</div>
      {selectedTask ? <div className="mt-4 grid gap-px border border-border bg-border sm:grid-cols-4">{[["Тип", TASK_TYPE_OPTIONS.find(([id]) => id === selectedTask.current_version.task_type)?.[1] || selectedTask.current_version.task_type], ["Сложность", selectedTask.current_version.difficulty || "Не указана"], ["Метрика", selectedMetric?.name || selectedMetric?.code || "Не найдена"], ["Версия", `v${selectedTask.current_version.version}`]].map(([label, value]) => <div key={label} className="bg-card p-3"><p className="text-[10px] font-semibold uppercase text-muted-foreground">{label}</p><p className="mt-1 break-words text-sm font-semibold">{value}</p></div>)}</div> : !taskLocked && <p className="mt-3 border-l-2 border-primary pl-3 text-xs leading-5 text-muted-foreground">Сначала создайте задачу с назначением «Для соревнования». В список попадут только закрытые и ещё не занятые версии.</p>}
    </section>
    <section className="border-b border-border pb-8"><div className="flex items-center gap-3"><span className="font-mono text-xs font-bold text-primary">03</span><h3 className="font-heading text-lg font-bold">Расписание и лимиты</h3></div><div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4"><AdminField label="Начало"><Input type="datetime-local" value={form.starts_at} onChange={(event) => update("starts_at", event.target.value)} className="rounded-none" /></AdminField><AdminField label="Дедлайн отправок"><Input type="datetime-local" value={form.submission_deadline} onChange={(event) => update("submission_deadline", event.target.value)} className="rounded-none" /></AdminField><AdminField label="Срок загрузки итогового кода"><Input type="datetime-local" step="any" value={form.source_code_deadline} onChange={(event) => update("source_code_deadline", event.target.value)} disabled={!creating && ["finalizing", "completed", "finished", "archived"].includes(detail.data?.status)} className="rounded-none" /></AdminField><AdminField label="Отправок в день"><Input type="number" min="0" value={form.daily_submission_limit} onChange={(event) => update("daily_submission_limit", event.target.value)} className="rounded-none" /></AdminField></div></section>
    <fieldset disabled={!creating && ["finalizing", "completed", "finished", "archived"].includes(detail.data?.status)} className="border-b border-border pb-5"><AdminCheckbox checked={form.source_code_required} onChange={(value) => update("source_code_required", value)} label="Итоговый код обязателен для приватного рейтинга" /></fieldset>
    {!creating && detail.data?.final_results_at && <p className="text-sm text-muted-foreground">Дата итогов: {formatDate(detail.data.final_results_at)}. Факт публикации определяется состоянием приватного рейтинга.</p>}
    <section className="border-b border-border pb-8"><div className="flex items-center gap-3"><span className="font-mono text-xs font-bold text-primary">04</span><h3 className="font-heading text-lg font-bold">Призы и оформление</h3></div><div className="mt-4 grid gap-4 md:grid-cols-3"><AdminField label="Тип приза"><AdminSelect value={form.prize_type} onChange={(value) => update("prize_type", value)} options={[["none", "Без призов"], ["cash", "Денежный приз"], ["non_cash", "Неденежные призы"]]} /></AdminField>{form.prize_type === "cash" && <AdminField label="Общий фонд, ₽"><Input type="number" min="1" step="1" value={form.cash_prize_amount_rub} onChange={(event) => update("cash_prize_amount_rub", event.target.value)} className="rounded-none" /></AdminField>}<AdminField label="Цвет страницы"><Input type="color" value={form.banner_color} onChange={(event) => update("banner_color", event.target.value)} className="h-10 rounded-none p-1" /></AdminField>{form.prize_type === "non_cash" && <AdminField label="Описание призов" wide><Textarea maxLength={500} value={form.prize_description} onChange={(event) => update("prize_description", event.target.value)} placeholder="Например: техника, стажировка и менторская сессия для победителей" className="min-h-24 rounded-none" /></AdminField>}</div></section>
    <section><div className="flex items-center gap-3"><span className="font-mono text-xs font-bold text-primary">05</span><h3 className="font-heading text-lg font-bold">Правила и допустимые инструменты</h3></div><div className="mt-4 grid gap-4 md:grid-cols-2"><AdminField label="Правила участия" wide><Textarea maxLength={30000} value={form.rules} onChange={(event) => update("rules", event.target.value)} className="min-h-40 rounded-none" /></AdminField><AdminField label="Внешние данные"><Textarea maxLength={10000} value={form.external_data_policy} onChange={(event) => update("external_data_policy", event.target.value)} placeholder="Что разрешено загружать и использовать" className="min-h-28 rounded-none" /></AdminField><AdminField label="AI-инструменты"><Textarea maxLength={10000} value={form.ai_tools_policy} onChange={(event) => update("ai_tools_policy", event.target.value)} placeholder="Можно ли использовать LLM, AutoML и ассистентов" className="min-h-28 rounded-none" /></AdminField><AdminField label="Версия правил"><Input maxLength={40} value={form.rules_version} onChange={(event) => update("rules_version", event.target.value)} className="rounded-none" /></AdminField></div></section>
    <section className="border-t border-border pt-8">
      <h3 className="font-heading text-lg font-bold">Метрика и оценка решения</h3>
      <div className="mt-4"><AdminField label="Описание метрики"><Textarea maxLength={30000} value={form.metric_description} onChange={(event) => update("metric_description", event.target.value)} placeholder="Формула, пример расчёта, порядок усреднения и правила при равных оценках" className="min-h-44 rounded-none" /></AdminField></div>
      <p className="mt-2 text-right text-xs text-muted-foreground">{composeCompetitionDescription(form.description, form.metric_description).length.toLocaleString("ru-RU")} / 30 000</p>
      {form.metric_description.trim() && <div className="mt-5 border-t border-border pt-4"><h4 className="text-xs font-semibold text-muted-foreground">Предпросмотр</h4><CompetitionContent className="mt-3 max-w-none" outline={false} idPrefix="metric-editor-preview">{form.metric_description}</CompetitionContent></div>}
    </section>
    {error && <div className="border border-destructive/25 bg-destructive/5 p-3 text-sm text-destructive">{error}</div>}
  </div>}</div><div className="flex justify-end gap-2 border-t border-border p-5 md:px-7"><Button variant="outline" onClick={onClose}>Отмена</Button><Button onClick={submit} disabled={!requiredReady || mutation.isPending}>{mutation.isPending ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Сохранить</Button></div></Dialog.Content></Dialog.Portal></Dialog.Root>;
}

const READINESS_CHECKS = {
  content: ["Описание и правила", "Название, описание, правила и политики данных/AI заполнены.", "Заполните название, описание, правила и политики данных/AI."],
  deadline: ["Дедлайн отправок", "Дедлайн отправок ещё не наступил.", "Укажите дедлайн отправок в будущем."],
  task: ["Задача", "Версия задачи привязана к соревнованию.", "Привяжите версию задачи к соревнованию."],
  metric: ["Метрика", "Версия метрики выбрана.", "Выберите версию метрики."],
  dataset: ["Датасет", "Версия датасета выбрана.", "Выберите версию датасета."],
  dataset_validation: ["Проверка датасета", "Последняя проверка датасета пройдена.", "Успешная проверка текущего датасета отсутствует. Проверьте результат валидации."],
};

export function CompetitionReadiness({ competition, data, loading = false, error, now = Date.now() }) {
  const status = getAdminCompetitionStatus(competition, now);
  const beforeLaunch = ["draft", "moderation", "submitted_for_review", "changes_requested", "scheduled", "approved_scheduled"].includes(status);
  const deadline = getCompetitionDeadlineTime(competition);
  const deadlineExpected = ["closed", "finalizing", "completed", "finished", "archived"].includes(status) && deadline !== null && deadline <= now;
  const checks = data?.checks || [];
  const failures = checks.filter((check) => !check.passed && !(check.code === "deadline" && deadlineExpected));
  const checked = checks.length > 0 && !failures.length && (data?.ready || deadlineExpected && checks.some((check) => check.code === "deadline" && !check.passed));
  return <section>
    <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-heading text-lg font-bold">{beforeLaunch ? "Проверка перед запуском" : "Проверка конфигурации"}</h3>{data && !loading && !error && <span role="status" className={cn("border px-2 py-1 text-xs font-semibold", checked ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "border-destructive/25 bg-destructive/5 text-destructive")}>{checked ? beforeLaunch ? "Готово к запуску" : "Настройки проверены" : "Требует внимания"}</span>}</div>
    {loading ? <LoadingRows /> : error ? <ErrorState error={error} compact /> : checks.length ? <div className="mt-4 grid gap-px bg-border md:grid-cols-2">{checks.map((check) => {
      const expected = check.code === "deadline" && deadlineExpected;
      const copy = READINESS_CHECKS[check.code];
      return <div key={check.code} className="flex min-w-0 gap-3 bg-background p-4">{expected ? <CalendarClock className="shrink-0 text-muted-foreground" size={18} /> : check.passed ? <CheckCircle2 className="shrink-0 text-emerald-600 dark:text-emerald-400" size={18} /> : <CircleAlert className="shrink-0 text-destructive" size={18} />}<div className="min-w-0 break-words"><p className="font-semibold">{copy?.[0] || check.code}</p><p className="mt-1 text-sm leading-6 text-muted-foreground">{expected ? "Приём решений завершён. Истёкший дедлайн на этом этапе не является ошибкой." : copy?.[check.passed ? 1 : 2] || check.message}</p></div></div>;
    })}</div> : <p className="mt-4 text-sm text-muted-foreground">Сервер не вернул результаты проверок.</p>}
  </section>;
}

export function CompetitionFinalResults({ competition, permissions, reason, onReasonChange, onPublish, onFinalize, pending = false, now = Date.now(), publication, publicationLoading = false, publicationFailure, onRefreshPublication }) {
  const status = getAdminCompetitionStatus(competition, now);
  const deadline = getCompetitionDeadlineTime(competition);
  const canFinalize = ["active", "paused"].includes(competition.status) && deadline !== null && deadline <= now;
  if (!canFinalize && !["finalizing", "completed", "finished"].includes(status)) return null;
  const published = ["completed", "finished"].includes(status);
  const allowed = can(permissions, "leaderboards.reveal");
  const publishable = ["finalizing", "completed"].includes(competition.status);
  return <section className="border border-primary/25 bg-primary/5 p-5">
    <h3 className="font-heading text-lg font-bold">{published ? "Итоги опубликованы" : "Подведение итогов"}</h3>
    <p className="mt-2 text-sm leading-6 text-muted-foreground">{published ? "Приватный рейтинг опубликован. Результаты доступны участникам." : canFinalize ? "Приём решений завершён. Начните финализацию для проверки и публикации итогов." : "Соревнование на финальной проверке. Публикация откроет участникам приватный рейтинг и завершит соревнование."}</p>
    {!allowed ? <p className="mt-3 text-sm text-muted-foreground">Для публикации итогов нужно право leaderboards.reveal.</p> : <>
      {(publishable || canFinalize) && <><label className="mt-4 block text-sm font-medium" htmlFor="reveal-private-reason">{canFinalize ? "Основание начала финализации" : "Основание публикации итогов"}</label><Input id="reveal-private-reason" className="mt-2" value={reason} maxLength={1000} onChange={(event) => onReasonChange(event.target.value)} placeholder={canFinalize ? "Например: приём решений завершён" : "Например: проверка решений завершена"} /></>}
      {competition.status === "finalizing" && <CompetitionPublicationReadiness competition={competition} data={publication} loading={publicationLoading} error={publicationFailure} onRefresh={onRefreshPublication} />}
      <Button className="mt-4" disabled={!(publishable || canFinalize) || reason.trim().length < 3 || reason.trim().length > 1000 || pending || competition.status === "finalizing" && (publicationLoading || Boolean(publicationFailure) || !publicationReady(competition, publication))} onClick={canFinalize ? onFinalize : onPublish}>{pending ? <Loader2 size={15} className="animate-spin" /> : <Trophy size={15} />} {canFinalize ? "Начать финализацию" : published ? "Повторить публикацию" : "Опубликовать итоги"}</Button>
    </>}
  </section>;
}

export function ArchivedCompetitionResults({ competition }) {
  const query = useQuery({ queryKey: ["competition-private-availability", competition.id], queryFn: () => api.competitions.leaderboard(competition.id, { kind: "private", limit: 1, offset: 0 }), refetchInterval: 15000, refetchOnWindowFocus: "always", retry: false });
  return <section className="border-b border-border pb-5"><h3 className="font-heading text-lg font-bold">Итоги архивного соревнования</h3><p className="mt-2 text-sm text-muted-foreground">{query.isPending ? "Проверяем публикацию приватного рейтинга…" : query.isError ? "Не удалось проверить публикацию итогов." : isPrivateLeaderboardPublished(competition, query.data) ? "Итоговый приватный рейтинг опубликован." : "Приватные итоги не опубликованы. Архивирование не открывает оценки."}</p>{query.isError && <Button variant="outline" className="mt-3" onClick={() => query.refetch()}><RefreshCw size={15} />Повторить проверку</Button>}</section>;
}

function CompetitionOperationsDialog({ competition: initialCompetition, permissions, onClose, onChanged }) {
  const [reason, setReason] = useState("");
  const [finalizationReason, setFinalizationReason] = useState("");
  const [finalizationError, setFinalizationError] = useState(null);
  const [scope, setScope] = useState("competition");
  const [userId, setUserId] = useState("");
  const [datasetVersionId, setDatasetVersionId] = useState("");
  const [metricVersionId, setMetricVersionId] = useState("");
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const detail = useQuery({ queryKey: ["admin", "competition", initialCompetition.id], queryFn: () => api.admin.competition(initialCompetition.id), refetchInterval: 15000, refetchOnWindowFocus: "always" });
  const competition = detail.data || initialCompetition;
  const now = useCompetitionClock([competition]);
  const publication = useQuery({ queryKey: ["admin", "competition", competition.id, "publication-readiness"], queryFn: () => api.admin.publicationReadiness(competition.id), enabled: competition.status === "finalizing" && can(permissions, "leaderboards.reveal"), refetchInterval: 15000, refetchOnWindowFocus: "always" });
  const readiness = useQuery({ queryKey: ["admin", "competition", competition.id, "readiness"], queryFn: () => api.admin.competitionReadiness(competition.id), refetchInterval: 30000, refetchOnWindowFocus: "always" });
  const snapshots = useQuery({ queryKey: ["admin", "competition", competition.id, "snapshots"], queryFn: () => api.admin.leaderboardSnapshots(competition.id), enabled: can(permissions, "leaderboards.read") });
  const recalculations = useQuery({ queryKey: ["admin", "competition", competition.id, "recalculations"], queryFn: () => api.admin.leaderboardRecalculations(competition.id), enabled: can(permissions, "leaderboards.read") });
  const users = useQuery({ queryKey: ["admin", "competition-operation-users"], queryFn: () => api.admin.users({ status: "active", limit: 50, offset: 0 }), enabled: can(permissions, "leaderboards.recalculate") });
  const datasets = useQuery({ queryKey: ["admin", "competition-operation-datasets"], queryFn: () => api.admin.datasets({ limit: 50, offset: 0 }), enabled: can(permissions, "leaderboards.recalculate") });
  const metrics = useQuery({ queryKey: ["admin", "competition-operation-metrics"], queryFn: () => api.admin.metrics({ limit: 50, offset: 0 }), enabled: can(permissions, "leaderboards.recalculate") });
  const userOptions = listRows(users.data).map((item) => ({ id: item.id, label: displayName(item) }));
  const datasetOptions = listRows(datasets.data).filter((item) => item.status !== "archived" && item.current_version?.id).map((item) => ({ id: item.current_version.id, label: `${item.name} · версия ${item.current_version.version}` }));
  const metricOptions = listRows(metrics.data).filter((item) => item.status === "active" && item.current_version?.id).map((item) => ({ id: item.current_version.id, label: `${item.name || item.code} · версия ${item.current_version.version}` }));
  const mutation = useMutation({ mutationFn: async ({ type, kind }) => {
    if (type === "snapshot") return api.admin.createLeaderboardSnapshot(competition.id, kind);
    if (type === "recalculate") return api.admin.recalculateLeaderboard(competition.id, { scope, user_id: scope === "user" ? userId : null, reason });
    if (["finalize", "reveal"].includes(type)) {
      setFinalizationError(null);
      const explanation = finalizationReason.trim();
      if (!can(permissions, "leaderboards.reveal")) throw new Error("Недостаточно прав для подведения итогов.");
      if (explanation.length < 3 || explanation.length > 1000) throw new Error("Укажите основание длиной от 3 до 1000 символов.");
      if (type === "reveal" && competition.status === "finalizing") {
        const fresh = await api.admin.publicationReadiness(competition.id);
        queryClient.setQueryData(["admin", "competition", competition.id, "publication-readiness"], fresh);
        if (!publicationReady(competition, fresh)) throw Object.assign(new Error("Публикация пока недоступна. Проверьте блокировки."), { details: { publication_blockers: fresh?.publication_blockers } });
      }
      return type === "finalize" ? api.admin.finalizeCompetition(competition.id, explanation) : api.admin.revealPrivateLeaderboard(competition.id, explanation);
    }
    return api.admin.updateScoringConfig(competition.id, { dataset_version_id: datasetVersionId || null, metric_version_id: metricVersionId || null, reason });
  }, onSuccess: async (_data, { type }) => {
    if (["finalize", "reveal"].includes(type)) { setFinalizationReason(""); setFinalizationError(null); }
    for (const queryKey of [["admin", "competition", competition.id], ["competition", competition.id], ["competition-leaderboard", competition.id], ["competition-private-availability", competition.id], ["submissions", competition.id], ["competition-result-card", competition.id], ["passport-evidence"]]) {
      await queryClient.invalidateQueries({ queryKey });
    }
    await onChanged();
    toast({ title: type === "finalize" ? "Финализация начата" : type === "reveal" ? "Итоги опубликованы" : "Операция выполнена" });
  }, onError: (error, { type }) => {
    if (["finalize", "reveal"].includes(type)) { setFinalizationError(error); queryClient.invalidateQueries({ queryKey: ["admin", "competition", competition.id] }); }
    toast({ title: "Операция отклонена", description: ["finalize", "reveal"].includes(type) ? publicationError(error) : error.message, variant: "destructive" });
  } });
  return <Dialog.Root open onOpenChange={(open) => !open && !mutation.isPending && onClose()}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm" /><Dialog.Content className="fixed left-1/2 top-1/2 z-[101] flex max-h-[94vh] w-[calc(100%-2rem)] max-w-5xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden border border-border bg-card shadow-2xl focus:outline-none"><div className="flex items-start justify-between border-b border-border p-5 md:px-7"><div><Dialog.Title className="font-heading text-2xl font-extrabold">Готовность и рейтинг</Dialog.Title><Dialog.Description className="mt-1 text-sm text-muted-foreground">{displayName(competition)}</Dialog.Description></div><button type="button" onClick={onClose} className="flex h-9 w-9 items-center justify-center border border-border"><X size={17} /></button></div><div className="min-h-0 flex-1 overflow-y-auto p-5 md:p-7"><div className="space-y-8">
    <CompetitionFinalResults competition={competition} permissions={permissions} reason={finalizationReason} onReasonChange={setFinalizationReason} onFinalize={() => mutation.mutate({ type: "finalize" })} onPublish={() => mutation.mutate({ type: "reveal" })} pending={mutation.isPending || detail.isFetching || Boolean(detail.error)} now={now} publication={publication.data} publicationLoading={publication.isFetching} publicationFailure={publication.error} onRefreshPublication={() => publication.refetch()} />
    {competition.status === "archived" && <ArchivedCompetitionResults competition={competition} />}
    {finalizationError && <div role="alert" className="break-words text-sm text-destructive dark:text-red-400"><p>{publicationError(finalizationError)}</p><PublicationBlockers blockers={finalizationError.details?.publication_blockers} /></div>}
    {detail.error && <ErrorState error={detail.error} compact />}
    <CompetitionReadiness competition={competition} data={readiness.data} loading={readiness.isLoading} error={readiness.error} now={now} />
    {can(permissions, "leaderboards.read") && <section><h3 className="font-heading text-lg font-bold">Снимки рейтинга</h3><div className="mt-4 flex flex-wrap gap-2">{can(permissions, "leaderboards.recalculate") && <Button variant="outline" onClick={() => mutation.mutate({ type: "snapshot", kind: "public" })}><Copy size={15} /> Публичный снимок</Button>}{can(permissions, "leaderboards.private.read") && <Button variant="outline" onClick={() => mutation.mutate({ type: "snapshot", kind: "private" })}><LockKeyhole size={15} /> Приватный снимок</Button>}</div><div className="mt-4 divide-y divide-border border border-border">{listRows(snapshots.data).slice(0, 8).map((snapshot) => <div key={snapshot.id} className="flex items-center justify-between gap-3 p-3 text-sm"><div><span className="font-semibold">{snapshot.kind}</span><span className="ml-2 text-muted-foreground">{snapshot.entries_count ?? snapshot.rows_count ?? "—"} записей</span></div><span className="text-xs text-muted-foreground">{formatDate(snapshot.created_at)}</span></div>)}{!listRows(snapshots.data).length && <p className="p-4 text-sm text-muted-foreground">Снимков пока нет.</p>}</div></section>}
    {can(permissions, "leaderboards.recalculate") && <section><h3 className="font-heading text-lg font-bold">Пересчёт рейтинга</h3><div className="mt-4 grid gap-3 md:grid-cols-[180px_1fr_1fr_auto]"><select value={scope} onChange={(event) => setScope(event.target.value)} className="h-10 border border-border bg-background px-3 text-sm"><option value="competition">Всё соревнование</option><option value="user">Один участник</option></select>{scope === "user" ? <select value={userId} onChange={(event) => setUserId(event.target.value)} className="h-10 border border-border bg-background px-3 text-sm"><option value="">Выберите участника</option>{userOptions.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select> : <div />}<Input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Причина пересчёта" className="rounded-none" /><Button onClick={() => mutation.mutate({ type: "recalculate" })} disabled={reason.trim().length < 3 || (scope === "user" && !userId)}><RefreshCw size={15} /> Пересчитать</Button></div><div className="mt-4 divide-y divide-border border border-border">{listRows(recalculations.data).slice(0, 6).map((job) => <div key={job.id} className="flex items-center justify-between gap-3 p-3 text-sm"><div><Status value={job.status} /><span className="ml-2">{job.reason}</span></div><span className="text-xs text-muted-foreground">{formatDate(job.created_at)}</span></div>)}</div></section>}
    {can(permissions, "leaderboards.recalculate") && <section><h3 className="font-heading text-lg font-bold">Аварийная замена оценки</h3><p className="mt-1 text-sm text-muted-foreground">Доступна только во время паузы или при подведении итогов. После замены рейтинг обновится автоматически.</p><div className="mt-4 grid gap-3 md:grid-cols-[1fr_1fr_1fr_auto]"><select value={datasetVersionId} onChange={(event) => setDatasetVersionId(event.target.value)} className="h-10 border border-border bg-background px-3 text-sm"><option value="">Выберите версию датасета</option>{datasetOptions.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select><select value={metricVersionId} onChange={(event) => setMetricVersionId(event.target.value)} className="h-10 border border-border bg-background px-3 text-sm"><option value="">Оставить текущую метрику</option>{metricOptions.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select><Input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Причина замены" className="rounded-none" /><Button variant="outline" onClick={() => mutation.mutate({ type: "scoring" })} disabled={!datasetVersionId || reason.trim().length < 3}><Settings2 size={15} /> Заменить</Button></div></section>}
  </div></div></Dialog.Content></Dialog.Portal></Dialog.Root>;
}

function CompetitionsSectionLegacy({ permissions, requestAction }) {
  const [status, setStatus] = useState("all");
  const query = useQuery({ queryKey: ["admin", "competitions", status], queryFn: () => api.admin.competitions({ status, limit: 50, offset: 0 }), placeholderData: keepPreviousData });
  const rows = listRows(query.data);
  const execute = (competition, type, title, description, options = {}) => requestAction({ title, description, confirm: title, danger: options.danger, reason: options.reason ?? false, run: (reason) => api.admin.competitionAction(competition.id, type, options.reason ? { reason } : undefined), invalidate: ["admin", "competitions"] });
  return <><SectionHeading title="Соревнования" description="Публикация, пауза и управление этапами соревнований." count={listTotal(query.data)} /><div className="mb-4 flex justify-end"><FilterSelect value={status} onChange={setStatus} label="Все статусы" options={[["draft", "Черновики"], ["moderation", "На модерации"], ["scheduled", "Запланированные"], ["active", "Активные"], ["paused", "На паузе"], ["completed", "Завершённые"]]} /></div><TableShell loading={query.isLoading} error={query.error} empty={!rows.length}><table className="w-full min-w-[980px] text-left text-sm"><thead className="border-b border-border bg-secondary/70 text-xs uppercase text-muted-foreground"><tr><th className="px-5 py-3">Соревнование</th><th className="px-4 py-3">Организатор</th><th className="px-4 py-3">Статус</th><th className="px-4 py-3">Дедлайн</th><th className="px-4 py-3">Участники</th><th className="px-5 py-3 text-right">Действия</th></tr></thead><tbody className="divide-y divide-border">{rows.map((competition) => <tr key={competition.id} className="hover:bg-secondary/35"><td className="px-5 py-4"><p className="font-semibold">{displayName(competition)}</p><p className="mt-1 font-mono text-xs text-muted-foreground">{competition.slug || competition.id}</p></td><td className="px-4 py-4">{competition.organization_name || competition.company_name || "ML-Арена"}</td><td className="px-4 py-4"><Status value={competition.status} /></td><td className="px-4 py-4 text-muted-foreground">{formatDate(competition.deadline)}</td><td className="px-4 py-4 font-semibold">{competition.participants_count ?? 0}</td><td className="px-5 py-4"><ActionMenu>{["draft", "moderation", "scheduled"].includes(competition.status) && can(permissions, "competitions.publish") && <ActionButton tone="primary" onClick={() => execute(competition, "publish", "Опубликовать соревнование", "Проверьте датасет, метрику, правила и дедлайн перед публикацией.")}><Play size={13} /> Опубликовать</ActionButton>}{competition.status === "active" && can(permissions, "competitions.pause") && <ActionButton onClick={() => execute(competition, "pause", "Поставить на паузу", "Приём новых решений будет временно остановлен.", { reason: true })}><Pause size={13} /> Пауза</ActionButton>}{competition.status === "paused" && can(permissions, "competitions.pause") && <ActionButton tone="primary" onClick={() => execute(competition, "resume", "Возобновить соревнование", "Проверьте дедлайн перед возобновлением.")}><Play size={13} /> Возобновить</ActionButton>}{competition.status !== "archived" && can(permissions, "competitions.archive") && <ActionButton tone="danger" onClick={() => execute(competition, "archive", "Архивировать соревнование", "Событие исчезнет из активных списков.", { reason: true, danger: true })}><Archive size={13} /></ActionButton>}</ActionMenu></td></tr>)}</tbody></table></TableShell></>;
}

export function CompetitionsSection({ permissions, requestAction }) {
  const [status, setStatus] = useState("all");
  const [editor, setEditor] = useState(null);
  const [operations, setOperations] = useState(null);
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const query = useQuery({ queryKey: ["admin", "competitions", status], queryFn: () => api.admin.competitions({ status, limit: 50, offset: 0 }), placeholderData: keepPreviousData, refetchInterval: 30000, refetchOnWindowFocus: "always" });
  const rows = listRows(query.data);
  const now = useCompetitionClock(rows);
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["admin", "competitions"] });
  const execute = (competition, type, title, description, options = {}) => requestAction({
    title,
    description,
    confirm: title,
    danger: options.danger,
    reason: options.reason ?? false,
    run: (reason) => {
      if (type === "pause" && getAdminCompetitionStatus(competition) === "closed") throw new Error("Дедлайн истёк: приём решений уже завершён.");
      return type === "archive" ? api.admin.archiveCompetition(competition.id) : api.admin.competitionAction(competition.id, type, options.reason ? { reason } : undefined);
    },
    invalidate: ["admin", "competitions"],
  });
  const duplicate = useMutation({
    mutationFn: (id) => api.admin.duplicateCompetition(id),
    onSuccess: () => { invalidate(); toast({ title: "Создана копия-черновик", description: "Обязательно проверьте даты перед публикацией." }); },
    onError: (error) => toast({ title: "Не удалось создать копию", description: error.message, variant: "destructive" }),
  });
  const closeEditor = () => setEditor(null);
  const saved = () => { invalidate(); closeEditor(); toast({ title: "Соревнование сохранено" }); };
  return <>
    <SectionHeading title="Соревнования" description="Полный цикл события: черновик, ресурсы, проверка готовности, публикация и финальный рейтинг." count={listTotal(query.data)} action={can(permissions, "competitions.write") ? <Button onClick={() => setEditor({ creating: true })}><Plus size={16} /> Создать соревнование</Button> : null} />
    <div className="mb-4 flex justify-end"><FilterSelect value={status} onChange={setStatus} label="Все статусы" options={[["draft", "Черновики"], ["moderation", "На модерации"], ["scheduled", "Запланированные"], ["active", "Активные"], ["paused", "На паузе"], ["finalizing", "Финализация"], ["completed", "Завершённые"], ["archived", "Архив"]]} /></div>
    <TableShell loading={query.isLoading} error={query.error} empty={!rows.length}><table className="w-full min-w-[1080px] text-left text-sm"><thead className="border-b border-border bg-secondary/70 text-xs uppercase text-muted-foreground"><tr><th className="px-5 py-3">Соревнование</th><th className="px-4 py-3">Организатор</th><th className="px-4 py-3">Статус</th><th className="px-4 py-3">Дедлайн</th><th className="px-4 py-3">Участники</th><th className="px-5 py-3 text-right">Действия</th></tr></thead><tbody className="divide-y divide-border">{rows.map((competition) => <tr key={competition.id} className="hover:bg-secondary/35"><td className="px-5 py-4"><p className="font-semibold">{displayName(competition)}</p><p className="mt-1 font-mono text-xs text-muted-foreground">{competition.slug || competition.id}</p></td><td className="px-4 py-4">{competition.organization_name || competition.company_name || "ML-Арена"}</td><td className="px-4 py-4"><Status value={getAdminCompetitionStatus(competition, now)} />{getAdminCompetitionStatus(competition, now) === "closed" && <p className="mt-1 text-xs text-muted-foreground">Ожидаются итоги</p>}</td><td className="px-4 py-4 text-muted-foreground">{formatDate(competition.submission_deadline || competition.deadline)}</td><td className="px-4 py-4 font-semibold">{competition.participants_count ?? 0}</td><td className="px-5 py-4"><ActionMenu>
      {can(permissions, "competitions.read") && <ActionButton onClick={() => setOperations(competition)}><Gauge size={13} /> Готовность и рейтинг</ActionButton>}
      {can(permissions, "competitions.read") && can(permissions, "leaderboards.reveal") && (["closed", "finalizing"].includes(getAdminCompetitionStatus(competition, now)) || competition.status === "paused" && getCompetitionDeadlineTime(competition) !== null && getCompetitionDeadlineTime(competition) <= now) && <ActionButton tone="primary" onClick={() => setOperations(competition)}><Trophy size={13} /> Подвести итоги</ActionButton>}
      {can(permissions, "competitions.write") && <ActionButton onClick={() => setEditor({ creating: false, id: competition.id })}><Pencil size={13} /> Изменить</ActionButton>}
      {can(permissions, "competitions.write") && <ActionButton onClick={() => duplicate.mutate(competition.id)} disabled={duplicate.isPending}><Copy size={13} /> Создать копию</ActionButton>}
      {competition.origin === "community" && ["submitted_for_review", "moderation"].includes(competition.status) && can(permissions, "competitions.publish") && <ActionButton tone="primary" onClick={() => requestAction({ title: "Одобрить соревнование сообщества", description: "Проверьте датасет, скрытые ответы и настройки доступа перед одобрением.", confirm: "Одобрить", reason: true, run: (reason) => api.admin.moderateCommunityCompetition(competition.id, { decision: "approve", reason }), invalidate: ["admin", "competitions"] })}><CheckCircle2 size={13} /> Одобрить community</ActionButton>}
      {competition.origin === "community" && ["submitted_for_review", "moderation"].includes(competition.status) && can(permissions, "competitions.publish") && <ActionButton onClick={() => requestAction({ title: "Вернуть на доработку", description: "Автор увидит причину и сможет изменить черновик.", confirm: "Вернуть", reason: true, run: (reason) => api.admin.moderateCommunityCompetition(competition.id, { decision: "request_changes", reason }), invalidate: ["admin", "competitions"] })}><Undo2 size={13} /> На доработку</ActionButton>}
      {competition.origin === "community" && ["submitted_for_review", "moderation"].includes(competition.status) && can(permissions, "competitions.publish") && <ActionButton tone="danger" onClick={() => requestAction({ title: "Отклонить соревнование сообщества", description: "Заявка будет отклонена с обязательной причиной.", confirm: "Отклонить", danger: true, reason: true, run: (reason) => api.admin.moderateCommunityCompetition(competition.id, { decision: "reject", reason }), invalidate: ["admin", "competitions"] })}><Ban size={13} /> Отклонить</ActionButton>}
      {["draft", "moderation", "scheduled"].includes(competition.status) && can(permissions, "competitions.publish") && <ActionButton tone="primary" onClick={() => execute(competition, "publish", "Опубликовать соревнование", "Проверьте датасет, метрику, правила, настройки доступа и дедлайн.")}><Play size={13} /> Опубликовать</ActionButton>}
      {["moderation", "scheduled", "active", "finalizing"].includes(getAdminCompetitionStatus(competition, now)) && can(permissions, "competitions.pause") && <ActionButton onClick={() => execute(competition, "pause", "Поставить на паузу", "Приём новых решений будет временно остановлен.", { reason: true })}><Pause size={13} /> Пауза</ActionButton>}
      {competition.status === "paused" && can(permissions, "competitions.pause") && <ActionButton tone="primary" onClick={() => execute(competition, "resume", "Возобновить соревнование", "Проверьте дедлайн и готовность организатора.")}><Play size={13} /> Возобновить</ActionButton>}
      {competition.status !== "archived" && can(permissions, "competitions.archive") && <ActionButton tone="danger" onClick={() => execute(competition, "archive", "Архивировать соревнование", "Событие исчезнет из активных списков, но данные и рейтинг сохранятся.", { danger: true })}><Archive size={13} /> В архив</ActionButton>}
    </ActionMenu></td></tr>)}</tbody></table></TableShell>
    {editor && <CompetitionEditorDialog creating={editor.creating} competitionId={editor.id} onClose={closeEditor} onSaved={saved} />}
    {operations && <CompetitionOperationsDialog competition={operations} permissions={permissions} onClose={() => setOperations(null)} onChanged={invalidate} />}
  </>;
}

export function SubmissionDetailContent({ detail }) {
  const payload = detail && typeof detail === "object" ? detail : {};
  const submission = payload.submission && typeof payload.submission === "object" && !Array.isArray(payload.submission) ? payload.submission : payload;
  const history = Array.isArray(payload.history) ? payload.history : Array.isArray(submission.history) ? submission.history : [];
  const fields = [
    ["Участник", submissionParticipant({ ...submission, user_name: payload.user_name ?? submission.user_name })],
    ["Соревнование", payload.competition_title ?? submission.competition_title ?? submission.competition_id],
    ["Статус", STATUS_LABELS[submission.status] || submission.status],
    ["Публичный результат", submission.public_score ?? submission.score],
    ["Приватный результат", submission.private_score],
    ["Создана", formatDate(submission.created_at || submission.created_date)],
  ];
  return <div className="mt-6 space-y-7">
    <div className="grid gap-px bg-border sm:grid-cols-3">{fields.map(([label, value]) => <div key={label} className="min-w-0 bg-background p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 break-words font-semibold">{value ?? "—"}</p></div>)}</div>
    {(submission.error_message || submission.error_code) && <div className="border border-destructive/25 bg-destructive/5 p-4 text-sm text-destructive">{submission.error_message && <p>{submission.error_message}</p>}{submission.error_code && <p className="mt-1 break-all font-mono text-xs">{submission.error_code}</p>}</div>}
    <section><h3 className="font-heading text-lg font-bold">Переходы статуса</h3>
      <div className="mt-4 divide-y divide-border border border-border">{history.map((event, index) => <div key={event.id || index} className="grid gap-2 p-4 sm:grid-cols-[150px_1fr_auto]">
        <p className="font-semibold">{STATUS_LABELS[event.from_status] || event.from_status || "Создана"} → {STATUS_LABELS[event.to_status] || event.to_status}</p>
        <div className="min-w-0 break-words"><p className="text-sm">{event.reason || "Без комментария"}</p>{event.error_code && <p className="mt-1 break-all font-mono text-xs text-destructive">{event.error_code}</p>}</div>
        <p className="text-xs text-muted-foreground">{event.actor_type} · {formatDate(event.created_at)}</p>
      </div>)}{!history.length && <p className="p-4 text-sm text-muted-foreground">История пуста.</p>}</div>
    </section>
  </div>;
}

function SubmissionDetailDialog({ submissionId, onClose }) {
  const query = useQuery({ queryKey: ["admin", "submission", submissionId], queryFn: () => api.admin.submission(submissionId), enabled: Boolean(submissionId) });
  return <Dialog.Root open={Boolean(submissionId)} onOpenChange={(open) => !open && onClose()}><Dialog.Portal>
    <Dialog.Overlay className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm" />
    <Dialog.Content className="fixed left-1/2 top-1/2 z-[101] max-h-[92vh] w-[calc(100%-2rem)] max-w-3xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto border border-border bg-card p-6 shadow-2xl focus:outline-none">
      <div className="flex items-start justify-between gap-4"><div className="min-w-0"><Dialog.Title className="font-heading text-2xl font-extrabold">История отправки</Dialog.Title><Dialog.Description className="mt-1 break-all font-mono text-xs text-muted-foreground">{submissionId}</Dialog.Description></div><button type="button" onClick={onClose} aria-label="Закрыть историю отправки" className="flex h-9 w-9 shrink-0 items-center justify-center border border-border"><X size={17} /></button></div>
      {query.isLoading ? <LoadingRows /> : query.error ? <div className="mt-5"><ErrorState error={query.error} /></div> : <SubmissionDetailContent detail={query.data} />}
    </Dialog.Content>
  </Dialog.Portal></Dialog.Root>;
}

function SubmissionsSectionLegacy({ permissions, requestAction }) {
  const [status, setStatus] = useState("all");
  const query = useQuery({ queryKey: ["admin", "submissions", status], queryFn: () => api.admin.submissions({ status, limit: 50, offset: 0 }), placeholderData: keepPreviousData });
  const rows = listRows(query.data);
  const execute = (submission, type, title, danger = false) => requestAction({ title, description: `Отправка ${submission.id}. Действие и причина сохранятся в истории.`, confirm: title, danger, run: (reason) => api.admin.submissionAction(submission.id, type, reason), invalidate: ["admin", "submissions"] });
  return <><SectionHeading title="Отправки решений" description="Очередь проверки, повторные запуски и дисквалификации без физического удаления результатов." count={listTotal(query.data)} /><div className="mb-4 flex justify-end"><FilterSelect value={status} onChange={setStatus} label="Все статусы" options={[["queued", "В очереди"], ["validating", "Проверяются"], ["scored", "Оценены"], ["failed", "С ошибкой"], ["rejected", "Отклонены"], ["disqualified", "Дисквалифицированы"]]} /></div><TableShell loading={query.isLoading} error={query.error} empty={!rows.length}><table className="w-full min-w-[980px] text-left text-sm"><thead className="border-b border-border bg-secondary/70 text-xs uppercase text-muted-foreground"><tr><th className="px-5 py-3">ID / участник</th><th className="px-4 py-3">Соревнование</th><th className="px-4 py-3">Статус</th><th className="px-4 py-3">Результат</th><th className="px-4 py-3">Время</th><th className="px-5 py-3 text-right">Действия</th></tr></thead><tbody className="divide-y divide-border">{rows.map((submission) => <tr key={submission.id} className="hover:bg-secondary/35"><td className="px-5 py-4"><p className="font-semibold">{submissionParticipant(submission)}</p><p className="mt-1 font-mono text-xs text-muted-foreground">{submission.id}</p></td><td className="px-4 py-4">{submission.competition_title || submission.competition_id || "—"}</td><td className="px-4 py-4"><Status value={submission.status} /></td><td className="px-4 py-4 font-semibold">{submission.public_score ?? submission.score ?? "—"}</td><td className="px-4 py-4 text-muted-foreground">{formatDate(submission.created_at)}</td><td className="px-5 py-4"><ActionMenu>{["failed", "rejected", "cancelled"].includes(submission.status) && can(permissions, "submissions.retry") && <ActionButton tone="primary" onClick={() => execute(submission, "retry", "Повторить проверку")}><RefreshCw size={13} /> Повторить</ActionButton>}{["uploaded", "validating", "queued", "pending"].includes(submission.status) && can(permissions, "submissions.retry") && <ActionButton onClick={() => execute(submission, "cancel", "Отменить отправку")}><X size={13} /> Отменить</ActionButton>}{submission.status !== "disqualified" && can(permissions, "submissions.disqualify") && <ActionButton tone="danger" onClick={() => execute(submission, "disqualify", "Дисквалифицировать", true)}><Ban size={13} /> Исключить</ActionButton>}</ActionMenu></td></tr>)}</tbody></table></TableShell></>;
}

function SubmissionsSection({ permissions, requestAction }) {
  const [status, setStatus] = useState("all");
  const [competitionId, setCompetitionId] = useState("");
  const [userId, setUserId] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const deferredCompetition = useDeferredValue(competitionId);
  const deferredUser = useDeferredValue(userId);
  const query = useQuery({ queryKey: ["admin", "submissions", status, deferredCompetition, deferredUser], queryFn: () => api.admin.submissions({ status, competition_id: deferredCompetition, user_id: deferredUser, limit: 50, offset: 0 }), placeholderData: keepPreviousData });
  const rows = listRows(query.data);
  const execute = (submission, type, title, danger = false) => requestAction({ title, description: `Отправка ${submission.id}. Действие и причина сохранятся в истории.`, confirm: title, danger, run: (reason) => api.admin.submissionAction(submission.id, type, reason), invalidate: ["admin", "submissions"] });
  return <><SectionHeading title="Отправки решений" description="Фильтрация, полная история обработки, повторные запуски и дисквалификации." count={listTotal(query.data)} /><div className="mb-4 grid gap-2 lg:grid-cols-[1fr_1fr_auto]"><SearchField value={competitionId} onChange={setCompetitionId} placeholder="ID соревнования" /><SearchField value={userId} onChange={setUserId} placeholder="ID участника" /><FilterSelect value={status} onChange={setStatus} label="Все статусы" options={[["queued", "В очереди"], ["validating", "Проверяются"], ["scored", "Оценены"], ["failed", "С ошибкой"], ["rejected", "Отклонены"], ["cancelled", "Отменены"], ["disqualified", "Дисквалифицированы"]]} /></div><TableShell loading={query.isLoading} error={query.error} empty={!rows.length}><table className="w-full min-w-[980px] text-left text-sm"><thead className="border-b border-border bg-secondary/70 text-xs uppercase text-muted-foreground"><tr><th className="px-5 py-3">ID / участник</th><th className="px-4 py-3">Соревнование</th><th className="px-4 py-3">Статус</th><th className="px-4 py-3">Результат</th><th className="px-4 py-3">Время</th><th className="px-5 py-3 text-right">Действия</th></tr></thead><tbody className="divide-y divide-border">{rows.map((submission) => <tr key={submission.id} className="hover:bg-secondary/35"><td className="px-5 py-4"><button type="button" onClick={() => setSelectedId(submission.id)} className="text-left hover:text-primary"><span className="block font-semibold">{submissionParticipant(submission)}</span><span className="mt-1 block font-mono text-xs text-muted-foreground">{submission.id}</span></button></td><td className="px-4 py-4">{submission.competition_title || submission.competition_id || "—"}</td><td className="px-4 py-4"><Status value={submission.status} /></td><td className="px-4 py-4 font-semibold">{submission.public_score ?? submission.score ?? "—"}</td><td className="px-4 py-4 text-muted-foreground">{formatDate(submission.created_at)}</td><td className="px-5 py-4"><ActionMenu><ActionButton onClick={() => setSelectedId(submission.id)}><History size={13} /> История</ActionButton>{["failed", "rejected", "cancelled"].includes(submission.status) && can(permissions, "submissions.retry") && <ActionButton tone="primary" onClick={() => execute(submission, "retry", "Повторить проверку")}><RefreshCw size={13} /> Повторить</ActionButton>}{["uploaded", "validating", "queued", "pending"].includes(submission.status) && can(permissions, "submissions.retry") && <ActionButton onClick={() => execute(submission, "cancel", "Отменить отправку")}><X size={13} /> Отменить</ActionButton>}{submission.status !== "disqualified" && can(permissions, "submissions.disqualify") && <ActionButton tone="danger" onClick={() => execute(submission, "disqualify", "Дисквалифицировать", true)}><Ban size={13} /> Исключить</ActionButton>}</ActionMenu></td></tr>)}</tbody></table></TableShell><SubmissionDetailDialog submissionId={selectedId} onClose={() => setSelectedId(null)} /></>;
}

function CustomMetricModeration({ permissions, requestAction }) {
  const [selected, setSelected] = useState(null);
  const query = useQuery({ queryKey: ["admin", "metric-reviews"], queryFn: api.admin.pendingMetricReviews });
  const rows = listRows(query.data);
  const version = selected?.version;
  const runs = useQuery({ queryKey: ["admin", "metric-validation-runs", version?.id], queryFn: () => api.admin.metricValidationRuns(version.id), enabled: Boolean(version?.id) });
  const openSource = async () => {
    const source = await api.admin.metricVersionSource(version.id);
    const url = source.url || source.download_url || source.signed_url;
    if (url) window.open(url, "_blank", "noopener,noreferrer");
  };
  const action = (entry, type, title, permission, danger = false) => {
    if (!can(permissions, permission)) return;
    requestAction({ title, description: `${entry.metric?.name || entry.metric?.code || "Custom-метрика"} · версия ${entry.version?.version || "—"}. Комментарий сохранится в истории.`, confirm: title, danger, reason: true, run: (comment) => api.admin.metricVersionAction(entry.version.id, type, comment), invalidate: ["admin", "metric-reviews"] });
  };
  if (!can(permissions, "metrics.read")) return null;
  return <section className="mb-8"><SectionHeading title="Custom-метрики" description="Кандидатные версии организаций: sandbox-тесты, исходный код и решение модератора." count={listTotal(query.data)} /><TableShell loading={query.isLoading} error={query.error} empty={!rows.length}><div className="divide-y divide-border">{rows.map((entry) => <article key={entry.version?.id || entry.id} className="grid gap-4 p-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center"><div><div className="flex flex-wrap items-center gap-2"><Status value={entry.version?.moderation_status} /><span className="border border-border px-2 py-1 text-[10px] font-semibold">{entry.version?.input_contract}</span><span className="text-xs text-muted-foreground">v{entry.version?.version}</span></div><h3 className="mt-3 font-semibold">{entry.metric?.name || entry.metric?.code}</h3><p className="mt-1 font-mono text-xs text-muted-foreground">{entry.metric?.code} · {entry.metric?.owner_organization_id || "организация"}</p></div><ActionMenu><ActionButton onClick={() => setSelected(entry)}><History size={13} /> Проверки</ActionButton><ActionButton onClick={async () => { setSelected(entry); const source = await api.admin.metricVersionSource(entry.version.id); const url = source.url || source.download_url || source.signed_url; if (url) window.open(url, "_blank", "noopener,noreferrer"); }}><FileText size={13} /> Исходник</ActionButton>{can(permissions, "metrics.review") && <ActionButton onClick={() => requestAction({ title: "Повторить sandbox-тест", description: entry.metric?.name || entry.metric?.code, confirm: "Запустить тест", reason: false, run: () => api.admin.testMetricVersion(entry.version.id), invalidate: ["admin", "metric-reviews"] })}><RefreshCw size={13} /> Тест</ActionButton>}{entry.version?.moderation_status === "pending_review" && can(permissions, "metrics.review") && <><ActionButton tone="primary" onClick={() => action(entry, "approve", "Одобрить метрику", "metrics.review")}><CheckCircle2 size={13} /> Одобрить</ActionButton><ActionButton onClick={() => action(entry, "request-changes", "Запросить изменения", "metrics.review")}><CircleAlert size={13} /> На доработку</ActionButton><ActionButton tone="danger" onClick={() => action(entry, "reject", "Отклонить метрику", "metrics.review", true)}><X size={13} /> Отклонить</ActionButton></>}</ActionMenu></article>)}</div></TableShell>{selected && <Dialog.Root open onOpenChange={(open) => !open && setSelected(null)}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm" /><Dialog.Content className="fixed left-1/2 top-1/2 z-[101] max-h-[86vh] w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto border border-border bg-card p-6 shadow-2xl"><div className="flex items-start justify-between gap-4"><div><Dialog.Title className="font-heading text-xl font-bold">История проверок</Dialog.Title><Dialog.Description className="mt-1 text-sm text-muted-foreground">{selected.metric?.name} · версия {version?.version}</Dialog.Description></div><button type="button" onClick={() => setSelected(null)} className="flex h-9 w-9 items-center justify-center border border-border"><X size={16} /></button></div><div className="mt-5 flex gap-2"><Button variant="outline" size="sm" onClick={openSource}><FileText size={14} /> Открыть исходник</Button></div><div className="mt-5 divide-y divide-border border border-border">{runs.isLoading ? <LoadingRows /> : listRows(runs.data).length ? listRows(runs.data).map((run) => <div key={run.id} className="p-4"><div className="flex items-center justify-between gap-3"><Status value={run.status} /><span className="text-xs text-muted-foreground">{formatDate(run.created_at)}</span></div>{run.error_message && <p className="mt-2 text-sm text-destructive">{run.error_message}</p>}{run.details && <pre className="mt-3 max-h-48 overflow-auto bg-secondary/50 p-3 text-xs">{JSON.stringify(run.details, null, 2)}</pre>}</div>) : <p className="p-5 text-sm text-muted-foreground">Запуски проверки пока не появились.</p>}</div></Dialog.Content></Dialog.Portal></Dialog.Root>}</section>;
}

const DISCUSSION_REPORT_TYPE = "competition_discussion_post";
const REPORT_PAGE_SIZE = 50;

function ModerationSection({ permissions, requestAction }) {
  const [status, setStatus] = useState("new");
  const [type, setType] = useState("all");
  const [offset, setOffset] = useState(0);
  const query = useQuery({
    queryKey: ["admin", "moderation", "queue", status, type, offset],
    queryFn: () => api.admin.moderationReports({ status, object_type: type, limit: REPORT_PAGE_SIZE, offset }),
    enabled: can(permissions, "moderation.read"),
  });
  const rows = listRows(query.data);
  const total = listTotal(query.data);
  const decide = (report, action, title, description = "Решение попадёт в журнал аудита.", danger = false, details = {}) => requestAction({
    title, description, confirm: title, danger,
    run: (reason) => api.admin.decideModerationReport(report.id, { action, reason, ...details }),
    invalidate: ["admin", "moderation"],
  });

  return <>
    {can(permissions, "moderation.read") && <section className="mb-8">
      <SectionHeading title="Очередь жалоб" count={total} />
      <div className="mb-4 flex flex-wrap justify-end gap-2">
        <FilterSelect value={type} onChange={(value) => { setType(value); setOffset(0); }} label="Все типы" options={[
          [DISCUSSION_REPORT_TYPE, "Обсуждения соревнований"], ["blog_comment", "Комментарии блога"], ["user", "Пользователи"], ["submission", "Решения"], ["competition", "Соревнования"],
        ]} />
        <FilterSelect value={status} onChange={(value) => { setStatus(value); setOffset(0); }} label="Все статусы" options={[
          ["new", "Новые"], ["in_review", "На рассмотрении"], ["escalated", "Переданные выше"], ["resolved", "Решённые"], ["rejected", "Отклонённые"],
        ]} />
      </div>
      <TableShell loading={query.isLoading} error={query.error} empty={!rows.length}>
        <div className="divide-y divide-border">
          {rows.map((report) => {
            const discussion = report.object_type === DISCUSSION_REPORT_TYPE;
            const canResolve = can(permissions, "moderation.resolve") && ["new", "in_review", "escalated"].includes(report.status);
            return <article key={report.id} className="grid gap-5 p-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Status value={report.status} />
                  <span className="text-xs font-semibold text-muted-foreground">{discussion ? "Обсуждение соревнования" : report.object_type}</span>
                  {!discussion && <span className="text-xs text-muted-foreground">важность {report.severity ?? "—"}</span>}
                </div>
                <h3 className="mt-3 break-words font-semibold">{report.reason}</h3>
                {report.text && <p className="mt-2 max-w-3xl whitespace-pre-wrap text-sm leading-6 text-muted-foreground [overflow-wrap:anywhere]">{report.text}</p>}
                <p className="mt-3 break-words text-xs text-muted-foreground">{discussion ? formatDate(report.created_at) : `${report.object_id} · ${formatDate(report.created_at)}`}</p>
                {discussion && <DiscussionReportContext report={report} canResolve={canResolve} onDecide={(...args) => decide(report, ...args)} />}
              </div>
              {canResolve && <ActionMenu>
                <ActionButton onClick={() => decide(report, "dismiss", "Отклонить жалобу")}><X size={13} /> Отклонить</ActionButton>
                {report.status !== "escalated" && <ActionButton onClick={() => decide(report, "escalate", "Передать выше")}><ArrowUpRight size={13} /> Передать</ActionButton>}
                {!discussion && <>
                  <ActionButton onClick={() => decide(report, "warn_user", "Предупредить пользователя")}><CircleAlert size={13} /> Предупредить</ActionButton>
                  <ActionButton onClick={() => decide(report, "restore_content", "Восстановить содержимое")}><RefreshCw size={13} /> Восстановить</ActionButton>
                  <ActionButton tone="danger" onClick={() => decide(report, "hide_content", "Скрыть содержимое", undefined, true)}><ShieldAlert size={13} /> Скрыть</ActionButton>
                  <ActionButton tone="danger" onClick={() => decide(report, "block_user", "Заблокировать пользователя", undefined, true)}><Ban size={13} /> Заблокировать</ActionButton>
                </>}
              </ActionMenu>}
            </article>;
          })}
        </div>
      </TableShell>
      {(offset > 0 || offset + REPORT_PAGE_SIZE < total) && <div className="mt-4 flex justify-end gap-2">
        <Button type="button" variant="outline" size="sm" disabled={!offset || query.isFetching} onClick={() => setOffset(Math.max(0, offset - REPORT_PAGE_SIZE))}>Назад</Button>
        <Button type="button" variant="outline" size="sm" disabled={offset + REPORT_PAGE_SIZE >= total || query.isFetching} onClick={() => setOffset(offset + REPORT_PAGE_SIZE)}>Далее</Button>
      </div>}
    </section>}
    <ProfileAchievementModeration permissions={permissions} />
    <CustomMetricModeration permissions={permissions} requestAction={requestAction} />
  </>;
}

function blogValidationIssues(form, requireCover = false, coverHasAlt = true) {
  const issues = [];
  if (form.title.trim().length < 5) issues.push("Заголовок — минимум 5 символов");
  if (form.slug.trim().length < 3) issues.push("Slug — минимум 3 латинских символа");
  if (form.excerpt.trim().length < 50) issues.push("Краткое описание — минимум 50 символов");
  if (form.excerpt.length > 300) issues.push("Краткое описание — максимум 300 символов");
  if (!form.body_markdown.trim()) issues.push("Добавьте текст статьи");
  if (!form.author_name.trim()) issues.push("Укажите автора");
  if (!form.primary_category_id) issues.push("Выберите основную категорию");
  if (requireCover && !form.cover_media_id) issues.push("Выберите или загрузите обложку");
  if (requireCover && form.cover_media_id && !coverHasAlt) issues.push("У обложки должен быть alt-текст");
  if (form.cta_type !== "none" && !form.cta_label.trim()) issues.push("Укажите текст кнопки CTA");
  if (form.cta_type !== "none" && !form.cta_url.trim()) issues.push("Укажите ссылку CTA");
  return issues;
}

function ValidationNotice({ issues }) {
  if (!issues.length) return null;
  return (
    <div className="border border-destructive/25 bg-destructive/5 p-4">
      <div className="flex gap-3">
        <CircleAlert className="mt-0.5 shrink-0 text-destructive" size={18} />
        <div>
          <p className="text-sm font-semibold">Проверьте обязательные поля</p>
          <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
            {issues.map((issue) => <li key={issue}>• {issue}</li>)}
          </ul>
        </div>
      </div>
    </div>
  );
}

function MarkdownEditor({ value, onChange, media = [], minHeight = "min-h-80" }) {
  const textareaRef = useRef(null);
  const apply = (before, after = before, placeholder = "текст", linePrefix = false) => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selected = value.slice(start, end) || placeholder;
    let next;
    let selectionStart;
    let selectionEnd;
    if (linePrefix) {
      const lineStart = value.lastIndexOf("\n", Math.max(0, start - 1)) + 1;
      const lineEndIndex = value.indexOf("\n", end);
      const lineEnd = lineEndIndex === -1 ? value.length : lineEndIndex;
      const block = value.slice(lineStart, lineEnd).split("\n").map((line) => `${before}${line || placeholder}`).join("\n");
      next = value.slice(0, lineStart) + block + value.slice(lineEnd);
      selectionStart = lineStart + before.length;
      selectionEnd = lineStart + block.length;
    } else {
      next = value.slice(0, start) + before + selected + after + value.slice(end);
      selectionStart = start + before.length;
      selectionEnd = selectionStart + selected.length;
    }
    onChange(next);
    requestAnimationFrame(() => {
      textarea.focus();
      textarea.setSelectionRange(selectionStart, selectionEnd);
    });
  };
  const addLink = () => {
    const url = window.prompt("Адрес ссылки", "https://");
    if (url) apply("[", `](${url})`, "текст ссылки");
  };
  const insertMedia = (item) => {
    const path = String(item.url || "").match(/\/api\/v1\/blog\/media\/[^?\s]+/)?.[0];
    if (path) apply("", "", `![${item.alt || "Изображение"}](${path})`);
  };
  const tools = [
    [Heading1, "Заголовок 1", () => apply("# ", "", "Заголовок", true)],
    [Heading2, "Заголовок 2", () => apply("## ", "", "Заголовок", true)],
    [Heading3, "Заголовок 3", () => apply("### ", "", "Заголовок", true)],
    [Bold, "Жирный", () => apply("**", "**")],
    [Italic, "Курсив", () => apply("*", "*")],
    [Strikethrough, "Зачёркнутый", () => apply("~~", "~~")],
    [EyeOff, "Скрытый спойлер", () => apply("||", "||", "скрытый текст")],
    [Quote, "Цитата", () => apply("> ", "", "Цитата", true)],
    [List, "Маркированный список", () => apply("- ", "", "Пункт", true)],
    [ListOrdered, "Нумерованный список", () => apply("1. ", "", "Пункт", true)],
    [Link2, "Ссылка", addLink],
  ];
  return <div className="border border-border bg-background">
    <div className="flex flex-wrap gap-1 border-b border-border bg-secondary/35 p-2">
      {tools.map(([Icon, label, action]) => <button key={label} type="button" onClick={action} title={label} aria-label={label} className="flex h-9 w-9 items-center justify-center border border-transparent text-muted-foreground transition-colors hover:border-border hover:bg-card hover:text-foreground"><Icon size={17} /></button>)}
    </div>
    <Textarea ref={textareaRef} value={value} onChange={(event) => onChange(event.target.value)} className={cn(minHeight, "resize-y rounded-none border-0 font-mono text-sm focus-visible:ring-0")} />
    {media.length > 0 && <div className="border-t border-border p-3"><p className="mb-2 text-xs font-semibold text-muted-foreground">Вставить изображение из медиатеки</p><div className="flex gap-2 overflow-x-auto pb-1">{media.map((item) => <button key={item.id} type="button" onClick={() => insertMedia(item)} className="group relative h-16 w-24 shrink-0 overflow-hidden border border-border bg-secondary" title={item.alt || "Вставить изображение"}><img src={item.url} alt="" className="h-full w-full object-cover" /><span className="absolute inset-0 flex items-center justify-center bg-slate-950/0 text-white opacity-0 transition-all group-hover:bg-slate-950/55 group-hover:opacity-100"><ImageIcon size={18} /></span></button>)}</div></div>}
  </div>;
}

function BlogCreateDialog({ open, onClose, categories, onSubmit, pending }) {
  const [form, setForm] = useState({ title: "", slug: "", excerpt: "", body_markdown: "", author_name: "Редакция ML-Арены", primary_category_id: "", internal_goal: "other", cta_type: "none", tag_ids: [] });
  const [attempted, setAttempted] = useState(false);
  const mediaQuery = useQuery({ queryKey: ["admin", "blog-media"], queryFn: () => api.admin.blogMedia({ limit: 50, offset: 0 }), enabled: open });
  const categoryRows = listRows(categories);
  const mediaRows = listRows(mediaQuery.data);
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const issues = blogValidationIssues(form);
  const submit = () => {
    if (issues.length) {
      setAttempted(true);
      return;
    }
    onSubmit(form);
  };

  useEffect(() => {
    if (!open) setAttempted(false);
  }, [open]);

  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && !pending && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[100] bg-slate-950/55 backdrop-blur-sm" />
        <Dialog.Content className="fixed inset-y-4 right-4 z-[101] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto border border-border bg-card p-6 shadow-2xl focus:outline-none">
          <div className="flex items-start justify-between gap-4">
            <div><Dialog.Title className="font-heading text-2xl font-extrabold">Новый материал</Dialog.Title><Dialog.Description className="mt-2 text-sm text-muted-foreground">Сначала создайте основу статьи. Обложку, теги и CTA можно добавить в редакторе черновика.</Dialog.Description></div>
            <button type="button" onClick={onClose} className="flex h-9 w-9 items-center justify-center border border-border" aria-label="Закрыть"><X size={17} /></button>
          </div>
          <div className="mt-7 grid gap-5">
            {attempted && <ValidationNotice issues={issues} />}
            <label><span className="mb-2 block text-sm font-semibold">Заголовок</span><Input value={form.title} onChange={(event) => update("title", event.target.value)} className="rounded-none" /><span className="mt-1 block text-xs text-muted-foreground">От 5 до 140 символов</span></label>
            <div className="grid gap-5 sm:grid-cols-2">
              <label><span className="mb-2 block text-sm font-semibold">Slug</span><Input value={form.slug} onChange={(event) => update("slug", event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} placeholder="nazvanie-stati" className="rounded-none font-mono" /><span className="mt-1 block text-xs text-muted-foreground">Латиница, цифры и дефисы</span></label>
              <label><span className="mb-2 block text-sm font-semibold">Основная категория</span><select value={form.primary_category_id} onChange={(event) => update("primary_category_id", event.target.value)} className="h-10 w-full border border-border bg-background px-3 text-sm"><option value="">Выберите категорию</option>{categoryRows.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
            </div>
            <label><span className="mb-2 block text-sm font-semibold">Краткое описание</span><Textarea value={form.excerpt} maxLength={300} onChange={(event) => update("excerpt", event.target.value)} className="min-h-24 rounded-none" /><span className={cn("mt-1 block text-right text-xs", form.excerpt.length > 0 && form.excerpt.trim().length < 50 ? "text-destructive" : "text-muted-foreground")}>{form.excerpt.length}/300 · минимум 50</span></label>
            <div><span className="mb-2 block text-sm font-semibold">Текст статьи</span><MarkdownEditor value={form.body_markdown} onChange={(value) => update("body_markdown", value)} media={mediaRows} /></div>
            <label><span className="mb-2 block text-sm font-semibold">Автор</span><Input value={form.author_name} onChange={(event) => update("author_name", event.target.value)} className="rounded-none" /></label>
          </div>
          <div className="mt-7 flex justify-end gap-2"><Button variant="outline" onClick={onClose} disabled={pending}>Отмена</Button><Button onClick={submit} disabled={pending}>{pending && <Loader2 size={16} className="animate-spin" />} Создать черновик</Button></div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function BlogEditDialog({ postId, onClose, categories, tags, onSaved }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const postQuery = useQuery({ queryKey: ["admin", "blog-post", postId], queryFn: () => api.admin.blogPost(postId), enabled: Boolean(postId) });
  const mediaQuery = useQuery({ queryKey: ["admin", "blog-media"], queryFn: () => api.admin.blogMedia({ limit: 50, offset: 0 }), enabled: Boolean(postId) });
  const [form, setForm] = useState({ title: "", slug: "", excerpt: "", body_markdown: "", author_name: "", primary_category_id: "", internal_goal: "other", cta_type: "none", cta_label: "", cta_url: "", tag_ids: [], cover_media_id: "" });
  const [attempted, setAttempted] = useState(false);
  const [coverFile, setCoverFile] = useState(null);
  const [coverAlt, setCoverAlt] = useState("");
  const categoryRows = listRows(categories);
  const tagRows = listRows(tags);
  const mediaRows = listRows(mediaQuery.data);
  const selectedMedia = mediaRows.find((media) => String(media.id) === String(form.cover_media_id)) || postQuery.data?.cover;
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const issues = blogValidationIssues(form, true, Boolean(selectedMedia?.alt?.trim()));

  useEffect(() => {
    const post = postQuery.data;
    if (!post) return;
    setForm({
      title: post.title || "",
      slug: post.slug || "",
      excerpt: post.excerpt || "",
      body_markdown: post.body_markdown || "",
      author_name: post.author_name || "Редакция ML-Арены",
      primary_category_id: post.primary_category_id || post.primary_category?.id || "",
      internal_goal: post.internal_goal || "other",
      cta_type: post.cta_type || "none",
      cta_label: post.cta_label || "",
      cta_url: post.cta_url || "",
      tag_ids: post.tag_ids || post.tags?.map((tag) => tag.id) || [],
      cover_media_id: post.cover_media_id || post.cover?.id || "",
    });
    setAttempted(false);
  }, [postQuery.data]);

  const save = useMutation({
    mutationFn: (body) => api.admin.updateBlogPost(postId, body),
    onSuccess: (post) => {
      queryClient.setQueryData(["admin", "blog-post", postId], post);
      queryClient.invalidateQueries({ queryKey: ["admin", "blog"] });
      toast({ title: "Черновик сохранён" });
      onSaved?.();
      onClose();
    },
    onError: (error) => toast({ title: "Не удалось сохранить", description: error.message, variant: "destructive" }),
  });

  const mediaUpload = useMutation({
    mutationFn: async () => {
      const upload = await uploadFile(coverFile, "blog_media");
      return api.admin.attachBlogMedia({ upload_id: upload.id, alt: coverAlt.trim() });
    },
    onSuccess: (media) => {
      update("cover_media_id", media.id);
      setCoverFile(null);
      setCoverAlt("");
      queryClient.invalidateQueries({ queryKey: ["admin", "blog-media"] });
      toast({ title: "Обложка загружена" });
    },
    onError: (error) => toast({ title: "Не удалось загрузить обложку", description: error.message, variant: "destructive" }),
  });

  const submit = () => {
    if (issues.length) {
      setAttempted(true);
      return;
    }
    const body = {
      expected_version: postQuery.data.version,
      ...form,
      cta_label: form.cta_type === "none" ? null : form.cta_label.trim(),
      cta_url: form.cta_type === "none" ? null : form.cta_url.trim(),
    };
    save.mutate(body);
  };

  return (
    <Dialog.Root open={Boolean(postId)} onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[100] bg-slate-950/55 backdrop-blur-sm" />
        <Dialog.Content className="fixed inset-y-3 right-3 z-[101] w-[calc(100%-1.5rem)] max-w-3xl overflow-y-auto border border-border bg-card shadow-2xl focus:outline-none">
          <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-border bg-card/95 p-5 backdrop-blur md:p-6">
            <div><Dialog.Title className="font-heading text-2xl font-extrabold">Редактирование материала</Dialog.Title><Dialog.Description className="mt-1 text-sm text-muted-foreground">Версия {postQuery.data?.version ?? "—"}. Сохранение создаёт новую версию черновика.</Dialog.Description></div>
            <button type="button" onClick={onClose} className="flex h-9 w-9 shrink-0 items-center justify-center border border-border" aria-label="Закрыть"><X size={17} /></button>
          </div>

          {postQuery.isLoading ? <LoadingRows /> : postQuery.error ? <div className="p-6"><ErrorState error={postQuery.error} /></div> : (
            <div className="space-y-7 p-5 md:p-6">
              {attempted && <ValidationNotice issues={issues} />}
              <section className="grid gap-5">
                <h3 className="font-heading text-lg font-bold">Содержание</h3>
                <label><span className="mb-2 block text-sm font-semibold">Заголовок</span><Input value={form.title} onChange={(event) => update("title", event.target.value)} className="rounded-none" /></label>
                <div className="grid gap-5 sm:grid-cols-2">
                  <label><span className="mb-2 block text-sm font-semibold">Slug</span><Input value={form.slug} onChange={(event) => update("slug", event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} className="rounded-none font-mono" /></label>
                  <label><span className="mb-2 block text-sm font-semibold">Основная категория</span><select value={form.primary_category_id} onChange={(event) => update("primary_category_id", event.target.value)} className="h-10 w-full border border-border bg-background px-3 text-sm"><option value="">Выберите категорию</option>{categoryRows.filter((item) => item.is_active !== false).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
                </div>
                <label><span className="mb-2 block text-sm font-semibold">Краткое описание</span><Textarea value={form.excerpt} maxLength={300} onChange={(event) => update("excerpt", event.target.value)} className="min-h-24 rounded-none" /><span className="mt-1 block text-right text-xs text-muted-foreground">{form.excerpt.length}/300 · минимум 50</span></label>
                <div><span className="mb-2 block text-sm font-semibold">Текст статьи</span><MarkdownEditor value={form.body_markdown} onChange={(value) => update("body_markdown", value)} media={mediaRows} minHeight="min-h-[420px]" /></div>
              </section>

              <section className="border-t border-border pt-7">
                <div className="flex items-center gap-3"><ImageIcon className="text-primary" size={20} /><h3 className="font-heading text-lg font-bold">Обложка</h3></div>
                {selectedMedia?.url && <img src={selectedMedia.url} alt={selectedMedia.alt || ""} className="mt-4 aspect-[16/7] w-full border border-border object-cover" />}
                <label className="mt-4 block"><span className="mb-2 block text-sm font-semibold">Выбрать из медиатеки</span><select value={form.cover_media_id} onChange={(event) => update("cover_media_id", event.target.value)} className="h-10 w-full border border-border bg-background px-3 text-sm"><option value="">Обложка не выбрана</option>{mediaRows.map((media) => <option key={media.id} value={media.id}>{media.alt || `Медиа ${media.id}`}</option>)}</select></label>
                <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                  <label><span className="mb-2 block text-sm font-semibold">Новый файл</span><Input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => setCoverFile(event.target.files?.[0] || null)} className="rounded-none" /></label>
                  <label><span className="mb-2 block text-sm font-semibold">Alt-текст</span><Input value={coverAlt} onChange={(event) => setCoverAlt(event.target.value)} placeholder="Что изображено на обложке" className="rounded-none" /></label>
                  <Button type="button" variant="outline" onClick={() => mediaUpload.mutate()} disabled={!coverFile || !coverAlt.trim() || mediaUpload.isPending}>{mediaUpload.isPending ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />} Загрузить</Button>
                </div>
              </section>

              <section className="grid gap-5 border-t border-border pt-7">
                <h3 className="font-heading text-lg font-bold">Публикация и действие</h3>
                <div className="grid gap-5 sm:grid-cols-2">
                  <label><span className="mb-2 block text-sm font-semibold">Цель материала</span><select value={form.internal_goal} onChange={(event) => update("internal_goal", event.target.value)} className="h-10 w-full border border-border bg-background px-3 text-sm"><option value="seo">Поиск</option><option value="registration">Регистрация</option><option value="activation">Активация</option><option value="retention">Удержание</option><option value="b2b_brand">Компании</option><option value="other">Другое</option></select></label>
                  <label><span className="mb-2 block text-sm font-semibold">Кнопка в статье</span><select value={form.cta_type} onChange={(event) => update("cta_type", event.target.value)} className="h-10 w-full border border-border bg-background px-3 text-sm"><option value="none">Без кнопки</option><option value="register">Регистрация</option><option value="telegram">Telegram</option><option value="competition">Соревнование</option><option value="profile">Профиль</option><option value="ml_passport">ML-паспорт</option><option value="custom_internal">Своя страница</option></select></label>
                </div>
                {form.cta_type !== "none" && <div className="grid gap-5 sm:grid-cols-2"><label><span className="mb-2 block text-sm font-semibold">Текст кнопки</span><Input value={form.cta_label} onChange={(event) => update("cta_label", event.target.value)} className="rounded-none" /></label><label><span className="mb-2 block text-sm font-semibold">Ссылка</span><Input value={form.cta_url} onChange={(event) => update("cta_url", event.target.value)} placeholder="/login" className="rounded-none" /></label></div>}
                <label><span className="mb-2 block text-sm font-semibold">Автор</span><Input value={form.author_name} onChange={(event) => update("author_name", event.target.value)} className="rounded-none" /></label>
                {tagRows.length > 0 && <div><p className="mb-3 text-sm font-semibold">Теги</p><div className="flex flex-wrap gap-2">{tagRows.map((tag) => { const checked = form.tag_ids.includes(tag.id); return <label key={tag.id} className={cn("flex cursor-pointer items-center gap-2 border px-3 py-2 text-xs font-semibold", checked ? "border-primary bg-primary/5 text-primary" : "border-border")}><input type="checkbox" checked={checked} onChange={() => update("tag_ids", checked ? form.tag_ids.filter((id) => id !== tag.id) : [...form.tag_ids, tag.id].slice(0, 8))} className="accent-primary" />{tag.name}</label>; })}</div></div>}
              </section>
            </div>
          )}

          <div className="sticky bottom-0 flex flex-col-reverse gap-2 border-t border-border bg-card/95 p-5 backdrop-blur sm:flex-row sm:justify-end md:px-6"><Button variant="outline" onClick={onClose} disabled={save.isPending}>Закрыть</Button><Button onClick={submit} disabled={postQuery.isLoading || save.isPending}>{save.isPending ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Сохранить изменения</Button></div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function BlogInsightsDialog({ post, onClose }) {
  const [preview, setPreview] = useState(null);
  const revisions = useQuery({ queryKey: ["admin", "blog", post.id, "revisions"], queryFn: () => api.admin.blogPostRevisions(post.id) });
  const metrics = useQuery({ queryKey: ["admin", "blog", post.id, "metrics"], queryFn: () => api.admin.blogPostMetrics(post.id) });
  const previewMutation = useMutation({
    mutationFn: async () => {
      const tokenData = await api.admin.blogPostPreviewToken(post.id);
      return api.admin.blogPreview(tokenData.token || tokenData.preview_token);
    },
    onSuccess: setPreview,
  });
  const metric = metrics.data || {};
  return <Dialog.Root open onOpenChange={(open) => !open && onClose()}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm" /><Dialog.Content className="fixed left-1/2 top-1/2 z-[101] max-h-[94vh] w-[calc(100%-2rem)] max-w-4xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto border border-border bg-card p-6 shadow-2xl focus:outline-none"><div className="flex items-start justify-between gap-4"><div><Dialog.Title className="font-heading text-2xl font-extrabold">Материал и аналитика</Dialog.Title><Dialog.Description className="mt-1 text-sm text-muted-foreground">{post.title}</Dialog.Description></div><button type="button" onClick={onClose} className="flex h-9 w-9 items-center justify-center border border-border"><X size={17} /></button></div><div className="mt-7 space-y-8"><section><div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-heading text-lg font-bold">Безопасный предпросмотр</h3><Button onClick={() => previewMutation.mutate()} disabled={previewMutation.isPending}>{previewMutation.isPending ? <Loader2 size={15} className="animate-spin" /> : <Search size={15} />} Сформировать</Button></div>{previewMutation.error && <div className="mt-4"><ErrorState error={previewMutation.error} compact /></div>}{preview && <article className="prose prose-slate mt-4 max-w-none border border-border bg-background p-5 dark:prose-invert"><h2>{preview.title}</h2><p className="lead">{preview.excerpt}</p><div dangerouslySetInnerHTML={{ __html: preview.body_html || "" }} /></article>}</section><section><h3 className="font-heading text-lg font-bold">Статистика</h3>{metrics.isLoading ? <LoadingRows /> : metrics.error ? <ErrorState error={metrics.error} compact /> : <div className="mt-4 grid gap-px bg-border sm:grid-cols-3">{[["Просмотры", metric.views ?? 0], ["Уникальные", metric.unique_views ?? 0], ["Переходы по кнопке", metric.cta_clicks ?? 0]].map(([label, value]) => <div key={label} className="bg-background p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 text-2xl font-extrabold">{value}</p></div>)}</div>}</section><section><h3 className="font-heading text-lg font-bold">Ревизии</h3>{revisions.isLoading ? <LoadingRows /> : revisions.error ? <ErrorState error={revisions.error} compact /> : <div className="mt-4 divide-y divide-border border border-border">{listRows(revisions.data).map((revision) => <div key={revision.id || revision.version} className="grid gap-2 p-4 sm:grid-cols-[100px_1fr_auto]"><p className="font-semibold">Версия {revision.version}</p><p className="font-mono text-xs text-muted-foreground">{revision.content_hash || revision.hash || "—"}</p><p className="text-xs text-muted-foreground">{formatDate(revision.created_at)}</p></div>)}{!listRows(revisions.data).length && <p className="p-4 text-sm text-muted-foreground">Ревизий пока нет.</p>}</div>}</section></div></Dialog.Content></Dialog.Portal></Dialog.Root>;
}

function BlogTaxonomyDialog({ categories, tags, onClose }) {
  const [kind, setKind] = useState("category");
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [edits, setEdits] = useState({});
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const rows = listRows(kind === "category" ? categories : tags);
  const mutation = useMutation({
    mutationFn: ({ action, item }) => {
      if (action === "create") return kind === "category" ? api.admin.createBlogCategory({ name, slug, description: null }) : api.admin.createBlogTag({ name, slug });
      if (action === "update") {
        const edited = edits[item.id] || {};
        return kind === "category" ? api.admin.updateBlogCategory(item.id, { name: edited.name ?? item.name, slug: edited.slug ?? item.slug, description: item.description || null, is_active: item.is_active !== false }) : api.admin.updateBlogTag(item.id, { name: edited.name ?? item.name, slug: edited.slug ?? item.slug });
      }
      return kind === "category" ? api.admin.deleteBlogCategory(item.id) : api.admin.deleteBlogTag(item.id);
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["admin", kind === "category" ? "blog-categories" : "blog-tags"] }); setName(""); setSlug(""); toast({ title: "Справочник обновлён" }); },
    onError: (error) => toast({ title: "Не удалось изменить справочник", description: error.message, variant: "destructive" }),
  });
  return <Dialog.Root open onOpenChange={(open) => !open && !mutation.isPending && onClose()}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm" /><Dialog.Content className="fixed left-1/2 top-1/2 z-[101] max-h-[90vh] w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto border border-border bg-card p-6 shadow-2xl focus:outline-none"><div className="flex items-start justify-between"><div><Dialog.Title className="font-heading text-2xl font-extrabold">Рубрики блога</Dialog.Title><Dialog.Description className="mt-1 text-sm text-muted-foreground">Категории и теги для редакторов.</Dialog.Description></div><button type="button" onClick={onClose} className="flex h-9 w-9 items-center justify-center border border-border"><X size={17} /></button></div><div className="mt-6 flex gap-2"><Button variant={kind === "category" ? "default" : "outline"} onClick={() => setKind("category")}>Категории</Button><Button variant={kind === "tag" ? "default" : "outline"} onClick={() => setKind("tag")}>Теги</Button></div><div className="mt-5 grid gap-2 sm:grid-cols-[1fr_1fr_auto]"><Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Название" className="rounded-none" /><Input value={slug} onChange={(event) => setSlug(event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} placeholder="slug" className="rounded-none font-mono" /><Button onClick={() => mutation.mutate({ action: "create" })} disabled={name.trim().length < 2 || slug.length < 2 || mutation.isPending}><Plus size={15} /> Добавить</Button></div><div className="mt-5 divide-y divide-border border border-border">{rows.map((item) => <div key={item.id} className="grid gap-2 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-center"><Input value={edits[item.id]?.name ?? item.name} onChange={(event) => setEdits((current) => ({ ...current, [item.id]: { ...current[item.id], name: event.target.value } }))} className="rounded-none" /><Input value={edits[item.id]?.slug ?? item.slug} onChange={(event) => setEdits((current) => ({ ...current, [item.id]: { ...current[item.id], slug: event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") } }))} className="rounded-none font-mono" /><div className="flex items-center gap-2">{kind === "category" && <Status value={item.is_active === false ? "archived" : "active"} />}<Button variant="outline" size="sm" onClick={() => mutation.mutate({ action: "update", item })}><Save size={14} /></Button><Button variant="outline" size="sm" onClick={() => mutation.mutate({ action: "delete", item })}><Trash2 size={14} /></Button></div></div>)}</div></Dialog.Content></Dialog.Portal></Dialog.Root>;
}

function BlogMediaDialog({ onClose }) {
  const [file, setFile] = useState(null);
  const [alt, setAlt] = useState("");
  const [edits, setEdits] = useState({});
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const query = useQuery({ queryKey: ["admin", "blog-media"], queryFn: () => api.admin.blogMedia({ limit: 50, offset: 0 }) });
  const mutation = useMutation({
    mutationFn: async ({ action, media }) => {
      if (action === "upload") { const upload = await uploadFile(file, "blog_media"); return api.admin.attachBlogMedia({ upload_id: upload.id, alt: alt.trim() }); }
      if (action === "update") return api.admin.updateBlogMedia(media.id, { alt: (edits[media.id] ?? media.alt).trim() });
      if (action === "download") return api.admin.blogMediaDownload(media.id);
      return api.admin.deleteBlogMedia(media.id);
    },
    onSuccess: (_, variables) => { if (variables.action !== "download") queryClient.invalidateQueries({ queryKey: ["admin", "blog-media"] }); if (variables.action === "upload") { setFile(null); setAlt(""); } toast({ title: variables.action === "download" ? "Скачивание началось" : "Медиатека обновлена" }); },
    onError: (error) => toast({ title: "Операция с файлом не выполнена", description: error.message, variant: "destructive" }),
  });
  const rows = listRows(query.data);
  return <Dialog.Root open onOpenChange={(open) => !open && !mutation.isPending && onClose()}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm" /><Dialog.Content className="fixed left-1/2 top-1/2 z-[101] flex max-h-[92vh] w-[calc(100%-2rem)] max-w-4xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden border border-border bg-card shadow-2xl focus:outline-none"><div className="flex items-start justify-between border-b border-border p-5 md:px-6"><div><Dialog.Title className="font-heading text-2xl font-extrabold">Медиатека</Dialog.Title><Dialog.Description className="mt-1 text-sm text-muted-foreground">Обложки блога, alt-тексты и неиспользуемые файлы.</Dialog.Description></div><button type="button" onClick={onClose} className="flex h-9 w-9 items-center justify-center border border-border"><X size={17} /></button></div><div className="min-h-0 flex-1 overflow-y-auto p-5 md:p-6"><div className="grid gap-3 border border-border bg-background p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"><AdminField label="Изображение"><Input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => setFile(event.target.files?.[0] || null)} className="rounded-none" /></AdminField><AdminField label="Alt-текст"><Input value={alt} onChange={(event) => setAlt(event.target.value)} className="rounded-none" /></AdminField><Button onClick={() => mutation.mutate({ action: "upload" })} disabled={!file || !alt.trim() || mutation.isPending}><Upload size={15} /> Загрузить</Button></div>{query.isLoading ? <LoadingRows /> : query.error ? <div className="mt-5"><ErrorState error={query.error} /></div> : <div className="mt-5 grid gap-4 sm:grid-cols-2">{rows.map((media) => <article key={media.id} className="border border-border bg-background p-3"><img src={media.url} alt={media.alt || ""} className="aspect-[16/8] w-full border border-border object-cover" /><Input value={edits[media.id] ?? media.alt ?? ""} onChange={(event) => setEdits((current) => ({ ...current, [media.id]: event.target.value }))} className="mt-3 rounded-none" aria-label="Alt-текст" /><div className="mt-3 flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => mutation.mutate({ action: "update", media })}><Save size={14} /> Alt</Button><Button size="sm" variant="outline" onClick={() => mutation.mutate({ action: "download", media })}><Upload size={14} className="rotate-180" /> Скачать</Button><Button size="sm" variant="outline" onClick={() => mutation.mutate({ action: "delete", media })} className="text-destructive"><Trash2 size={14} /> Удалить</Button></div></article>)}</div>}</div></Dialog.Content></Dialog.Portal></Dialog.Root>;
}

function ContentSectionLegacy({ permissions, requestAction }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const deferredSearch = useDeferredValue(search);
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const posts = useQuery({ queryKey: ["admin", "blog", deferredSearch, status], queryFn: () => api.admin.blogPosts({ q: deferredSearch, status, limit: 50, offset: 0, sort: "-updated_at" }), placeholderData: keepPreviousData });
  const categories = useQuery({ queryKey: ["admin", "blog-categories"], queryFn: api.admin.blogCategories, enabled: can(permissions, "content.write"), staleTime: 60000 });
  const tags = useQuery({ queryKey: ["admin", "blog-tags"], queryFn: api.admin.blogTags, enabled: can(permissions, "content.write"), staleTime: 60000 });
  const create = useMutation({ mutationFn: api.admin.createBlogPost, onSuccess: (post) => { queryClient.invalidateQueries({ queryKey: ["admin", "blog"] }); setCreating(false); setEditingId(post.id); toast({ title: "Черновик создан", description: "Добавьте обложку и подготовьте материал к проверке." }); }, onError: (error) => toast({ title: "Не удалось создать материал", description: error.message, variant: "destructive" }) });
  const rows = listRows(posts.data);
  const transition = (post, action, title, permission, options = {}) => requestAction({ title, description: `${post.title}. Проверьте обязательные поля перед изменением статуса.`, confirm: title, danger: options.danger, reason: false, run: () => api.admin.blogPostAction(post.id, action, options.body), invalidate: ["admin", "blog"], disabled: !can(permissions, permission) });
  return (
    <>
      <SectionHeading title="Редакция блога" description="Черновики, проверка и публикация материалов с разделением редакторских прав." count={listTotal(posts.data)} action={can(permissions, "content.write") ? <Button onClick={() => setCreating(true)}><FileText size={16} /> Новый материал</Button> : null} />
      <div className="mb-4 flex flex-col gap-2 lg:flex-row"><SearchField value={search} onChange={setSearch} placeholder="Найти материал" /><FilterSelect value={status} onChange={setStatus} label="Все статусы" options={[["draft", "Черновики"], ["review", "На проверке"], ["scheduled", "Запланированные"], ["published", "Опубликованные"], ["archived", "Архивные"]]} /></div>
      <TableShell loading={posts.isLoading} error={posts.error} empty={!rows.length}>
        <div className="divide-y divide-border">
          {rows.map((post) => (
            <article key={post.id} className="grid gap-5 p-5 lg:grid-cols-[1fr_auto] lg:items-center">
              <div>
                <div className="flex flex-wrap gap-2"><Status value={post.status} />{post.featured && <span className="border border-primary/20 bg-primary/5 px-2 py-1 text-[11px] font-semibold text-primary">Главная</span>}</div>
                <h3 className="mt-3 font-heading text-lg font-bold">{post.title}</h3>
                <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{post.excerpt}</p>
                <p className="mt-3 text-xs text-muted-foreground">Версия {post.version ?? "—"} · обновлено {formatDate(post.updated_at)}</p>
              </div>
              <ActionMenu>
                {["draft", "review"].includes(post.status) && can(permissions, "content.write") && <ActionButton onClick={() => setEditingId(post.id)}><Pencil size={13} /> Редактировать</ActionButton>}
                {post.status === "draft" && can(permissions, "content.review") && <ActionButton tone="primary" onClick={() => transition(post, "review", "Отправить на проверку", "content.review")}><ClipboardCheck size={13} /> На проверку</ActionButton>}
                {post.status === "review" && can(permissions, "content.publish") && <ActionButton tone="primary" onClick={() => transition(post, "publish", "Опубликовать", "content.publish")}><Play size={13} /> Опубликовать</ActionButton>}
                {post.status === "review" && can(permissions, "content.review") && <ActionButton onClick={() => transition(post, "return-to-draft", "Вернуть в черновики", "content.review")}><RefreshCw size={13} /> Вернуть</ActionButton>}
                {["published", "scheduled"].includes(post.status) && can(permissions, "content.publish") && <ActionButton tone="danger" onClick={() => transition(post, "archive", "Архивировать материал", "content.publish", { danger: true })}><Archive size={13} /></ActionButton>}
              </ActionMenu>
            </article>
          ))}
        </div>
      </TableShell>
      <BlogCreateDialog open={creating} onClose={() => setCreating(false)} categories={categories.data || []} pending={create.isPending} onSubmit={(form) => create.mutate(form)} />
      <BlogEditDialog postId={editingId} onClose={() => setEditingId(null)} categories={categories.data || []} tags={tags.data || []} />
    </>
  );
}

function BlogScheduleDialog({ post, onClose, onScheduled }) {
  const [scheduledAt, setScheduledAt] = useState("");
  const [error, setError] = useState("");
  const mutation = useMutation({ mutationFn: () => api.admin.blogPostAction(post.id, "schedule", { scheduled_at: new Date(scheduledAt).toISOString() }), onSuccess: onScheduled, onError: (mutationError) => setError(mutationError.message) });
  return <Dialog.Root open onOpenChange={(open) => !open && !mutation.isPending && onClose()}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm" /><Dialog.Content className="fixed left-1/2 top-1/2 z-[101] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 border border-border bg-card p-6 shadow-2xl focus:outline-none"><div className="flex items-start justify-between"><div><Dialog.Title className="font-heading text-2xl font-extrabold">Запланировать публикацию</Dialog.Title><Dialog.Description className="mt-1 text-sm text-muted-foreground">{post.title}</Dialog.Description></div><button type="button" onClick={onClose} className="flex h-9 w-9 items-center justify-center border border-border"><X size={17} /></button></div><label className="mt-6 block"><span className="mb-2 block text-sm font-semibold">Дата и время</span><Input type="datetime-local" value={scheduledAt} onChange={(event) => setScheduledAt(event.target.value)} min={dateTimeInput(new Date(Date.now() + 60000))} className="rounded-none" /></label>{error && <p className="mt-3 text-sm text-destructive">{error}</p>}<div className="mt-6 flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Отмена</Button><Button onClick={() => mutation.mutate()} disabled={!scheduledAt || new Date(scheduledAt).getTime() <= Date.now() || mutation.isPending}>{mutation.isPending ? <Loader2 size={15} className="animate-spin" /> : <FileClock size={15} />} Запланировать</Button></div></Dialog.Content></Dialog.Portal></Dialog.Root>;
}

function ContentSection({ permissions, requestAction }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [insightsPost, setInsightsPost] = useState(null);
  const [schedulePost, setSchedulePost] = useState(null);
  const [taxonomyOpen, setTaxonomyOpen] = useState(false);
  const [mediaOpen, setMediaOpen] = useState(false);
  const deferredSearch = useDeferredValue(search);
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const posts = useQuery({ queryKey: ["admin", "blog", deferredSearch, status], queryFn: () => api.admin.blogPosts({ q: deferredSearch, status, limit: 50, offset: 0, sort: "-updated_at" }), placeholderData: keepPreviousData });
  const categories = useQuery({ queryKey: ["admin", "blog-categories"], queryFn: api.admin.blogCategories, enabled: can(permissions, "content.write"), staleTime: 60000 });
  const tags = useQuery({ queryKey: ["admin", "blog-tags"], queryFn: api.admin.blogTags, enabled: can(permissions, "content.write"), staleTime: 60000 });
  const create = useMutation({ mutationFn: api.admin.createBlogPost, onSuccess: (post) => { queryClient.invalidateQueries({ queryKey: ["admin", "blog"] }); setCreating(false); setEditingId(post.id); toast({ title: "Черновик создан", description: "Добавьте обложку и подготовьте материал к проверке." }); }, onError: (error) => toast({ title: "Не удалось создать материал", description: error.message, variant: "destructive" }) });
  const directAction = useMutation({ mutationFn: ({ post, action }) => action === "delete" ? api.admin.deleteBlogPost(post.id) : api.admin.blogPostAction(post.id, action), onSuccess: (_, variables) => { queryClient.invalidateQueries({ queryKey: ["admin", "blog"] }); toast({ title: variables.action === "duplicate" ? "Создана копия-черновик" : "Черновик удалён" }); }, onError: (error) => toast({ title: "Операция отклонена", description: error.message, variant: "destructive" }) });
  const rows = listRows(posts.data);
  const transition = (post, action, title, permission, options = {}) => requestAction({ title, description: `${post.title}. Проверьте обязательные поля перед изменением статуса.`, confirm: title, danger: options.danger, reason: false, run: () => api.admin.blogPostAction(post.id, action, options.body), invalidate: ["admin", "blog"], disabled: !can(permissions, permission) });
  const openPublishedForEditing = (post) => requestAction({
    title: "Снять статью с публикации?",
    description: `${post.title}. Статья временно исчезнет из публичного блога, перейдёт в черновик и откроется в редакторе. После изменений её нужно снова отправить на проверку и опубликовать.`,
    confirm: "Снять и редактировать",
    danger: true,
    reason: false,
    invalidate: ["admin", "blog"],
    run: async () => {
      await api.admin.blogPostAction(post.id, "archive");
      await api.admin.blogPostAction(post.id, "return-to-draft");
      setEditingId(post.id);
    },
  });
  const openArchivedForEditing = (post) => requestAction({
    title: "Вернуть статью в редактор?",
    description: `${post.title}. Статья станет черновиком и откроется для изменения.`,
    confirm: "Вернуть и редактировать",
    reason: false,
    invalidate: ["admin", "blog"],
    run: async () => {
      await api.admin.blogPostAction(post.id, "return-to-draft");
      setEditingId(post.id);
    },
  });
  const scheduled = () => { queryClient.invalidateQueries({ queryKey: ["admin", "blog"] }); setSchedulePost(null); toast({ title: "Публикация запланирована" }); };
  return <>
    <SectionHeading title="Редакция блога" description="Полный цикл материалов: справочники, черновики, версии, предпросмотр, аналитика и публикация." count={listTotal(posts.data)} action={can(permissions, "content.write") ? <div className="flex flex-wrap gap-2">{can(permissions, "content.media") && <Button variant="outline" onClick={() => setMediaOpen(true)}><ImageIcon size={16} /> Медиатека</Button>}<Button variant="outline" onClick={() => setTaxonomyOpen(true)}><Settings2 size={16} /> Категории и теги</Button><Button onClick={() => setCreating(true)}><FileText size={16} /> Новый материал</Button></div> : null} />
    <div className="mb-4 flex flex-col gap-2 lg:flex-row"><SearchField value={search} onChange={setSearch} placeholder="Найти материал" /><FilterSelect value={status} onChange={setStatus} label="Все статусы" options={[["draft", "Черновики"], ["review", "На проверке"], ["scheduled", "Запланированные"], ["published", "Опубликованные"], ["archived", "Архивные"]]} /></div>
    <TableShell loading={posts.isLoading} error={posts.error} empty={!rows.length}><div className="divide-y divide-border">{rows.map((post) => <article key={post.id} className="grid gap-5 p-5 lg:grid-cols-[1fr_auto] lg:items-center"><div><div className="flex flex-wrap gap-2"><Status value={post.status} />{post.featured && <span className="border border-primary/20 bg-primary/5 px-2 py-1 text-[11px] font-semibold text-primary">Главная</span>}</div><h3 className="mt-3 font-heading text-lg font-bold">{post.title}</h3><p className="mt-1 max-w-3xl text-sm text-muted-foreground">{post.excerpt}</p><p className="mt-3 text-xs text-muted-foreground">Версия {post.version ?? "—"} · обновлено {formatDate(post.updated_at)}</p></div><ActionMenu>
      <ActionButton onClick={() => setInsightsPost(post)}><Gauge size={13} /> Предпросмотр и статистика</ActionButton>
      {["draft", "review"].includes(post.status) && can(permissions, "content.write") && <ActionButton onClick={() => setEditingId(post.id)}><Pencil size={13} /> Редактировать</ActionButton>}
      {post.status === "published" && can(permissions, "content.write") && can(permissions, "content.publish") && <ActionButton onClick={() => openPublishedForEditing(post)}><Pencil size={13} /> Снять и редактировать</ActionButton>}
      {can(permissions, "content.write") && <ActionButton onClick={() => directAction.mutate({ post, action: "duplicate" })}><Copy size={13} /> Дублировать</ActionButton>}
      {post.status === "draft" && can(permissions, "content.review") && <ActionButton tone="primary" onClick={() => transition(post, "review", "Отправить на проверку", "content.review")}><ClipboardCheck size={13} /> На проверку</ActionButton>}
      {post.status === "review" && can(permissions, "content.publish") && <><ActionButton tone="primary" onClick={() => transition(post, "publish", "Опубликовать", "content.publish")}><Play size={13} /> Опубликовать</ActionButton><ActionButton onClick={() => setSchedulePost(post)}><FileClock size={13} /> Запланировать</ActionButton></>}
      {post.status === "review" && can(permissions, "content.review") && <ActionButton onClick={() => transition(post, "return-to-draft", "Вернуть в черновики", "content.review")}><RefreshCw size={13} /> Вернуть</ActionButton>}
      {post.status === "archived" && can(permissions, "content.write") && can(permissions, "content.publish") && <ActionButton onClick={() => openArchivedForEditing(post)}><RefreshCw size={13} /> Вернуть и редактировать</ActionButton>}
      {post.status === "published" && can(permissions, "content.publish") && <ActionButton tone="danger" onClick={() => transition(post, "archive", "Архивировать материал", "content.publish", { danger: true })}><Archive size={13} /> В архив</ActionButton>}
      {post.status === "draft" && can(permissions, "content.write") && <ActionButton tone="danger" onClick={() => directAction.mutate({ post, action: "delete" })}><Trash2 size={13} /> Удалить черновик</ActionButton>}
    </ActionMenu></article>)}</div></TableShell>
    <BlogCreateDialog open={creating} onClose={() => setCreating(false)} categories={categories.data || []} pending={create.isPending} onSubmit={(form) => create.mutate(form)} />
    <BlogEditDialog postId={editingId} onClose={() => setEditingId(null)} categories={categories.data || []} tags={tags.data || []} />
    {insightsPost && <BlogInsightsDialog post={insightsPost} onClose={() => setInsightsPost(null)} />}
    {schedulePost && <BlogScheduleDialog post={schedulePost} onClose={() => setSchedulePost(null)} onScheduled={scheduled} />}
    {taxonomyOpen && <BlogTaxonomyDialog categories={categories.data || []} tags={tags.data || []} onClose={() => setTaxonomyOpen(false)} />}
    {mediaOpen && <BlogMediaDialog onClose={() => setMediaOpen(false)} />}
  </>;
}

const TASK_TYPE_OPTIONS = [
  ["classification", "Классификация"], ["regression", "Регрессия"], ["nlp", "NLP"],
  ["cv", "Компьютерное зрение"], ["time_series", "Временные ряды"], ["ranking", "Ранжирование"],
  ["clustering", "Кластеризация"], ["recsys", "RecSys"],
];

function jsonValue(value, fallback) {
  if (!String(value || "").trim()) return fallback;
  return JSON.parse(value);
}

function resourceDefaults(type, item, mode) {
  const version = item?.current_version || {};
  if (type === "metrics") return {
    code: item?.code || "", name: item?.name || "", description: item?.description || "",
    direction: version.direction || "maximize", display_format: version.display_format || "0.0000",
    implementation_type: version.implementation_type || "builtin", implementation_key: version.implementation_key || "",
    allowed_task_types: (version.allowed_task_types || []).join(", "), publish: false,
  };
  if (type === "datasets") return {
    name: item?.name || "", source_type: item?.source_type || "uploaded", owner_organization_id: item?.owner_organization_id || "",
    id_column: version.id_column || "id", checksum_sha256: version.checksum_sha256 || "",
    generator_config: JSON.stringify(version.generator_config || null, null, 2), generator_seed: version.generator_seed ?? "",
    generator_version: version.generator_version || "", release_notes: "",
  };
  if (type === "tasks") return {
    slug: item?.slug || "", owner_organization_id: item?.owner_organization_id || "", source_type: item?.source_type || "manual",
    title: version.title || "", short_description: version.short_description || "", description: version.description || "",
    task_type: version.task_type || "classification", difficulty: version.difficulty || "medium",
    metric_version_id: version.metric_version_id || "", submission_type: version.submission_type || "predictions_csv",
    evaluation_type: version.evaluation_type || "metric", rules: version.rules || "", dataset_version_id: version.dataset_version_id || "",
    purpose: version.purpose || "competition",
    practice_enabled: version.practice_enabled ?? true,
    challenge_enabled: version.challenge_enabled ?? false,
    challenge_difficulty: version.challenge_difficulty || "easy",
    benchmark_score: version.benchmark_score ?? "", benchmark_rating: version.benchmark_rating ?? "",
    benchmark_version: version.benchmark_version || "", challenge_calibrated: version.challenge_calibration_status === "calibrated",
  };
  if (type === "badges") return {
    code: item?.code || "", name: item?.name || "", description: item?.description || "",
    icon_key: item?.icon_key || "award", color_token: item?.color_token || "blue-500",
  };
  if (type === "plans") return {
    code: item?.code || "", name: item?.name || "", description: item?.description || "",
    billing_period: item?.billing_period || "month", amount: item?.amount == null ? 0 : Number(item.amount) / 100,
    compare_at_amount: item?.compare_at_amount == null ? "" : Number(item.compare_at_amount) / 100,
    currency: item?.currency || "RUB", features: (item?.features || []).join("\n"),
    entitlements: JSON.stringify(item?.entitlements || {}, null, 2), publish: false,
  };
  return { mode };
}

function resourcePayload(type, form, mode) {
  if (type === "metrics") {
    const version = {
      direction: form.direction,
      display_format: form.display_format,
      implementation_type: "builtin",
      implementation_key: form.implementation_key,
      allowed_task_types: form.allowed_task_types.split(",").map((value) => value.trim()).filter(Boolean),
    };
    if (mode === "edit") return { name: form.name, description: form.description || null };
    if (mode === "version") return version;
    return { code: form.code, name: form.name, description: form.description || null, version, publish: form.publish };
  }
  if (type === "datasets") {
    if (mode === "version") return {
      id_column: form.id_column.trim(), checksum_sha256: form.checksum_sha256 || null,
      generator_config: jsonValue(form.generator_config, null),
      generator_seed: form.generator_seed === "" ? null : Number(form.generator_seed),
      generator_version: form.generator_version || null, release_notes: form.release_notes || null,
    };
    if (mode === "edit") return { name: form.name };
    return { name: form.name, source_type: form.source_type, owner_organization_id: form.owner_organization_id || null };
  }
  if (type === "tasks") {
    if (mode === "edit") return { slug: form.slug };
    const version = {
      title: form.title, short_description: form.short_description || null, description: form.description,
      task_type: form.task_type, purpose: form.purpose, difficulty: form.difficulty || null, metric_version_id: form.metric_version_id,
      submission_type: form.submission_type, evaluation_type: form.evaluation_type, rules: form.rules || null,
      dataset_version_id: form.dataset_version_id || null,
    };
    return mode === "version" ? version : {
      slug: form.slug, owner_organization_id: form.owner_organization_id || null, source_type: form.source_type, ...version,
    };
  }
  if (type === "badges") {
    const body = { name: form.name, description: form.description, icon_key: form.icon_key, color_token: form.color_token };
    return mode === "edit" ? body : { code: form.code, ...body };
  }
  if (type === "plans") {
    const body = {
      name: form.name, description: form.description || null, billing_period: form.billing_period || null,
      amount: Math.round(Number(form.amount) * 100), compare_at_amount: form.compare_at_amount === "" ? null : Math.round(Number(form.compare_at_amount) * 100),
      currency: form.currency.toUpperCase(), features: form.features.split("\n").map((value) => value.trim()).filter(Boolean),
      entitlements: jsonValue(form.entitlements, {}),
    };
    return mode === "edit" ? body : { code: form.code, ...body, publish: form.publish };
  }
  return form;
}

function AdminField({ label, children, wide = false }) {
  return <label className={wide ? "sm:col-span-2" : ""}><span className="mb-2 block text-sm font-semibold">{label}</span>{children}</label>;
}

function AdminSelect({ value, onChange, options, disabled = false }) {
  return <select value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled} className="h-10 w-full border border-border bg-background px-3 text-sm disabled:cursor-not-allowed disabled:opacity-60">{options.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>;
}

function parsePlanEntitlements(value) {
  try {
    const parsed = JSON.parse(value || "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return null;
  }
}

function entitlementInputValue(value) {
  return typeof value === "string" ? value : JSON.stringify(value);
}

function parseEntitlementInput(value) {
  const normalized = value.trim();
  if (normalized === "") return "";
  try {
    return JSON.parse(normalized);
  } catch {
    return value;
  }
}

function PlanEditorFields({ mode, form, update, input }) {
  const annual = form.billing_period === "year";
  const price = Number(form.amount) || 0;
  const comparePrice = Number(form.compare_at_amount) || 0;
  const discount = comparePrice > price && comparePrice > 0 ? Math.round((1 - price / comparePrice) * 100) : 0;
  const currencyLabel = form.currency === "RUB" ? "₽" : form.currency;
  const features = String(form.features || "").split("\n").filter((value, index, values) => value.trim() || index < values.length - 1);
  const entitlements = parsePlanEntitlements(form.entitlements);
  const entitlementEntries = entitlements ? Object.entries(entitlements) : [];
  const setFeatures = (items) => update("features", items.join("\n"));
  const addFeature = () => update("features", form.features ? `${form.features}\n` : "\n");
  const setEntitlements = (entries) => update("entitlements", JSON.stringify(Object.fromEntries(entries), null, 2));

  return <div className="space-y-7">
    <section className="grid gap-5 sm:grid-cols-2">
      {mode === "create" && <AdminField label="Код тарифа"><Input value={form.code} onChange={(event) => update("code", event.target.value.toLowerCase())} placeholder={annual ? "premium_yearly" : "premium_monthly"} className={input} /></AdminField>}
      <AdminField label="Название"><Input value={form.name} onChange={(event) => update("name", event.target.value)} placeholder="Premium" className={input} /></AdminField>
      <AdminField label="Короткое описание" wide><Textarea maxLength={10000} value={form.description} onChange={(event) => update("description", event.target.value)} placeholder="Для кого тариф и какую пользу он даёт" className="min-h-20 rounded-none" /></AdminField>
    </section>

    <section>
      <div className="mb-3"><h3 className="font-heading text-lg font-bold">Период и стоимость</h3><p className="mt-1 text-xs leading-5 text-muted-foreground">Месячный и годовой варианты создаются отдельными тарифами и отображаются в одном переключателе на странице цен.</p></div>
      <div className="grid gap-3 sm:grid-cols-2">
        {[["month", "Ежемесячный", "Оплата за один месяц"], ["year", "Годовой", "Оплата сразу за 12 месяцев"]].map(([value, label, description]) => {
          const selected = form.billing_period === value;
          return <button key={value} type="button" onClick={() => update("billing_period", value)} className={cn("flex min-h-20 items-center gap-4 border p-4 text-left transition-colors", selected ? "border-primary bg-primary/5 shadow-[inset_3px_0_0_hsl(var(--primary))]" : "border-border bg-background hover:border-primary/35")}><span className={cn("flex h-10 w-10 shrink-0 items-center justify-center border", selected ? "border-primary bg-primary text-primary-foreground" : "border-border bg-secondary text-muted-foreground")}>{value === "year" ? <CalendarClock size={19} /> : <RefreshCw size={18} />}</span><span><span className="block text-sm font-bold">{label}</span><span className="mt-1 block text-xs text-muted-foreground">{description}</span></span></button>;
        })}
      </div>
      <div className="mt-4 grid gap-5 border border-border bg-secondary/25 p-5 sm:grid-cols-2">
        <AdminField label={annual ? "Стоимость за год" : "Стоимость за месяц"}><div className="relative"><Input type="number" min="0" step="0.01" value={form.amount} onChange={(event) => update("amount", event.target.value)} className={cn(input, "pr-16 text-lg font-bold")} /><span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted-foreground">{currencyLabel || "RUB"}</span></div></AdminField>
        <AdminField label="Валюта"><Input value={form.currency} onChange={(event) => update("currency", event.target.value.toUpperCase())} maxLength={3} placeholder="RUB" className={input} /></AdminField>
        <AdminField label="Цена без скидки"><Input type="number" min="0" step="0.01" value={form.compare_at_amount} onChange={(event) => update("compare_at_amount", event.target.value)} placeholder="Необязательно" className={input} /></AdminField>
        <div className="flex items-end"><p className="min-h-10 w-full border-l-2 border-primary bg-card px-4 py-2 text-xs leading-5 text-muted-foreground">Укажите обычную сумму, например <strong className="text-foreground">6 900 ₽</strong>.</p></div>
      </div>
    </section>

    <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="space-y-6">
        <div>
          <div className="flex items-end justify-between gap-4"><div><h3 className="font-heading text-lg font-bold">Условия тарифа</h3><p className="mt-1 text-xs text-muted-foreground">Каждый пункт появится отдельной строкой на странице тарифов.</p></div><Button type="button" variant="outline" size="sm" onClick={addFeature}><Plus size={14} /> Добавить</Button></div>
          <div className="mt-3 space-y-2">{features.map((feature, index) => <div key={index} className="flex gap-2"><span className="flex h-10 w-10 shrink-0 items-center justify-center border border-emerald-500/20 bg-emerald-500/5 text-emerald-600"><CheckCircle2 size={17} /></span><Input value={feature} onChange={(event) => setFeatures(features.map((item, itemIndex) => itemIndex === index ? event.target.value : item))} placeholder={annual ? "Например: 2 месяца в подарок" : "Например: расширенная аналитика"} className={cn(input, "min-w-0 flex-1")} /><button type="button" onClick={() => setFeatures(features.filter((_, itemIndex) => itemIndex !== index))} className="flex h-10 w-10 shrink-0 items-center justify-center border border-border text-muted-foreground transition-colors hover:border-destructive/30 hover:text-destructive" aria-label="Удалить условие"><Trash2 size={15} /></button></div>)}{features.length === 0 && <button type="button" onClick={addFeature} className="w-full border border-dashed border-border p-5 text-sm text-muted-foreground hover:border-primary/40 hover:text-primary">Добавить первое преимущество</button>}</div>
        </div>

        <div>
          <div className="flex items-end justify-between gap-4"><div><h3 className="font-heading text-lg font-bold">Возможности и лимиты</h3><p className="mt-1 text-xs text-muted-foreground">Добавьте код возможности и укажите её значение: число, текст, да или нет.</p></div>{entitlements && <Button type="button" variant="outline" size="sm" onClick={() => setEntitlements([...entitlementEntries, [`option_${entitlementEntries.length + 1}`, true]])}><Plus size={14} /> Добавить</Button>}</div>
          {entitlements ? <div className="mt-3 space-y-2">{entitlementEntries.map(([key, value], index) => <div key={`${key}-${index}`} className="grid gap-2 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)_40px]"><Input value={key} onChange={(event) => setEntitlements(entitlementEntries.map((entry, itemIndex) => itemIndex === index ? [event.target.value, entry[1]] : entry))} placeholder="daily_submissions" className={cn(input, "font-mono text-xs")} /><Input value={entitlementInputValue(value)} onChange={(event) => setEntitlements(entitlementEntries.map((entry, itemIndex) => itemIndex === index ? [entry[0], parseEntitlementInput(event.target.value)] : entry))} placeholder="10" className={input} /><button type="button" onClick={() => setEntitlements(entitlementEntries.filter((_, itemIndex) => itemIndex !== index))} className="flex h-10 w-10 items-center justify-center border border-border text-muted-foreground hover:text-destructive" aria-label="Удалить лимит"><Trash2 size={15} /></button></div>)}{entitlementEntries.length === 0 && <button type="button" onClick={() => setEntitlements([["daily_submissions", 10]])} className="mt-3 w-full border border-dashed border-border p-5 text-sm text-muted-foreground hover:border-primary/40 hover:text-primary">Добавить первый лимит</button>}</div> : <div className="mt-3 border border-destructive/25 bg-destructive/5 p-4"><p className="text-sm font-semibold text-destructive">JSON содержит ошибку</p><Textarea value={form.entitlements} onChange={(event) => update("entitlements", event.target.value)} className="mt-3 min-h-32 rounded-none font-mono text-xs" /></div>}
        </div>
        {mode === "create" && <AdminCheckbox checked={form.publish} onChange={(value) => update("publish", value)} label="Сразу опубликовать тариф" />}
      </div>

      <aside className="h-fit border border-border bg-card p-5 shadow-lg lg:sticky lg:top-0">
        <div className="flex items-center justify-between gap-3"><span className="flex h-10 w-10 items-center justify-center bg-primary text-primary-foreground"><Crown size={19} /></span><span className="border border-primary/20 bg-primary/5 px-2 py-1 text-[10px] font-bold uppercase text-primary">Предпросмотр</span></div>
        <p className="mt-5 font-heading text-xl font-extrabold">{form.name || "Название тарифа"}</p><p className="mt-1 min-h-10 text-xs leading-5 text-muted-foreground">{form.description || "Краткое описание появится здесь."}</p>
        <div className="mt-5 border-y border-border py-5"><div className="flex flex-wrap items-end gap-2"><strong className="font-heading text-3xl font-extrabold">{price.toLocaleString("ru-RU")} {currencyLabel}</strong><span className="pb-1 text-xs text-muted-foreground">{annual ? "в год" : "в месяц"}</span></div>{annual && price > 0 && <p className="mt-2 text-xs font-semibold text-primary">≈ {Math.round(price / 12).toLocaleString("ru-RU")} {currencyLabel} в месяц</p>}{comparePrice > price && <p className="mt-2 text-xs text-muted-foreground"><span className="line-through">{comparePrice.toLocaleString("ru-RU")} {currencyLabel}</span>{discount > 0 && <span className="ml-2 font-bold text-emerald-600">−{discount}%</span>}</p>}</div>
        <div className="mt-5 space-y-3">{features.filter(Boolean).slice(0, 5).map((feature, index) => <p key={index} className="flex gap-2 text-xs leading-5"><CheckCircle2 size={15} className="mt-0.5 shrink-0 text-emerald-500" />{feature}</p>)}{!features.some(Boolean) && <p className="text-xs text-muted-foreground">Добавьте условия тарифа, чтобы увидеть их здесь.</p>}</div>
      </aside>
    </section>
  </div>;
}

function BadgeEditorFields({ mode, form, update, input }) {
  const selectedIcon = BADGE_EDITOR_ICONS.find(([key]) => key === form.icon_key) || BADGE_EDITOR_ICONS[0];
  const selectedColor = BADGE_EDITOR_COLORS.find(([key]) => key === form.color_token) || BADGE_EDITOR_COLORS[0];
  const PreviewIcon = selectedIcon[2];
  return <div className="grid gap-6">
    <div className="grid gap-5 sm:grid-cols-2">
      {mode === "create" && <AdminField label="Код"><Input value={form.code} onChange={(event) => update("code", event.target.value.toLowerCase())} placeholder="first_duel" className={input} /></AdminField>}
      <AdminField label="Название"><Input value={form.name} onChange={(event) => update("name", event.target.value)} placeholder="Первая победа" className={input} /></AdminField>
      <AdminField label="Описание" wide><Textarea value={form.description} onChange={(event) => update("description", event.target.value)} placeholder="За какое достижение участник получает этот бейдж" className="min-h-24 rounded-none" /></AdminField>
    </div>
    <div className="grid gap-6 border-t border-border pt-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(240px,.75fr)]">
      <div className="space-y-7">
        <fieldset><legend className="mb-3 text-sm font-semibold">Иконка</legend><div className="grid grid-cols-5 gap-2">{BADGE_EDITOR_ICONS.map(([key, label, Icon]) => <button key={key} type="button" title={label} aria-label={label} aria-pressed={form.icon_key === key} onClick={() => update("icon_key", key)} className={cn("flex aspect-square min-h-12 items-center justify-center border transition-[color,border-color,background-color,transform] hover:-translate-y-0.5", form.icon_key === key ? "border-primary bg-primary text-primary-foreground shadow-sm" : "border-border bg-background text-muted-foreground hover:border-primary/30 hover:text-primary")}><Icon size={21} /></button>)}</div></fieldset>
        <fieldset><legend className="mb-3 text-sm font-semibold">Цвет награды</legend><div className="flex flex-wrap gap-3">{BADGE_EDITOR_COLORS.map(([key, label, swatch]) => <button key={key} type="button" title={label} aria-label={label} aria-pressed={form.color_token === key} onClick={() => update("color_token", key)} className={cn("flex h-10 w-10 items-center justify-center rounded-full border-2 transition-transform hover:scale-105", form.color_token === key ? "border-foreground" : "border-transparent")}><span className={cn("h-7 w-7 rounded-full shadow-sm", swatch)} /></button>)}</div></fieldset>
      </div>
      <div className="rounded-lg border border-border bg-secondary/30 p-5 text-center"><div className={cn("relative mx-auto flex h-32 w-32 items-center justify-center rounded-full border-2 shadow-[inset_0_2px_0_rgb(255_255_255/0.5),0_12px_28px_rgb(0_0_0/0.08)]", selectedColor[3])}><span className="absolute inset-2 rounded-full border border-current opacity-25" /><span className="absolute inset-4 rounded-full border border-dashed border-current opacity-20" /><span className="flex h-16 w-16 items-center justify-center rounded-full bg-card/75 shadow-sm"><PreviewIcon size={34} strokeWidth={1.5} /></span><span className="absolute -bottom-2 flex h-7 w-7 rotate-45 items-center justify-center rounded-sm border border-current bg-card"><Star size={13} className="-rotate-45 fill-current" /></span></div><h3 className="mt-7 break-words font-heading text-xl font-extrabold leading-snug">{form.name.trim() || "Название бейджа"}</h3><p className="mt-2 break-words text-xs leading-5 text-muted-foreground">{form.description.trim() || "Описание достижения появится здесь."}</p></div>
    </div>
  </div>;
}

function ResourceFields({ type, mode, form, update, organizationOptions = [], metricOptions = [], datasetOptions = [], datasetValidation, onValidateDataset, validatingDataset = false }) {
  const input = "h-10 rounded-none bg-background";
  if (type === "metrics") return <div className="grid gap-5 sm:grid-cols-2">
    {mode === "create" && <AdminField label="Код"><Input value={form.code} onChange={(event) => update("code", event.target.value.toLowerCase())} placeholder="custom_f1" className={input} /></AdminField>}
    {mode !== "version" && <AdminField label="Название"><Input value={form.name} onChange={(event) => update("name", event.target.value)} className={input} /></AdminField>}
    {mode !== "version" && <AdminField label="Описание" wide><Textarea value={form.description} onChange={(event) => update("description", event.target.value)} className="min-h-24 rounded-none" /></AdminField>}
    {mode !== "edit" && <><AdminField label="Направление"><AdminSelect value={form.direction} onChange={(value) => update("direction", value)} options={[["maximize", "Максимизировать"], ["minimize", "Минимизировать"]]} /></AdminField><AdminField label="Формат"><Input value={form.display_format} onChange={(event) => update("display_format", event.target.value)} className={input} /></AdminField><AdminField label="Тип реализации"><Input value="Встроенная метрика платформы" disabled className={input} /></AdminField><AdminField label="Ключ реализации"><Input value={form.implementation_key} onChange={(event) => update("implementation_key", event.target.value)} placeholder="f1, roc_auc, rmse" className={input} /></AdminField><AdminField label="Типы задач через запятую" wide><Input value={form.allowed_task_types} onChange={(event) => update("allowed_task_types", event.target.value)} placeholder="classification, nlp" className={input} /></AdminField></>}
    {mode === "create" && <AdminCheckbox checked={form.publish} onChange={(value) => update("publish", value)} label="Сразу опубликовать метрику" />}
  </div>;
  if (type === "datasets") return <div className="grid gap-5 sm:grid-cols-2">
    {mode !== "version" && <AdminField label="Название" wide><Input value={form.name} onChange={(event) => update("name", event.target.value)} className={input} /></AdminField>}
    {mode === "create" && <><AdminField label="Источник"><AdminSelect value={form.source_type} onChange={(value) => update("source_type", value)} options={[["uploaded", "Загруженный"], ["synthetic", "Синтетический"]]} /></AdminField><AdminField label="Владелец"><AdminSelect value={form.owner_organization_id} onChange={(value) => update("owner_organization_id", value)} options={[["", "Платформа ML-Арена"], ...organizationOptions.map((item) => [item.id, item.label])]} /></AdminField></>}
    {mode === "version" && <><AdminField label="ID-колонка"><Input required maxLength={128} value={form.id_column} onChange={(event) => update("id_column", event.target.value)} placeholder="id" className={input} /></AdminField><AdminField label="Контрольная сумма SHA-256"><Input maxLength={64} value={form.checksum_sha256} onChange={(event) => update("checksum_sha256", event.target.value)} placeholder="Необязательно" className={input} /></AdminField><AdminField label="Версия генератора"><Input value={form.generator_version} onChange={(event) => update("generator_version", event.target.value)} placeholder="Только для synthetic" className={input} /></AdminField><AdminField label="Seed генератора"><Input type="number" value={form.generator_seed} onChange={(event) => update("generator_seed", event.target.value)} placeholder="Необязательно" className={input} /></AdminField><AdminField label="Конфигурация генератора (JSON)" wide><Textarea value={form.generator_config} onChange={(event) => update("generator_config", event.target.value)} className="min-h-28 rounded-none font-mono text-xs" /></AdminField><AdminField label="Описание версии" wide><Textarea maxLength={10000} value={form.release_notes} onChange={(event) => update("release_notes", event.target.value)} className="min-h-20 rounded-none" /></AdminField></>}
  </div>;
  if (type === "tasks") {
    const selectedDataset = datasetOptions.find((item) => item.id === form.dataset_version_id);
    const compatibleDatasets = datasetOptions.filter((item) => !item.usage_scope || item.usage_scope === form.purpose || item.id === form.dataset_version_id);
    const requiredDatasetKinds = ["participant_bundle", "public_labels", "private_labels"];
    const attachedKinds = new Set((selectedDataset?.files || []).map((file) => file.kind));
    return <div className="flex flex-col gap-7">
    <section className="order-2 grid gap-5 border-t border-border pt-6 sm:grid-cols-2">
      <div className="sm:col-span-2"><h3 className="font-heading text-lg font-bold">Постановка и проверка</h3><p className="mt-1 text-xs text-muted-foreground">Содержимое версии неизменяемо после создания. Для правок создаётся следующая версия.</p></div>
      {mode !== "version" && <AdminField label="Slug" wide><Input value={form.slug} onChange={(event) => update("slug", event.target.value.toLowerCase())} placeholder="customer-churn" className={input} /></AdminField>}
      {mode === "create" && <><AdminField label="Источник"><AdminSelect value={form.source_type} onChange={(value) => update("source_type", value)} options={[["manual", "Ручная"], ["synthetic", "Синтетическая"], ["competition_archive", "Архив соревнования"]]} /></AdminField><AdminField label="Владелец"><AdminSelect value={form.owner_organization_id} onChange={(value) => update("owner_organization_id", value)} options={[["", "Платформа ML-Арена"], ...organizationOptions.map((item) => [item.id, item.label])]} /></AdminField></>}
      {mode !== "edit" && <><AdminField label="Название" wide><Input maxLength={200} value={form.title} onChange={(event) => update("title", event.target.value)} className={input} /></AdminField><AdminField label="Краткое описание" wide><Input maxLength={500} value={form.short_description} onChange={(event) => update("short_description", event.target.value)} className={input} /></AdminField><AdminField label="Постановка" wide><Textarea maxLength={30000} value={form.description} onChange={(event) => update("description", event.target.value)} className="min-h-36 rounded-none" /></AdminField><AdminField label="Тип задачи"><AdminSelect value={form.task_type} onChange={(value) => update("task_type", value)} options={TASK_TYPE_OPTIONS} /></AdminField><AdminField label="Сложность"><Input maxLength={30} value={form.difficulty} onChange={(event) => update("difficulty", event.target.value)} className={input} /></AdminField><AdminField label="Версия метрики"><select value={form.metric_version_id} onChange={(event) => update("metric_version_id", event.target.value)} className="h-10 w-full border border-border bg-background px-3 text-sm"><option value="">Выберите метрику</option>{metricOptions.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></AdminField><AdminField label="Версия датасета"><select value={form.dataset_version_id} onChange={(event) => update("dataset_version_id", event.target.value)} className="h-10 w-full border border-border bg-background px-3 text-sm"><option value="">Выберите совместимый датасет</option>{compatibleDatasets.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></AdminField><AdminField label="Формат решения"><AdminSelect value={form.submission_type} onChange={(value) => update("submission_type", value)} options={[["predictions_csv", "CSV с предсказаниями"], ["source_code", "Исходный код"]]} /></AdminField><AdminField label="Проверка"><AdminSelect value={form.evaluation_type} onChange={(value) => update("evaluation_type", value)} options={[["metric", "Метрика"], ["test_cases", "Тесты"], ["custom", "Своя"]]} /></AdminField><AdminField label="Правила" wide><Textarea maxLength={30000} value={form.rules} onChange={(event) => update("rules", event.target.value)} className="min-h-28 rounded-none" /></AdminField></>}
    </section>
    {mode !== "edit" && <section className="order-1"><h3 className="font-heading text-xl font-bold">Сначала выберите назначение</h3><p className="mt-1 text-sm leading-6 text-muted-foreground">После первого использования версии изменить её назначение будет нельзя.</p><div className="mt-4 grid gap-3 sm:grid-cols-2">{[["competition", "Для соревнования", "Версия будет доступна при настройке соревнований."], ["duel", "Для дуэлей", "Версию можно будет подготовить и открыть для дуэлей."]].map(([value, label, text]) => <button key={value} type="button" onClick={() => { update("purpose", value); if (selectedDataset?.usage_scope && selectedDataset.usage_scope !== value) update("dataset_version_id", ""); }} className={cn("min-h-28 border p-5 text-left transition-colors", form.purpose === value ? "border-primary bg-primary/5 shadow-[inset_3px_0_0_hsl(var(--primary))]" : "border-border bg-background hover:border-primary/30")}><span className="flex items-center gap-2 text-base font-bold">{value === "competition" ? <Trophy size={18} /> : <Swords size={18} />}{label}</span><span className="mt-2 block text-xs leading-5 text-muted-foreground">{text}</span></button>)}</div>
      {form.purpose === "duel" && <div className="mt-5 border border-border bg-secondary/20 p-5"><div className="grid gap-3 sm:grid-cols-2"><div className="flex items-center gap-3 text-sm font-semibold"><CheckCircle2 size={16} className="text-emerald-600" /> Обычные дуэли включены назначением версии</div><AdminCheckbox checked={form.practice_enabled} onChange={(value) => update("practice_enabled", value)} label="Публичная практика" /><AdminCheckbox checked={form.challenge_enabled} onChange={(value) => update("challenge_enabled", value)} label="Вызов ML-Арены" /></div>{selectedDataset && <div className="mt-5 border-t border-border pt-5"><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm font-semibold">Готовность выбранного датасета</p><p className="mt-1 text-xs text-muted-foreground">Release доступен только после полного комплекта файлов и успешной проверки.</p></div><Button type="button" size="sm" variant="outline" onClick={onValidateDataset} disabled={validatingDataset || requiredDatasetKinds.some((kind) => !attachedKinds.has(kind))}>{validatingDataset ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} Проверить датасет</Button></div><div className="mt-3 grid gap-2 sm:grid-cols-2">{requiredDatasetKinds.map((kind) => { const ready = attachedKinds.has(kind); return <div key={kind} className={cn("flex items-center gap-2 border px-3 py-2 text-xs", ready ? "border-emerald-500/25 bg-emerald-500/5 text-emerald-700 dark:text-emerald-300" : "border-destructive/20 bg-destructive/5 text-destructive")}>{ready ? <CheckCircle2 size={15} /> : <CircleAlert size={15} />}<span className="font-mono">{kind}</span></div>; })}<div className={cn("flex items-center gap-2 border px-3 py-2 text-xs", datasetValidation?.status === "valid" ? "border-emerald-500/25 bg-emerald-500/5 text-emerald-700 dark:text-emerald-300" : "border-amber-500/25 bg-amber-500/5 text-amber-700 dark:text-amber-300")}>{datasetValidation?.status === "valid" ? <CheckCircle2 size={15} /> : <CircleAlert size={15} />}<span>{datasetValidation?.status === "valid" ? "Последняя проверка успешна" : "Нужна успешная проверка датасета"}</span></div></div></div>}{form.challenge_enabled && <div className="mt-6 grid gap-5 border-t border-border pt-5 sm:grid-cols-2"><AdminField label="Уровень этой версии"><AdminSelect value={form.challenge_difficulty} onChange={(value) => update("challenge_difficulty", value)} options={[["easy", "Лёгкий"], ["medium", "Средний"], ["advanced", "Продвинутый"]]} /></AdminField><AdminField label="Benchmark score"><Input type="number" step="any" value={form.benchmark_score} onChange={(event) => update("benchmark_score", event.target.value)} placeholder="0.8564" className={input} /></AdminField><AdminField label="Рейтинг benchmark"><Input type="number" min="0" value={form.benchmark_rating} onChange={(event) => update("benchmark_rating", event.target.value)} placeholder="1700" className={input} /></AdminField><AdminField label="Версия benchmark"><Input maxLength={40} value={form.benchmark_version} onChange={(event) => update("benchmark_version", event.target.value)} placeholder="benchmark-v3" className={input} /></AdminField><AdminCheckbox wide checked={form.challenge_calibrated} onChange={(value) => update("challenge_calibrated", value)} label="Benchmark проверен и откалиброван" /><div className="border-l-2 border-primary bg-primary/5 p-3 text-xs leading-5 text-muted-foreground sm:col-span-2"><strong className="text-foreground">Один уровень — одна released-версия задачи.</strong> Для полного вызова ML-Арены подготовьте три duel-версии направления: easy, medium и advanced, каждую со своим benchmark.</div></div>}</div>}
    </section>}
  </div>;
  }
  if (type === "badges") return <BadgeEditorFields mode={mode} form={form} update={update} input={input} />;
  if (type === "plans") return <PlanEditorFields mode={mode} form={form} update={update} input={input} />;
  return null;
}

function AdminCheckbox({ checked, onChange, label, wide = false }) {
  return <label className={cn("flex cursor-pointer items-center gap-3 text-sm font-semibold", wide && "sm:col-span-2")}><input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="h-4 w-4 accent-primary" />{label}</label>;
}

function taskReleasePayload(form) {
  const challenge = form.challenge_enabled;
  return {
    practice_enabled: form.practice_enabled,
    challenge_enabled: challenge,
    challenge_difficulty: challenge ? form.challenge_difficulty : null,
    benchmark_score: challenge ? String(form.benchmark_score) : null,
    benchmark_rating: challenge ? Number(form.benchmark_rating) : null,
    benchmark_version: challenge ? form.benchmark_version.trim() : null,
    challenge_calibration_status: challenge && form.challenge_calibrated ? "calibrated" : null,
  };
}

function ResourceEditorDialog({ editor, onClose, onSaved }) {
  const [form, setForm] = useState(() => resourceDefaults(editor?.type, editor?.item, editor?.mode));
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const { toast } = useToast();
  const taskReferencesEnabled = editor?.type === "tasks" && editor?.mode !== "edit";
  const organizationReferencesEnabled = ["tasks", "datasets"].includes(editor?.type) && editor?.mode === "create";
  const organizationsQuery = useQuery({ queryKey: ["admin", "resource-organization-options"], queryFn: () => api.admin.organizations({ limit: 50, offset: 0 }), enabled: organizationReferencesEnabled });
  const metricsQuery = useQuery({ queryKey: ["admin", "task-metric-options"], queryFn: () => api.admin.metrics({ limit: 50, offset: 0 }), enabled: taskReferencesEnabled });
  const datasetsQuery = useQuery({ queryKey: ["admin", "task-dataset-options"], queryFn: () => api.admin.datasets({ limit: 50, offset: 0 }), enabled: taskReferencesEnabled });
  const datasetValidationQuery = useQuery({ queryKey: ["admin", "task-dataset-validation", form?.dataset_version_id], queryFn: () => api.admin.datasetValidation(form.dataset_version_id), enabled: Boolean(taskReferencesEnabled && form?.purpose === "duel" && form?.dataset_version_id), retry: false });
  const validateTaskDataset = useMutation({
    mutationFn: () => api.admin.validateDatasetVersion(form.dataset_version_id),
    onSuccess: async () => { await datasetValidationQuery.refetch(); toast({ title: "Датасет проверен" }); },
    onError: (validationError) => setError(apiErrorMessage(validationError)),
  });
  const organizationOptions = listRows(organizationsQuery.data).filter((item) => item.status !== "archived").map((item) => ({ id: item.id, label: item.name || item.slug || item.id }));
  const metricOptions = listRows(metricsQuery.data).filter((item) => item.status === "active" && item.current_version?.id).map((item) => ({ id: item.current_version.id, label: `${item.name || item.code} · версия ${item.current_version.version}` }));
  const datasetOptions = listRows(datasetsQuery.data).filter((item) => item.status !== "archived" && item.current_version?.id).map((item) => ({ id: item.current_version.id, label: `${item.name} · версия ${item.current_version.version}${item.current_version.usage_scope ? ` · ${item.current_version.usage_scope}` : " · не закреплён"}`, files: item.current_version.files || [], usage_scope: item.current_version.usage_scope || null }));
  useEffect(() => {
    setForm(resourceDefaults(editor?.type, editor?.item, editor?.mode));
    setError("");
  }, [editor]);
  if (!editor) return null;
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const save = async () => {
    setPending(true);
    setError("");
    try {
      if (editor.type === "datasets" && editor.mode === "version" && !form.id_column.trim()) {
        throw new Error("Укажите ID-колонку датасета.");
      }
      if (editor.type === "plans" && (!form.name.trim() || (editor.mode === "create" && !form.code.trim()))) {
        throw new Error("Укажите название и код тарифа.");
      }
      if (editor.type === "plans" && (!Number.isFinite(Number(form.amount)) || Number(form.amount) < 0)) {
        throw new Error("Укажите корректную стоимость тарифа.");
      }
      if (editor.type === "plans" && form.compare_at_amount !== "" && Number(form.compare_at_amount) < Number(form.amount)) {
        throw new Error("Цена до скидки не может быть меньше текущей цены.");
      }
      if (editor.type === "plans" && form.currency.trim().length !== 3) {
        throw new Error("Укажите трёхбуквенный код валюты, например RUB.");
      }
      if (editor.type === "tasks" && editor.mode !== "edit" && !form.metric_version_id) {
        throw new Error("Выберите версию метрики. Если список пуст, сначала создайте метрику и её версию.");
      }
      if (editor.type === "tasks" && editor.mode !== "edit" && !form.dataset_version_id) {
        throw new Error("Выберите версию датасета. Если список пуст, сначала создайте датасет и его версию.");
      }
      if (editor.type === "tasks" && editor.mode !== "edit" && !["competition", "duel"].includes(form.purpose)) {
        throw new Error("Выберите назначение версии: соревнование или дуэль.");
      }
      const selectedTaskDataset = datasetOptions.find((item) => item.id === form.dataset_version_id);
      if (editor.type === "tasks" && editor.mode !== "edit" && selectedTaskDataset?.usage_scope && selectedTaskDataset.usage_scope !== form.purpose) {
        throw new Error(`Датасет уже закреплён с usage_scope=${selectedTaskDataset.usage_scope}. Выберите совместимую версию.`);
      }
      if (editor.type === "tasks" && editor.mode !== "edit" && form.purpose === "duel" && datasetValidationQuery.data?.status !== "valid") {
        throw new Error("Перед выпуском в дуэли запустите проверку датасета и убедитесь, что она завершилась успешно.");
      }
      if (editor.type === "tasks" && editor.mode !== "edit" && form.purpose === "duel" && form.challenge_enabled
        && (!String(form.benchmark_score).trim() || !String(form.benchmark_rating).trim() || !form.benchmark_version.trim() || !form.challenge_calibrated)) {
        throw new Error("Для вызова ML-Арены заполните benchmark, его рейтинг и версию, затем подтвердите калибровку.");
      }
      const body = resourcePayload(editor.type, form, editor.mode);
      let result;
      if (editor.type === "metrics") result = editor.mode === "create" ? await api.admin.createMetric(body) : editor.mode === "edit" ? await api.admin.updateMetric(editor.item.id, body) : await api.admin.createMetricVersion(editor.item.id, body);
      if (editor.type === "datasets") result = editor.mode === "create" ? await api.admin.createDataset(body) : editor.mode === "edit" ? await api.admin.updateDataset(editor.item.id, body) : await api.admin.createDatasetVersion(editor.item.id, body);
      if (editor.type === "tasks") result = editor.mode === "create" ? await api.admin.createTask(body) : editor.mode === "edit" ? await api.admin.updateTask(editor.item.id, body) : await api.admin.createTaskVersion(editor.item.id, body);
      if (editor.type === "badges") result = editor.mode === "create" ? await api.admin.createBadge(body) : await api.admin.updateBadge(editor.item.id, body);
      if (editor.type === "plans") result = editor.mode === "create" ? await api.admin.createBillingPlan(body) : await api.admin.updateBillingPlan(editor.item.id, body);
      if (editor.type === "tasks" && editor.mode !== "edit" && form.purpose === "duel") {
        const taskId = result?.id || editor.item?.id;
        const versionId = result?.current_version?.id || result?.current_version_id;
        try {
          await api.admin.releaseTaskVersion(taskId, versionId, taskReleasePayload(form));
        } catch (releaseError) {
          onSaved(result);
          toast({ title: "Задача сохранена как черновик", description: `Не удалось открыть задачу для дуэлей: ${apiErrorMessage(releaseError)}`, variant: "destructive" });
          return;
        }
      }
      onSaved(result);
    } catch (saveError) {
      setError(saveError instanceof SyntaxError ? "Проверьте корректность JSON-полей." : apiErrorMessage(saveError));
    } finally {
      setPending(false);
    }
  };
  const names = { metrics: "метрику", datasets: "датасет", tasks: "задачу", badges: "бейдж", plans: "тариф" };
  const title = editor.mode === "create" ? `Создать ${names[editor.type]}` : editor.mode === "version" ? "Создать новую версию" : `Редактировать ${names[editor.type]}`;
  const referencesLoading = (taskReferencesEnabled && (metricsQuery.isLoading || datasetsQuery.isLoading || datasetValidationQuery.isLoading)) || (organizationReferencesEnabled && organizationsQuery.isLoading);
  return <Dialog.Root open onOpenChange={(open) => !open && !pending && onClose()}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm" /><Dialog.Content className={cn("fixed left-1/2 top-1/2 z-[101] flex max-h-[92vh] w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden border border-border bg-card shadow-2xl focus:outline-none", ["plans", "tasks"].includes(editor.type) ? "max-w-5xl" : "max-w-3xl")}><div className="flex items-start justify-between gap-5 border-b border-border p-5 md:px-6"><div><Dialog.Title className="font-heading text-2xl font-extrabold">{title}</Dialog.Title><Dialog.Description className="mt-1 text-sm text-muted-foreground">Заполните обязательные поля и сохраните изменения.</Dialog.Description></div><button type="button" onClick={onClose} className="flex h-9 w-9 items-center justify-center border border-border"><X size={17} /></button></div><div className="min-h-0 flex-1 overflow-y-auto p-5 md:p-6"><ResourceFields type={editor.type} mode={editor.mode} form={form} update={update} organizationOptions={organizationOptions} metricOptions={metricOptions} datasetOptions={datasetOptions} datasetValidation={datasetValidationQuery.data} onValidateDataset={() => validateTaskDataset.mutate()} validatingDataset={validateTaskDataset.isPending} />{(organizationsQuery.error || metricsQuery.error || datasetsQuery.error) && <div className="mt-5"><ErrorState compact error={organizationsQuery.error || metricsQuery.error || datasetsQuery.error} /></div>}{error && <div className="mt-5 border border-destructive/25 bg-destructive/5 p-3 text-sm text-destructive">{error}</div>}</div><div className="flex justify-end gap-2 border-t border-border bg-card/95 p-4"><Button variant="outline" onClick={onClose} disabled={pending}>Отмена</Button><Button onClick={save} disabled={pending || referencesLoading}>{pending ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Сохранить</Button></div></Dialog.Content></Dialog.Portal></Dialog.Root>;
}

function TaskReleaseDialog({ task, tasks, onClose, onSaved }) {
  const version = task?.current_version;
  const [form, setForm] = useState(() => resourceDefaults("tasks", task, "release"));
  const [error, setError] = useState("");
  const datasetsQuery = useQuery({ queryKey: ["admin", "task-release-datasets"], queryFn: () => api.admin.datasets({ limit: 100, offset: 0 }), enabled: Boolean(task) });
  const dataset = listRows(datasetsQuery.data).find((item) => item.current_version?.id === version?.dataset_version_id);
  const datasetFiles = dataset?.current_version?.files || [];
  const requiredKinds = ["participant_bundle", "public_labels", "private_labels"];
  const attachedKinds = new Set(datasetFiles.map((file) => file.kind));
  const datasetValidation = useQuery({ queryKey: ["admin", "task-release-validation", version?.dataset_version_id], queryFn: () => api.admin.datasetValidation(version.dataset_version_id), enabled: Boolean(version?.dataset_version_id), retry: false });
  const validateDataset = useMutation({ mutationFn: () => api.admin.validateDatasetVersion(version.dataset_version_id), onSuccess: () => datasetValidation.refetch(), onError: (validationError) => setError(apiErrorMessage(validationError)) });
  const mutation = useMutation({
    mutationFn: () => api.admin.releaseTaskVersion(task.id, version.id, taskReleasePayload(form)),
    onSuccess: onSaved,
    onError: (releaseError) => setError(apiErrorMessage(releaseError)),
  });
  useEffect(() => {
    setForm(resourceDefaults("tasks", task, "release"));
    setError("");
  }, [task]);
  if (!task || !version) return null;
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const challengeCoverage = ["easy", "medium", "advanced"].map((difficulty) => ({
    difficulty,
    ready: tasks.some((item) => item.current_version?.task_type === version.task_type
      && item.current_version?.purpose === "duel"
      && item.current_version?.exposure_status === "released"
      && item.current_version?.challenge_enabled
      && item.current_version?.challenge_difficulty === difficulty),
  }));
  const submit = () => {
    setError("");
    if (version.purpose !== "duel") {
      setError("Release доступен только для версии с purpose=duel. Сначала измените назначение private-версии.");
      return;
    }
    if (requiredKinds.some((kind) => !attachedKinds.has(kind))) {
      setError("В датасете нет полного комплекта participant_bundle, public_labels и private_labels.");
      return;
    }
    if (datasetValidation.data?.status !== "valid") {
      setError("Перед release запустите проверку датасета и исправьте все замечания.");
      return;
    }
    if (form.challenge_enabled && (!String(form.benchmark_score).trim() || !String(form.benchmark_rating).trim() || !form.benchmark_version.trim() || !form.challenge_calibrated)) {
      setError("Заполните все benchmark-поля и подтвердите калибровку.");
      return;
    }
    mutation.mutate();
  };
  return <Dialog.Root open onOpenChange={(open) => !open && !mutation.isPending && onClose()}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm" /><Dialog.Content className="fixed left-1/2 top-1/2 z-[101] flex max-h-[92vh] w-[calc(100%-2rem)] max-w-3xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden border border-border bg-card shadow-2xl focus:outline-none"><div className="flex items-start justify-between gap-4 border-b border-border p-5 md:px-6"><div><Dialog.Title className="font-heading text-2xl font-extrabold">Выпуск duel-версии</Dialog.Title><Dialog.Description className="mt-1 text-sm text-muted-foreground">{version.title} · версия {version.version} · purpose={version.purpose || "не задан"}</Dialog.Description></div><button type="button" onClick={onClose} className="flex h-9 w-9 items-center justify-center border border-border"><X size={17} /></button></div><div className="min-h-0 flex-1 overflow-y-auto p-5 md:p-6"><div className="border-l-2 border-primary bg-primary/5 p-4 text-sm leading-6"><p className="font-semibold">Release навсегда закрепляет purpose=duel и usage_scope=duel.</p><p className="mt-1 text-muted-foreground">Обычные дуэли доступны автоматически. Дополнительно можно включить практику и вызов ML-Арены.</p></div><div className="mt-5 border border-border p-4"><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm font-semibold">Проверка готовности датасета</p><p className="mt-1 text-xs text-muted-foreground">{dataset?.name || "Датасет версии задачи"} · usage_scope={dataset?.current_version?.usage_scope || "не закреплён"}</p></div><Button type="button" size="sm" variant="outline" onClick={() => validateDataset.mutate()} disabled={validateDataset.isPending || requiredKinds.some((kind) => !attachedKinds.has(kind))}>{validateDataset.isPending ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} Проверить</Button></div><div className="mt-3 grid gap-2 sm:grid-cols-2">{requiredKinds.map((kind) => { const ready = attachedKinds.has(kind); return <div key={kind} className={cn("flex items-center gap-2 border px-3 py-2 text-xs", ready ? "border-emerald-500/25 bg-emerald-500/5 text-emerald-700 dark:text-emerald-300" : "border-destructive/20 bg-destructive/5 text-destructive")}>{ready ? <CheckCircle2 size={14} /> : <CircleAlert size={14} />}<span className="font-mono">{kind}</span></div>; })}<div className={cn("flex items-center gap-2 border px-3 py-2 text-xs", datasetValidation.data?.status === "valid" ? "border-emerald-500/25 bg-emerald-500/5 text-emerald-700 dark:text-emerald-300" : "border-amber-500/25 bg-amber-500/5 text-amber-700 dark:text-amber-300")}>{datasetValidation.data?.status === "valid" ? <CheckCircle2 size={14} /> : <CircleAlert size={14} />}{datasetValidation.data?.status === "valid" ? "Validation пройдена" : "Validation не пройдена"}</div></div></div><div className="mt-6 grid gap-4 sm:grid-cols-2"><div className="flex items-center gap-3 text-sm font-semibold"><CheckCircle2 size={16} className="text-emerald-600" /> Обычные дуэли включены</div><AdminCheckbox checked={form.practice_enabled} onChange={(value) => update("practice_enabled", value)} label="Публичная практика" /><AdminCheckbox checked={form.challenge_enabled} onChange={(value) => update("challenge_enabled", value)} label="Вызов ML-Арены" /></div>{form.challenge_enabled && <div className="mt-6 space-y-6 border-t border-border pt-6"><div><p className="text-sm font-semibold">Покрытие уровней для направления</p><div className="mt-3 grid grid-cols-3 gap-2">{challengeCoverage.map(({ difficulty, ready }) => <div key={difficulty} className={cn("border p-3 text-center", ready ? "border-emerald-500/25 bg-emerald-500/5" : "border-border bg-secondary/25")}><p className="text-xs font-bold">{{ easy: "Лёгкий", medium: "Средний", advanced: "Продвинутый" }[difficulty]}</p><p className={cn("mt-1 text-[10px]", ready ? "text-emerald-600" : "text-muted-foreground")}>{ready ? "Настроен" : "Нет задачи"}</p></div>)}</div></div><div className="grid gap-5 sm:grid-cols-2"><AdminField label="Уровень этой версии"><AdminSelect value={form.challenge_difficulty} onChange={(value) => update("challenge_difficulty", value)} options={[["easy", "Лёгкий"], ["medium", "Средний"], ["advanced", "Продвинутый"]]} /></AdminField><AdminField label="Benchmark score"><Input type="number" step="any" value={form.benchmark_score} onChange={(event) => update("benchmark_score", event.target.value)} placeholder="0.8564" className="rounded-none" /></AdminField><AdminField label="Рейтинг benchmark"><Input type="number" min="0" value={form.benchmark_rating} onChange={(event) => update("benchmark_rating", event.target.value)} placeholder="1700" className="rounded-none" /></AdminField><AdminField label="Версия benchmark"><Input maxLength={40} value={form.benchmark_version} onChange={(event) => update("benchmark_version", event.target.value)} placeholder="benchmark-v3" className="rounded-none" /></AdminField><AdminCheckbox wide checked={form.challenge_calibrated} onChange={(value) => update("challenge_calibrated", value)} label="Benchmark проверен и откалиброван" /></div><p className="border-l-2 border-primary bg-primary/5 p-3 text-xs leading-5 text-muted-foreground">Для полного вызова нужны три released duel-версии направления, каждая со своим уровнем и benchmark.</p></div>}{error && <div className="mt-6 border border-destructive/25 bg-destructive/5 p-3 text-sm text-destructive">{error}</div>}</div><div className="flex justify-end gap-2 border-t border-border p-4 md:px-6"><Button variant="outline" onClick={onClose} disabled={mutation.isPending}>Отмена</Button><Button onClick={submit} disabled={mutation.isPending || datasetsQuery.isLoading || datasetValidation.isLoading || version.purpose !== "duel"}>{mutation.isPending ? <Loader2 size={16} className="animate-spin" /> : <ArrowUpRight size={16} />} Выпустить версию</Button></div></Dialog.Content></Dialog.Portal></Dialog.Root>;
}

function DatasetFilesDialog({ datasetId, permissions, onClose, onSaved }) {
  const { toast } = useToast();
  const [file, setFile] = useState(null);
  const [kind, setKind] = useState("participant_bundle");
  const [visibility, setVisibility] = useState("participant");
  const [pending, setPending] = useState(false);
  const [deletingFileId, setDeletingFileId] = useState(null);
  const [downloadingFileId, setDownloadingFileId] = useState(null);
  const [error, setError] = useState("");
  const [showValidation, setShowValidation] = useState(false);
  useEffect(() => {
    setError("");
    setFile(null);
    setShowValidation(false);
  }, [datasetId]);
  const query = useQuery({ queryKey: ["admin", "dataset", datasetId], queryFn: () => api.admin.dataset(datasetId), enabled: Boolean(datasetId) });
  const version = query.data?.current_version;
  const files = version?.files || [];
  const validation = useQuery({ queryKey: ["admin", "dataset-validation", version?.id], queryFn: () => api.admin.datasetValidation(version.id), enabled: Boolean(version?.id) && showValidation, retry: false });
  const validate = useMutation({ mutationFn: () => api.admin.validateDatasetVersion(version.id), onSuccess: () => { setShowValidation(true); validation.refetch(); onSaved(); }, onError: (validationError) => setError(validationError.message) });
  if (!datasetId) return null;
  const attach = async () => {
    if (!file || !version?.id) return;
    setPending(true);
    setError("");
    try {
      const upload = await uploadFile(file, "task_dataset");
      const requiredVisibility = kind === "participant_bundle" ? "participant" : ["public_labels", "private_labels"].includes(kind) ? "evaluator_only" : visibility;
      await api.admin.attachDatasetFile(datasetId, version.id, { upload_id: upload.id, kind, visibility: requiredVisibility, position: files.length });
      setFile(null);
      await query.refetch();
      onSaved();
    } catch (uploadError) {
      setError(uploadError.message);
    } finally {
      setPending(false);
    }
  };
  const removeFile = async (entry) => {
    if (!version?.id || !window.confirm(`Удалить файл «${entry.file?.original_filename || entry.kind}»?`)) return;
    setDeletingFileId(entry.id);
    setError("");
    try {
      await api.admin.deleteDatasetFile(datasetId, version.id, entry.id);
      await query.refetch();
      if (showValidation) await validation.refetch();
      onSaved();
    } catch (deleteError) {
      setError(deleteError.status === 409
        ? "Эта версия уже используется. Создайте новую версию датасета и измените файлы в ней."
        : deleteError.message);
    } finally {
      setDeletingFileId(null);
    }
  };
  const downloadFile = async (entry) => {
    setDownloadingFileId(entry.id);
    setError("");
    try {
      await api.admin.downloadDatasetFile(entry.id);
      toast({ title: "Скачивание началось" });
    } catch (downloadError) {
      const message = downloadError.message || "Не удалось скачать файл";
      setError(message);
      toast({ title: "Не удалось скачать файл", description: message, variant: "destructive" });
    } finally {
      setDownloadingFileId(null);
    }
  };
  const lockedVisibility = kind === "participant_bundle" ? "participant" : ["public_labels", "private_labels"].includes(kind) ? "evaluator_only" : null;
return <Dialog.Root open onOpenChange={(open) => !open && !pending && onClose()}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm" /><Dialog.Content className="fixed left-1/2 top-1/2 z-[101] flex max-h-[90vh] w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden border border-border bg-card shadow-2xl focus:outline-none"><div className="flex items-start justify-between gap-4 border-b border-border p-5"><div><Dialog.Title className="font-heading text-2xl font-extrabold">Файлы датасета</Dialog.Title><Dialog.Description className="mt-1 text-sm text-muted-foreground">Текущая версия {version?.version ?? "—"} · использование: {version?.usage_scope || "ещё не закреплено"}</Dialog.Description></div><button type="button" onClick={onClose} className="flex h-9 w-9 items-center justify-center border border-border"><X size={17} /></button></div><div className="min-h-0 flex-1 overflow-y-auto p-5"><div className="divide-y divide-border border border-border">{files.length ? files.map((entry) => <div key={entry.id} className="grid gap-x-4 gap-y-2 px-4 py-3 text-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center lg:grid-cols-[minmax(150px,.8fr)_minmax(0,1.2fr)_120px_auto]"><span className="min-w-0 break-words font-semibold">{entry.kind}</span><span className="min-w-0 break-all text-muted-foreground">{entry.file?.original_filename || entry.id}</span><span className="text-muted-foreground sm:col-start-1 lg:col-start-auto">{entry.visibility}</span><div className="flex flex-wrap gap-2 sm:col-start-2 sm:row-span-2 sm:row-start-1 sm:justify-end lg:col-start-auto lg:row-span-1 lg:row-start-auto">{(entry.visibility !== "evaluator_only" || can(permissions, "datasets.answers.read")) && <Button size="sm" variant="outline" onClick={() => downloadFile(entry)} disabled={Boolean(downloadingFileId)}>{downloadingFileId === entry.id && <Loader2 size={14} className="animate-spin" />} Скачать</Button>}{can(permissions, "datasets.write") && <Button size="sm" variant="outline" className="text-destructive hover:text-destructive" onClick={() => removeFile(entry)} disabled={Boolean(deletingFileId)} aria-label={`Удалить ${entry.file?.original_filename || entry.kind}`}>{deletingFileId === entry.id ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />} Удалить</Button>}</div></div>) : <p className="p-5 text-sm text-muted-foreground">Файлы ещё не прикреплены.</p>}</div>{version && <div className="mt-4 flex flex-wrap gap-2"><Button variant="outline" onClick={() => setShowValidation(true)}><Search size={15} /> Последняя проверка</Button>{can(permissions, "datasets.validate") && <Button variant="outline" onClick={() => validate.mutate()} disabled={validate.isPending}>{validate.isPending ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />} Проверить сейчас</Button>}</div>}{showValidation && <div className="mt-4 border border-border bg-background p-4">{validation.isLoading ? <p className="text-sm text-muted-foreground">Загружаем результат…</p> : validation.error ? <p className="text-sm text-muted-foreground">Проверка ещё не запускалась.</p> : <><div className="flex items-center justify-between"><p className="font-semibold">Результат проверки</p><Status value={validation.data?.status} /></div><div className="mt-3 space-y-2">{(validation.data?.checks || []).map((check) => <div key={check.code} className="flex gap-2 text-sm">{check.passed ? <CheckCircle2 size={16} className="shrink-0 text-emerald-500" /> : <CircleAlert size={16} className="shrink-0 text-destructive" />}<span>{check.message}</span></div>)}</div></>}</div>}{version ? <div className="mt-6 grid gap-4 sm:grid-cols-2"><AdminField label="Назначение"><AdminSelect value={kind} onChange={(value) => { setKind(value); if (value === "participant_bundle") setVisibility("participant"); else if (["public_labels", "private_labels"].includes(value)) setVisibility("evaluator_only"); }} options={[["participant_bundle", "Данные участника (ZIP)"], ["public_labels", "Публичные ответы (CSV)"], ["private_labels", "Приватные ответы (CSV)"], ["baseline", "Бейзлайн"], ["statement_attachment", "Материал условия"]]} /></AdminField><AdminField label="Видимость"><AdminSelect value={lockedVisibility || visibility} onChange={setVisibility} disabled={Boolean(lockedVisibility)} options={[["participant", "Участникам"], ["public", "Публично"], ["organizer", "Организатору"], ["admin", "Администраторам"], ["evaluator_only", "Только проверяющей системе"]]} /></AdminField><AdminField label="Файл" wide><Input type="file" accept={kind === "participant_bundle" ? ".zip,application/zip" : ["public_labels", "private_labels"].includes(kind) ? ".csv,text/csv,application/csv" : kind === "baseline" ? ".py,.ipynb,text/x-python,application/x-ipynb+json" : ".csv,.json,.pdf,.zip"} onChange={(event) => setFile(event.target.files?.[0] || null)} className="h-11 rounded-none" /></AdminField>{error && <div className="border border-destructive/25 bg-destructive/5 p-3 text-sm text-destructive sm:col-span-2">{error}</div>}<div className="flex justify-end sm:col-span-2"><Button onClick={attach} disabled={!file || pending}>{pending ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />} Загрузить и прикрепить</Button></div></div> : <p className="mt-6 border border-amber-500/25 bg-amber-500/5 p-4 text-sm">Сначала создайте версию датасета.</p>}</div></Dialog.Content></Dialog.Portal></Dialog.Root>;
}

function AdminCustomMetricDialog({ metric, onClose, onSaved }) {
  return <CustomMetricDialog metric={metric} onClose={onClose} onSaved={onSaved} />;
}

const RESOURCE_TYPES = {
  datasets: { label: "Датасеты", singular: "датасет", icon: Database, query: api.admin.datasets, permission: "datasets.read", write: "datasets.write" },
  metrics: { label: "Метрики", singular: "метрику", icon: Gauge, query: api.admin.metrics, permission: "metrics.read", write: "metrics.write" },
  tasks: { label: "Задачи", singular: "задачу", icon: ClipboardCheck, query: api.admin.tasks, permission: "datasets.read", write: "datasets.write" },
  badges: { label: "Бейджи", singular: "бейдж", icon: BadgeCheck, query: api.admin.badges, permission: "settings.manage", write: "settings.manage" },
  plans: { label: "Тарифы", singular: "тариф", icon: SlidersHorizontal, query: api.admin.billingPlans, permission: "settings.manage", write: "settings.manage" },
  subscriptions: { label: "Подписки", singular: "подписку", icon: FileText, query: api.admin.subscriptions, permission: "subscriptions.read", write: "subscriptions.write" },
};

function ResourcesSection({ permissions, requestAction, isSuperAdmin, initialResource = "datasets" }) {
  const available = Object.entries(RESOURCE_TYPES).filter(([, resource]) => can(permissions, resource.permission));
  const [active, setActive] = useState(available.some(([id]) => id === initialResource) ? initialResource : available[0]?.[0] || "datasets");
  const [editor, setEditor] = useState(null);
  const [customMetricOpen, setCustomMetricOpen] = useState(false);
  const [customMetricTarget, setCustomMetricTarget] = useState(null);
  const [downloadingVersionId, setDownloadingVersionId] = useState(null);
  const [datasetFilesId, setDatasetFilesId] = useState(null);
  const [taskRelease, setTaskRelease] = useState(null);
  const [validationFeedback, setValidationFeedback] = useState({});
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const current = RESOURCE_TYPES[active];
  const query = useQuery({ queryKey: ["admin", "resources", active], queryFn: () => current.query({ limit: 50, offset: 0 }), enabled: Boolean(current), placeholderData: keepPreviousData });
  const rows = listRows(query.data);
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["admin", "resources", active] });
  const saved = () => { invalidate(); setEditor(null); toast({ title: "Ресурс сохранён" }); };
  const run = (item, title, description, action, options = {}) => requestAction({ title, description, confirm: title, danger: options.danger, reason: options.reason ?? false, run: action, invalidate: ["admin", "resources", active], successToast: options.successToast, onSuccess: options.onSuccess });
  const downloadSource = async (item) => {
    const versionId = item.current_version.id;
    setDownloadingVersionId(versionId);
    try {
      await downloadMetricImplementation(item);
      toast({ title: "Реализация скачана" });
    } catch (error) {
      toast({ title: "Не удалось скачать реализацию", description: error.message, variant: "destructive" });
    } finally {
      setDownloadingVersionId(null);
    }
  };
  const actions = (item) => {
    const sourceAction = active === "metrics" && item.current_version?.id && <ActionButton onClick={() => downloadSource(item)} disabled={Boolean(downloadingVersionId)} title="Скачать исходный код текущей версии"><Download size={13} /> {downloadingVersionId === item.current_version.id ? "Скачиваем..." : "Скачать реализацию"}</ActionButton>;
    if (!can(permissions, current.write)) return sourceAction ? <ActionMenu>{sourceAction}</ActionMenu> : null;
    if (active === "subscriptions") return <ActionMenu>{item.status === "active" && <ActionButton onClick={() => run(item, "Приостановить подписку", `Подписка ${item.id}`, () => api.admin.subscriptionAction(item.id, "pause"))}><Pause size={13} /> Пауза</ActionButton>}{["active", "paused"].includes(item.status) && <ActionButton tone="danger" onClick={() => run(item, "Отменить подписку", `Подписка ${item.id}`, () => api.admin.subscriptionAction(item.id, "cancel"), { danger: true })}><X size={13} /> Отменить</ActionButton>}</ActionMenu>;
    return <ActionMenu>
      {sourceAction}
      <ActionButton onClick={() => setEditor({ type: active, mode: "edit", item })}><Pencil size={13} /> Изменить</ActionButton>
      {["metrics", "datasets", "tasks"].includes(active) && item.status !== "archived" && <ActionButton tone="primary" onClick={() => { if (active === "metrics" && item.current_version?.implementation_type === "custom") { setCustomMetricTarget(item); setCustomMetricOpen(true); } else setEditor({ type: active, mode: "version", item }); }}><Plus size={13} /> Версия</ActionButton>}
      {active === "datasets" && <ActionButton onClick={() => setDatasetFilesId(item.id)}><Upload size={13} /> Файлы</ActionButton>}
      {active === "datasets" && item.current_version?.id && can(permissions, "datasets.validate") && <ActionButton tone="primary" onClick={() => run(item, "Проверить датасет", "Будут проверены структура и доступность файлов текущей версии.", async () => { await api.admin.validateDatasetVersion(item.current_version.id); return api.admin.datasetValidation(item.current_version.id).catch(() => null); }, { successToast: (result) => result?.status === "valid" ? { title: "Датасет проверен: всё в порядке" } : result?.status ? { title: "Проверка завершена: найдены замечания", description: "Подробности: Файлы → Последняя проверка", variant: "destructive" } : { title: "Проверка завершена", description: "Откройте Файлы → Последняя проверка, чтобы увидеть результат." }, onSuccess: (result) => setValidationFeedback((previous) => ({ ...previous, [item.id]: result?.status === "valid" ? "Датасет проверен: всё в порядке" : result?.status ? "Есть замечания. Откройте Файлы → Последняя проверка." : "Проверка завершена. Результат доступен в разделе Файлы." })) })}><CheckCircle2 size={13} /> Проверить</ActionButton>}
      {active === "metrics" && item.status !== "active" && <ActionButton tone="primary" onClick={() => run(item, "Опубликовать метрику", displayName(item), () => api.admin.metricAction(item.id, "publish"))}><Play size={13} /> Опубликовать</ActionButton>}
      {active === "metrics" && item.current_version?.implementation_type === "custom" && item.current_version?.moderation_status === "approved" && can(permissions, "metrics.disable") && <ActionButton tone="danger" onClick={() => run(item, "Отключить версию метрики", "Новые расчёты с этой версией будут запрещены.", () => api.admin.metricVersionAction(item.current_version.id, "disable", "Отключена администратором"), { danger: true })}><Ban size={13} /> Отключить версию</ActionButton>}
      {active === "tasks" && item.current_version?.id && item.current_version?.exposure_status === "private" && !item.current_version?.purpose_locked_at && item.status !== "archived" && <ActionButton onClick={() => { const nextPurpose = item.current_version.purpose === "duel" ? "competition" : "duel"; run(item, "Изменить назначение версии", `Назначение будет изменено на ${nextPurpose}. После первого использования изменить его будет нельзя.`, () => api.admin.updateTaskVersionPurpose(item.id, item.current_version.id, nextPurpose)); }}><RefreshCw size={13} /> Сменить на {item.current_version.purpose === "duel" ? "соревнование" : "дуэли"}</ActionButton>}
      {active === "tasks" && item.current_version?.id && item.current_version?.purpose === "duel" && item.current_version?.exposure_status === "private" && item.status !== "archived" && <ActionButton tone="primary" onClick={() => setTaskRelease(item)}><ArrowUpRight size={13} /> Выпустить для дуэлей</ActionButton>}
      {active === "plans" && item.status !== "active" && <ActionButton tone="primary" onClick={() => run(item, "Опубликовать тариф", displayName(item), () => api.admin.billingPlanAction(item.id, "publish"))}><Play size={13} /> Опубликовать</ActionButton>}
      {active === "metrics" && item.status !== "archived" && <ActionButton tone="danger" onClick={() => run(item, "Архивировать метрику", displayName(item), () => api.admin.metricAction(item.id, "archive"), { danger: true })}><Archive size={13} /></ActionButton>}
      {active === "datasets" && item.status !== "archived" && <ActionButton tone="danger" onClick={() => run(item, "Архивировать датасет", displayName(item), () => api.admin.archiveDataset(item.id), { danger: true })}><Archive size={13} /></ActionButton>}
      {active === "datasets" && item.status === "archived" && <ActionButton tone="primary" onClick={() => run(item, "Восстановить датасет", displayName(item), () => api.admin.restoreDataset(item.id))}><RotateCcw size={13} /> Восстановить</ActionButton>}
      {active === "tasks" && item.status !== "archived" && <ActionButton tone="danger" onClick={() => run(item, "Архивировать задачу", displayName(item), () => api.admin.taskAction(item.id, "archive"), { danger: true })}><Archive size={13} /></ActionButton>}
      {active === "badges" && item.status !== "archived" && <ActionButton tone="danger" onClick={() => run(item, "Архивировать бейдж", displayName(item), () => api.admin.archiveBadge(item.id), { danger: true })}><Archive size={13} /></ActionButton>}
      {active === "plans" && item.status !== "archived" && <ActionButton tone="danger" onClick={() => run(item, "Архивировать тариф", displayName(item), () => api.admin.billingPlanAction(item.id, "archive"), { danger: true })}><Archive size={13} /></ActionButton>}
      {item.status === "draft" && ["metrics", "datasets", "tasks", "plans"].includes(active) && <ActionButton tone="danger" onClick={() => run(item, `Удалить ${current.singular}`, "Физическое удаление возможно только если ресурс нигде не используется.", () => active === "metrics" ? api.admin.deleteMetric(item.id) : active === "datasets" ? api.admin.deleteDataset(item.id) : active === "tasks" ? api.admin.deleteTask(item.id) : api.admin.deleteBillingPlan(item.id), { danger: true })}><Trash2 size={13} /></ActionButton>}
    </ActionMenu>;
  };
  const canCreate = active !== "subscriptions" && can(permissions, current.write);
  const createAction = !canCreate ? null : active === "metrics"
    ? <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => setEditor({ type: active, mode: "create", item: null })}><Plus size={16} /> Встроенная</Button>{isSuperAdmin && <Button onClick={() => { setCustomMetricTarget(null); setCustomMetricOpen(true); }}><Upload size={16} /> Custom-метрика</Button>}</div>
    : <Button onClick={() => setEditor({ type: active, mode: "create", item: null })}><Plus size={16} /> Создать {current.singular}</Button>;
  return <><SectionHeading title="Ресурсы платформы" description="Создание, версии, публикация и архивирование сущностей, от которых зависит работа платформы." count={listTotal(query.data)} action={createAction} /><div className="mb-4 flex flex-wrap gap-2">{available.map(([id, resource]) => { const Icon = resource.icon; return <button key={id} type="button" onClick={() => setActive(id)} className={`inline-flex h-10 items-center gap-2 border px-3 text-sm font-semibold ${active === id ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:text-primary"}`}><Icon size={15} />{resource.label}</button>; })}</div><TableShell loading={query.isLoading} error={query.error} empty={!rows.length}><div className="divide-y divide-border">{rows.map((item) => <div key={item.id} className="grid gap-4 px-5 py-4 xl:grid-cols-[minmax(260px,1fr)_160px_150px_minmax(280px,auto)] xl:items-center"><div><p className="font-semibold">{displayName(item)}</p><p className="mt-1 font-mono text-xs text-muted-foreground">{item.code || item.slug || item.id}</p>{active === "datasets" && validationFeedback[item.id] && <p className={cn("mt-2 text-sm font-medium", validationFeedback[item.id].includes("всё в порядке") ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400")}>{validationFeedback[item.id]}</p>}{item.current_version && <div className="mt-2 flex flex-wrap gap-1.5"><span className="border border-border bg-secondary px-2 py-1 text-[10px] font-semibold">v{item.current_version.version}</span>{active === "tasks" ? <>{item.current_version.purpose === "competition" && <span className="border border-amber-500/25 bg-amber-500/5 px-2 py-1 text-[10px] font-semibold text-amber-700">Для соревнований</span>}{item.current_version.purpose === "duel" && <span className="border border-primary/25 bg-primary/5 px-2 py-1 text-[10px] font-semibold text-primary">Для дуэлей</span>}{item.current_version.purpose_locked_at && <span className="border border-border px-2 py-1 text-[10px] font-semibold text-muted-foreground">Назначение закреплено</span>}{item.current_version.exposure_status === "competition_only" && <span className="border border-primary/25 bg-primary/5 px-2 py-1 text-[10px] font-semibold text-primary">Закреплена в соревновании</span>}{item.current_version.practice_enabled && <span className="border border-border px-2 py-1 text-[10px] font-semibold">Практика</span>}{item.current_version.challenge_enabled && <span className="border border-emerald-500/25 bg-emerald-500/5 px-2 py-1 text-[10px] font-semibold text-emerald-700">ML-Арена · {{ easy: "лёгкий", medium: "средний", advanced: "продвинутый" }[item.current_version.challenge_difficulty] || item.current_version.challenge_difficulty}</span>}</> : <span className="text-[10px] text-muted-foreground">{item.current_version.usage_scope ? `usage: ${item.current_version.usage_scope}` : item.current_version.exposure_status || item.current_version.direction || "текущая"}</span>}</div>}</div><Status value={item.status} /><p className="text-sm text-muted-foreground">{formatDate(item.updated_at || item.created_at)}</p><div className="xl:justify-self-end">{actions(item)}</div></div>)}</div></TableShell><ResourceEditorDialog editor={editor} onClose={() => setEditor(null)} onSaved={saved} /><TaskReleaseDialog task={taskRelease} tasks={rows} onClose={() => setTaskRelease(null)} onSaved={() => { setTaskRelease(null); invalidate(); toast({ title: "Доступ к задаче обновлён" }); }} /><DatasetFilesDialog datasetId={datasetFilesId} permissions={permissions} onClose={() => setDatasetFilesId(null)} onSaved={invalidate} />{customMetricOpen && <AdminCustomMetricDialog metric={customMetricTarget} onClose={() => setCustomMetricOpen(false)} onSaved={() => { invalidate(); queryClient.invalidateQueries({ queryKey: ["admin", "metric-reviews"] }); }} />}</>;
}

function RatingSeasonsSection({ requestAction }) {
  const [form, setForm] = useState({ name: "", slug: "", description: "", start_at: "", end_at: "" });
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["rating-seasons"], queryFn: api.rating.seasons });
  const rows = Array.isArray(query.data) ? query.data : query.data?.items || [];
  const create = useMutation({
    mutationFn: () => api.admin.createRatingSeason({
      ...form,
      description: form.description.trim() || null,
      start_at: new Date(form.start_at).toISOString(),
      end_at: new Date(form.end_at).toISOString(),
    }),
    onSuccess: () => {
      setForm({ name: "", slug: "", description: "", start_at: "", end_at: "" });
      queryClient.invalidateQueries({ queryKey: ["rating-seasons"] });
    },
  });
  const transition = (season, target) => requestAction({ title: `Перевести сезон в статус «${target}»`, description: `${season.name || season.slug}. Рейтинг будет зафиксирован на момент перехода.`, confirm: "Подтвердить переход", reason: true, run: (reason) => api.admin.transitionRatingSeason(season.id, target, { reason }), invalidate: ["rating-seasons"] });
  return (
    <>
      <SectionHeading title="Сезоны рейтинга" description="Создание сезонов и аудируемые переходы draft → scheduled/active → frozen → archived." count={rows.length} />
      <div className="mb-6 border border-border bg-card p-5 sm:p-6">
        <div className="grid gap-4 md:grid-cols-2">
          <AdminField label="Название сезона">
            <Input value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} placeholder="Например, Founder Season" />
          </AdminField>
          <AdminField label="Slug">
            <Input value={form.slug} onChange={(event) => setForm((current) => ({ ...current, slug: event.target.value.toLowerCase() }))} placeholder="founder-season" />
          </AdminField>
          <AdminField label="Начало">
            <Input type="datetime-local" value={form.start_at} onChange={(event) => setForm((current) => ({ ...current, start_at: event.target.value }))} />
          </AdminField>
          <AdminField label="Окончание">
            <Input type="datetime-local" value={form.end_at} onChange={(event) => setForm((current) => ({ ...current, end_at: event.target.value }))} />
          </AdminField>
          <AdminField label="Описание сезона" wide>
            <Textarea
              value={form.description}
              onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
              maxLength={5000}
              placeholder="Расскажите о теме сезона, его особенностях, ключевых событиях и наградах. Этот текст увидят участники в карточке сезона."
              className="min-h-32 resize-y rounded-none"
            />
            <div className="mt-2 flex items-center justify-between gap-4 text-xs text-muted-foreground">
              <span>Первые строки используются как краткий анонс, полный текст открывается в карточке.</span>
              <span className="shrink-0 tabular-nums">{form.description.length}/5000</span>
            </div>
          </AdminField>
        </div>
        <div className="mt-5 flex flex-col-reverse gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
          <div>{create.error && <p className="text-sm text-destructive">{apiErrorMessage(create.error)}</p>}</div>
          <Button onClick={() => create.mutate()} disabled={!form.name.trim() || !form.slug.trim() || !form.start_at || !form.end_at || create.isPending}>
            <Plus size={15} /> Создать сезон
          </Button>
        </div>
      </div>
      <TableShell loading={query.isLoading} error={query.error} empty={!rows.length}>
        <div className="divide-y divide-border">
          {rows.map((season) => (
            <div key={season.id} className="grid gap-4 p-5 md:grid-cols-[1fr_auto_auto] md:items-center">
              <div className="min-w-0">
                <p className="font-semibold">{season.name || season.slug}</p>
                {season.description && <p className="mt-2 line-clamp-2 max-w-3xl text-xs leading-5 text-muted-foreground">{season.description}</p>}
                <p className="mt-2 text-xs text-muted-foreground">{formatDate(season.start_at)} — {formatDate(season.end_at)}</p>
              </div>
              <Status value={season.status} />
              <ActionMenu>
                {season.status === "draft" && <><ActionButton onClick={() => transition(season, "scheduled")}><CalendarClock size={13} /> Запланировать</ActionButton><ActionButton tone="primary" onClick={() => transition(season, "active")}><Play size={13} /> Активировать</ActionButton></>}
                {["scheduled", "active"].includes(season.status) && <ActionButton onClick={() => transition(season, "frozen")}><Pause size={13} /> Зафиксировать</ActionButton>}
                {season.status === "frozen" && <ActionButton tone="danger" onClick={() => transition(season, "archived")}><Archive size={13} /> В архив</ActionButton>}
              </ActionMenu>
            </div>
          ))}
        </div>
      </TableShell>
    </>
  );
}

function AuditSection() {
  const [filters, setFilters] = useState({ action: "", actor_user_id: "", target_type: "", target_id: "" });
  const deferredFilters = useDeferredValue(filters);
  const update = (key, value) => setFilters((current) => ({ ...current, [key]: value }));
  const query = useQuery({ queryKey: ["admin", "audit", deferredFilters], queryFn: () => api.admin.auditLogs({ ...deferredFilters, limit: 50, offset: 0 }), placeholderData: keepPreviousData });
  const rows = listRows(query.data);
  return <><SectionHeading title="Журнал действий" description="Неизменяемая история административных операций с поиском по сотруднику, событию и объекту." count={listTotal(query.data)} /><div className="mb-4 grid gap-2 md:grid-cols-2 xl:grid-cols-4"><SearchField value={filters.action} onChange={(value) => update("action", value)} placeholder="Событие" /><SearchField value={filters.actor_user_id} onChange={(value) => update("actor_user_id", value)} placeholder="ID сотрудника" /><SearchField value={filters.target_type} onChange={(value) => update("target_type", value)} placeholder="Тип объекта" /><SearchField value={filters.target_id} onChange={(value) => update("target_id", value)} placeholder="ID объекта" /></div><TableShell loading={query.isLoading} error={query.error} empty={!rows.length}><table className="w-full min-w-[900px] text-left text-sm"><thead className="border-b border-border bg-secondary/70 text-xs uppercase text-muted-foreground"><tr><th className="px-5 py-3">Действие</th><th className="px-4 py-3">Сотрудник</th><th className="px-4 py-3">Объект</th><th className="px-4 py-3">IP / роль</th><th className="px-5 py-3">Время</th></tr></thead><tbody className="divide-y divide-border">{rows.map((event) => <tr key={event.id} className="hover:bg-secondary/35"><td className="px-5 py-4"><p className="font-semibold">{event.action}</p><p className="mt-1 font-mono text-xs text-muted-foreground">{event.request_id || event.id}</p></td><td className="px-4 py-4 font-mono text-xs">{event.actor_user_id || "system"}</td><td className="px-4 py-4"><p>{event.target_type || "—"}</p><p className="mt-1 font-mono text-xs text-muted-foreground">{event.target_id || "—"}</p></td><td className="px-4 py-4"><p>{event.ip_address || "—"}</p><p className="mt-1 text-xs text-muted-foreground">{event.actor_role || "—"}</p></td><td className="px-5 py-4 text-muted-foreground">{formatDate(event.created_at)}</td></tr>)}</tbody></table></TableShell></>;
}

function AdminAccessDenied({ error }) {
  return <div className="mx-auto flex min-h-[70vh] max-w-xl items-center px-4 py-12"><div className="w-full border border-destructive/25 bg-card p-8 text-center shadow-xl"><span className="mx-auto flex h-14 w-14 items-center justify-center bg-destructive/10 text-destructive"><LockKeyhole size={26} /></span><h1 className="mt-6 font-heading text-2xl font-extrabold">Доступ к панели закрыт</h1><p className="mt-3 text-sm leading-6 text-muted-foreground">У вашей учётной записи нет административной роли или нужного разрешения.</p>{error?.requestId && <p className="mt-4 font-mono text-xs text-muted-foreground">ID запроса: {error.requestId}</p>}<Button asChild className="mt-7"><a href="/">Вернуться на главную</a></Button></div></div>;
}

export default function Admin() {
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const access = useQuery({ queryKey: ["admin", "me"], queryFn: api.admin.me, retry: false, staleTime: 60000 });
  const permissions = useMemo(() => new Set(access.data?.permissions || []), [access.data?.permissions]);
  const sections = useMemo(() => SECTIONS.filter((section) => canOpen(permissions, section)), [permissions]);
  const requestedSection = searchParams.get("section");
  const [activeSection, setActiveSection] = useState(requestedSection || "dashboard");
  const [pendingAction, setPendingAction] = useState(null);
  const action = useMutation({ mutationFn: ({ config, reason }) => config.run(reason), onSuccess: (result, variables) => { queryClient.invalidateQueries({ queryKey: variables.config.invalidate || ["admin"] }); queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] }); toast(variables.config.successToast?.(result) || { title: "Действие выполнено" }); variables.config.onSuccess?.(result); setPendingAction(null); }, onError: (error) => toast({ title: "Операция отклонена", description: error.requestId ? `${error.message} · ID ${error.requestId}` : error.message, variant: "destructive" }) });
  useEffect(() => {
    if (requestedSection) setActiveSection(requestedSection);
  }, [requestedSection]);
  if (access.isLoading) return <div className="flex min-h-[70vh] items-center justify-center"><div className="text-center"><Loader2 className="mx-auto animate-spin text-primary" size={28} /><p className="mt-3 text-sm text-muted-foreground">Проверяем административные права…</p></div></div>;
  if (access.error) return <AdminAccessDenied error={access.error} />;
  const active = sections.some((section) => section.id === activeSection) ? activeSection : sections[0]?.id;
  const shared = { permissions, requestAction: setPendingAction, isSuperAdmin: Boolean(access.data?.roles?.includes("super_admin")) };
  return (
    <div className="admin-page min-h-full bg-background">
      <header className="border-b border-border bg-card/70 px-4 py-5 sm:px-6 sm:py-7 lg:px-8">
        <div className="mx-auto flex max-w-[1500px] flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-heading text-2xl font-extrabold leading-tight sm:mt-2 sm:text-4xl">Управление ML-Ареной</h1>
            <p className="mt-2 text-sm text-muted-foreground">{access.data.email} · {access.data.roles?.join(", ") || "администратор"}</p>
          </div>
          <div className="flex items-center gap-3 border border-border bg-background px-4 py-3">
            <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping bg-emerald-400 opacity-50" /><span className="relative inline-flex h-2.5 w-2.5 bg-emerald-500" /></span>
            <div><p className="text-sm font-semibold">Сессия подтверждена</p><p className="text-xs text-muted-foreground">{permissions.size} разрешений</p></div>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1500px] lg:grid-cols-[250px_minmax(0,1fr)]">
        <div className="border-b border-border bg-card/60 p-4 lg:hidden">
          <label className="block"><span className="mb-2 block text-xs font-semibold text-muted-foreground">Раздел админ-панели</span><select value={active} onChange={(event) => setActiveSection(event.target.value)} className="h-12 w-full border border-border bg-background px-3 text-base font-semibold outline-none focus:border-primary focus:ring-2 focus:ring-primary/10">{sections.map((section) => <option key={section.id} value={section.id}>{section.label}</option>)}</select></label>
        </div>
        <aside className="hidden border-b border-border bg-card/35 p-3 lg:block lg:min-h-[calc(100vh-180px)] lg:border-b-0 lg:border-r lg:p-4">
          <div className="lg:sticky lg:top-4 lg:flex lg:max-h-[calc(100vh-2rem)] lg:min-h-0 lg:flex-col">
            <nav className="flex gap-2 overflow-x-auto lg:min-h-0 lg:flex-1 lg:flex-col lg:overflow-x-hidden lg:overflow-y-auto" aria-label="Разделы админ-панели">
              {sections.map((section) => {
                const Icon = section.icon;
                const selected = active === section.id;
                return (
                  <button key={section.id} type="button" onClick={() => setActiveSection(section.id)} className={`group flex min-w-max items-center gap-3 border px-3 py-3 text-left text-sm font-semibold transition-colors lg:w-full lg:min-w-0 lg:shrink-0 ${selected ? "border-primary bg-primary text-primary-foreground" : "border-transparent text-muted-foreground hover:border-border hover:bg-card hover:text-primary"}`}>
                    <Icon size={18} className="shrink-0" />
                    <span className="min-w-0 flex-1 whitespace-normal">{section.label}</span>
                    {selected && <ArrowUpRight size={14} className="shrink-0" />}
                  </button>
                );
              })}
            </nav>
          </div>
        </aside>

        <main className="min-w-0 p-3 py-5 sm:p-6 lg:p-8 xl:p-10">
          {active === "dashboard" && <DashboardSection />}
          {active === "users" && <UsersSection {...shared} />}
          {active === "organizations" && <OrganizationsSection {...shared} />}
          {active === "competitions" && <CompetitionsSection {...shared} />}
          {active === "rating" && <RatingSeasonsSection {...shared} />}
          {active === "submissions" && <SubmissionsSection {...shared} />}
          {active === "inquiries" && <AdminInquiries permissions={permissions} />}
          {active === "moderation" && <ModerationSection {...shared} />}
          {active === "content" && <ContentSection {...shared} />}
          {active === "resources" && <ResourcesSection {...shared} initialResource={searchParams.get("resource") || "datasets"} />}
          {active === "audit" && <AuditSection />}
        </main>
      </div>
      <ConfirmDialog action={pendingAction} pending={action.isPending} onClose={() => setPendingAction(null)} onConfirm={(reason) => action.mutate({ config: pendingAction, reason })} />
    </div>
  );
}
