const base = import.meta.env.BASE_URL;

export default function LearningLoop() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg text-text font-body">
      <div className="absolute left-[6vw] right-[6vw] top-[8vh]">
        <div className="flex items-baseline gap-[1.6vw]">
          <span className="font-body font-semibold text-[1.5vw] text-primary">03</span>
          <h1 className="font-display text-[3.4vw] leading-[1.08] font-semibold text-primary" style={{ textWrap: "balance" }}>Private expression can inform teaching—with permission</h1>
        </div>
      </div>
      <div className="absolute left-[6vw] top-[22vh] w-[50vw] grid grid-cols-2 gap-[1.6vw]">
        <div>
          <div className="rounded-[0.5vw] overflow-hidden border border-primary/20 shadow-[0_1vw_2.4vw_rgba(20,60,50,0.12)]">
            <img src={`${base}student-workspace.jpg`} crossOrigin="anonymous" alt="Student workspace crop" className="w-full h-[48vh] object-cover object-[60%_10%]" />
          </div>
          <p className="mt-[1.2vh] text-[1.5vw] text-muted">Public student workspace</p>
        </div>
        <div>
          <div className="rounded-[0.5vw] overflow-hidden border border-primary/20 shadow-[0_1vw_2.4vw_rgba(20,60,50,0.12)]">
            <img src={`${base}materials.jpg`} crossOrigin="anonymous" alt="Public materials index crop" className="w-full h-[48vh] object-cover object-[50%_15%]" />
          </div>
          <p className="mt-[1.2vh] text-[1.5vw] text-muted">Public materials index</p>
        </div>
      </div>
      <div className="absolute right-[6vw] top-[22vh] w-[32vw] flex flex-col">
        <p className="text-[2.1vw] leading-snug font-semibold text-primary pb-[2.4vh] border-b border-primary/20">Ask privately and clarify a question in the student's own words</p>
        <p className="text-[2vw] leading-snug py-[2.4vh] border-b border-primary/20">Choose public Class Q&amp;A or opt into teaching analysis</p>
        <p className="text-[2vw] leading-snug py-[2.4vh] border-b border-primary/20">Teachers receive posted questions or paraphrased, authorized insights</p>
        <p className="text-[2vw] leading-snug pt-[2.4vh]">Teachers can respond in Q&amp;A and use insights to adjust teaching</p>
      </div>
    </div>
  );
}
