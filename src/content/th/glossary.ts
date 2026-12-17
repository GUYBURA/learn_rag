// Short Thai explanations of the technical terms the course keeps in English, shared by every pipeline.
// `aliases` are the spellings that link to the entry wherever the term appears in running text (see glossSegments).

export type GlossaryEntry = {
  term: string // as shown in the explanation's heading
  full?: string // what an abbreviation stands for
  aliases: readonly string[]
  text: string // one or two sentences
}

export const GLOSSARY = {
  chunk: {
    term: 'chunk',
    aliases: ['chunks', 'chunk'],
    text: 'ท่อนข้อความที่ตัดออกมาจากเอกสาร เป็นหน่วยที่ระบบค้นหาและส่งให้ LLM อ่าน เช่น ข้อหนึ่งในตารางรหัสข้อผิดพลาดกับข้อความรอบ ๆ',
  },
  token: {
    term: 'token',
    aliases: ['tokens', 'token'],
    text: 'หน่วยย่อยของข้อความที่ระบบนับ BM25 ในเว็บนี้ใช้คำที่ PyThaiNLP ตัดไว้ เช่น แบตเตอรี่ หรือ E-42 ส่วน LLM ใช้ตัวตัดของตัวเองที่มักแบ่งละเอียดกว่าคำ และคิดราคาตามจำนวน token',
  },
  embedding: {
    term: 'embedding',
    aliases: ['embeddings', 'embedding'],
    text: 'การให้โมเดลแปลงข้อความเป็น vector ที่แทนความหมาย ข้อความที่ความหมายใกล้กันจะได้ vector ที่ชี้ไปทางใกล้กันแม้ใช้คำต่างกัน เช่น แบตเต็ม กับ ชาร์จเต็ม',
  },
  vector: {
    term: 'vector',
    aliases: ['vectors', 'vector'],
    text: 'ชุดตัวเลขเรียงกัน โมเดลในเว็บนี้ให้ 384 ตัวเลขต่อข้อความ ตัวเลขแต่ละตัวอ่านความหมายเองไม่ได้ ต้องเทียบทั้งชุดกับ vector อื่น',
  },
  cosine: {
    term: 'cosine similarity',
    aliases: ['cosine similarity', 'cosine'],
    text: 'วัดว่า vector สองตัวชี้ไปทางเดียวกันแค่ไหน ได้ค่าระหว่าง -1 ถึง 1 ยิ่งใกล้ 1 ยิ่งความหมายใกล้กัน โมเดลในเว็บนี้ให้คะแนนกระจุกอยู่ช่วงสูง จึงควรดูอันดับมากกว่าตัวเลข',
  },
  dense: {
    term: 'dense',
    aliases: ['dense'],
    text: 'การค้นด้วย embedding เรียกว่า dense เพราะ vector มีค่าทุกช่อง มันเทียบความหมาย จึงเจอ chunk ที่ใช้คำต่างกัน แต่ chunk ที่คล้ายคำถามอาจชนะ chunk ที่มีรหัสตรง เช่น FAQ ของ E-24 ชนะ E-42',
  },
  sparse: {
    term: 'sparse',
    aliases: ['sparse'],
    text: 'การค้นจากคำที่ตรงกัน เช่น BM25 เรียกว่า sparse เพราะถ้าเขียน chunk เป็นแถวที่มีช่องสำหรับทุกคำในคลัง ช่องเกือบทั้งหมดจะเป็น 0 มีค่าเฉพาะคำที่อยู่ใน chunk นั้น',
  },
  bm25: {
    term: 'BM25',
    aliases: ['BM25'],
    text: 'สูตรให้คะแนน chunk จากคำในคำถามที่พบใน chunk คำที่มีในไม่กี่ chunk เช่น E-42 ได้น้ำหนักมากกว่าคำที่มีแทบทุก chunk ส่วนคำที่ซ้ำหลายครั้งได้คะแนนเพิ่มแบบลดหลั่น',
  },
  rrf: {
    term: 'RRF',
    full: 'Reciprocal Rank Fusion',
    aliases: ['RRF'],
    text: 'วิธีรวมผลค้นหลายลิสต์ด้วยอันดับแทนคะแนน chunk ได้ 1/(k + อันดับ) จากแต่ละลิสต์ที่มันอยู่ แล้วนำมาบวกกัน เช่น อันดับ 1 เมื่อ k = 60 ได้ 1/61 ≈ 0.0164',
  },
  rerank: {
    term: 'rerank',
    aliases: ['reranker', 'rerank'],
    text: 'ให้อีกโมเดลหนึ่ง (cross-encoder) อ่านคำถามคู่กับ chunk ทีละคู่แล้วให้คะแนนใหม่ จากนั้นเรียงลิสต์ตามคะแนนนี้ ช้ากว่าการเทียบ vector มาก จึงใช้กับลิสต์สั้นที่ค้นมาแล้วเท่านั้น',
  },
  topK: {
    term: 'top-k',
    aliases: ['top-k'],
    text: 'จำนวน chunk อันดับต้นที่เก็บไว้ส่งให้ LLM เช่น top-k = 2 คือส่ง 2 chunks ที่คะแนนสูงสุด ชิ้นที่เหลือ LLM จะไม่ได้เห็นเลย',
  },
  topN: {
    term: 'top-n',
    aliases: ['top-n'],
    text: 'ในหน้า Hybrid คือจำนวนอันดับที่ BM25 และ dense แต่ละทางส่งเข้าไปรวมกันใน RRF ต่างจาก top-k ซึ่งเป็นจำนวน chunk สุดท้ายที่ส่งให้ LLM',
  },
  prompt: {
    term: 'prompt',
    aliases: ['prompt'],
    text: 'ข้อความทั้งหมดที่ส่งให้ LLM ในครั้งเดียว ในเว็บนี้คือคำสั่ง ตามด้วยข้อมูลที่ค้นมา แล้วปิดท้ายด้วยคำถาม',
  },
  llm: {
    term: 'LLM',
    full: 'Large Language Model',
    aliases: ['LLM'],
    text: 'โมเดลที่อ่านข้อความแล้วเขียนข้อความต่อ ใน RAG มันเขียนคำตอบจาก prompt และรู้เฉพาะสิ่งที่อยู่ใน prompt กับสิ่งที่เรียนมาตอนฝึก เว็บนี้ไม่ได้เรียก LLM จริง คำตอบเขียนเตรียมไว้',
  },
  context: {
    term: 'context',
    aliases: ['context'],
    text: 'ข้อมูลใน prompt ที่ LLM ใช้ตอบ ใน Naive และ Hybrid คือ chunk ที่ผ่าน top-k ส่วน pipeline อื่นอาจเป็น strip หน้าเว็บ แถวตารางสินค้า หรือ report หลักฐานที่ไม่อยู่ใน context คำตอบอ้างไม่ได้',
  },
  pca: {
    term: 'PCA',
    full: 'Principal Component Analysis',
    aliases: ['PCA'],
    text: 'วิธีย่อข้อมูลหลายมิติให้เหลือน้อยมิติ โดยเก็บทิศที่ข้อมูลกระจายมากที่สุดไว้ เว็บนี้ใช้ย่อ vector 384 มิติให้เหลือ 2 มิติเพื่อวาดแผนที่ ระยะบนแผนที่จึงเป็นแค่ภาพประมาณ',
  },
  crag: {
    term: 'CRAG',
    full: 'Corrective Retrieval Augmented Generation',
    aliases: ['CRAG'],
    text: 'RAG ที่ตรวจผลค้นก่อนส่งให้ LLM ถ้าผลค้นดีจะคัดเฉพาะส่วนที่เกี่ยว ถ้าแย่จะทิ้งแล้วไปค้นเว็บ ถ้าก้ำกึ่งจะทำทั้งสองทาง เสนอโดย Yan และคณะ ปี 2024',
  },
  evaluator: {
    term: 'evaluator',
    aliases: ['evaluator'],
    text: 'โมเดลที่ให้คะแนนว่าข้อความเกี่ยวกับคำถามแค่ไหน งานวิจัย CRAG fine-tune T5-large เพื่องานนี้ เว็บนี้ใช้ reranker ตัวเดียวกับหน้า Hybrid แทน คะแนนจึงอยู่ระหว่าง 0 ถึง 1',
  },
  threshold: {
    term: 'threshold',
    aliases: ['thresholds', 'threshold', 'upper', 'lower'],
    text: 'เส้นแบ่งคะแนนที่ใช้ตัดสิน CRAG มีสองเส้น ถ้ามี chunk เกิน upper ถือว่าค้นถูก ถ้าทุก chunk ต่ำกว่า lower ถือว่าค้นผิด ระหว่างสองเส้นคือก้ำกึ่ง',
  },
  refine: {
    term: 'refine',
    aliases: ['refine'],
    text: 'ขั้นคัดข้อมูลของ CRAG ตัดข้อความเป็น strip ให้คะแนนทีละ strip ทิ้งท่อนที่คะแนนต่ำ แล้วต่อท่อนที่เหลือกลับตามลำดับเดิม LLM จึงได้อ่านแต่ส่วนที่เกี่ยว',
  },
  strip: {
    term: 'strip',
    aliases: ['strips', 'strip'],
    text: 'ท่อนข้อความที่เล็กกว่า chunk ในเว็บนี้คือหนึ่งบรรทัดของเอกสาร หรือหนึ่งย่อหน้าของหน้าเว็บ CRAG ให้คะแนนทีละ strip เพื่อเก็บเฉพาะส่วนที่ตอบคำถาม',
  },
  agent: {
    term: 'agent',
    aliases: ['agents', 'agent'],
    text: 'LLM ที่ทำงานเป็นวง คิดว่ายังขาดอะไร เลือก tool มาใช้ ดูผล แล้วตัดสินว่าพอหรือยัง ขั้นถัดไปจึงขึ้นกับสิ่งที่มันเพิ่งเจอ ไม่ได้กำหนดไว้ล่วงหน้า',
  },
  tool: {
    term: 'tool',
    aliases: ['tools', 'tool'],
    text: 'ความสามารถที่โปรแกรมเปิดให้ LLM เรียกใช้ เช่น ค้นเอกสาร เปิดตารางสินค้า หรือค้นเว็บ LLM แค่เขียนว่าจะเรียก tool ไหนด้วยค่าอะไร โปรแกรมเป็นคนเรียกจริงแล้วส่งผลกลับไปให้อ่าน',
  },
  iteration: {
    term: 'iteration',
    aliases: ['max iterations', 'iterations', 'iteration'],
    text: 'หนึ่งรอบของ agent คือคิด เรียก tool ดูผล และตัดสินว่าพอหรือยัง max iterations คือจำนวนรอบสูงสุดที่ยอมให้วน กันไม่ให้ agent วนไม่จบและเรียก LLM ไม่หยุด',
  },
  entity: {
    term: 'entity',
    aliases: ['entities', 'entity'],
    text: 'สิ่งที่มีชื่อซึ่ง LLM ดึงออกมาจากเอกสาร เช่น รุ่นสินค้า ชิ้นส่วน บริษัท หรือรหัสข้อผิดพลาด เป็นจุดหนึ่งในกราฟ ชื่อเดียวกันจากหลาย chunk รวมเป็นจุดเดียว',
  },
  relation: {
    term: 'relation',
    aliases: ['relations', 'relation'],
    text: 'ความเกี่ยวข้องระหว่าง entity สองตัวที่ LLM เขียนจากข้อความในเอกสาร เช่น ชุดแบตเตอรี่ 6,400 mAh สั่งจากวารีเซลล์ เป็นเส้น (edge) หนึ่งในกราฟ และชี้กลับไปยังข้อความต้นทางได้',
  },
  community: {
    term: 'community',
    aliases: ['communities', 'community'],
    text: 'กลุ่มของ entity ที่เชื่อมกันเองแน่นกว่าเชื่อมกับส่วนอื่นของกราฟ มักตรงกับเรื่องหนึ่งในคลัง เช่น แบตเตอรี่ของรุ่นหนึ่งกับบริษัทที่ผลิต',
  },
  leiden: {
    term: 'Leiden',
    aliases: ['Leiden'],
    text: 'อัลกอริทึมแบ่งกราฟเป็น community ให้ edges ภายในกลุ่มแน่นกว่า edges ที่ออกไปนอกกลุ่ม resolution ยิ่งสูงยิ่งได้กลุ่มเล็กลงและมากขึ้น เว็บนี้คำนวณไว้ล่วงหน้าด้วย seed คงที่',
  },
  report: {
    term: 'community report',
    aliases: ['community report', 'reports', 'report'],
    text: 'สรุปที่ LLM เขียนจาก entity และ relation ใน community หนึ่ง หนึ่งฉบับต่อกลุ่ม เขียนตอน indexing ก่อนมีคำถาม ในเว็บนี้เขียนด้วยมือ',
  },
  mapReduce: {
    term: 'map-reduce',
    aliases: ['map-reduce'],
    text: 'วิธีตอบเป็นสองขั้น map ให้ LLM ตอบจากข้อมูลทีละส่วนแยกกัน reduce รวมคำตอบย่อยเป็นคำตอบเดียว LLM จึงไม่ต้องอ่านทุกส่วนในครั้งเดียว',
  },
  localSearch: {
    term: 'local search',
    aliases: ['local search'],
    text: 'การค้นของ Graph RAG ที่เริ่มจาก entity ใกล้คำถาม แล้วรวบ relation, report และ chunk รอบ ๆ มาเป็น context เหมาะกับคำถามถึงสิ่งที่ระบุชื่อได้',
  },
  globalSearch: {
    term: 'global search',
    aliases: ['global search'],
    text: 'การค้นของ Graph RAG ที่ถามทุก report ในระดับหนึ่งแบบ map-reduce เหมาะกับคำถามเรื่องภาพรวมของทั้งคลัง แต่ทุกครั้งที่ถามต้องเรียก LLM หลายครั้ง และจำนวนครั้งโตตามจำนวน report',
  },
} as const satisfies Record<string, GlossaryEntry>

