import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Search, X, TrendingUp, Clock, Tag, Image as ImageIcon, Sparkles, Grid, Layers, History, HelpCircle } from 'lucide-react';
import { Pin } from '../types';
import PinCard from './PinCard';
import StableMasonryGrid from './StableMasonryGrid';
import { db, isRealFirebase } from '../firebase';
import { getCloudinaryThumbnailUrl } from '../utils/cloudinary';
import { collection, query, getDocs, where, limit, orderBy } from 'firebase/firestore';

interface SearchTabContentProps {
  pins: Pin[];
  onSelectPin: (pin: Pin) => void;
  savedPinIds: string[];
  onToggleSave: (pinId: string, event?: any) => void;
  userLikes: Record<string, boolean>;
  onToggleLike: (pinId: string, event?: any) => void;
  allCategories: string[];
  setPins: React.Dispatch<React.SetStateAction<Pin[]>>;
}

const TRENDING_SEARCHES = [
  { title: 'Vedic Mandals & Art', query: 'vedic', bg: 'https://images.unsplash.com/photo-1604871000636-074fa5117945?w=200' },
  { title: 'Cyberpunk Tokyo Nights', query: 'cyberpunk', bg: 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=200' },
  { title: 'Aesthetic Spiritual Yoga', query: 'spiritual', bg: 'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?w=200' },
  { title: 'Classic Cars Retro Aesthetic', query: 'retro', bg: 'https://images.unsplash.com/photo-1511919884226-fd3cad34687c?w=200' },
];

const POPULAR_TAGS = ['Spiritual', 'Retro', 'Minimalist', 'Aesthetic', 'Cyberpunk', 'Art', 'Wallpaper', 'Nostalgia', 'Classic'];

export default function SearchTabContent({
  pins,
  onSelectPin,
  savedPinIds,
  onToggleSave,
  userLikes,
  onToggleLike,
  allCategories,
  setPins
}: SearchTabContentProps) {
  const [inputValue, setInputValue] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedFilter, setSelectedFilter] = useState<'All' | 'Photos' | 'Categories' | 'Tags'>('All');
  const [isFocused, setIsFocused] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [searchResults, setSearchResults] = useState<Pin[]>([]);
  const [searching, setSearching] = useState(false);
  const [bannedSearch, setBannedSearch] = useState(false);
  
  // Custom Firestore queries cache to prevent infinite billing/reads
  const searchCacheRef = useRef<Record<string, Pin[]>>({});

  // Maximum items visible in first render, followed by scrolling
  const [visibleCount, setVisibleCount] = useState(8);

  // Dynamically extract actual tags from active pins in the app (excluding dummy ones)
  const activePopularTags = React.useMemo(() => {
    return Array.from(
      new Set(
        pins
          .filter(p => p && p.id && !p.id.startsWith('pin-'))
          .flatMap(pin => pin.tags || [])
          .map(t => t.toLowerCase().trim())
          .filter(t => t.length > 0)
      )
    ).slice(0, 15);
  }, [pins]);

  // Dynamically group pins by category to create real trending/active category cards from real photos only!
  const activeTrendingHubs = React.useMemo(() => {
    const categoryMap: Record<string, Pin> = {};
    pins.forEach(pin => {
      if (pin && pin.id && !pin.id.startsWith('pin-') && pin.category && pin.category !== 'All' && !categoryMap[pin.category]) {
        categoryMap[pin.category] = pin;
      }
    });
    return Object.entries(categoryMap).map(([catName, pin]) => ({
      title: `${catName} Wallpapers`,
      query: catName,
      bg: pin.imageUrl
    })).slice(0, 4);
  }, [pins]);

  // 1. Storage history has been disabled as per user request.
  const saveRecentSearch = (term: string) => {};
  const clearRecentSearches = () => {};
  const deleteRecentSearchItem = (term: string) => {};

  // 2. Debouncer (300ms) with clean tracking
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(inputValue);
    }, 300);

    return () => clearTimeout(timer);
  }, [inputValue]);

  // Reset visibleCount to default when search query or filter changes to avoid heavy rendering
  useEffect(() => {
    setVisibleCount(8);
  }, [debouncedQuery, selectedFilter]);

  // 3. Firestore prefix search & cached query system
  useEffect(() => {
    const executeSearch = async () => {
      const term = debouncedQuery.trim().toLowerCase();
      if (!term) {
        setSearchResults([]);
        return;
      }
      
      const { isSafeWord } = await import('../lib/moderation');
      if (!isSafeWord(term)) {
        setSearchResults([]);
        setSearching(false);
        setBannedSearch(true);
        return;
      } else {
        setBannedSearch(false);
      }

      setSearching(true);
      saveRecentSearch(debouncedQuery);

      // Check results cache first!
      if (searchCacheRef.current[term]) {
        console.log('[Firestore] Query Success (Loaded From Cache Ref)', term);
        applyLocalRelevanceRanker(term, searchCacheRef.current[term]);
        setSearching(false);
        return;
      }

      const fetchWithTimeout = async <T,>(promise: Promise<T>, timeoutMs = 10000): Promise<T> => {
        let timeoutId: any;
        const timeoutPromise = new Promise<never>((_, reject) => {
          timeoutId = setTimeout(() => reject(new Error('timeout')), timeoutMs);
        });
        try {
          const result = await Promise.race([promise, timeoutPromise]);
          clearTimeout(timeoutId);
          return result;
        } catch (err) {
          clearTimeout(timeoutId);
          throw err;
        }
      };

      if (isRealFirebase && db) {
        try {
          console.log('[Feed] Loading Next Page - Firestore Search Query');
          // Let's create smart matching queries for Firestore: matching tag, category, or title limit 20
          // For safety and compatibility with standard composite indexes, query 'posts' collection
          const q = query(
            collection(db, 'posts'),
            limit(40)
          );
          const snap = await fetchWithTimeout(getDocs(q), 10000);
          console.log('[Firestore] Query Success');

          const fetched = snap.docs.map(docSnap => {
            const data = docSnap.data();
            const imageUrl = data.imageUrl || '';
            return {
              id: docSnap.id,
              title: data.title || '',
              description: data.caption || data.description || '',
              imageUrl,
              thumbnailUrl: data.thumbnailUrl || getCloudinaryThumbnailUrl(imageUrl),
              category: data.category || 'All',
              tags: data.tags || [],
              likesCount: data.likesCount || 0,
              comments: data.comments || [],
              author: data.author || {
                name: 'System Admin',
                avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=150&auto=format&fit=crop',
              },
              aspectRatio: data.aspectRatio || 'aspect-[3/4]'
            } as Pin;
          });

          // Mix with global cache to populate sets, prevent missing records
          setPins(prev => {
            const combined = [...fetched, ...prev];
            return combined.filter((p, i, self) => i === self.findIndex((t) => t.id === p.id));
          });

          // Cache current query in Ref
          searchCacheRef.current[term] = fetched;
          applyLocalRelevanceRanker(term, fetched);

        } catch (err) {
          console.error('[Firestore] Query Failed:', err);
          // Fallback to local filtering
          applyLocalRelevanceRanker(term, pins);
        } finally {
          setSearching(false);
        }
      } else {
        // Local only search flow
        applyLocalRelevanceRanker(term, pins);
        setSearching(false);
      }
    };

    executeSearch();
  }, [debouncedQuery]);

  // Handle live filtering when filter is clicked
  useEffect(() => {
    const term = debouncedQuery.trim().toLowerCase();
    if (term) {
      applyLocalRelevanceRanker(term, pins);
    }
  }, [selectedFilter, pins]);

  // 4. Client-side Relevance Ranker & Categorizer
  const applyLocalRelevanceRanker = (searchTerm: string, basePool: Pin[]) => {
    if (!searchTerm) {
      setSearchResults([]);
      return;
    }

    const cleanedSearch = searchTerm.toLowerCase();

    // Score metric matches:
    // 1. Matches exact title term = 10 pts
    // 2. Title starts-with match = 8 pts
    // 3. Category match = 6 pts
    // 4. Tag exact match = 5 pts
    // 5. Tag partial match = 3 pts
    // 6. Generic description matches = 1 pt
    const scored = basePool.map(pin => {
      let score = 0;
      const title = (pin.title || '').toLowerCase();
      const description = (pin.description || '').toLowerCase();
      const category = (pin.category || '').toLowerCase();
      const tags = (pin.tags || []).map(t => t.toLowerCase());

      if (title === cleanedSearch) score += 10;
      else if (title.startsWith(cleanedSearch)) score += 8;
      else if (title.includes(cleanedSearch)) score += 5;

      if (category === cleanedSearch) score += 6;
      else if (category.includes(cleanedSearch)) score += 3;

      tags.forEach(tg => {
        if (tg === cleanedSearch) score += 5;
        else if (tg.includes(cleanedSearch)) score += 2;
      });

      if (description.includes(cleanedSearch)) score += 1;

      return { pin, score };
    });

    // Filter based on selected professional mode
    let filteredResults = scored.filter(item => item.score > 0);

    if (selectedFilter === 'Photos') {
      // Photos filter maps categories related to pictures/art formats, but is generally inclusive or all pins with rich imagery
      filteredResults = filteredResults.filter(item => item.pin.imageUrl !== '');
    } else if (selectedFilter === 'Categories') {
      // Only keep hits that matched category names
      filteredResults = filteredResults.filter(item => 
        (item.pin.category || '').toLowerCase().includes(cleanedSearch)
      );
    } else if (selectedFilter === 'Tags') {
      // Only matches hits with actual tag matching
      filteredResults = filteredResults.filter(item => 
        (item.pin.tags || []).some(t => t.toLowerCase().includes(cleanedSearch))
      );
    }

    // Sort descending by highest relevance match
    const sorted = filteredResults
      .sort((a, b) => b.score - a.score)
      .map(item => item.pin);

    // Filter unique pin item objects
    const uniqueSorted = sorted.filter((v, i, a) => a.findIndex(t => t.id === v.id) === i);

    setSearchResults(uniqueSorted);
  };

  // Infinite Scroll Results handler inside Search layout
  useEffect(() => {
    const handleScroll = () => {
      if (searchResults.length <= visibleCount) return;
      
      const scrollY = window.scrollY;
      const windowHeight = window.innerHeight;
      const docHeight = document.documentElement.scrollHeight;
      
      if (docHeight - windowHeight - scrollY < 250) {
        setVisibleCount(prev => prev + 6);
      }
    };

    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, [searchResults, visibleCount]);

  return (
    <div className="space-y-6 pb-24" id="premium-search-container">
      {/* Search Header Container */}
      <div className="space-y-3">
        <h2 className="text-xl sm:text-2xl font-black text-zinc-100 flex items-center gap-2 tracking-tight">
          <Search className="w-5 h-5 text-purple-500 stroke-[3px]" />
          <span>Search</span>
        </h2>
      </div>

      {/* Input Box with beautiful focus animation, clear icons, and loaders */}
      <div 
        className={`relative flex items-center bg-zinc-900 border rounded-2xl px-5 py-4 transition-all duration-300 ${
          isFocused 
            ? 'border-white ring-1 ring-white shadow-[0_0_20px_rgba(255,255,255,0.05)]' 
            : 'border-zinc-800'
        }`}
      >
        <Search className={`w-5 h-5 mr-3 transition-colors ${isFocused ? 'text-white' : 'text-zinc-500'}`} />
        <input
          type="text"
          placeholder="Type to search (e.g. 'krishna', 'retro', 'vedic', 'cyberpunk')..."
          value={inputValue}
          onFocus={() => setIsFocused(true)}
          onChange={(e) => setInputValue(e.target.value)}
          className="w-full bg-transparent text-sm text-white placeholder-zinc-500 focus:outline-hidden font-medium"
        />

        {searching && (
          <div className="w-4 h-4 rounded-full border border-white/20 border-t-white animate-spin mr-3"></div>
        )}

        {inputValue && (
          <button
            onClick={() => {
              setInputValue('');
              setSearchResults([]);
            }}
            className="p-1.5 rounded-full hover:bg-zinc-850 text-zinc-400 hover:text-white transition-colors"
            title="Clear Search"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Professional Search Filters Pill Interface */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-hidden">
        {(['All', 'Photos', 'Categories', 'Tags'] as const).map(filter => (
          <button
            key={filter}
            onClick={() => {
              setSelectedFilter(filter);
              setVisibleCount(8);
            }}
            className={`px-4 py-2 rounded-full text-xs font-bold transition-all shrink-0 cursor-pointer ${
              selectedFilter === filter
                ? 'bg-white text-zinc-950 scale-102 shadow-lg'
                : 'bg-zinc-900 text-zinc-400 hover:bg-zinc-850 border border-zinc-850/40 hover:text-white'
            }`}
          >
            {filter}
          </button>
        ))}
      </div>

      {/* Interactive suggestions or matching lists depending on input presence */}
      <AnimatePresence mode="wait">
        {!inputValue ? (
          <motion.div
            key="suggestions-viewport"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.25 }}
            className="space-y-6"
          >
            {/* Trending Curated Categories list (renders only if we have active categories/hubs) */}
            {activeTrendingHubs.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-[10.5px] font-bold text-zinc-400 font-mono tracking-widest uppercase flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-emerald-500" /> Dynamic Trending Hubs
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                  {activeTrendingHubs.map(card => (
                    <div
                      key={card.title}
                      onClick={() => setInputValue(card.query)}
                      className="relative h-28 rounded-2xl overflow-hidden cursor-pointer group bg-zinc-900 border border-zinc-800/60 hover:border-zinc-700 transition-all"
                    >
                      <img
                        src={card.bg}
                        alt={card.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover opacity-35 group-hover:opacity-60 group-hover:scale-105 transition-all duration-500"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/10 to-transparent p-3.5 flex flex-col justify-end">
                        <span className="text-[9px] text-purple-500 font-semibold font-mono tracking-wider">TRENDING</span>
                        <h4 className="font-bold text-xs text-zinc-100 leading-tight mt-0.5 group-hover:text-white">
                          {card.title}
                        </h4>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Popular tags selection pills */}
            {activePopularTags.length > 0 ? (
              <div className="space-y-3">
                <h4 className="text-[10px] font-bold text-zinc-400 font-mono tracking-widest uppercase flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-indigo-400" /> Popular Tags
                </h4>
                <div className="flex flex-wrap gap-2">
                  {activePopularTags.map(tag => (
                    <button
                      key={tag}
                      onClick={() => setInputValue(tag)}
                      className="px-4 py-2 hover:scale-105 border border-zinc-850 bg-zinc-90 w-auto hover:bg-zinc-850 hover:border-zinc-700 text-zinc-350 hover:text-zinc-100 rounded-full text-xs font-semibold cursor-pointer transition-all flex items-center gap-1.5"
                    >
                      <span>#</span>
                      <span>{tag}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-zinc-600 font-mono">
                No active tags available. Create posts to populate trending tags suggestions!
              </div>
            )}
          </motion.div>
        ) : (
          <motion.div
            key="results-viewport"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="space-y-4"
          >
            {/* Count Indicator */}
            <div className="flex items-center justify-between text-xs text-zinc-500 font-mono">
              <span>FOUND {searchResults.length} RESULTS</span>
              <span>FILTER: {selectedFilter}</span>
            </div>

            {/* Masonry or Empty State depending on results */}
            {searchResults.length === 0 ? (
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="py-16 text-center bg-zinc-950/40 p-8 border border-zinc-900 rounded-3xl flex flex-col items-center justify-center gap-4"
              >
                <div className="w-16 h-16 rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-650 animate-bounce">
                  <Layers className="w-8 h-8 opacity-40" />
                </div>
                <div className="space-y-1">
                  <h4 className="text-zinc-200 font-extrabold text-sm">No Matching Inspiration Found</h4>
                  <p className="text-zinc-500 text-xs font-mono max-w-sm mx-auto">
                    We couldn't locate any items matching "{inputValue}" with your "{selectedFilter}" filter. Let's try general tags or explore a trending collection.
                  </p>
                </div>
                <button
                  onClick={() => {
                    setInputValue('');
                    setSelectedFilter('All');
                  }}
                  className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 font-semibold rounded-full text-xs cursor-pointer border border-zinc-800"
                >
                  Reset Search
                </button>
              </motion.div>
            ) : (
              <div className="space-y-6">
                {/* Result Cards Grid container */}
                <StableMasonryGrid
                  items={searchResults.slice(0, visibleCount)}
                  renderItem={(pin) => (
                    <PinCard
                      pin={pin}
                      onSelect={onSelectPin}
                      isSavedGlobally={savedPinIds.includes(pin.id)}
                      onToggleSave={onToggleSave}
                      isLikedGlobally={!!userLikes[pin.id]}
                      onToggleLike={onToggleLike}
                    />
                  )}
                />

                {/* Infinite scroll load observer indicator */}
                {searchResults.length > visibleCount && (
                  <div className="py-8 text-center flex flex-col items-center justify-center gap-2">
                    <div className="flex items-center gap-1.5 text-zinc-500 text-[10px] font-mono tracking-widest uppercase animate-pulse">
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-ping"></span>
                      Gathering more search results... ({searchResults.length - visibleCount} remaining)
                    </div>
                  </div>
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
