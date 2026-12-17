import { glossed } from './Term'

type Props = {
  what: string
  why: string
  input: string
  output: string
}

// What is happening, why the stage exists, and the step's real input and output.
// Technical terms in the prose open a short explanation; the data lines stay plain.
export function ExplainPanel({ what, why, input, output }: Props) {
  const [whatText, whyText] = glossed([what, why])
  return (
    <section aria-label="คำอธิบายขั้นนี้" className="grid gap-5 border-t border-line pt-5 md:grid-cols-3 md:gap-7" data-testid="explain">
      <div>
        <h2 className="text-[14px] font-semibold">เกิดอะไรขึ้น</h2>
        <p className="text-[15px]">{whatText}</p>
      </div>
      <div>
        <h2 className="text-[14px] font-semibold">ทำไมต้องมีขั้นนี้</h2>
        <p className="text-[15px]">{whyText}</p>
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
