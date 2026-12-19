import { apiFetch } from "@/lib/api/client";

export type UysotDataset = "FLATS" | "CONTRACTS" | "PAYMENTS" | "DEBTS";

export interface UysotDatasetStatus {
  dataset: UysotDataset;
  label: string;
  fileName?: string;
  rowCount?: number;
  importedAt?: string;
  importedBy?: string;
}

export interface UysotImportResult {
  imported: { fileName: string; dataset: UysotDataset; label: string; rowCount: number }[];
  status: UysotDatasetStatus[];
}

export function getUysotStatus(): Promise<UysotDatasetStatus[]> {
  return apiFetch<UysotDatasetStatus[]>("/uysot/status");
}

/** Up to four Uysot Excel exports at once; the server tells them apart by their header row. */
export function importUysotFiles(files: File[]): Promise<UysotImportResult> {
  const form = new FormData();
  for (const file of files) form.append("files", file, file.name);
  return apiFetch<UysotImportResult>("/uysot/import", { method: "POST", body: form });
}
