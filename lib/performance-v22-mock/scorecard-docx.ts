/**
 * Word (.docx) export of the scorecard / contract documents. It draws the neutral block model built by
 * scorecard-document.ts, the same model the PDF renderer draws, so Word and PDF always match.
 * Built as a minimal WordprocessingML package with fflate (no extra dependency).
 */
import { zipSync, strToU8 } from "fflate"
import { BRAND } from "@/lib/branding"
import {
  buildScorecardDocumentModel,
  DEFAULT_DOC_ASSETS,
  LANDSCAPE_WIDTH,
  PORTRAIT_WIDTH,
  type DBlock,
  type DCell,
  type DocMode,
  type DocModel,
  type DocType,
} from "./scorecard-document"

export { boardChairName, boardChairOrNotSet, CHAIR_NOT_SET, DIRECTOR_HEAD, buildScorecardDocumentModel } from "./scorecard-document"
export type ScorecardDocxType = DocType
export type ScorecardDocxImages = { crest?: Uint8Array | null; logo?: Uint8Array | null }
export type ScorecardDocxOptions = { mode?: DocMode }

type Theme = { font: string; headFill: string; headText: string }
const THEMES: Record<DocModel["theme"], Theme> = {
  ceo: { font: "Times New Roman", headFill: "E7E6E6", headText: "000000" },
  director: { font: "Calibri", headFill: "375623", headText: "FFFFFF" },
}
const SECTION_FILL = "7F7F7F"
const TOTAL_FILL = "E7E6E6"
const LABEL_FILL = "EDF3E6"

const EMU_PER_PT = 12700
const PORTRAIT = { w: 11906, h: 16838 }
const LANDSCAPE = { w: 16838, h: 11906 }
const MARGIN = 720
const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"'

const esc = (v: unknown) =>
  String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")

// ---------------------------------------------------------------------------- XML primitives

type RunOpt = { bold?: boolean; italic?: boolean; size?: number; color?: string }
const run = (font: string, t: string, o: RunOpt = {}) =>
  `<w:r><w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}"/>${o.bold ? "<w:b/>" : ""}${o.italic ? "<w:i/>" : ""}${o.color ? `<w:color w:val="${o.color}"/>` : ""}<w:sz w:val="${Math.round((o.size ?? 10) * 2)}"/><w:szCs w:val="${Math.round((o.size ?? 10) * 2)}"/></w:rPr><w:t xml:space="preserve">${esc(t)}</w:t></w:r>`

type ParaOpt = { align?: "left" | "center" | "right"; before?: number; after?: number; bottomBorder?: "single" | "dotted"; keepNext?: boolean; pageBreakBefore?: boolean; indent?: { left: number; hanging: number } }
const para = (runs: string, o: ParaOpt = {}) => {
  const ppr = [
    o.keepNext ? "<w:keepNext/>" : "",
    o.pageBreakBefore ? "<w:pageBreakBefore/>" : "",
    o.bottomBorder ? `<w:pBdr><w:bottom w:val="${o.bottomBorder}" w:sz="8" w:space="1" w:color="000000"/></w:pBdr>` : "",
    `<w:spacing w:before="${Math.round((o.before ?? 2) * 20)}" w:after="${Math.round((o.after ?? 2) * 20)}"/>`,
    o.indent ? `<w:ind w:left="${o.indent.left}" w:hanging="${o.indent.hanging}"/>` : "",
    o.align ? `<w:jc w:val="${o.align === "left" ? "start" : o.align === "right" ? "end" : "center"}"/>` : "",
  ].join("")
  return `<w:p><w:pPr>${ppr}</w:pPr>${runs}</w:p>`
}

/** Word needs a paragraph after a table; keep it a hairline so it adds no visible gap. */
const TABLE_GAP = `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="60" w:lineRule="exact"/></w:pPr></w:p>`

const BORDER_NAMES = ["top", "left", "bottom", "right", "insideH", "insideV"]
function tableBorders(kind: "grid" | "none", color = "000000") {
  if (kind === "none") return `<w:tblBorders>${BORDER_NAMES.map((s) => `<w:${s} w:val="nil"/>`).join("")}</w:tblBorders>`
  return `<w:tblBorders>${BORDER_NAMES.map((s) => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="${color}"/>`).join("")}</w:tblBorders>`
}

/** Inline picture run. Size in points. */
function picture(rid: string, id: number, name: string, widthPt: number, heightPt: number) {
  const cx = Math.round(widthPt * EMU_PER_PT)
  const cy = Math.round(heightPt * EMU_PER_PT)
  return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="${esc(name)}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${id}" name="${esc(name)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`
}

