"use client";

import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Building2, FileSpreadsheet, Upload } from "lucide-react";
import { differenceInCalendarDays, parseISO } from "date-fns";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/shared/page-header";
import { ApiError } from "@/lib/api/client";
import { getUysotStatus, importUysotFiles, type UysotDatasetStatus } from "@/lib/api/uysot";
import { getErrorMessage } from "@/lib/errors/map";
import { formatDateTime } from "@/lib/format/date";

const STATUS_KEY = ["uysot", "status"] as const;

/** Where each export lives in Uysot Boss. */
const WHERE: Record<UysotDatasetStatus["dataset"], string> = {
  FLATS: "«Проекты» → кнопка выгрузки над таблицей квартир",
  CONTRACTS: "«Договоры» → выгрузка",
  PAYMENTS: "«Платежи» → выгрузка",
  DEBTS: "«Задолженность» → выгрузка",
};

/** Older than this, the assistant's sales figures are probably stale. */
const STALE_DAYS = 3;

export default function UysotPage() {
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [lastImport, setLastImport] = useState<string[] | null>(null);

  const { data: status, isLoading, isError } = useQuery({ queryKey: STATUS_KEY, queryFn: getUysotStatus });

  const upload = useMutation({
    mutationFn: importUysotFiles,
    onSuccess: (result) => {
      queryClient.setQueryData(STATUS_KEY, result.status);
      const lines = result.imported.map((f) => `${f.label}: ${f.rowCount.toLocaleString("ru-RU")} строк`);
      setLastImport(lines);
      toast.success(`Загружено файлов: ${result.imported.length}`);
    },
    onError: (err) => {
      // The server names the file and what is wrong with it; show that.
      const message =
        err instanceof ApiError && err.code.startsWith("UYSOT_") && err.message ? err.message : getErrorMessage(err);
      toast.error(message);
    },
  });

  const onFiles = (list: FileList | null) => {
    const files = Array.from(list ?? []);
    if (inputRef.current) inputRef.current.value = "";
    if (files.length === 0) return;
    if (files.length > 4) {
      toast.error("Не больше 4 файлов за раз: квартиры, договоры, платежи, задолженность");
      return;
    }
    setLastImport(null);
    upload.mutate(files);
  };

  return (
    <div className="space-y-4">
      <PageHeader title="Продажи Uysot" />

      <div className="flex gap-3 rounded-lg border bg-card p-4">
        <Building2 className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
        <div className="space-y-1 text-sm">
          <p>
            Ассистент отвечает о квартирах, договорах, оплатах и долгах клиентов по выгрузкам из Uysot Boss.
            Загружайте свежие выгрузки, чтобы цифры были актуальными.
          </p>
          <p className="text-xs text-muted-foreground">
            В Uysot выгрузите в Excel четыре раздела (на русском языке) и загрузите файлы сюда — можно все сразу.
            Каждый файл заменяет предыдущую выгрузку того же раздела.
          </p>
        </div>
      </div>

      <div>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="hidden"
          onChange={(e) => onFiles(e.target.files)}
        />
        <Button className="w-full sm:w-auto" disabled={upload.isPending} onClick={() => inputRef.current?.click()}>
          <Upload className="size-4" />
          {upload.isPending ? "Загружаю…" : "Загрузить выгрузки"}
        </Button>
        {lastImport && (
          <ul className="mt-2 space-y-0.5 text-xs text-muted-foreground">
            {lastImport.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        )}
      </div>

      <div className="divide-y overflow-hidden rounded-lg border bg-card">
        {isLoading &&
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="px-4 py-3">
              <Skeleton className="h-10 w-full" />
            </div>
          ))}
        {isError && <p className="px-4 py-3 text-sm text-destructive">Не удалось получить состояние выгрузок.</p>}
        {status?.map((s) => <DatasetRow key={s.dataset} status={s} />)}
      </div>
    </div>
  );
}

function DatasetRow({ status }: { status: UysotDatasetStatus }) {
  const age = status.importedAt ? differenceInCalendarDays(new Date(), parseISO(status.importedAt)) : null;
  const stale = age !== null && age > STALE_DAYS;
  return (
    <div className="flex items-start gap-3 px-4 py-3">
      <FileSpreadsheet className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <p className="text-sm font-medium">{status.label}</p>
          {status.rowCount !== undefined && (
            <p className="text-xs tabular-nums text-muted-foreground">
              {status.rowCount.toLocaleString("ru-RU")} строк
            </p>
          )}
        </div>
        {status.importedAt ? (
          <p className={stale ? "text-xs text-warning" : "text-xs text-muted-foreground"}>
            {formatDateTime(status.importedAt)}
            {status.importedBy ? ` · ${status.importedBy}` : ""}
            {stale ? ` · устарело (${age} дн.)` : ""}
          </p>
        ) : (
          <p className="text-xs text-muted-foreground">Ещё не загружено</p>
        )}
        <p className="truncate text-xs text-muted-foreground/80">
          {status.fileName ?? `В Uysot: ${WHERE[status.dataset]}`}
        </p>
      </div>
    </div>
  );
}
