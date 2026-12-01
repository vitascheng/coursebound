export default function Boundary() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg text-text font-body">
      <div className="absolute left-[6vw] right-[6vw] top-[8vh]">
        <div className="flex items-baseline gap-[1.6vw]">
          <span className="font-body font-semibold text-[1.5vw] text-primary">05</span>
          <h1 className="font-display text-[3.4vw] leading-[1.08] font-semibold text-primary" style={{ textWrap: "balance" }}>AI helps expression; teachers remain part of the conversation</h1>
        </div>
      </div>
      <div className="absolute left-[6vw] right-[6vw] top-[26vh] flex flex-col">
        <div className="grid grid-cols-12 gap-[2vw] py-[3vh] border-t border-primary/25 items-baseline">
          <div className="col-span-1 h-[1vh] w-[3vw] bg-primary rounded-full self-center" />
          <p className="col-span-11 font-display text-[2.4vw] leading-snug">Help students explore confusion before approaching an instructor</p>
        </div>
        <div className="grid grid-cols-12 gap-[2vw] py-[3vh] border-t border-primary/25 items-baseline">
          <div className="col-span-1 h-[1vh] w-[3vw] bg-primary rounded-full self-center" />
          <p className="col-span-11 font-display text-[2.4vw] leading-snug">Ground guidance in course materials; disclose evidence gaps</p>
        </div>
        <div className="grid grid-cols-12 gap-[2vw] py-[3vh] border-t border-primary/25 items-baseline">
          <div className="col-span-1 h-[1vh] w-[3vw] bg-primary rounded-full self-center" />
          <p className="col-span-11 font-display text-[2.4vw] leading-snug">Turn opted-in exchanges into paraphrased teaching insights</p>
        </div>
        <div className="grid grid-cols-12 gap-[2vw] py-[3vh] border-y border-primary/25 items-baseline">
          <div className="col-span-1 h-[1vh] w-[3vw] bg-primary rounded-full self-center" />
          <p className="col-span-11 font-display text-[2.4vw] leading-snug">AI does not speak as the instructor or automatically publish private questions</p>
        </div>
      </div>
    </div>
  );
}
