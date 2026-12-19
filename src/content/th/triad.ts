// The RAG Triad step, the same in every pipeline. `what` and `why` stay under 80 words together (content.test.ts
// counts them); the numbers live in `io`, computed live from the step's real payload.

import { triadLegs, type Share } from '../../retrieval/triad'
import { formatScore } from '../../scenes/motion'
import { explanation, kind } from './explain'

export const shareText = (s: Share) => (s.score === null ? 'ไม่มีให้ตรวจ' : `${s.hits}/${s.total} = ${s.score.toFixed(2)}`)

export const triadContent = explanation({
  title: 'ตรวจคำตอบด้วย RAG Triad',
  what: 'ตรวจคำตอบด้วยคำถาม 3 ข้อ: ค้นมาตรงเรื่องไหม คำตอบมีหลักฐานจากข้อมูลที่ค้นมาไหม และตอบตรงคำถามไหม คนให้คะแนนคือ reranker ไม่ใช่ LLM',
  why: 'คำตอบที่ฟังดูดีอาจผิด ข้อที่ต่ำบอกว่าพังตรงไหน: ข้อ 1 คือค้นผิดเรื่อง ข้อ 2 คือ LLM แต่งเกินข้อมูล ข้อ 3 คือตอบไม่ตรง แต่ไม่มีข้อไหนบอกว่าคำตอบครบไหม',
  io: (p) => {
    const t = kind(p, 'triad')
    const legs = triadLegs(t)
    return {
      input: `context ${t.context.length} ชิ้น · คำตอบตัดเป็น ${t.claims.length} ข้อ`,
      output: `1. ค้นมาตรงเรื่อง ${shareText(legs.context)} · 2. มีหลักฐาน ${shareText(legs.grounded)} · 3. ตอบตรงคำถาม ${formatScore(legs.answer)}`,
    }
  },
})
