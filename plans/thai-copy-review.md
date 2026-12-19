# Thai copy review for owner approval (Phase 7)

## Applied

The owner approved must-fix 1-5 and should-fix 1-11. Both are applied. Nothing else in this file is applied (not should-fix 12-25, not the nits). Parts A to J below still show the copy as it was at `95833f1`.

Must-fix, with any deviation from the suggested wording:

1. Glossary `dense`, shortened because glossary entries are capped at 45 words: "มันเทียบความหมาย จึงเจอ chunk ที่ใช้คำต่างกัน แต่ chunk ที่คล้ายคำถามอาจชนะ chunk ที่มีรหัสตรง เช่น FAQ ของ E-24 ชนะ E-42".
2. Glossary `context` as suggested. Its last sentence is shortened for the same cap.
3. `map` now says "เว็บนี้ส่ง report ให้ LLM ทีละฉบับ GraphRAG จริงรวมหลายฉบับต่อครั้งตามขนาด context จึงเรียกน้อยกว่านี้ แต่ยังโตตามจำนวน report" (79 words). Glossary `globalSearch` says "ทุกครั้งที่ถามต้องเรียก LLM หลายครั้ง และจำนวนครั้งโตตามจำนวน report". It does not use "กลุ่มของ report", because should-fix 2 reserves กลุ่ม for community. `generate` why is unchanged because it states this site's own count.
4. As suggested.
5. The suggested wording would say the FJ-700 review reached the prompt. The search does return both pages, but only the shop page's first paragraph (0.506) passes the 0.20 filter. The review's paragraphs score at most 0.0011. The note now says "ส่วนเว็บได้หน้าร้านขายแบตเตอรี่ทดแทนกับรีวิว FJ-700 แต่ย่อหน้าที่ผ่านเกณฑ์กรองมีแค่ย่อหน้าแรกของหน้าร้าน ซึ่งไม่ได้บอกว่าแบตเตอรี่ของบริษัทผลิตที่ไหน".

Should-fix 1-11 are applied as suggested, plus the same terms wherever else they appeared in learner-visible copy:

- Graph `match` and the entity ranking cut say "entity ตั้งต้น", not "จุดเริ่ม".
- Corrective `decide` and `prompt` quote «ถ้าไม่รู้ให้ตอบว่าไม่รู้».
- Every answers note names the "ทะเบียนผู้จัดหาชิ้นส่วน" in full.
- The level names moved to `src/content/th/levels.ts`, so the scenes use them without importing the pipeline module.
- These stay unchanged: scripted LLM text in `graph.json` and `agent.json` (report texts with "กลุ่มนี้", partials with "รายงานนี้"), which is the LLM's own words like `NO_PARTIAL`; กลุ่ม right after community in the glossary `community` and `report` entries; and เส้น as the counting word for relations.

Goal: the owner reads every piece of Thai a learner sees, in order, and approves it or picks fixes. Nothing here has been applied. Fixes follow the owner's decision.

**How this file was produced.** Parts A to J below were generated from the real modules at commit `95833f1`, not retyped. A node script (`node --import ./hooks.mjs dump.ts`, kept outside the repo in the session scratchpad) imports `src/content/th/*`, `src/pipelines/*`, `src/data/fixtures.ts` and the JSON sources through node's type stripping. A small resolve/load hook adds the missing `.ts` extensions and JSON import attributes, and rewrites the one parameter property in `src/data/fixtures.ts` in memory. Each step's `io()` is rendered from a real trace, with the question and params named beside it. Part I lists every source line under `src/components`, `src/pages`, `src/scenes` and `src/pipelines` that holds Thai. Two more scratch scripts produced the evidence quoted in the findings. `matrix.ts` runs every pipeline across a grid of its controls and records which scripted answer and which note each setting shows (the table is near the end). `facts.ts` prints the rankings, matched BM25 terms, CRAG branches, kept strips, agent context and Graph context that the copy quotes. To refresh this file after a copy change, rerun those scripts. Do not edit Parts A to J by hand.

**Not covered.** The corpus documents themselves (`src/data/source/corpus.json`) are shown only by title (Part J). Four documents were read for this review (error codes, FAQ, suppliers, products) and the four ticket logs. Any wording change to the corpus, the questions or the rewritten queries changes embeddings and scores. It needs `build-fixtures` and a rerun of the lesson tests, so those items are marked "corpus cost".

**80-word limit.** Every step's what + why is within 80 words by the ICU segmenter (the count is printed under each step in Part A). Two steps sit exactly at 80: Hybrid `rerank` and Graph `extract`. Any fix that adds a word there fails `content.test.ts`.

## Counts

- Must-fix (wrong or misleading): 5
- Should-fix (awkward, inconsistent, or unclear): 25
- Nit: 20

## Must-fix

