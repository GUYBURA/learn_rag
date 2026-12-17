import { motion } from 'motion/react'
import { TypeTag } from '../components/badges'
import { useTempo, type SceneProps } from './motion'

// The index: every chunk id kept next to its full vector. Only the first values are printed; all are stored.
export function VectorStoreScene({ payload, animate, speed }: SceneProps<'vector-store'>) {
  const { fade, secs } = useTempo(animate, speed)
  const shown = payload.rows[0]?.head.length ?? 0

  return (
    <div>
      <p className="mb-3 text-[15px] text-mute">
        {payload.rows.length} แถว แต่ละแถวเก็บ vector ครบ {payload.dims} ค่า (แสดง {shown} ค่าแรก) คู่กับ chunk id ที่ใช้ดึงข้อความต้นฉบับกลับมา
      </p>
      <div className="relative max-h-[26rem] overflow-auto rounded-md border border-line" tabIndex={0} aria-label="ตาราง vector">
        <table className="w-full border-collapse text-left text-[14px]">
          <thead className="sticky top-0 bg-white">
            <tr className="border-b-[1.5px] border-ink">
              <th scope="col" className="px-3 py-1.5 font-semibold">
                <TypeTag type="chunk">chunk id</TypeTag>
              </th>
              <th scope="col" className="hidden px-3 py-1.5 font-semibold sm:table-cell">
                เอกสาร
              </th>
              <th scope="col" className="px-3 py-1.5 font-semibold">
                <TypeTag type="vector">vector ({payload.dims} มิติ)</TypeTag>
              </th>
            </tr>
          </thead>
          <motion.tbody initial={fade ? { opacity: 0 } : false} animate={{ opacity: 1 }} transition={{ duration: secs(0.6) }}>
            {payload.rows.map((row) => (
              <tr key={row.id} className="border-b border-line">
                <td className="whitespace-nowrap px-3 py-1 font-mono text-[13px]">{row.id}</td>
                <td className="hidden max-w-[16rem] truncate px-3 py-1 text-mute sm:table-cell">{row.docTitle}</td>
                <td className="whitespace-nowrap px-3 py-1 font-mono text-[13px] tabular-nums text-vector">
                  [{row.head.map((v) => v.toFixed(4)).join(', ')}, …]
                </td>
              </tr>
            ))}
          </motion.tbody>
        </table>
      </div>
    </div>
  )
}
