import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Plus, Check, X, Upload, Trash2, ChevronLeft, Hash, AlertCircle, Pencil } from 'lucide-react';
import { Pin, User } from '../types';
import { db, isRealFirebase } from '../firebase';
import { collection, query, limit, getDocs } from 'firebase/firestore';

interface UploadTabProps {
  currentUser: User | null;
  onNavigateTab: (tab: 'home' | 'search' | 'upload' | 'profile') => void;
  onStartUpload: (payload: {
    title: string;
    description: string;
    tags: string[];
    file: File | null;
    previewUrl: string;
    compressedBase64: string;
  }) => void;
}

export default function UploadTab({
  currentUser,
  onNavigateTab,
  onStartUpload
}: UploadTabProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [compressedBase64, setCompressedBase64] = useState<string>('');
  
  // Fields
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  
  // Tags Autocomplete & Suggestions
  const [tagInput, setTagInput] = useState('');
  const [customTags, setCustomTags] = useState<string[]>([]);
  const [backendTags, setBackendTags] = useState<string[]>([]);
  
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Auto-trigger native file dialog on mount
  useEffect(() => {
    if (step === 1 && !previewUrl) {
      const timer = setTimeout(() => {
        triggerBrowse();
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [step, previewUrl]);

  // Clean up object URL when component unmounts or file changes
  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  // Fetch unique tags from existing posts in backend for suggestions
  useEffect(() => {
    const fetchExistingTags = async () => {
      const defaults = [
        'aesthetic', 'spiritual', 'cosmic', 'nature', 'creative', 'travel', 
        'minimalist', 'wallpaper', 'art', 'photography', 'quotes', 'illustration', 
        'fashion', 'architecture', 'design', 'vintage', 'retro', 'bmw', 'cars'
      ];
      try {
        if (isRealFirebase && db) {
          const q = query(collection(db, 'posts'), limit(150));
          const snapshot = await getDocs(q);
          const tagsSet = new Set<string>(defaults);
          snapshot.docs.forEach(doc => {
            const data = doc.data();
            if (Array.isArray(data.tags)) {
              data.tags.forEach((t: string) => {
                if (t && typeof t === 'string' && t.trim().length > 0) {
                  tagsSet.add(t.toLowerCase().trim());
                }
              });
            }
          });
          setBackendTags(Array.from(tagsSet));
        } else {
          setBackendTags(defaults);
        }
      } catch (err) {
        console.warn("Failed to fetch existing tags for suggestions:", err);
        setBackendTags(defaults);
      }
    };
    fetchExistingTags();
  }, []);

  // Handle local file selection (Only 1 image, no videos!)
  const handleFileChange = async (file: File) => {
    setErrorMsg(null);
    if (!file.type.startsWith('image/')) {
      setErrorMsg("Invalid image file. Please choose an image from your gallery.");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg("Image is too large. Please select an image under 10MB to maintain optimal app speed.");
      return;
    }
    
    if (previewUrl && previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(previewUrl);
    }

    setSelectedFile(file);
    setCompressedBase64(''); 

    // Convert to Base64 instantly for rendering to bypass any native WebView/blob: policy restrictions
    const reader = new FileReader();
    reader.onloadend = async () => {
      if (typeof reader.result === 'string') {
        const base64Str = reader.result;
        setPreviewUrl(base64Str);

        // Compress in background eagerly using the safe base64 string
        try {
          const compressed = await compressImageToDataUrl(base64Str, 1200, 0.8);
          if (compressed) {
            setCompressedBase64(compressed);
            setPreviewUrl(compressed); // Update with optimized compressed base64
          }
        } catch (err) {
          console.error("[Eager Compression] failed:", err);
        }
      }
    };
    reader.readAsDataURL(file);

    setStep(2);
  };

  const onFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleFileChange(e.target.files[0]);
    }
  };

  const triggerBrowse = () => {
    fileInputRef.current?.click();
  };

  const handleBackToStep1 = () => {
    if (previewUrl && previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(previewUrl);
    }
    setSelectedFile(null);
    setPreviewUrl(null);
    setCompressedBase64('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setStep(1);
  };

  // Compression helper
  const compressImageToDataUrl = (fileOrBase64: File | Blob | string, maxDimension = 1200, quality = 0.8): Promise<string> => {
    return new Promise((resolve) => {
      let src = '';
      let isBlob = false;
      if (typeof fileOrBase64 === 'string') {
        src = fileOrBase64;
      } else {
        try {
          src = URL.createObjectURL(fileOrBase64);
          isBlob = true;
        } catch {
          resolve('');
          return;
        }
      }

      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;

          if (width > maxDimension || height > maxDimension) {
            if (width > height) {
              height = Math.round((height * maxDimension) / width);
              width = maxDimension;
            } else {
              width = Math.round((width * maxDimension) / height);
              height = maxDimension;
            }
          }

          canvas.width = width;
          canvas.height = height;

          const ctx = canvas.getContext('2d');
          if (!ctx) {
            if (isBlob) URL.revokeObjectURL(src);
            resolve('');
            return;
          }

          ctx.drawImage(img, 0, 0, width, height);
          const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
          if (isBlob) URL.revokeObjectURL(src);
          resolve(compressedDataUrl);
        } catch {
          if (isBlob) URL.revokeObjectURL(src);
          resolve('');
        }
      };
      img.onerror = () => {
        if (isBlob) URL.revokeObjectURL(src);
        resolve('');
      };
      img.src = src;
    });
  };

  // Tag list modifications
  const handleAddTag = (tagText: string) => {
    const formatted = tagText.toLowerCase().trim().replace(/#/g, '');
    if (formatted && !customTags.includes(formatted)) {
      setCustomTags([...customTags, formatted]);
    }
    setTagInput('');
  };

  const handleRemoveTag = (indexToRemove: number) => {
    setCustomTags(customTags.filter((_, idx) => idx !== indexToRemove));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      handleAddTag(tagInput);
    }
  };

  // Matching autocomplete suggestions (shows dynamic tags matching what is being typed)
  const matchingSuggestions = tagInput.trim()
    ? backendTags.filter(t => t.toLowerCase().includes(tagInput.toLowerCase().trim()) && !customTags.includes(t))
    : [];

  // Popular or previously used suggestions when the input is empty (helps users click to add quickly)
  const popularSuggestions = backendTags
    .filter(t => !customTags.includes(t))
    .slice(0, 10);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!currentUser) {
      setErrorMsg("You must be logged in to upload or curate pins.");
      return;
    }

    if (!title.trim() || !previewUrl) {
      setErrorMsg("Please provide a title and confirm your image selection!");
      return;
    }

    const { isSafeWord } = await import('../lib/moderation');
    if (!isSafeWord(title) || !isSafeWord(description) || customTags.some(tag => !isSafeWord(tag))) {
      setErrorMsg("Your post contains inappropriate content and cannot be uploaded.");
      return;
    }

    // Prepare compressed base64 if not already eagerly processed
    let finalBase64 = compressedBase64;
    if (!finalBase64 && selectedFile) {
      finalBase64 = await compressImageToDataUrl(selectedFile, 1200, 0.8);
    }

    // Call background upload handler in App.tsx to avoid component unmount interruptions!
    onStartUpload({
      title: title.trim(),
      description: description.trim(),
      tags: customTags.length > 0 ? customTags : ['aesthetic'],
      file: selectedFile,
      previewUrl: previewUrl,
      compressedBase64: finalBase64
    });

    // Reset fields
    setTitle('');
    setDescription('');
    setCustomTags([]);
    setSelectedFile(null);
  };

  return (
    <div id="upload-tab-root" className="w-full max-w-xl mx-auto py-4 px-2 sm:px-4 text-white">
      <AnimatePresence mode="wait">
        <motion.div
          key={`step-${step}`}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.2 }}
          className="bg-zinc-950/40 border border-zinc-900 p-6 sm:p-8 rounded-[2.25rem] shadow-2xl relative overflow-hidden"
        >
          {/* STEP 1: CHOOSE NATIVE FILE */}
          {step === 1 ? (
            <div className="py-6 text-center space-y-6">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={onFileInputChange}
                className="hidden"
                id="native-gallery-uploader"
              />

              <label
                htmlFor="native-gallery-uploader"
                className="w-20 h-20 bg-zinc-900 border border-zinc-800 rounded-3xl flex items-center justify-center text-zinc-400 mx-auto mb-6 shadow-inner cursor-pointer hover:border-zinc-700 transition-all flex items-center justify-center"
              >
                <Upload className="w-8 h-8 text-zinc-400 animate-pulse" />
              </label>

              <h3 className="text-xl font-extrabold text-white">Select Image</h3>
              <p className="text-xs text-zinc-400 max-w-sm mx-auto leading-relaxed">
                Tap the button below to browse your native device gallery. Only image formats are supported. No videos allowed.
              </p>
              
              <label
                htmlFor="native-gallery-uploader"
                className="inline-block mt-6 px-8 py-3.5 rounded-full bg-white hover:bg-zinc-200 text-black font-black text-xs sm:text-sm transition-all active:scale-95 shadow-md cursor-pointer select-none"
              >
                Choose Photo
              </label>
            </div>
          ) : (
            /* STEP 2: DETAILS FORM */
            <form onSubmit={handleSubmit} className="space-y-6">
              
              {/* Top Bar Navigation */}
              <div className="flex items-center justify-between pb-4 border-b border-zinc-900">
                <button
                  type="button"
                  onClick={handleBackToStep1}
                  className="flex items-center gap-1 text-xs text-zinc-400 hover:text-white transition-all cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Back</span>
                </button>
                <h2 className="text-sm font-extrabold uppercase tracking-widest text-zinc-400">Create Pin</h2>
                <div className="w-12"></div>
              </div>

              {/* Centered Large Rounded Image Preview (Screenshot_20260626-221004) */}
              <div className="relative w-40 h-40 mx-auto rounded-[2.5rem] overflow-hidden shadow-2xl border-4 border-zinc-900 shrink-0">
                <img
                  src={previewUrl || undefined}
                  alt="Pin preview artwork"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                
                {/* Pencil Edit Icon overlay */}
                <button
                  type="button"
                  onClick={handleBackToStep1}
                  className="absolute top-2 right-2 p-2 bg-black/70 hover:bg-black/90 text-white rounded-full transition-all border border-zinc-800/50 shadow-md cursor-pointer"
                  title="Change Image"
                >
                  <Pencil className="w-4 h-4" />
                </button>
              </div>

              {errorMsg && (
                <div className="p-3 bg-red-950/20 border border-red-500/20 text-red-200 text-xs rounded-xl flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">{errorMsg}</p>
                </div>
              )}

              {/* Title (max 100 chars) */}
              <div className="space-y-1.5 text-left">
                <label className="text-xs font-bold text-zinc-400 uppercase tracking-wider block">Title</label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  placeholder="Tell everyone what your Pin is about"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full bg-zinc-900/60 border border-zinc-850 rounded-2xl px-4 py-3.5 text-xs sm:text-sm focus:outline-hidden focus:border-zinc-700 transition-all text-white placeholder-zinc-500"
                />
                <div className="text-right text-[10px] text-zinc-550">
                  {title.length}/100 max characters
                </div>
              </div>

              {/* Description (max 800 chars) */}
              <div className="space-y-1.5 text-left">
                <label className="text-xs font-bold text-zinc-400 uppercase tracking-wider block">Description</label>
                <textarea
                  maxLength={800}
                  placeholder="Describe your Pin"
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full bg-zinc-900/60 border border-zinc-850 rounded-2xl px-4 py-3.5 text-xs sm:text-sm focus:outline-hidden focus:border-zinc-700 transition-all text-white placeholder-zinc-500 resize-none leading-relaxed"
                />
                <div className="text-right text-[10px] text-zinc-550">
                  {description.length}/800 max characters
                </div>
              </div>

              {/* Custom Tags Section */}
              <div className="space-y-3 text-left">
                <div className="flex justify-between items-center">
                  <label className="text-xs font-bold text-zinc-400 uppercase tracking-wider block">Tags</label>
                  {customTags.length < 3 ? (
                    <span className="text-[11px] text-amber-500 font-semibold flex items-center gap-1 bg-amber-500/10 px-2 py-0.5 rounded-md">
                      <AlertCircle className="w-3 h-3" />
                      At least 3 tags required
                    </span>
                  ) : (
                    <span className="text-[11px] text-emerald-400 font-semibold flex items-center gap-1 bg-emerald-400/10 px-2 py-0.5 rounded-md">
                      <Check className="w-3 h-3 stroke-[3px]" />
                      Tags valid ({customTags.length}/10)
                    </span>
                  )}
                </div>
                
                {/* Currently Added Tags */}
                {customTags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mb-2 bg-zinc-950/40 p-2.5 rounded-xl border border-zinc-900">
                    {customTags.map((tag, idx) => (
                      <span
                        key={tag}
                        className="px-2.5 py-1 bg-zinc-900 border border-zinc-800 rounded-lg text-xs font-bold flex items-center gap-1 text-zinc-200"
                      >
                        <Hash className="w-3 h-3 text-zinc-500" />
                        <span>{tag}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveTag(idx)}
                          className="hover:text-purple-400 transition-colors cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5 stroke-[2.5px]" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                {/* Popular / Previously used Suggestions shown statically when tagInput is empty */}
                {!tagInput.trim() && popularSuggestions.length > 0 && (
                  <div className="space-y-1.5 bg-zinc-950/20 p-3 rounded-2xl border border-zinc-900/60 mb-3">
                    <div className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider flex items-center gap-1">
                      <span>Suggested Tags (click to add):</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {popularSuggestions.map(tag => (
                        <button
                          type="button"
                          key={tag}
                          onClick={() => handleAddTag(tag)}
                          className="px-2.5 py-1 bg-zinc-900/50 hover:bg-zinc-900 border border-zinc-850 hover:border-zinc-700 rounded-lg text-[11px] text-zinc-400 font-semibold hover:text-white transition-all cursor-pointer flex items-center gap-1"
                        >
                          <Plus className="w-3 h-3 text-zinc-500" />
                          <span>{tag}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="relative">
                  <input
                    type="text"
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Type custom tag & press Enter or Comma"
                    className="w-full bg-zinc-900/60 border border-zinc-850 rounded-2xl px-4 py-3.5 text-xs sm:text-sm focus:outline-hidden focus:border-zinc-700 transition-all text-white placeholder-zinc-500 animate-none"
                  />
                  
                  {/* Dynamic Autocomplete Suggestions (Dropdown list when typing) */}
                  {tagInput.trim() && (
                    <div className="absolute bottom-full left-0 right-0 z-20 mb-1.5 bg-zinc-950 border border-zinc-850 rounded-2xl p-2.5 max-h-52 overflow-y-auto shadow-2xl flex flex-col-reverse gap-1.5">
                      {/* Manual Entry suggestion option */}
                      <button
                        type="button"
                        onClick={() => handleAddTag(tagInput)}
                        className="px-2.5 py-2 bg-zinc-900/80 hover:bg-zinc-800/80 border border-dashed border-zinc-700 rounded-xl text-xs text-white font-bold transition-all cursor-pointer flex items-center justify-between gap-1 text-left"
                      >
                        <span className="flex items-center gap-1 text-zinc-300">
                          <Plus className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Add custom tag:</span>
                          <span className="text-white font-black">"{tagInput.trim().toLowerCase()}"</span>
                        </span>
                        <span className="text-[10px] text-zinc-500 bg-zinc-950 px-1.5 py-0.5 rounded">Enter ↵</span>
                      </button>

                      {/* Matching suggestions found in backend database */}
                      {matchingSuggestions.length > 0 && (
                        <div className="border-b border-zinc-900 pb-1.5">
                          <div className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider px-2 mb-1">
                            Matching Suggestions
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {matchingSuggestions.map(tag => (
                              <button
                                type="button"
                                key={tag}
                                onClick={() => handleAddTag(tag)}
                                className="px-2.5 py-1 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-lg text-xs text-zinc-300 font-medium hover:text-white transition-all cursor-pointer flex items-center gap-1"
                              >
                                <Plus className="w-3 h-3 text-zinc-500" />
                                <span>{tag}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-4 border-t border-zinc-900 flex justify-between items-center">
                <div className="text-xs">
                  {customTags.length < 3 && (
                    <span className="text-amber-500 font-medium flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5" />
                      Add at least {3 - customTags.length} more tag{3 - customTags.length > 1 ? 's' : ''}
                    </span>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={!title.trim() || customTags.length < 3}
                  className="px-8 py-3.5 rounded-full bg-white text-black hover:bg-zinc-200 disabled:opacity-30 disabled:pointer-events-none font-black text-xs sm:text-sm transition-all active:scale-95 shadow-xl cursor-pointer"
                >
                  Public
                </button>
              </div>

            </form>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
