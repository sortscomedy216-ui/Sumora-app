import __vite__cjsImport0_react_jsxDevRuntime from "/node_modules/.vite/deps/react_jsx-dev-runtime.js?v=3d7a9198"; const jsxDEV = __vite__cjsImport0_react_jsxDevRuntime["jsxDEV"];
import __vite__cjsImport1_react from "/node_modules/.vite/deps/react.js?v=3d7a9198"; const useState = __vite__cjsImport1_react["useState"]; const useEffect = __vite__cjsImport1_react["useEffect"];
import { motion, AnimatePresence } from "/node_modules/.vite/deps/motion_react.js?v=3d7a9198";
import { Eye, EyeOff, AlertCircle, ArrowLeft, CheckCircle2 } from "/node_modules/.vite/deps/lucide-react.js?v=3d7a9198";
import { auth } from "/src/firebase.ts";
import { signInWithCustomToken } from "/node_modules/.vite/deps/firebase_auth.js?v=3d7a9198";
import SumoraLogo from "/src/components/SumoraLogo.tsx";
export default function AuthScreen({ onLoginSuccess }) {
  const [mode, setMode] = useState("login");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [signupUsername, setSignupUsername] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupOtp, setSignupOtp] = useState("");
  const [forgotPasswordIdentifier, setForgotPasswordIdentifier] = useState("");
  const [forgotPasswordOtp, setForgotPasswordOtp] = useState("");
  const [forgotPasswordHint, setForgotPasswordHint] = useState("");
  const [usernameStatus, setUsernameStatus] = useState("idle");
  const getApiUrl = () => {
    return "https://api.sumora.vedoworld.in";
  };
  useEffect(() => {
    if (mode !== "signup_username") return;
    if (signupUsername.length < 3) {
      setUsernameStatus("idle");
      return;
    }
    console.log(`[Frontend] Username changed, debouncing for check: ${signupUsername}`);
    const timer = setTimeout(async () => {
      console.log(`[Frontend] Debounce finished, starting check for: ${signupUsername}`);
      setUsernameStatus("checking");
      try {
        const url = `${getApiUrl().replace(/\/$/, "")}/api/auth/check-username`;
        console.log(`[Frontend] Calling API: ${url}`);
        const response = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username: signupUsername })
        });
        console.log(`[Frontend] Response status: ${response.status}`);
        const contentType = response.headers.get("content-type");
        if (contentType && contentType.includes("text/html")) {
          setUsernameStatus("idle");
          setError("Preview Proxy Blocked: Please open the app in a New Tab (icon in top right) to use the backend API.");
          return;
        }
        const data = await response.json();
        console.log(`[Frontend] Response data:`, data);
        if (data.available) {
          setUsernameStatus("available");
        } else {
          setUsernameStatus("taken");
        }
      } catch (e) {
        setUsernameStatus("idle");
        setError(`API Error: ${e.message || String(e)}`);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [signupUsername, mode]);
  const handleLogin = async () => {
    if (!loginIdentifier || !loginPassword) {
      setError("Please enter all fields.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      console.log(`[handleLogin] Requesting URL: ${getApiUrl().replace(/\/$/, "")}/api/auth/login`);
      const response = await fetch(`${getApiUrl().replace(/\/$/, "")}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: loginIdentifier,
          password: loginPassword
        })
      });
      const contentType = response.headers.get("content-type");
      if (contentType && contentType.includes("text/html")) {
        throw new Error("Preview Proxy Blocked: Please open the app in a New Tab (icon in top right) to use the backend API.");
      }
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Login failed");
      }
      if (data.customToken) {
        await signInWithCustomToken(auth, data.customToken);
        onLoginSuccess();
      }
    } catch (err) {
      console.error("[handleLogin] Error:", err);
      if (err.message === "Failed to fetch") {
        setError(`Network Error (Failed to fetch). URL: ${getApiUrl().replace(/\/$/, "")}/api/auth/login. Check console for details.`);
      } else {
        setError(err.message || "Login failed");
      }
    } finally {
      setLoading(false);
    }
  };
  const handleRequestOtp = async () => {
    if (!signupEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(signupEmail)) {
      setError("Please enter a valid email address.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const response = await fetch(`${getApiUrl().replace(/\/$/, "")}/api/auth/request-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: signupEmail, isSignup: true, password: signupPassword })
      });
      const contentType = response.headers.get("content-type");
      if (contentType && contentType.includes("text/html")) {
        throw new Error("Preview Proxy Blocked: Please open the app in a New Tab (icon in top right) to use the backend API.");
      }
      const data = await response.json();
      if (!response.ok) {
        let errMessage = data.error || "Failed to request OTP";
        if (data.details) errMessage += ` | Details: ${data.details}`;
        if (data.stack) errMessage += ` | Stack: ${data.stack}`;
        throw new Error(errMessage);
      }
      if (data.customToken) {
        const { signInWithCustomToken: signInWithCustomToken2 } = await import("/node_modules/.vite/deps/firebase_auth.js?v=3d7a9198");
        const { auth: auth2 } = await import("/src/firebase.ts");
        await signInWithCustomToken2(auth2, data.customToken);
        onLoginSuccess();
        return;
      }
      setMode("signup_otp");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };
  const handleVerifyOtp = async () => {
    if (!signupOtp || signupOtp.length !== 6) {
      setError("Please enter a valid 6-digit code.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const response = await fetch(`${getApiUrl().replace(/\/$/, "")}/api/auth/verify-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: signupEmail,
          otp: signupOtp,
          isSignup: true,
          username: signupUsername,
          password: signupPassword
        })
      });
      const contentType = response.headers.get("content-type");
      if (contentType && contentType.includes("text/html")) {
        throw new Error("Preview Proxy Blocked: Please open the app in a New Tab (icon in top right) to use the backend API.");
      }
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed to verify OTP");
      if (data.customToken) {
        await signInWithCustomToken(auth, data.customToken);
        onLoginSuccess();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };
  const handleForgotPasswordRequest = async () => {
    if (!forgotPasswordIdentifier) {
      setError("Please enter your email or username.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const response = await fetch(`${getApiUrl().replace(/\/$/, "")}/api/auth/forgot-password/request`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: forgotPasswordIdentifier })
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Failed to request reset code");
      }
      setForgotPasswordHint(data.emailHint || "");
      setMode("forgot_password_verify");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };
  const handleForgotPasswordVerify = async () => {
    if (!forgotPasswordOtp || forgotPasswordOtp.length !== 6) {
      setError("Please enter a valid 6-digit code.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const response = await fetch(`${getApiUrl().replace(/\/$/, "")}/api/auth/forgot-password/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: forgotPasswordIdentifier,
          otp: forgotPasswordOtp
        })
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Failed to verify code");
      }
      if (data.customToken) {
        await signInWithCustomToken(auth, data.customToken);
        onLoginSuccess();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };
  const [showPassword, setShowPassword] = useState(false);
  const renderHeader = (title, onBack) => /* @__PURE__ */ jsxDEV("div", { className: "flex items-center p-4 border-b border-zinc-800", children: [
    /* @__PURE__ */ jsxDEV("button", { onClick: onBack, className: "p-2 -ml-2 rounded-full hover:bg-zinc-800 transition-colors", children: /* @__PURE__ */ jsxDEV(ArrowLeft, { className: "w-6 h-6 text-white" }, void 0, false, {
      fileName: "/app/applet/src/components/AuthScreen.tsx",
      lineNumber: 285,
      columnNumber: 9
    }, this) }, void 0, false, {
      fileName: "/app/applet/src/components/AuthScreen.tsx",
      lineNumber: 284,
      columnNumber: 7
    }, this),
    /* @__PURE__ */ jsxDEV("div", { className: "flex-1" }, void 0, false, {
      fileName: "/app/applet/src/components/AuthScreen.tsx",
      lineNumber: 287,
      columnNumber: 7
    }, this)
  ] }, void 0, true, {
    fileName: "/app/applet/src/components/AuthScreen.tsx",
    lineNumber: 283,
    columnNumber: 5
  }, this);
  return /* @__PURE__ */ jsxDEV("div", { className: "fixed inset-0 bg-[#000000] z-[9999] flex flex-col text-white max-w-lg mx-auto md:border md:border-zinc-800 overflow-hidden", children: /* @__PURE__ */ jsxDEV(AnimatePresence, { mode: "wait", children: [
    mode === "login" && /* @__PURE__ */ jsxDEV(
      motion.div,
      {
        initial: { opacity: 0, x: -20 },
        animate: { opacity: 1, x: 0 },
        exit: { opacity: 0, x: -20 },
        className: "flex-1 flex flex-col px-6 pb-6 relative h-full",
        children: [
          /* @__PURE__ */ jsxDEV("div", { className: "flex-1 flex flex-col items-center justify-center", children: [
            /* @__PURE__ */ jsxDEV(SumoraLogo, { className: "w-20 h-20 mb-8 text-white" }, void 0, false, {
              fileName: "/app/applet/src/components/AuthScreen.tsx",
              lineNumber: 305,
              columnNumber: 15
            }, this),
            /* @__PURE__ */ jsxDEV("div", { className: "w-full space-y-4", children: [
              /* @__PURE__ */ jsxDEV(
                "input",
                {
                  type: "text",
                  value: loginIdentifier,
                  onChange: (e) => setLoginIdentifier(e.target.value),
                  placeholder: "Username or email",
                  className: "w-full bg-[#121212] border border-zinc-800 rounded-xl px-4 py-3.5 text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-600 transition-colors"
                },
                void 0,
                false,
                {
                  fileName: "/app/applet/src/components/AuthScreen.tsx",
                  lineNumber: 308,
                  columnNumber: 17
                },
                this
              ),
              /* @__PURE__ */ jsxDEV(
                "input",
                {
                  type: "password",
                  value: loginPassword,
                  onChange: (e) => setLoginPassword(e.target.value),
                  placeholder: "Password",
                  className: "w-full bg-[#121212] border border-zinc-800 rounded-xl px-4 py-3.5 text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-600 transition-colors"
                },
                void 0,
                false,
                {
                  fileName: "/app/applet/src/components/AuthScreen.tsx",
                  lineNumber: 316,
                  columnNumber: 17
                },
                this
              ),
              error && /* @__PURE__ */ jsxDEV("p", { className: "text-red-500 text-sm", children: error }, void 0, false, {
                fileName: "/app/applet/src/components/AuthScreen.tsx",
                lineNumber: 324,
                columnNumber: 27
              }, this),
              /* @__PURE__ */ jsxDEV(
                "button",
                {
                  onClick: handleLogin,
                  disabled: loading || !loginIdentifier || !loginPassword,
                  className: "w-full bg-[#dc2626] hover:bg-red-700 text-white font-bold py-3.5 rounded-full transition-colors disabled:opacity-50 mt-2",
                  children: loading ? "Logging in..." : "Log in"
                },
                void 0,
                false,
                {
                  fileName: "/app/applet/src/components/AuthScreen.tsx",
                  lineNumber: 326,
                  columnNumber: 17
                },
                this
              ),
              /* @__PURE__ */ jsxDEV("div", { className: "flex justify-center mt-4", children: /* @__PURE__ */ jsxDEV(
                "button",
                {
                  onClick: () => {
                    setError(null);
                    setMode("forgot_password_request");
                  },
                  className: "text-zinc-300 text-sm font-semibold hover:text-white",
                  children: "Forgot password?"
                },
                void 0,
                false,
                {
                  fileName: "/app/applet/src/components/AuthScreen.tsx",
                  lineNumber: 335,
                  columnNumber: 19
                },
                this
              ) }, void 0, false, {
                fileName: "/app/applet/src/components/AuthScreen.tsx",
                lineNumber: 334,
                columnNumber: 17
              }, this)
            ] }, void 0, true, {
              fileName: "/app/applet/src/components/AuthScreen.tsx",
              lineNumber: 307,
              columnNumber: 15
            }, this)
          ] }, void 0, true, {
            fileName: "/app/applet/src/components/AuthScreen.tsx",
            lineNumber: 304,
            columnNumber: 13
          }, this),
          /* @__PURE__ */ jsxDEV("div", { className: "w-full flex flex-col items-center pb-safe pt-4", children: [
            /* @__PURE__ */ jsxDEV(
              "button",
              {
                onClick: () => {
                  setError(null);
                  setMode("signup_username");
                },
                className: "w-full bg-transparent border border-[#dc2626] text-[#dc2626] font-bold py-3.5 rounded-full transition-colors",
                children: "Create new account"
              },
              void 0,
              false,
              {
                fileName: "/app/applet/src/components/AuthScreen.tsx",
                lineNumber: 346,
                columnNumber: 15
              },
              this
            ),
            /* @__PURE__ */ jsxDEV("div", { className: "flex items-center gap-1.5 mt-6 text-zinc-500 text-sm font-medium", children: /* @__PURE__ */ jsxDEV("span", { children: "vedoworld" }, void 0, false, {
              fileName: "/app/applet/src/components/AuthScreen.tsx",
              lineNumber: 353,
              columnNumber: 17
            }, this) }, void 0, false, {
              fileName: "/app/applet/src/components/AuthScreen.tsx",
              lineNumber: 352,
              columnNumber: 15
            }, this)
          ] }, void 0, true, {
            fileName: "/app/applet/src/components/AuthScreen.tsx",
            lineNumber: 345,
            columnNumber: 13
          }, this)
        ]
      },
      "login",
      true,
      {
        fileName: "/app/applet/src/components/AuthScreen.tsx",
        lineNumber: 297,
        columnNumber: 11
      },
      this
    ),
    mode === "signup_username" && /* @__PURE__ */ jsxDEV(
      motion.div,
      {
        initial: { opacity: 0, x: 20 },
        animate: { opacity: 1, x: 0 },
        exit: { opacity: 0, x: -20 },
        className: "flex-1 flex flex-col h-full bg-[#121212]",
        children: [
          renderHeader("Create a username", () => {
            setError(null);
            setMode("login");
          }),
          /* @__PURE__ */ jsxDEV("div", { className: "flex-1 px-6 pt-4", children: [
            /* @__PURE__ */ jsxDEV("h2", { className: "text-2xl font-bold mb-2", children: "Create a username" }, void 0, false, {
              fileName: "/app/applet/src/components/AuthScreen.tsx",
              lineNumber: 371,
              columnNumber: 15
            }, this),
            /* @__PURE__ */ jsxDEV("p", { className: "text-zinc-400 text-sm mb-6", children: "To begin creating an account, add a username. You can change this at any time." }, void 0, false, {
              fileName: "/app/applet/src/components/AuthScreen.tsx",
              lineNumber: 372,
              columnNumber: 15
            }, this),
            /* @__PURE__ */ jsxDEV("div", { className: "relative", children: [
              /* @__PURE__ */ jsxDEV(
                "input",
                {
                  type: "text",
                  value: signupUsername,
                  onChange: (e) => {
                    const val = e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, "");
                    setSignupUsername(val);
                    setError(null);
                  },
                  placeholder: "Username",
                  className: `w-full bg-black border ${usernameStatus === "taken" || error ? "border-red-500" : usernameStatus === "available" ? "border-green-500" : "border-zinc-800"} rounded-xl px-4 py-4 text-white placeholder-zinc-500 focus:outline-none ${usernameStatus === "idle" ? "focus:border-zinc-500" : ""} transition-colors`,
                  maxLength: 20
                },
                void 0,
                false,
                {
                  fileName: "/app/applet/src/components/AuthScreen.tsx",
                  lineNumber: 377,
                  columnNumber: 17
                },
                this
              ),
              /* @__PURE__ */ jsxDEV("div", { className: "absolute right-4 top-1/2 -translate-y-1/2", children: [
                usernameStatus === "checking" && /* @__PURE__ */ jsxDEV("div", { className: "w-5 h-5 border-2 border-zinc-500 border-t-transparent rounded-full animate-spin" }, void 0, false, {
                  fileName: "/app/applet/src/components/AuthScreen.tsx",
                  lineNumber: 390,
                  columnNumber: 53
                }, this),
                usernameStatus === "available" && /* @__PURE__ */ jsxDEV(CheckCircle2, { className: "w-5 h-5 text-green-500" }, void 0, false, {
                  fileName: "/app/applet/src/components/AuthScreen.tsx",
                  lineNumber: 391,
                  columnNumber: 54
                }, this),
                usernameStatus === "taken" && /* @__PURE__ */ jsxDEV(AlertCircle, { className: "w-5 h-5 text-red-500" }, void 0, false, {
                  fileName: "/app/applet/src/components/AuthScreen.tsx",
                  lineNumber: 392,
                  columnNumber: 50
                }, this)
              ] }, void 0, true, {
                fileName: "/app/applet/src/components/AuthScreen.tsx",
                lineNumber: 389,
                columnNumber: 17
              }, this)
            ] }, void 0, true, {
              fileName: "/app/applet/src/components/AuthScreen.tsx",
              lineNumber: 376,
              columnNumber: 15
            }, this),
            usernameStatus === "available" && !error && /* @__PURE__ */ jsxDEV("p", { className: "text-green-500 text-sm mt-3", children: "Username Available" }, void 0, false, {
              fileName: "/app/applet/src/components/AuthScreen.tsx",
              lineNumber: 397,
              columnNumber: 17
            }, this),
            (usernameStatus === "taken" || error) && /* @__PURE__ */ jsxDEV("p", { className: "text-red-500 text-sm mt-3", children: error || "Username Already Taken" }, void 0, false, {
              fileName: "/app/applet/src/components/AuthScreen.tsx",
              lineNumber: 403,
              columnNumber: 17
            }, this),
            /* @__PURE__ */ jsxDEV(
              "button",
              {
                onClick: () => {
                  if (signupUsername.length < 3) {
                    setError("Username must be at least 3 characters.");
                    return;
                  }
                  if (usernameStatus === "available") {
                    setError(null);
                    setMode("signup_password");
                  }
                },
                disabled: usernameStatus !== "available",
                className: "w-full bg-[#dc2626] hover:bg-red-700 text-white font-bold py-3.5 rounded-full transition-colors disabled:opacity-50 mt-6",
                children: "Next"
              },
              void 0,
              false,
              {
                fileName: "/app/applet/src/components/AuthScreen.tsx",
                lineNumber: 408,
                columnNumber: 15
              },
              this
            )
          ] }, void 0, true, {
            fileName: "/app/applet/src/components/AuthScreen.tsx",
            lineNumber: 370,
            columnNumber: 13
          }, this)
        ]
      },
      "signup_username",
      true,
      {
        fileName: "/app/applet/src/components/AuthScreen.tsx",
        lineNumber: 361,
        columnNumber: 11
      },
      this
    ),
    mode === "signup_password" && /* @__PURE__ */ jsxDEV(
      motion.div,
      {
        initial: { opacity: 0, x: 20 },
        animate: { opacity: 1, x: 0 },
        exit: { opacity: 0, x: -20 },
        className: "flex-1 flex flex-col h-full bg-[#121212]",
        children: [
          renderHeader("Create a password", () => {
            setError(null);
            setMode("signup_username");
          }),
          /* @__PURE__ */ jsxDEV("div", { className: "flex-1 px-6 pt-4", children: [
            /* @__PURE__ */ jsxDEV("h2", { className: "text-2xl font-bold mb-2", children: "Create a password" }, void 0, false, {
              fileName: "/app/applet/src/components/AuthScreen.tsx",
              lineNumber: 440,
              columnNumber: 15
            }, this),
            /* @__PURE__ */ jsxDEV("p", { className: "text-zinc-400 text-sm mb-6", children: "Create a password with at least 6 letters or numbers. It should be something others can't guess." }, void 0, false, {
              fileName: "/app/applet/src/components/AuthScreen.tsx",
              lineNumber: 441,
              columnNumber: 15
            }, this),
            /* @__PURE__ */ jsxDEV("div", { className: "relative", children: [
              /* @__PURE__ */ jsxDEV(
                "input",
                {
                  type: showPassword ? "text" : "password",
                  value: signupPassword,
                  onChange: (e) => {
                    setSignupPassword(e.target.value);
                    setError(null);
                  },
                  placeholder: "Password",
                  className: "w-full bg-black border border-zinc-800 rounded-xl px-4 py-4 pr-12 text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-500 transition-colors"
                },
                void 0,
                false,
                {
                  fileName: "/app/applet/src/components/AuthScreen.tsx",
                  lineNumber: 446,
                  columnNumber: 17
                },
                this
              ),
              /* @__PURE__ */ jsxDEV(
                "button",
                {
                  onClick: () => setShowPassword(!showPassword),
                  className: "absolute right-4 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white transition-colors",
                  children: showPassword ? /* @__PURE__ */ jsxDEV(EyeOff, { className: "w-5 h-5" }, void 0, false, {
                    fileName: "/app/applet/src/components/AuthScreen.tsx",
                    lineNumber: 457,
                    columnNumber: 35
                  }, this) : /* @__PURE__ */ jsxDEV(Eye, { className: "w-5 h-5" }, void 0, false, {
                    fileName: "/app/applet/src/components/AuthScreen.tsx",
                    lineNumber: 457,
                    columnNumber: 68
                  }, this)
                },
                void 0,
                false,
                {
                  fileName: "/app/applet/src/components/AuthScreen.tsx",
                  lineNumber: 453,
                  columnNumber: 17
                },
                this
              )
            ] }, void 0, true, {
              fileName: "/app/applet/src/components/AuthScreen.tsx",
              lineNumber: 445,
              columnNumber: 15
            }, this),
            error && /* @__PURE__ */ jsxDEV("p", { className: "text-red-500 text-sm mt-3", children: error }, void 0, false, {
              fileName: "/app/applet/src/components/AuthScreen.tsx",
              lineNumber: 461,
              columnNumber: 25
            }, this),
            /* @__PURE__ */ jsxDEV(
              "button",
              {
                onClick: () => {
                  if (signupPassword.length < 6) {
                    setError("Password must be at least 6 characters.");
                    return;
                  }
                  setError(null);
                  setMode("signup_email");
                },
                disabled: signupPassword.length < 6,
                className: "w-full bg-[#dc2626] hover:bg-red-700 text-white font-bold py-3.5 rounded-full transition-colors disabled:opacity-50 mt-6",
                children: "Next"
              },
              void 0,
              false,
              {
                fileName: "/app/applet/src/components/AuthScreen.tsx",
                lineNumber: 463,
                columnNumber: 15
              },
              this
            )
          ] }, void 0, true, {
            fileName: "/app/applet/src/components/AuthScreen.tsx",
            lineNumber: 439,
            columnNumber: 13
          }, this)
        ]
      },
      "signup_password",
      true,
      {
        fileName: "/app/applet/src/components/AuthScreen.tsx",
        lineNumber: 430,
        columnNumber: 11
      },
      this
    ),
    mode === "signup_email" && /* @__PURE__ */ jsxDEV(
      motion.div,
      {
        initial: { opacity: 0, x: 20 },
        animate: { opacity: 1, x: 0 },
        exit: { opacity: 0, x: -20 },
        className: "flex-1 flex flex-col h-full bg-[#121212]",
        children: [
          renderHeader("Add email", () => {
            setError(null);
            setMode("signup_password");
          }),
          /* @__PURE__ */ jsxDEV("div", { className: "flex-1 px-6 pt-4", children: [
            /* @__PURE__ */ jsxDEV("h2", { className: "text-2xl font-bold mb-2", children: "What's your email address?" }, void 0, false, {
              fileName: "/app/applet/src/components/AuthScreen.tsx",
              lineNumber: 493,
              columnNumber: 15
            }, this),
            /* @__PURE__ */ jsxDEV("p", { className: "text-zinc-400 text-sm mb-6", children: "Enter the email address where you can be contacted. No one will see this on your profile." }, void 0, false, {
              fileName: "/app/applet/src/components/AuthScreen.tsx",
              lineNumber: 494,
              columnNumber: 15
            }, this),
            /* @__PURE__ */ jsxDEV(
              "input",
              {
                type: "email",
                value: signupEmail,
                onChange: (e) => {
                  setSignupEmail(e.target.value);
                  setError(null);
                },
                placeholder: "Email address",
                className: "w-full bg-black border border-zinc-800 rounded-xl px-4 py-4 text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-500 transition-colors"
              },
              void 0,
              false,
              {
                fileName: "/app/applet/src/components/AuthScreen.tsx",
                lineNumber: 498,
                columnNumber: 15
              },
              this
            ),
            error && /* @__PURE__ */ jsxDEV("p", { className: "text-red-500 text-sm mt-3", children: error }, void 0, false, {
              fileName: "/app/applet/src/components/AuthScreen.tsx",
              lineNumber: 506,
              columnNumber: 25
            }, this),
            /* @__PURE__ */ jsxDEV(
              "button",
              {
                onClick: handleRequestOtp,
                disabled: loading || !signupEmail,
                className: "w-full bg-[#dc2626] hover:bg-red-700 text-white font-bold py-3.5 rounded-full transition-colors disabled:opacity-50 mt-6",
                children: loading ? "Sending Code..." : "Next"
              },
              void 0,
              false,
              {
                fileName: "/app/applet/src/components/AuthScreen.tsx",
                lineNumber: 508,
                columnNumber: 15
              },
              this
            )
          ] }, void 0, true, {
            fileName: "/app/applet/src/components/AuthScreen.tsx",
            lineNumber: 492,
            columnNumber: 13
          }, this)
        ]
      },
      "signup_email",
      true,
      {
        fileName: "/app/applet/src/components/AuthScreen.tsx",
        lineNumber: 483,
        columnNumber: 11
      },
      this
    ),
    mode === "signup_otp" && /* @__PURE__ */ jsxDEV(
      motion.div,
      {
        initial: { opacity: 0, x: 20 },
        animate: { opacity: 1, x: 0 },
        exit: { opacity: 0, x: -20 },
        className: "flex-1 flex flex-col h-full bg-[#121212]",
        children: [
          renderHeader("Enter code", () => {
            setError(null);
            setMode("signup_email");
          }),
          /* @__PURE__ */ jsxDEV("div", { className: "flex-1 px-6 pt-4", children: [
            /* @__PURE__ */ jsxDEV("h2", { className: "text-2xl font-bold mb-2", children: "Enter the confirmation code" }, void 0, false, {
              fileName: "/app/applet/src/components/AuthScreen.tsx",
              lineNumber: 531,
              columnNumber: 15
            }, this),
            /* @__PURE__ */ jsxDEV("p", { className: "text-zinc-400 text-sm mb-6", children: [
              "To confirm your account, enter the 6-digit code we sent to ",
              /* @__PURE__ */ jsxDEV("span", { className: "font-bold text-white", children: signupEmail }, void 0, false, {
                fileName: "/app/applet/src/components/AuthScreen.tsx",
                lineNumber: 533,
                columnNumber: 76
              }, this),
              "."
            ] }, void 0, true, {
              fileName: "/app/applet/src/components/AuthScreen.tsx",
              lineNumber: 532,
              columnNumber: 15
            }, this),
            /* @__PURE__ */ jsxDEV(
              "input",
              {
                type: "text",
                value: signupOtp,
                onChange: (e) => {
                  setSignupOtp(e.target.value.replace(/\D/g, "").slice(0, 6));
                  setError(null);
                },
                placeholder: "Confirmation code",
                className: "w-full bg-black border border-zinc-800 rounded-xl px-4 py-4 text-white text-xl tracking-[0.2em] font-mono placeholder-zinc-500 focus:outline-none focus:border-zinc-500 transition-colors"
              },
              void 0,
              false,
              {
                fileName: "/app/applet/src/components/AuthScreen.tsx",
                lineNumber: 536,
                columnNumber: 15
              },
              this
            ),
            error && /* @__PURE__ */ jsxDEV("p", { className: "text-red-500 text-sm mt-3", children: error }, void 0, false, {
              fileName: "/app/applet/src/components/AuthScreen.tsx",
              lineNumber: 544,
              columnNumber: 25
            }, this),
            /* @__PURE__ */ jsxDEV(
              "button",
              {
                onClick: handleVerifyOtp,
                disabled: loading || signupOtp.length !== 6,
                className: "w-full bg-[#dc2626] hover:bg-red-700 text-white font-bold py-3.5 rounded-full transition-colors disabled:opacity-50 mt-6",
                children: loading ? "Creating Account..." : "Next"
              },
              void 0,
              false,
              {
                fileName: "/app/applet/src/components/AuthScreen.tsx",
                lineNumber: 546,
                columnNumber: 15
              },
              this
            ),
            /* @__PURE__ */ jsxDEV("div", { className: "flex justify-center mt-4", children: /* @__PURE__ */ jsxDEV("button", { onClick: handleRequestOtp, disabled: loading, className: "text-[#dc2626] text-sm font-semibold hover:text-red-400", children: "I didn't get the code" }, void 0, false, {
              fileName: "/app/applet/src/components/AuthScreen.tsx",
              lineNumber: 555,
              columnNumber: 17
            }, this) }, void 0, false, {
              fileName: "/app/applet/src/components/AuthScreen.tsx",
              lineNumber: 554,
              columnNumber: 15
            }, this)
          ] }, void 0, true, {
            fileName: "/app/applet/src/components/AuthScreen.tsx",
            lineNumber: 530,
            columnNumber: 13
          }, this)
        ]
      },
      "signup_otp",
      true,
      {
        fileName: "/app/applet/src/components/AuthScreen.tsx",
        lineNumber: 521,
        columnNumber: 11
      },
      this
    ),
    mode === "forgot_password_request" && /* @__PURE__ */ jsxDEV(
      motion.div,
      {
        initial: { opacity: 0, x: 20 },
        animate: { opacity: 1, x: 0 },
        exit: { opacity: 0, x: -20 },
        className: "flex-1 flex flex-col h-full bg-[#121212]",
        children: [
          renderHeader("Account recovery", () => {
            setError(null);
            setMode("login");
          }),
          /* @__PURE__ */ jsxDEV("div", { className: "flex-1 px-6 pt-4", children: [
            /* @__PURE__ */ jsxDEV("h2", { className: "text-2xl font-bold mb-2", children: "Find your account" }, void 0, false, {
              fileName: "/app/applet/src/components/AuthScreen.tsx",
              lineNumber: 573,
              columnNumber: 15
            }, this),
            /* @__PURE__ */ jsxDEV("p", { className: "text-zinc-400 text-sm mb-6", children: "Enter your username or email address." }, void 0, false, {
              fileName: "/app/applet/src/components/AuthScreen.tsx",
              lineNumber: 574,
              columnNumber: 15
            }, this),
            /* @__PURE__ */ jsxDEV(
              "input",
              {
                type: "text",
                value: forgotPasswordIdentifier,
                onChange: (e) => {
                  setForgotPasswordIdentifier(e.target.value);
                  setError(null);
                },
                placeholder: "Username or email",
                className: "w-full bg-black border border-zinc-800 rounded-xl px-4 py-4 text-white text-lg placeholder-zinc-500 focus:outline-none focus:border-zinc-500 transition-colors",
                autoFocus: true
              },
              void 0,
              false,
              {
                fileName: "/app/applet/src/components/AuthScreen.tsx",
                lineNumber: 575,
                columnNumber: 15
              },
              this
            ),
            error && /* @__PURE__ */ jsxDEV("p", { className: "text-red-500 text-sm mt-3", children: error }, void 0, false, {
              fileName: "/app/applet/src/components/AuthScreen.tsx",
              lineNumber: 583,
              columnNumber: 25
            }, this),
            /* @__PURE__ */ jsxDEV(
              "button",
              {
                onClick: handleForgotPasswordRequest,
                disabled: loading || !forgotPasswordIdentifier,
                className: "w-full bg-[#dc2626] hover:bg-red-700 text-white font-bold py-3.5 rounded-full transition-colors disabled:opacity-50 mt-6",
                children: loading ? "Sending code..." : "Next"
              },
              void 0,
              false,
              {
                fileName: "/app/applet/src/components/AuthScreen.tsx",
                lineNumber: 584,
                columnNumber: 15
              },
              this
            )
          ] }, void 0, true, {
            fileName: "/app/applet/src/components/AuthScreen.tsx",
            lineNumber: 572,
            columnNumber: 13
          }, this)
        ]
      },
      "forgot_password_request",
      true,
      {
        fileName: "/app/applet/src/components/AuthScreen.tsx",
        lineNumber: 564,
        columnNumber: 11
      },
      this
    ),
    mode === "forgot_password_verify" && /* @__PURE__ */ jsxDEV(
      motion.div,
      {
        initial: { opacity: 0, x: 20 },
        animate: { opacity: 1, x: 0 },
        exit: { opacity: 0, x: -20 },
        className: "flex-1 flex flex-col h-full bg-[#121212]",
        children: [
          renderHeader("Enter code", () => {
            setError(null);
            setMode("forgot_password_request");
          }),
          /* @__PURE__ */ jsxDEV("div", { className: "flex-1 px-6 pt-4", children: [
            /* @__PURE__ */ jsxDEV("h2", { className: "text-2xl font-bold mb-2", children: "Check your email" }, void 0, false, {
              fileName: "/app/applet/src/components/AuthScreen.tsx",
              lineNumber: 605,
              columnNumber: 15
            }, this),
            /* @__PURE__ */ jsxDEV("p", { className: "text-zinc-400 text-sm mb-6", children: [
              "Enter the 6-digit code we sent to your email ",
              /* @__PURE__ */ jsxDEV("span", { className: "font-bold text-white", children: forgotPasswordHint }, void 0, false, {
                fileName: "/app/applet/src/components/AuthScreen.tsx",
                lineNumber: 607,
                columnNumber: 62
              }, this),
              "."
            ] }, void 0, true, {
              fileName: "/app/applet/src/components/AuthScreen.tsx",
              lineNumber: 606,
              columnNumber: 15
            }, this),
            /* @__PURE__ */ jsxDEV(
              "input",
              {
                type: "text",
                value: forgotPasswordOtp,
                onChange: (e) => {
                  setForgotPasswordOtp(e.target.value.replace(/\D/g, "").slice(0, 6));
                  setError(null);
                },
                placeholder: "Confirmation code",
                className: "w-full bg-black border border-zinc-800 rounded-xl px-4 py-4 text-white text-xl tracking-[0.2em] font-mono placeholder-zinc-500 focus:outline-none focus:border-zinc-500 transition-colors",
                autoFocus: true
              },
              void 0,
              false,
              {
                fileName: "/app/applet/src/components/AuthScreen.tsx",
                lineNumber: 609,
                columnNumber: 15
              },
              this
            ),
            error && /* @__PURE__ */ jsxDEV("p", { className: "text-red-500 text-sm mt-3", children: error }, void 0, false, {
              fileName: "/app/applet/src/components/AuthScreen.tsx",
              lineNumber: 617,
              columnNumber: 25
            }, this),
            /* @__PURE__ */ jsxDEV(
              "button",
              {
                onClick: handleForgotPasswordVerify,
                disabled: loading || forgotPasswordOtp.length !== 6,
                className: "w-full bg-[#dc2626] hover:bg-red-700 text-white font-bold py-3.5 rounded-full transition-colors disabled:opacity-50 mt-6",
                children: loading ? "Verifying..." : "Log in"
              },
              void 0,
              false,
              {
                fileName: "/app/applet/src/components/AuthScreen.tsx",
                lineNumber: 618,
                columnNumber: 15
              },
              this
            )
          ] }, void 0, true, {
            fileName: "/app/applet/src/components/AuthScreen.tsx",
            lineNumber: 604,
            columnNumber: 13
          }, this)
        ]
      },
      "forgot_password_verify",
      true,
      {
        fileName: "/app/applet/src/components/AuthScreen.tsx",
        lineNumber: 596,
        columnNumber: 11
      },
      this
    )
  ] }, void 0, true, {
    fileName: "/app/applet/src/components/AuthScreen.tsx",
    lineNumber: 293,
    columnNumber: 7
  }, this) }, void 0, false, {
    fileName: "/app/applet/src/components/AuthScreen.tsx",
    lineNumber: 292,
    columnNumber: 5
  }, this);
}

