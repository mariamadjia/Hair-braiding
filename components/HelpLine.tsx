import Link from "next/link";
import { textLink } from "@/lib/booking-styles";

/** The quiet "Not sure what to choose?" line at the end of the services, styles and sizes pages. */
export default function HelpLine() {
    return (
        <p className="cap-text px-4 pb-8 pt-5 text-center text-base text-[#5F5854] dark:text-neutral-300 sm:px-8 sm:pb-20 sm:pt-10 sm:text-lg">
            Not sure what to choose?{" "}
            <Link href="/contact" className={`${textLink} cap-link dark:text-white dark:hover:text-neutral-300`}>
                Contact us
            </Link>
        </p>
    );
}
