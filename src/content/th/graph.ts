// What each Graph RAG step does and why it exists, keyed by step id. Local and global search share the indexing
// steps and `generate`; the rest belong to one mode. `what` and `why` stay under 80 words together (content.test.ts
// counts them); the numbers live in `io`, which reads them from the step's real payload.

import { CONTEXT_CHARS, CONTEXT_SHARES, MATCH_K, NO_PARTIAL, REDUCE_REPORTS, type GraphStepId } from '../../pipelines/graph'
import { explanation, int, kind, type Explanation } from './explain'
import { triadContent } from './triad'
import { naiveContent } from './naive'

import { AT_LEVEL } from './levels'

const share = (part: keyof typeof CONTEXT_SHARES) => int(CONTEXT_CHARS * CONTEXT_SHARES[part])
const score = (n: number) => n.toPrecision(2)

export const graphContent: Record<GraphStepId, Explanation> = {
  chunks: explanation({
    title: 'ตัดเป็น chunk',
    what: 'ใช้ chunk ขนาด M ชุดเดียวกับ pipeline อื่น ทุก chunk จะถูกส่งให้ LLM อ่านในขั้นถัดไป',
    why: 'Graph RAG ไม่ได้เปลี่ยนการตัดเอกสาร สิ่งที่เปลี่ยนคือหลังจากนี้ Naive แปลง chunk เป็น vector แล้วจบ ส่วน Graph ให้ LLM อ่านทุกชิ้นเพื่อดึงออกมาว่าในเอกสารมีอะไรบ้าง และอะไรเกี่ยวกับอะไร',
    io: (p) => {
      const c = kind(p, 'chunking')
      return {
        input: `${c.doc.title} (${int(c.doc.text.length)} ตัวอักษร)`,
        output: `${c.chunks.length} chunks (ทั้งคลัง ${c.totalChunks} chunks จาก ${c.totalDocs} เอกสาร)`,
      }
    },
  }),
  extract: explanation({
    title: 'สกัด entity และ relation',
    what: 'LLM อ่านทีละ chunk แล้วเขียน entity ที่เจอ เช่น รุ่นสินค้า ชิ้นส่วน บริษัท และ relation ระหว่างกันพร้อมข้อความที่อ้างถึง กราฟจึงโตขึ้นทีละ chunk เว็บนี้ไม่ได้เรียก LLM จริง ผลการสกัดเขียนด้วยมือแทน',
    why: 'กราฟเก็บว่าอะไรเชื่อมกับอะไรข้ามเอกสาร ซึ่ง vector ของ chunk ไม่ได้เก็บ แลกกับการเรียก LLM หนึ่งครั้งต่อ chunk ขณะที่ Naive ไม่เรียก LLM เลยตอน indexing',
    io: (p) => {
      const g = kind(p, 'graph-build')
      const found = new Set(g.relations.map((r) => r.chunkId)).size
      return {
        input: `${g.chunks.length} chunks`,
        output: `${g.relations.length} relations จาก ${found} chunks (${g.chunks.length - found} chunks ไม่พบ relation) · เรียก LLM ${g.llmCalls} ครั้ง`,
      }
    },
  }),
  merge: explanation({
    title: 'รวม entity ที่ซ้ำกัน',
    what: 'entity เดียวกันที่เจอในหลาย chunk รวมเป็น node เดียว relation หลายเส้นระหว่างคู่เดียวกันรวมเป็นเส้น (edge) เดียวที่หนาขึ้น ตำแหน่ง node มาจาก layout ที่ tools คำนวณไว้ด้วย seed คงที่ ระยะบนภาพจึงไม่ได้บอกความหมายที่ใกล้กัน',
    why: 'การรวมทำให้ข้อมูลจากสองเอกสารต่อกันได้ ชื่อบริษัทในข้อมูลรุ่นสินค้ากับชื่อเดียวกันในทะเบียนผู้จัดหาชิ้นส่วนกลายเป็นจุดเดียว',
    io: (p) => {
      const g = kind(p, 'graph-build')
      return { input: `${g.relations.length} relations`, output: `${g.nodes.length} entities · ${g.edges.length} edges` }
    },
  }),
  communities: explanation({
    title: 'จัดกลุ่ม community ด้วย Leiden',
    what: 'Leiden จัด entity ที่เชื่อมกันแน่นไว้ community เดียวกัน โดยดูแค่ edges ในกราฟ ไม่ใช้ LLM และไม่ใช้ vector ระดับละเอียดใช้ resolution สูงกว่า จึงได้ community เล็กลงและมากขึ้น',
    why: 'แต่ละ community คือเรื่องหนึ่งในคลัง เช่น แบตเตอรี่ของรุ่นหนึ่งกับผู้ผลิต ขั้นถัดไปจะสรุปทีละ community คำถามภาพรวมจึงอ่านสรุปไม่กี่ฉบับแทนการอ่านทุก chunk',
    io: (p) => {
      const c = kind(p, 'graph-communities')
      return {
        input: `${c.nodes.length} entities · ${c.edges.length} edges`,
        output: `${c.communities.length} communities (${AT_LEVEL[c.level] ?? c.level} resolution ${c.resolution})`,
      }
    },
  }),
  reports: explanation({
    title: 'เขียน report ของแต่ละ community',
    what: 'LLM อ่าน entity และ relation ในแต่ละ community แล้วเขียน report หนึ่งฉบับต่อ community report ในเว็บนี้เขียนด้วยมือ หลังเห็นผลการจัดกลุ่มจริง',
    why: 'report ต่อข้อเท็จจริงจากหลายเอกสารไว้ในที่เดียวตั้งแต่ก่อนมีคำถาม ต้นทุนคือ LLM อีกหนึ่งครั้งต่อ community รวมกับการสกัดแล้ว Graph เรียก LLM หลายสิบครั้งก่อนตอบคำถามแรกได้ ส่วน Naive ไม่เรียกเลย',
    io: (p) => {
      const c = kind(p, 'graph-communities')
      const { extract, reports } = c.llmCalls
      return {
        input: `${c.communities.length} communities`,
        output: `${reports} reports · indexing เรียก LLM ${extract + reports} ครั้ง (สกัด ${extract} + report ${reports}) · ${c.baseline.label} ${c.baseline.llmCalls} ครั้ง`,
      }
    },
  }),
  match: explanation({
    title: 'หา entity ที่ใกล้คำถาม',
    what: `เทียบ vector ของคำถามกับ vector ของ entity ทุกตัวด้วย cosine similarity แล้วเก็บ ${MATCH_K} ตัวที่ใกล้ที่สุดเป็น entity ตั้งต้น`,
    why: 'local search ไม่ได้ค้น chunk ตรง ๆ แต่หาก่อนว่าคำถามพูดถึงอะไรในกราฟ แล้วเริ่มจากตรงนั้น ถ้า entity ที่ได้ไม่ใช่เรื่องที่ถาม ขั้นหลังจากนี้ก็พลาดตาม',
    io: (p) => {
      const r = kind(p, 'ranking')
      const k = r.cut?.k ?? r.rows.length
      return {
        input: `vector คำถาม และ ${r.rows.length} entity vectors`,
        output: `${k} entities: ${r.rows.slice(0, k).map((row) => row.text).join(', ')}`,
      }
    },
  }),
  expand: explanation({
    title: 'ขยายจาก entity ตั้งต้น',
    what: 'จาก entity ตั้งต้น เก็บ relation ที่แตะมัน community ที่มีมันอยู่ และ chunk ที่ relation เหล่านั้นถูกสกัดมา ชิ้นที่แตะ entity ตั้งต้นหลายตัวขึ้นก่อน',
    why: 'การเดินไปแค่หนึ่งทอดก็ตอบคำถามที่คำตอบอยู่ในสองเอกสารได้ เพราะ report ของ community ต่อข้อมูลข้ามเอกสารไว้แล้วตอน indexing ไม่ต้องเดินต่อหลายทอดตอนถาม',
    io: (p) => {
      const w = kind(p, 'graph-walk')
      return {
        input: `${w.seeds.length} entities ตั้งต้น`,
        output: `${w.relations.length} relations · ${w.communities.length} communities · ${w.sources.length} chunks`,
      }
    },
  }),
  context: explanation({
    title: 'จัด context ตามงบ',
    what: `แบ่งงบ ${int(CONTEXT_CHARS)} ตัวอักษรเป็นสามส่วน report ${share('report')} relation ${share('relation')} chunk ต้นทาง ${share('source')} แต่ละส่วนใส่ตามลำดับ ชิ้นแรกที่ล้นงบและทุกชิ้นหลังจากนั้นถูกทิ้ง`,
    why: 'LLM อ่านได้จำกัด GraphRAG จึงกันที่ให้ข้อมูลแต่ละชนิด ของที่ไม่ได้เข้า context LLM ไม่เห็น คำถามภาพรวมใน local search จึงได้เห็นแค่ report ฉบับแรก ๆ ที่ใส่ทันงบ',
    io: (p) => {
      const c = kind(p, 'graph-context')
      const names = { report: 'reports', relation: 'relations', source: 'chunks' }
      const kept = (part: (typeof c.parts)[number]) => part.items.filter((i) => i.kept)
      const used = c.parts.reduce((sum, part) => sum + kept(part).reduce((s, i) => s + i.chars, 0), 0)
      return {
        input: c.parts.map((part) => `${part.items.length} ${names[part.part]}`).join(' · '),
        output: `${c.parts.map((part) => `${kept(part).length} ${names[part.part]}`).join(' · ')} · ใช้ ${int(used)} จาก ${int(c.budget)} ตัวอักษร`,
      }
    },
  }),
  prompt: explanation({
    title: 'ประกอบ prompt',
    what: 'ใส่คำสั่งเดียวกับ Naive ไว้ด้านบน ตามด้วย report, relation และ chunk ที่ผ่านงบ แล้วปิดท้ายด้วยคำถาม',
    why: 'context ของ Naive มีแค่ chunk ที่ใกล้คำถาม ของ Graph มี report ที่สรุปข้อมูลข้ามเอกสาร และ relation ที่บอกว่าอะไรเชื่อมกับอะไรด้วย',
    io: (p) => {
      const pr = kind(p, 'prompt')
      const count = (k: string) => pr.parts.filter((part) => part.kind === k).length
      return {
        input: `${count('report')} reports · ${count('relation')} relations · ${count('chunk')} chunks และคำถาม`,
        output: `prompt ยาว ${int(pr.chars)} ตัวอักษร`,
      }
    },
  }),
  map: explanation({
    title: 'map: ทุก report ตอบคำถาม',
    what: 'global search ทำแบบ map-reduce ขั้น map ให้ LLM ตอบคำถามจาก report ทุกฉบับในระดับที่เลือก คำตอบย่อยเขียนเตรียมไว้',
    why: 'ไม่มีเรื่องไหนตกหล่นเพราะไม่ติด top-k ทุกครั้งที่ถาม เว็บนี้ส่ง report ให้ LLM ทีละฉบับ GraphRAG จริงรวมหลายฉบับต่อครั้งตามขนาด context จึงเรียกน้อยกว่านี้ แต่ยังโตตามจำนวน report คะแนนความสำคัญที่ LLM ควรให้ ใช้ reranker แทน',
    io: (p) => {
      const m = kind(p, 'report-map')
      const answered = m.rows.filter((r) => r.partial !== NO_PARTIAL).length
      return {
        input: `คำถาม และ ${m.rows.length} reports (${AT_LEVEL[m.level] ?? m.level})`,
        output: `คำตอบย่อย ${answered} ฉบับ ไม่มีข้อมูล ${m.rows.length - answered} ฉบับ · เรียก LLM ${m.llmCalls} ครั้ง`,
      }
    },
  }),
  filter: explanation({
    title: 'เรียงและคัดตามความสำคัญ',
    what: `ตัดคำตอบย่อยที่ไม่มีข้อมูลก่อน แบบที่ GraphRAG ตัดคำตอบคะแนน 0 แล้วเรียงตามคะแนน reranker ของ report ต้นทาง เก็บ ${REDUCE_REPORTS} ฉบับบนสุดไว้ reduce`,
    why: 'reranker ถูกฝึกให้ดูว่าข้อความตอบคำถามตรง ๆ หรือไม่ report ที่สรุปเรื่องเดียวไม่ได้ตอบคำถามภาพรวมตรง ๆ คะแนนจึงอาจเล็กมาก และต่างกันหลายร้อยเท่าระหว่างคำถาม จึงเก็บตามอันดับแทนการตัดที่คะแนนคงที่',
    io: (p) => {
      const r = kind(p, 'ranking')
      const k = r.cut?.k ?? r.rows.length
      const ranked = r.rows.filter((row) => row.dropped === undefined)
      const kept = ranked.filter((row) => row.rank <= k)
      const top = kept[0] ? ` · คะแนนสูงสุด ${score(kept[0].score)}` : ''
      return {
        input: `${r.rows.length} คำตอบย่อยพร้อมคะแนน`,
        output: `ไม่มีข้อมูล ${r.rows.length - ranked.length} · เก็บ ${kept.length} จาก ${r.rows.length}${top}`,
      }
    },
  }),
  reduce: explanation({
    title: 'reduce: รวมคำตอบย่อย',
    what: 'นำคำตอบย่อยที่ผ่านการกรองมาเรียงตามความสำคัญ ปิดท้ายด้วยคำถาม แล้วส่งให้ LLM เขียนเป็นคำตอบเดียว',
    why: 'LLM อ่านแค่คำตอบย่อยไม่กี่ข้อที่สรุปมาจาก report แทนการอ่านทุก chunk วิธีนี้จึงยังใช้ได้เมื่อคลังใหญ่ขึ้น ต่างจากการเพิ่ม top-k ของ Naive ที่ได้ผลเพราะคลังนี้เล็ก',
    io: (p) => {
      const r = kind(p, 'report-reduce')
      return r.partials.length > 0
        ? { input: `${r.partials.length} คำตอบย่อย และคำถาม`, output: `ข้อความยาว ${int(r.chars)} ตัวอักษร` }
        : { input: 'ไม่มีคำตอบย่อยผ่านการกรอง', output: 'ไม่เรียก LLM ตอบว่าไม่มีข้อมูล' }
    },
  }),
  generate: explanation({
    title: 'LLM สร้างคำตอบ',
    what: naiveContent.generate.what,
    why: 'ดูจำนวนครั้งที่เรียก LLM local search เรียกครั้งเดียวเท่า Naive global เรียกหนึ่งครั้งต่อ report ตอน map และอีกครั้งตอน reduce ทุกครั้งที่ถาม นี่ยังไม่นับการเรียกตอน indexing',
    io: (p) => {
      const a = kind(p, 'answer')
      const baseline = a.baseline ? ` (${a.baseline.label} ${a.baseline.llmCalls} ครั้ง)` : ''
      return {
        input: 'prompt จากขั้นก่อนหน้า',
        output: `เรียก LLM ${a.llmCalls} ครั้ง${baseline} · หลักฐานครบ ${a.gold.filter((g) => g.inContext).length} จาก ${a.gold.length}`,
      }
    },
  }),
  triad: triadContent,
}

// Global search has no prompt step: its answer is the reduce call's own output, so `generate` reads differently there.
export const graphGlobalContent: Record<GraphStepId, Explanation> = {
  ...graphContent,
  generate: explanation({
    title: graphContent.generate.title,
    what: 'คำตอบนี้มาจากการเรียก LLM ตอน reduce ไม่ได้เรียกเพิ่ม ถ้าไม่มีคำตอบย่อยผ่านการกรอง จะตอบว่าไม่มีข้อมูลโดยไม่เรียก LLM คำตอบเขียนเตรียมไว้หลายฉบับ ระบบเลือกฉบับที่หลักฐานอยู่ในคำตอบย่อยครบ',
    why: 'global เรียก LLM หนึ่งครั้งต่อ report ตอน map และอีกครั้งตอน reduce ทุกครั้งที่ถาม Naive เรียกครั้งเดียว นี่ยังไม่นับการเรียกตอน indexing',
    io: (p) => ({ ...graphContent.generate.io(p), input: 'ผลจากขั้น reduce' }),
  }),
}
