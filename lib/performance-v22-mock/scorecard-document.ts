/**
 * One data mapper for the scorecard / contract documents. The Word builder (scorecard-docx.ts) and the PDF renderer
 * (components/performance/scorecard-pdf-kit.tsx) both draw the neutral block model built here, so the two files always
 * carry the same content, columns and numbers.
 *
 *  - EMPLOYEE, DEPARTMENT: the client Director contract ("NVCCZ Director Finance / Legal Performance Contract"): cover,
 *    Part I clauses, Part II obligations, Performance Matrix, B. Budget Performance, Part III approval, Part IV training,
 *    Part V final assessment, Part VI appraisal certification.
 *  - CEO, BOARD: the client Board-to-CEO contract ("NVCCZ CEO CONTRACT"): cover, Part I, Part II, matrix A1-D with
 *    weight sub totals, undertaking, Rating Scale, Agreed Ratings, Final Score, Addendum. No budget block, personal
 *    attributes or training.
 *  - ORG: the organisational balanced scorecard summary (not a client contract).
 *
 * Two modes. CONTRACT is the start-of-year document (agreed columns only; Actual, Raw and Weighted columns blank).
 * APPRAISAL is the end-of-period document with results and the final parts.
 *
 * Rules: no yellow shading anywhere; a missing value is a blank cell; the rating key and the labels come only from the
 * `ratingScale` the API returned (nothing is hard-coded); brand names, logo and footer come from lib/branding.ts.
 */
import { BRAND } from "@/lib/branding"

export type DocType = "EMPLOYEE" | "DEPARTMENT" | "CEO" | "BOARD" | "ORG"
export type DocMode = "CONTRACT" | "APPRAISAL"
export type Align = "left" | "center" | "right"

/** Symbolic fills are resolved by each renderer from the theme; any other value is a hex colour without "#". */
export type Fill = "head" | "section" | "total" | "label" | string

export interface DCell {
  t?: string
  /** Coloured fragments (the red indicator owner tag). Overrides `t`. */
  parts?: { t: string; color?: string }[]
  bold?: boolean
  italic?: boolean
  fill?: Fill
  color?: string
  align?: Align
  size?: number
  span?: number
  /** No cell borders (text beside a table, such as the rating key). */
  nb?: boolean
  /** Minimum row height in points (blank rows to write in). */
  h?: number
}

export type DBlock =
  | { k: "text"; t: string; bold?: boolean; italic?: boolean; size?: number; align?: Align; before?: number; after?: number; color?: string; pageBreak?: boolean; keepNext?: boolean }
  | { k: "list"; items: string[]; numbered?: boolean; size?: number }
  | { k: "table"; widths: number[]; rows: DCell[][]; header?: boolean; size?: number; border?: "grid" | "none"; borderColor?: string }
  | { k: "sig"; style: "ceo" | "director"; name: string; title: string; image?: string | null; date?: string }
  | { k: "images"; crest?: string | null; logo?: string | null; align: "split" | "center" }
  | { k: "dots"; n: number }

export interface DocModel {
  type: DocType
  mode: DocMode
  orientation: "portrait" | "landscape"
  theme: "ceo" | "director"
  /** Running footer text (upper-cased by the renderers). */
  footer: string
  blocks: DBlock[]
  /** File name stem without extension. */
  slug: string
}

export interface DocAssets {
  /** Government crest (shown on the NVCCZ build only). */
  crest?: string | null
  logo?: string | null
}

/** Text width in twips of an A4 page with 720 margins. */
export const PORTRAIT_WIDTH = 11906 - 1440
export const LANDSCAPE_WIDTH = 16838 - 1440

// ---------------------------------------------------------------------------- value helpers

