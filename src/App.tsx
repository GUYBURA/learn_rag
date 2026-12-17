import { MotionConfig } from 'motion/react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { AgenticPage } from './pages/AgenticPage'
import { CorrectivePage } from './pages/CorrectivePage'
import { ComparePage } from './pages/ComparePage'
import { GraphPage } from './pages/GraphPage'
import { HybridPage } from './pages/HybridPage'
import { NaivePage } from './pages/NaivePage'
import { PlayerDemoPage } from './pages/PlayerDemoPage'

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <Routes>
          <Route path="/rag/naive" element={<NaivePage />} />
          <Route path="/rag/hybrid" element={<HybridPage />} />
          <Route path="/rag/corrective" element={<CorrectivePage />} />
          <Route path="/rag/agentic" element={<AgenticPage />} />
          <Route path="/rag/graph" element={<GraphPage />} />
          <Route path="/rag/compare" element={<ComparePage />} />
          <Route path="/dev/player" element={<PlayerDemoPage />} />
          <Route path="*" element={<Navigate to="/rag/naive" replace />} />
        </Routes>
      </BrowserRouter>
    </MotionConfig>
  )
}
