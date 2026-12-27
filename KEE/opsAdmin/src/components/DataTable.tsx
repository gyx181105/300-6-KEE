"use client";

import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table";
import { useEffect, useRef, useState } from "react";

export function DataTable<T>({
  data,
  columns,
}: {
  data: T[];
  columns: ColumnDef<T, unknown>[];
}) {
  const table = useReactTable({ data, columns, getCoreRowModel: getCoreRowModel() });
  const wrap = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState(false);

  useEffect(() => {
    const node = wrap.current;
    if (!node) return;
    const update = () => setOverflow(node.scrollWidth > node.clientWidth + 4);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, [data, columns]);

  return (
    <div>
      {overflow ? <div className="ops-muted ops-swipe-hint">左右滑动查看更多</div> : null}
      <div className="ops-table-wrap" ref={wrap}>
        <table className="ops-table">
          <thead>
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((header) => {
                  const meta = header.column.columnDef.meta as { num?: boolean; sort?: string } | undefined;
                  return (
                    <th
                      key={header.id}
                      className={meta?.num ? "num" : undefined}
                      aria-sort={meta?.sort as "ascending" | "descending" | "none" | undefined}
                    >
                      {flexRender(header.column.columnDef.header, header.getContext())}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr key={row.id}>
                {row.getVisibleCells().map((cell) => (
                  <td key={cell.id} className={(cell.column.columnDef.meta as { num?: boolean } | undefined)?.num ? "num" : undefined}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
