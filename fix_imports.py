import re

with open('recovered_auth.js', 'r') as f:
    content = f.read()

# Replace Vite imports
imports = """import { jsxDEV } from "react/jsx-dev-runtime";
import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Eye, EyeOff, AlertCircle, ArrowLeft, CheckCircle2 } from "lucide-react";
import { auth, db } from "../firebase";
import { signInWithCustomToken } from "firebase/auth";
import SumoraLogo from "./SumoraLogo";
import { getApiUrl } from "../utils/api";
"""

content = re.sub(r'import __vite__cjsImport0_react_jsxDevRuntime.*?import SumoraLogo from "/src/components/SumoraLogo.tsx";', imports, content, flags=re.DOTALL)

with open('src/components/AuthScreen.jsx', 'w') as f:
    f.write(content)