//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbIkF1dGhTY3JlZW4udHN4Il0sInNvdXJjZXNDb250ZW50IjpbImltcG9ydCBSZWFjdCwgeyB1c2VTdGF0ZSwgdXNlRWZmZWN0LCB1c2VDYWxsYmFjayB9IGZyb20gJ3JlYWN0JztcbmltcG9ydCB7IG1vdGlvbiwgQW5pbWF0ZVByZXNlbmNlIH0gZnJvbSAnbW90aW9uL3JlYWN0JztcbmltcG9ydCB7IEV5ZSwgRXllT2ZmLCBBbGVydENpcmNsZSwgQXJyb3dMZWZ0LCBDaGVja0NpcmNsZTIgfSBmcm9tICdsdWNpZGUtcmVhY3QnO1xuaW1wb3J0IHsgY29sbGVjdGlvbiwgcXVlcnksIHdoZXJlLCBnZXREb2NzLCBsaW1pdCB9IGZyb20gJ2ZpcmViYXNlL2ZpcmVzdG9yZSc7XG5pbXBvcnQgeyBhdXRoLCBkYiB9IGZyb20gJy4uL2ZpcmViYXNlJztcbmltcG9ydCB7IHNpZ25JbldpdGhFbWFpbEFuZFBhc3N3b3JkLCBzaWduSW5XaXRoQ3VzdG9tVG9rZW4gfSBmcm9tICdmaXJlYmFzZS9hdXRoJztcbmltcG9ydCBTdW1vcmFMb2dvIGZyb20gJy4vU3Vtb3JhTG9nbyc7XG5cbmludGVyZmFjZSBBdXRoU2NyZWVuUHJvcHMge1xuICBvbkxvZ2luU3VjY2VzczogKCkgPT4gdm9pZDtcbn1cblxudHlwZSBBdXRoTW9kZSA9ICdsb2dpbicgfCAnc2lnbnVwX3VzZXJuYW1lJyB8ICdzaWdudXBfcGFzc3dvcmQnIHwgJ3NpZ251cF9lbWFpbCcgfCAnc2lnbnVwX290cCcgfCAnZm9yZ290X3Bhc3N3b3JkX3JlcXVlc3QnIHwgJ2ZvcmdvdF9wYXNzd29yZF92ZXJpZnknO1xuXG5leHBvcnQgZGVmYXVsdCBmdW5jdGlvbiBBdXRoU2NyZWVuKHsgb25Mb2dpblN1Y2Nlc3MgfTogQXV0aFNjcmVlblByb3BzKSB7XG4gIGNvbnN0IFttb2RlLCBzZXRNb2RlXSA9IHVzZVN0YXRlPEF1dGhNb2RlPignbG9naW4nKTtcbiAgXG4gIGNvbnN0IFtsb2FkaW5nLCBzZXRMb2FkaW5nXSA9IHVzZVN0YXRlKGZhbHNlKTtcbiAgY29uc3QgW2Vycm9yLCBzZXRFcnJvcl0gPSB1c2VTdGF0ZTxzdHJpbmcgfCBudWxsPihudWxsKTtcblxuICAvLyBMb2dpbiBTdGF0ZVxuICBjb25zdCBbbG9naW5JZGVudGlmaWVyLCBzZXRMb2dpbklkZW50aWZpZXJdID0gdXNlU3RhdGUoJycpO1xuICBjb25zdCBbbG9naW5QYXNzd29yZCwgc2V0TG9naW5QYXNzd29yZF0gPSB1c2VTdGF0ZSgnJyk7XG5cbiAgLy8gU2lnbnVwIFN0YXRlXG4gIGNvbnN0IFtzaWdudXBVc2VybmFtZSwgc2V0U2lnbnVwVXNlcm5hbWVdID0gdXNlU3RhdGUoJycpO1xuICBjb25zdCBbc2lnbnVwUGFzc3dvcmQsIHNldFNpZ251cFBhc3N3b3JkXSA9IHVzZVN0YXRlKCcnKTtcbiAgY29uc3QgW3NpZ251cEVtYWlsLCBzZXRTaWdudXBFbWFpbF0gPSB1c2VTdGF0ZSgnJyk7XG4gIGNvbnN0IFtzaWdudXBPdHAsIHNldFNpZ251cE90cF0gPSB1c2VTdGF0ZSgnJyk7XG4gIGNvbnN0IFtmb3Jnb3RQYXNzd29yZElkZW50aWZpZXIsIHNldEZvcmdvdFBhc3N3b3JkSWRlbnRpZmllcl0gPSB1c2VTdGF0ZSgnJyk7XG4gIGNvbnN0IFtmb3Jnb3RQYXNzd29yZE90cCwgc2V0Rm9yZ290UGFzc3dvcmRPdHBdID0gdXNlU3RhdGUoJycpO1xuICBjb25zdCBbZm9yZ290UGFzc3dvcmRIaW50LCBzZXRGb3Jnb3RQYXNzd29yZEhpbnRdID0gdXNlU3RhdGUoJycpO1xuXG4gIC8vIFVzZXJuYW1lIHZhbGlkYXRpb24gc3RhdGVcbiAgY29uc3QgW3VzZXJuYW1lU3RhdHVzLCBzZXRVc2VybmFtZVN0YXR1c10gPSB1c2VTdGF0ZTwnaWRsZScgfCAnY2hlY2tpbmcnIHwgJ2F2YWlsYWJsZScgfCAndGFrZW4nPignaWRsZScpO1xuXG4gIC8vIFV0aWxpdHkgdG8gcmVzb2x2ZSBBUEkgVVJMXG4gIGNvbnN0IGdldEFwaVVybCA9ICgpID0+IHtcbiAgICByZXR1cm4gXCJodHRwczovL2FwaS5zdW1vcmEudmVkb3dvcmxkLmluXCI7XG4gIH07XG5cbiAgLy8gRGVib3VuY2VkIHVzZXJuYW1lIGNoZWNrXG4gIHVzZUVmZmVjdCgoKSA9PiB7XG4gICAgaWYgKG1vZGUgIT09ICdzaWdudXBfdXNlcm5hbWUnKSByZXR1cm47XG4gICAgXG4gICAgaWYgKHNpZ251cFVzZXJuYW1lLmxlbmd0aCA8IDMpIHtcbiAgICAgIHNldFVzZXJuYW1lU3RhdHVzKCdpZGxlJyk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc29sZS5sb2coYFtGcm9udGVuZF0gVXNlcm5hbWUgY2hhbmdlZCwgZGVib3VuY2luZyBmb3IgY2hlY2s6ICR7c2lnbnVwVXNlcm5hbWV9YCk7XG5cbiAgICBjb25zdCB0aW1lciA9IHNldFRpbWVvdXQoYXN5bmMgKCkgPT4ge1xuICAgICAgY29uc29sZS5sb2coYFtGcm9udGVuZF0gRGVib3VuY2UgZmluaXNoZWQsIHN0YXJ0aW5nIGNoZWNrIGZvcjogJHtzaWdudXBVc2VybmFtZX1gKTtcbiAgICAgIHNldFVzZXJuYW1lU3RhdHVzKCdjaGVja2luZycpO1xuICAgICAgdHJ5IHtcbiAgICAgICAgY29uc3QgdXJsID0gYCR7Z2V0QXBpVXJsKCkucmVwbGFjZSgvXFwvJC8sICcnKX0vYXBpL2F1dGgvY2hlY2stdXNlcm5hbWVgO1xuICAgICAgICBjb25zb2xlLmxvZyhgW0Zyb250ZW5kXSBDYWxsaW5nIEFQSTogJHt1cmx9YCk7XG4gICAgICAgIGNvbnN0IHJlc3BvbnNlID0gYXdhaXQgZmV0Y2godXJsLCB7XG4gICAgICAgICAgbWV0aG9kOiAnUE9TVCcsXG4gICAgICAgICAgaGVhZGVyczogeyAnQ29udGVudC1UeXBlJzogJ2FwcGxpY2F0aW9uL2pzb24nIH0sXG4gICAgICAgICAgYm9keTogSlNPTi5zdHJpbmdpZnkoeyB1c2VybmFtZTogc2lnbnVwVXNlcm5hbWUgfSlcbiAgICAgICAgfSk7XG4gICAgICAgIFxuICAgICAgICBjb25zb2xlLmxvZyhgW0Zyb250ZW5kXSBSZXNwb25zZSBzdGF0dXM6ICR7cmVzcG9uc2Uuc3RhdHVzfWApO1xuICAgICAgICBcbiAgICAgICAgY29uc3QgY29udGVudFR5cGUgPSByZXNwb25zZS5oZWFkZXJzLmdldChcImNvbnRlbnQtdHlwZVwiKTtcbiAgICAgICAgaWYgKGNvbnRlbnRUeXBlICYmIGNvbnRlbnRUeXBlLmluY2x1ZGVzKFwidGV4dC9odG1sXCIpKSB7XG4gICAgICAgICAgc2V0VXNlcm5hbWVTdGF0dXMoJ2lkbGUnKTtcbiAgICAgICAgICBzZXRFcnJvcihcIlByZXZpZXcgUHJveHkgQmxvY2tlZDogUGxlYXNlIG9wZW4gdGhlIGFwcCBpbiBhIE5ldyBUYWIgKGljb24gaW4gdG9wIHJpZ2h0KSB0byB1c2UgdGhlIGJhY2tlbmQgQVBJLlwiKTtcbiAgICAgICAgICByZXR1cm47XG4gICAgICAgIH1cblxuICAgICAgICBjb25zdCBkYXRhID0gYXdhaXQgcmVzcG9uc2UuanNvbigpO1xuICAgICAgICBjb25zb2xlLmxvZyhgW0Zyb250ZW5kXSBSZXNwb25zZSBkYXRhOmAsIGRhdGEpO1xuICAgICAgICBcbiAgICAgICAgaWYgKGRhdGEuYXZhaWxhYmxlKSB7XG4gICAgICAgICAgc2V0VXNlcm5hbWVTdGF0dXMoJ2F2YWlsYWJsZScpO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgIHNldFVzZXJuYW1lU3RhdHVzKCd0YWtlbicpO1xuICAgICAgICB9XG4gICAgICB9IGNhdGNoIChlOiBhbnkpIHtcbiAgICAgICAgc2V0VXNlcm5hbWVTdGF0dXMoJ2lkbGUnKTtcbiAgICAgICAgc2V0RXJyb3IoYEFQSSBFcnJvcjogJHtlLm1lc3NhZ2UgfHwgU3RyaW5nKGUpfWApO1xuICAgICAgfVxuICAgIH0sIDMwMCk7XG5cbiAgICByZXR1cm4gKCkgPT4gY2xlYXJUaW1lb3V0KHRpbWVyKTtcbiAgfSwgW3NpZ251cFVzZXJuYW1lLCBtb2RlXSk7XG5cbiAgY29uc3QgaGFuZGxlTG9naW4gPSBhc3luYyAoKSA9PiB7XG4gICAgaWYgKCFsb2dpbklkZW50aWZpZXIgfHwgIWxvZ2luUGFzc3dvcmQpIHtcbiAgICAgIHNldEVycm9yKFwiUGxlYXNlIGVudGVyIGFsbCBmaWVsZHMuXCIpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBzZXRFcnJvcihudWxsKTtcbiAgICBzZXRMb2FkaW5nKHRydWUpO1xuICAgIHRyeSB7XG4gICAgICBjb25zb2xlLmxvZyhgW2hhbmRsZUxvZ2luXSBSZXF1ZXN0aW5nIFVSTDogJHtnZXRBcGlVcmwoKS5yZXBsYWNlKC9cXC8kLywgJycpfS9hcGkvYXV0aC9sb2dpbmApO1xuICAgICAgY29uc3QgcmVzcG9uc2UgPSBhd2FpdCBmZXRjaChgJHtnZXRBcGlVcmwoKS5yZXBsYWNlKC9cXC8kLywgJycpfS9hcGkvYXV0aC9sb2dpbmAsIHtcbiAgICAgICAgbWV0aG9kOiAnUE9TVCcsXG4gICAgICAgIGhlYWRlcnM6IHsgJ0NvbnRlbnQtVHlwZSc6ICdhcHBsaWNhdGlvbi9qc29uJyB9LFxuICAgICAgICBib2R5OiBKU09OLnN0cmluZ2lmeSh7XG4gICAgICAgICAgaWRlbnRpZmllcjogbG9naW5JZGVudGlmaWVyLFxuICAgICAgICAgIHBhc3N3b3JkOiBsb2dpblBhc3N3b3JkXG4gICAgICAgIH0pXG4gICAgICB9KTtcblxuICAgICAgY29uc3QgY29udGVudFR5cGUgPSByZXNwb25zZS5oZWFkZXJzLmdldChcImNvbnRlbnQtdHlwZVwiKTtcbiAgICAgIGlmIChjb250ZW50VHlwZSAmJiBjb250ZW50VHlwZS5pbmNsdWRlcyhcInRleHQvaHRtbFwiKSkge1xuICAgICAgICB0aHJvdyBuZXcgRXJyb3IoXCJQcmV2aWV3IFByb3h5IEJsb2NrZWQ6IFBsZWFzZSBvcGVuIHRoZSBhcHAgaW4gYSBOZXcgVGFiIChpY29uIGluIHRvcCByaWdodCkgdG8gdXNlIHRoZSBiYWNrZW5kIEFQSS5cIik7XG4gICAgICB9XG5cbiAgICAgIGNvbnN0IGRhdGEgPSBhd2FpdCByZXNwb25zZS5qc29uKCk7XG4gICAgICBpZiAoIXJlc3BvbnNlLm9rKSB7XG4gICAgICAgIHRocm93IG5ldyBFcnJvcihkYXRhLmVycm9yIHx8ICdMb2dpbiBmYWlsZWQnKTtcbiAgICAgIH1cblxuICAgICAgaWYgKGRhdGEuY3VzdG9tVG9rZW4pIHtcbiAgICAgICAgYXdhaXQgc2lnbkluV2l0aEN1c3RvbVRva2VuKGF1dGgsIGRhdGEuY3VzdG9tVG9rZW4pO1xuICAgICAgICBvbkxvZ2luU3VjY2VzcygpO1xuICAgICAgfVxuICAgIH0gY2F0Y2ggKGVycjogYW55KSB7XG4gICAgICBjb25zb2xlLmVycm9yKFwiW2hhbmRsZUxvZ2luXSBFcnJvcjpcIiwgZXJyKTtcbiAgICAgIC8vIERldGFpbGVkIGVycm9yIGZvciBcIkZhaWxlZCB0byBmZXRjaFwiXG4gICAgICBpZiAoZXJyLm1lc3NhZ2UgPT09IFwiRmFpbGVkIHRvIGZldGNoXCIpIHtcbiAgICAgICAgIHNldEVycm9yKGBOZXR3b3JrIEVycm9yIChGYWlsZWQgdG8gZmV0Y2gpLiBVUkw6ICR7Z2V0QXBpVXJsKCkucmVwbGFjZSgvXFwvJC8sICcnKX0vYXBpL2F1dGgvbG9naW4uIENoZWNrIGNvbnNvbGUgZm9yIGRldGFpbHMuYCk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICAgc2V0RXJyb3IoZXJyLm1lc3NhZ2UgfHwgXCJMb2dpbiBmYWlsZWRcIik7XG4gICAgICB9XG4gICAgfSBmaW5hbGx5IHtcbiAgICAgIHNldExvYWRpbmcoZmFsc2UpO1xuICAgIH1cbiAgfTtcblxuICBjb25zdCBoYW5kbGVSZXF1ZXN0T3RwID0gYXN5bmMgKCkgPT4ge1xuICAgIGlmICghc2lnbnVwRW1haWwgfHwgIS9eW15cXHNAXStAW15cXHNAXStcXC5bXlxcc0BdKyQvLnRlc3Qoc2lnbnVwRW1haWwpKSB7XG4gICAgICBzZXRFcnJvcihcIlBsZWFzZSBlbnRlciBhIHZhbGlkIGVtYWlsIGFkZHJlc3MuXCIpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBzZXRFcnJvcihudWxsKTtcbiAgICBzZXRMb2FkaW5nKHRydWUpO1xuICAgIHRyeSB7XG4gICAgICBjb25zdCByZXNwb25zZSA9IGF3YWl0IGZldGNoKGAke2dldEFwaVVybCgpLnJlcGxhY2UoL1xcLyQvLCAnJyl9L2FwaS9hdXRoL3JlcXVlc3Qtb3RwYCwge1xuICAgICAgICBtZXRob2Q6ICdQT1NUJyxcbiAgICAgICAgaGVhZGVyczogeyAnQ29udGVudC1UeXBlJzogJ2FwcGxpY2F0aW9uL2pzb24nIH0sXG4gICAgICAgIGJvZHk6IEpTT04uc3RyaW5naWZ5KHsgZW1haWw6IHNpZ251cEVtYWlsLCBpc1NpZ251cDogdHJ1ZSwgcGFzc3dvcmQ6IHNpZ251cFBhc3N3b3JkIH0pXG4gICAgICB9KTtcbiAgICAgIFxuICAgICAgY29uc3QgY29udGVudFR5cGUgPSByZXNwb25zZS5oZWFkZXJzLmdldChcImNvbnRlbnQtdHlwZVwiKTtcbiAgICAgIGlmIChjb250ZW50VHlwZSAmJiBjb250ZW50VHlwZS5pbmNsdWRlcyhcInRleHQvaHRtbFwiKSkge1xuICAgICAgICB0aHJvdyBuZXcgRXJyb3IoXCJQcmV2aWV3IFByb3h5IEJsb2NrZWQ6IFBsZWFzZSBvcGVuIHRoZSBhcHAgaW4gYSBOZXcgVGFiIChpY29uIGluIHRvcCByaWdodCkgdG8gdXNlIHRoZSBiYWNrZW5kIEFQSS5cIik7XG4gICAgICB9XG5cbiAgICAgIGNvbnN0IGRhdGEgPSBhd2FpdCByZXNwb25zZS5qc29uKCk7XG4gICAgICBpZiAoIXJlc3BvbnNlLm9rKSB7XG4gICAgICAgIGxldCBlcnJNZXNzYWdlID0gZGF0YS5lcnJvciB8fCAnRmFpbGVkIHRvIHJlcXVlc3QgT1RQJztcbiAgICAgICAgaWYgKGRhdGEuZGV0YWlscykgZXJyTWVzc2FnZSArPSBgIHwgRGV0YWlsczogJHtkYXRhLmRldGFpbHN9YDtcbiAgICAgICAgaWYgKGRhdGEuc3RhY2spIGVyck1lc3NhZ2UgKz0gYCB8IFN0YWNrOiAke2RhdGEuc3RhY2t9YDtcbiAgICAgICAgdGhyb3cgbmV3IEVycm9yKGVyck1lc3NhZ2UpO1xuICAgICAgfVxuICAgICAgXG4gICAgICBpZiAoZGF0YS5jdXN0b21Ub2tlbikge1xuICAgICAgICBjb25zdCB7IHNpZ25JbldpdGhDdXN0b21Ub2tlbiB9ID0gYXdhaXQgaW1wb3J0KCdmaXJlYmFzZS9hdXRoJyk7XG4gICAgICAgIGNvbnN0IHsgYXV0aCB9ID0gYXdhaXQgaW1wb3J0KCcuLi9maXJlYmFzZScpO1xuICAgICAgICBhd2FpdCBzaWduSW5XaXRoQ3VzdG9tVG9rZW4oYXV0aCwgZGF0YS5jdXN0b21Ub2tlbik7XG4gICAgICAgIG9uTG9naW5TdWNjZXNzKCk7XG4gICAgICAgIHJldHVybjtcbiAgICAgIH1cbiAgICAgIFxuICAgICAgc2V0TW9kZSgnc2lnbnVwX290cCcpO1xuICAgIH0gY2F0Y2ggKGVycjogYW55KSB7XG4gICAgICBzZXRFcnJvcihlcnIubWVzc2FnZSk7XG4gICAgfSBmaW5hbGx5IHtcbiAgICAgIHNldExvYWRpbmcoZmFsc2UpO1xuICAgIH1cbiAgfTtcblxuICBjb25zdCBoYW5kbGVWZXJpZnlPdHAgPSBhc3luYyAoKSA9PiB7XG4gICAgaWYgKCFzaWdudXBPdHAgfHwgc2lnbnVwT3RwLmxlbmd0aCAhPT0gNikge1xuICAgICAgc2V0RXJyb3IoXCJQbGVhc2UgZW50ZXIgYSB2YWxpZCA2LWRpZ2l0IGNvZGUuXCIpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBzZXRFcnJvcihudWxsKTtcbiAgICBzZXRMb2FkaW5nKHRydWUpO1xuICAgIHRyeSB7XG4gICAgICBjb25zdCByZXNwb25zZSA9IGF3YWl0IGZldGNoKGAke2dldEFwaVVybCgpLnJlcGxhY2UoL1xcLyQvLCAnJyl9L2FwaS9hdXRoL3ZlcmlmeS1vdHBgLCB7XG4gICAgICAgIG1ldGhvZDogJ1BPU1QnLFxuICAgICAgICBoZWFkZXJzOiB7ICdDb250ZW50LVR5cGUnOiAnYXBwbGljYXRpb24vanNvbicgfSxcbiAgICAgICAgYm9keTogSlNPTi5zdHJpbmdpZnkoe1xuICAgICAgICAgIGVtYWlsOiBzaWdudXBFbWFpbCxcbiAgICAgICAgICBvdHA6IHNpZ251cE90cCxcbiAgICAgICAgICBpc1NpZ251cDogdHJ1ZSxcbiAgICAgICAgICB1c2VybmFtZTogc2lnbnVwVXNlcm5hbWUsXG4gICAgICAgICAgcGFzc3dvcmQ6IHNpZ251cFBhc3N3b3JkXG4gICAgICAgIH0pXG4gICAgICB9KTtcblxuICAgICAgY29uc3QgY29udGVudFR5cGUgPSByZXNwb25zZS5oZWFkZXJzLmdldChcImNvbnRlbnQtdHlwZVwiKTtcbiAgICAgIGlmIChjb250ZW50VHlwZSAmJiBjb250ZW50VHlwZS5pbmNsdWRlcyhcInRleHQvaHRtbFwiKSkge1xuICAgICAgICB0aHJvdyBuZXcgRXJyb3IoXCJQcmV2aWV3IFByb3h5IEJsb2NrZWQ6IFBsZWFzZSBvcGVuIHRoZSBhcHAgaW4gYSBOZXcgVGFiIChpY29uIGluIHRvcCByaWdodCkgdG8gdXNlIHRoZSBiYWNrZW5kIEFQSS5cIik7XG4gICAgICB9XG5cbiAgICAgIGNvbnN0IGRhdGEgPSBhd2FpdCByZXNwb25zZS5qc29uKCk7XG4gICAgICBpZiAoIXJlc3BvbnNlLm9rKSB0aHJvdyBuZXcgRXJyb3IoZGF0YS5lcnJvciB8fCAnRmFpbGVkIHRvIHZlcmlmeSBPVFAnKTtcblxuICAgICAgaWYgKGRhdGEuY3VzdG9tVG9rZW4pIHtcbiAgICAgICAgYXdhaXQgc2lnbkluV2l0aEN1c3RvbVRva2VuKGF1dGgsIGRhdGEuY3VzdG9tVG9rZW4pO1xuICAgICAgICBvbkxvZ2luU3VjY2VzcygpO1xuICAgICAgfVxuICAgIH0gY2F0Y2ggKGVycjogYW55KSB7XG4gICAgICBzZXRFcnJvcihlcnIubWVzc2FnZSk7XG4gICAgfSBmaW5hbGx5IHtcbiAgICAgIHNldExvYWRpbmcoZmFsc2UpO1xuICAgIH1cbiAgfTtcblxuICBjb25zdCBoYW5kbGVGb3Jnb3RQYXNzd29yZFJlcXVlc3QgPSBhc3luYyAoKSA9PiB7XG4gICAgaWYgKCFmb3Jnb3RQYXNzd29yZElkZW50aWZpZXIpIHtcbiAgICAgIHNldEVycm9yKFwiUGxlYXNlIGVudGVyIHlvdXIgZW1haWwgb3IgdXNlcm5hbWUuXCIpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBzZXRFcnJvcihudWxsKTtcbiAgICBzZXRMb2FkaW5nKHRydWUpO1xuICAgIHRyeSB7XG4gICAgICBjb25zdCByZXNwb25zZSA9IGF3YWl0IGZldGNoKGAke2dldEFwaVVybCgpLnJlcGxhY2UoL1xcLyQvLCAnJyl9L2FwaS9hdXRoL2ZvcmdvdC1wYXNzd29yZC9yZXF1ZXN0YCwge1xuICAgICAgICBtZXRob2Q6ICdQT1NUJyxcbiAgICAgICAgaGVhZGVyczogeyAnQ29udGVudC1UeXBlJzogJ2FwcGxpY2F0aW9uL2pzb24nIH0sXG4gICAgICAgIGJvZHk6IEpTT04uc3RyaW5naWZ5KHsgaWRlbnRpZmllcjogZm9yZ290UGFzc3dvcmRJZGVudGlmaWVyIH0pXG4gICAgICB9KTtcblxuICAgICAgY29uc3QgZGF0YSA9IGF3YWl0IHJlc3BvbnNlLmpzb24oKTtcbiAgICAgIGlmICghcmVzcG9uc2Uub2spIHtcbiAgICAgICAgdGhyb3cgbmV3IEVycm9yKGRhdGEuZXJyb3IgfHwgJ0ZhaWxlZCB0byByZXF1ZXN0IHJlc2V0IGNvZGUnKTtcbiAgICAgIH1cbiAgICAgIFxuICAgICAgc2V0Rm9yZ290UGFzc3dvcmRIaW50KGRhdGEuZW1haWxIaW50IHx8ICcnKTtcbiAgICAgIHNldE1vZGUoJ2ZvcmdvdF9wYXNzd29yZF92ZXJpZnknKTtcbiAgICB9IGNhdGNoIChlcnI6IGFueSkge1xuICAgICAgc2V0RXJyb3IoZXJyLm1lc3NhZ2UpO1xuICAgIH0gZmluYWxseSB7XG4gICAgICBzZXRMb2FkaW5nKGZhbHNlKTtcbiAgICB9XG4gIH07XG5cbiAgY29uc3QgaGFuZGxlRm9yZ290UGFzc3dvcmRWZXJpZnkgPSBhc3luYyAoKSA9PiB7XG4gICAgaWYgKCFmb3Jnb3RQYXNzd29yZE90cCB8fCBmb3Jnb3RQYXNzd29yZE90cC5sZW5ndGggIT09IDYpIHtcbiAgICAgIHNldEVycm9yKFwiUGxlYXNlIGVudGVyIGEgdmFsaWQgNi1kaWdpdCBjb2RlLlwiKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgc2V0RXJyb3IobnVsbCk7XG4gICAgc2V0TG9hZGluZyh0cnVlKTtcbiAgICB0cnkge1xuICAgICAgY29uc3QgcmVzcG9uc2UgPSBhd2FpdCBmZXRjaChgJHtnZXRBcGlVcmwoKS5yZXBsYWNlKC9cXC8kLywgJycpfS9hcGkvYXV0aC9mb3Jnb3QtcGFzc3dvcmQvdmVyaWZ5YCwge1xuICAgICAgICBtZXRob2Q6ICdQT1NUJyxcbiAgICAgICAgaGVhZGVyczogeyAnQ29udGVudC1UeXBlJzogJ2FwcGxpY2F0aW9uL2pzb24nIH0sXG4gICAgICAgIGJvZHk6IEpTT04uc3RyaW5naWZ5KHtcbiAgICAgICAgICBpZGVudGlmaWVyOiBmb3Jnb3RQYXNzd29yZElkZW50aWZpZXIsXG4gICAgICAgICAgb3RwOiBmb3Jnb3RQYXNzd29yZE90cFxuICAgICAgICB9KVxuICAgICAgfSk7XG5cbiAgICAgIGNvbnN0IGRhdGEgPSBhd2FpdCByZXNwb25zZS5qc29uKCk7XG4gICAgICBpZiAoIXJlc3BvbnNlLm9rKSB7XG4gICAgICAgIHRocm93IG5ldyBFcnJvcihkYXRhLmVycm9yIHx8ICdGYWlsZWQgdG8gdmVyaWZ5IGNvZGUnKTtcbiAgICAgIH1cblxuICAgICAgaWYgKGRhdGEuY3VzdG9tVG9rZW4pIHtcbiAgICAgICAgYXdhaXQgc2lnbkluV2l0aEN1c3RvbVRva2VuKGF1dGgsIGRhdGEuY3VzdG9tVG9rZW4pO1xuICAgICAgICBvbkxvZ2luU3VjY2VzcygpO1xuICAgICAgfVxuICAgIH0gY2F0Y2ggKGVycjogYW55KSB7XG4gICAgICBzZXRFcnJvcihlcnIubWVzc2FnZSk7XG4gICAgfSBmaW5hbGx5IHtcbiAgICAgIHNldExvYWRpbmcoZmFsc2UpO1xuICAgIH1cbiAgfTtcblxuICBjb25zdCBbc2hvd1Bhc3N3b3JkLCBzZXRTaG93UGFzc3dvcmRdID0gdXNlU3RhdGUoZmFsc2UpO1xuXG4gIC8vIFJlbmRlciBoZWxwZXJzXG4gIGNvbnN0IHJlbmRlckhlYWRlciA9ICh0aXRsZTogc3RyaW5nLCBvbkJhY2s6ICgpID0+IHZvaWQpID0+IChcbiAgICA8ZGl2IGNsYXNzTmFtZT1cImZsZXggaXRlbXMtY2VudGVyIHAtNCBib3JkZXItYiBib3JkZXItemluYy04MDBcIj5cbiAgICAgIDxidXR0b24gb25DbGljaz17b25CYWNrfSBjbGFzc05hbWU9XCJwLTIgLW1sLTIgcm91bmRlZC1mdWxsIGhvdmVyOmJnLXppbmMtODAwIHRyYW5zaXRpb24tY29sb3JzXCI+XG4gICAgICAgIDxBcnJvd0xlZnQgY2xhc3NOYW1lPVwidy02IGgtNiB0ZXh0LXdoaXRlXCIgLz5cbiAgICAgIDwvYnV0dG9uPlxuICAgICAgPGRpdiBjbGFzc05hbWU9XCJmbGV4LTFcIiAvPlxuICAgIDwvZGl2PlxuICApO1xuXG4gIHJldHVybiAoXG4gICAgPGRpdiBjbGFzc05hbWU9XCJmaXhlZCBpbnNldC0wIGJnLVsjMDAwMDAwXSB6LVs5OTk5XSBmbGV4IGZsZXgtY29sIHRleHQtd2hpdGUgbWF4LXctbGcgbXgtYXV0byBtZDpib3JkZXIgbWQ6Ym9yZGVyLXppbmMtODAwIG92ZXJmbG93LWhpZGRlblwiPlxuICAgICAgPEFuaW1hdGVQcmVzZW5jZSBtb2RlPVwid2FpdFwiPlxuICAgICAgICBcbiAgICAgICAgey8qIExPR0lOIFNDUkVFTiAqL31cbiAgICAgICAge21vZGUgPT09ICdsb2dpbicgJiYgKFxuICAgICAgICAgIDxtb3Rpb24uZGl2XG4gICAgICAgICAgICBrZXk9XCJsb2dpblwiXG4gICAgICAgICAgICBpbml0aWFsPXt7IG9wYWNpdHk6IDAsIHg6IC0yMCB9fVxuICAgICAgICAgICAgYW5pbWF0ZT17eyBvcGFjaXR5OiAxLCB4OiAwIH19XG4gICAgICAgICAgICBleGl0PXt7IG9wYWNpdHk6IDAsIHg6IC0yMCB9fVxuICAgICAgICAgICAgY2xhc3NOYW1lPVwiZmxleC0xIGZsZXggZmxleC1jb2wgcHgtNiBwYi02IHJlbGF0aXZlIGgtZnVsbFwiXG4gICAgICAgICAgPlxuICAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XCJmbGV4LTEgZmxleCBmbGV4LWNvbCBpdGVtcy1jZW50ZXIganVzdGlmeS1jZW50ZXJcIj5cbiAgICAgICAgICAgICAgPFN1bW9yYUxvZ28gY2xhc3NOYW1lPVwidy0yMCBoLTIwIG1iLTggdGV4dC13aGl0ZVwiIC8+XG4gICAgICAgICAgICAgIFxuICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cInctZnVsbCBzcGFjZS15LTRcIj5cbiAgICAgICAgICAgICAgICA8aW5wdXRcbiAgICAgICAgICAgICAgICAgIHR5cGU9XCJ0ZXh0XCJcbiAgICAgICAgICAgICAgICAgIHZhbHVlPXtsb2dpbklkZW50aWZpZXJ9XG4gICAgICAgICAgICAgICAgICBvbkNoYW5nZT17KGUpID0+IHNldExvZ2luSWRlbnRpZmllcihlLnRhcmdldC52YWx1ZSl9XG4gICAgICAgICAgICAgICAgICBwbGFjZWhvbGRlcj1cIlVzZXJuYW1lIG9yIGVtYWlsXCJcbiAgICAgICAgICAgICAgICAgIGNsYXNzTmFtZT1cInctZnVsbCBiZy1bIzEyMTIxMl0gYm9yZGVyIGJvcmRlci16aW5jLTgwMCByb3VuZGVkLXhsIHB4LTQgcHktMy41IHRleHQtd2hpdGUgcGxhY2Vob2xkZXItemluYy01MDAgZm9jdXM6b3V0bGluZS1ub25lIGZvY3VzOmJvcmRlci16aW5jLTYwMCB0cmFuc2l0aW9uLWNvbG9yc1wiXG4gICAgICAgICAgICAgICAgLz5cbiAgICAgICAgICAgICAgICBcbiAgICAgICAgICAgICAgICA8aW5wdXRcbiAgICAgICAgICAgICAgICAgIHR5cGU9XCJwYXNzd29yZFwiXG4gICAgICAgICAgICAgICAgICB2YWx1ZT17bG9naW5QYXNzd29yZH1cbiAgICAgICAgICAgICAgICAgIG9uQ2hhbmdlPXsoZSkgPT4gc2V0TG9naW5QYXNzd29yZChlLnRhcmdldC52YWx1ZSl9XG4gICAgICAgICAgICAgICAgICBwbGFjZWhvbGRlcj1cIlBhc3N3b3JkXCJcbiAgICAgICAgICAgICAgICAgIGNsYXNzTmFtZT1cInctZnVsbCBiZy1bIzEyMTIxMl0gYm9yZGVyIGJvcmRlci16aW5jLTgwMCByb3VuZGVkLXhsIHB4LTQgcHktMy41IHRleHQtd2hpdGUgcGxhY2Vob2xkZXItemluYy01MDAgZm9jdXM6b3V0bGluZS1ub25lIGZvY3VzOmJvcmRlci16aW5jLTYwMCB0cmFuc2l0aW9uLWNvbG9yc1wiXG4gICAgICAgICAgICAgICAgLz5cblxuICAgICAgICAgICAgICAgIHtlcnJvciAmJiA8cCBjbGFzc05hbWU9XCJ0ZXh0LXJlZC01MDAgdGV4dC1zbVwiPntlcnJvcn08L3A+fVxuXG4gICAgICAgICAgICAgICAgPGJ1dHRvblxuICAgICAgICAgICAgICAgICAgb25DbGljaz17aGFuZGxlTG9naW59XG4gICAgICAgICAgICAgICAgICBkaXNhYmxlZD17bG9hZGluZyB8fCAhbG9naW5JZGVudGlmaWVyIHx8ICFsb2dpblBhc3N3b3JkfVxuICAgICAgICAgICAgICAgICAgY2xhc3NOYW1lPVwidy1mdWxsIGJnLVsjZGMyNjI2XSBob3ZlcjpiZy1yZWQtNzAwIHRleHQtd2hpdGUgZm9udC1ib2xkIHB5LTMuNSByb3VuZGVkLWZ1bGwgdHJhbnNpdGlvbi1jb2xvcnMgZGlzYWJsZWQ6b3BhY2l0eS01MCBtdC0yXCJcbiAgICAgICAgICAgICAgICA+XG4gICAgICAgICAgICAgICAgICB7bG9hZGluZyA/ICdMb2dnaW5nIGluLi4uJyA6ICdMb2cgaW4nfVxuICAgICAgICAgICAgICAgIDwvYnV0dG9uPlxuXG4gICAgICAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XCJmbGV4IGp1c3RpZnktY2VudGVyIG10LTRcIj5cbiAgICAgICAgICAgICAgICAgIDxidXR0b24gXG4gICAgICAgICAgICAgICAgICAgIG9uQ2xpY2s9eygpID0+IHsgc2V0RXJyb3IobnVsbCk7IHNldE1vZGUoJ2ZvcmdvdF9wYXNzd29yZF9yZXF1ZXN0Jyk7IH19XG4gICAgICAgICAgICAgICAgICAgIGNsYXNzTmFtZT1cInRleHQtemluYy0zMDAgdGV4dC1zbSBmb250LXNlbWlib2xkIGhvdmVyOnRleHQtd2hpdGVcIlxuICAgICAgICAgICAgICAgICAgPlxuICAgICAgICAgICAgICAgICAgICBGb3Jnb3QgcGFzc3dvcmQ/XG4gICAgICAgICAgICAgICAgICA8L2J1dHRvbj5cbiAgICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICA8L2Rpdj5cblxuICAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XCJ3LWZ1bGwgZmxleCBmbGV4LWNvbCBpdGVtcy1jZW50ZXIgcGItc2FmZSBwdC00XCI+XG4gICAgICAgICAgICAgIDxidXR0b25cbiAgICAgICAgICAgICAgICBvbkNsaWNrPXsoKSA9PiB7IHNldEVycm9yKG51bGwpOyBzZXRNb2RlKCdzaWdudXBfdXNlcm5hbWUnKTsgfX1cbiAgICAgICAgICAgICAgICBjbGFzc05hbWU9XCJ3LWZ1bGwgYmctdHJhbnNwYXJlbnQgYm9yZGVyIGJvcmRlci1bI2RjMjYyNl0gdGV4dC1bI2RjMjYyNl0gZm9udC1ib2xkIHB5LTMuNSByb3VuZGVkLWZ1bGwgdHJhbnNpdGlvbi1jb2xvcnNcIlxuICAgICAgICAgICAgICA+XG4gICAgICAgICAgICAgICAgQ3JlYXRlIG5ldyBhY2NvdW50XG4gICAgICAgICAgICAgIDwvYnV0dG9uPlxuICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cImZsZXggaXRlbXMtY2VudGVyIGdhcC0xLjUgbXQtNiB0ZXh0LXppbmMtNTAwIHRleHQtc20gZm9udC1tZWRpdW1cIj5cbiAgICAgICAgICAgICAgICA8c3Bhbj52ZWRvd29ybGQ8L3NwYW4+XG4gICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgPC9tb3Rpb24uZGl2PlxuICAgICAgICApfVxuXG4gICAgICAgIHsvKiBTSUdOVVAgLSBVU0VSTkFNRSAqL31cbiAgICAgICAge21vZGUgPT09ICdzaWdudXBfdXNlcm5hbWUnICYmIChcbiAgICAgICAgICA8bW90aW9uLmRpdlxuICAgICAgICAgICAga2V5PVwic2lnbnVwX3VzZXJuYW1lXCJcbiAgICAgICAgICAgIGluaXRpYWw9e3sgb3BhY2l0eTogMCwgeDogMjAgfX1cbiAgICAgICAgICAgIGFuaW1hdGU9e3sgb3BhY2l0eTogMSwgeDogMCB9fVxuICAgICAgICAgICAgZXhpdD17eyBvcGFjaXR5OiAwLCB4OiAtMjAgfX1cbiAgICAgICAgICAgIGNsYXNzTmFtZT1cImZsZXgtMSBmbGV4IGZsZXgtY29sIGgtZnVsbCBiZy1bIzEyMTIxMl1cIlxuICAgICAgICAgID5cbiAgICAgICAgICAgIHtyZW5kZXJIZWFkZXIoJ0NyZWF0ZSBhIHVzZXJuYW1lJywgKCkgPT4geyBzZXRFcnJvcihudWxsKTsgc2V0TW9kZSgnbG9naW4nKTsgfSl9XG4gICAgICAgICAgICBcbiAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVwiZmxleC0xIHB4LTYgcHQtNFwiPlxuICAgICAgICAgICAgICA8aDIgY2xhc3NOYW1lPVwidGV4dC0yeGwgZm9udC1ib2xkIG1iLTJcIj5DcmVhdGUgYSB1c2VybmFtZTwvaDI+XG4gICAgICAgICAgICAgIDxwIGNsYXNzTmFtZT1cInRleHQtemluYy00MDAgdGV4dC1zbSBtYi02XCI+XG4gICAgICAgICAgICAgICAgVG8gYmVnaW4gY3JlYXRpbmcgYW4gYWNjb3VudCwgYWRkIGEgdXNlcm5hbWUuIFlvdSBjYW4gY2hhbmdlIHRoaXMgYXQgYW55IHRpbWUuXG4gICAgICAgICAgICAgIDwvcD5cblxuICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cInJlbGF0aXZlXCI+XG4gICAgICAgICAgICAgICAgPGlucHV0XG4gICAgICAgICAgICAgICAgICB0eXBlPVwidGV4dFwiXG4gICAgICAgICAgICAgICAgICB2YWx1ZT17c2lnbnVwVXNlcm5hbWV9XG4gICAgICAgICAgICAgICAgICBvbkNoYW5nZT17KGUpID0+IHtcbiAgICAgICAgICAgICAgICAgICAgY29uc3QgdmFsID0gZS50YXJnZXQudmFsdWUudG9Mb3dlckNhc2UoKS5yZXBsYWNlKC9bXmEtejAtOV8uXS9nLCAnJyk7XG4gICAgICAgICAgICAgICAgICAgIHNldFNpZ251cFVzZXJuYW1lKHZhbCk7XG4gICAgICAgICAgICAgICAgICAgIHNldEVycm9yKG51bGwpO1xuICAgICAgICAgICAgICAgICAgfX1cbiAgICAgICAgICAgICAgICAgIHBsYWNlaG9sZGVyPVwiVXNlcm5hbWVcIlxuICAgICAgICAgICAgICAgICAgY2xhc3NOYW1lPXtgdy1mdWxsIGJnLWJsYWNrIGJvcmRlciAke3VzZXJuYW1lU3RhdHVzID09PSAndGFrZW4nIHx8IGVycm9yID8gJ2JvcmRlci1yZWQtNTAwJyA6IHVzZXJuYW1lU3RhdHVzID09PSAnYXZhaWxhYmxlJyA/ICdib3JkZXItZ3JlZW4tNTAwJyA6ICdib3JkZXItemluYy04MDAnfSByb3VuZGVkLXhsIHB4LTQgcHktNCB0ZXh0LXdoaXRlIHBsYWNlaG9sZGVyLXppbmMtNTAwIGZvY3VzOm91dGxpbmUtbm9uZSAke3VzZXJuYW1lU3RhdHVzID09PSAnaWRsZScgPyAnZm9jdXM6Ym9yZGVyLXppbmMtNTAwJyA6ICcnfSB0cmFuc2l0aW9uLWNvbG9yc2B9XG4gICAgICAgICAgICAgICAgICBtYXhMZW5ndGg9ezIwfVxuICAgICAgICAgICAgICAgIC8+XG4gICAgICAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XCJhYnNvbHV0ZSByaWdodC00IHRvcC0xLzIgLXRyYW5zbGF0ZS15LTEvMlwiPlxuICAgICAgICAgICAgICAgICAge3VzZXJuYW1lU3RhdHVzID09PSAnY2hlY2tpbmcnICYmIDxkaXYgY2xhc3NOYW1lPVwidy01IGgtNSBib3JkZXItMiBib3JkZXItemluYy01MDAgYm9yZGVyLXQtdHJhbnNwYXJlbnQgcm91bmRlZC1mdWxsIGFuaW1hdGUtc3BpblwiIC8+fVxuICAgICAgICAgICAgICAgICAge3VzZXJuYW1lU3RhdHVzID09PSAnYXZhaWxhYmxlJyAmJiA8Q2hlY2tDaXJjbGUyIGNsYXNzTmFtZT1cInctNSBoLTUgdGV4dC1ncmVlbi01MDBcIiAvPn1cbiAgICAgICAgICAgICAgICAgIHt1c2VybmFtZVN0YXR1cyA9PT0gJ3Rha2VuJyAmJiA8QWxlcnRDaXJjbGUgY2xhc3NOYW1lPVwidy01IGgtNSB0ZXh0LXJlZC01MDBcIiAvPn1cbiAgICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgICAgPC9kaXY+XG5cbiAgICAgICAgICAgICAge3VzZXJuYW1lU3RhdHVzID09PSAnYXZhaWxhYmxlJyAmJiAhZXJyb3IgJiYgKFxuICAgICAgICAgICAgICAgIDxwIGNsYXNzTmFtZT1cInRleHQtZ3JlZW4tNTAwIHRleHQtc20gbXQtM1wiPlxuICAgICAgICAgICAgICAgICAgVXNlcm5hbWUgQXZhaWxhYmxlXG4gICAgICAgICAgICAgICAgPC9wPlxuICAgICAgICAgICAgICApfVxuXG4gICAgICAgICAgICAgIHsodXNlcm5hbWVTdGF0dXMgPT09ICd0YWtlbicgfHwgZXJyb3IpICYmIChcbiAgICAgICAgICAgICAgICA8cCBjbGFzc05hbWU9XCJ0ZXh0LXJlZC01MDAgdGV4dC1zbSBtdC0zXCI+XG4gICAgICAgICAgICAgICAgICB7ZXJyb3IgfHwgXCJVc2VybmFtZSBBbHJlYWR5IFRha2VuXCJ9XG4gICAgICAgICAgICAgICAgPC9wPlxuICAgICAgICAgICAgICApfVxuXG4gICAgICAgICAgICAgIDxidXR0b25cbiAgICAgICAgICAgICAgICBvbkNsaWNrPXsoKSA9PiB7XG4gICAgICAgICAgICAgICAgICBpZiAoc2lnbnVwVXNlcm5hbWUubGVuZ3RoIDwgMykge1xuICAgICAgICAgICAgICAgICAgICBzZXRFcnJvcihcIlVzZXJuYW1lIG11c3QgYmUgYXQgbGVhc3QgMyBjaGFyYWN0ZXJzLlwiKTtcbiAgICAgICAgICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgICAgaWYgKHVzZXJuYW1lU3RhdHVzID09PSAnYXZhaWxhYmxlJykge1xuICAgICAgICAgICAgICAgICAgICBzZXRFcnJvcihudWxsKTtcbiAgICAgICAgICAgICAgICAgICAgc2V0TW9kZSgnc2lnbnVwX3Bhc3N3b3JkJyk7XG4gICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgfX1cbiAgICAgICAgICAgICAgICBkaXNhYmxlZD17dXNlcm5hbWVTdGF0dXMgIT09ICdhdmFpbGFibGUnfVxuICAgICAgICAgICAgICAgIGNsYXNzTmFtZT1cInctZnVsbCBiZy1bI2RjMjYyNl0gaG92ZXI6YmctcmVkLTcwMCB0ZXh0LXdoaXRlIGZvbnQtYm9sZCBweS0zLjUgcm91bmRlZC1mdWxsIHRyYW5zaXRpb24tY29sb3JzIGRpc2FibGVkOm9wYWNpdHktNTAgbXQtNlwiXG4gICAgICAgICAgICAgID5cbiAgICAgICAgICAgICAgICBOZXh0XG4gICAgICAgICAgICAgIDwvYnV0dG9uPlxuICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgPC9tb3Rpb24uZGl2PlxuICAgICAgICApfVxuXG4gICAgICAgIHsvKiBTSUdOVVAgLSBQQVNTV09SRCAqL31cbiAgICAgICAge21vZGUgPT09ICdzaWdudXBfcGFzc3dvcmQnICYmIChcbiAgICAgICAgICA8bW90aW9uLmRpdlxuICAgICAgICAgICAga2V5PVwic2lnbnVwX3Bhc3N3b3JkXCJcbiAgICAgICAgICAgIGluaXRpYWw9e3sgb3BhY2l0eTogMCwgeDogMjAgfX1cbiAgICAgICAgICAgIGFuaW1hdGU9e3sgb3BhY2l0eTogMSwgeDogMCB9fVxuICAgICAgICAgICAgZXhpdD17eyBvcGFjaXR5OiAwLCB4OiAtMjAgfX1cbiAgICAgICAgICAgIGNsYXNzTmFtZT1cImZsZXgtMSBmbGV4IGZsZXgtY29sIGgtZnVsbCBiZy1bIzEyMTIxMl1cIlxuICAgICAgICAgID5cbiAgICAgICAgICAgIHtyZW5kZXJIZWFkZXIoJ0NyZWF0ZSBhIHBhc3N3b3JkJywgKCkgPT4geyBzZXRFcnJvcihudWxsKTsgc2V0TW9kZSgnc2lnbnVwX3VzZXJuYW1lJyk7IH0pfVxuICAgICAgICAgICAgXG4gICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cImZsZXgtMSBweC02IHB0LTRcIj5cbiAgICAgICAgICAgICAgPGgyIGNsYXNzTmFtZT1cInRleHQtMnhsIGZvbnQtYm9sZCBtYi0yXCI+Q3JlYXRlIGEgcGFzc3dvcmQ8L2gyPlxuICAgICAgICAgICAgICA8cCBjbGFzc05hbWU9XCJ0ZXh0LXppbmMtNDAwIHRleHQtc20gbWItNlwiPlxuICAgICAgICAgICAgICAgIENyZWF0ZSBhIHBhc3N3b3JkIHdpdGggYXQgbGVhc3QgNiBsZXR0ZXJzIG9yIG51bWJlcnMuIEl0IHNob3VsZCBiZSBzb21ldGhpbmcgb3RoZXJzIGNhbid0IGd1ZXNzLlxuICAgICAgICAgICAgICA8L3A+XG5cbiAgICAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XCJyZWxhdGl2ZVwiPlxuICAgICAgICAgICAgICAgIDxpbnB1dFxuICAgICAgICAgICAgICAgICAgdHlwZT17c2hvd1Bhc3N3b3JkID8gXCJ0ZXh0XCIgOiBcInBhc3N3b3JkXCJ9XG4gICAgICAgICAgICAgICAgICB2YWx1ZT17c2lnbnVwUGFzc3dvcmR9XG4gICAgICAgICAgICAgICAgICBvbkNoYW5nZT17KGUpID0+IHsgc2V0U2lnbnVwUGFzc3dvcmQoZS50YXJnZXQudmFsdWUpOyBzZXRFcnJvcihudWxsKTsgfX1cbiAgICAgICAgICAgICAgICAgIHBsYWNlaG9sZGVyPVwiUGFzc3dvcmRcIlxuICAgICAgICAgICAgICAgICAgY2xhc3NOYW1lPVwidy1mdWxsIGJnLWJsYWNrIGJvcmRlciBib3JkZXItemluYy04MDAgcm91bmRlZC14bCBweC00IHB5LTQgcHItMTIgdGV4dC13aGl0ZSBwbGFjZWhvbGRlci16aW5jLTUwMCBmb2N1czpvdXRsaW5lLW5vbmUgZm9jdXM6Ym9yZGVyLXppbmMtNTAwIHRyYW5zaXRpb24tY29sb3JzXCJcbiAgICAgICAgICAgICAgICAvPlxuICAgICAgICAgICAgICAgIDxidXR0b24gXG4gICAgICAgICAgICAgICAgICBvbkNsaWNrPXsoKSA9PiBzZXRTaG93UGFzc3dvcmQoIXNob3dQYXNzd29yZCl9XG4gICAgICAgICAgICAgICAgICBjbGFzc05hbWU9XCJhYnNvbHV0ZSByaWdodC00IHRvcC0xLzIgLXRyYW5zbGF0ZS15LTEvMiB0ZXh0LXppbmMtNTAwIGhvdmVyOnRleHQtd2hpdGUgdHJhbnNpdGlvbi1jb2xvcnNcIlxuICAgICAgICAgICAgICAgID5cbiAgICAgICAgICAgICAgICAgIHtzaG93UGFzc3dvcmQgPyA8RXllT2ZmIGNsYXNzTmFtZT1cInctNSBoLTVcIiAvPiA6IDxFeWUgY2xhc3NOYW1lPVwidy01IGgtNVwiIC8+fVxuICAgICAgICAgICAgICAgIDwvYnV0dG9uPlxuICAgICAgICAgICAgICA8L2Rpdj5cblxuICAgICAgICAgICAgICB7ZXJyb3IgJiYgPHAgY2xhc3NOYW1lPVwidGV4dC1yZWQtNTAwIHRleHQtc20gbXQtM1wiPntlcnJvcn08L3A+fVxuXG4gICAgICAgICAgICAgIDxidXR0b25cbiAgICAgICAgICAgICAgICBvbkNsaWNrPXsoKSA9PiB7XG4gICAgICAgICAgICAgICAgICBpZiAoc2lnbnVwUGFzc3dvcmQubGVuZ3RoIDwgNikge1xuICAgICAgICAgICAgICAgICAgICBzZXRFcnJvcihcIlBhc3N3b3JkIG11c3QgYmUgYXQgbGVhc3QgNiBjaGFyYWN0ZXJzLlwiKTtcbiAgICAgICAgICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgICAgc2V0RXJyb3IobnVsbCk7XG4gICAgICAgICAgICAgICAgICBzZXRNb2RlKCdzaWdudXBfZW1haWwnKTtcbiAgICAgICAgICAgICAgICB9fVxuICAgICAgICAgICAgICAgIGRpc2FibGVkPXtzaWdudXBQYXNzd29yZC5sZW5ndGggPCA2fVxuICAgICAgICAgICAgICAgIGNsYXNzTmFtZT1cInctZnVsbCBiZy1bI2RjMjYyNl0gaG92ZXI6YmctcmVkLTcwMCB0ZXh0LXdoaXRlIGZvbnQtYm9sZCBweS0zLjUgcm91bmRlZC1mdWxsIHRyYW5zaXRpb24tY29sb3JzIGRpc2FibGVkOm9wYWNpdHktNTAgbXQtNlwiXG4gICAgICAgICAgICAgID5cbiAgICAgICAgICAgICAgICBOZXh0XG4gICAgICAgICAgICAgIDwvYnV0dG9uPlxuICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgPC9tb3Rpb24uZGl2PlxuICAgICAgICApfVxuXG4gICAgICAgIHsvKiBTSUdOVVAgLSBFTUFJTCAqL31cbiAgICAgICAge21vZGUgPT09ICdzaWdudXBfZW1haWwnICYmIChcbiAgICAgICAgICA8bW90aW9uLmRpdlxuICAgICAgICAgICAga2V5PVwic2lnbnVwX2VtYWlsXCJcbiAgICAgICAgICAgIGluaXRpYWw9e3sgb3BhY2l0eTogMCwgeDogMjAgfX1cbiAgICAgICAgICAgIGFuaW1hdGU9e3sgb3BhY2l0eTogMSwgeDogMCB9fVxuICAgICAgICAgICAgZXhpdD17eyBvcGFjaXR5OiAwLCB4OiAtMjAgfX1cbiAgICAgICAgICAgIGNsYXNzTmFtZT1cImZsZXgtMSBmbGV4IGZsZXgtY29sIGgtZnVsbCBiZy1bIzEyMTIxMl1cIlxuICAgICAgICAgID5cbiAgICAgICAgICAgIHtyZW5kZXJIZWFkZXIoJ0FkZCBlbWFpbCcsICgpID0+IHsgc2V0RXJyb3IobnVsbCk7IHNldE1vZGUoJ3NpZ251cF9wYXNzd29yZCcpOyB9KX1cbiAgICAgICAgICAgIFxuICAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XCJmbGV4LTEgcHgtNiBwdC00XCI+XG4gICAgICAgICAgICAgIDxoMiBjbGFzc05hbWU9XCJ0ZXh0LTJ4bCBmb250LWJvbGQgbWItMlwiPldoYXQncyB5b3VyIGVtYWlsIGFkZHJlc3M/PC9oMj5cbiAgICAgICAgICAgICAgPHAgY2xhc3NOYW1lPVwidGV4dC16aW5jLTQwMCB0ZXh0LXNtIG1iLTZcIj5cbiAgICAgICAgICAgICAgICBFbnRlciB0aGUgZW1haWwgYWRkcmVzcyB3aGVyZSB5b3UgY2FuIGJlIGNvbnRhY3RlZC4gTm8gb25lIHdpbGwgc2VlIHRoaXMgb24geW91ciBwcm9maWxlLlxuICAgICAgICAgICAgICA8L3A+XG5cbiAgICAgICAgICAgICAgPGlucHV0XG4gICAgICAgICAgICAgICAgdHlwZT1cImVtYWlsXCJcbiAgICAgICAgICAgICAgICB2YWx1ZT17c2lnbnVwRW1haWx9XG4gICAgICAgICAgICAgICAgb25DaGFuZ2U9eyhlKSA9PiB7IHNldFNpZ251cEVtYWlsKGUudGFyZ2V0LnZhbHVlKTsgc2V0RXJyb3IobnVsbCk7IH19XG4gICAgICAgICAgICAgICAgcGxhY2Vob2xkZXI9XCJFbWFpbCBhZGRyZXNzXCJcbiAgICAgICAgICAgICAgICBjbGFzc05hbWU9XCJ3LWZ1bGwgYmctYmxhY2sgYm9yZGVyIGJvcmRlci16aW5jLTgwMCByb3VuZGVkLXhsIHB4LTQgcHktNCB0ZXh0LXdoaXRlIHBsYWNlaG9sZGVyLXppbmMtNTAwIGZvY3VzOm91dGxpbmUtbm9uZSBmb2N1czpib3JkZXItemluYy01MDAgdHJhbnNpdGlvbi1jb2xvcnNcIlxuICAgICAgICAgICAgICAvPlxuXG4gICAgICAgICAgICAgIHtlcnJvciAmJiA8cCBjbGFzc05hbWU9XCJ0ZXh0LXJlZC01MDAgdGV4dC1zbSBtdC0zXCI+e2Vycm9yfTwvcD59XG5cbiAgICAgICAgICAgICAgPGJ1dHRvblxuICAgICAgICAgICAgICAgIG9uQ2xpY2s9e2hhbmRsZVJlcXVlc3RPdHB9XG4gICAgICAgICAgICAgICAgZGlzYWJsZWQ9e2xvYWRpbmcgfHwgIXNpZ251cEVtYWlsfVxuICAgICAgICAgICAgICAgIGNsYXNzTmFtZT1cInctZnVsbCBiZy1bI2RjMjYyNl0gaG92ZXI6YmctcmVkLTcwMCB0ZXh0LXdoaXRlIGZvbnQtYm9sZCBweS0zLjUgcm91bmRlZC1mdWxsIHRyYW5zaXRpb24tY29sb3JzIGRpc2FibGVkOm9wYWNpdHktNTAgbXQtNlwiXG4gICAgICAgICAgICAgID5cbiAgICAgICAgICAgICAgICB7bG9hZGluZyA/ICdTZW5kaW5nIENvZGUuLi4nIDogJ05leHQnfVxuICAgICAgICAgICAgICA8L2J1dHRvbj5cbiAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgIDwvbW90aW9uLmRpdj5cbiAgICAgICAgKX1cblxuICAgICAgICB7LyogU0lHTlVQIC0gT1RQICovfVxuICAgICAgICB7bW9kZSA9PT0gJ3NpZ251cF9vdHAnICYmIChcbiAgICAgICAgICA8bW90aW9uLmRpdlxuICAgICAgICAgICAga2V5PVwic2lnbnVwX290cFwiXG4gICAgICAgICAgICBpbml0aWFsPXt7IG9wYWNpdHk6IDAsIHg6IDIwIH19XG4gICAgICAgICAgICBhbmltYXRlPXt7IG9wYWNpdHk6IDEsIHg6IDAgfX1cbiAgICAgICAgICAgIGV4aXQ9e3sgb3BhY2l0eTogMCwgeDogLTIwIH19XG4gICAgICAgICAgICBjbGFzc05hbWU9XCJmbGV4LTEgZmxleCBmbGV4LWNvbCBoLWZ1bGwgYmctWyMxMjEyMTJdXCJcbiAgICAgICAgICA+XG4gICAgICAgICAgICB7cmVuZGVySGVhZGVyKCdFbnRlciBjb2RlJywgKCkgPT4geyBzZXRFcnJvcihudWxsKTsgc2V0TW9kZSgnc2lnbnVwX2VtYWlsJyk7IH0pfVxuICAgICAgICAgICAgXG4gICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cImZsZXgtMSBweC02IHB0LTRcIj5cbiAgICAgICAgICAgICAgPGgyIGNsYXNzTmFtZT1cInRleHQtMnhsIGZvbnQtYm9sZCBtYi0yXCI+RW50ZXIgdGhlIGNvbmZpcm1hdGlvbiBjb2RlPC9oMj5cbiAgICAgICAgICAgICAgPHAgY2xhc3NOYW1lPVwidGV4dC16aW5jLTQwMCB0ZXh0LXNtIG1iLTZcIj5cbiAgICAgICAgICAgICAgICBUbyBjb25maXJtIHlvdXIgYWNjb3VudCwgZW50ZXIgdGhlIDYtZGlnaXQgY29kZSB3ZSBzZW50IHRvIDxzcGFuIGNsYXNzTmFtZT1cImZvbnQtYm9sZCB0ZXh0LXdoaXRlXCI+e3NpZ251cEVtYWlsfTwvc3Bhbj4uXG4gICAgICAgICAgICAgIDwvcD5cblxuICAgICAgICAgICAgICA8aW5wdXRcbiAgICAgICAgICAgICAgICB0eXBlPVwidGV4dFwiXG4gICAgICAgICAgICAgICAgdmFsdWU9e3NpZ251cE90cH1cbiAgICAgICAgICAgICAgICBvbkNoYW5nZT17KGUpID0+IHsgc2V0U2lnbnVwT3RwKGUudGFyZ2V0LnZhbHVlLnJlcGxhY2UoL1xcRC9nLCAnJykuc2xpY2UoMCwgNikpOyBzZXRFcnJvcihudWxsKTsgfX1cbiAgICAgICAgICAgICAgICBwbGFjZWhvbGRlcj1cIkNvbmZpcm1hdGlvbiBjb2RlXCJcbiAgICAgICAgICAgICAgICBjbGFzc05hbWU9XCJ3LWZ1bGwgYmctYmxhY2sgYm9yZGVyIGJvcmRlci16aW5jLTgwMCByb3VuZGVkLXhsIHB4LTQgcHktNCB0ZXh0LXdoaXRlIHRleHQteGwgdHJhY2tpbmctWzAuMmVtXSBmb250LW1vbm8gcGxhY2Vob2xkZXItemluYy01MDAgZm9jdXM6b3V0bGluZS1ub25lIGZvY3VzOmJvcmRlci16aW5jLTUwMCB0cmFuc2l0aW9uLWNvbG9yc1wiXG4gICAgICAgICAgICAgIC8+XG5cbiAgICAgICAgICAgICAge2Vycm9yICYmIDxwIGNsYXNzTmFtZT1cInRleHQtcmVkLTUwMCB0ZXh0LXNtIG10LTNcIj57ZXJyb3J9PC9wPn1cblxuICAgICAgICAgICAgICA8YnV0dG9uXG4gICAgICAgICAgICAgICAgb25DbGljaz17aGFuZGxlVmVyaWZ5T3RwfVxuICAgICAgICAgICAgICAgIGRpc2FibGVkPXtsb2FkaW5nIHx8IHNpZ251cE90cC5sZW5ndGggIT09IDZ9XG4gICAgICAgICAgICAgICAgY2xhc3NOYW1lPVwidy1mdWxsIGJnLVsjZGMyNjI2XSBob3ZlcjpiZy1yZWQtNzAwIHRleHQtd2hpdGUgZm9udC1ib2xkIHB5LTMuNSByb3VuZGVkLWZ1bGwgdHJhbnNpdGlvbi1jb2xvcnMgZGlzYWJsZWQ6b3BhY2l0eS01MCBtdC02XCJcbiAgICAgICAgICAgICAgPlxuICAgICAgICAgICAgICAgIHtsb2FkaW5nID8gJ0NyZWF0aW5nIEFjY291bnQuLi4nIDogJ05leHQnfVxuICAgICAgICAgICAgICA8L2J1dHRvbj5cbiAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVwiZmxleCBqdXN0aWZ5LWNlbnRlciBtdC00XCI+XG4gICAgICAgICAgICAgICAgPGJ1dHRvbiBvbkNsaWNrPXtoYW5kbGVSZXF1ZXN0T3RwfSBkaXNhYmxlZD17bG9hZGluZ30gY2xhc3NOYW1lPVwidGV4dC1bI2RjMjYyNl0gdGV4dC1zbSBmb250LXNlbWlib2xkIGhvdmVyOnRleHQtcmVkLTQwMFwiPlxuICAgICAgICAgICAgICAgICAgSSBkaWRuJ3QgZ2V0IHRoZSBjb2RlXG4gICAgICAgICAgICAgICAgPC9idXR0b24+XG4gICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgPC9tb3Rpb24uZGl2PlxuICAgICAgICApfVxuXG4gICAgICAgIHttb2RlID09PSAnZm9yZ290X3Bhc3N3b3JkX3JlcXVlc3QnICYmIChcbiAgICAgICAgICA8bW90aW9uLmRpdlxuICAgICAgICAgICAga2V5PVwiZm9yZ290X3Bhc3N3b3JkX3JlcXVlc3RcIlxuICAgICAgICAgICAgaW5pdGlhbD17eyBvcGFjaXR5OiAwLCB4OiAyMCB9fVxuICAgICAgICAgICAgYW5pbWF0ZT17eyBvcGFjaXR5OiAxLCB4OiAwIH19XG4gICAgICAgICAgICBleGl0PXt7IG9wYWNpdHk6IDAsIHg6IC0yMCB9fVxuICAgICAgICAgICAgY2xhc3NOYW1lPVwiZmxleC0xIGZsZXggZmxleC1jb2wgaC1mdWxsIGJnLVsjMTIxMjEyXVwiXG4gICAgICAgICAgPlxuICAgICAgICAgICAge3JlbmRlckhlYWRlcignQWNjb3VudCByZWNvdmVyeScsICgpID0+IHsgc2V0RXJyb3IobnVsbCk7IHNldE1vZGUoJ2xvZ2luJyk7IH0pfVxuICAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XCJmbGV4LTEgcHgtNiBwdC00XCI+XG4gICAgICAgICAgICAgIDxoMiBjbGFzc05hbWU9XCJ0ZXh0LTJ4bCBmb250LWJvbGQgbWItMlwiPkZpbmQgeW91ciBhY2NvdW50PC9oMj5cbiAgICAgICAgICAgICAgPHAgY2xhc3NOYW1lPVwidGV4dC16aW5jLTQwMCB0ZXh0LXNtIG1iLTZcIj5FbnRlciB5b3VyIHVzZXJuYW1lIG9yIGVtYWlsIGFkZHJlc3MuPC9wPlxuICAgICAgICAgICAgICA8aW5wdXRcbiAgICAgICAgICAgICAgICB0eXBlPVwidGV4dFwiXG4gICAgICAgICAgICAgICAgdmFsdWU9e2ZvcmdvdFBhc3N3b3JkSWRlbnRpZmllcn1cbiAgICAgICAgICAgICAgICBvbkNoYW5nZT17KGUpID0+IHsgc2V0Rm9yZ290UGFzc3dvcmRJZGVudGlmaWVyKGUudGFyZ2V0LnZhbHVlKTsgc2V0RXJyb3IobnVsbCk7IH19XG4gICAgICAgICAgICAgICAgcGxhY2Vob2xkZXI9XCJVc2VybmFtZSBvciBlbWFpbFwiXG4gICAgICAgICAgICAgICAgY2xhc3NOYW1lPVwidy1mdWxsIGJnLWJsYWNrIGJvcmRlciBib3JkZXItemluYy04MDAgcm91bmRlZC14bCBweC00IHB5LTQgdGV4dC13aGl0ZSB0ZXh0LWxnIHBsYWNlaG9sZGVyLXppbmMtNTAwIGZvY3VzOm91dGxpbmUtbm9uZSBmb2N1czpib3JkZXItemluYy01MDAgdHJhbnNpdGlvbi1jb2xvcnNcIlxuICAgICAgICAgICAgICAgIGF1dG9Gb2N1c1xuICAgICAgICAgICAgICAvPlxuICAgICAgICAgICAgICB7ZXJyb3IgJiYgPHAgY2xhc3NOYW1lPVwidGV4dC1yZWQtNTAwIHRleHQtc20gbXQtM1wiPntlcnJvcn08L3A+fVxuICAgICAgICAgICAgICA8YnV0dG9uXG4gICAgICAgICAgICAgICAgb25DbGljaz17aGFuZGxlRm9yZ290UGFzc3dvcmRSZXF1ZXN0fVxuICAgICAgICAgICAgICAgIGRpc2FibGVkPXtsb2FkaW5nIHx8ICFmb3Jnb3RQYXNzd29yZElkZW50aWZpZXJ9XG4gICAgICAgICAgICAgICAgY2xhc3NOYW1lPVwidy1mdWxsIGJnLVsjZGMyNjI2XSBob3ZlcjpiZy1yZWQtNzAwIHRleHQtd2hpdGUgZm9udC1ib2xkIHB5LTMuNSByb3VuZGVkLWZ1bGwgdHJhbnNpdGlvbi1jb2xvcnMgZGlzYWJsZWQ6b3BhY2l0eS01MCBtdC02XCJcbiAgICAgICAgICAgICAgPlxuICAgICAgICAgICAgICAgIHtsb2FkaW5nID8gJ1NlbmRpbmcgY29kZS4uLicgOiAnTmV4dCd9XG4gICAgICAgICAgICAgIDwvYnV0dG9uPlxuICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgPC9tb3Rpb24uZGl2PlxuICAgICAgICApfVxuXG4gICAgICAgIHttb2RlID09PSAnZm9yZ290X3Bhc3N3b3JkX3ZlcmlmeScgJiYgKFxuICAgICAgICAgIDxtb3Rpb24uZGl2XG4gICAgICAgICAgICBrZXk9XCJmb3Jnb3RfcGFzc3dvcmRfdmVyaWZ5XCJcbiAgICAgICAgICAgIGluaXRpYWw9e3sgb3BhY2l0eTogMCwgeDogMjAgfX1cbiAgICAgICAgICAgIGFuaW1hdGU9e3sgb3BhY2l0eTogMSwgeDogMCB9fVxuICAgICAgICAgICAgZXhpdD17eyBvcGFjaXR5OiAwLCB4OiAtMjAgfX1cbiAgICAgICAgICAgIGNsYXNzTmFtZT1cImZsZXgtMSBmbGV4IGZsZXgtY29sIGgtZnVsbCBiZy1bIzEyMTIxMl1cIlxuICAgICAgICAgID5cbiAgICAgICAgICAgIHtyZW5kZXJIZWFkZXIoJ0VudGVyIGNvZGUnLCAoKSA9PiB7IHNldEVycm9yKG51bGwpOyBzZXRNb2RlKCdmb3Jnb3RfcGFzc3dvcmRfcmVxdWVzdCcpOyB9KX1cbiAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVwiZmxleC0xIHB4LTYgcHQtNFwiPlxuICAgICAgICAgICAgICA8aDIgY2xhc3NOYW1lPVwidGV4dC0yeGwgZm9udC1ib2xkIG1iLTJcIj5DaGVjayB5b3VyIGVtYWlsPC9oMj5cbiAgICAgICAgICAgICAgPHAgY2xhc3NOYW1lPVwidGV4dC16aW5jLTQwMCB0ZXh0LXNtIG1iLTZcIj5cbiAgICAgICAgICAgICAgICBFbnRlciB0aGUgNi1kaWdpdCBjb2RlIHdlIHNlbnQgdG8geW91ciBlbWFpbCA8c3BhbiBjbGFzc05hbWU9XCJmb250LWJvbGQgdGV4dC13aGl0ZVwiPntmb3Jnb3RQYXNzd29yZEhpbnR9PC9zcGFuPi5cbiAgICAgICAgICAgICAgPC9wPlxuICAgICAgICAgICAgICA8aW5wdXRcbiAgICAgICAgICAgICAgICB0eXBlPVwidGV4dFwiXG4gICAgICAgICAgICAgICAgdmFsdWU9e2ZvcmdvdFBhc3N3b3JkT3RwfVxuICAgICAgICAgICAgICAgIG9uQ2hhbmdlPXsoZSkgPT4geyBzZXRGb3Jnb3RQYXNzd29yZE90cChlLnRhcmdldC52YWx1ZS5yZXBsYWNlKC9cXEQvZywgJycpLnNsaWNlKDAsIDYpKTsgc2V0RXJyb3IobnVsbCk7IH19XG4gICAgICAgICAgICAgICAgcGxhY2Vob2xkZXI9XCJDb25maXJtYXRpb24gY29kZVwiXG4gICAgICAgICAgICAgICAgY2xhc3NOYW1lPVwidy1mdWxsIGJnLWJsYWNrIGJvcmRlciBib3JkZXItemluYy04MDAgcm91bmRlZC14bCBweC00IHB5LTQgdGV4dC13aGl0ZSB0ZXh0LXhsIHRyYWNraW5nLVswLjJlbV0gZm9udC1tb25vIHBsYWNlaG9sZGVyLXppbmMtNTAwIGZvY3VzOm91dGxpbmUtbm9uZSBmb2N1czpib3JkZXItemluYy01MDAgdHJhbnNpdGlvbi1jb2xvcnNcIlxuICAgICAgICAgICAgICAgIGF1dG9Gb2N1c1xuICAgICAgICAgICAgICAvPlxuICAgICAgICAgICAgICB7ZXJyb3IgJiYgPHAgY2xhc3NOYW1lPVwidGV4dC1yZWQtNTAwIHRleHQtc20gbXQtM1wiPntlcnJvcn08L3A+fVxuICAgICAgICAgICAgICA8YnV0dG9uXG4gICAgICAgICAgICAgICAgb25DbGljaz17aGFuZGxlRm9yZ290UGFzc3dvcmRWZXJpZnl9XG4gICAgICAgICAgICAgICAgZGlzYWJsZWQ9e2xvYWRpbmcgfHwgZm9yZ290UGFzc3dvcmRPdHAubGVuZ3RoICE9PSA2fVxuICAgICAgICAgICAgICAgIGNsYXNzTmFtZT1cInctZnVsbCBiZy1bI2RjMjYyNl0gaG92ZXI6YmctcmVkLTcwMCB0ZXh0LXdoaXRlIGZvbnQtYm9sZCBweS0zLjUgcm91bmRlZC1mdWxsIHRyYW5zaXRpb24tY29sb3JzIGRpc2FibGVkOm9wYWNpdHktNTAgbXQtNlwiXG4gICAgICAgICAgICAgID5cbiAgICAgICAgICAgICAgICB7bG9hZGluZyA/ICdWZXJpZnlpbmcuLi4nIDogJ0xvZyBpbid9XG4gICAgICAgICAgICAgIDwvYnV0dG9uPlxuICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgPC9tb3Rpb24uZGl2PlxuICAgICAgICApfVxuXG4gICAgICA8L0FuaW1hdGVQcmVzZW5jZT5cbiAgICA8L2Rpdj5cbiAgKTtcbn1cbiJdLCJtYXBwaW5ncyI6IkFBNFJRO0FBNVJSLFNBQWdCLFVBQVUsaUJBQThCO0FBQ3hELFNBQVMsUUFBUSx1QkFBdUI7QUFDeEMsU0FBUyxLQUFLLFFBQVEsYUFBYSxXQUFXLG9CQUFvQjtBQUVsRSxTQUFTLFlBQWdCO0FBQ3pCLFNBQXFDLDZCQUE2QjtBQUNsRSxPQUFPLGdCQUFnQjtBQVF2Qix3QkFBd0IsV0FBVyxFQUFFLGVBQWUsR0FBb0I7QUFDdEUsUUFBTSxDQUFDLE1BQU0sT0FBTyxJQUFJLFNBQW1CLE9BQU87QUFFbEQsUUFBTSxDQUFDLFNBQVMsVUFBVSxJQUFJLFNBQVMsS0FBSztBQUM1QyxRQUFNLENBQUMsT0FBTyxRQUFRLElBQUksU0FBd0IsSUFBSTtBQUd0RCxRQUFNLENBQUMsaUJBQWlCLGtCQUFrQixJQUFJLFNBQVMsRUFBRTtBQUN6RCxRQUFNLENBQUMsZUFBZSxnQkFBZ0IsSUFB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