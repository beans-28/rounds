export default function Placeholder({ title, phase, children }: {
  title: string
  phase: string
  children?: React.ReactNode
}) {
  return (
    <div className="stack">
      <h1>{title}</h1>
      <div className="card">
        <p className="muted">Coming in {phase}.</p>
        {children}
      </div>
    </div>
  )
}
