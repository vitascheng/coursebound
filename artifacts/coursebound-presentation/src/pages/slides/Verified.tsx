export default function Verified() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg text-text font-body">
      <div className="absolute left-[6vw] right-[6vw] top-[8vh]">
        <div className="flex items-baseline gap-[1.6vw]">
          <span className="font-body font-semibold text-[1.5vw] text-primary">09</span>
          <h1 className="font-display text-[3.4vw] leading-[1.08] font-semibold text-primary" style={{ textWrap: "balance" }}>We verified permissions and reliability—not communication impact</h1>
        </div>
      </div>
      <div className="absolute left-[6vw] top-[26vh] w-[34vw]">
        <p className="font-display text-[11vw] leading-none font-semibold text-primary tracking-tight">13 + 4</p>
        <p className="mt-[3vh] text-[2.1vw] leading-snug" style={{ textWrap: "pretty" }}>Recorded run: 13 API tests + 4 cache and UI-safety regression checks passed</p>
      </div>
      <div className="absolute right-[6vw] top-[26vh] w-[44vw] flex flex-col">
        <p className="text-[2vw] leading-snug pb-[2.4vh] border-b border-primary/20">Instructor browser check: cancel preserved the draft; confirm removed the topic and all replies</p>
        <p className="text-[2vw] leading-snug py-[2.4vh] border-b border-primary/20">After reload: removed records stayed unavailable; unrelated discussion remained</p>
        <div className="mt-[3vh] bg-clay/15 rounded-[0.5vw] px-[2vw] py-[2.4vh]">
          <p className="text-[2vw] leading-snug text-clay-ink font-medium">Limit: a legacy QA import issue still blocks the full-workspace typecheck</p>
        </div>
      </div>
    </div>
  );
}
