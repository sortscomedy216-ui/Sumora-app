import React, { useState } from 'react';
import { motion } from 'motion/react';
import { X, Plus, Sparkles, Image as ImageIcon } from 'lucide-react';
import { Pin } from '../types';
import { CATEGORIES } from '../data';

interface AddPinModalProps {
  onClose: () => void;
  onAddPin: (newPin: Pin) => void;
  allCategories?: string[];
}

export default function AddPinModal({ onClose, onAddPin, allCategories = CATEGORIES }: AddPinModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [category, setCategory] = useState(allCategories[1] || 'Spiritual'); // Default to first actual category
  const [tagsInput, setTagsInput] = useState('');
  const [aspectRatio, setAspectRatio] = useState<'aspect-[1/1]' | 'aspect-[3/4]' | 'aspect-[2/3]' | 'aspect-[9/16]'>('aspect-[3/4]');
  const [isGenerating, setIsGenerating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const isValidHttpUrl = (val: string): boolean => {
    try {
      const u = new URL(val);
      return u.protocol === 'https:' || u.protocol === 'http:';
    } catch {
      return false;
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!title.trim() || !imageUrl.trim()) return;
    if (!isValidHttpUrl(imageUrl.trim())) {
      setFormError('Image URL must start with https:// or http://');
      return;
    }

    const tags = tagsInput
      .split(',')
      .map(tag => tag.trim().toLowerCase())
      .filter(tag => tag !== '');

    const newPin: Pin = {
      id: `custom-pin-${Date.now()}`,
      title: title.trim(),
      description: description.trim() || 'No description provided.',
      imageUrl: imageUrl.trim(),
      category,
      aspectRatio,
      likesCount: 1,
      comments: [],
      author: {
        name: 'You (Creator)',
        avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=150&auto=format&fit=crop',
      },
      tags: tags.length ? tags : [category.toLowerCase()]
    };

    onAddPin(newPin);
    onClose();
  };

  // Fun helper to generate a stunning landscape or visual photo from professional seeds
  const generateRandomAestheticInfo = () => {
    setIsGenerating(true);
    setFormError(null);
    const keywords = ['creative', 'spiritual', 'fashion', 'painting', 'minimal', 'universe', 'indian-fusion', 'cyberpunk', 'temple'];
    const randomKeyword = keywords[Math.floor(Math.random() * keywords.length)];
    const randomSeed = Math.floor(Math.random() * 1000);
    
    setTimeout(() => {
      // High-quality aesthetic unsplash link based on random keyword
      setImageUrl(`https://images.unsplash.com/photo-${randomSeed === 0 ? '1618005182384-a83a8bd57fbe' : '1579783902614-a3fb3927b6a5'}?q=80&w=800&auto=format&fit=crop&sig=${randomSeed}`);
      if (!title) {
        setTitle(`Aesthetic Curation of ${randomKeyword.toUpperCase()}`);
      }
      setIsGenerating(false);
    }, 850);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 overflow-y-auto">
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 bg-black/85 backdrop-blur-md"
      />

      {/* Main card box */}
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="relative bg-zinc-900 border border-zinc-805 rounded-3xl w-full max-w-lg p-6 md:p-8 z-10 text-white shadow-2xl overflow-y-auto max-h-[90vh]"
      >
        <div className="flex items-center justify-between mb-6 border-b border-zinc-850 pb-4">
          <h2 className="text-xl font-extrabold flex items-center gap-2">
            <Plus className="w-5 h-5 text-zinc-100 stroke-[3px]" /> Create a New Pin
          </h2>
          <button
            onClick={onClose}
            className="p-1 rounded-full bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-500/30 text-rose-300 text-xs font-medium">
              {formError}
            </div>
          )}

          {/* Title input */}
          <div className="space-y-1">
            <label className="text-xs font-semibold text-zinc-400 font-mono">PIN TITLE *</label>
            <input
              type="text"
              required
              placeholder="e.g., Lord Krishna standing with open arms"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm focus:outline-hidden focus:border-white focus:ring-1 focus:ring-white transition-all text-white"
            />
          </div>

          {/* Description input */}
          <div className="space-y-1">
            <label className="text-xs font-semibold text-zinc-400 font-mono">DESCRIPTION</label>
            <textarea
              placeholder="Tell everyone what your beautiful photo/design is about..."
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm focus:outline-hidden focus:border-white focus:ring-1 focus:ring-white transition-all text-white resize-none"
            />
          </div>

          {/* Custom image URL input */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-zinc-400 font-mono block">IMAGE URL *</label>
            <div className="flex gap-2">
              <input
                type="url"
                required
                placeholder="https://images.unsplash.com/... or picsum.photos/..."
                value={imageUrl}
                onChange={(e) => { setImageUrl(e.target.value); setFormError(null); }}
                className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm focus:outline-hidden focus:border-white focus:ring-1 focus:ring-white transition-all text-white"
              />
              <button
                type="button"
                onClick={generateRandomAestheticInfo}
                disabled={isGenerating}
                className="px-3 rounded-xl bg-purple-700/20 text-purple-400 border border-purple-500/30 font-bold text-xs flex items-center gap-1 hover:bg-purple-700 hover:text-white transition-all cursor-pointer"
                title="Auto-generate an aesthetic image seed URL"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {isGenerating ? 'Curating...' : 'Aesthetic'}
              </button>
            </div>
          </div>

          {/* Image preview box */}
          {imageUrl && isValidHttpUrl(imageUrl.trim()) && (
            <div className="rounded-xl overflow-hidden bg-black/40 h-32 flex items-center justify-center p-2 border border-zinc-800 border-dashed">
              <img
                src={imageUrl}
                alt="Upload preview"
                referrerPolicy="no-referrer"
                onError={() => setFormError('Invalid image URL or cross-origin blocked. Try another HTTPS image link.')}
                className="h-full object-contain rounded-lg"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3.5">
            {/* Category dropdown */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-zinc-400 font-mono">CATEGORY</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-3 text-sm focus:outline-hidden focus:border-white transition-all text-white"
              >
                {allCategories.filter(cat => cat !== 'All').map(cat => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            {/* Sizing aspect ratio selection */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-zinc-400 font-mono">PIN SCALE/HEIGHT</label>
              <select
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value as any)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-3 text-sm focus:outline-hidden focus:border-white transition-all text-white"
              >
                <option value="aspect-[1/1]">Square (1:1)</option>
                <option value="aspect-[3/4]">Compact (3:4)</option>
                <option value="aspect-[2/3]">Classic Tall (2:3)</option>
                <option value="aspect-[9/16]">Ultra Heights (9:16)</option>
              </select>
            </div>
          </div>

          {/* Tags list */}
          <div className="space-y-1">
            <label className="text-xs font-semibold text-zinc-400 font-mono">TAGS (COMMA SEPARATED)</label>
            <input
              type="text"
              placeholder="spiritual, krishna, artwork"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm focus:outline-hidden focus:border-white focus:ring-1 focus:ring-white transition-all text-white"
            />
          </div>

          {/* Form Actions footer */}
          <div className="flex gap-3 justify-end pt-4 border-t border-zinc-850">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-3 rounded-full bg-zinc-850 hover:bg-zinc-800 text-zinc-300 hover:text-white font-bold text-sm transition-all cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!title.trim() || !imageUrl.trim()}
              className="px-6 py-3 rounded-full bg-white hover:bg-zinc-200 disabled:opacity-40 text-black font-black text-sm transition-all shadow-lg cursor-pointer"
            >
              Post Pin
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
