const base = import.meta.env.BASE_URL;

export default function Feedback() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg text-text font-body">
      <div className="absolute left-[6vw] right-[6vw] top-[8vh]">
        <div className="flex items-baseline gap-[1.6vw]">
          <span className="font-body font-semibold text-[1.5vw] text-primary">08</span>
          <h1 className="font-display text-[3.4vw] leading-[1.08] font-semibold text-primary" style={{ textWrap: "balance" }}>Feedback reshaped how students and teachers interact</h1>
        </div>
      </div>
      <div className="absolute left-[6vw] top-[24vh] w-[37vw]">
        <div className="rounded-[0.5vw] overflow-hidden border border-primary/20 shadow-[0_1vw_2.4vw_rgba(20,60,50,0.12)]">
          <img src={`${base}instructor-preview.jpg`} crossOrigin="anonymous" alt="Read-only fictional instructor preview with warning banner" className="w-full h-[54vh] object-cover object-[50%_0%]" />
        </div>
        <p className="mt-[1.2vh] text-[1.5vw] text-clay font-medium">Labelled fictional, read-only preview—not instructor access</p>
      </div>
      <div className="absolute right-[6vw] top-[24vh] w-[47vw] flex flex-col border-t border-primary/20">
        <div className="grid grid-cols-[0.85fr_auto_1.2fr] gap-[1.2vw] items-baseline py-[1.4vh] border-b border-primary/20">
          <p className="text-[2vw] text-muted leading-snug">Crowded teacher interface</p>
          <span className="text-[2vw] text-clay">→</span>
          <p className="text-[2vw] font-medium leading-snug">chat-first workspace and clearer task grouping</p>
        </div>
        <div className="grid grid-cols-[0.85fr_auto_1.2fr] gap-[1.2vw] items-baseline py-[1.4vh] border-b border-primary/20">
          <p className="text-[2vw] text-muted leading-snug">Different student/teacher styles</p>
          <span className="text-[2vw] text-clay">→</span>
          <p className="text-[2vw] font-medium leading-snug">shared hierarchy and upper-right account identity</p>
        </div>
        <div className="grid grid-cols-[0.85fr_auto_1.2fr] gap-[1.2vw] items-baseline py-[1.4vh] border-b border-primary/20">
          <p className="text-[2vw] text-muted leading-snug">Duplicate Privacy entry</p>
          <span className="text-[2vw] text-clay">→</span>
          <p className="text-[2vw] font-medium leading-snug">privacy controls remain under Help &amp; demo</p>
        </div>
        <div className="grid grid-cols-[0.85fr_auto_1.2fr] gap-[1.2vw] items-baseline py-[1.4vh] border-b border-primary/20">
          <p className="text-[2vw] text-muted leading-snug">Missing topic moderation</p>
          <span className="text-[2vw] text-clay">→</span>
          <p className="text-[2vw] font-medium leading-snug">instructor-only Delete topic with confirmation</p>
        </div>
      </div>
    </div>
  );
}
