'use client';

import { useState, useRef, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import Image from 'next/image';
import { X, Send, Image as ImageIcon } from 'lucide-react';
import { API_BASE_URL } from '@/lib/config/api';
import { IMAGE_UPLOAD_ACCEPT, normalizeImageForUpload } from '@/lib/utils/imageUpload';

// The greeting covers the lower right corner, where these pages keep their links.
const PAGES_WITHOUT_GREETING = ['/checkout', '/pricing', '/academy'];
// On wide pricing screens the prices are on the right and a photo is on the left, so the chat moves over the photo.
const CHAT_LEFT = 'lg:left-6 lg:right-auto';
// On phones it steps aside while a style's prices are open.
const CHAT_ASIDE = '[[data-prices-open]_&]:max-lg:hidden';
const GREETED_KEY = 'ah-chat-greeted';
const WOMAN = '/chat-braid-woman.webp';

/** True while the Braid Book is on screen, so the greeting never covers its prices or buttons. */
const isReadingBook = () => {
  const book = document.querySelector('.bb3d')?.getBoundingClientRect();
  return !!book && book.top < window.innerHeight && book.bottom > 0;
};

// Private browsing can block storage. The greeting then shows once per page load.
const wasGreeted = () => { try { return sessionStorage.getItem(GREETED_KEY) !== null; } catch { return false; } };
const rememberGreeting = () => { try { sessionStorage.setItem(GREETED_KEY, '1'); } catch {} };

const goldButton = 'flex min-h-[52px] w-full items-center justify-center rounded bg-[#8F5E15] px-6 text-base font-semibold text-white transition-colors hover:bg-[#774d0f] disabled:cursor-not-allowed disabled:opacity-50';

export default function Chatbot() {
  const pathname = usePathname();
  const greetingAllowed = !PAGES_WITHOUT_GREETING.includes(pathname ?? '');
  const side = pathname === '/pricing' ? CHAT_LEFT : '';
  const [isOpen, setIsOpen] = useState(false);
  const [showWelcome, setShowWelcome] = useState(true);
  const [showPrompt, setShowPrompt] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [message, setMessage] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string>('');
  const [sending, setSending] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');
  const [isMounted, setIsMounted] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const hasPlayedGreeting = useRef(false);

  // Ensure component only renders on client
  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Greet each visitor once, for a few seconds, and never on top of the Braid Book.
  useEffect(() => {
    if (!isMounted || isOpen || !greetingAllowed || hasPlayedGreeting.current || wasGreeted()) return;

    const start = Date.now();
    let shownAt = 0;
    const timer = window.setInterval(() => {
      const reading = isReadingBook();
      if (!shownAt) {
        if (reading || Date.now() - start < 4500) return;
        shownAt = Date.now();
        hasPlayedGreeting.current = true;
        rememberGreeting();
        setShowPrompt(true);
      } else if (reading || Date.now() - shownAt > 7000) {
        window.clearInterval(timer);
        setShowPrompt(false);
      }
    }, 250);

    return () => {
      window.clearInterval(timer);
      setShowPrompt(false);
    };
  }, [isOpen, isMounted, greetingAllowed]);

  useEffect(() => {
    if (!isOpen) return;
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setIsOpen(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [isOpen]);

  // Don't render on admin or employee pages (after all hooks)
  if (pathname?.startsWith('/admin') || pathname === '/staff') {
    return null;
  }

  // Don't render anything on server (after all hooks)
  if (!isMounted) {
    return null;
  }

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        const uploadFile = await normalizeImageForUpload(file);
        setPhoto(uploadFile);
        const reader = new FileReader();
        reader.onloadend = () => {
          setPhotoPreview(reader.result as string);
        };
        reader.readAsDataURL(uploadFile);
      } catch (conversionError) {
        setError(conversionError instanceof Error ? conversionError.message : 'Photo conversion failed.');
        e.target.value = '';
      }
    }
  };

  const removePhoto = () => {
    setPhoto(null);
    setPhotoPreview('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!customerName || !customerEmail || !customerPhone || !message) {
      setError('Please fill in all required fields');
      return;
    }

    setSending(true);
    setError('');

    try {
      const formData = new FormData();
      formData.append('customerName', customerName);
      formData.append('customerEmail', customerEmail);
      formData.append('customerPhone', customerPhone);
      formData.append('message', message);
      
      if (photo) {
        formData.append('photo', photo);
      }

      const res = await fetch(`${API_BASE_URL}/api/chat/send`, {
        method: 'POST',
        body: formData,
      });

      if (res.ok) {
        setSuccess(true);
        setCustomerName('');
        setCustomerEmail('');
        setCustomerPhone('');
        setMessage('');
        removePhoto();
        
        // Close after 2 seconds
        setTimeout(() => {
          setSuccess(false);
          setIsOpen(false);
        }, 2000);
      } else {
        const responseBody = await res.json().catch(() => null);
        setError(responseBody?.error || 'Failed to send message. Please try again.');
      }
    } catch (err) {
      setError('An error occurred. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const openChat = () => {
    setIsOpen(true);
    setShowWelcome(true);
    setShowPrompt(false);
  };

  if (!isOpen) {
    return (
      <div className={`fixed bottom-4 right-3 z-50 flex items-center sm:bottom-6 sm:right-6 ${side} ${side && CHAT_ASIDE}`}>
        {showPrompt && greetingAllowed && (
          <div className="chat-greeting relative -mr-4 rounded-l-lg border border-r-0 border-[#c9a366] bg-white shadow-[0_8px_24px_rgba(44,24,16,.14)]">
            <button type="button" onClick={openChat} className="block py-3 pl-5 pr-8 text-left">
              <span className="block text-[15px] font-semibold leading-snug text-[#2c1810]">Questions about your braids?</span>
              <span className="block text-sm leading-snug text-[#6b5143]">Send us a message or a photo.</span>
            </button>
            <button
              type="button"
              onClick={() => setShowPrompt(false)}
              className="absolute -left-3 -top-3 grid h-7 w-7 place-items-center rounded-full border border-[#c9a366] bg-white text-[#6b5143] after:absolute after:-inset-2 hover:bg-[#fbf4e8]"
              aria-label="Close this message"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        <button
          type="button"
          onClick={openChat}
          className="relative h-14 w-14 flex-none rounded-full border-2 border-[#8F5E15] bg-white p-[3px] shadow-[0_6px_20px_rgba(44,24,16,.24)] transition-shadow hover:shadow-[0_8px_26px_rgba(44,24,16,.36)] sm:h-[76px] sm:w-[76px]"
          aria-label="Chat with AH Braiding"
        >
          <Image src={WOMAN} alt="" width={76} height={76} className="h-full w-full rounded-full" />
        </button>
      </div>
    );
  }

  return (
    <div role="dialog" aria-label="Chat with AH Braiding" className={`fixed bottom-3 left-3 right-3 z-50 w-auto sm:bottom-6 sm:left-auto sm:right-6 sm:w-[420px] ${side}`}>
      <div className="overflow-hidden rounded-lg border border-[#c9a366] bg-white shadow-[0_24px_70px_rgba(44,24,16,.28)]">
        {/* Header */}
        <div className="flex items-center gap-4 border-b border-[#c9a366] bg-[#fbf4e8] px-5 py-4 text-[#2c1810]">
          <Image src={WOMAN} alt="" width={76} height={76} className="h-[76px] w-[76px] flex-none rounded-full border-2 border-[#8F5E15] bg-white p-[3px]" />
          <div className="min-w-0 flex-1">
            <h2 className="text-[26px] leading-tight [font-family:var(--font-playfair)]">AH Braiding</h2>
            <p className="mt-0.5 text-[15px] leading-snug text-[#6b5143]">Ask us anything about your braids.</p>
          </div>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="-mr-2 -mt-1 self-start rounded-full p-2.5 text-[#8F5E15] hover:bg-white"
            aria-label="Close chat"
          >
            <X className="h-6 w-6" strokeWidth={1.6} />
          </button>
        </div>

        {/* Content */}
        <div className="max-h-[min(600px,calc(100svh-150px))] overflow-y-auto px-5 pb-5 pt-5">
          {success ? (
            <div className="py-10 text-center">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full border border-[#c9a366] bg-[#fbf4e8]">
                <Send className="h-8 w-8 text-[#8F5E15]" />
              </div>
              <h3 className="mb-2 [font-family:var(--font-playfair)] text-2xl font-medium text-[#2c1810]">
                Message sent
              </h3>
              <p className="text-[#6b5143]">
                We'll get back to you soon.
              </p>
            </div>
          ) : showWelcome ? (
            <div>
              <p className="text-[16px] leading-relaxed text-[#2c1810]">
                Hi! Have a style in mind, or a question about price, length or care? Tell us, and add a photo if you have one.
              </p>
              <p className="mt-3 text-[15px] leading-relaxed text-[#6b5143]">
                Leave your message here and we&apos;ll get back to you as soon as possible.
              </p>
              <button type="button" onClick={() => setShowWelcome(false)} className={`${goldButton} mt-5`}>
                Write a message
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4 py-1">
              {/* Name */}
              <div>
                <label className="mb-2 block text-sm font-semibold text-[#5e4638]">
                  Name *
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full rounded border border-[#d9be93] bg-white px-4 py-3 text-[#2f1b12] transition-colors placeholder:text-[#857063] focus:border-[#8F5E15] focus:outline-none focus:ring-2 focus:ring-[#8F5E15]/25"
                  placeholder="Your full name"
                  maxLength={100}
                  required
                />
              </div>

              {/* Email */}
              <div>
                <label className="mb-2 block text-sm font-semibold text-[#5e4638]">
                  Email *
                </label>
                <input
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  className="w-full rounded border border-[#d9be93] bg-white px-4 py-3 text-[#2f1b12] transition-colors placeholder:text-[#857063] focus:border-[#8F5E15] focus:outline-none focus:ring-2 focus:ring-[#8F5E15]/25"
                  placeholder="your@email.com"
                  maxLength={100}
                  required
                />
              </div>

              {/* Phone */}
              <div>
                <label className="mb-2 block text-sm font-semibold text-[#5e4638]">
                  Phone *
                </label>
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="w-full rounded border border-[#d9be93] bg-white px-4 py-3 text-[#2f1b12] transition-colors placeholder:text-[#857063] focus:border-[#8F5E15] focus:outline-none focus:ring-2 focus:ring-[#8F5E15]/25"
                  placeholder="(123) 456-7890"
                  maxLength={20}
                  required
                />
              </div>

              {/* Message */}
              <div>
                <label className="mb-2 block text-sm font-semibold text-[#5e4638]">
                  Your Message *
                </label>
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full resize-none rounded border border-[#d9be93] bg-white px-4 py-3 text-[#2f1b12] transition-colors placeholder:text-[#857063] focus:border-[#8F5E15] focus:outline-none focus:ring-2 focus:ring-[#8F5E15]/25"
                  rows={4}
                  maxLength={5000}
                  placeholder="Tell us about your question or the style you're looking for..."
                  required
                />
              </div>

              {/* Photo Upload */}
              <div>
                <label className="mb-2 block text-sm font-semibold text-[#5e4638]">
                  Style Photo (Optional)
                </label>
                <p className="mb-3 text-xs text-[#6b5143]">
                  Have a style in mind? Attach a photo for reference.
                </p>
                
                {!photoPreview ? (
                  <div className="rounded border border-dashed border-[#c9a366] bg-[#fbf4e8] p-5 text-center transition-colors hover:border-[#8F5E15]">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept={IMAGE_UPLOAD_ACCEPT}
                      onChange={handlePhotoChange}
                      className="hidden"
                      id="photo-upload"
                    />
                    <label
                      htmlFor="photo-upload"
                      className="cursor-pointer flex flex-col items-center"
                    >
                      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-[#d9be93] bg-white">
                        <ImageIcon className="h-6 w-6 text-[#8F5E15]" />
                      </div>
                      <span className="mb-1 text-sm font-medium text-[#5e4638]">
                        Click to upload a photo
                      </span>
                      <span className="text-xs text-[#6b5143]">
                        PNG, JPG up to 10MB
                      </span>
                    </label>
                  </div>
                ) : (
                  <div className="relative overflow-hidden rounded-xl border border-[#d9be93]">
                    <img
                      src={photoPreview}
                      alt="Style preview"
                      className="w-full h-48 object-cover"
                    />
                    <button
                      type="button"
                      onClick={removePhoto}
                      className="absolute top-3 right-3 bg-red-500 hover:bg-red-600 text-white p-2 rounded-full transition-colors shadow-lg"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>

              {/* Error Message */}
              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                  {error}
                </div>
              )}

              {/* Submit Button */}
              <button
                type="submit"
                disabled={sending}
                className={goldButton}
              >
                {sending ? (
                  <span className="flex items-center justify-center gap-2">
                    <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    Sending...
                  </span>
                ) : (
                  'Send Message'
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
