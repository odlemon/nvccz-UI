"use client"

import { subscribeGoalsSynced } from "@/lib/realtime/socket"
import { createElement, useEffect, useRef, useState } from "react"
import { usePathname } from "next/navigation"
import {
  pathToPm22Page,
  PM22_PAGE_TO_PATH,
} from "@/lib/performance-v22-mock/nav"
import { BRAND } from "@/lib/branding"
import { startPerformanceV22Runtime } from "@/components/performance-v22-mock/matanho-performance-runtime"
import { PERFORMANCE_V22_SHELL_HTML } from "@/components/performance-v22-mock/shell"
import {
  API_ACTIONS,
  runPerformanceAction,
  submitContract,
  submitGoal,
  submitKpi,
  submitScorecardNote,
  submitScorecardEvidence,
  submitScorecardPublish,
  submitGoalProgress,
  submitObjectiveCheckIn,
  fetchObjectiveCheckIns,
  uploadObjectiveEvidence,
  submitGovernedKpi,
  fetchKpiRegistryAnalytics,
  transitionGovernedKpi,
  savePerformanceTimesheet,
  fetchPerformanceContractDetail,
  savePerformanceContractObjectives,
  convertPerformanceGoalToTask,
  updatePerformanceTaskStage,
  fetchPerformanceTaskWorkspace,
  fetchArchivedPerformanceTasks,
  sharePerformanceTask,
  sendPerformanceTimesheetMessage,
  fetchPerformanceTimesheetPolicy,
  fetchPerformanceTimesheetWeek,
  fetchPerformanceTimesheetAudit,
  updatePerformanceTask,
  changePerformanceTaskStage,
  addPerformanceTaskSubtask,
  updatePerformanceTaskSubtask,
  deletePerformanceTaskSubtask,
  addPerformanceTaskDependency,
  removePerformanceTaskDependency,
  uploadPerformanceTaskAttachments,
  postPerformanceTaskComment,
  duplicatePerformanceTask,
  archivePerformanceTask,
  fetchPerformanceTaskPriorities,
  createPerformanceProject,
  updatePerformanceProjectStatus,
  assignPerformanceProjectTasks,
  unassignPerformanceProjectTasks,
  amendPerformanceContract,
  requestPerformanceContractSignatures,
  signPerformanceContract,
  closePerformanceContract,
  reopenPerformanceContract,
  saveCompanyStrategy,
  createCompanyStrategyTheme,
  updateCompanyStrategyTheme,
  archiveCompanyStrategy,
  createCompanyStrategyObjective,
  deleteCompanyStrategyObjective,
  type BeforeActionDetail,
} from "@/lib/performance-v22-mock/actions"
import {
  fetchEmployeeScorecard,
  fetchScorecardEntriesForCache,
  publishPerformanceLiveData,
} from "@/lib/performance-v22-mock/bridge"
import { resolvePerfAccess } from "@/lib/performance-v22-mock/access"
import { downloadAc52Export, type Ac52ExportKind, type Ac52ExportSpec } from "@/lib/accounting-v52/export"
import { getUserProfile, getAuthUser, getAuthToken } from "@/lib/utils/cookies"
import { apiClient } from "@/lib/api/api-client"
import { toast } from "sonner"
import {
  createPerformanceReview,
  createPerformanceReviewCycle,
  savePerformanceReview,
  savePerformanceSelfAssessment,
  completePerformanceReviewStage,
  finalizePerformanceReview,
  initiatePerformanceReviewCycle,
  populatePerformanceReviewSnapshot,
  downloadPerformanceReviewDocument,
  submitPerformanceReviewFeedback,
  nominatePerformanceReviewPeers,
  decidePerformanceReviewPeerNomination,
  recordPerformanceReviewMeeting,
  signOffPerformanceReview,
} from "@/lib/performance-v22-mock/review-actions"
import { useActiveAddress } from "@/lib/hooks/useActiveAddress"
import "@/components/performance-v22-mock/performance-v22.css"
import "@/components/performance-v22-mock/performance-v22-overrides.css"
import "@/components/performance-v22-mock/ihr-exec.css"
// Tasks & Projects (one stylesheet per owner; classes are prefixed tp-)
import "@/components/performance-v22-mock/tp-core.css"
import "@/components/performance-v22-mock/tp-board.css"
import "@/components/performance-v22-mock/tp-workspace.css"
import "@/components/performance-v22-mock/tp-forms.css"
import "@/components/performance-v22-mock/tp-projects.css"
import "@/components/performance-v22-mock/tp-teams.css"
// Performance Reviews page (R1)
import "@/components/performance-v22-mock/rv.css"
import "@/components/performance-v22-mock/rv-dialogs.css"
// Scorecards controls, approval workflow, preview, export menu, KPI intelligence (S2)
// Scorecards shell, matrix, edit mode, review-driven mode (S1)
import "@/components/performance-v22-mock/sc.css"
import "@/components/performance-v22-mock/sc-docs.css"