1. `src/content/th/glossary.ts:40` (`dense`): "แต่อาจสับสนคำที่ต้องตรงตัว เช่น E-42 กับ E-24" teaches that e5 cannot tell the two codes apart. AGENTS.md says not to teach that. In the real trace the dense list ranks the E-24 FAQ (#2, 0.8328) above the E-42 chunk (#3, 0.8268) because the FAQ's question is worded like ours ("แอปขึ้น E-24 แปลว่าอะไร"). Hybrid `bm25` why already says this correctly. -> "มันเทียบความหมายทั้งประโยค จึงเจอ chunk ที่ใช้คำต่างจากคำถามได้ แต่ chunk ที่เขียนคล้ายคำถามก็อาจชนะ chunk ที่มีคำสำคัญตรงตัว เช่น FAQ ของ E-24 ที่ถามแบบเดียวกันได้อันดับเหนือคำอธิบาย E-42"
2. `src/content/th/glossary.ts:87` (`context`): "ในเว็บนี้คือ chunk ที่ผ่าน top-k" is wrong in three of five pipelines, and the glossary opens from each of them. Corrective's context is strips and web paragraphs, Agentic's is accumulated chunks, product rows and web pages, and Graph's is reports, relations and source chunks. -> "ใน Naive และ Hybrid คือ chunk ที่ผ่าน top-k ส่วน pipeline อื่นอาจเป็น strip หน้าเว็บ แถวตารางสินค้า หรือ report"
3. `src/content/th/glossary.ts:174` (`globalSearch`) "เรียก LLM หนึ่งครั้งต่อ report ทุกครั้งที่ถาม", `src/content/th/graph.ts:129-130` (`map`) "ให้ LLM ตอบคำถามจาก report ทีละฉบับ ... แลกกับ LLM หนึ่งครั้งต่อ report" and `graph.ts:163` (`generate` why): these present one call per report as how GraphRAG works. In GraphRAG, community reports are shuffled and packed into chunks of a fixed token size, with one map call per chunk (Edge et al. 2024 and the GraphRAG global search docs). One report per call is this site's simplification. -> keep the numbers, and add once in `map`: "เว็บนี้ส่ง report ทีละฉบับ GraphRAG จริงรวมหลายฉบับต่อครั้งตามขนาด context จำนวนครั้งจึงน้อยกว่านี้ แต่ยังโตตามจำนวน report" (mind the 80-word cap: `map` is at 79). Make glossary `globalSearch` say "อย่างน้อยหนึ่งครั้งต่อกลุ่มของ report".
4. `src/data/source/answers.json` `battery-all-modes` `notes.hybrid`: "BM25 เจอจากคำว่า FJ-500 และ เต็ม" leaves out half of the real match. For the chunk that holds the answer (`M:manual-fj500:2`, BM25 #2), the matched terms are เต็ม, เครื่อง, FJ-500 and ชั่วโมง. ชั่วโมง matches the charging time ("ชาร์จ...ประมาณ 4 ชั่วโมง"), while the Naive note on the same answer says the document writes นาที, not ชั่วโมง. -> "ส่วน BM25 เจอจากคำว่า เต็ม เครื่อง FJ-500 และ ชั่วโมง ซึ่งคำหลังนี้มาจากเวลาชาร์จ 4 ชั่วโมง ไม่ใช่เวลาทำงาน" (this also teaches that a word match is not a meaning match).
5. `src/data/source/answers.json` `multi-hop-fallback` `notes.corrective`: "ส่วนเว็บได้แค่หน้าร้านขายแบตเตอรี่ทดแทน". The trace (lower 0.98, upper 0.99) returns two pages: the replacement-battery shop and "รีวิว ฝุ่นจาง FJ-700 รุ่นท็อปคุ้มไหม". -> "ส่วนเว็บได้หน้าร้านขายแบตเตอรี่ทดแทนกับรีวิว FJ-700 ซึ่งไม่ได้บอกว่าแบตเตอรี่ของบริษัทผลิตที่ไหน"

## Should-fix

Terminology. Each item names one concept that appears under two names. AGENTS.md keeps technical terms in English, so the suggestion is the English term unless noted.

1. report vs รายงาน: content and glossary say "report" (`graph.ts` titles, io). Scenes say "รายงาน": `src/scenes/GraphScenes.tsx:328` "เขียนรายงาน", `:418`, `:591` "รายงาน community", `:689` "รายงานระดับ", `:710` "รายงาน:", `:716`, `src/scenes/PromptScene.tsx:21` "รายงาน community", `src/scenes/RankingScene.tsx:53`, and `answers.json` notes.graph (6 places). -> "report" in UI and notes. Keep `NO_PARTIAL` ("รายงานนี้ไม่มีข้อมูล...") as is, because it is the LLM's own answer text.
2. community vs กลุ่ม: `graph.ts` titles and io say "community", the same file's prose says "กลุ่ม" (`communities` what and why, `reports` what), `src/pages/GraphPage.tsx:40` hint "9 กลุ่ม", and answers notes say "รายงานของกลุ่ม". -> "community" in labels, io, hints and notes. "กลุ่ม" may stay inside a sentence that has just used "community".
3. edge vs เส้น: `graph.ts` `merge` io "86 เส้น" and `communities` io "· 86 เส้น" against `GraphScenes.tsx:156` "86 edges", `:225` "รวมเหลือ 86 edges" and `:239` "edge เดียว". The learner sees two names for the same number on one screen. -> pick one ("edges", or "เส้น (edge)" the first time) and use it in both places.
4. "seed" has two meanings inside Graph. It is the RNG seed in `graph.ts` `merge` what, `GraphScenes.tsx:194` and the glossary `leiden`, and it is the starting entities in `GraphScenes.tsx:464, 476-485, 528, 553, 561, 567`. The explanation text calls the starting entities "entity ตั้งต้น" (`expand`) and "จุดเริ่ม" (`match`). -> "entity ตั้งต้น" in the scenes, and keep "seed" for randomness only.
5. one hop: `graph.ts` `expand` why "หนึ่งทอด" against `GraphScenes.tsx:528` "หนึ่งช่วง". -> "หนึ่งทอด" in both.
6. tool vs เครื่องมือ: `src/pipelines/agentic/index.ts:49` flow note "เลือกเครื่องมือเองอีกรอบ" is the only "เครื่องมือ" on the site. -> "เลือก tool เองอีกรอบ"
7. relation vs ความสัมพันธ์: `answers.json` notes.graph on `battery-fallback`, `error-code-e42` and `error-code-graph-summary` say "ความสัมพันธ์", while every Graph screen says "relation". -> "relation"
8. indexing vs ทำ index: `GraphScenes.tsx:326, 328, 335` say "ทำ index", while `graph.ts` and the FlowMap group say "indexing" and Hybrid says "ดัชนี". -> "indexing" for the phase ("เรียก LLM ตอน indexing") and "ดัชนี" for the thing built.
9. Graph level shown as a number: `GraphScenes.tsx:362` "Leiden ระดับ {level}" and `:689` "รายงานระดับ {level}" print 0 or 1. The control (`GraphPage.tsx`) and the explanation io print "หยาบ" or "ละเอียด", so the learner cannot match them. -> use `LEVEL_NAMES` ("ระดับหยาบ").
10. Document names: `graph.ts` `merge` why "ชื่อบริษัทในรายการสินค้า" and `answers.json` `multi-hop-both-documents` notes.graph "รายการสินค้า". The document is titled "ข้อมูลรุ่นสินค้า ปี 2569" and the other document is "ทะเบียนผู้จัดหาชิ้นส่วน". -> "ข้อมูลรุ่นสินค้า", matching the titles the learner sees in the prompt.
11. The "say you don't know" line is quoted two ways and unquoted once: `src/scenes/TriggerScene.tsx:166` "ถ้าไม่รู้ให้ตอบว่าไม่รู้", against `answers.json` `not-in-corpus-web` note "ถ้าแค่เติมบรรทัด ถ้าไม่รู้ให้บอกว่าไม่รู้ ใน prompt ของ Naive". The second, with no quote marks, reads as two nested conditions. -> one wording, always inside «…»: "ถ้าแค่เติมบรรทัด «ถ้าไม่รู้ให้ตอบว่าไม่รู้» ใน prompt ของ Naive"

Other should-fix:

12. `src/content/th/naive.ts:27` (`chunk` io) and `src/content/th/graph.ts:22` (`chunks` io): "ข้อมูลรุ่นสินค้า ปี 2569 808 ตัวอักษร" runs the year into the length. -> "ข้อมูลรุ่นสินค้า ปี 2569 (808 ตัวอักษร)"
13. `src/content/th/graph.ts:102` (`context` why): "คำถามภาพรวมใน local search จึงได้แค่ report ที่ได้ที่ก่อน" is hard to parse ("ได้...ได้ที่"). -> "คำถามภาพรวมใน local search จึงได้เห็นแค่ report ฉบับแรก ๆ ที่ใส่ทันงบ"
14. `src/content/th/corrective.ts:46` (`evaluate` why): the last sentence "อันดับเดิมคืออันดับจาก cosine" hangs. It explains the scene's "เดิม #" badge, which the reader has not been pointed to. -> "ป้าย เดิม # ในภาพคืออันดับจาก cosine"
15. `src/pipelines/graph/index.ts:80` (flow note): "คำถามหนึ่งเดินทางเดียว" is unnatural. -> "แต่ละครั้งเดินได้ทางเดียว เลือกทางที่ปุ่ม search ด้านบน"
16. `src/content/th/glossary.ts:76` (`prompt`): "ในเว็บนี้คือคำสั่ง ตามด้วย chunk ที่ค้นมา" has the same problem as must-fix 2, but is less wrong. -> "ตามด้วยข้อมูลที่ค้นมา"
17. `src/content/th/glossary.ts:144` (`relation`): the example "FJ-700 ใช้แบตเตอรี่จากบริษัทหนึ่ง" implies one edge from product to company. In the real graph it is two relations (FJ-700 → ชุดแบตเตอรี่ 6,400 mAh → วารีเซลล์), and that two-step path is the multi-hop lesson. -> "เช่น ชุดแบตเตอรี่ 6,400 mAh สั่งจากวารีเซลล์"
18. `src/content/th/agentic.ts:27` (`act` what) "ตารางสินค้าและผลค้นเว็บในเว็บนี้เขียนเตรียมไว้" and `src/scenes/AgentScenes.tsx:89` "ตารางนี้เขียนเตรียมไว้": every product row is a verbatim span of the products document (`agent.json` `products[].row`). Only the choice of rows is scripted. -> "แถวในตารางสินค้าคัดมาจากเอกสารข้อมูลรุ่นสินค้า ส่วนผลค้นเว็บเขียนเตรียมไว้"
19. Graph global `generate`: it reuses Naive's what ("LLM อ่าน prompt แล้วเขียนคำตอบ") and io input "prompt จากขั้นก่อนหน้า". Right after `reduce` ("ส่งให้ LLM เขียนเป็นคำตอบเดียว"), this reads as one more LLM call, but `llmCalls` is reports + 1, so the reduce call is the answer. Global mode has no prompt step. -> a global-only what: "นี่คือคำตอบจากการเรียก reduce ครั้งเดียวกัน ไม่ได้เรียก LLM เพิ่ม"
20. Behaviour, not copy (owner decision): Graph global `filter` keeps the top 3 by reranker rank, so "รายงานนี้ไม่มีข้อมูลที่ตอบคำถามนี้" partials go into `reduce` (multi-hop 1 of 3, error-code 2 of 3, not-in-corpus 3 of 3). The GraphRAG paper drops map answers scored 0 before reduce. `graph.ts` `filter` why explains the rank cut but not this. -> either drop no-data partials before the top-3 cut (the paper's score-0 filter), or add to `filter` what: "คำตอบย่อยที่ไม่มีข้อมูลก็อาจติด 3 อันดับ"
21. `answers.json` `error-code-e24-confusion` note: "ต่างกันแค่ตัวเลขสลับที่". The FAQ asks "แอปขึ้น E-24 แปลว่าอะไร" and the question asks "แอปขึ้น E-42 หมายความว่าอะไร", so แปลว่า/หมายความว่า also differ. -> "เขียนเกือบเหมือนคำถามของเรา ต่างกันที่ตัวเลขสลับที่และคำลงท้าย"
22. `answers.json` `not-in-corpus-fallback` notes.corrective and notes.graph: "ตอบถูกแบบไม่มีคำตอบ" is awkward next to the badge "ตอบถูก". -> "ตอบถูก: บอกว่าไม่มีข้อมูลแทนการแต่งคำตอบ ..."
23. `src/content/th/questions.ts`: the labels mix two styles. `battery` paraphrases the content ("แบตเตอรี่อยู่ได้นานแค่ไหน"), while the other four name the question type ("รหัส E-42", "ไม่มีในเอกสาร", "ต้องต่อสองเอกสาร", "ภาพรวมทั้งคลัง"). -> give battery a type label, e.g. "ถามคนละคำกับเอกสาร"
24. "ตั๋ว" for a support ticket (corpus ticket logs, `graph.json` entity names and reports, answers, agent judgments). Thai readers know ตั๋ว as a travel ticket. "บันทึกตั๋วลูกค้า" reads like a literal translation. Thai support teams say "เคส" or "ticket". -> owner decision. Corpus cost: ticket names are in the corpus text and in entity names.
25. Hybrid on `themes` shows only generic notes (`themes-january`, `themes-hair-and-app`, `themes-connection-wins`). They talk about top-k and say nothing about why BM25 + dense + rerank cannot help an overview question, which is the one thing the Hybrid page can add. -> add `notes.hybrid` to `themes-january`: "ทั้ง BM25 และ dense หาชิ้นที่ตรงกับคำถามที่สุด ไม่ได้ช่วยให้เห็นทั้งคลัง"

## Nit

1. `src/content/th/hybrid.ts:13` (`tokenize` why) "newmm จะตัดเป็น e- กับ 42": raw newmm gives `E-` and `42` (checked with the tools venv). -> "E- กับ 42"
2. `src/content/th/corrective.ts:124` (`prompt` io) renders "1 strips จากคลัง และ 0 จากเว็บ", which has the wrong plural and no unit on the second count. -> "strip จากคลัง 1 ท่อน และจากเว็บ 0 ท่อน", or count1 as in `PromptScene.tsx`.
3. `src/scenes/GraphScenes.tsx:224` "ต่างๆ": the rest of the site writes "ต่าง ๆ" (space before ๆ). -> "ต่าง ๆ"
4. `graph.ts` `expand` title "ขยายไปรอบ entity" -> "ขยายจาก entity ตั้งต้น"
5. `graph.ts` `filter` title "เรียงตามความสำคัญ": the step also cuts to 3. -> "เรียงและคัดตามความสำคัญ"
6. "ท่อน" names both chunk (`naive.ts` `chunk` what) and strip (`corrective.ts` `filter-strips` "ไม่เกิน 5 ท่อน", `filter-web`). -> "strip" in Corrective counts.
7. `glossary.ts:104` (`evaluator`) "ฝึก T5-large ขึ้นมา" suggests training from scratch. -> "fine-tune T5-large"
8. `corrective.ts:88` (`rewrite` what) "ไม่เกินสามคำ": the rewrites are three keyword phrases ("ฝุ่นจาง FJ-500, แบตเตอรี่, ระยะเวลาใช้งาน"), not three words. -> "ไม่เกินสามคำสำคัญ"
9. `answers.json` `battery-high-power-only` text "ประมาณ 70 นาที หรือราว 1 ชั่วโมง". `battery-all-modes` says 70 นาที is "1 ชั่วโมง 10 นาที". -> "ราว 1 ชั่วโมง 10 นาที"
10. `answers.json` `themes-two-months` note starts "เกือบครบ" while its badge says "ตอบไม่ครบ". Every other partial note starts "ไม่ครบ" or "ได้ครึ่งเดียว".
11. `answers.json` `themes-all-months` note "ยัด" is colloquial. -> "ใส่"
12. Generic notes that no setting ever shows (every pipeline that can reach these answers has its own `notes.<pipeline>`, checked over the grid in the matrix below): `not-in-corpus-fallback`, `multi-hop-both-documents`, `multi-hop-fallback`, `error-code-graph-summary`, `themes-graph-battery`, `themes-graph-brush`. The owner can skip them. `not-in-corpus-fallback`'s note ("การบอกว่าไม่รู้คือคำตอบที่ดีที่สุด") also contradicts the Corrective lesson, so consider deleting it.
13. Brand name collision "หุ่นยนต์ดูดฝุ่นฝุ่นจาง" (corpus, `not-in-corpus-every-model` text). -> "หุ่นยนต์ดูดฝุ่นยี่ห้อฝุ่นจาง". Corpus cost.
14. `questions.json` `battery` "ก่อนต้องกลับไปเสียบไฟ": the robot returns to its dock (the manual says "กลับแท่นเอง"). -> "ก่อนต้องกลับแท่นชาร์จ", unless the different wording is deliberate. Corpus cost.
15. `src/pages/ComparePage.tsx:106` hardcodes "(Naive: chunk M, top-k 2)". It matches the defaults today. Derive it from `naive.defaultParams` so it cannot drift.
16. `answers.json` `themes-graph-battery` and `themes-graph-brush` notes say "ไม่มีเรื่องแอปเชื่อมต่อไม่ได้เลย". The January chunk in that context carries the tail of ticket 1004 ("ตรวจพบว่าเราเตอร์ส่งสัญญาณเฉพาะ 5 GHz ... จึงเชื่อมต่อได้") without its number, and at level 1 a battery-warranty relation. -> "ไม่มีตั๋วเรื่องแอป...ที่ระบุเลขตั๋ว"
17. `answers.json` `battery-fallback` notes.graph "chunk คู่มือที่มีตัวเลขก็ไม่ได้เข้า context": another chunk of the same manual does enter the context (local, both levels). -> "ท่อนของคู่มือที่มีตัวเลข"
18. `graph.json` report `sri-energy` names only "แบตเตอรี่ 2,600 mAh" as coming from ศรีพลังงาน. The products document says FJ-500's battery (5,200 mAh) comes from there too, and the graph has that relation.
19. `graph.ts:142` (`filter` what) "เรียงคำตอบย่อยตามคะแนน reranker": the score is the reranker on (question, report), not on the partial answer (`tools/src/rag_tools/build.py:168`). The scenes say so. -> "ตามคะแนน reranker ของ report ต้นทาง"
20. `hybrid.ts:98`, `corrective.ts:130` (`generate` why) "กดปุ่ม Naive ด้านบนเพื่อเทียบคำตอบ": the Compare page ("เทียบ") now does this side by side. Consider pointing there.

## Checks that held (evidence)

- Naive prompt has no "say you don't know" line. `PROMPT_INSTRUCTION` is "ใช้ข้อมูลต่อไปนี้ตอบคำถาม" (`src/pipelines/generate.ts:12`), shared by Hybrid, Corrective, Agentic and Graph. Corrective `prompt` why says so.
- Provenance wording matches the code. Badge details (`src/components/badges.tsx:64-76`), "เขียนเตรียมไว้" on every scripted thing (agent thoughts and judgments, rewrites, web pages, extraction, reports, partials, answers), and "คำนวณจริงไว้ล่วงหน้า" on reranker scores. No copy calls a scripted step live.
- Numbers quoted in copy match the traces. Top-k default 2 equals CONTEXT_CHUNKS. Corrective defaults are 0.15/0.60 with filter 0.20 and top 5. CRAG comparisons are strict (`crag.ts:18`), matching "เกิน upper" and "ต่ำกว่า lower". Agentic calls = 2 per round + 1 (multi-hop 5, themes at 4 rounds 9). Graph indexing is 45 + 9 = 54 calls at level 0 ("หลายสิบครั้ง"). Global calls = reports + 1 (10 and 12). Level 1 has more communities (9 to 11, resolution 1 to 1.5). Top report scores differ about 500 times between `multi-hop` (0.989) and `themes` (0.00198) ("หลายร้อยเท่า"). Ticket counts in answers (16 tickets in 4 months; brush 5, connection 4, battery 3) match the corpus. Reranker moves the E-42 chunk from #1 to #3 under the February ticket and the E-24 FAQ. Hybrid multi-hop: the supplier chunk is BM25 #4 on "จังหวัด" only and dense #18. Corrective error-code is Ambiguous at the defaults: the E-42 strip (0.2281) passes 0.20 and the E-24 FAQ strip (0.1269) does not. Graph themes local L0 keeps the FJ-300 battery report and drops the brush report on budget. Global themes ranks the app report above the brush report.
- Every learner-facing answer matches the question table in AGENTS.md (see the matrix below).
- CRAG terms (decompose, filter, recompose, internal and external knowledge, ChatGPT rewrite to at most three comma-separated keywords) and the GraphRAG local budget split (25/25/50) and 0 to 100 map score agree with the references.

## Which answer and note each setting shows

`[notes.x]` means the pipeline's own note is shown. `[note]` means the generic note is shown. The grid: Naive S/M/L × k 1-8; Hybrid rerank on/off × top-n 3/5/10 × RRF k 1/60/100; Corrective lower {0, .05, .1, .15, .2, .3, .5, .8, .98} × upper {.01, .1, .3, .6, .9, .99}; Agentic 1-4; Graph local/global × level 0/1. DEFAULT marks the page's default params.

```
## naive
battery: battery-fallback [note] calls=1 <- S k1; S k2; S k3
battery: battery-high-power-only [note] calls=1 <- S k4; S k5; S k6; S k7; S k8
battery: battery-all-modes [note] calls=1 <- DEFAULT, M k1; M k2; M k3; M k4; M k5; M k6 (+10)
error-code: error-code-e42-meaning-only [note] calls=1 <- S k1; S k2
error-code: error-code-e42 [note] calls=1 <- S k3; S k4; S k5; S k6; S k7; S k8 (+13)
error-code: error-code-fallback [note] calls=1 <- M k1
error-code: error-code-e24-confusion [note] calls=1 <- DEFAULT, M k2; L k1
not-in-corpus: not-in-corpus-every-model [note] calls=1 <- S k1; S k2; S k3; S k4; S k5; S k6 (+4)
not-in-corpus: not-in-corpus-models [note] calls=1 <- DEFAULT, M k2; M k3; M k4; M k5; M k6; M k7 (+8)
multi-hop: multi-hop-half [note] calls=1 <- DEFAULT, S k1; S k2; S k3; S k4; S k5; S k6 (+18)
themes: themes-one-ticket [note] calls=1 <- S k1; S k2; S k3; S k4; S k5; M k1
themes: themes-two-tickets [note] calls=1 <- S k6; S k7; S k8
themes: themes-hair-and-app [note] calls=1 <- DEFAULT, M k2; M k3; M k4; M k5; M k6; M k7 (+1)
themes: themes-one-month [note] calls=1 <- L k1
themes: themes-two-months [note] calls=1 <- L k2; L k3; L k4; L k5; L k6
themes: themes-all-months [note] calls=1 <- L k7; L k8
## hybrid
battery: battery-all-modes [notes.hybrid] calls=1 <- DEFAULT, rerank false per3 k1; rerank false per3 k60; rerank false per3 k100; rerank false per5 k1; rerank false per5 k60; rerank false per5 k100 (+12)
error-code: error-code-e42 [notes.hybrid] calls=1 <- DEFAULT, rerank false per3 k1; rerank false per3 k60; rerank false per3 k100; rerank false per5 k1; rerank false per5 k60; rerank false per5 k100 (+6)
error-code: error-code-e24-confusion [notes.hybrid] calls=1 <- rerank true per5 k1; rerank true per5 k60; rerank true per5 k100; rerank true per10 k1; rerank true per10 k60; rerank true per10 k100
not-in-corpus: not-in-corpus-models [notes.hybrid] calls=1 <- DEFAULT, rerank false per3 k1; rerank false per3 k60; rerank false per3 k100; rerank false per5 k1; rerank false per5 k60; rerank false per5 k100 (+12)
multi-hop: multi-hop-half [notes.hybrid] calls=1 <- DEFAULT, rerank false per3 k1; rerank false per3 k60; rerank false per3 k100; rerank false per5 k1; rerank false per5 k60; rerank false per5 k100 (+12)
themes: themes-january [note] calls=1 <- DEFAULT, rerank false per3 k1; rerank false per3 k60; rerank false per3 k100; rerank false per5 k1; rerank false per5 k60; rerank false per5 k100
themes: themes-hair-and-app [note] calls=1 <- rerank false per10 k1; rerank false per10 k60; rerank false per10 k100; rerank true per3 k1; rerank true per3 k60; rerank true per3 k100
themes: themes-connection-wins [note] calls=1 <- rerank true per5 k1; rerank true per5 k60; rerank true per5 k100; rerank true per10 k1; rerank true per10 k60; rerank true per10 k100
## corrective
battery: battery-all-modes [notes.corrective] calls=1 <- DEFAULT, lo 0 up 0.01; lo 0 up 0.1; lo 0 up 0.3; lo 0 up 0.6; lo 0 up 0.9; lo 0.05 up 0.1 (+17)
battery: battery-all-modes [notes.corrective] calls=2 <- lo 0 up 0.99; lo 0.05 up 0.99; lo 0.1 up 0.99; lo 0.15 up 0.99; lo 0.2 up 0.99; lo 0.3 up 0.99 (+2)
battery: battery-web-review [note] calls=2 <- lo 0.98 up 0.99
error-code: error-code-e42 [notes.corrective] calls=1 <- lo 0 up 0.01; lo 0 up 0.1; lo 0 up 0.3; lo 0.05 up 0.1; lo 0.05 up 0.3; lo 0.1 up 0.3 (+2)
error-code: error-code-e42 [notes.corrective] calls=2 <- DEFAULT, lo 0 up 0.6; lo 0 up 0.9; lo 0 up 0.99; lo 0.05 up 0.6; lo 0.05 up 0.9; lo 0.05 up 0.99 (+12)
error-code: error-code-fallback [notes.corrective] calls=2 <- lo 0.5 up 0.6; lo 0.5 up 0.9; lo 0.5 up 0.99; lo 0.8 up 0.9; lo 0.8 up 0.99; lo 0.98 up 0.99
not-in-corpus: not-in-corpus-fallback [notes.corrective] calls=1 <- lo 0 up 0.01; lo 0 up 0.1; lo 0.05 up 0.1
not-in-corpus: not-in-corpus-web [note] calls=2 <- DEFAULT, lo 0 up 0.3; lo 0 up 0.6; lo 0 up 0.9; lo 0 up 0.99; lo 0.05 up 0.3; lo 0.05 up 0.6 (+23)
multi-hop: multi-hop-half [notes.corrective] calls=1 <- DEFAULT, lo 0 up 0.01; lo 0 up 0.1; lo 0 up 0.3; lo 0 up 0.6; lo 0 up 0.9; lo 0.05 up 0.1 (+17)
multi-hop: multi-hop-half [notes.corrective] calls=2 <- lo 0 up 0.99; lo 0.05 up 0.99; lo 0.1 up 0.99; lo 0.15 up 0.99; lo 0.2 up 0.99; lo 0.3 up 0.99 (+2)
multi-hop: multi-hop-fallback [notes.corrective] calls=2 <- lo 0.98 up 0.99
themes: themes-fallback [notes.corrective] calls=2 <- DEFAULT, lo 0 up 0.01; lo 0 up 0.1; lo 0 up 0.3; lo 0 up 0.6; lo 0 up 0.9; lo 0 up 0.99 (+26)
## agentic
battery: battery-all-modes [notes.agentic] calls=3 <- DEFAULT, iter 1; iter 2; iter 3; iter 4
error-code: error-code-agent-e24 [note] calls=3 <- iter 1
error-code: error-code-e42 [notes.agentic] calls=5 <- DEFAULT, iter 2; iter 3; iter 4
not-in-corpus: not-in-corpus-agent-table [note] calls=3 <- iter 1
not-in-corpus: not-in-corpus-web [notes.agentic] calls=5 <- DEFAULT, iter 2; iter 3; iter 4
multi-hop: multi-hop-agent-half [note] calls=3 <- iter 1
multi-hop: multi-hop-both-documents [notes.agentic] calls=5 <- DEFAULT, iter 2; iter 3; iter 4
themes: themes-agent-1 [note] calls=3 <- iter 1
themes: themes-agent-2 [note] calls=5 <- iter 2
themes: themes-agent-3 [note] calls=7 <- DEFAULT, iter 3
themes: themes-agent-4 [note] calls=9 <- iter 4
## graph
battery: battery-fallback [notes.graph] calls=1 <- DEFAULT, local L0; local L1
battery: battery-fallback [notes.graph] calls=10 <- global L0
battery: battery-fallback [notes.graph] calls=12 <- global L1
error-code: error-code-e42 [notes.graph] calls=1 <- DEFAULT, local L0; local L1
error-code: error-code-graph-summary [notes.graph] calls=10 <- global L0
error-code: error-code-graph-summary [notes.graph] calls=12 <- global L1
not-in-corpus: not-in-corpus-fallback [notes.graph] calls=1 <- DEFAULT, local L0; local L1
not-in-corpus: not-in-corpus-fallback [notes.graph] calls=10 <- global L0
not-in-corpus: not-in-corpus-fallback [notes.graph] calls=12 <- global L1
multi-hop: multi-hop-both-documents [notes.graph] calls=1 <- DEFAULT, local L0; local L1
multi-hop: multi-hop-both-documents [notes.graph] calls=10 <- global L0
multi-hop: multi-hop-both-documents [notes.graph] calls=12 <- global L1
themes: themes-graph-battery [notes.graph] calls=1 <- DEFAULT, local L0
themes: themes-graph-brush [notes.graph] calls=1 <- local L1
themes: themes-all-months [notes.graph] calls=10 <- global L0
themes: themes-all-months [notes.graph] calls=12 <- global L1
```

# Part A: step explanations

## Naive

### `load`: โหลดเอกสาร

- what: ระบบอ่านเอกสารทุกฉบับในคลังเข้ามาเป็นข้อความล้วน ยังไม่มีการแปลงอะไร เอกสารชุดนี้เป็นของบริษัทสมมติที่ขายหุ่นยนต์ดูดฝุ่น
- why: RAG ตอบได้เฉพาะเรื่องที่อยู่ในคลังนี้ เอกสารที่ไม่ได้โหลดเข้ามาจะไม่มีวันถูกค้นเจอ
- words (what + why, ICU segmenter): 53
- io (q=multi-hop, defaults (M, top-k 2)): เข้า: เอกสาร 13 ฉบับ / ออก: ข้อความ 13 ชิ้น รวม 10,462 ตัวอักษร

### `chunk`: ตัดเป็น chunk

- what: ตัดเอกสารแต่ละฉบับเป็นท่อนตามขนาดที่ตั้งไว้ ตัดที่ช่องว่างเท่านั้น และให้ท่อนที่ติดกันซ้อนกันเล็กน้อย
- why: embedding หนึ่งตัวสรุปความหมายของข้อความทั้งท่อน ท่อนยาวไปความหมายจะเจือจาง ท่อนสั้นไปประโยคจะขาดกลางทาง ส่วนที่ซ้อนกันช่วยไม่ให้ข้อมูลหายตรงรอยตัด
- words (what + why, ICU segmenter): 64
- io (q=multi-hop, defaults (M, top-k 2)): เข้า: ข้อมูลรุ่นสินค้า ปี 2569 808 ตัวอักษร / ออก: 3 chunks (ทั้งคลัง 45 chunks ขนาด M)

### `embed`: แปลงเป็น embedding

- what: ส่ง chunk ทุกชิ้นเข้าโมเดล embedding ได้ vector ที่แทนความหมายของข้อความออกมาชิ้นละหนึ่งตัว จุดบนแผนที่คือ vector เหล่านั้นที่ย่อเหลือ 2 มิติด้วย PCA
- why: คอมพิวเตอร์เทียบความหมายของข้อความตรง ๆ ไม่ได้ แต่เทียบ vector ได้ ข้อความที่ความหมายใกล้กันจะได้ vector ที่ชี้ไปทางเดียวกัน แม้ใช้คำต่างกัน
- words (what + why, ICU segmenter): 68
- io (q=multi-hop, defaults (M, top-k 2)): เข้า: 45 chunks / ออก: 45 vectors × 384 มิติ จาก intfloat/multilingual-e5-small

### `store`: เก็บ vector

- what: เก็บ vector ของทุก chunk ไว้คู่กับ chunk id เพื่อดึงข้อความต้นฉบับกลับมาได้ ขั้นนี้ทำครั้งเดียว ใช้ซ้ำกับทุกคำถาม
- why: เมื่อมีคำถามเข้ามา ระบบต้องเทียบกับทุก chunk ได้ทันที ถ้าต้อง embed ทั้งคลังใหม่ทุกครั้งจะทั้งช้าและแพง
- words (what + why, ICU segmenter): 53
- io (q=multi-hop, defaults (M, top-k 2)): เข้า: 45 vectors / ออก: ตาราง 45 แถว แถวละ 384 ค่า

### `embed-query`: แปลงคำถามเป็น embedding

- what: ส่งคำถามเข้าโมเดลเดียวกับที่ใช้กับ chunk ได้ vector ของคำถามมาหนึ่งตัว ขั้นตอนฝั่งคำถามเริ่มตรงนี้
- why: จะเทียบคำถามกับ chunk ได้ ทั้งสองต้องอยู่ในพื้นที่ vector เดียวกัน จึงต้องใช้โมเดลเดียวกัน โมเดล e5 ยังต้องเติม query: หน้าคำถาม และ passage: หน้า chunk ด้วย
- words (what + why, ICU segmenter): 56
- io (q=multi-hop, defaults (M, top-k 2)): เข้า: คำถาม 41 ตัวอักษร / ออก: vector 384 มิติ

### `score`: วัด cosine similarity

- what: คำนวณ cosine similarity ระหว่าง vector ของคำถามกับ vector ของทุก chunk แล้วเรียงจากมากไปน้อย
- why: cosine บอกว่า vector สองตัวชี้ไปทางเดียวกันแค่ไหน ยิ่งใกล้ 1 ยิ่งมีความหมายใกล้กัน นี่เป็นเกณฑ์เดียวที่ Naive RAG ใช้ตัดสินว่า chunk ไหนเกี่ยวข้อง
- words (what + why, ICU segmenter): 52
- io (q=multi-hop, defaults (M, top-k 2)): เข้า: vector คำถาม และ 45 chunk vectors / ออก: 45 คะแนน สูงสุด 0.8877 ต่ำสุด 0.7367

### `top-k`: เลือก top-k

- what: เก็บไว้เฉพาะ k chunk ที่คะแนนสูงสุด ที่เหลือถูกตัดทิ้งทั้งหมด ไม่ว่าคะแนนจะห่างจากเส้นตัดแค่ไหน
- why: LLM อ่านได้จำกัดและทุก token มีราคา top-k คือการเลือกว่าจะให้ LLM เห็นอะไร chunk ที่ตกไป LLM จะไม่รู้ว่ามีอยู่ และ Naive ไม่เช็กเลยว่าชิ้นที่ผ่านเกี่ยวข้องจริงหรือไม่
- words (what + why, ICU segmenter): 67
- io (q=multi-hop, defaults (M, top-k 2)): เข้า: 45 chunks พร้อมคะแนน / ออก: 2 chunks (ตัดทิ้ง 43)

### `prompt`: ประกอบ prompt

- what: นำ chunk ที่ผ่าน top-k มาเรียงตามอันดับเป็น context ใส่คำสั่งไว้ด้านบนและคำถามไว้ท้ายสุด ข้อความทั้งหมดนี้คือทุกอย่างที่ LLM จะได้เห็น
- why: LLM ไม่ได้ค้นเอกสารเอง มันรู้เท่าที่อยู่ใน prompt ถ้าหลักฐานไม่อยู่ในนี้ คำตอบก็ไม่มีหลักฐานรองรับ
- words (what + why, ICU segmenter): 61
- io (q=multi-hop, defaults (M, top-k 2)): เข้า: 2 chunks และคำถาม / ออก: prompt ยาว 745 ตัวอักษร

### `generate`: LLM สร้างคำตอบ

- what: LLM อ่าน prompt แล้วเขียนคำตอบ เว็บนี้ไม่เรียก LLM จริง คำตอบเขียนเตรียมไว้หลายฉบับ ระบบเลือกฉบับที่หลักฐานอยู่ใน prompt ครบ
- why: ขั้นนี้คือจุดที่เห็นผลของทุกขั้นก่อนหน้า ถ้าการค้นพลาด LLM ก็ตอบพลาดตาม หรือแต่งคำตอบจากข้อมูลที่ไม่เกี่ยวข้อง
- words (what + why, ICU segmenter): 60
- io (q=multi-hop, defaults (M, top-k 2)): เข้า: prompt จากขั้นก่อนหน้า / ออก: คำตอบ 1 ฉบับ · เรียก LLM 1 ครั้ง · หลักฐานครบ 1 จาก 2

## Hybrid

### `tokenize`: สร้างดัชนี BM25

- what: นำ chunk ขนาด M ชุดเดียวกับ Naive มาตัดเป็นคำ แล้วจดว่าแต่ละคำอยู่ใน chunk ไหน ภาษาไทยไม่เว้นวรรคระหว่างคำ จึงตัดคำไว้ล่วงหน้าด้วย PyThaiNLP
- why: BM25 หา chunk จากคำที่ตรงกับคำถาม จึงต้องรู้ว่าคำไหนอยู่ที่ใด รหัสอย่าง E-42 ต้องกันไว้เป็นคำเดียว ถ้าไม่กัน newmm จะตัดเป็น e- กับ 42 แยกกัน
- words (what + why, ICU segmenter): 76
- io (q=multi-hop, defaults (rerank off)): เข้า: 45 chunks ขนาด M / ออก: ดัชนี 568 คำไม่ซ้ำ · M:products:2 ได้ 35 คำ

### `embed`: สร้างดัชนี vector

- what: แปลง chunk ชุดเดียวกันเป็น embedding ด้วยโมเดลเดียวกับ Naive แล้วเก็บไว้ ดัชนีนี้กับดัชนี BM25 สร้างแยกกันจากข้อมูลชุดเดียวกัน
- why: Hybrid ค้นสองทางพร้อมกัน BM25 เก่งเรื่องคำที่ต้องตรงตัว dense เก่งเรื่องความหมายที่ใช้คำต่างกัน แต่ละทางจึงต้องมีดัชนีของตัวเอง
- words (what + why, ICU segmenter): 59
- io (q=multi-hop, defaults (rerank off)): เข้า: 45 chunks / ออก: 45 vectors × 384 มิติ จาก intfloat/multilingual-e5-small

### `bm25`: ค้นด้วย BM25

- what: ค้นแบบ sparse นับว่าคำในคำถามอยู่ใน chunk ไหนบ้าง คำที่มีในไม่กี่ chunk ได้น้ำหนักมาก แล้วเรียงคะแนนจากมากไปน้อย เก็บ top-n อันดับไว้ส่งต่อ
- why: dense ให้คะแนนตามความหมายของทั้งประโยค chunk ที่เขียนคล้ายคำถามจึงชนะ chunk ที่มีคำสำคัญตรงตัวได้ BM25 สนแค่คำที่ตรงกัน คำหายากอย่างรหัสจึงมีน้ำหนักมาก
- words (what + why, ICU segmenter): 79
- io (q=multi-hop, defaults (rerank off)): เข้า: คำถาม 5 คำ และ 45 chunks / ออก: เจอ 30 chunks ที่มีคำตรงกัน ส่งต่อ 5 อันดับแรก

### `dense`: ค้นด้วย dense (cosine)

- what: เทียบ vector ของคำถามกับทุก chunk ด้วย cosine แบบเดียวกับ Naive แล้วเก็บ top-n อันดับไว้ส่งต่อ ขั้นนี้กับ BM25 ทำงานคู่ขนาน ไม่ได้ใช้ผลของกันและกัน
- why: dense จับความหมายได้แม้คำถามใช้คำต่างจากเอกสาร แต่ลำดับอาจต่างจาก BM25 มาก ลองดูว่า chunk ไหนเลื่อนขึ้นหรือลงจากขั้นก่อน
- words (what + why, ICU segmenter): 67
- io (q=multi-hop, defaults (rerank off)): เข้า: vector คำถาม และ 45 chunk vectors / ออก: 45 คะแนน ส่งต่อ 5 อันดับแรก

### `fuse-rrf`: รวมสองลิสต์ด้วย RRF

- what: chunk แต่ละชิ้นได้ 1/(k + อันดับ) จากทุกลิสต์ที่มันอยู่ แล้วนำมาบวกกัน ลิสต์ที่ไม่มี chunk นั้นให้ 0 จากนั้นเรียงตามผลรวม
- why: คะแนน BM25 กับ cosine อยู่คนละสเกล บวกกันตรง ๆ ไม่ได้ RRF ใช้แค่อันดับจึงไม่ต้องปรับสเกล chunk ที่ทั้งสองลิสต์เจอได้คะแนนสองทาง k ยิ่งเล็ก อันดับต้นของลิสต์เดียวยิ่งได้เปรียบ
- words (what + why, ICU segmenter): 77
- io (q=multi-hop, defaults (rerank off)): เข้า: BM25 5 อันดับ + Dense 5 อันดับ / ออก: 8 chunks ไม่ซ้ำ (อยู่ในทั้งสองลิสต์ 2) · k = 60

### `rerank`: Rerank

- what: ถ้าเปิด reranker จะอ่านคำถามคู่กับ chunk ทีละคู่แล้วให้คะแนนใหม่ ลิสต์จาก RRF จะเรียงตามคะแนนนี้ ค่าเริ่มต้นปิดไว้ ลำดับจาก RRF จึงส่งต่อไปตามเดิม
- why: reranker มักแม่นกว่าการเทียบ vector เพราะอ่านคำถามกับ chunk พร้อมกัน แต่ก็เป็นอีกโมเดลหนึ่งที่ผิดได้ ลองเปิดกับคำถามรหัส E-42 แล้วดูว่า chunk ที่ตอบได้ไปอยู่อันดับไหน
- words (what + why, ICU segmenter): 80
- io (q=multi-hop, defaults (rerank off)): เข้า: 8 chunks ลำดับจาก RRF / ออก: ปิดอยู่: ลำดับเท่าเดิม

### `top-k`: เลือก top-k

- what: เก็บ 2 chunks แรกไว้ส่งให้ LLM เท่ากับ top-k เริ่มต้นของ Naive ที่เหลือถูกตัดทิ้ง ไม่ว่าคะแนนจะห่างจากเส้นตัดแค่ไหน
- why: ตั้งให้เท่ากับ Naive เพื่อเทียบกันได้ตรง ๆ ถ้า Hybrid ตอบดีกว่า ก็เพราะได้ chunk ที่ตรงกว่า ไม่ใช่เพราะได้ข้อความมากกว่า
- words (what + why, ICU segmenter): 57
- io (q=multi-hop, defaults (rerank off)): เข้า: 8 chunks จาก RRF / ออก: 2 chunks (ตัดทิ้ง 6)

### `prompt`: ประกอบ prompt

- what: นำ chunk ที่ผ่าน top-k มาเรียงตามอันดับ ใส่คำสั่งไว้ด้านบนและคำถามไว้ท้ายสุด รูปแบบเดียวกับ Naive ทุกตัวอักษร ต่างกันแค่ chunk ที่ได้มา
- why: LLM ไม่ได้ค้นเอกสารเอง มันรู้เท่าที่อยู่ใน prompt ถ้าหลักฐานไม่อยู่ในนี้ คำตอบก็ไม่มีหลักฐานรองรับ
- words (what + why, ICU segmenter): 63
- io (q=multi-hop, defaults (rerank off)): เข้า: 2 chunks และคำถาม / ออก: prompt ยาว 680 ตัวอักษร

### `generate`: LLM สร้างคำตอบ

- what: LLM อ่าน prompt แล้วเขียนคำตอบ เว็บนี้ไม่เรียก LLM จริง คำตอบเขียนเตรียมไว้หลายฉบับ ระบบเลือกฉบับที่หลักฐานอยู่ใน prompt ครบ
- why: ขั้นนี้คือจุดที่เห็นผลของการค้นสองทาง กดปุ่ม Naive ด้านบนเพื่อเทียบคำตอบของคำถามเดียวกัน คำถามและขั้นจะคงไว้
- words (what + why, ICU segmenter): 60
- io (q=multi-hop, defaults (rerank off)): เข้า: prompt จากขั้นก่อนหน้า / ออก: คำตอบ 1 ฉบับ · เรียก LLM 1 ครั้ง · หลักฐานครบ 1 จาก 2

## Corrective

### `embed`: ดัชนี vector

- what: ใช้ chunk ขนาด M และ embedding ชุดเดียวกับ Naive CRAG ไม่ได้เปลี่ยนวิธีสร้างดัชนี
- why: CRAG แก้ปัญหาหลังการค้น ไม่ใช่ที่ตัวดัชนี จึงเริ่มจากการค้นแบบเดียวกับ Naive เพื่อให้เห็นว่าส่วนที่เพิ่มเข้ามาเปลี่ยนผลอย่างไร
- words (what + why, ICU segmenter): 49
- io (q=multi-hop, defaults (lower 0.15, upper 0.60)): เข้า: 45 chunks / ออก: 45 vectors × 384 มิติ จาก intfloat/multilingual-e5-small

### `retrieve`: ค้นด้วย cosine

- what: เทียบ vector ของคำถามกับทุก chunk แบบเดียวกับ Naive แล้วเก็บ 5 อันดับแรกไว้ให้ evaluator ตรวจ
- why: Naive ส่ง chunk อันดับต้นให้ LLM ทันที ไม่ว่ามันจะเกี่ยวกับคำถามจริงหรือไม่ CRAG ยังไม่ส่ง แต่ให้อีกโมเดลหนึ่งตรวจก่อน
- words (what + why, ICU segmenter): 49
- io (q=multi-hop, defaults (lower 0.15, upper 0.60)): เข้า: vector คำถาม และ 45 chunk vectors / ออก: ส่ง 5 chunks ให้ evaluator

### `evaluate`: evaluator ให้คะแนน

- what: evaluator อ่านคำถามคู่กับ chunk ที่ค้นมาทีละคู่ แล้วให้คะแนนว่าเกี่ยวกับคำถามแค่ไหน งานวิจัยใช้ T5-large ที่ฝึกมาเพื่องานนี้ เว็บนี้ใช้ reranker แทน
- why: cosine บอกได้แค่ว่าชิ้นไหนใกล้ที่สุด ไม่ได้บอกว่าใกล้พอหรือยัง คะแนนจาก evaluator นำไปเทียบกับเกณฑ์ได้ อันดับเดิมคืออันดับจาก cosine
- words (what + why, ICU segmenter): 69
- io (q=multi-hop, defaults (lower 0.15, upper 0.60)): เข้า: 5 chunks จาก cosine / ออก: คะแนนสูงสุด 0.9548 ต่ำสุด 0.0039

### `decide`: ตัดสินด้วย threshold

- what: ถ้ามีอย่างน้อยหนึ่ง chunk คะแนนเกิน upper คือ Correct ถ้าทุก chunk ต่ำกว่า lower คือ Incorrect นอกนั้นคือ Ambiguous ลองลาก lower หรือ upper ด้านบน ทางที่เลือกจะเปลี่ยนทันที
- why: นี่คือหัวใจของ CRAG ระบบตัดสินว่าการค้นพลาดหรือไม่ก่อนถึง LLM แล้วเลือกทางแก้ ต่างจากการสั่งใน prompt ให้บอกว่าไม่รู้ ซึ่งยังส่ง chunk ที่ไม่เกี่ยวไปให้ LLM อยู่ดี
- words (what + why, ICU segmenter): 76
- io (q=multi-hop, defaults (lower 0.15, upper 0.60)): เข้า: 5 คะแนน · lower 0.15 · upper 0.60 / ออก: Correct

### `split`: ตัด chunk เป็น strip

- what: ตัด chunk ที่ค้นมาทุกชิ้นเป็นท่อนย่อยเรียกว่า strip หนึ่ง strip คือหนึ่งบรรทัดของเอกสาร เช่น รหัสหนึ่งรหัส หรือตั๋วหนึ่งใบ
- why: chunk หนึ่งชิ้นมักมีทั้งส่วนที่ตอบคำถามและส่วนที่ไม่เกี่ยว ตัดให้เล็กลงก่อนจึงเก็บเฉพาะส่วนที่ต้องใช้ได้ งานวิจัยเรียกขั้นนี้ว่า decompose
- words (what + why, ICU segmenter): 62
- io (q=multi-hop, defaults (lower 0.15, upper 0.60)): เข้า: 5 chunks / ออก: 12 strips

### `score-strips`: ให้คะแนนทีละ strip

- what: evaluator ตัวเดิมให้คะแนน strip ทีละท่อนกับคำถาม คะแนนของ strip อาจต่างจากคะแนนของทั้ง chunk มาก
- why: คะแนนรายท่อนบอกได้ละเอียดกว่าว่าส่วนไหนของ chunk ตอบคำถามจริง ขั้นต่อไปจึงเก็บเฉพาะท่อนนั้น และทิ้งส่วนที่ไม่เกี่ยวซึ่งติดมากับ chunk
- words (what + why, ICU segmenter): 56
- io (q=multi-hop, defaults (lower 0.15, upper 0.60)): เข้า: 12 strips / ออก: 12 คะแนน สูงสุด 0.9548

### `filter-strips`: กรอง strip

- what: เก็บ strip ที่คะแนนไม่ต่ำกว่าเกณฑ์กรอง 0.20 ไม่เกิน 5 ท่อน แล้วต่อกันตามลำดับเดิมในเอกสาร ที่เหลือถูกทิ้ง
- why: งานวิจัยเรียกขั้นนี้ว่า filter และ recompose ผลที่ได้เรียกว่า internal knowledge ข้อความสั้นที่เหลือแต่ส่วนที่เกี่ยว เกณฑ์กรองตั้งจากคะแนนจริงของคลังนี้
- words (what + why, ICU segmenter): 59
- io (q=multi-hop, defaults (lower 0.15, upper 0.60)): เข้า: 12 strips พร้อมคะแนน / ออก: เก็บ 1 (ทิ้ง 11)

### `rewrite`: เขียนคำถามใหม่เพื่อค้นเว็บ

- what: LLM เขียนคำถามใหม่เป็นคำค้นสั้น ๆ ไม่เกินสามคำให้ search engine คำค้นนี้เขียนเตรียมไว้ ไม่ได้เรียก LLM จริง แต่นับเป็นการเรียก LLM หนึ่งครั้ง
- why: เมื่อข้อมูลในคลังไม่พอ CRAG ไปหาจากเว็บ search engine หาจากคำสำคัญได้ดีกว่าประโยคคำถามยาว ๆ
- words (what + why, ICU segmenter): 58
- io (q=error-code, defaults (lower 0.15, upper 0.60)): เข้า: คำถาม 28 ตัวอักษร / ออก: คำค้น ฝุ่นจาง, รหัส E-42, ความหมาย

### `web-search`: ค้นเว็บ

- what: ส่งคำค้นให้ search engine แล้วแบ่งหน้าที่ได้ตามย่อหน้า ผลค้นในเว็บนี้เขียนเตรียมไว้ และทุกเว็บไซต์เป็นของสมมติ
- why: เว็บมีข้อมูลที่คลังไม่มี แต่ก็มีทั้งหน้าที่ไม่เกี่ยวและหน้าที่ผิด ผลค้นจึงต้องผ่าน evaluator เหมือนข้อมูลในคลัง ไม่ได้ส่งให้ LLM ตรง ๆ
- words (what + why, ICU segmenter): 59
- io (q=error-code, defaults (lower 0.15, upper 0.60)): เข้า: คำค้น ฝุ่นจาง, รหัส E-42, ความหมาย / ออก: 2 หน้า 5 ย่อหน้า

### `score-web`: ให้คะแนนย่อหน้าจากเว็บ

- what: evaluator ตัวเดิมให้คะแนนแต่ละย่อหน้าจากเว็บกับคำถามเดิม ไม่ใช่กับคำค้น ข้อความจากเว็บเขียนเตรียมไว้ แต่คะแนนคำนวณจริงไว้ล่วงหน้า
- why: งานวิจัยใช้วิธี refine เดียวกันกับผลค้นเว็บ ข้อความจากเว็บจึงถูกตัดสินด้วยเกณฑ์เดียวกับข้อมูลในคลัง
- words (what + why, ICU segmenter): 52
- io (q=error-code, defaults (lower 0.15, upper 0.60)): เข้า: 5 ย่อหน้า / ออก: 5 คะแนน สูงสุด 0.0694

### `filter-web`: กรองย่อหน้าจากเว็บ

- what: เก็บย่อหน้าที่คะแนนไม่ต่ำกว่า 0.20 ไม่เกิน 5 ท่อน ด้วยเกณฑ์เดียวกับ strip จากคลัง ผลที่ได้เรียกว่า external knowledge
- why: ย่อหน้าที่ไม่ตอบคำถามจะไม่ถึง LLM แม้มาจากผลค้นอันดับต้น ถ้าไม่มีย่อหน้าไหนผ่าน ทางเว็บก็ไม่ได้อะไรกลับมาเลย
- words (what + why, ICU segmenter): 56
- io (q=error-code, defaults (lower 0.15, upper 0.60)): เข้า: 5 ย่อหน้า พร้อมคะแนน / ออก: เก็บ 0 (ทิ้ง 5)

### `prompt`: ประกอบ prompt

- what: นำข้อความที่ผ่านการกรองมาเรียงต่อกัน จากคลังก่อนแล้วตามด้วยจากเว็บ ใส่คำสั่งเดียวกับ Naive ไว้ด้านบนและคำถามไว้ท้ายสุด
- why: Correct ส่งเฉพาะข้อความจากคลัง Incorrect ส่งเฉพาะจากเว็บ Ambiguous ส่งทั้งสอง คำสั่งไม่มีบรรทัดให้บอกว่าไม่รู้ เหมือนกับ Naive สิ่งที่ต่างคือข้อมูลที่ผ่านเข้ามา
- words (what + why, ICU segmenter): 67
- io (q=multi-hop, defaults (lower 0.15, upper 0.60)): เข้า: 1 strips จากคลัง และ 0 จากเว็บ / ออก: prompt ยาว 397 ตัวอักษร

### `generate`: LLM สร้างคำตอบ

- what: LLM อ่าน prompt แล้วเขียนคำตอบ เว็บนี้ไม่เรียก LLM จริง คำตอบเขียนเตรียมไว้หลายฉบับ ระบบเลือกฉบับที่หลักฐานอยู่ใน prompt ครบ
- why: ดูจำนวนครั้งที่เรียก LLM ด้วย ทางที่ค้นเว็บต้องเรียกเพิ่มเพื่อเขียนคำค้น ส่วน evaluator เป็นโมเดลขนาดเล็กที่ไม่นับเป็น LLM กดปุ่ม Naive ด้านบนเพื่อเทียบคำตอบ
- words (what + why, ICU segmenter): 68
- io (q=multi-hop, defaults (lower 0.15, upper 0.60)): เข้า: prompt จากขั้นก่อนหน้า / ออก: คำตอบ 1 ฉบับ · เรียก LLM 1 ครั้ง · หลักฐานครบ 1 จาก 2

## Agentic

### `embed`: ดัชนี vector

- what: ใช้ chunk ขนาด M และ embedding ชุดเดียวกับ Naive ดัชนีนี้คือสิ่งที่ tool ชื่อ search_docs ของ agent ค้น
- why: agent ไม่ได้เปลี่ยนวิธีสร้างดัชนี สิ่งที่เปลี่ยนคือใครเป็นคนตัดสินว่าจะค้นอะไร ค้นเมื่อไร และค้นกี่ครั้ง
- words (what + why, ICU segmenter): 46
- io (q=multi-hop, max iterations 4): เข้า: 45 chunks / ออก: 45 vectors × 384 มิติ จาก intfloat/multilingual-e5-small

### `i1-think`: รอบ 1: คิดและเลือก tool

- what: LLM อ่านคำถามกับ context ที่มีอยู่ เขียนความคิดว่ายังขาดอะไร แล้วเลือกหนึ่ง tool พร้อมเขียนสิ่งที่จะส่งให้ tool นั้น ขั้นนี้คือการเรียก LLM หนึ่งครั้ง
- why: นี่คือสิ่งที่ทำให้เป็น agent ทางเดินของ Corrective ถูกกำหนดไว้ล่วงหน้าด้วย threshold ส่วน agent เลือกเองว่ารอบนี้จะใช้ tool ไหนและค้นด้วยคำอะไร
- words (what + why, ICU segmenter): 70
- io (q=multi-hop, max iterations 4): เข้า: คำถาม ยังไม่มี context / ออก: search_docs: แบตเตอรี่ที่ใส่ใน FJ-700 มาจากจังหวัดอะไร · เรียก LLM ครั้งที่ 1

### `i1-act`: รอบ 1: เรียก tool

- what: ระบบเรียก tool ที่ LLM เลือก search_docs ค้นดัชนีจริงด้วย cosine แล้วส่ง chunk อันดับต้นกลับมา lookup_product อ่านตารางสินค้า web_search คืนหน้าเว็บ ตารางสินค้าและผลค้นเว็บในเว็บนี้เขียนเตรียมไว้
- why: LLM ค้นเอกสารหรือเปิดตารางเองไม่ได้ มันทำได้แค่เขียนว่าจะเรียก tool อะไรด้วยค่าอะไร โปรแกรมรอบนอกเป็นคนเรียกจริง แล้วส่งผลกลับไปให้มันอ่าน
- words (what + why, ICU segmenter): 75
- io (q=multi-hop, max iterations 4): เข้า: search_docs คำค้น แบตเตอรี่ที่ใส่ใน FJ-700 มาจากจังหวัดอะไร / ออก: 2 chunks อันดับต้น จาก 45

### `i1-observe`: รอบ 1: เพิ่มผลเข้า context

- what: นำผลจาก tool มาต่อท้าย context ที่สะสมไว้จากรอบก่อน ชิ้นที่มีอยู่แล้วไม่ใส่ซ้ำ context จึงยาวขึ้นทุกรอบ
- why: agent รู้เฉพาะสิ่งที่อยู่ใน context รอบถัดไปจึงต่อยอดจากสิ่งที่เจอแล้วได้ เช่น ใช้ชื่อบริษัทที่เจอในรอบแรกไปค้นต่อ แต่ context ที่ยาวขึ้นก็ทำให้การเรียก LLM ทุกครั้งต่อจากนี้ใช้ token มากขึ้น
- words (what + why, ICU segmenter): 79
- io (q=multi-hop, max iterations 4): เข้า: ผลจาก tool 2 ชิ้น (ใหม่ 2 ซ้ำ 0) / ออก: context 2 ชิ้น ยาว 608 ตัวอักษร

### `i1-judge`: รอบ 1: ตัดสินว่าพอหรือยัง

- what: LLM อ่าน context ทั้งหมดแล้วตัดสินว่าพอจะตอบหรือยัง ถ้าพอจะไปตอบ ถ้ายังไม่พอจะวนกลับไปคิดรอบใหม่ ถ้าครบ max iterations แล้วจะตอบเท่าที่มีและบอกว่ายังไม่ครบ
- why: evaluator ของ Corrective ให้คะแนนทีละชิ้น จึงไม่รู้ว่ายังขาดข้อมูลชิ้นที่สอง agent ถามตัวเองว่ายังขาดอะไร แลกกับการเรียก LLM เพิ่มอีกครั้งทุกรอบ
- words (what + why, ICU segmenter): 79
- io (q=multi-hop, max iterations 4): เข้า: context หลังรอบ 1 / ออก: ยังไม่พอ วนไปรอบ 2 · เรียก LLM ไปแล้ว 2 ครั้ง

### `i2-think`: รอบ 2: คิดและเลือก tool

- what / why: same text as `i1-think`
- io (q=multi-hop, max iterations 4): เข้า: คำถาม และ context จาก 1 รอบก่อน / ออก: search_docs: วารีเซลล์ผลิตแบตเตอรี่ที่จังหวัดอะไร · เรียก LLM ครั้งที่ 3

### `i2-act`: รอบ 2: เรียก tool

- what / why: same text as `i1-act`
- io (q=multi-hop, max iterations 4): เข้า: search_docs คำค้น วารีเซลล์ผลิตแบตเตอรี่ที่จังหวัดอะไร / ออก: 2 chunks อันดับต้น จาก 45

### `i2-observe`: รอบ 2: เพิ่มผลเข้า context

- what / why: same text as `i1-observe`
- io (q=multi-hop, max iterations 4): เข้า: ผลจาก tool 2 ชิ้น (ใหม่ 1 ซ้ำ 1) / ออก: context 3 ชิ้น ยาว 926 ตัวอักษร

### `i2-judge`: รอบ 2: ตัดสินว่าพอหรือยัง

- what / why: same text as `i1-judge`
- io (q=multi-hop, max iterations 4): เข้า: context หลังรอบ 2 / ออก: พอแล้ว ไปตอบ · เรียก LLM ไปแล้ว 4 ครั้ง

### `i3-think`: รอบ 3: คิดและเลือก tool

- what / why: same text as `i1-think`
- io (q=themes, max iterations 4): เข้า: คำถาม และ context จาก 2 รอบก่อน / ออก: search_docs: ลูกค้าแจ้งปัญหาแอปเชื่อมต่อ Wi-Fi ไม่ได้ · เรียก LLM ครั้งที่ 5

### `i3-act`: รอบ 3: เรียก tool

- what / why: same text as `i1-act`
- io (q=themes, max iterations 4): เข้า: search_docs คำค้น ลูกค้าแจ้งปัญหาแอปเชื่อมต่อ Wi-Fi ไม่ได้ / ออก: 2 chunks อันดับต้น จาก 45

### `i3-observe`: รอบ 3: เพิ่มผลเข้า context

- what / why: same text as `i1-observe`
- io (q=themes, max iterations 4): เข้า: ผลจาก tool 2 ชิ้น (ใหม่ 1 ซ้ำ 1) / ออก: context 4 ชิ้น ยาว 1,024 ตัวอักษร

### `i3-judge`: รอบ 3: ตัดสินว่าพอหรือยัง

- what / why: same text as `i1-judge`
- io (q=themes, max iterations 4): เข้า: context หลังรอบ 3 / ออก: ยังไม่พอ วนไปรอบ 4 · เรียก LLM ไปแล้ว 6 ครั้ง

### `i4-think`: รอบ 4: คิดและเลือก tool

- what / why: same text as `i1-think`
- io (q=themes, max iterations 4): เข้า: คำถาม และ context จาก 3 รอบก่อน / ออก: search_docs: ลูกค้าแจ้งว่าแบตเตอรี่ใช้งานได้สั้นลง · เรียก LLM ครั้งที่ 7

### `i4-act`: รอบ 4: เรียก tool

- what / why: same text as `i1-act`
- io (q=themes, max iterations 4): เข้า: search_docs คำค้น ลูกค้าแจ้งว่าแบตเตอรี่ใช้งานได้สั้นลง / ออก: 2 chunks อันดับต้น จาก 45

### `i4-observe`: รอบ 4: เพิ่มผลเข้า context

- what / why: same text as `i1-observe`
- io (q=themes, max iterations 4): เข้า: ผลจาก tool 2 ชิ้น (ใหม่ 2 ซ้ำ 0) / ออก: context 6 ชิ้น ยาว 1,317 ตัวอักษร

### `i4-judge`: รอบ 4: ตัดสินว่าพอหรือยัง

- what / why: same text as `i1-judge`
- io (q=themes, max iterations 4): เข้า: context หลังรอบ 4 / ออก: ยังไม่พอ แต่ครบ 4 รอบแล้ว ตอบเท่าที่มี · เรียก LLM ไปแล้ว 8 ครั้ง

### `prompt`: ประกอบ prompt

- what: นำ context ที่สะสมจากทุกรอบมาเรียงตามลำดับที่เจอ ใส่คำสั่งเดียวกับ Naive ไว้ด้านบนและคำถามไว้ท้ายสุด
- why: คำตอบมาจากสิ่งที่อยู่ใน prompt นี้เท่านั้น prompt ของ Naive มีแค่ chunk จากการค้นครั้งเดียว ของ agent มีทุกอย่างที่มันตามหามา
- words (what + why, ICU segmenter): 58
- io (q=multi-hop, max iterations 4): เข้า: context 3 ชิ้น และคำถาม / ออก: prompt ยาว 1,105 ตัวอักษร

### `generate`: LLM สร้างคำตอบ

- what: LLM อ่าน prompt แล้วเขียนคำตอบ เว็บนี้ไม่เรียก LLM จริง คำตอบเขียนเตรียมไว้หลายฉบับ ระบบเลือกฉบับที่หลักฐานอยู่ใน prompt ครบ
- why: ดูจำนวนครั้งที่เรียก LLM ด้วย agent เรียกรอบละสองครั้ง คือตอนคิดกับตอนตัดสิน และอีกครั้งตอนตอบ ส่วน Naive เรียกครั้งเดียว ทุกครั้งที่เรียกเพิ่มคือเวลาและค่าใช้จ่ายที่เพิ่มขึ้น
- words (what + why, ICU segmenter): 73
- io (q=multi-hop, max iterations 4): เข้า: prompt จากขั้นก่อนหน้า / ออก: เรียก LLM 5 ครั้ง (Naive 1 ครั้ง) · หลักฐานครบ 2 จาก 2

## Graph

### `chunks`: ตัดเป็น chunk

- what: ใช้ chunk ขนาด M ชุดเดียวกับ pipeline อื่น ทุก chunk จะถูกส่งให้ LLM อ่านในขั้นถัดไป
- why: Graph RAG ไม่ได้เปลี่ยนการตัดเอกสาร สิ่งที่เปลี่ยนคือหลังจากนี้ Naive แปลง chunk เป็น vector แล้วจบ ส่วน Graph ให้ LLM อ่านทุกชิ้นเพื่อดึงออกมาว่าในเอกสารมีอะไรบ้าง และอะไรเกี่ยวกับอะไร
- words (what + why, ICU segmenter): 65
- io (q=multi-hop, local, level 0): เข้า: ข้อมูลรุ่นสินค้า ปี 2569 808 ตัวอักษร / ออก: 3 chunks (ทั้งคลัง 45 chunks จาก 13 เอกสาร)

### `extract`: สกัด entity และ relation

- what: LLM อ่านทีละ chunk แล้วเขียน entity ที่เจอ เช่น รุ่นสินค้า ชิ้นส่วน บริษัท และ relation ระหว่างกันพร้อมข้อความที่อ้างถึง กราฟจึงโตขึ้นทีละ chunk เว็บนี้ไม่ได้เรียก LLM จริง ผลการสกัดเขียนด้วยมือแทน
- why: กราฟเก็บว่าอะไรเชื่อมกับอะไรข้ามเอกสาร ซึ่ง vector ของ chunk ไม่ได้เก็บ แลกกับการเรียก LLM หนึ่งครั้งต่อ chunk ขณะที่ Naive ไม่เรียก LLM เลยตอน indexing
- words (what + why, ICU segmenter): 80
- io (q=multi-hop, local, level 0): เข้า: 45 chunks / ออก: 90 relations จาก 34 chunks (11 chunks ไม่พบ relation) · เรียก LLM 45 ครั้ง

### `merge`: รวม entity ที่ซ้ำกัน

- what: entity เดียวกันที่เจอในหลาย chunk รวมเป็น node เดียว relation หลายเส้นระหว่างคู่เดียวกันรวมเป็นเส้นเดียวที่หนาขึ้น ตำแหน่ง node มาจาก layout ที่ tools คำนวณไว้ด้วย seed คงที่ ระยะบนภาพจึงไม่ได้บอกความหมายที่ใกล้กัน
- why: การรวมทำให้ข้อมูลจากสองเอกสารต่อกันได้ ชื่อบริษัทในรายการสินค้ากับชื่อเดียวกันในทะเบียนผู้จัดหากลายเป็นจุดเดียว
- words (what + why, ICU segmenter): 74
- io (q=multi-hop, local, level 0): เข้า: 90 relations / ออก: 59 entities · 86 เส้น

### `communities`: จัดกลุ่ม community ด้วย Leiden

- what: Leiden จัด entity ที่เชื่อมกันแน่นไว้กลุ่มเดียวกัน โดยดูแค่เส้นในกราฟ ไม่ใช้ LLM และไม่ใช้ vector ระดับละเอียดใช้ resolution สูงกว่า จึงได้กลุ่มเล็กลงและมากขึ้น
- why: แต่ละกลุ่มคือเรื่องหนึ่งในคลัง เช่น แบตเตอรี่ของรุ่นหนึ่งกับผู้ผลิต ขั้นถัดไปจะสรุปทีละกลุ่ม คำถามภาพรวมจึงอ่านสรุปไม่กี่ฉบับแทนการอ่านทุก chunk
- words (what + why, ICU segmenter): 74
- io (q=multi-hop, local, level 0): เข้า: 59 entities · 86 เส้น / ออก: 9 communities (ระดับหยาบ resolution 1)

### `reports`: เขียน report ของแต่ละ community

- what: LLM อ่าน entity และ relation ในแต่ละกลุ่ม แล้วเขียน report หนึ่งฉบับต่อกลุ่ม report ในเว็บนี้เขียนด้วยมือ หลังเห็นผลการจัดกลุ่มจริง
- why: report ต่อข้อเท็จจริงจากหลายเอกสารไว้ในที่เดียวตั้งแต่ก่อนมีคำถาม ต้นทุนคือ LLM อีกหนึ่งครั้งต่อกลุ่ม รวมกับการสกัดแล้ว Graph เรียก LLM หลายสิบครั้งก่อนตอบคำถามแรกได้ ส่วน Naive ไม่เรียกเลย
- words (what + why, ICU segmenter): 74
- io (q=multi-hop, local, level 0): เข้า: 9 communities / ออก: 9 reports · indexing เรียก LLM 54 ครั้ง (สกัด 45 + report 9) · Naive 0 ครั้ง

### `match`: หา entity ที่ใกล้คำถาม

- what: เทียบ vector ของคำถามกับ vector ของ entity ทุกตัวด้วย cosine similarity แล้วเก็บ 5 ตัวที่ใกล้ที่สุดเป็นจุดเริ่ม
- why: local search ไม่ได้ค้น chunk ตรง ๆ แต่หาก่อนว่าคำถามพูดถึงอะไรในกราฟ แล้วเริ่มจากตรงนั้น ถ้า entity ที่ได้ไม่ใช่เรื่องที่ถาม ขั้นหลังจากนี้ก็พลาดตาม
- words (what + why, ICU segmenter): 61
- io (q=multi-hop, local, level 0): เข้า: vector คำถาม และ 59 entity vectors / ออก: 5 entities: FJ-700, ชุดแบตเตอรี่ 6,400 mAh, แบตเตอรี่ 2,600 mAh, แบตเตอรี่ 5,200 mAh, จังหวัดนครราชสีมา

### `expand`: ขยายไปรอบ entity

- what: จาก entity ตั้งต้น เก็บ relation ที่แตะมัน community ที่มีมันอยู่ และ chunk ที่ relation เหล่านั้นถูกสกัดมา ชิ้นที่แตะ entity ตั้งต้นหลายตัวขึ้นก่อน
- why: การเดินไปแค่หนึ่งทอดก็ตอบคำถามที่คำตอบอยู่ในสองเอกสารได้ เพราะ report ของ community ต่อข้อมูลข้ามเอกสารไว้แล้วตอน indexing ไม่ต้องเดินต่อหลายทอดตอนถาม
- words (what + why, ICU segmenter): 68
- io (q=multi-hop, local, level 0): เข้า: 5 entities ตั้งต้น / ออก: 15 relations · 3 communities · 10 chunks

### `context`: จัด context ตามงบ

- what: แบ่งงบ 2,400 ตัวอักษรเป็นสามส่วน report 600 relation 600 chunk ต้นทาง 1,200 แต่ละส่วนใส่ตามลำดับ ชิ้นแรกที่ล้นงบและทุกชิ้นหลังจากนั้นถูกทิ้ง
- why: LLM อ่านได้จำกัด GraphRAG จึงกันที่ให้ข้อมูลแต่ละชนิด ของที่ไม่ได้เข้า context LLM ไม่เห็น คำถามภาพรวมใน local search จึงได้แค่ report ที่ได้ที่ก่อน
- words (what + why, ICU segmenter): 67
- io (q=multi-hop, local, level 0): เข้า: 3 reports · 15 relations · 10 chunks / ออก: 2 reports · 15 relations · 3 chunks · ใช้ 2,114 จาก 2,400 ตัวอักษร

### `prompt`: ประกอบ prompt

- what: ใส่คำสั่งเดียวกับ Naive ไว้ด้านบน ตามด้วย report, relation และ chunk ที่ผ่านงบ แล้วปิดท้ายด้วยคำถาม
- why: context ของ Naive มีแค่ chunk ที่ใกล้คำถาม ของ Graph มี report ที่สรุปข้อมูลข้ามเอกสาร และ relation ที่บอกว่าอะไรเชื่อมกับอะไรด้วย
- words (what + why, ICU segmenter): 51
- io (q=multi-hop, local, level 0): เข้า: 2 reports · 15 relations · 3 chunks และคำถาม / ออก: prompt ยาว 2,355 ตัวอักษร

### `generate`: LLM สร้างคำตอบ

- what: LLM อ่าน prompt แล้วเขียนคำตอบ เว็บนี้ไม่เรียก LLM จริง คำตอบเขียนเตรียมไว้หลายฉบับ ระบบเลือกฉบับที่หลักฐานอยู่ใน prompt ครบ
- why: ดูจำนวนครั้งที่เรียก LLM local search เรียกครั้งเดียวเท่า Naive global เรียกหนึ่งครั้งต่อ report ตอน map และอีกครั้งตอน reduce ทุกครั้งที่ถาม นี่ยังไม่นับการเรียกตอน indexing
- words (what + why, ICU segmenter): 68
- io (q=multi-hop, local, level 0): เข้า: prompt จากขั้นก่อนหน้า / ออก: เรียก LLM 1 ครั้ง (Naive 1 ครั้ง) · หลักฐานครบ 2 จาก 2

### `map`: map: ทุก report ตอบคำถาม

- what: global search ทำแบบ map-reduce ขั้น map ให้ LLM ตอบคำถามจาก report ทีละฉบับ ครบทุกฉบับในระดับที่เลือก ได้คำตอบย่อยหรือคำว่าไม่มีข้อมูล ซึ่งเขียนเตรียมไว้
- why: ไม่มีเรื่องไหนตกหล่นเพราะไม่ติด top-k แลกกับ LLM หนึ่งครั้งต่อ report ทุกครั้งที่ถาม LLM ควรให้คะแนนความสำคัญ 0 ถึง 100 ด้วย เว็บนี้ใช้คะแนน reranker แทน เพราะไม่ได้เรียก LLM จริง
- words (what + why, ICU segmenter): 79
- io (q=multi-hop, global, level 0): เข้า: คำถาม และ 9 reports (ระดับหยาบ) / ออก: คำตอบย่อย 2 ฉบับ ไม่มีข้อมูล 7 ฉบับ · เรียก LLM 9 ครั้ง

### `filter`: เรียงตามความสำคัญ

- what: เรียงคำตอบย่อยตามคะแนน reranker แล้วเก็บ 3 ฉบับบนสุดไว้ reduce
- why: reranker ถูกฝึกให้ดูว่าข้อความตอบคำถามตรง ๆ หรือไม่ report ที่สรุปเรื่องเดียวไม่ได้ตอบคำถามภาพรวมตรง ๆ คะแนนจึงอาจเล็กมาก และต่างกันหลายร้อยเท่าระหว่างคำถาม จึงเก็บตามอันดับแทนการตัดที่คะแนนคงที่
- words (what + why, ICU segmenter): 64
- io (q=multi-hop, global, level 0): เข้า: 9 คำตอบย่อยพร้อมคะแนน / ออก: เก็บ 3 จาก 9 · คะแนนสูงสุด 0.99

### `reduce`: reduce: รวมคำตอบย่อย

- what: นำคำตอบย่อยที่ผ่านการกรองมาเรียงตามความสำคัญ ปิดท้ายด้วยคำถาม แล้วส่งให้ LLM เขียนเป็นคำตอบเดียว
- why: LLM อ่านแค่คำตอบย่อยไม่กี่ข้อที่สรุปมาจาก report แทนการอ่านทุก chunk วิธีนี้จึงยังใช้ได้เมื่อคลังใหญ่ขึ้น ต่างจากการเพิ่ม top-k ของ Naive ที่ได้ผลเพราะคลังนี้เล็ก
- words (what + why, ICU segmenter): 69
- io (q=multi-hop, global, level 0): เข้า: 3 คำตอบย่อย และคำถาม / ออก: ข้อความยาว 319 ตัวอักษร

# Part B: questions

- `battery` label: แบตเตอรี่อยู่ได้นานแค่ไหน
  - text: ถ้าแบตเต็ม เครื่อง FJ-500 จะทำความสะอาดได้นานกี่ชั่วโมงก่อนต้องกลับไปเสียบไฟ
- `error-code` label: รหัส E-42
  - text: แอปขึ้น E-42 หมายความว่าอะไร
- `not-in-corpus` label: ไม่มีในเอกสาร
  - text: หุ่นยนต์ดูดฝุ่นรุ่นไหนใช้ทำความสะอาดแผงโซลาร์เซลล์บนหลังคาได้บ้าง
- `multi-hop` label: ต้องต่อสองเอกสาร
  - text: แบตเตอรี่ที่ใส่ใน FJ-700 มาจากจังหวัดอะไร
- `themes` label: ภาพรวมทั้งคลัง
  - text: โดยรวมแล้ว ลูกค้าแจ้งปัญหาเรื่องอะไรเข้ามาซ้ำ ๆ บ่อยที่สุด

# Part C: glossary

- `chunk` **chunk**: ท่อนข้อความที่ตัดออกมาจากเอกสาร เป็นหน่วยที่ระบบค้นหาและส่งให้ LLM อ่าน เช่น ข้อหนึ่งในตารางรหัสข้อผิดพลาดกับข้อความรอบ ๆ
- `token` **token**: หน่วยย่อยของข้อความที่ระบบนับ BM25 ในเว็บนี้ใช้คำที่ PyThaiNLP ตัดไว้ เช่น แบตเตอรี่ หรือ E-42 ส่วน LLM ใช้ตัวตัดของตัวเองที่มักแบ่งละเอียดกว่าคำ และคิดราคาตามจำนวน token
- `embedding` **embedding**: การให้โมเดลแปลงข้อความเป็น vector ที่แทนความหมาย ข้อความที่ความหมายใกล้กันจะได้ vector ที่ชี้ไปทางใกล้กันแม้ใช้คำต่างกัน เช่น แบตเต็ม กับ ชาร์จเต็ม
- `vector` **vector**: ชุดตัวเลขเรียงกัน โมเดลในเว็บนี้ให้ 384 ตัวเลขต่อข้อความ ตัวเลขแต่ละตัวอ่านความหมายเองไม่ได้ ต้องเทียบทั้งชุดกับ vector อื่น
- `cosine` **cosine similarity**: วัดว่า vector สองตัวชี้ไปทางเดียวกันแค่ไหน ได้ค่าระหว่าง -1 ถึง 1 ยิ่งใกล้ 1 ยิ่งความหมายใกล้กัน โมเดลในเว็บนี้ให้คะแนนกระจุกอยู่ช่วงสูง จึงควรดูอันดับมากกว่าตัวเลข
- `dense` **dense**: การค้นด้วย embedding เรียกว่า dense เพราะ vector มีค่าในทุกช่อง มันเทียบความหมาย จึงเจอ chunk ที่ใช้คำต่างจากคำถามได้ แต่อาจสับสนคำที่ต้องตรงตัว เช่น E-42 กับ E-24
- `sparse` **sparse**: การค้นจากคำที่ตรงกัน เช่น BM25 เรียกว่า sparse เพราะถ้าเขียน chunk เป็นแถวที่มีช่องสำหรับทุกคำในคลัง ช่องเกือบทั้งหมดจะเป็น 0 มีค่าเฉพาะคำที่อยู่ใน chunk นั้น
- `bm25` **BM25**: สูตรให้คะแนน chunk จากคำในคำถามที่พบใน chunk คำที่มีในไม่กี่ chunk เช่น E-42 ได้น้ำหนักมากกว่าคำที่มีแทบทุก chunk ส่วนคำที่ซ้ำหลายครั้งได้คะแนนเพิ่มแบบลดหลั่น
- `rrf` **RRF** (Reciprocal Rank Fusion): วิธีรวมผลค้นหลายลิสต์ด้วยอันดับแทนคะแนน chunk ได้ 1/(k + อันดับ) จากแต่ละลิสต์ที่มันอยู่ แล้วนำมาบวกกัน เช่น อันดับ 1 เมื่อ k = 60 ได้ 1/61 ≈ 0.0164
- `rerank` **rerank**: ให้อีกโมเดลหนึ่ง (cross-encoder) อ่านคำถามคู่กับ chunk ทีละคู่แล้วให้คะแนนใหม่ จากนั้นเรียงลิสต์ตามคะแนนนี้ ช้ากว่าการเทียบ vector มาก จึงใช้กับลิสต์สั้นที่ค้นมาแล้วเท่านั้น
- `topK` **top-k**: จำนวน chunk อันดับต้นที่เก็บไว้ส่งให้ LLM เช่น top-k = 2 คือส่ง 2 chunks ที่คะแนนสูงสุด ชิ้นที่เหลือ LLM จะไม่ได้เห็นเลย
- `topN` **top-n**: ในหน้า Hybrid คือจำนวนอันดับที่ BM25 และ dense แต่ละทางส่งเข้าไปรวมกันใน RRF ต่างจาก top-k ซึ่งเป็นจำนวน chunk สุดท้ายที่ส่งให้ LLM
- `prompt` **prompt**: ข้อความทั้งหมดที่ส่งให้ LLM ในครั้งเดียว ในเว็บนี้คือคำสั่ง ตามด้วย chunk ที่ค้นมา แล้วปิดท้ายด้วยคำถาม
- `llm` **LLM** (Large Language Model): โมเดลที่อ่านข้อความแล้วเขียนข้อความต่อ ใน RAG มันเขียนคำตอบจาก prompt และรู้เฉพาะสิ่งที่อยู่ใน prompt กับสิ่งที่เรียนมาตอนฝึก เว็บนี้ไม่ได้เรียก LLM จริง คำตอบเขียนเตรียมไว้
- `context` **context**: ข้อมูลที่ใส่ไว้ใน prompt ให้ LLM ใช้ตอบ ในเว็บนี้คือ chunk ที่ผ่าน top-k ถ้าหลักฐานไม่อยู่ใน context คำตอบก็อ้างหลักฐานนั้นไม่ได้
- `pca` **PCA** (Principal Component Analysis): วิธีย่อข้อมูลหลายมิติให้เหลือน้อยมิติ โดยเก็บทิศที่ข้อมูลกระจายมากที่สุดไว้ เว็บนี้ใช้ย่อ vector 384 มิติให้เหลือ 2 มิติเพื่อวาดแผนที่ ระยะบนแผนที่จึงเป็นแค่ภาพประมาณ
- `crag` **CRAG** (Corrective Retrieval Augmented Generation): RAG ที่ตรวจผลค้นก่อนส่งให้ LLM ถ้าผลค้นดีจะคัดเฉพาะส่วนที่เกี่ยว ถ้าแย่จะทิ้งแล้วไปค้นเว็บ ถ้าก้ำกึ่งจะทำทั้งสองทาง เสนอโดย Yan และคณะ ปี 2024
- `evaluator` **evaluator**: โมเดลที่ให้คะแนนว่าข้อความเกี่ยวกับคำถามแค่ไหน งานวิจัย CRAG ฝึก T5-large ขึ้นมาเพื่องานนี้ เว็บนี้ใช้ reranker ตัวเดียวกับหน้า Hybrid แทน คะแนนจึงอยู่ระหว่าง 0 ถึง 1
- `threshold` **threshold**: เส้นแบ่งคะแนนที่ใช้ตัดสิน CRAG มีสองเส้น ถ้ามี chunk เกิน upper ถือว่าค้นถูก ถ้าทุก chunk ต่ำกว่า lower ถือว่าค้นผิด ระหว่างสองเส้นคือก้ำกึ่ง
- `refine` **refine**: ขั้นคัดข้อมูลของ CRAG ตัดข้อความเป็น strip ให้คะแนนทีละ strip ทิ้งท่อนที่คะแนนต่ำ แล้วต่อท่อนที่เหลือกลับตามลำดับเดิม LLM จึงได้อ่านแต่ส่วนที่เกี่ยว
- `strip` **strip**: ท่อนข้อความที่เล็กกว่า chunk ในเว็บนี้คือหนึ่งบรรทัดของเอกสาร หรือหนึ่งย่อหน้าของหน้าเว็บ CRAG ให้คะแนนทีละ strip เพื่อเก็บเฉพาะส่วนที่ตอบคำถาม
- `agent` **agent**: LLM ที่ทำงานเป็นวง คิดว่ายังขาดอะไร เลือก tool มาใช้ ดูผล แล้วตัดสินว่าพอหรือยัง ขั้นถัดไปจึงขึ้นกับสิ่งที่มันเพิ่งเจอ ไม่ได้กำหนดไว้ล่วงหน้า
- `tool` **tool**: ความสามารถที่โปรแกรมเปิดให้ LLM เรียกใช้ เช่น ค้นเอกสาร เปิดตารางสินค้า หรือค้นเว็บ LLM แค่เขียนว่าจะเรียก tool ไหนด้วยค่าอะไร โปรแกรมเป็นคนเรียกจริงแล้วส่งผลกลับไปให้อ่าน
- `iteration` **iteration**: หนึ่งรอบของ agent คือคิด เรียก tool ดูผล และตัดสินว่าพอหรือยัง max iterations คือจำนวนรอบสูงสุดที่ยอมให้วน กันไม่ให้ agent วนไม่จบและเรียก LLM ไม่หยุด
- `entity` **entity**: สิ่งที่มีชื่อซึ่ง LLM ดึงออกมาจากเอกสาร เช่น รุ่นสินค้า ชิ้นส่วน บริษัท หรือรหัสข้อผิดพลาด เป็นจุดหนึ่งในกราฟ ชื่อเดียวกันจากหลาย chunk รวมเป็นจุดเดียว
- `relation` **relation**: ความเกี่ยวข้องระหว่าง entity สองตัวที่ LLM เขียนจากข้อความในเอกสาร เช่น FJ-700 ใช้แบตเตอรี่จากบริษัทหนึ่ง เป็นเส้นหนึ่งในกราฟ และชี้กลับไปยังข้อความต้นทางได้
- `community` **community**: กลุ่มของ entity ที่เชื่อมกันเองแน่นกว่าเชื่อมกับส่วนอื่นของกราฟ มักตรงกับเรื่องหนึ่งในคลัง เช่น แบตเตอรี่ของรุ่นหนึ่งกับบริษัทที่ผลิต
- `leiden` **Leiden**: อัลกอริทึมแบ่งกราฟเป็นกลุ่ม ให้เส้นภายในกลุ่มแน่นกว่าเส้นที่ออกไปนอกกลุ่ม resolution ยิ่งสูงยิ่งได้กลุ่มเล็กลงและมากขึ้น เว็บนี้คำนวณไว้ล่วงหน้าด้วย seed คงที่
- `report` **community report**: สรุปที่ LLM เขียนจาก entity และ relation ใน community หนึ่ง หนึ่งฉบับต่อกลุ่ม เขียนตอน indexing ก่อนมีคำถาม ในเว็บนี้เขียนด้วยมือ
- `mapReduce` **map-reduce**: วิธีตอบเป็นสองขั้น map ให้ LLM ตอบจากข้อมูลทีละส่วนแยกกัน reduce รวมคำตอบย่อยเป็นคำตอบเดียว LLM จึงไม่ต้องอ่านทุกส่วนในครั้งเดียว
- `localSearch` **local search**: การค้นของ Graph RAG ที่เริ่มจาก entity ใกล้คำถาม แล้วรวบ relation, report และ chunk รอบ ๆ มาเป็น context เหมาะกับคำถามถึงสิ่งที่ระบุชื่อได้
- `globalSearch` **global search**: การค้นของ Graph RAG ที่ถามทุก report ในระดับหนึ่งแบบ map-reduce เหมาะกับคำถามเรื่องภาพรวมของทั้งคลัง แต่เรียก LLM หนึ่งครั้งต่อ report ทุกครั้งที่ถาม

# Part D: scripted answers (src/data/source/answers.json)

### `battery-all-modes` (q=battery, verdict=correct)

- text: ถ้าชาร์จเต็ม FJ-500 ทำความสะอาดได้ประมาณ 2 ชั่วโมง (120 นาที) ในโหมดมาตรฐาน ถ้าใช้โหมดเงียบ FJ-500 จะได้ราว 2 ชั่วโมงครึ่ง (150 นาที) ส่วนโหมดแรงสูง FJ-500 ได้ราว 1 ชั่วโมง 10 นาที (70 นาที)
- note: ตอบถูก คำถามใช้คำว่า แบตเต็ม และ ชั่วโมง แต่เอกสารเขียนว่า ชาร์จเต็ม และ นาที embedding ยังจับได้ว่าความหมายตรงกัน
- notes.hybrid: ตอบถูก ทั้งสองทางเจอ chunk นี้ dense จับความหมายได้แม้คำถามเขียนว่า แบตเต็ม และ ชั่วโมง ส่วน BM25 เจอจากคำว่า FJ-500 และ เต็ม คำถามแบบนี้ Naive ก็ตอบได้แล้ว
- notes.corrective: ตอบถูก ท่อนที่มีเวลาทำงานครบทุกโหมดผ่านการ refine เข้าไปใน prompt คำถามแบบนี้ Naive ก็ตอบได้แล้ว CRAG เพิ่มขั้นตรวจและขั้นคัดท่อนเข้ามา แต่คำตอบไม่ได้ดีขึ้น
- notes.agentic: ตอบถูกตั้งแต่รอบแรก เพราะการค้นด้วยคำถามเดิมได้ chunk ที่มีคำตอบ เหมือนที่ Naive ได้ agent ตัดสินว่าพอแล้วจึงหยุด แต่เรียก LLM 3 ครั้ง ขณะที่ Naive เรียกครั้งเดียว คำถามแบบนี้ไม่ต้องใช้ agent

### `battery-high-power-only` (q=battery, verdict=partial)

- text: ประมาณ 70 นาที หรือราว 1 ชั่วโมง ในโหมดแรงสูง ข้อมูลที่ได้รับไม่ได้บอกเวลาของโหมดอื่น
- note: ไม่ครบ chunk ที่ได้มาเริ่มกลางประโยค ตัวเลข 150 และ 120 นาทีอยู่ใน chunk ก่อนหน้าที่ไม่ได้ถูกเลือก

### `battery-web-review` (q=battery, verdict=partial)

- text: จากรีวิวบนเว็บ ผู้ผลิตระบุว่า FJ-500 ใช้ได้ 120 นาทีในโหมดมาตรฐาน แต่ผู้รีวิวจับเวลาจริงตอนชาร์จเต็มได้ราว 105 นาที ข้อมูลที่ได้รับไม่ได้บอกเวลาของโหมดอื่น
- note: ไม่ครบ คู่มือที่มีเวลาทำงานครบทุกโหมดถูกทิ้งไป เพราะ lower ตั้งไว้สูงกว่าคะแนนที่ evaluator ให้มัน คำตอบจึงมาจากรีวิวบนเว็บ ซึ่งบอกแค่โหมดมาตรฐาน และมีตัวเลขที่ผู้รีวิววัดเองปนมา

### `battery-fallback` (q=battery, verdict=none)

- text: ข้อมูลที่ได้รับไม่ได้บอกว่า FJ-500 ทำงานได้นานเท่าไรเมื่อชาร์จเต็ม
- note: ไม่ได้คำตอบ ไม่มี chunk ไหนใน context ที่มีตัวเลขเวลาทำงาน
- notes.graph: ไม่ได้คำตอบ ไม่มีความสัมพันธ์ไหนในกราฟเก็บเวลาทำงานของแบตเตอรี่ไว้ รายงานของกลุ่มจึงไม่มีตัวเลขนี้ และ chunk คู่มือที่มีตัวเลขก็ไม่ได้เข้า context คำถามข้อเท็จจริงจากเอกสารเดียวแบบนี้ Naive ตอบได้โดยไม่ต้องสร้างกราฟ

### `error-code-agent-e24` (q=error-code, verdict=none, budgetSpent)

- text: เอกสารที่ค้นได้อธิบายรหัส E-24 ว่าแปรงหลักติดขัด ซึ่งเป็นคนละรหัสกับ E-42 และยังไม่พบคำอธิบายของ E-42 ค้นครบจำนวนรอบที่ตั้งไว้แล้ว จึงยังตอบไม่ได้ว่า E-42 หมายถึงอะไร
- note: ไม่ได้คำตอบ รอบเดียวที่ตั้งไว้ค้นเจอ FAQ ของ E-24 แบบเดียวกับ Naive แต่ agent ตัดสินว่าเป็นคนละรหัส จึงไม่ตอบผิดแบบ Naive และบอกตรง ๆ ว่ายังตอบไม่ได้ เพิ่ม max iterations เป็น 2 แล้ว agent จะค้นใหม่จนเจอ E-42

### `error-code-e42` (q=error-code, verdict=correct)

- text: E-42 หมายถึงเลเซอร์นำทางติดขัด ฝาครอบเลเซอร์ด้านบนถูกกดค้างหรือมีของขัดหัวเลเซอร์ เครื่องจึงระบุตำแหน่งตัวเองไม่ได้ ให้กดฝาครอบเบา ๆ ให้เด้งกลับ ถ้ายังขึ้น E-42 ซ้ำ ให้ส่งเครื่องไปศูนย์ลาดพร้าว
- note: ตอบถูก เพราะ chunk ที่อธิบาย E-42 อยู่ใน context ลองดูอันดับในขั้น top-k ด้วยว่า chunk ของ E-24 อยู่สูงกว่าหรือไม่
- notes.hybrid: ตอบถูก BM25 จับรหัส E-42 ได้ตรงตัวและให้ chunk ที่อธิบาย E-42 เป็นอันดับ 1 แม้ dense จะให้ FAQ ของ E-24 สูงกว่า RRF จึงพา chunk นี้เข้าไปอยู่ใน context ที่ส่งให้ LLM
- notes.corrective: ตอบถูก evaluator ให้ chunk ของ E-42 คะแนนไม่สูง แต่ CRAG ทิ้ง chunk ที่ค้นมาก็ต่อเมื่อทุกชิ้นต่ำกว่า lower เท่านั้น ตอน refine ท่อนที่อธิบาย E-42 ผ่านเกณฑ์กรอง ส่วนท่อน FAQ ของ E-24 ที่หลอก Naive ต่ำกว่าเกณฑ์จึงถูกกรองออก
- notes.agentic: ตอบถูกในรอบที่ 2 รอบแรกค้นด้วยคำถามเดิมได้ FAQ ของ E-24 แบบเดียวกับ Naive agent อ่านแล้วเห็นว่าเป็นคนละรหัส จึงค้นใหม่ด้วยคำค้นที่เน้น E-42 ส่วน Hybrid แก้ปัญหานี้ได้ด้วย BM25 โดยเรียก LLM ครั้งเดียว
- notes.graph: ตอบถูก entity ที่ใกล้คำถามที่สุดคือ E-42 local search จึงเริ่มจากมัน และดึง chunk ที่ความสัมพันธ์ของ E-42 ถูกสกัดออกมาเข้า context ด้วย chunk นั้นมีคำอธิบาย E-42 ครบ

### `error-code-e42-meaning-only` (q=error-code, verdict=partial)

- text: E-42 หมายถึงเลเซอร์นำทางติดขัด เพราะฝาครอบเลเซอร์ด้านบนถูกกดค้างหรือมีของขัดหัวเลเซอร์ แต่ข้อมูลที่ได้รับไม่ได้บอกวิธีแก้
- note: ไม่ครบ ได้ความหมายของ E-42 แต่วิธีแก้อยู่ใน chunk ถัดไปที่ไม่ได้ถูกเลือก

### `error-code-e24-confusion` (q=error-code, verdict=wrong)

- text: แปลว่าแปรงหลักติดขัด มักเกิดจากเส้นผมหรือขนสัตว์พันแปรง ให้ถอดแปรงหลักออกมาตัดสิ่งที่พันแล้วใส่กลับ
- note: ผิด นี่คือความหมายของ E-24 ไม่ใช่ E-42 คำถามใน FAQ เขียนเกือบเหมือนคำถามของเรา ต่างกันแค่ตัวเลขสลับที่ embedding จึงให้คะแนนสูง และ LLM ก็ตอบตาม
- notes.hybrid: ผิด นี่คือความหมายของ E-24 ไม่ใช่ E-42 RRF ให้ chunk ของ E-42 อันดับ 1 แต่ reranker ให้คะแนนบันทึกตั๋วเดือนกุมภาพันธ์และ FAQ ของ E-24 สูงกว่า chunk ของ E-42 จึงตกไปอยู่หลังเส้นตัด top-k และ LLM ตอบตาม FAQ reranker ก็เป็นอีกโมเดลหนึ่งที่ผิดได้

### `error-code-graph-summary` (q=error-code, verdict=partial)

- text: E-42 หมายถึงเลเซอร์นำทางติดขัด ถ้าขึ้นซ้ำให้ส่งเครื่องไปศูนย์ลาดพร้าว ข้อมูลที่ได้รับไม่ได้บอกสาเหตุหรือวิธีแก้เบื้องต้น
- note: ไม่ครบ ได้ความหมายของ E-42 และรู้ว่าต้องส่งศูนย์ลาดพร้าวถ้าขึ้นซ้ำ แต่ส่วนที่บอกว่าฝาครอบถูกกดค้าง และให้กดฝาครอบให้เด้งกลับ ไม่อยู่ใน context
- notes.graph: ไม่ครบ global search ตอบจากรายงานของกลุ่ม ซึ่งเขียนจากความสัมพันธ์ที่สกัดไว้ วิธีกดฝาครอบให้เด้งกลับไม่ได้ถูกสกัดเป็นความสัมพันธ์ จึงหายไปตั้งแต่ตอน indexing คำถามที่ถามรายละเอียดในเอกสารเดียวเหมาะกับ local search หรือ Hybrid มากกว่า

### `error-code-fallback` (q=error-code, verdict=none)

- text: ข้อมูลที่ได้รับไม่ได้พูดถึงรหัส E-42
- note: ไม่ได้คำตอบ chunk ที่อธิบาย E-42 ไม่อยู่ใน context
- notes.corrective: ไม่ได้คำตอบ ทุก chunk ที่ค้นมาได้คะแนนต่ำกว่า lower รวมถึง chunk ที่อธิบาย E-42 CRAG จึงทิ้งทั้งหมดแล้วไปค้นเว็บ แต่กระทู้จากเว็บไม่ผ่านเกณฑ์กรอง prompt จึงไม่มีข้อมูลเลย

### `not-in-corpus-agent-table` (q=not-in-corpus, verdict=partial, budgetSpent)

- text: ตารางสินค้ามี FJ-300 FJ-500 และ FJ-700 แต่ไม่มีรุ่นไหนระบุว่าใช้ทำความสะอาดแผงโซลาร์เซลล์ได้ ค้นครบจำนวนรอบที่ตั้งไว้แล้วก่อนจะได้หาข้อมูลจากแหล่งอื่น จึงยังตอบไม่ได้แน่ชัด
- note: ไม่ครบ agent ไม่แต่งคำตอบจากตารางสินค้าแบบที่ Naive แต่งจาก chunk รุ่นสินค้า แต่หมดรอบก่อนจะได้ค้นเว็บ จึงบอกได้แค่ว่าตารางไม่มีข้อมูลนี้ เพิ่ม max iterations เป็น 2 แล้ว agent จะไปค้นเว็บต่อ

### `not-in-corpus-web` (q=not-in-corpus, verdict=correct)

- text: ไม่มีหุ่นยนต์ดูดฝุ่นรุ่นไหนเหมาะกับการทำความสะอาดแผงโซลาร์เซลล์บนหลังคา หุ่นยนต์ดูดฝุ่นสำหรับบ้านออกแบบมาให้วิ่งบนพื้นเรียบในอาคาร ไม่ได้ออกแบบให้ทำงานบนแผงโซลาร์เซลล์ที่ลาดเอียงและตากแดด แผงบนหลังคาต้องใช้หุ่นยนต์ทำความสะอาดแผงโซลาร์โดยเฉพาะ ซึ่งเกาะขอบแผงได้และใช้แปรงขนนุ่มหมุนปัดฝุ่น
- note: ตอบถูก ไม่มีเอกสารในคลังพูดถึงแผงโซลาร์เซลล์ evaluator จึงให้คะแนนทุก chunk ต่ำ CRAG ไม่ส่ง chunk เหล่านั้นให้ LLM แต่ไปค้นเว็บ แล้วได้ข้อมูลที่ตอบคำถามได้จริง ถ้าแค่เติมบรรทัด ถ้าไม่รู้ให้บอกว่าไม่รู้ ใน prompt ของ Naive อย่างดีที่สุดก็ได้แค่คำว่าไม่รู้
- notes.agentic: ตอบถูก agent ดูตารางสินค้าก่อน ไม่พบรุ่นที่ใช้กับแผงโซลาร์เซลล์ จึงเลือกเองว่าจะค้นเว็บต่อ Corrective ก็ค้นเว็บเหมือนกัน แต่เพราะคะแนนจาก evaluator ต่ำกว่า threshold ตามทางที่กำหนดไว้ล่วงหน้า

### `not-in-corpus-models` (q=not-in-corpus, verdict=wrong)

- text: ฝุ่นจางมี FJ-300 รุ่นเริ่มต้นที่นำทางด้วยไจโรสโคป และ FJ-500 รุ่นขายดีที่นำทางด้วยเลเซอร์ LiDAR ทั้งสองรุ่นน่าจะใช้ทำความสะอาดแผงโซลาร์เซลล์ได้ แนะนำ FJ-500 เพราะนำทางได้แม่นกว่า
- note: ผิด ไม่มีเอกสารไหนพูดถึงแผงโซลาร์เซลล์เลย แต่ Naive ส่ง chunk ที่ใกล้ที่สุดให้ LLM เสมอ LLM จึงหยิบข้อมูลรุ่นสินค้ามาแต่งเป็นคำตอบ
- notes.hybrid: ผิด ไม่มีเอกสารไหนพูดถึงแผงโซลาร์เซลล์ แต่ทั้ง BM25 และ dense คืนอันดับมาเสมอ chunk รุ่นสินค้ามีคำว่า หุ่นยนต์ ดูด ฝุ่น และ รุ่น ตรงกับคำถาม จึงติดอันดับต้นของทั้งสองลิสต์ reranker ก็ช่วยไม่ได้ เพราะมันแค่เรียงลำดับใหม่ ไม่ได้ทิ้งชิ้นที่ไม่เกี่ยว

### `not-in-corpus-every-model` (q=not-in-corpus, verdict=wrong)

- text: หุ่นยนต์ดูดฝุ่นฝุ่นจางใช้ได้ทุกรุ่น เพียงดูแลรักษาตามรอบเวลาที่กำหนดเพื่อให้เครื่องดูดได้แรง
- note: ผิด chunk นี้พูดถึงการดูแลรักษาเครื่องทุกรุ่น ไม่ได้พูดถึงแผงโซลาร์เซลล์ LLM เห็นคำว่า ทุกรุ่น แล้วตอบเกินกว่าข้อมูล

### `not-in-corpus-fallback` (q=not-in-corpus, verdict=correct)

- text: ข้อมูลที่ได้รับไม่ได้บอกว่ารุ่นไหนใช้ทำความสะอาดแผงโซลาร์เซลล์ได้
- note: ตอบถูก ไม่มีเอกสารไหนพูดถึงเรื่องนี้ การบอกว่าไม่รู้คือคำตอบที่ดีที่สุด
- notes.corrective: ตอบถูกแบบไม่มีคำตอบ ไม่มีท่อนไหนผ่านเกณฑ์กรองเข้าไปใน prompt LLM จึงบอกว่าไม่รู้แทนการแต่งคำตอบ แต่ upper ที่ต่ำทำให้ CRAG เลือกเส้นทาง Correct จึงไม่ได้ไปค้นเว็บหาข้อมูลจากแหล่งอื่น
- notes.graph: ตอบถูกแบบไม่มีคำตอบ แต่อย่าสรุปว่า Graph กันการแต่งคำตอบได้ global search ได้คำตอบว่าไม่มีข้อมูลจากทุก report ส่วน local search ได้ chunk ข้อมูลรุ่นสินค้าเข้า context เหมือน Naive แค่ไม่ใช่ท่อน FJ-300 กับ FJ-500 ที่ Naive หยิบมาแต่ง Graph ไม่ได้ตรวจว่าค้นพลาด และไม่ได้ไปหาแหล่งอื่นแบบ CRAG

### `multi-hop-agent-half` (q=multi-hop, verdict=partial, budgetSpent)

- text: แบตเตอรี่ของ FJ-700 สั่งจากบริษัท วารีเซลล์ จำกัด แต่ยังไม่พบว่าบริษัทนี้ผลิตที่จังหวัดใด ค้นครบจำนวนรอบที่ตั้งไว้แล้ว คำตอบนี้จึงยังไม่ครบ
- note: ได้ครึ่งเดียว รอบเดียวที่ตั้งไว้ได้มาแค่ชื่อบริษัทที่ผลิตแบตเตอรี่ แบบเดียวกับ Naive agent รู้ว่ายังขาดจังหวัด แต่หมดรอบก่อนจะได้ค้นต่อด้วยชื่อวารีเซลล์ จึงตอบเท่าที่มีและบอกว่ายังไม่ครบ

### `multi-hop-both-documents` (q=multi-hop, verdict=correct)

- text: แบตเตอรี่ของ FJ-700 สั่งจากบริษัท วารีเซลล์ จำกัด ซึ่งมีฐานการผลิตอยู่ในนิคมอุตสาหกรรมที่อำเภอปลวกแดง จังหวัดระยอง
- note: ตอบถูก เพราะ context มีครบสองชิ้น ชิ้นแรกบอกว่าแบตเตอรี่มาจากวารีเซลล์ ชิ้นที่สองบอกว่าวารีเซลล์อยู่ที่ระยอง
- notes.agentic: ตอบถูกในรอบที่ 2 รอบแรกได้แค่ชื่อบริษัทที่ผลิตแบตเตอรี่ เหมือนที่ Naive ได้ agent จึงค้นต่อด้วยชื่อวารีเซลล์ ซึ่งไม่มีอยู่ในคำถามเดิม แล้วเจอทะเบียนผู้จัดหาที่บอกจังหวัด การค้นรอบเดียวทำแบบนี้ไม่ได้ เพราะตอนเริ่มค้นยังไม่รู้ชื่อบริษัท
- notes.graph: ตอบถูก ตอน indexing Leiden จัด FJ-700 ชุดแบตเตอรี่ วารีเซลล์ และจังหวัดระยองไว้ในกลุ่มเดียวกัน รายงานของกลุ่มนี้จึงต่อข้อมูลจากรายการสินค้ากับทะเบียนผู้จัดหาไว้ให้แล้ว ไม่ต้องรู้ชื่อวารีเซลล์ก่อนค้นแบบที่ agent ต้องค้นสองรอบ

### `multi-hop-half` (q=multi-hop, verdict=partial)

- text: แบตเตอรี่ของ FJ-700 สั่งจากบริษัท วารีเซลล์ จำกัด แต่ข้อมูลที่ได้รับไม่ได้บอกว่าบริษัทนี้ผลิตที่จังหวัดใด
- note: ได้ครึ่งเดียว คำตอบต้องต่อข้อมูลจากสองเอกสาร ชิ้นที่บอกจังหวัดอยู่ในทะเบียนผู้จัดหาและไม่มีคำว่า FJ-700 เลย คะแนน cosine กับคำถามจึงต่ำจนไม่ติด top-k
- notes.hybrid: ได้ครึ่งเดียว ชิ้นที่บอกว่าวารีเซลล์อยู่ระยองอยู่ในทะเบียนผู้จัดหา ไม่มีคำว่า FJ-700 หรือ แบตเตอรี่ เลย BM25 เจอมันจากคำว่า จังหวัด คำเดียว dense ไม่ให้ติด 10 อันดับแรก และ reranker ให้คะแนนต่ำ มันจึงไม่ถึง LLM การค้นรอบเดียวไม่รู้ว่าต้องถามต่อว่าวารีเซลล์อยู่ที่ไหน
- notes.corrective: ได้ครึ่งเดียว evaluator บอกได้ว่า chunk สินค้าเกี่ยวกับคำถาม แต่บอกไม่ได้ว่าข้อมูลครบหรือยัง ชิ้นที่บอกว่าวารีเซลล์อยู่ระยองไม่ถูกค้นมาตั้งแต่แรก และ refine ทำได้แค่คัดจากสิ่งที่ค้นมา

### `multi-hop-fallback` (q=multi-hop, verdict=none)

- text: ข้อมูลที่ได้รับไม่ได้บอกว่าแบตเตอรี่ของ FJ-700 ผลิตที่ไหน
- note: ไม่ได้คำตอบ ไม่มี chunk ไหนใน context บอกว่าแบตเตอรี่ของ FJ-700 มาจากใคร
- notes.corrective: ไม่ได้คำตอบ chunk สินค้าที่บอกว่าแบตเตอรี่มาจากวารีเซลล์ได้คะแนนต่ำกว่า lower ที่ตั้งไว้ CRAG จึงทิ้งมันพร้อมชิ้นอื่น ส่วนเว็บได้แค่หน้าร้านขายแบตเตอรี่ทดแทน ซึ่งไม่ได้บอกว่าแบตเตอรี่ของบริษัทผลิตที่ไหน

### `themes-agent-4` (q=themes, verdict=partial, budgetSpent)

- text: จากบันทึกที่ค้นได้ ปัญหาที่ซ้ำบ่อยที่สุดคือเส้นผมหรือขนสัตว์พันแปรงหลัก 3 ใบ รองลงมาคือแอปเชื่อมต่อกับเครื่องไม่ได้ 2 ใบ และแบตเตอรี่ใช้งานได้สั้นลง 2 ใบ แต่ยังไม่เห็นบันทึกเดือนกุมภาพันธ์เลย ค้นครบจำนวนรอบที่ตั้งไว้แล้ว ตัวเลขนี้จึงยังไม่ครบ
- note: ไม่ครบ ทิศทางถูก แต่จำนวนต่ำกว่าจริง ทั้งคลังมีเรื่องแปรงหลัก 5 ใบ การเชื่อมต่อ 4 ใบ และแบตเตอรี่ 3 ใบ search_docs ให้ครั้งละ 2 chunks ค้น 4 รอบจึงได้แค่บางส่วน และไม่มีคำค้นไหนพาไปถึงเดือนกุมภาพันธ์ คำถามภาพรวมต้องอ่านทั้งคลัง การวนค้นทีละเรื่องจึงไม่พอ

### `themes-agent-3` (q=themes, verdict=partial, budgetSpent)

- text: จากบันทึกที่ค้นได้ ปัญหาที่ซ้ำบ่อยที่สุดคือเส้นผมหรือขนสัตว์พันแปรงหลัก 3 ใบ รองลงมาคือแอปเชื่อมต่อกับเครื่องไม่ได้ 2 ใบ และเริ่มเห็นเรื่องแบตเตอรี่ แต่ยังไม่เห็นบันทึกเดือนกุมภาพันธ์และเมษายน ค้นครบจำนวนรอบที่ตั้งไว้แล้ว คำตอบนี้จึงยังไม่ครบ
- note: ไม่ครบ agent ค้นทีละเรื่องได้ครั้งละ 2 chunks ค้น 3 รอบจึงเห็นตั๋วแค่บางส่วน และยังไม่เห็นเดือนกุมภาพันธ์กับเมษายน คำถามภาพรวมต้องอ่านทั้งคลัง การวนค้นทีละเรื่องจึงไม่พอ

### `themes-agent-2` (q=themes, verdict=partial, budgetSpent)

- text: จากบันทึกที่ค้นได้ เรื่องที่ซ้ำคือเส้นผมหรือขนแมวพันแปรงหลัก 3 ใบ และมีเรื่องเพิ่มเครื่องในแอปไม่สำเร็จ 1 ใบ ยังเห็นบันทึกแค่เดือนมกราคมกับมีนาคม ค้นครบจำนวนรอบที่ตั้งไว้แล้ว คำตอบนี้จึงยังไม่ครบ
- note: ไม่ครบ agent ค้นทีละเรื่องได้ครั้งละ 2 chunks ค้น 2 รอบจึงเห็นแค่ตั๋วเดือนมกราคมกับมีนาคมบางส่วน คำถามภาพรวมต้องอ่านทั้งคลัง การวนค้นทีละเรื่องจึงไม่พอ

### `themes-agent-1` (q=themes, verdict=partial, budgetSpent)

- text: จากบันทึกที่ค้นได้ มีเรื่องผมยาวพันแปรงหลัก 2 ใบ และเพิ่มเครื่องในแอปไม่สำเร็จ 1 ใบ ยังเห็นบันทึกแค่บางส่วนของเดือนมกราคมกับมีนาคม ค้นครบจำนวนรอบที่ตั้งไว้แล้ว จึงยังบอกไม่ได้ว่าเรื่องไหนบ่อยที่สุด
- note: ไม่ครบ รอบเดียวได้มา 2 chunks แบบเดียวกับ Naive agent รู้ว่ายังเห็นไม่ครบทุกเดือน จึงไม่สรุปเกินกว่าที่เห็น แต่หมดรอบก่อนจะได้ค้นต่อ

### `themes-all-months` (q=themes, verdict=correct)

- text: ปัญหาที่ลูกค้าแจ้งซ้ำบ่อยที่สุดคือเส้นผม ขนสัตว์ หรือหนังยางพันแปรงหลัก พบ 5 ตั๋วและเกิดทุกเดือน รองลงมาคือแอปเชื่อมต่อกับเครื่องไม่ได้หรือเครื่องหลุดจาก Wi-Fi 4 ตั๋ว และแบตเตอรี่ใช้งานได้สั้นลง 3 ตั๋ว
- note: ตอบถูก เพราะ chunk ใหญ่และ top-k สูงพอจะยัดบันทึกตั๋วครบทั้ง 4 เดือนลงใน context ได้ ใช้ได้เพราะคลังนี้เล็ก ถ้าตั๋วมีเป็นพันใบ วิธีนี้ใส่ไม่พอ
- notes.graph: ตอบถูก global search ให้ทุกรายงานของกลุ่มตอบคำถามเองก่อน แล้วรวมคำตอบย่อยจากรายงานที่สำคัญที่สุด จำนวนตั๋วมาจากข้อความในรายงาน ไม่ใช่จากคะแนน reranker ให้กลุ่มแอปสูงกว่ากลุ่มแปรงหลัก แต่คำตอบยังเรียงตามจำนวนตั๋วจริง วิธีนี้อ่านรายงานไม่กี่ฉบับแทนตั๋วทุกใบ จึงยังใช้ได้เมื่อคลังใหญ่ขึ้น

### `themes-two-months` (q=themes, verdict=partial)

- text: จากบันทึกที่ได้รับ ปัญหาที่ซ้ำบ่อยที่สุดคือเส้นผมหรือขนสัตว์พันแปรงหลัก รองลงมาคือเครื่องเชื่อมต่อแอปหรือ Wi-Fi ไม่ได้ และมีเรื่องแบตเตอรี่ใช้งานได้สั้นลง
- note: เกือบครบ ทิศทางถูก แต่ LLM เห็นบันทึกไม่ครบทุกเดือน จึงนับจำนวนจริงไม่ได้ และไม่รู้ด้วยซ้ำว่าขาดอะไรไป

### `themes-hair-and-app` (q=themes, verdict=partial)

- text: จากบันทึกที่ได้รับ ปัญหาที่ซ้ำคือผมยาวพันแปรงหลัก นอกนั้นมีเรื่องเพิ่มเครื่องในแอปไม่สำเร็จ
- note: ไม่ครบ คำถามนี้ต้องอ่านตั๋วทั้ง 16 ใบจาก 4 เดือน แต่ top-k ให้ LLM เห็นแค่บางส่วน LLM จึงสรุปจากสิ่งที่เห็น และไม่รู้ว่าเรื่อง Wi-Fi กับแบตเตอรี่ก็ซ้ำอีกหลายใบ

### `themes-connection-wins` (q=themes, verdict=wrong)

- text: จากบันทึกที่ได้รับ ปัญหาที่ซ้ำบ่อยที่สุดคือเครื่องเชื่อมต่อแอปหรือ Wi-Fi ไม่ได้ พบ 2 ครั้ง ส่วนเรื่องผมยาวพันแปรงหลักพบครั้งเดียว
- note: ผิด ทั้งคลังมีตั๋วเรื่องแปรงหลักถูกพันมากที่สุด 5 ใบ แต่ context มีตั๋วเรื่องนี้ใบเดียว และมีตั๋วเรื่องการเชื่อมต่อสองใบ LLM สรุปจากสิ่งที่เห็นจึงได้ข้อสรุปกลับด้าน และไม่รู้ด้วยซ้ำว่าขาดอะไรไป

### `themes-one-month` (q=themes, verdict=partial)

- text: จากบันทึกที่ได้รับ มีเรื่องผมยาวพันแปรงหลัก เครื่องหลุดจาก Wi-Fi และแบตเตอรี่อยู่ได้ไม่ถึง 30 นาที อย่างละครั้ง จึงยังบอกไม่ได้ว่าเรื่องไหนบ่อยที่สุด
- note: ไม่ครบ LLM เห็นบันทึกแค่เดือนเดียว คำถามเรื่องภาพรวมต้องอ่านทั้งคลัง ซึ่ง top-k ทำไม่ได้

### `themes-january` (q=themes, verdict=partial)

- text: จากบันทึกที่ได้รับ มีเรื่องผมยาวพันแปรงหลัก และเรื่องเพิ่มเครื่องในแอปไม่สำเร็จ อย่างละครั้ง จึงยังบอกไม่ได้ว่าเรื่องไหนบ่อยที่สุด
- note: ไม่ครบ LLM เห็นแค่ส่วนต้นของบันทึกเดือนมกราคม คำถามเรื่องภาพรวมต้องอ่านตั๋วทั้ง 16 ใบจาก 4 เดือน ซึ่ง top-k ทำไม่ได้

### `themes-graph-battery` (q=themes, verdict=wrong)

- text: จากข้อมูลที่ได้รับ ปัญหาที่ซ้ำบ่อยที่สุดคือแบตเตอรี่ของ FJ-300 ใช้งานได้สั้นลง พบ 3 ตั๋ว รองลงมาคือเส้นผมหรือขนแมวพันแปรงหลัก 2 ตั๋ว
- note: ผิด context มีตั๋วเรื่องแบตเตอรี่ครบ 3 ใบ แต่มีเรื่องแปรงหลักแค่ 2 ใน 5 ใบ และไม่มีเรื่องแอปเชื่อมต่อไม่ได้เลย LLM สรุปจากสิ่งที่เห็นจึงได้ลำดับผิด
- notes.graph: ผิด local search เริ่มจาก entity ที่ใกล้คำถาม รายงานกลุ่มแบตเตอรี่ FJ-300 เข้า context ก่อน จนรายงานกลุ่มแปรงหลักล้นงบ คำถามภาพรวมต้องใช้ global search ที่ถามทุกรายงาน

### `themes-graph-brush` (q=themes, verdict=partial)

- text: ปัญหาที่ลูกค้าแจ้งซ้ำบ่อยคือเส้นผม ขนสัตว์ หรือหนังยางพันแปรงหลัก พบ 5 ตั๋วและเกิดทุกเดือน แต่ข้อมูลที่ได้รับไม่ได้บอกว่ามีปัญหาอื่นที่ซ้ำบ่อยแค่ไหน
- note: ไม่ครบ context มีตั๋วเรื่องแปรงหลักครบ 5 ใบ แต่ไม่มีเรื่องแอปเชื่อมต่อไม่ได้หรือแบตเตอรี่เลย จึงบอกได้ว่าเรื่องนี้ซ้ำบ่อย แต่เทียบกับเรื่องอื่นไม่ได้
- notes.graph: ไม่ครบ local search เริ่มจาก entity ที่ใกล้คำถาม และได้รายงานกลุ่มแปรงหลักมา แต่ไม่ได้รายงานกลุ่มแอปหรือแบตเตอรี่ คำถามภาพรวมต้องใช้ global search ที่ถามทุกรายงาน

### `themes-two-tickets` (q=themes, verdict=partial)

- text: จากบันทึกที่ได้รับ มีตั๋วสองใบที่ผมยาวพันแปรงหลัก ปัญหาที่ซ้ำจึงน่าจะเป็นเรื่องแปรงหลักถูกเส้นผมพัน
- note: ไม่ครบ LLM เห็นตั๋วแค่สองใบ ทั้งคู่เรื่องผมพันแปรงหลัก จึงเดาทิศถูก แต่นับจำนวนจริงไม่ได้ และไม่รู้ว่าเรื่อง Wi-Fi กับแบตเตอรี่ก็ซ้ำอีกหลายใบ คำถามเรื่องภาพรวมต้องอ่านทั้งคลัง ซึ่ง top-k ทำไม่ได้

### `themes-one-ticket` (q=themes, verdict=partial)

- text: จากบันทึกที่ได้รับ ปัญหาที่พบคือผมยาวของสมาชิกในบ้านพันแปรงหลักเกือบทุกวัน
- note: ไม่ครบ LLM เห็นตั๋วแค่ใบเดียวแล้วตอบราวกับเป็นภาพรวม คำถามเรื่องภาพรวมต้องอ่านทั้งคลัง ซึ่ง top-k ทำไม่ได้

### `themes-fallback` (q=themes, verdict=none)

- text: ข้อมูลที่ได้รับไม่พอจะสรุปว่าลูกค้าแจ้งปัญหาเรื่องอะไรบ่อยที่สุด
- note: ไม่ได้คำตอบ ไม่มีข้อความจากบันทึกตั๋วที่บอกปัญหาของลูกค้าอยู่ใน context เลย
- notes.corrective: ไม่ได้คำตอบ prompt ไม่มีข้อมูลเลย ไม่มีท่อนไหนของตั๋วหรือบทความจากเว็บตอบคำถามภาพรวมได้ด้วยตัวเอง evaluator จึงให้คะแนนทุกท่อนต่ำมาก การให้คะแนนทีละชิ้นทำให้ CRAG ทิ้งข้อมูลที่คำถามแบบนี้ต้องใช้ไปทั้งหมด

# Part E: generated queries (src/data/source/queries.json)

- `battery/rewrite` (rewrite, from battery): ฝุ่นจาง FJ-500, แบตเตอรี่, ระยะเวลาใช้งาน
- `error-code/rewrite` (rewrite, from error-code): ฝุ่นจาง, รหัส E-42, ความหมาย
- `not-in-corpus/rewrite` (rewrite, from not-in-corpus): หุ่นยนต์ทำความสะอาด, แผงโซลาร์เซลล์, หลังคา
- `multi-hop/rewrite` (rewrite, from multi-hop): FJ-700, แบตเตอรี่, แหล่งผลิต
- `themes/rewrite` (rewrite, from themes): หุ่นยนต์ดูดฝุ่น, ปัญหาที่พบบ่อย, ลูกค้า
- `error-code/agent-2` (agent, from error-code): ความหมายของรหัส E-42 และวิธีแก้
- `multi-hop/agent-2` (agent, from multi-hop): วารีเซลล์ผลิตแบตเตอรี่ที่จังหวัดอะไร
- `themes/agent-2` (agent, from themes): ลูกค้าแจ้งปัญหาแปรงหลักถูกผมพัน
- `themes/agent-3` (agent, from themes): ลูกค้าแจ้งปัญหาแอปเชื่อมต่อ Wi-Fi ไม่ได้
- `themes/agent-4` (agent, from themes): ลูกค้าแจ้งว่าแบตเตอรี่ใช้งานได้สั้นลง

# Part F: web pages (src/data/source/web.json)

- search `battery/rewrite` -> web-review-fj500, web-battery-care
- search `error-code/rewrite` -> web-forum-e42, web-error-codes-general
- search `not-in-corpus/rewrite` -> web-solar-robot, web-solar-washing
- search `multi-hop/rewrite` -> web-shop-battery, web-review-fj700
- search `themes/rewrite` -> web-common-problems, web-buying-guide

### `web-review-fj500`: รีวิว ฝุ่นจาง FJ-500 หลังใช้จริงหนึ่งเดือน (baanreview.example)

> เราใช้ฝุ่นจาง FJ-500 ในคอนโดขนาด 45 ตารางเมตรมาหนึ่งเดือน แผนที่ที่เครื่องสร้างแม่นและแบ่งห้องได้ถูกต้องตั้งแต่รอบแรก
>
> เรื่องแบตเตอรี่ ผู้ผลิตระบุว่าใช้ได้ 120 นาทีในโหมดมาตรฐาน ทีมเราจับเวลาจริงตอนชาร์จเต็มได้ราว 105 นาที ก่อนเครื่องกลับแท่นเอง
>
> ข้อเสียคือโหมดแรงสูงเสียงค่อนข้างดัง และแปรงหลักมีผมพันง่ายถ้าบ้านมีคนผมยาว
>

### `web-battery-care`: วิธียืดอายุแบตเตอรี่หุ่นยนต์ดูดฝุ่น (techtips.example)

> แบตเตอรี่ลิเธียมไอออนในหุ่นยนต์ดูดฝุ่นเสื่อมลงตามจำนวนรอบการชาร์จ หลังใช้งานสองปีความจุมักเหลือราว 70 ถึง 80 เปอร์เซ็นต์
>
> อย่าปล่อยให้แบตเตอรี่หมดเกลี้ยงบ่อย ๆ และอย่าเก็บเครื่องไว้ในที่ร้อน ถ้าจะไม่ใช้นาน ให้ชาร์จทิ้งไว้ราวครึ่งหนึ่ง
>

### `web-forum-e42`: FJ-500 ขึ้น E-42 ทำยังไงดีครับ (webboard-baan.example)

> เครื่อง FJ-500 ของผมขึ้น E-42 ในแอปแล้วหยุดอยู่กลางห้อง ปิดแล้วเปิดใหม่ก็ยังขึ้น มีใครเคยเจอบ้างครับ
>
> ความเห็นที่ 1: เคยเจอครับ ลองกดฝาครอบเลเซอร์บนหัวเครื่องดู ของผมมันจมค้างอยู่ กดแล้วเด้งขึ้นมา รหัสก็หายไป
>
> ความเห็นที่ 2: ของผมกดแล้วไม่หาย สุดท้ายต้องส่งเครื่องเข้าศูนย์ ช่างเปลี่ยนโมดูลเลเซอร์ให้
>

### `web-error-codes-general`: แอปหุ่นยนต์ดูดฝุ่นแจ้งรหัสข้อผิดพลาด ควรทำอย่างไร (techtips.example)

> หุ่นยนต์ดูดฝุ่นแต่ละยี่ห้อใช้ชุดรหัสข้อผิดพลาดของตัวเอง รหัสเดียวกันอาจหมายถึงคนละเรื่องในอีกยี่ห้อหนึ่ง
>
> เมื่อแอปแจ้งรหัส ให้เปิดคู่มือของยี่ห้อและรุ่นนั้นก่อน อย่าแก้ตามตารางรหัสของยี่ห้ออื่น
>

### `web-solar-robot`: หุ่นยนต์ทำความสะอาดแผงโซลาร์เซลล์ต่างจากหุ่นยนต์ดูดฝุ่นอย่างไร (solarcare.example)

> หุ่นยนต์ดูดฝุ่นสำหรับบ้านออกแบบมาให้วิ่งบนพื้นเรียบในอาคาร ใช้แรงดูดเก็บฝุ่นลงถัง ไม่ได้ออกแบบให้ทำงานบนแผงโซลาร์เซลล์ที่ลาดเอียงและตากแดด
>
> แผงโซลาร์เซลล์บนหลังคาต้องใช้หุ่นยนต์ทำความสะอาดแผงโซลาร์โดยเฉพาะ ซึ่งเกาะขอบแผงได้ ใช้แปรงขนนุ่มหมุนปัดฝุ่น และกันน้ำกันแดดได้
>
> ก่อนติดตั้ง ควรตรวจว่าขนาดแผงและมุมเอียงของหลังคาตรงกับสเปกของหุ่นยนต์
>

### `web-solar-washing`: ล้างแผงโซลาร์เซลล์บ่อยแค่ไหนดี (energyhome.example)

> ฝุ่นและคราบนกบนแผงโซลาร์เซลล์ทำให้ผลิตไฟได้น้อยลง พื้นที่ที่ฝุ่นเยอะควรล้างแผงทุก 3 ถึง 6 เดือน
>
> ควรล้างช่วงเช้าหรือเย็นที่แผงไม่ร้อน ใช้น้ำสะอาดกับแปรงขนนุ่ม ห้ามใช้แปรงลวดหรือน้ำยาที่กัดกร่อน
>

### `web-shop-battery`: แบตเตอรี่ทดแทนสำหรับ FJ-700 ความจุ 6,400 mAh (robotparts-shop.example)

> แบตเตอรี่ทดแทนสำหรับหุ่นยนต์ดูดฝุ่นฝุ่นจาง FJ-700 ความจุ 6,400 mAh ใส่แทนแบตเตอรี่เดิมได้ทันที รับประกันจากร้าน 6 เดือน
>
> แบตเตอรี่รุ่นนี้ผลิตโดยโรงงานในเมืองเซินเจิ้น ประเทศจีน ไม่ใช่อะไหล่แท้จากผู้ผลิตเครื่อง
>
> จัดส่งทั่วประเทศภายใน 3 วันทำการ ชำระเงินปลายทางได้
>

### `web-review-fj700`: รีวิว ฝุ่นจาง FJ-700 รุ่นท็อปคุ้มไหม (baanreview.example)

> FJ-700 หลบสายไฟและถุงเท้าบนพื้นได้ดีด้วยกล้องด้านหน้า แท่นเทฝุ่นอัตโนมัติทำให้ไม่ต้องเทถังเองเกือบเดือน
>
> แบตเตอรี่ 6,400 mAh ทำความสะอาดบ้านสองชั้นของเราได้จบในรอบเดียว ไม่ต้องกลับไปชาร์จกลางทาง
>

### `web-common-problems`: 5 ปัญหาหุ่นยนต์ดูดฝุ่นที่เจ้าของเจอบ่อยที่สุด (techtips.example)

> จากคำถามของผู้อ่านที่เรารวบรวมไว้ ปัญหาที่พบบ่อยที่สุดคือแบตเตอรี่เสื่อมจนใช้งานได้สั้นลง มักเริ่มเห็นหลังใช้งานราวสองปี
>
> อันดับสองคือเซนเซอร์สกปรกจนเครื่องเดินชนหรือหยุดกลางทาง รองลงมาคือเศษผมติดล้อ และแอปเชื่อมต่อ Wi-Fi ไม่ได้
>
> ปัญหาส่วนใหญ่ป้องกันได้ด้วยการเช็ดเซนเซอร์และทำความสะอาดแปรงเป็นประจำ
>

### `web-buying-guide`: คู่มือเลือกซื้อหุ่นยนต์ดูดฝุ่นสำหรับมือใหม่ (shoppingguide.example)

> ก่อนซื้อให้ดูขนาดบ้าน ชนิดพื้น และงบประมาณ รุ่นที่นำทางด้วยเลเซอร์ทำแผนที่ได้แม่นกว่ารุ่นที่ใช้ไจโรสโคป
>
> บ้านที่มีสัตว์เลี้ยงควรเลือกรุ่นที่ถอดแปรงหลักล้างได้ง่าย และมีแท่นเทฝุ่นอัตโนมัติ
>

# Part G: agent plans (src/data/source/agent.json)

### battery

- round 1 thought: คำถามนี้ถามว่า FJ-500 ทำงานได้นานเท่าไรเมื่อชาร์จเต็ม เรื่องแบบนี้น่าจะอยู่ในคู่มือ ค้นเอกสารด้วยคำถามเดิมก่อน
  - call: search_docs(battery)
  - judgment (enough): chunk จากคู่มือ FJ-500 บอกเวลาทำงานเมื่อชาร์จเต็มครบทั้งสามโหมด พอจะตอบได้แล้ว

### error-code

- round 1 thought: คำถามถามความหมายของรหัส E-42 ค้นเอกสารด้วยคำถามเดิมก่อน
  - call: search_docs(error-code)
  - judgment (not enough): chunk ที่ได้มาอธิบายรหัส E-24 ว่าแปรงหลักติดขัด อีกชิ้นเป็นวิธีเพิ่มเครื่องในแอปใหม่ ไม่มีชิ้นไหนอธิบาย E-42 เลย ยังตอบไม่ได้
- round 2 thought: รอบก่อนได้ E-24 ซึ่งเป็นคนละรหัส ค้นใหม่โดยเน้นรหัส E-42 และวิธีแก้
  - call: search_docs(error-code/agent-2)
  - judgment (enough): ได้ chunk จากตารางรหัสข้อผิดพลาดที่อธิบาย E-42 ว่าเลเซอร์นำทางติดขัด พร้อมวิธีแก้ พอจะตอบได้แล้ว

### not-in-corpus

- round 1 thought: คำถามถามว่ารุ่นไหนใช้ได้ ดูตารางสินค้าก่อนว่ามีรุ่นอะไรบ้าง และมีรุ่นไหนระบุว่าใช้กับแผงโซลาร์เซลล์ได้
  - call: lookup_product({"tool":"lookup_product","products":["FJ-300","FJ-500","FJ-700"]})
  - judgment (not enough): ตารางสินค้ามีสามรุ่น ไม่มีรุ่นไหนพูดถึงแผงโซลาร์เซลล์หรือหลังคาเลย ข้อมูลของบริษัทไม่พอจะตอบ
- round 2 thought: ข้อมูลของบริษัทไม่มีเรื่องนี้ ค้นเว็บว่าหุ่นยนต์แบบไหนใช้ทำความสะอาดแผงโซลาร์เซลล์บนหลังคาได้
  - call: web_search(not-in-corpus/rewrite)
  - judgment (enough): หน้าเว็บอธิบายว่าหุ่นยนต์ดูดฝุ่นสำหรับบ้านไม่ได้ออกแบบมาให้ทำงานบนแผงโซลาร์เซลล์ และแผงบนหลังคาต้องใช้หุ่นยนต์ทำความสะอาดแผงโดยเฉพาะ พอจะตอบได้แล้ว

### multi-hop

- round 1 thought: ต้องรู้สองเรื่อง แบตเตอรี่ของ FJ-700 มาจากบริษัทไหน และบริษัทนั้นผลิตที่จังหวัดอะไร เริ่มจากค้นเอกสารด้วยคำถามเดิม
  - call: search_docs(multi-hop)
  - judgment (not enough): รู้แล้วว่าชุดแบตเตอรี่ของ FJ-700 สั่งจากบริษัท วารีเซลล์ จำกัด แต่ยังไม่มีชิ้นไหนบอกว่าวารีเซลล์ผลิตที่จังหวัดอะไร
- round 2 thought: รอบก่อนได้ชื่อบริษัทมาแล้ว ค้นต่อด้วยชื่อวารีเซลล์ ซึ่งคำถามเดิมไม่มี เพื่อหาว่าโรงงานอยู่ที่ไหน
  - call: search_docs(multi-hop/agent-2)
  - judgment (enough): ทะเบียนผู้จัดหาบอกว่าวารีเซลล์มีฐานการผลิตที่อำเภอปลวกแดง จังหวัดระยอง ต่อกับรอบแรกได้ครบแล้ว

### themes

- round 1 thought: คำถามถามภาพรวมของปัญหาที่ลูกค้าแจ้ง ค้นเอกสารด้วยคำถามเดิมก่อน
  - call: search_docs(themes)
  - judgment (not enough): ได้บันทึกตั๋วเดือนมกราคมกับมีนาคมมาอย่างละท่อน เห็นเรื่องผมพันแปรงหลักสองใบ และเพิ่มเครื่องในแอปไม่สำเร็จหนึ่งใบ ยังเห็นไม่ครบทุกเดือน จึงนับไม่ได้ว่าเรื่องไหนบ่อยที่สุด
- round 2 thought: เรื่องผมพันแปรงหลักขึ้นซ้ำ ค้นตั๋วเรื่องนี้เพิ่มเพื่อดูว่าเกิดบ่อยแค่ไหน
  - call: search_docs(themes/agent-2)
  - judgment (not enough): ได้ตั๋วเรื่องขนแมวพันแปรงหลักเพิ่มอีกใบ แต่ยังไม่รู้ว่าปัญหาอื่นเกิดบ่อยแค่ไหน และยังไม่เห็นบันทึกเดือนกุมภาพันธ์กับเมษายนเลย
- round 3 thought: นอกจากเรื่องแปรงหลัก ยังมีเรื่องแอปเชื่อมต่อกับเครื่องไม่ได้ ค้นตั๋วเรื่องนี้เพิ่ม
  - call: search_docs(themes/agent-3)
  - judgment (not enough): ได้ตั๋วเรื่องเครื่องหลุดจาก Wi-Fi อีกใบ และเริ่มเห็นตั๋วเรื่องแบตเตอรี่อยู่ได้ไม่นาน ยังไม่รู้ว่าเรื่องแบตเตอรี่เกิดบ่อยแค่ไหน และยังไม่เห็นบันทึกเดือนกุมภาพันธ์กับเมษายน
- round 4 thought: เจอเรื่องแบตเตอรี่ใช้งานได้สั้นลง ค้นตั๋วเรื่องนี้เพิ่ม
  - call: search_docs(themes/agent-4)
  - judgment (not enough): ได้ตั๋วเรื่องแบตเตอรี่เพิ่มอีกใบจากเดือนเมษายน แต่ยังไม่เห็นบันทึกเดือนกุมภาพันธ์เลย จึงยังบอกไม่ได้ว่านับครบแล้ว

# Part H: graph (src/data/source/graph.json)

## Entity names

FJ-500 (product) · แท่นชาร์จ (part) · แบตเตอรี่ 5,200 mAh (part) · แปรงหลัก (part) · มีดตัด (part) · ถังเก็บฝุ่น (part) · ไส้กรอง HEPA (part) · E-13 (error-code) · กันชนหน้า (part) · E-21 (error-code) · แปรงข้าง (part) · E-24 (error-code) · E-31 (error-code) · E-42 (error-code) · โมดูลเลเซอร์ LiDAR (part) · ศูนย์ลาดพร้าว (service-center) · E-45 (error-code) · เซนเซอร์หน้าผา (part) · E-53 (error-code) · การรับประกัน (concept) · แอปฝุ่นจาง Home (product) · แบตเตอรี่เสื่อม (concept) · FJ-300 (product) · แบตเตอรี่ 2,600 mAh (part) · FJ-700 (product) · แท่นเทฝุ่นอัตโนมัติ (part) · ศรีพลังงาน (company) · ชุดแบตเตอรี่ 6,400 mAh (part) · วารีเซลล์ (company) · มอเตอร์ดูด (part) · ทองมอเตอร์ อินดัสทรี (company) · ไลน์ออปติก (company) · จังหวัดนครราชสีมา (place) · จังหวัดระยอง (place) · จังหวัดชลบุรี (place) · พลาสติกรุ่งเรือง (company) · จังหวัดสมุทรปราการ (place) · จังหวัดปทุมธานี (place) · ศูนย์เชียงใหม่ (service-center) · Wi-Fi 2.4 GHz (concept) · เราเตอร์ (concept) · การรีเซ็ต Wi-Fi (concept) · พื้นที่ห้ามเข้า (concept) · ตั๋ว 1001 (ticket) · ตั๋ว 1004 (ticket) · ตั๋ว 1007 (ticket) · ตั๋ว 1011 (ticket) · ตั๋ว 1023 (ticket) · ตั๋ว 1026 (ticket) · ตั๋ว 1030 (ticket) · ตั๋ว 1034 (ticket) · ตั๋ว 1042 (ticket) · ตั๋ว 1045 (ticket) · ตั๋ว 1049 (ticket) · ตั๋ว 1052 (ticket) · ตั๋ว 1061 (ticket) · ตั๋ว 1064 (ticket) · ตั๋ว 1068 (ticket) · ตั๋ว 1071 (ticket)

## Relation labels

- FJ-500 → แท่นชาร์จ: ติดตั้งแท่นชาร์จชิดผนัง
- FJ-500 → แบตเตอรี่ 5,200 mAh: ใช้แบตเตอรี่
- FJ-500 → แท่นชาร์จ: กลับแท่นเองเมื่อแบตเตอรี่ต่ำกว่า 15 เปอร์เซ็นต์
- แปรงหลัก → มีดตัด: ตัดเส้นผมที่พันด้วยมีดตัด
- ถังเก็บฝุ่น → ไส้กรอง HEPA: มีไส้กรองที่ห้ามล้างด้วยน้ำ
- E-13 → กันชนหน้า: กันชนหน้าติดค้าง
- E-21 → แปรงข้าง: แปรงข้างหมุนไม่ได้
- E-24 → แปรงหลัก: แปรงหลักติดขัดเพราะมีสิ่งพัน
- E-31 → ถังเก็บฝุ่น: ไม่พบถังเก็บฝุ่น
- E-42 → โมดูลเลเซอร์ LiDAR: เลเซอร์นำทางติดขัด
- E-42 → ศูนย์ลาดพร้าว: ขึ้นซ้ำให้ส่งเครื่องไปศูนย์ลาดพร้าว
- E-45 → เซนเซอร์หน้าผา: เซนเซอร์หน้าผาสกปรก
- E-53 → แท่นชาร์จ: ชาร์จไม่เข้า ให้เช็ดหน้าสัมผัสแท่นชาร์จ
- การรับประกัน → แท่นชาร์จ: รับประกันแบตเตอรี่และแท่นชาร์จ 1 ปี
- การรับประกัน → แอปฝุ่นจาง Home: ต้องลงทะเบียนในแอปภายใน 30 วัน
- แปรงหลัก → การรับประกัน: เส้นผมพันแปรงไม่ใช่ความบกพร่อง
- แบตเตอรี่เสื่อม → การรับประกัน: ความจุต่ำกว่า 60 เปอร์เซ็นต์ในปีแรกเปลี่ยนให้ฟรี
- การรับประกัน → แอปฝุ่นจาง Home: เคลมผ่านแชตในแอป
- FJ-300 → แบตเตอรี่ 2,600 mAh: ใช้แบตเตอรี่
- FJ-500 → โมดูลเลเซอร์ LiDAR: นำทางด้วยเลเซอร์ LiDAR
- FJ-500 → แบตเตอรี่ 5,200 mAh: ใช้แบตเตอรี่
- FJ-700 → โมดูลเลเซอร์ LiDAR: นำทางด้วยเลเซอร์ LiDAR ร่วมกับกล้อง
- FJ-700 → แท่นเทฝุ่นอัตโนมัติ: มีแท่นเทฝุ่นอัตโนมัติ
- แบตเตอรี่ 2,600 mAh → ศรีพลังงาน: สั่งจากบริษัท
- แบตเตอรี่ 5,200 mAh → ศรีพลังงาน: สั่งจากบริษัท
- FJ-700 → ชุดแบตเตอรี่ 6,400 mAh: ใช้ชุดแบตเตอรี่
- ชุดแบตเตอรี่ 6,400 mAh → วารีเซลล์: สั่งจากบริษัท
- มอเตอร์ดูด → ทองมอเตอร์ อินดัสทรี: มาจากบริษัท
- โมดูลเลเซอร์ LiDAR → ไลน์ออปติก: มาจากบริษัท
- ศรีพลังงาน → จังหวัดนครราชสีมา: ฐานการผลิตอยู่ที่
- วารีเซลล์ → จังหวัดระยอง: ฐานการผลิตอยู่ที่
- ทองมอเตอร์ อินดัสทรี → จังหวัดชลบุรี: โรงงานอยู่ที่
- พลาสติกรุ่งเรือง → ถังเก็บฝุ่น: ขึ้นรูปพลาสติก
- พลาสติกรุ่งเรือง → จังหวัดสมุทรปราการ: โรงงานอยู่ที่
- ไลน์ออปติก → จังหวัดปทุมธานี: คลังสินค้าอยู่ที่
- ศูนย์ลาดพร้าว → โมดูลเลเซอร์ LiDAR: ศูนย์เดียวที่เปลี่ยนโมดูลเลเซอร์ได้ทันที
- ศูนย์เชียงใหม่ → ศูนย์ลาดพร้าว: ส่งงานเปลี่ยนเลเซอร์ต่อไป
- แอปฝุ่นจาง Home → FJ-500: ใช้ได้กับ
- แอปฝุ่นจาง Home → FJ-700: ใช้ได้กับ
- FJ-300 → แอปฝุ่นจาง Home: ไม่มี Wi-Fi จึงใช้กับแอปไม่ได้
- แอปฝุ่นจาง Home → Wi-Fi 2.4 GHz: เชื่อมต่อได้เฉพาะ Wi-Fi 2.4 GHz
- เราเตอร์ → Wi-Fi 2.4 GHz: ถ้ารวมสองคลื่นให้แยกเครือข่าย 2.4 GHz
- การรีเซ็ต Wi-Fi → เราเตอร์: ทำเมื่อเปลี่ยนเราเตอร์หรือรหัส Wi-Fi
- การรีเซ็ต Wi-Fi → แอปฝุ่นจาง Home: แล้วเพิ่มเครื่องในแอปใหม่
- แอปฝุ่นจาง Home → พื้นที่ห้ามเข้า: วาดพื้นที่ห้ามเข้าได้
- E-24 → แปรงหลัก: มักเกิดจากเส้นผมหรือขนสัตว์พันแปรง
- ตั๋ว 1001 → FJ-500: ใช้รุ่น
- ตั๋ว 1001 → แปรงหลัก: ผมยาวพันแปรงหลัก
- ตั๋ว 1004 → FJ-700: ใช้รุ่น
- ตั๋ว 1004 → แอปฝุ่นจาง Home: เพิ่มเครื่องในแอปไม่สำเร็จ
- ตั๋ว 1004 → เราเตอร์: เราเตอร์ส่งเฉพาะ 5 GHz
- ตั๋ว 1007 → FJ-300: ใช้รุ่น
- ตั๋ว 1007 → กันชนหน้า: กันชนหน้าแตกมาจากการขนส่ง
- ตั๋ว 1011 → FJ-500: ใช้รุ่น
- ตั๋ว 1011 → แปรงหลัก: ขนแมวพันแปรงหลัก
- ตั๋ว 1023 → FJ-300: ใช้รุ่น
- ตั๋ว 1023 → แบตเตอรี่เสื่อม: ใช้งานได้สั้นลงเหลือ 40 นาที
- ตั๋ว 1023 → การรับประกัน: พ้นประกันแบตเตอรี่แล้ว
- ตั๋ว 1026 → FJ-700: ใช้รุ่น
- ตั๋ว 1026 → เราเตอร์: เปลี่ยนเราเตอร์ใหม่
- ตั๋ว 1026 → แอปฝุ่นจาง Home: แอปแสดงว่าเครื่องออฟไลน์
- ตั๋ว 1026 → การรีเซ็ต Wi-Fi: แก้ด้วยการรีเซ็ต Wi-Fi
- ตั๋ว 1030 → FJ-500: ใช้รุ่น
- ตั๋ว 1030 → E-45: ขึ้น E-45 บนพรมสีดำ
- ตั๋ว 1030 → พื้นที่ห้ามเข้า: แก้ด้วยการวาดพื้นที่ห้ามเข้า
- ตั๋ว 1034 → FJ-500: ใช้รุ่น
- ตั๋ว 1034 → แปรงหลัก: หนังยางและเส้นผมพันแปรงหลัก
- ตั๋ว 1042 → FJ-500: ใช้รุ่น
- ตั๋ว 1042 → แปรงหลัก: ผมยาวพันแปรงหลักเกือบทุกวัน
- ตั๋ว 1042 → การรับประกัน: ขอเคลมแต่ผมพันไม่อยู่ในประกัน
- ตั๋ว 1045 → FJ-700: ใช้รุ่น
- ตั๋ว 1045 → แท่นชาร์จ: หาแท่นไม่เจอหลังย้ายแท่น
- ตั๋ว 1045 → แอปฝุ่นจาง Home: แก้ด้วยการสร้างแผนที่ใหม่ในแอป
- ตั๋ว 1049 → FJ-500: ใช้รุ่น
- ตั๋ว 1049 → Wi-Fi 2.4 GHz: เครื่องหลุดจาก Wi-Fi
- ตั๋ว 1049 → เราเตอร์: เราเตอร์เปลี่ยนเป็น 5 GHz เอง
- ตั๋ว 1052 → FJ-300: ใช้รุ่น
- ตั๋ว 1052 → แบตเตอรี่เสื่อม: แบตเตอรี่อยู่ได้ไม่ถึง 30 นาที
- ตั๋ว 1052 → การรับประกัน: เปลี่ยนแบตเตอรี่ฟรีตามประกัน
- ตั๋ว 1061 → FJ-700: ใช้รุ่น
- ตั๋ว 1061 → แท่นเทฝุ่นอัตโนมัติ: แท่นเทฝุ่นเสียงดังเพราะถุงเต็ม
- ตั๋ว 1064 → FJ-500: ใช้รุ่น
- ตั๋ว 1064 → แปรงหลัก: ขนสุนัขพันแปรงหลัก
- ตั๋ว 1064 → แปรงข้าง: ขนสุนัขพันแปรงข้าง
- ตั๋ว 1068 → FJ-500: ใช้รุ่น
- ตั๋ว 1068 → แอปฝุ่นจาง Home: แอปแจ้งว่าเชื่อมต่อไม่ได้
- ตั๋ว 1068 → การรีเซ็ต Wi-Fi: แก้ด้วยการรีเซ็ต Wi-Fi
- ตั๋ว 1071 → FJ-300: ใช้รุ่น
- ตั๋ว 1071 → แบตเตอรี่เสื่อม: ใช้งานได้สั้นลงเหลือ 35 นาที
- ตั๋ว 1071 → การรับประกัน: ความจุเหลือ 58 เปอร์เซ็นต์ในปีแรก จึงได้แบตเตอรี่ใหม่

## Community reports

### `fj500-brush`: FJ-500 กับเส้นผมและขนสัตว์พันแปรง

กลุ่มนี้มีแปรงหลักเป็นศูนย์กลาง ตั๋วลูกค้า 5 ใบ (1001, 1011, 1034, 1042, 1064) แจ้งว่าเส้นผม ขนแมว ขนสุนัข หรือหนังยางพันแปรงหลักจนเครื่องหยุดหรือดูดไม่ขึ้น พบทุกเดือนตั้งแต่มกราคมถึงเมษายน และทุกใบเป็นรุ่น FJ-500 ตั๋ว 1064 พันแปรงข้างด้วย รหัส E-24 คือแปรงหลักติดขัดเพราะมีสิ่งพัน ส่วน E-21 คือแปรงข้างหมุนไม่ได้ วิธีแก้คือตัดสิ่งที่พันออกด้วยมีดตัดที่ให้มา FJ-500 ใช้แบตเตอรี่ 5,200 mAh

### `fj700-supply-dock`: FJ-700 แบตเตอรี่จากวารีเซลล์ และแท่นของเครื่อง

FJ-700 ใช้ชุดแบตเตอรี่ 6,400 mAh ที่สั่งจากบริษัท วารีเซลล์ จำกัด ซึ่งมีฐานการผลิตในนิคมอุตสาหกรรมที่อำเภอปลวกแดง จังหวัดระยอง FJ-700 มีแท่นเทฝุ่นอัตโนมัติ ตั๋ว 1061 แจ้งว่าแท่นนี้ส่งเสียงดังเพราะถุงเก็บฝุ่นเต็ม ตั๋ว 1045 แจ้งว่าเครื่องหาแท่นชาร์จไม่เจอหลังย้ายแท่นไปอีกห้อง ส่วนรหัส E-53 คือชาร์จไม่เข้า ให้เช็ดหน้าสัมผัสบนแท่นชาร์จ

### `dustbin`: ถังเก็บฝุ่นและผู้ผลิต

ถังเก็บฝุ่นขึ้นรูปโดยบริษัท พลาสติกรุ่งเรือง จำกัด ซึ่งมีโรงงานที่จังหวัดสมุทรปราการ ถังเก็บฝุ่นมีไส้กรอง HEPA ที่ห้ามล้างด้วยน้ำ รหัส E-31 หมายถึงเครื่องไม่พบถังเก็บฝุ่น

### `fj300-battery-bumper`: FJ-300 แบตเตอรี่เสื่อม การรับประกัน และกันชนหน้า

ตั๋วลูกค้า 3 ใบ (1023, 1052, 1071) เป็นรุ่น FJ-300 ที่แบตเตอรี่ใช้งานได้สั้นลงเหลือไม่เกิน 40 นาที พบในเดือนกุมภาพันธ์ มีนาคม และเมษายน การรับประกันเปลี่ยนแบตเตอรี่ให้ฟรีถ้าความจุต่ำกว่า 60 เปอร์เซ็นต์ภายในปีแรก ตั๋ว 1052 และ 1071 จึงได้แบตเตอรี่ใหม่ ส่วนตั๋ว 1023 พ้นประกันแล้ว อีกเรื่องในกลุ่มนี้คือตั๋ว 1007 รุ่น FJ-300 ที่กันชนหน้าแตกมาจากการขนส่ง รหัส E-13 คือกันชนหน้าติดค้าง

### `lidar-service`: โมดูลเลเซอร์ LiDAR และงานซ่อมที่ศูนย์ลาดพร้าว

โมดูลเลเซอร์ LiDAR มาจากบริษัท ไลน์ออปติก จำกัด ซึ่งมีคลังสินค้าที่จังหวัดปทุมธานี รหัส E-42 คือเลเซอร์นำทางติดขัด หากขึ้นซ้ำให้ส่งเครื่องไปศูนย์ลาดพร้าว ซึ่งเป็นศูนย์เดียวที่เปลี่ยนโมดูลเลเซอร์ได้ทันที ศูนย์เชียงใหม่ก็ส่งงานเปลี่ยนเลเซอร์ต่อไปที่ศูนย์ลาดพร้าว

### `cliff-sensor`: เซนเซอร์หน้าผาและรหัส E-45

รหัส E-45 คือเซนเซอร์หน้าผาสกปรก ตั๋ว 1030 แจ้งว่าเครื่องขึ้น E-45 ทุกครั้งที่วิ่งผ่านพรมสีดำ วิธีแก้คือวาดพื้นที่ห้ามเข้าบนพรมนั้น

### `app-connection`: แอปเชื่อมต่อกับเครื่องไม่ได้

ตั๋วลูกค้า 4 ใบ (1004, 1026, 1049, 1068) แจ้งว่าแอปฝุ่นจาง Home เชื่อมต่อกับเครื่องไม่ได้ เพิ่มเครื่องไม่สำเร็จ หรือเครื่องหลุดจาก Wi-Fi พบทุกเดือนตั้งแต่มกราคมถึงเมษายน สาเหตุคือเครื่องรองรับเฉพาะ Wi-Fi 2.4 GHz แต่เราเตอร์ส่งหรือเปลี่ยนไปใช้ 5 GHz หรือลูกค้าเปลี่ยนเราเตอร์หรือรหัส Wi-Fi วิธีแก้คือแยกเครือข่าย 2.4 GHz หรือรีเซ็ต Wi-Fi ของเครื่องแล้วเพิ่มเครื่องในแอปใหม่

### `sri-energy`: แบตเตอรี่จากศรีพลังงาน

แบตเตอรี่ 2,600 mAh สั่งจากบริษัท ศรีพลังงาน จำกัด ซึ่งมีฐานการผลิตที่อำเภอปากช่อง จังหวัดนครราชสีมา ศรีพลังงานผลิตแบตเตอรี่ให้ทั้ง FJ-300 และ FJ-500

### `suction-motor`: มอเตอร์ดูดจากทองมอเตอร์ อินดัสทรี

มอเตอร์ดูดของทุกรุ่นมาจากบริษัท ทองมอเตอร์ อินดัสทรี จำกัด ซึ่งมีโรงงานที่อำเภอศรีราชา จังหวัดชลบุรี

### `dock`: แท่นชาร์จ

รหัส E-53 คือชาร์จไม่เข้า ให้เช็ดหน้าสัมผัสบนแท่นชาร์จ ตั๋ว 1045 แจ้งว่าเครื่องหาแท่นไม่เจอหลังย้ายแท่นไปอีกห้อง

### `fj700-supply`: FJ-700 และแบตเตอรี่จากวารีเซลล์

FJ-700 ใช้ชุดแบตเตอรี่ 6,400 mAh ที่สั่งจากบริษัท วารีเซลล์ จำกัด ซึ่งมีฐานการผลิตในนิคมอุตสาหกรรมที่อำเภอปลวกแดง จังหวัดระยอง FJ-700 มีแท่นเทฝุ่นอัตโนมัติ ตั๋ว 1061 แจ้งว่าแท่นนี้ส่งเสียงดังเพราะถุงเก็บฝุ่นเต็ม

### `bumper`: กันชนหน้า

รหัส E-13 คือกันชนหน้าติดค้าง ตั๋ว 1007 แจ้งว่า FJ-300 มาถึงพร้อมกันชนหน้าแตกเพราะกล่องพัสดุบุบ จึงได้เครื่องใหม่

### `fj300-battery`: FJ-300 แบตเตอรี่เสื่อมและการรับประกัน

ตั๋วลูกค้า 3 ใบ (1023, 1052, 1071) เป็นรุ่น FJ-300 ที่แบตเตอรี่ใช้งานได้สั้นลงเหลือไม่เกิน 40 นาที พบในเดือนกุมภาพันธ์ มีนาคม และเมษายน การรับประกันเปลี่ยนแบตเตอรี่ให้ฟรีถ้าความจุต่ำกว่า 60 เปอร์เซ็นต์ภายในปีแรก ตั๋ว 1052 และ 1071 จึงได้แบตเตอรี่ใหม่ ส่วนตั๋ว 1023 พ้นประกันแล้ว

## Partial answers (global map)

- battery / fj500-brush: FJ-500 ใช้แบตเตอรี่ 5,200 mAh แต่รายงานนี้ไม่ได้บอกว่าชาร์จเต็มแล้วทำงานได้นานเท่าไร
- battery / fj300-battery-bumper: รายงานนี้พูดถึงแบตเตอรี่ของ FJ-300 ที่ใช้งานได้สั้นลง ไม่ได้พูดถึงเวลาทำงานของ FJ-500
- battery / fj300-battery: รายงานนี้พูดถึงแบตเตอรี่ของ FJ-300 ที่ใช้งานได้สั้นลง ไม่ได้พูดถึงเวลาทำงานของ FJ-500
- battery / sri-energy: ศรีพลังงานผลิตแบตเตอรี่ให้ FJ-500 แต่รายงานนี้ไม่ได้บอกว่าชาร์จเต็มแล้วทำงานได้นานเท่าไร
- error-code / lidar-service: E-42 คือเลเซอร์นำทางติดขัด หากขึ้นซ้ำให้ส่งเครื่องไปศูนย์ลาดพร้าว
- multi-hop / fj700-supply-dock: แบตเตอรี่ของ FJ-700 คือชุดแบตเตอรี่ 6,400 mAh ที่สั่งจากบริษัท วารีเซลล์ จำกัด ซึ่งมีฐานการผลิตในนิคมอุตสาหกรรมที่อำเภอปลวกแดง จังหวัดระยอง
- multi-hop / fj700-supply: แบตเตอรี่ของ FJ-700 คือชุดแบตเตอรี่ 6,400 mAh ที่สั่งจากบริษัท วารีเซลล์ จำกัด ซึ่งมีฐานการผลิตในนิคมอุตสาหกรรมที่อำเภอปลวกแดง จังหวัดระยอง
- multi-hop / sri-energy: ศรีพลังงานที่จังหวัดนครราชสีมาผลิตแบตเตอรี่ให้ FJ-300 และ FJ-500 รายงานนี้ไม่ได้พูดถึงแบตเตอรี่ของ FJ-700
- themes / fj500-brush: ตั๋ว 5 ใบ (1001, 1011, 1034, 1042, 1064) แจ้งว่าเส้นผม ขนสัตว์ หรือหนังยางพันแปรงหลักของ FJ-500 พบทุกเดือนตั้งแต่มกราคมถึงเมษายน
- themes / app-connection: ตั๋ว 4 ใบ (1004, 1026, 1049, 1068) แจ้งว่าแอปเชื่อมต่อกับเครื่องไม่ได้ หรือเครื่องหลุดจาก Wi-Fi พบทุกเดือนตั้งแต่มกราคมถึงเมษายน
- themes / fj300-battery-bumper: ตั๋ว 3 ใบ (1023, 1052, 1071) แจ้งว่าแบตเตอรี่ของ FJ-300 ใช้งานได้สั้นลง และอีก 1 ใบ (1007) แจ้งว่ากันชนหน้าแตกมาจากการขนส่ง
- themes / fj300-battery: ตั๋ว 3 ใบ (1023, 1052, 1071) แจ้งว่าแบตเตอรี่ของ FJ-300 ใช้งานได้สั้นลง พบในเดือนกุมภาพันธ์ มีนาคม และเมษายน
- themes / fj700-supply-dock: ตั๋ว 1 ใบ (1061) แจ้งว่าแท่นเทฝุ่นอัตโนมัติเสียงดัง และอีก 1 ใบ (1045) แจ้งว่าเครื่องหาแท่นชาร์จไม่เจอ
- themes / fj700-supply: ตั๋ว 1 ใบ (1061) แจ้งว่าแท่นเทฝุ่นอัตโนมัติเสียงดัง
- themes / dock: ตั๋ว 1 ใบ (1045) แจ้งว่าเครื่องหาแท่นชาร์จไม่เจอหลังย้ายแท่น
- themes / bumper: ตั๋ว 1 ใบ (1007) แจ้งว่ากันชนหน้าแตกมาจากการขนส่ง
- themes / cliff-sensor: ตั๋ว 1 ใบ (1030) แจ้งว่าเครื่องขึ้น E-45 ทุกครั้งที่วิ่งผ่านพรมสีดำ

# Part I: Thai written directly in UI code

Every source line under src/components, src/pages, src/scenes and src/pipelines that holds Thai, with file:line. Multi-line JSX sentences continue on the next listed line.

## src/components/ExplainPanel.tsx

- src/components/ExplainPanel.tsx:15: `<section aria-label="คำอธิบายขั้นนี้" className="grid gap-5 border-t border-line pt-5 md:grid-cols-3 md:gap-7" data-testid="explain">`
- src/components/ExplainPanel.tsx:17: `<h2 className="text-[14px] font-semibold">เกิดอะไรขึ้น</h2>`
- src/components/ExplainPanel.tsx:21: `<h2 className="text-[14px] font-semibold">ทำไมต้องมีขั้นนี้</h2>`
- src/components/ExplainPanel.tsx:25: `<h2 className="text-[14px] font-semibold">ข้อมูลจริงของขั้นนี้</h2>`
- src/components/ExplainPanel.tsx:28: `<dt className="inline text-mute">เข้า: </dt>`
- src/components/ExplainPanel.tsx:32: `<dt className="inline text-mute">ออก: </dt>`

## src/components/FlowMap.tsx

- src/components/FlowMap.tsx:182: `const SOURCES: Readonly<Record<string, string>> = { Indexing: 'เอกสาร', Query: 'คำถาม' }`
- src/components/FlowMap.tsx:223: `{skipped && <span className="sr-only"> (ไม่อยู่ในเส้นทางนี้)</span>}`
- src/components/FlowMap.tsx:231: `<div className={ˋflex flex-wrap items-center gap-x-1.5 gap-y-1 ${vertical ? 'justify-center' : ''}ˋ} role="group" aria-label="รอบของ agent">`
- src/components/FlowMap.tsx:232: `<span className="text-[12px] text-mute">รอบ</span>`
- src/components/FlowMap.tsx:243: `aria-label={ˋรอบ ${n}${ran ? '' : ' (ไม่ได้ใช้)'}ˋ}`
- src/components/FlowMap.tsx:258: `ใช้ไป {r.ran} จากสูงสุด {r.budget} รอบ`
- src/components/FlowMap.tsx:269: `const name = ˋวนซ้ำ: ${nodes.map((n) => n.label).join(' ')}ˋ`
- src/components/FlowMap.tsx:326: `{segment.again && <p className="text-center text-[11.5px] leading-[18px] font-semibold text-accent">{segment.again} วนกลับไป {nodes[0]?.label}</p>}`
- src/components/FlowMap.tsx:355: `<ol className="grid auto-cols-fr grid-flow-col" aria-label={s > 0 || labels.some(Boolean) ? 'ทางแยก' : 'ทำงานคู่ขนาน'}>`
- src/components/FlowMap.tsx:391: `<nav aria-label="ขั้นตอนของ pipeline" className="flex max-h-full flex-col">`
- src/components/FlowMap.tsx:435: `<ol className="grid auto-rows-fr" aria-label={s > 0 || labelled ? 'ทางแยก' : 'ทำงานคู่ขนาน'}>`
- src/components/FlowMap.tsx:470: `<nav aria-label="ขั้นตอนของ pipeline" className="w-full min-w-0 pb-3">`

## src/components/Transport.tsx

- src/components/Transport.tsx:18: `const position = ˋขั้นที่ ${state.index + 1} จาก ${total}ˋ`
- src/components/Transport.tsx:41: `<div className="flex flex-wrap items-center gap-2" role="group" aria-label="ควบคุมการเล่น">`
- src/components/Transport.tsx:42: `<button type="button" className={button} onClick={() => dispatch({ type: 'prev' })} disabled={state.index === 0} aria-label="ขั้นก่อนหน้า">`
- src/components/Transport.tsx:49: `aria-label={playing ? 'หยุดชั่วคราว' : 'เล่น'}`
- src/components/Transport.tsx:51: `{playing ? 'หยุด' : 'เล่น'}`
- src/components/Transport.tsx:53: `<button type="button" className={button} onClick={() => dispatch({ type: 'next' })} disabled={state.index === total - 1} aria-label="ขั้นถัดไป">`
- src/components/Transport.tsx:63: `aria-label="เลื่อนไปยังขั้น"`
- src/components/Transport.tsx:69: `<div className="flex gap-1" role="group" aria-label="ความเร็ว">`

## src/components/badges.tsx

- src/components/badges.tsx:64: `detail: 'คำนวณสดในเบราว์เซอร์',`
- src/components/badges.tsx:70: `detail: 'คำนวณจริงไว้ล่วงหน้าด้วย tools/',`
- src/components/badges.tsx:76: `detail: 'เขียนขึ้นเอง ไม่ได้คำนวณ',`

## src/pages/AgenticPage.tsx

- src/pages/AgenticPage.tsx:32: `chunk size {CHUNK_SIZE} (ล็อกไว้) · search_docs ได้ครั้งละ {SEARCH_K} chunks`

## src/pages/ComparePage.tsx

- src/pages/ComparePage.tsx:47: `<section aria-label={ˋฝั่ง ${RUNS[id].label}ˋ} data-testid={ˋside-${side}ˋ} className="min-w-0 space-y-4">`
- src/pages/ComparePage.tsx:48: `<nav aria-label={ˋเลือก pipeline ฝั่ง ${side.toUpperCase()}ˋ}>`
- src/pages/ComparePage.tsx:65: `LLM {answer.llmCalls} ครั้ง`
- src/pages/ComparePage.tsx:68: `<h2 className="mb-2 text-[17px] font-semibold">context ที่ส่งให้ LLM</h2>`
- src/pages/ComparePage.tsx:72: `<h2 className="mb-2 text-[17px] font-semibold">คำตอบ</h2>`
- src/pages/ComparePage.tsx:76: `<span>เปิดทีละขั้นของ {RUNS[id].label}</span>`
- src/pages/ComparePage.tsx:88: `<h1 className="text-[19px] font-semibold">เทียบ pipeline</h1>`
- src/pages/ComparePage.tsx:90: `<legend className="text-[13px] font-semibold text-query">คำถาม</legend>`
- src/pages/ComparePage.tsx:106: `<p className="text-[14px] text-mute">แต่ละฝั่งใช้ค่าเริ่มต้นของ pipeline นั้น (Naive: chunk M, top-k 2) ปรับค่าได้ในหน้าของแต่ละ pipeline</p>`

## src/pages/CorrectivePage.tsx

- src/pages/CorrectivePage.tsx:42: `chunk size {CHUNK_SIZE} (ล็อกไว้) · ค้นมา {RETRIEVE_K} chunks ให้ evaluator ตัดสิน`

## src/pages/GraphPage.tsx

- src/pages/GraphPage.tsx:40: `options={LEVELS.map((l) => ({ value: String(l), label: LEVEL_NAMES[l], hint: ˋ${fixtures.graph.levels[l]?.communities.length ?? 0} กลุ่มˋ }))}`
- src/pages/GraphPage.tsx:44: `chunk size {CHUNK_SIZE} (ล็อกไว้)`

## src/pages/HybridPage.tsx

- src/pages/HybridPage.tsx:42: `label="top-n ต่อ retriever"`
- src/pages/HybridPage.tsx:53: `{ value: 'off', label: 'ปิด' },`
- src/pages/HybridPage.tsx:54: `{ value: 'on', label: 'เปิด' },`
- src/pages/HybridPage.tsx:59: `chunk size {CHUNK_SIZE} (ล็อกไว้) · ส่งให้ LLM {CONTEXT_CHUNKS} chunks เท่ากับ top-k เริ่มต้นของ Naive`

## src/pages/PipelinePage.tsx

- src/pages/PipelinePage.tsx:122: `<nav aria-label="เลือก pipeline">`
- src/pages/PipelinePage.tsx:140: `<span>เทียบ</span>`
- src/pages/PipelinePage.tsx:156: `คำถาม`
- src/pages/PipelinePage.tsx:173: `<div className="flex flex-wrap items-center gap-x-8 gap-y-3 rounded-md bg-faint px-3 py-2" role="group" aria-label="ปรับค่า">`

## src/scenes/AgentScenes.tsx

- src/scenes/AgentScenes.tsx:13: `รอบที่ {round.iteration} จากสูงสุด {round.budget}`
- src/scenes/AgentScenes.tsx:15: `<span>เรียก LLM ไปแล้ว {round.llmCalls} ครั้ง</span>`
- src/scenes/AgentScenes.tsx:42: `<LlmText label="ความคิดของ LLM" testId="thought">`
- src/scenes/AgentScenes.tsx:46: `<section aria-label="tool ที่ agent เลือกได้">`
- src/scenes/AgentScenes.tsx:47: `<h3 className="mb-1.5 text-[14px] font-semibold">tool ที่ให้ agent เลือก</h3>`
- src/scenes/AgentScenes.tsx:63: `{chosen && <span className="text-[13px] font-semibold text-accent">เลือก</span>}`
- src/scenes/AgentScenes.tsx:72: `<span className="text-mute">เรียก</span>`
- src/scenes/AgentScenes.tsx:74: `<span className="text-mute">ด้วย</span>`
- src/scenes/AgentScenes.tsx:77: `<p className="text-[13px] text-mute">ความคิดและการเลือก tool ในเว็บนี้เขียนเตรียมไว้ ไม่ได้เรียก LLM จริง</p>`
- src/scenes/AgentScenes.tsx:88: `<TypeTag type="external">ตารางสินค้า</TypeTag>`
- src/scenes/AgentScenes.tsx:89: `<span>{payload.rows.length} แถว · ตารางนี้เขียนเตรียมไว้ ทุกแถวคัดมาจากเอกสารข้อมูลรุ่นสินค้า</span>`
- src/scenes/AgentScenes.tsx:95: `รุ่น`
- src/scenes/AgentScenes.tsx:98: `ข้อมูล`
- src/scenes/AgentScenes.tsx:131: `<span className="text-mute">ได้รับ</span>`
- src/scenes/AgentScenes.tsx:143: `web: { type: 'external', label: 'หน้าเว็บ' },`
- src/scenes/AgentScenes.tsx:144: `product: { type: 'external', label: 'ตารางสินค้า' },`
- src/scenes/AgentScenes.tsx:158: `<section aria-label="ความยาวของ context หลังแต่ละรอบ">`
- src/scenes/AgentScenes.tsx:159: `<h3 className="mb-1 text-[14px] font-semibold">context ยาวขึ้นทุกรอบ</h3>`
- src/scenes/AgentScenes.tsx:163: `<span className={i + 1 === now ? 'font-semibold' : 'text-mute'}>รอบ {i + 1}</span>`
- src/scenes/AgentScenes.tsx:172: `<span className="text-right tabular-nums">{formatInt(n)} ตัวอักษร</span>`
- src/scenes/AgentScenes.tsx:177: `<section aria-label="ข้อมูลใน context">`
- src/scenes/AgentScenes.tsx:179: `context ตอนนี้ {payload.items.length} ชิ้น`
- src/scenes/AgentScenes.tsx:197: `<span className="rounded-full bg-faint px-2 text-[12px] text-mute">รอบ {item.round}</span>`
- src/scenes/AgentScenes.tsx:201: `{fresh && <span className="text-[12px] font-semibold text-accent">ใหม่</span>}`
- src/scenes/AgentScenes.tsx:213: `รอบนี้ได้ {r.title} ({r.id}) มาอีกครั้ง แต่มีอยู่แล้วจากรอบ {r.round} จึงไม่ใส่ซ้ำ`
- src/scenes/AgentScenes.tsx:224: `{ next: 'answer', when: 'พอแล้ว', then: () => 'ไปประกอบ prompt แล้วตอบ' },`
- src/scenes/AgentScenes.tsx:225: `{ next: 'loop', when: 'ยังไม่พอ และยังวนได้อีก', then: (r) => (r.iteration < r.budget ? ˋวนกลับไปคิดใหม่ในรอบที่ ${r.iteration + 1}ˋ : 'วนกลับไปคิดใหม่อีกรอบ') },`
- src/scenes/AgentScenes.tsx:226: `{ next: 'budget-spent', when: 'ยังไม่พอ แต่ครบ max iterations แล้ว', then: () => 'ตอบเท่าที่มี และบอกว่าคำตอบยังไม่ครบ' },`
- src/scenes/AgentScenes.tsx:236: `<LlmText label="คำตัดสินของ LLM" testId="judgment">`
- src/scenes/AgentScenes.tsx:245: `aria-label="ทางที่รอบหนึ่งจบได้"`
- src/scenes/AgentScenes.tsx:265: `<p className="text-[13px] text-mute">คำตัดสินในเว็บนี้เขียนเตรียมไว้ ไม่ได้เรียก LLM จริง ส่วนการนับรอบและการหยุดเมื่อครบ max iterations คำนวณจริง</p>`

## src/scenes/AnswerScene.tsx

- src/scenes/AnswerScene.tsx:11: `correct: { label: 'ตอบถูก', className: 'bg-[#e7f6ec] text-[#11602f]', mark: '✓' },`
- src/scenes/AnswerScene.tsx:12: `partial: { label: 'ตอบไม่ครบ', className: 'bg-[#fdf1dc] text-[#7a4100]', mark: '◐' },`
- src/scenes/AnswerScene.tsx:13: `wrong: { label: 'ตอบผิด', className: 'bg-[#fde8e8] text-[#9b1c1c]', mark: '✗' },`
- src/scenes/AnswerScene.tsx:14: `none: { label: 'ไม่ได้คำตอบ', className: 'bg-[#eef0f4] text-[#3b4660]', mark: '–' },`
- src/scenes/AnswerScene.tsx:26: `<span className="sr-only">{e.inContext ? 'อยู่ใน prompt: ' : 'ไม่อยู่ใน prompt: '}</span>«{e.quote}»{' '}`
- src/scenes/AnswerScene.tsx:28: `({e.docTitle} · {e.inContext ? 'อยู่ใน prompt' : 'ไม่อยู่ใน prompt'})`
- src/scenes/AnswerScene.tsx:49: `<TypeTag type="llm">คำตอบจาก LLM</TypeTag>`
- src/scenes/AnswerScene.tsx:54: `{ label: 'เรียก LLM', calls: payload.llmCalls },`
- src/scenes/AnswerScene.tsx:64: `{row.calls} ครั้ง`
- src/scenes/AnswerScene.tsx:69: `<span>เรียก LLM {payload.llmCalls} ครั้ง</span>`
- src/scenes/AnswerScene.tsx:104: `<h3 className="text-[14px] font-semibold">คำตอบนี้เขียนจากข้อความใน prompt</h3>`
- src/scenes/AnswerScene.tsx:111: `? 'หลักฐานที่คำตอบเต็มต้องใช้: ไม่มี เพราะไม่มีเอกสารไหนในคลังตอบคำถามนี้ได้'`
- src/scenes/AnswerScene.tsx:112: `: ˋหลักฐานที่คำตอบเต็มต้องใช้: อยู่ใน prompt ${found} จาก ${payload.gold.length} ชิ้นˋ}`

## src/scenes/ChunkingScene.tsx

- src/scenes/ChunkingScene.tsx:16: `<dt className="inline text-mute">ขนาด {payload.chunkSize}: </dt>`
- src/scenes/ChunkingScene.tsx:18: `ไม่เกินราว {formatInt(payload.target)} ตัวอักษร ซ้อนกันราว {formatInt(payload.overlap)} ตัวอักษร ตัดที่ช่องว่างเท่านั้น`
- src/scenes/ChunkingScene.tsx:22: `<dt className="inline text-mute">ตัวอย่าง: </dt>`
- src/scenes/ChunkingScene.tsx:24: `{doc.title} ({formatInt(doc.text.length)} ตัวอักษร) ได้ {chunks.length} chunks จากทั้งคลัง {payload.totalChunks} chunks ใน{' '}`
- src/scenes/ChunkingScene.tsx:25: `{payload.totalDocs} เอกสาร`
- src/scenes/ChunkingScene.tsx:48: `ตัดที่ตัวอักษร {formatInt(chunk.start)}–{formatInt(chunk.end)} · ยาว {formatInt(chunk.end - chunk.start)}`
- src/scenes/ChunkingScene.tsx:49: `{shared > 0 && ˋ · ซ้อนกับ chunk ${i} อยู่ ${formatInt(shared)} ตัวอักษรˋ}`
- src/scenes/ChunkingScene.tsx:54: `<mark className="rounded-sm bg-[#d8efec] text-ink" title="ส่วนที่ซ้อนกับ chunk ก่อนหน้า">`
- src/scenes/ChunkingScene.tsx:66: `พื้นสีเขียวอ่อน = ข้อความที่ซ้อนกับ chunk ก่อนหน้า`

## src/scenes/DocumentsScene.tsx

- src/scenes/DocumentsScene.tsx:13: `{payload.docs.length} เอกสาร รวม {formatInt(total)} ตัวอักษร ความยาวแท่งเทียบกับเอกสารที่ยาวที่สุด ({formatInt(longest)} ตัวอักษร)`
- src/scenes/DocumentsScene.tsx:28: `<span className="text-right text-[14px] tabular-nums text-mute md:row-start-auto">{formatInt(doc.chars)} ตัวอักษร</span>`

## src/scenes/FusionScene.tsx

- src/scenes/FusionScene.tsx:11: `if (scores.length === 0) return 'ไม่มีผล'`
- src/scenes/FusionScene.tsx:12: `return ˋ${formatScore(Math.min(...scores))} ถึง ${formatScore(Math.max(...scores))}ˋ`
- src/scenes/FusionScene.tsx:18: `<section className="min-w-0" aria-label={ˋลิสต์ ${list.name}ˋ}>`
- src/scenes/FusionScene.tsx:22: `<span className="font-normal text-mute">อันดับ 1–{list.rows.length}</span>`
- src/scenes/FusionScene.tsx:36: `<span className="sr-only">ในลิสต์รวมอยู่อันดับ </span>#{fusedRank.get(row.id)}`
- src/scenes/FusionScene.tsx:55: `<p className="font-semibold">RRF ใช้อันดับ ไม่ใช้คะแนน เพราะคะแนนของสองลิสต์อยู่คนละสเกล</p>`
- src/scenes/FusionScene.tsx:59: `{list.name === list.metric ? list.name : ˋ${list.name} (${list.metric})ˋ} ในลิสต์นี้: {range(list)}`
- src/scenes/FusionScene.tsx:64: `ถ้าเอาคะแนนมาบวกกันตรง ๆ ลิสต์ที่ตัวเลขช่วงกว้างกว่าจะตัดสินลำดับแทบทั้งหมด ใน RRF อันดับ 1 ของทุกลิสต์มีค่าเท่ากันคือ 1/(k+1)`
- src/scenes/FusionScene.tsx:71: `<span className="text-[14px] text-mute">k = {k} · rank เริ่มที่ 1 · ลิสต์ที่ไม่มี chunk นั้นให้ 0</span>`
- src/scenes/FusionScene.tsx:81: `<section className="min-w-0" aria-label="ลิสต์ที่รวมแล้ว">`
- src/scenes/FusionScene.tsx:84: `รวมด้วย RRF`
- src/scenes/FusionScene.tsx:85: `<span className="font-normal text-mute">{rows.length} chunks ไม่ซ้ำ</span>`
- src/scenes/FusionScene.tsx:105: `<span className="sr-only">คะแนน RRF </span>`
- src/scenes/FusionScene.tsx:118: `<span className="font-sans text-[12px]">ไม่อยู่ใน {list.rows.length} อันดับ</span> 0`
- src/scenes/FusionScene.tsx:132: `<p className="mt-2 text-[13px] text-mute">ตัวเลขปัดเป็นทศนิยม 5 ตำแหน่ง ผลรวมจึงอาจต่างจากการบวกตัวเลขที่ปัดแล้วได้ในหลักสุดท้าย</p>`

## src/scenes/GraphScenes.tsx

- src/scenes/GraphScenes.tsx:150: `? ˋขนาดจุด = จำนวน edge ของ entity (degree) · ความหนาเส้น = จำนวน relation ของคู่นั้น (weight)ˋ`
- src/scenes/GraphScenes.tsx:151: `: ˋเส้น = relation ที่ LLM เขียน · จุด = entityˋ}`
- src/scenes/GraphScenes.tsx:156: `label={ˋกราฟ ${payload.nodes.length} entities และ ${payload.edges.length} edgesˋ}`
- src/scenes/GraphScenes.tsx:194: `<Note>ตำแหน่งจุดคำนวณไว้ล่วงหน้าใน tools/ ด้วย seed คงที่ เบราว์เซอร์ไม่ได้จัดวางเอง ระยะบนจอไม่ได้มีความหมาย ดูที่เส้นเชื่อม</Note>`
- src/scenes/GraphScenes.tsx:199: `<section aria-label="chunk ที่ LLM อ่าน">`
- src/scenes/GraphScenes.tsx:203: `LLM อ่านทีละ chunk: เรียก LLM {payload.llmCalls} ครั้ง ได้ {payload.relations.length} relations`
- src/scenes/GraphScenes.tsx:224: `พบ entity {formatInt(mentions)} ครั้งใน chunk ต่างๆ รวมเหลือ {payload.nodes.length} nodes · {payload.relations.length} relations`
- src/scenes/GraphScenes.tsx:225: `รวมเหลือ {payload.edges.length} edges`
- src/scenes/GraphScenes.tsx:227: `<section aria-label="entity ที่พบในหลาย chunk">`
- src/scenes/GraphScenes.tsx:228: `<h3 className="mb-1 text-[14px] font-semibold">entity ที่พบในหลาย chunk กลายเป็น node เดียว</h3>`
- src/scenes/GraphScenes.tsx:233: `<span className="shrink-0 text-mute tabular-nums">พบใน {chunks.size} chunks</span>`
- src/scenes/GraphScenes.tsx:238: `<section aria-label="คู่ที่มีหลาย relation">`
- src/scenes/GraphScenes.tsx:239: `<h3 className="mb-1 text-[14px] font-semibold">คู่ที่มีหลาย relation กลายเป็น edge เดียวที่หนาขึ้น</h3>`
- src/scenes/GraphScenes.tsx:253: `<section aria-label="relation ที่ LLM สกัดจากแต่ละ chunk">`
- src/scenes/GraphScenes.tsx:283: `{empty > 0 && <Note>อีก {empty} chunks LLM อ่านแล้วไม่พบ relation แต่ก็ยังนับเป็นการเรียก LLM</Note>}`
- src/scenes/GraphScenes.tsx:284: `<Note>การสกัดในเว็บนี้เขียนเตรียมไว้แทน LLM ทุก relation อ้างข้อความจริงในเอกสาร («…»)</Note>`
- src/scenes/GraphScenes.tsx:326: `<section aria-label="ต้นทุนตอนทำ index" className="rounded-md border border-line px-3 py-2" data-testid="indexing-cost">`
- src/scenes/GraphScenes.tsx:328: `เรียก LLM ตอนทำ index: สกัด {extract} + เขียนรายงาน {reports} = {extract + reports} ครั้ง`
- src/scenes/GraphScenes.tsx:335: `{baseline.label} ทำ index ด้วยการ embed อย่างเดียว เรียก LLM {baseline.llmCalls} ครั้ง`
- src/scenes/GraphScenes.tsx:362: `Leiden ระดับ {payload.level} (resolution {payload.resolution}) แบ่งได้ {payload.communities.length} communities · พื้นสี = community`
- src/scenes/GraphScenes.tsx:363: `พร้อมหมายเลข`
- src/scenes/GraphScenes.tsx:368: `label={ˋกราฟแบ่งเป็น ${payload.communities.length} communitiesˋ}`
- src/scenes/GraphScenes.tsx:408: `<Note>ตำแหน่งจุดคงที่จาก tools/ ส่วน community มาจาก Leiden ที่คำนวณไว้ล่วงหน้า ไม่ได้ดูจากระยะบนจอ</Note>`
- src/scenes/GraphScenes.tsx:418: `{report && <Note>รายงานในเว็บนี้เขียนเตรียมไว้แทน LLM หนึ่งรายงานต่อหนึ่ง community</Note>}`
- src/scenes/GraphScenes.tsx:464: `const linkNote = (n: number | null) => (n === null ? 'ระหว่าง seed สองตัว' : ˋปลายอีกด้านเชื่อม seed ${n} ตัวˋ)`
- src/scenes/GraphScenes.tsx:476: `relation ที่เดินผ่าน {payload.relations.length}`
- src/scenes/GraphScenes.tsx:480: `ไม่ได้เดินถึง`
- src/scenes/GraphScenes.tsx:485: `label={ˋเดินจาก seed ${payload.seeds.length} ตัวไปตาม relation ${payload.relations.length} เส้นˋ}`
- src/scenes/GraphScenes.tsx:528: `<Note>seed คือ {payload.seeds.length} entities ที่ vector ใกล้คำถามที่สุดจากขั้นก่อน เดินออกไปหนึ่งช่วงตาม relation</Note>`
- src/scenes/GraphScenes.tsx:532: `<section aria-label="relation ตามลำดับที่เข้า context">`
- src/scenes/GraphScenes.tsx:533: `<h3 className="mb-1 text-[14px] font-semibold">relation ตามลำดับที่จะเข้า context</h3>`
- src/scenes/GraphScenes.tsx:552: `<section aria-label="community ที่มี seed">`
- src/scenes/GraphScenes.tsx:553: `<h3 className="mb-1 text-[14px] font-semibold">community ที่มี seed: รายงานของมันเข้า context ได้</h3>`
- src/scenes/GraphScenes.tsx:561: `<span className="shrink-0 text-mute">มี seed {c.seeds} ตัว</span>`
- src/scenes/GraphScenes.tsx:566: `<section aria-label="chunk ต้นทางของ seed">`
- src/scenes/GraphScenes.tsx:567: `<h3 className="mb-1 text-[14px] font-semibold">chunk ที่ seed ถูกสกัดออกมา</h3>`
- src/scenes/GraphScenes.tsx:591: `report: { label: 'รายงาน community', type: 'llm' },`
- src/scenes/GraphScenes.tsx:593: `source: { label: 'chunk ต้นทาง', type: 'chunk' },`
- src/scenes/GraphScenes.tsx:608: `งบ context รวม {formatInt(payload.budget)} ตัวอักษร แบ่งให้ {payload.parts.length} ส่วน แต่ละส่วนเติมตามลำดับจนเต็มส่วนของตัวเอง`
- src/scenes/GraphScenes.tsx:622: `? ˋใส่ไม่ได้: ${formatInt(before)} + ${formatInt(item.chars)} = ${formatInt(before + item.chars)} เกินงบ ${formatInt(part.budget)} ชิ้นถัดจากนี้จึงไม่ได้ใส่ทั้งหมดˋ`
- src/scenes/GraphScenes.tsx:624: `? 'ชิ้นนี้สั้นพอจะใส่ได้ แต่การเติมหยุดไปแล้ว'`
- src/scenes/GraphScenes.tsx:634: `ใช้ {formatInt(used)} จากงบ {formatInt(part.budget)} ตัวอักษร · ใส่ได้ {kept.length} จาก {part.items.length} ชิ้น`
- src/scenes/GraphScenes.tsx:674: `<Note>ขนาดคิดเป็นตัวอักษรของชื่อและข้อความแต่ละชิ้น แทน token ที่ GraphRAG ใช้จริง</Note>`
- src/scenes/GraphScenes.tsx:689: `รายงานระดับ {payload.level} ทั้ง {payload.rows.length} ฉบับ ฉบับละ 1 ครั้ง: เรียก LLM {payload.llmCalls} ครั้ง`
- src/scenes/GraphScenes.tsx:706: `<span className="sr-only">คะแนนความสำคัญ </span>`
- src/scenes/GraphScenes.tsx:710: `<p className="truncate text-[13px] text-mute">รายงาน: {row.text}</p>`
- src/scenes/GraphScenes.tsx:716: `คำตอบย่อยเขียนเตรียมไว้แทน LLM ส่วนคะแนนความสำคัญคือ {payload.metric} ของคู่คำถามกับรายงาน คำนวณไว้ล่วงหน้า ใช้แทนคะแนน 0 ถึง 100`
- src/scenes/GraphScenes.tsx:717: `ที่ LLM ให้ตัวเองในงานต้นฉบับ`
- src/scenes/GraphScenes.tsx:733: `คำตอบย่อย {payload.partials.length} ชิ้นกับคำถาม รวม {formatInt(payload.chars)} ตัวอักษร ส่งให้ LLM อีก 1 ครั้งเพื่อรวมเป็นคำตอบเดียว`
- src/scenes/GraphScenes.tsx:754: `ความสำคัญ {formatScore(p.score)}`
- src/scenes/GraphScenes.tsx:766: `<span className="text-query">คำถาม:</span> {payload.question}`

## src/scenes/PromptScene.tsx

- src/scenes/PromptScene.tsx:19: `? 'ไม่มีข้อความใดผ่านเข้ามา LLM ได้แค่คำสั่งกับคำถาม'`
- src/scenes/PromptScene.tsx:21: `reports > 0 ? ˋ${reports} รายงาน communityˋ : '',`
- src/scenes/PromptScene.tsx:23: `chunks > 0 ? ˋ${count1(chunks, strips ? 'strip' : 'chunk')}${strips ? ' จากเอกสาร' : ''}ˋ : '',`
- src/scenes/PromptScene.tsx:24: `products > 0 ? ˋ${products} แถวจากตารางสินค้าˋ : '',`
- src/scenes/PromptScene.tsx:25: `web > 0 ? (strips ? ˋ${count1(web, 'strip')} จากเว็บˋ : ˋ${web} หน้าเว็บˋ) : '',`
- src/scenes/PromptScene.tsx:33: `<TypeTag type="llm">prompt ที่ส่งให้ LLM</TypeTag>`
- src/scenes/PromptScene.tsx:35: `{count} · prompt ยาว {formatInt(payload.chars)} ตัวอักษร`
- src/scenes/PromptScene.tsx:78: `<span className="font-semibold">ตารางสินค้า: {part.product}</span>`
- src/scenes/PromptScene.tsx:113: `<span className="text-query">คำถาม:</span> {part.text}`

## src/scenes/RankingScene.tsx

- src/scenes/RankingScene.tsx:29: `vectors: 'ทุกคะแนนคำนวณจาก vector เต็ม ไม่ใช่จากแผนที่ 2 มิติ',`
- src/scenes/RankingScene.tsx:30: `terms: 'BM25 ให้คะแนนจากคำที่ตรงกับคำถามเท่านั้น คำที่มีในไม่กี่ chunk (idf สูง) มีน้ำหนักมาก',`
- src/scenes/RankingScene.tsx:31: `'cross-encoder': 'reranker อ่านคำถามคู่กับ chunk ทีละคู่ คะแนนเป็นค่า 0 ถึง 1 คำนวณไว้ล่วงหน้าทุกคู่',`
- src/scenes/RankingScene.tsx:32: `ranks: 'คะแนน RRF คิดจากอันดับในแต่ละลิสต์ ไม่ใช่จากคะแนนเดิม',`
- src/scenes/RankingScene.tsx:34: `'evaluator ในเว็บนี้คือ reranker ตัวเดียวกับหน้า Hybrid ไม่ใช่ T5-large ที่ fine-tune ไว้ในงานวิจัย CRAG อ่านคำถามคู่กับข้อความทีละคู่ ให้คะแนน 0 ถึง 1 คำนวณไว้ล่วงหน้าทุกคู่',`
- src/scenes/RankingScene.tsx:38: `llm: { band: 'ใต้เส้นนี้ LLM ไม่เห็น', kept: 'ส่งต่อให้ LLM' },`
- src/scenes/RankingScene.tsx:39: `fusion: { band: 'ใต้เส้นนี้ไม่ได้ไปต่อที่ RRF', kept: 'ไปต่อที่ RRF' },`
- src/scenes/RankingScene.tsx:40: `evaluator: { band: 'ใต้เส้นนี้ไม่ได้ไปให้ evaluator ตรวจ', kept: 'ไปให้ evaluator ตรวจ' },`
- src/scenes/RankingScene.tsx:41: `context: { band: 'ใต้เส้นนี้ไม่ได้เข้า context ของ agent', kept: 'เข้า context ของ agent' },`
- src/scenes/RankingScene.tsx:47: `entity: { band: 'ใต้เส้นนี้ไม่ได้เป็นจุดเริ่มเดินกราฟ', kept: 'เป็นจุดเริ่มเดินกราฟ' },`
- src/scenes/RankingScene.tsx:48: `report: { band: 'ใต้เส้นนี้ไม่ได้ไปรวมเป็นคำตอบ', kept: 'ไปรวมเป็นคำตอบ' },`
- src/scenes/RankingScene.tsx:51: `entity: 'คะแนนคือ cosine ระหว่าง vector ของคำถามกับ vector ของแต่ละ entity คำนวณจาก vector เต็ม',`
- src/scenes/RankingScene.tsx:53: `'reranker อ่านคำถามคู่กับรายงานทีละคู่ คะแนนเป็นค่า 0 ถึง 1 คำนวณไว้ล่วงหน้า ใช้แทนคะแนนความสำคัญที่ LLM ให้ ตัดตามอันดับ ไม่ได้ตัดที่คะแนนตายตัว',`
- src/scenes/RankingScene.tsx:57: `const cutRule = (cut: Cut) => ˋ${cut.min ? ˋ${cut.min.param} ${cut.min.value.toFixed(2)} และ ˋ : ''}${cut.param} = ${cut.k}ˋ`
- src/scenes/RankingScene.tsx:61: `? ˋตัดออก: คะแนนต่ำกว่า ${cut.min.param} ${cut.min.value.toFixed(2)}ˋ`
- src/scenes/RankingScene.tsx:62: `: ˋตัดออก: อันดับ ${row.rank} เกิน ${cut.param} = ${cut.k}ˋ`
- src/scenes/RankingScene.tsx:69: `<TypeTag type="query">คำในคำถาม</TypeTag>`
- src/scenes/RankingScene.tsx:70: `<span>ตัดคำไว้ล่วงหน้าด้วย {lexical.tokenizer} เบราว์เซอร์ไม่ได้ตัดคำเอง · df = จำนวน chunk ที่มีคำนั้น</span>`
- src/scenes/RankingScene.tsx:115: `? ˋเรียงใหม่ด้วย ${reorder.by} · "เดิม #" คืออันดับที่ได้จาก ${reorder.from}ˋ`
- src/scenes/RankingScene.tsx:116: `: ˋrerank ปิดอยู่: ลำดับจาก ${reorder.from} ส่งต่อไปตามเดิม เปิดได้ที่แผงปรับค่าด้านบนˋ}`
- src/scenes/RankingScene.tsx:122: `แกนเริ่มที่ {lo.toFixed(decimals)}`
- src/scenes/RankingScene.tsx:123: `{lo !== 0 ? ' ไม่ใช่ 0' : ''} และจบที่ {hi.toFixed(decimals)}`
- src/scenes/RankingScene.tsx:124: `{lo !== 0 ? ' ความยาวเส้นจึงไม่ได้เป็นสัดส่วนกับคะแนน ให้ดูอันดับเป็นหลัก' : ''}`
- src/scenes/RankingScene.tsx:125: `{fine ? ˋ · คะแนนสูงสุดแค่ ${formatScore(best)} จากช่วง 0 ถึง 1 แกนนี้ขยายช่วงเล็ก ๆ ให้เห็นความต่าง ให้ดูอันดับเป็นหลักˋ : ''}`
- src/scenes/RankingScene.tsx:128: `<div className="relative max-h-[34rem] overflow-y-auto border-t-[1.5px] border-ink" tabIndex={0} aria-label={ˋ${unit} เรียงตามคะแนนˋ}>`
- src/scenes/RankingScene.tsx:163: `ตัดทิ้ง {droppedCount} {droppedCount > 1 ? PLURAL[unit] : unit}`
- src/scenes/RankingScene.tsx:183: `<span className="sr-only">จากเว็บ </span>`
- src/scenes/RankingScene.tsx:198: `{row.before === row.rank ? ˋเดิม #${row.before}ˋ : ˋเดิม #${row.before} ${row.before > row.rank ? '↑' : '↓'}ˋ}`
- src/scenes/RankingScene.tsx:213: `ตรงกับ`
- src/scenes/RankingScene.tsx:256: `<span className="sr-only">คะแนน </span>`
- src/scenes/RankingScene.tsx:265: `<p className="border-b border-line py-1.5 text-[14px] text-mute">อีก {lexical.unmatched} chunks ไม่มีคำจากคำถามเลย BM25 = 0 จึงไม่ถูกค้นเจอ</p>`
- src/scenes/RankingScene.tsx:270: `{destination ? ˋจุดทึบ = ${destination.kept} · จุดกลวง = ถูกตัดทิ้ง · ˋ : ''}`
- src/scenes/RankingScene.tsx:271: `{floor ? ˋเส้นสีน้ำเงินคือ ${floor.param} ${floor.value.toFixed(2)} · ˋ : ''}`

## src/scenes/RewriteScene.tsx

- src/scenes/RewriteScene.tsx:13: `<TypeTag type="query">คำถามเดิม</TypeTag>`
- src/scenes/RewriteScene.tsx:25: `<TypeTag type="llm">LLM เขียนใหม่เป็นคำค้น</TypeTag>`
- src/scenes/RewriteScene.tsx:31: `งานวิจัยให้ ChatGPT เขียนคำถามใหม่เป็นคำค้นไม่เกินสามคำ คั่นด้วยจุลภาค เพราะ search engine หาจากคำสำคัญได้ดีกว่าประโยคยาว คำค้นในเว็บนี้เขียนเตรียมไว้ ไม่ได้เรียก LLM จริง`

## src/scenes/StripsScene.tsx

- src/scenes/StripsScene.tsx:14: `แบ่ง {payload.chunks.length} chunks ที่ค้นมาได้ {total} strips · หนึ่ง strip คือหนึ่งบรรทัดของเอกสาร ท่อนที่สั้นมาก เช่นท้ายบรรทัดที่ขอบ chunk ตัดมา`
- src/scenes/StripsScene.tsx:15: `จะรวมกับ strip ข้างกัน`
- src/scenes/StripsScene.tsx:58: `เส้นคือรอยตัด · s1, s2 คือลำดับ strip ใน chunk นั้น`

## src/scenes/TermChip.tsx

- src/scenes/TermChip.tsx:24: `{term.code && <span className="sr-only"> (รหัส เก็บเป็นคำเดียว)</span>}`

## src/scenes/TokensScene.tsx

- src/scenes/TokensScene.tsx:17: `<TypeTag type="chunk">ข้อความเดิม</TypeTag>`
- src/scenes/TokensScene.tsx:27: `<TypeTag type="chunk">คำที่ BM25 นับ</TypeTag>`
- src/scenes/TokensScene.tsx:29: `{chunk.terms.length} คำ ตัดด้วย {payload.tokenizer} ไว้ล่วงหน้า ตัด stopwords ออก · ตัวเลขข้างคำ = df จำนวน chunk ที่มีคำนั้น`
- src/scenes/TokensScene.tsx:48: `รหัส <span className="font-mono font-semibold">{[...new Set(codes)].join(', ')}</span> ถูกกันไว้เป็นคำเดียวก่อนตัดคำ BM25 จึงจับคู่รหัสได้ทั้งตัว`
- src/scenes/TokensScene.tsx:51: `'chunk นี้ไม่มีรหัสสินค้าหรือรหัสข้อผิดพลาด'`
- src/scenes/TokensScene.tsx:55: `ทั้งคลัง {payload.totalChunks} chunks มีคำไม่ซ้ำกัน {payload.vocabulary} คำ ดัชนี BM25 เก็บว่าแต่ละคำอยู่ใน chunk ไหนกี่ครั้ง`

## src/scenes/TriggerScene.tsx

- src/scenes/TriggerScene.tsx:10: `const ZONE: Record<Zone, string> = { above: 'เกิน upper', between: 'อยู่ระหว่างสองเส้น', below: 'ต่ำกว่า lower' }`
- src/scenes/TriggerScene.tsx:13: `correct: { name: 'Correct', next: (n) => ˋส่งทั้ง ${n} chunks ไป refine ไม่ค้นเว็บˋ },`
- src/scenes/TriggerScene.tsx:14: `incorrect: { name: 'Incorrect', next: (n) => ˋทิ้งทั้ง ${n} chunks แล้วเขียนคำถามใหม่เพื่อค้นเว็บˋ },`
- src/scenes/TriggerScene.tsx:15: `ambiguous: { name: 'Ambiguous', next: (n) => ˋrefine ทั้ง ${n} chunks และค้นเว็บด้วย แล้วรวมสองทางไว้ใน prompt เดียวˋ },`
- src/scenes/TriggerScene.tsx:25: `rule: ˋมีอย่างน้อย 1 chunk ที่คะแนนเกิน upperˋ,`
- src/scenes/TriggerScene.tsx:26: `check: ˋสูงสุด ${formatScore(best.score)} ${above ? '>' : '≤'} ${t2(t.upper)}ˋ,`
- src/scenes/TriggerScene.tsx:31: `rule: ˋทุก chunk คะแนนต่ำกว่า lowerˋ,`
- src/scenes/TriggerScene.tsx:32: `check: ˋสูงสุด ${formatScore(best.score)} ${below ? '<' : '≥'} ${t2(t.lower)}ˋ,`
- src/scenes/TriggerScene.tsx:35: `{ action: 'ambiguous', rule: 'ไม่เข้าสองข้อบน', check: above || below ? 'มีข้อบนที่เข้าแล้ว' : 'สองข้อบนไม่เข้าทั้งคู่', holds: !above && !below },`
- src/scenes/TriggerScene.tsx:66: `<span>แกนเริ่มที่ 0 (ขีดซ้าย) และจบที่ 1 (ขีดขวา) ครบทั้งช่วงคะแนนของ evaluator</span>`
- src/scenes/TriggerScene.tsx:86: `<ol className="border-t-[1.5px] border-ink" aria-label="chunks ที่ค้นมา กับคะแนนจาก evaluator">`
- src/scenes/TriggerScene.tsx:106: `<motion.span {...reveal(1.2)}>ทิ้ง: ทุก chunk ต่ำกว่า lower ไม่ส่งต่อ</motion.span>`
- src/scenes/TriggerScene.tsx:125: `<span className="sr-only">คะแนน </span>`
- src/scenes/TriggerScene.tsx:133: `เส้นสีน้ำเงินคือ lower และ upper พื้นเทาคือช่วงระหว่างสองเส้น ลากแถบ lower และ upper ด้านบนแล้วดูว่าทางที่เลือกเปลี่ยนไปอย่างไร`
- src/scenes/TriggerScene.tsx:137: `<motion.section {...reveal(0.6)} aria-label="กฎของ action trigger" data-testid="rules">`
- src/scenes/TriggerScene.tsx:164: `<section className="grid gap-3 rounded-md border border-line p-3 text-[14px] md:grid-cols-2" aria-label="เทียบกับการเติมคำสั่งใน prompt" data-testid="versus-prompt">`
- src/scenes/TriggerScene.tsx:166: `<h3 className="font-semibold">ถ้าแค่เติม &quot;ถ้าไม่รู้ให้ตอบว่าไม่รู้&quot; ใน prompt ของ Naive</h3>`
- src/scenes/TriggerScene.tsx:168: `LLM ยังได้รับ chunk ที่ไม่เกี่ยวไปเหมือนเดิม จะทำตามคำสั่งหรือไม่ขึ้นกับตัวมันเองตอนเขียนคำตอบ ไม่มีคะแนนให้ตรวจหรือปรับ และอย่างดีที่สุดก็ได้คำว่าไม่รู้`
- src/scenes/TriggerScene.tsx:173: `<p>ตัดสินก่อนถึง LLM ด้วยคะแนนที่วัดได้และเกณฑ์ที่ปรับได้ ทิ้งหรือคัดข้อมูลที่ไม่เกี่ยวออก แล้วไปหาแหล่งใหม่จากเว็บ</p>`
- src/scenes/TriggerScene.tsx:177: `งานวิจัยใช้ T5-large ที่ fine-tune เป็น evaluator ให้คะแนน -1 ถึง 1 เว็บนี้ใช้ reranker ที่ให้ 0 ถึง 1 จึงตั้งค่าเริ่มต้นของ lower และ upper จากคะแนนจริงของคลังนี้ ไม่ได้ลอกค่าจากงานวิจัย`

## src/scenes/VectorMapScene.tsx

- src/scenes/VectorMapScene.tsx:28: `<TypeTag type="vector">vector ของ chunk ({payload.points.length} จุด)</TypeTag>`
- src/scenes/VectorMapScene.tsx:29: `{payload.query && <TypeTag type="query">vector ของคำถาม</TypeTag>}`
- src/scenes/VectorMapScene.tsx:35: `aria-label={ˋแผนที่ 2 มิติของ vector ${payload.points.length} จุด${payload.query ? ' และ vector ของคำถาม' : ''}ˋ}`
- src/scenes/VectorMapScene.tsx:63: `<title>{ˋคำถาม: ${payload.query.text}ˋ}</title>`
- src/scenes/VectorMapScene.tsx:66: `คำถาม`
- src/scenes/VectorMapScene.tsx:74: `ˋแผนที่นี้ย่อ vector ${payload.dims} มิติให้เหลือ 2 มิติด้วย PCA เพื่อให้พอเห็นภาพเท่านั้น ระยะห่างบนจอไม่ใช่ความคล้ายจริง การจัดอันดับในขั้นถัดไปใช้ vector เต็ม ${payload.dims} มิติเสมอˋ,`
- src/scenes/VectorMapScene.tsx:82: `ตัวอย่าง vector ของ <span className="font-semibold text-ink">{payload.sample.label === 'query' ? 'คำถาม' : payload.sample.label}</span>{' '}`
- src/scenes/VectorMapScene.tsx:83: `จาก {payload.model}: {payload.sample.values.length} ค่าแรกจาก {payload.dims}`
- src/scenes/VectorMapScene.tsx:87: `[{payload.sample.values.map((v) => v.toFixed(4)).join(', ')}, … อีก {payload.dims - payload.sample.values.length} ค่า]`

## src/scenes/VectorStoreScene.tsx

- src/scenes/VectorStoreScene.tsx:13: `{payload.rows.length} แถว แต่ละแถวเก็บ vector ครบ {payload.dims} ค่า (แสดง {shown} ค่าแรก) คู่กับ chunk id ที่ใช้ดึงข้อความต้นฉบับกลับมา`
- src/scenes/VectorStoreScene.tsx:15: `<div className="relative max-h-[26rem] overflow-auto rounded-md border border-line" tabIndex={0} aria-label="ตาราง vector">`
- src/scenes/VectorStoreScene.tsx:23: `เอกสาร`
- src/scenes/VectorStoreScene.tsx:26: `<TypeTag type="vector">vector ({payload.dims} มิติ)</TypeTag>`

## src/scenes/WebSearchScene.tsx

- src/scenes/WebSearchScene.tsx:14: `<TypeTag type="query">คำค้น</TypeTag>`
- src/scenes/WebSearchScene.tsx:18: `ได้ {payload.pages.length} หน้า{payload.split ? ˋ แบ่งตามย่อหน้าได้ ${paragraphs} stripsˋ : ' ใช้ทั้งหน้า'} · ผลค้นเว็บในเว็บนี้เขียนเตรียมไว้ ทุกเว็บไซต์และชื่อเป็นของสมมติ`

## src/pipelines/agentic/index.ts

- src/pipelines/agentic/index.ts:40: `{ name: 'search_docs', description: 'ค้นเอกสารของบริษัทด้วยคำค้น ได้ chunk ที่ใกล้ที่สุดกลับมา' },`
- src/pipelines/agentic/index.ts:41: `{ name: 'lookup_product', description: 'เปิดตารางสินค้า ดูข้อมูลของรุ่นที่ระบุ' },`
- src/pipelines/agentic/index.ts:42: `{ name: 'web_search', description: 'ค้นเว็บด้วยคำค้น ได้หน้าเว็บกลับมา' },`
- src/pipelines/agentic/index.ts:49: `note: 'Judge ตัดสินว่า context พอหรือยัง ถ้ายังไม่พอ agent วนกลับไป Think และเลือกเครื่องมือเองอีกรอบ วนได้ไม่เกิน max iterations',`
- src/pipelines/agentic/index.ts:64: `{ from: 'judge', to: 'think', label: 'ยังไม่พอ', back: true },`
- src/pipelines/agentic/index.ts:65: `{ from: 'judge', to: 'prompt', label: 'พอแล้ว หรือครบรอบ' },`

## src/pipelines/corrective/index.ts

- src/pipelines/corrective/index.ts:52: `note: 'Trigger เลือกทาง: Correct ทำทาง refine, Incorrect ทำทางค้นเว็บ, Ambiguous ทำทั้งสองทาง แล้วรวมกันที่ Prompt',`
- src/pipelines/corrective/index.ts:140: `const filterCut: Cut = { k: STRIP_FILTER.topK, param: 'top-k', to: 'llm', min: { value: STRIP_FILTER.min, param: 'เกณฑ์กรอง' } }`

## src/pipelines/generate.ts

- src/pipelines/generate.ts:12: `export const PROMPT_INSTRUCTION = 'ใช้ข้อมูลต่อไปนี้ตอบคำถาม'`
- src/pipelines/generate.ts:13: `export const PRODUCT_TABLE = 'ตารางสินค้า'`
- src/pipelines/generate.ts:67: `return ˋคำถาม: ${p.text}ˋ`

## src/pipelines/graph/index.ts

- src/pipelines/graph/index.ts:36: `export const NO_PARTIAL = 'รายงานนี้ไม่มีข้อมูลที่ตอบคำถามนี้'`
- src/pipelines/graph/index.ts:80: `note: 'local และ global ใช้ดัชนีเดียวกัน คำถามหนึ่งเดินทางเดียว เลือกทางที่ปุ่ม search ด้านบน',`

# Part J: corpus document titles (src/data/source/corpus.json)

- `manual-fj500`: คู่มือการใช้งาน ฝุ่นจาง FJ-500
- `maintenance`: การดูแลรักษาประจำ (ทุกรุ่น)
- `error-codes`: ตารางรหัสข้อผิดพลาด
- `warranty`: นโยบายการรับประกันสินค้า
- `products`: ข้อมูลรุ่นสินค้า ปี 2569
- `suppliers`: ทะเบียนผู้จัดหาชิ้นส่วน ฝ่ายจัดซื้อ
- `service-centers`: ศูนย์บริการทั่วประเทศ
- `app-guide`: คู่มือแอป ฝุ่นจาง Home
- `faq`: คำถามที่พบบ่อย
- `tickets-jan`: บันทึกตั๋วลูกค้า มกราคม 2569
- `tickets-feb`: บันทึกตั๋วลูกค้า กุมภาพันธ์ 2569
- `tickets-mar`: บันทึกตั๋วลูกค้า มีนาคม 2569
- `tickets-apr`: บันทึกตั๋วลูกค้า เมษายน 2569
