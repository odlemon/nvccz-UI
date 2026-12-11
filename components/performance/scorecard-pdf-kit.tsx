import React from "react"
import { Document, Page, Text, View, Image, StyleSheet, Font } from "@react-pdf/renderer"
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
} from "@/lib/performance-v22-mock/scorecard-document"

/**
 * PDF renderer for the scorecard / contract documents. It draws the neutral block model built by
 * lib/performance-v22-mock/scorecard-document.ts (the same model the Word builder draws), so the PDF and the Word file
 * of a scorecard carry the same content and layout:
 *  - "ceo" theme (CEO and Board): Times, light grey header row, grey section rows, after "NVCCZ CEO CONTRACT.pdf".
 *  - "director" theme (Employee, Department, Org): Carlito (Calibri metrics), green header row, after the Director
 *    Finance / Legal contracts.
 * No yellow shading anywhere.
 */

// Word wraps at spaces only; React-PDF would hyphenate ("IN-VESTMENTS"). Keep whole words, like the Word export.
// Scoped to the scorecard documents: every scorecard Text is an <ST>, which passes this callback per element, so the
// global react-pdf hyphenation used by the app's other PDFs is untouched.
const noHyphenation = (word: string) => [word]
export function ST(props: React.ComponentProps<typeof Text>) {
  return <Text hyphenationCallback={noHyphenation} {...props} />
}

// Carlito: metric-compatible with Calibri (the Director templates' font), SIL OFL 1.1 (public/fonts/carlito/OFL.txt).
// Registered under its own family names, so no other PDF changes. `setPdfAssetBase` points the files at a folder when
// the document is built outside the browser (Node tooling); in the browser the paths are served from /public.
let ASSET_BASE = ""
export function setPdfAssetBase(base: string) {
  ASSET_BASE = base.replace(/[\\/]+$/, "")
  registered = false
}
let registered = false
function ensureFonts() {
  if (registered) return
  registered = true
  const files: Array<[string, string]> = [
    ["Carlito", "carlito-latin-400-normal.woff"],
    ["Carlito-Bold", "carlito-latin-700-normal.woff"],
    ["Carlito-Italic", "carlito-latin-400-italic.woff"],
    ["Carlito-BoldItalic", "carlito-latin-700-italic.woff"],
  ]
  for (const [family, file] of files) Font.register({ family, src: `${ASSET_BASE}/fonts/carlito/${file}` })
}
const asset = (src: string) => (src.startsWith("/") && ASSET_BASE ? `${ASSET_BASE}${src}` : src)

type PdfTheme = { font: string; bold: string; italic: string; headFill: string; headText: string }
const THEMES: Record<DocModel["theme"], PdfTheme> = {
  ceo: { font: "Times-Roman", bold: "Times-Bold", italic: "Times-Italic", headFill: "#e7e6e6", headText: "#000000" },
  director: { font: "Carlito", bold: "Carlito-Bold", italic: "Carlito-Italic", headFill: "#375623", headText: "#ffffff" },
}
const FILLS = { section: "#7f7f7f", total: "#e7e6e6", label: "#edf3e6" }

const k = StyleSheet.create({
  row: { flexDirection: "row" },
  cell: { paddingHorizontal: 3, paddingVertical: 2, justifyContent: "center" },
  footer: { position: "absolute", bottom: 18, left: 36, right: 36, flexDirection: "row", justifyContent: "space-between", borderTopWidth: 0.5, borderTopColor: "#a6a6a6", paddingTop: 3, fontSize: 8, color: "#1f4e79" },
})

function fillOf(f: string | undefined, theme: PdfTheme): string | undefined {
  if (!f) return undefined
  if (f === "head") return theme.headFill
  if (f === "section" || f === "total" || f === "label") return FILLS[f]
  return `#${f.replace("#", "")}`
}

