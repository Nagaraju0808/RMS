// Table status marks (app rules: colour only where a table needs attention; free tables stay quiet).
export const TABLE_STYLE: Record<string, string> = {
  FREE: "bg-[var(--surface)] text-[var(--text)] border-[1.5px] border-[var(--control)]",
  OCCUPIED: "bg-[var(--ink-fill)] text-[var(--on-ink)] border-[1.5px] border-[var(--ink-fill)]",
  BILL_PRINTED: "bg-[var(--pill-info-bg)] text-[var(--pill-info-ink)] border-[1.5px] border-[var(--accent)]",
  CLEANING: "bg-[var(--active)] text-[var(--muted)] border-[1.5px] border-dashed border-[var(--control)]",
  RESERVED: "bg-[var(--surface)] text-[var(--accent)] border-[1.5px] border-dashed border-[var(--accent)]",
};
export const TABLE_LABEL: Record<string, string> = { FREE: "Free", OCCUPIED: "In use", BILL_PRINTED: "Bill printed", CLEANING: "Needs cleaning", RESERVED: "Reserved" };
/** A guest pressed "call waiter" / "ask for bill": the one loud mark. */
export const CALLING = "outline outline-[3px] outline-offset-2 outline-[var(--negative)]";
// Kept for older imports.
export const TABLE_COLORS = TABLE_STYLE;
