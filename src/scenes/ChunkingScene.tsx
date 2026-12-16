import { motion } from 'motion/react'
import { TypeTag } from '../components/badges'
import { chunkLayoutId, formatInt, useTempo, type SceneProps } from './motion'

// One document cut into chunks. Each card is the real text between two cut points; the tinted start of a card is
// the overlap it shares with the card before it.
export function ChunkingScene({ payload, animate, speed }: SceneProps<'chunking'>) {
  const { fade, move, secs } = useTempo(animate, speed)
  const { doc, chunks } = payload
  const layout = { duration: animate ? secs(0.4) : 0 }

  return (
    <div>
      <dl className="mb-4 flex flex-wrap gap-x-8 gap-y-1 text-[15px]">
        <div>
          <dt className="inline text-mute">ขนาด {payload.chunkSize}: </dt>
          <dd className="inline">
            ไม่เกินราว {formatInt(payload.target)} ตัวอักษร ซ้อนกันราว {formatInt(payload.overlap)} ตัวอักษร ตัดที่ช่องว่างเท่านั้น
          </dd>
        </div>
        <div>
          <dt className="inline text-mute">ตัวอย่าง: </dt>
          <dd className="inline">
            {doc.title} ({formatInt(doc.text.length)} ตัวอักษร) ได้ {chunks.length} chunks จากทั้งคลัง {payload.totalChunks} chunks ใน{' '}
            {payload.totalDocs} เอกสาร
          </dd>
        </div>
      </dl>
      <ol className="space-y-3">
        {chunks.map((chunk, i) => {
          const prevEnd = chunks[i - 1]?.end ?? chunk.start
          const shared = Math.max(0, prevEnd - chunk.start)
          const text = doc.text.slice(chunk.start, chunk.end)
          return (
            <motion.li
              key={chunk.id}
              layoutId={chunkLayoutId(chunk.id)}
              layout="position"
              transition={{ layout, delay: secs(i * 0.5), duration: secs(0.35) }}
              initial={fade ? { opacity: 0, y: move ? 12 : 0 } : false}
              animate={{ opacity: 1, y: 0 }}
              data-chunk={chunk.id}
              className="rounded-md border border-line border-l-4 border-l-chunk bg-white"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-line px-3 py-1 text-[13px] text-mute">
                <TypeTag type="chunk">chunk {i + 1}</TypeTag>
                <span className="tabular-nums">
                  ตัดที่ตัวอักษร {formatInt(chunk.start)}–{formatInt(chunk.end)} · ยาว {formatInt(chunk.end - chunk.start)}
                  {shared > 0 && ` · ซ้อนกับ chunk ${i} อยู่ ${formatInt(shared)} ตัวอักษร`}
                </span>
              </div>
              <p className="whitespace-pre-wrap px-3 py-2 text-[15px] leading-[1.75]">
                {shared > 0 && (
                  <mark className="rounded-sm bg-[#d8efec] text-ink" title="ส่วนที่ซ้อนกับ chunk ก่อนหน้า">
                    {text.slice(0, shared)}
                  </mark>
                )}
                {text.slice(shared)}
              </p>
            </motion.li>
          )
        })}
      </ol>
      <p className="mt-3 flex items-center gap-2 text-[13px] text-mute">
        <span className="inline-block h-3 w-6 rounded-sm bg-[#d8efec]" aria-hidden="true" />
        พื้นสีเขียวอ่อน = ข้อความที่ซ้อนกับ chunk ก่อนหน้า
      </p>
    </div>
  )
}
