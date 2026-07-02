export interface User {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
  isAdmin?: boolean;
  isSuperAdmin?: boolean;
}

export interface Comment {
  id: string;
  authorName: string;
  authorAvatar: string | null;
  content: string;
  createdAt: string;
}

export interface Pin {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  thumbnailUrl?: string;
  author: {
    name: string;
    avatar: string;
    email?: string;
  };
  link?: string;
  likesCount: number;
  comments: Comment[];
  category: string;
  aspectRatio: "aspect-[3/4]" | "aspect-[1/1]" | "aspect-[2/3]" | "aspect-[9/16]" | "aspect-[4/5]";
  tags: string[];
  createdAt?: any;
}

export interface FirebaseSDKConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  measurementId?: string;
}
