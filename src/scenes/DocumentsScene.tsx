import { motion } from 'motion/react'
import { formatInt, useTempo, type SceneProps } from './motion'

// The corpus as it is loaded: one row per document, its length drawn to scale.
export function DocumentsScene({ payload, animate, speed }: SceneProps<'documents'>) {
  const { fade, secs } = useTempo(animate, speed)
  const longest = Math.max(...payload.docs.map((d) => d.chars))
  const total = payload.docs.reduce((sum, d) => sum + d.chars, 0)

  return (
    <div>
      <p className="mb-3 text-[15px] text-mute">
        {payload.docs.length} เอกสาร รวม {formatInt(total)} ตัวอักษร ความยาวแท่งเทียบกับเอกสารที่ยาวที่สุด ({formatInt(longest)} ตัวอักษร)
      </p>
      <ol className="border-t-[1.5px] border-ink">
        {payload.docs.map((doc, i) => (
          <motion.li
            key={doc.id}
            initial={fade ? { opacity: 0 } : false}
            animate={{ opacity: 1 }}
            transition={{ delay: secs(i * 0.12), duration: secs(0.3) }}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-b border-line py-1.5 md:grid-cols-[minmax(0,300px)_1fr_120px]"
          >
            <span className="min-w-0 truncate text-[15px]">{doc.title}</span>
            <span className="col-span-2 row-start-2 h-2 rounded-sm bg-faint md:col-span-1 md:row-start-auto">
              <span className="block h-full rounded-sm bg-[#9aa3b5]" style={{ width: `${(doc.chars / longest) * 100}%` }} />
            </span>
            <span className="text-right text-[14px] tabular-nums text-mute md:row-start-auto">{formatInt(doc.chars)} ตัวอักษร</span>
          </motion.li>
        ))}
      </ol>
    </div>
  )
}
