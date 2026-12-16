import { motion } from 'motion/react'
import { TypeTag } from '../components/badges'
import { chunkLayoutId, useTempo, type SceneProps } from './motion'

// Each retrieved chunk with the cuts that split it into knowledge strips, drawn on its real text. Strips alternate
// shades so each one reads as a unit; the cuts appear one chunk at a time.
export function StripsScene({ payload, animate, speed }: SceneProps<'strips'>) {
  const { fade, secs } = useTempo(animate, speed)
  const total = payload.chunks.reduce((n, c) => n + c.strips.length, 0)

  return (
    <div>
      <p className="mb-3 text-[15px]">
        แบ่ง {payload.chunks.length} chunks ที่ค้นมาได้ {total} strips · หนึ่ง strip คือหนึ่งบรรทัดของเอกสาร ท่อนที่สั้นมาก เช่นท้ายบรรทัดที่ขอบ chunk ตัดมา
        จะรวมกับ strip ข้างกัน
      </p>
      <ol className="space-y-3">
        {payload.chunks.map((chunk, c) => (
          <motion.li
            key={chunk.id}
            layoutId={chunkLayoutId(chunk.id)}
            layout="position"
            transition={{ layout: { duration: 0 } }}
            data-chunk={chunk.id}
            className="rounded-md border border-line border-l-4 border-l-chunk bg-white"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-line px-3 py-1 text-[13px] text-mute">
              <span className="flex flex-wrap items-baseline gap-x-2">
                <TypeTag type="chunk">{chunk.docTitle}</TypeTag>
                <span>{chunk.id}</span>
              </span>
              <span>{chunk.strips.length} strips</span>
            </div>
            {/* Text between strips is only spaces and line breaks: strips cover every other character. */}
            <ol className="px-3 py-1.5">
              {chunk.strips.map((strip, i) => (
                <li key={strip.id} data-strip={strip.id} className="relative grid grid-cols-[1.75rem_minmax(0,1fr)] py-1 text-[15px] leading-[1.75]">
                  {i > 0 && (
                    // The cut: drawn left to right, one chunk after another.
                    <motion.span
                      aria-hidden="true"
                      className="absolute inset-x-0 top-0 h-[2px] origin-left bg-chunk"
                      initial={fade ? { scaleX: 0 } : false}
                      animate={{ scaleX: 1 }}
                      transition={{ delay: secs(0.3 + c * 0.5 + i * 0.15), duration: secs(0.35) }}
                    />
                  )}
                  <span className="pt-[3px] text-[11px] font-semibold text-mute">s{i + 1}</span>
                  <span className="whitespace-pre-wrap">{chunk.text.slice(strip.start, strip.end)}</span>
                </li>
              ))}
            </ol>
          </motion.li>
        ))}
      </ol>
      <p className="mt-3 flex items-center gap-2 text-[13px] text-mute">
        <span className="inline-block h-[2px] w-6 bg-chunk" aria-hidden="true" />
        เส้นคือรอยตัด · s1, s2 คือลำดับ strip ใน chunk นั้น
      </p>
    </div>
  )
}
