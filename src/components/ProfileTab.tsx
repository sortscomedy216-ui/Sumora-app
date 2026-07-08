import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { LogIn, LogOut, Plus, Bookmark, Image as ImageIcon, Heart, Chrome, Key, ShieldCheck, Check, AlertCircle, X, Edit2, User as UserIcon, Mail, Lock, Trash2, Sparkles, ArrowLeft, Bell, Send, FileText, Save, Globe, ChevronRight, RefreshCw } from 'lucide-react';
import { Pin, User } from '../types';
import { isRealFirebase, auth, db, handleFirestoreError, OperationType } from '../firebase';
import { signOut, updateProfile } from 'firebase/auth';
import { Browser } from '@capacitor/browser';

import { doc, getDoc, getDocs, setDoc, collection, addDoc, serverTimestamp, query, where, onSnapshot, deleteDoc } from 'firebase/firestore';
import SumoraLogo from './SumoraLogo';
import StableMasonryGrid from './StableMasonryGrid';
import CachedImage from './CachedImage';
import { getCloudinaryThumbnailUrl } from '../utils/cloudinary';
import { getApiUrl } from '../utils/api';


function getSimulatedFileSize(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = id.charCodeAt(i) + ((hash << 5) - hash);
  }
  hash = Math.abs(hash);
  const sizeKb = (hash % 1160) + 40;
  if (sizeKb > 1000) {
    return `${(sizeKb / 1024).toFixed(2)} MB`;
  }
  return `${sizeKb} kB`;
}

interface ProfileTabProps {
  currentUser: User | null;
  autoOpenAdmin?: boolean;
  setAutoOpenAdmin?: (val: boolean) => void;
  onLogin: (user: User) => void;
  onLogout: () => void;
  savedPinIds: string[];
  createdPins: Pin[];
  allPins: Pin[];
  onSelectPin: (pin: Pin) => void;
  onToggleSave: (pinId: string, event: React.MouseEvent<any>) => void;
  onDeletePin?: (pinId: string, isQueueItem?: boolean) => void;
  onEditPin?: (pinId: string, updatedFields: Partial<Pin>) => void;
  onAddPin?: (newPin: Pin) => void;
  permissionError?: string | null;
  allCategories?: string[];
  onAddCustomCategory?: (newCat: string) => void;
  userLikes?: Record<string, boolean>;
  onToggleLike?: (pinId: string, event: React.MouseEvent<any>) => void;
}

