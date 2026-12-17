import { motion } from 'motion/react'
import { TypeTag } from '../components/badges'
import { useTempo, type SceneProps } from './motion'
import { TermChip } from './TermChip'

// One chunk before and after word segmentation: the text as written, then the terms BM25 will count, each with
// the number of chunks in the corpus that hold it.
export function TokensScene({ payload, animate, speed }: SceneProps<'tokens'>) {
  const { fade, secs } = useTempo(animate, speed)
  const { chunk } = payload
  const codes = chunk.terms.filter((t) => t.code).map((t) => t.text)

  return (
    <div className="space-y-4">
      <div>
        <p className="mb-1 flex flex-wrap items-baseline gap-x-2 text-[13px] text-mute">
          <TypeTag type="chunk">ข้อความเดิม</TypeTag>
          <span className="font-semibold text-ink">{chunk.docTitle}</span>
          <span>{chunk.id}</span>
        </p>
        <p className="rounded-md border border-line border-l-4 border-l-chunk bg-white px-3 py-2 text-[15px] leading-[1.75] whitespace-pre-wrap">
          {chunk.text}
        </p>
      </div>
      <div>
        <p className="mb-1.5 flex flex-wrap items-baseline gap-x-3 text-[13px] text-mute">
          <TypeTag type="chunk">คำที่ BM25 นับ</TypeTag>
          <span>
            {chunk.terms.length} คำ ตัดด้วย {payload.tokenizer} ไว้ล่วงหน้า ตัด stopwords ออก · ตัวเลขข้างคำ = df จำนวน chunk ที่มีคำนั้น
          </span>
        </p>
        <ol className="flex flex-wrap gap-1.5" data-testid="chunk-terms">
          {chunk.terms.map((term, i) => (
            <motion.li
              key={i}
              initial={fade ? { opacity: 0 } : false}
              animate={{ opacity: 1 }}
              transition={{ delay: secs(Math.min(i, 60) * 0.03), duration: secs(0.2) }}
            >
              <TermChip term={term} detail={String(term.df)} tone="chunk" />
            </motion.li>
          ))}
        </ol>
      </div>
      <p className="text-[14px]">
        {codes.length > 0 ? (
          <>
            รหัส <span className="font-mono font-semibold">{[...new Set(codes)].join(', ')}</span> ถูกกันไว้เป็นคำเดียวก่อนตัดคำ BM25 จึงจับคู่รหัสได้ทั้งตัว
          </>
        ) : (
          'chunk นี้ไม่มีรหัสสินค้าหรือรหัสข้อผิดพลาด'
        )}
      </p>
      <p className="text-[13px] text-mute">
        ทั้งคลัง {payload.totalChunks} chunks มีคำไม่ซ้ำกัน {payload.vocabulary} คำ ดัชนี BM25 เก็บว่าแต่ละคำอยู่ใน chunk ไหนกี่ครั้ง
      </p>
    </div>
  )
}