/** PNG pixel size from the IHDR chunk. */
function pngSize(bytes: Uint8Array) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  return { w: dv.getUint32(16), h: dv.getUint32(20) }
}

// ---------------------------------------------------------------------------- block renderers

class Renderer {
  constructor(private theme: Theme, private rels: { crest: string | null; logo: string | null }, private images: ScorecardDocxImages, private signatures: Map<string, { rid: string; bytes: Uint8Array }> = new Map()) {}

  private signed(b: Extract<DBlock, { k: "sig" }>) {
    const s = b.image ? this.signatures.get(b.image) : undefined
    if (!s) return ""
    const size = pngSize(s.bytes)
    if (!size) return ""
    const height = 34
    return para(picture(s.rid, 100 + [...this.signatures.keys()].indexOf(b.image as string), "Signature", Math.min(200, (height * size.w) / size.h), height), { before: 6, after: 0, keepNext: true })
  }

  private r(t: string, o: RunOpt = {}) {
    return run(this.theme.font, t, o)
  }

  private fillOf(f: string | undefined): string {
    if (!f) return ""
    if (f === "head") return this.theme.headFill
    if (f === "section") return SECTION_FILL
    if (f === "total") return TOTAL_FILL
    if (f === "label") return LABEL_FILL
    return f.replace("#", "").toUpperCase()
  }

  private cell(c: DCell, w: number, headRow: boolean, size: number) {
    const fill = this.fillOf(c.fill)
    const dark = c.fill === "head" && this.theme.headText === "FFFFFF"
    const color = c.color ?? (dark ? "FFFFFF" : undefined)
    const bold = c.bold ?? headRow
    const sz = c.size ?? size
    const runs = c.parts
      ? c.parts.map((p) => this.r(p.t, { bold, italic: c.italic, color: p.color ?? color, size: sz })).join("")
      : this.r(c.t ?? "", { bold, italic: c.italic, color, size: sz })
    const borders = c.nb ? `<w:tcBorders>${["top", "left", "bottom", "right"].map((s) => `<w:${s} w:val="nil"/>`).join("")}</w:tcBorders>` : ""
    return `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${c.span && c.span > 1 ? `<w:gridSpan w:val="${c.span}"/>` : ""}${borders}${fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : ""}<w:vAlign w:val="center"/></w:tcPr>${para(runs, { align: c.align, before: 1, after: 1 })}</w:tc>`
  }

  private table(b: Extract<DBlock, { k: "table" }>) {
    const widths = b.widths
    const grid = widths.map((w) => `<w:gridCol w:w="${w}"/>`).join("")
    const body = b.rows
      .map((row, ri) => {
        let col = 0
        const headRow = !!b.header && ri === 0
        const cells = row
          .map((c) => {
            const span = c.span ?? 1
            const w = widths.slice(col, col + span).reduce((a, x) => a + x, 0)
            col += span
            return this.cell(c, w, headRow, b.size ?? 9)
          })
          .join("")
        // Pad a short row with an empty cell so the grid stays rectangular.
        const minH = Math.max(0, ...row.map((c) => c.h ?? 0))
        const trPr = `<w:trPr><w:cantSplit/>${minH ? `<w:trHeight w:val="${Math.round(minH * 20)}" w:hRule="atLeast"/>` : ""}${headRow ? "<w:tblHeader/>" : ""}</w:trPr>`
        return `<w:tr>${trPr}${cells}</w:tr>`
      })
      .join("")
    const total = widths.reduce((a, x) => a + x, 0)
    return `<w:tbl><w:tblPr><w:tblW w:w="${total}" w:type="dxa"/><w:tblLayout w:type="fixed"/>${tableBorders(b.border ?? "grid", b.borderColor)}<w:tblCellMar><w:left w:w="60" w:type="dxa"/><w:right w:w="60" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${grid}</w:tblGrid>${body}</w:tbl>` + TABLE_GAP
  }

