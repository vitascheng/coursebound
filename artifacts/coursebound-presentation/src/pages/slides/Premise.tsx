export default function Premise() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg text-text font-body">
      <div className="absolute left-0 top-0 h-full w-[1vw] bg-primary" />
      <div className="absolute left-[6vw] top-[8vh] right-[6vw] bottom-[8vh] grid grid-cols-12 gap-[2vw]">
        <div className="col-span-6 flex flex-col justify-center">
          <p className="font-body font-semibold text-[1.5vw] text-primary">01 · Premise</p>
          <h1 className="mt-[3vh] font-display text-[5vw] leading-[1.05] font-semibold text-primary" style={{ textWrap: "balance" }}>Silence does not mean students have nothing to say</h1>
        </div>
        <div className="col-start-8 col-span-5 flex flex-col justify-center">
          <p className="text-[2.1vw] leading-snug py-[2.4vh] border-b border-primary/20" style={{ textWrap: "pretty" }}>Design premise: some students hesitate to approach instructors directly</p>
          <p className="text-[2.1vw] leading-snug py-[2.4vh] border-b border-primary/20" style={{ textWrap: "pretty" }}>Questions, confusion and ideas can remain unspoken</p>
          <p className="text-[2.1vw] leading-snug py-[2.4vh] border-b border-primary/20" style={{ textWrap: "pretty" }}>Instructors need understanding beyond who speaks in class</p>
          <p className="text-[2.1vw] leading-snug py-[2.4vh] font-semibold text-primary" style={{ textWrap: "pretty" }}>Our goal: lower the pressure to express and respond</p>
        </div>
      </div>
    </div>
  );
}
