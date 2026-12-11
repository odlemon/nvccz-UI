/**
 * PDF / Excel / CSV export for the Accounting live pages.
 *
 * The live layer (scripts/accounting-live, inlined into the Accounting V52 runtime) renders each page as plain markup and
 * cannot import these libraries, so it hands a plain "spec" — title, summary figures, columns and already-formatted rows
 * — to `window.__AC52_EXPORT__` (published by components/accounting-v52-mock/accounting-v52-app.tsx), and this module
 * writes the file. The rows are the values on screen, so an export can never disagree with the page it was taken from.
 *
 * PDF exports use the deployment brand's letterhead (lib/branding.ts); Excel includes its contact details.
 */

import { BRAND, BRAND_HEADER_LINES } from "@/lib/branding"

export type Ac52ExportKind = "pdf" | "excel" | "csv"

export type Ac52ExportAlign = "left" | "right" | "center"

export type Ac52ExportSection = {
  /** Heading above this table (only used for the extra tables below the main one). */
  title?: string
  columns: string[]
  rows: (string | number)[][]
  /** Per-column alignment; unset columns stay left aligned. */
  align?: Ac52ExportAlign[]
  /** Columns containing amounts, displayed with two decimal places. */
  moneyColumns?: number[]
  /** Columns containing exchange rates: numeric, shown with 4 to 6 decimals (27.1999, 27.3500). */
  rateColumns?: number[]
}

export type Ac52ExportSpec = Omit<Ac52ExportSection, "title"> & {
  /** The page's name, printed as the document's title. */
  title: string
  subtitle?: string
  /** The page's summary figures (its KPI cards), shown above the table. */
  meta?: [string, string][]
  /** Further tables from the same page (locks, history): their own sheet in Excel, their own table in the PDF. */
  extra?: Ac52ExportSection[]
  /** File name without extension or date — this module appends the run date. */
  filename: string
  landscape?: boolean
  /** A line under the table, e.g. the filter the export was taken with. */
  note?: string
  /** Identifies Payroll exports; the shared brand letterhead is used for the file. */
  letterhead?: "nvccz-payroll" | "brand-payroll"
  /** Left-hand footer line on every PDF page; Portfolio passes its own. */
  footerLabel?: string
  /** Also write the `extra` tables into the CSV, each under its own heading. */
  includeExtraInCsv?: boolean
}

type ExportBrand = { name: string; logo: string; accent: [number, number, number] }

export function ac52ExportBrand(): ExportBrand {
  return { name: BRAND.name, logo: BRAND.letterhead || BRAND.logo, accent: BRAND.accent }
}