  private sig(b: Extract<DBlock, { k: "sig" }>, totalWidth: number) {
    if (b.style === "ceo") {
      const t1 = Math.round(totalWidth * 0.4)
      const t2 = Math.round(totalWidth * 0.38)
      return [
        this.signed(b),
        para(this.r((b.name || " ").toUpperCase(), { bold: true, size: 9 }), { before: 12, after: 0, keepNext: true }),
        para("", { bottomBorder: "single", before: 0, after: 0, keepNext: true }),
        para(this.r("Name", { size: 8 }), { before: 1, after: 8, keepNext: true }),
        this.table({ k: "table", border: "none", widths: [t1, t2, totalWidth - t1 - t2], size: 9, rows: [[{ t: b.title, bold: true }, { t: b.date ? "Signature  (signed above)" : "Signature  ____________________" }, { t: b.date ? `Date  ${b.date}` : "Date  ____________" }]] }),
      ].join("")
    }
    const a = Math.round(totalWidth * 0.4)
    const c = Math.round(totalWidth * 0.35)
    return [
      this.signed(b),
      para(this.r((b.name || " ").toUpperCase(), { bold: true, size: 7 }), { before: 8, after: 0, keepNext: true }),
      para("", { bottomBorder: "single", before: 0, after: 0, keepNext: true }),
      this.table({ k: "table", border: "none", widths: [a, c, totalWidth - a - c], size: 9, rows: [[{ t: "Name" }, { t: "Signature" }, { t: b.date ? `Date  ${b.date}` : "Date" }]] }),
    ].join("")
  }

  private images_(b: Extract<DBlock, { k: "images" }>, totalWidth: number) {
    const crestSize = this.images.crest ? pngSize(this.images.crest) : null
    const logoSize = this.images.logo ? pngSize(this.images.logo) : null
    const logoH = 44
    const logo = this.rels.logo && logoSize && b.logo ? picture(this.rels.logo, 2, `${BRAND.name} logo`, (logoH * logoSize.w) / logoSize.h, logoH) : ""
    if (b.align === "center") return logo ? para(logo, { align: "center", before: 0, after: 6 }) : ""
    const crestH = 92
    const crest = this.rels.crest && crestSize && b.crest ? para(picture(this.rels.crest, 1, "Crest", (crestH * crestSize.w) / crestSize.h, crestH), { before: 0, after: 3 }) + para(this.r("ZIMBABWE", { bold: true, size: 9 }), { before: 0, after: 0 }) : ""
    const left = Math.round(totalWidth * 0.48)
    return `<w:tbl><w:tblPr><w:tblW w:w="${totalWidth}" w:type="dxa"/><w:tblLayout w:type="fixed"/>${tableBorders("none")}</w:tblPr><w:tblGrid><w:gridCol w:w="${left}"/><w:gridCol w:w="${totalWidth - left}"/></w:tblGrid><w:tr><w:tc><w:tcPr><w:tcW w:w="${left}" w:type="dxa"/></w:tcPr>${crest || para("", { before: 0, after: 0 })}</w:tc><w:tc><w:tcPr><w:tcW w:w="${totalWidth - left}" w:type="dxa"/></w:tcPr>${logo ? para(logo, { before: 6, after: 0 }) : para("", { before: 0, after: 0 })}</w:tc></w:tr></w:tbl>` + para("", { before: 0, after: 0 })
  }

  block(b: DBlock, totalWidth: number): string {
    switch (b.k) {
      case "text":
        return para(this.r(b.t, { bold: b.bold, italic: b.italic, size: b.size ?? 10, color: b.color }), { align: b.align, before: b.before ?? 2, after: b.after ?? 2, keepNext: b.keepNext, pageBreakBefore: b.pageBreak })
      case "list":
        return b.items
          .map((t, i) => para(this.r(`${b.numbered ? `${i + 1}.` : "•"}\t${t}`, { size: b.size ?? 10 }), { before: 1, after: 1, indent: { left: 540, hanging: 360 } }))
          .join("")
      case "table":
        return this.table(b)
      case "sig":
        return this.sig(b, totalWidth)
      case "images":
        return this.images_(b, totalWidth)
      case "dots":
        return Array.from({ length: b.n }, () => para("", { bottomBorder: "dotted", before: 8, after: 0 })).join("")
    }
  }
}

// ---------------------------------------------------------------------------- package

/** Crest and logo bytes from /public (browser) so the Word file carries the same images as the PDF. */
export async function loadScorecardDocxImages(): Promise<ScorecardDocxImages> {
  const grab = async (url?: string | null) => {
    if (!url) return null
    try {
      const r = await fetch(url)
      if (!r.ok) return null
      return new Uint8Array(await r.arrayBuffer())
    } catch {
      return null
    }
  }
  const [crest, logo] = await Promise.all([grab(DEFAULT_DOC_ASSETS.crest), grab(DEFAULT_DOC_ASSETS.logo)])
  return { crest, logo }
}

