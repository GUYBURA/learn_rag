import { motion } from 'motion/react'
import { TypeIcon, TypeTag } from '../components/badges'
import { glossed } from '../components/Term'
import type { Point } from '../engine/types'
import { useTempo, type SceneProps } from './motion'

const W = 640
const H = 400
const PAD = 28

// Every chunk vector as a point on a 2D PCA projection. Positions are for orientation only: the ranking in the
// next steps always uses the full vectors, so distance on this map is not the real similarity.
export function VectorMapScene({ payload, animate, speed }: SceneProps<'vector-map'>) {
  const { fade, move, secs } = useTempo(animate, speed)
  const all: Point[] = [...payload.points.map((p) => p.xy), ...(payload.query ? [payload.query.xy] : [])]
  const xs = all.map((p) => p[0])
  const ys = all.map((p) => p[1])
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const scale = Math.min((W - 2 * PAD) / (maxX - minX || 1), (H - 2 * PAD) / (maxY - minY || 1))
  const at = ([x, y]: Point) => [PAD + (x - minX) * scale, H - PAD - (y - minY) * scale] as const
  // The points arrive in the embed step; once the query arrives, it is the only thing that moves.
  const pointsEnter = fade && !payload.query

  return (
    <div className="grid gap-x-8 gap-y-4 lg:grid-cols-[minmax(0,720px)_minmax(0,1fr)]">
      <div className="min-w-0">
        <div className="mb-2 flex flex-wrap gap-x-5 gap-y-1 text-[13px]">
          <TypeTag type="vector">vector ของ chunk ({payload.points.length} จุด)</TypeTag>
          {payload.query && <TypeTag type="query">vector ของคำถาม</TypeTag>}
        </div>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full max-w-[720px] rounded-md border border-line bg-faint"
          role="img"
          aria-label={`แผนที่ 2 มิติของ vector ${payload.points.length} จุด${payload.query ? ' และ vector ของคำถาม' : ''}`}
        >
          {payload.points.map((p, i) => {
            const [cx, cy] = at(p.xy)
            const highlighted = p.id === payload.highlight
            return (
              <motion.g
                key={p.id}
                initial={pointsEnter ? { opacity: 0, scale: move ? 0 : 1 } : false}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: secs(i * 0.04), duration: secs(0.3) }}
                style={{ transformOrigin: `${cx}px ${cy}px` }}
              >
                <title>{`${p.id} · ${p.docTitle}`}</title>
                <circle cx={cx} cy={cy} r={highlighted ? 6 : 4.5} className="fill-vector" fillOpacity={highlighted ? 1 : 0.7} />
                {highlighted && <circle cx={cx} cy={cy} r={11} fill="none" className="stroke-vector" strokeWidth={1.5} />}
              </motion.g>
            )
          })}
          {payload.query &&
            (() => {
              const [cx, cy] = at(payload.query.xy)
              return (
                <motion.g
                  initial={fade ? { opacity: 0, y: move ? -40 : 0 } : false}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: secs(0.6) }}
                >
                  <title>{`คำถาม: ${payload.query.text}`}</title>
                  <path d={`M${cx} ${cy - 10}L${cx + 10} ${cy}L${cx} ${cy + 10}L${cx - 10} ${cy}Z`} className="fill-query stroke-white" strokeWidth={2} />
                  <text x={cx + 14} y={cy + 5} className="fill-query stroke-white text-[15px] font-semibold" strokeWidth={4} paintOrder="stroke">
                    คำถาม
                  </text>
                </motion.g>
              )
            })()}
        </svg>
        <p className="mt-2 max-w-[720px] text-[13px] text-mute">
          {glossed([
            `แผนที่นี้ย่อ vector ${payload.dims} มิติให้เหลือ 2 มิติด้วย PCA เพื่อให้พอเห็นภาพเท่านั้น ระยะห่างบนจอไม่ใช่ความคล้ายจริง การจัดอันดับในขั้นถัดไปใช้ vector เต็ม ${payload.dims} มิติเสมอ`,
          ])}
        </p>
      </div>
      <div className="self-start rounded-md border border-line px-3 py-2 lg:mt-8">
        <p className="text-[13px] text-mute">
          <TypeIcon type="vector" className="mr-1.5 inline align-[-1px]" />
          <span>
            ตัวอย่าง vector ของ <span className="font-semibold text-ink">{payload.sample.label === 'query' ? 'คำถาม' : payload.sample.label}</span>{' '}
            จาก {payload.model}: {payload.sample.values.length} ค่าแรกจาก {payload.dims}
          </span>
        </p>
        <p className="mt-1 break-all font-mono text-[13px] tabular-nums text-vector">
          [{payload.sample.values.map((v) => v.toFixed(4)).join(', ')}, … อีก {payload.dims - payload.sample.values.length} ค่า]
        </p>
      </div>
    </div>
  )
}
