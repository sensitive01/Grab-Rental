"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { 
  Lock, 
  Mail, 
  Phone,
  Eye, 
  EyeOff, 
  ArrowRight, 
  AlertCircle,
  ShieldCheck,
  CheckCircle2,
  Loader2
} from "lucide-react";
import { login, sendOtp, verifyVendorOtp, isVendorAuthenticated } from "@/lib/auth";
import { LanguageSelector, TopLanguageBar } from "@/components/ui/LanguageSelector";
import { useLanguage } from "@/context/LanguageContext";

function LoginContent() {
  const router = useRouter();
  const { t } = useLanguage();

  const [authMethod, setAuthMethod] = useState("PHONE"); // "PHONE" | "EMAIL"

  // Phone OTP state
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [devOtp, setDevOtp] = useState("");
  const [otpCountdown, setOtpCountdown] = useState(0);

  // Mobile & Password state
  const [loginPhone, setLoginPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [successNotice, setSuccessNotice] = useState("");

  // Countdown timer
  useEffect(() => {
    let timer;
    if (otpCountdown > 0) {
      timer = setTimeout(() => setOtpCountdown((c) => c - 1), 1000);
    }
    return () => clearTimeout(timer);
  }, [otpCountdown]);

  // If already logged in, redirect directly to vendor dashboard
  useEffect(() => {
    if (isVendorAuthenticated()) {
      const params = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
      const redirectParam = params?.get("redirect");
      const safeRedirect = redirectParam && redirectParam.startsWith("/vendor") ? redirectParam : "/vendor/dashboard";
      router.replace(safeRedirect);
    }
  }, [router]);

  // Handle Phone Send OTP
  const handleSendOtp = async (e) => {
    e?.preventDefault();
    setError("");
    setSuccessNotice("");

    const clean = phone.replace(/[^0-9]/g, "");
    if (clean.length < 10) {
      setError("Please enter a valid 10-digit mobile phone number.");
      return;
    }

    setLoading(true);
    const res = await sendOtp(clean, { purpose: "LOGIN", role: "FLEET" });
    setLoading(false);

    if (res.success) {
      setOtpSent(true);
      setOtpCountdown(60);
      if (res.devOtp) {
        setDevOtp(res.devOtp);
        setOtp(res.devOtp);
      }
      setSuccessNotice("Verification code sent to +91 " + clean);
    } else {
      setError(res.error || "Unable to send verification code.");
    }
  };

  // Handle Phone Verify OTP
  const handleVerifyOtp = async (e) => {
    e?.preventDefault();
    setError("");
    setSuccessNotice("");

    if (!otp || otp.trim().length !== 6) {
      setError("Please enter the 6-digit verification code.");
      return;
    }

    setLoading(true);
    const res = await verifyVendorOtp({
      phone,
      otp: otp.trim(),
      purpose: "LOGIN",
    });
    setLoading(false);

    if (res.success) {
      if (res.user?.role === "DRIVER") {
        router.push(res.redirectUrl || "/driver/dashboard");
        return;
      }
      const params = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
      const redirectParam = params?.get("redirect");
      const safeRedirect = redirectParam && redirectParam.startsWith("/vendor") ? redirectParam : "/vendor/dashboard";
      router.push(safeRedirect);
    } else {
      setError(res.error || "Verification failed. Please check the code.");
    }
  };

  // Handle Mobile Number & Password Login
  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const cleanDigits = loginPhone.replace(/[^0-9]/g, "");

    if (!cleanDigits) {
      setError("Please enter your registered 10-digit mobile number.");
      return;
    }

    if (cleanDigits.length < 10) {
      setError("Please enter a valid 10-digit mobile number.");
      return;
    }

    if (!password || password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setLoading(true);

    try {
      const identifier = cleanDigits.slice(-10);
      const result = await login(identifier, password);

      if (result.success) {
        if (result.user?.role === "DRIVER") {
          router.push(result.redirectUrl || "/driver/dashboard");
          return;
        }
        const params = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
        const redirectParam = params?.get("redirect");
        const safeRedirect =
          redirectParam && redirectParam.startsWith("/vendor")
            ? redirectParam
            : (result.redirectUrl || "/vendor/dashboard");
        router.push(safeRedirect);
      } else {
        setError(result.error || "Authentication failed. Please verify your credentials.");
        setLoading(false);
      }
    } catch (err) {
      setError(err.message || "An unexpected error occurred. Please try again.");
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen min-h-dvh relative flex flex-col justify-between bg-slate-950 text-white selection:bg-amber-500 selection:text-slate-950 overflow-x-hidden">
      
      {/* Ambient background glows */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[540px] h-[540px] bg-amber-500/10 rounded-full blur-[130px] pointer-events-none" />
      <div className="absolute inset-0 bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:24px_24px] opacity-25 pointer-events-none" />

      {/* Top Language Navigation Bar matching Vendor Slate Theme */}
      <TopLanguageBar theme="slate" />

      {/* Main Navigation Header */}
      <header className="w-full max-w-6xl mx-auto px-3 sm:px-6 py-2.5 sm:py-5 flex items-center justify-between gap-2 sm:gap-3 relative z-50">
        <Link href="/login" className="flex items-center gap-2 sm:gap-2.5 group shrink-0 min-w-0">
          <img
            src="/images/brand-logo.png"
            alt="Grab Rentals"
            className="h-8 sm:h-10 w-auto object-contain drop-shadow-md group-hover:scale-105 transition-transform shrink-0"
          />
          <span className="hidden sm:inline-block font-black text-xs sm:text-sm tracking-wider uppercase text-amber-400 whitespace-nowrap notranslate" translate="no">
            {t("portal_brand") || "Partner Portal"}
          </span>
        </Link>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {/* WhatsApp & Phone Helpline Buttons */}
          <div className="flex items-center gap-1.5 sm:gap-2 bg-slate-900/90 border border-slate-800 hover:border-slate-700 px-2 sm:px-2.5 py-1.5 rounded-full transition-all shadow-xs shrink-0">
            <a
              href="https://wa.me/919071100200?text=Hi,%20I%20have%20an%20enquiry%20regarding%20Grab%20Rentals%20Fleet%20Partner."
              target="_blank"
              rel="noopener noreferrer"
              title="Chat on WhatsApp (+91 9071 100 200)"
              className="w-6 h-6 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white flex items-center justify-center transition-all hover:scale-105 shrink-0"
            >
              <svg className="w-3.5 h-3.5 fill-white" viewBox="0 0 24 24">
                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
              </svg>
            </a>
            <a
              href="tel:+919071100200"
              title="Call Fleet Desk (+91 9071 100 200)"
              className="w-6 h-6 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center justify-center transition-all hover:scale-105 shrink-0"
            >
              <Phone className="w-3 h-3" />
            </a>
            <a
              href="tel:+919071100200"
              className="font-bold text-xs text-slate-200 hover:text-amber-400 transition-colors tracking-tight hidden md:inline whitespace-nowrap"
            >
              9071 100 200
            </a>
          </div>

          <Link
            href="/register"
            className="text-xs font-bold text-amber-400 hover:text-amber-300 transition-colors px-2.5 sm:px-3 py-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 whitespace-nowrap shrink-0"
          >
            <span className="sm:hidden">{t("partner_register_short") || "Register"}</span>
            <span className="hidden sm:inline">{t("become_partner")}</span>
          </Link>
          <a
            href="https://grabrentals.in/"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden sm:flex text-xs font-medium text-slate-400 hover:text-amber-400 transition-colors items-center gap-1.5 px-3 py-1.5 rounded-lg hover:bg-slate-900/60 border border-transparent hover:border-slate-800 whitespace-nowrap"
          >
            <span>{t("customer_app")}</span>
            <span className="text-[10px]">↗</span>
          </a>
        </div>
      </header>

      {/* Centered Sign-In Card */}
      <main className="flex-1 flex items-center justify-center px-3 sm:px-4 py-3 sm:py-8 relative z-10 w-full">
        <div className="w-full max-w-[420px] bg-slate-900/90 backdrop-blur-xl border border-slate-800 rounded-2xl sm:rounded-3xl p-4 sm:p-9 shadow-2xl shadow-black/70 space-y-4 sm:space-y-6">
          
          {/* Header */}
          <div className="space-y-1 sm:space-y-2 text-center">
            <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-amber-500/10 border border-amber-500/25 text-amber-400 mx-auto flex items-center justify-center shadow-inner">
              <ShieldCheck className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <h1 className="text-base sm:text-2xl font-black text-white tracking-tight">
              {t("sign_in_title")}
            </h1>
            <p className="text-[11px] sm:text-xs text-slate-400 max-w-xs mx-auto leading-relaxed">
              {t("sign_in_subtitle")}
            </p>
          </div>

          {/* Sign-in Method Tabs */}
          <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-950 border border-slate-800 text-[11px] sm:text-xs font-bold notranslate" translate="no">
            <button
              type="button"
              onClick={() => {
                setAuthMethod("PHONE");
                setError("");
              }}
              className={`py-2 px-1 rounded-lg transition-all flex items-center justify-center gap-1 sm:gap-1.5 cursor-pointer text-center ${
                authMethod === "PHONE"
                  ? "bg-amber-500 text-slate-950 shadow-sm font-extrabold"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Phone className="w-3.5 h-3.5 shrink-0" />
              <span className="whitespace-nowrap">{t("mobile_tab")}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMethod("EMAIL");
                setError("");
              }}
              className={`py-2 px-1 rounded-lg transition-all flex items-center justify-center gap-1 sm:gap-1.5 cursor-pointer text-center ${
                authMethod === "EMAIL"
                  ? "bg-amber-500 text-slate-950 shadow-sm font-extrabold"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span className="whitespace-nowrap">{t("email_tab")}</span>
            </button>
          </div>

          {/* Error Alert */}
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-300 text-xs flex items-center gap-2.5 animate-in fade-in duration-150">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
              <span className="leading-snug">{error}</span>
            </div>
          )}

          {/* Success Alert */}
          {successNotice && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-xs flex items-center gap-2.5 animate-in fade-in duration-150">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
              <span className="leading-snug">{successNotice}</span>
            </div>
          )}

          {/* METHOD 1: PHONE NUMBER & OTP */}
          {authMethod === "PHONE" && (
            <div className="space-y-4 text-xs">
              {!otpSent ? (
                <form onSubmit={handleSendOtp} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="block font-bold text-slate-300 notranslate" translate="no">
                      {t("mobile_number")}
                    </label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500 notranslate" translate="no">
                        +91
                      </span>
                      <input
                        type="tel"
                        inputMode="numeric"
                        autoComplete="tel"
                        maxLength={10}
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value.replace(/[^0-9]/g, ""))}
                        placeholder="98765 43210"
                        className="w-full pl-14 pr-4 py-3 sm:py-2.5 bg-slate-950/80 border border-slate-800 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500 transition-all text-base sm:text-xs font-bold tracking-wider"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading || phone.length < 10}
                    className="w-full h-12 sm:h-11 py-2.5 px-4 rounded-xl text-xs font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-lg active:scale-[0.98] disabled:opacity-50 cursor-pointer bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 shadow-amber-500/25"
                  >
                    {loading ? (
                      <Loader2 className="w-4 h-4 animate-spin text-slate-950" />
                    ) : (
                      <>
                        <span className="notranslate" translate="no">{t("get_otp")}</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyOtp} className="space-y-4">
                  <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl flex items-center justify-between text-xs">
                    <div>
                      <span className="text-slate-400">Mobile: </span>
                      <strong className="text-white">+91 {phone}</strong>
                    </div>
                    <button
                      type="button"
                      onClick={() => setOtpSent(false)}
                      className="text-amber-400 font-bold hover:underline"
                    >
                      Change
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="font-bold text-slate-300 notranslate" translate="no">
                        {t("enter_otp")}
                      </label>
                      {devOtp && (
                        <span className="text-[10px] font-bold text-emerald-400 bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-800">
                          Code: {devOtp}
                        </span>
                      )}
                    </div>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      autoComplete="one-time-code"
                      maxLength={6}
                      required
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/[^0-9]/g, ""))}
                      placeholder="• • • • • •"
                      className="w-full text-center text-xl tracking-widest font-black py-3 sm:py-2.5 bg-slate-950/80 border border-slate-800 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500 transition-all"
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>{t("didnt_get_code")}</span>
                    {otpCountdown > 0 ? (
                      <span>Resend in {otpCountdown}s</span>
                    ) : (
                      <button
                        type="button"
                        onClick={handleSendOtp}
                        className="font-bold text-amber-400 hover:underline notranslate"
                        translate="no"
                      >
                        {t("resend")}
                      </button>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={loading || otp.length !== 6}
                    className="w-full h-12 sm:h-11 py-2.5 px-4 rounded-xl text-xs font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-lg active:scale-[0.98] disabled:opacity-50 cursor-pointer bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 shadow-amber-500/25"
                  >
                    {loading ? (
                      <Loader2 className="w-4 h-4 animate-spin text-slate-950" />
                    ) : (
                      <>
                        <span className="notranslate" translate="no">{t("verify_otp")}</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>
          )}

          {/* METHOD 2: MOBILE NUMBER & PASSWORD */}
          {authMethod === "EMAIL" && (
            <form onSubmit={handlePasswordSubmit} className="space-y-4 text-xs">
              <div className="space-y-1.5">
                <label className="block font-bold text-slate-300 notranslate" translate="no">
                  {t("vendor_email")}
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500 notranslate" translate="no">
                    +91
                  </span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel"
                    maxLength={10}
                    required
                    value={loginPhone}
                    onChange={(e) => setLoginPhone(e.target.value.replace(/[^0-9]/g, "").slice(0, 10))}
                    placeholder="98765 43210"
                    className="w-full pl-14 pr-4 py-3 sm:py-2.5 bg-slate-950/80 border border-slate-800 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500 transition-all text-base sm:text-xs font-bold tracking-wider"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-300 notranslate" translate="no">
                    {t("password_label")}
                  </label>
                  <Link
                    href="/reset-password"
                    className="text-[11px] text-amber-400 hover:text-amber-300 font-semibold cursor-pointer hover:underline"
                  >
                    {t("forgot_password")}
                  </Link>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full pl-10 pr-10 py-3 sm:py-2.5 bg-slate-950/80 border border-slate-800 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500 transition-all text-base sm:text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded border-slate-800 bg-slate-950 text-amber-500 focus:ring-amber-500"
                  />
                  <span className="text-slate-400 font-medium">{t("remember_session")}</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={loading || loginPhone.length < 10}
                className="w-full h-12 sm:h-11 py-2.5 px-4 rounded-xl text-xs font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-lg active:scale-[0.98] disabled:opacity-50 cursor-pointer bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 shadow-amber-500/25"
              >
                {loading ? (
                  <Loader2 className="w-5 h-5 animate-spin text-slate-950" />
                ) : (
                  <>
                    <span className="notranslate" translate="no">{t("use_password") || "Sign In"}</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          )}

          {/* Chauffeur / Driver Portal Link */}
          <div className="pt-2 text-center">
            <Link
              href="/driver/login"
              className="inline-block py-1 px-3 text-xs font-semibold text-slate-400 hover:text-amber-400 hover:bg-slate-800/40 rounded-lg transition-colors"
            >
              Login as driver
            </Link>
          </div>

          {/* Registration Link */}
          <div className="pt-1 text-center">
            <span className="text-slate-400 text-[11.5px]">
              {t("dont_have_account")}{" "}
              <Link
                href="/register"
                className="text-amber-400 hover:text-amber-300 font-bold hover:underline"
              >
                {t("register_fleet")}
              </Link>
            </span>
          </div>

        </div>
      </main>

      {/* Footer */}
      <footer className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-3 sm:py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-[10.5px] sm:text-[11px] text-slate-500 text-center relative z-10">
        <span>© {new Date().getFullYear()} Grab Rentals • Partner Fleet Network</span>
        <div className="flex items-center gap-3 text-slate-400">
          <Link href="/terms" className="hover:text-amber-400 hover:underline">
            Partner Terms & Conditions
          </Link>
          <span>•</span>
          <Link href="/terms#code-of-conduct" className="hover:text-amber-400 hover:underline">
            Chauffeur Conduct
          </Link>
        </div>
      </footer>

    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-950 flex items-center justify-center text-white text-xs">Loading portal...</div>}>
      <LoginContent />
    </Suspense>
  );
}
