import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import CategoryPageTemplate from '@/components/CategoryPageTemplate';
import { getCategorySubcategories } from '@/lib/category-page-data';
import { API_BASE_URL } from '@/lib/config/api';
import { pageMetadata } from '@/lib/site-metadata';
import { serviceName } from '@/lib/service-cards';
import { toProxyUrl } from '@/lib/utils/image';

export const dynamic = 'force-dynamic';

async function getCategoryName(slug: string): Promise<string | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/categories`, { cache: 'no-store' });
    if (!res.ok) return null;
    const data = await res.json();
    const cat = (data.categories ?? []).find((c: { slug: string; name: string }) => c.slug === slug);
    return cat?.name ? serviceName(cat.name) : null;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: { params: Promise<{ categorySlug: string }> }): Promise<Metadata> {
  const { categorySlug } = await params;
  const categoryName = await getCategoryName(categorySlug);
  if (!categoryName) return { title: 'Braiding gallery | AH Braiding' };
  const cleanName = categoryName.replace(/\s+styles?$/i, '').trim();
  const subcategories = await getCategorySubcategories(categorySlug);
  const previewImage = subcategories.flatMap(style => style.images).find(Boolean)
    || subcategories.find(style => style.image)?.image
    || '/social/ah-braiding-cover.jpg';
  return pageMetadata(
    `${cleanName} Gallery`,
    `View ${cleanName} styles created by AH Braiding in San Antonio and find inspiration for your next appointment.`,
    `/${encodeURIComponent(categorySlug)}`,
    toProxyUrl(previewImage),
  );
}

export default async function CategoryPage({
  params,
}: {
  params: Promise<{ categorySlug: string }>;
}) {
  const { categorySlug } = await params;
  const categoryName = await getCategoryName(categorySlug);

  if (!categoryName) {
    notFound();
  }

  const subcategories = await getCategorySubcategories(categorySlug);

  return (
    <CategoryPageTemplate
      categoryName={categoryName}
      categorySlug={categorySlug}
      subcategories={subcategories}
    />
  );
}
