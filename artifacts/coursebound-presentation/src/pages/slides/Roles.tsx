export default function Roles() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg text-text font-body">
      <div className="absolute left-[6vw] right-[6vw] top-[8vh]">
        <div className="flex items-baseline gap-[1.6vw]">
          <span className="font-body font-semibold text-[1.5vw] text-primary">02</span>
          <h1 className="font-display text-[3.4vw] leading-[1.08] font-semibold text-primary" style={{ textWrap: "balance" }}>One interaction model, more than one subject</h1>
        </div>
      </div>
      <div className="absolute left-[6vw] right-[6vw] top-[34vh] grid grid-cols-[1fr_auto_1fr] items-center gap-[2.4vw]">
        <div className="bg-surface rounded-[0.6vw] p-[2.4vw] h-[30vh] flex flex-col justify-center">
          <p className="font-display text-[3vw] text-primary">Intended users</p>
          <p className="mt-[2vh] text-[2.1vw] leading-snug">students and instructors across course subjects</p>
        </div>
        <div className="flex flex-col items-center w-[18vw] text-center">
          <div className="w-full h-px bg-primary" />
          <p className="my-[2vh] text-[2vw] font-semibold text-primary leading-snug">Current prototype: MATH 128 Mathematical Concepts and Proofs</p>
          <div className="w-full h-px bg-primary" />
        </div>
        <div className="bg-primary text-bg rounded-[0.6vw] p-[2.4vw] h-[30vh] flex flex-col justify-center">
          <p className="font-display text-[3vw]">Adaptation</p>
          <p className="mt-[2vh] text-[2.1vw] leading-snug">Course materials and teaching expectations shape each adaptation</p>
        </div>
      </div>
      <p className="absolute left-[6vw] bottom-[9vh] text-[2vw] text-muted italic">Cross-course usability and content quality still need validation</p>
    </div>
  );
}
