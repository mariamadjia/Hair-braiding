import Link from "next/link";

/** The quiet "Not sure what to choose?" line at the end of the services, styles and sizes pages. */
export default function HelpLine() {
    return (
        <p className="px-4 pb-8 pt-5 text-center text-base text-[#64483C] dark:text-neutral-300 sm:px-8 sm:pb-20 sm:pt-10 sm:text-lg">
            Not sure what to choose?{" "}
            <Link href="/contact" className="inline-flex min-h-11 items-center font-semibold text-[#8F5E15] underline underline-offset-4 outline-none hover:text-[#744B0E] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-[#B07A24] dark:text-[#D9BE93] dark:hover:text-white">
                Contact us
            </Link>
        </p>
    );
}
