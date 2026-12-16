import { MotionConfig } from 'motion/react'
import { BrowserRouter, Link, Route, Routes } from 'react-router'
import { PlayerDemoPage } from './pages/PlayerDemoPage'

function HomePage() {
  return (
    <main className="mx-auto max-w-3xl space-y-3 p-4">
      <h1 className="text-2xl font-bold">เรียนรู้ RAG ทีละขั้น</h1>
      <p>เว็บนี้กำลังสร้างอยู่ ตอนนี้มีเพียงหน้าทดสอบตัวเล่น</p>
      <Link className="text-blue-800 underline" to="/dev/player">
        เปิดหน้าทดสอบตัวเล่น
      </Link>
    </main>
  )
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <Routes>
          <Route path="/dev/player" element={<PlayerDemoPage />} />
          <Route path="*" element={<HomePage />} />
        </Routes>
      </BrowserRouter>
    </MotionConfig>
  )
}
