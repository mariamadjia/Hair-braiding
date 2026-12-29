import { NextRequest, NextResponse } from "next/server";
import { isAuthorized, revalidatePublicServices } from "@/lib/utils/admin-route";

export const runtime = "nodejs";

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

export async function PUT(req: NextRequest, { params }: { params: Promise<{ slug: string; subSlug: string }> }) {
    if (!isAuthorized(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    
    const { slug, subSlug } = await params;
    const updates = await req.json();
    const token = req.headers.get("authorization")?.replace("Bearer ", "");
    
    try {
        // Update the subcategory using the new slug-based endpoint
        const updateResponse = await fetch(`${API_URL}/api/admin/subcategories/${subSlug}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(updates)
        });
        
        if (!updateResponse.ok) {
            const errorData = await updateResponse.json().catch(() => ({}));
            return NextResponse.json({ error: errorData.error || "Failed to update subcategory" }, { status: updateResponse.status });
        }
        
        revalidatePublicServices(slug, subSlug);
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Failed to update subcategory:', error);
        return NextResponse.json({ error: "Failed to update subcategory" }, { status: 500 });
    }
}
