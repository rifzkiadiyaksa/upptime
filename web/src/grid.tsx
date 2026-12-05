import { useState } from "react";
import {
  useTable,
  type ColumnDef,
  type PaginationState,
  type SortingState,
} from "@tanstack/react-table";
import {
  DataGrid,
  DataGridContainer,
  dataGridFeatures,
  type DataGridFeatures,
} from "@/components/reui/data-grid/data-grid";
import { DataGridTable } from "@/components/reui/data-grid/data-grid-table";
import { DataGridPagination } from "@/components/reui/data-grid/data-grid-pagination";
import { DataGridScrollArea } from "@/components/reui/data-grid/data-grid-scroll-area";
import { useI18n } from "./i18n";
export function Grid<T extends { id: string | number }>({
  rows,
  columns,
  paginate = true,
}: {
  rows: T[];
  columns: ColumnDef<DataGridFeatures, T>[];
  paginate?: boolean;
}) {
  const { t } = useI18n();
  const [pagination, setPagination] = useState<PaginationState>({
      pageIndex: 0,
      pageSize: 10,
    }),
    [sorting, setSorting] = useState<SortingState>([]);
  const table = useTable({
    features: dataGridFeatures,
    data: rows,
    columns,
    getRowId: (r: T) => String(r.id),
    pageCount: Math.ceil(rows.length / pagination.pageSize),
    state: { pagination, sorting },
    onPaginationChange: setPagination,
    onSortingChange: setSorting,
  });
  return (
    <DataGrid
      table={table}
      recordCount={rows.length}
      emptyMessage={t("No records found.")}
      i18n={{
        labels: {
          loading: t("Loading"),
          empty: t("No records found."),
          rowsPerPage: t("Rows per page"),
          previousPage: t("Previous"),
          nextPage: t("Next"),
          goToPage: (p) => t("Page") + " " + p,
          columnsMenu: t("Columns"),
          sortAscending: t("Ascending"),
          sortDescending: t("Descending"),
        },
      }}
    >
      <div className="flex min-w-0 flex-col gap-4">
        <DataGridContainer>
          <DataGridScrollArea>
            <DataGridTable />
          </DataGridScrollArea>
        </DataGridContainer>
        {paginate && (
          <DataGridPagination
            rowsPerPageLabel={t("Rows per page")}
            previousPageLabel={t("Previous")}
            nextPageLabel={t("Next")}
            info={"{from}–{to} " + t("of") + " {count}"}
          />
        )}{" "}
      </div>
    </DataGrid>
  );
}
