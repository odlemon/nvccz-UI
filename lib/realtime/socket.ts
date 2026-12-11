import { io, Socket } from "socket.io-client"
import { getAuthToken } from "@/lib/utils/cookies"

let socket: Socket | null = null

const getWebSocketUrl = (): string => {
  const wsUrl = process.env.NEXT_PUBLIC_WS_URL
  if (wsUrl) return wsUrl
  // Keep realtime traffic on the same API host as REST in local development.
  // Production and other environments should set NEXT_PUBLIC_API_BASE_URL or
  // NEXT_PUBLIC_WS_URL explicitly.
  const apiUrl = process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:3009/api"
  return apiUrl.replace(/\/api\/?$/, "")
}

export const getSocket = (): Socket => {
  // Reuse the existing socket while it is connected OR still (re)connecting; creating a
  // second one would leak the first and drop every handler registered on it.
  if (socket && (socket.connected || socket.active)) return socket

  const token = getAuthToken()

  socket = io(getWebSocketUrl(), {
    auth: { token },
    // Prefer polling first so reconnects survive brief API restarts / WS upgrade flaps
    transports: ["polling", "websocket"],
    reconnection: true,
    reconnectionAttempts: Infinity, // survive API redeploys/restarts longer than ~2 min
    reconnectionDelay: 1000,
    reconnectionDelayMax: 8000,
    autoConnect: true,
  })

  socket.on("connect_error", (err) => {
    console.warn("[socket] connect_error:", err.message)
  })

  return socket
}

export const disconnectSocket = (): void => {
  if (socket) {
    socket.disconnect()
    socket = null
  }
}

export const joinTaskRoom = (taskId: string): void => {
  const s = getSocket()
  s.emit("join_task_room", { taskId })
}

export const leaveTaskRoom = (taskId: string): void => {
  if (!socket) return
  socket.emit("leave_task_room", { taskId })
}

export const subscribeTaskEvent = <T = any>(
  event: "task_message" | "task_comment_created" | "task_comment_deleted",
  handler: (payload: T) => void
): (() => void) => {
  const s = getSocket()
  s.on(event, handler as any)
  return () => {
    s.off(event, handler as any)
  }
}

export const subscribeInvestmentBrokerReply = <T = { orderId: string; outcome?: string }>(
  handler: (payload: T) => void,
): (() => void) => {
  const s = getSocket()
  s.on("investment_broker_reply", handler as any)
  return () => {
    s.off("investment_broker_reply", handler as any)
  }
}

export const subscribeNotifications = <T = any>(
  handler: (payload: T) => void
): (() => void) => {
  const s = getSocket()
  s.on("notification_created", handler as any)
  return () => {
    s.off("notification_created", handler as any)
  }
}

/** Accounting journal posted/reversed (or a goal/period change) re-synced performance goals and KPIs on the server. */
export const subscribeGoalsSynced = <T = { runId: string; updated: number; goalIds: string[] }>(
  handler: (payload: T) => void,
): (() => void) => {
  const s = getSocket()
  s.on("performance:goals_synced", handler as any)
  return () => {
    s.off("performance:goals_synced", handler as any)
  }
}
