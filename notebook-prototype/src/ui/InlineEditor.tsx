import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type TextareaHTMLAttributes,
} from "react"
import { segOf, videoOf } from "../data/catalog"
import { normalizeInlines, sameInlines } from "../domain/markup"
import { fmt } from "../domain/time"
import type { Hue, Inline } from "../domain/types"
import { useUI } from "../state/ui"
import { HUES } from "./hues"

export interface InlineEditorHandle {
  insertCite: (seg: string, at: number) => void
  focusEnd: () => void
}

interface Props {
  value: Inline[]
  onChange: (v: Inline[]) => void
  hueOf: (videoId: string) => Hue | undefined
  /** Changes when source colours or availability change, forcing a re-render of chips. */
  hueKey?: string
  placeholder?: string
  className?: string
  onEnter?: () => void
  onBackspaceEmpty?: () => void
  onFocus?: () => void
  onCite?: (seg: string, at: number) => void
  autoFocus?: boolean
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
}

function chipHTML(seg: string, at: number, hue: Hue | undefined): string {
  const s = segOf(seg)
  const v = s ? videoOf(s.videoId) : undefined
  const h = hue ? HUES[hue] : undefined
  const style = h ? `--h:${h.base};--h-tint:${h.tint};--h-ink:${h.ink};--h-soft:${h.soft}` : ""
  return `<span class="cite${h ? "" : " cite--missing"}" contenteditable="false" data-seg="${esc(seg)}" data-at="${at}" style="${style}"><span class="cite__src">${esc(v?.short ?? "?")}</span><span class="cite__t">${fmt(at)}</span></span>`
}

function toHTML(inl: Inline[], hueOf: Props["hueOf"]): string {
  return inl
    .map((x) => {
      if (x.t === "text") return esc(x.v).replace(/\n/g, "<br>")
      if (x.t === "b") return `<b>${esc(x.v)}</b>`
      return chipHTML(x.seg, x.at, hueOf(segOf(x.seg)?.videoId ?? ""))
    })
    .join("")
}

function fromDOM(root: HTMLElement): Inline[] {
  const out: Inline[] = []
  const walk = (node: Node, bold: boolean) => {
    node.childNodes.forEach((n) => {
      if (n.nodeType === Node.TEXT_NODE) {
        const v = (n.textContent ?? "").replace(/\u00a0/g, " ")
        if (v) out.push({ t: bold ? "b" : "text", v })
        return
      }
      if (!(n instanceof HTMLElement)) return
      if (n.dataset.seg) {
        out.push({ t: "cite", seg: n.dataset.seg, at: Number(n.dataset.at) || 0 })
        return
      }
      if (n.tagName === "BR") {
        out.push({ t: "text", v: "\n" })
        return
      }
      const isBlock = n.tagName === "DIV" || n.tagName === "P"
      if (isBlock && out.length) out.push({ t: "text", v: "\n" })
      const b = bold || n.tagName === "B" || n.tagName === "STRONG" || Number(n.style.fontWeight) >= 600
      walk(n, b)
    })
  }
  walk(root, false)
  const merged: Inline[] = []
  for (const x of out) {
    const prev = merged[merged.length - 1]
    if (prev && prev.t === "b" && x.t === "b") merged[merged.length - 1] = { t: "b", v: prev.v + x.v }
    else merged.push(x)
  }
  const norm = normalizeInlines(merged)
  const last = norm[norm.length - 1]
  if (last && last.t === "text") {
    const v = last.v.replace(/\n+$/, "")
    if (v) norm[norm.length - 1] = { t: "text", v }
    else norm.pop()
  }
  return norm
}

function isEmpty(el: HTMLElement): boolean {
  return (el.textContent ?? "").trim() === "" && !el.querySelector("[data-seg]")
}

/**
 * Rich-text editor for note text: plain text, bold, and non-editable citation chips.
 * The DOM is owned by the browser while focused; the model is synced on input and blur.
 */
