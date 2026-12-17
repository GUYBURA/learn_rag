import { motion } from 'motion/react'
import type { ReactNode } from 'react'
import { TypeIcon, TypeTag } from '../components/badges'
import { AT_LEVEL } from '../content/th/levels'
import type { GraphEdge, GraphNode, Point } from '../engine/types'
import { chunkLayoutId, formatInt, formatScore, useTempo, type SceneProps } from './motion'

// Graph RAG's scenes. The graph is drawn at the positions tools/ laid it out with a fixed seed; nothing is laid out
// here. Each entity keeps one layoutId from extraction to the walk, so it stays one object for the whole trace.

const W = 640
const PAD = 26
const COLORS = { llm: '#a21caf', query: '#c2410c', idle: '#c3c9d4', edge: '#d5dae2' }
// Community tints: a grouping, not a data type, so they only fill the area behind the nodes, always with a number.
const TINTS = ['#dbeafe', '#fde68a', '#bbf7d0', '#fbcfe8', '#e9d5ff', '#fed7aa', '#a5f3fc', '#fecaca', '#d9f99d', '#e5e7eb', '#c7d2fe', '#f5d0fe']
const tint = (i: number) => TINTS[i % TINTS.length] as string

const entityLayoutId = (id: string) => `entity:${id}`
const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`)
const radius = (degree: number) => 3.5 + Math.sqrt(degree) * 1.3

// The layout from tools/, scaled into a frame W wide, keeping its aspect.
function frameOf(nodes: readonly GraphNode[]) {
  const xs = nodes.map((n) => n.xy[0])
  const ys = nodes.map((n) => n.xy[1])
  const [minX, minY] = [Math.min(...xs), Math.min(...ys)]
  const scale = (W - 2 * PAD) / (Math.max(...xs) - minX || 1)
  const h = Math.round(2 * PAD + (Math.max(...ys) - minY) * scale)
  const at = ([x, y]: Point) => [PAD + (x - minX) * scale, PAD + (y - minY) * scale] as const
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const pos = (id: string) => at(byId.get(id)?.xy ?? [minX, minY])
  return { h, at, pos, name: (id: string) => byId.get(id)?.name ?? id }
}
type Frame = ReturnType<typeof frameOf>

function GraphFrame({ frame, label, svg, children }: { frame: Frame; label: string; svg: ReactNode; children: ReactNode }) {
  return (
    <div role="img" aria-label={label} className="relative w-full rounded-md border border-line bg-faint" style={{ aspectRatio: `${W} / ${frame.h}` }}>
      <svg viewBox={`0 0 ${W} ${frame.h}`} className="absolute inset-0 h-full w-full" aria-hidden="true">
        {svg}
      </svg>
      {children}
    </div>
  )
}

type NodeLook = {
  r: number
  fill: string
  ring?: string // an outline, for a seed of the walk
  label?: 'always' | 'wide' // wide: only where the frame has room for it
}

// One entity at its fixed position. `dot` animates the look; the wrapper keeps the layoutId.
function EntityNode({
  node,
  frame,
  look,
  layout,
  dot,
}: {
  node: GraphNode
  frame: Frame
  look: NodeLook
  layout: { duration: number }
  dot?: { initial: false | Record<string, number | string>; delay: number; duration: number }
}) {
  const [x, y] = frame.at(node.xy)
  return (
    <motion.div
      layoutId={entityLayoutId(node.id)}
      layout="position"
      transition={{ layout }}
      className="absolute size-0"
      style={{ left: `${(x / W) * 100}%`, top: `${(y / frame.h) * 100}%` }}
      data-entity={node.id}
      title={`${node.name} · ${node.type}`}
    >
      <motion.span
        className="absolute block rounded-full border-2 border-white"
        style={{ width: look.r * 2, height: look.r * 2, left: -look.r, top: -look.r, boxShadow: look.ring ? `0 0 0 2.5px ${look.ring}` : undefined }}
        initial={dot?.initial ?? false}
        animate={{ opacity: 1, scale: 1, backgroundColor: look.fill }}
        transition={{ delay: dot?.delay ?? 0, duration: dot?.duration ?? 0 }}
      />
      {look.label && (
        <motion.span
          className={`absolute top-[-0.8em] z-10 text-[12px] leading-[1.6] font-medium whitespace-nowrap text-ink [text-shadow:0_0_3px_#fff,0_0_3px_#fff,0_0_3px_#fff] ${look.label === 'wide' ? 'hidden sm:block' : 'block'}`}
          style={x > W * 0.72 ? { right: look.r + 3 } : { left: look.r + 3 }}
          initial={dot?.initial && 'opacity' in dot.initial ? { opacity: 0 } : false}
          animate={{ opacity: 1 }}
          transition={{ delay: dot?.delay ?? 0, duration: dot?.duration ?? 0 }}
        >
          {node.name}
        </motion.span>
      )}
    </motion.div>
  )
}