export type TermId = keyof typeof GLOSSARY

export type GlossSegment = string | { termId: TermId; text: string }

// Longest alias first, so 'cosine similarity' wins over 'cosine' and 'chunks' over 'chunk'.
const ALIASES = (Object.entries(GLOSSARY) as [TermId, GlossaryEntry][])
  .flatMap(([termId, e]) => e.aliases.map((alias) => ({ termId, alias })))
  .sort((a, b) => b.alias.length - a.alias.length)
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
// Latin letters, digits and hyphens on either side mean the alias is part of another word (top-k inside "top-kx").
const PATTERN = new RegExp(`(?<![A-Za-z0-9-])(${ALIASES.map((a) => escape(a.alias)).join('|')})(?![A-Za-z0-9-])`, 'g')
const BY_ALIAS = new Map(ALIASES.map((a) => [a.alias, a.termId]))

// Splits each text into plain runs and glossary terms. Only the first appearance of a term across all the texts
// links, so a paragraph is not a field of underlines.
export function glossSegments(texts: readonly string[]): GlossSegment[][] {
  const seen = new Set<TermId>()
  return texts.map((text) => {
    const out: GlossSegment[] = []
    let last = 0
    for (const match of text.matchAll(PATTERN)) {
      const termId = BY_ALIAS.get(match[0]) as TermId
      if (seen.has(termId)) continue
      seen.add(termId)
      if (match.index > last) out.push(text.slice(last, match.index))
      out.push({ termId, text: match[0] })
      last = match.index + match[0].length
    }
    if (last < text.length) out.push(text.slice(last))
    return out
  })
}
