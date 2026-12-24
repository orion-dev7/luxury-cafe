"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Image as ImageIcon,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";

import { useLanguage } from "@/contexts/LanguageContext";
import { publicApi } from "@/lib/api/public";
import { ApiError } from "@/lib/api/client";
import type { PaymentAccount, PublicOrder } from "@/types";
import { formatPhoneInput } from "@/lib/checkout";
import {
  bankOptionsForAccounts,
  defaultVerificationBank,
  isValidPaymentReference,
  normalizePaymentReference,
} from "@/lib/payment";
import Button from "@/components/shared/Button";

interface VerificationFormProps {
  token: string;
  orderNumber?: string;
  defaultBank?: string;
  /** Branch receiving accounts — filters the bank list to configured providers. */
  accounts?: PaymentAccount[];
  /** When the branch asked for new proof, show its note above the form. */
  proofRequestNote?: string;
  resubmitting?: boolean;
  onSubmitted: (order: PublicOrder) => void;
  onCancel?: () => void;
}

const BANK_HINTS: Record<
  string,
  { en: string; am: string; om: string; placeholder: string }
> = {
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

export default function VerificationForm({
  token,
  orderNumber,
  defaultBank = "telebirr",
  accounts,
  proofRequestNote,
  resubmitting = false,
  onSubmitted,
  onCancel,
}: VerificationFormProps) {
  const { t } = useLanguage();

  const bankOptions = useMemo(() => bankOptionsForAccounts(accounts), [accounts]);
  const [selectedBank, setSelectedBank] = useState(() => {
    if (defaultBank && bankOptions.some((option) => option.value === defaultBank)) {
      return defaultBank;
    }
    return defaultVerificationBank(accounts, defaultBank);
  });
  const bank = bankOptions.some((option) => option.value === selectedBank)
    ? selectedBank
    : defaultVerificationBank(accounts, defaultBank);

  const [reference, setReference] = useState("");
  const [phone, setPhone] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const referenceInputRef = useRef<HTMLInputElement>(null);
  const previewUrlRef = useRef<string | null>(null);

  const normalized = normalizePaymentReference(reference);
  const referenceValid = isValidPaymentReference(reference);
  const hint = BANK_HINTS[bank] ?? BANK_HINTS.telebirr;
  const showReferenceError = touched && !referenceValid;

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
    setSubmitError(null);
    setFileError(null);
    if (!next) {
      setFile(null);
      replacePreview(null);
      return;
    }
    if (!ALLOWED_TYPES.includes(next.type)) {
      setFileError(
        t(
          "Screenshot must be a JPG, PNG or WEBP image.",
          "ስክሪንሾቱ በJPG፣ PNG ወይም WEBP ምስል መሆን አለበት።",
          "Screen shotni suuraa JPG, PNG ykn WEBP ta'uu qaba.",
        ),
      );
      replacePreview(null);
      setFile(null);
      return;
    }
    if (next.size > MAX_FILE_BYTES) {
      setFileError(
        t(
          "Screenshot must be 8 MB or smaller.",
          "ስክሪንሾቱ ከ8 MB መበለጥ የለበትም።",
          "Screen shotni 8 MB ykn isaa gadi ta'uu qaba.",
        ),
      );
      replacePreview(null);
      setFile(null);
      return;
    }
    setFile(next);
    replacePreview(next);
  };

  const paymentErrorText = (err: unknown): string => {
    if (err instanceof ApiError) {
      switch (err.code) {
        case "DUPLICATE_REFERENCE":
          return t(
            "This transaction reference was already submitted. Check your receipt and enter a different reference.",
            "ይህ የግብይት ማጣቀሻ ቀድሞ ተልኳል። ደረሰኝዎን ያረጋግጡና ሌላ ማጣቀሻ ያስገቡ።",
            "Wabiin daldalaa kun duraan ergameera. Nagahee kee ilaaliitii wabii biraa galchi.",
          );
        case "PAYMENT_IN_PROGRESS":
          return t(
            "A payment reference is already being verified for this order. Please wait — this page updates automatically.",
            "ለዚህ ትዕዛዝ የክፍያ ማጣቀሻ በመረጋገጥ ላይ ነው። እባክዎ ይጠብቁ — ይህ ገጽ በራሱ ይታደሳል።",
            "Ajaja kanaaf wabiin kaffaltii mirkanaa'aa jira. Maaloo eegi — fuulli kun ofumaan haaroma.",
          );
        case "PAYMENT_UNDER_REVIEW":
          return t(
            "Your payment is already waiting for branch review. We will update this page once it is reviewed.",
            "ክፍያዎ ቀድሞ በቅርንጫፍ መመርመር እየተጠበቀ ነው። ሲጠናቀቅ ይህን ገጽ እናዘምናለን።",
            "Kaffaltiin kee duraan gamaggama dameetiif eegaa jira. Yeroo gamaggamu fuula kana haaromsina.",
          );
        case "ALREADY_PAID":
          return t(
            "This order has already been paid.",
            "ይህ ትዕዛዝ ቀድሞ ተከፍሏል።",
            "Ajajni kun duraan kaffalameera.",
          );
        case "ORDER_EXPIRED":
        case "ORDER_NOT_PAYABLE":
          return t(
            "This order can no longer be paid online. Please place a new order from the menu.",
            "ይህ ትዕዛዝ ከእንግዲህ በመስመር ላይ ሊከፈል አይችልም። እባክዎ ከምናሌው አዲስ ትዕዛዝ ያስቀምጡ።",
            "Ajajni kun amma online kaffalamuu hin danda'u. Maaloo menyuu irraa ajaja haaraa kenni.",
          );
        case "INVALID_REFERENCE":
          return t(
            "Enter a valid transaction reference (4–64 letters or digits).",
            "ትክክለኛ የግብይት ማጣቀሻ ያስገቡ (4–64 ፊደሎች ወይም ቁጥሮች)።",
            "Wabii daldalaa sirrii galchi (qubee ykn lakkoofsa 4–64).",
          );
        case "INVALID_BANK":
          return t(
            "Choose the bank or wallet you used to pay.",
            "ለክፍያ የተጠቀሙበትን ባንክ ወይም ዋሌት ይምረጡ።",
            "Baankii ykn wallet kaffaltiif fayyadame filadhi.",
          );
        default:
          return err.message;
      }
    }
    return t(
      "Could not submit your payment reference. Please try again.",
      "የክፍያ ማጣቀሻዎን ማስገባት አልተቻለም። እባክዎ እንደገና ይሞክሩ።",
      "Wabii kaffaltii kee galchuu hin dandeenye. Maaloo irra deebi'ii yaali.",
    );
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setTouched(true);
    setSubmitError(null);
    if (!referenceValid) {
      referenceInputRef.current?.focus();
      return;
    }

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
      setSubmitError(paymentErrorText(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="space-y-4 rounded-2xl border border-outline-variant/70 bg-surface-container-lowest p-5 font-sans shadow-xs sm:p-6">
      <div className="space-y-1.5">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          {t("Verify your payment", "ክፍያዎን ያረጋግጡ", "Kaffaltii Kee Mirkaneessi")}
        </span>
        <h2 className="font-display text-xl font-semibold text-on-surface">
          {resubmitting
            ? t(
                "Submit new payment proof",
                "አዲስ የክፍያ ማስረጃ ያስገቡ",
                "Ragaa kaffaltii haaraa galchi",
              )
            : t(
                "Submit transaction reference",
                "የግብይት ማጣቀሻ ያስገቡ",
                "Wabii Daldalaa Galchi",
              )}
        </h2>
        <p className="text-xs leading-relaxed text-on-surface-muted">
          {t(
            "We check your receipt automatically with Verify.ET. If automatic verification is unavailable, the branch will review it manually.",
            "ደረሰኝዎን በVerify.ET በራስ-ሰር እናረጋግጣለን። አስተማማኝ ማረጋገጫ ካልተቻለ ቅርንጫፉ በእጅ ይመረምራል።",
            "Nagahee kee Verify.ETn ofumaan mirkaneessina. Mirkaneessi ofumaa yoo hin argamne dameen harkaan ni gamaggama.",
          )}
        </p>
      </div>

      {(resubmitting || proofRequestNote) && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-warning/35 bg-warning-container p-3.5 text-xs text-on-warning-container"
        >
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0"
            aria-hidden="true"
          />
          <div className="space-y-1">
            <p className="font-bold">
              {t(
                "The branch asked for new proof",
                "ቅርንጫፉ አዲስ ማስረጃ ጠይቋል",
                "Dameen ragaa haaraa gaafateera",
              )}
            </p>
            {proofRequestNote && (
              <p className="leading-relaxed opacity-90">{proofRequestNote}</p>
            )}
            <p className="leading-relaxed opacity-80">
              {t(
                "Submit the correct transaction reference below (and a clear screenshot if you have one) for the same transfer. Do not send a second payment unless the branch asks you to.",
                "ለዚያው ዝውውር ትክክለኛውን የግብይት ማጣቀሻ ከዚህ በታች ያስገቡ (ካለዎት ግልጽ ስክሪንሾትም ያያይዙ)። ቅርንጫፉ ካልጠየቀዎት በስተቀር ሁለተኛ ክፍያ አይላኩ።",
                "Wabii daldalaa sirrii jalaa galchi (ykn suuraa ifa qabaatte dabaladhu) dabarsa sanaaf. Dameen yoo si hin gaafanne kaffaltii lammaffaa hin ergin.",
              )}
            </p>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="payment-bank"
              className="mb-1.5 block text-xs font-semibold text-on-surface"
            >
              {t("Bank or wallet", "ባንክ ወይም ዋሌት", "Baankii ykn wallet")}
            </label>
            <select
              id="payment-bank"
              value={bank}
              onChange={(event) => {
                setSelectedBank(event.target.value);
                setSubmitError(null);
              }}
              className="w-full rounded-xl border border-outline-variant/80 bg-surface-container-lowest px-3.5 py-3 text-sm font-semibold text-on-surface transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
            >
              {bankOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="payment-phone"
              className="mb-1.5 block text-xs font-semibold text-on-surface"
            >
              {t(
                "Phone used to pay (optional)",
                "ለክፍያ የተጠቀሙበት ስልክ (አማራጭ)",
                "Bilbila kaffaltiif fayyadame (filannoo)",
              )}
            </label>
            <input
              id="payment-phone"
              type="tel"
              inputMode="tel"
              maxLength={20}
              value={phone}
              onChange={(event) => setPhone(formatPhoneInput(event.target.value))}
              placeholder="0911 234 567"
              className="w-full rounded-xl border border-outline-variant/80 bg-surface-container-lowest px-3.5 py-3 text-sm text-on-surface placeholder:text-on-surface-faint transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="payment-reference"
            className="mb-1.5 block text-xs font-semibold text-on-surface"
          >
            {t("Transaction reference", "የግብይት ማጣቀሻ", "Wabii Daldalaa")}
            <span className="ml-0.5 text-danger" aria-hidden="true">
              *
            </span>
          </label>
          <input
            ref={referenceInputRef}
            id="payment-reference"
            type="text"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={120}
            value={reference}
            aria-required="true"
            aria-invalid={showReferenceError || undefined}
            aria-describedby={
              showReferenceError
                ? "payment-reference-hint payment-reference-error"
                : "payment-reference-hint"
            }
            onChange={(event) => {
              setReference(event.target.value);
              setSubmitError(null);
            }}
            onBlur={() => setTouched(true)}
            placeholder={hint.placeholder}
            className={`w-full rounded-xl border bg-surface-container-lowest px-3.5 py-3 font-mono text-sm font-semibold text-on-surface placeholder:text-on-surface-faint transition-colors focus:outline-none focus:ring-2 ${
              showReferenceError
                ? "border-danger focus:border-danger focus:ring-danger/15"
                : "border-outline-variant/80 focus:border-primary focus:ring-primary/15"
            }`}
          />
          <p
            id="payment-reference-hint"
            className="mt-1.5 text-[11px] leading-relaxed text-on-surface-faint"
          >
            {t(hint.en, hint.am, hint.om)}
          </p>
          {showReferenceError && (
            <p
              id="payment-reference-error"
              role="alert"
              className="mt-1.5 flex items-start gap-1.5 text-[11px] font-semibold text-danger"
            >
              <AlertCircle
                className="mt-px h-3.5 w-3.5 shrink-0"
                aria-hidden="true"
              />
              {t(
                "Enter 4–64 letters or digits from your receipt.",
                "ከደረሰኝዎ 4–64 ፊደሎች ወይም ቁጥሮች ያስገቡ።",
                "Nagahee kee irraa qubee ykn lakkoofsa 4–64 galchi.",
              )}
            </p>
          )}
          {reference && reference !== normalized && normalized.length >= 4 && (
            <p className="mt-1.5 text-[11px] text-on-surface-faint">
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
            className="mb-1.5 block text-xs font-semibold text-on-surface"
          >
            {t(
              "Receipt screenshot (optional)",
              "የደረሰኝ ስክሪንሾት (አማራጭ)",
              "Screen shot nagahee (filannoo)",
            )}
          </label>
          <input
            ref={fileInputRef}
            id="payment-screenshot"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            aria-describedby="payment-screenshot-hint"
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
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-outline-variant bg-surface-container-low px-4 py-3.5 text-xs font-semibold text-on-surface-muted transition-colors hover:border-primary/50 hover:bg-surface-container-lowest hover:text-primary"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              {t(
                "Upload confirmation SMS screenshot",
                "የማረጋገጫ SMS ስክሪንሾት ይስቀሉ",
                "Screen shot SMS mirkaneessaa fe'i",
              )}
            </button>
          ) : (
            <div className="flex items-center gap-3 rounded-xl border border-outline-variant/70 bg-surface-container-low p-2.5">
              {previewUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewUrl}
                  alt={t(
                    "Receipt preview",
                    "የደረሰኝ ቅድመ እይታ",
                    "Dur-ilaalcha nagahee",
                  )}
                  className="h-14 w-14 shrink-0 rounded-lg object-cover"
                />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-surface-container">
                  <ImageIcon
                    className="h-5 w-5 text-on-surface-muted"
                    aria-hidden="true"
                  />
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
                  setFileError(null);
                }}
                aria-label={t(
                  "Remove screenshot",
                  "ስክሪንሾቱን አስወግድ",
                  "Screen shot haqi",
                )}
                className="flex h-11 w-11 items-center justify-center rounded-lg text-on-surface-muted transition-colors hover:bg-surface-container hover:text-danger"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}
          {fileError && (
            <p
              role="alert"
              className="mt-1.5 flex items-start gap-1.5 text-[11px] font-semibold text-danger"
            >
              <AlertCircle
                className="mt-px h-3.5 w-3.5 shrink-0"
                aria-hidden="true"
              />
              {fileError}
            </p>
          )}
          <p
            id="payment-screenshot-hint"
            className="mt-1.5 text-[11px] leading-relaxed text-on-surface-faint"
          >
            {t(
              "JPG, PNG or WEBP up to 8 MB. A screenshot helps review but is not proof by itself — the transaction reference is required.",
              "JPG፣ PNG ወይም WEBP እስከ 8 MB። ስክሪንሾት ለመመርመር ይረዳል ግን ብቻውን ማስረጃ አይደለም — የግብይት ማጣቀሻ ያስፈልጋል።",
              "JPG, PNG ykn WEBP hanga 8 MB. Screen shot gamaggamaaf ni gargaara garuu kophaa ragaa miti — wabiin daldalaa barbaachisa.",
            )}
          </p>
        </div>

        {submitError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger-container/70 p-3.5 text-xs font-semibold leading-relaxed text-on-danger-container"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <span>{submitError}</span>
          </div>
        )}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          {onCancel ? (
            <button
              type="button"
              onClick={onCancel}
              disabled={submitting}
              className="rounded-lg px-3 py-2 text-xs font-semibold text-on-surface-muted transition-colors hover:bg-surface-container hover:text-on-surface disabled:opacity-50"
            >
              {t(
                "Back to instructions",
                "ወደ መመሪያዎች ተመለስ",
                "Gara qajeelfamaa deebi'i",
              )}
            </button>
          ) : (
            <span />
          )}
          <Button
            type="submit"
            size="md"
            loading={submitting}
            icon={<ShieldCheck className="h-4 w-4" />}
          >
            {submitting
              ? t(
                  "Checking your payment…",
                  "ክፍያዎን በመመርመር ላይ…",
                  "Kaffaltii kee mirkaneessaa jira…",
                )
              : resubmitting
                ? t(
                    "Submit new proof",
                    "አዲስ ማስረጃ አስገባ",
                    "Ragaa haaraa galchi",
                  )
                : t("Verify payment", "ክፍያ አረጋግጥ", "Kaffaltii Mirkaneessi")}
          </Button>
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
