import { NextResponse } from "next/server";
import { readBookingData } from "@/lib/categories-store";
import { allStyleDetails } from "@/lib/style-details";

export const dynamic = "force-dynamic";

/** Descriptions, prices, sizes and lengths for the gallery photo viewer. */
export async function GET() {
    return NextResponse.json(allStyleDetails(await readBookingData()), {
        headers: { "Cache-Control": "no-store" },
    });
}
