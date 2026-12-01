const base = import.meta.env.BASE_URL;

export default function Cover() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg text-text font-body">
      <div className="absolute inset-y-0 right-0 w-[46vw] bg-primary" />
      <div className="absolute left-[6vw] top-[8vh] flex items-center gap-[0.8vw]">
        <div className="w-[2.6vw] h-[2.6vw] rounded-full bg-primary text-bg font-display text-[1.6vw] flex items-center justify-center">C</div>
        <span className="font-body font-semibold text-[1.5vw] tracking-[0.1em] uppercase text-muted">Final project presentation</span>
      </div>
      <div className="absolute left-[6vw] top-[30vh] w-[44vw]">
        <h1 className="font-display text-[7.4vw] leading-none font-semibold text-primary tracking-tight">CourseBound</h1>
        <p className="mt-[4vh] font-display text-[2.8vw] leading-[1.2] text-text" style={{ textWrap: "balance" }}>Helping students be heard—not just answered</p>
        <div className="mt-[6vh] h-px w-[10vw] bg-primary" />
        <p className="mt-[3vh] text-[2.2vw] font-medium text-text">Ray Zhu · Vitas Cheng</p>
      </div>
      <div className="absolute right-[4vw] top-[18vh] w-[50vw] rounded-[0.8vw] overflow-hidden shadow-[0_2vw_5vw_rgba(10,40,34,0.35)] bg-bg">
        <img src={`${base}student-workspace.jpg`} crossOrigin="anonymous" alt="Public CourseBound student reasoning workspace" className="w-full h-[62vh] object-cover object-[50%_0%]" />
      </div>
      <p className="absolute right-[4vw] bottom-[8vh] text-[1.5vw] text-bg/80">Public guest workspace · current prototype: MATH 128</p>
    </div>
  );
}
