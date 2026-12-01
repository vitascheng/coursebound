export default function Demo() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg text-bg font-body">
      <div className="absolute left-[3vw] right-[3vw] top-[4vh] bottom-[4vh] rounded-[1vw] bg-primary" />
      <div className="absolute left-[6vw] right-[6vw] top-[8vh] flex items-baseline gap-[1.6vw]">
        <span className="font-body font-semibold text-[1.5vw] text-bg/70">04 · Live demo · 2 min</span>
      </div>
      <h1 className="absolute left-[6vw] right-[6vw] top-[14vh] font-display text-[4.4vw] leading-[1.05] font-semibold" style={{ textWrap: "balance" }}>Two-minute demo: from a private question to teacher awareness</h1>
      <div className="absolute left-[6vw] right-[6vw] top-[34vh] border-l-[0.4vw] border-clay pl-[2.4vw]">
        <p className="text-[1.6vw] font-body font-semibold text-bg/70">Fictional context: a student hesitates to ask in class</p>
        <p className="mt-[1vh] font-display text-[3vw] leading-tight">Private question: “How can I start showing that a function is not injective?”</p>
      </div>
      <div className="absolute left-[6vw] right-[6vw] top-[60vh] grid grid-cols-2 gap-[4vw]">
        <div className="border-t border-bg/40 pt-[2vh]">
          <p className="font-body font-semibold text-[1.6vw] text-bg/70">Sharing paths</p>
          <p className="mt-[1vh] text-[2.1vw] leading-snug">Explain optional public posting and opted-in teaching insights</p>
        </div>
        <div className="border-t border-bg/40 pt-[2vh]">
          <p className="font-body font-semibold text-[1.6vw] text-bg/70">Instructor preview</p>
          <p className="mt-[1vh] text-[2.1vw] leading-snug">Instructor preview: fictional and read-only, not live class evidence</p>
        </div>
      </div>
      <p className="absolute left-[6vw] right-[6vw] bottom-[8vh] text-[1.8vw] text-bg/85">Fallback: prepared screenshots on slides 4 and 9—not a live AI result</p>
    </div>
  );
}
