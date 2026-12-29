import { NextRequest, NextResponse } from "next/server";
import { backendAuthHeaders, isAuthorized, revalidatePublicServices } from "@/lib/utils/admin-route";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";

/** Categories and styles the salon has hidden from the website. */
export async function GET(req: NextRequest) {
    if (!isAuthorized(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    try {
        const response = await fetch(`${API_URL}/api/categories/admin/hidden`, {
            headers: backendAuthHeaders(req), cache: "no-store", signal: AbortSignal.timeout(15000),
        });
        const payload = await response.json().catch(() => ({ error: "Unable to load hidden styles" }));
        return NextResponse.json(payload, { status: response.status });
    } catch {
        return NextResponse.json({ error: "Unable to load hidden styles" }, { status: 502 });
    }
}

/** Hide or show again. Nothing is erased either way. */
export async function POST(req: NextRequest) {
    if (!isAuthorized(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const body = await req.json().catch(() => null);
    const collection = body?.type === "category" ? "categories" : body?.type === "style" ? "subcategories" : null;
    if (!collection || !Number.isInteger(body.id) || typeof body.visible !== "boolean") {
        return NextResponse.json({ error: "Choose a category or style" }, { status: 400 });
    }
    try {
        const response = await fetch(`${API_URL}/api/${collection}/${body.id}/${body.visible ? "show" : "hide"}`, {
            method: "POST", headers: backendAuthHeaders(req), signal: AbortSignal.timeout(15000),
        });
        const payload = await response.json().catch(() => ({ error: "Unable to save this change" }));
        if (response.ok) revalidatePublicServices();
        return NextResponse.json(payload, { status: response.status });
    } catch {
        return NextResponse.json({ error: "Unable to save this change" }, { status: 502 });
    }
}