// Entities with this many edges are named on the drawing (the busiest even at 360px); the rest by tooltip and the lists
const HUB = { wide: 5, always: 11 }

function EdgeLines({ edges, frame, width }: { edges: readonly GraphEdge[]; frame: Frame; width: (e: GraphEdge) => number }) {
  return edges.map((e) => {
    const [x1, y1] = frame.pos(e.source)
    const [x2, y2] = frame.pos(e.target)
    return <line key={pairKey(e.source, e.target)} x1={x1} y1={y1} x2={x2} y2={y2} stroke={COLORS.edge} strokeWidth={width(e)} strokeLinecap="round" />
  })
}

const Note = ({ children }: { children: ReactNode }) => <p className="text-[13px] text-mute">{children}</p>

// extract: an LLM reads every M chunk and writes the relations it finds, so the graph grows chunk by chunk.
// merge: an entity named in many chunks is one node, and relations between one pair are one edge with a weight.
export function GraphBuildScene({ payload, animate, speed }: SceneProps<'graph-build'>) {
  const { fade, move, secs } = useTempo(animate, speed)
  const merge = payload.stage === 'merge'
  const frame = frameOf(payload.nodes)
  const layout = { duration: animate ? secs(0.5) : 0 }
  const order = new Map(payload.chunks.map((c, i) => [c.id, i]))
  // The first chunk whose extraction names each entity and each pair, and every chunk that names an entity.
  const first = new Map<string, number>()
  const chunksOf = new Map<string, Set<string>>()
  const seen = (key: string, i: number) => first.set(key, Math.min(first.get(key) ?? i, i))
  for (const r of payload.relations) {
    const i = order.get(r.chunkId) ?? 0
    for (const id of [r.source, r.target]) {
      seen(id, i)
      chunksOf.set(id, (chunksOf.get(id) ?? new Set()).add(r.chunkId))
    }
    seen(pairKey(r.source, r.target), i)
  }
  const mentions = [...chunksOf.values()].reduce((n, s) => n + s.size, 0)
  const byChunk = payload.chunks.map((c) => ({ ...c, relations: payload.relations.filter((r) => r.chunkId === c.id) }))
  const empty = byChunk.filter((c) => c.relations.length === 0).length
  // At 1x the reading takes about 4.5 s: one chunk every 0.1 s, after the chunks arrive.
  const at = (i: number) => secs(0.6 + i * 0.1)
  const enter = (key: string) => (fade && !merge ? { initial: { opacity: 0 }, delay: at(first.get(key) ?? 0), duration: secs(0.2) } : null)
  const edgeWidth = (e: GraphEdge) => (merge ? 1.5 + (e.weight - 1) * 2.5 : 1.5)
  const multi = [...chunksOf.entries()].filter(([, s]) => s.size > 1).sort((a, b) => b[1].size - a[1].size)
  const weighted = payload.edges.filter((e) => e.weight > 1)

  return (
    <div className="grid gap-x-8 gap-y-4 lg:grid-cols-[minmax(0,620px)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-2">
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-mute">
          <TypeTag type="llm">entity {payload.nodes.length}</TypeTag>
          <span>
            {merge
              ? `ขนาดจุด = จำนวน edges ของ entity (degree) · ความหนาของ edge = จำนวน relation ของคู่นั้น (weight)`
              : `เส้น = relation ที่ LLM เขียน · จุด = entity`}
          </span>
        </p>
        <GraphFrame
          frame={frame}
          label={`กราฟ ${payload.nodes.length} entities และ ${payload.edges.length} edges`}
          svg={payload.edges.map((e) => {
            const [x1, y1] = frame.pos(e.source)
            const [x2, y2] = frame.pos(e.target)
            const appear = enter(pairKey(e.source, e.target))
            return (
              <motion.line
                key={pairKey(e.source, e.target)}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={merge && e.weight > 1 ? COLORS.llm : COLORS.edge}
                strokeLinecap="round"
                initial={appear ? { opacity: 0 } : merge && move ? { strokeWidth: 1.5 } : false}
                animate={{ opacity: 1, strokeWidth: edgeWidth(e) }}
                transition={{ delay: appear?.delay ?? secs(0.3), duration: appear?.duration ?? secs(0.6) }}
              />
            )
          })}
        >
          {payload.nodes.map((n) => {
            const r = merge ? radius(n.degree) : 5
            const appear = enter(n.id)
            return (
              <EntityNode
                key={n.id}
                node={n}
                frame={frame}
                layout={layout}
                look={{ r, fill: COLORS.llm, ...(n.degree >= HUB.wide && { label: n.degree >= HUB.always ? ('always' as const) : ('wide' as const) }) }}
                {...(appear
                  ? { dot: appear }
                  : merge && move && { dot: { initial: { scale: 5 / r }, delay: secs(0.3), duration: secs(0.6) } })}
              />
            )
          })}
        </GraphFrame>
        <Note>ตำแหน่งจุดคำนวณไว้ล่วงหน้าใน tools/ ด้วย seed คงที่ เบราว์เซอร์ไม่ได้จัดวางเอง ระยะบนจอไม่ได้มีความหมาย ดูที่ edges</Note>
      </div>

      <div className="min-w-0 space-y-3">
        {!merge && (
          <section aria-label="chunk ที่ LLM อ่าน">
            <p className="mb-1.5 flex flex-wrap items-center gap-x-3 text-[14px]">
              <TypeTag type="chunk">{payload.chunks.length} chunks</TypeTag>
              <span>
                LLM อ่านทีละ chunk: เรียก LLM {payload.llmCalls} ครั้ง ได้ {payload.relations.length} relations
              </span>
            </p>
            <ol className="flex flex-wrap gap-[3px]" data-testid="extract-chunks">
              {payload.chunks.map((c, i) => (
                <motion.li
                  key={c.id}
                  transition={{ delay: at(i), duration: secs(0.15) }}
                  initial={fade ? { opacity: 0.25 } : false}
                  animate={{ opacity: 1 }}
                  title={`${c.id} · ${c.docTitle}`}
                  className="size-3 rounded-[2px] bg-chunk"
                  data-chunk={c.id}
                />
              ))}
            </ol>
          </section>
        )}
        {merge ? (
          <>
            <p className="text-[15px]" data-testid="merge-summary">
              พบ entity {formatInt(mentions)} ครั้งใน chunk ต่าง ๆ รวมเหลือ {payload.nodes.length} nodes · {payload.relations.length} relations
              รวมเหลือ {payload.edges.length} edges
            </p>
            <section aria-label="entity ที่พบในหลาย chunk">
              <h3 className="mb-1 text-[14px] font-semibold">entity ที่พบในหลาย chunk กลายเป็น node เดียว</h3>
              <ul className="max-h-[16rem] space-y-0.5 overflow-y-auto text-[14px]" tabIndex={0}>
                {multi.map(([id, chunks]) => (
                  <li key={id} className="flex justify-between gap-3 border-b border-line py-0.5">
                    <span className="truncate">{frame.name(id)}</span>
                    <span className="shrink-0 text-mute tabular-nums">พบใน {chunks.size} chunks</span>
                  </li>
                ))}
              </ul>
            </section>
            <section aria-label="คู่ที่มีหลาย relation">
              <h3 className="mb-1 text-[14px] font-semibold">คู่ที่มีหลาย relation กลายเป็น edge เดียวที่หนาขึ้น</h3>
              <ul className="space-y-0.5 text-[14px]">
                {weighted.map((e) => (
                  <li key={pairKey(e.source, e.target)} className="flex justify-between gap-3 border-b border-line py-0.5">
                    <span className="truncate">
                      {frame.name(e.source)} — {frame.name(e.target)}
                    </span>
                    <span className="shrink-0 text-mute tabular-nums">weight {e.weight}</span>
                  </li>
                ))}
              </ul>
            </section>
          </>
        ) : (
          <section aria-label="relation ที่ LLM สกัดจากแต่ละ chunk">
            <ol className="max-h-[30rem] space-y-2 overflow-y-auto pr-1" tabIndex={0} data-testid="relations">
              {byChunk
                .filter((c) => c.relations.length > 0)
                .map((c) => (
                  <motion.li
                    key={c.id}
                    initial={fade ? { opacity: 0 } : false}
                    animate={{ opacity: 1 }}
                    transition={{ delay: at(order.get(c.id) ?? 0), duration: secs(0.2) }}
                    className="border-b border-line pb-1.5"
                  >
                    <p className="flex flex-wrap items-baseline gap-x-2 text-[13px] text-mute">
                      <TypeIcon type="chunk" className="inline align-[-1px]" />
                      <span className="font-semibold text-ink">{c.docTitle}</span>
                      <span>{c.id}</span>
                    </p>
                    <ul className="space-y-0.5">
                      {c.relations.map((r) => (
                        <li key={r.id} className="text-[14px] leading-[1.6]">
                          <span className="font-medium">
                            {frame.name(r.source)} → {frame.name(r.target)}
                          </span>
                          : {r.label} <span className="text-mute">«{r.quote}»</span>
                        </li>
                      ))}
                    </ul>
                  </motion.li>
                ))}
            </ol>
            {empty > 0 && <Note>อีก {empty} chunks LLM อ่านแล้วไม่พบ relation แต่ก็ยังนับเป็นการเรียก LLM</Note>}
            <Note>การสกัดในเว็บนี้เขียนเตรียมไว้แทน LLM ทุก relation อ้างข้อความจริงในเอกสาร («…»)</Note>
          </section>
        )}
      </div>
    </div>
  )
}

