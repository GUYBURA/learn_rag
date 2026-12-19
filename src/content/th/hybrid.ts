// What each Hybrid step does and why it exists, keyed by step id. `what` and `why` stay under 80 words together
// (content.test.ts counts them); the numbers live in `io`, which reads them from the step's real payload.

import { CONTEXT_CHUNKS } from '../../pipelines/generate'
import type { HybridStepId } from '../../pipelines/hybrid'
import { explanation, int, kind, type Explanation } from './explain'
import { triadContent } from './triad'
import { naiveContent } from './naive'

export const hybridContent: Record<HybridStepId, Explanation> = {
  tokenize: explanation({
    title: 'สร้างดัชนี BM25',
    what: 'นำ chunk ขนาด M ชุดเดียวกับ Naive มาตัดเป็นคำ แล้วจดว่าแต่ละคำอยู่ใน chunk ไหน ภาษาไทยไม่เว้นวรรคระหว่างคำ จึงตัดคำไว้ล่วงหน้าด้วย PyThaiNLP',
    why: 'BM25 หา chunk จากคำที่ตรงกับคำถาม จึงต้องรู้ว่าคำไหนอยู่ที่ใด รหัสอย่าง E-42 ต้องกันไว้เป็นคำเดียว ถ้าไม่กัน newmm จะตัดเป็น E- กับ 42 แยกกัน',
    io: (p) => {
      const t = kind(p, 'tokens')
      return {
        input: `${t.totalChunks} chunks ขนาด M`,
        output: `ดัชนี ${int(t.vocabulary)} คำไม่ซ้ำ · ${t.chunk.id} ได้ ${t.chunk.terms.length} คำ`,
      }
    },
  }),
  embed: explanation({
    title: 'สร้างดัชนี vector',
    what: 'แปลง chunk ชุดเดียวกันเป็น embedding ด้วยโมเดลเดียวกับ Naive แล้วเก็บไว้ ดัชนีนี้กับดัชนี BM25 สร้างแยกกันจากข้อมูลชุดเดียวกัน',
    why: 'Hybrid ค้นสองทางพร้อมกัน BM25 เก่งเรื่องคำที่ต้องตรงตัว dense เก่งเรื่องความหมายที่ใช้คำต่างกัน แต่ละทางจึงต้องมีดัชนีของตัวเอง',
    io: (p) => {
      const s = kind(p, 'vector-store')
      return { input: `${s.rows.length} chunks`, output: `${s.rows.length} vectors × ${s.dims} มิติ จาก ${s.model}` }
    },
  }),
  bm25: explanation({
    title: 'ค้นด้วย BM25',
    what: 'ค้นแบบ sparse นับว่าคำในคำถามอยู่ใน chunk ไหนบ้าง คำที่มีในไม่กี่ chunk ได้น้ำหนักมาก แล้วเรียงคะแนนจากมากไปน้อย เก็บ top-n อันดับไว้ส่งต่อ',
    why: 'dense ให้คะแนนตามความหมายของทั้งประโยค chunk ที่เขียนคล้ายคำถามจึงชนะ chunk ที่มีคำสำคัญตรงตัวได้ BM25 สนแค่คำที่ตรงกัน คำหายากอย่างรหัสจึงมีน้ำหนักมาก',
    io: (p) => {
      const r = kind(p, 'ranking')
      const hits = r.rows.length
      return {
        input: `คำถาม ${r.lexical?.terms.length ?? 0} คำ และ ${hits + (r.lexical?.unmatched ?? 0)} chunks`,
        output: `เจอ ${hits} chunks ที่มีคำตรงกัน ส่งต่อ ${Math.min(r.cut?.k ?? hits, hits)} อันดับแรก`,
      }
    },
  }),
  dense: explanation({
    title: 'ค้นด้วย dense (cosine)',
    what: 'เทียบ vector ของคำถามกับทุก chunk ด้วย cosine แบบเดียวกับ Naive แล้วเก็บ top-n อันดับไว้ส่งต่อ ขั้นนี้กับ BM25 ทำงานคู่ขนาน ไม่ได้ใช้ผลของกันและกัน',
    why: 'dense จับความหมายได้แม้คำถามใช้คำต่างจากเอกสาร แต่ลำดับอาจต่างจาก BM25 มาก ลองดูว่า chunk ไหนเลื่อนขึ้นหรือลงจากขั้นก่อน',
    io: (p) => {
      const r = kind(p, 'ranking')
      return { input: `vector คำถาม และ ${r.rows.length} chunk vectors`, output: `${r.rows.length} คะแนน ส่งต่อ ${r.cut?.k ?? r.rows.length} อันดับแรก` }
    },
  }),
  'fuse-rrf': explanation({
    title: 'รวมสองลิสต์ด้วย RRF',
    what: 'chunk แต่ละชิ้นได้ 1/(k + อันดับ) จากทุกลิสต์ที่มันอยู่ แล้วนำมาบวกกัน ลิสต์ที่ไม่มี chunk นั้นให้ 0 จากนั้นเรียงตามผลรวม',
    why: 'คะแนน BM25 กับ cosine อยู่คนละสเกล บวกกันตรง ๆ ไม่ได้ RRF ใช้แค่อันดับจึงไม่ต้องปรับสเกล chunk ที่ทั้งสองลิสต์เจอได้คะแนนสองทาง k ยิ่งเล็ก อันดับต้นของลิสต์เดียวยิ่งได้เปรียบ',
    io: (p) => {
      const f = kind(p, 'fusion')
      const both = f.rows.filter((r) => r.ranks.every((x) => x !== null)).length
      return {
        input: f.lists.map((l) => `${l.name} ${l.rows.length} อันดับ`).join(' + '),
        output: `${f.rows.length} chunks ไม่ซ้ำ (อยู่ในทั้งสองลิสต์ ${both}) · k = ${f.k}`,
      }
    },
  }),
  rerank: explanation({
    title: 'Rerank',
    what: 'ถ้าเปิด reranker จะอ่านคำถามคู่กับ chunk ทีละคู่แล้วให้คะแนนใหม่ ลิสต์จาก RRF จะเรียงตามคะแนนนี้ ค่าเริ่มต้นปิดไว้ ลำดับจาก RRF จึงส่งต่อไปตามเดิม',
    why: 'reranker มักแม่นกว่าการเทียบ vector เพราะอ่านคำถามกับ chunk พร้อมกัน แต่ก็เป็นอีกโมเดลหนึ่งที่ผิดได้ ลองเปิดกับคำถามรหัส E-42 แล้วดูว่า chunk ที่ตอบได้ไปอยู่อันดับไหน',
    io: (p) => {
      const r = kind(p, 'ranking')
      const on = r.reorder?.on ?? false
      return {
        input: `${r.rows.length} chunks ลำดับจาก RRF`,
        output: on ? `${r.rows.length} chunks เรียงใหม่ด้วย ${r.reorder?.by ?? ''}` : 'ปิดอยู่: ลำดับเท่าเดิม',
      }
    },
  }),
  'top-k': explanation({
    title: 'เลือก top-k',
    what: `เก็บ ${CONTEXT_CHUNKS} chunks แรกไว้ส่งให้ LLM เท่ากับ top-k เริ่มต้นของ Naive ที่เหลือถูกตัดทิ้ง ไม่ว่าคะแนนจะห่างจากเส้นตัดแค่ไหน`,
    why: 'ตั้งให้เท่ากับ Naive เพื่อเทียบกันได้ตรง ๆ ถ้า Hybrid ตอบดีกว่า ก็เพราะได้ chunk ที่ตรงกว่า ไม่ใช่เพราะได้ข้อความมากกว่า',
    io: (p) => {
      const r = kind(p, 'ranking')
      const k = r.cut?.k ?? r.rows.length
      return { input: `${r.rows.length} chunks จาก RRF${r.basis === 'ranks' ? '' : ' และ rerank'}`, output: `${k} chunks (ตัดทิ้ง ${r.rows.length - k})` }
    },
  }),
  prompt: explanation({
    title: 'ประกอบ prompt',
    what: 'นำ chunk ที่ผ่าน top-k มาเรียงตามอันดับ ใส่คำสั่งไว้ด้านบนและคำถามไว้ท้ายสุด รูปแบบเดียวกับ Naive ทุกตัวอักษร ต่างกันแค่ chunk ที่ได้มา',
    why: naiveContent.prompt.why,
    io: naiveContent.prompt.io,
  }),
  generate: explanation({
    title: 'LLM สร้างคำตอบ',
    what: naiveContent.generate.what,
    why: 'ขั้นนี้คือจุดที่เห็นผลของการค้นสองทาง กดปุ่ม เทียบ ด้านบนเพื่อวางคำตอบคู่กับ pipeline อื่น เช่น Naive ในคำถามเดียวกัน',
    io: naiveContent.generate.io,
  }),
  triad: triadContent,
}
