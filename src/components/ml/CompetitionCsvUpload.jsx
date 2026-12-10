import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import * as Dialog from "@radix-ui/react-dialog";
import { AlertCircle, CheckCircle2, Loader2, Send, Upload, X } from "lucide-react";
import { api, uploadFile, waitForSubmission } from "@/api/mlArenaApi";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/use-toast";
import { getCompetitionStatus, getSubmissionScore } from "@/lib/ml-arena";
import { resultScore } from "@/lib/reportPdfModel";

const FILE_LIMIT = 10 * 1024 * 1024;
const CLOSED = "Приём решений закрыт.";
const LIMIT = "Лимит на сегодня исчерпан.";
const INITIAL = { file: null, phase: "idle", message: "" };

function failureMessage(error) {
  if (error.code === "COMPETITION_CLOSED") return CLOSED;
  if (error.code === "SUBMISSION_LIMIT_EXCEEDED") return LIMIT;
  if (error.code === "DATASET_VERSION_MISMATCH") return "Набор данных обновился. Скачайте актуальный шаблон во вкладке «Данные».";
  return error.message || "Не удалось отправить решение. Попробуйте ещё раз.";
}

export function useCompetitionCsvUpload({ competition, joined, status, attemptsLeft }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState(INITIAL);
  const inFlight = useRef(false);
  const busy = ["uploading", "scoring"].includes(state.phase);
  const blocked = !joined ? "Сначала присоединитесь к соревнованию." : status !== "active" ? CLOSED : attemptsLeft === 0 ? LIMIT : "";

  const selectFile = (file) => {
    if (!file || inFlight.current || blocked) return;
    const message = !/\.csv$/i.test(file.name)
      ? "Выберите файл с расширением .csv."
      : file.size === 0 ? "CSV-файл пуст." : file.size > FILE_LIMIT ? "Файл больше допустимых 10 МБ." : "";
    setState(message ? { file: null, phase: "failed", message } : { ...INITIAL, file });
  };

  const submit = async () => {
    if (!state.file || inFlight.current || blocked || !competition) return;
    if (getCompetitionStatus(competition) !== "active") {
      setState({ ...INITIAL, phase: "failed", message: CLOSED });
      return;
    }

    const { file } = state;
    const keys = [
      ["submissions", competition.id],
      ["competition-participation", competition.id],
      ["competition-leaderboard", competition.id],
    ];
    const refresh = () => Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    inFlight.current = true;
    setState({ file, phase: "uploading", message: "" });
    let submitted = false;
    let requestingSubmission = false;
    try {
      const upload = await uploadFile(file, "competition_submission", { competition_id: competition.id }, { contentType: "text/csv" });
      if (!upload?.id || upload.status !== "ready") throw new Error("Хранилище не подтвердило загрузку файла. Попробуйте ещё раз.");
      if (getCompetitionStatus(competition) !== "active") throw new Error(CLOSED);

      requestingSubmission = true;
      const created = await api.competitions.submit(competition.id, upload.id, competition.current_dataset_version_id);
      submitted = true;
      setState({ ...INITIAL, phase: "scoring" });
      void refresh();
      const result = created?.id ? await waitForSubmission(created.id) : created;
      const score = result ? getSubmissionScore(result) : null;
      if (score == null) {
        setState({ ...INITIAL, phase: "failed", message: result?.error_message || result?.failure_reason || "Решение не получило оценку. Подробности в истории попыток." });
      } else {
        const message = `Открытая оценка: ${resultScore(score, competition.metric)}`;
        setState({ ...INITIAL, phase: "scored", message });
        toast.success(message);
      }
    } catch (error) {
      if (submitted) {
        setState({ ...INITIAL, phase: "queued", message: "Решение принято. Статус и оценка обновятся в истории попыток." });
      } else if (requestingSubmission && (!error.status || error.status >= 500)) {
        setState({ ...INITIAL, phase: "failed", message: "Не удалось подтвердить отправку. Проверьте историю попыток перед повторной загрузкой." });
      } else {
        setState({ file, phase: "failed", message: failureMessage(error) });
      }
    } finally {
      inFlight.current = false;
      await refresh();
    }
  };

  return { ...state, busy, blocked, selectFile, submit };
}

export function CompetitionCsvForm({ upload, predictionColumn }) {
  const inputRef = useRef(null);
  const { phase, file, busy, blocked, message, selectFile, submit } = upload;
  return (
    <div className="space-y-3">
      {blocked ? (
        <p className="border border-border bg-secondary/30 p-4 text-sm text-muted-foreground">{blocked}</p>
      ) : (
        <>
          <input ref={inputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(event) => {
            const selected = event.target.files?.[0];
            event.target.value = "";
            selectFile(selected);
          }} />
          <button type="button" disabled={busy} onClick={() => inputRef.current?.click()} onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
            event.preventDefault();
            selectFile(event.dataTransfer.files[0]);
          }} className="flex min-h-32 w-full flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border bg-secondary/20 p-5 text-center transition-colors hover:border-primary/60 hover:bg-primary/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-70">
            <Upload className="shrink-0 text-primary" size={22} />
            <span className="max-w-full break-all text-sm font-semibold">{file?.name || "Выберите CSV или перетащите файл"}</span>
            <span className="max-w-full break-words text-xs text-muted-foreground">{file ? `${(file.size / 1024).toFixed(1)} КБ` : predictionColumn ? `Колонка ${predictionColumn} · до 10 МБ` : "CSV по шаблону · до 10 МБ"}</span>
          </button>
          <Button type="button" className="w-full" disabled={!file || busy} onClick={submit}><Send size={15} /> Отправить решение</Button>
        </>
      )}
      {phase !== "idle" && (
        <div role={phase === "failed" ? "alert" : "status"} className="flex items-start gap-2.5 rounded-md border border-border p-3 text-sm [overflow-wrap:anywhere]">
          {busy ? <Loader2 className="mt-0.5 shrink-0 animate-spin text-primary" size={17} /> : phase === "failed" ? <AlertCircle className="mt-0.5 shrink-0 text-destructive" size={17} /> : <CheckCircle2 className="mt-0.5 shrink-0 text-accent" size={17} />}
          <span>{phase === "uploading" ? "Загружаем CSV…" : phase === "scoring" ? "Решение принято. Рассчитываем оценку…" : message}</span>
        </div>
      )}
    </div>
  );
}

export function CompetitionCsvDialog({ open, onOpenChange, triggerRef, competition, upload, onHistory }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[110] bg-black/55 backdrop-blur-sm" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[111] max-h-[92dvh] w-[calc(100%_-_2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 space-y-4 overflow-y-auto rounded-lg border border-border bg-card p-5 text-foreground shadow-xl sm:p-6" onCloseAutoFocus={(event) => {
          event.preventDefault();
          triggerRef.current?.focus({ preventScroll: true });
        }}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <Dialog.Title className="font-heading text-xl font-extrabold">Загрузить CSV</Dialog.Title>
              <Dialog.Description className="mt-1 break-words text-sm text-muted-foreground">{competition.title}</Dialog.Description>
            </div>
            <Dialog.Close asChild><Button type="button" variant="ghost" size="icon" className="shrink-0" aria-label="Закрыть"><X size={18} /></Button></Dialog.Close>
          </div>
          <CompetitionCsvForm upload={upload} predictionColumn={competition.prediction_column} />
          <Button type="button" variant="ghost" size="sm" onClick={onHistory}>История решений</Button>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
