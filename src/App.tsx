import { MotionConfig } from 'motion/react'
import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'

const NaivePage = lazy(() => import('./pages/NaivePage').then((m) => ({ default: m.NaivePage })))
const HybridPage = lazy(() => import('./pages/HybridPage').then((m) => ({ default: m.HybridPage })))
const CorrectivePage = lazy(() => import('./pages/CorrectivePage').then((m) => ({ default: m.CorrectivePage })))
const AgenticPage = lazy(() => import('./pages/AgenticPage').then((m) => ({ default: m.AgenticPage })))
const GraphPage = lazy(() => import('./pages/GraphPage').then((m) => ({ default: m.GraphPage })))
const ComparePage = lazy(() => import('./pages/ComparePage').then((m) => ({ default: m.ComparePage })))

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <Suspense fallback={<p role="status" className="p-4 text-slate-600">กำลังโหลด…</p>}>
          <Routes>
            <Route path="/rag/naive" element={<NaivePage />} />
            <Route path="/rag/hybrid" element={<HybridPage />} />
            <Route path="/rag/corrective" element={<CorrectivePage />} />
            <Route path="/rag/agentic" element={<AgenticPage />} />
            <Route path="/rag/graph" element={<GraphPage />} />
            <Route path="/rag/compare" element={<ComparePage />} />
            <Route path="*" element={<Navigate to="/rag/naive" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </MotionConfig>
  )
}
