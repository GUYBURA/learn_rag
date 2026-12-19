// What each Agentic step does and why it exists, keyed by step id. A round's four steps share their text in every
// round; the title names the round, so the heading and the step announcement say which round the learner is in.
// `what` and `why` stay under 80 words together (content.test.ts counts them); the numbers live in `io`, which reads
// them from the step's real payload.

import type { AgenticStepId, LoopNode, RoundStepId } from '../../pipelines/agentic'
import { AGENTIC_STEP_IDS } from '../../pipelines/agentic'
import { explanation, int, kind, type Explanation } from './explain'
import { triadContent } from './triad'
import { naiveContent } from './naive'

const LOOP: Record<LoopNode, { title: string; what: string; why: string; io: Explanation['io'] }> = {
  think: {
    title: 'คิดและเลือก tool',
    what: 'LLM อ่านคำถามกับ context ที่มีอยู่ เขียนความคิดว่ายังขาดอะไร แล้วเลือกหนึ่ง tool พร้อมเขียนสิ่งที่จะส่งให้ tool นั้น ขั้นนี้คือการเรียก LLM หนึ่งครั้ง',
    why: 'นี่คือสิ่งที่ทำให้เป็น agent ทางเดินของ Corrective ถูกกำหนดไว้ล่วงหน้าด้วย threshold ส่วน agent เลือกเองว่ารอบนี้จะใช้ tool ไหนและค้นด้วยคำอะไร',
    io: (p) => {
      const t = kind(p, 'agent-think')
      const before = t.round.iteration - 1
      return {
        input: before === 0 ? 'คำถาม ยังไม่มี context' : `คำถาม และ context จาก ${before} รอบก่อน`,
        output: `${t.call.tool}: ${t.call.input} · เรียก LLM ครั้งที่ ${t.round.llmCalls}`,
      }
    },
  },
  act: {
    title: 'เรียก tool',
    what: 'ระบบเรียก tool ที่ LLM เลือก search_docs ค้นดัชนีจริงด้วย cosine แล้วส่ง chunk อันดับต้นกลับมา lookup_product อ่านตารางสินค้า web_search คืนหน้าเว็บ แถวในตารางคัดมาจากเอกสารข้อมูลรุ่นสินค้า ส่วนผลค้นเว็บเขียนเตรียมไว้',
    why: 'LLM ค้นเอกสารหรือเปิดตารางเองไม่ได้ มันทำได้แค่เขียนว่าจะเรียก tool อะไรด้วยค่าอะไร โปรแกรมรอบนอกเป็นคนเรียกจริง แล้วส่งผลกลับไปให้มันอ่าน',
    io: (p) => {
      const t = kind(p, 'tool-call')
      const r = t.result
      switch (r.kind) {
        case 'ranking':
          return { input: `${t.tool} คำค้น ${t.input}`, output: `${r.cut?.k ?? r.rows.length} chunks อันดับต้น จาก ${r.rows.length}` }
        case 'product-table':
          return { input: `${t.tool} รุ่น ${t.input}`, output: `${r.rows.length} แถวจากตารางสินค้า` }
        case 'web-search':
          return { input: `${t.tool} คำค้น ${t.input}`, output: `${r.pages.length} หน้าเว็บ` }
      }
    },
  },
  observe: {
    title: 'เพิ่มผลเข้า context',
    what: 'นำผลจาก tool มาต่อท้าย context ที่สะสมไว้จากรอบก่อน ชิ้นที่มีอยู่แล้วไม่ใส่ซ้ำ context จึงยาวขึ้นทุกรอบ',
    why: 'agent รู้เฉพาะสิ่งที่อยู่ใน context รอบถัดไปจึงต่อยอดจากสิ่งที่เจอแล้วได้ เช่น ใช้ชื่อบริษัทที่เจอในรอบแรกไปค้นต่อ แต่ context ที่ยาวขึ้นก็ทำให้การเรียก LLM ทุกครั้งต่อจากนี้ใช้ token มากขึ้น',
    io: (p) => {
      const c = kind(p, 'context')
      const added = c.items.filter((item) => item.round === c.round.iteration).length
      return {
        input: `ผลจาก tool ${added + c.repeated.length} ชิ้น (ใหม่ ${added} ซ้ำ ${c.repeated.length})`,
        output: `context ${c.items.length} ชิ้น ยาว ${int(c.chars.at(-1) ?? 0)} ตัวอักษร`,
      }
    },
  },
  judge: {
    title: 'ตัดสินว่าพอหรือยัง',
    what: 'LLM อ่าน context ทั้งหมดแล้วตัดสินว่าพอจะตอบหรือยัง ถ้าพอจะไปตอบ ถ้ายังไม่พอจะวนกลับไปคิดรอบใหม่ ถ้าครบ max iterations แล้วจะตอบเท่าที่มีและบอกว่ายังไม่ครบ',
    why: 'evaluator ของ Corrective ให้คะแนนทีละชิ้น จึงไม่รู้ว่ายังขาดข้อมูลชิ้นที่สอง agent ถามตัวเองว่ายังขาดอะไร แลกกับการเรียก LLM เพิ่มอีกครั้งทุกรอบ',
    io: (p) => {
      const j = kind(p, 'agent-judge')
      const { iteration, budget, llmCalls } = j.round
      const next = { answer: 'พอแล้ว ไปตอบ', loop: `ยังไม่พอ วนไปรอบ ${iteration + 1}`, 'budget-spent': `ยังไม่พอ แต่ครบ ${budget} รอบแล้ว ตอบเท่าที่มี` }[j.next]
      return { input: `context หลังรอบ ${iteration}`, output: `${next} · เรียก LLM ไปแล้ว ${llmCalls} ครั้ง` }
    },
  },
}

