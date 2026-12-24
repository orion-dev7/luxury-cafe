"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Coffee,
  Eye,
  EyeOff,
  Info,
  Lock,
  Mail,
} from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { adminApi } from "@/lib/api/admin";
import { ApiError } from "@/lib/api/client";
import Button from "@/components/shared/Button";
import LanguageSwitcher from "@/components/shared/LanguageSwitcher";

export default function AdminLoginPage() {
  const router = useRouter();
  const { t } = useLanguage();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await adminApi.login({ email, password });
      localStorage.setItem("admin_token", res.token);
      router.push("/admin");
    } catch (err: unknown) {
      console.error("Admin sign-in failed", err);
      if (err instanceof ApiError) {
        if (err.status === 401 || err.status === 400) {
          setError(
            t(
              "Invalid email or password. Check your details and try again.",
              "የኢሜይል ወይም የይለፍ ቃል ስህተት። መረጃዎን ያረጋግጡ እና እንደገና ይሞክሩ።",
              "Imeeliin ykn jechi darbii dogoggora. Odeeffannoo keessan mirkaneessaa irra deebi'ii yaalaa.",
            ),
          );
        } else if (err.status === 429) {
          setError(
            t(
              "Too many sign-in attempts. Please wait a moment and try again.",
              "በጣም ብዙ የመግቢያ ሙከራዎች። እባክዎ ትንሽ ቆይተው እንደገና ይሞክሩ።",
              "Yaalii seensaa baay'ee. Maaloo daqiiqaa muraasa booda irra deebi'ii yaali.",
            ),
          );
        } else {
          setError(
            t(
              "The server could not sign you in right now. Please try again.",
              "አገልጋዩ አሁን ሊያስገባዎት አልቻለም። እባክዎ እንደገና ይሞክሩ።",
              "Sarvarichi yeroo ammaa isin seensuu hin dandeenye. Maaloo irra deebi'ii yaali.",
            ),
          );
        }
      } else {
        setError(
          t(
            "Could not reach the server. Check your connection and try again.",
            "አገልጋዩን ማግኘት አልተቻለም። ግንኙነትዎን ያረጋግጡ እና እንደገና ይሞክሩ።",
            "Sarvara bira ga'uun hin dandeenye. Wal qunnamtii keessan mirkaneessaa irra deebi'ii yaalaa.",
          ),
        );
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen flex">
      {/* Left — branding panel */}
      <div className="hidden lg:flex lg:w-1/2 bg-primary relative overflow-hidden flex-col justify-between p-12">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-0 left-0 w-96 h-96 bg-surface-container-lowest rounded-full -translate-x-1/2 -translate-y-1/2" />
          <div className="absolute bottom-0 right-0 w-[500px] h-[500px] bg-surface-container-lowest rounded-full translate-x-1/3 translate-y-1/3" />
        </div>

        <div className="relative z-10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-surface-container-lowest/20 rounded-xl flex items-center justify-center">
              <Coffee className="w-5 h-5 text-on-primary" aria-hidden="true" />
            </div>
            <span className="text-on-primary font-bold text-lg">
              {t("Luxury Café", "ላክሸሪ ካፌ", "Luxury Café")}
            </span>
          </div>
        </div>

        <div className="relative z-10">
          <h1 className="text-4xl font-display font-semibold text-on-primary leading-tight">
            {t(
              "Run every branch from one place.",
              "ሁሉንም ቅርንጫፎች ከአንድ ቦታ ያስተዳድሩ።",
              "Dameewwan hunda bakka tokkootti bulchi.",
            )}
          </h1>
          <p className="text-on-primary/75 mt-4 text-base max-w-md">
            {t(
              "Payments, orders, menus and reports for your café — all verified before an order ever reaches the kitchen.",
              "ለካፌዎ ክፍያዎች፣ ትዕዛዞች፣ ምናሌዎች እና ሪፖርቶች — ትዕዛዝ ወደ ኩሽና ከመድረሱ በፊት ሁሉም የተረጋገጡ ናቸው።",
              "Kaffaltiiwwan, ajajawwan, menyuuwwan fi gabaasawwan kaafee keessaniif — ajajni kushinaa gahuun dura hundi mirkanaa'eera.",
            )}
          </p>
        </div>

        <div className="relative z-10 text-on-primary/60 text-xs">
          &copy; {new Date().getFullYear()}{" "}
          {t("Luxury Café", "ላክሸሪ ካፌ", "Luxury Café")}
        </div>
      </div>

      {/* Right — login form */}
      <div className="flex-1 flex items-center justify-center p-6 bg-surface">
        <div className="absolute right-4 top-4">
          <LanguageSwitcher variant="admin" />
        </div>
        <div className="w-full max-w-sm">
          {/* Mobile logo */}
          <div className="lg:hidden flex items-center gap-3 mb-8 justify-center">
            <div className="w-10 h-10 bg-primary rounded-xl flex items-center justify-center">
              <Coffee className="w-5 h-5 text-on-primary" aria-hidden="true" />
            </div>
            <span className="text-on-surface font-bold text-lg">
              {t("Luxury Café", "ላክሸሪ ካፌ", "Luxury Café")}
            </span>
          </div>

          <div className="text-center lg:text-left mb-8">
            <h2 className="text-2xl font-display font-semibold text-on-surface">
              {t("Welcome back", "እንኳን በደህና ተመለሱ", "Baga deebitan")}
            </h2>
            <p className="text-sm text-on-surface-muted mt-1">
              {t(
                "Sign in to your admin account",
                "ወደ የአስተዳደር መለያዎ ይግቡ",
                "Gara akaawuntii bulchiinsaa keessanii seenaa",
              )}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2 rounded-xl border border-danger/20 bg-danger-container p-3 text-sm text-on-danger-container"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="email"
                className="block text-sm font-medium text-on-surface mb-1.5"
              >
                {t("Email", "ኢሜይል", "Imeeylii")}
              </label>
              <div className="relative">
                <Mail
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-faint"
                  aria-hidden="true"
                />
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  autoFocus
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="owner@luxurycafe.et"
                  className="min-h-11 w-full rounded-xl border bg-surface-container-lowest py-2.5 pl-10 pr-4 border-outline-variant/50 text-sm text-on-surface transition-all placeholder:text-on-surface-faint focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-sm font-medium text-on-surface mb-1.5"
              >
                {t("Password", "የይለፍ ቃል", "Jecha Darbii")}
              </label>
              <div className="relative">
                <Lock
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-faint"
                  aria-hidden="true"
                />
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t(
                    "Enter your password",
                    "የይለፍ ቃልዎን ያስገቡ",
                    "Jecha darbii keessan galchaa",
                  )}
                  className="min-h-11 w-full rounded-xl border border-outline-variant/50 bg-surface-container-lowest py-2.5 pl-10 pr-12 text-sm text-on-surface transition-all placeholder:text-on-surface-faint focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl text-on-surface-faint transition-colors hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                  aria-label={
                    showPassword
                      ? t("Hide password", "የይለፍ ቃል ደብቅ", "Jecha darbii dhoksi")
                      : t("Show password", "የይለፍ ቃል አሳይ", "Jecha darbii agarsiisi")
                  }
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              loading={loading}
              disabled={loading}
              className="mt-2 w-full"
              size="lg"
            >
              {t("Sign In", "ግባ", "Seeni")}
            </Button>
          </form>

          <div className="mt-6 flex items-start gap-2.5 rounded-xl border border-outline-variant/50 bg-surface-container-lowest px-3.5 py-3 text-xs leading-relaxed text-on-surface-muted">
            <Info
              className="mt-0.5 h-4 w-4 shrink-0 text-primary"
              aria-hidden="true"
            />
            <p>
              {t(
                "Forgot your password? Ask the café owner or platform administrator to reset your admin credentials.",
                "የይለፍ ቃልዎን ከዘነጉ? የአስተዳደር መረጃዎን እንዲያስተካክሉ የካፌው ባለቤት ወይም የመድረኩ አስተዳዳሪ ያነጋግሩ።",
                "Jecha darbii keessan irraanfattee? Ragaa bulchiinsaa keessan akka sirreessan abbaa qabeenya kaafee ykn bulchaa waltajjii gaafadhaa.",
              )}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