const ISO_TIMESTAMP = /(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?/g

/** An ISO timestamp printed in a title, subtitle, summary or cell becomes a plain date (2026-12-31). */
export function plainDates<T>(v: T): T {
  return (typeof v === "string" ? v.replace(ISO_TIMESTAMP, "$1") : v) as T
}

const cleanSection = <S extends Ac52ExportSection>(section: S): S => ({
  ...section,
  ...(section.title !== undefined ? { title: plainDates(section.title) } : {}),
  columns: section.columns.map((c) => plainDates(c)),
  rows: section.rows.map((r) => r.map((v) => plainDates(v))),
})

/** The spec with every printed date reduced to a plain date. */
/** Vendored runtimes pass client-supplied "NVCCZ" wording; outside the NVCCZ brand it is rewritten to the active brand. */
function rebrand<T extends string | undefined>(v: T): T {
  if (BRAND.key === "nvccz" || typeof v !== "string") return v
  return v.replace(/National Venture Capital Company of Zimbabwe/gi, BRAND.legalName).replace(/NVCCZ/g, BRAND.name) as T
}

function cleanSpec(spec: Ac52ExportSpec): Ac52ExportSpec {
  return {
    ...cleanSection(spec),
    title: rebrand(plainDates(spec.title)),
    subtitle: rebrand(plainDates(spec.subtitle)),
    note: rebrand(plainDates(spec.note)),
    footerLabel: rebrand(spec.footerLabel),
    filename: BRAND.key === "nvccz" ? spec.filename : String(spec.filename || "").replace(/nvccz/gi, BRAND.filePrefix),
    meta: spec.meta?.map(([l, v]) => [plainDates(l), plainDates(v)] as [string, string]),
    extra: spec.extra?.map(cleanSection),
  }
}

/**
 * A money amount written as text ("1,234.50", "$585,528.92", "ZIG 122,440.00", "(12.00)", "-3.10") as a number plus its
 * currency prefix. Plain integers, dates and 6-decimal rates are not money text and return null.
 */
export function parseMoneyText(v: unknown): { value: number; prefix: string } | null {
  if (typeof v !== "string") return null
  const m = /^\s*(?:(-)\s*)?([A-Za-z]{1,4}\$?|\$|US\$)?\s*(\()?\s*(-)?\s*(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+\.\d{1,2})\s*(\))?\s*$/.exec(v)
  if (!m) return null
  const n = Number(m[5].replace(/,/g, ""))
  if (!Number.isFinite(n)) return null
  const negative = Boolean(m[1] || m[4] || (m[3] && m[6]))
  return { value: negative ? -n : n, prefix: (m[2] || "").trim() }
}

/** Columns that are money written as text: every filled cell is a number or money text and at least one is text. */
export function detectMoneyTextColumns(section: Ac52ExportSection): number[] {
  const found: number[] = []
  section.columns.forEach((_, c) => {
    let text = 0
    let ok = true
    for (const row of section.rows) {
      const v = row[c]
      if (v === "" || v == null || v === "-" || v === "—") continue
      if (typeof v === "number") continue
      if (parseMoneyText(v)) text++
      else { ok = false; break }
    }
    if (ok && text > 0) found.push(c)
  })
  return found
}

const RATE_FORMAT = "0.0000##"
const MONEY_FORMAT = "#,##0.00;[Red](#,##0.00)"
const prefixedFormat = (prefix: string) => {
  const p = prefix.replace(/"/g, "")
  return p ? `"${p} "#,##0.00;[Red]("${p} "#,##0.00)` : MONEY_FORMAT
}

const runDate = () => new Date().toISOString().slice(0, 10)

/** The PDF's built-in Helvetica has no glyph for these comparison signs; they printed as `"e` / `"d`. */
const pdfSafe = (s: string) => s.replace(/≥/g, ">=").replace(/≤/g, "<=")

/** `<filename>-<yyyy-mm-dd>.<ext>`, with the name reduced to what a file system accepts. */
function exportFileName(spec: Ac52ExportSpec, ext: string) {
  const base = String(spec.filename || "accounting-export")
    .replace(/[^a-z0-9._-]+/gi, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .toLowerCase()
  return `${base || "accounting-export"}-${runDate()}.${ext}`
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const csvCell = (v: string | number | null | undefined) => {
  let s = v == null ? "" : String(v)
  // Neutralise spreadsheet formula injection (PM-12-003); plain negative numbers/percentages stay numeric.
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s) && !/^[+-]?\d[\d,]*(\.\d+)?%?$/.test(s)) {
    // A signed figure with a unit ("-120 USD m", "+3.91 pp") cannot carry a formula (nothing before the number, no | ! ( ) = characters):
    // a leading space keeps Excel from reading it as one without printing an apostrophe in the cell. Anything else gets the usual guard.
    s = /^[+-]\d[\d,]*(\.\d+)?\s?[%A-Za-z .]{0,12}$/.test(s) ? " " + s : "'" + s
  }
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

const trimRate = (n: number) => {
  const [i, f = ""] = n.toFixed(6).split(".")
  let t = f
  while (t.length > 4 && t.endsWith("0")) t = t.slice(0, -1)
  return `${i}.${t}`
}

function csvText(section: Ac52ExportSection) {
  return [section.columns.map(csvCell).join(","), ...section.rows.map(row => row.map((v, i) => csvCell(section.moneyColumns?.includes(i) && typeof v === 'number' ? v.toFixed(2) : section.rateColumns?.includes(i) && typeof v === 'number' ? trimRate(v) : v)).join(","))].join("\r\n")
}

/** The context line and summary figures of a full-page export, as CSV rows (opt-in via `includeExtraInCsv`). */
function csvSummary(spec: Ac52ExportSpec) {
  if (!spec.includeExtraInCsv) return [] as string[][]
  const rows: string[][] = []
  if (spec.note) rows.push([spec.note], [])
  if (spec.meta && spec.meta.length) rows.push(...spec.meta.map(([label, value]) => [String(label), String(value ?? "")]), [])
  return rows
}

/** Further tables from the same page, each under its own heading (opt-in via `includeExtraInCsv`). */
function csvExtraSections(spec: Ac52ExportSpec) {
  if (!spec.includeExtraInCsv) return ""
  return (spec.extra || [])
    .filter((section) => section.rows.length > 0)
    .map((section) => "\r\n" + [section.title || "Additional detail"].map(csvCell).join(",") + "\r\n" + csvText(section))
    .join("")
}

type LogoImage = { dataUrl: string; width: number; height: number; format: "PNG" | "JPEG" }

/** The logo as a data URL plus its intrinsic size, so the PDF keeps its aspect ratio. A missing logo is not fatal. */
async function loadLogo(src: string): Promise<LogoImage | null> {
  try {
    const res = await fetch(src, { cache: "force-cache" })
    if (!res.ok) return null
    const blob = await res.blob()
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result || ""))
      reader.onerror = () => reject(reader.error)
      reader.readAsDataURL(blob)
    })
    if (!dataUrl.startsWith("data:image/")) return null
    const size = await new Promise<{ width: number; height: number }>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight })
      img.onerror = () => reject(new Error("The logo could not be read."))
      img.src = dataUrl
    })
    return { dataUrl, width: size.width, height: size.height, format: dataUrl.startsWith("data:image/png") ? "PNG" : "JPEG" }
  } catch {
    return null
  }
}

