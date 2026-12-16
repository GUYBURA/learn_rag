type Props = {
  what: string
  why: string
  input: string
  output: string
}

// What is happening, why the stage exists, and the step's real input and output.
export function ExplainPanel({ what, why, input, output }: Props) {
  return (
    <section aria-label="คำอธิบายขั้นนี้" className="grid gap-5 border-t border-line pt-5 md:grid-cols-3 md:gap-7" data-testid="explain">
      <div>
        <h2 className="text-[14px] font-semibold">เกิดอะไรขึ้น</h2>
        <p className="text-[15px]">{what}</p>
      </div>
      <div>
        <h2 className="text-[14px] font-semibold">ทำไมต้องมีขั้นนี้</h2>
        <p className="text-[15px]">{why}</p>
      </div>
      <div>
        <h2 className="text-[14px] font-semibold">ข้อมูลจริงของขั้นนี้</h2>
        <dl className="text-[15px]">
          <div>
            <dt className="inline text-mute">เข้า: </dt>
            <dd className="inline">{input}</dd>
          </div>
          <div>
            <dt className="inline text-mute">ออก: </dt>
            <dd className="inline">{output}</dd>
          </div>
        </dl>
      </div>
    </section>
  )
}
