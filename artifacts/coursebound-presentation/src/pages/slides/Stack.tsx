export default function Stack() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg text-text font-body">
      <div className="absolute left-[6vw] right-[6vw] top-[8vh]">
        <div className="flex items-baseline gap-[1.6vw]">
          <span className="font-body font-semibold text-[1.5vw] text-primary">06</span>
          <h1 className="font-display text-[3.4vw] leading-[1.08] font-semibold text-primary" style={{ textWrap: "balance" }}>A full-stack prototype connecting questions and teaching</h1>
        </div>
      </div>
      <div className="absolute left-[6vw] right-[6vw] top-[26vh] flex flex-col gap-[1.6vh]">
        <div className="bg-surface rounded-[0.5vw] px-[2.4vw] py-[2.6vh] grid grid-cols-12 gap-[2vw] items-center">
          <p className="col-span-4 font-body font-semibold text-[1.7vw] text-primary">React + TypeScript</p>
          <p className="col-span-8 text-[2.1vw] leading-snug">student and instructor interfaces</p>
        </div>
        <div className="bg-surface rounded-[0.5vw] px-[2.4vw] py-[2.6vh] grid grid-cols-12 gap-[2vw] items-center">
          <p className="col-span-4 font-body font-semibold text-[1.7vw] text-primary">Express + OpenAPI/Zod</p>
          <p className="col-span-8 text-[2.1vw] leading-snug">authenticated routes and response contracts</p>
        </div>
        <div className="bg-surface rounded-[0.5vw] px-[2.4vw] py-[2.6vh] grid grid-cols-12 gap-[2vw] items-center">
          <p className="col-span-4 font-body font-semibold text-[1.7vw] text-primary">Course sources + PostgreSQL</p>
          <p className="col-span-8 text-[2.1vw] leading-snug">evidence, accounts and persistent topics</p>
        </div>
        <div className="bg-primary text-bg rounded-[0.5vw] px-[2.4vw] py-[2.6vh] grid grid-cols-12 gap-[2vw] items-center">
          <p className="col-span-4 font-body font-semibold text-[1.7vw] text-bg/80">Anthropic Claude</p>
          <p className="col-span-8 text-[2.1vw] leading-snug">generation; server checks structure and citation identifiers</p>
        </div>
      </div>
    </div>
  );
}