export const InlineEditor = forwardRef<InlineEditorHandle, Props>(function InlineEditor(props, ref) {
  const el = useRef<HTMLDivElement>(null)
  const last = useRef<Inline[] | null>(null)
  const range = useRef<Range | null>(null)
  const timer = useRef<number | null>(null)
  const hoverChip = useRef<HTMLElement | null>(null)
  const [empty, setEmpty] = useState(props.value.length === 0)
  const ui = useUI()
  const propsRef = useRef(props)
  propsRef.current = props

  useLayoutEffect(() => {
    const node = el.current
    if (!node) return
    if (document.activeElement === node && last.current) return
    if (last.current && sameInlines(last.current, props.value) && node.dataset.key === props.hueKey) return
    node.innerHTML = toHTML(props.value, props.hueOf)
    node.dataset.key = props.hueKey ?? ""
    last.current = props.value
    setEmpty(isEmpty(node))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.value, props.hueKey])

  const emit = () => {
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = null
    const node = el.current
    if (!node) return
    const v = fromDOM(node)
    if (last.current && sameInlines(v, last.current)) return
    last.current = v
    propsRef.current.onChange(v)
  }

  useEffect(
    () => () => {
      if (timer.current) emit()
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  useEffect(() => {
    if (props.autoFocus && el.current) {
      el.current.focus()
      placeCaretAtEnd(el.current)
    }
  }, [props.autoFocus])

  const saveRange = () => {
    const sel = window.getSelection()
    const node = el.current
    if (sel && sel.rangeCount && node && node.contains(sel.anchorNode)) range.current = sel.getRangeAt(0).cloneRange()
  }

  useImperativeHandle(ref, () => ({
    insertCite: (seg, at) => {
      const node = el.current
      if (!node) return
      node.focus()
      const sel = window.getSelection()
      if (!sel) return
      let r = range.current && node.contains(range.current.startContainer) ? range.current : null
      if (!r) {
        r = document.createRange()
        r.selectNodeContents(node)
        r.collapse(false)
      }
      sel.removeAllRanges()
      sel.addRange(r)
      const tmp = document.createElement("span")
      tmp.innerHTML = chipHTML(seg, at, propsRef.current.hueOf(segOf(seg)?.videoId ?? ""))
      const chip = tmp.firstChild as HTMLElement
      r.deleteContents()
      r.insertNode(chip)
      const space = document.createTextNode("\u00a0")
      chip.after(space)
      const after = document.createRange()
      after.setStartAfter(space)
      after.collapse(true)
      sel.removeAllRanges()
      sel.addRange(after)
      range.current = after.cloneRange()
      setEmpty(false)
      emit()
    },
    focusEnd: () => {
      if (!el.current) return
      el.current.focus()
      placeCaretAtEnd(el.current)
    },
  }))

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const node = el.current!
    if (e.key === "Enter") {
      e.preventDefault()
      if (!e.shiftKey && props.onEnter) {
        emit()
        props.onEnter()
      } else {
        document.execCommand("insertLineBreak")
      }
      return
    }
    if (e.key === "Backspace" && props.onBackspaceEmpty && isEmpty(node)) {
      e.preventDefault()
      props.onBackspaceEmpty()
      return
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
      e.preventDefault()
      document.execCommand("bold")
    }
  }

  const chipAt = (t: EventTarget | null) => (t instanceof HTMLElement ? (t.closest("[data-seg]") as HTMLElement | null) : null)

  return (
    <div
      ref={el}
      className={`ied ${props.className ?? ""}${empty ? " is-empty" : ""}`}
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-multiline
      data-placeholder={props.placeholder}
      spellCheck={false}
      onInput={() => {
        setEmpty(isEmpty(el.current!))
        saveRange()
        if (timer.current) window.clearTimeout(timer.current)
        timer.current = window.setTimeout(emit, 400)
      }}
      onBlur={() => {
        saveRange()
        emit()
      }}
      onFocus={() => props.onFocus?.()}
      onKeyUp={saveRange}
      onMouseUp={saveRange}
      onKeyDown={onKeyDown}
      onPaste={(e) => {
        e.preventDefault()
        const text = e.clipboardData.getData("text/plain")
        document.execCommand("insertText", false, text)
      }}
      onDrop={(e) => e.preventDefault()}
      onMouseOver={(e) => {
        const c = chipAt(e.target)
        if (c && c !== hoverChip.current) {
          hoverChip.current = c
          ui.showPreview({ seg: c.dataset.seg!, at: Number(c.dataset.at), rect: c.getBoundingClientRect(), missing: c.classList.contains("cite--missing") })
        } else if (!c && hoverChip.current) {
          hoverChip.current = null
          ui.hidePreview()
        }
      }}
      onMouseLeave={() => {
        if (hoverChip.current) {
          hoverChip.current = null
          ui.hidePreview()
        }
      }}
      onClick={(e) => {
        const c = chipAt(e.target)
        if (c && !c.classList.contains("cite--missing")) {
          ui.hidePreview(true)
          props.onCite?.(c.dataset.seg!, Number(c.dataset.at))
        }
      }}
    />
  )
})

function placeCaretAtEnd(node: HTMLElement) {
  const r = document.createRange()
  r.selectNodeContents(node)
  r.collapse(false)
  const sel = window.getSelection()
  sel?.removeAllRanges()
  sel?.addRange(r)
}

type AutoProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange"> & {
  value: string
  onCommit: (v: string) => void
  onEnter?: () => void
  onBackspaceEmpty?: () => void
  multiline?: boolean
}

/** Plain-text field that grows with its content and commits on blur or Enter. */
export function AutoTextarea({ value, onCommit, onEnter, onBackspaceEmpty, multiline, className, autoFocus, ...rest }: AutoProps) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const [draft, setDraft] = useState(value)
  const focused = useRef(false)

  useEffect(() => {
    if (!focused.current) setDraft(value)
  }, [value])

  useLayoutEffect(() => {
    const t = ref.current
    if (!t) return
    t.style.height = "0px"
    t.style.height = `${t.scrollHeight}px`
  })

  useEffect(() => {
    const t = ref.current
    if (!t) return
    let w = t.clientWidth
    const ro = new ResizeObserver(() => {
      if (t.clientWidth === w) return
      w = t.clientWidth
      t.style.height = "0px"
      t.style.height = `${t.scrollHeight}px`
    })
    ro.observe(t)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    if (autoFocus && ref.current) {
      ref.current.focus()
      const n = ref.current.value.length
      ref.current.setSelectionRange(n, n)
    }
  }, [autoFocus])

  return (
    <textarea
      {...rest}
      ref={ref}
      rows={1}
      className={`atx ${className ?? ""}`}
      value={draft}
      spellCheck={false}
      onFocus={() => (focused.current = true)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        focused.current = false
        if (draft !== value) onCommit(draft)
      }}
      onDrop={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !(multiline && e.shiftKey)) {
          e.preventDefault()
          if (draft !== value) onCommit(draft)
          if (onEnter) onEnter()
          else ref.current?.blur()
        } else if (e.key === "Backspace" && onBackspaceEmpty && draft === "") {
          e.preventDefault()
          onBackspaceEmpty()
        } else if (e.key === "Escape") {
          ref.current?.blur()
        }
      }}
    />
  )
}
