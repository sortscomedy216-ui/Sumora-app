import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { db, isRealFirebase } from '../firebase';
import { doc, getDoc, collection, getDocs } from 'firebase/firestore';
import { getApiUrl } from '../utils/api';
import { 
  ChevronRight, 
  ChevronLeft,
  X,
  AlertTriangle,
  Trash2,
  ShieldAlert,
  ChevronDown,
  Mail,
  Sparkles,
  Bug,
  Info,
  ExternalLink
} from 'lucide-react';
import SumoraLogo from './SumoraLogo';

export function renderLightPrivacyPolicy() {
  return (
    <div className="space-y-8 text-zinc-700 leading-relaxed font-sans text-sm pb-16">
      <p className="text-zinc-650 text-base">
        Welcome to Sumora.
      </p>

      <p className="text-zinc-650">
        Sumora is a visual discovery and inspiration platform operated by Himanshu Joshi under VedoWorld. This Privacy Policy explains how we collect, use, store, and protect your information when you use the Sumora application, website, and related services.
      </p>

      <div className="space-y-6">
        <div className="space-y-2">
          <h4 className="text-sm font-extrabold text-zinc-950 uppercase tracking-widest font-mono">1. WHO WE ARE</h4>
          <p className="text-zinc-650 leading-relaxed">
            Sumora is a product of VedoWorld.
          </p>
          <div className="bg-zinc-50 border border-zinc-100 p-4 rounded-xl space-y-1 font-mono text-xs text-zinc-600">
            <p><span className="text-zinc-400">Owned and operated by:</span> <span className="text-zinc-805 font-bold">Himanshu Joshi</span></p>
            <p><span className="text-zinc-400">Website:</span> <a href="https://vedoworld.in" target="_blank" rel="noopener noreferrer" className="text-red-650 underline hover:text-red-700 inline-flex items-center gap-1 font-bold">vedoworld.in <ExternalLink className="w-3 h-3 inline" /></a></p>
            <p><span className="text-zinc-400">Support Email:</span> <a href="mailto:vedoworldsupport@gmail.com" className="text-red-650 underline hover:text-red-700 font-bold">vedoworldsupport@gmail.com</a></p>
          </div>
        </div>

        <div className="space-y-2.5">
          <h4 className="text-sm font-extrabold text-zinc-950 uppercase tracking-widest font-mono">2. INFORMATION WE COLLECT</h4>
          <p className="text-zinc-650">When you use Sumora, we may collect the following information:</p>
          <div className="bg-zinc-50 border border-zinc-100 p-4 rounded-xl space-y-3">
            <div>
              <span className="text-xs text-zinc-800 font-bold block mb-1">Account Information:</span>
              <ul className="list-disc list-inside space-y-1 text-zinc-600 pl-1 text-xs">
                <li>Name</li>
                <li>Email Address</li>
                <li>Profile Photo</li>
                <li>Username</li>
              </ul>
            </div>
            <div>
              <span className="text-xs text-zinc-800 font-bold block mb-1">Authentication Information:</span>
              <p className="text-xs text-zinc-600 font-sans leading-normal">Google Sign-In account information provided by Google Authentication services.</p>
            </div>
            <div>
              <span className="text-xs text-zinc-800 font-bold block mb-1">Usage Information:</span>
              <ul className="list-disc list-inside space-y-1 text-zinc-600 pl-1 text-xs">
                <li>Saved posts</li>
                <li>Liked posts</li>
                <li>Basic account activity</li>
              </ul>
            </div>
          </div>
          <p className="text-xs text-zinc-450 italic mt-1 font-sans">We do not intentionally collect: precise location data, government identification documents, payment information, or biometric information.</p>
        </div>

        <div className="space-y-2">
          <h4 className="text-sm font-extrabold text-zinc-950 uppercase tracking-widest font-mono">3. HOW WE USE YOUR INFORMATION</h4>
          <p className="text-zinc-650">We use your information to:</p>
          <ul className="list-disc list-inside space-y-1.5 text-zinc-650 pl-1">
            <li>Create and manage your account</li>
            <li>Personalize your experience</li>
            <li>Enable saved posts and account features</li>
            <li>Provide customer support</li>
            <li>Improve platform performance</li>
            <li>Send service-related notifications</li>
            <li>Protect platform security</li>
          </ul>
        </div>

        <div className="space-y-2">
          <h4 className="text-sm font-extrabold text-zinc-950 uppercase tracking-widest font-mono">4. CONTENT ON SUMORA</h4>
          <p className="text-zinc-650">
            Some images displayed on Sumora may be sourced from third-party image providers or publicly available sources. We make reasonable efforts to respect intellectual property rights.
          </p>
          <p className="text-zinc-650">
            If you believe content displayed on Sumora violates your copyright, please contact us at: <a href="mailto:vedoworldsupport@gmail.com" className="text-red-650 font-bold underline hover:text-red-700">vedoworldsupport@gmail.com</a>
          </p>
        </div>

        <div className="space-y-2">
          <h4 className="text-sm font-extrabold text-zinc-950 uppercase tracking-widest font-mono">5. USER GENERATED CONTENT</h4>
          <p className="text-zinc-650">
            At present, content is published by authorized administrators. In future versions, users may be allowed to upload content.
          </p>
          <p className="text-zinc-650">
            Users retain ownership of any content they upload. By uploading content, users grant Sumora a non-exclusive, worldwide, royalty-free license to display, distribute, store, and promote such content within the platform.
          </p>
        </div>

        <div className="space-y-2">
          <h4 className="text-sm font-extrabold text-zinc-950 uppercase tracking-widest font-mono">6. DATA STORAGE</h4>
          <p className="text-zinc-650">
            User information may be stored using secure third-party infrastructure and cloud services. Reasonable technical and organizational measures are used to protect user information. However, no online platform can guarantee absolute security.
          </p>
        </div>

        <div className="space-y-2">
          <h4 className="text-sm font-extrabold text-zinc-950 uppercase tracking-widest font-mono">7. SHARING OF INFORMATION</h4>
          <p className="text-zinc-650">
            We do not sell personal information. We may share information: when required by law, to protect platform security, or with service providers necessary to operate Sumora.
          </p>
        </div>

        <div className="space-y-2">
          <h4 className="text-sm font-extrabold text-zinc-950 uppercase tracking-widest font-mono">8. NOTIFICATIONS</h4>
          <p className="text-zinc-650">
            Sumora may send notifications regarding: account updates, new features, service announcements, and important platform information. Users may disable notifications through device settings when available.
          </p>
        </div>

        <div className="space-y-2">
          <h4 className="text-sm font-extrabold text-zinc-950 uppercase tracking-widest font-mono">9. CHILDREN'S PRIVACY</h4>
          <p className="text-zinc-650">
            Sumora is intended for users aged 13 years and older. We do not knowingly collect personal information from children under 13.
          </p>
        </div>

        <div className="space-y-2">
          <h4 className="text-sm font-extrabold text-zinc-950 uppercase tracking-widest font-mono">10. ACCOUNT DELETION</h4>
          <p className="text-zinc-650">
            Users may request deletion of their account. Upon receiving a valid request, we will begin the deletion process and remove personal data within a reasonable period, unless retention is required by law.
          </p>
        </div>

        <div className="space-y-2">
          <h4 className="text-sm font-extrabold text-zinc-950 uppercase tracking-widest font-mono">11. INTERNATIONAL USERS</h4>
          <p className="text-zinc-650">
            Sumora may be accessed worldwide. By using the service, users acknowledge that information may be processed in jurisdictions where Sumora or its service providers operate.
          </p>
        </div>

        <div className="space-y-2">
          <h4 className="text-sm font-extrabold text-zinc-950 uppercase tracking-widest font-mono">12. FUTURE FEATURES</h4>
          <p className="text-zinc-650">
            Future versions of Sumora may introduce: user uploads, premium subscriptions, advertising services, and additional community features. This Privacy Policy may be updated as features evolve.
          </p>
        </div>

        <div className="space-y-2">
          <h4 className="text-sm font-extrabold text-zinc-950 uppercase tracking-widest font-mono">13. CHANGES TO THIS POLICY</h4>
          <p className="text-zinc-650">
            We may update this Privacy Policy from time to time. Updated versions will be published within the application or on our official website.
          </p>
        </div>

        <div className="space-y-2">
          <h4 className="text-sm font-extrabold text-zinc-950 uppercase tracking-widest font-mono">14. CONTACT US</h4>
          <p className="text-zinc-650">For questions regarding this Privacy Policy:</p>
          <div className="bg-zinc-50 border border-zinc-100 p-4 rounded-xl space-y-1 font-mono text-xs text-zinc-600">
            <p><span className="text-zinc-400">Email:</span> <a href="mailto:vedoworldsupport@gmail.com" className="text-red-650 font-bold underline hover:text-red-700">vedoworldsupport@gmail.com</a></p>
            <p><span className="text-zinc-400">Website:</span> <a href="https://vedoworld.in" target="_blank" rel="noopener noreferrer" className="text-red-650 font-bold underline hover:text-red-700 inline-flex items-center gap-1">vedoworld.in <ExternalLink className="w-3 h-3 inline" /></a></p>
            <p><span className="text-zinc-400">Owned and operated by:</span> <span className="text-zinc-800 font-bold">Himanshu Joshi (VedoWorld)</span></p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function renderLightTermsOfService() {
  return (
    <div className="space-y-8 text-zinc-700 leading-relaxed font-sans text-sm pb-16">
      <p className="text-zinc-650 text-base">
        Welcome to Sumora.
      </p>

      <p className="text-zinc-650">
        These Terms of Service (&quot;Terms&quot;) govern your access to and use of the Sumora platform, including the mobile application, website, content, features, and services provided by VedoWorld.
      </p>

      <p className="text-zinc-800 font-bold">
        By accessing or using Sumora, you agree to comply with these Terms. If you do not agree with these Terms, please do not use the platform.
      </p>

      <div className="space-y-6">
        <div className="space-y-2">
          <h4 className="text-sm font-extrabold text-zinc-950 uppercase tracking-widest font-mono">1. ABOUT SUMORA</h4>
          <p className="text-zinc-650">
            Sumora is a visual discovery and inspiration platform that allows users to explore, save, and share visual content. Sumora is a product of VedoWorld.
          </p>
          <div className="bg-zinc-50 border border-zinc-100 p-4 rounded-xl space-y-1 font-mono text-xs text-zinc-600">
            <p><span className="text-zinc-400">Owned and operated by:</span> <span className="text-zinc-800 font-bold">Himanshu Joshi</span></p>
            <p><span className="text-zinc-400">Website:</span> <a href="https://vedoworld.in" target="_blank" rel="noopener noreferrer" className="text-red-650 underline hover:text-red-700 inline-flex items-center gap-1 font-bold">vedoworld.in <ExternalLink className="w-3 h-3 inline" /></a></p>
            <p><span className="text-zinc-400">Support:</span> <a href="mailto:vedoworldsupport@gmail.com" className="text-red-650 underline hover:text-red-700 font-bold">vedoworldsupport@gmail.com</a></p>
          </div>
        </div>

        <div className="space-y-2">
          <h4 className="text-sm font-extrabold text-zinc-950 uppercase tracking-widest font-mono">2. ELIGIBILITY</h4>
          <p className="text-zinc-650">You must be at least 13 years old to use Sumora. By using Sumora, you confirm that:</p>
          <ul className="list-disc list-inside space-y-1.5 text-zinc-650 pl-1">
            <li>You are at least 13 years of age.</li>
            <li>You have the legal ability to accept these Terms.</li>
            <li>You will comply with applicable laws and regulations.</li>
          </ul>
        </div>

        <div className="space-y-2">
          <h4 className="text-sm font-extrabold text-zinc-950 uppercase tracking-widest font-mono">3. ACCOUNT REGISTRATION</h4>
          <p className="text-zinc-650">
            Some features require a Sumora account. Users may register using supported authentication methods such as Google Sign-In.
          </p>
          <p className="text-zinc-650 font-bold mb-1">You are responsible for:</p>
          <ul className="list-disc list-inside space-y-1 text-zinc-650 pl-1 mb-2">
            <li>Maintaining account security.</li>
            <li>Keeping account information accurate.</li>
            <li>Activities performed through your account.</li>
          </ul>
          <p className="text-zinc-500 text-xs italic">You must not impersonate another person or provide false information.</p>
        </div>

        <div className="space-y-2">
          <h4 className="text-sm font-extrabold text-zinc-950 uppercase tracking-widest font-mono">4. USERNAMES</h4>
          <p className="text-zinc-650">Users may choose a username. Usernames must not:</p>
          <ul className="list-disc list-inside space-y-1.5 text-zinc-650 pl-1">
            <li>Impersonate individuals or organizations.</li>
            <li>Contain offensive, abusive, or illegal content.</li>
            <li>Infringe intellectual property rights.</li>
          </ul>
          <p className="text-zinc-650">Sumora reserves the right to modify or remove usernames that violate these Terms.</p>
        </div>

        <div className="space-y-2">
          <h4 className="text-sm font-extrabold text-zinc-950 uppercase tracking-widest font-mono">5. ACCEPTABLE USE</h4>
          <p className="text-zinc-650">You agree not to:</p>
          <ul className="list-disc list-inside space-y-1.5 text-zinc-650 pl-1">
            <li>Violate laws or regulations.</li>
            <li>Distribute harmful software.</li>
            <li>Attempt unauthorized access to systems.</li>
            <li>Abuse, harass, threaten, or intimidate others.</li>
            <li>Engage in fraudulent activities.</li>
            <li>Interfere with platform operations.</li>
          </ul>
        </div>

        <div className="space-y-2">
          <h4 className="text-sm font-extrabold text-zinc-950 uppercase tracking-widest font-mono">6. CONTENT ON SUMORA</h4>
          <p className="text-zinc-650">
            Content displayed on Sumora may include: images, visual media, user-generated content, or third-party sourced content. Sourced images may be from third-party image providers or publicly available sources. We make reasonable efforts to respect intellectual property rights.
          </p>
        </div>

        <div className="space-y-2">
          <h4 className="text-sm font-extrabold text-zinc-950 uppercase tracking-widest font-mono">7. FUTURE USER UPLOADS</h4>
          <p className="text-zinc-650">
            Future versions of Sumora may allow users to upload content. Users retain ownership of the content they upload. By uploading content, users grant Sumora a non-exclusive, worldwide, royalty-free license to display, store, share, and promote content within Sumora services. This license ends when the content is removed, except where retention is legally required.
          </p>
        </div>

        <div className="space-y-2">
          <h4 className="text-sm font-extrabold text-zinc-950 uppercase tracking-widest font-mono">8. PROHIBITED CONTENT</h4>
          <p className="text-zinc-650">The following content is prohibited:</p>
          <ul className="list-disc list-inside space-y-1 text-zinc-650 pl-1">
            <li>Illegal content</li>
            <li>Hate speech or harassment</li>
            <li>Terrorist content</li>
            <li>Child exploitation material</li>
            <li>Violence glorification</li>
            <li>Copyright infringement</li>
            <li>Fraudulent content</li>
            <li>Malware or harmful code</li>
            <li>Adult sexual exploitation content</li>
          </ul>
          <p className="text-zinc-650">Sumora may remove prohibited content without notice.</p>
        </div>

        <div className="space-y-2">
          <h4 className="text-sm font-extrabold text-zinc-950 uppercase tracking-widest font-mono">9. COPYRIGHT POLICY</h4>
          <p className="text-zinc-650">
            We respect intellectual property rights. If you believe content on Sumora infringes your copyright, contact <a href="mailto:vedoworldsupport@gmail.com" className="text-red-650 font-bold underline hover:text-red-700">vedoworldsupport@gmail.com</a> with sufficient information to identify the material.
          </p>
        </div>

        <div className="space-y-2">
          <h4 className="text-sm font-extrabold text-zinc-950 uppercase tracking-widest font-mono">10. SAVED POSTS AND SHARING</h4>
          <p className="text-zinc-650">
            Users may save and share content through available platform features. Sharing functionality must not be used for spam, harassment, illegal distribution, or abuse.
          </p>
        </div>

        <div className="space-y-2">
          <h4 className="text-sm font-extrabold text-zinc-950 uppercase tracking-widest font-mono">11. ACCOUNT SUSPENSION OR TERMINATION</h4>
          <p className="text-zinc-650">
            Sumora may suspend or terminate accounts that violate these Terms, engage in abuse/fraud, harm platform security, or repeatedly violate community standards.
          </p>
        </div>

        <div className="space-y-2">
          <h4 className="text-sm font-extrabold text-zinc-950 uppercase tracking-widest font-mono">12. ACCOUNT DELETION</h4>
          <p className="text-zinc-650">
            Users may request account deletion. Upon receiving a valid request, Sumora will begin the deletion process and remove personal information within a reasonable period unless retention is required by law.
          </p>
        </div>

        <div className="space-y-2">
          <h4 className="text-sm font-extrabold text-zinc-950 uppercase tracking-widest font-mono">13. SERVICE AVAILABILITY</h4>
          <p className="text-zinc-650">
            We strive to keep Sumora available and functional. However, we do not guarantee uninterrupted access. Services may be modified, suspended, or discontinued at any time.
          </p>
        </div>

        <div className="space-y-2">
          <h4 className="text-sm font-extrabold text-zinc-950 uppercase tracking-widest font-mono">14. FUTURE FEATURES</h4>
          <p className="text-zinc-650">
            Future versions of Sumora may introduce: user uploads, advertising services, premium subscriptions, community features, or additional platform functionality.
          </p>
        </div>

        <div className="space-y-2">
          <h4 className="text-sm font-extrabold text-zinc-950 uppercase tracking-widest font-mono">15. DISCLAIMER</h4>
          <p className="text-zinc-650">
            Sumora is provided on an &quot;as is&quot; and &quot;as available&quot; basis. To the maximum extent permitted by law, Sumora makes no guarantees regarding: continuous availability, accuracy of third-party content, error-free operation, or device compatibility. Users use the platform at their own risk.
          </p>
        </div>

        <div className="space-y-2">
          <h4 className="text-sm font-extrabold text-zinc-950 uppercase tracking-widest font-mono">16. LIMITATION OF LIABILITY</h4>
          <p className="text-zinc-650">
            To the extent permitted by applicable law, VedoWorld, Himanshu Joshi, employees, affiliates, and partners shall not be liable for indirect, incidental, special, consequential, or punitive damages arising from the use of Sumora.
          </p>
        </div>

        <div className="space-y-2">
          <h4 className="text-sm font-extrabold text-zinc-950 uppercase tracking-widest font-mono">17. CHANGES TO THESE TERMS</h4>
          <p className="text-zinc-650">
            We may update these Terms periodically. Updated versions will be published through the application or official website. Continued use of Sumora after updates constitutes acceptance of the revised Terms.
          </p>
        </div>

        <div className="space-y-2">
          <h4 className="text-sm font-extrabold text-zinc-950 uppercase tracking-widest font-mono">18. GOVERNING LAW</h4>
          <p className="text-zinc-650">
            These Terms shall be governed by and interpreted in accordance with the laws of India. Any disputes arising from these Terms shall be subject to the jurisdiction of courts located in Gujarat, India.
          </p>
        </div>

        <div className="space-y-3 pt-6 border-t border-zinc-200 text-xs font-mono">
          <p className="text-zinc-400 font-bold uppercase">19. CONTACT US</p>
          <p><span className="text-zinc-400 font-sans">Email:</span> <a href="mailto:vedoworldsupport@gmail.com" className="text-purple-600 underline font-bold">vedoworldsupport@gmail.com</a></p>
          <p><span className="text-zinc-400 font-sans">Website:</span> <a href="https://vedoworld.in" target="_blank" rel="noopener noreferrer" className="text-purple-600 underline inline-flex items-center gap-1 font-bold">vedoworld.in <ExternalLink className="w-3 h-3 inline" /></a></p>
          <p className="text-zinc-500 pt-1 font-sans">Owned and Operated By: <span className="text-zinc-800 font-bold">Himanshu Joshi</span></p>
          <p className="text-zinc-500 font-sans">Product: <span className="text-zinc-800 font-bold">Sumora</span></p>
          <p className="text-zinc-500 font-sans">Company: <span className="text-zinc-800 font-bold">VedoWorld</span></p>
          <p className="text-zinc-400 pt-2 font-sans text-[11px]">© VedoWorld. All Rights Reserved.</p>
        </div>
      </div>
    </div>
  );
}

export function renderLightVersion() {
  return (
    <div className="space-y-8 text-zinc-700 leading-relaxed font-sans text-sm pb-16">
      <div className="space-y-4">
        <div className="bg-zinc-50 border border-zinc-100 p-6 rounded-2xl space-y-3">
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-zinc-400 font-mono tracking-wider uppercase bg-zinc-200/50 px-2 py-0.5 rounded">App Identifier</span>
            <span className="text-purple-600 font-bold font-mono text-xs">Sumora v1.0.0</span>
          </div>
          <h4 className="text-lg font-bold text-zinc-950">Initial Public Release</h4>
          <p className="text-zinc-650 text-sm leading-relaxed">
            Sumora v1.0.0 is our inaugural launch, designed from the ground up to offer the cleanest, fastest, and most inspiring visual discovery platform for users seeking elite creative ideas.
          </p>
        </div>

        <div className="space-y-2 pt-2">
          <h4 className="text-xs font-black text-zinc-955 uppercase tracking-widest font-mono">Operations</h4>
          <p className="text-zinc-600">
            Built and maintained by <span className="text-zinc-900 font-semibold">VedoWorld</span>. All modules, design components, and visual APIs are optimized for seamless high-fidelity experiences.
          </p>
        </div>
      </div>
    </div>
  );
}

export function renderLightDeveloper() {
  return (
    <div className="space-y-8 text-zinc-700 leading-relaxed font-sans text-sm pb-16">
      <div className="space-y-6">
        <div className="flex items-center gap-4 bg-zinc-50 border border-zinc-100 p-6 rounded-2xl">
          <div className="w-8 h-8 rounded-full bg-purple-500/10 flex items-center justify-center text-purple-600 font-black text-xl font-mono shrink-0 select-none">
            HJ
          </div>
          <div>
            <h3 className="text-lg font-extrabold text-zinc-900 leading-tight">Himanshu Joshi</h3>
            <p className="text-xs font-semibold tracking-wider text-purple-600 uppercase font-mono mt-0.5">
              Founder & Owner, VedoWorld
            </p>
          </div>
        </div>

        <div className="space-y-2.5">
          <h4 className="text-xs font-black text-zinc-955 uppercase tracking-widest font-mono">Vision & Mission</h4>
          <p className="text-zinc-600 leading-relaxed">
            Building products focused on creativity, inspiration, and digital experiences for users worldwide.
          </p>
          <p className="text-zinc-650 text-xs">
            With a dedication to minimalist layout systems, optimized image rendering, and responsive typography, our applications empower individuals to collect ideas seamlessly without friction or distraction.
          </p>
        </div>
      </div>
    </div>
  );
}

export function renderLightWebsite() {
  return (
    <div className="space-y-8 text-zinc-700 leading-relaxed font-sans text-sm pb-16">
      <div className="space-y-6">
        <div className="bg-zinc-50 border border-zinc-100 p-6 rounded-2xl space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[10px] text-zinc-400 font-mono tracking-wider uppercase bg-zinc-200/50 px-2 py-0.5 rounded">URL Link</span>
            <span className="text-purple-600 font-bold font-mono text-xs">Official Portal</span>
          </div>
          <a 
            href="https://vedoworld.in" 
            target="_blank" 
            rel="noopener noreferrer" 
            className="text-lg sm:text-2xl font-black text-zinc-950 hover:underline inline-flex items-center gap-2 group tracking-tight"
          >
            https://vedoworld.in
            <ExternalLink className="w-5 h-5 text-purple-600 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0" />
          </a>
          <p className="text-zinc-600 text-sm leading-relaxed">
            Official website of VedoWorld and its products, including Sumora.
          </p>
        </div>

        <div className="space-y-3">
          <h4 className="text-xs font-black text-zinc-955 uppercase tracking-widest font-mono">Resources</h4>
          <p className="text-zinc-600">
            For support, updates, and company information, visit:
          </p>
          <div className="bg-zinc-50 border border-zinc-100 p-4 rounded-xl">
            <a 
              href="https://vedoworld.in" 
              target="_blank" 
              rel="noopener noreferrer" 
              className="text-purple-600 font-bold underline hover:text-purple-750 font-mono block text-xs"
            >
              https://vedoworld.in
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

export function renderLightFaq(
  expandedFaqIndex: number | null, 
  setExpandedFaqIndex: (idx: number | null) => void
) {
  const faqItems = [
    {
      q: "What is Sumora?",
      a: "Sumora is a visual inspiration platform where users can explore high-quality images, creative ideas, designs, wallpapers, fashion inspiration and more."
    },
    {
      q: "Do I need an account to browse photos?",
      a: "No. You can explore photos without creating an account."
    },
    {
      q: "Why should I sign in?",
      a: "Signing in allows you to save your favorite posts and personalize your experience."
    },
    {
      q: "Can I save posts?",
      a: "Yes. Signed-in users can save posts to their personal collection."
    },
    {
      q: "Can I upload my own photos?",
      a: "Currently, only official Sumora administrators can publish content. User uploads may be introduced in future updates."
    },
    {
      q: "Can I download photos?",
      a: "Photo download is not available in the current version."
    },
    {
      q: "Can I delete my account?",
      a: "Yes. You can request account deletion from the account settings section."
    },
    {
      q: "Does Sumora work offline?",
      a: "No. An internet connection is required to browse and load content."
    },
    {
      q: "Why is an image not loading?",
      a: "Please check your internet connection and try again. If the issue continues, contact support."
    },
    {
      q: "How do I report a problem?",
      a: "Open Help Center → Contact Support and send us a message describing the issue."
    }
  ];

  return (
    <div className="space-y-4 text-zinc-700 leading-relaxed font-sans text-sm pb-16 animate-fadeIn">
      <div className="space-y-3">
        {faqItems.map((item, id) => {
          const isExpanded = expandedFaqIndex === id;
          return (
            <div key={id} className="border border-zinc-100 rounded-2xl overflow-hidden bg-zinc-50/50 hover:bg-zinc-50 transition-all duration-250">
              <button
                onClick={() => setExpandedFaqIndex(isExpanded ? null : id)}
                className="w-full px-6 py-4.5 flex items-center justify-between text-left transition-colors cursor-pointer border-0 bg-transparent outline-none"
              >
                <span className="text-sm font-bold text-zinc-950 tracking-tight pr-4">
                  {item.q}
                </span>
                <ChevronDown 
                  className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform duration-300 ${isExpanded ? 'rotate-180 text-zinc-950' : ''}`} 
                  strokeWidth={2.5}
                />
              </button>
              {isExpanded && (
                <div className="px-6 pb-5 text-zinc-650 text-xs leading-relaxed font-sans border-t border-zinc-100/55 pt-3 bg-white animate-fadeIn">
                  {item.a}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function renderLightSupport() {
  return (
    <div className="space-y-8 text-zinc-700 leading-relaxed font-sans text-sm pb-16 animate-fadeIn">
      <div className="space-y-1.5">
        <h4 className="text-lg font-bold text-zinc-950">We're here to assist you</h4>
        <p className="text-zinc-650 text-sm leading-relaxed">
          If you have any inquiries or face any issues with the platform, our corporate support team is ready to assist.
        </p>
      </div>

      <div className="space-y-5">
        <a 
          href="mailto:vedoworldsupport@gmail.com"
          className="block bg-zinc-50 border border-zinc-100 hover:border-purple-500/20 hover:bg-zinc-50/80 transition-all rounded-2xl p-6 group cursor-pointer"
        >
          <div className="flex items-center gap-4">
            <div className="w-8 h-8 rounded-xl bg-purple-500/5 group-hover:bg-purple-500/10 flex items-center justify-center text-purple-600 transition-colors shrink-0">
              <Mail className="w-5 h-5" strokeWidth={2} />
            </div>
            <div>
              <p className="text-[10px] text-zinc-400 font-mono tracking-wider uppercase font-semibold">Support Email</p>
              <p className="text-sm font-black text-zinc-900 group-hover:text-purple-600 transition-colors">vedoworldsupport@gmail.com</p>
              <p className="text-xs text-zinc-500 mt-0.5">Expect response within 24-48 hours</p>
            </div>
          </div>
        </a>

        <div className="bg-zinc-50 border border-zinc-100 rounded-2xl p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Bug className="w-4 h-4 text-zinc-800" strokeWidth={2} />
            <h4 className="text-xs font-black uppercase tracking-wider text-zinc-900 font-mono">Report a Bug</h4>
          </div>
          <div className="space-y-2 text-xs text-zinc-650 leading-relaxed">
            <p className="font-semibold text-zinc-800">Found a problem in the app? Please send us:</p>
            <ul className="list-disc list-inside space-y-1 text-zinc-600 pl-1">
              <li>Device model / code</li>
              <li>Android / System version</li>
              <li>Clear screenshots of the error</li>
              <li>Description of the action taken</li>
            </ul>
          </div>
        </div>

        <div className="bg-zinc-50 border border-zinc-100 rounded-2xl p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-500" strokeWidth={2} />
            <h4 className="text-xs font-black uppercase tracking-wider text-zinc-900 font-mono">Feature Request</h4>
          </div>
          <p className="text-xs text-zinc-650 leading-relaxed">
            Have an idea to improve Sumora? Send us your suggestion and our core design team will review it.
          </p>
        </div>
      </div>
    </div>
  );
}

interface SettingsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onLogout?: () => void | Promise<void>;
  onDeleteAccount?: () => void | Promise<void>;
  navHistory?: SettingSection[];
  setNavHistory?: React.Dispatch<React.SetStateAction<SettingSection[]>> | ((history: SettingSection[]) => void);
  onPushSection?: (section: SettingSection) => void;
  onPopSection?: () => void;
}

// Sub-panels representing the sections
type SettingSection = 
  | 'main'
  // Sub-menus
  | 'account_mgmt'
  | 'notifications'
  | 'privacy_data'
  | 'security'
  | 'help_center'
  | 'about'
  // Individual action views if needed (all represented beautifully empty for now as requested)
  | 'change_username'
  | 'change_name'
  | 'change_avatar'
  | 'notif_likes'
  | 'notif_saves'
  | 'notif_features'
  | 'notif_updates'
  | 'privacy_cache'
  | 'privacy_download'
  | 'privacy_delete'
  | 'security_logged'
  | 'security_logout'
  | 'security_info'
  | 'help_faq'
  | 'help_support'
  | 'about_version'
  | 'about_dev'
  | 'about_web'
  | 'terms'
  | 'privacy_policy'
  | 'privacy_api_config'
  | 'privacy_firebase_config'
  | string;

export function renderCustomDbPage(title: string, content: string, version?: string) {
  const paragraphs = content.split(/\n\s*\n/).filter(p => p.trim() !== '');

  return (
    <div className="space-y-8 text-zinc-700 leading-relaxed font-sans text-sm pb-16">
      {version && (
        <div className="bg-zinc-50 border border-zinc-100 px-3.5 py-1.5 rounded-lg inline-block text-[11px] font-mono font-bold text-zinc-500">
          Document Version: {version}
        </div>
      )}
      <div className="space-y-6">
        {paragraphs.map((p, idx) => {
          const isHeading = p.trim().match(/^[0-9]+\.\s+[A-Z\s]{4,}/);
          if (isHeading) {
            return (
              <div key={idx} className="space-y-2 mt-4 pt-2">
                <h4 className="text-sm font-extrabold text-zinc-950 uppercase tracking-widest font-mono">
                  {p.trim()}
                </h4>
              </div>
            );
          }
          return (
            <p key={idx} className="text-zinc-650 whitespace-pre-line leading-relaxed">
              {p}
            </p>
          );
        })}
      </div>
    </div>
  );
}

export default function SettingsDrawer({ 
  isOpen, 
  onClose, 
  onLogout, 
  onDeleteAccount,
  navHistory: propNavHistory,
  setNavHistory: propSetNavHistory,
  onPushSection,
  onPopSection
}: SettingsDrawerProps) {
  // Navigation stack to support nested options back-button navigation
  const [localNavHistory, setLocalNavHistory] = useState<SettingSection[]>(['main']);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [expandedFaqIndex, setExpandedFaqIndex] = useState<number | null>(null);
  
  const [customApiUrl, setCustomApiUrl] = useState(() => {
    try {
      return localStorage.getItem('sumora_custom_api_url') || '';
    } catch {
      return '';
    }
  });
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);

  // Custom Firebase config state variables
  const [fbApiKey, setFbApiKey] = useState(() => {
    try {
      const saved = localStorage.getItem('sumora_firebase_config');
      return saved ? JSON.parse(saved).apiKey || '' : '';
    } catch { return ''; }
  });
  const [fbProjectId, setFbProjectId] = useState(() => {
    try {
      const saved = localStorage.getItem('sumora_firebase_config');
      return saved ? JSON.parse(saved).projectId || '' : '';
    } catch { return ''; }
  });
  const [fbAuthDomain, setFbAuthDomain] = useState(() => {
    try {
      const saved = localStorage.getItem('sumora_firebase_config');
      return saved ? JSON.parse(saved).authDomain || '' : '';
    } catch { return ''; }
  });
  const [fbStorageBucket, setFbStorageBucket] = useState(() => {
    try {
      const saved = localStorage.getItem('sumora_firebase_config');
      return saved ? JSON.parse(saved).storageBucket || '' : '';
    } catch { return ''; }
  });
  const [fbMessagingSenderId, setFbMessagingSenderId] = useState(() => {
    try {
      const saved = localStorage.getItem('sumora_firebase_config');
      return saved ? JSON.parse(saved).messagingSenderId || '' : '';
    } catch { return ''; }
  });
  const [fbAppId, setFbAppId] = useState(() => {
    try {
      const saved = localStorage.getItem('sumora_firebase_config');
      return saved ? JSON.parse(saved).appId || '' : '';
    } catch { return ''; }
  });
  const [fbMeasurementId, setFbMeasurementId] = useState(() => {
    try {
      const saved = localStorage.getItem('sumora_firebase_config');
      return saved ? JSON.parse(saved).measurementId || '' : '';
    } catch { return ''; }
  });
  
  const navHistory = propNavHistory || localNavHistory;
  const setNavHistory = propSetNavHistory || setLocalNavHistory;
  const currentSection = navHistory[navHistory.length - 1];

  const [dbPageData, setDbPageData] = useState<{ title: string; content: string; version: string; published: boolean } | null>(null);
  const [dbPageLoading, setDbPageLoading] = useState(false);
  const [customPages, setCustomPages] = useState<{ id: string; title: string }[]>([]);

  // Fetch list of published custom pages from backend cache
  useEffect(() => {
    if (isOpen) {
      const fetchCustomPagesList = async () => {
        try {
          const response = await fetch(getApiUrl('/api/pages'));
          if (response.ok) {
            const data = await response.json();
            const list: { id: string; title: string }[] = [];
            const systemIds = [
              'privacy-policy',
              'terms-of-service',
              'version',
              'developer',
              'website',
              'faq',
              'contact-support'
            ];
            data.forEach((page: any) => {
              if (page.published && !systemIds.includes(page.id)) {
                list.push({
                  id: page.id,
                  title: page.title || page.id
                });
              }
            });
            setCustomPages(list);
          }
        } catch (err) {
          console.warn("Error fetching custom pages list for settings menu:", err);
        }
      };
      fetchCustomPagesList();
    }
  }, [isOpen]);

  useEffect(() => {
    const SECTION_TO_DOC_ID: Record<string, string> = {
      'privacy_policy': 'privacy-policy',
      'terms': 'terms-of-service',
      'about_version': 'version',
      'about_dev': 'developer',
      'about_web': 'website',
      'help_faq': 'faq',
      'help_support': 'contact-support'
    };

    let docId = SECTION_TO_DOC_ID[currentSection];
    if (!docId && currentSection && typeof currentSection === 'string' && currentSection.startsWith('db_page_')) {
      docId = currentSection.replace('db_page_', '');
    }

    if (!docId) {
      setDbPageData(null);
      return;
    }

    let active = true;
    const fetchPage = async () => {
      const cached = localStorage.getItem(`cached_page_${docId}`);
      if (cached) {
        try {
          const parsed = JSON.parse(cached);
          if (active) {
            setDbPageData({
              title: parsed.title || '',
              content: parsed.content || '',
              version: parsed.version || '',
              published: !!parsed.published
            });
            setDbPageLoading(false);
          }
        } catch (e) {
          setDbPageLoading(true);
        }
      } else {
        setDbPageLoading(true);
      }

      try {
        const response = await fetch(getApiUrl(`/api/pages/${docId}`));
        if (response.ok && active) {
          const data = await response.json();
          const freshData = {
            title: data.title || '',
            content: data.content || '',
            version: data.version || '',
            published: !!data.published
          };
          setDbPageData(freshData);
          localStorage.setItem(`cached_page_${docId}`, JSON.stringify(freshData));
        } else {
          if (active) setDbPageData(null);
        }
      } catch (err) {
        console.warn("Could not load page from backend:", err);
        if (active) setDbPageData(null);
      } finally {
        if (active) setDbPageLoading(false);
      }
    };

    fetchPage();
    return () => {
      active = false;
    };
  }, [currentSection]);

  const pushSection = (section: SettingSection) => {
    const pathMap: Record<string, string> = {
      'privacy_policy': '/privacy-policy',
      'terms': '/terms-of-service',
      'help_faq': '/faq',
      'help_support': '/contact-support',
      'about_version': '/version',
      'about_dev': '/developer',
      'about_web': '/website'
    };

    let path = pathMap[section];
    if (!path && section && typeof section === 'string' && section.startsWith('db_page_')) {
      path = '/' + section.replace('db_page_', '');
    }

    if (path) {
      const isMobileApk = typeof window !== 'undefined' && (
        window.location.origin.includes('capacitor://') || 
        (window.location.origin.includes('localhost') && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent))
      );

      if (!isMobileApk) {
        window.open(path, '_blank');
        return;
      }

      window.history.pushState(null, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
      return;
    }

    if (onPushSection) {
      onPushSection(section);
    } else {
      setNavHistory((prev: any) => [...prev, section]);
    }
  };

  const popSection = () => {
    if (onPopSection) {
      onPopSection();
    } else if (navHistory.length > 1) {
      setNavHistory((prev: any) => prev.slice(0, -1));
    }
  };

  const handleClose = () => {
    if (onClose) {
      onClose();
    } else {
      setNavHistory(['main']);
      onClose();
    }
  };

  // Plain background with custom spacing to match mobile Pinterest screenshots
  const renderSubTopicTitle = (section: SettingSection): string => {
    switch (section) {
      case 'account_mgmt': return 'Account management';
      case 'notifications': return 'Notifications';
      case 'privacy_data': return 'Privacy and data';
      case 'security': return 'Security';
      case 'help_center': return 'Help Center';
      case 'about': return 'About';
      case 'change_username': return 'Change Username';
      case 'change_name': return 'Change Name';
      case 'change_avatar': return 'Change Profile Photo';
      case 'notif_likes': return 'Likes';
      case 'notif_saves': return 'Saves';
      case 'notif_features': return 'New Features';
      case 'notif_updates': return 'App Updates';
      case 'privacy_cache': return 'Clear Cache';
      case 'privacy_download': return 'Download My Data';
      case 'privacy_delete': return 'Delete Account';
      case 'security_logged': return 'Logged In Account';
      case 'security_logout': return 'Logout All Devices';
      case 'security_info': return 'Account Security Info';
      case 'help_faq': return 'FAQ';
      case 'help_support': return 'Contact Support';
      case 'about_version': return 'Version';
      case 'about_dev': return 'Developer';
      case 'about_web': return 'Website';
      case 'terms': return 'Terms of Service';
      case 'privacy_policy': return 'Privacy Policy';
      case 'privacy_api_config': return 'Server API Config';
      case 'privacy_firebase_config': return 'Firebase Configuration';
      default: return 'Your account';
    }
  };

  // Render detail placeholder depending on active sub-panel
  const renderSectionContent = () => {
    switch (currentSection) {
      case 'main':
        return (
          <div className="space-y-6">
            {/* Login Group */}
            <div>
              <span className="text-[12.5px] text-zinc-400 font-medium px-5 mb-1.5 block select-none">Account Actions</span>
              <div className="space-y-0.5">
                {/* Flat Option with no chevron as requested by the mockup style */}
                <button 
                  onClick={() => {
                    if (onLogout) {
                      onLogout();
                    }
                    handleClose();
                  }}
                  className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-zinc-900/60 active:bg-zinc-950 transition-all text-left group"
                >
                  <span className="text-zinc-100 group-hover:text-purple-400 text-base font-medium tracking-tight">Log out</span>
                </button>
                <button 
                  onClick={() => pushSection('privacy_delete')}
                  className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-zinc-900/60 active:bg-zinc-950 transition-all text-left group animate-fadeIn"
                >
                  <span className="text-zinc-100 group-hover:text-red-400 text-base font-medium tracking-tight">Delete Account</span>
                  <ChevronRight className="w-5 h-5 text-zinc-550 shrink-0" strokeWidth={1.5} />
                </button>
              </div>
            </div>

            {/* Support Group */}
            <div>
              <span className="text-[12.5px] text-zinc-400 font-medium px-5 mb-1.5 block select-none">Support</span>
              <div className="space-y-0.5">
                <button 
                  onClick={() => pushSection('help_center')}
                  className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-zinc-900/60 active:bg-zinc-950 transition-all text-left group"
                >
                  <span className="text-zinc-100 group-hover:text-white text-base font-medium tracking-tight">Help Center</span>
                  <ChevronRight className="w-5 h-5 text-zinc-550 shrink-0" strokeWidth={1.5} />
                </button>

                <button 
                  onClick={() => pushSection('terms')}
                  className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-zinc-900/60 active:bg-zinc-950 transition-all text-left group"
                >
                  <span className="text-zinc-100 group-hover:text-white text-base font-medium tracking-tight">Terms of Service</span>
                  <ChevronRight className="w-5 h-5 text-zinc-550 shrink-0" strokeWidth={1.5} />
                </button>

                <button 
                  onClick={() => pushSection('privacy_policy')}
                  className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-zinc-900/60 active:bg-zinc-950 transition-all text-left group"
                >
                  <span className="text-zinc-100 group-hover:text-white text-base font-medium tracking-tight">Privacy Policy</span>
                  <ChevronRight className="w-5 h-5 text-zinc-550 shrink-0" strokeWidth={1.5} />
                </button>

                {customPages.map(page => (
                  <button 
                    key={page.id}
                    onClick={() => pushSection('db_page_' + page.id)}
                    className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-zinc-900/60 active:bg-zinc-950 transition-all text-left group animate-fadeIn"
                  >
                    <span className="text-zinc-100 group-hover:text-white text-base font-medium tracking-tight">{page.title}</span>
                    <ChevronRight className="w-5 h-5 text-zinc-550 shrink-0" strokeWidth={1.5} />
                  </button>
                ))}

                <button 
                  onClick={() => pushSection('about')}
                  className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-zinc-900/60 active:bg-zinc-950 transition-all text-left group"
                >
                  <span className="text-zinc-100 group-hover:text-white text-base font-medium tracking-tight">About</span>
                  <ChevronRight className="w-5 h-5 text-zinc-550 shrink-0" strokeWidth={1.5} />
                </button>
              </div>
            </div>
          </div>
        );

      case 'account_mgmt':
        return (
          <div className="space-y-0.5 animate-fadeIn">
            <button 
              onClick={() => pushSection('change_username')}
              className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-zinc-900/60 active:bg-zinc-950 transition-all text-left group"
            >
              <span className="text-zinc-100 group-hover:text-white text-base font-medium tracking-tight">Change Username</span>
              <ChevronRight className="w-5 h-5 text-zinc-550 shrink-0" strokeWidth={1.5} />
            </button>
            <button 
              onClick={() => pushSection('change_name')}
              className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-zinc-900/60 active:bg-zinc-950 transition-all text-left group"
            >
              <span className="text-zinc-100 group-hover:text-white text-base font-medium tracking-tight">Change Name</span>
              <ChevronRight className="w-5 h-5 text-zinc-550 shrink-0" strokeWidth={1.5} />
            </button>
            <button 
              onClick={() => pushSection('change_avatar')}
              className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-zinc-900/60 active:bg-zinc-950 transition-all text-left group"
            >
              <span className="text-zinc-100 group-hover:text-white text-base font-medium tracking-tight">Change Profile Photo</span>
              <ChevronRight className="w-5 h-5 text-zinc-550 shrink-0" strokeWidth={1.5} />
            </button>
          </div>
        );

      case 'notifications':
        return (
          <div className="space-y-0.5 animate-fadeIn">
            <button 
              onClick={() => pushSection('notif_likes')}
              className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-zinc-900/60 active:bg-zinc-950 transition-all text-left group"
            >
              <span className="text-zinc-100 group-hover:text-white text-base font-medium tracking-tight">Likes</span>
              <ChevronRight className="w-5 h-5 text-zinc-550 shrink-0" strokeWidth={1.5} />
            </button>
            <button 
              onClick={() => pushSection('notif_saves')}
              className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-zinc-900/60 active:bg-zinc-950 transition-all text-left group"
            >
              <span className="text-zinc-100 group-hover:text-white text-base font-medium tracking-tight">Saves</span>
              <ChevronRight className="w-5 h-5 text-zinc-550 shrink-0" strokeWidth={1.5} />
            </button>
            <button 
              onClick={() => pushSection('notif_features')}
              className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-zinc-900/60 active:bg-zinc-950 transition-all text-left group"
            >
              <span className="text-zinc-100 group-hover:text-white text-base font-medium tracking-tight">New Features</span>
              <ChevronRight className="w-5 h-5 text-zinc-550 shrink-0" strokeWidth={1.5} />
            </button>
            <button 
              onClick={() => pushSection('notif_updates')}
              className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-zinc-900/60 active:bg-zinc-950 transition-all text-left group"
            >
              <span className="text-zinc-100 group-hover:text-white text-base font-medium tracking-tight">App Updates</span>
              <ChevronRight className="w-5 h-5 text-zinc-550 shrink-0" strokeWidth={1.5} />
            </button>
          </div>
        );

      case 'privacy_data':
        return (
          <div className="space-y-0.5 animate-fadeIn">
            <button 
              onClick={() => pushSection('privacy_api_config')}
              className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-zinc-900/60 active:bg-zinc-950 transition-all text-left group"
            >
              <div className="flex flex-col">
                <span className="text-zinc-100 group-hover:text-white text-base font-medium tracking-tight">Backend Server URL</span>
                <span className="text-[11px] text-zinc-400">Custom backend domain configuration</span>
              </div>
              <ChevronRight className="w-5 h-5 text-zinc-550 shrink-0" strokeWidth={1.5} />
            </button>

            <button 
              onClick={() => pushSection('privacy_firebase_config')}
              className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-zinc-900/60 active:bg-zinc-950 transition-all text-left group"
            >
              <div className="flex flex-col">
                <span className="text-zinc-100 group-hover:text-white text-base font-medium tracking-tight">Firebase Project Config</span>
                <span className="text-[11px] text-zinc-400">Configure your Firestore and Google Auth keys</span>
              </div>
              <ChevronRight className="w-5 h-5 text-zinc-550 shrink-0" strokeWidth={1.5} />
            </button>

            <button 
              onClick={() => pushSection('privacy_delete')}
              className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-zinc-900/60 active:bg-zinc-950 transition-all text-left group animate-fadeIn"
            >
              <span className="text-zinc-100 group-hover:text-white text-base font-medium tracking-tight">Delete Account</span>
              <ChevronRight className="w-5 h-5 text-zinc-550 shrink-0" strokeWidth={1.5} />
            </button>
          </div>
        );

      case 'privacy_api_config':
        return (
          <div className="px-5 py-4 space-y-5 animate-fadeIn">
            <div className="space-y-2">
              <label className="text-xs font-semibold text-zinc-300 block select-none">
                Server API URL (HTTPS)
              </label>
              <input
                type="url"
                value={customApiUrl}
                onChange={(e) => {
                  setCustomApiUrl(e.target.value);
                  setSaveSuccessMsg(null);
                }}
                placeholder="https://api.sumora.vedoworld.in"
                className="w-full px-4 py-3 bg-zinc-900 border border-zinc-800 rounded-xl text-white text-sm focus:outline-none focus:border-purple-500 font-mono"
              />
            </div>

            <div className="bg-zinc-950/80 border border-zinc-900 p-4 rounded-xl space-y-2 text-xs text-zinc-400 leading-relaxed">
              <p className="font-semibold text-zinc-300">💡 Important Notes:</p>
              <p>
                • <strong>Web App:</strong> No configuration needed! Web app deployed on Render will automatically use its own relative host.
              </p>
              <p>
                • <strong>Android APK:</strong> Set this to your public Render URL (starting with <code>https://</code>) to allow image uploads and push notifications from the APK to your backend.
              </p>
            </div>

            {saveSuccessMsg && (
              <div className="bg-emerald-950/30 border border-emerald-900 text-emerald-400 text-xs p-2.5 rounded-lg text-center animate-fadeIn">
                {saveSuccessMsg}
              </div>
            )}

            <div className="flex gap-3 pt-2">
              <button
                onClick={() => {
                  try {
                    const trimmed = customApiUrl.trim();
                    if (trimmed) {
                      if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
                        alert("URL must start with http:// or https://");
                        return;
                      }
                      localStorage.setItem('sumora_custom_api_url', trimmed);
                      setSaveSuccessMsg("API URL successfully saved!");
                    } else {
                      localStorage.removeItem('sumora_custom_api_url');
                      setSaveSuccessMsg("API URL reset to default!");
                    }
                  } catch (err: any) {
                    alert("Failed to save: " + err.message);
                  }
                }}
                className="flex-1 py-3 rounded-xl bg-purple-600 hover:bg-purple-700 active:scale-[0.98] transition-all text-white text-xs font-bold cursor-pointer border-0 outline-none"
              >
                Save Config
              </button>

              <button
                onClick={() => {
                  setCustomApiUrl('');
                  try {
                    localStorage.removeItem('sumora_custom_api_url');
                    setSaveSuccessMsg("API URL reset to default!");
                  } catch {}
                }}
                className="py-3 px-4 rounded-xl bg-zinc-900 hover:bg-zinc-850 active:scale-[0.98] border border-zinc-800 transition-all text-zinc-300 text-xs font-medium cursor-pointer border-0 outline-none"
              >
                Reset
              </button>
            </div>
          </div>
        );

      case 'privacy_firebase_config':
        return (
          <div className="px-5 py-4 space-y-4 animate-fadeIn overflow-y-auto max-h-[80vh]">
            <div className="bg-zinc-950/80 border border-zinc-900 p-4 rounded-xl space-y-1.5 text-xs text-zinc-400 leading-relaxed">
              <p className="font-semibold text-zinc-300">⚙️ Custom Firebase Configuration</p>
              <p>
                Enter your Firebase Web App configuration credentials to authenticate Google Login and load feed items securely on your own domain or APK.
              </p>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-zinc-400 font-mono uppercase tracking-wider block">API Key</label>
                <input
                  type="text"
                  value={fbApiKey}
                  onChange={(e) => { setFbApiKey(e.target.value); setSaveSuccessMsg(null); }}
                  placeholder="AIzaSy..."
                  className="w-full px-4 py-2.5 bg-zinc-900 border border-zinc-800 rounded-xl text-white text-xs focus:outline-none focus:border-purple-500 font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-zinc-400 font-mono uppercase tracking-wider block">Project ID</label>
                  <input
                    type="text"
                    value={fbProjectId}
                    onChange={(e) => { setFbProjectId(e.target.value); setSaveSuccessMsg(null); }}
                    placeholder="my-firebase-project"
                    className="w-full px-4 py-2.5 bg-zinc-900 border border-zinc-800 rounded-xl text-white text-xs focus:outline-none focus:border-purple-500 font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-zinc-400 font-mono uppercase tracking-wider block">Auth Domain</label>
                  <input
                    type="text"
                    value={fbAuthDomain}
                    onChange={(e) => { setFbAuthDomain(e.target.value); setSaveSuccessMsg(null); }}
                    placeholder="project.firebaseapp.com"
                    className="w-full px-4 py-2.5 bg-zinc-900 border border-zinc-800 rounded-xl text-white text-xs focus:outline-none focus:border-purple-500 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-zinc-400 font-mono uppercase tracking-wider block">Storage Bucket</label>
                  <input
                    type="text"
                    value={fbStorageBucket}
                    onChange={(e) => { setFbStorageBucket(e.target.value); setSaveSuccessMsg(null); }}
                    placeholder="project.appspot.com"
                    className="w-full px-4 py-2.5 bg-zinc-900 border border-zinc-800 rounded-xl text-white text-xs focus:outline-none focus:border-purple-500 font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-zinc-400 font-mono uppercase tracking-wider block">Messaging Sender ID</label>
                  <input
                    type="text"
                    value={fbMessagingSenderId}
                    onChange={(e) => { setFbMessagingSenderId(e.target.value); setSaveSuccessMsg(null); }}
                    placeholder="123456789"
                    className="w-full px-4 py-2.5 bg-zinc-900 border border-zinc-800 rounded-xl text-white text-xs focus:outline-none focus:border-purple-500 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-zinc-400 font-mono uppercase tracking-wider block">App ID</label>
                  <input
                    type="text"
                    value={fbAppId}
                    onChange={(e) => { setFbAppId(e.target.value); setSaveSuccessMsg(null); }}
                    placeholder="1:1234:web:abcd"
                    className="w-full px-4 py-2.5 bg-zinc-900 border border-zinc-800 rounded-xl text-white text-xs focus:outline-none focus:border-purple-500 font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-zinc-400 font-mono uppercase tracking-wider block">Measurement ID (Opt)</label>
                  <input
                    type="text"
                    value={fbMeasurementId}
                    onChange={(e) => { setFbMeasurementId(e.target.value); setSaveSuccessMsg(null); }}
                    placeholder="G-XXXXXX"
                    className="w-full px-4 py-2.5 bg-zinc-900 border border-zinc-800 rounded-xl text-white text-xs focus:outline-none focus:border-purple-500 font-mono"
                  />
                </div>
              </div>
            </div>

            {saveSuccessMsg && (
              <div className="bg-emerald-950/30 border border-emerald-900 text-emerald-400 text-xs p-2.5 rounded-lg text-center animate-fadeIn">
                {saveSuccessMsg}
              </div>
            )}

            <div className="flex gap-3 pt-2">
              <button
                onClick={() => {
                  try {
                    if (fbApiKey.trim() && fbProjectId.trim()) {
                      const newConfig = {
                        apiKey: fbApiKey.trim(),
                        projectId: fbProjectId.trim(),
                        authDomain: fbAuthDomain.trim(),
                        storageBucket: fbStorageBucket.trim(),
                        messagingSenderId: fbMessagingSenderId.trim(),
                        appId: fbAppId.trim(),
                        measurementId: fbMeasurementId.trim()
                      };
                      localStorage.setItem('sumora_firebase_config', JSON.stringify(newConfig));
                      setSaveSuccessMsg("Firebase Configuration successfully saved! Please reload the app to apply changes.");
                      setTimeout(() => {
                        window.location.reload();
                      }, 1500);
                    } else {
                      alert("API Key and Project ID are required!");
                    }
                  } catch (err: any) {
                    alert("Failed to save: " + err.message);
                  }
                }}
                className="flex-1 py-3 rounded-xl bg-purple-600 hover:bg-purple-700 active:scale-[0.98] transition-all text-white text-xs font-bold cursor-pointer border-0 outline-none"
              >
                Save Config
              </button>

              <button
                onClick={() => {
                  setFbApiKey('');
                  setFbProjectId('');
                  setFbAuthDomain('');
                  setFbStorageBucket('');
                  setFbMessagingSenderId('');
                  setFbAppId('');
                  setFbMeasurementId('');
                  try {
                    localStorage.removeItem('sumora_firebase_config');
                    setSaveSuccessMsg("Firebase Configuration reset to default! Reloading...");
                    setTimeout(() => {
                      window.location.reload();
                    }, 1500);
                  } catch {}
                }}
                className="py-3 px-4 rounded-xl bg-zinc-900 hover:bg-zinc-850 active:scale-[0.98] border border-zinc-800 transition-all text-zinc-300 text-xs font-medium cursor-pointer border-0 outline-none"
              >
                Reset
              </button>
            </div>
          </div>
        );

      case 'privacy_delete':
        return (
          <div className="px-5 py-4 space-y-6 animate-fadeIn">
            <div className="flex justify-center mb-2">
              <div className="w-8 h-8 rounded-full bg-red-950/40 border border-red-900/50 flex items-center justify-center text-red-500 animate-pulse">
                <ShieldAlert className="w-6 h-6 animate-pulse" />
              </div>
            </div>

            <div className="space-y-2 text-center">
              <h3 className="text-base font-black text-rose-500 tracking-tight">Are you absolutely sure?</h3>
              <p className="text-zinc-400 text-xs leading-relaxed max-w-sm mx-auto">
                Deleting your Sumora user account is a permanent, non-reversible action. Please review what will be permanently deleted:
              </p>
            </div>

            {/* List of affected data */}
            <div className="bg-zinc-950/80 border border-zinc-900 p-4 rounded-xl space-y-3">
              <div className="flex gap-2.5 items-start">
                <span className="text-red-500 mt-0.5 text-xs select-none">✦</span>
                <p className="text-zinc-300 text-[11px] leading-relaxed">
                  <strong>Save History:</strong> All compiled boards and saved inspiration photos inside your library will be purged.
                </p>
              </div>
              <div className="flex gap-2.5 items-start">
                <span className="text-red-500 mt-0.5 text-xs select-none">✦</span>
                <p className="text-zinc-300 text-[11px] leading-relaxed">
                  <strong>Custom Curation:</strong> All photos you have curated or published on the platform will be deleted.
                </p>
              </div>
              <div className="flex gap-2.5 items-start">
                <span className="text-red-500 mt-0.5 text-xs select-none">✦</span>
                <p className="text-zinc-300 text-[11px] leading-relaxed">
                  <strong>Credentials & Profile:</strong> Your unique username, display name, and active session logins inside Firebase will be permanently removed.
                </p>
              </div>
            </div>

            {deleteError && (
              <div className="bg-red-950/30 border border-red-950 text-red-400 text-xs p-3 rounded-lg leading-relaxed text-center">
                {deleteError}
              </div>
            )}

            {/* Action Buttons */}
            <div className="space-y-2.5 pt-2">
              <button
                disabled={isDeleting}
                onClick={async () => {
                  if (!onDeleteAccount) return;
                  setIsDeleting(true);
                  setDeleteError(null);
                  try {
                    await onDeleteAccount();
                    handleClose();
                  } catch (err: any) {
                    setDeleteError(err.message || 'An error occurred while deleting your account.');
                    setIsDeleting(false);
                  }
                }}
                className="w-full py-3 rounded-xl bg-red-650 hover:bg-red-700 active:scale-[0.98] transition-all text-white text-xs font-black tracking-wide flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isDeleting ? (
                  <span>DELETING ACCOUNT...</span>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>YES, DELETE MY ACCOUNT</span>
                  </>
                )}
              </button>

              <button
                disabled={isDeleting}
                onClick={popSection}
                className="w-full py-3 rounded-xl bg-zinc-900 hover:bg-zinc-850 active:scale-[0.98] transition-all text-zinc-300 text-xs font-bold border border-zinc-800 cursor-pointer"
              >
                NO, KEEP MY ACCOUNT
              </button>
            </div>
          </div>
        );

      case 'security':
        return (
          <div className="space-y-0.5 animate-fadeIn">
            <button 
              onClick={() => pushSection('security_logged')}
              className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-zinc-900/60 active:bg-zinc-950 transition-all text-left group"
            >
              <span className="text-zinc-100 group-hover:text-white text-base font-medium tracking-tight">Logged In Account</span>
              <ChevronRight className="w-5 h-5 text-zinc-550 shrink-0" strokeWidth={1.5} />
            </button>
            <button 
              onClick={() => pushSection('security_logout')}
              className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-zinc-900/60 active:bg-zinc-950 transition-all text-left group"
            >
              <div className="flex flex-col">
                <span className="text-zinc-100 group-hover:text-white text-base font-medium tracking-tight">Logout All Devices</span>
                <span className="text-[10px] text-amber-500 font-medium">इस विकल्प को बाद में कार्यान्वित किया जाएगा</span>
              </div>
              <ChevronRight className="w-5 h-5 text-zinc-550 shrink-0" strokeWidth={1.5} />
            </button>
            <button 
              onClick={() => pushSection('security_info')}
              className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-zinc-900/60 active:bg-zinc-950 transition-all text-left group"
            >
              <span className="text-zinc-100 group-hover:text-white text-base font-medium tracking-tight">Account Security Info</span>
              <ChevronRight className="w-5 h-5 text-zinc-550 shrink-0" strokeWidth={1.5} />
            </button>
          </div>
        );

      case 'help_center':
        return (
          <div className="space-y-0.5 animate-fadeIn">
            <button 
              onClick={() => pushSection('help_faq')}
              className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-zinc-900/60 active:bg-zinc-950 transition-all text-left group"
            >
              <span className="text-zinc-100 group-hover:text-white text-base font-medium tracking-tight">FAQ</span>
              <ChevronRight className="w-5 h-5 text-zinc-550 shrink-0" strokeWidth={1.5} />
            </button>
            <button 
              onClick={() => pushSection('help_support')}
              className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-zinc-900/60 active:bg-zinc-950 transition-all text-left group"
            >
              <span className="text-zinc-100 group-hover:text-white text-base font-medium tracking-tight">Contact Support</span>
              <ChevronRight className="w-5 h-5 text-zinc-550 shrink-0" strokeWidth={1.5} />
            </button>
          </div>
        );

      case 'help_faq':
        {
          const faqItems = [
            {
              q: "What is Sumora?",
              a: "Sumora is a visual inspiration platform where users can explore high-quality images, creative ideas, designs, wallpapers, fashion inspiration and more."
            },
            {
              q: "Do I need an account to browse photos?",
              a: "No. You can explore photos without creating an account."
            },
            {
              q: "Why should I sign in?",
              a: "Signing in allows you to save your favorite posts and personalize your experience."
            },
            {
              q: "Can I save posts?",
              a: "Yes. Signed-in users can save posts to their personal collection."
            },
            {
              q: "Can I upload my own photos?",
              a: "Currently, only official Sumora administrators can publish content. User uploads may be introduced in future updates."
            },
            {
              q: "Can I download photos?",
              a: "Photo download is not available in the current version."
            },
            {
              q: "Can I delete my account?",
              a: "Yes. You can request account deletion from the account settings section."
            },
            {
              q: "Does Sumora work offline?",
              a: "No. An internet connection is required to browse and load content."
            },
            {
              q: "Why is an image not loading?",
              a: "Please check your internet connection and try again. If the issue continues, contact support."
            },
            {
              q: "How do I report a problem?",
              a: "Open Help Center → Contact Support and send us a message describing the issue."
            }
          ];

          return (
            <div className="space-y-0.5 animate-fadeIn">
              {faqItems.map((item, id) => {
                const isExpanded = expandedFaqIndex === id;
                return (
                  <div key={id} className="border-b border-zinc-900/40">
                    <button
                      onClick={() => setExpandedFaqIndex(isExpanded ? null : id)}
                      className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-zinc-900/40 transition-colors"
                    >
                      <span className="text-sm font-semibold text-zinc-100 tracking-tight pr-4">
                        {item.q}
                      </span>
                      <ChevronDown 
                        className={`w-4 h-4 text-zinc-500 shrink-0 transition-transform duration-200 ${isExpanded ? 'rotate-180 text-white' : ''}`} 
                        strokeWidth={1.5}
                      />
                    </button>
                    {isExpanded && (
                      <div className="px-5 pb-5 pt-1 text-xs text-zinc-400 leading-relaxed font-sans animate-fadeIn">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        }

      case 'help_support':
        return (
          <div className="px-5 py-4 space-y-6 animate-fadeIn font-sans">
            <div className="space-y-1.5">
              <h3 className="text-lg font-black text-white tracking-tight">Need help?</h3>
              <p className="text-zinc-405 text-xs leading-relaxed text-zinc-400">
                We're here to assist you. If you have any inquiries or face any issues, our team is ready to assist.
              </p>
            </div>

            <a 
              href="mailto:vedoworldsupport@gmail.com"
              className="block bg-zinc-950 border border-zinc-900 hover:border-zinc-800 transition-colors rounded-xl p-4 group"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-zinc-900 flex items-center justify-center text-zinc-400 group-hover:text-white transition-colors">
                  <Mail className="w-4 h-4" strokeWidth={1.5} />
                </div>
                <div>
                  <p className="text-[10px] text-zinc-500 font-mono tracking-wider uppercase font-semibold">Support Email</p>
                  <p className="text-xs font-black text-zinc-200 group-hover:text-white transition-colors">vedoworldsupport@gmail.com</p>
                </div>
              </div>
            </a>

            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Bug className="w-4 h-4 text-red-500" strokeWidth={1.5} />
                <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Report a Bug</h4>
              </div>
              <div className="bg-zinc-950/80 border border-zinc-900/60 p-4 rounded-xl space-y-2 text-xs text-zinc-300 leading-relaxed">
                <p>Found a problem in the app? Send us:</p>
                <ul className="list-disc list-inside space-y-1 text-zinc-400 pl-1">
                  <li>Device name</li>
                  <li>Android version</li>
                  <li>Screenshot (if available)</li>
                  <li>Description of the issue</li>
                </ul>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-500" strokeWidth={1.5} />
                <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Feature Request</h4>
              </div>
              <p className="bg-zinc-950/80 border border-zinc-900/60 p-4 rounded-xl text-xs text-zinc-400 leading-relaxed">
                Have an idea to improve Sumora? Send us your suggestion and our team will review it.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Info className="w-4 h-4 text-blue-500" strokeWidth={1.5} />
                <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-400">General Support</h4>
              </div>
              <p className="bg-zinc-950/80 border border-zinc-900/60 p-4 rounded-xl text-xs text-zinc-400 leading-relaxed">
                For account issues, technical problems, feedback, or questions, contact us directly at <span className="font-bold text-white">vedoworldsupport@gmail.com</span>.
              </p>
            </div>

            <div className="pt-4 border-t border-zinc-900/60 flex items-center justify-between text-zinc-500 text-[11px] font-mono">
              <div>
                <span className="block font-medium">App Version:</span>
                <span className="text-zinc-300 text-xs font-bold">Sumora v1.0.0</span>
              </div>
              <div className="text-right">
                <span className="block font-medium">Powered by:</span>
                <span className="text-zinc-300 text-xs font-bold">VedoWorld</span>
              </div>
            </div>
          </div>
        );

      case 'privacy_policy':
        return (
          <div className="px-5 py-4 space-y-6 animate-fadeIn font-sans text-xs text-zinc-300 leading-relaxed max-h-[85vh] overflow-y-auto">
            <div className="space-y-1">
              <span className="text-[10px] text-zinc-500 font-mono tracking-wider uppercase block">Document</span>
              <h3 className="text-base font-black text-white tracking-tight">Privacy Policy</h3>
              <p className="text-[11px] text-zinc-500 font-mono">Last Updated: June 2026</p>
            </div>

            <p className="text-zinc-300">
              Welcome to Sumora.
            </p>

            <p className="text-zinc-400">
              Sumora is a visual discovery and inspiration platform operated by Himanshu Joshi under VedoWorld. This Privacy Policy explains how we collect, use, store, and protect your information when you use the Sumora application, website, and related services.
            </p>

            {/* Sections */}
            <div className="space-y-5">
              <div className="space-y-1.5">
                <h4 className="text-xs font-black text-white uppercase tracking-wider font-mono text-zinc-200">1. WHO WE ARE</h4>
                <p className="text-zinc-400">
                  Sumora is a product of VedoWorld.
                </p>
                <div className="bg-zinc-950/60 border border-zinc-900/60 p-3 rounded-xl space-y-1 font-mono text-[11px]">
                  <p><span className="text-zinc-500">Owned and operated by:</span> <span className="text-zinc-300 font-bold">Himanshu Joshi</span></p>
                  <p><span className="text-zinc-500">Website:</span> <a href="https://vedoworld.in" target="_blank" rel="noopener noreferrer" className="text-white underline hover:text-zinc-400 inline-flex items-center gap-1">vedoworld.in <ExternalLink className="w-2.5 h-2.5 inline" /></a></p>
                  <p><span className="text-zinc-500">Support Email:</span> <a href="mailto:vedoworldsupport@gmail.com" className="text-white underline hover:text-zinc-400">vedoworldsupport@gmail.com</a></p>
                </div>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-black text-white uppercase tracking-wider font-mono text-zinc-200">2. INFORMATION WE COLLECT</h4>
                <p className="text-zinc-400">When you use Sumora, we may collect the following information:</p>
                <div className="bg-zinc-950/60 border border-zinc-900/60 p-3 rounded-xl space-y-3">
                  <div>
                    <span className="text-[11px] text-zinc-300 font-bold block mb-1">Account Information:</span>
                    <ul className="list-disc list-inside space-y-0.5 text-zinc-400 text-[11px] pl-1">
                      <li>Name</li>
                      <li>Email Address</li>
                      <li>Profile Photo</li>
                      <li>Username</li>
                    </ul>
                  </div>
                  <div>
                    <span className="text-[11px] text-zinc-300 font-bold block mb-1">Authentication Information:</span>
                    <p className="text-[11px] text-zinc-400 font-sans">Google Sign-In account information provided by Google Authentication services.</p>
                  </div>
                  <div>
                    <span className="text-[11px] text-zinc-300 font-bold block mb-1">Usage Information:</span>
                    <ul className="list-disc list-inside space-y-0.5 text-zinc-400 text-[11px] pl-1">
                      <li>Saved posts</li>
                      <li>Liked posts</li>
                      <li>Basic account activity</li>
                    </ul>
                  </div>
                </div>
                <p className="text-[11px] text-zinc-500 italic">We do not intentionally collect precise location data, government documents, payment information, or biometrics.</p>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-black text-white uppercase tracking-wider font-mono text-zinc-200">3. HOW WE USE YOUR INFORMATION</h4>
                <p className="text-zinc-400">We use your information to:</p>
                <ul className="list-disc list-inside space-y-1 text-zinc-400 pl-1 text-[11px]">
                  <li>Create and manage your account</li>
                  <li>Personalize your experience</li>
                  <li>Enable saved posts and account features</li>
                  <li>Provide customer support</li>
                  <li>Improve platform performance</li>
                  <li>Send service-related notifications</li>
                  <li>Protect platform security</li>
                </ul>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-black text-white uppercase tracking-wider font-mono text-zinc-200">4. CONTENT ON SUMORA</h4>
                <p className="text-zinc-400">
                  Some images displayed on Sumora may be sourced from third-party image providers or publicly available sources. We make reasonable efforts to respect intellectual property rights.
                </p>
                <p className="text-zinc-400">
                  If you believe content displayed on Sumora violates your copyright, please contact us at: <a href="mailto:vedoworldsupport@gmail.com" className="text-white underline hover:text-zinc-400">vedoworldsupport@gmail.com</a>
                </p>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-black text-white uppercase tracking-wider font-mono text-zinc-200">5. USER GENERATED CONTENT</h4>
                <p className="text-zinc-400">
                  At present, content is published by authorized administrators. In future versions, users may be allowed to upload content.
                </p>
                <p className="text-zinc-400">
                  Users retain ownership of any content they upload. By uploading content, users grant Sumora a non-exclusive, worldwide, royalty-free license to display, distribute, store, and promote such content within the platform.
                </p>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-black text-white uppercase tracking-wider font-mono text-zinc-200">6. DATA STORAGE</h4>
                <p className="text-zinc-400">
                  User information may be stored using secure third-party infrastructure and cloud services. Reasonable technical and organizational measures are used to protect user information. However, no online platform can guarantee absolute security.
                </p>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-black text-white uppercase tracking-wider font-mono text-zinc-200">7. SHARING OF INFORMATION</h4>
                <p className="text-zinc-400">
                  We do not sell personal information. We may share information when required by law, to protect platform security, or with service providers necessary to operate Sumora.
                </p>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-black text-white uppercase tracking-wider font-mono text-zinc-200">8. NOTIFICATIONS</h4>
                <p className="text-zinc-400">
                  Sumora may send notifications regarding account updates, new features, service announcements, and important platform information. Users may disable notifications through device settings when available.
                </p>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-black text-white uppercase tracking-wider font-mono text-zinc-200">9. CHILDREN'S PRIVACY</h4>
                <p className="text-zinc-400">
                  Sumora is intended for users aged 13 years and older. We do not knowingly collect personal information from children under 13.
                </p>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-black text-white uppercase tracking-wider font-mono text-zinc-200">10. ACCOUNT DELETION</h4>
                <p className="text-zinc-400">
                  Users may request deletion of their account. Upon receiving a valid request, we will begin the deletion process and remove personal data within a reasonable period, unless retention is required by law.
                </p>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-black text-white uppercase tracking-wider font-mono text-zinc-200">11. INTERNATIONAL USERS</h4>
                <p className="text-zinc-400">
                  Sumora may be accessed worldwide. By using the service, users acknowledge that information may be processed in jurisdictions where Sumora or its service providers operate.
                </p>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-black text-white uppercase tracking-wider font-mono text-zinc-200">12. FUTURE FEATURES</h4>
                <p className="text-zinc-400">
                  Future versions of Sumora may introduce user uploads, premium subscriptions, advertising services, and additional community features. This Privacy Policy may be updated as features evolve.
                </p>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-black text-white uppercase tracking-wider font-mono text-zinc-200">13. CHANGES TO THIS POLICY</h4>
                <p className="text-zinc-400">
                  We may update this Privacy Policy from time to time. Updated versions will be published within the application or on our official website.
                </p>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-black text-white uppercase tracking-wider font-mono text-zinc-200">14. CONTACT US</h4>
                <p className="text-zinc-400 font-sans">For questions regarding this Privacy Policy:</p>
                <div className="bg-zinc-950/60 border border-zinc-900/60 p-3 rounded-xl space-y-1 font-mono text-[11px]">
                  <p><span className="text-zinc-500 font-sans">Email:</span> <a href="mailto:vedoworldsupport@gmail.com" className="text-white underline hover:text-zinc-400">vedoworldsupport@gmail.com</a></p>
                  <p><span className="text-zinc-500 font-sans">Website:</span> <a href="https://vedoworld.in" target="_blank" rel="noopener noreferrer" className="text-white underline hover:text-zinc-400 inline-flex items-center gap-1">vedoworld.in <ExternalLink className="w-2.5 h-2.5 inline" /></a></p>
                  <p><span className="text-zinc-500 font-sans">Owned and operated by:</span> <span className="text-zinc-300 font-bold font-sans">Himanshu Joshi (VedoWorld)</span></p>
                </div>
              </div>
            </div>
          </div>
        );

      case 'terms':
        return (
          <div className="px-5 py-4 space-y-6 animate-fadeIn font-sans text-xs text-zinc-300 leading-relaxed max-h-[85vh] overflow-y-auto">
            <div className="space-y-1">
              <span className="text-[10px] text-zinc-500 font-mono tracking-wider uppercase block">Document</span>
              <h3 className="text-base font-black text-white tracking-tight">Terms of Service</h3>
              <p className="text-[11px] text-zinc-500 font-mono">Last Updated: June 2026</p>
            </div>

            <p className="text-zinc-300">
              Welcome to Sumora.
            </p>

            <p className="text-zinc-400">
              These Terms of Service (&quot;Terms&quot;) govern your access to and use of the Sumora platform, including the mobile application, website, content, features, and services provided by VedoWorld.
            </p>

            <p className="text-zinc-400 font-medium">
              By accessing or using Sumora, you agree to comply with these Terms. If you do not agree with these Terms, please do not use the platform.
            </p>

            {/* Sections */}
            <div className="space-y-5">
              <div className="space-y-1.5">
                <h4 className="text-xs font-black text-white uppercase tracking-wider font-mono text-zinc-200">1. ABOUT SUMORA</h4>
                <p className="text-zinc-400">
                  Sumora is a visual discovery and inspiration platform that allows users to explore, save, and share visual content. Sumora is a product of VedoWorld.
                </p>
                <div className="bg-zinc-950/60 border border-zinc-900/60 p-3 rounded-xl space-y-1 font-mono text-[11px]">
                  <p><span className="text-zinc-500">Owned and operated by:</span> <span className="text-zinc-300 font-bold">Himanshu Joshi</span></p>
                  <p><span className="text-zinc-500">Website:</span> <a href="https://vedoworld.in" target="_blank" rel="noopener noreferrer" className="text-white underline hover:text-zinc-400 inline-flex items-center gap-1">vedoworld.in <ExternalLink className="w-2.5 h-2.5 inline" /></a></p>
                  <p><span className="text-zinc-500">Support:</span> <a href="mailto:vedoworldsupport@gmail.com" className="text-white underline hover:text-zinc-400">vedoworldsupport@gmail.com</a></p>
                </div>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-black text-white uppercase tracking-wider font-mono text-zinc-200">2. ELIGIBILITY</h4>
                <p className="text-zinc-400 font-sans">You must be at least 13 years old to use Sumora. By using Sumora, you confirm that:</p>
                <ul className="list-disc list-inside space-y-1 text-zinc-400 pl-1 text-[11px]">
                  <li>You are at least 13 years of age.</li>
                  <li>You have the legal ability to accept these Terms.</li>
                  <li>You will comply with applicable laws and regulations.</li>
                </ul>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-black text-white uppercase tracking-wider font-mono text-zinc-200">3. ACCOUNT REGISTRATION</h4>
                <p className="text-zinc-400">
                  Some features require a Sumora account. Users may register using supported authentication methods such as Google Sign-In.
                </p>
                <p className="text-zinc-400">You are responsible for:</p>
                <ul className="list-disc list-inside space-y-1 text-zinc-400 pl-1 text-[11px]">
                  <li>Maintaining account security.</li>
                  <li>Keeping account information accurate.</li>
                  <li>Activities performed through your account.</li>
                </ul>
                <p className="text-zinc-400">You must not impersonate another person or provide false information.</p>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-black text-white uppercase tracking-wider font-mono text-zinc-200">4. USERNAMES</h4>
                <p className="text-zinc-400">Users may choose a username. Usernames must not:</p>
                <ul className="list-disc list-inside space-y-1 text-zinc-400 pl-1 text-[11px]">
                  <li>Impersonate individuals or organizations.</li>
                  <li>Contain offensive, abusive, or illegal content.</li>
                  <li>Infringe intellectual property rights.</li>
                </ul>
                <p className="text-zinc-400">Sumora reserves the right to modify or remove usernames that violate these Terms.</p>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-black text-white uppercase tracking-wider font-mono text-zinc-200">5. ACCEPTABLE USE</h4>
                <p className="text-zinc-400 font-sans">You agree not to:</p>
                <ul className="list-disc list-inside space-y-1 text-zinc-400 pl-1 text-[11px]">
                  <li>Violate laws or regulations.</li>
                  <li>Distribute harmful software.</li>
                  <li>Attempt unauthorized access to systems.</li>
                  <li>Abuse, harass, threaten, or intimidate others.</li>
                  <li>Engage in fraudulent activities.</li>
                  <li>Interfere with platform operations.</li>
                </ul>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-black text-white uppercase tracking-wider font-mono text-zinc-200">6. CONTENT ON SUMORA</h4>
                <p className="text-zinc-400">
                  Content displayed on Sumora may include images, visual media, user-generated content, or third-party sourced content. Some images may be sourced from third-party image providers or publicly available sources. We make reasonable efforts to respect intellectual property rights.
                </p>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-black text-white uppercase tracking-wider font-mono text-zinc-200">7. FUTURE USER UPLOADS</h4>
                <p className="text-zinc-400">
                  Future versions of Sumora may allow users to upload content. Users retain ownership of the content they upload. By uploading content, users grant Sumora a non-exclusive, worldwide, royalty-free license to display, store, share, and promote content within Sumora services. This license ends when the content is removed, except where retention is legally required.
                </p>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-black text-white uppercase tracking-wider font-mono text-zinc-200">8. PROHIBITED CONTENT</h4>
                <p className="text-zinc-400 font-sans">The following content is prohibited:</p>
                <ul className="list-disc list-inside space-y-0.5 text-zinc-400 pl-1 text-[11px]">
                  <li>Illegal content</li>
                  <li>Hate speech or harassment</li>
                  <li>Terrorist content</li>
                  <li>Child exploitation material</li>
                  <li>Violence glorification</li>
                  <li>Copyright infringement</li>
                  <li>Fraudulent content</li>
                  <li>Malware or harmful code</li>
                  <li>Adult sexual exploitation content</li>
                </ul>
                <p className="text-zinc-400">Sumora may remove prohibited content without notice.</p>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-black text-white uppercase tracking-wider font-mono text-zinc-200">9. COPYRIGHT POLICY</h4>
                <p className="text-zinc-400 font-sans">
                  We respect intellectual property rights. If you believe content on Sumora infringes your copyright, contact <a href="mailto:vedoworldsupport@gmail.com" className="text-white underline hover:text-zinc-400">vedoworldsupport@gmail.com</a> with sufficient information to identify the material.
                </p>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-black text-white uppercase tracking-wider font-mono text-zinc-200">10. SAVED POSTS AND SHARING</h4>
                <p className="text-zinc-400">
                  Users may save and share content through available platform features. Sharing functionality must not be used for spam, harassment, illegal distribution, or abuse.
                </p>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-black text-white uppercase tracking-wider font-mono text-zinc-200">11. ACCOUNT SUSPENSION OR TERMINATION</h4>
                <p className="text-zinc-400">
                  Sumora may suspend or terminate accounts that violate these Terms, engage in abuse/fraud, harm platform security, or repeatedly violate community standards.
                </p>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-black text-white uppercase tracking-wider font-mono text-zinc-200">12. ACCOUNT DELETION</h4>
                <p className="text-zinc-400">
                  Users may request account deletion. Upon receiving a valid request, Sumora will begin the deletion process and remove personal information within a reasonable period unless retention is required by law.
                </p>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-black text-white uppercase tracking-wider font-mono text-zinc-200">13. SERVICE AVAILABILITY</h4>
                <p className="text-zinc-400">
                  We strive to keep Sumora available and functional. However, we do not guarantee uninterrupted access. Services may be modified, suspended, or discontinued at any time.
                </p>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-black text-white uppercase tracking-wider font-mono text-zinc-200">14. FUTURE FEATURES</h4>
                <p className="text-zinc-400">
                  Future versions of Sumora may introduce user uploads, advertising services, premium subscriptions, community features, or additional platform functionality.
                </p>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-black text-white uppercase tracking-wider font-mono text-zinc-200">15. DISCLAIMER</h4>
                <p className="text-zinc-400">
                  Sumora is provided on an &quot;as is&quot; and &quot;as available&quot; basis. To the maximum extent permitted by law, Sumora makes no guarantees regarding: continuous availability, accuracy of third-party content, error-free operation, or device compatibility. Users use the platform at their own risk.
                </p>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-black text-white uppercase tracking-wider font-mono text-zinc-200">16. LIMITATION OF LIABILITY</h4>
                <p className="text-zinc-400">
                  To the extent permitted by applicable law, VedoWorld, Himanshu Joshi, employees, affiliates, and partners shall not be liable for indirect, incidental, special, consequential, or punitive damages arising from the use of Sumora.
                </p>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-black text-white uppercase tracking-wider font-mono text-zinc-200">17. CHANGES TO THESE TERMS</h4>
                <p className="text-zinc-400">
                  We may update these Terms periodically. Updated versions will be published through the application or official website. Continued use of Sumora after updates constitutes acceptance of the revised Terms.
                </p>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-black text-white uppercase tracking-wider font-mono text-zinc-200">18. GOVERNING LAW</h4>
                <p className="text-zinc-400">
                  These Terms shall be governed by and interpreted in accordance with the laws of India. Any disputes arising from these Terms shall be subject to the jurisdiction of courts located in Gujarat, India.
                </p>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-zinc-900/60 font-mono text-[10px] space-y-1">
                <p className="text-zinc-500 font-bold uppercase">19. CONTACT US</p>
                <p><span className="text-zinc-500">Email:</span> <a href="mailto:vedoworldsupport@gmail.com" className="text-white underline">vedoworldsupport@gmail.com</a></p>
                <p><span className="text-zinc-500">Website:</span> <a href="https://vedoworld.in" target="_blank" rel="noopener noreferrer" className="text-white underline inline-flex items-center gap-1">vedoworld.in <ExternalLink className="w-2.5 h-2.5 inline" /></a></p>
                <p className="text-zinc-400 pt-1">Owned and Operated By: <span className="text-white font-bold">Himanshu Joshi</span></p>
                <p className="text-zinc-400">Product: <span className="text-white font-bold font-sans">Sumora</span></p>
                <p className="text-zinc-400 font-sans">Company: <span className="text-white font-bold">VedoWorld</span></p>
                <p className="text-zinc-550 pt-2 text-[9px]">© VedoWorld. All Rights Reserved.</p>
              </div>
            </div>
          </div>
        );

      case 'about':
        return (
          <div className="space-y-0.5 animate-fadeIn">
            <button 
              onClick={() => pushSection('about_version')}
              className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-zinc-900/60 active:bg-zinc-950 transition-all text-left group"
            >
              <span className="text-zinc-100 group-hover:text-white text-base font-medium tracking-tight">Version</span>
              <ChevronRight className="w-5 h-5 text-zinc-550 shrink-0" strokeWidth={1.5} />
            </button>
            <button 
              onClick={() => pushSection('about_dev')}
              className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-zinc-900/60 active:bg-zinc-950 transition-all text-left group"
            >
              <span className="text-zinc-100 group-hover:text-white text-base font-medium tracking-tight">Developer</span>
              <ChevronRight className="w-5 h-5 text-zinc-550 shrink-0" strokeWidth={1.5} />
            </button>
            <button 
              onClick={() => pushSection('about_web')}
              className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-zinc-900/60 active:bg-zinc-950 transition-all text-left group"
            >
              <span className="text-zinc-100 group-hover:text-white text-base font-medium tracking-tight">Website</span>
              <ChevronRight className="w-5 h-5 text-zinc-550 shrink-0" strokeWidth={1.5} />
            </button>
            <button 
              onClick={() => pushSection('privacy_api_config')}
              className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-zinc-900/60 active:bg-zinc-950 transition-all text-left group"
            >
              <div className="flex flex-col">
                <span className="text-zinc-100 group-hover:text-white text-base font-medium tracking-tight">Server API Config</span>
                <span className="text-[11px] text-zinc-400">Custom backend domain configuration</span>
              </div>
              <ChevronRight className="w-5 h-5 text-zinc-550 shrink-0" strokeWidth={1.5} />
            </button>
            <button 
              onClick={() => pushSection('privacy_firebase_config')}
              className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-zinc-900/60 active:bg-zinc-950 transition-all text-left group"
            >
              <div className="flex flex-col">
                <span className="text-zinc-100 group-hover:text-white text-base font-medium tracking-tight">Firebase Configuration</span>
                <span className="text-[11px] text-zinc-400">Configure your Firestore and Google Auth keys</span>
              </div>
              <ChevronRight className="w-5 h-5 text-zinc-550 shrink-0" strokeWidth={1.5} />
            </button>
          </div>
        );

      // Remaining Leaf sub-menus - structured completely empty as requested by user ("abhi kuchh bhi mat likhna kisme kya likhna he vo me tuje baad me dunga ok")
      default:
        return (
          <div className="px-5 py-12 flex flex-col items-center justify-center text-center space-y-4 animate-fadeIn">
            <div className="w-16 h-16 rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-650 font-mono text-xl select-none">
              ?
            </div>
            <p className="text-sm font-semibold text-zinc-100 tracking-tight">Option Panel Empty</p>
            <p className="text-xs text-zinc-550 max-w-xs leading-relaxed font-sans">
              No configuration details have been provided yet. This screen is reserved and will be configured in the next update.
            </p>
          </div>
        );
    }
  };

  const isFullScreenDoc = 
    currentSection === 'privacy_policy' || 
    currentSection === 'terms' || 
    currentSection === 'about_version' || 
    currentSection === 'about_dev' || 
    currentSection === 'about_web' ||
    currentSection === 'help_faq' ||
    currentSection === 'help_support';

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Full-width Translucent Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.45 }}
            exit={{ opacity: 0 }}
            onClick={handleClose}
            className="fixed inset-0 bg-black z-50 cursor-pointer"
          />

          {/* Drawer Panel - Pure Black `#000000` to Match Screenshots */}
          {!isFullScreenDoc && (
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 26, stiffness: 240 }}
              className="fixed right-0 top-0 bottom-0 w-full max-w-xs sm:max-w-md bg-[#000000] text-white z-50 flex flex-col shadow-2xl overflow-hidden selection:bg-white selection:text-black"
            >
              {/* Pinterest Mobile Style Header */}
              <div className="flex items-center justify-between p-4 px-5 border-b border-zinc-900/40 shrink-0 bg-[#000000]">
                <div className="flex items-center gap-1.5 w-full">
                  {currentSection !== 'main' ? (
                    <button 
                      onClick={popSection}
                      className="p-1.5 rounded-full hover:bg-zinc-900 text-zinc-200 hover:text-white transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="w-6 h-6" strokeWidth={1.5} />
                    </button>
                  ) : (
                    <button 
                      onClick={handleClose}
                      className="p-1.5 rounded-full hover:bg-zinc-900 text-zinc-200 hover:text-white transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="w-6 h-6" strokeWidth={1.5} />
                    </button>
                  )}
                  
                  {/* Centered title matching mockup */}
                  <div className="flex-1 text-center pr-8">
                    <h2 className="text-[17px] font-bold tracking-tight text-white select-none">
                      {renderSubTopicTitle(currentSection)}
                    </h2>
                  </div>
                </div>
              </div>

              {/* Scrollable Content (No container boxes, just pure elegant black lists) */}
              <div className="flex-1 overflow-y-auto py-3 space-y-6">
                {renderSectionContent()}
              </div>

              {/* Flat Minimal Footer */}
              <div className="p-4 select-none bg-[#000000] text-center border-t border-zinc-950">
                <p className="text-[10px] text-zinc-650 font-mono tracking-widest uppercase">SUMORA • SYSTEM SETTING</p>
              </div>
            </motion.div>
          )}

          {/* Full Screen White Page container for Privacy, Terms, Version, Developer, & Website */}
          {isFullScreenDoc && (
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 30 }}
              transition={{ duration: 0.28, ease: 'easeOut' }}
              className="fixed inset-0 bg-white text-zinc-900 z-[9999] flex flex-col overflow-hidden selection:bg-purple-500/10 selection:text-purple-900 font-sans"
            >
              {/* Header */}
              <div id="full-doc-header" className="flex items-center justify-between px-6 py-4 border-b border-zinc-100 shrink-0 bg-white">
                <div className="flex items-center gap-2">
                  <SumoraLogo className="w-8 h-8" />
                  <span className="text-[20px] font-extrabold text-zinc-950 tracking-tight leading-none">
                    {dbPageData && dbPageData.published ? dbPageData.title : (
                      currentSection === 'privacy_policy' ? 'Policy' : 
                      currentSection === 'terms' ? 'Terms' : 
                      currentSection === 'about_version' ? 'Version' : 
                      currentSection === 'about_dev' ? 'Developer' : 
                      currentSection === 'about_web' ? 'Website' : 
                      currentSection === 'help_faq' ? 'FAQ' : 
                      currentSection === 'help_support' ? 'Support' : ''
                    )}
                  </span>
                </div>
                
                <button 
                  onClick={popSection}
                  className="p-2 rounded-full hover:bg-zinc-100 active:scale-95 transition-all text-zinc-800 hover:text-black cursor-pointer bg-transparent border-0 font-bold"
                >
                  <X className="w-6 h-6" strokeWidth={1.5} />
                </button>
              </div>

              {/* Table of Contents Decorative Bar (Matches screenshot layout) */}
              <div className="border-b border-zinc-100 px-6 py-3.5 flex items-center justify-between text-zinc-900 bg-zinc-50/50 shrink-0">
                <span className="text-sm font-semibold tracking-tight text-zinc-700 select-none">Table of contents</span>
                <button className="w-6 h-6 flex items-center justify-center text-zinc-650 hover:text-black transition-colors rounded-full hover:bg-zinc-200/50">
                  <span className="text-xl font-light leading-none">+</span>
                </button>
              </div>

              {/* Scrollable Document Container */}
              <div className="flex-1 overflow-y-auto px-6 sm:px-12 py-10">
                <div className="max-w-3xl mx-auto w-full">
                  {/* Giant Hero Title */}
                  <div className="text-center my-8 sm:my-14 space-y-4 animate-fadeIn">
                    <h1 className="text-[44px] sm:text-[56px] font-black text-zinc-950 tracking-tighter leading-none">
                      {dbPageData && dbPageData.published ? dbPageData.title : (
                        currentSection === 'privacy_policy' ? 'Privacy Policy' : 
                        currentSection === 'terms' ? 'Terms of Service' : 
                        currentSection === 'about_version' ? 'Version' : 
                        currentSection === 'about_dev' ? 'Developer' : 
                        currentSection === 'about_web' ? 'Website' : 
                        currentSection === 'help_faq' ? 'Frequently Asked Questions' : 
                        currentSection === 'help_support' ? 'Contact Support' : ''
                      )}
                    </h1>
                    <p className="text-xs sm:text-sm font-semibold tracking-wider text-zinc-400 uppercase font-mono">
                      {currentSection === 'privacy_policy' || currentSection === 'terms' ? 'Last Updated: June 2026' : 
                       currentSection === 'help_faq' || currentSection === 'help_support' ? 'Sumora Support Center' : 
                       dbPageData && dbPageData.version ? `Document Version: ${dbPageData.version}` : 'Sumora Ecosystem'}
                    </p>
                  </div>

                  {/* Render the core content styled perfectly in light mode */}
                  {(() => {
                    if (dbPageLoading) {
                      return (
                        <div className="flex flex-col items-center justify-center py-20 space-y-3">
                          <div className="w-6 h-6 border-2 border-zinc-200 border-t-zinc-800 rounded-full animate-spin" />
                          <span className="text-xs font-mono text-zinc-400">Loading live page...</span>
                        </div>
                      );
                    }

                    if (dbPageData && dbPageData.published) {
                      return renderCustomDbPage(dbPageData.title, dbPageData.content, dbPageData.version);
                    }

                    return (
                      <div className="text-center py-16 px-4 space-y-4">
                        <div className="w-12 h-12 rounded-2xl bg-zinc-50 border border-zinc-100 flex items-center justify-center mx-auto text-zinc-400">
                          <Info className="w-6 h-6" />
                        </div>
                        <div className="space-y-1">
                          <h3 className="text-sm font-bold text-zinc-900">No content published</h3>
                          <p className="text-xs text-zinc-500 max-w-sm mx-auto leading-relaxed">
                            This page content has not been set in the database yet. Authenticated administrators can configure this page dynamically in the Admin Panel.
                          </p>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            </motion.div>
          )}
        </>
      )}
    </AnimatePresence>
  );
}