function roundContent(id: RoundStepId): Explanation {
  const [, round, node] = /^i(\d)-(\w+)$/.exec(id) ?? []
  const text = LOOP[node as LoopNode]
  return explanation({ ...text, title: `รอบ ${round}: ${text.title}` })
}

const OUTSIDE = {
  embed: explanation({
    title: 'ดัชนี vector',
    what: 'ใช้ chunk ขนาด M และ embedding ชุดเดียวกับ Naive ดัชนีนี้คือสิ่งที่ tool ชื่อ search_docs ของ agent ค้น',
    why: 'agent ไม่ได้เปลี่ยนวิธีสร้างดัชนี สิ่งที่เปลี่ยนคือใครเป็นคนตัดสินว่าจะค้นอะไร ค้นเมื่อไร และค้นกี่ครั้ง',
    io: (p) => {
      const s = kind(p, 'vector-store')
      return { input: `${s.rows.length} chunks`, output: `${s.rows.length} vectors × ${s.dims} มิติ จาก ${s.model}` }
    },
  }),
  prompt: explanation({
    title: 'ประกอบ prompt',
    what: 'นำ context ที่สะสมจากทุกรอบมาเรียงตามลำดับที่เจอ ใส่คำสั่งเดียวกับ Naive ไว้ด้านบนและคำถามไว้ท้ายสุด',
    why: 'คำตอบมาจากสิ่งที่อยู่ใน prompt นี้เท่านั้น prompt ของ Naive มีแค่ chunk จากการค้นครั้งเดียว ของ agent มีทุกอย่างที่มันตามหามา',
    io: (p) => {
      const pr = kind(p, 'prompt')
      const passages = pr.parts.filter((part) => part.kind !== 'instruction' && part.kind !== 'question').length
      return { input: `context ${passages} ชิ้น และคำถาม`, output: `prompt ยาว ${int(pr.chars)} ตัวอักษร` }
    },
  }),
  generate: explanation({
    title: 'LLM สร้างคำตอบ',
    what: naiveContent.generate.what,
    why: 'ดูจำนวนครั้งที่เรียก LLM ด้วย agent เรียกรอบละสองครั้ง คือตอนคิดกับตอนตัดสิน และอีกครั้งตอนตอบ ส่วน Naive เรียกครั้งเดียว ทุกครั้งที่เรียกเพิ่มคือเวลาและค่าใช้จ่ายที่เพิ่มขึ้น',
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
} satisfies Record<'embed' | 'prompt' | 'generate' | 'triad', Explanation>

export const agenticContent = Object.fromEntries(
  AGENTIC_STEP_IDS.map((id) => [id, id in OUTSIDE ? OUTSIDE[id as keyof typeof OUTSIDE] : roundContent(id as RoundStepId)]),
) as Record<AgenticStepId, Explanation>
