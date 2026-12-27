import { useEffect, useRef, useState } from 'react'

const PHONE_WIDTH = 350
const PHONE_HEIGHT = 170
const MAX_HEIGHT = 340

/**
 * The size to draw a chart at, in real pixels. A chart scaled up from a fixed
 * drawing gets oversized labels on a wide screen.
 */
export function useChartSize() {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(PHONE_WIDTH)

  useEffect(() => {
    // jsdom has no ResizeObserver; tests use the phone width.
    if (!box.current || !('ResizeObserver' in window)) return
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(1, Math.round(entry.contentRect.width))))
    observer.observe(box.current)
    return () => observer.disconnect()
  }, [])

  return { box, width, height: Math.min(MAX_HEIGHT, Math.max(PHONE_HEIGHT, Math.round(width / 2))) }
}
