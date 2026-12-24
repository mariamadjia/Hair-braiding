import { NextRequest, NextResponse } from "next/server";
import { revalidatePublicServices } from "@/lib/utils/admin-route";

function isAuthorized(req: NextRequest) {
    const authHeader = req.headers.get("authorization");
    return authHeader && authHeader.startsWith("Bearer ");
}

export async function POST(req: NextRequest) {
    if (!isAuthorized(req)) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    revalidatePublicServices();

    return NextResponse.json({ revalidated: true });
}