async function writePdf(spec: Ac52ExportSpec) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")])
  const brand = ac52ExportBrand()
  const doc = new jsPDF({
    orientation: spec.landscape ? "landscape" : "portrait",
    unit: "pt",
    format: "a4",
    compress: true,
  })
  doc.setProperties({ title: spec.title, subject: spec.subtitle || "Accounting", creator: brand.name, author: brand.name })

  const pageW = doc.internal.pageSize.getWidth()
  const pageH = doc.internal.pageSize.getHeight()
  const margin = 40
  const contentW = pageW - margin * 2

  const letterhead = BRAND.letterhead ? await loadLogo(BRAND.letterhead) : null
  const plainLogo = letterhead ? null : await loadLogo(BRAND.logo)
  let headerHeight: number
  if (letterhead) {
    headerHeight = pageW * letterhead.height / letterhead.width
  } else {
    // No letterhead banner: logo (if it loads) plus the legal name and address as text.
    headerHeight = 78
  }
  const topMargin = headerHeight + 18
  const bottomMargin = BRAND.directorsLines.length ? 88 : 48
  if (letterhead) {
    doc.addImage(letterhead.dataUrl, letterhead.format, 0, 0, pageW, headerHeight)
  } else {
    let textX = margin
    if (plainLogo) {
      const logoH = 46
      const logoW = (plainLogo.width * logoH) / plainLogo.height
      doc.addImage(plainLogo.dataUrl, plainLogo.format, margin, 16, logoW, logoH)
      textX = margin + logoW + 14
    }
    doc.setFont("helvetica", "bold")
    doc.setFontSize(12)
    doc.setTextColor(brand.accent[0], brand.accent[1], brand.accent[2])
    doc.text(BRAND.legalName, textX, 32)
    doc.setFont("helvetica", "normal")
    doc.setFontSize(8)
    doc.setTextColor(101, 120, 143)
    doc.text(BRAND_HEADER_LINES.slice(1).join("  |  "), textX, 46)
  }
  let y = topMargin

  doc.setFont("helvetica", "bold")
  doc.setFontSize(16)
  doc.setTextColor(12, 27, 46)
  // a long title (or one long unbreakable word) wraps inside the page instead of running off its right edge
  const fitLines = (text: string, w: number): string[] => {
    const out: string[] = []
    for (const line of doc.splitTextToSize(text, w) as string[]) {
      if (doc.getTextWidth(line) <= w) { out.push(line); continue }
      let cur = ""
      for (let i = 0; i < line.length; i++) { const ch = line[i]; if (doc.getTextWidth(cur + ch) > w && cur) { out.push(cur); cur = ch } else cur += ch }
      if (cur) out.push(cur)
    }
    return out
  }
  const titleLines = fitLines(String(spec.title ?? ""), contentW)
  doc.text(titleLines, margin, y, { lineHeightFactor: 1.15 })
  y += 15 + (titleLines.length - 1) * 18

  if (spec.subtitle) {
    doc.setFont("helvetica", "normal")
    doc.setFontSize(9)
    doc.setTextColor(101, 120, 143)
    const lines = doc.splitTextToSize(spec.subtitle, contentW) as string[]
    doc.text(lines, margin, y)
    y += lines.length * 11 + 2
  }

  if (spec.meta && spec.meta.length) {
    y += 8
    const cols = Math.min(4, spec.meta.length)
    const cellW = contentW / cols
    // a long value wraps inside its own cell (at most eight lines) instead of running into the next cell or off the page
    doc.setFont("helvetica", "bold")
    doc.setFontSize(10.5)
    const wrapped = spec.meta.map(([, value]) => {
      const lines: string[] = fitLines(String(value ?? "-"), cellW - 10)
      return lines.length > 8 ? [...lines.slice(0, 7), `${lines[7].replace(/.{3}$/, "")}...`] : lines
    })
    const rowCount = Math.ceil(spec.meta.length / cols)
    const rowHs = Array.from({ length: rowCount }, (_, r) => 32 + (Math.max(1, ...wrapped.slice(r * cols, r * cols + cols).map((l) => l.length)) - 1) * 12)
    const tops = rowHs.map((_, r) => rowHs.slice(0, r).reduce((n, v) => n + v, 0))
    spec.meta.forEach(([label], i) => {
      const x = margin + (i % cols) * cellW
      const top = y + tops[Math.floor(i / cols)]
      doc.setFont("helvetica", "normal")
      doc.setFontSize(7)
      doc.setTextColor(120, 134, 150)
      doc.text(String(label).toUpperCase(), x, top + 9)
      doc.setFont("helvetica", "bold")
      doc.setFontSize(10.5)
      doc.setTextColor(12, 27, 46)
      doc.text(wrapped[i], x, top + 23)
    })
    y += rowHs.reduce((n, v) => n + v, 0) + 4
  }

  // Every column is at least as wide as its longest unbreakable word (header or cell), so a word is never cut in the
  // middle ("Transacti / on Date", "2026-11-2 / 2"); wrapping happens between words only.
  const columnStyles = (align?: Ac52ExportAlign[], section?: Ac52ExportSection) => {
    const styles: Record<number, { halign?: Ac52ExportAlign; minCellWidth?: number }> = {}
    ;(align || []).forEach((a, i) => { if (a) styles[i] = { halign: a } })
    if (section) {
      const fmt = (v: unknown, i: number) =>
        section.moneyColumns?.includes(i) && typeof v === "number" ? v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : String(v ?? "")
      doc.setFont("helvetica", "bold")
      doc.setFontSize(7.4)
      section.columns.forEach((c, i) => {
        let w = 0
        String(c).split(/\s+/).forEach((t) => { w = Math.max(w, doc.getTextWidth(t)) })
        doc.setFont("helvetica", "normal")
        section.rows.slice(0, 400).forEach((r) => String(fmt(r[i], i)).split(/\s+/).forEach((t) => { w = Math.max(w, doc.getTextWidth(t)) }))
        doc.setFont("helvetica", "bold")
        styles[i] = { ...(styles[i] || {}), minCellWidth: Math.ceil(w) + 10 }
      })
      doc.setFont("helvetica", "normal")
    }
    return styles as Record<number, { halign: Ac52ExportAlign }>
  }

  // A table with more columns than the page holds is printed smaller instead of losing its right-hand columns.
  const fitTable = (section: Ac52ExportSection) => {
    const styles = columnStyles(section.align, section) as Record<number, { halign?: Ac52ExportAlign; minCellWidth?: number }>
    const cols = Object.values(styles)
    const need = cols.reduce((n, c) => n + (c.minCellWidth || 0), 0)
    if (need <= contentW) return { styles, fontSize: 7.4, side: 5 }
    const fontSize = Math.max(4.8, (7.4 * (contentW - section.columns.length * 4)) / (need - section.columns.length * 10))
    const min = cols.map((c) => (((c.minCellWidth || 10) - 10) * fontSize) / 7.4 + 4)
    const fits = min.reduce((a, b) => a + b, 0) <= contentW
    cols.forEach((c, i) => { if (fits) c.minCellWidth = min[i]; else delete c.minCellWidth })
    return { styles, fontSize: Math.min(7.4, fontSize), side: 2 }
  }

  const drawTable = (section: Ac52ExportSection, startY: number) => {
    if (!section.rows.length) return startY
    const fit = fitTable(section)
    autoTable(doc, {
      startY,
      head: [section.columns],
      body: section.rows.map((r) => r.map((v, i) => pdfSafe(section.moneyColumns?.includes(i) && typeof v === 'number' ? v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : section.rateColumns?.includes(i) && typeof v === 'number' ? trimRate(v) : String(v ?? "")))),
      theme: "grid",
      margin: { left: margin, right: margin, top: margin, bottom: bottomMargin },
      styles: {
        font: "helvetica",
        fontSize: fit.fontSize,
        cellPadding: { top: 4, right: fit.side, bottom: 4, left: fit.side },
        lineColor: [226, 234, 243],
        lineWidth: 0.5,
        textColor: [30, 45, 66],
        overflow: "linebreak",
        valign: "middle",
      },
      headStyles: { fillColor: brand.accent, textColor: 255, fontStyle: "bold", fontSize: fit.fontSize, lineWidth: 0 },
      alternateRowStyles: { fillColor: [247, 250, 254] },
      columnStyles: fit.styles as Record<number, { halign: Ac52ExportAlign }>,
    })
    const last = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
    return last && typeof last.finalY === "number" ? last.finalY : startY
  }

  let lastY = drawTable(spec, y)
  if (!spec.rows.length) {
    doc.setFont("helvetica", "normal")
    doc.setFontSize(8.5)
    doc.setTextColor(101, 120, 143)
    doc.text("Nothing was on this page to export.", margin, y + 12)
    lastY = y + 20
  }

  // Keep a section with its heading and a few rows: an orphaned heading at the foot
  // of a page reads as a section whose table went missing.
  const sectionRoom = 96

  for (const section of spec.extra || []) {
    const headingHeight = section.title ? 9 : 0
    if (section.rows.length && lastY + 22 + headingHeight + sectionRoom > pageH - bottomMargin) {
      doc.addPage()
      lastY = margin - 22
    }
    let top = lastY + 22
    if (section.title) {
      doc.setFont("helvetica", "bold")
      doc.setFontSize(9.5)
      doc.setTextColor(12, 27, 46)
      doc.text(section.title, margin, top)
      top += 9
    }
    lastY = drawTable(section, top)
  }

  if (spec.note && lastY + 26 < pageH - bottomMargin) {
    doc.setFont("helvetica", "normal")
    doc.setFontSize(7.4)
    doc.setTextColor(101, 120, 143)
    doc.text(doc.splitTextToSize(spec.note, contentW) as string[], margin, lastY + 18)
  }

  // footer on every page: who produced it, when, and which page of how many
  const pages = doc.getNumberOfPages()
  const generated = new Date().toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p)
    doc.setDrawColor(226, 234, 243)
    doc.setLineWidth(0.7)
    const footerY = pageH - bottomMargin + 14
    doc.line(margin, footerY - 12, pageW - margin, footerY - 12)
    doc.setFont("helvetica", "normal")
    doc.setFontSize(7)
    doc.setTextColor(120, 134, 150)
    doc.text(spec.footerLabel || `${BRAND.name} - Accounting`, margin, footerY)
    doc.text(`Generated ${generated}`, pageW / 2, footerY, { align: "center" })
    doc.text(`Page ${p} of ${pages}`, pageW - margin, footerY, { align: "right" })
    if (BRAND.directorsLines.length) {
      doc.setFillColor(brand.accent[0], brand.accent[1], brand.accent[2])
      doc.rect(0, pageH - 56, pageW, 56, "F")
      doc.setTextColor(255, 255, 255)
      doc.setFontSize(7)
      doc.setFont("helvetica", "bold")
      doc.text("Directors", pageW / 2, pageH - 42, { align: "center" })
      doc.setFont("helvetica", "normal")
      BRAND.directorsLines.forEach((line, i) => doc.text(line, pageW / 2, pageH - 29 + i * 12, { align: "center" }))
    }
  }

  doc.save(exportFileName(spec, "pdf"))
}