function PdfTable({ b, theme, pageWidth }: { b: Extract<DBlock, { k: "table" }>; theme: PdfTheme; pageWidth: number }) {
  const total = b.widths.reduce((a, x) => a + x, 0)
  const bc = b.borderColor ? `#${b.borderColor}` : "#000000"
  const grid = (b.border ?? "grid") === "grid"
  return (
    <View style={{ marginBottom: 2, width: `${Math.min(1, total / pageWidth) * 100}%` }}>
      {b.rows.map((row, ri) => {
        let col = 0
        const headRow = !!b.header && ri === 0
        return (
          <View key={ri} style={k.row} wrap={false} fixed={headRow}>
            {row.map((c, ci) => {
              const span = c.span ?? 1
              const w = b.widths.slice(col, col + span).reduce((a, x) => a + x, 0)
              col += span
              const fill = fillOf(c.fill, theme)
              const dark = c.fill === "head" && theme.headText === "#ffffff"
              const color = c.color ? `#${c.color.replace("#", "")}` : dark ? "#ffffff" : "#000000"
              const bold = c.bold ?? headRow
              const fontFamily = bold ? theme.bold : c.italic ? theme.italic : theme.font
              const size = c.size ?? b.size ?? 9
              const border = grid && !c.nb ? { borderRightWidth: 0.6, borderBottomWidth: 0.6, borderTopWidth: ri === 0 ? 0.6 : 0, borderLeftWidth: col - span === 0 ? 0.6 : 0, borderColor: bc } : {}
              return (
                <View key={ci} style={[k.cell, { width: `${(w / total) * 100}%`, backgroundColor: fill, minHeight: c.h }, border]}>
                  {c.parts ? (
                    <ST style={{ fontFamily, fontSize: size, color, textAlign: c.align ?? "left" }}>
                      {c.parts.map((p, pi) => (
                        <ST key={pi} style={p.color ? { color: `#${p.color}` } : {}}>{p.t}</ST>
                      ))}
                    </ST>
                  ) : (
                    <ST style={{ fontFamily, fontSize: size, color, textAlign: c.align ?? "left" }}>{c.t ?? ""}</ST>
                  )}
                </View>
              )
            })}
          </View>
        )
      })}
    </View>
  )
}

function Signature({ b, theme }: { b: Extract<DBlock, { k: "sig" }>; theme: PdfTheme }) {
  if (b.style === "ceo") {
    return (
      <View wrap={false} style={{ marginTop: 22 }}>
        {b.image ? <Image src={b.image} style={{ height: 34, width: 160, objectFit: "contain", objectPositionX: 0 }} /> : null}
        <ST style={{ fontFamily: theme.bold, fontSize: 9 }}>{(b.name || " ").toUpperCase()}</ST>
        <View style={{ borderBottomWidth: 0.8, borderColor: "#000000", marginTop: 1 }} />
        <ST style={{ fontFamily: theme.font, fontSize: 8, marginTop: 1, marginBottom: 8 }}>Name</ST>
        <View style={k.row}>
          <ST style={{ fontFamily: theme.bold, fontSize: 9, width: "40%" }}>{b.title}</ST>
          <ST style={{ fontFamily: theme.font, fontSize: 9, width: "38%" }}>{b.date ? "Signature  (signed above)" : "Signature  ____________________"}</ST>
          <ST style={{ fontFamily: theme.font, fontSize: 9, width: "22%" }}>{b.date ? `Date  ${b.date}` : "Date  ____________"}</ST>
        </View>
      </View>
    )
  }
  return (
    <View wrap={false} style={{ marginTop: 12 }}>
      {b.image ? <Image src={b.image} style={{ height: 34, width: 160, objectFit: "contain", objectPositionX: 0 }} /> : null}
      <ST style={{ fontFamily: theme.bold, fontSize: 7 }}>{(b.name || " ").toUpperCase()}</ST>
      <View style={{ borderBottomWidth: 0.8, borderColor: "#000000", marginTop: 1 }} />
      <View style={[k.row, { marginTop: 2 }]}>
        <ST style={{ fontFamily: theme.font, fontSize: 9, width: "40%" }}>Name</ST>
        <ST style={{ fontFamily: theme.font, fontSize: 9, width: "35%" }}>Signature</ST>
        <ST style={{ fontFamily: theme.font, fontSize: 9, width: "25%" }}>{b.date ? `Date  ${b.date}` : "Date"}</ST>
      </View>
    </View>
  )
}

