// Display formatters shared by the app's pages.

export function fmt(n: number): string {
  return `₦${n.toLocaleString("en-NG")}`;
}

export function fmtKobo(n: number): string {
  return `₦${n.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function plural(n: number, word: string, many = `${word}s`): string {
  return `${n} ${n === 1 ? word : many}`;
}

// "Mon, 8 Dec 2026" from a YYYY-MM-DD string.
export function fmtIsoDate(iso: string): string {
  return new Date(iso + "T00:00:00").toLocaleDateString("en-NG", {
    weekday: "short", day: "numeric", month: "short", year: "numeric",
  });
}

// "8 Dec 2026" from a timestamp.
export function fmtDay(ts: number): string {
  return new Date(ts).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });
}

// "Mon, 8 Dec 2026, 09:30" from a timestamp.
export function fmtDateTime(ts: number): string {
  return new Date(ts).toLocaleDateString("en-NG", {
    weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

// Today's date in UTC as YYYY-MM-DD (the app's calendar day).
export function todayIsoUTC(): string {
  return new Date().toISOString().split("T")[0];
}
