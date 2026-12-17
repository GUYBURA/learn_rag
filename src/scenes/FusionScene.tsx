import { motion } from 'motion/react'
import { Fragment } from 'react'
import { TypeIcon, TypeTag } from '../components/badges'
import type { FusionList } from '../engine/types'
import { chunkLayoutId, formatScore, useTempo, type SceneProps } from './motion'

const rrfScore = (n: number) => n.toFixed(5)

function range(list: FusionList): string {
  const scores = list.rows.map((r) => r.score)
  if (scores.length === 0) return 'ไม่มีผล'
  return `${formatScore(Math.min(...scores))} ถึง ${formatScore(Math.max(...scores))}`
}

// Each input list as it arrived, rank first, with the raw score small beside it: the score RRF ignores.
function SourceList({ list, fusedRank }: { list: FusionList; fusedRank: ReadonlyMap<string, number> }) {
  return (
    <section className="min-w-0" aria-label={`ลิสต์ ${list.name}`}>
      <h3 className="mb-1 flex items-center gap-1.5 text-[14px] font-semibold">
        <TypeIcon type="score" />
        {list.name}
        <span className="font-normal text-mute">อันดับ 1–{list.rows.length}</span>
      </h3>
      <ol className="border-t-[1.5px] border-ink">
        {list.rows.map((row) => (
          <li key={row.id} className="grid grid-cols-[1.75rem_minmax(0,1fr)_auto] gap-x-1 border-b border-line py-1 text-[13px] leading-[1.5]">
            <span className="font-semibold tabular-nums">#{row.rank}</span>
            <span className="min-w-0">
              <span className="block truncate">{row.docTitle}</span>
              <span className="block truncate text-[12px] text-mute">
                {list.metric} {formatScore(row.score)} · {row.id}
              </span>
            </span>
            <span className="text-[12px] whitespace-nowrap text-mute tabular-nums">
              <span aria-hidden="true">→ </span>
              <span className="sr-only">ในลิสต์รวมอยู่อันดับ </span>#{fusedRank.get(row.id)}
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}

// Reciprocal Rank Fusion with every term filled in: each chunk's rank in each list becomes 1/(k + rank), a list
// that did not return the chunk adds 0, and the sum orders the merged list.
export function FusionScene({ payload, animate, speed }: SceneProps<'fusion'>) {
  const { fade, secs } = useTempo(animate, speed)
  const { k, lists, rows } = payload
  const fusedRank = new Map(rows.map((r) => [r.id, r.rank]))

  return (
    <div className="space-y-4">
      <div className="rounded-md bg-faint px-3 py-2 text-[14px]" data-testid="scales">
        <p className="font-semibold">RRF ใช้อันดับ ไม่ใช้คะแนน เพราะคะแนนของสองลิสต์อยู่คนละสเกล</p>
        <ul className="mt-0.5 text-mute">
          {lists.map((list) => (
            <li key={list.name}>
              {list.name === list.metric ? list.name : `${list.name} (${list.metric})`} ในลิสต์นี้: {range(list)}
            </li>
          ))}
        </ul>
        <p className="mt-0.5">
          ถ้าเอาคะแนนมาบวกกันตรง ๆ ลิสต์ที่ตัวเลขช่วงกว้างกว่าจะตัดสินลำดับแทบทั้งหมด ใน RRF อันดับ 1 ของทุกลิสต์มีค่าเท่ากันคือ 1/(k+1)
        </p>
      </div>

      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px]">
        <TypeTag type="score">RRF</TypeTag>
        <span className="font-mono text-[14px]">score(d) = Σ 1 / (k + rank(d))</span>
        <span className="text-[14px] text-mute">k = {k} · rank เริ่มที่ 1 · ลิสต์ที่ไม่มี chunk นั้นให้ 0</span>
      </p>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="grid grid-cols-2 gap-3">
          {lists.map((list) => (
            <SourceList key={list.name} list={list} fusedRank={fusedRank} />
          ))}
        </div>

        <section className="min-w-0" aria-label="ลิสต์ที่รวมแล้ว">
          <h3 className="mb-1 flex items-center gap-1.5 text-[14px] font-semibold">
            <TypeIcon type="score" />
            รวมด้วย RRF
            <span className="font-normal text-mute">{rows.length} chunks ไม่ซ้ำ</span>
          </h3>
          <ol className="border-t-[1.5px] border-ink" data-testid="fused">
            {rows.map((row, i) => (
              // The merged list fills in from the top, each chunk with its sum. Rows keep their layoutId so the next
              // step can move them, but they do not fly in: a chunk only one list found did not come from the other.
              <motion.li
                key={row.id}
                layoutId={chunkLayoutId(row.id)}
                layout="position"
                transition={{ layout: { duration: 0 }, opacity: { delay: secs(0.3 + i * 0.2), duration: secs(0.3) } }}
                initial={fade ? { opacity: 0 } : false}
                animate={{ opacity: 1 }}
                data-chunk={row.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 border-b border-line py-1.5"
              >
                <span className="min-w-0 truncate text-[14px]">
                  {row.rank}. {row.docTitle} <span className="text-[12px] text-mute">{row.id}</span>
                </span>
                <span className="text-right text-[15px] font-semibold tabular-nums">
                  <span className="sr-only">คะแนน RRF </span>
                  {rrfScore(row.score)}
                </span>
                <p className="col-span-2 font-mono text-[13px] leading-[1.7] tabular-nums" data-testid="formula">
                  {lists.map((list, l) => {
                    const r = row.ranks[l] ?? null
                    return (
                      <Fragment key={list.name}>
                        {l > 0 && ' + '}
                        <span className={`whitespace-nowrap ${r === null ? 'text-mute' : ''}`} data-list={list.name}>
                          <span className="font-sans text-[12px] font-semibold">{list.name}</span>{' '}
                          {r === null ? (
                            <>
                              <span className="font-sans text-[12px]">ไม่อยู่ใน {list.rows.length} อันดับ</span> 0
                            </>
                          ) : (
                            `#${r} 1/(${k}+${r}) = ${rrfScore(1 / (k + r))}`
                          )}
                        </span>
                      </Fragment>
                    )
                  })}{' '}
                  <span className="whitespace-nowrap font-semibold">= {rrfScore(row.score)}</span>
                </p>
              </motion.li>
            ))}
          </ol>
          <p className="mt-2 text-[13px] text-mute">ตัวเลขปัดเป็นทศนิยม 5 ตำแหน่ง ผลรวมจึงอาจต่างจากการบวกตัวเลขที่ปัดแล้วได้ในหลักสุดท้าย</p>
        </section>
      </div>
    </div>
  )
}