function Block({ b, theme, pageWidth }: { b: DBlock; theme: PdfTheme; pageWidth: number }) {
  switch (b.k) {
    case "text": {
      const fontFamily = b.bold ? theme.bold : b.italic ? theme.italic : theme.font
      return (
        <View break={b.pageBreak} minPresenceAhead={b.keepNext ? 60 : undefined}>
          <ST style={{ fontFamily, fontSize: b.size ?? 10, textAlign: b.align ?? "left", marginTop: b.before ?? 2, marginBottom: b.after ?? 2, color: b.color ? `#${b.color}` : "#000000" }}>{b.t}</ST>
        </View>
      )
    }
    case "list":
      return (
        <View style={{ marginVertical: 2 }}>
          {b.items.map((t, i) => (
            <View key={i} style={[k.row, { marginBottom: 1, paddingLeft: 12 }]} wrap={false}>
              <ST style={{ fontFamily: theme.font, fontSize: b.size ?? 10, width: 18 }}>{b.numbered ? `${i + 1}.` : "•"}</ST>
              <ST style={{ fontFamily: theme.font, fontSize: b.size ?? 10, flex: 1 }}>{t}</ST>
            </View>
          ))}
        </View>
      )
    case "table":
      return <PdfTable b={b} theme={theme} pageWidth={pageWidth} />
    case "sig":
      return <Signature b={b} theme={theme} />
    case "dots":
      return (
        <View>
          {Array.from({ length: b.n }, (_, i) => (
            <View key={i} style={{ borderBottomWidth: 0.8, borderBottomStyle: "dotted", borderColor: "#000000", height: 16 }} />
          ))}
        </View>
      )
    case "images":
      if (b.align === "center") {
        return b.logo ? <View style={{ alignItems: "center", marginBottom: 6 }}><Image src={asset(b.logo)} style={{ height: 44, width: 200, objectFit: "contain" }} /></View> : null
      }
      return (
        <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
          <View style={{ width: "48%" }}>
            {b.crest ? (
              <>
                <Image src={asset(b.crest)} style={{ width: 97, height: 92 }} />
                <ST style={{ fontFamily: theme.bold, fontSize: 9, marginTop: 3 }}>ZIMBABWE</ST>
              </>
            ) : null}
          </View>
          <View style={{ width: "52%", paddingTop: 6 }}>
            {b.logo ? <Image src={asset(b.logo)} style={{ height: 44, width: 200, objectFit: "contain", objectPosition: "left" }} /> : null}
          </View>
        </View>
      )
  }
}

/** Running footer: document line in upper case on the left, "pg. N" on the right (both templates). */
function RunningFooter({ text, theme }: { text: string; theme: PdfTheme }) {
  return (
    <View style={[k.footer, { fontFamily: theme.italic }]} fixed>
      <ST>{text.toUpperCase()}</ST>
      <ST style={{ fontFamily: theme.font }} render={({ pageNumber }) => `pg. ${pageNumber}`} />
    </View>
  )
}

/** Draw a document model as a PDF. */
export function ScorecardPdfFromModel({ model }: { model: DocModel }) {
  ensureFonts()
  const theme = THEMES[model.theme]
  return (
    <Document title={model.slug}>
      <Page size="A4" orientation={model.orientation} style={{ paddingTop: 36, paddingBottom: 44, paddingHorizontal: 36, fontFamily: theme.font, fontSize: 9 }} wrap>
        {model.blocks.map((b, i) => (
          <Block key={i} b={b} theme={theme} pageWidth={model.orientation === "landscape" ? LANDSCAPE_WIDTH : PORTRAIT_WIDTH} />
        ))}
        <RunningFooter text={model.footer} theme={theme} />
      </Page>
    </Document>
  )
}

/** Props shared by every scorecard PDF entry component. */
export interface ScorecardPdfProps {
  data: any
  type?: DocType
  mode?: DocMode
  activeAddress?: any
  /** Asset paths; defaults to the browser paths under /public. */
  assets?: { crest?: string | null; logo?: string | null }
}

export function ScorecardPdfDocument({ data, type, mode = "APPRAISAL", assets }: ScorecardPdfProps & { type: DocType }) {
  const model = buildScorecardDocumentModel(type, mode, data, assets || DEFAULT_DOC_ASSETS)
  return <ScorecardPdfFromModel model={model} />
}
