"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Badge, Button, Dialog, Input, PageHeader, Select, useToast } from "@/components/ui";
import { api, rs } from "@/lib/client";
import { useApp, useLive } from "@/components/app/AppContext";
import { CALLING, TABLE_LABEL, TABLE_STYLE } from "./colors";
import { cn } from "@/lib/utils";

export default function TablesPage() {
  const { me } = useApp(); const router = useRouter();
  const [data, setData] = React.useState<any>(null);
  const [section, setSection] = React.useState<string>("all");
  const [editMode, setEditMode] = React.useState(false);
  const [sel, setSel] = React.useState<any>(null);
  const [merge, setMerge] = React.useState(false);
  const drag = React.useRef<{ id: string; dx: number; dy: number } | null>(null);
  const { toast, node } = useToast();
  const load = React.useCallback(() => api("/api/tables").then(setData), []);
  React.useEffect(() => { load(); }, [load]);
  useLive("table:updated", load); useLive("order:new", load); useLive("table:request", load);
  if (!data) return <p className="muted">Loading…</p>;
  const canEdit = me && ["OWNER", "MANAGER"].includes(me.user.role);
  const tables = data.tables.filter((t: any) => section === "all" || t.sectionId === section).sort((a: any, b: any) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  const run = (p: Promise<any>, msg: string) => p.then(() => { toast(msg); load(); setSel(null); }).catch((e) => toast(e.message, "err"));

  const onMove = (e: React.PointerEvent, offsetY: number) => {
    if (!drag.current) return;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const x = Math.max(0, Math.round((e.clientX - rect.left - drag.current.dx) / 10) * 10), y = Math.max(0, Math.round((e.clientY - rect.top - drag.current.dy + offsetY) / 10) * 10);
    setData((d: any) => ({ ...d, tables: d.tables.map((t: any) => (t.id === drag.current!.id ? { ...t, posX: x, posY: y } : t)) }));
  };
  const onUp = () => {
    if (!drag.current) return;
    const t = data.tables.find((x: any) => x.id === drag.current!.id); drag.current = null;
    api(`/api/tables/${t.id}`, { method: "PUT", body: { posX: t.posX, posY: t.posY } }).catch((e) => toast(e.message, "err"));
  };
  const total = (t: any) => t.orders.reduce((s: number, o: any) => s + o.items.filter((i: any) => i.status !== "CANCELLED" && !i.complimentary).reduce((a: number, i: any) => a + i.unitPrice * i.quantity, 0), 0);
  const mins = (t: any) => (t.orders[0] ? Math.floor((Date.now() - new Date(t.orders[0].createdAt).getTime()) / 60000) : 0);

  // The screen's question: which tables need me now? One finding line under the title.
  const all = data.tables as any[];
  const inUse = all.filter((t) => t.status === "OCCUPIED" || t.status === "BILL_PRINTED").length;
  const billWaiting = all.filter((t) => t.status === "BILL_PRINTED").length;
  const cleaning = all.filter((t) => t.status === "CLEANING").length;
  const calls = all.filter((t) => t.requests.length);
  const longest = all.filter((t) => t.orders.length).sort((a, b) => mins(b) - mins(a))[0];
  const hm = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} m` : `${m} m`);
  const finding = [`${inUse} of ${all.length} tables in use`, billWaiting && `${billWaiting} waiting for the bill`, cleaning && `${cleaning} to clean`,
    calls.length && `${calls.map((t) => t.name).join(", ")} calling`, longest && mins(longest) >= 60 && `${longest.name} seated ${hm(mins(longest))}`].filter(Boolean).join(" · ");
  const groups = [...data.sections, { id: null, name: "Other tables" }]
    .filter((sec: any) => section === "all" || sec.id === section)
    .map((sec: any) => ({ sec, tables: tables.filter((t: any) => t.sectionId === sec.id) }))
    .filter((g: any) => g.tables.length || (editMode && g.sec.id));
  const TableMark = ({ t }: { t: any }) => (
    <>
      <span className="text-lg font-semibold leading-tight">{t.name}</span>
      <span className="text-[13px] opacity-80">{t.orders.length ? `${rs(total(t))} · ${hm(mins(t))}` : `${t.seats} seats`}</span>
      {t.requests.length > 0 && <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[var(--negative)] px-2 py-0.5 text-[11px] font-medium text-white">{t.requests.some((r: any) => r.type === "ASK_BILL") ? "Wants bill" : "Calling"}</span>}
      {t.mergedIntoId && <span className="text-[11px] opacity-80">merged</span>}
    </>
  );
  return (
    <div>
      <PageHeader title="Tables" sub={finding}>
        {canEdit && <a href="/tables/qr"><Button variant="outline">QR codes</Button></a>}
        {canEdit && <Button variant={editMode ? "default" : "outline"} onClick={() => setEditMode(!editMode)}>{editMode ? "Done editing" : "Edit floor plan"}</Button>}
      </PageHeader>
      <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-3">
        <div role="tablist" className="flex flex-wrap gap-1">
          {[{ id: "all", name: "All sections" }, ...data.sections].map((sec: any) => <button key={sec.id} role="tab" aria-selected={section === sec.id} onClick={() => setSection(sec.id)} className={cn("rounded-md px-3 py-1.5 text-sm", section === sec.id ? "bg-[var(--active)] font-medium" : "text-[var(--muted)] hover:bg-[var(--raised)]")}>{sec.name}</button>)}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--muted)]" aria-label="Legend">
          {Object.keys(TABLE_STYLE).map((k) => <span key={k} className="flex items-center gap-1.5"><span className={cn("h-3.5 w-3.5 rounded", TABLE_STYLE[k])} />{TABLE_LABEL[k]}</span>)}
          <span className="flex items-center gap-1.5"><span className="h-3.5 w-3.5 rounded bg-[var(--surface)] outline outline-2 outline-[var(--negative)]" />Guest calling</span>
        </div>
      </div>
      {editMode && <div className="mb-4 flex flex-wrap gap-2">
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); run(api("/api/tables", { body: { name: f.get("name"), seats: Number(f.get("seats")), sectionId: section !== "all" ? section : null, shape: f.get("shape") } }), "Table added"); e.currentTarget.reset(); }}>
          <Input name="name" placeholder="Table name (T10)" className="w-36" required /><Input name="seats" type="number" defaultValue={4} className="w-20" aria-label="Seats" /><Select name="shape" className="w-28" aria-label="Shape"><option value="square">Square</option><option value="round">Round</option><option value="rect">Long</option></Select><Button>Add table</Button></form>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); run(api("/api/sections", { body: { name: new FormData(e.currentTarget).get("name") } }), "Section added"); e.currentTarget.reset(); }}>
          <Input name="name" placeholder="New section (Rooftop)" className="w-44" required /><Button variant="outline">Add section</Button></form>
        <p className="w-full text-sm text-[var(--muted)]">Drag tables to arrange them. Click a table to rename or delete it.</p>
      </div>}
      <div className="space-y-6">
        {groups.map(({ sec, tables: ts }: any) => {
          const minY = ts.length ? Math.min(...ts.map((t: any) => t.posY)) : 0;
          const maxY = ts.length ? Math.max(...ts.map((t: any) => t.posY)) : 0;
          const used = ts.filter((t: any) => t.status === "OCCUPIED" || t.status === "BILL_PRINTED").length;
          return (
            <section key={sec.id || "none"} aria-label={sec.name}>
              <h2 className="mb-2 flex items-baseline gap-2 text-base font-semibold">{sec.name}<span className="text-sm font-normal text-[var(--muted)]">{used} of {ts.length} in use</span></h2>
              {/* Phones and upright tablets: the plan becomes a grid of tiles (edit the plan on a landscape tablet or computer). */}
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:hidden">
                {ts.map((t: any) => (
                  <button key={t.id} onClick={() => setSel(t)} aria-label={`Table ${t.name}, ${TABLE_LABEL[t.status]}${t.requests.length ? ", guest calling" : ""}`}
                    className={cn("relative flex h-20 flex-col items-center justify-center rounded-xl", TABLE_STYLE[t.status], t.requests.length > 0 && CALLING)}><TableMark t={t} /></button>))}
              </div>
              <div className="relative hidden overflow-x-auto rounded-[var(--radius-card)] bg-[var(--raised)] lg:block" style={{ height: maxY - minY + 136, touchAction: editMode ? "none" : "auto" }}
                onPointerMove={(e) => onMove(e, minY - 20)} onPointerUp={onUp} onPointerLeave={onUp}>
                {ts.map((t: any) => (
                  <button key={t.id} data-testid={`table-${t.name}`} aria-label={`Table ${t.name}, ${TABLE_LABEL[t.status]}${t.requests.length ? ", guest calling" : ""}`}
                    onPointerDown={(e) => { if (!editMode) return; const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); drag.current = { id: t.id, dx: e.clientX - r.left, dy: e.clientY - r.top }; }}
                    onClick={() => !drag.current && setSel(t)}
                    className={cn("absolute flex select-none flex-col items-center justify-center transition-transform active:scale-95", TABLE_STYLE[t.status], t.shape === "round" ? "h-24 w-24 rounded-full" : t.shape === "rect" ? "h-24 w-40 rounded-xl" : "h-24 w-24 rounded-xl", t.requests.length > 0 && CALLING, editMode ? "cursor-move" : "cursor-pointer")}
                    style={{ left: t.posX, top: t.posY - minY + 20 }}>
                    <TableMark t={t} />
                  </button>))}
                {!ts.length && <p className="p-6 text-sm text-[var(--muted)]">No tables in this section yet. Add one above.</p>}
              </div>
            </section>);
        })}
      </div>
      {sel && <Dialog open onClose={() => { setSel(null); setMerge(false); }} title={`Table ${sel.name}`}>
        {editMode ? <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); run(api(`/api/tables/${sel.id}`, { method: "PUT", body: { name: f.get("name"), seats: Number(f.get("seats")), sectionId: f.get("section") || null } }), "Saved"); }}>
          <Input name="name" defaultValue={sel.name} /><Input name="seats" type="number" defaultValue={sel.seats} />
          <Select name="section" defaultValue={sel.sectionId || ""}><option value="">No section</option>{data.sections.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
          <div className="flex gap-2"><Button className="flex-1">Save</Button><Button type="button" variant="danger" onClick={() => run(api(`/api/tables/${sel.id}`, { method: "DELETE" }), "Deleted")}>Delete</Button></div>
          <p className="text-xs muted">QR code for this table is on the QR codes page (Phase 5).</p>
        </form> : merge ? <div>
          <p className="mb-2 text-sm">Merge {sel.name} into which table?</p>
          <div className="grid grid-cols-3 gap-2">{data.tables.filter((t: any) => t.id !== sel.id).map((t: any) => <Button key={t.id} variant="outline" onClick={() => run(api("/api/tables/merge", { body: { fromTableId: sel.id, toTableId: t.id } }), `Merged into ${t.name}`)}>{t.name}</Button>)}</div>
        </div> : <div className="space-y-2">
          <p><Badge>{TABLE_LABEL[sel.status]}</Badge> {sel.orders[0] && <>Order #{sel.orders[0].orderNo} · {rs(total(sel))}</>}</p>
          {sel.requests.map((r: any) => <p key={r.id} className="text-[var(--negative)]">{r.type === "CALL_WAITER" ? "Customer is calling a waiter" : "Customer asked for the bill"} <button className="underline" onClick={() => run(api(`/api/table-requests/${r.id}`, { method: "POST" }), "Done")}>done</button></p>)}
          <Button className="w-full" size="lg" onClick={() => router.push(`/pos?table=${sel.id}`)}>{sel.orders.length ? "Open order" : "New order"}</Button>
          {sel.orders[0] && <Button className="w-full" variant="success" onClick={() => router.push(`/billing?order=${sel.orders[0].id}`)}>Bill / Pay</Button>}
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" onClick={() => setMerge(true)}>Merge tables</Button>
            {sel.status === "CLEANING" || sel.status === "BILL_PRINTED" && !sel.orders.length ? <Button variant="outline" onClick={() => run(api(`/api/tables/${sel.id}`, { method: "PUT", body: { status: "FREE" } }), "Table is free")}>Mark free</Button>
              : !sel.orders.length && <Button variant="outline" onClick={() => run(api(`/api/tables/${sel.id}`, { method: "PUT", body: { status: sel.status === "FREE" ? "RESERVED" : "FREE" } }), "Updated")}>{sel.status === "FREE" ? "Mark reserved" : "Mark free"}</Button>}
            {sel.status !== "CLEANING" && !sel.orders.length && <Button variant="outline" onClick={() => run(api(`/api/tables/${sel.id}`, { method: "PUT", body: { status: "CLEANING" } }), "Marked for cleaning")}>Needs cleaning</Button>}
          </div>
        </div>}
      </Dialog>}
      {node}
    </div>
  );
}
