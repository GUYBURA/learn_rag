// What each Naive step does and why it exists, keyed by step id. `what` and `why` stay under 80 words together
// (content.test.ts counts them); the numbers live in `io`, which reads them from the step's real payload.

import type { NaiveStepId } from '../../pipelines/naive'
import { explanation, int, kind, type Explanation } from './explain'
import { triadContent } from './triad'

export const naiveContent: Record<NaiveStepId, Explanation> = {
  load: explanation({
    title: 'โหลดเอกสาร',
    what: 'ระบบอ่านเอกสารทุกฉบับในคลังเข้ามาเป็นข้อความล้วน ยังไม่มีการแปลงอะไร เอกสารชุดนี้เป็นของบริษัทสมมติที่ขายหุ่นยนต์ดูดฝุ่น',
    why: 'RAG ตอบได้เฉพาะเรื่องที่อยู่ในคลังนี้ เอกสารที่ไม่ได้โหลดเข้ามาจะไม่มีวันถูกค้นเจอ',
    io: (p) => {
      const { docs } = kind(p, 'documents')
      return {
        input: `เอกสาร ${docs.length} ฉบับ`,
        output: `ข้อความ ${docs.length} ชิ้น รวม ${int(docs.reduce((s, d) => s + d.chars, 0))} ตัวอักษร`,
      }
    },
  }),
  chunk: explanation({
    title: 'ตัดเป็น chunk',
    what: 'ตัดเอกสารแต่ละฉบับเป็นท่อนตามขนาดที่ตั้งไว้ ตัดที่ช่องว่างเท่านั้น และให้ท่อนที่ติดกันซ้อนกันเล็กน้อย',
    why: 'embedding หนึ่งตัวสรุปความหมายของข้อความทั้งท่อน ท่อนยาวไปความหมายจะเจือจาง ท่อนสั้นไปประโยคจะขาดกลางทาง ส่วนที่ซ้อนกันช่วยไม่ให้ข้อมูลหายตรงรอยตัด',
    io: (p) => {
      const c = kind(p, 'chunking')
      return {
        input: `${c.doc.title} (${int(c.doc.text.length)} ตัวอักษร)`,
        output: `${c.chunks.length} chunks (ทั้งคลัง ${c.totalChunks} chunks ขนาด ${c.chunkSize})`,
      }
    },
  }),
  embed: explanation({
    title: 'แปลงเป็น embedding',
    what: 'ส่ง chunk ทุกชิ้นเข้าโมเดล embedding ได้ vector ที่แทนความหมายของข้อความออกมาชิ้นละหนึ่งตัว จุดบนแผนที่คือ vector เหล่านั้นที่ย่อเหลือ 2 มิติด้วย PCA',
    why: 'คอมพิวเตอร์เทียบความหมายของข้อความตรง ๆ ไม่ได้ แต่เทียบ vector ได้ ข้อความที่ความหมายใกล้กันจะได้ vector ที่ชี้ไปทางเดียวกัน แม้ใช้คำต่างกัน',
    io: (p) => {
      const m = kind(p, 'vector-map')
      return { input: `${m.points.length} chunks`, output: `${m.points.length} vectors × ${m.dims} มิติ จาก ${m.model}` }
    },
  }),
  store: explanation({
    title: 'เก็บ vector',
    what: 'เก็บ vector ของทุก chunk ไว้คู่กับ chunk id เพื่อดึงข้อความต้นฉบับกลับมาได้ ขั้นนี้ทำครั้งเดียว ใช้ซ้ำกับทุกคำถาม',
    why: 'เมื่อมีคำถามเข้ามา ระบบต้องเทียบกับทุก chunk ได้ทันที ถ้าต้อง embed ทั้งคลังใหม่ทุกครั้งจะทั้งช้าและแพง',
    io: (p) => {
      const s = kind(p, 'vector-store')
      return { input: `${s.rows.length} vectors`, output: `ตาราง ${s.rows.length} แถว แถวละ ${s.dims} ค่า` }
    },
  }),
  'embed-query': explanation({
    title: 'แปลงคำถามเป็น embedding',
    what: 'ส่งคำถามเข้าโมเดลเดียวกับที่ใช้กับ chunk ได้ vector ของคำถามมาหนึ่งตัว ขั้นตอนฝั่งคำถามเริ่มตรงนี้',
    why: 'จะเทียบคำถามกับ chunk ได้ ทั้งสองต้องอยู่ในพื้นที่ vector เดียวกัน จึงต้องใช้โมเดลเดียวกัน โมเดล e5 ยังต้องเติม query: หน้าคำถาม และ passage: หน้า chunk ด้วย',
    io: (p) => {
      const m = kind(p, 'vector-map')
      return { input: `คำถาม ${int(m.query?.text.length ?? 0)} ตัวอักษร`, output: `vector ${m.dims} มิติ` }
    },
  }),
  score: explanation({
    title: 'วัด cosine similarity',
    what: 'คำนวณ cosine similarity ระหว่าง vector ของคำถามกับ vector ของทุก chunk แล้วเรียงจากมากไปน้อย',
    why: 'cosine บอกว่า vector สองตัวชี้ไปทางเดียวกันแค่ไหน ยิ่งใกล้ 1 ยิ่งมีความหมายใกล้กัน นี่เป็นเกณฑ์เดียวที่ Naive RAG ใช้ตัดสินว่า chunk ไหนเกี่ยวข้อง',
    io: (p) => {
      const r = kind(p, 'ranking')
      const scores = r.rows.map((row) => row.score)
      return {
        input: `vector คำถาม และ ${r.rows.length} chunk vectors`,
        output: `${r.rows.length} คะแนน สูงสุด ${Math.max(...scores).toFixed(4)} ต่ำสุด ${Math.min(...scores).toFixed(4)}`,
      }
    },
  }),
  'top-k': explanation({
    title: 'เลือก top-k',
    what: 'เก็บไว้เฉพาะ k chunk ที่คะแนนสูงสุด ที่เหลือถูกตัดทิ้งทั้งหมด ไม่ว่าคะแนนจะห่างจากเส้นตัดแค่ไหน',
    why: 'LLM อ่านได้จำกัดและทุก token มีราคา top-k คือการเลือกว่าจะให้ LLM เห็นอะไร chunk ที่ตกไป LLM จะไม่รู้ว่ามีอยู่ และ Naive ไม่เช็กเลยว่าชิ้นที่ผ่านเกี่ยวข้องจริงหรือไม่',
    io: (p) => {
      const r = kind(p, 'ranking')
      const k = r.cut?.k ?? r.rows.length
      return { input: `${r.rows.length} chunks พร้อมคะแนน`, output: `${k} chunks (ตัดทิ้ง ${r.rows.length - k})` }
    },
  }),
  prompt: explanation({
    title: 'ประกอบ prompt',
    what: 'นำ chunk ที่ผ่าน top-k มาเรียงตามอันดับเป็น context ใส่คำสั่งไว้ด้านบนและคำถามไว้ท้ายสุด ข้อความทั้งหมดนี้คือทุกอย่างที่ LLM จะได้เห็น',
    why: 'LLM ไม่ได้ค้นเอกสารเอง มันรู้เท่าที่อยู่ใน prompt ถ้าหลักฐานไม่อยู่ในนี้ คำตอบก็ไม่มีหลักฐานรองรับ',
    io: (p) => {
      const pr = kind(p, 'prompt')
      const chunks = pr.parts.filter((part) => part.kind === 'chunk').length
      return { input: `${chunks} chunks และคำถาม`, output: `prompt ยาว ${int(pr.chars)} ตัวอักษร` }
    },
  }),
  generate: explanation({
    title: 'LLM สร้างคำตอบ',
    what: 'LLM อ่าน prompt แล้วเขียนคำตอบ เว็บนี้ไม่เรียก LLM จริง คำตอบเขียนเตรียมไว้หลายฉบับ ระบบเลือกฉบับที่หลักฐานอยู่ใน prompt ครบ',
    why: 'ขั้นนี้คือจุดที่เห็นผลของทุกขั้นก่อนหน้า ถ้าการค้นพลาด LLM ก็ตอบพลาดตาม หรือแต่งคำตอบจากข้อมูลที่ไม่เกี่ยวข้อง',
    io: (p) => {
      const a = kind(p, 'answer')
      return {
        input: 'prompt จากขั้นก่อนหน้า',
        output: `คำตอบ 1 ฉบับ · เรียก LLM ${a.llmCalls} ครั้ง · หลักฐานครบ ${a.gold.filter((g) => g.inContext).length} จาก ${a.gold.length}`,
      }
    },
  }),
  triad: triadContent,
}
