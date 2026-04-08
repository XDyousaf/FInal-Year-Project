// Exports an array of objects to a CSV file and triggers browser download
export function exportToCsv<T extends Record<string, unknown>>(
  data: T[],
  columns: { key: keyof T | string; label: string }[],
  filename: string
): void {
  // Escape field values that contain commas or quotes for valid CSV
  const escape = (v: unknown): string => {
    if (v == null) return "";
    const s = String(v);
    if (s.includes(",") || s.includes('"') || s.includes("\n")) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const header = columns.map((c) => c.label).join(",");
  const rows = data.map((row) =>
    columns.map((c) => escape(row[c.key as keyof T])).join(",")
  );
  const csv = [header, ...rows].join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  // Create a temporary link and trigger download then revoke the object URL
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}
