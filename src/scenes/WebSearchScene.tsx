import { motion } from 'motion/react'
import { TypeIcon, TypeTag } from '../components/badges'
import { useTempo, type SceneProps } from './motion'

// The pages a web search returned for its query, in paragraphs. Split, the paragraphs are the strips CRAG's evaluator
// scores next; otherwise each page goes on whole. Every site here is fictional.
export function WebSearchScene({ payload, animate, speed }: SceneProps<'web-search'>) {
  const { fade, move, secs } = useTempo(animate, speed)
  const paragraphs = payload.pages.reduce((n, p) => n + p.paragraphs.length, 0)

  return (
    <div className="space-y-3">
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px]">
        <TypeTag type="query">คำค้น</TypeTag>
        <span className="font-medium">{payload.query}</span>
      </p>
      <p className="text-[14px] text-mute">
        ได้ {payload.pages.length} หน้า{payload.split ? ` แบ่งตามย่อหน้าได้ ${paragraphs} strips` : ' ใช้ทั้งหน้า'} · ผลค้นเว็บในเว็บนี้เขียนเตรียมไว้ ทุกเว็บไซต์และชื่อเป็นของสมมติ
      </p>
      <ol className="space-y-3">
        {payload.pages.map((page, i) => (
          <motion.li
            key={page.id}
            initial={fade ? { opacity: 0, y: move ? 10 : 0 } : false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: secs(0.3 + i * 0.5), duration: secs(0.4) }}
            data-page={page.id}
            className="rounded-md border border-line border-l-4 border-l-external bg-white"
          >
            <div className="flex flex-wrap items-baseline gap-x-3 border-b border-line px-3 py-1 text-[13px]">
              <span className="inline-flex items-center gap-1 font-semibold text-external">
                <TypeIcon type="external" />
                {page.site}
              </span>
              <span className="font-semibold text-ink">{page.title}</span>
            </div>
            <ol className="space-y-1.5 px-3 py-2">
              {page.paragraphs.map((p, j) => (
                <li key={p.id} data-strip={p.id} className={`text-[15px] leading-[1.75] ${payload.split ? 'grid grid-cols-[1.75rem_minmax(0,1fr)]' : ''}`}>
                  {payload.split && <span className="pt-[3px] text-[11px] font-semibold text-mute">s{j + 1}</span>}
                  <span>{p.text}</span>
                </li>
              ))}
            </ol>
          </motion.li>
        ))}
      </ol>
    </div>
  )
}