/** Build the .docx bytes. Pure: pass the images in (Node tooling) or leave them out for a text-only file. */
export function buildScorecardDocxBytes(type: ScorecardDocxType, data: any, images: ScorecardDocxImages = {}, opts: ScorecardDocxOptions = {}): Uint8Array {
  const mode: DocMode = opts.mode || "APPRAISAL"
  const model = buildScorecardDocumentModel(type, mode, data, { crest: images.crest ? "crest" : null, logo: images.logo ? "logo" : null })
  const theme = THEMES[model.theme]
  const media: { name: string; bytes: Uint8Array }[] = []
  const relXml: string[] = []
  const rels: { crest: string | null; logo: string | null } = { crest: null, logo: null }
  const addImage = (key: "crest" | "logo", bytes?: Uint8Array | null) => {
    if (!bytes || !bytes.length) return
    const n = media.length + 1
    const rid = `rIdImg${n}`
    media.push({ name: `image${n}.png`, bytes })
    relXml.push(`<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image${n}.png"/>`)
    rels[key] = rid
  }
  addImage("crest", images.crest)
  addImage("logo", images.logo)
  relXml.push(`<Relationship Id="rIdFooter1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>`)

  const landscape = model.orientation === "landscape"
  const page = landscape ? LANDSCAPE : PORTRAIT
  const totalWidth = landscape ? LANDSCAPE_WIDTH : PORTRAIT_WIDTH
  const signatures = new Map<string, { rid: string; bytes: Uint8Array }>()
  for (const b of model.blocks) {
    if (b.k !== "sig" || !b.image || signatures.has(b.image)) continue
    const bytes = Uint8Array.from(atob(b.image.split(",")[1] || ""), (c) => c.charCodeAt(0))
    const n = media.length + 1
    media.push({ name: `image${n}.png`, bytes })
    relXml.push(`<Relationship Id="rIdImg${n}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image${n}.png"/>`)
    signatures.set(b.image, { rid: `rIdImg${n}`, bytes })
  }
  const renderer = new Renderer(theme, rels, images, signatures)
  const body = model.blocks.map((b) => renderer.block(b, totalWidth)).join("")
  const footer = `<w:ftr ${NS}><w:p><w:pPr><w:pBdr><w:top w:val="single" w:sz="4" w:space="4" w:color="A6A6A6"/></w:pBdr><w:tabs><w:tab w:val="right" w:pos="${page.w - 2 * MARGIN}"/></w:tabs></w:pPr><w:r><w:rPr><w:rFonts w:ascii="${theme.font}" w:hAnsi="${theme.font}"/><w:i/><w:color w:val="1F4E79"/><w:sz w:val="16"/></w:rPr><w:t xml:space="preserve">${esc(model.footer.toUpperCase())}</w:t></w:r><w:r><w:rPr><w:rFonts w:ascii="${theme.font}" w:hAnsi="${theme.font}"/><w:color w:val="1F4E79"/><w:sz w:val="16"/></w:rPr><w:tab/><w:t xml:space="preserve">pg. </w:t></w:r><w:fldSimple w:instr=" PAGE "><w:r><w:rPr><w:color w:val="1F4E79"/><w:sz w:val="16"/></w:rPr><w:t>1</w:t></w:r></w:fldSimple></w:p></w:ftr>`
  const sect = `<w:sectPr><w:footerReference w:type="default" r:id="rIdFooter1"/><w:pgSz w:w="${page.w}" w:h="${page.h}"${landscape ? ' w:orient="landscape"' : ""}/><w:pgMar w:top="${MARGIN}" w:right="${MARGIN}" w:bottom="${MARGIN}" w:left="${MARGIN}" w:header="400" w:footer="400" w:gutter="0"/></w:sectPr>`
  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>`),
    "_rels/.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`),
    "word/_rels/document.xml.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relXml.join("")}</Relationships>`),
    "word/document.xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}><w:body>${body}${sect}</w:body></w:document>`),
    "word/footer1.xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>${footer}`),
  }
  for (const m of media) files[`word/media/${m.name}`] = m.bytes
  return zipSync(files)
}

/** Browser entry point used by the Performance scorecards and contracts pages. */
export async function buildScorecardDocx(type: ScorecardDocxType, data: any, opts: ScorecardDocxOptions = {}): Promise<Blob> {
  const images = await loadScorecardDocxImages()
  const bytes = buildScorecardDocxBytes(type, data, images, opts)
  return new Blob([bytes as BlobPart], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" })
}
