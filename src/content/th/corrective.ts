// What each Corrective step does and why it exists, keyed by step id. `what` and `why` stay under 80 words together
// (content.test.ts counts them); the numbers live in `io`, which reads them from the step's real payload.

import type { CorrectiveStepId } from '../../pipelines/corrective'
import { RETRIEVE_K, STRIP_FILTER } from '../../pipelines/corrective'
import type { PayloadOf, StepPayload } from '../../engine/types'
import { explanation, int, kind, type Explanation } from './explain'
import { triadContent } from './triad'
import { naiveContent } from './naive'

const ACTION_NAME = { correct: 'Correct', incorrect: 'Incorrect', ambiguous: 'Ambiguous' } as const
const min = STRIP_FILTER.min.toFixed(2)

function scored(p: StepPayload, what: string) {
  const r = kind(p, 'ranking')
  const best = r.rows[0]?.score ?? 0
  return { input: `${r.rows.length} ${what}`, output: `${r.rows.length} คะแนน สูงสุด ${best.toFixed(4)}` }
}

function filtered(r: PayloadOf<'ranking'>, from: string) {
  const kept = r.rows.filter((row) => r.cut && row.rank <= r.cut.k && row.score >= (r.cut.min?.value ?? -Infinity)).length
  return { input: `${r.rows.length} ${from} พร้อมคะแนน`, output: `เก็บ ${kept} (ทิ้ง ${r.rows.length - kept})` }
}

