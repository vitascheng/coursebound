export default function Production() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg text-text font-body">
      <div className="absolute left-[6vw] right-[6vw] top-[8vh]">
        <div className="flex items-baseline gap-[1.6vw]">
          <span className="font-body font-semibold text-[1.5vw] text-primary">12</span>
          <h1 className="font-display text-[3.4vw] leading-[1.08] font-semibold text-primary" style={{ textWrap: "balance" }}>Production and ownership</h1>
        </div>
      </div>
      <div className="absolute left-[6vw] right-[6vw] top-[24vh] grid grid-cols-2 gap-[4vw]">
        <div className="bg-surface rounded-[0.6vw] p-[2.4vw]">
          <p className="font-display text-[3.6vw] text-primary leading-none">Ray Zhu</p>
          <p className="mt-[2.4vh] text-[2.1vw] leading-snug">project direction, overall planning and initial prototype</p>
        </div>
        <div className="bg-surface rounded-[0.6vw] p-[2.4vw]">
          <p className="font-display text-[3.6vw] text-primary leading-none">Vitas Cheng</p>
          <p className="mt-[2.4vh] text-[2.1vw] leading-snug">prototype refinement and implementation of the project plan</p>
        </div>
      </div>
      <div className="absolute left-[6vw] right-[6vw] top-[60vh]">
        <p className="font-body font-semibold text-[1.6vw] text-muted">Retrospective build path</p>
        <div className="mt-[2vh] grid grid-cols-4 gap-[1.6vw]">
          <p className="border-t-[0.4vh] border-primary pt-[1.4vh] font-display text-[2.4vw] text-primary">scope</p>
          <p className="border-t-[0.4vh] border-primary pt-[1.4vh] font-display text-[2.4vw] text-primary">→ prototype</p>
          <p className="border-t-[0.4vh] border-primary pt-[1.4vh] font-display text-[2.4vw] text-primary">→ feedback</p>
          <p className="border-t-[0.4vh] border-primary pt-[1.4vh] font-display text-[2.4vw] text-primary">→ verification</p>
        </div>
        <p className="mt-[4vh] text-[2vw]"><span className="font-semibold text-clay">Next proposed stage:</span> communication-focused trials and cross-course adaptation</p>
      </div>
    </div>
  );
}
