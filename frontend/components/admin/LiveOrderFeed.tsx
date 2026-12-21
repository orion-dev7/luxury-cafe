"use client"

import { useState, useMemo } from "react"
import { motion, AnimatePresence } from "framer-motion"
import Link from "next/link"
import { Utensils, Clock, ArrowRight } from "lucide-react"

export interface LiveOrderFeedOrder {
  id: string
  orderNumber: string
  status: string
  tableNumber?: number
  customerName?: string
  total: number
  orderType: string
  createdAt: string
  waiterName?: string
}

interface LiveOrderFeedProps {
  orders: LiveOrderFeedOrder[]
  className?: string
}

function formatRelativeTime(dateString: string): string {
  const now = Date.now()
  const then = new Date(dateString).getTime()
  const diffSec = Math.max(0, Math.floor((now - then) / 1000))

  if (diffSec < 60) return `${diffSec}s ago`
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  const diffDay = Math.floor(diffHr / 24)
  return `${diffDay}d ago`
}

function formatETB(amount: number): string {
  return `ETB ${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

type StatusConfig = {
  label: string
  dotClass: string
  pulse: boolean
}

function getStatusConfig(status: string): StatusConfig {
  switch (status) {
    case "OPEN":
      return { label: "OPEN", dotClass: "bg-amber-500", pulse: false }
    case "SUBMITTED":
      return { label: "IN KITCHEN", dotClass: "bg-blue-500", pulse: true }
    case "IN_PROGRESS":
      return { label: "COOKING", dotClass: "bg-yellow-500", pulse: true }
    case "SERVED":
      return { label: "SERVED", dotClass: "bg-green-500", pulse: false }
    default:
      return { label: status, dotClass: "bg-gray-400", pulse: false }
  }
}

const itemVariants = {
  hidden: { opacity: 0, x: -24 },
  visible: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: -24 },
}

export default function LiveOrderFeed({ orders, className = "" }: LiveOrderFeedProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null)

  const visibleOrders = useMemo(
    () =>
      [...orders]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 6),
    [orders],
  )

  if (visibleOrders.length === 0) {
    return (
      <div className={`flex flex-col items-center justify-center py-12 text-center ${className}`}>
        <Utensils className="mb-3 h-10 w-10 text-on-surface-muted/40" />
        <p className="text-sm font-medium text-on-surface-muted/60">
          No active orders right now
        </p>
      </div>
    )
  }

  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <AnimatePresence initial={false}>
        {visibleOrders.map((order) => {
          const config = getStatusConfig(order.status)
          const isHovered = hoveredId === order.id

          return (
            <motion.div
              key={order.id}
              layout
              variants={itemVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              transition={{ type: "spring", stiffness: 350, damping: 30 }}
              onMouseEnter={() => setHoveredId(order.id)}
              onMouseLeave={() => setHoveredId(null)}
              className="group rounded-xl px-4 py-3 transition-colors cursor-pointer hover:bg-surface-container-low"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="relative flex h-2.5 w-2.5 shrink-0">
                    <span
                      className={`absolute inline-flex h-full w-full rounded-full ${config.dotClass} ${config.pulse ? "animate-ping opacity-75" : ""}`}
                    />
                    <span
                      className={`relative inline-flex h-2 w-2 rounded-full ${config.dotClass}`}
                    />
                  </span>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-on-surface">
                        #{order.orderNumber}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                          config.pulse
                            ? "bg-blue-500/15 text-blue-500"
                            : order.status === "OPEN"
                              ? "bg-amber-500/15 text-amber-500"
                              : "bg-green-500/15 text-green-500"
                        }`}
                      >
                        {config.label}
                      </span>
                    </div>

                    <div className="mt-0.5 flex items-center gap-2 text-xs text-on-surface-muted/70">
                      <span>{order.tableNumber ? `Table ${order.tableNumber}` : "Walk-in"}</span>
                      <span>·</span>
                      <span>{formatETB(order.total ?? 0)}</span>
                      <span className="flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {formatRelativeTime(order.createdAt)}
                      </span>
                    </div>
                  </div>
                </div>

                <motion.div
                  animate={{ opacity: isHovered ? 1 : 0.4 }}
                  transition={{ duration: 0.15 }}
                  className="flex shrink-0 items-center text-on-surface-muted/50 group-hover:text-primary"
                >
                  <ArrowRight className="h-4 w-4" />
                </motion.div>
              </div>

              {order.waiterName && (
                <motion.p
                  initial={false}
                  animate={{
                    height: isHovered ? "auto" : 0,
                    opacity: isHovered ? 1 : 0,
                  }}
                  transition={{ duration: 0.15 }}
                  className="overflow-hidden pl-5.5 text-[11px] text-on-surface-muted/50"
                >
                  Served by {order.waiterName}
                </motion.p>
              )}
            </motion.div>
          )
        })}
      </AnimatePresence>

      <Link
        href="/admin/orders"
        className="mt-2 flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-medium text-primary transition-colors hover:bg-primary/5"
      >
        View all orders
        <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </div>
  )
}