export const correctiveContent: Record<CorrectiveStepId, Explanation> = {
  embed: explanation({
    title: 'ดัชนี vector',
    what: 'ใช้ chunk ขนาด M และ embedding ชุดเดียวกับ Naive CRAG ไม่ได้เปลี่ยนวิธีสร้างดัชนี',
    why: 'CRAG แก้ปัญหาหลังการค้น ไม่ใช่ที่ตัวดัชนี จึงเริ่มจากการค้นแบบเดียวกับ Naive เพื่อให้เห็นว่าส่วนที่เพิ่มเข้ามาเปลี่ยนผลอย่างไร',
    io: (p) => {
      const s = kind(p, 'vector-store')
      return { input: `${s.rows.length} chunks`, output: `${s.rows.length} vectors × ${s.dims} มิติ จาก ${s.model}` }
    },
  }),
  retrieve: explanation({
    title: 'ค้นด้วย cosine',
    what: `เทียบ vector ของคำถามกับทุก chunk แบบเดียวกับ Naive แล้วเก็บ ${RETRIEVE_K} อันดับแรกไว้ให้ evaluator ตรวจ`,
    why: 'Naive ส่ง chunk อันดับต้นให้ LLM ทันที ไม่ว่ามันจะเกี่ยวกับคำถามจริงหรือไม่ CRAG ยังไม่ส่ง แต่ให้อีกโมเดลหนึ่งตรวจก่อน',
    io: (p) => {
      const r = kind(p, 'ranking')
      return { input: `vector คำถาม และ ${r.rows.length} chunk vectors`, output: `ส่ง ${r.cut?.k ?? r.rows.length} chunks ให้ evaluator` }
    },
  }),
  evaluate: explanation({
    title: 'evaluator ให้คะแนน',
    what: 'evaluator อ่านคำถามคู่กับ chunk ที่ค้นมาทีละคู่ แล้วให้คะแนนว่าเกี่ยวกับคำถามแค่ไหน งานวิจัยใช้ T5-large ที่ฝึกมาเพื่องานนี้ เว็บนี้ใช้ reranker แทน',
    why: 'cosine บอกได้แค่ว่าชิ้นไหนใกล้ที่สุด ไม่ได้บอกว่าใกล้พอหรือยัง คะแนนจาก evaluator นำไปเทียบกับเกณฑ์ได้ ป้าย เดิม # ในภาพคืออันดับจาก cosine',
    io: (p) => {
      const r = kind(p, 'ranking')
      const scores = r.rows.map((row) => row.score)
      return { input: `${r.rows.length} chunks จาก cosine`, output: `คะแนนสูงสุด ${Math.max(...scores).toFixed(4)} ต่ำสุด ${Math.min(...scores).toFixed(4)}` }
    },
  }),
  decide: explanation({
    title: 'ตัดสินด้วย threshold',
    what: 'ถ้ามีอย่างน้อยหนึ่ง chunk คะแนนเกิน upper คือ Correct ถ้าทุก chunk ต่ำกว่า lower คือ Incorrect นอกนั้นคือ Ambiguous ลองลาก lower หรือ upper ด้านบน ทางที่เลือกจะเปลี่ยนทันที',
    why: 'นี่คือหัวใจของ CRAG ระบบตัดสินว่าการค้นพลาดหรือไม่ก่อนถึง LLM แล้วเลือกทางแก้ ต่างจากการเติม «ถ้าไม่รู้ให้ตอบว่าไม่รู้» ใน prompt ซึ่งยังส่ง chunk ที่ไม่เกี่ยวไปให้ LLM อยู่ดี',
    io: (p) => {
      const t = kind(p, 'trigger')
      return {
        input: `${t.rows.length} คะแนน · lower ${t.thresholds.lower.toFixed(2)} · upper ${t.thresholds.upper.toFixed(2)}`,
        output: ACTION_NAME[t.action],
      }
    },
  }),
  split: explanation({
    title: 'ตัด chunk เป็น strip',
    what: 'ตัด chunk ที่ค้นมาทุกชิ้นเป็นท่อนย่อยเรียกว่า strip หนึ่ง strip คือหนึ่งบรรทัดของเอกสาร เช่น รหัสหนึ่งรหัส หรือ ticket หนึ่งใบ',
    why: 'chunk หนึ่งชิ้นมักมีทั้งส่วนที่ตอบคำถามและส่วนที่ไม่เกี่ยว ตัดให้เล็กลงก่อนจึงเก็บเฉพาะส่วนที่ต้องใช้ได้ งานวิจัยเรียกขั้นนี้ว่า decompose',
    io: (p) => {
      const s = kind(p, 'strips')
      return { input: `${s.chunks.length} chunks`, output: `${s.chunks.reduce((n, c) => n + c.strips.length, 0)} strips` }
    },
  }),
  'score-strips': explanation({
    title: 'ให้คะแนนทีละ strip',
    what: 'evaluator ตัวเดิมให้คะแนน strip ทีละท่อนกับคำถาม คะแนนของ strip อาจต่างจากคะแนนของทั้ง chunk มาก',
    why: 'คะแนนรายท่อนบอกได้ละเอียดกว่าว่าส่วนไหนของ chunk ตอบคำถามจริง ขั้นต่อไปจึงเก็บเฉพาะท่อนนั้น และทิ้งส่วนที่ไม่เกี่ยวซึ่งติดมากับ chunk',
    io: (p) => scored(p, 'strips'),
  }),
  'filter-strips': explanation({
    title: 'กรอง strip',
    what: `เก็บ strip ที่คะแนนไม่ต่ำกว่าเกณฑ์กรอง ${min} ไม่เกิน ${STRIP_FILTER.topK} strip แล้วต่อกันตามลำดับเดิมในเอกสาร ที่เหลือถูกทิ้ง`,
    why: 'งานวิจัยเรียกขั้นนี้ว่า filter และ recompose ผลที่ได้เรียกว่า internal knowledge ข้อความสั้นที่เหลือแต่ส่วนที่เกี่ยว เกณฑ์กรองตั้งจากคะแนนจริงของคลังนี้',
    io: (p) => filtered(kind(p, 'ranking'), 'strips'),
  }),
  rewrite: explanation({
    title: 'เขียนคำถามใหม่เพื่อค้นเว็บ',
    what: 'LLM เขียนคำถามใหม่เป็นคำค้นสั้น ๆ ไม่เกินสามคำสำคัญให้ search engine คำค้นนี้เขียนเตรียมไว้ ไม่ได้เรียก LLM จริง แต่นับเป็นการเรียก LLM หนึ่งครั้ง',
    why: 'เมื่อข้อมูลในคลังไม่พอ CRAG ไปหาจากเว็บ search engine หาจากคำสำคัญได้ดีกว่าประโยคคำถามยาว ๆ',
    io: (p) => {
      const r = kind(p, 'rewrite')
      return { input: `คำถาม ${int(r.question.length)} ตัวอักษร`, output: `คำค้น ${r.query.text}` }
    },
  }),
  'web-search': explanation({
    title: 'ค้นเว็บ',
    what: 'ส่งคำค้นให้ search engine แล้วแบ่งหน้าที่ได้ตามย่อหน้า ผลค้นในเว็บนี้เขียนเตรียมไว้ และทุกเว็บไซต์เป็นของสมมติ',
    why: 'เว็บมีข้อมูลที่คลังไม่มี แต่ก็มีทั้งหน้าที่ไม่เกี่ยวและหน้าที่ผิด ผลค้นจึงต้องผ่าน evaluator เหมือนข้อมูลในคลัง ไม่ได้ส่งให้ LLM ตรง ๆ',
    io: (p) => {
      const w = kind(p, 'web-search')
      return { input: `คำค้น ${w.query}`, output: `${w.pages.length} หน้า ${w.pages.reduce((n, pg) => n + pg.paragraphs.length, 0)} ย่อหน้า` }
    },
  }),
  'score-web': explanation({
    title: 'ให้คะแนนย่อหน้าจากเว็บ',
    what: 'evaluator ตัวเดิมให้คะแนนแต่ละย่อหน้าจากเว็บกับคำถามเดิม ไม่ใช่กับคำค้น ข้อความจากเว็บเขียนเตรียมไว้ แต่คะแนนคำนวณจริงไว้ล่วงหน้า',
    why: 'งานวิจัยใช้วิธี refine เดียวกันกับผลค้นเว็บ ข้อความจากเว็บจึงถูกตัดสินด้วยเกณฑ์เดียวกับข้อมูลในคลัง',
    io: (p) => scored(p, 'ย่อหน้า'),
  }),
  'filter-web': explanation({
    title: 'กรองย่อหน้าจากเว็บ',
    what: `เก็บย่อหน้าที่คะแนนไม่ต่ำกว่า ${min} ไม่เกิน ${STRIP_FILTER.topK} strip ด้วยเกณฑ์เดียวกับ strip จากคลัง ผลที่ได้เรียกว่า external knowledge`,
    why: 'ย่อหน้าที่ไม่ตอบคำถามจะไม่ถึง LLM แม้มาจากผลค้นอันดับต้น ถ้าไม่มีย่อหน้าไหนผ่าน ทางเว็บก็ไม่ได้อะไรกลับมาเลย',
    io: (p) => filtered(kind(p, 'ranking'), 'ย่อหน้า'),
  }),
  prompt: explanation({
    title: 'ประกอบ prompt',
    what: 'นำข้อความที่ผ่านการกรองมาเรียงต่อกัน จากคลังก่อนแล้วตามด้วยจากเว็บ ใส่คำสั่งเดียวกับ Naive ไว้ด้านบนและคำถามไว้ท้ายสุด',
    why: 'Correct ส่งเฉพาะข้อความจากคลัง Incorrect ส่งเฉพาะจากเว็บ Ambiguous ส่งทั้งสอง คำสั่งไม่มีบรรทัด «ถ้าไม่รู้ให้ตอบว่าไม่รู้» เหมือนกับ Naive สิ่งที่ต่างคือข้อมูลที่ผ่านเข้ามา',
    io: (p) => {
      const pr = kind(p, 'prompt')
      const ours = pr.parts.filter((part) => part.kind === 'chunk').length
      const web = pr.parts.filter((part) => part.kind === 'web').length
      return { input: `strip จากคลัง ${ours} ท่อน และจากเว็บ ${web} ท่อน`, output: `prompt ยาว ${int(pr.chars)} ตัวอักษร` }
    },
  }),
  generate: explanation({
    title: 'LLM สร้างคำตอบ',
    what: naiveContent.generate.what,
    why: 'ดูจำนวนครั้งที่เรียก LLM ด้วย ทางที่ค้นเว็บต้องเรียกเพิ่มเพื่อเขียนคำค้น ส่วน evaluator เป็นโมเดลขนาดเล็กที่ไม่นับเป็น LLM กดปุ่ม เทียบ ด้านบนเพื่อวางคำตอบคู่กับ pipeline อื่น เช่น Naive',
    io: naiveContent.generate.io,
  }),
  triad: triadContent,
}
