import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { querySeries, ranges, type Range } from './data'

type Point = { x: number; y: number }

function traceLine(context: CanvasRenderingContext2D, points: Point[]) {
  context.beginPath()
  context.moveTo(points[0].x, points[0].y)
  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1]
    const point = points[index]
    const middle = (previous.x + point.x) / 2
    context.bezierCurveTo(middle, previous.y, middle, point.y, point.x, point.y)
  }
}

function useCanvas(draw: (context: CanvasRenderingContext2D, width: number, height: number) => void) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const context = canvas.getContext('2d')!
    function repaint() {
      const width = canvas.clientWidth
      const height = canvas.clientHeight
      if (!width || !height) return
      const scale = window.devicePixelRatio
      canvas.width = Math.round(width * scale)
      canvas.height = Math.round(height * scale)
      context.setTransform(scale, 0, 0, scale, 0, 0)
      draw(context, width, height)
    }
    const observer = new ResizeObserver(repaint)
    observer.observe(canvas)
    repaint()
    return () => observer.disconnect()
  }, [draw])
  return ref
}

export function Sparkline({ points, color }: { points: number[]; color: string }) {
  const canvas = useCanvas((context, width, height) => {
    const ink = getComputedStyle(canvas.current!).getPropertyValue(color).trim()
    const positions = points.map((value, index) => ({
      x: 2 + index / (points.length - 1) * (width - 4),
      y: height - 3 - value / 100 * (height - 6),
    }))
    traceLine(context, positions)
    const gradient = context.createLinearGradient(0, 0, 0, height)
    gradient.addColorStop(0, ink + '34')
    gradient.addColorStop(1, ink + '00')
    context.lineTo(width - 2, height)
    context.lineTo(2, height)
    context.closePath()
    context.fillStyle = gradient
    context.fill()
    traceLine(context, positions)
    context.strokeStyle = ink
    context.lineWidth = 1.6
    context.stroke()
  })
  return <canvas className="sparkline" ref={canvas} aria-hidden="true" />
}

type SeriesKey = 'volume' | 'latency'
const series: { key: SeriesKey; name: string; color: string }[] = [
  { key: 'volume', name: 'Query volume', color: '--chart-volume' },
  { key: 'latency', name: 'P95 latency', color: '--chart-latency' },
]
const Y_VOLUME = ['60k', '45k', '30k', '15k', '0']
const Y_LATENCY = ['3.0s', '2.25s', '1.5s', '750ms', '0s']

export function QueryChart({ range }: { range: Range }) {
  const [visible, setVisible] = useState({ volume: true, latency: true })
  const [active, setActive] = useState<number | null>(null)
  const data = querySeries[range]
  const labels = ranges[range].labels
  const total = data.volume.length
  const canvas = useCanvas((context, width, height) => {
    const style = getComputedStyle(canvas.current!)
    context.lineWidth = 1
    context.strokeStyle = style.getPropertyValue('--chart-grid').trim()
    context.setLineDash([3, 4])
    for (let row = 0; row <= 4; row += 1) {
      const y = 1 + row * (height - 2) / 4
      context.beginPath()
      context.moveTo(0, y)
      context.lineTo(width, y)
      context.stroke()
    }
    context.setLineDash([])
    if (active !== null) {
      const x = 3 + active / (total - 1) * (width - 6)
      context.strokeStyle = style.getPropertyValue('--chart-guide').trim()
      context.beginPath()
      context.moveTo(x, 0)
      context.lineTo(x, height)
      context.stroke()
    }
    for (const item of series) {
      if (!visible[item.key]) continue
      const color = style.getPropertyValue(item.color).trim()
      const points = data[item.key].map((value, index) => ({
        x: 3 + index / (total - 1) * (width - 6),
        y: height - 1 - value / 100 * (height - 2),
      }))
      if (item.key === 'volume') {
        traceLine(context, points)
        const gradient = context.createLinearGradient(0, 0, 0, height)
        gradient.addColorStop(0, color + '39')
        gradient.addColorStop(1, color + '00')
        context.lineTo(width - 3, height)
        context.lineTo(3, height)
        context.closePath()
        context.fillStyle = gradient
        context.fill()
      }
      traceLine(context, points)
      context.strokeStyle = color
      context.lineWidth = 2
      context.stroke()
      if (active !== null) {
        context.beginPath()
        context.arc(points[active].x, points[active].y, 4, 0, Math.PI * 2)
        context.fillStyle = color
        context.fill()
        context.strokeStyle = style.getPropertyValue('--panel').trim()
        context.lineWidth = 2
        context.stroke()
      }
    }
  })
  const activeDate = active === null ? '' : labels[Math.round(active / (total - 1) * (labels.length - 1))]

  function navigate(event: KeyboardEvent<HTMLCanvasElement>) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    if (event.key === 'Home') setActive(0)
    if (event.key === 'End') setActive(total - 1)
    if (event.key === 'ArrowLeft') setActive((point) => Math.max(0, (point ?? 1) - 1))
    if (event.key === 'ArrowRight') setActive((point) => Math.min(total - 1, (point ?? -1) + 1))
  }

  return <>
    <div className="chart-readout">
      <div><strong>{ranges[range].average}</strong><span>Avg. query latency</span></div>
      <div className="chart-legend" aria-label="Chart series">
        {series.map((item) => <button type="button" key={item.key} title={item.name} aria-pressed={visible[item.key]} onClick={() => {
          setVisible((current) => ({ ...current, [item.key]: !current[item.key] }))
        }}><i className={item.key} /><span>{item.name}</span></button>)}
      </div>
    </div>
    <div className="chart-layout">
      <div className="chart-axis" aria-hidden="true">{Y_VOLUME.map((label) => <span key={label}>{label}</span>)}</div>
      <div className="chart-plot">
        <canvas ref={canvas} tabIndex={0} aria-label="Query volume and P95 latency. Use the arrow keys to inspect values." onKeyDown={navigate} onBlur={() => setActive(null)}
          onPointerMove={(event) => {
            const rect = event.currentTarget.getBoundingClientRect()
            const fraction = (event.clientX - rect.left - 3) / (rect.width - 6)
            setActive(Math.round(Math.max(0, Math.min(1, fraction)) * (total - 1)))
          }} onPointerLeave={() => setActive(null)} />
        {active !== null && (visible.volume || visible.latency) && <div className={`chart-tooltip${active > 20 ? ' align-left' : ''}`} role="status"
          style={{ left: `${active / (total - 1) * 100}%` }}>
          <strong>{activeDate}</strong>
          {visible.volume && <span><i className="volume" />{(data.volume[active] * 0.6).toFixed(1)}k queries</span>}
          {visible.latency && <span><i className="latency" />{(data.latency[active] * 0.03).toFixed(2)} s p95</span>}
        </div>}
      </div>
      <div className="chart-axis chart-axis-right" aria-hidden="true">{Y_LATENCY.map((label) => <span key={label}>{label}</span>)}</div>
      <div className="chart-labels" aria-hidden="true">{labels.map((label) => <span key={label}>{label}</span>)}</div>
    </div>
  </>
}
