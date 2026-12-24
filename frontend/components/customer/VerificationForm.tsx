"use client";

import { useEffect, useRef, useState } from "react";
import { Image as ImageIcon, ShieldCheck, Upload, X } from "lucide-react";

import { useLanguage } from "@/contexts/LanguageContext";
import { publicApi } from "@/lib/api/public";
import { ApiError } from "@/lib/api/client";
import type { PublicOrder } from "@/types";

interface VerificationFormProps {
  token: string;
  orderNumber?: string;
  defaultBank?: string;
  onSubmitted: (order: PublicOrder) => void;
  onCancel?: () => void;
}

export const BANK_OPTIONS = [
  { value: "telebirr", label: "Telebirr" },
  { value: "cbe", label: "CBE" },
  { value: "cbebirr", label: "CBE Birr" },
  { value: "mpesa", label: "M-Pesa" },
  { value: "boa", label: "Bank of Abyssinia (BOA)" },
  { value: "dashen", label: "Dashen Bank" },
  { value: "awash", label: "Awash Bank" },
  { value: "siinqee", label: "Siinqee Bank" },
  { value: "kaafiebirr", label: "Kaafi Birr" },
  { value: "coopayebirr", label: "Coopay Birr" },
] as const;

const BANK_HINTS: Record<string, { en: string; am: string; om: string; placeholder: string }> = {
  telebirr: {
    en: "Use the transaction number from your Telebirr confirmation SMS (letters and digits).",
    am: "ከቴሌብር ማረጋገጫ SMSዎ የግብይት ቁጥሩን ይጠቀሙ (ፊደሎችና ቁጥሮች)።",
    om: "Lakkoofsa daldalaa SMS mirkaneessaa Telebirr kee irraa fayyadami (qubee fi lakkoofsa).",
    placeholder: "e.g. TB1234567890",
  },
  cbe: {
    en: "Use the FT / transaction reference printed on your CBE receipt or SMS.",
    am: "በCBE ደረሰኝ ወይም SMS ላይ ያለውን የFT / ግብይት ማጣቀሻ ይጠቀሙ።",
    om: "Malaqa FT / daldalaa waraqaa qabaa CBE yookaan SMS irraa barreeffame fayyadami.",
    placeholder: "e.g. FT241234ABCD",
  },
  cbebirr: {
    en: "Use the transaction number from your CBE Birr SMS.",
    am: "ከCBE Birr SMSዎ የግብይት ቁጥሩን ይጠቀሙ።",
    om: "Lakkoofsa daldalaa SMS CBE Birr kee irraa fayyadami.",
    placeholder: "e.g. 1234567890",
  },
  mpesa: {
    en: "Use the M-Pesa transaction code from your confirmation SMS.",
    am: "ከማረጋገጫ SMSዎ የM-Pesa የግብይት ኮድ ይጠቀሙ።",
    om: "Koodii daldalaa M-Pesa SMS mirkaneessaa kee irraa fayyadami.",
    placeholder: "e.g. QK12ABC34D",
  },
  boa: {
    en: "Use the transaction reference from your BOA receipt or SMS.",
    am: "ከBOA ደረሰኝ ወይም SMS የግብይት ማጣቀሻውን ይጠቀሙ።",
    om: "Malaqa daldalaa waraqaa qabaa BOA yookaan SMS irraa fayyadami.",
    placeholder: "e.g. FT24XXXXXX",
  },
  dashen: {
    en: "Use the transaction reference from your Dashen Bank receipt or SMS.",
    am: "ከዳሽን ባንክ ደረሰኝ ወይም SMS የግብይት ማጣቀሻውን ይጠቀሙ።",
    om: "Malaqa daldalaa waraqaa qabaa Banki Dashen yookaan SMS irraa fayyadami.",
    placeholder: "e.g. FT24XXXXXX",
  },
  awash: {
    en: "Use the transaction reference from your Awash Bank receipt or SMS.",
    am: "ከአዋሽ ባንክ ደረሰኝ ወይም SMS የግብይት ማጣቀሻውን ይጠቀሙ።",
    om: "Malaqa daldalaa waraqaa qabaa Banki Awash yookaan SMS irraa fayyadami.",
    placeholder: "e.g. FT24XXXXXX",
  },
  siinqee: {
    en: "Use the transaction reference from your Siinqee Bank receipt or SMS.",
    am: "ከሲንቄ ባንክ ደረሰኝ ወይም SMS የግብይት ማጣቀሻውን ይጠቀሙ።",
    om: "Malaqa daldalaa waraqaa qabaa Banki Siinqee yookaan SMS irraa fayyadami.",
    placeholder: "e.g. FT24XXXXXX",
  },
  kaafiebirr: {
    en: "Use the transaction number from your Kaafi Birr SMS.",
    am: "ከካፊ ብር SMSዎ የግብይት ቁጥሩን ይጠቀሙ።",
    om: "Lakkoofsa daldalaa SMS Kaafi Birr kee irraa fayyadami.",
    placeholder: "e.g. 1234567890",
  },
  coopayebirr: {
    en: "Use the transaction number from your Coopay Birr SMS.",
    am: "ከኩፓይ ብር SMSዎ የግብይት ቁጥሩን ይጠቀሙ።",
    om: "Lakkoofsa daldalaa SMS Coopay Birr kee irraa fayyadami.",
    placeholder: "e.g. 1234567890",
  },
};

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_FILE_BYTES = 8 * 1024 * 1024;

