import { CircleCheck, Info, X } from "lucide-react"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { useToasts, useUI } from "../state/ui"

export function Toasts() {
  const toasts = useToasts()
  const ui = useUI()
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast--${t.tone ?? "default"}`}>
          {t.tone === "ready" ? <CircleCheck size={15} /> : t.tone === "warn" ? <Info size={15} /> : null}
          <span className="toast__text">{t.text}</span>
          {t.action && (
            <button
              className="toast__act"
              onClick={() => {
                t.action!.run()
                ui.dismissToast(t.id)
              }}
            >
              {t.action.label}
            </button>
          )}
          <button className="toast__x" onClick={() => ui.dismissToast(t.id)} aria-label="关闭">
            <X size={13} />
          </button>
        </div>
      ))}
    </div>
  )
}

export function Modal({
  open,
  onClose,
  children,
  width = 640,
  label,
}: {
  open: boolean
  onClose: () => void
  children: ReactNode
  width?: number
  label: string
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose()
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, onClose])
  if (!open) return null
  return createPortal(
    <div className="modal" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal__sheet" role="dialog" aria-modal aria-label={label} style={{ width }}>
        {children}
      </div>
    </div>,
    document.body,
  )
}

export function Dropdown({
  button,
  children,
  align = "left",
  className,
  width,
}: {
  button: (p: { open: boolean; toggle: () => void }) => ReactNode
  children: (close: () => void) => ReactNode
  align?: "left" | "right"
  className?: string
  width?: number
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false)
    document.addEventListener("mousedown", onDown)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("mousedown", onDown)
      document.removeEventListener("keydown", onKey)
    }
  }, [open])
  return (
    <div className={`dd ${className ?? ""}`} ref={ref}>
      {button({ open, toggle: () => setOpen((o) => !o) })}
      {open && (
        <div className={`dd__menu dd__menu--${align}`} style={width ? { width } : undefined} role="menu">
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  )
}
