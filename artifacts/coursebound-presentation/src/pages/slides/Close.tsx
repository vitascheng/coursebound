export default function Close() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg text-bg font-body">
      <div className="absolute left-[3vw] right-[3vw] top-[4vh] bottom-[4vh] rounded-[1vw] bg-primary" />
      <div className="absolute left-[6vw] top-[8vh] flex items-center gap-[0.8vw]">
        <div className="w-[2.6vw] h-[2.6vw] rounded-full bg-bg text-primary font-display text-[1.6vw] flex items-center justify-center">C</div>
        <span className="font-display text-[2vw]">CourseBound</span>
      </div>
      <h1 className="absolute left-[6vw] right-[18vw] top-[20vh] font-display text-[5.4vw] leading-[1.04] font-semibold" style={{ textWrap: "balance" }}>Help students be heard—and help teachers respond</h1>
      <div className="absolute left-[6vw] right-[6vw] top-[52vh] grid grid-cols-2 gap-x-[4vw] gap-y-[4vh]">
        <div className="border-t border-bg/35 pt-[2vh]">
          <p className="font-body font-semibold text-[1.6vw] text-sage">Purpose</p>
          <p className="mt-[1.2vh] text-[2vw] leading-snug">lower the pressure of student–teacher communication</p>
        </div>
        <div className="border-t border-bg/35 pt-[2vh]">
          <p className="font-body font-semibold text-[1.6vw] text-sage">Built</p>
          <p className="mt-[1.2vh] text-[2vw] leading-snug">private support, public Q&amp;A and opted-in teaching insights</p>
        </div>
        <div className="border-t border-bg/35 pt-[2vh]">
          <p className="font-body font-semibold text-[1.6vw] text-sage">Scope</p>
          <p className="mt-[1.2vh] text-[2vw] leading-snug">a mathematics prototype for a broader course-interaction model</p>
        </div>
        <div className="border-t border-bg/35 pt-[2vh]">
          <p className="font-body font-semibold text-[1.6vw] text-sage">Next validation</p>
          <p className="mt-[1.2vh] text-[2vw] leading-snug">student voice, teacher usefulness and cross-course fit</p>
        </div>
      </div>
    </div>
  );
}
