export default function ResponsibleAI() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg text-text font-body">
      <div className="absolute left-[6vw] right-[6vw] top-[8vh] flex items-baseline gap-[1.6vw]">
        <span className="font-body font-semibold text-[1.5vw] text-primary">11</span>
        <h1 className="font-display text-[3.4vw] leading-[1.08] font-semibold text-primary">Responsible AI requires safeguards and honest limits</h1>
      </div>
      <div className="absolute left-[4.5vw] right-[4.5vw] top-[20vh] bg-surface rounded-[0.6vw] px-[2.4vw] py-[1vh] flex flex-col">
        <div className="grid grid-cols-12 gap-[2vw] py-[1.3vh] border-t border-primary/25 items-baseline">
          <p className="col-span-3 font-display text-[2.2vw] text-primary">AI errors</p>
          <p className="col-span-9 text-[2vw] leading-snug text-text">course evidence aids checking; summaries can still misread student intent</p>
        </div>
        <div className="grid grid-cols-12 gap-[2vw] py-[1.3vh] border-t border-primary/25 items-baseline">
          <p className="col-span-3 font-display text-[2.2vw] text-primary">Student agency</p>
          <p className="col-span-9 text-[2vw] leading-snug text-text">no automatic posting or access to private tutor histories</p>
        </div>
        <div className="grid grid-cols-12 gap-[2vw] py-[1.3vh] border-t border-primary/25 items-baseline">
          <p className="col-span-3 font-display text-[2.2vw] text-primary">Privacy</p>
          <p className="col-span-9 text-[2vw] leading-snug text-text">separate permissions, paraphrasing and output screening reduce exposure—not guaranteed anonymity</p>
        </div>
        <div className="grid grid-cols-12 gap-[2vw] py-[1.3vh] border-t border-primary/25 items-baseline">
          <p className="col-span-3 font-display text-[2.2vw] text-primary">Bias</p>
          <p className="col-span-9 text-[2vw] leading-snug text-text">opt-in contributions cannot represent every student or the whole class</p>
        </div>
        <div className="grid grid-cols-12 gap-[2vw] py-[1.3vh] border-y border-primary/25 items-baseline">
          <div className="col-span-3 h-[1vh] w-[6vw] bg-clay rounded-full self-center" />
          <p className="col-span-9 text-[2vw] leading-snug font-semibold text-clay-ink">Online prompts reach an external AI service, even when teaching-analysis sharing is off</p>
        </div>
      </div>
    </div>
  );
}