// The convex hull of a community's members (Andrew's monotone chain), drawn with a wide round stroke as its padding.
function hullPath(points: readonly (readonly [number, number])[]): string {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  if (pts.length < 3) return pts.length === 0 ? '' : `M${pts.map((p) => p.join(' ')).join('L')}L${(pts.at(-1) as readonly number[]).join(' ')}`
  const cross = (o: readonly number[], a: readonly number[], b: readonly number[]) =>
    ((a[0] as number) - (o[0] as number)) * ((b[1] as number) - (o[1] as number)) - ((a[1] as number) - (o[1] as number)) * ((b[0] as number) - (o[0] as number))
  const half = (list: typeof pts) => {
    const out: (readonly [number, number])[] = []
    for (const p of list) {
      while (out.length >= 2 && cross(out[out.length - 2] as readonly number[], out[out.length - 1] as readonly number[], p) <= 0) out.pop()
      out.push(p)
    }
    return out.slice(0, -1)
  }
  const hull = [...half(pts), ...half([...pts].reverse())]
  return `M${hull.map((p) => p.join(' ')).join('L')}Z`
}

const sum = (ns: readonly number[]) => ns.reduce((a, b) => a + b, 0)

// One mark per indexing LLM call, against the pipeline it is compared with.
function IndexingCost({ extract, reports, baseline, fadeReports }: { extract: number; reports: number; baseline: { label: string; llmCalls: number }; fadeReports: { delay: number; duration: number } | null }) {
  const marks = (n: number, from: number) =>
    Array.from({ length: n }, (_, i) => (
      <motion.span
        key={from + i}
        initial={fadeReports && from > 0 ? { opacity: 0 } : false}
        animate={{ opacity: 1 }}
        transition={{ delay: (fadeReports?.delay ?? 0) + i * 0.08, duration: fadeReports?.duration ?? 0 }}
      >
        <TypeIcon type="llm" />
      </motion.span>
    ))
  return (
    <section aria-label="ต้นทุนตอน indexing" className="rounded-md border border-line px-3 py-2" data-testid="indexing-cost">
      <h3 className="text-[14px] font-semibold">
        เรียก LLM ตอน indexing: สกัด {extract} + เขียน report {reports} = {extract + reports} ครั้ง
      </h3>
      <p className="mt-1 flex flex-wrap items-center gap-[3px]" aria-hidden="true">
        {marks(extract, 0)}
        {marks(reports, extract)}
      </p>
      <p className="mt-1 text-[14px]">
        {baseline.label} สร้างดัชนีด้วยการ embed อย่างเดียว เรียก LLM {baseline.llmCalls} ครั้ง
      </p>
    </section>
  )
}

