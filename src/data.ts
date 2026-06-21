import { Pin } from './types';

export const INITIAL_PINS: Pin[] = [
  {
    id: 'pin-1',
    title: 'Divine Avatar - Lord Krishna in Golden Sunset Clouds',
    description: 'Lord Krishna standing with open arms amongst golden clouds under a dramatic sky with flying birds silhouette, representing cosmic peace and freedom. Divine wallpaper art.',
    imageUrl: 'https://images.unsplash.com/photo-1582201942988-13e60e4556ee?q=80&w=800&auto=format&fit=crop',
    author: {
      name: 'Spiritual Wonders',
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=150&auto=format&fit=crop',
      email: 'wonders@spiritual.org'
    },
    likesCount: 1420,
    category: 'Spiritual',
    aspectRatio: 'aspect-[2/3]',
    tags: ['krishna', 'divine', 'sunset', 'spiritual', 'clouds'],
    comments: [
      {
        id: 'c-1',
        authorName: 'Aarav Sharma',
        authorAvatar: null,
        content: 'Wow, this looks absolutely beautiful! Jai Shree Krishna 🙏',
        createdAt: '2026-06-18T10:30:00Z'
      },
      {
        id: 'c-2',
        authorName: 'Priyal Patel',
        authorAvatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?q=80&w=150&auto=format&fit=crop',
        content: 'The lighting on this image is outstanding. Absolute masterpiece!',
        createdAt: '2026-06-18T14:45:00Z'
      }
    ]
  },
  {
    id: 'pin-2',
    title: 'Let\'s become more Productive',
    description: 'The PixBow - Graphic Design presentation of a Productivity Tracker app dashboard UI/UX kit. Features clean circles, scheduled task blocks, dark teal backgrounds, and minimal layout tags.',
    imageUrl: 'https://images.unsplash.com/photo-1586075010923-2dd4570fb338?q=80&w=800&auto=format&fit=crop',
    author: {
      name: 'The PixBow - Graphic design',
      avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?q=80&w=150&auto=format&fit=crop',
      email: 'pixbow@design.com'
    },
    likesCount: 849,
    category: 'Design',
    aspectRatio: 'aspect-[3/4]',
    tags: ['ui', 'ux', 'dashboard', 'productivity', 'layout'],
    comments: [
      {
        id: 'c-3',
        authorName: 'Rohit K.',
        authorAvatar: null,
        content: 'Love the color palette! Very clean structure.',
        createdAt: '2026-06-17T09:12:00Z'
      }
    ]
  },
  {
    id: 'pin-3',
    title: 'Radhe Radhe/Krishna Flute Tattoo Art Sketch',
    description: 'Detailed Radhe Radhe Krishna flute tattoo design sketch in black and white pen line-art, featuring the Sudarshan Chakra, a peacock feather, and spiritual Sanskrit verses. Handdrawn ink art.',
    imageUrl: 'https://images.unsplash.com/photo-1617791160505-6f006e121980?q=80&w=800&auto=format&fit=crop',
    author: {
      name: 'Ink & Soul Studio',
      avatar: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?q=80&w=150&auto=format&fit=crop',
      email: 'ink@soul.in'
    },
    likesCount: 6512,
    category: 'Art',
    aspectRatio: 'aspect-[3/4]',
    tags: ['tattoo', 'sketch', 'art', 'spiritual', 'ink'],
    comments: [
      {
        id: 'c-4',
        authorName: 'Rohan Mehra',
        authorAvatar: null,
        content: 'Planning to get this tattooed on my arm! Remarkable symmetry.',
        createdAt: '2026-06-18T18:22:00Z'
      }
    ]
  },
  {
    id: 'pin-4',
    title: 'Men Animal Print Tee - Lion Face Styled Black Shirt',
    description: 'Premium cotton street wear crewneck black t-shirt displaying a stylish geometric outline of a roaring lion face on one side. Modern urban apparel collection.',
    imageUrl: 'https://images.unsplash.com/photo-1503342217505-b0a15ec3261c?q=80&w=800&auto=format&fit=crop',
    author: {
      name: 'Vogue Menswear',
      avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?q=80&w=150&auto=format&fit=crop',
      email: 'vogue@menswear.com'
    },
    likesCount: 310,
    category: 'Fashion',
    aspectRatio: 'aspect-[3/4]',
    tags: ['tshirt', 'fashion', 'clothing', 'lion', 'black'],
    comments: [
      {
        id: 'c-5',
        authorName: 'Kabir Dev',
        authorAvatar: null,
        content: 'Is this available for shipping in India? Looks sick!',
        createdAt: '2026-06-18T20:50:00Z'
      }
    ]
  },
  {
    id: 'pin-5',
    title: 'IF THERE IS EVEN 1% CHANCE FIGHT. KARNA',
    description: 'Cinematic epic poster of the legendary warrior Karna holding a golden bow and arrow amidst crashing heavy thunder, lightning flashes, and dark clouds. Powerful quote wallpaper.',
    imageUrl: 'https://images.unsplash.com/photo-1519074002996-a69e7ac46a42?q=80&w=800&auto=format&fit=crop',
    author: {
      name: 'Mahabharat Legends',
      avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?q=80&w=150&auto=format&fit=crop',
      email: 'legends@mahabharat.in'
    },
    likesCount: 5410,
    category: 'Wallpaper',
    aspectRatio: 'aspect-[2/3]',
    tags: ['karna', 'quote', 'wallpaper', 'warrior', 'epic'],
    comments: [
      {
        id: 'c-6',
        authorName: 'Arjun Singhal',
        authorAvatar: null,
        content: 'Karna the ultimate warrior. Inspiring words! 🔥',
        createdAt: '2026-06-19T01:05:00Z'
      }
    ]
  },
  {
    id: 'pin-6',
    title: 'Minimalist Cozy Workspace Aesthetics',
    description: 'An elegant work-from-home office mockup with a warm wood desk, mechanical keyboard, soft ambient desk lamp, and indoor plants for clean productivity.',
    imageUrl: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?q=80&w=800&auto=format&fit=crop',
    author: {
      name: 'Interior Crafts Inc.',
      avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?q=80&w=150&auto=format&fit=crop',
    },
    likesCount: 1205,
    category: 'Design',
    aspectRatio: 'aspect-[1/1]',
    tags: ['workspace', 'desksetup', 'minimalist', 'interior'],
    comments: []
  },
  {
    id: 'pin-7',
    title: 'Stunning Himalayan Peak at Golden Dawn',
    description: 'A close shot of the icy summits of Mt. Ama Dablam shimmering in the early morning orange sun, clouds circling the base. Perfect nature aesthetic.',
    imageUrl: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?q=80&w=800&auto=format&fit=crop',
    author: {
      name: 'Himalayan Explorer',
      avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?q=80&w=150&auto=format&fit=crop',
    },
    likesCount: 2240,
    category: 'Nature',
    aspectRatio: 'aspect-[9/16]',
    tags: ['mountains', 'himalayas', 'travel', 'nature', 'landscape'],
    comments: []
  },
  {
    id: 'pin-8',
    title: 'Aesthetic Indian Spices & Culinary Art',
    description: 'Raw whole spices arranged in an artistic brass platter. Cardamom, cinnamon sticks, chili pods, and turmeric powder reflecting natural organic textures.',
    imageUrl: 'https://images.unsplash.com/photo-1596790011462-840c6b1f5a8d?q=80&w=800&auto=format&fit=crop',
    author: {
      name: 'Foodie Journal',
      avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?q=80&w=150&auto=format&fit=crop',
    },
    likesCount: 742,
    category: 'Food',
    aspectRatio: 'aspect-[3/4]',
    tags: ['spices', 'indian', 'food', 'culinary', 'plate'],
    comments: []
  },
  {
    id: 'pin-9',
    title: 'Vintage Indian Royal Palace Archway',
    description: 'Stunning filigree carved arches and colored stained glass windows at Hawa Mahal, Jaipur. Sunlight carving colorful reflections across pink sandstone.',
    imageUrl: 'https://images.unsplash.com/photo-1477584322813-f8524d776f80?q=80&w=800&auto=format&fit=crop',
    author: {
      name: 'Heritage Travels',
      avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?q=80&w=150&auto=format&fit=crop',
    },
    likesCount: 1890,
    category: 'Travel',
    aspectRatio: 'aspect-[2/3]',
    tags: ['jaipur', 'heritage', 'india', 'palace', 'vintage'],
    comments: []
  },
  {
    id: 'pin-10',
    title: 'Handmade Clay Terracotta Tea Pots',
    description: 'Authentic Indian Kulhad clay cups set cleanly in an array, displaying natural baked earthy colors and minimal textures. Pottery styling ideas.',
    imageUrl: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?q=80&w=800&auto=format&fit=crop',
    author: {
      name: 'Pottery & Craft',
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=150&auto=format&fit=crop',
    },
    likesCount: 462,
    category: 'Art',
    aspectRatio: 'aspect-[1/1]',
    tags: ['clay', 'pottery', 'culture', 'tea', 'handmade'],
    comments: []
  }
];

export const CATEGORIES = [
  'All',
  'Spiritual',
  'Design',
  'Art',
  'Fashion',
  'Wallpaper',
  'Nature',
  'Travel',
  'Food'
];
