"use client"

import * as React from "react"
import {
  FileSpreadsheet,
  KeyRound,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  ShieldPlus,
  UserCheck,
  UserX,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { formatNumber } from "@/lib/format"
import { SortButtonHead, useClientSort } from "@/components/table/client-sort"
import type { AccountRow, RefOption } from "../types"
import {
  CreateAdminDialog,
  CreateSalesDialog,
  DeactivateDialog,
  EditSalesDialog,
  ReactivateDialog,
  ResetPasswordDialog,
} from "./account-dialogs"
import { TeamImportDialog } from "./team-import-dialog"

type DialogState =
  | { type: "create-sales" }
  | { type: "create-admin" }
  | { type: "import" }
  | { type: "edit"; row: AccountRow }
  | { type: "reset"; row: AccountRow }
  | { type: "deactivate"; row: AccountRow }
  | { type: "reactivate"; row: AccountRow }
  | null

function StatusBadges({ row }: { row: AccountRow }) {
  return (
    <span className="flex flex-wrap gap-1">
      {row.is_active ? (
        <Badge variant="success">Aktif</Badge>
      ) : (
        <Badge variant="neutral">Nonaktif</Badge>
      )}
      {row.is_active && row.must_change_password ? (
        <Badge variant="warning">Belum ganti password</Badge>
      ) : null}
    </span>
  )
}

function RowActions({
  row,
  isMe,
  open,
}: {
  row: AccountRow
  isMe: boolean
  open: (d: DialogState) => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" size="icon" aria-label={`Aksi untuk ${row.full_name}`} />
        }
      >
        <MoreHorizontal />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-48">
        {row.role === "sales" ? (
          <DropdownMenuItem onClick={() => open({ type: "edit", row })}>
            <Pencil /> Ubah data
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem onClick={() => open({ type: "reset", row })}>
          <KeyRound /> Reset password
        </DropdownMenuItem>
        {!isMe ? (
          <>
            <DropdownMenuSeparator />
            {row.is_active ? (
              <DropdownMenuItem
                variant="destructive"
                onClick={() => open({ type: "deactivate", row })}
              >
                <UserX /> Nonaktifkan
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem onClick={() => open({ type: "reactivate", row })}>
                <UserCheck /> Aktifkan kembali
              </DropdownMenuItem>
            )}
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function SalesManager({
  rows,
  areas,
  asms,
  meId,
  prefill: initialPrefill,
}: {
  rows: AccountRow[]
  areas: RefOption[]
  asms: RefOption[]
  meId: string
  // ?kode=&nama= dari laporan performa: form tambah sales langsung terbuka dan terisi
  prefill?: { code: string; name: string }
}) {
  const [tab, setTab] = React.useState<"sales" | "admin">("sales")
  const [query, setQuery] = React.useState("")
  const [dialog, setDialog] = React.useState<DialogState>(initialPrefill ? { type: "create-sales" } : null)
  const [prefill, setPrefill] = React.useState(initialPrefill)
  const close = React.useCallback(() => setDialog(null), [])

  const counts = React.useMemo(
    () => ({
      sales: rows.filter((r) => r.role === "sales").length,
      admin: rows.filter((r) => r.role === "admin").length,
    }),
    [rows]
  )

  const visible = React.useMemo(() => {
    const q = query.trim().toLowerCase()
    return rows
      .filter((r) => r.role === tab)
      .filter(
        (r) =>
          !q ||
          r.full_name.toLowerCase().includes(q) ||
          (r.sales_agent_code ?? "").includes(q) ||
          (r.email ?? "").toLowerCase().includes(q) ||
          (r.phone ?? "").includes(q)
      )
      // Aktif di atas, nonaktif di bawah
      .sort((a, b) => Number(b.is_active) - Number(a.is_active))
  }, [rows, tab, query])

  const isSales = tab === "sales"
  const { sorted, sort, toggle } = useClientSort(visible, {
    nama: (r: AccountRow) => r.full_name,
    email: (r: AccountRow) => r.email,
    kode: (r: AccountRow) => r.sales_agent_code,
    area: (r: AccountRow) => r.area_name,
    asm: (r: AccountRow) => r.asm_label,
    hp: (r: AccountRow) => r.phone,
    status: (r: AccountRow) => (r.is_active ? (r.must_change_password ? 1 : 2) : 0),
    modem: (r: AccountRow) => r.modem_dipegang,
  })
  const head = (label: string, key: Parameters<typeof toggle>[0], extra?: { right?: boolean; desc?: boolean }) => (
    <SortButtonHead
      label={label}
      sortKey={key}
      sort={sort}
      onSort={toggle}
      firstDir={extra?.desc ? "desc" : "asc"}
      align={extra?.right ? "right" : "left"}
      className={extra?.right ? "text-right" : undefined}
    />
  )

  return (
    <>
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <Tabs value={tab} onValueChange={(v) => setTab(v as "sales" | "admin")}>
          <TabsList>
            <TabsTrigger value="sales">Sales ({counts.sales})</TabsTrigger>
            <TabsTrigger value="admin">Admin ({counts.admin})</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button variant="outline" onClick={() => setDialog({ type: "import" })}>
            <FileSpreadsheet /> Impor dari Excel
          </Button>
          <Button variant="outline" onClick={() => setDialog({ type: "create-admin" })}>
            <ShieldPlus /> Tambah admin
          </Button>
          <Button
            onClick={() => {
              setPrefill(undefined)
              setDialog({ type: "create-sales" })
            }}
          >
            <Plus /> Tambah sales
          </Button>
        </div>
      </div>

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={isSales ? "Cari nama, kode sales, email, atau HP" : "Cari nama, email, atau HP"}
          aria-label="Cari akun"
          className="pl-10"
        />
      </div>

      {visible.length === 0 ? (
        <div className="rounded-3xl border border-border bg-card p-8 text-center text-muted-foreground">
          {query
            ? "Tidak ada akun yang cocok dengan pencarian."
            : isSales
              ? "Belum ada sales. Tambah sales pertama."
              : "Belum ada admin lain."}
        </div>
      ) : (
        <>
          {/* Desktop: tabel */}
          <div className="hidden overflow-hidden rounded-3xl border border-border bg-card md:block">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  {head("Nama", "nama")}
                  {head("Email", "email")}
                  {isSales ? (
                    <>
                      {head("Kode sales", "kode")}
                      {head("Area", "area")}
                      {head("ASM", "asm")}
                    </>
                  ) : null}
                  {head("HP", "hp")}
                  {head("Status", "status", { desc: true })}
                  {isSales ? head("Modem dipegang", "modem", { right: true, desc: true }) : null}
                  <TableHead className="w-14">
                    <span className="sr-only">Aksi</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sorted.map((r) => (
                  <TableRow key={r.id} className={r.is_active ? undefined : "opacity-70"}>
                    <TableCell className="font-medium">
                      {r.full_name}
                      {r.id === meId ? (
                        <span className="ml-2 text-[13px] text-muted-foreground">(Anda)</span>
                      ) : null}
                    </TableCell>
                    <TableCell className="max-w-64 truncate font-mono text-[13px]" title={r.email ?? undefined}>
                      {r.email ?? "-"}
                    </TableCell>
                    {isSales ? (
                      <>
                        <TableCell className="font-mono tabular-nums">
                          {r.sales_agent_code ?? "-"}
                        </TableCell>
                        <TableCell>{r.area_name ?? "-"}</TableCell>
                        <TableCell className="max-w-56 truncate" title={r.asm_label ?? undefined}>
                          {r.asm_label ?? "-"}
                        </TableCell>
                      </>
                    ) : null}
                    <TableCell className="tabular-nums">{r.phone ?? "-"}</TableCell>
                    <TableCell>
                      <StatusBadges row={r} />
                    </TableCell>
                    {isSales ? (
                      <TableCell className="text-right tabular-nums">
                        {formatNumber(r.modem_dipegang)}
                      </TableCell>
                    ) : null}
                    <TableCell>
                      <RowActions row={r} isMe={r.id === meId} open={setDialog} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* HP: daftar kartu kecil */}
          <ul className="flex flex-col gap-3 md:hidden">
            {sorted.map((r) => (
              <li
                key={r.id}
                className="flex items-start gap-3 rounded-3xl border border-border bg-card p-5"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <span className="font-medium text-ink">
                    {r.full_name}
                    {r.id === meId ? (
                      <span className="ml-2 text-[13px] text-muted-foreground">(Anda)</span>
                    ) : null}
                  </span>
                  {r.email ? (
                    <span className="truncate font-mono text-[13px] text-muted-foreground">{r.email}</span>
                  ) : null}
                  {isSales ? (
                    <span className="text-[13px] text-muted-foreground">
                      <span className="font-mono tabular-nums">{r.sales_agent_code ?? "Tanpa kode"}</span>
                      {r.area_name ? ` · ${r.area_name}` : null}
                    </span>
                  ) : null}
                  {r.phone ? (
                    <span className="text-[13px] text-muted-foreground tabular-nums">{r.phone}</span>
                  ) : null}
                  <StatusBadges row={r} />
                  {isSales ? (
                    <span className="text-sm text-ink">
                      <span className="font-semibold tabular-nums">
                        {formatNumber(r.modem_dipegang)}
                      </span>{" "}
                      modem dipegang
                    </span>
                  ) : null}
                </div>
                <RowActions row={r} isMe={r.id === meId} open={setDialog} />
              </li>
            ))}
          </ul>
        </>
      )}

      <CreateSalesDialog
        key={prefill ? `prefill-${prefill.code}` : "plain"}
        open={dialog?.type === "create-sales"}
        onClose={close}
        areas={areas}
        asms={asms}
        prefill={prefill}
      />
      <CreateAdminDialog open={dialog?.type === "create-admin"} onClose={close} />
      <TeamImportDialog open={dialog?.type === "import"} onClose={close} areas={areas} accounts={rows} />
      {dialog?.type === "edit" ? (
        <EditSalesDialog row={dialog.row} onClose={close} areas={areas} asms={asms} />
      ) : null}
      {dialog?.type === "reset" ? <ResetPasswordDialog row={dialog.row} onClose={close} /> : null}
      {dialog?.type === "deactivate" ? (
        <DeactivateDialog row={dialog.row} onClose={close} />
      ) : null}
      {dialog?.type === "reactivate" ? (
        <ReactivateDialog row={dialog.row} onClose={close} />
      ) : null}
    </>
  )
}
