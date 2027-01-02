"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  createColumnHelper, createPaginatedRowModel, createSortedRowModel, rowPaginationFeature,
  rowSortingFeature, sortFns, tableFeatures, useTable,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { Pick } from "@/components/dashboard/pick";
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
    header: "Started (UTC)",
    cell: ({ row }) => (
      <Link href={row.original.href} className="flex min-h-11 items-center font-medium text-primary underline underline-offset-4">
        {shortStamp(row.original.time)}
      </Link>
    ),
  }),
  helper.accessor((r) => RANK[r.outcome], {
    id: "outcome", header: "Type", cell: ({ row }) => <OutcomeBadge outcome={row.original.outcome} />,
  }),
  helper.accessor("hours", { header: "Hours", cell: (c) => c.getValue() }),
  helper.accessor("peakScore", { header: "Peak score", cell: (c) => fixed(c.getValue(), 2) }),
  helper.accessor((r) => r.maxKp ?? -1, {
    id: "maxKp", header: "Highest Kp", cell: ({ row }) => row.original.maxKp?.toFixed(1) ?? "no data",
  }),
  helper.accessor((r) => (r.driver ? FEATURES[r.driver].label : ""), {
    id: "driver", header: "Set off by", cell: (c) => c.getValue() || "Not given",
  }),
]);

const SEVERITY = [
  { value: "0", label: "Any Kp" },
  { value: "3", label: "Kp 3 or higher" },
  { value: "5", label: "Kp 5 or higher" },
  { value: "7", label: "Kp 7 or higher" },
];
const TYPES = [
  { value: "all", label: "All types" },
  ...(Object.keys(RANK) as Outcome[]).map((value) => ({ value, label: OUTCOMES[value].label })),
];

/** Alerts raised up to the replay hour. `ahead` says whether moving on could add more. */
export function AnomalyTable({ rows, ahead }: { rows: AnomalyRow[]; ahead: boolean }) {
  const [type, setType] = useState("all");
  const [kp, setKp] = useState("0");
  const visible = useMemo(
    () => rows.filter((r) => (type === "all" || r.outcome === type) && (r.maxKp ?? 0) >= Number(kp)),
    [rows, type, kp],
  );
  const table = useTable({
    features, columns, data: visible,
    initialState: { pagination: { pageIndex: 0, pageSize: 8 }, sorting: [{ id: "time", desc: true }] },
  });
  const pages = table.getPageCount();
  const page = table.state.pagination.pageIndex;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <p className="text-sm text-muted-foreground" data-testid="alert-count">{visible.length} of {rows.length} shown</p>
        <div className="grid w-full grid-cols-2 gap-3 sm:w-96">
          <Pick label="Type" value={type} items={TYPES} onChange={setType} />
          <Pick label="Severity" value={kp} items={SEVERITY} onChange={setKp} />
        </div>
      </div>
      {!visible.length ? (
        <p className="border-t py-10 text-center text-muted-foreground">
          {ahead ? "No alerts match by this hour. Move the replay forward" : rows.length ? "No alerts match. Change the filters" : "No alerts. Lower the cutoff"}
          {ahead && rows.length > 0 && ", or change the filters"}.
        </p>
      ) : (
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
      )}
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