type RuntimeApi = {
  setPage: (page: string) => void
  destroy: () => void
}

export function PerformanceV22App() {
  const rootRef = useRef<HTMLDivElement>(null)
  const apiRef = useRef<RuntimeApi | null>(null)
  const [bootReady, setBootReady] = useState(false)
  const pathname = usePathname()
  /** The path the runtime last pushed with Next's __NA state (Next's canonical URL does not know it). */
  const runtimePathRef = useRef<string | null>(null)
  const pathnameRef = useRef(pathname)
  pathnameRef.current = pathname
  const activeAddress = useActiveAddress()

  useEffect(() => {
    let cancelled = false
    const profile = getUserProfile() ?? getAuthUser()
    const access = resolvePerfAccess(profile)
    const bridge = ((window as any).__PERF_LIVE__ ||= {
      ready: false,
      data: {},
      errors: {},
    })
    bridge.access = access
    // The brand (Matanho for local/dev, NVCCZ for production) comes from the shared lib/branding.ts, never from the host name.
    ;(window as any).__ARCUS_BRAND = {
      key: BRAND.key, name: BRAND.name, legalName: BRAND.legalName, logo: BRAND.logo, letterhead: BRAND.letterhead,
      // contract documents (preview, print) carry the full letterhead: address, contact and the document logo
      contractLogo: BRAND.contractLogo, addressLines: BRAND.addressLines, phone: BRAND.phone, email: BRAND.email, website: BRAND.website,
      filePrefix: BRAND.filePrefix, headerTitle: BRAND.headerTitle, agencyLine: BRAND.agencyLine,
    }
    ;(window as any).__PERF_REVIEW_ACTIONS__ = {
      create: createPerformanceReview,
      createCycle: createPerformanceReviewCycle,
      save: savePerformanceReview,
      saveSelf: savePerformanceSelfAssessment,
      completeStage: completePerformanceReviewStage,
      finalize: finalizePerformanceReview,
      initiateCycle: initiatePerformanceReviewCycle,
      populateSnapshot: populatePerformanceReviewSnapshot,
      downloadDocument: downloadPerformanceReviewDocument,
      submitFeedback: submitPerformanceReviewFeedback,
      nominatePeers: nominatePerformanceReviewPeers,
      decidePeerNomination: decidePerformanceReviewPeerNomination,
      recordMeeting: recordPerformanceReviewMeeting,
      signOff: signOffPerformanceReview,
    }

    // Command Centre renders from its own GET /performance/command-centre (layer cache), so it paints at once;
    // the module-wide data below arrives in the background and repaints via the live-data event.
    // Other pages still hydrate real data before the runtime's first paint (no placeholder-then-replace).
    const ccFirst = pathToPm22Page(window.location.pathname) === "dashboard"
    // Tasks & Projects reads only its own endpoints: it paints at once and the module-wide load (about 50 calls it does not use) starts after it.
    const tpFirst = pathToPm22Page(window.location.pathname) === "tasks"
    if (ccFirst || tpFirst) setBootReady(true)
    // On a Command Centre boot the module-wide load waits for the Command Centre's first paint (or 10 s), so its
    // ~50 calls do not compete with the two the first paint needs (access/me, command-centre).
    const firstPaint = ccFirst || tpFirst
      ? new Promise<void>((resolve) => {
          const done = () => { window.removeEventListener("matanho:perf-first-paint", done); window.clearTimeout(timer); resolve() }
          const timer = window.setTimeout(done, ccFirst ? 10000 : 3000)
          window.addEventListener("matanho:perf-first-paint", done)
        })
      : Promise.resolve()
    const currentEnding = (() => { const now = new Date(); const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())); end.setUTCDate(end.getUTCDate() + (7 - end.getUTCDay()) % 7); return end.toISOString().slice(0, 10) })()
    void firstPaint.then(async () => {
      // A person with no Performance role works in Tasks & Projects only. The module-wide load (about 50 calls to Performance
      // data they cannot read) and the timesheet loads are skipped for them; task priorities still load.
      const access = await apiClient.get<any>("/performance/access/me").then((r: any) => r?.data ?? r).catch(() => null)
      const noPerformanceRole = !!access && access.any === false && !access.isAdmin && !access.systemAdmin
      return Promise.all([
      noPerformanceRole ? Promise.resolve(null) : publishPerformanceLiveData(),
      fetchPerformanceTaskPriorities(),
      noPerformanceRole ? Promise.resolve({ data: null, error: null as string | null }) : fetchPerformanceTimesheetPolicy().then((data) => ({ data, error: null as string | null })).catch((error) => ({ data: null, error: error instanceof Error ? error.message : "Timesheet policy could not be loaded." })),
      noPerformanceRole ? Promise.resolve({ data: null, error: null as string | null }) : fetchPerformanceTimesheetWeek(currentEnding).then((data) => ({ data, error: null as string | null })).catch((error) => ({ data: null, error: error instanceof Error ? error.message : "The selected timesheet week could not be loaded." })),
    ])
      })
      .then(([, priorities, timesheetPolicyResult, currentTimesheetWeekResult]) => {
        (window as any).__PERF_TASK_PRIORITIES__ = priorities
        ;(window as any).__PERF_TIMESHEET_POLICY__ = timesheetPolicyResult.data
        ;(window as any).__PERF_TIMESHEET_POLICY_ERROR__ = timesheetPolicyResult.error
        ;(window as any).__PERF_TIMESHEET_WEEK__ = currentTimesheetWeekResult.data
        ;(window as any).__PERF_TIMESHEET_WEEK_ERROR__ = currentTimesheetWeekResult.error
      })
      .catch((error) => console.error("[performance-v22] initial live load failed:", error))
      .finally(() => {
        if (!cancelled) setBootReady(true)
      })

    return () => {
      cancelled = true
    }
  }, [])

  // Server-driven refresh: an accounting journal posted/reversed (or a goal/period change) re-syncs goals and KPIs on the API,
  // which pushes `performance:goals_synced` over the socket. Re-publish live data so open pages update without a reload or login.
  useEffect(() => {
    if (!bootReady) return
    let timer: number | undefined
    let off: (() => void) | undefined
    try {
      off = subscribeGoalsSynced(() => {
        window.clearTimeout(timer)
        timer = window.setTimeout(() => {
          void publishPerformanceLiveData().then(() => (window as any).__PERF_RELOAD_LAYER__?.()).catch((error) => console.error("[performance-v22] live refresh failed:", error))
        }, 400)
      })
    } catch (error) {
      console.warn("[performance-v22] goal sync subscription unavailable:", error)
    }
    return () => {
      window.clearTimeout(timer)
      off?.()
    }
  }, [bootReady])

  useEffect(() => {
    if (!bootReady) return
    const el = rootRef.current
    if (!el) return

    // The address bar is the truth: runtime navigation pushes history entries that carry Next's __NA key, so usePathname()
    // (and pathnameRef) can still hold the page the session started on. A remount after a hot update or reload then
    // booted that stale page under the new URL (tasks URL with Strategy content).
    const initialPage = pathToPm22Page(window.location.pathname)
    apiRef.current = startPerformanceV22Runtime(el, {
      shellHtml: PERFORMANCE_V22_SHELL_HTML,
      initialPage,
      initialAccess: (window as any).__PERF_LIVE__?.access,
      onNavigate: (page: string) => {
        // Unknown page ids must not fall back to /performance — that snaps the UI back to
        // Command Centre and reads as "click takes you back" (see pathToPm22Page / Access bounce).
        const path = PM22_PAGE_TO_PATH[page]
        if (!path) return
        // Compare with the address bar, not pathnameRef: after a runtime pushState the ref can still hold the page the
        // session started on, so returning to that page skipped the URL update (UAT: Reviews showed under /performance/scorecards).
        if (window.location.pathname !== path) {
          // Keep the shared Performance runtime mounted while committing the deep link.
          // The runtime has already rendered the selected page; the pathname effect below
          // will see the same page id and skip a duplicate render.
          // This is one legacy surface mounted inside the shared Performance layout.
          // Next's native history integration updates usePathname without replacing the
          // layout or fetching a new route segment, so the runtime remains mounted.
          // Unlike Procurement/Accounting, this shell must keep Next's __NA key: without it the App Router re-renders the
          // /performance/<page> segment and remounts the runtime ("Loading Performance workspace…"). Checked 2026-11-27:
          // 36 clicks with the state kept, no URL reverted, no remount.
          window.history.pushState(window.history.state, "", path)
          runtimePathRef.current = path
        }
      },
    })

    const onDashboardExport = (event: Event) => {
      const detail = (event as CustomEvent).detail as {
        kind?: Ac52ExportKind
        title?: string
        subtitle?: string
        filename?: string
        columns?: string[]
        rows?: (string | number)[][]
        meta?: [string, string][]
        note?: string
        spec?: {
          columns?: string[]
          rows?: (string | number)[][]
          meta?: [string, string][]
          subtitle?: string
          filename?: string
          note?: string
        }
      } | undefined
      const spec = detail?.spec ?? detail
      if (!detail?.kind || !spec?.columns || !Array.isArray(spec.rows)) return
      void downloadAc52Export(detail.kind, {
        title: detail.title || "Performance report",
        subtitle: spec.subtitle || "Performance management report",
        filename: spec.filename || "performance-report",
        columns: spec.columns,
        rows: spec.rows,
        meta: spec.meta,
        note: spec.note,
        extra: (spec as { extra?: Ac52ExportSpec["extra"] }).extra,
        includeExtraInCsv: true,
        footerLabel: `${BRAND.name} - Performance`,
        landscape: true,
      }).then((name) => {
        toast.success("Performance page exported", { description: `Saved ${name}.`, position: "bottom-right" })
      }).catch((error) => {
        toast.error(error instanceof Error ? error.message : "Performance export failed")
      })
    }
    window.addEventListener("matanho:performance-page-export", onDashboardExport)

    // The imperative contract screen asks this host to render the same official
    // PDF component used by the React contract manager. The saved API detail is
    // passed through unchanged so preview and download always reflect the
    // current contract version and its objectives.
    const onContractDocument = async (event: Event) => {
      const detail = (event as CustomEvent).detail as {
        kind?: "preview" | "download"
        contract?: Record<string, any>
      } | undefined
      if (!detail?.kind || !detail.contract) return
      try {
        const [{ pdf }, { default: ContractPdf }] = await Promise.all([
          import("@react-pdf/renderer"),
          import("@/components/performance/performance-contract-pdf-document"),
        ])
        const contract = detail.contract
        const blob = await pdf(createElement(ContractPdf, { contract, activeAddress }) as any).toBlob()
        if (detail.kind === "download") {
          const url = URL.createObjectURL(blob)
          const anchor = document.createElement("a")
          const contractType = String(contract.contractType || "employee").trim().toLowerCase()
          const contractSubject = String(contract.subjectName || contract.departmentName || (contractType === "board" ? "board" : contractType === "ceo" ? "ceo" : "employee")).trim().replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase()
          anchor.href = url
          anchor.download = `performance-contract-${contractType}-${contractSubject}-${contract.periodLabel || "period"}.pdf`
          anchor.click()
          window.setTimeout(() => URL.revokeObjectURL(url), 30000)
          window.dispatchEvent(new CustomEvent("matanho:performance-contract-document-downloaded", { detail: { filename: anchor.download } }))
        } else {
          window.dispatchEvent(new CustomEvent("matanho:performance-contract-document-ready", { detail: { blob } }))
        }
      } catch (error) {
        window.dispatchEvent(new CustomEvent("matanho:performance-contract-document-error", {
          detail: { message: error instanceof Error ? error.message : "The contract document could not be generated." },
        }))
      }
    }
    window.addEventListener("matanho:performance-contract-document", onContractDocument)

    // Scorecards page: render the branded scorecard / contract documents (employee, department, CEO,
    // Board, organisation BSC) as PDF or Word from the data the page already loaded.
    const onScorecardDocument = async (event: Event) => {
      const detail = (event as CustomEvent).detail as { kind?: "pdf" | "docx"; type?: string; mode?: string; data?: Record<string, any>; filename?: string } | undefined
      if (!detail?.kind || !detail.type || !detail.data) return
      try {
        const type = detail.type.toUpperCase() as "EMPLOYEE" | "DEPARTMENT" | "CEO" | "BOARD" | "ORG"
        const mode = String(detail.mode || "APPRAISAL").toUpperCase() === "CONTRACT" ? "CONTRACT" : "APPRAISAL"
        // Print the signatures of the people who have signed this contract version.
        const contractId = String(detail.data.contract?.id || detail.data.contractId || "")
        if (contractId) {
          const signed: any = await apiClient.get(`/performance/contracts/${contractId}/signature-images`).catch(() => null)
          if (signed?.data) detail.data = { ...detail.data, signatures: signed.data }
        }
        let blob: Blob
        if (detail.kind === "docx") {
          const { buildScorecardDocx } = await import("@/lib/performance-v22-mock/scorecard-docx")
          blob = await buildScorecardDocx(type, detail.data, { mode })
        } else {
          const { pdf } = await import("@react-pdf/renderer")
          const mod = type === "EMPLOYEE" ? await import("@/components/performance/user-scorecard-pdf")
            : type === "DEPARTMENT" ? await import("@/components/performance/department-scorecard-pdf-document")
            : type === "ORG" ? await import("@/components/performance/org-bsc-pdf-document")
            : await import("@/components/performance/contract-scorecard-pdf-document")
          const Doc: any = (mod as any).default
          blob = await pdf(createElement(Doc, { data: detail.data, type, mode, activeAddress }) as any).toBlob()
        }
        const url = URL.createObjectURL(blob)
        const anchor = document.createElement("a")
        anchor.href = url
        anchor.download = `${detail.filename || `scorecard-${type.toLowerCase()}`}.${detail.kind}`
        anchor.click()
        window.setTimeout(() => URL.revokeObjectURL(url), 30000)
        window.dispatchEvent(new CustomEvent("matanho:performance-scorecard-document-downloaded", { detail: { filename: anchor.download, size: blob.size } }))
      } catch (error) {
        window.dispatchEvent(new CustomEvent("matanho:performance-scorecard-document-error", {
          detail: { message: error instanceof Error ? error.message : "The scorecard document could not be generated." },
        }))
      }
    }
    window.addEventListener("matanho:performance-scorecard-document", onScorecardDocument)

    // ---- live-data bridge -------------------------------------------------
    // The runtime dispatches a cancelable `matanho:before-action` from its single central
    // handle() dispatcher (see scripts/patch-performance-runtime.mjs). Calling
    // preventDefault() suppresses the runtime's mock handler, so exactly one of the two
    // runs — never both. Mirrors investee-portal-v8-app.tsx / portfolio-v11-app.tsx.
    const onBeforeAction = (event: Event) => {
      const detail = (event as CustomEvent).detail as BeforeActionDetail | undefined
      const action = detail?.action
      if (!action) return
      if (!API_ACTIONS.has(action) && !action.startsWith("api-")) return

      // Taking ownership: the mock must not also mutate local state.
      event.preventDefault()
      void runPerformanceAction(detail as BeforeActionDetail).then((result) => {
        if (!result.ok) console.error("[performance-v22] action failed:", action, result.error)
      })
    }
    window.addEventListener("matanho:before-action", onBeforeAction)

    // Resolve the SIGNED-IN user's real access and publish it before any data loads, so the
    // first paint is already scoped to them rather than to a demo role. This is what
    // replaces the runtime's `#roleSelect` demo dropdown — see lib/performance-v22-mock/access.ts.
    // Load real data once and publish it on the global the render layers read. The layers
    // are scope-isolated IIFEs that cannot see each other or this module, so a window
    // global is the only channel available (performance-module-map.md §5, §13.6).
    //
    // The same publisher runs again after every successful write (see actions.ts), so the
    // initial paint and a post-write refresh are byte-for-byte the same code path — there is
    // no second, optimistic way for state to reach the UI.
    // On-demand employee-scorecard drill (Employee Scorecards tab, a colleague other than
    // the signed-in user). One in-flight fetch per id at a time, so the runtime can call
    // this on every render without spamming the same request while the first is pending.
    const inFlight = new Set<string>()
    ;(window as any).__PERF_FETCH_EMPLOYEE_SCORECARD__ = (employeeId: string) => {
      if (!employeeId || inFlight.has(employeeId)) return
      inFlight.add(employeeId)
      void fetchEmployeeScorecard(employeeId)
        .catch((err) => console.error("[performance-v22] employee scorecard fetch failed:", err))
        .finally(() => inFlight.delete(employeeId))
    }

    // Direct host hooks for forms wired through the module's OLDER page-local dispatchers
    // (KPI Management, goal creation, Performance Contracts) rather than the central
    // `handle()`/`matanho:before-action` path — see the header comment in actions.ts.
    ;(window as any).__PERF_SUBMIT_KPI__ = submitKpi
    ;(window as any).__PERF_SUBMIT_GOAL__ = submitGoal
    ;(window as any).__PERF_SUBMIT_CONTRACT__ = submitContract
    ;(window as any).__PERF_GET_CONTRACT_DETAIL__ = fetchPerformanceContractDetail
    ;(window as any).__PERF_SAVE_CONTRACT_OBJECTIVES__ = savePerformanceContractObjectives
    ;(window as any).__PERF_CONVERT_GOAL_TO_TASK__ = convertPerformanceGoalToTask
    ;(window as any).__PERF_UPDATE_TASK_STAGE__ = updatePerformanceTaskStage
    ;(window as any).__PERF_CREATE_PROJECT__ = createPerformanceProject
    ;(window as any).__PERF_UPDATE_PROJECT_STATUS__ = updatePerformanceProjectStatus
    ;(window as any).__PERF_ASSIGN_PROJECT_TASKS__ = assignPerformanceProjectTasks
    ;(window as any).__PERF_UNASSIGN_PROJECT_TASKS__ = unassignPerformanceProjectTasks
    ;(window as any).__PERF_AMEND_CONTRACT__ = amendPerformanceContract
    ;(window as any).__PERF_REQUEST_CONTRACT_SIGNATURES__ = requestPerformanceContractSignatures
    ;(window as any).__PERF_SIGN_CONTRACT__ = signPerformanceContract
    ;(window as any).__PERF_CLOSE_CONTRACT__ = closePerformanceContract
    ;(window as any).__PERF_REOPEN_CONTRACT__ = reopenPerformanceContract
    ;(window as any).__PERF_SUBMIT_SCORECARD_NOTE__ = submitScorecardNote
    ;(window as any).__PERF_SUBMIT_SCORECARD_EVIDENCE__ = submitScorecardEvidence
    ;(window as any).__PERF_SUBMIT_SCORECARD_PUBLISH__ = submitScorecardPublish
    ;(window as any).__PERF_SUBMIT_GOAL_PROGRESS__ = submitGoalProgress
    ;(window as any).__PERF_SUBMIT_OBJECTIVE_CHECKIN__ = submitObjectiveCheckIn
    ;(window as any).__PERF_SUBMIT_GOVERNED_KPI__ = submitGovernedKpi
    ;(window as any).__PERF_UPLOAD_OBJECTIVE_EVIDENCE__ = uploadObjectiveEvidence
    ;(window as any).__PERF_TRANSITION_GOVERNED_KPI__ = transitionGovernedKpi
    ;(window as any).__PERF_FETCH_KPI_ANALYTICS__ = async (filters: Record<string, string> = {}) => {
      const data = await fetchKpiRegistryAnalytics(filters)
      const live = (window as any).__PERF_LIVE__
      if (live) {
        live.data = live.data || {}
        live.data.kpiRegistryAnalytics = { data, error: null, empty: !data }
        window.dispatchEvent(new CustomEvent("matanho:live-data", { detail: { scopes: ["kpiRegistryAnalytics"] } }))
      }
      return data
    }
    ;(window as any).__PERF_FETCH_OBJECTIVE_CHECKINS__ = async (goalId: string) => {
      const data = await fetchObjectiveCheckIns(goalId)
      const live = (window as any).__PERF_LIVE__
      if (live) {
        live.data = live.data || {}
        live.data.objectiveCheckIns = live.data.objectiveCheckIns || {}
        live.data.objectiveCheckIns[goalId] = { data, error: null, empty: data.length === 0 }
        window.dispatchEvent(new CustomEvent("matanho:live-data", { detail: { scopes: ["objectiveCheckIns"] } }))
      }
      return data
    }
    ;(window as any).__PERF_SAVE_TIMESHEET__ = savePerformanceTimesheet
    ;(window as any).__PERF_SEND_TIMESHEET_MESSAGE__ = sendPerformanceTimesheetMessage
    ;(window as any).__PERF_LOAD_TIMESHEET_WEEK__ = fetchPerformanceTimesheetWeek
    ;(window as any).__PERF_FETCH_TIMESHEET_AUDIT__ = fetchPerformanceTimesheetAudit
    ;(window as any).__PERF_FETCH_TASK_WORKSPACE__ = fetchPerformanceTaskWorkspace
    ;(window as any).__PERF_FETCH_ARCHIVED_TASKS__ = fetchArchivedPerformanceTasks
    ;(window as any).__PERF_TASK_DETAIL_API__ = {
      update: updatePerformanceTask, changeStage: changePerformanceTaskStage,
      addSubtask: addPerformanceTaskSubtask, updateSubtask: updatePerformanceTaskSubtask,
      deleteSubtask: deletePerformanceTaskSubtask, addDependency: addPerformanceTaskDependency,
      removeDependency: removePerformanceTaskDependency, upload: uploadPerformanceTaskAttachments,
      comment: postPerformanceTaskComment, duplicate: duplicatePerformanceTask, archive: archivePerformanceTask,
      share: sharePerformanceTask,
    }
    ;(window as any).__PERF_SAVE_STRATEGY__ = saveCompanyStrategy
    ;(window as any).__PERF_CREATE_STRATEGY_THEME__ = createCompanyStrategyTheme
    ;(window as any).__PERF_UPDATE_STRATEGY_THEME__ = updateCompanyStrategyTheme
    ;(window as any).__PERF_ARCHIVE_STRATEGY__ = archiveCompanyStrategy
    ;(window as any).__PERF_CREATE_STRATEGY_OBJECTIVE__ = createCompanyStrategyObjective
    ;(window as any).__PERF_DELETE_STRATEGY_OBJECTIVE__ = deleteCompanyStrategyObjective

    const entriesInFlight = new Set<string>()
    ;(window as any).__PERF_FETCH_SCORECARD_ENTRIES__ = (employeeId: string, period: string) => {
      const key = `${employeeId}|${period}`
      if (!employeeId || !period || entriesInFlight.has(key)) return
      entriesInFlight.add(key)
      void fetchScorecardEntriesForCache(employeeId, period)
        .catch((err) => console.error("[performance-v22] scorecard entries fetch failed:", err))
        .finally(() => entriesInFlight.delete(key))
    }

    // The live Performance patch layer calls the authenticated API through this bridge.
    // Keep it on the shared API client so its requests use the active session and API base.
    ;(window as any).__PERF_HTTP__ = {
      get: (path: string) => apiClient.get<any>(path),
      post: (path: string, body?: unknown) => apiClient.post<any>(path, body ?? {}),
      put: (path: string, body?: unknown) => apiClient.put<any>(path, body ?? {}),
      patch: (path: string, body?: unknown) => apiClient.patch<any>(path, body ?? {}),
      del: (path: string, body?: unknown) => apiClient.delete<any>(path, body ? ({ body: JSON.stringify(body) } as any) : undefined),
      download: async (path: string, fallbackName: string) => {
        const base = process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:3009/api"
        const response = await fetch(`${base}${path}`, {
          headers: { Authorization: `Bearer ${getAuthToken() ?? ""}` },
        })
        if (!response.ok) {
          // PM-12-005: surface the server's explanation (e.g. "PDF service temporarily unavailable, review unchanged") instead of a bare status.
          let detail = ""
          try { detail = String((await response.json())?.message || "") } catch { /* not JSON */ }
          throw new Error(detail || `The file could not be produced (${response.status})`)
        }
        const filename = /filename="?([^";]+)"?/i.exec(response.headers.get("content-disposition") || "")?.[1] || fallbackName
        const url = URL.createObjectURL(await response.blob())
        const anchor = document.createElement("a")
        anchor.href = url
        anchor.download = filename
        document.body.appendChild(anchor)
        anchor.click()
        anchor.remove()
        window.setTimeout(() => URL.revokeObjectURL(url), 10000)
        return filename
      },
    }
    ;(window as any).__PERF_REFRESH__ = () => publishPerformanceLiveData()
    ;(window as any).__PERF_ME__ = () => {
      const user: any = getUserProfile() ?? getAuthUser() ?? {}
      return {
        id: user.id ?? null,
        name: [user.firstName, user.lastName].filter(Boolean).join(" ") || user.email || "",
        email: user.email ?? "",
        role: user.role?.name ?? user.roleName ?? "",
        department: user.userDepartment ?? user.department ?? "",
      }
    }

    return () => {
      delete (window as any).__PERF_HTTP__
      delete (window as any).__PERF_REFRESH__
      delete (window as any).__PERF_ME__
      delete (window as any).__PERF_SUBMIT_KPI__
      delete (window as any).__PERF_SUBMIT_GOAL__
      delete (window as any).__PERF_SUBMIT_CONTRACT__
      delete (window as any).__PERF_GET_CONTRACT_DETAIL__
      delete (window as any).__PERF_SAVE_CONTRACT_OBJECTIVES__
      delete (window as any).__PERF_CONVERT_GOAL_TO_TASK__
      delete (window as any).__PERF_UPDATE_TASK_STAGE__
      delete (window as any).__PERF_CREATE_PROJECT__
      delete (window as any).__PERF_UPDATE_PROJECT_STATUS__
      delete (window as any).__PERF_ASSIGN_PROJECT_TASKS__
      delete (window as any).__PERF_UNASSIGN_PROJECT_TASKS__
      delete (window as any).__PERF_AMEND_CONTRACT__
      delete (window as any).__PERF_REQUEST_CONTRACT_SIGNATURES__
      delete (window as any).__PERF_SIGN_CONTRACT__
      delete (window as any).__PERF_CLOSE_CONTRACT__
      delete (window as any).__PERF_REOPEN_CONTRACT__
      delete (window as any).__PERF_SUBMIT_SCORECARD_NOTE__
      delete (window as any).__PERF_SUBMIT_SCORECARD_EVIDENCE__
      delete (window as any).__PERF_SUBMIT_SCORECARD_PUBLISH__
      delete (window as any).__PERF_SUBMIT_GOAL_PROGRESS__
      delete (window as any).__PERF_SUBMIT_OBJECTIVE_CHECKIN__
      delete (window as any).__PERF_SUBMIT_GOVERNED_KPI__
      delete (window as any).__PERF_UPLOAD_OBJECTIVE_EVIDENCE__
      delete (window as any).__PERF_TRANSITION_GOVERNED_KPI__
      delete (window as any).__PERF_FETCH_KPI_ANALYTICS__
      delete (window as any).__PERF_FETCH_OBJECTIVE_CHECKINS__
      delete (window as any).__PERF_SAVE_TIMESHEET__
      delete (window as any).__PERF_SEND_TIMESHEET_MESSAGE__
      delete (window as any).__PERF_LOAD_TIMESHEET_WEEK__
      delete (window as any).__PERF_TIMESHEET_WEEK_ERROR__
      delete (window as any).__PERF_TIMESHEET_POLICY_ERROR__
      delete (window as any).__PERF_FETCH_TIMESHEET_AUDIT__
      delete (window as any).__PERF_FETCH_TASK_WORKSPACE__
      delete (window as any).__PERF_FETCH_ARCHIVED_TASKS__
      delete (window as any).__PERF_TASK_DETAIL_API__
      delete (window as any).__PERF_SAVE_STRATEGY__
      delete (window as any).__PERF_CREATE_STRATEGY_THEME__
      delete (window as any).__PERF_UPDATE_STRATEGY_THEME__
      delete (window as any).__PERF_ARCHIVE_STRATEGY__
      delete (window as any).__PERF_CREATE_STRATEGY_OBJECTIVE__
      delete (window as any).__PERF_DELETE_STRATEGY_OBJECTIVE__
      delete (window as any).__PERFORMANCE_V22_EXPORT__
      // (the export listeners these lines removed no longer exist; the undefined names threw on every cleanup)
      delete (window as any).__PERF_FETCH_SCORECARD_ENTRIES__
      delete (window as any).__PERF_REVIEW_ACTIONS__
      delete (window as any).__PERF_FETCH_EMPLOYEE_SCORECARD__
      window.removeEventListener("matanho:before-action", onBeforeAction)
      window.removeEventListener("matanho:performance-page-export", onDashboardExport)
      window.removeEventListener("matanho:performance-contract-document", onContractDocument)
      window.removeEventListener("matanho:performance-scorecard-document", onScorecardDocument)
      apiRef.current?.destroy()
      apiRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bootReady])

  useEffect(() => {
    // W4: the __NA pushState above (needed to avoid a remount) leaves Next's canonicalUrl on the last page Next itself
    // routed to. The next App Router state change (dev HMR, a server patch, a refresh) runs Next's HistoryUpdater, which
    // replaceState()s that stale canonical URL: the bar showed /performance/settings over the Timesheets page. While the
    // address bar still holds the page the runtime pushed, keep it: Next's state is stored, its stale URL is not.
    const prev = window.history.replaceState
    const guarded = function (this: History, data: any, unused: string, url?: string | URL | null) {
      const own = runtimePathRef.current
      if (data && data.__NA && url != null && own && window.location.pathname === own && !(window as any).__TP_WRITING__) {
        try {
          const target = new URL(String(url), window.location.href)
          if (target.pathname !== own && target.pathname.startsWith("/performance")) {
            return prev.call(window.history, data, unused, window.location.pathname + window.location.search + window.location.hash)
          }
        } catch {
          /* fall through to the normal replace */
        }
      }
      return prev.call(window.history, data, unused, url)
    }
    window.history.replaceState = guarded as History["replaceState"]
    // back/forward moves to an entry Next restores itself, with a matching canonical URL
    const onPopReset = () => { runtimePathRef.current = null }
    window.addEventListener("popstate", onPopReset)
    return () => {
      window.removeEventListener("popstate", onPopReset)
      if (window.history.replaceState === (guarded as any)) window.history.replaceState = prev
    }
  }, [])

  useEffect(() => {
    // Back/forward restores Next's saved tree (the page the entry was created on), so usePathname() can disagree with the
    // address bar. Follow the address bar after every popstate.
    const onPop = () => apiRef.current?.setPage(pathToPm22Page(window.location.pathname))
    window.addEventListener("popstate", onPop)
    return () => window.removeEventListener("popstate", onPop)
  }, [])

  useEffect(() => {
    // /performance/tasks/(new | projects/:id | teams/:id | :taskId) are all page "tasks": the live layer (PL.tp, live/301-tp-shell.js)
    // reads the address bar and draws the matching route page, so there is nothing to open here (the vendored V6 task
    // workspace is no longer used).
    apiRef.current?.setPage(pathToPm22Page(window.location.pathname || pathname))
  }, [pathname])

  return (
    <div className="relative h-full w-full">
      <div ref={rootRef} className="performance-v22-root h-full w-full" />
      {!bootReady && (
        <div
          className="absolute inset-0 z-10 grid place-items-center bg-[#f4f6fa] text-sm text-slate-600"
          role="status"
          aria-live="polite"
        >
          <span className="inline-flex items-center gap-3">
            <span className="size-5 animate-spin rounded-full border-2 border-slate-300 border-t-blue-600" />
            Loading Performance workspace...
          </span>
        </div>
      )}
    </div>
  )
}
