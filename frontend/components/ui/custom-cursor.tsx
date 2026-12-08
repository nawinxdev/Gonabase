"use client"

import * as React from "react"

const INTERACTIVE_SELECTOR =
  'a, button, [role="button"], [role="tab"], [role="menuitem"], label[for], summary, [data-cursor="pointer"]'
const TEXT_INPUT_SELECTOR =
  'input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="button"]):not([type="submit"]):not([type="reset"]), textarea, select, [contenteditable="true"]'

export function CustomCursor() {
  const [enabled, setEnabled] = React.useState(false)
  const [visible, setVisible] = React.useState(false)
  const [hovering, setHovering] = React.useState(false)
  const [pressed, setPressed] = React.useState(false)
  const [isTextInput, setIsTextInput] = React.useState(false)
  const [cursorLabel, setCursorLabel] = React.useState<string | null>(null)

  const dotRef = React.useRef<HTMLDivElement>(null)
  const ringRef = React.useRef<HTMLDivElement>(null)
  const posRef = React.useRef({ x: -100, y: -100, rx: -100, ry: -100 })
  const rafRef = React.useRef<number | null>(null)

  React.useEffect(() => {
    const finePointer = window.matchMedia("(pointer: fine) and (hover: hover)")
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)")

    const updateEnabled = () => {
      setEnabled(finePointer.matches && !reducedMotion.matches)
    }

    updateEnabled()
    finePointer.addEventListener("change", updateEnabled)
    reducedMotion.addEventListener("change", updateEnabled)

    return () => {
      finePointer.removeEventListener("change", updateEnabled)
      reducedMotion.removeEventListener("change", updateEnabled)
    }
  }, [])

  React.useEffect(() => {
    if (!enabled) {
      document.documentElement.classList.remove("has-custom-cursor")
      return
    }

    document.documentElement.classList.add("has-custom-cursor")

    const onMouseMove = (e: MouseEvent) => {
      posRef.current.x = e.clientX
      posRef.current.y = e.clientY
      setVisible(true)

      const target = e.target as HTMLElement | null
      if (!target) {
        setHovering(false)
        setIsTextInput(false)
        setCursorLabel(null)
        return
      }

      const textEl = target.closest(TEXT_INPUT_SELECTOR)
      setIsTextInput(Boolean(textEl))

      const interactiveEl = target.closest<HTMLElement>(INTERACTIVE_SELECTOR)
      setHovering(Boolean(interactiveEl))

      const labelEl = target.closest<HTMLElement>("[data-cursor-label]")
      setCursorLabel(labelEl?.dataset.cursorLabel ?? null)
    }

    const onMouseDown = () => setPressed(true)
    const onMouseUp = () => setPressed(false)
    const onMouseLeave = () => setVisible(false)
    const onMouseEnter = () => setVisible(true)

    const animate = () => {
      const { x, y, rx, ry } = posRef.current
      const nextRx = rx + (x - rx) * 0.18
      const nextRy = ry + (y - ry) * 0.18
      posRef.current.rx = nextRx
      posRef.current.ry = nextRy

      if (dotRef.current) {
        dotRef.current.style.transform = `translate3d(${x}px, ${y}px, 0)`
      }
      if (ringRef.current) {
        ringRef.current.style.transform = `translate3d(${nextRx}px, ${nextRy}px, 0)`
      }

      rafRef.current = window.requestAnimationFrame(animate)
    }

    window.addEventListener("mousemove", onMouseMove, { passive: true })
    window.addEventListener("mousedown", onMouseDown)
    window.addEventListener("mouseup", onMouseUp)
    document.addEventListener("mouseleave", onMouseLeave)
    document.addEventListener("mouseenter", onMouseEnter)
    rafRef.current = window.requestAnimationFrame(animate)

    return () => {
      document.documentElement.classList.remove("has-custom-cursor")
      window.removeEventListener("mousemove", onMouseMove)
      window.removeEventListener("mousedown", onMouseDown)
      window.removeEventListener("mouseup", onMouseUp)
      document.removeEventListener("mouseleave", onMouseLeave)
      document.removeEventListener("mouseenter", onMouseEnter)
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current)
      }
    }
  }, [enabled])

  if (!enabled) {
    return null
  }

  const showCustom = visible && !isTextInput

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[9999] overflow-hidden"
    >
      {/* Trailing glassmorphic ring */}
      <div
        ref={ringRef}
        className="fixed top-0 left-0 -translate-x-1/2 -translate-y-1/2 will-change-transform"
        style={{ opacity: showCustom ? 1 : 0, transition: "opacity 180ms ease" }}
      >
        <div
          className={[
            "flex items-center justify-center rounded-full border transition-[width,height,background-color,border-color,box-shadow,transform] duration-200 ease-out",
            cursorLabel
              ? "h-14 w-14 border-primary/70 bg-primary/15 shadow-[0_0_24px_-4px_var(--primary)] backdrop-blur-xs"
              : hovering
                ? "h-12 w-12 border-primary/65 bg-primary/12 shadow-[0_0_20px_-4px_var(--primary)] backdrop-blur-[2px]"
                : "h-8 w-8 border-primary/45 bg-primary/5 shadow-[0_0_12px_-4px_var(--primary)]",
            pressed ? "scale-85" : "scale-100",
          ].join(" ")}
        >
          {cursorLabel ? (
            <span className="font-mono text-[9px] font-semibold tracking-wider text-primary uppercase">
              {cursorLabel}
            </span>
          ) : null}
        </div>
      </div>

      {/* Precision center dot */}
      <div
        ref={dotRef}
        className="fixed top-0 left-0 -translate-x-1/2 -translate-y-1/2 will-change-transform"
        style={{ opacity: showCustom && !cursorLabel ? 1 : 0, transition: "opacity 150ms ease" }}
      >
        <div
          className={[
            "rounded-full bg-primary shadow-[0_0_10px_var(--primary)] transition-transform duration-150 ease-out",
            hovering ? "h-1.5 w-1.5 scale-125" : "h-2 w-2",
            pressed ? "scale-75" : "",
          ].join(" ")}
        />
      </div>
    </div>
  )
}
