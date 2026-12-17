// One test per row of the questions table in AGENTS.md, read off the pages the learner opens. src/data/lessons.test.ts
// checks the same lessons on the traces; this checks they reach the screen. A corpus edit that breaks a lesson fails both.

import { expect, test, type Page } from '@playwright/test'

const verdict = async (page: Page, url: string) => {
  await page.goto(url)
  return page.getByTestId('verdict')
}

test('battery: worded differently from the document, Naive answers it at its defaults', async ({ page }) => {
  await expect(await verdict(page, '/rag/naive?q=battery&step=generate')).toContainText('ตอบถูก')
})

test('error-code: Naive answers with E-24, Hybrid without rerank (the default) gets E-42, rerank on loses it again', async ({ page }) => {
  await expect(await verdict(page, '/rag/naive?q=error-code&step=generate')).toContainText('ตอบผิด')
  await expect(await verdict(page, '/rag/hybrid?q=error-code&step=generate')).toContainText('ตอบถูก')
  expect(new URL(page.url()).searchParams.get('rerank')).toBe('off')
  await expect(await verdict(page, '/rag/hybrid?q=error-code&step=generate&rerank=on')).toContainText('ตอบผิด')
})

test('not-in-corpus: Naive makes an answer up from irrelevant chunks, Corrective discards them and goes to the web', async ({ page }) => {
  await expect(await verdict(page, '/rag/naive?q=not-in-corpus&step=generate')).toContainText('ตอบผิด')
  await page.goto('/rag/corrective?q=not-in-corpus&step=decide')
  await expect(page.getByTestId('scene').getByTestId('action')).toContainText('Incorrect')
  await expect(await verdict(page, '/rag/corrective?q=not-in-corpus&step=generate')).toContainText('ตอบถูก')
})

test('multi-hop: Naive gets half, Agentic and Graph local join the two documents', async ({ page }) => {
  await expect(await verdict(page, '/rag/naive?q=multi-hop&step=generate')).toContainText('ตอบไม่ครบ')
  await expect(await verdict(page, '/rag/agentic?q=multi-hop&step=generate')).toContainText('ตอบถูก')
  await expect(await verdict(page, '/rag/graph?q=multi-hop&mode=local&step=generate')).toContainText('ตอบถูก')
})

test('themes: Naive at its default top-k does not answer it, only with large chunks and top-k 8; Graph global does', async ({ page }) => {
  await expect(await verdict(page, '/rag/naive?q=themes&step=generate')).not.toContainText('ตอบถูก')
  await expect(await verdict(page, '/rag/naive?q=themes&step=generate&chunkSize=L&topK=8')).toContainText('ตอบถูก')
  await expect(await verdict(page, '/rag/graph?q=themes&mode=global&step=generate')).toContainText('ตอบถูก')
})