export const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null
  const x = typeof v === "string" ? Number.parseFloat(v) : Number(v)
  return Number.isFinite(x) ? x : null
}
/** Round half away from zero to 2 decimals on the decimal string, so 1.575 gives 1.58 as on screen (toFixed gives 1.57). */
const round2 = (x: number): number => {
  const s = x < 0 ? -1 : 1
  return (s * Math.round(Number(`${Math.abs(x)}e2`))) / 100
}
/** Trimmed number for targets, actuals and weights. Blank when missing. */
export const amount = (v: unknown): string => {
  const x = num(v)
  if (x === null) return ""
  return Math.abs(x) >= 1000 ? x.toLocaleString("en-US", { maximumFractionDigits: 2 }) : String(round2(x))
}
/** Score with two decimals. Blank when missing. */
export const score2 = (v: unknown): string => {
  const x = num(v)
  return x === null ? "" : round2(x).toFixed(2)
}
const isDateRow = (r: any) => String(r?.targetType || "").toLowerCase() === "date" || /^dates?$/i.test(String(r?.kpiOrMeasure ?? r?.unit ?? ""))
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
/** Epoch day number or ISO date to "31 Mar 2029". */
export function dateText(v: unknown): string {
  if (v === null || v === undefined || v === "") return ""
  let d: Date | null = null
  if (typeof v === "number" || /^\d{4,6}$/.test(String(v))) d = new Date(Number(v) * 86400000)
  else if (/^\d{4}-\d{2}-\d{2}/.test(String(v))) d = new Date(String(v).slice(0, 10) + "T00:00:00Z")
  if (!d || Number.isNaN(+d)) return String(v)
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`
}
/** A target or actual with its unit: percent sign for "%", a calendar date for date rows. */
function valueText(v: unknown, unit: string | null | undefined, date: boolean, isoDate?: unknown): string {
  if (date) return dateText(isoDate || v)
  const a = amount(v)
  return a !== "" && unit === "%" ? `${a}%` : a
}
/** Allowable variance: "+/-10%", "+/-3 days", "+10%" (one-sided), "0" for no tolerance, blank when not set. */
export function varianceText(r: any, dateRow: boolean): string {
  const raw = num(r?.allowableVariance)
  if (raw === null) return ""
  if (raw === 0) return "0"
  const side = String(r?.allowableVarianceSide || "both").toLowerCase()
  const sign = side === "above" || side === "up" || side === "high" ? "+" : side === "below" || side === "down" || side === "low" ? "-" : "+/-"
  if (String(r?.allowableVarianceUnit || "percent").toLowerCase() === "absolute") {
    const u = String(r?.unit ?? r?.kpiOrMeasure ?? "").trim()
    // kpiOrMeasure holds the unit on seeded goals but may hold the measure's name; only a short token is a unit.
    const unit = dateRow ? "days" : u.length <= 10 ? u : ""
    return `${sign}${amount(raw)}${unit && unit !== "%" ? ` ${unit}` : unit === "%" ? "%" : ""}`
  }
  const pct = raw <= 1 ? raw * 100 : raw
  return `${sign}${Number(pct.toFixed(2))}%`
}
/** Numbered or bulleted text from a settings field: one item per line, list markers stripped. */
export function textLines(v: unknown): string[] {
  return String(v ?? "")
    .split(/\r?\n/)
    .map((s) => s.replace(/^\s*(?:\d+[.)]|[-*•])\s*/, "").trim())
    .filter(Boolean)
}
const isSystemRole = (s: string) => /^(MEMBER|HEAD|ADMIN|MANAGER|USER|EMPLOYEE|SUPER_ADMIN|SYSTEM_ADMIN|OFFICER)$/i.test(s.trim())
const slugify = (s: string) => s.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase()

/** Board Chairperson from the configured setting or the contract signatory (API `boardChairperson`), never the reviewer. */
export const boardChairName = (data: any): string =>
  data?.boardChairperson?.name || data?.document?.signatureBlock?.boardChairperson?.name || data?.board?.chairpersonName || ""
/** Printed in place of a blank when no Board Chairperson is configured (Settings) or named as the contract signatory. */
export const CHAIR_NOT_SET = "NOT SET - Board Chairperson required (Performance Settings)"
export const boardChairOrNotSet = (data: any): string => boardChairName(data) || CHAIR_NOT_SET

// ---------------------------------------------------------------------------- shared pieces

function scaleOf(data: any): { levels: any[]; min?: number; max?: number } {
  const s = data?.ratingScale || data?.scores?.ratingScale || data?.document?.ratingScale || null
  return { levels: Array.isArray(s?.levels) ? s.levels : [], min: s?.min, max: s?.max }
}
const periodOf = (data: any) => String(data?.contract?.periodLabel || data?.document?.header?.reviewPeriod || data?.reviewPeriod || "")
const isScored = (r: any) => String(r?.scoreStatus || "SCORED") === "SCORED" && num(r?.rawRating) !== null && !r?.excludedFromScoring
const isPending = (r: any) => {
  const s = String(r?.scoreStatus || "")
  return s === "PENDING_ACTUAL" || s === "PENDING_APPROVAL"
}
/** A finalised (frozen) scorecard prints its snapshot; say so under the final score. */
const frozenLine = (data: any): string => (data?.frozen ? `Finalised scorecard${data?.frozenAt ? `, locked ${dateText(data.frozenAt)}` : ""}.` : "")
/** D16: a rating the appraiser changed, or a level that demands a reason, prints its written justification in the appraisal. */
function justificationBlocks(items: any[]): DBlock[] {
  const out: DBlock[] = []
  const withText = (items || []).filter((r) => r && String(r.ratingJustification || "").trim())
  if (!withText.length) return out
  out.push({ k: "text", t: "Rating justifications", bold: true, size: 9, before: 8, after: 2, keepNext: true } as any)
  for (const r of withText) {
    const name = String(r.goal || r.indicatorName || r.goalName || r.title || "Objective")
    const rating = r.rawRating !== null && r.rawRating !== undefined && typeof r.rawRating !== "string" ? ` (rating ${r.rawRating})` : ""
    out.push({ k: "text", t: `${name}${rating}: ${String(r.ratingJustification).trim()}`, size: 8.5, after: 2 } as any)
  }
  return out
}

const PARTIAL_NOTE = "Rows without an actual, or whose actual is awaiting approval, are left blank and are not included in the total. The remaining weights are rescaled, so the total shown is partial."

/** The rating scale as a table: value and the description the client printed with it, straight from the payload. */
function scaleTable(levels: any[], widths: number[]): DBlock {
  return {
    k: "table", widths, size: 9,
    rows: [
      [{ t: "Rating", bold: true, fill: "head" }, { t: "Description", bold: true, fill: "head" }],
      ...levels.map((l) => [{ t: String(l.value), align: "center" as Align }, { t: String(l.description || l.label || "") }]),
    ],
  }
}

function personalAttributes(data: any, width: number): DBlock[] {
  const attrs: any[] = data?.document?.qualitativeSections?.personalAttributes || []
  if (!attrs.length) return []
  const cols: string[] = (attrs[0]?.columns || []).map((c: any) => String(c.label))
  const first = Math.round(width * 0.4)
  const rest = Math.floor((width - first) / Math.max(1, cols.length))
  return [
    { k: "text", t: "B. PERSONAL ATTRIBUTES (Tick appropriate box)", bold: true, size: 10, before: 14, after: 6, keepNext: true },
    {
      k: "table", header: true, widths: [first, ...cols.map(() => rest)],
      rows: [
        [{ t: "", fill: "head" }, ...cols.map((c) => ({ t: c, bold: true, fill: "head" as Fill, align: "center" as Align }))],
        ...attrs.map((a) => [{ t: String(a.attribute) }, ...(a.columns || []).map((c: any) => ({ t: c.selected ? "X" : "", bold: true, align: "center" as Align }))] as DCell[]),
      ],
    },
  ]
}

function commentsBlocks(data: any, width: number): DBlock[] {
  const oc = String(data?.document?.overallComments ?? "").trim()
  const cp = String(data?.document?.careerPotential ?? "").trim()
  const box = (head: string, text: string): DBlock[] => [
    { k: "table", widths: [width], rows: [[{ t: head, bold: true, fill: "head" }], ...(text ? [[{ t: text }]] : [])] },
    ...(text ? [] : [{ k: "dots", n: 5 } as DBlock]),
  ]
  return [
    { k: "text", t: "C. OVERALL COMMENTS", bold: true, size: 10, before: 14, after: 6, keepNext: true },
    ...box("Overall comments", oc),
    { k: "text", t: "", before: 4 },
    ...box("Appraisee's potential regarding career progression", cp),
  ]
}

/** Training and Development table from the qualitative template (Part IV). In CONTRACT mode only the beginning of cycle is filled. */
function trainingBlocks(data: any, mode: DocMode, width: number, appraisee: string): DBlock[] {
  const td = data?.document?.qualitativeSections?.trainingAndDevelopment || data?.trainingAndDevelopment || {}
  const pick = (v: any) => (typeof v === "string" ? { area: v, intervention: "" } : {
    area: v?.area || v?.areaForImprovement || v?.title || v?.text || "",
    intervention: v?.intervention || v?.suggestedIntervention || v?.description || "",
  })
  const begin: { area: string; intervention: string }[] = (td.beginningOfCycle || []).map(pick).filter((r: any) => r.area)
  const end: { area: string; intervention: string }[] = mode === "APPRAISAL" ? (td.endOfCycle || []).map(pick).filter((r: any) => r.area) : []
  const interventions: string[] = (td.interventions || []).map((i: any) => (typeof i === "string" ? i : i?.intervention || i?.text || "")).filter(Boolean)
  const n = Math.max(begin.length, end.length, 3)
  const q = Math.floor(width / 4)
  const rows: DCell[][] = [
    [{ t: "Beginning of Performance Cycle", bold: true, align: "center", span: 2 }, { t: "End of Performance Cycle", bold: true, align: "center", span: 2 }],
    [{ t: "Areas for Improvement", bold: true, align: "center" }, { t: "Suggested intervention(s)", bold: true, align: "center" }, { t: "Areas for Improvement", bold: true, align: "center" }, { t: "Suggested intervention(s)", bold: true, align: "center" }],
  ]
  for (let i = 0; i < n; i++) {
    rows.push([{ t: begin[i]?.area || "", h: 26 }, { t: begin[i]?.intervention || (i === 0 && !begin.length ? interventions.join("; ") : "") }, { t: end[i]?.area || "" }, { t: end[i]?.intervention || "" }])
  }
  rows.push([{ t: "Signature", bold: true }, { t: "Date", bold: true }, { t: "Signature", bold: true }, { t: "Date", bold: true }])
  rows.push([{ t: "Appraiser:", italic: true, h: 24 }, { t: "" }, { t: "" }, { t: "" }])
  rows.push([{ t: `Appraisee: ${appraisee}`.trim(), italic: true, h: 24 }, { t: "" }, { t: "" }, { t: "" }])
  return [
    { k: "text", t: "PART IV", bold: true, size: 12, align: "center", before: 18, after: 4, keepNext: true },
    { k: "text", t: "TRAINING AND DEVELOPMENT", bold: true, size: 10, after: 6, keepNext: true },
    { k: "table", widths: [q, q, q, width - 3 * q], rows, size: 9 },
  ]
}

function finalAssessmentKey(levels: any[]): string[] {
  return levels.map((l) => `Rating ${l.value}: ${l.description || l.label || ""}`)
}

// ---------------------------------------------------------------------------- EMPLOYEE / DEPARTMENT (Director contract)

export const DIRECTOR_HEAD = [
  "Sub-Programme Output", "Individual Output", "Output Indicator / measure", "Weight", "Target", "Actual Performance", "Allowable variance (+/-)",
  "Actual variance", "Score / Rating", "Weighted score (Weight x Score)", "Strategic Initiatives / Actions", "Evidence of results",
]
const DIRECTOR_WIDTHS = [1700, 1900, 1400, 650, 950, 1000, 950, 900, 750, 950, 2200, 1948]

/** "1. Credit operations (6)": the bracketed number is the group's total weight, recomputed from the group. */
function subProgrammeLabel(raw: string, groupWeight: number | null): string {
  const text = raw.trim()
  if (!text) return ""
  const base = text.replace(/\s*\(\s*[\d.]+\s*\)\s*$/, "").replace(/^undefined\.?\s*/i, "")
  return groupWeight === null ? text : `${base} (${amount(groupWeight)})`
}

function directorMatrix(rows: any[], dept: boolean, mode: DocMode): { block: DBlock; partial: boolean; agreedTotal: number; weightedTotal: number } {
  const appraisal = mode === "APPRAISAL"
  const out: DCell[][] = [DIRECTOR_HEAD.map((t) => ({ t, bold: true, fill: "head" as Fill, align: "center" as Align, size: 7.5 }))]
  let prev = ""
  let agreedTotal = 0
  let weightedTotal = 0
  let partial = false
  // Group weight: the sum of the agreed weights of each run of rows with the same sub-programme output.
  const groupSum = new Map<number, number>()
  rows.forEach((r, i) => {
    const key = String(r.subProgrammeOutput ?? "").trim()
    let start = i
    while (start > 0 && String(rows[start - 1].subProgrammeOutput ?? "").trim() === key) start--
    groupSum.set(start, (groupSum.get(start) ?? 0) + (num(r.weight) ?? 0))
  })
  rows.forEach((r, i) => {
    const date = isDateRow(r)
    const unit = String(r.kpiOrMeasure ?? "")
    const sub = String(r.subProgrammeOutput ?? "").trim()
    let start = i
    while (start > 0 && String(rows[start - 1].subProgrammeOutput ?? "").trim() === sub) start--
    const gw = num(r.groupWeight) ?? groupSum.get(start) ?? null
    const subText = sub && sub !== prev ? subProgrammeLabel(sub, gw) : ""
    prev = sub
    const agreed = num(r.weight) ?? 0
    const eff = num(r.effectiveWeight)
    agreedTotal += agreed
    const scored = appraisal && isScored(r)
    if (appraisal && isPending(r)) partial = true
    const actualRaw = dept ? r.actualDirect ?? r.actual : r.actual
    const weightText = scored && eff !== null && Math.abs(eff - agreed) > 0.005 ? `${amount(agreed)} (${amount(eff)})` : amount(agreed)
    if (scored) weightedTotal += num(r.weightedScore) ?? 0
    out.push([
      { t: subText, bold: true, size: 8 },
      { t: String(r.goal ?? ""), size: 8 },
      { t: unit, align: "center", size: 8 },
      { t: weightText, align: "center", size: 8 },
      { t: valueText(r.target, unit, date, r.targetDate), align: "center", size: 8 },
      { t: appraisal && !isPending(r) ? valueText(actualRaw, unit, date) : "", align: "center", size: 8 },
      { t: varianceText(r, date), align: "center", size: 8 },
      { t: scored ? amount(r.variance) : "", align: "center", size: 8 },
      { t: scored ? String(r.rawRating) : "", align: "center", size: 8 },
      { t: scored ? amount(r.weightedScore) : "", align: "center", size: 8 },
      { t: String(r.strategicInitiatives ?? "").trim(), size: 8 },
      { t: String(r.evidenceOfResults ?? "").trim(), size: 8 },
    ])
  })
  if (rows.length) {
    const e: DCell = { t: "" }
    out.push([{ t: "Total", bold: true, size: 8 }, e, e, { t: amount(agreedTotal), bold: true, align: "center", size: 8 }, e, e, e, e, e, { t: appraisal ? amount(weightedTotal) : "", bold: true, align: "center", size: 8 }, e, e])
  } else {
    out.push([{ t: "No goals are on this scorecard for the period.", italic: true, span: DIRECTOR_WIDTHS.length, size: 8 }])
  }
  return { block: { k: "table", widths: DIRECTOR_WIDTHS, rows: out, header: true, size: 8 }, partial, agreedTotal, weightedTotal }
}

function budgetBlocks(data: any, mode: DocMode): DBlock[] {
  const b = data?.document?.budget || {}
  const cur = String(b.currency || "USD")
  const alloc = num(b.allocatedBudget)
  const spend = num(b.actualSpend)
  const av = num(b.allowableVariance)
  const appraisal = mode === "APPRAISAL"
  const rating = appraisal ? num(b.score) : null
  const e = (t: string): DCell => ({ t, align: "center" })
  return [
    { k: "text", t: "PERFORMANCE MATRIX", bold: true, size: 11, align: "center", before: 16, after: 4, keepNext: true },
    { k: "text", t: `B. Budget Performance (10%)`, bold: true, size: 10, align: "center", after: 6, keepNext: true },
    {
      k: "table", size: 9, widths: [2600, 2200, 2600, 2600, 1700, 1700],
      rows: [
        ["Budget Allocation", "Allowable variance", "Actual Utilization", "Actual Variance", "Rating", "Weighted Score"].map((t) => ({ t, bold: true, fill: "head" as Fill, align: "center" as Align })),
        [
          e(alloc === null ? cur : `${cur} ${amount(alloc)}`),
          e(av === null ? `+/- ${cur}` : av === 0 ? "0" : `+/- ${cur} ${amount(av)}`),
          e(appraisal ? (spend === null ? cur : `${cur} ${amount(spend)}`) : cur),
          e(appraisal && alloc !== null && spend !== null ? `${cur} ${amount(spend - alloc)}` : cur),
          e(rating === null ? "" : String(rating)),
          e(rating === null ? "" : amount(rating * 10)),
        ],
      ],
    },
  ]
}

function directorDocument(type: "EMPLOYEE" | "DEPARTMENT", mode: DocMode, data: any, assets: DocAssets): DocModel {
  const dept = type === "DEPARTMENT"
  const appraisal = mode === "APPRAISAL"
  const e = data?.employee || {}
  const d = data?.department || {}
  const period = periodOf(data)
  const { levels } = scaleOf(data)
  const rows: any[] = data?.document?.performanceMatrix || []
  const sc = data?.scores || {}
  const bud = data?.document?.budget || {}
  const budgetIncluded = appraisal ? num(sc.budgetScore) !== null : num(bud.allocatedBudget) !== null
  const resultsWeight = budgetIncluded ? 90 : 100
  const ct = data?.document?.contractText || {}
  const src = data?.document?.contractTextSource || {}
  const appraiser = String(data?.appraiser?.name || data?.contract?.reviewer?.name || data?.contract?.reviewerName || "")
  const subjectName = dept ? String(d.managerName || d.headOfDepartmentName || "") : String(e.name || "")
  const rawTitle = dept ? "Head of Department" : String(e.jobTitle || e.title || e.role || "")
  const subjectTitle = !rawTitle || isSystemRole(rawTitle) ? (dept ? "Head of Department" : "Employee") : rawTitle
  // A department with no head arrives as the sentence "This department does not have a head"; that is fine as a signature
  // line but not as a name inside the cover and the Part I sentence.
  const nameInText = /does not have a head/i.test(subjectName) ? "" : subjectName
  const subjectRole = dept ? "HEAD OF DEPARTMENT" : subjectTitle.toUpperCase()
  const unit = dept ? `${String(d.name || "")} Department` : String(e.department || "")
  const legal = BRAND.legalName
  const W = LANDSCAPE_WIDTH
  const blocks: DBlock[] = []

  // Cover (client page 1: centred parties, no table).
  if (assets.logo) blocks.push({ k: "images", logo: assets.logo, align: "center" })
  blocks.push({ k: "text", t: "PERFORMANCE CONTRACT", bold: true, size: 14, align: "center", before: 90, after: 24 })
  blocks.push({ k: "text", t: "BETWEEN", bold: true, size: 11, align: "center", after: 20 })
  blocks.push({ k: "text", t: `THE CHIEF EXECUTIVE OFFICER OF ${legal.toUpperCase()}`, bold: true, size: 11, align: "center", after: 4 })
  const chiefName = String(data?.chiefExecutive?.name || "")
  if (chiefName && !dept) blocks.push({ k: "text", t: `(${chiefName})`, size: 9, bold: true, align: "center", after: 12 })
  blocks.push({ k: "text", t: "AND", bold: true, size: 11, align: "center", before: 8, after: 12 })
  blocks.push({ k: "text", t: dept ? `HEAD OF DEPARTMENT, ${unit.toUpperCase()}` : `${subjectRole}${unit ? `, ${unit.toUpperCase()}` : ""}`, bold: true, size: 11, align: "center", after: 4 })
  if (nameInText) blocks.push({ k: "text", t: `(${nameInText})`, size: 9, bold: true, align: "center", after: 14 })
  blocks.push({ k: "text", t: `${period} ${dept ? "DEPARTMENT " : ""}PERFORMANCE CONTRACT`.trim(), bold: true, size: 11, align: "center", before: 14 })

  // Part I.
  blocks.push({ k: "text", t: `${dept ? "DEPARTMENT " : ""}PERFORMANCE CONTRACT${period ? ` FOR ${period.toUpperCase()}` : ""}`, bold: true, size: 11, align: "center", pageBreak: true, after: 10 })
  blocks.push({ k: "text", t: "PART I", bold: true, size: 11, align: "center", after: 6 })
  blocks.push({ k: "text", t: `This Performance Contract is entered into between the Chief Executive Officer (in case where the ${dept ? "Head of Department" : "employee's line manager"} reports to the Chief Executive Officer) of ${legal} and the ${dept ? "Head of Department" : "employee"}${nameInText ? `, ${nameInText}` : ""}, bearing in mind that:`, size: 10, after: 6 })
  blocks.push({
    k: "list", size: 10,
    items: [
      `${BRAND.agencyLine} is committed to ensuring that the organisation is well managed and cost effective in delivering efficient and quality service;`,
      "This Contract represents a basis for continuous improvement and meets the needs and expectations of the organisation's stakeholders;",
      `This Contract guides the programmes and priorities of the ${dept ? "Department" : "Department/Unit/Section"} for the budget year.`,
    ],
  })
  blocks.push({ k: "text", t: `${BRAND.agencyLine}, through the Chief Executive Officer will provide oversight and support to ensure the achievement of the results specified in this contract.`, size: 10, before: 6, after: 6 })
  for (const [label, key] of [["Mission", "mission"], ["Mandate", "mandate"], ["Overall functions", "overallFunctions"], ["Programmes", "programmes"]] as const) {
    if (src[key] === "setting" && String(ct[key] ?? "").trim()) {
      blocks.push({ k: "text", t: label.toUpperCase(), bold: true, size: 10, before: 6, after: 3 })
      const items = textLines(ct[key])
      blocks.push(items.length > 1 ? { k: "list", items, numbered: true, size: 10 } : { k: "text", t: items[0] || "", size: 10 })
    }
  }

  // Part II.
  const who = dept ? "HEAD OF DEPARTMENT" : "EMPLOYEE"
  blocks.push({ k: "text", t: "PART II", bold: true, size: 11, align: "center", before: 14, after: 6 })
  blocks.push({ k: "text", t: `OBLIGATIONS AND COMMITMENTS OF THE ${who}`, bold: true, size: 10, after: 6 })
  const obl = textLines(ct.obligations)
  if (obl.length > 1) {
    blocks.push({ k: "text", t: "I undertake to do the following:", size: 10, after: 3 })
    blocks.push({ k: "list", items: obl, numbered: true, size: 10 })
  } else if (obl.length === 1) {
    blocks.push({ k: "text", t: obl[0], size: 10, after: 4 })
  }
  blocks.push({ k: "text", t: "I commit to the achievement of Results (outputs and outcomes) contained in the Performance Matrix below. I also commit to the effective and efficient utilization of allocated resources.", size: 10, before: 6, after: 6 })
  blocks.push({ k: "text", t: "I shall submit quarterly and annual performance reports as well as demanded reports to the Chief Executive Officer in the prescribed format as per the provisions of this Performance Matrix.", size: 10, after: 6 })
  blocks.push({ k: "text", t: `This Performance Contract will run for the period ${period}.`, size: 10, after: 8 })

  // Performance matrix.
  const m = directorMatrix(rows, dept, mode)
  blocks.push({ k: "text", t: dept ? "PERFORMANCE MATRIX (A. RESULTS DELIVERY)" : "PERFORMANCE MATRIX (A. RESULTS DELIVERY)", bold: true, size: 11, align: "center", pageBreak: true, after: 6 })
  blocks.push(m.block)
  if (rows.length) blocks.push({ k: "text", t: `TOTAL  ${resultsWeight}% of Total Score above`, bold: true, size: 9, before: 6 })
  if (appraisal && m.partial) blocks.push({ k: "text", t: PARTIAL_NOTE, italic: true, size: 8, before: 4 })
  if (appraisal) blocks.push(...justificationBlocks(rows))

  // B. Budget.
  blocks.push(...budgetBlocks(data, mode))

  // Part III.
  const ceoName = String(data?.chiefExecutive?.name || "")
  blocks.push({ k: "text", t: "PART III", bold: true, size: 12, align: "center", before: 18, after: 4, keepNext: true, pageBreak: true })
  blocks.push({ k: "text", t: "APPROVAL OF THE CONTRACT", bold: true, size: 10, keepNext: true })
  blocks.push({ k: "text", t: "I hereby undertake to achieve the results specified in this contract", size: 9, after: 10, keepNext: true })
  blocks.push({ k: "text", t: dept ? "HEAD OF DEPARTMENT" : subjectRole, bold: true, size: 9, keepNext: true })
  blocks.push({ k: "sig", style: "director", name: subjectName, title: "" })
  if (!dept && appraiser && appraiser.toLowerCase() !== ceoName.toLowerCase()) {
    blocks.push({ k: "text", t: "LINE MANAGER", bold: true, size: 9, keepNext: true })
    blocks.push({ k: "sig", style: "director", name: appraiser, title: "" })
  }
  blocks.push({ k: "text", t: `For and on behalf of ${legal}`, size: 9, before: 10, keepNext: true })
  blocks.push({ k: "text", t: `CHIEF EXECUTIVE OFFICER FOR ${legal.toUpperCase()}`, bold: true, size: 9, keepNext: true })
  blocks.push({ k: "sig", style: "director", name: ceoName, title: "" })

  // Part IV.
  blocks.push(...trainingBlocks(data, mode, W, subjectName))

  if (appraisal) {
    // Part V.
    const scoreRows: [string, string][] = [
      [`A. Results Delivery (${resultsWeight}%)`, score2(sc.resultsDeliveryScore)],
      ["B. Budget Performance (10%)", num(sc.budgetScore) === null ? "Not applicable" : score2(sc.budgetScore)],
      ["TOTAL SCORE", score2(dept ? sc.departmentScore ?? sc.finalScore : sc.finalScore)],
    ]
    const key = finalAssessmentKey(levels)
    const n = Math.max(scoreRows.length, key.length)
    const fr: DCell[][] = [[{ t: "A. FINAL RATING", bold: true }, { t: "Score", bold: true, align: "center" }, { t: "", nb: true }, { t: "Key:", bold: true, nb: true }]]
    for (let i = 0; i < n; i++) {
      const left = scoreRows[i]
      fr.push([
        left ? { t: left[0], bold: i === scoreRows.length - 1 } : { t: "", nb: true },
        left ? { t: left[1], align: "center", bold: i === scoreRows.length - 1 } : { t: "", nb: true },
        { t: "", nb: true },
        { t: key[i] || "", nb: true, size: 8.5 },
      ])
    }
    blocks.push({ k: "text", t: "PART V", bold: true, size: 12, align: "center", before: 18, after: 4, pageBreak: true, keepNext: true })
    blocks.push({ k: "text", t: "FINAL PERFORMANCE ASSESSMENT (End of Year)", bold: true, size: 10, align: "center", after: 8, keepNext: true })
    blocks.push({ k: "table", widths: [4600, 1700, 500, 8598], rows: fr, size: 9, border: "grid" })
    if (sc.performanceLabel) blocks.push({ k: "text", t: String(sc.performanceLabel), italic: true, size: 9, before: 4 })
    blocks.push(...personalAttributes(data, W))
    blocks.push(...commentsBlocks(data, W))

    // Part VI.
    blocks.push({ k: "text", t: "PART VI", bold: true, size: 12, align: "center", before: 18, after: 4, keepNext: true, pageBreak: true })
    blocks.push({ k: "text", t: "D. APPRAISAL CERTIFICATION", bold: true, size: 10, after: 6, keepNext: true })
    blocks.push({ k: "table", widths: [3000, 2000], size: 10, rows: [[{ t: "Final Score", bold: true, fill: "head" }, { t: score2(dept ? sc.departmentScore ?? sc.finalScore : sc.finalScore), bold: true, align: "center" }]] })
    if (frozenLine(data)) blocks.push({ k: "text", t: frozenLine(data), italic: true, size: 9, before: 4 })
    blocks.push({ k: "text", t: subjectTitle.toUpperCase(), bold: true, size: 9, before: 14, keepNext: true })
    blocks.push({ k: "sig", style: "director", name: subjectName, title: "" })
    if (!dept && appraiser && appraiser.toLowerCase() !== ceoName.toLowerCase()) {
      blocks.push({ k: "text", t: "LINE MANAGER", bold: true, size: 9, keepNext: true })
      blocks.push({ k: "sig", style: "director", name: appraiser, title: "" })
    }
    blocks.push({ k: "text", t: `For and on behalf of ${legal}`, size: 9, before: 10, keepNext: true })
    blocks.push({ k: "text", t: `CHIEF EXECUTIVE OFFICER FOR ${legal.toUpperCase()}`, bold: true, size: 9, keepNext: true })
    blocks.push({ k: "sig", style: "director", name: ceoName, title: "" })

    if (dept) {
      const roll: any[] = [data?.document?.rollupTable, data?.rollupSummary, data?.employeeRollupSummary, data?.document?.employeeRollupSummary].find((a) => Array.isArray(a) && a.length) || []
      if (roll.length) {
        blocks.push({ k: "text", t: "ANNEX: EMPLOYEE ROLL-UP", bold: true, size: 11, align: "center", pageBreak: true, after: 8 })
        blocks.push({
          k: "table", widths: [6000, 2000, 7398], size: 9, header: true,
          rows: [
            ["Employee", "Score", "Rating"].map((t) => ({ t, bold: true, fill: "head" as Fill })),
            ...roll.map((r) => [{ t: String(r.employeeName || r.name || "") }, { t: score2(r.score ?? r.finalScore ?? r.employeeScore), align: "center" as Align }, { t: String(r.performanceLabel || r.label || "") }] as DCell[]),
          ],
        })
      }
    }
  }

  const footer = dept ? `${unit}, Head of Department - Performance Contract` : `${subjectName || "Employee"}${subjectTitle ? `, ${subjectTitle}` : ""} - Performance Contract`
  const subjectSlug = slugify(dept ? unit : subjectName || "employee")
  return { type, mode, orientation: "landscape", theme: "director", footer, blocks, slug: `${type.toLowerCase()}-${mode.toLowerCase()}-${subjectSlug}-${slugify(period)}` }
}

// ---------------------------------------------------------------------------- CEO / BOARD (Board-to-CEO contract)

const SECTION_ORDER = ["A1", "A2", "B", "C", "D"]
const CEO_WIDTHS = [480, 2150, 1000, 900, 1100, 1100, 1000, 1100, 700, 936]

function ceoDocument(type: "CEO" | "BOARD", mode: DocMode, data: any, assets: DocAssets): DocModel {
  const isCeo = type === "CEO"
  const appraisal = mode === "APPRAISAL"
  const W = PORTRAIT_WIDTH
  const sections = data?.sections || {}
  const period = periodOf(data)
  const { levels } = scaleOf(data)
  const legal = BRAND.legalName
  const hdr = data?.document?.header || {}
  const ceoName = String(data?.ceo?.name || hdr.ceoName || "")
  const chair = boardChairOrNotSet(data)
  const sb = data?.document?.signatureBlock || {}
  const minister = String(sb?.ministryRepresentative?.name || "")
  const ct = data?.document?.contractText || {}
  const vision = String(data?.document?.vision ?? "").trim()
  const strip = (s: string) => (isCeo ? s : s.replace(/^\s*Board:\s*/i, ""))
  const blocks: DBlock[] = []

  // Cover.
  blocks.push({ k: "images", crest: BRAND.key === "nvccz" ? assets.crest : null, logo: assets.logo, align: "split" })
  blocks.push({ k: "text", t: "PERFORMANCE CONTRACT", bold: true, size: 15, align: "center", before: 150, after: 18 })
  blocks.push({ k: "text", t: "BETWEEN", bold: true, size: 11, align: "center", after: 10 })
  blocks.push({ k: "text", t: isCeo ? `THE BOARD OF ${legal.toUpperCase()}` : "THE SHAREHOLDER", bold: true, size: 11, align: "center", after: 4 })
  if (!isCeo) blocks.push({ k: "text", t: `(THE MINISTER RESPONSIBLE FOR ${legal.toUpperCase()})`, size: 10, align: "center", after: 4 })
  if (!isCeo && minister) blocks.push({ k: "text", t: minister, size: 10, align: "center", after: 4 })
  blocks.push({ k: "text", t: "AND", bold: true, size: 11, align: "center", before: 6, after: 10 })
  blocks.push({ k: "text", t: isCeo ? `THE CEO OF ${legal.toUpperCase()}` : `THE BOARD OF DIRECTORS OF ${legal.toUpperCase()}`, bold: true, size: 11, align: "center", after: 4 })
  blocks.push({ k: "text", t: `(${BRAND.name})`, size: 10, align: "center", after: 4 })
  if (isCeo && ceoName) blocks.push({ k: "text", t: ceoName, size: 10, align: "center", after: 4 })
  if (!isCeo && chair) blocks.push({ k: "text", t: `Chairperson: ${chair}`, size: 10, align: "center", after: 4 })
  blocks.push({ k: "text", t: period || "", bold: true, size: 11, align: "center", before: 14 })
  blocks.push({ k: "text", t: period ? `PERFORMANCE CONTRACT ${period}` : "PERFORMANCE CONTRACT", bold: true, size: 11, align: "center", before: 4 })

  // Recital and Part I.
  blocks.push({ k: "text", t: period ? `PERFORMANCE CONTRACT ${period}` : "PERFORMANCE CONTRACT", bold: true, size: 11, align: "center", pageBreak: true, after: 10 })
  blocks.push({
    k: "text", size: 10, after: 6,
    t: isCeo
      ? `This Performance Contract (hereinafter referred to as "Contract") is entered into between the Board of Directors of ${legal} (hereinafter referred to as "Board") and the Chief Executive Officer of ${legal} (hereinafter referred to as the "CEO"), bearing in mind that:`
      : `This Performance Contract (hereinafter referred to as "Contract") is entered into between the Shareholder, represented by the Minister responsible for ${legal} (hereinafter referred to as "Shareholder"), and the Board of Directors of ${legal} (hereinafter referred to as "Board"), bearing in mind that:`,
  })
  blocks.push({
    k: "list", size: 10,
    items: isCeo
      ? [
          "The Board is committed to ensuring that the organisation is well managed and cost effective in delivering efficient and quality service;",
          "This Contract represents a basis for continuous improvement and meets the needs and expectations of the organisation's stakeholders;",
          "This Contract guides the programmes and management priorities of the organisation for the budget year.",
        ]
      : [
          "The Shareholder is committed to ensuring that the organisation is well governed and delivers efficient and quality service;",
          "This Contract represents a basis for continuous improvement in the governance of the organisation;",
          "This Contract guides the governance priorities of the Board for the budget year.",
        ],
  })
  blocks.push({ k: "text", t: "PART I", bold: true, size: 11, align: "center", before: 14, after: 6 })
  const part1 = (label: string, v: string, mode2: "para" | "bullets" | "numbered") => {
    const items = textLines(v)
    if (!items.length) return
    if (mode2 === "para" || items.length === 1) {
      blocks.push({ k: "text", t: `${label}: ${items.join(" ")}`, size: 10, after: 4 })
      return
    }
    blocks.push({ k: "text", t: `${label}:`, bold: true, size: 10, before: 4, after: 3, keepNext: true })
    blocks.push({ k: "list", items, numbered: mode2 === "numbered", size: 10 })
  }
  if (vision) blocks.push({ k: "text", t: `VISION: ${vision}`, size: 10, after: 4 })
  part1("MISSION", ct.mission, "para")
  part1("TERMS OF REFERENCE/MANDATE", ct.mandate, "bullets")
  part1("OVERALL FUNCTIONS", ct.overallFunctions, "numbered")
  part1("PROGRAMMES", ct.programmes, "numbered")
  part1("OUTCOMES", ct.outcomes, "numbered")
  part1("OUTPUTS", ct.outputs, "numbered")

  // Part II.
  const who = isCeo ? "CEO" : "BOARD"
  blocks.push({ k: "text", t: `PART II  OBLIGATIONS AND COMMITMENTS OF THE ${who}`, bold: true, size: 11, before: 14, after: 6 })
  const obl = textLines(ct.obligations)
  if (obl.length > 1) {
    blocks.push({ k: "text", t: `The ${isCeo ? "CEO" : "Board"} undertakes to do the following:`, size: 10, after: 3 })
    blocks.push({ k: "list", items: obl, numbered: true, size: 10 })
  } else if (obl.length === 1) {
    blocks.push({ k: "text", t: obl[0], size: 10, after: 4 })
  }
  blocks.push({
    k: "text", size: 10, before: 4, after: 4,
    t: `The ${isCeo ? "CEO" : "Board"} is accountable for the performance of ${legal}. The ${isCeo ? "CEO" : "Board"} is further committed to completing the outputs that will contribute to the achievement of the outcomes contained in the Performance Contract Matrix below, and explained in detail in the addendum attached.`,
  })
  blocks.push({ k: "text", t: `The ${isCeo ? "CEO" : "Board"} shall submit quarterly and annual performance reports as well as demanded reports to the ${isCeo ? "Board" : "Shareholder"} in the prescribed format as per the provisions of this Performance Contract Matrix.`, size: 10, after: 4 })
  blocks.push({ k: "text", t: `This performance contract will run for the period ${period}.`, size: 10, after: 4 })

  // Matrix.
  blocks.push({ k: "text", t: "PERFORMANCE CONTRACT MATRIX", bold: true, size: 12, align: "center", pageBreak: true, after: 6 })
  blocks.push({ k: "text", t: "Please note that the last three columns (Actual Performance, Raw score and Weighted score) are to be completed when rating performance, at the end of the performance cycle, while all other columns have to be completed at the beginning of the performance cycle.", italic: true, size: 8, after: 8 })
  const head = ["", "PERFORMANCE AREA / CATEGORY", "Measurement Unit", "Weightage", "Performance Previous Year", "Performance Target For Budget Year", "Allowable variance", "Actual Performance", "Raw score", "Weighted score (Raw score x weight)"]
  const rows: DCell[][] = [head.map((t) => ({ t, bold: true, fill: "head" as Fill, size: 7.5, align: "center" as Align }))]
  const grey = (): DCell => ({ t: "", fill: "section" })
  let totW = 0
  let totWS = 0
  let partial = false
  const agreedOf = (i: any) => num(i.originalWeight) ?? num(i.weight) ?? 0
  for (const k of SECTION_ORDER) {
    const sec = sections[k]
    if (!sec) continue
    const sw = num(sec.weight)
    const secW = sw === null ? null : sw <= 1 ? sw * 100 : sw
    rows.push([{ t: k, bold: true, align: "center" }, { t: String(sec.label || k), bold: true }, grey(), { t: secW === null ? "" : amount(secW), bold: true, align: "center", fill: "section" }, grey(), grey(), grey(), grey(), grey(), grey()])
    let subW = 0
    let subWS = 0
    let group: string | null = null
    const inds: any[] = sec.indicators || []
    inds.forEach((i, idx) => {
      const g = String(i.subProgrammeOutput ?? "").trim()
      if (g && g !== group) {
        let gw = 0
        for (let j = idx; j < inds.length && String(inds[j].subProgrammeOutput ?? "").trim() === g; j++) gw += agreedOf(inds[j])
        rows.push([{ t: "" }, { t: g.replace(/\s*\(\s*[\d.]+\s*\)\s*$/, ""), bold: true, fill: "section" }, grey(), { t: amount(gw), bold: true, align: "center", fill: "section" }, grey(), grey(), grey(), grey(), grey(), grey()])
      }
      group = g
      const date = String(i.targetType || "").toLowerCase() === "date" || !!i.targetDate
      const scored = appraisal && isScored(i)
      if (appraisal && isPending(i)) partial = true
      const agreed = agreedOf(i)
      const eff = num(i.effectiveWeight)
      subW += agreed
      if (scored) subWS += num(i.weightedScore) ?? 0
      const weightText = scored && eff !== null && Math.abs(eff - agreed) > 0.005 ? `${amount(agreed)} (${amount(eff)})` : amount(agreed)
      const vrow = { ...i, kpiOrMeasure: i.unit }
      rows.push([
        { t: "" },
        { parts: [{ t: strip(String(i.indicatorName || "")) }, ...(i.ownerTag ? [{ t: ` ${String(i.ownerTag).toUpperCase()}`, color: "FF0000" }] : [])], size: 8 },
        { t: String(i.unit || ""), align: "center", size: 8 },
        { t: weightText, align: "center", size: 8 },
        { t: valueText(i.previousYearActual, i.unit, date), align: "center", size: 8 },
        { t: valueText(i.targetValue, i.unit, date, i.targetDate), align: "center", size: 8 },
        { t: varianceText(vrow, date), align: "center", size: 8 },
        { t: appraisal && !i.missingValue ? valueText(i.computedActual, i.unit, date, i.actualDate) : "", align: "center", size: 8 },
        { t: scored ? String(i.rawRating) : "", align: "center", size: 8 },
        { t: scored ? amount(i.weightedScore) : "", align: "center", size: 8 },
      ])
    })
    totW += subW
    totWS += subWS
    rows.push([{ t: "" }, { t: "Weights Sub total", bold: true }, { t: "" }, { t: amount(subW), bold: true, align: "center" }, { t: "" }, { t: "" }, { t: "" }, { t: "" }, { t: "" }, { t: appraisal ? amount(subWS) : "", bold: true, align: "center" }])
  }
  const tot = (): DCell => ({ t: "", fill: "total" })
  rows.push([{ t: "", fill: "total" }, { t: "TOTAL", bold: true, fill: "total" }, tot(), { t: amount(totW), bold: true, align: "center", fill: "total" }, tot(), tot(), tot(), tot(), tot(), { t: appraisal ? amount(totWS) : "", bold: true, align: "center", fill: "total" }])
  blocks.push({ k: "table", widths: CEO_WIDTHS, rows, header: true, size: 8 })
  if (appraisal && partial) blocks.push({ k: "text", t: PARTIAL_NOTE, italic: true, size: 8, before: 4 })
  if (appraisal) blocks.push(...justificationBlocks(SECTION_ORDER.flatMap((k) => (sections[k]?.indicators || []) as any[])))

  // Undertaking and signatures.
  blocks.push({ k: "text", t: "I hereby undertake to achieve the results specified in this contract.", italic: true, size: 10, before: 18, keepNext: true })
  const first = isCeo ? { name: ceoName, title: "Chief Executive Officer" } : { name: chair, title: "Board Chairperson" }
  const second = isCeo ? { name: chair, title: "Board Chairperson" } : { name: minister, title: "Shareholder Representative (Minister)" }
  blocks.push({ k: "sig", style: "ceo", name: first.name, title: first.title })
  blocks.push({ k: "sig", style: "ceo", name: second.name, title: second.title })

  if (appraisal) {
    // Rating scale and agreed ratings.
    blocks.push({ k: "text", t: "Rating Scale", bold: true, size: 11, align: "center", pageBreak: true, after: 6 })
    blocks.push(scaleTable(levels, [1200, W - 1200]))
    blocks.push({ k: "text", t: "AGREED RATINGS (Please use the Rating scale for guidance in allocating raw scores)", bold: true, size: 10, before: 18, after: 6 })
    const summary: any[] = data?.document?.agreedRatingsSummary || data?.agreedRatingsSummary || []
    const ar: DCell[][] = [[{ t: "SECTION", bold: true, fill: "head" }, { t: "HEADING", bold: true, fill: "head" }, { t: "RATING", bold: true, fill: "head", align: "center" }]]
    for (const k of SECTION_ORDER) {
      if (!sections[k]) continue
      const row = summary.find((a) => a.section === k)
      ar.push([{ t: k, align: "center" }, { t: String(row?.heading || sections[k]?.label || k) }, { t: (Array.isArray(sections[k]?.indicators) && sections[k].indicators.length > 0 && !sections[k].indicators.some((i: any) => i?.rawRating != null)) ? "" : score2(row?.sectionScore ?? sections[k]?.sectionScore), align: "center" }])
    }
    const total = summary.find((a) => a.section === "TOTAL")
    const finalScore = total?.sectionScore ?? data?.scores?.finalScore
    ar.push([{ t: "TOTAL", bold: true }, { t: "Final Score", bold: true }, { t: score2(finalScore), bold: true, align: "center" }])
    blocks.push({ k: "table", widths: [1400, W - 1400 - 2200, 2200], rows: ar, size: 9 })
    blocks.push({ k: "text", t: `Final Score: ${score2(finalScore)}`, bold: true, size: 11, before: 12 })
    if (data?.scores?.performanceLabel) blocks.push({ k: "text", t: String(data.scores.performanceLabel), italic: true, size: 9 })
    if (frozenLine(data)) blocks.push({ k: "text", t: frozenLine(data), italic: true, size: 9 })
    blocks.push({ k: "sig", style: "ceo", name: first.name, title: first.title })
    blocks.push({ k: "sig", style: "ceo", name: second.name, title: second.title })
  }

  // Addendum.
  blocks.push({ k: "text", t: "ADDENDUM TO PARTS A, B, C, AND D OF THE RESULTS MATRIX", bold: true, size: 11, pageBreak: true, after: 4 })
  blocks.push({ k: "text", t: "The following are the specific explanations for each target:", size: 9, after: 6 })
  const add: DCell[][] = [["PERFORMANCE AREA / CATEGORY", "Measurement Unit", "Explanation", "Weightage"].map((t) => ({ t, bold: true, fill: "head" as Fill, size: 8 }))]
  for (const k of SECTION_ORDER) {
    const sec = sections[k]
    if (!sec) continue
    add.push([{ t: `${k}  ${sec.label || ""}`, bold: true, fill: "section", span: 4, size: 8 }])
    for (const i of sec.indicators || []) add.push([{ t: strip(String(i.indicatorName || "")), size: 8 }, { t: String(i.unit || ""), align: "center", size: 8 }, { t: String(i.explanation || "").trim(), size: 8 }, { t: amount(agreedOf(i)), align: "center", size: 8 }])
  }
  blocks.push({ k: "table", widths: [3200, 1200, 5000, 1066], rows: add, header: true, size: 8 })

  const footer = isCeo ? `${ceoName || "CEO"}, Chief Executive Officer - Performance Contract` : `Board of Directors - Performance Contract ${period}`.trim()
  return { type, mode, orientation: "portrait", theme: "ceo", footer, blocks, slug: `${type.toLowerCase()}-${mode.toLowerCase()}-${slugify(period)}` }
}

// ---------------------------------------------------------------------------- ORG (organisational BSC summary)

const TRAFFIC = { green: "00B050", amber: "FFC000", red: "FF0000", none: "D9D9D9" } as const
function trafficOf(status: unknown): { key: keyof typeof TRAFFIC; label: string } {
  const s = String(status || "").toUpperCase()
  if (s.includes("GREEN") || s === "ON_TRACK" || s === "AHEAD") return { key: "green", label: "Green: On track" }
  if (s.includes("AMBER") || s === "WATCH") return { key: "amber", label: "Amber: Slightly off track" }
  if (s.includes("RED") || s === "BEHIND") return { key: "red", label: "Red: Off track" }
  return { key: "none", label: "No data yet" }
}
const lightCell = (tl: { key: keyof typeof TRAFFIC; label: string }, size = 8): DCell => ({ t: tl.label, align: "center", size, bold: true, fill: TRAFFIC[tl.key], color: tl.key === "red" ? "FFFFFF" : "000000" })
function weightedOf(g: any) {
  const w = num(g.effectiveWeight ?? g.goalWeight)
  const p = num(g.progressPct)
  if (num(g.weightedScore) !== null) return num(g.weightedScore)
  return w !== null && p !== null && !g.excludedFromScoring ? (w * p) / 100 : null
}

function orgDocument(data: any, mode: DocMode, assets: DocAssets): DocModel {
  const pillars: any[] = data?.pillars || []
  const blocks: DBlock[] = []
  if (assets.logo) blocks.push({ k: "images", logo: assets.logo, align: "center" })
  blocks.push({ k: "text", t: "Organisational Balanced Scorecard", bold: true, size: 15, color: "375623", after: 3 })
  blocks.push({ k: "text", t: String(data?.organisationName || BRAND.name), size: 9 })
  blocks.push({ k: "text", t: `Review period ${data?.reviewPeriod || ""}`, size: 9 })
  if (data?.ceoVision?.statement) {
    blocks.push({ k: "text", t: "CEO vision", bold: true, size: 10, before: 10, after: 2 })
    blocks.push({ k: "text", t: String(data.ceoVision.statement), italic: true, size: 10, after: 6 })
  }
  blocks.push({
    k: "table", widths: [4200, 1600, 2000, 3000],
    rows: [
      [{ t: "Overall BSC score", bold: true, fill: "head" }, { t: data?.orgBscScore == null ? "" : `${amount(data.orgBscScore)}%`, bold: true, align: "center", size: 11 }, lightCell(trafficOf(data?.orgBscStatus), 9)],
      [{ t: "Perspective", bold: true, fill: "head" }, { t: "Weight", bold: true, align: "center", fill: "head" }, { t: "Pillar score", bold: true, align: "center", fill: "head" }, { t: "Status", bold: true, align: "center", fill: "head" }],
      ...pillars.map((p) => [
        { t: String(p.pillarLabel || ""), bold: true },
        { t: `${amount(p.pillarWeight)}%`, align: "center" as Align },
        { t: p.pillarScore == null ? "" : `${amount(p.pillarScore)}%`, align: "center" as Align },
        lightCell(trafficOf(p.pillarStatus), 9),
      ] as DCell[]),
    ],
  })
  for (const p of pillars) {
    blocks.push({ k: "text", t: `${p.pillarLabel}: ${amount(p.pillarWeight)}% weight`, bold: true, size: 11, before: 14, after: 4, keepNext: true })
    const goals: any[] = p.goals || []
    if (!goals.length) {
      blocks.push({ k: "table", widths: [7000, 3000], rows: [[{ t: "No goals sit under this perspective yet.", italic: true, size: 9 }, lightCell(trafficOf(p.pillarStatus), 8)]] })
      continue
    }
    blocks.push({
      k: "table", widths: [3900, 1200, 1200, 1300, 1000, 1300, 2100], header: true,
      rows: [
        ["Goal", "Target", "Actual", "Progress %", "Weight", "Weighted score", "Status"].map((t) => ({ t, bold: true, fill: "head" as Fill, align: "center" as Align, size: 9 })),
        ...goals.map((g) => [
          { t: String(g.goalName || g.title || ""), size: 9 },
          { t: g.targetValue == null ? "" : amount(g.targetValue), align: "center" as Align, size: 9 },
          { t: g.missingValue || g.actualValue == null ? "" : amount(g.actualValue), align: "center" as Align, size: 9 },
          { t: g.progressPct == null ? "" : `${amount(g.progressPct)}%`, align: "center" as Align, size: 9 },
          { t: amount(g.effectiveWeight ?? g.goalWeight), align: "center" as Align, size: 9 },
          { t: weightedOf(g) == null ? "" : amount(weightedOf(g)), align: "center" as Align, size: 9 },
          lightCell(trafficOf(g.status), 8),
        ] as DCell[]),
      ],
    })
  }
  blocks.push({ k: "text", t: "Traffic lights: Green = at or above target. Amber = below target but within the allowable variance. Red = below the variance range.", size: 8, italic: true, before: 12 })
  return { type: "ORG", mode, orientation: "landscape", theme: "director", footer: `${data?.organisationName || BRAND.name} - Organisational Balanced Scorecard`, blocks, slug: `org-${slugify(String(data?.reviewPeriod || ""))}` }
}

// ---------------------------------------------------------------------------- entry point

/** Build the neutral document model that both the Word and PDF renderers draw. */
export function buildScorecardDocumentModel(type: DocType, mode: DocMode, data: any, assets: DocAssets = {}): DocModel {
  return withSignatures(buildUnsigned(type, mode, data, assets), data)
}

/** Put each signature (and its date) on the line of the person who actually signed this contract version. */
function withSignatures(model: DocModel, data: any): DocModel {
  const key = (s: unknown) => String(s || "").toLowerCase().replace(/[^a-z]/g, "")
  const signed: any[] = Array.isArray(data?.signatures) ? data.signatures : []
  if (!signed.length) return model
  const blocks = model.blocks.map((b) => {
    if (b.k !== "sig") return b
    const s = signed.find((x) => key(x.name) && key(x.name) === key(b.name))
    return s ? { ...b, image: s.image || null, date: dateText(s.signedAt) } : b
  })
  return { ...model, blocks }
}

function buildUnsigned(type: DocType, mode: DocMode, data: any, assets: DocAssets): DocModel {
  if (type === "EMPLOYEE" || type === "DEPARTMENT") return directorDocument(type, mode, data, assets)
  if (type === "CEO" || type === "BOARD") return ceoDocument(type, mode, data, assets)
  return orgDocument(data, mode, assets)
}

/** Default asset paths (browser, served from /public). The NVCCZ crest is only shown on the NVCCZ brand. */
export const DEFAULT_DOC_ASSETS: DocAssets = { crest: "/zimbabwe-crest.png", logo: BRAND.contractLogo }

/** "Contract" (start of year) or "Appraisal" (end of period) for a file name. */
export const docModeLabel = (mode: DocMode) => (mode === "CONTRACT" ? "contract" : "appraisal")
