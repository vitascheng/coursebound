export default function Lessons() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg text-text font-body">
      <div className="absolute left-[6vw] right-[6vw] top-[8vh]">
        <div className="flex items-baseline gap-[1.6vw]">
          <span className="font-body font-semibold text-[1.5vw] text-primary">10</span>
          <h1 className="font-display text-[3.4vw] leading-[1.08] font-semibold text-primary" style={{ textWrap: "balance" }}>A working system is not yet proof that students feel heard</h1>
        </div>
      </div>
      <div className="absolute left-[6vw] right-[6vw] top-[24vh] bottom-[8vh] grid grid-cols-2 grid-rows-2 gap-x-[4vw] gap-y-[5vh]">
        <div className="border-t-[0.3vh] border-primary pt-[2.4vh]">
          <p className="font-body font-semibold text-[1.5vw] text-primary">i</p>
          <p className="mt-[1.2vh] font-display text-[2.7vw] leading-[1.18]" style={{ textWrap: "balance" }}>Lower-pressure interaction is a design goal, not a measured result</p>
        </div>
        <div className="border-t-[0.3vh] border-primary pt-[2.4vh]">
          <p className="font-body font-semibold text-[1.5vw] text-primary">ii</p>
          <p className="mt-[1.2vh] font-display text-[2.7vw] leading-[1.18]" style={{ textWrap: "balance" }}>Shared visual design does not mean shared data permissions</p>
        </div>
        <div className="border-t-[0.3vh] border-primary pt-[2.4vh]">
          <p className="font-body font-semibold text-[1.5vw] text-primary">iii</p>
          <p className="mt-[1.2vh] font-display text-[2.7vw] leading-[1.18]" style={{ textWrap: "balance" }}>Simple navigation should make expression and next actions clear</p>
        </div>
        <div className="border-t-[0.3vh] border-primary pt-[2.4vh]">
          <p className="font-body font-semibold text-[1.5vw] text-primary">iv</p>
          <p className="mt-[1.2vh] font-display text-[2.7vw] leading-[1.18]" style={{ textWrap: "balance" }}>Next evaluation: willingness to contribute, preserved meaning and useful teacher responses</p>
        </div>
      </div>
    </div>
  );
}