// detect: Leiden splits the graph into communities at one level. report: an LLM writes one report per community,
// which completes the cost of indexing.
export function GraphCommunitiesScene({ payload, animate, speed }: SceneProps<'graph-communities'>) {
  const { fade, secs } = useTempo(animate, speed)
  const frame = frameOf(payload.nodes)
  const layout = { duration: animate ? secs(0.5) : 0 }
  const report = payload.stage === 'report'
  const hullAt = (i: number) => secs(0.3 + i * 0.25)
  const reportAt = (i: number) => secs(0.3 + i * 0.3)
  const groups = payload.communities.map((c, i) => {
    const points = c.members.map(frame.pos)
    const centre = [sum(points.map((p) => p[0])) / points.length, sum(points.map((p) => p[1])) / points.length] as const
    return { ...c, n: i + 1, color: tint(i), path: hullPath(points), centre }
  })

  return (
    <div className="grid gap-x-8 gap-y-4 lg:grid-cols-[minmax(0,620px)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-2">
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-mute">
          <TypeTag type="llm">entity {payload.nodes.length}</TypeTag>
          <span>
            Leiden {AT_LEVEL[payload.level] ?? payload.level} (resolution {payload.resolution}) แบ่งได้ {payload.communities.length} communities · พื้นสี = community
            พร้อมหมายเลข
          </span>
        </p>
        <GraphFrame
          frame={frame}
          label={`กราฟแบ่งเป็น ${payload.communities.length} communities`}
          svg={
            <>
              <g opacity={0.75}>
                {groups.map((g, i) => (
                  <motion.path
                    key={g.id}
                    d={g.path}
                    fill={g.color}
                    stroke={g.color}
                    strokeWidth={30}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    initial={fade && !report ? { opacity: 0 } : false}
                    animate={{ opacity: 1 }}
                    transition={{ delay: hullAt(i), duration: secs(0.3) }}
                  />
                ))}
              </g>
              <EdgeLines edges={payload.edges} frame={frame} width={(e) => 1.5 + (e.weight - 1) * 2.5} />
            </>
          }
        >
          {payload.nodes.map((n) => (
            <EntityNode key={n.id} node={n} frame={frame} layout={layout} look={{ r: radius(n.degree), fill: COLORS.llm }} />
          ))}
          {groups.map((g, i) => (
            <motion.span
              key={g.id}
              aria-hidden="true"
              className="absolute flex size-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-ink/40 text-[11px] font-semibold text-ink"
              style={{ left: `${(g.centre[0] / W) * 100}%`, top: `${(g.centre[1] / frame.h) * 100}%`, backgroundColor: g.color }}
              initial={fade && !report ? { opacity: 0 } : false}
              animate={{ opacity: 1 }}
              transition={{ delay: hullAt(i), duration: secs(0.3) }}
            >
              {g.n}
            </motion.span>
          ))}
        </GraphFrame>
        <Note>ตำแหน่งจุดคงที่จาก tools/ ส่วน community มาจาก Leiden ที่คำนวณไว้ล่วงหน้า ไม่ได้ดูจากระยะบนจอ</Note>
      </div>

      <div className="min-w-0 space-y-3">
        <IndexingCost
          extract={payload.llmCalls.extract}
          reports={payload.llmCalls.reports}
          baseline={payload.baseline}
          fadeReports={fade && report ? { delay: reportAt(groups.length), duration: secs(0.2) } : null}
        />
        {report && <Note>report ในเว็บนี้เขียนเตรียมไว้แทน LLM หนึ่ง report ต่อหนึ่ง community</Note>}
        <ol className="max-h-[34rem] space-y-2 overflow-y-auto pr-1" tabIndex={0} aria-label="community" data-testid="communities">
          {groups.map((g, i) => (
            <motion.li
              key={g.id}
              initial={fade && report ? { opacity: 0 } : false}
              animate={{ opacity: 1 }}
              transition={{ delay: reportAt(i), duration: secs(0.3) }}
              data-community={g.id}
              className={`rounded-md border border-line bg-white px-3 py-1.5 ${report ? 'border-l-4 border-l-llm' : ''}`}
            >
              <p className="flex flex-wrap items-baseline gap-x-2 text-[14px]">
                <span className="inline-flex size-5 shrink-0 items-center justify-center self-center rounded-full border border-ink/40 text-[11px] font-semibold" style={{ backgroundColor: g.color }}>
                  {g.n}
                </span>
                {g.report ? <span className="font-semibold">{g.report.title}</span> : <span className="font-semibold">{g.members.length} entities</span>}
              </p>
              {g.report ? (
                <p className="text-[15px] leading-[1.75]">{g.report.text}</p>
              ) : (
                <p className="text-[14px] text-mute">{g.members.map(frame.name).join(', ')}</p>
              )}
            </motion.li>
          ))}
        </ol>
      </div>
    </div>
  )
}

