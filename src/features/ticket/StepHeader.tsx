export function StepHeader({ eyebrow, title, children }: { eyebrow: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-5">
      <div className="eyebrow">{eyebrow}</div>
      <h2 className="mt-1 text-[22px] font-semibold tracking-tight">{title}</h2>
      {children && <p className="mt-1.5 max-w-2xl text-[13.5px] text-fg-muted">{children}</p>}
    </div>
  )
}
