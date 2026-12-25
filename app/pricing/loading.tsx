export default function PricingLoading() {
    return (
        <main className="min-h-screen bg-white lg:grid lg:grid-cols-2" aria-busy="true" aria-label="Loading prices">
            <div className="h-[27svh] animate-pulse bg-[#F1EEEB] lg:h-auto" />
            <div className="px-4 pt-6 sm:px-8 lg:px-12 lg:pt-11 xl:px-16">
                <div className="h-12 w-64 max-w-full animate-pulse bg-[#F1EEEB]" />
                <div className="mt-6 h-12 animate-pulse bg-[#F1EEEB]" />
                {[0, 1, 2, 3, 4, 5].map(item => <div key={item} className="mt-4 h-10 animate-pulse bg-[#F1EEEB]" />)}
            </div>
        </main>
    );
}