const normalizeReference = (raw: string) =>
  raw.toUpperCase().replace(/[^A-Z0-9]/g, "");

export default function VerificationForm({
  token,
  orderNumber,
  defaultBank = "telebirr",
  onSubmitted,
  onCancel,
}: VerificationFormProps) {
  const { t } = useLanguage();

  const [bank, setBank] = useState(
    BANK_OPTIONS.some((option) => option.value === defaultBank)
      ? defaultBank
      : "telebirr",
  );
  const [reference, setReference] = useState("");
  const [phone, setPhone] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewUrlRef = useRef<string | null>(null);

  const normalized = normalizeReference(reference);
  const referenceValid = normalized.length >= 4 && normalized.length <= 64;
  const hint = BANK_HINTS[bank] ?? BANK_HINTS.telebirr;

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  const replacePreview = (next: File | null) => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    if (next) {
      const url = URL.createObjectURL(next);
      previewUrlRef.current = url;
      setPreviewUrl(url);
    } else {
      setPreviewUrl(null);
    }
  };

  const handleFileChange = (next: File | null) => {
    setError(null);
    if (!next) {
      setFile(null);
      replacePreview(null);
      return;
    }
    if (!ALLOWED_TYPES.includes(next.type)) {
      setError(
        t("Screenshot must be a JPG, PNG or WEBP image.", "ስክሪንሾቱ በJPG፣ PNG ወይም WEBP ምስል መሆን አለበት።", "Screen shotni suuraa JPG, PNG ykn WEBP ta'uu qaba."),
      );
      return;
    }
    if (next.size > MAX_FILE_BYTES) {
      setError(
        t("Screenshot must be 8 MB or smaller.", "ስክሪንሾቱ ከ8 MB መበለጥ የለበትም።", "Screen shotni 8 MB ykn isaa gadi ta'uu qaba."),
      );
      return;
    }
    setFile(next);
    replacePreview(next);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setTouched(true);
    setError(null);
    if (!referenceValid) return;

    setSubmitting(true);
    try {
      const updated = await publicApi.submitPayment(token, {
        bank,
        reference: reference.trim(),
        phone: phone.trim() || undefined,
        screenshot: file,
      });
      onSubmitted(updated);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : t("Could not submit your payment reference. Please try again.", "የክፍያ ማጣቀሻዎን ማስገባት አልተቻለም። እባክዎ እንደገና ይሞክሩ።", "Wabii kaffaltii kee galchuu hin dandeenye. Maaloo irra deebi'ii yaali."),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="space-y-4 rounded-3xl border border-outline-variant bg-surface-container-low p-5 font-sans shadow-sm sm:p-6">
      <div className="space-y-1">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-primary">
          <ShieldCheck className="h-3.5 w-3.5" />
          {t("Verify your payment", "ክፍያዎን ያረጋግጡ", "Kaffaltii Kee Mirkaneessi")}
        </span>
        <h2 className="text-base font-black text-on-surface">
          {t("Submit transaction reference", "የግብይት ማጣቀሻ ያስገቡ", "Wabii Daldalaa Galchi")}
        </h2>
        <p className="text-xs leading-relaxed text-on-surface-muted">
          {t("We check your receipt automatically with Verify.ET. If automatic verification is unavailable, the branch will review it manually.", "ደረሰኝዎን በVerify.ET በራስ-ሰር እናረጋግጣለን። አስተማማኝ ማረጋገጫ ካልተቻለ ቅርንጫፉ በእጅ ይመረምራል።", "Nagahee kee Verify.ETn ofumaan mirkaneessina. Mirkaneessi ofumaa yoo hin argamne dameen harkaan ni gamaggama.")}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="payment-bank"
              className="mb-1 block text-[11px] font-bold text-on-surface"
            >
              {t("Bank or wallet", "ባንክ ወይም ዋሌት", "Baankii ykn wallet")}
            </label>
            <select
              id="payment-bank"
              value={bank}
              onChange={(event) => {
                setBank(event.target.value);
                setError(null);
              }}
              className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2.5 text-xs font-semibold text-on-surface focus:border-primary focus:outline-none"
            >
              {BANK_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="payment-phone"
              className="mb-1 block text-[11px] font-bold text-on-surface"
            >
              {t("Phone used to pay (optional)", "ለክፍያ የተጠቀሙበት ስልክ (አማራጭ)", "Bilbila kaffaltiif fayyadame (filannoo)")}
            </label>
            <input
              id="payment-phone"
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="09xx xxx xxx"
              className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2.5 text-xs text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="payment-reference"
            className="mb-1 block text-[11px] font-bold text-on-surface"
          >
            {t("Transaction reference", "የግብይት ማጣቀሻ", "Wabii Daldalaa")}
          </label>
          <input
            id="payment-reference"
            type="text"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={120}
            value={reference}
            onChange={(event) => {
              setReference(event.target.value);
              setError(null);
            }}
            onBlur={() => setTouched(true)}
            placeholder={hint.placeholder}
            aria-invalid={touched && !referenceValid}
            aria-describedby="payment-reference-hint"
            className={`w-full rounded-xl border bg-surface-container-lowest px-3 py-2.5 font-mono text-sm font-semibold text-on-surface focus:outline-none ${
              touched && !referenceValid
                ? "border-rose-400 focus:border-rose-500"
                : "border-outline-variant/60 focus:border-primary"
            }`}
          />
          <p
            id="payment-reference-hint"
            className="mt-1 text-[10px] leading-relaxed text-on-surface-faint"
          >
            {t(hint.en, hint.am, hint.om)}
          </p>
          {touched && !referenceValid && (
            <p className="mt-1 text-[10px] font-semibold text-rose-600">
              {t("Enter 4–64 letters or digits from your receipt.", "ከደረሰኝዎ 4–64 ፊደሎች ወይም ቁጥሮች ያስገቡ።", "Nagahee kee irraa qubee ykn lakkoofsa 4–64 galchi.")}
            </p>
          )}
          {reference && reference !== normalized && normalized.length >= 4 && (
            <p className="mt-1 text-[10px] text-on-surface-faint">
              {t("We will check", "የምናረጋግጠው", "Ni Mirkaneessina")}:{" "}
              <span className="font-mono font-bold text-on-surface-muted">
                {normalized}
              </span>
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="payment-screenshot"
            className="mb-1 block text-[11px] font-bold text-on-surface"
          >
            {t("Receipt screenshot (optional)", "የደረሰኝ ስክሪንሾት (አማራጭ)", "Screen shot nagahee (filannoo)")}
          </label>
          <input
            ref={fileInputRef}
            id="payment-screenshot"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={(event) => {
              const next = event.target.files?.[0] ?? null;
              handleFileChange(next);
              event.target.value = "";
            }}
          />
          {!file ? (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-outline-variant/70 bg-surface-container-lowest px-4 py-3 text-xs font-semibold text-on-surface-muted transition-colors hover:border-primary/50 hover:text-primary"
            >
              <Upload className="h-4 w-4" />
              {t("Upload confirmation SMS screenshot", "የማረጋገጫ SMS ስክሪንሾት ይስቀሉ", "Screen shot SMS mirkaneessaa fe'i")}
            </button>
          ) : (
            <div className="flex items-center gap-3 rounded-xl border border-outline-variant/60 bg-surface-container-lowest p-2.5">
              {previewUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewUrl}
                  alt={t("Receipt preview", "የደረሰኝ ቅድመ እይታ", "Dur-ilaalcha nagahee")}
                  className="h-14 w-14 shrink-0 rounded-lg object-cover"
                />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-surface-container">
                  <ImageIcon className="h-5 w-5 text-on-surface-muted" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-on-surface">
                  {file.name}
                </p>
                <p className="text-[10px] text-on-surface-faint">
                  {(file.size / 1024).toFixed(0)} KB
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFile(null);
                  replacePreview(null);
                }}
                aria-label={t("Remove screenshot", "ስክሪንሾቱን አስወግድ", "Screen shot haqi")}
                className="rounded-lg p-1.5 text-on-surface-muted hover:bg-surface-container hover:text-rose-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
          <p className="mt-1 text-[10px] leading-relaxed text-on-surface-faint">
            {t("JPG, PNG or WEBP up to 8 MB. A screenshot helps review but is not proof by itself — the transaction reference is required.", "JPG፣ PNG ወይም WEBP እስከ 8 MB። ስክሪንሾት ለመመርመር ይረዳል ግን ብቻውን ማስረጃ አይደለም — የግብይት ማጣቀሻ ያስፈልጋል።", "JPG, PNG ykn WEBP hanga 8 MB. Screen shot gamaggamaaf ni gargaara garuu kophaa ragaa miti — wabiin daldalaa barbaachisa.")}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700"
          >
            {error}
          </div>
        )}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          {onCancel ? (
            <button
              type="button"
              onClick={onCancel}
              disabled={submitting}
              className="rounded-xl px-3 py-2 text-xs font-semibold text-on-surface-muted hover:text-on-surface disabled:opacity-50"
            >
              {t("Back to instructions", "ወደ መመሪያዎች ተመለስ", "Gara qajeelfamaa deebi'i")}
            </button>
          ) : (
            <span />
          )}
          <button
            type="submit"
            disabled={submitting || !referenceValid}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-on-primary shadow-sm transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting
              ? t("Checking your payment…", "ክፍያዎን በመመርመር ላይ…", "Kaffaltii kee mirkaneessaa jira…")
              : t("Verify payment", "ክፍያ አረጋግጥ", "Kaffaltii Mirkaneessi")}
          </button>
        </div>
        {orderNumber && (
          <p className="text-center text-[10px] text-on-surface-faint">
            {t("Order", "ትዕዛዝ", "Ajaja")} #{orderNumber}
          </p>
        )}
      </form>
    </section>
  );
}