// Local search: from the entities nearest the question, out along their relations, to the communities and the
// chunks around them. Only the walk moves: seeds first, then each relation in the order it fills the context.
export function GraphWalkScene({ payload, animate, speed }: SceneProps<'graph-walk'>) {
  const { fade, secs } = useTempo(animate, speed)
  const frame = frameOf(payload.nodes)
  const layout = { duration: animate ? secs(0.5) : 0 }
  const seeds = new Set(payload.seeds)
  const step = Math.min(0.2, 2.4 / Math.max(payload.relations.length, 1))
  const relAt = (i: number) => secs(0.9 + i * step)
  const listsAt = relAt(payload.relations.length)
  // When each entity outside the seeds is reached: with the first relation that touches it.
  const reached = new Map<string, number>()
  payload.relations.forEach((r, i) => {
    for (const id of [r.source, r.target]) if (!seeds.has(id) && !reached.has(id)) reached.set(id, i)
  })
  const appear = (delay: number) => (fade ? { initial: { opacity: 0.3, backgroundColor: COLORS.idle }, delay, duration: secs(0.3) } : undefined)
  const linkNote = (n: number | null) => (n === null ? 'ระหว่าง entity ตั้งต้นสองตัว' : `ปลายอีกด้านเชื่อม entity ตั้งต้น ${n} ตัว`)

  return (
    <div className="grid gap-x-8 gap-y-4 lg:grid-cols-[minmax(0,620px)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-2">
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-mute">
          <span className="inline-flex items-center gap-1.5 font-semibold text-query">
            <span className="inline-block size-3 rounded-full border-2 border-white bg-llm shadow-[0_0_0_2px_#c2410c]" aria-hidden="true" />
            entity ตั้งต้น {payload.seeds.length}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-[3px] w-5 rounded bg-llm" aria-hidden="true" />
            relation ที่เดินผ่าน {payload.relations.length}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block size-2.5 rounded-full bg-[#c3c9d4]" aria-hidden="true" />
            ไม่ได้เดินถึง
          </span>
        </p>
        <GraphFrame
          frame={frame}
          label={`เดินจาก entity ตั้งต้น ${payload.seeds.length} ตัวไปตาม relation ${payload.relations.length} เส้น`}
          svg={
            <>
              <EdgeLines edges={payload.edges} frame={frame} width={() => 1.5} />
              {payload.relations.map((r, i) => {
                const [x1, y1] = frame.pos(r.source)
                const [x2, y2] = frame.pos(r.target)
                return (
                  <motion.line
                    key={r.id}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={COLORS.llm}
                    strokeWidth={3}
                    strokeLinecap="round"
                    initial={fade ? { opacity: 0 } : false}
                    animate={{ opacity: 0.85 }}
                    transition={{ delay: relAt(i), duration: secs(0.3) }}
                  />
                )
              })}
            </>
          }
        >
          {payload.nodes.map((n) => {
            const seed = seeds.has(n.id)
            const hit = reached.get(n.id)
            const r = radius(n.degree)
            if (seed) {
              const dot = appear(secs(0.3))
              return (
                <EntityNode key={n.id} node={n} frame={frame} layout={layout} look={{ r, fill: COLORS.llm, ring: COLORS.query, label: 'always' }} {...(dot && { dot })} />
              )
            }
            if (hit !== undefined) {
              const dot = appear(relAt(hit))
              return <EntityNode key={n.id} node={n} frame={frame} layout={layout} look={{ r, fill: COLORS.llm, label: 'wide' }} {...(dot && { dot })} />
            }
            return <EntityNode key={n.id} node={n} frame={frame} layout={layout} look={{ r, fill: COLORS.idle }} />
          })}
        </GraphFrame>
        <Note>entity ตั้งต้นคือ {payload.seeds.length} entities ที่ vector ใกล้คำถามที่สุดจากขั้นก่อน เดินออกไปหนึ่งทอดตาม relation</Note>
      </div>

      <motion.div initial={fade ? { opacity: 0 } : false} animate={{ opacity: 1 }} transition={{ delay: secs(0.3), duration: secs(0.3) }} className="min-w-0 space-y-3">
        <section aria-label="relation ตามลำดับที่เข้า context">
          <h3 className="mb-1 text-[14px] font-semibold">relation ตามลำดับที่จะเข้า context</h3>
          <ol className="max-h-[16rem] overflow-y-auto pr-1 text-[14px]" tabIndex={0} data-testid="walk-relations">
            {payload.relations.map((r, i) => (
              <motion.li
                key={r.id}
                initial={fade ? { opacity: 0 } : false}
                animate={{ opacity: 1 }}
                transition={{ delay: relAt(i), duration: secs(0.3) }}
                className="border-b border-line py-0.5 leading-[1.6]"
              >
                <span className="font-medium">
                  {i + 1}. {frame.name(r.source)} → {frame.name(r.target)}
                </span>
                : {r.label} <span className="text-[13px] text-mute">· {linkNote(r.seedLinks)}</span>
              </motion.li>
            ))}
          </ol>
        </section>
        <motion.div initial={fade ? { opacity: 0 } : false} animate={{ opacity: 1 }} transition={{ delay: listsAt, duration: secs(0.4) }} className="space-y-3">
          <section aria-label="community ที่มี entity ตั้งต้น">
            <h3 className="mb-1 text-[14px] font-semibold">community ที่มี entity ตั้งต้น: report ของมันเข้า context ได้</h3>
            <ol className="space-y-0.5 text-[14px]">
              {payload.communities.map((c) => (
                <li key={c.id} className="flex justify-between gap-3 border-b border-line py-0.5">
                  <span className="truncate">
                    <TypeIcon type="llm" className="mr-1.5 inline align-[-1px]" />
                    {c.title}
                  </span>
                  <span className="shrink-0 text-mute">มี entity ตั้งต้น {c.seeds} ตัว</span>
                </li>
              ))}
            </ol>
          </section>
          <section aria-label="chunk ต้นทางของ entity ตั้งต้น">
            <h3 className="mb-1 text-[14px] font-semibold">chunk ที่ entity ตั้งต้นถูกสกัดออกมา</h3>
            <ol className="max-h-[16rem] space-y-1 overflow-y-auto pr-1" tabIndex={0}>
              {payload.sources.map((c) => (
                <motion.li
                  key={c.id}
                  layoutId={chunkLayoutId(c.id)}
                  layout="position"
                  transition={{ layout }}
                  data-chunk={c.id}
                  className="rounded-md border border-line border-l-4 border-l-chunk bg-white px-2.5 py-1 text-[14px]"
                >
                  <span className="font-semibold">{c.docTitle}</span> <span className="text-[12px] text-mute">{c.id}</span>
                  <span className="block truncate text-mute">{c.text}</span>
                </motion.li>
              ))}
            </ol>
          </section>
        </motion.div>
      </motion.div>
    </div>
  )
}

const PARTS: Record<PayloadPart, { label: string; type: 'llm' | 'chunk' }> = {
  report: { label: 'community report', type: 'llm' },
  relation: { label: 'relation', type: 'llm' },
  source: { label: 'chunk ต้นทาง', type: 'chunk' },
}
type PayloadPart = SceneProps<'graph-context'>['payload']['parts'][number]['part']

// Each part of local search's context fills in order up to its share of the budget. Filling stops at the first
// item that would overflow, so what did not fit stays on screen with the sum that ruled it out.
export function GraphContextScene({ payload, animate, speed }: SceneProps<'graph-context'>) {
  const { fade, move, secs } = useTempo(animate, speed)
  const layout = { duration: animate ? secs(0.5) : 0 }
  let n = 0 // items in fill order across the parts, for the stagger
  const fillAt = () => secs(0.3 + n++ * 0.09)

  return (
    <div className="space-y-4">
      <p className="text-[15px]">
        งบ context รวม {formatInt(payload.budget)} ตัวอักษร แบ่งให้ {payload.parts.length} ส่วน แต่ละส่วนเติมตามลำดับจนเต็มส่วนของตัวเอง
      </p>
      {payload.parts.map((part) => {
        const meta = PARTS[part.part]
        let used = 0
        let stopped: number | null = null
        const rows = part.items.map((item, i) => {
          const before = used
          if (item.kept) used += item.chars
          else stopped ??= i
          // The item that overflowed carries the sum; those after it only say so when they alone would have fit.
          const reason = item.kept
            ? null
            : stopped === i
              ? `ใส่ไม่ได้: ${formatInt(before)} + ${formatInt(item.chars)} = ${formatInt(before + item.chars)} เกินงบ ${formatInt(part.budget)} ชิ้นถัดจากนี้จึงไม่ได้ใส่ทั้งหมด`
              : before + item.chars <= part.budget
                ? 'ชิ้นนี้สั้นพอจะใส่ได้ แต่การเติมหยุดไปแล้ว'
                : null
          return { ...item, before, reason, at: fillAt() }
        })
        const kept = rows.filter((r) => r.kept)
        return (
          <section key={part.part} aria-label={meta.label} data-part={part.part}>
            <h3 className="mb-1 flex flex-wrap items-center gap-x-3 text-[14px]">
              <TypeTag type={meta.type}>{meta.label}</TypeTag>
              <span className="tabular-nums">
                ใช้ {formatInt(used)} จากงบ {formatInt(part.budget)} ตัวอักษร · ใส่ได้ {kept.length} จาก {part.items.length} ชิ้น
              </span>
            </h3>
            <div className="mb-1.5 flex h-3 overflow-hidden rounded-sm bg-line" aria-hidden="true">
              {kept.map((r) => (
                <motion.span
                  key={r.id}
                  className={`h-full border-r border-white ${meta.type === 'chunk' ? 'bg-chunk' : 'bg-llm'}`}
                  initial={move ? { width: '0%' } : false}
                  animate={{ width: `${(r.chars / part.budget) * 100}%` }}
                  transition={{ delay: r.at, duration: secs(0.25) }}
                />
              ))}
            </div>
            <ol className="max-h-[16rem] overflow-y-auto pr-1 text-[14px]" tabIndex={0}>
              {rows.map((r) => (
                <motion.li
                  key={r.id}
                  {...(part.part === 'source' && { layoutId: chunkLayoutId(r.id), layout: 'position' as const })}
                  initial={fade ? { opacity: 0 } : false}
                  animate={{ opacity: r.kept ? 1 : 0.9 }}
                  transition={{ layout, opacity: { delay: r.at, duration: secs(0.25) } }}
                  data-item={r.id}
                  data-dropped={!r.kept || undefined}
                  className={`grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 border-b border-line py-0.5 ${r.kept ? '' : 'text-mute'}`}
                >
                  <span className="min-w-0">
                    <span className={`block truncate ${r.kept ? 'font-medium' : ''}`}>
                      {r.title}
                      {part.part === 'relation' && <span className="font-normal text-mute">: {r.text}</span>}
                    </span>
                    {r.reason && <span className="block text-[13px]">{r.reason}</span>}
                  </span>
                  <span className="text-right tabular-nums">{formatInt(r.chars)}</span>
                </motion.li>
              ))}
            </ol>
          </section>
        )
      })}
      <Note>ขนาดคิดเป็นตัวอักษรของชื่อและข้อความแต่ละชิ้น แทน token ที่ GraphRAG ใช้จริง</Note>
    </div>
  )
}

// Global search's map: every report of the level answers the question on its own, one LLM call each, and gets an
// importance score.
export function ReportMapScene({ payload, animate, speed }: SceneProps<'report-map'>) {
  const { fade, secs } = useTempo(animate, speed)
  const at = (i: number) => secs(0.3 + i * 0.35)
  return (
    <div className="space-y-3">
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-mute">
        <TypeTag type="llm">map</TypeTag>
        <span data-testid="map-calls">
          report {AT_LEVEL[payload.level] ?? payload.level} ทั้ง {payload.rows.length} ฉบับ ฉบับละ 1 ครั้ง: เรียก LLM {payload.llmCalls} ครั้ง
        </span>
      </p>
      <ol className="grid grid-cols-1 gap-2 md:grid-cols-2" data-testid="map">
        {payload.rows.map((row, i) => (
          <motion.li
            key={row.id}
            initial={fade ? { opacity: 0 } : false}
            animate={{ opacity: 1 }}
            transition={{ delay: at(i), duration: secs(0.3) }}
            data-report={row.id}
            className="min-w-0 rounded-md border border-line border-l-4 border-l-llm bg-white px-3 py-1.5"
          >
            <p className="flex items-baseline justify-between gap-3 text-[14px]">
              <span className="min-w-0 truncate font-semibold">{row.title}</span>
              <span className="inline-flex shrink-0 items-center gap-1 tabular-nums text-score">
                <TypeIcon type="score" />
                <span className="sr-only">คะแนนความสำคัญ </span>
                {formatScore(row.score)}
              </span>
            </p>
            <p className="truncate text-[13px] text-mute">report: {row.text}</p>
            <p className="text-[15px] leading-[1.7]">{row.partial}</p>
          </motion.li>
        ))}
      </ol>
      <Note>
        คำตอบย่อยเขียนเตรียมไว้แทน LLM ส่วนคะแนนความสำคัญคือ {payload.metric} ของคู่คำถามกับ report คำนวณไว้ล่วงหน้า ใช้แทนคะแนน 0 ถึง 100
        ที่ LLM ให้ตัวเองในงานต้นฉบับ
      </Note>
    </div>
  )
}

// Global search's reduce: the partial answers that passed the filter, most important first, then the question, sent
// to the LLM once more to become one answer. With none, GraphRAG makes no call and says it has no data.
export function ReportReduceScene({ payload, animate, speed }: SceneProps<'report-reduce'>) {
  const { fade, secs } = useTempo(animate, speed)
  const layout = { duration: animate ? secs(0.5) : 0 }
  return (
    <div>
      <p className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-mute">
        <TypeTag type="llm">reduce</TypeTag>
        <span data-testid="reduce-calls">
          {payload.partials.length > 0
            ? `คำตอบย่อย ${payload.partials.length} ชิ้นกับคำถาม รวม ${formatInt(payload.chars)} ตัวอักษร ส่งให้ LLM อีก 1 ครั้งเพื่อรวมเป็นคำตอบเดียว`
            : 'ไม่มีคำตอบย่อยผ่านการกรองเลย GraphRAG จึงไม่เรียก LLM ตอน reduce และตอบว่าไม่มีข้อมูลที่ตอบคำถามนี้'}
        </span>
      </p>
      <div className="space-y-3 rounded-md border border-line bg-faint p-3 sm:p-4" data-testid="reduce">
        {payload.partials.map((p, i) => (
          <motion.section
            key={p.id}
            layoutId={chunkLayoutId(p.id)}
            layout="position"
            initial={fade ? { opacity: 0 } : false}
            animate={{ opacity: 1 }}
            transition={{ layout, opacity: { delay: secs(0.2 + i * 0.3), duration: secs(0.3) } }}
            data-report={p.id}
            className="rounded-md border border-line border-l-4 border-l-llm bg-white px-3 py-2"
          >
            <h3 className="flex flex-wrap items-baseline justify-between gap-x-3 text-[14px]">
              <span className="font-semibold">
                <TypeTag type="llm">[{i + 1}]</TypeTag> {p.title}
              </span>
              <span className="inline-flex items-center gap-1 tabular-nums text-score">
                <TypeIcon type="score" />
                ความสำคัญ {formatScore(p.score)}
              </span>
            </h3>
            <p className="text-[15px] leading-[1.75]">{p.text}</p>
          </motion.section>
        ))}
        <motion.p
          initial={fade ? { opacity: 0 } : false}
          animate={{ opacity: 1 }}
          transition={{ delay: secs(0.2 + payload.partials.length * 0.3), duration: secs(0.4) }}
          className="border-t border-line pt-3 text-[16px] font-medium"
        >
          <span className="text-query">คำถาม:</span> {payload.question}
        </motion.p>
      </div>
    </div>
  )
}
