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
    uid?: string;
  };
  link?: string;
  likesCount: number;
  comments: Comment[];
  category: string;
  aspectRatio: string;
  tags: string[];
  createdAt?: any;
  isUploadQueueItem?: boolean;
  moderationStatus?: string;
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
