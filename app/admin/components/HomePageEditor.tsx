"use client";

import { useState, useEffect, useRef, type ComponentProps, type MouseEvent } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { AdminAddPhoto, AdminAlert, AdminButton, AdminDialog, AdminIconButton, AdminLoadError, AdminLoading, AdminMeter, AdminPhoto, AdminSaveBar, AdminSegmented, AdminSwitch, confirmAction, notify } from "@/components/admin/AdminUI";
import { plural } from "@/lib/admin-format";
import { cn } from "@/lib/utils";
import { formatServerTime } from "@/lib/server-time";
import Hero from "@/components/Hero";
import Welcome from "@/components/Welcome";
import Gallery from "@/components/Gallery";
import Footer from "@/components/Footer";
import { API_BASE_URL } from "@/lib/config/api";
import { cleanBraidBook, DEFAULT_BRAID_BOOK, parseBraidBook } from "@/lib/braid-book";
import { BraidBookEditor } from "./BraidBookEditor";
import {
  fetchCategoryDisplayPhotos,
  getDisplayImages,
  saveCategoryFlippingImages,
} from "@/lib/api/categoryDisplayPhotos";
import { IMAGE_UPLOAD_ACCEPT, normalizeImageForUpload } from "@/lib/utils/imageUpload";
import { SortableHandle, SortableList } from "@/components/sortable/SortableList";

interface WelcomeItem {
  type: 'video' | 'image';
  src: string;
  label: string;
  alt: string;
  link: string;
}

interface GalleryCollection {
  id: number;
  title: string;
  images: string[];
  slug: string;
}

interface HeroImage {
  id: number;
  imageUrl: string;
  focalPosition: 'top' | 'center' | 'bottom';
}

const PARTS = [
  { id: "top", label: "Top" },
  { id: "welcome", label: "Welcome" },
  { id: "gallery", label: "Gallery" },
  { id: "book", label: "Braid book" },
  { id: "footer", label: "Footer" },
];

/** The same white button on every part of the preview. */
function EditButton({ children, ...props }: ComponentProps<typeof AdminButton>) {
  return <AdminButton type="button" size="sm" className="whitespace-nowrap font-sans normal-case tracking-normal shadow-md" {...props}><Pencil aria-hidden="true" /><span>{children}</span></AdminButton>;
}

function DeletePhoto(props: ComponentProps<typeof AdminIconButton>) {
  return <AdminIconButton size="sm" danger className="absolute right-1.5 top-1.5 shadow-md" {...props}><Trash2 /></AdminIconButton>;
}