export default function ProfileTab({
  currentUser,
  autoOpenAdmin,
  setAutoOpenAdmin,
  onLogin,
  onLogout,
  savedPinIds,
  createdPins,
  allPins,
  onSelectPin,
  onToggleSave,
  onDeletePin,
  onEditPin,
  onAddPin,
  permissionError,
  allCategories = [],
  onAddCustomCategory = () => {},
  userLikes = {},
  onToggleLike
}: ProfileTabProps) {
  const [activeSubTab, setActiveSubTab] = useState<'saved' | 'liked' | 'uploads'>('saved');
  const [myUploads, setMyUploads] = useState<any[]>([]);
  const [adminQueue, setAdminQueue] = useState<any[]>([]);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isIframe, setIsIframe] = useState(false);
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [adminNotification, setAdminNotification] = useState<string | null>(null);

  useEffect(() => {
    if (autoOpenAdmin && currentUser?.isAdmin) {
      setShowAdminPanel(true);
      if (setAutoOpenAdmin) setAutoOpenAdmin(false);
    }
  }, [autoOpenAdmin, currentUser?.isAdmin, setAutoOpenAdmin]);

  // Production FCM Admin Console states
  const [pushTitle, setPushTitle] = useState('');
  const [pushMessage, setPushMessage] = useState('');
  const [pushImageUrl, setPushImageUrl] = useState('');
  const [pushPostId, setPushPostId] = useState('');
  const [sendingPush, setSendingPush] = useState(false);
  const [pushResult, setPushResult] = useState<{ success: boolean; message: string; simulated?: boolean; isConfigured?: boolean } | null>(null);

  // Pages Management states
  const [selectedAdminPageId, setSelectedAdminPageId] = useState<string | null>(null);
  const [pageTitle, setPageTitle] = useState('');
  const [pageContent, setPageContent] = useState('');
  const [pagePublished, setPagePublished] = useState(true);
  const [pageVersion, setPageVersion] = useState('1.0.0');
  const [pageIsLoading, setPageIsLoading] = useState(false);
  const [pageIsSaving, setPageIsSaving] = useState(false);
  const [pageSaveSuccess, setPageSaveSuccess] = useState(false);
  const [editorTab, setEditorTab] = useState<'edit' | 'preview'>('edit');

  // Custom pages addition states
  const [isCreatingNewPage, setIsCreatingNewPage] = useState(false);
  const [newPageId, setNewPageId] = useState('');
  const [newPageTitle, setNewPageTitle] = useState('');
  const [isDeletingPage, setIsDeletingPage] = useState(false);
  const [deleteConfirmInfo, setDeleteConfirmInfo] = useState<{ isOpen: boolean; type: 'page' | 'upload'; id: string; title: string; isApproved?: boolean } | null>(null);

  const SYSTEM_PAGES = [
    { id: 'contact-support', label: 'Contact Support' },
    { id: 'developer', label: 'Developer Bio' },
    { id: 'faq', label: 'FAQ' },
    { id: 'privacy-policy', label: 'Privacy Policy' },
    { id: 'terms-of-service', label: 'Terms of Service' },
    { id: 'version', label: 'Version Info' },
    { id: 'website', label: 'Website Details' }
  ];

  const [dbPages, setDbPages] = useState<{ id: string; label: string }[]>(SYSTEM_PAGES);

  const fetchAllPages = async () => {
    if (isRealFirebase && db) {
      try {
        const pagesCol = collection(db, 'pages');
        const snap = await getDocs(pagesCol);
        const pagesList = snap.docs.map(docSnap => ({
          id: docSnap.id,
          label: docSnap.data().title || docSnap.id
        }));
        
        // Merge with system pages to make sure system pages are always listed,
        // even if they don't exist in the DB yet.
        const merged = [...SYSTEM_PAGES];
        pagesList.forEach(p => {
          if (!merged.some(m => m.id === p.id)) {
            merged.push(p);
          } else {
            const idx = merged.findIndex(m => m.id === p.id);
            if (idx !== -1) {
              merged[idx].label = p.label;
            }
          }
        });
        setDbPages(merged);
      } catch (err) {
        console.error("Error loading pages from Firestore:", err);
      }
    }
  };

  useEffect(() => {
    if (currentUser?.isAdmin) {
      fetchAllPages();
    }
  }, [currentUser?.isAdmin]);

  const handleStartCreatePage = () => {
    setIsCreatingNewPage(true);
    setSelectedAdminPageId(null);
    setNewPageId('');
    setNewPageTitle('');
    setPageTitle('');
    setPageContent('');
    setPagePublished(true);
    setPageVersion('1.0.0');
    setEditorTab('edit');
  };

  const handleCreatePage = async (e: React.FormEvent) => {
    e.preventDefault();
    const slug = newPageId.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-');
    if (!slug || !newPageTitle.trim()) {
      setAdminNotification("Please enter a valid document slug (URL ID) and title!");
      return;
    }

    setPageIsSaving(true);
    try {
      if (isRealFirebase && db) {
        const docRef = doc(db, 'pages', slug);
        await setDoc(docRef, {
          title: newPageTitle.trim(),
          content: `Welcome to ${newPageTitle.trim()}.\n\nThis is a new custom document on Sumora platform.`,
          published: true,
          version: '1.0.0',
          lastUpdated: serverTimestamp()
        });

        setAdminNotification(`Custom page "${newPageTitle.trim()}" created successfully!`);
        await fetchAllPages();
        setIsCreatingNewPage(false);
        // Select newly created page immediately
        handleSelectAdminPage(slug);
      } else {
        setAdminNotification(`Created "${newPageTitle.trim()}" (Simulation)`);
        setIsCreatingNewPage(false);
      }
    } catch (err) {
      console.error("Error creating custom page:", err);
      setAdminNotification(`Failed to create page. See console.`);
    } finally {
      setPageIsSaving(false);
    }
  };

  const handleDeletePage = async () => {
    if (!selectedAdminPageId) return;
    const isSystem = SYSTEM_PAGES.some(p => p.id === selectedAdminPageId);
    if (isSystem) {
      setAdminNotification("Cannot delete standard system pages!");
      return;
    }

    setDeleteConfirmInfo({
      isOpen: true,
      type: 'page',
      id: selectedAdminPageId,
      title: pageTitle
    });
  };

  const executeDeletePage = async (pageId: string) => {
    setIsDeletingPage(true);
    try {
      if (isRealFirebase && db) {
        await deleteDoc(doc(db, 'pages', pageId));
        setAdminNotification(`Page "${pageTitle}" deleted successfully!`);
        setSelectedAdminPageId(null);
        setPageTitle('');
        setPageContent('');
        await fetchAllPages();
      } else {
        setAdminNotification(`Deleted "${pageTitle}" (Simulation)`);
        setSelectedAdminPageId(null);
      }
    } catch (err) {
      console.error("Error deleting custom page:", err);
      setAdminNotification(`Failed to delete page. See console.`);
    } finally {
      setIsDeletingPage(false);
    }
  };

  const handleSelectAdminPage = async (pageId: string) => {
    setPageIsLoading(true);
    setSelectedAdminPageId(pageId);
    setIsCreatingNewPage(false);
    setPageSaveSuccess(false);
    setEditorTab('edit');
    try {
      if (isRealFirebase && db) {
        const docRef = doc(db, 'pages', pageId);
        const snap = await getDoc(docRef);
        if (snap.exists()) {
          const data = snap.data();
          setPageTitle(data.title || '');
          setPageContent(data.content || '');
          setPagePublished(data.published ?? true);
          setPageVersion(data.version || '1.0.0');
        } else {
          const label = dbPages.find(p => p.id === pageId)?.label || pageId;
          setPageTitle(label);
          setPageContent('');
          setPagePublished(true);
          setPageVersion('1.0.0');
        }
      } else {
        const label = dbPages.find(p => p.id === pageId)?.label || pageId;
        setPageTitle(label);
        setPageContent('Mock database page content.');
        setPagePublished(true);
        setPageVersion('1.0.0');
      }
    } catch (err) {
      console.error("Error loading page:", err);
      setAdminNotification(`Error loading page from Firestore: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setPageIsLoading(false);
    }
  };

  const handleSaveAdminPage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAdminPageId) return;
    setPageIsSaving(true);
    setPageSaveSuccess(false);
    try {
      if (isRealFirebase && db) {
        const docRef = doc(db, 'pages', selectedAdminPageId);
        await setDoc(docRef, {
          title: pageTitle.trim(),
          content: pageContent,
          published: pagePublished,
          version: pageVersion.trim(),
          lastUpdated: serverTimestamp()
        }, { merge: true });
        
        setPageSaveSuccess(true);
        setAdminNotification(`Page "${pageTitle}" updated successfully in Firestore!`);
        setTimeout(() => setPageSaveSuccess(false), 3000);
      } else {
        setPageSaveSuccess(true);
        setAdminNotification(`Saved "${pageTitle}" (Simulation Mode)`);
        setTimeout(() => setPageSaveSuccess(false), 3000);
      }
    } catch (err) {
      console.error("Error updating page:", err);
      setAdminNotification(`Save failed! See console or error description.`);
      handleFirestoreError(err, OperationType.UPDATE, `pages/${selectedAdminPageId}`);
    } finally {
      setPageIsSaving(false);
    }
  };

  // Send Broadcast Push Notification API Call
  const handleSendFcmBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pushTitle.trim() || !pushMessage.trim()) return;

    setSendingPush(true);
    setPushResult(null);

    try {
      if (!isRealFirebase || !auth.currentUser) {
        throw new Error("Active administrator session not found on real Firebase.");
      }

      // Retrieve verified ID Token from Firebase authentication
      const idToken = await auth.currentUser.getIdToken();

      console.log("[FCM Admin Console] Disbursing FCM payload. Preparing backend proxy request...");
      const response = await fetch(getApiUrl("/api/send-notification"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${idToken}`
        },
        body: JSON.stringify({
          title: pushTitle.trim(),
          message: pushMessage.trim(),
          imageUrl: pushImageUrl.trim() || undefined,
          postId: pushPostId || undefined
        })
      });

      const responseText = await response.text();
      let data: any = {};
      try {
        data = JSON.parse(responseText);
      } catch (parseErr) {
        const cleanText = responseText.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().substring(0, 180);
        throw new Error(`Server returned non-JSON response (Status ${response.status}): ${cleanText || responseText.substring(0, 100)}`);
      }

      if (!response.ok) {
        throw new Error(data.error || `Server responded with status ${response.status}`);
      }

      setPushResult({
        success: true,
        message: data.message || `FCM Broadcast successfully dispatched to users.`,
        simulated: data.simulated,
        isConfigured: data.isConfigured
      });

      // Clear fields on success
      setPushTitle('');
      setPushMessage('');
      setPushImageUrl('');
      setPushPostId('');

    } catch (err: any) {
      console.error("[FCM Broadcast Fail] Error:", err?.message);
      setPushResult({
        success: false,
        message: err?.message || "Internal transmission failure. Check console for details."
      });
    } finally {
      setSendingPush(false);
    }
  };

  // Inline Pin Editors inside Admin Console
  const [editingPinId, setEditingPinId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editCategory, setEditCategory] = useState('');

  // Publish New Pin Admin Panel Form states
  const [pubImageUrl, setPubImageUrl] = useState('');
  const [pubTitle, setPubTitle] = useState('');
  const [pubCaption, setPubCaption] = useState('');
  const [pubCategory, setPubCategory] = useState('Spiritual');
  const [pubTags, setPubTags] = useState('');
  const [isPublishing, setIsPublishing] = useState(false);
  const [pubSuccess, setPubSuccess] = useState(false);

  // States to dynamically display size & aspect ratio of typed Image URL
  const [previewLoaded, setPreviewLoaded] = useState(false);
  const [imageMeta, setImageMeta] = useState<{ width: number; height: number; ratio: string } | null>(null);

  // Custom Category Creation States
  const [isAddingCustomCategory, setIsAddingCustomCategory] = useState(false);
  const [newCategoryTyped, setNewCategoryTyped] = useState('');

  const [authLoading, setAuthLoading] = useState(false);
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const [isCheckingUser, setIsCheckingUser] = useState(false);

  // Username update states
  const [isEditingUsername, setIsEditingUsername] = useState(false);
  const [tempUsername, setTempUsername] = useState('');
  const [isSavingUsername, setIsSavingUsername] = useState(false);
  const [usernameMessage, setUsernameMessage] = useState<string | null>(null);

  // Firestore Live Profile States
  const [dbUserProfile, setDbUserProfile] = useState<any>(null);
  const [dbLikedCount, setDbLikedCount] = useState(0);
  const [dbSavedCount, setDbSavedCount] = useState(0);
  const [dbLikedPins, setDbLikedPins] = useState<Pin[]>([]);
  const [dbSavedPins, setDbSavedPins] = useState<Pin[]>([]);

  useEffect(() => {
    if (isRealFirebase && db && currentUser) {
      // 1. users/{uid} से User Data पढ़ो
      const userRef = doc(db, 'users', currentUser.uid);
      const unsubscribeUser = onSnapshot(userRef, (snapshot) => {
        if (snapshot.exists()) {
          setDbUserProfile(snapshot.data());
          console.log("User Data loaded from Firestore users/{uid}");
        }
      }, (error) => {
        console.error("Firestore Error reading user profile:", error);
      });

      // 2. Liked Posts & Properties (Thumbnail, image URLs, authors, title)
      const qLikes = query(collection(db, 'likes'), where('uid', '==', currentUser.uid));
      const unsubscribeLikes = onSnapshot(qLikes, (snapshot) => {
        setDbLikedCount(snapshot.size);
        const pinsList = snapshot.docs.map(docSnap => {
          const data = docSnap.data();
          return {
            id: data.postId || docSnap.id,
            title: data.title || 'Liked Photo',
            description: data.description || '',
            imageUrl: data.imageUrl || '',
            thumbnailUrl: data.thumbnailUrl || data.imageUrl || '',
            category: data.category || 'All',
            tags: data.tags || [],
            likesCount: data.likesCount || 0,
            comments: data.comments || [],
            author: data.author || {
              name: 'Sumora Creator',
              avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=150&auto=format&fit=crop'
            },
            aspectRatio: data.aspectRatio || 'aspect-[3/4]'
          } as Pin;
        });
        setDbLikedPins(pinsList);
      }, (error) => {
        console.error("Firestore Error reading liked list:", error);
      });

      // 3. Saved Posts & Properties (Thumbnail, image URLs, authors, title)
      const qSaves = query(collection(db, 'saved_posts'), where('uid', '==', currentUser.uid));
      const unsubscribeSaves = onSnapshot(qSaves, (snapshot) => {
        setDbSavedCount(snapshot.size);
        const pinsList = snapshot.docs.map(docSnap => {
          const data = docSnap.data();
          return {
            id: data.postId || docSnap.id,
            title: data.title || 'Saved Photo',
            description: data.description || '',
            imageUrl: data.imageUrl || '',
            thumbnailUrl: data.thumbnailUrl || data.imageUrl || '',
            category: data.category || 'All',
            tags: data.tags || [],
            likesCount: data.likesCount || 0,
            comments: data.comments || [],
            author: data.author || {
              name: 'Sumora Creator',
              avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=150&auto=format&fit=crop'
            },
            aspectRatio: data.aspectRatio || 'aspect-[3/4]'
          } as Pin;
        });
        setDbSavedPins(pinsList);
      }, (error) => {
        console.error("Firestore Error reading saved list:", error);
      });

      return () => {
        unsubscribeUser();
        unsubscribeLikes();
        unsubscribeSaves();
      };
    } else {
      setDbUserProfile(null);
      setDbLikedCount(0);
      setDbSavedCount(0);
      setDbLikedPins([]);
      setDbSavedPins([]);
    }
  }, [currentUser, savedPinIds, userLikes]);

  // Sync My Uploads & Admin Moderation Queue
  useEffect(() => {
    if (!currentUser) {
      setMyUploads([]);
      setAdminQueue([]);
      return;
    }

    if (isRealFirebase && db) {
      // 1. Fetch user's own uploads (pending & approved)
      let pendingList: any[] = [];
      let approvedList: any[] = [];

      const combineAndSet = () => {
        const combined = [...pendingList, ...approvedList];
        // Sort combined list by createdAt descending
        combined.sort((a: any, b: any) => {
          const tA = a.createdAt?.seconds || (a.createdAt && a.createdAt.getTime ? a.createdAt.getTime() / 1000 : 0) || (a.createdAt && typeof a.createdAt === 'string' ? new Date(a.createdAt).getTime() / 1000 : 0) || 0;
          const tB = b.createdAt?.seconds || (b.createdAt && b.createdAt.getTime ? b.createdAt.getTime() / 1000 : 0) || (b.createdAt && typeof b.createdAt === 'string' ? new Date(b.createdAt).getTime() / 1000 : 0) || 0;
          return tB - tA;
        });
        setMyUploads(combined);
      };

      const qMyUploads = query(collection(db, 'upload_queue'), where('uid', '==', currentUser.uid));
      const unsubscribeMyUploads = onSnapshot(qMyUploads, (snapshot) => {
        pendingList = snapshot.docs.map(d => ({ 
          id: d.id, 
          ...d.data(), 
          moderationStatus: d.data().moderationStatus || 'pending'
        }));
        combineAndSet();
      }, (error) => {
        console.warn("Firestore error listening to user upload queue:", error);
      });

      const qMyApprovedPosts = query(collection(db, 'posts'), where('author.uid', '==', currentUser.uid));
      const unsubscribeMyApprovedPosts = onSnapshot(qMyApprovedPosts, (snapshot) => {
        approvedList = snapshot.docs.map(d => {
          const data = d.data();
          return {
            id: d.id,
            title: data.title || 'Approved Post',
            description: data.caption || data.description || '',
            imageUrl: data.imageUrl || '',
            thumbnailUrl: data.thumbnailUrl || data.imageUrl || '',
            category: data.category || 'All',
            tags: data.tags || [],
            likesCount: data.likesCount || 0,
            comments: data.comments || [],
            author: data.author || {
              name: currentUser.displayName || 'Sumora Creator',
              avatar: currentUser.photoURL || '',
              uid: currentUser.uid
            },
            moderationStatus: 'approved', // Force approved status badge
            createdAt: data.createdAt || null
          };
        });
        combineAndSet();
      }, (error) => {
        console.warn("Firestore error listening to approved posts:", error);
      });

      // 2. If administrator, also listen to all pending uploads
      let unsubscribeAdminQueue = () => {};
      if (currentUser.isAdmin) {
        const qAdmin = query(collection(db, 'upload_queue'), where('moderationStatus', '==', 'pending'));
        unsubscribeAdminQueue = onSnapshot(qAdmin, (snapshot) => {
          const items = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
          items.sort((a: any, b: any) => {
            const tA = a.createdAt?.seconds || 0;
            const tB = b.createdAt?.seconds || 0;
            return tB - tA;
          });
          setAdminQueue(items);
        }, (error) => {
          console.warn("Firestore error listening to admin moderation queue:", error);
        });
      }

      return () => {
        unsubscribeMyUploads();
        unsubscribeMyApprovedPosts();
        unsubscribeAdminQueue();
      };
    } else {
      // Fallback for offline local state
      const loadLocalQueue = () => {
        try {
          const localItems = JSON.parse(localStorage.getItem('sumora_mock_upload_queue') || '[]');
          setMyUploads(localItems);
          
          if (currentUser.isAdmin) {
            const pending = localItems.filter((item: any) => item.moderationStatus === 'pending');
            setAdminQueue(pending);
          }
        } catch (e) {
          console.error(e);
        }
      };

      loadLocalQueue();
      window.addEventListener('storage', loadLocalQueue);
      return () => window.removeEventListener('storage', loadLocalQueue);
    }
  }, [currentUser]);

  const handleDeleteUpload = async (uploadId: string) => {
    const item = myUploads.find(u => u.id === uploadId);
    const isApprovedPost = item && (item.moderationStatus === 'approved' || item.moderationStatus === 'safe');

    setDeleteConfirmInfo({
      isOpen: true,
      type: 'upload',
      id: uploadId,
      title: isApprovedPost ? "Delete approved photo permanently?" : "Delete pending upload permanently?",
      isApproved: isApprovedPost
    });
  };

  const executeDeleteUpload = async (uploadId: string, isApprovedPost: boolean) => {
    if (onDeletePin) {
      onDeletePin(uploadId, !isApprovedPost);
    }

    // For offline/mock mode, also update local state instantly
    if (!isRealFirebase) {
      setMyUploads((prev) => prev.filter(u => u.id !== uploadId));
      if (currentUser?.isAdmin) {
        setAdminQueue((prev) => prev.filter(u => u.id !== uploadId));
      }
    }
  };

  const handleApproveUpload = async (upload: any) => {
    if (isRealFirebase && db) {
      try {
        if (!auth.currentUser) {
          throw new Error("Active administrator session not found on real Firebase.");
        }

        const idToken = await auth.currentUser.getIdToken();

        const response = await fetch(getApiUrl("/api/admin/approve-upload"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${idToken}`
          },
          body: JSON.stringify({
            uploadId: upload.id
          })
        });

        if (!response.ok) {
          const errData = await response.json();
          throw new Error(errData.error || `Server responded with status ${response.status}`);
        }

        setAdminNotification(`Successfully approved curation! Post published.`);
      } catch (err: any) {
        console.error("Failed to approve upload:", err);
        setAdminNotification(`Failed to approve upload: ${err.message || err}`);
      }
    } else {
      try {
        const newPin: Pin = {
          id: `custom-pin-${Date.now()}`,
          imageUrl: upload.imageUrl,
          thumbnailUrl: upload.thumbnailUrl || getCloudinaryThumbnailUrl(upload.imageUrl || ''),
          title: upload.title,
          description: upload.description,
          category: upload.category || 'All',
          aspectRatio: upload.aspectRatio || 'aspect-[3/4]',
          likesCount: 0,
          comments: [],
          author: {
            name: upload.authorName || 'Sumora Creator',
            avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=150&auto=format&fit=crop'
          },
          tags: upload.tags || []
        };
        if (onAddPin) {
          onAddPin(newPin);
        }

        const localItems = JSON.parse(localStorage.getItem('sumora_mock_upload_queue') || '[]');
        const updated = localItems.filter((item: any) => item.id !== upload.id);
        localStorage.setItem('sumora_mock_upload_queue', JSON.stringify(updated));
        setMyUploads(updated);
        setAdminQueue(updated.filter((item: any) => item.moderationStatus === 'pending'));
        setAdminNotification(`Successfully approved curation! Post added to feed.`);
      } catch (e) {
        console.error(e);
      }
    }
  };

  const handleRejectUpload = async (uploadId: string) => {
    if (isRealFirebase && db) {
      try {
        if (!auth.currentUser) {
          throw new Error("Active administrator session not found on real Firebase.");
        }

        const idToken = await auth.currentUser.getIdToken();

        const response = await fetch(getApiUrl("/api/admin/reject-upload"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${idToken}`
          },
          body: JSON.stringify({
            uploadId
          })
        });

        if (!response.ok) {
          const errData = await response.json();
          throw new Error(errData.error || `Server responded with status ${response.status}`);
        }

        setAdminNotification(`Curation rejected and removed from queue.`);
      } catch (err: any) {
        console.error("Failed to reject upload:", err);
        setAdminNotification(`Failed to reject upload: ${err.message || err}`);
      }
    } else {
      try {
        const localItems = JSON.parse(localStorage.getItem('sumora_mock_upload_queue') || '[]');
        const updated = localItems.filter((item: any) => item.id !== uploadId);
        localStorage.setItem('sumora_mock_upload_queue', JSON.stringify(updated));
        setMyUploads(updated);
        setAdminQueue(updated.filter((item: any) => item.moderationStatus === 'pending'));
        setAdminNotification(`Curation rejected.`);
      } catch (e) {
        console.error(e);
      }
    }
  };

  useEffect(() => {
    if (currentUser) {
      setTempUsername(dbUserProfile?.username || currentUser.displayName?.toLowerCase().replace(/[^a-z0-9_.]/g, '') || '');
      
      // Auto-open username edit mode if displayName is missing or is marked false in dbUserProfile (meaning a brand new user who needs customization)
      if (!currentUser.displayName || (dbUserProfile && dbUserProfile.hasSetCustomUsername === false)) {
        setIsEditingUsername(true);
      }
    }
  }, [currentUser, dbUserProfile]);

  useEffect(() => {
    try {
      setIsIframe(window !== window.parent);
    } catch (e) {
      setIsIframe(true);
    }
  }, []);

  useEffect(() => {
    // Clear loading state when OAuth finishes successfully or fails globally
    const handleOauthFinished = () => {
      setAuthLoading(false);
      setIsCheckingUser(false);
    };
    const handleBrowserClosed = () => {
      setAuthLoading(false);
      setIsCheckingUser(false);
    };
    window.addEventListener('oauth-flow-finished', handleOauthFinished);
    window.addEventListener('oauth-browser-closed', handleBrowserClosed);
    return () => {
      window.removeEventListener('oauth-flow-finished', handleOauthFinished);
      window.removeEventListener('oauth-browser-closed', handleBrowserClosed);
    };
  }, []);

  const handleLoginRequest = async () => {
    window.dispatchEvent(new Event('request-login-sheet'));
  };

  const handleLogoutAction = async () => {
    if (currentUser && isRealFirebase && auth) {
      try {
        await signOut(auth);
      } catch (e) {
        console.error('Error signing out:', e);
      }
    }
    localStorage.removeItem('sumora_user');
    onLogout();
  };

  const handleSaveProfile = async (newUsername: string, bioVal: string) => {
    const sanitizedUsername = newUsername.trim().toLowerCase().replace(/[^a-z0-9_.]/g, '');
    if (!sanitizedUsername) {
      setUsernameMessage("Username cannot be empty!");
      return;
    }
    if (sanitizedUsername.length < 3) {
      setUsernameMessage("Username must be at least 3 characters.");
      return;
    }

    setIsSavingUsername(true);
    setUsernameMessage(null);

    try {
      if (isRealFirebase && db && currentUser) {
        const userRef = doc(db, 'users', currentUser.uid);

        // Handle checking username availability if it changed
        if (sanitizedUsername !== dbUserProfile?.username) {
          const usernamesRef = collection(db, 'usernames');
          const q = query(usernamesRef, where('username', '==', sanitizedUsername));
          const querySnapshot = await getDocs(q);
          if (!querySnapshot.empty) {
            setUsernameMessage("Username is already taken.");
            setIsSavingUsername(false);
            return;
          } else {
            // Delete old username mapping
            if (dbUserProfile?.username) {
              const oldUsernameRef = doc(db, 'usernames', dbUserProfile.username);
              await deleteDoc(oldUsernameRef).catch(() => {});
            }
            // Set new username mapping
            const newUsernameRef = doc(db, 'usernames', sanitizedUsername);
            await setDoc(newUsernameRef, { uid: currentUser.uid });
          }
        }

        // Save username, name (set same as username so no nickname exists), bio, hasSetCustomUsername to users/{uid}
        await setDoc(userRef, {
          name: sanitizedUsername, // No separate nickname exists, set identical to username
          username: sanitizedUsername,
          bio: bioVal.trim(),
          hasSetCustomUsername: true
        }, { merge: true });
        console.log("Successfully updated custom user profile inside users/{uid} in Firestore.");
      }

      // Update active Firebase Auth display name if currentUser exists (e.g. on web)
      if (isRealFirebase && auth && auth.currentUser) {
        await updateProfile(auth.currentUser, {
          displayName: sanitizedUsername
        });
      }

      // Sync local state
      const updatedUser = {
        ...currentUser!,
        displayName: sanitizedUsername
      };
      // Save revised user back to localStorage for APK local persistence
      localStorage.setItem('sumora_user', JSON.stringify(updatedUser));
      onLogin(updatedUser);

      setIsEditingUsername(false);
      setUsernameMessage("Profile saved successfully!");
      setTimeout(() => setUsernameMessage(null), 4000);
    } catch (err: any) {
      console.error('Error updating profile:', err);
      setUsernameMessage(`Error: ${err.message || String(err)}`);
    } finally {
      setIsSavingUsername(false);
    }
  };

  const handleAddNewCategoryConfirm = () => {
    const cleaned = newCategoryTyped.trim();
    if (!cleaned) {
      alert("Please enter a category name!");
      return;
    }
    const formatted = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
    onAddCustomCategory(formatted);
    setPubCategory(formatted);
    setIsAddingCustomCategory(false);
    setNewCategoryTyped('');
  };

  const validateImageUrl = (url: string): boolean => {
    if (!url) return false;
    const trimmed = url.trim();
    if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
      return false;
    }
    
    // Check path for standard image extensions (.jpg, .jpeg, .png, .webp, .gif, .svg, .avif etc)
    const cleanPath = trimmed.split('?')[0].split('#')[0].toLowerCase();
    const endsWithExt = /\.(jpg|jpeg|png|webp|gif|svg|bmp|tiff|avif)$/i.test(cleanPath);
    
    // Check URL queries or parameter contents
    const containsExt = trimmed.toLowerCase().includes('.jpg') || 
                        trimmed.toLowerCase().includes('.jpeg') || 
                        trimmed.toLowerCase().includes('.png') || 
                        trimmed.toLowerCase().includes('.webp') ||
                        trimmed.toLowerCase().includes('format=jpg') ||
                        trimmed.toLowerCase().includes('format=jpeg') ||
                        trimmed.toLowerCase().includes('format=png') ||
                        trimmed.toLowerCase().includes('format=webp');
                        
    // Reliable remote direct image CDNs
    const containsDirectCDN = trimmed.includes('images.unsplash.com') || 
                              trimmed.includes('unsplash.com/photo-') || 
                              trimmed.includes('googleusercontent.com') ||
                              trimmed.includes('storage.googleapis.com') ||
                              trimmed.includes('firebaseapp.com');

    return endsWithExt || containsExt || containsDirectCDN;
  };

  const handlePublishPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pubImageUrl.trim() || !pubTitle.trim()) {
      alert("Image URL and Title are required!");
      return;
    }

    if (!validateImageUrl(pubImageUrl)) {
      alert("Validation Error: Please provide a valid direct image URL (extension .jpg, .jpeg, .png, .webp required)!");
      return;
    }

    const { isSafeWord } = await import('../lib/moderation');
    if (!isSafeWord(pubTitle) || !isSafeWord(pubCaption) || pubTags.split(',').some(tag => !isSafeWord(tag.trim()))) {
      alert("Your post contains inappropriate content and cannot be published.");
      return;
    }

    setIsPublishing(true);
    setPubSuccess(false);

    const tagsArray = pubTags
      .split(',')
      .map(tag => tag.trim().toLowerCase())
      .filter(tag => tag !== '');

    const newPin: Pin = {
      id: `custom-pin-${Date.now()}`,
      title: pubTitle.trim(),
      description: pubCaption.trim() || 'No caption description provided.',
      imageUrl: pubImageUrl.trim(),
      thumbnailUrl: getCloudinaryThumbnailUrl(pubImageUrl.trim()),
      category: pubCategory,
      aspectRatio: 'aspect-[3/4]',
      likesCount: 0,
      comments: [],
      author: {
        name: currentUser?.displayName || 'System Admin',
        avatar: currentUser?.photoURL || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=150&auto=format&fit=crop',
        email: currentUser?.email || ''
      },
      tags: tagsArray.length ? tagsArray : [pubCategory.toLowerCase()]
    };

    // Delegate all post saving work to parent onAddPin to centralize database logic
    if (onAddPin) {
      onAddPin(newPin);
    }

    // Done! Successful notification
    setIsPublishing(false);
    setPubSuccess(true);
    setPubImageUrl('');
    setPubTitle('');
    setPubCaption('');
    setPubTags('');
    setAdminNotification(`Successfully published pin into Firestore 'posts' feed!`);

    setTimeout(() => {
      setPubSuccess(false);
    }, 5000);
  };

  // Merge local state pins with Firestore synced pins for absolute durability
  const savedPins = (() => {
    const pinsMap = new Map<string, Pin>();
    // Start with dbSavedPins
    dbSavedPins.forEach(pin => {
      pinsMap.set(pin.id, pin);
    });
    // Supplement/update with any live detailed pins from allPins
    allPins.forEach(pin => {
      if (savedPinIds.includes(pin.id)) {
        pinsMap.set(pin.id, pin);
      }
    });
    return Array.from(pinsMap.values());
  })();

  const likedPins = (() => {
    const pinsMap = new Map<string, Pin>();
    // Start with dbLikedPins
    dbLikedPins.forEach(pin => {
      pinsMap.set(pin.id, pin);
    });
    // Supplement/update with any live detailed pins from allPins
    allPins.forEach(pin => {
      if (userLikes && !!userLikes[pin.id]) {
        pinsMap.set(pin.id, pin);
      }
    });
    return Array.from(pinsMap.values());
  })();

  // Determine current feed items based on subtab
  const feedItems = activeSubTab === 'saved' ? savedPins : likedPins;

  return (
    <div className={!currentUser ? "w-full max-w-sm mx-auto h-[calc(100vh-140px)] flex flex-col justify-center items-center overflow-hidden text-white" : "w-full max-w-5xl mx-auto py-6 px-4 text-white min-h-[75vh]"}>
      <AnimatePresence>
        {(isCheckingUser || authLoading) ? (
          /* PRECISE VERIFICATION CHECKING SCREEN */
          <motion.div
            key="checking-card"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="flex flex-col items-center justify-center text-center w-full max-w-sm mx-auto bg-zinc-900/60 p-8 rounded-3xl border border-zinc-800 shadow-2xl overflow-hidden min-h-[300px]"
          >
            <div className="relative mb-6">
              <SumoraLogo className="w-16 h-16 animate-pulse" />
              <div className="absolute inset-0 rounded-full border-4 border-t-white border-zinc-850 animate-spin pointer-events-none" />
            </div>
            <h3 className="text-xl font-black tracking-tight text-white font-sans">
              Checking details...
            </h3>
            <p className="text-zinc-400 text-xs font-sans tracking-wide mt-2 leading-relaxed max-w-[245px] mx-auto">
              Verifying user profile and loading database credentials. Just a microsecond.
            </p>
          </motion.div>
        ) : !currentUser ? (
          /* LOGIN PROMPT SCREEN */
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex flex-col items-center justify-center text-center w-full max-w-sm mx-auto bg-zinc-900/60 p-6 rounded-3xl border border-zinc-800 shadow-2xl overflow-hidden"
          >
            {/* SVG Logo and Brand name below it */}
            <div className="flex flex-col items-center mb-6">
              <SumoraLogo className="w-18 h-18 drop-shadow-xl mb-3" />
              <h2 className="text-3xl font-extrabold tracking-tight font-sans text-white">
                Sumora
              </h2>
              <p className="text-zinc-400 text-[10px] max-w-xs mt-1.5 leading-relaxed font-sans">
                Welcome! Sign in to view original curations, leave comments, and customize pins.
              </p>
            </div>

            <div className="flex items-center justify-center w-full">
              {/* Log In Button */}
              <button
                onClick={handleLoginRequest}
                className="w-full px-6 py-2.5 rounded-xl bg-white hover:bg-zinc-100 text-black font-bold text-xs flex items-center justify-center gap-2 shadow-lg cursor-pointer transition-transform active:scale-95 text-nowrap border border-zinc-200"
              >
                <span>Log in</span>
              </button>
            </div>

            {/* Detailed login error helper block - Keeps login user informed if domain/key fails */}
            {loginError && (
              <div className="mt-4 p-3 bg-zinc-950/90 border border-zinc-700 rounded-2xl w-full text-left font-sans shadow-xl max-h-40 overflow-y-auto">
                <div className="flex gap-2 text-zinc-400 font-bold text-xs mb-1 items-center">
                  <AlertCircle className="w-4 h-4 text-white" />
                  <span>LOGIN SIGN-IN MESSAGE</span>
                </div>
                <p className="whitespace-pre-wrap font-mono text-[9px] text-zinc-350 break-words bg-zinc-900 px-2 py-2 rounded border border-zinc-850 leading-snug">
                  {loginError}
                </p>
                {(loginError.includes('unauthorized-domain') || loginError.includes('auth/unauthorized-domain') || loginError.toLowerCase().includes('unauthorized')) && (
                  <div className="text-[9px] text-zinc-450 leading-normal mt-2 space-y-1 flex flex-col">
                    <p>💡 <strong className="text-white">Authorized Domain Action Required:</strong> Add this domain in your Firebase console to enable Google integration:</p>
                    <div className="p-2 bg-zinc-900 border border-zinc-800 rounded-lg font-mono text-[9px] text-white select-all text-center uppercase tracking-wider">
                      {window.location.hostname || 'sumora.vedoworld.in'}
                    </div>
                  </div>
                )}
                {(loginError.includes('popup-blocked') || loginError.includes('cancelled-popup-request') || loginError.toLowerCase().includes('pending promise')) && (
                  <p className="text-[9px] text-zinc-450 leading-normal mt-2">
                    💡 <strong>Iframe Popup Help:</strong> Popups are blocked in the inline workspace iframe wrapper. Click the <strong>↗ Open in new window</strong> button at the top-right of your screen to log in instantly.
                  </p>
                )}
              </div>
            )}


          </motion.div>
        ) : (showAdminPanel && currentUser?.isAdmin) ? (
          /* ADMIN DASHBOARD VIEWPORT */
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full max-w-2xl mx-auto space-y-6 text-left select-none selection:bg-white selection:text-black pb-12"
          >
            {/* Header row */}
            <div className="flex items-center justify-between border-b border-zinc-850 pb-5">
              <div className="flex items-center gap-3">
                <button
                  onClick={() => {
                    setShowAdminPanel(false);
                    setAdminNotification(null);
                  }}
                  className="w-10 h-10 bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 rounded-full flex items-center justify-center transition-all cursor-pointer"
                  title="Go Back to Profile"
                >
                  <ArrowLeft className="w-4 h-4 text-white" />
                  <span className="text-zinc-200 font-extrabold text-sm ml-0.5">←</span>
                </button>
                <div>
                  <h2 className="text-2xl font-black text-white font-sans flex items-center gap-2 tracking-tight">
                    <ShieldCheck className="w-6 h-6 text-white stroke-[2.5px]" /> Admin Control center
                  </h2>
                  <p className="text-[10px] text-zinc-550 font-mono tracking-widest uppercase">SUMORA APPLICATION MANAGEMENT ENGINE</p>
                </div>
              </div>

              <button
                onClick={() => {
                  setShowAdminPanel(false);
                  setAdminNotification(null);
                }}
                className="px-4 py-2 bg-zinc-900 border border-zinc-800 rounded-full hover:bg-zinc-800 hover:text-white text-zinc-400 font-bold text-xs cursor-pointer transition-all"
              >
                Exit Console
              </button>
            </div>

            {/* Notification alert toast */}
            {adminNotification && (
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="p-3 bg-zinc-950 border border-zinc-800 text-zinc-300 font-mono text-[10px] rounded-xl flex items-center justify-between shadow-xl"
              >
                <span>🚀 ALERT: {adminNotification}</span>
                <button onClick={() => setAdminNotification(null)} className="p-1 hover:bg-zinc-900 rounded-full text-zinc-400">
                  <X className="w-3.5 h-3.5" />
                </button>
              </motion.div>
            )}

            {/* High Performance Analytics Row */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              <div className="p-4 bg-zinc-950 border border-zinc-900 rounded-2xl flex flex-col justify-between h-24 shadow-md">
                <span className="text-[9px] text-zinc-550 font-mono uppercase tracking-widest">Active Curations</span>
                <span className="text-3xl font-black text-white">{allPins.length}</span>
              </div>
              <div className="p-4 bg-zinc-950 border border-zinc-900 rounded-2xl flex flex-col justify-between h-24 shadow-md">
                <span className="text-[9px] text-zinc-550 font-mono uppercase tracking-widest">System Saves</span>
                <span className="text-3xl font-black text-white">{savedPinIds.length}</span>
              </div>
              <div className="p-4 col-span-2 sm:col-span-1 bg-zinc-950 border border-zinc-900 rounded-2xl flex flex-col justify-between h-24 shadow-md">
                <span className="text-[9px] text-zinc-550 font-mono uppercase tracking-widest">Node Engine Port</span>
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="text-sm font-black text-zinc-200">PORT: 3000 (LIVE)</span>
                </div>
              </div>
            </div>

            {/* PENDING CURATIONS MODERATION QUEUE (ADMIN-ONLY) */}
            <div className="p-6 bg-zinc-950 border border-zinc-900 rounded-2xl space-y-4 shadow-xl text-left">
              <div className="border-b border-zinc-900 pb-2 flex items-center justify-between">
                <h3 className="font-extrabold text-sm text-white flex items-center gap-2 font-sans">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 stroke-[2.5px]" /> Moderation Queue
                </h3>
                <span className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-[10px] font-mono px-2 py-0.5 rounded-full font-black uppercase tracking-wider">
                  {adminQueue.length} Pending Approval
                </span>
              </div>

              {adminQueue.length === 0 ? (
                <p className="text-zinc-500 text-xs text-center py-4 font-sans">
                  Hurray! There are no pending aesthetic submissions in the moderation queue.
                </p>
              ) : (
                <div className="space-y-4 max-h-[350px] overflow-y-auto pr-1">
                  {adminQueue.map((item) => (
                    <div key={item.id} className="p-4 bg-zinc-900/50 border border-zinc-850 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-16 rounded-lg overflow-hidden bg-zinc-950 shrink-0">
                          <img src={(item.thumbnailUrl || item.imageUrl) || undefined} alt={item.title} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                        </div>
                        <div>
                          <h4 className="text-xs font-extrabold text-white">{item.title}</h4>
                          <p className="text-[10px] text-zinc-500 font-mono mt-0.5">By {item.authorName || 'Sumora Creator'}</p>
                          <p className="text-[11px] text-zinc-400 line-clamp-1 mt-1 font-sans">{item.description}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
                        <button
                          onClick={() => handleApproveUpload(item)}
                          className="flex-1 sm:flex-initial px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-full font-black text-[10px] uppercase transition-all flex items-center justify-center gap-1 cursor-pointer border-0"
                        >
                          <Check className="w-3.5 h-3.5 stroke-[3px]" />
                          <span>Approve</span>
                        </button>
                        <button
                          onClick={() => handleRejectUpload(item.id)}
                          className="flex-1 sm:flex-initial px-3.5 py-2 bg-zinc-800 hover:bg-rose-950/40 hover:text-rose-400 text-zinc-400 border border-zinc-700/50 rounded-full font-black text-[10px] uppercase transition-all flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5 stroke-[3px]" />
                          <span>Reject</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* PAGES MANAGEMENT (ADMIN-ONLY) */}
            <div className="p-6 bg-zinc-950 border border-zinc-900 rounded-2xl space-y-4 shadow-xl text-left">
              <div className="border-b border-zinc-900 pb-2 flex items-center justify-between">
                <h3 className="font-extrabold text-sm text-white flex items-center gap-2 font-sans">
                  <FileText className="w-4 h-4 text-emerald-400 stroke-[2px]" /> Pages Management
                </h3>
                <span className="text-[10px] text-zinc-550 font-mono uppercase tracking-widest">
                  Real-time page editor
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-6 pt-2">
                {/* Left Column: Pages List */}
                <div className="md:col-span-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[9px] font-mono text-zinc-500 uppercase tracking-wider block">SELECT SYSTEM DOCUMENT</span>
                    <button
                      type="button"
                      onClick={handleStartCreatePage}
                      className="text-[10px] text-emerald-400 hover:text-emerald-300 font-bold flex items-center gap-1 cursor-pointer bg-transparent border-0"
                    >
                      <Plus className="w-3 h-3" /> Add Page
                    </button>
                  </div>
                  <div className="space-y-1.5 max-h-[300px] overflow-y-auto pr-1">
                    {dbPages.map((page) => {
                      const isSelected = selectedAdminPageId === page.id;
                      const isSystem = SYSTEM_PAGES.some(p => p.id === page.id);
                      return (
                        <button
                          key={page.id}
                          type="button"
                          onClick={() => handleSelectAdminPage(page.id)}
                          className={`w-full p-3 text-left transition-all flex items-center justify-between border cursor-pointer rounded-xl ${
                            isSelected
                              ? 'bg-emerald-500/10 border-emerald-500/40 text-white shadow-lg shadow-emerald-500/5'
                              : 'bg-zinc-900/40 border-zinc-900 hover:border-zinc-850 text-zinc-300'
                          }`}
                        >
                          <div className="min-w-0 flex-1 pr-2">
                            <div className="flex items-center gap-1.5">
                              <h4 className="text-xs font-bold truncate leading-snug">{page.label}</h4>
                              {!isSystem && (
                                <span className="bg-purple-950 text-purple-300 text-[8px] font-mono px-1 rounded uppercase tracking-wider scale-90 font-black">Custom</span>
                              )}
                            </div>
                            <span className="text-[9px] font-mono text-zinc-500 block mt-0.5 truncate">{page.id}</span>
                          </div>
                          <div className="flex items-center gap-1.5 flex-shrink-0">
                            <span className={`w-1.5 h-1.5 rounded-full ${isSystem ? 'bg-emerald-500' : 'bg-purple-400 animate-pulse'}`} />
                            <ChevronRight className="w-3.5 h-3.5 opacity-40" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[9.5px] text-zinc-650 leading-relaxed italic">
                    💡 Click a document above to pull its live content and parameters directly from Firestore, or click "Add Page" to create a new one.
                  </p>
                </div>

                {/* Right Column: Editor Workspace */}
                <div className="md:col-span-7 bg-zinc-900/20 border border-zinc-900 rounded-xl p-5 space-y-4">
                  {isCreatingNewPage ? (
                    <form onSubmit={handleCreatePage} className="space-y-4 animate-fadeIn">
                      <div className="flex items-center justify-between border-b border-zinc-900 pb-2">
                        <div>
                          <span className="text-[9px] font-mono text-zinc-500 uppercase">Create New Page</span>
                          <h4 className="text-xs font-black text-white font-mono mt-0.5">NEW CUSTOM DOCUMENT</h4>
                        </div>
                        <button
                          type="button"
                          onClick={() => setIsCreatingNewPage(false)}
                          className="text-[10px] text-zinc-500 hover:text-white bg-transparent border-0 cursor-pointer font-bold"
                        >
                          Cancel
                        </button>
                      </div>

                      <div className="space-y-3.5 pt-1">
                        <div className="space-y-1">
                          <label className="text-[10px] text-zinc-400 font-mono uppercase tracking-wider block font-bold">Document Slug (URL ID)</label>
                          <input
                            type="text"
                            required
                            placeholder="e.g. copyright-policy, about-us"
                            value={newPageId}
                            onChange={(e) => setNewPageId(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '-'))}
                            className="w-full bg-zinc-950 border border-zinc-850 rounded-xl px-4 py-3 text-xs text-white focus:outline-none focus:border-emerald-500 font-mono"
                          />
                          <p className="text-[8.5px] text-zinc-550 font-mono">Only alphanumeric characters and hyphens allowed. This will be the database URL identifier.</p>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[10px] text-zinc-400 font-mono uppercase tracking-wider block font-bold">Document Title</label>
                          <input
                            type="text"
                            required
                            placeholder="e.g. Copyright Policy"
                            value={newPageTitle}
                            onChange={(e) => setNewPageTitle(e.target.value)}
                            className="w-full bg-zinc-950 border border-zinc-850 rounded-xl px-4 py-3 text-xs text-white focus:outline-none focus:border-emerald-500"
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={pageIsSaving}
                          className="w-full py-3.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black font-extrabold text-xs uppercase rounded-xl tracking-wider cursor-pointer transition-all flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-500/10 border-0"
                        >
                          {pageIsSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5 animate-pulse" />}
                          <span>Create Document</span>
                        </button>
                      </div>
                    </form>
                  ) : selectedAdminPageId ? (
                    pageIsLoading ? (
                      <div className="flex flex-col items-center justify-center py-20 space-y-3">
                        <RefreshCw className="w-6 h-6 text-emerald-400 animate-spin" />
                        <span className="text-xs font-mono text-zinc-550">Pulling Document Data...</span>
                      </div>
                    ) : (
                      <form onSubmit={handleSaveAdminPage} className="space-y-4">
                        {/* Selected Header */}
                        <div className="flex items-center justify-between border-b border-zinc-900 pb-2">
                          <div>
                            <span className="text-[9px] font-mono text-zinc-500 uppercase">Document Workspace</span>
                            <h4 className="text-xs font-black text-white font-mono mt-0.5">{selectedAdminPageId}</h4>
                          </div>
                          {pageSaveSuccess && (
                            <span className="text-[9.5px] font-bold text-emerald-400 font-mono bg-emerald-950/40 border border-emerald-900 px-2 py-1 rounded">
                              Saved!
                            </span>
                          )}
                        </div>

                        {/* Interactive Mode Tabs */}
                        <div className="flex bg-zinc-950 p-1 rounded-xl border border-zinc-900">
                          <button
                            type="button"
                            onClick={() => setEditorTab('edit')}
                            className={`flex-1 py-2 text-[10px] font-black uppercase tracking-wider rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                              editorTab === 'edit'
                                ? 'bg-zinc-900 text-white shadow-sm border border-zinc-800'
                                : 'text-zinc-400 hover:text-white'
                            }`}
                          >
                            <Edit2 className="w-3.5 h-3.5" /> Edit Form
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditorTab('preview')}
                            className={`flex-1 py-2 text-[10px] font-black uppercase tracking-wider rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                              editorTab === 'preview'
                                ? 'bg-zinc-900 text-white shadow-sm border border-zinc-800'
                                : 'text-zinc-400 hover:text-white'
                            }`}
                          >
                            <Globe className="w-3.5 h-3.5" /> Live Mobile Preview
                          </button>
                        </div>

                        {editorTab === 'edit' ? (
                          <div className="space-y-4 animate-fadeIn">
                            {/* Title field */}
                            <div className="space-y-1.5">
                              <label className="text-[10px] font-bold text-zinc-400 font-mono uppercase tracking-wider block">Document Title</label>
                              <input
                                type="text"
                                required
                                value={pageTitle}
                                onChange={(e) => setPageTitle(e.target.value)}
                                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs focus:outline-hidden focus:border-white transition-all text-white"
                                placeholder="Enter page title..."
                              />
                            </div>

                            {/* Version field */}
                            <div className="space-y-1.5">
                              <label className="text-[10px] font-bold text-zinc-400 font-mono uppercase tracking-wider block">Document Version</label>
                              <input
                                type="text"
                                required
                                value={pageVersion}
                                onChange={(e) => setPageVersion(e.target.value)}
                                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs focus:outline-hidden focus:border-white transition-all text-white"
                                placeholder="e.g. 1.0.0, v2.1"
                              />
                            </div>

                            {/* Published toggle */}
                            <div className="flex items-center justify-between bg-zinc-900/50 border border-zinc-900 p-3 rounded-xl">
                              <div className="pr-3">
                                <label className="text-[10px] font-bold text-zinc-300 font-sans block">Published Status</label>
                                <span className="text-[9px] text-zinc-550 font-mono block mt-0.5">
                                  {pagePublished ? 'Visible to normal users in App' : 'Draft / hidden from users'}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setPagePublished(!pagePublished)}
                                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                                  pagePublished ? 'bg-emerald-500' : 'bg-zinc-800'
                                }`}
                              >
                                <span
                                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                                    pagePublished ? 'translate-x-5' : 'translate-x-0'
                                  }`}
                                />
                              </button>
                            </div>

                            {/* Content text area */}
                            <div className="space-y-1.5">
                              <label className="text-[10px] font-bold text-zinc-400 font-mono uppercase tracking-wider block">Page Content</label>
                              <textarea
                                value={pageContent}
                                onChange={(e) => setPageContent(e.target.value)}
                                rows={8}
                                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs focus:outline-hidden focus:border-white transition-all text-white font-sans resize-y min-h-[160px]"
                                placeholder="Type page content here (supports multi-line text)..."
                              />
                            </div>
                          </div>
                        ) : (
                          /* Highly-crafted Simulated Phone Viewport for the absolute exact UI match of terms of service screen */
                          <div className="p-1 sm:p-2 bg-zinc-950 border border-zinc-850 rounded-[36px] overflow-hidden shadow-2xl max-w-sm mx-auto my-2 animate-fadeIn">
                            <div className="bg-white text-zinc-900 aspect-[9/16] rounded-[28px] overflow-hidden flex flex-col relative shadow-inner select-none font-sans border border-zinc-250">
                              {/* Smartphone Status Bar simulation */}
                              <div className="bg-white px-5 pt-2 pb-1 flex justify-between items-center text-[10px] font-extrabold font-mono text-zinc-800 border-b border-zinc-100">
                                <span>3:14 PM</span>
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[8px] uppercase">4G LTE</span>
                                  <div className="w-5 h-2.5 border border-zinc-800 rounded-xs p-0.5 flex items-center">
                                    <div className="w-3.5 h-full bg-zinc-800 rounded-2xs" />
                                  </div>
                                </div>
                              </div>

                              {/* Smartphone App Header (matching Terms of Service screenshot) */}
                              <div className="bg-white px-4 py-3 flex items-center justify-between border-b border-zinc-100">
                                <div className="flex items-center gap-3">
                                  {/* Actual Sumora S Logo Icon */}
                                  <SumoraLogo className="w-7 h-7 rounded-lg overflow-hidden shadow-sm shrink-0" />
                                  <span className="text-[15px] font-black tracking-tight text-zinc-950">{pageTitle || 'Terms of Service'}</span>
                                </div>
                                <button type="button" className="p-1.5 hover:bg-zinc-100 rounded-full text-zinc-500">
                                  <X className="w-4 h-4 stroke-[2.5px]" />
                                </button>
                              </div>

                              {/* Table of Contents Accordion bar */}
                              <div className="bg-zinc-50 px-4 py-2.5 flex items-center justify-between border-b border-zinc-100 text-xs font-semibold text-zinc-700">
                                <span>Table of contents</span>
                                <span className="text-zinc-400 font-normal text-lg leading-none">+</span>
                              </div>

                              {/* Document Body Viewport (Scrollable) */}
                              <div className="flex-1 overflow-y-auto px-5 py-8 text-left space-y-6">
                                {/* Giant display heading */}
                                <div className="text-center space-y-2 mb-8">
                                  <h1 className="text-[34px] font-black text-zinc-950 tracking-tighter leading-none font-sans">
                                    {pageTitle || 'Terms of Service'}
                                  </h1>
                                  <p className="text-[9.5px] font-black tracking-widest text-zinc-400 uppercase font-mono">
                                    LAST UPDATED: {pageVersion ? pageVersion.toUpperCase() : 'JUNE 2026'}
                                  </p>
                                </div>

                                {/* Formatted Paragraphs matching legal terms layout */}
                                <div className="space-y-4 text-xs leading-relaxed text-zinc-700">
                                  {pageContent.trim() ? (
                                    pageContent.split(/\n\s*\n/).filter(p => p.trim() !== '').map((p, idx) => {
                                      const isHeading = p.trim().match(/^[0-9]+\.\s+[A-Z\s]{4,}/);
                                      if (isHeading) {
                                        return (
                                          <h4 key={idx} className="text-[11px] font-black text-zinc-950 uppercase tracking-widest pt-3 border-t border-zinc-100 font-mono">
                                            {p.trim()}
                                          </h4>
                                        );
                                      }
                                      return (
                                        <p key={idx} className="whitespace-pre-line text-zinc-650 font-normal">
                                          {p}
                                        </p>
                                      );
                                    })
                                  ) : (
                                    <div className="py-12 text-center space-y-2 text-zinc-400">
                                      <p className="italic">This document has no content yet.</p>
                                      <p className="text-[10px]">Type something in the form to see it rendered here.</p>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                        )}

                        {/* Actions Row */}
                        <div className="flex items-center justify-between pt-2 border-t border-zinc-900 w-full">
                          <div>
                            {!SYSTEM_PAGES.some(p => p.id === selectedAdminPageId) && (
                              <button
                                type="button"
                                onClick={handleDeletePage}
                                disabled={isDeletingPage}
                                className="px-3.5 py-2 rounded-full bg-rose-950/20 hover:bg-rose-900/30 text-rose-400 hover:text-rose-300 border border-rose-900/50 text-[10px] font-black uppercase transition-all cursor-pointer flex items-center gap-1"
                              >
                                {isDeletingPage ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                                <span>Delete Page</span>
                              </button>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedAdminPageId(null)}
                              className="px-3.5 py-2 rounded-full bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 text-zinc-400 text-[10px] font-bold uppercase transition-all cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              disabled={pageIsSaving || !pageTitle.trim()}
                              className="px-4 py-2 rounded-full bg-white text-black hover:bg-zinc-200 disabled:opacity-40 text-[10px] font-black uppercase transition-all flex items-center gap-1 cursor-pointer active:scale-97 border-0"
                            >
                            {pageIsSaving ? (
                              <>
                                <RefreshCw className="w-3 h-3 animate-spin" /> Saving...
                              </>
                            ) : (
                              <>
                                <Save className="w-3.5 h-3.5 stroke-[2.5px]" /> Save Changes
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </form>
                    )
                  ) : (
                    <div className="flex flex-col items-center justify-center py-24 text-center space-y-3.5 px-4">
                      <div className="w-10 h-10 rounded-full bg-zinc-900 flex items-center justify-center border border-zinc-850">
                        <FileText className="w-5 h-5 text-zinc-600" />
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-zinc-300">Document Workspace Idle</h4>
                        <p className="text-[10px] text-zinc-550 max-w-xs mt-1 leading-normal font-sans">
                          Select one of the system documents from the list on the left to pull live contents and modify its values.
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* PUBLISH NEW PIN CURATION FORM */}
            <div className="p-6 bg-zinc-950 border border-zinc-900 rounded-2xl space-y-4 shadow-xl">
              <div className="border-b border-zinc-900 pb-2 flex items-center justify-between">
                <h3 className="font-extrabold text-sm text-white flex items-center gap-2">
                  <Plus className="w-4 h-4 text-zinc-300 stroke-[3px]" /> Publish New Curation
                </h3>
                <span className="text-[10px] text-zinc-550 font-mono uppercase tracking-widest">REAL-TIME FIRESTORE PUBLISHING</span>
              </div>

              <form onSubmit={handlePublishPost} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Title field */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-zinc-400 font-mono uppercase tracking-wider">Title *</label>
                    <input
                      type="text"
                      required
                      placeholder="Enter beautiful title..."
                      value={pubTitle}
                      onChange={(e) => setPubTitle(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs focus:outline-hidden focus:border-white focus:ring-1 focus:ring-white transition-all text-white"
                    />
                  </div>

                  {/* Image URL field */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-zinc-400 font-mono uppercase tracking-wider">Image URL *</label>
                    <input
                      type="url"
                      required
                      placeholder="https://images.unsplash.com/... or similar"
                      value={pubImageUrl}
                      onChange={(e) => setPubImageUrl(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs focus:outline-hidden focus:border-white focus:ring-1 focus:ring-white transition-all text-white"
                    />
                    {pubImageUrl && (
                      <div className="mt-1 flex items-center gap-1.5">
                        {validateImageUrl(pubImageUrl) ? (
                          <span className="text-[10px] text-emerald-400 font-medium flex items-center gap-1">
                            <Check className="w-3.5 h-3.5" /> Direct URL format valid
                          </span>
                        ) : (
                          <span className="text-[10px] text-rose-400 font-medium flex items-center gap-1">
                            <X className="w-3.5 h-3.5" /> Invalid Image URL (.jpg, .jpeg, .png, .webp required)
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Caption field */}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-zinc-400 font-mono uppercase tracking-wider">Caption Description</label>
                  <textarea
                    placeholder="Describe this beautiful artwork or photograph for the community..."
                    rows={2}
                    value={pubCaption}
                    onChange={(e) => setPubCaption(e.target.value)}
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs focus:outline-hidden focus:border-white focus:ring-1 focus:ring-white transition-all text-white resize-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Category Selection Dropdown */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-zinc-400 font-mono uppercase tracking-wider">Category</label>
                    <select
                      value={pubCategory}
                      onChange={(e) => {
                        if (e.target.value === 'ADD_NEW_OPTION') {
                          setIsAddingCustomCategory(true);
                        } else {
                          setPubCategory(e.target.value);
                          setIsAddingCustomCategory(false);
                        }
                      }}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-2.5 text-xs focus:outline-hidden focus:border-white transition-all text-white appearance-none"
                    >
                      {allCategories.filter(c => c !== 'All').map(cat => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                      <option value="ADD_NEW_OPTION">+ Add Custom Category...</option>
                    </select>

                    {isAddingCustomCategory && (
                      <div className="mt-2 p-3.5 rounded-xl bg-zinc-950/95 border border-zinc-900 space-y-2 animate-fadeIn">
                        <label className="text-[9px] font-bold text-zinc-400 font-mono uppercase tracking-wider block">Create New Category</label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            placeholder="e.g. Minimalist, 3D Render"
                            value={newCategoryTyped}
                            onChange={(e) => setNewCategoryTyped(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddNewCategoryConfirm();
                              }
                            }}
                            className="flex-1 bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-hidden focus:border-zinc-700"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={handleAddNewCategoryConfirm}
                            className="px-3 py-1.5 rounded-lg bg-white text-black font-black text-[10px] hover:bg-zinc-200 transition-all cursor-pointer"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setIsAddingCustomCategory(false);
                              setNewCategoryTyped('');
                              const fallback = allCategories.filter(c => c !== 'All')[0] || 'Spiritual';
                              setPubCategory(fallback);
                            }}
                            className="px-2 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white text-[10px] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Tags input string */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-zinc-400 font-mono uppercase tracking-wider">Tags (Comma-separated)</label>
                    <input
                      type="text"
                      placeholder="e.g. spiritual, krishnalove, modern"
                      value={pubTags}
                      onChange={(e) => setPubTags(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs focus:outline-hidden focus:border-white focus:ring-1 focus:ring-white transition-all text-white"
                    />
                  </div>
                </div>

                {/* Real-time image URL preview box */}
                {pubImageUrl && (
                  <div className="space-y-2.5 p-4 bg-zinc-950/80 rounded-2xl border border-zinc-900 shadow-inner">
                    <div className="flex items-center justify-between text-[10px] font-mono font-bold">
                      <span className="text-zinc-500 uppercase tracking-widest">LIVE DISCOVER WORKSPACE PREVIEW</span>
                      {validateImageUrl(pubImageUrl) ? (
                        <span className="text-emerald-400 flex items-center gap-1.5 px-2 py-0.5 bg-emerald-950/30 border border-emerald-900 rounded-md">
                          <Check className="w-3 h-3 stroke-[3.5px]" /> FORMAT VALID
                        </span>
                      ) : (
                        <span className="text-rose-400 flex items-center gap-1.5 px-2 py-0.5 bg-rose-950/30 border border-rose-900 rounded-md">
                          <X className="w-3 h-3 stroke-[3.5px]" /> DIRECT IMAGE EXTENSION REQUIRED
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row gap-4.5 items-start pt-1">
                      {/* Interactive dynamic preview card */}
                      <div className="relative w-full sm:w-40 bg-zinc-900 rounded-xl overflow-hidden border border-zinc-850 flex-shrink-0 shadow-md">
                        <img
                          src={pubImageUrl || undefined}
                          alt="Curation Live Preview"
                          referrerPolicy="no-referrer"
                          className="w-full h-auto block object-cover max-h-64 sm:max-h-56"
                          onLoad={(e) => {
                            const img = e.currentTarget;
                            const w = img.naturalWidth;
                            const h = img.naturalHeight;
                            setImageMeta({ width: w, height: h, ratio: (w / h).toFixed(2) });
                            setPreviewLoaded(true);
                          }}
                          onError={() => {
                            setPreviewLoaded(false);
                            setImageMeta(null);
                          }}
                        />
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-zinc-950/90 to-transparent p-2">
                          <span className="bg-white/95 text-zinc-950 text-[8px] font-black px-1.5 py-0.5 rounded-full uppercase scale-90 inline-block">{pubCategory}</span>
                        </div>
                      </div>

                      {/* Dimensions Metadata & Live Text Details */}
                      <div className="flex-1 space-y-2.5 min-w-0">
                        <div>
                          <h4 className="text-xs font-black text-white truncate">{pubTitle || 'Curation Title placeholder'}</h4>
                          <p className="text-[10.5px] text-zinc-400 line-clamp-2 mt-0.5 leading-relaxed">{pubCaption || 'No caption description provided.'}</p>
                        </div>
                        
                        {pubTags && (
                          <div className="flex flex-wrap gap-1">
                            {pubTags.split(',').map((tag, idx) => (
                              tag.trim() && (
                                <span key={idx} className="bg-zinc-900 text-zinc-400 text-[9px] px-2 py-0.5 rounded-md font-mono border border-zinc-850/50">
                                  #{tag.trim().toLowerCase()}
                                </span>
                              )
                            ))}
                          </div>
                        )}

                        {/* Image Geometry Info Badge */}
                        {previewLoaded && imageMeta ? (
                          <div className="pt-2 border-t border-zinc-900 space-y-1.5">
                            <div className="text-[9px] font-mono text-zinc-550 uppercase tracking-wider">NATURAL LOADED SIZE:</div>
                            <div className="inline-flex flex-wrap items-center gap-2 px-2.5 py-1.5 bg-zinc-900 border border-zinc-850 rounded-lg text-[9.5px] font-mono text-zinc-200">
                              <span className="text-emerald-400 font-black">{imageMeta.width}w</span> 
                              <span className="text-zinc-650">x</span> 
                              <span className="text-emerald-400 font-black">{imageMeta.height}h</span>
                              <span className="text-zinc-600">|</span>
                              <span className="text-zinc-400">Ratio: <strong className="text-white">{imageMeta.ratio}</strong></span>
                            </div>
                            <p className="text-[9px] text-zinc-500 italic mt-1 leading-normal">
                              🎯 Real-time render preserves native proportions without stretch or cropping.
                            </p>
                          </div>
                        ) : (
                          <div className="pt-2 text-[9px] text-zinc-550 italic font-sans flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-yellow-500 animate-pulse"></span>
                            Waiting for image resolution metadata... Ensure image is a valid direct link.
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Form submit/Publish buttons row */}
                <div className="flex items-center justify-end pt-2 border-t border-zinc-900 gap-3">
                  {pubSuccess && (
                    <span className="text-[10px] font-bold text-emerald-400 font-mono mr-auto flex items-center gap-1 bg-emerald-950/40 border border-emerald-900 px-3 py-1.5 rounded-lg">
                      <Check className="w-3.5 h-3.5" /> Published successfully!
                    </span>
                  )}
                  <button
                    type="submit"
                    disabled={isPublishing || !pubTitle.trim() || !pubImageUrl.trim()}
                    className="px-5 py-2.5 rounded-full bg-white hover:bg-zinc-200 disabled:opacity-40 text-black font-black text-xs transition-all flex items-center gap-1 cursor-pointer active:scale-97"
                  >
                    {isPublishing ? (
                      <>
                        <Sparkles className="w-3.5 h-3.5 animate-spin" /> Publishing...
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5 stroke-[3px]" /> Publish Pin
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>

            {/* BROADCAST PUSH NOTIFICATION (FCM) FORM */}
            <div className="p-6 bg-zinc-950 border border-zinc-900 rounded-2xl space-y-4 shadow-xl">
              <div className="border-b border-zinc-900 pb-2 flex items-center justify-between">
                <h3 className="font-extrabold text-sm text-white flex items-center gap-2">
                  <Bell className="w-4 h-4 text-zinc-300" /> Broadcast Push Notification (FCM)
                </h3>
                <span className="text-[10px] text-zinc-550 font-mono uppercase tracking-widest">PRODUCTION FCM MULTICAST BROADCASTER</span>
              </div>

              <form onSubmit={handleSendFcmBroadcast} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Notification Title */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-zinc-400 font-mono uppercase tracking-wider">Notification Title *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. New spiritual curation uploaded!"
                      value={pushTitle}
                      onChange={(e) => setPushTitle(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs focus:outline-hidden focus:border-white focus:ring-1 focus:ring-white transition-all text-white"
                    />
                  </div>

                  {/* Optional Image Url */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-zinc-400 font-mono uppercase tracking-wider">Notification Image URL (Optional)</label>
                    <input
                      type="text"
                      placeholder="https://images.unsplash.com/... or blank"
                      value={pushImageUrl}
                      onChange={(e) => setPushImageUrl(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs focus:outline-hidden focus:border-white focus:ring-1 focus:ring-white transition-all text-white"
                    />
                  </div>
                </div>

                {/* Message Body */}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-zinc-400 font-mono uppercase tracking-wider">Message Description *</label>
                  <textarea
                    required
                    rows={2}
                    placeholder="Type the message body to push on all devices..."
                    value={pushMessage}
                    onChange={(e) => setPushMessage(e.target.value)}
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs focus:outline-hidden focus:border-white focus:ring-1 focus:ring-white transition-all text-white resize-none"
                  />
                </div>

                {/* Deep-Linked post picker */}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-zinc-400 font-mono uppercase tracking-wider">Post Link Tapping Redirection (Optional)</label>
                  <select
                    value={pushPostId}
                    onChange={(e) => setPushPostId(e.target.value)}
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-2.5 text-xs focus:outline-hidden focus:border-white transition-all text-white"
                  >
                    <option value="">No redirect (Opens standard App layout)</option>
                    {allPins.map(pin => (
                      <option key={pin.id} value={pin.id}>
                        {pin.title ? `"${pin.title}" (${pin.category || 'All'})` : `Post ID: ${pin.id}`}
                      </option>
                    ))}
                  </select>
                  <p className="text-[9.5px] text-zinc-550 leading-relaxed">
                    💡 Clicking the notification on device will instantly pop up details for this selected curation post.
                  </p>
                </div>

                {/* Error/Success Feedbacks */}
                {pushResult && (
                  <motion.div
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`p-4 rounded-2xl border text-xs leading-relaxed space-y-2 ${
                      !pushResult.success
                        ? 'bg-rose-950/30 border-rose-900/60 text-rose-300'
                        : pushResult.simulated
                          ? 'bg-amber-950/20 border-amber-900/50 text-amber-300'
                          : 'bg-emerald-950/30 border-emerald-900/60 text-emerald-300'
                    }`}
                  >
                    <div className="flex gap-2 items-start">
                      {!pushResult.success ? (
                        <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5 text-rose-400" />
                      ) : pushResult.simulated ? (
                        <Sparkles className="w-4 h-4 flex-shrink-0 mt-0.5 text-amber-400" />
                      ) : (
                        <Check className="w-4 h-4 flex-shrink-0 mt-0.5 text-emerald-400" />
                      )}
                      <div>
                        <p className="font-extrabold font-sans tracking-wide uppercase text-[10.5px]">
                          {!pushResult.success 
                            ? 'Transmission Failed' 
                            : pushResult.simulated 
                              ? 'Sandbox Mode Active' 
                              : 'Real Broadcast Dispatched!'}
                        </p>
                        <p className="text-[11px] mt-1 font-medium leading-relaxed">
                          {pushResult.message}
                        </p>
                      </div>
                    </div>

                    {/* Step-by-step guidance block for sandbox simulation configuration */}
                    {pushResult.success && pushResult.simulated && !pushResult.isConfigured && (
                      <div className="mt-3 pt-3 border-t border-amber-900/30 bg-black/40 p-3 rounded-xl space-y-2 text-[10px] text-zinc-300 font-sans">
                        <p className="font-bold text-amber-400">💡 Mobile Push Se Real Notification Kaise Bhejein:</p>
                        <ol className="list-decimal list-inside space-y-1.5 text-zinc-400 font-medium">
                          <li>Head to <a href="https://console.firebase.google.com/" target="_blank" rel="noreferrer" className="text-white underline hover:text-amber-400">Firebase Console</a>, aur apna project <span className="text-white font-semibold">vedo-6afb8</span> select karein.</li>
                          <li><span className="text-white font-semibold">Project Settings ➔ Service Accounts</span> tab par jayein.</li>
                          <li><span className="text-white font-semibold">"Generate New Private Key"</span> button par click karke JSON credential file download karein.</li>
                          <li>Us JSON file ka pura content copy karein.</li>
                          <li>AI Studio panel me upar right side me <span className="text-white font-semibold">Settings / Environment Variables</span> me jayein.</li>
                          <li>Naya variable add karein: Name: <code className="bg-zinc-900 text-amber-400 px-1 py-0.5 rounded font-mono text-[9px]">FIREBASE_SERVICE_ACCOUNT_KEY</code>, aur Value me copy kiya hua JSON paste karke save karein.</li>
                        </ol>
                        <p className="text-[9px] text-amber-500/80 font-medium italic mt-1">
                          Note: Settings me value save karne ke baad, aapka preview app direct aapke real devices par real push notifications bhejne lagega!
                        </p>
                      </div>
                    )}
                  </motion.div>
                )}

                {/* Cancel/Submit actions row */}
                <div className="flex items-center justify-end pt-2 border-t border-zinc-900">
                  <button
                    type="submit"
                    disabled={sendingPush || !pushTitle.trim() || !pushMessage.trim()}
                    className="px-5 py-2.5 rounded-full bg-white hover:bg-zinc-200 disabled:opacity-40 text-black font-black text-xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-97"
                  >
                    {sendingPush ? (
                      <>
                        <Sparkles className="w-3.5 h-3.5 animate-spin" /> Broadcasting...
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5" /> Broadcast Push Notification
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>

            {/* Curation Moderation Board */}
            <div className="space-y-3 pt-2">
              <div className="flex items-baseline justify-between border-b border-zinc-900 pb-2.5">
                <h3 className="font-extrabold text-xs text-zinc-400 font-mono uppercase tracking-widest">System Pins Directory</h3>
                <span className="text-[9px] text-zinc-550 font-mono">{allPins.length} curations online</span>
              </div>

              <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                {allPins.length === 0 ? (
                  <p className="text-zinc-650 text-xs italic py-6 text-center">No catalog elements online. Seed or upload custom pins!</p>
                ) : (
                  allPins.map(pin => {
                    const isPinEditing = editingPinId === pin.id;
                    return (
                      <div key={pin.id} className="bg-zinc-950/70 border border-zinc-900 p-4 rounded-2xl hover:border-zinc-800 transition-all">
                        {isPinEditing ? (
                          <div className="space-y-3.5">
                            <div className="flex items-center gap-3">
                              <img
                                src={(pin.thumbnailUrl || pin.imageUrl) || undefined}
                                alt={pin.title}
                                referrerPolicy="no-referrer"
                                className="w-10 h-10 rounded-xl object-cover"
                              />
                              <span className="text-[10px] font-mono text-zinc-500 uppercase">Updating Pin: {pin.id}</span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className="text-[9px] font-mono text-zinc-450 block mb-1">TITLE</label>
                                <input
                                  type="text"
                                  value={editTitle}
                                  onChange={(e) => setEditTitle(e.target.value)}
                                  className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-white"
                                />
                              </div>
                              <div>
                                <label className="text-[9px] font-mono text-zinc-450 block mb-1">CATEGORY</label>
                                <input
                                  type="text"
                                  value={editCategory}
                                  onChange={(e) => setEditCategory(e.target.value)}
                                  className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-white"
                                />
                              </div>
                            </div>
                            <div>
                              <label className="text-[9px] font-mono text-zinc-450 block mb-1">DESCRIPTION</label>
                              <textarea
                                value={editDesc}
                                onChange={(e) => setEditDesc(e.target.value)}
                                className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-white min-h-12"
                              />
                            </div>
                            <div className="flex gap-2 justify-end pt-1">
                              <button
                                onClick={() => {
                                  if (!editTitle.trim()) {
                                    alert("Title cannot be empty!");
                                    return;
                                  }
                                  if (onEditPin) {
                                    onEditPin(pin.id, {
                                      title: editTitle.trim(),
                                      description: editDesc.trim(),
                                      category: editCategory.trim()
                                    });
                                    setEditingPinId(null);
                                    setAdminNotification(`Successfully updated Pin [ID: ${pin.id}]!`);
                                  }
                                }}
                                className="px-3.5 py-1.5 rounded-full bg-white text-zinc-950 font-black text-[10px] uppercase cursor-pointer"
                              >
                                Save
                              </button>
                              <button
                                onClick={() => setEditingPinId(null)}
                                className="px-3.5 py-1.5 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-450 font-bold text-[10px] uppercase cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex gap-4 items-center justify-between w-full">
                            <div className="flex gap-3.5 items-center min-w-0 flex-1">
                              <img
                                src={(pin.thumbnailUrl || pin.imageUrl) || undefined}
                                alt={pin.title}
                                referrerPolicy="no-referrer"
                                className="w-12 h-12 rounded-xl object-cover bg-zinc-900 border border-zinc-850 flex-shrink-0"
                              />
                              <div className="min-w-0 flex-1">
                                <h4 className="font-bold text-xs truncate text-zinc-200">{pin.title}</h4>
                                <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[9.5px] font-mono text-zinc-500">
                                  <span className="bg-zinc-900 px-2 py-0.5 rounded-md border border-zinc-850 uppercase text-[8px] font-sans font-bold text-zinc-400">{pin.category}</span>
                                  <span>Curated by: {pin.author.name}</span>
                                </div>
                                <div className="mt-1.5 flex items-center gap-1.5 max-w-md">
                                  <span className="text-[9px] font-mono text-zinc-550 uppercase flex-shrink-0">URL:</span>
                                  <input
                                    type="text"
                                    readOnly
                                    value={pin.imageUrl}
                                    onClick={(e) => {
                                      const inputEl = e.currentTarget;
                                      inputEl.select();
                                      if (navigator.clipboard) {
                                        navigator.clipboard.writeText(pin.imageUrl);
                                      }
                                    }}
                                    className="text-[9px] font-mono text-zinc-400 bg-zinc-900 border border-zinc-850 px-2 py-0.5 rounded w-full select-all focus:outline-hidden focus:border-zinc-700 focus:text-white cursor-pointer truncate"
                                    title="Click to copy Image URL"
                                  />
                                </div>
                              </div>
                            </div>

                            <div className="flex gap-2 flex-shrink-0">
                              <button
                                onClick={() => {
                                  setEditingPinId(pin.id);
                                  setEditTitle(pin.title);
                                  setEditDesc(pin.description || '');
                                  setEditCategory(pin.category);
                                }}
                                className="px-3 py-1.5 rounded-full bg-zinc-90 w bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-350 font-bold text-[10px] uppercase cursor-pointer transition-all flex items-center gap-1"
                              >
                                <Edit2 className="w-3 h-3" />
                                <span>Edit</span>
                              </button>
                              <button
                                onClick={() => {
                                  if (onDeletePin) {
                                    onDeletePin(pin.id);
                                    setAdminNotification(`Successfully removed Pin [ID: ${pin.id}] from feed.`);
                                  } else {
                                    alert("Delete trigger missed.");
                                  }
                                }}
                                className="px-3 py-1.5 rounded-full bg-zinc-900 hover:bg-white hover:text-black border border-zinc-800 text-zinc-300 font-bold text-[10px] uppercase cursor-pointer transition-all flex items-center gap-1"
                                title="Moderate Curation"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Delete</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Quick Seeds Suggestions block */}
            <div className="p-4 bg-zinc-950 border border-zinc-880 rounded-2xl space-y-3.5 shadow-xl">
              <div>
                <h3 className="font-extrabold text-xs text-white font-sans flex items-center gap-1">
                  <Sparkles className="w-4 h-4 text-zinc-300" /> Administrative Notice
                </h3>
                <p className="text-[10px] text-zinc-500 font-sans mt-0.5 leading-relaxed">
                  Sumora application console is active and fully managed. System seeds and pin libraries are safely synchronized with the secure default Firebase Cloud Firestore database.
                </p>
              </div>
            </div>

          </motion.div>
        ) : (
          /* PROFILE DETAILS SCREEN */
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex flex-col w-full max-w-lg mx-auto text-left relative -mt-4"
          >
            {/* Header: Username */}
            <div className="flex items-center justify-between mb-4 px-4">
              <h2 className="text-xl font-bold text-white flex items-center gap-1 font-sans">
                {dbUserProfile?.username || currentUser.displayName || 'user'} <span className="text-xs ml-1 opacity-50">▼</span>
              </h2>
            </div>

            {/* Profile Image and Stats */}
            <div className="flex items-center gap-6 mb-4 px-4">
              <div 
                 className="relative group cursor-pointer shrink-0"
                 onClick={() => {
                    const letter = prompt('Enter a single letter for your profile picture:');
                    if (letter && letter.length === 1) {
                       if (isRealFirebase && db && currentUser) {
                           const userRef = doc(db, 'users', currentUser.uid);
                           setDoc(userRef, { photoLetter: letter.toUpperCase() }, { merge: true });
                       }
                    }
                 }}
                 title="Tap to change profile letter"
              >
                <div className="w-16 h-16 rounded-full bg-gradient-to-tr from-purple-600 via-pink-500 to-blue-500 flex items-center justify-center text-4xl font-bold text-white shadow-lg overflow-hidden border-2 border-zinc-900">
                  {dbUserProfile?.photoLetter ? (
                    dbUserProfile.photoLetter
                  ) : (
                    currentUser.displayName?.charAt(0) || currentUser.email?.charAt(0).toUpperCase() || 'S'
                  )}
                </div>
                <div className="absolute bottom-0 right-0 w-6 h-6 bg-blue-500 rounded-full flex items-center justify-center text-white border-2 border-black">
                   <Plus className="w-4 h-4" />
                </div>
              </div>

              <div className="flex gap-8 flex-1 justify-center text-center pr-4">
                 <div className="flex flex-col">
                    <span className="text-lg font-bold text-white">{myUploads.length}</span>
                    <span className="text-[11px] text-zinc-400">posts</span>
                 </div>
                 {/* Followers and Following removed as requested */}
              </div>
            </div>

            {/* Bio Section */}
            <div className="mb-4 text-sm px-4">
              <h3 className="font-bold text-white mb-1">@{dbUserProfile?.username || currentUser.displayName || 'user'}</h3>
              <p className="text-zinc-200 leading-snug whitespace-pre-wrap max-w-xs break-words">
                 {dbUserProfile?.bio || ''}
              </p>
              {dbUserProfile?.link && (
                <a href="#" className="text-blue-400 flex items-center gap-1 mt-1 font-medium">
                  <span className="text-xs">🔗</span> {dbUserProfile.link}
                </a>
              )}
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-2 mb-8 px-4">
              <button
                onClick={() => setIsEditingUsername(true)}
                className="flex-1 py-1.5 bg-zinc-800 text-white font-semibold rounded-lg text-sm hover:bg-zinc-700 transition-colors"
              >
                Edit profile
              </button>
              {currentUser?.isAdmin && (
                <button
                  onClick={() => setShowAdminPanel(true)}
                  className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white flex items-center justify-center transition-colors"
                  title="Admin Panel"
                >
                   <ShieldCheck className="w-5 h-5" />
                </button>
              )}
              <button
                onClick={handleLogoutAction}
                className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-rose-500 flex items-center justify-center transition-colors"
                title="Logout"
              >
                 <LogOut className="w-5 h-5" />
              </button>
            </div>

            {/* Edit Profile Modal */}
            <AnimatePresence>
              {isEditingUsername && (
                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 px-4 backdrop-blur-sm"
                >
                  <motion.div 
                    initial={{ scale: 0.95 }}
                    animate={{ scale: 1 }}
                    exit={{ scale: 0.95 }}
                    className="w-full max-w-sm bg-zinc-900 rounded-2xl p-6 border border-zinc-800 shadow-2xl"
                  >
                     <h3 className="text-xl font-bold text-white mb-5 font-sans">Edit Profile</h3>
                     
                     <div className="space-y-4">
                       <div>
                         <label className="text-xs text-zinc-400 font-semibold block mb-1">Username (must be available)</label>
                         <input 
                           type="text"
                           value={tempUsername}
                           onChange={(e) => setTempUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, ''))}
                           className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-zinc-500" 
                         />
                       </div>
                       <div>
                         <label className="text-xs text-zinc-400 font-semibold block mb-1">Bio (Max 100 characters)</label>
                         <textarea 
                           maxLength={100}
                           rows={3}
                           id="editBioInput"
                           defaultValue={dbUserProfile?.bio || ''}
                           className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-zinc-500 resize-none" 
                         />
                       </div>
                       <div>
                         <label className="text-xs text-zinc-400 font-semibold block mb-1">Email (Read Only)</label>
                         <input 
                           type="email" 
                           value={dbUserProfile?.email || currentUser.email || ''}
                           readOnly
                           className="w-full bg-zinc-900/50 border border-zinc-800 text-zinc-500 rounded-xl px-3.5 py-2.5 text-sm cursor-not-allowed" 
                         />
                       </div>
                     </div>

                     {usernameMessage && (
                        <p className="text-xs text-rose-400 font-medium mt-3 bg-rose-950/30 px-3 py-1.5 rounded-lg">
                          {usernameMessage}
                        </p>
                     )}

                     <div className="flex gap-3 mt-6">
                        <button 
                           onClick={() => setIsEditingUsername(false)}
                           className="flex-1 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white font-bold transition-colors"
                        >
                           Cancel
                        </button>
                        <button 
                           onClick={async () => {
                             const bioVal = (document.getElementById('editBioInput') as HTMLTextAreaElement)?.value || '';
                             await handleSaveProfile(tempUsername, bioVal);
                           }}
                           disabled={isSavingUsername}
                           className="flex-1 py-2.5 rounded-xl bg-white hover:bg-zinc-200 text-black font-bold transition-colors flex justify-center items-center gap-2"
                        >
                           {isSavingUsername ? (
                             <Sparkles className="w-4 h-4 animate-spin" />
                           ) : (
                             "Save"
                           )}
                        </button>
                     </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* TAB SELECTOR: Uploads, Saved, Liked */}
            <div className="flex items-center justify-around border-b border-zinc-850 w-full mb-1">
              <button
                onClick={() => setActiveSubTab('uploads')}
                className={`pb-3 pt-3 flex-1 flex justify-center items-center transition-all focus:outline-none relative cursor-pointer ${
                  activeSubTab === 'uploads' ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
                }`}
                title="Posts"
              >
                <svg aria-label="Posts" className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2.982c-4.975 0-9.018 4.043-9.018 9.018 0 4.975 4.043 9.018 9.018 9.018 4.975 0 9.018-4.043 9.018-9.018 0-4.975-4.043-9.018-9.018-9.018zm0 16.536c-4.146 0-7.518-3.372-7.518-7.518 0-4.146 3.372-7.518 7.518-7.518 4.146 0 7.518 3.372 7.518 7.518 0 4.146-3.372 7.518-7.518 7.518zM8.5 7.5h7c.553 0 1 .447 1 1v7c0 .553-.447 1-1 1h-7c-.553 0-1-.447-1-1v-7c0-.553.447-1 1-1zm6 7.5v-6h-5v6h5z"></path></svg>
                {activeSubTab === 'uploads' && (
                  <motion.div layoutId="profileTabs" className="absolute bottom-0 left-0 right-0 h-0.5 bg-white" />
                )}
              </button>

              <button
                onClick={() => setActiveSubTab('saved')}
                className={`pb-3 pt-3 flex-1 flex justify-center items-center transition-all focus:outline-none relative cursor-pointer ${
                  activeSubTab === 'saved' ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
                }`}
                title="Saved"
              >
                <svg aria-label="Saved" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><polygon points="5 3 19 3 19 21 12 16 5 21 5 3"></polygon></svg>
                {activeSubTab === 'saved' && (
                  <motion.div layoutId="profileTabs" className="absolute bottom-0 left-0 right-0 h-0.5 bg-white" />
                )}
              </button>

              <button
                onClick={() => setActiveSubTab('liked')}
                className={`pb-3 pt-3 flex-1 flex justify-center items-center transition-all focus:outline-none relative cursor-pointer ${
                  activeSubTab === 'liked' ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
                }`}
                title="Liked"
              >
                <svg aria-label="Liked" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>
                {activeSubTab === 'liked' && (
                  <motion.div layoutId="profileTabs" className="absolute bottom-0 left-0 right-0 h-0.5 bg-white" />
                )}
              </button>
            </div>

            {/* MASONRY FEED OF SELECTED SUBTAB */}
            {activeSubTab === 'uploads' ? (
              myUploads.length === 0 ? (
                <div className="text-center py-12 px-4 bg-zinc-950/20 border border-zinc-850 rounded-3xl w-full">
                  <ImageIcon className="w-8 h-8 text-zinc-700 mx-auto mb-3" />
                  <p className="text-zinc-400 font-bold mb-1">No uploads yet</p>
                  <p className="text-zinc-600 text-xs max-w-sm mx-auto">
                    Submit your creative aesthetic works on the upload tab! Once approved, they'll become public posts.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2 sm:gap-3 md:gap-4 w-full text-left">
                  {myUploads.map((up) => {
                    return (
                      <div
                        key={up.id}
                        onClick={() => {
                          const pinToSelect: Pin = {
                            id: up.id,
                            title: up.title || 'Untitled Post',
                            description: up.caption || up.description || '',
                            imageUrl: up.imageUrl || '',
                            thumbnailUrl: up.thumbnailUrl || up.imageUrl || '',
                            category: up.category || 'All',
                            tags: up.tags || [],
                            likesCount: up.likesCount || 0,
                            comments: up.comments || [],
                            author: up.author || {
                              name: up.authorName || 'Sumora Creator',
                              avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=150&auto=format&fit=crop',
                              uid: up.uid || currentUser?.uid || ''
                            },
                            aspectRatio: up.aspectRatio || 'aspect-[3/4]',
                            isUploadQueueItem: up.moderationStatus !== 'approved' && up.moderationStatus !== 'safe'
                          };
                          onSelectPin(pinToSelect);
                        }}
                        className="group relative aspect-square rounded-2xl sm:rounded-[1.25rem] md:rounded-[1.5rem] overflow-hidden bg-zinc-900 border border-zinc-850/50 shadow-md hover:shadow-xl transition-all duration-350 cursor-pointer"
                      >
                        <img
                          src={(up.thumbnailUrl || up.imageUrl) || undefined}
                          alt={up.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                        />

                        {/* Status Badge overlay on top-left */}
                        <div className="absolute top-2 left-2 z-10">
                          <span className={`px-2 py-0.5 rounded-md text-[8px] sm:text-[9px] font-mono uppercase tracking-wider font-black select-none ${
                            up.moderationStatus === 'pending' ? 'bg-amber-500/80 text-black font-black' :
                            up.moderationStatus === 'approved' || up.moderationStatus === 'safe' ? 'bg-emerald-500/80 text-white font-bold' :
                            'bg-rose-500/80 text-white font-bold'
                          }`}>
                            {up.moderationStatus || 'pending'}
                          </span>
                        </div>

                        {/* Micro Overlays on Hover */}
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-all duration-200 flex flex-col justify-between p-2 sm:p-3">
                          <div className="flex justify-between items-start">
                            <div />
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteUpload(up.id);
                              }}
                              className="p-1.5 sm:p-2 bg-black/60 hover:bg-rose-950/80 hover:text-rose-400 text-zinc-300 rounded-full transition-all active:scale-90 border border-zinc-800/40 cursor-pointer"
                              title="Delete Upload Submission"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="min-w-0">
                            <h4 className="font-bold text-white text-[10px] sm:text-xs truncate leading-snug drop-shadow-sm">{up.title}</h4>
                            <p className="text-zinc-300 text-[8px] sm:text-[9px] truncate drop-shadow-sm leading-normal">
                              {up.description || 'No description'}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            ) : feedItems.length === 0 ? (
              <div className="text-center py-12 px-4 bg-zinc-950/20 border border-zinc-850 rounded-3xl w-full">
                {activeSubTab === 'saved' ? (
                  <>
                    <Bookmark className="w-8 h-8 text-zinc-700 mx-auto mb-3" />
                    <p className="text-zinc-400 font-bold mb-1">No saved photos yet</p>
                    <p className="text-zinc-600 text-xs max-w-sm mx-auto">
                      Explore the main feed and click the "Save" overlay action to compile collections here!
                    </p>
                  </>
                ) : (
                  <>
                    <Heart className="w-8 h-8 text-zinc-700 mx-auto mb-3" />
                    <p className="text-zinc-400 font-bold mb-1">No liked photos yet</p>
                    <p className="text-zinc-600 text-xs max-w-sm mx-auto">
                      Browse your favorite collections in the feed and hit Like to see them listed here!
                    </p>
                  </>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2 sm:gap-3 md:gap-4 w-full text-left">
                {feedItems.map((pin) => {
                  return (
                    <div
                      key={pin.id}
                      onClick={() => onSelectPin(pin)}
                      className="group cursor-pointer relative aspect-square rounded-2xl sm:rounded-[1.25rem] md:rounded-[1.5rem] overflow-hidden bg-zinc-900 border border-zinc-850/50 shadow-md hover:shadow-xl transition-all duration-350"
                    >
                      <img
                        src={pin.thumbnailUrl || pin.imageUrl || undefined}
                        alt={pin.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover transition-transform duration-550 ease-out group-hover:scale-105"
                      />

                      {/* Micro Overlays on Hover */}
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-all duration-200 flex flex-col justify-between p-2 sm:p-3">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            if (activeSubTab === 'liked') {
                              if (onToggleLike) onToggleLike(pin.id, e);
                            } else {
                              onToggleSave(pin.id, e);
                            }
                          }}
                          className="self-end p-1.5 sm:p-2 rounded-full bg-black/60 hover:bg-black/95 text-white/90 hover:text-white transition-all active:scale-90 border border-zinc-800/40 cursor-pointer"
                          title={activeSubTab === 'liked' ? "Unlike Photo" : "Unsave Photo"}
                        >
                          <X className="w-3.5 h-3.5 stroke-[2.5px]" />
                        </button>
                        
                        <div className="min-w-0">
                          <p className="text-white text-[10px] sm:text-xs font-bold truncate leading-snug drop-shadow-sm">{pin.title}</p>
                          <p className="text-zinc-300 text-[8px] sm:text-[9px] truncate drop-shadow-sm leading-normal">{pin.author.name}</p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Toast Alert pop-up */}
      <AnimatePresence>
        {successToast && (
          <motion.div
            initial={{ opacity: 0, y: -40, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            className="fixed top-6 left-1/2 -translate-x-1/2 z-[9999] px-5 py-3.5 bg-emerald-950/95 border border-emerald-500/30 backdrop-blur-md rounded-2xl flex items-center gap-3 shadow-2xl shadow-emerald-950/40 text-left min-w-[280px]"
          >
            <div className="w-8 h-8 rounded-full bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center shrink-0">
              <Check className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="space-y-0.5">
              <p className="text-[11px] font-black tracking-wider text-emerald-300 uppercase font-sans">
                {successToast}
              </p>
              <p className="text-[9px] text-emerald-400 font-medium font-sans">
                Welcome back to Sumora!
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* BEAUTIFUL CUSTOM DELETE CONFIRMATION DIALOG OVERLAY */}
      <AnimatePresence>
        {deleteConfirmInfo?.isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-md"
            onClick={() => setDeleteConfirmInfo(null)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              transition={{ type: "spring", damping: 25, stiffness: 350 }}
              className="bg-zinc-900 border border-zinc-800 rounded-3xl p-6 max-w-sm w-11/12 shadow-[0_20px_50px_rgba(0,0,0,0.6)] text-center space-y-6 relative"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-12 h-12 bg-rose-500/10 border border-rose-500/20 rounded-2xl flex items-center justify-center text-rose-500 mx-auto shadow-inner">
                <Trash2 className="w-5.5 h-5.5 stroke-[2]" />
              </div>
              
              <div className="space-y-2">
                <h3 className="text-base font-black text-white tracking-tight">
                  {deleteConfirmInfo.type === 'page' ? 'Delete Document?' : 'Delete Photo Permanently?'}
                </h3>
                <p className="text-xs text-zinc-400 leading-relaxed px-1">
                  {deleteConfirmInfo.type === 'page' 
                    ? `Are you sure you want to delete "${deleteConfirmInfo.title}" document? This cannot be undone!`
                    : 'Are you sure you want to delete this photo upload? This action is irreversible.'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setDeleteConfirmInfo(null)}
                  className="px-4 py-2.5 bg-zinc-800 hover:bg-zinc-750 text-zinc-300 hover:text-white rounded-xl text-xs font-bold transition-all active:scale-[0.98] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const info = deleteConfirmInfo;
                    setDeleteConfirmInfo(null);
                    if (info.type === 'page') {
                      executeDeletePage(info.id);
                    } else {
                      executeDeleteUpload(info.id, !!info.isApproved);
                    }
                  }}
                  className="px-4 py-2.5 bg-red-600 hover:bg-red-500 text-white rounded-xl text-xs font-bold transition-all active:scale-[0.98] cursor-pointer shadow-lg shadow-red-950/20"
                >
                  Delete
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
}