async function writeExcel(spec: Ac52ExportSpec) {
  const XLSX = await import("xlsx")
  const wb = XLSX.utils.book_new()
  const sheetName = (title: string | undefined, fallback: string) =>
    String(title || fallback)
      .replace(/[\\/?*[\]:]/g, " ")
      .trim()
      .slice(0, 31) || fallback

  /** Column widths sized to the content (capped), so a register opens readable rather than in a single narrow column. */
  const widths = (section: Ac52ExportSection) =>
    section.columns.map((c, i) => ({
      wch: Math.min(
        52,
        Math.max(12, String(c).length + 2, ...section.rows.slice(0, 200).map((r) => String(r[i] ?? "").length + 2)),
      ),
    }))

  /** A sheet with the table, preceded by its title and summary figures when it has them. */
  const sheetFor = (section: Ac52ExportSection, head: (string | number)[][] = []) => {
    // Money written as text (formatted strings from older callers) is turned into real numbers so Excel can sum it.
    const textMoney = new Set(detectMoneyTextColumns(section))
    const prefixes = new Map<string, string>()
    const rows = section.rows.map((row, r) => row.map((v, c) => {
      if (!textMoney.has(c)) return v
      const parsed = parseMoneyText(v)
      if (!parsed) return v
      if (parsed.prefix) prefixes.set(`${r}:${c}`, parsed.prefix)
      return parsed.value
    }))
    const metaPrefix = new Map<number, string>()
    const headRows = head.map((row, i) => {
      if (row.length !== 2) return row
      const parsed = parseMoneyText(row[1])
      if (!parsed) return row
      if (parsed.prefix) metaPrefix.set(i, parsed.prefix)
      return [row[0], parsed.value]
    })
    const ws = XLSX.utils.aoa_to_sheet([...headRows, section.columns, ...rows])
    ws["!cols"] = widths(section)
    const setFormat = (r: number, c: number, z: string) => {
      const cell = ws[XLSX.utils.encode_cell({ r, c })]
      if (cell && cell.t === "n") cell.z = z
    }
    rows.forEach((row, r) => row.forEach((v, c) => {
      if (typeof v !== "number") return
      if (section.rateColumns?.includes(c)) setFormat(headRows.length + 1 + r, c, RATE_FORMAT)
      else if (section.moneyColumns?.includes(c) || textMoney.has(c)) setFormat(headRows.length + 1 + r, c, prefixedFormat(prefixes.get(`${r}:${c}`) || ""))
    }))
    headRows.forEach((row, i) => { if (row.length === 2 && typeof row[1] === "number") setFormat(i, 1, prefixedFormat(metaPrefix.get(i) || "")) })
    return ws
  }

  const importTemplate = /import-template/i.test(spec.filename)
  // Keep Excel branding as ordinary worksheet cells. Editing the OOXML package
  // to attach a PNG drawing can produce files Excel flags for repair.
  const brandRows: (string | number)[][] = importTemplate ? [] : [
    ...BRAND_HEADER_LINES.map((line) => [line]),
    [],
  ]
  const head: (string | number)[][] = [...brandRows, [spec.title]]
  if (spec.subtitle) head.push([spec.subtitle])
  head.push([])
  for (const [label, value] of spec.meta || []) head.push([label, value])
  if (spec.meta && spec.meta.length) head.push([])
  if (spec.note) head.push([spec.note], [])

  XLSX.utils.book_append_sheet(wb, sheetFor(spec, head), sheetName(spec.title, "Data"))
  for (const section of spec.extra || []) {
    XLSX.utils.book_append_sheet(
      wb,
      sheetFor(section, [
        ...(importTemplate ? [] : [...brandRows, ...(section.title ? [[section.title], []] : [])]),
      ]),
      sheetName(section.title, "Sheet"),
    )
  }

  const bytes = new Uint8Array(XLSX.write(wb, { bookType: "xlsx", type: "array" }) as ArrayBuffer)
  download(
    new Blob([bytes.slice().buffer as ArrayBuffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
    exportFileName(spec, "xlsx"),
  )
}

/**
 * Write one export file for the Accounting live layer and hand it to the browser. Returns the saved file's name so the
 * page can say what it saved.
 */
export async function downloadAc52Export(kind: Ac52ExportKind, rawSpec: Ac52ExportSpec): Promise<string> {
  if (!rawSpec || !Array.isArray(rawSpec.columns)) throw new Error("There is nothing to export from this page yet.")
  const spec = cleanSpec(rawSpec)
  const name = exportFileName(spec, kind === "excel" ? "xlsx" : kind)
  if (kind === "csv") {
    // the BOM keeps Excel from mangling accented supplier and account names
    const header = [...BRAND_HEADER_LINES.map((line) => [line]), [spec.title], ...(spec.subtitle ? [[spec.subtitle]] : []), [], ...csvSummary(spec)]
    const brand = header.map(row => row.map(csvCell).join(',')).join('\r\n')
    download(new Blob([`\uFEFF${brand}\r\n${csvText(spec)}`, csvExtraSections(spec)], { type: "text/csv;charset=utf-8" }), name)
    return name
  }
  if (kind === "excel") {
    await writeExcel(spec)
    return name
  }
  if (kind !== "pdf") throw new Error(`Unknown export format: ${String(kind)}`)
  await writePdf(spec)
  return name
}
