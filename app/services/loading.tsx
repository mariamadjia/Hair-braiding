const block = "animate-pulse bg-[#F1EEEB] motion-reduce:animate-none dark:bg-neutral-800";

export default function ServicesLoading() {
  return (
    <div role="status" aria-label="Loading services" className="min-h-screen bg-white dark:bg-neutral-950">
      <div className="h-[63px] border-b border-[#2C1810]/15 bg-[#F6F5F1] md:h-[71px]" />
      <div className="flex flex-col items-center gap-3 px-4 pb-[18px] pt-[22px] sm:pb-11 sm:pt-[60px]">
        <div className={`${block} h-10 w-72 max-w-full sm:h-16 sm:w-[480px]`} />
        <div className={`${block} h-5 w-64 max-w-full sm:w-96`} />
      </div>
      <div className="mx-auto flex max-w-[1104px] flex-col gap-2.5 px-4 sm:gap-5 sm:px-8">
        {Array.from({ length: 7 }, (_, index) => (
          <div key={index} className="grid grid-cols-[104px_minmax(0,1fr)] border border-[#E6E2DF] dark:border-neutral-700 sm:grid-cols-[200px_minmax(0,1fr)] lg:grid-cols-[300px_minmax(0,1fr)]">
            <div className={`${block} h-[140px] sm:h-[210px] lg:h-[250px]`} />
            <div className="flex flex-col justify-center gap-3 px-4 sm:px-9">
              <div className={`${block} h-7 w-36 sm:h-10 sm:w-56`} />
              <div className={`${block} h-4 w-full max-w-sm`} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
