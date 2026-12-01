export default function DataPaths() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg text-text font-body">
      <div className="absolute left-[6vw] right-[6vw] top-[8vh]">
        <div className="flex items-baseline gap-[1.6vw]">
          <span className="font-body font-semibold text-[1.5vw] text-primary">07</span>
          <h1 className="font-display text-[3.4vw] leading-[1.08] font-semibold text-primary" style={{ textWrap: "balance" }}>Three communication paths, three different permissions</h1>
        </div>
      </div>
      <div className="absolute left-[6vw] right-[6vw] top-[28vh] grid grid-cols-3 gap-[4vw]">
        <div className="flex flex-col">
          <div className="bg-primary h-[1vh] rounded-full" />
          <p className="mt-[3vh] font-display text-[2.8vw] text-primary">Personal study</p>
          <p className="mt-[2vh] text-[2.1vw] leading-snug" style={{ textWrap: "pretty" }}>owner-only saved topics; no automatic public posting</p>
        </div>
        <div className="flex flex-col">
          <div className="bg-sage h-[1vh] rounded-full" />
          <p className="mt-[3vh] font-display text-[2.8vw] text-primary">Class Q&amp;A</p>
          <p className="mt-[2vh] text-[2.1vw] leading-snug" style={{ textWrap: "pretty" }}>explicitly sent questions and human replies, visible to signed-in accounts</p>
        </div>
        <div className="flex flex-col">
          <div className="bg-clay h-[1vh] rounded-full" />
          <p className="mt-[3vh] font-display text-[2.8vw] text-primary">Teaching analysis</p>
          <p className="mt-[2vh] text-[2.1vw] leading-snug" style={{ textWrap: "pretty" }}>opted-in future exchanges; instructors receive paraphrased insights, not original chats</p>
        </div>
      </div>
      <div className="absolute left-[6vw] right-[6vw] bottom-[9vh] bg-surface rounded-[0.5vw] px-[2.4vw] py-[2.4vh]">
        <p className="text-[2vw] font-medium text-primary">Withdrawal affects future analysis; previously saved reports cannot be recalled</p>
      </div>
    </div>
  );
}