export function HomePageEditor() {
  const scroller = useRef<HTMLDivElement>(null);
  const jumping = useRef(0);
  const [part, setPart] = useState("top");
  const [heroImages, setHeroImages] = useState<HeroImage[]>([]);
  const [heroVideoSrc, setHeroVideoSrc] = useState<string>('');
  const [useHeroVideo, setUseHeroVideo] = useState(false);
  const [heroEditorTab, setHeroEditorTab] = useState<'images' | 'video'>('images');
  const [heroVideoUploading, setHeroVideoUploading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingWelcomeItemIndex, setEditingWelcomeItemIndex] = useState<number | null>(null);
  const [isGalleryEditOpen, setIsGalleryEditOpen] = useState(false);
  const [editingCollectionIndex, setEditingCollectionIndex] = useState<number | null>(null);
  const [galleryCollections, setGalleryCollections] = useState<GalleryCollection[]>([]);
  const [footerVideoSrc, setFooterVideoSrc] = useState('/Footer/IMG_2004.m4v');
  const [isFooterVideoEditOpen, setIsFooterVideoEditOpen] = useState(false);
  const [footerVideoUploading, setFooterVideoUploading] = useState(false);
  const [braidBook, setBraidBook] = useState(DEFAULT_BRAID_BOOK);
  const [savedBraidBook, setSavedBraidBook] = useState(DEFAULT_BRAID_BOOK);
  const [uploadingCollectionImage, setUploadingCollectionImage] = useState(false);
  const [savingWelcomeItem, setSavingWelcomeItem] = useState(false);
  const [savingBraidBook, setSavingBraidBook] = useState(false);
  const [welcomeItems, setWelcomeItems] = useState<WelcomeItem[]>([
    { type: 'video', src: '/welcome/video1.m4v', label: 'Join us Today', alt: 'In-studio bookings', link: '/join-us' },
    { type: 'video', src: '/welcome/video2.m4v', label: 'Book us now', alt: 'Book us now', link: '/services' },
    { type: 'video', src: '/welcome/video4.m4v', label: 'Explore gallery', alt: 'Explore gallery', link: '/gallery' }
  ]);
  const [welcomeItemUploading, setWelcomeItemUploading] = useState(false);
  const [tempWelcomeItemSrc, setTempWelcomeItemSrc] = useState<string>('');
  const [videoTimestamp, setVideoTimestamp] = useState(0);
  const [allCollections, setAllCollections] = useState<GalleryCollection[]>([]);
  const [selectedCollectionIndices, setSelectedCollectionIndices] = useState<number[]>([]);
  const [currentImageIndex, setCurrentImageIndex] = useState<Record<number, number>>({});
  const [loadingCollections, setLoadingCollections] = useState(false);
  const [savingGalleryCollections, setSavingGalleryCollections] = useState(false);
  const [loadErrors, setLoadErrors] = useState<string[]>([]);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [deletingHeroImageId, setDeletingHeroImageId] = useState<number | null>(null);
  const [heroUploadProgress, setHeroUploadProgress] = useState(0);
  const [heroUploadStage, setHeroUploadStage] = useState<'idle' | 'preparing' | 'uploading' | 'processing'>('idle');
  const collectionSnapshotRef = useRef<GalleryCollection[] | null>(null);
  const selectionSnapshotRef = useRef<number[] | null>(null);

  // Helper function to get auth token
  const getAuthToken = () => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('auth_token') || sessionStorage.getItem('auth_token');
    }
    return null;
  };

  const validateVideo = (file: File) => {
    if (file.type !== 'video/mp4' && !file.name.toLowerCase().endsWith('.mp4')) {
      return 'Use an MP4 video so it plays on every phone.';
    }
    if (file.size > 50 * 1024 * 1024) return 'Use a video under 50 MB.';
    return '';
  };

  const validateImage = (file: File) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', ''];
    const isHeicName = /\.(heic|heif)$/i.test(file.name);
    if (!allowed.includes(file.type) && !isHeicName) return 'Use a JPG, PNG, WebP or HEIC photo.';
    if (file.size > 10 * 1024 * 1024) return 'Use a photo under 10 MB.';
    return '';
  };

  const deleteUnusedVideo = async (url: string) => {
    if (!url) return;
    const token = getAuthToken();
    try {
      await fetch(`${API_BASE_URL}/api/upload/welcome-video?path=${encodeURIComponent(url)}`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
    } catch (error) {
      console.error('Failed to clean up unused video:', error);
    }
  };

  // Helper function to convert media URLs to backend URLs
  const resolveMediaUrl = (url?: string | null) => {
    if (!url) return "";

    // Already a full Render URL
    if (url.startsWith("http://") || url.startsWith("https://")) {
      return url;
    }

    // New saved format
    if (url.startsWith("/api/gallery/image/")) {
      return `${API_BASE_URL}${url}`;
    }

    // Old saved format
    if (url.startsWith("/Gallery/uploads/")) {
      const filename = url.split("/").filter(Boolean).pop();

      return filename
        ? `${API_BASE_URL}/api/gallery/image/${encodeURIComponent(filename)}`
        : "";
    }

    // Keep frontend public files unchanged, such as /welcome/video1.m4v
    return url;
  };

  // Show each category's rotating photos, as the homepage does.
  useEffect(() => {
    if (!isGalleryEditOpen) return;
    const interval = setInterval(() => setCurrentImageIndex((previous) => Object.fromEntries(
      allCollections.map(({ images }, index) => [index, images.length > 1 ? ((previous[index] || 0) + 1) % images.length : 0])
    )), 3000);
    return () => clearInterval(interval);
  }, [allCollections, isGalleryEditOpen]);

  const braidBookDirty = braidBook !== savedBraidBook;

  // Lets the menu warn before leaving with unsaved changes.
  useEffect(() => {
    document.documentElement.dataset.homepageDirty = String(braidBookDirty);
    return () => { delete document.documentElement.dataset.homepageDirty; };
  }, [braidBookDirty]);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setLoadErrors([]);
      const results = await Promise.allSettled([
        loadHeroImages(),
        loadGalleryCollections(),
        loadWelcomeItems(),
      ]);
      const labels = ['The top photos', 'The gallery', 'The other homepage settings'];
      setLoadErrors(results.flatMap((result, index) =>
        result.status === 'rejected' ? [`${labels[index]} could not be loaded.`] : []
      ));
      setLoading(false);
    };
    void load();
  }, []);

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!tempWelcomeItemSrc && !collectionSnapshotRef.current && !selectionSnapshotRef.current && !braidBookDirty) return;
      event.preventDefault();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [tempWelcomeItemSrc, editingCollectionIndex, isGalleryEditOpen, braidBookDirty]);

  const loadHeroImages = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/gallery?isHero=true&_=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`Hero request failed (${res.status})`);

      if (res.ok) {
        const data = await res.json();

        if (Array.isArray(data) && data.length > 0) {
          const convertedImages: HeroImage[] = data
            .map((image: any) => {
              const rawUrl = image.imageUrl;

              if (!rawUrl || image.id == null) {
                return null;
              }

              let displayUrl = "";

              if (rawUrl.startsWith("/api/gallery/image/")) {
                displayUrl = `${API_BASE_URL}${rawUrl}`;
              } else if (rawUrl.startsWith("/Gallery/uploads/")) {
                const filename = rawUrl.split("/").filter(Boolean).pop();

                displayUrl = filename
                  ? `${API_BASE_URL}/api/gallery/image/${encodeURIComponent(filename)}`
                  : "";
              } else if (rawUrl.startsWith("/")) {
                displayUrl = `${API_BASE_URL}${rawUrl}`;
              } else {
                displayUrl = rawUrl;
              }

              return displayUrl
                ? {
                    id: image.id,
                    imageUrl: displayUrl,
                    focalPosition: image.focalPosition || 'center',
                  }
                : null;
            })
            .filter((image): image is HeroImage => image !== null);

          setHeroImages(convertedImages);
        } else {
          setHeroImages([]);
        }
      }
    } catch (error) {
      console.error("Failed to load hero images:", error);
      throw error;
    }
  };

  const loadWelcomeItems = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/homepage-settings`);

      if (!res.ok) {
        throw new Error(`Homepage settings request failed (${res.status})`);
      }

      const data = await res.json();
      setLastSavedAt(data.updatedAt || null);

      // Load video settings from the database, not old browser storage.
      setHeroVideoSrc(resolveMediaUrl(data.heroVideoSrc));
      setUseHeroVideo(Boolean(data.useHeroVideo));

      setFooterVideoSrc(
        data.footerVideoSrc
          ? resolveMediaUrl(data.footerVideoSrc)
          : "/Footer/IMG_2004.mov"
      );

      if (data.welcomeItems) {
        const items = JSON.parse(data.welcomeItems);

        if (Array.isArray(items) && items.length > 0) {
          setWelcomeItems(
            items.map((item: WelcomeItem) => ({
              ...item,
              src: resolveMediaUrl(item.src),
            }))
          );
        }
      }

      if (data.braidBookStyles) {
        const saved = parseBraidBook(data.braidBookStyles);
        setBraidBook(saved);
        setSavedBraidBook(saved);
      }
    } catch (error) {
      console.error("Failed to load homepage settings:", error);
      throw error;
    }
  };

  const loadGalleryCollections = async () => {
    try {
      const [categories, settingsRes] = await Promise.all([
        fetchCategoryDisplayPhotos(),
        fetch(`${API_BASE_URL}/api/homepage-settings`),
      ]);

      let featuredIds: number[] = [];
      if (settingsRes.ok) {
        const settings = await settingsRes.json();
        try {
          const parsed = JSON.parse(settings.galleryCollections || '[]');
          if (Array.isArray(parsed)) featuredIds = parsed.map(Number).filter(Number.isFinite);
        } catch {
          featuredIds = [];
        }
      }

      const availableCollections: GalleryCollection[] = categories
        .map((category) => ({
          id: category.id,
          title: category.name,
          slug: category.slug,
          images: getDisplayImages(category),
        }))
        .filter((collection) => collection.images.length > 0);

      const collections = featuredIds.length > 0
        ? featuredIds
            .map((id) => availableCollections.find((collection) => collection.id === id))
            .filter((collection): collection is GalleryCollection => Boolean(collection))
            .slice(0, 4)
        : availableCollections.slice(0, 4);

      setGalleryCollections(collections);
    } catch (error) {
      console.error('Failed to load gallery collections:', error);
      throw error;
    }
  };

  const resolveGalleryCollectionImage = (url?: string) => {
    if (!url) return "";

    if (url.startsWith("http://") || url.startsWith("https://")) {
      return url;
    }

    // Older Render-upload paths need the backend image endpoint.
    if (url.startsWith("/Gallery/uploads/")) {
      const filename = url.split("/").filter(Boolean).pop();

      return filename
        ? `/api/gallery/image/${encodeURIComponent(filename)}`
        : "";
    }

    // /Gallery/... legacy files are now served directly by Vercel.
    // /api/gallery/image/... is rewritten to Render by next.config.ts.
    return url;
  };

  const loadAllCollections = async () => {
    setLoadingCollections(true);

    try {
      const categories = await fetchCategoryDisplayPhotos();

      const collections: GalleryCollection[] = categories
        .map((category) => ({
          id: category.id,
          title: category.name,
          slug: category.slug,
          images: getDisplayImages(category),
        }))
        .filter((collection) => collection.images.length > 0);

      setAllCollections(collections);
      setCurrentImageIndex({});

      const featuredIndices = collections
        .map((collection, index) =>
          galleryCollections.some((featured) => featured.id === collection.id)
            ? index
            : -1
        )
        .filter((index): index is number => index !== -1);

      setSelectedCollectionIndices(featuredIndices);
    } catch (error) {
      console.error("Failed to load all collections:", error);
      setAllCollections([]);
      notify('The categories could not be loaded. Try again.', 'error');
    } finally {
      setLoadingCollections(false);
    }
  };

  const saveHomepageSettings = async (
    nextHeroVideoSrc = heroVideoSrc,
    nextUseHeroVideo = useHeroVideo
  ) => {
    try {
      const portableVideoSrc = nextHeroVideoSrc.startsWith(`${API_BASE_URL}/api/gallery/image/`)
        ? nextHeroVideoSrc.slice(API_BASE_URL.length)
        : nextHeroVideoSrc;
      const token = getAuthToken();
      const headers: HeadersInit = { 'Content-Type': 'application/json' };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const res = await fetch(`${API_BASE_URL}/api/homepage-settings/hero-video`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          heroVideoSrc: portableVideoSrc,
          useHeroVideo: nextUseHeroVideo,
        }),
      });

      if (!res.ok) {
        const payload = await res.json().catch(() => null);
        if (res.status === 401 || res.status === 403) {
          throw new Error('You have been signed out. Sign in again.');
        }
        throw new Error(payload?.error || payload?.message || `The homepage could not be saved (${res.status}). Try again.`);
      }
      const saved = await res.json();
      setLastSavedAt(saved.updatedAt || new Date().toISOString());
      notify('Top of page saved.');
      return true;
    } catch (error) {
      console.error('Failed to save homepage settings:', error);
      notify(error instanceof Error ? error.message : 'The top of the page could not be saved. Try again.', 'error');
      return false;
    }
  };

  const saveFeaturedCollections = async (collections: GalleryCollection[]) => {
    const token = getAuthToken();
    const res = await fetch(`${API_BASE_URL}/api/homepage-settings/gallery-collections`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ galleryCollections: JSON.stringify(collections.map(({ id }) => id)) }),
    });
    if (!res.ok) throw new Error(`Featured gallery save failed (${res.status})`);
    const saved = await res.json();
    setLastSavedAt(saved.updatedAt || new Date().toISOString());
  };

  const saveGalleryCollections = async (collections: GalleryCollection[]) => {
    if (savingGalleryCollections) return false;

    setSavingGalleryCollections(true);

    try {
      await Promise.all(collections.map((collection) =>
        saveCategoryFlippingImages(collection.id, collection.images)
      ));

      setLastSavedAt(new Date().toISOString());
      notify('Gallery photos saved.');
      return true;
    } catch (error) {
      console.error('Failed to save gallery collections:', error);
      notify('The gallery photos could not be saved. Try again.', 'error');
      return false;
    } finally {
      setSavingGalleryCollections(false);
    }
  };

  const handleImageUpload = async (files: FileList) => {
    const file = files[0];
    if (!file) return;

    // Check if maximum limit of 5 images is reached
    if (heroImages.length >= 5) {
      notify('You can have 5 photos at most. Delete one first.', 'error');
      return;
    }

    // Validate file type
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/heic', 'image/heif', ''];
    if (!allowedTypes.includes(file.type) && !/\.(heic|heif)$/i.test(file.name)) {
      notify('Use a JPG, PNG, WebP or HEIC photo.', 'error');
      return;
    }

    // Validate file size (10MB max)
    const maxSize = 10 * 1024 * 1024; // 10MB
    if (file.size > maxSize) {
      notify('Use a photo under 10 MB.', 'error');
      return;
    }

    setUploading(true);
    setHeroUploadStage('preparing');
    setHeroUploadProgress(0);
    let uploadFile: File;
    try {
      uploadFile = await normalizeImageForUpload(file);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'This HEIC photo could not be read. Try a JPG.', 'error');
      setUploading(false);
      return;
    }
    const formData = new FormData();
    formData.append('file', uploadFile);
    formData.append('title', uploadFile.name);
    formData.append('isHero', 'true');

    try {
      const token = getAuthToken();
      const headers: HeadersInit = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      // Upload directly to backend for faster performance
      const uploaded = await new Promise<any>((resolve, reject) => {
        const request = new XMLHttpRequest();
        let stallTimer: ReturnType<typeof setTimeout>;
        const resetStallTimer = () => {
          clearTimeout(stallTimer);
          stallTimer = setTimeout(() => {
            request.abort();
            reject(new Error('The upload stopped. Check your connection and try again.'));
          }, 30_000);
        };
        const finish = () => clearTimeout(stallTimer);
        // Admin authentication is an HttpOnly cookie scoped to this site, so
        // uploads must use the same-origin proxy to carry that session.
        request.open('POST', `${API_BASE_URL}/api/gallery/upload`);
        request.withCredentials = true;
        request.timeout = 120_000;
        if (token) request.setRequestHeader('Authorization', `Bearer ${token}`);
        request.upload.onprogress = (event) => {
          resetStallTimer();
          setHeroUploadStage('uploading');
          if (event.lengthComputable) setHeroUploadProgress(Math.round((event.loaded / event.total) * 100));
        };
        request.upload.onload = () => {
          resetStallTimer();
          setHeroUploadStage('processing');
        };
        request.onload = () => {
          finish();
          if (request.status >= 200 && request.status < 300) {
            try { resolve(JSON.parse(request.responseText)); }
            catch { reject(new Error('The photo could not be uploaded. Try again.')); }
          } else {
            try {
              const payload = JSON.parse(request.responseText);
              reject(new Error(payload.error || payload.message || `The photo could not be uploaded (${request.status}). Try again.`));
            } catch { reject(new Error(`The photo could not be uploaded (${request.status}). Try again.`)); }
          }
        };
        request.onerror = () => { finish(); reject(new Error('The photo could not be uploaded. Check your connection and try again.')); };
        request.ontimeout = () => { finish(); reject(new Error('The upload took too long. Check your connection and try again.')); };
        resetStallTimer();
        request.send(formData);
      });

      if (uploaded?.id && uploaded?.imageUrl) {
        const nextImage = { id: uploaded.id, imageUrl: resolveMediaUrl(uploaded.imageUrl), focalPosition: 'center' as const };
        setHeroImages((images) => [...images, nextImage]);
        notify('Photo added. It is on your homepage now.');
      } else {
        throw new Error('The photo could not be uploaded. Try again.');
      }
    } catch (error) {
      console.error('Failed to upload image:', error);
      notify(error instanceof Error ? error.message : 'The photo could not be uploaded. Try again.', 'error');
    } finally {
      setUploading(false);
      setHeroUploadStage('idle');
      setHeroUploadProgress(0);
    }
  };

  const handleGalleryImageUpload = async (files: FileList, collectionIndex: number) => {
    const file = files[0];
    if (!file) return;
    const validationError = validateImage(file);
    if (validationError) {
      notify(validationError, 'error');
      return;
    }

    setUploadingCollectionImage(true);
    try {
      const uploadFile = await normalizeImageForUpload(file);
      const formData = new FormData();
      formData.append('file', uploadFile);
      const token = getAuthToken();
      const headers: HeadersInit = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const res = await fetch(`${API_BASE_URL}/api/gallery/upload`, {
        method: 'POST',
        headers,
        body: formData,
      });

      if (res.ok) {
        const data = await res.json();
        const imageUrl = data.url || data.path || data.imageUrl;

        // Add the new image to the collection
        setGalleryCollections((collections) => collections.map((collection, index) =>
          index === collectionIndex
            ? { ...collection, images: [...collection.images, imageUrl] }
            : collection
        ));
        notify('Photo added. Save to put it on your homepage.');
      } else {
        const error = await res.json().catch(() => ({ error: 'Upload failed' }));
        notify(error.error || 'The photo could not be uploaded. Try again.', 'error');
      }
    } catch (error) {
      console.error('Upload failed:', error);
      notify('The photo could not be uploaded. Try again.', 'error');
    } finally {
      setUploadingCollectionImage(false);
    }
  };

  const handleFooterVideoUpload = async (files: FileList) => {
    const file = files[0];

    if (!file) return;
    const validationError = validateVideo(file);
    if (validationError) {
      notify(validationError, 'error');
      return;
    }

    setFooterVideoUploading(true);

    const formData = new FormData();
    formData.append("file", file);

    let uploadedVideoPath = '';
    try {
      const token = getAuthToken();

      const uploadHeaders: HeadersInit = {};

      if (token) {
        uploadHeaders["Authorization"] = `Bearer ${token}`;
      }

      // Direct upload to Render — avoids Vercel's 413 file-size limit.
      const uploadRes = await fetch(
        `${API_BASE_URL}/api/upload/welcome-video`,
        {
          method: "POST",
          headers: uploadHeaders,
          body: formData,
        }
      );

      if (!uploadRes.ok) {
        const message = await uploadRes.text();
        throw new Error(message || "The footer video could not be uploaded. Try again.");
      }

      const uploadData = await uploadRes.json();

      const savedVideoPath =
        uploadData.url || uploadData.path || uploadData.videoPath;

      if (!savedVideoPath) {
        throw new Error("No video URL was returned from the upload.");
      }
      uploadedVideoPath = savedVideoPath;

      const resolvedVideoUrl = resolveMediaUrl(savedVideoPath);

      const saveRes = await fetch(
        `${API_BASE_URL}/api/homepage-settings/footer-video`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            footerVideoSrc: savedVideoPath,
          }),
        }
      );

      if (!saveRes.ok) {
        const message = await saveRes.text();
        throw new Error(
          message || "The footer video could not be saved. Try again."
        );
      }

      setFooterVideoSrc(resolvedVideoUrl);

      notify('Footer video saved.');
    } catch (error) {
      console.error("Footer video upload failed:", error);

      if (uploadedVideoPath) await deleteUnusedVideo(uploadedVideoPath);

      notify(
        error instanceof Error
          ? error.message
          : "The footer video could not be uploaded. Try again.", 'error');
    } finally {
      setFooterVideoUploading(false);
    }
  };

  const handleWelcomeItemUpload = async (files: FileList, index: number) => {
    const file = files[0];
    if (!file) return;
    const validationError = validateVideo(file);
    if (validationError) {
      notify(validationError, 'error');
      return;
    }

    setWelcomeItemUploading(true);
    const formData = new FormData();
    formData.append('file', file);
    formData.append('index', String(index));

    try {
      const token = getAuthToken();
      const headers: HeadersInit = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      // Upload directly to backend to bypass Vercel 4.5MB limit
      const res = await fetch(`${API_BASE_URL}/api/upload/welcome-video`, {
        method: 'POST',
        headers,
        body: formData,
      });

      if (res.ok) {
        const data = await res.json();

        const rawVideoUrl = data.url || data.path || data.videoPath;
        const resolvedVideoUrl = resolveMediaUrl(rawVideoUrl);

        if (!resolvedVideoUrl) {
          throw new Error("No usable video URL returned from upload");
        }

        setTempWelcomeItemSrc(resolvedVideoUrl);
        setVideoTimestamp(Date.now());
      } else {
        throw new Error(`Upload failed: ${res.status}`);
      }
    } catch (error) {
      console.error('Upload failed:', error);
      notify('The video could not be uploaded. Try again.', 'error');
    } finally {
      setWelcomeItemUploading(false);
    }
  };

  const handleHeroVideoUpload = async (files: FileList) => {
    const file = files[0];
    if (!file) return;
    const validationError = validateVideo(file);
    if (validationError) {
      notify(validationError, 'error');
      return;
    }

    setHeroVideoUploading(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const token = getAuthToken();
      const headers: HeadersInit = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      // Upload directly to backend to bypass Vercel 4.5MB limit
      const res = await fetch(`${API_BASE_URL}/api/upload/welcome-video`, {
        method: 'POST',
        headers,
        body: formData,
      });

      if (res.ok) {
        const data = await res.json();
        const videoUrl = data.url || data.path || data.videoPath;

        const resolvedVideoUrl = resolveMediaUrl(videoUrl);

        if (!resolvedVideoUrl) {
          throw new Error("No usable video URL returned from upload");
        }

        setHeroVideoSrc(resolvedVideoUrl);
        setUseHeroVideo(false);

        const saved = await saveHomepageSettings(videoUrl, false);
        if (!saved) {
          await deleteUnusedVideo(videoUrl);
          setHeroVideoSrc('');
          setUseHeroVideo(false);
        }
      } else {
        throw new Error(`Upload failed: ${res.status}`);
      }
    } catch (error) {
      console.error('Upload failed:', error);
      notify('The video could not be uploaded. Try again.', 'error');
    } finally {
      setHeroVideoUploading(false);
    }
  };

  const handleDeleteImage = async (image: HeroImage) => {
    if (deletingHeroImageId !== null) return;
    const agreed = await confirmAction({ title: 'Delete this photo?', description: 'It is removed from the homepage and from any service or gallery that uses it. This can’t be undone.', confirmLabel: 'Delete photo', danger: true });
    if (!agreed) return;
    const imageId = image.id;
    setDeletingHeroImageId(imageId);

    try {
      const token = getAuthToken();

      const headers: HeadersInit = {};

      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }

      const res = await fetch(`${API_BASE_URL}/api/gallery/${imageId}`, {
        method: "DELETE",
        headers,
      });

      if (!res.ok) {
        const message = await res.text();
        throw new Error(message || "Failed to delete Hero image");
      }

      setHeroImages((images) => images.filter(({ id }) => id !== imageId));
      notify('Photo deleted.');
    } catch (error) {
      console.error("Failed to delete Hero image:", error);
      notify(error instanceof Error ? error.message : 'The photo could not be deleted. Try again.', 'error');
    } finally {
      setDeletingHeroImageId(null);
    }
  };

  const reorderHeroImages = async (nextImages: HeroImage[]) => {
    const previousImages = heroImages;
    setHeroImages(nextImages);
    

    try {
      const token = getAuthToken();
      const response = await fetch(`${API_BASE_URL}/api/gallery/reorder`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: 'include',
        body: JSON.stringify(nextImages.map(({ id }) => id)),
      });

      if (!response.ok) {
        throw new Error(`The new order could not be saved (${response.status}).`);
      }

      notify('Order saved.');
    } catch (error) {
      setHeroImages(previousImages);
      notify(error instanceof Error
        ? `${error.message} The old order is back.`
        : 'The new order could not be saved, so the old order is back.', 'error');
    }
  };

  const updateHeroFocalPosition = async (
    image: HeroImage,
    focalPosition: HeroImage['focalPosition']
  ) => {
    const previousPosition = image.focalPosition;
    setHeroImages((images) => images.map((item) =>
      item.id === image.id ? { ...item, focalPosition } : item
    ));

    try {
      const token = getAuthToken();
      const headers: HeadersInit = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const response = await fetch(`${API_BASE_URL}/api/gallery/${image.id}`, {
        method: 'PUT',
        credentials: 'include',
        headers,
        body: JSON.stringify({ focalPosition }),
      });
      if (!response.ok) throw new Error(`The photo position could not be saved (${response.status}). Try again.`);
      const savedImage = await response.json();
      if (savedImage.focalPosition !== focalPosition) {
        throw new Error('The photo position could not be saved. Try again.');
      }
      notify('Photo position saved.');
    } catch (error) {
      setHeroImages((images) => images.map((item) =>
        item.id === image.id ? { ...item, focalPosition: previousPosition } : item
      ));
      notify(error instanceof Error ? error.message : 'The photo position could not be saved. Try again.', 'error');
    }
  };

  const saveBraidBookStyles = async () => {
    if (braidBook.styles.some((style) => !style.name.trim())) {
      notify('Every style in the braid book needs a name.', 'error');
      return;
    }
    setSavingBraidBook(true);
    try {
      const token = getAuthToken();
      const response = await fetch(`${API_BASE_URL}/api/homepage-settings/braid-book`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ braidBookStyles: JSON.stringify(cleanBraidBook(braidBook)) }),
      });
      if (!response.ok) throw new Error(`Braid Book save failed (${response.status})`);
      const saved = await response.json();
      setSavedBraidBook(braidBook);
      setLastSavedAt(saved.updatedAt || new Date().toISOString());
      notify('Braid book saved.');
    } catch (error) {
      console.error('Failed to save Braid Book:', error);
      notify('The braid book could not be saved. Try again.', 'error');
    } finally {
      setSavingBraidBook(false);
    }
  };

  const uploadBraidBookImage = async (styleId: number, file: File) => {
    
    try {
      const uploadFile = await normalizeImageForUpload(file);
      const body = new FormData();
      body.append('file', uploadFile);
      const token = getAuthToken();
      body.append('title', `Braid Book style ${styleId}`);
      body.append('altText', `Braid Book style ${styleId}`);
      const response = await fetch(`${API_BASE_URL}/api/gallery/upload`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body,
      });
      if (!response.ok) throw new Error(`Image upload failed (${response.status})`);
      const uploaded = await response.json();
      const imageUrl = uploaded.imageUrl || uploaded.url;
      setBraidBook((book) => ({
        ...book,
        styles: book.styles.map((style) => (style.id === styleId ? { ...style, image: imageUrl } : style)),
      }));
      notify('Photo added. Save the braid book to put it on your homepage.');
    } catch (error) {
      console.error('Failed to upload Braid Book image:', error);
      notify('The photo could not be uploaded. Try again.', 'error');
    }
  };

  const closeWelcomeItem = () => {
    void deleteUnusedVideo(tempWelcomeItemSrc);
    setEditingWelcomeItemIndex(null);
    setTempWelcomeItemSrc('');
  };

  const saveWelcomeItem = async () => {
    if (editingWelcomeItemIndex === null || !tempWelcomeItemSrc) return;
    const newItems = welcomeItems.map((item, index) => index === editingWelcomeItemIndex ? { ...item, src: tempWelcomeItemSrc } : item);
    setSavingWelcomeItem(true);
    try {
      const token = getAuthToken();
      const response = await fetch(`${API_BASE_URL}/api/homepage-settings/welcome-items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ welcomeItems: JSON.stringify(newItems) }),
      });
      if (!response.ok) throw new Error(`Welcome items save failed (${response.status})`);
      const saved = await response.json();
      setWelcomeItems(newItems);
      setLastSavedAt(saved.updatedAt || new Date().toISOString());
      notify('Video saved.');
      setEditingWelcomeItemIndex(null);
      setTempWelcomeItemSrc('');
    } catch (error) {
      console.error('Failed to save welcome items:', error);
      notify('The video could not be saved. Try again.', 'error');
    } finally {
      setSavingWelcomeItem(false);
    }
  };

  const closeCollection = () => {
    if (collectionSnapshotRef.current) setGalleryCollections(collectionSnapshotRef.current);
    collectionSnapshotRef.current = null;
    setEditingCollectionIndex(null);
  };

  const saveCollection = async () => {
    if (!(await saveGalleryCollections(galleryCollections))) return;
    setEditingCollectionIndex(null);
    collectionSnapshotRef.current = null;
    void loadGalleryCollections();
    void loadAllCollections();
  };

  const openSelection = async () => {
    await loadAllCollections();
    selectionSnapshotRef.current = [...selectedCollectionIndices];
    setIsGalleryEditOpen(true);
  };

  const closeSelection = () => {
    if (selectionSnapshotRef.current) setSelectedCollectionIndices(selectionSnapshotRef.current);
    selectionSnapshotRef.current = null;
    setIsGalleryEditOpen(false);
  };

  const saveSelection = async () => {
    const selectedCollections = selectedCollectionIndices.map((index) => allCollections[index]);
    setGalleryCollections(selectedCollections);
    if (!(await saveGalleryCollections(selectedCollections))) return;
    try {
      await saveFeaturedCollections(selectedCollections);
    } catch (error) {
      console.error('Failed to save featured gallery selection:', error);
      notify('The photos were saved, but your choice of categories was not. Try again.', 'error');
      return;
    }
    setIsGalleryEditOpen(false);
    selectionSnapshotRef.current = null;
    void loadGalleryCollections();
    void loadAllCollections();
  };

  const setHeroVideo = async (nextSrc: string, nextUse: boolean) => {
    const previousSrc = heroVideoSrc, previousUse = useHeroVideo;
    setHeroVideoSrc(nextSrc);
    setUseHeroVideo(nextUse);
    if (await saveHomepageSettings(nextSrc, nextUse)) return;
    setHeroVideoSrc(previousSrc);
    setUseHeroVideo(previousUse);
  };

  const removeHeroVideo = async () => {
    if (await confirmAction({ title: 'Remove this video?', description: 'The homepage will show your photos instead.', confirmLabel: 'Remove video', danger: true })) await setHeroVideo('', false);
  };

  const partElements = () => Array.from(scroller.current?.querySelectorAll<HTMLElement>("[data-part]") ?? []);
  const goToPart = (id: string) => {
    const target = partElements().find((element) => element.dataset.part === id);
    if (!target) return;
    jumping.current = Date.now() + 900;
    setPart(id);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    scroller.current?.scrollTo({ top: target.offsetTop, behavior: calm ? "auto" : "smooth" });
  };
  // Marks the shortcut of the part on screen. A click marks its own while the page moves there.
  const showPart = () => {
    const box = scroller.current;
    if (!box || Date.now() < jumping.current) return;
    const atEnd = box.scrollTop + box.clientHeight >= box.scrollHeight - 2;
    const seen = partElements().filter((element) => element.offsetTop <= box.scrollTop + box.clientHeight / 3);
    setPart(atEnd ? "footer" : seen.at(-1)?.dataset.part ?? "top");
  };
  // The preview is the real homepage, so its links must not lead out of the admin.
  const keepInAdmin = (event: MouseEvent) => {
    const target = event.target as HTMLElement;
    if (target.closest('a') && !target.closest('button')) event.preventDefault();
  };

  if (loading) return <AdminLoading label="Loading homepage…" />;

  const editedWelcomeItem = editingWelcomeItemIndex === null ? undefined : welcomeItems[editingWelcomeItemIndex];
  const editedCollection = editingCollectionIndex === null ? undefined : galleryCollections[editingCollectionIndex];
  const welcomePreview = tempWelcomeItemSrc || editedWelcomeItem?.src;
  const VIDEO = "video/mp4,.mp4";

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center gap-4 border-b border-line bg-surface px-2 sm:px-5 lg:px-6">
        <nav aria-label="Parts of the homepage" className="flex min-w-0 gap-1 overflow-x-auto py-1.5 [scrollbar-width:none]">
          {PARTS.map(({ id, label }) => <button key={id} type="button" aria-current={part === id ? "true" : undefined} onClick={() => goToPart(id)} className={cn("min-h-11 shrink-0 rounded-md px-3 lg:min-h-9", part === id ? "bg-fill font-medium text-ink" : "text-soft hover:text-ink")}>{label}</button>)}
        </nav>
        {lastSavedAt && <p className="ml-auto shrink-0 text-xs text-faint max-md:hidden">Last saved {formatServerTime(lastSavedAt)}</p>}
      </div>
      {loadErrors.length > 0 && <div className="shrink-0 p-3"><AdminLoadError onRetry={() => window.location.reload()}>{loadErrors.join(' ')}</AdminLoadError></div>}

      {/* These are the real parts of the homepage, each with its edit buttons on top. */}
      <div ref={scroller} onScroll={showPart} onClickCapture={keepInAdmin} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain bg-[#F6F5F1]">
        <div data-part="top">
          <Hero videoSrc={heroVideoSrc} useVideo={useHeroVideo} previewImages={heroImages} editButton={<EditButton onClick={() => { setHeroEditorTab(useHeroVideo ? 'video' : 'images'); setIsEditModalOpen(true); }}>{useHeroVideo ? "Edit video" : "Edit photos"}</EditButton>} />
        </div>
        <div data-part="welcome">
          <Welcome items={welcomeItems} editButton={(index: number) => <EditButton aria-label={`Change video: ${welcomeItems[index].label}`} onClick={() => { setEditingWelcomeItemIndex(index); setTempWelcomeItemSrc(''); setVideoTimestamp(Date.now()); }}>Change<span className="lg:max-xl:hidden"> video</span></EditButton>} />
        </div>
        <div data-part="gallery">
          <Gallery
            previewCollections={galleryCollections}
            interactive={false}
            actions={<EditButton loading={loadingCollections} onClick={() => void openSelection()}>Choose categories</EditButton>}
            editButton={(index: number) => galleryCollections[index] && <EditButton aria-label={`Edit photos: ${galleryCollections[index].title}`} onClick={() => { collectionSnapshotRef.current = structuredClone(galleryCollections); setEditingCollectionIndex(index); }}>Edit<span className="max-[359px]:hidden"> photos</span></EditButton>}
          />
        </div>
        <div data-part="book" className="border-y border-line bg-surface p-4">
          <BraidBookEditor content={braidBook} onChange={setBraidBook} onImageFile={(id, file) => void uploadBraidBookImage(id, file)} />
        </div>
        <div data-part="footer">
          <Footer videoSrc={footerVideoSrc} editButton={<EditButton aria-label="Change footer video" onClick={() => setIsFooterVideoEditOpen(true)}>Change video</EditButton>} />
        </div>
      </div>

      {braidBookDirty && <AdminSaveBar className="shrink-0" saving={savingBraidBook} onSave={() => void saveBraidBookStyles()} onDiscard={() => setBraidBook(savedBraidBook)} discardLabel="Undo" saveLabel="Save" status="Unsaved braid book changes" />}

      {isEditModalOpen && <AdminDialog size="lg" title={heroEditorTab === "video" ? "Top video" : "Top photos"} description="Changes here go live right away." busy={uploading || heroVideoUploading} onClose={() => setIsEditModalOpen(false)} bodyClassName="space-y-5" footer={<AdminButton variant="primary" disabled={uploading || heroVideoUploading} onClick={() => setIsEditModalOpen(false)}>Done</AdminButton>}>
        <AdminSegmented className="flex" label="Photos or video" value={heroEditorTab} onChange={setHeroEditorTab} options={[{ value: 'images', label: 'Photos' }, { value: 'video', label: 'Video' }]} />
        {heroEditorTab === 'video' ? <>
          {heroVideoSrc && <>
            <div className="flex items-center justify-between gap-4"><div><h3 className="font-medium">Show the video</h3><p className="text-soft">Off: the homepage shows your photos.</p></div><AdminSwitch label="Show the video instead of photos" checked={useHeroVideo} onChange={(next) => void setHeroVideo(heroVideoSrc, next)} /></div>
            <video key={heroVideoSrc} src={heroVideoSrc} controls className="max-h-96 w-full rounded-md bg-black object-contain" />
          </>}
          <div className="flex flex-wrap items-center gap-3">
            <AdminAddPhoto label={heroVideoSrc ? "Replace video" : "Add video"} accept={VIDEO} busy={heroVideoUploading} onFiles={(files) => void handleHeroVideoUpload(files)} className="h-16 w-full sm:w-56" />
            {heroVideoSrc && <AdminButton variant="danger" disabled={heroVideoUploading} onClick={() => void removeHeroVideo()}>Remove video</AdminButton>}
          </div>
          <p className="admin-helper">MP4, up to 50 MB.</p>
        </> : <>
          {useHeroVideo && <AdminAlert>The homepage is showing the video. Turn it off to show these photos.</AdminAlert>}
          <p className="text-soft">{plural(heroImages.length, "photo")} of 5. Tall photos work best, 800 by 1000 pixels or larger.{heroImages.length > 1 && " Drag to change the order."}</p>
          <SortableList items={heroImages} getId={image => image.id} getLabel={() => "Photo"} onReorder={reorderHeroImages} strategy="grid" disabled={uploading || deletingHeroImageId !== null} ariaLabel="Photo order" className="grid grid-cols-2 gap-3 sm:grid-cols-3" itemClassName="relative">
            {(image, index) => <>
              <div className="relative">
                <AdminPhoto src={image.imageUrl} alt={`photo ${index + 1}`} className={`aspect-[4/5] h-auto w-full ${{ top: "[&>img]:object-top", center: "[&>img]:object-center", bottom: "[&>img]:object-bottom" }[image.focalPosition]}`}><DeletePhoto label={`Delete photo ${index + 1}`} disabled={deletingHeroImageId !== null} onClick={() => void handleDeleteImage(image)} /></AdminPhoto>
                <SortableHandle className="absolute left-1 top-1 z-10 flex size-9 items-center justify-center rounded-md bg-surface" />
              </div>
              <p className="admin-helper">Keep in view</p>
              <select aria-label={`Part of photo ${index + 1} to keep in view`} value={image.focalPosition} onChange={(event) => void updateHeroFocalPosition(image, event.target.value as HeroImage['focalPosition'])} className="admin-input mt-1">
                <option value="top">Top</option>
                <option value="center">Middle</option>
                <option value="bottom">Bottom</option>
              </select>
            </>}
          </SortableList>
          {uploading ? <AdminMeter label={heroUploadStage === 'preparing' ? "Preparing photo…" : heroUploadStage === 'processing' ? "Finishing…" : "Uploading photo…"} percent={heroUploadStage === 'processing' ? 100 : heroUploadProgress} />
            : heroImages.length < 5 && <AdminAddPhoto accept={IMAGE_UPLOAD_ACCEPT} onFiles={(files) => void handleImageUpload(files)} className="h-20 w-full" />}
        </>}
      </AdminDialog>}

      {editedWelcomeItem && <AdminDialog title={editedWelcomeItem.label || "Welcome video"} description="The video customers see in this part of the homepage." busy={welcomeItemUploading || savingWelcomeItem} onClose={closeWelcomeItem} bodyClassName="space-y-4" footer={<>
        <AdminButton disabled={welcomeItemUploading || savingWelcomeItem} onClick={closeWelcomeItem}>Cancel</AdminButton>
        <AdminButton variant="primary" loading={savingWelcomeItem} disabled={!tempWelcomeItemSrc || welcomeItemUploading} onClick={() => void saveWelcomeItem()}>Save video</AdminButton>
      </>}>
        {welcomePreview && <div className="mx-auto aspect-[3/5] w-full max-w-56 overflow-hidden rounded-md bg-fill">{editedWelcomeItem.type === 'video'
          ? <video key={videoTimestamp} src={`${welcomePreview}?t=${videoTimestamp}`} className="size-full object-cover" autoPlay loop muted playsInline />
          : <img key={videoTimestamp} src={`${welcomePreview}?t=${videoTimestamp}`} alt="Preview" className="size-full object-cover" />}</div>}
        {tempWelcomeItemSrc && <AdminAlert>This is the new video. Save to put it on your homepage.</AdminAlert>}
        <div><AdminAddPhoto label="Choose another video" accept={VIDEO} busy={welcomeItemUploading} onFiles={(files) => void handleWelcomeItemUpload(files, editingWelcomeItemIndex!)} className="h-16 w-full" /><p className="admin-helper">MP4, up to 50 MB.</p></div>
      </AdminDialog>}

      {editedCollection && <AdminDialog size="lg" title={`Photos for ${editedCollection.title}`} description={`${plural(editedCollection.images.length, "photo")}. They take turns on the homepage.`} busy={savingGalleryCollections || uploadingCollectionImage} onClose={closeCollection} footer={<>
        <AdminButton disabled={savingGalleryCollections || uploadingCollectionImage} onClick={closeCollection}>Cancel</AdminButton>
        <AdminButton variant="primary" loading={savingGalleryCollections} disabled={uploadingCollectionImage} onClick={() => void saveCollection()}>Save changes</AdminButton>
      </>}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {editedCollection.images.map((image, imageIndex) => <AdminPhoto key={imageIndex} src={image} alt={`photo ${imageIndex + 1}`} className="aspect-[4/5] h-auto w-full"><DeletePhoto label={`Remove photo ${imageIndex + 1}`} disabled={savingGalleryCollections || uploadingCollectionImage} onClick={() => setGalleryCollections((collections) => collections.map((collection, index) => index === editingCollectionIndex ? { ...collection, images: collection.images.filter((_, current) => current !== imageIndex) } : collection))} /></AdminPhoto>)}
          <AdminAddPhoto accept={IMAGE_UPLOAD_ACCEPT} busy={uploadingCollectionImage} onFiles={(files) => void handleGalleryImageUpload(files, editingCollectionIndex!)} className="aspect-[4/5] h-auto w-full" />
        </div>
      </AdminDialog>}

      {isGalleryEditOpen && <AdminDialog size="lg" title="Choose categories" description={`Choose 4 to show on the homepage. ${selectedCollectionIndices.length} of 4 chosen.`} busy={savingGalleryCollections} onClose={closeSelection} footer={<>
        <AdminButton disabled={savingGalleryCollections} onClick={closeSelection}>Cancel</AdminButton>
        <AdminButton variant="primary" loading={savingGalleryCollections} disabled={selectedCollectionIndices.length !== 4} onClick={() => void saveSelection()}>Save changes</AdminButton>
      </>}>
        {loadingCollections ? <AdminLoading label="Loading categories…" /> : <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {allCollections.map((collection, index) => {
            const place = selectedCollectionIndices.indexOf(index);
            const chosen = place >= 0;
            return <label key={collection.id} className={`relative block overflow-hidden rounded-md border ${chosen ? "border-strong ring-1 ring-strong" : "border-line"} ${!chosen && selectedCollectionIndices.length >= 4 ? "opacity-50" : "cursor-pointer"}`}>
              <span className="block aspect-[4/5] bg-fill"><img src={collection.images[currentImageIndex[index] || 0]} alt="" className="size-full object-cover" /></span>
              <span className="flex items-center gap-2 p-2.5">
                <input type="checkbox" checked={chosen} disabled={!chosen && selectedCollectionIndices.length >= 4} onChange={(event) => setSelectedCollectionIndices(event.target.checked ? [...selectedCollectionIndices, index].slice(0, 4) : selectedCollectionIndices.filter((current) => current !== index))} />
                <span className="min-w-0 flex-1 truncate font-medium">{collection.title}</span>{chosen && <span className="text-soft">{place + 1}</span>}
              </span>
            </label>;
          })}
        </div>}
      </AdminDialog>}

      {isFooterVideoEditOpen && <AdminDialog title="Footer video" description="A new video goes live right away." busy={footerVideoUploading} onClose={() => setIsFooterVideoEditOpen(false)} bodyClassName="space-y-4" footer={<AdminButton variant="primary" disabled={footerVideoUploading} onClick={() => setIsFooterVideoEditOpen(false)}>Done</AdminButton>}>
        <video src={footerVideoSrc} className="aspect-[6/5] w-full rounded-md bg-fill object-cover" style={{ objectPosition: 'center 30%' }} autoPlay loop muted playsInline />
        <div><AdminAddPhoto label="Replace video" accept={VIDEO} busy={footerVideoUploading} onFiles={(files) => void handleFooterVideoUpload(files)} className="h-16 w-full" /><p className="admin-helper">MP4, up to 50 MB.</p></div>
      </AdminDialog>}
    </div>
  );
}
