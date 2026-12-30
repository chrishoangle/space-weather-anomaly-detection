"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  createColumnHelper, createPaginatedRowModel, createSortedRowModel, rowPaginationFeature,
  rowSortingFeature, sortFns, tableFeatures, useTable,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { OutcomeBadge } from "@/components/outcome-badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Episode, Outcome } from "@/lib/evaluation";
import { FEATURES, OUTCOMES, fixed, shortStamp } from "@/lib/format";

export interface AnomalyRow extends Episode {
  time: number;
  href: string;
}

const features = tableFeatures({
  rowSortingFeature,
  rowPaginationFeature,
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortFns,
});
const helper = createColumnHelper<typeof features, AnomalyRow>();
const RANK: Record<Outcome, number> = { storm: 0, uncatalogued: 1, unsettled: 2, quiet: 3 };

const columns = helper.columns([
  helper.accessor("time", {
    header: "Start (UTC)",
    cell: ({ row }) => (
      <Link href={row.original.href} className="flex min-h-11 items-center font-medium text-primary underline underline-offset-4">
        {shortStamp(row.original.time)}
      </Link>
    ),
  }),
  helper.accessor((r) => RANK[r.outcome], {
    id: "outcome", header: "Outcome", cell: ({ row }) => <OutcomeBadge outcome={row.original.outcome} />,
  }),
  helper.accessor("hours", { header: "Hours", cell: (c) => c.getValue() }),
  helper.accessor("peakScore", { header: "Peak score", cell: (c) => fixed(c.getValue(), 2) }),
  helper.accessor((r) => r.maxKp ?? -1, {
    id: "maxKp", header: "Max Kp", cell: ({ row }) => row.original.maxKp?.toFixed(1) ?? "no data",
  }),
  helper.accessor((r) => (r.driver ? FEATURES[r.driver].label : ""), {
    id: "driver", header: "Driven by", cell: (c) => c.getValue() || "Not attributable",
  }),
]);

export function AnomalyTable({ rows }: { rows: AnomalyRow[] }) {
  const [only, setOnly] = useState<Outcome | null>(null);
  const kinds = (Object.keys(RANK) as Outcome[])
    .map((outcome) => ({ outcome, total: rows.filter((r) => r.outcome === outcome).length }))
    .filter((k) => k.total > 0);
  // Moving the threshold can empty the chosen kind, which would leave a blank table.
  const active = kinds.some((k) => k.outcome === only) ? only : null;
  const visible = useMemo(() => (active ? rows.filter((r) => r.outcome === active) : rows), [rows, active]);
  const table = useTable({
    features, columns, data: visible,
    initialState: { pagination: { pageIndex: 0, pageSize: 8 }, sorting: [{ id: "time", desc: false }] },
  });
  const pages = table.getPageCount();
  const page = table.state.pagination.pageIndex;

  if (!rows.length) {
    return <p className="py-10 text-center text-muted-foreground">Nothing is flagged at this threshold. Lower sigma to see anomalies.</p>;
  }
  return (
    <div>
      <div role="group" aria-label="Filter by outcome" className="mb-3 flex flex-wrap gap-2">
        <Button variant={active ? "outline" : "secondary"} aria-pressed={!active} onClick={() => setOnly(null)}>All {rows.length}</Button>
        {kinds.map(({ outcome, total }) => (
          <Button
            key={outcome} variant={active === outcome ? "secondary" : "outline"} aria-pressed={active === outcome}
            onClick={() => setOnly(outcome)}
          >
            {OUTCOMES[outcome].label} {total}
          </Button>
        ))}
      </div>
      <Table data-testid="anomaly-table">
        <TableHeader>
          {table.getHeaderGroups().map((group) => (
            <TableRow key={group.id} className="hover:bg-transparent">
              {group.headers.map((header) => {
                const sorted = header.column.getIsSorted();
                const Icon = sorted === "asc" ? ArrowUp : sorted === "desc" ? ArrowDown : ArrowUpDown;
                return (
                  <TableHead key={header.id} aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : "none"}>
                    <button
                      type="button"
                      onClick={header.column.getToggleSortingHandler()}
                      className="flex min-h-11 cursor-pointer items-center gap-1.5 rounded-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <table.FlexRender header={header} />
                      <Icon className="size-3.5" aria-hidden />
                    </button>
                  </TableHead>
                );
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.map((row) => (
            <TableRow key={row.id}>
              {row.getAllCells().map((cell) => (
                <TableCell key={cell.id} className="tabular-nums"><table.FlexRender cell={cell} /></TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {pages > 1 && (
        <div className="mt-4 flex items-center justify-end gap-3 text-sm text-muted-foreground">
          <span>Page {page + 1} of {pages}</span>
          <Button variant="outline" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()}>Previous</Button>
          <Button variant="outline" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()}>Next</Button>
        </div>
      )}
    </div>
  );
}
