"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  ClipboardPaste,
  Image as ImageIcon,
  Paperclip,
  ShieldCheck,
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
  extractReferenceFromText,
  inferBankFromReference,
  isValidPaymentReference,
  normalizePaymentReference,
  normalizeProvider,
} from "@/lib/payment";
import Button from "@/components/shared/Button";

interface VerificationFormProps {
  token: string;
  orderNumber?: string;
  defaultBank?: string;
  /** Controlled selected bank value (used when paired with account cards). */
  bankValue?: string;
  /** Notify parent when bank selection changes (e.g. from pasted reference). */
  onBankChange?: (bank: string) => void;
  /** Customer phone from checkout, prefilled so they don't re-type it. */
  defaultPhone?: string;
  /** Branch receiving accounts — filters the bank list to configured providers. */
  accounts?: PaymentAccount[];
  /** When the branch asked for new proof, show its note above the form. */
  proofRequestNote?: string;
  /** Hide the built-in warning when the parent already renders the same alert. */
  hideProofAlert?: boolean;
  resubmitting?: boolean;
  /** Render flat inside the unified Pay & Verify card (no outer card border). */
  embedded?: boolean;
  onSubmitted: (order: PublicOrder) => void;
  onCancel?: () => void;
}

const BANK_HINTS: Record<
  string,
  { en: string; am: string; om: string; placeholder: string }
> = {
  telebirr: {
    en: "From your Telebirr SMS (letters & digits).",
    am: "ከቴሌብር SMSዎ (ፊደሎችና ቁጥሮች)።",
    om: "SMS Telebirr kee irraa (qubee fi lakkoofsa).",
    placeholder: "e.g. TB1234567890",
  },
  cbe: {
    en: "FT / transaction reference from your CBE receipt or SMS.",
    am: "ከCBE ደረሰኝ ወይም SMS ያለው የFT ማጣቀሻ።",
    om: "Wabii FT nagahee ykn SMS CBE kee irraa.",
    placeholder: "e.g. FT241234ABCD",
  },
  cbebirr: {
    en: "Transaction number from your CBE Birr SMS.",
    am: "ከCBE Birr SMSዎ የግብይት ቁጥር።",
    om: "Lakkoofsa daldalaa SMS CBE Birr kee irraa.",
    placeholder: "e.g. 1234567890",
  },
  mpesa: {
    en: "M-Pesa code from your confirmation SMS.",
    am: "ከማረጋገጫ SMSዎ የM-Pesa ኮድ።",
    om: "Koodii M-Pesa SMS mirkaneessaa kee irraa.",
    placeholder: "e.g. QK12ABC34D",
  },
  boa: {
    en: "Transaction reference from your BOA receipt or SMS.",
    am: "ከBOA ደረሰኝ ወይም SMS የግብይት ማጣቀሻ።",
    om: "Wabii daldalaa nagahee ykn SMS BOA irraa.",
    placeholder: "e.g. FT24XXXXXX",
  },
  dashen: {
    en: "Transaction reference from your Dashen receipt or SMS.",
    am: "ከዳሽን ደረሰኝ ወይም SMS የግብይት ማጣቀሻ።",
    om: "Wabii daldalaa nagahee ykn SMS Dashen irraa.",
    placeholder: "e.g. FT24XXXXXX",
  },
  awash: {
    en: "Transaction reference from your Awash receipt or SMS.",
    am: "ከአዋሽ ደረሰኝ ወይም SMS የግብይት ማጣቀሻ።",
    om: "Wabii daldalaa nagahee ykn SMS Awash irraa.",
    placeholder: "e.g. FT24XXXXXX",
  },
  siinqee: {
    en: "Transaction reference from your Siinqee receipt or SMS.",
    am: "ከሲንቄ ደረሰኝ ወይም SMS የግብይት ማጣቀሻ።",
    om: "Wabii daldalaa nagahee ykn SMS Siinqee irraa.",
    placeholder: "e.g. FT24XXXXXX",
  },
  kaafiebirr: {
    en: "Transaction number from your Kaafi Birr SMS.",
    am: "ከካፊ ብር SMSዎ የግብይት ቁጥር።",
    om: "Lakkoofsa daldalaa SMS Kaafi Birr kee irraa.",
    placeholder: "e.g. 1234567890",
  },
  coopayebirr: {
    en: "Transaction number from your Coopay Birr SMS.",
    am: "ከኩፓይ ብር SMSዎ የግብይት ቁጥር።",
    om: "Lakkoofsa daldalaa SMS Coopay Birr kee irraa.",
    placeholder: "e.g. 1234567890",
  },
};

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_FILE_BYTES = 8 * 1024 * 1024;

export default function VerificationForm({
  token,
  orderNumber,
  defaultBank = "telebirr",
  bankValue,
  onBankChange,
  defaultPhone,
  accounts,
  proofRequestNote,
  hideProofAlert = false,
  resubmitting = false,
  embedded = false,
  onSubmitted,
  onCancel,
}: VerificationFormProps) {
  const { t } = useLanguage();

  const bankOptions = useMemo(() => bankOptionsForAccounts(accounts), [accounts]);
  const allowedBankValues = useMemo(
    () => bankOptions.map((option) => option.value),
    [bankOptions],
  );

  const [internalBank, setInternalBank] = useState(() => {
    if (defaultBank && allowedBankValues.includes(defaultBank)) {
      return defaultBank;
    }
    return defaultVerificationBank(accounts, defaultBank);
  });

  const activeBankCandidate = bankValue ?? internalBank;
  const bank = allowedBankValues.includes(activeBankCandidate)
    ? activeBankCandidate
    : defaultVerificationBank(accounts, defaultBank);

  const setBank = (next: string) => {
    setInternalBank(next);
    onBankChange?.(next);
  };

  // In the embedded unified view, account cards already let customers pick
  // Telebirr / CBE in one tap — only show the dropdown if there are no accounts
  // or an "OTHER" account that can map to multiple providers.
  const hasOtherOrNoAccounts = useMemo(() => {
    const list = Array.isArray(accounts) ? accounts : [];
    if (list.length === 0) return true;
    return list.some((account) => normalizeProvider(account.provider) === "OTHER");
  }, [accounts]);
  const showBankSelect = !embedded || hasOtherOrNoAccounts;

  const formattedDefaultPhone = defaultPhone ? formatPhoneInput(defaultPhone) : "";
  const [phone, setPhone] = useState(formattedDefaultPhone);
  const [phoneEditing, setPhoneEditing] = useState(!formattedDefaultPhone);
  const previousDefaultPhoneRef = useRef(formattedDefaultPhone);

  const [reference, setReference] = useState("");
  const [pasteNotice, setPasteNotice] = useState<
    null | "pasted" | "extracted" | "denied" | "notfound"
  >(null);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const referenceInputRef = useRef<HTMLInputElement>(null);
  const previewUrlRef = useRef<string | null>(null);
  const pasteTimerRef = useRef<number | null>(null);

  const normalized = normalizePaymentReference(reference);
  const referenceValid = isValidPaymentReference(reference);
  const hint = BANK_HINTS[bank] ?? BANK_HINTS.telebirr;
  const showReferenceError = touched && !referenceValid;

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      if (pasteTimerRef.current) window.clearTimeout(pasteTimerRef.current);
    };
  }, []);

  // Keep the prefilled phone in sync if the order data arrives or updates
  // after mount, without overwriting a number the customer typed themselves.
  useEffect(() => {
    const previous = previousDefaultPhoneRef.current;
    if (previous === formattedDefaultPhone) return;
    previousDefaultPhoneRef.current = formattedDefaultPhone;
    setPhone((current) =>
      !current || current === previous ? formattedDefaultPhone : current,
    );
    if (!formattedDefaultPhone) setPhoneEditing(true);
  }, [formattedDefaultPhone]);

  const flashPasteNotice = (
    notice: "pasted" | "extracted" | "denied" | "notfound",
  ) => {
    setPasteNotice(notice);
    if (pasteTimerRef.current) window.clearTimeout(pasteTimerRef.current);
    pasteTimerRef.current = window.setTimeout(() => setPasteNotice(null), 2600);
  };

  const applyReferenceValue = (raw: string, fromClipboard = false): boolean => {
    setSubmitError(null);

    if (!fromClipboard) {
      if (pasteNotice) {
        if (pasteTimerRef.current) {
          window.clearTimeout(pasteTimerRef.current);
          pasteTimerRef.current = null;
        }
        setPasteNotice(null);
      }
      const inferredManual = inferBankFromReference(raw, allowedBankValues);
      setReference(raw);
      if (inferredManual && inferredManual !== bank) {
        setBank(inferredManual);
      }
      return true;
    }

    const result = extractReferenceFromText(raw);
    if (!result.value) {
      flashPasteNotice("notfound");
      return false;
    }

    setReference(result.value);
    const inferred = inferBankFromReference(result.value, allowedBankValues);
    if (inferred && inferred !== bank) {
      setBank(inferred);
    }
    flashPasteNotice(result.extracted ? "extracted" : "pasted");
    return true;
  };

  const handlePaste = async () => {
    setSubmitError(null);
    try {
      if (!navigator.clipboard || !navigator.clipboard.readText) {
        flashPasteNotice("denied");
        referenceInputRef.current?.focus();
        return;
      }
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        referenceInputRef.current?.focus();
        return;
      }
      if (applyReferenceValue(text, true)) {
        setTouched(true);
      } else {
        referenceInputRef.current?.focus();
      }
    } catch {
      flashPasteNotice("denied");
      referenceInputRef.current?.focus();
    }
  };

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
      if (err.status === 429) {
        return t(
          "Too many attempts — wait a minute and try again.",
          "ብዙ ሙከራዎች — አንድ ደቂቃ ጠብቀው እንደገና ይሞክሩ።",
          "Yaaliin hedduu — daqiiqaa tokko eegii irra deebi'i yaali.",
        );
      }
      if (err.status === 413) {
        return t(
          "Screenshot must be 8 MB or smaller.",
          "ስክሪንሾቱ ከ8 MB መበለጥ የለበትም።",
          "Screen shotni 8 MB ykn isaa gadi ta'uu qaba.",
        );
      }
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
          return t(
            "Could not submit your payment reference. Please try again.",
            "የክፍያ ማጣቀሻዎን ማስገባት አልተቻለም። እባክዎ እንደገና ይሞክሩ።",
            "Wabii kaffaltii kee galchuu hin dandeenye. Maaloo irra deebi'i yaali.",
          );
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

  const selectedBankLabel =
    bankOptions.find((option) => option.value === bank)?.label ?? bank;

  const wrapperClass = embedded
    ? "space-y-4 font-sans"
    : "space-y-4 rounded-2xl border border-outline-variant/70 bg-surface-container-lowest p-5 font-sans shadow-xs sm:p-6";

  return (
    <div className={wrapperClass}>
      {embedded ? (
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-xs font-semibold text-on-surface">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary-container text-[10px] font-bold text-on-primary-container">
              2
            </span>
            {t(
              "Paste your confirmation code",
              "የማረጋገጫ ኮድዎን ይለጥፉ",
              "Koodii mirkaneessaa maxxansi",
            )}
          </p>
          {!showBankSelect && (
            <span className="rounded-full bg-surface-container px-2.5 py-0.5 text-[11px] font-semibold text-on-surface-muted">
              {selectedBankLabel}
            </span>
          )}
        </div>
      ) : (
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
              "Paste the code from your confirmation SMS. We verify it automatically.",
              "ከማረጋገጫ SMSዎ ኮዱን ይለጥፉ። በራስ-ሰር እናረጋግጣለን።",
              "Koodii SMS mirkaneessaa kee irraa maxxansi. Ofumaan mirkaneessina.",
            )}
          </p>
        </div>
      )}

      {(resubmitting || proofRequestNote) && !hideProofAlert && (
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
                "Submit the correct transaction reference for the same transfer. Do not pay twice unless asked.",
                "ለዚያው ዝውውር ትክክለኛውን የግብይት ማጣቀሻ ያስገቡ። ካልተጠየቁ ሁለቴ አይክፈሉ።",
                "Dabarsa sanaaf wabii daldalaa sirrii galchi. Yoo si hin gaafanne si'a lama hin kaffalin.",
              )}
            </p>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
        {showBankSelect && (
          <div>
            <label
              htmlFor="payment-bank"
              className="mb-1.5 block text-xs font-semibold text-on-surface"
            >
              {t("Bank or wallet used", "የተጠቀሙበት ባንክ ወይም ዋሌት", "Baankii ykn wallet fayyadamte")}
            </label>
            <select
              id="payment-bank"
              value={bank}
              onChange={(event) => {
                setBank(event.target.value);
                setSubmitError(null);
              }}
              className="h-11 w-full rounded-xl border border-outline-variant/80 bg-surface-container-lowest px-3.5 text-sm font-semibold text-on-surface transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
            >
              {bankOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Primary input: transaction reference + 1-tap Paste */}
        <div>
          <label
            htmlFor="payment-reference"
            className="mb-1.5 block text-xs font-semibold text-on-surface"
          >
            {t(
              "Transaction reference",
              "የግብይት ማጣቀሻ",
              "Wabii daldalaa",
            )}
            <span className="ml-0.5 text-danger" aria-hidden="true">
              *
            </span>
          </label>
          <div className="flex items-stretch gap-2">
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
              onChange={(event) => applyReferenceValue(event.target.value, false)}
              onPaste={(event) => {
                const pasted = event.clipboardData?.getData("text");
                if (pasted?.trim()) {
                  event.preventDefault();
                  if (applyReferenceValue(pasted, true)) setTouched(true);
                }
              }}
              onBlur={() => setTouched(true)}
              placeholder={t(
                hint.placeholder,
                hint.placeholder,
                hint.placeholder,
              )}
              className={`h-12 min-w-0 flex-1 rounded-xl border bg-surface-container-lowest px-3.5 font-mono text-sm font-semibold text-on-surface placeholder:text-on-surface-faint transition-colors focus:outline-none focus:ring-2 ${
                showReferenceError
                  ? "border-danger focus:border-danger focus:ring-danger/15"
                  : "border-outline-variant/80 focus:border-primary focus:ring-primary/15"
              }`}
            />
            <button
              type="button"
              onClick={() => void handlePaste()}
              aria-label={t(
                "Paste transaction reference",
                "የግብይት ማጣቀሻ ለጥፍ",
                "Wabii daldalaa maxxansi",
              )}
              className="inline-flex h-12 shrink-0 items-center gap-1.5 rounded-xl border border-primary/35 bg-primary-container/50 px-3.5 text-xs font-semibold text-on-primary-container transition-colors hover:bg-primary-container active:scale-[0.98]"
            >
              {pasteNotice === "pasted" || pasteNotice === "extracted" ? (
                <>
                  <Check className="h-4 w-4 text-success" aria-hidden="true" />
                  <span>{t("Pasted", "ተለጥፏል", "Maxxanfame")}</span>
                </>
              ) : (
                <>
                  <ClipboardPaste className="h-4 w-4" aria-hidden="true" />
                  <span>{t("Paste", "ለጥፍ", "Maxxansi")}</span>
                </>
              )}
            </button>
          </div>

          <p
            id="payment-reference-hint"
            aria-live="polite"
            className="mt-1.5 text-[11px] leading-relaxed text-on-surface-faint"
          >
            {pasteNotice === "extracted"
              ? t(
                  "Extracted the code from your SMS — double-check and confirm.",
                  "ኮዱ ከSMSዎ ተወስዷል — ያረጋግጡና ይላኩ።",
                  "Koodiin SMS kee irraa fudhatameera — ilaaliitii mirkaneessi.",
                )
              : pasteNotice === "denied"
                ? t(
                    "Long-press the box to paste manually.",
                    "በእጅ ለመለጠፍ ሳጥኑን ተጭነው ይያዙ።",
                    "Harkaan maxxansuuf saanduqa dhiibii qabadhu.",
                  )
                : pasteNotice === "notfound"
                  ? t(
                      "Couldn't find a transaction code in that text. Paste only the code from your SMS.",
                      "በተለጠፈው ጽሑፍ ውስጥ የግብይት ኮድ አልተገኘም። ከSMSዎ ኮዱን ብቻ ይለጥፉ።",
                      "Barruu maxxanfame keessatti koodiin daldalaa hin argamne. Koodii SMS kee irraa qofa maxxansi.",
                    )
                  : t(hint.en, hint.am, hint.om)}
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
            <p className="mt-1 text-[11px] text-on-surface-faint">
              {t("Will verify", "የምናረጋግጠው", "Ni mirkaneessina")}:{" "}
              <span className="font-mono font-bold text-on-surface-muted">
                {normalized}
              </span>
            </p>
          )}
        </div>

        {/* Compact optional screenshot + phone toggle row */}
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
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-1 text-xs font-semibold text-on-surface-muted transition-colors hover:text-primary"
            >
              <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
              {t(
                "Attach screenshot (optional)",
                "ስክሪንሾት ያያይዙ (አማራጭ)",
                "Screen shot maxxansi (filannoo)",
              )}
            </button>

            {formattedDefaultPhone && !phoneEditing && (
              <button
                type="button"
                onClick={() => setPhoneEditing(true)}
                className="inline-flex min-h-11 items-center gap-1 rounded-lg px-1 text-[11px] text-on-surface-muted transition-colors hover:text-primary"
              >
                <span className="tabular-nums">{phone || formattedDefaultPhone}</span>
                <span>·</span>
                <span className="font-semibold text-primary">
                  {t("Change phone", "ስልክ ቀይር", "Bilbila jijjiiri")}
                </span>
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2">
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
                  className="h-12 w-12 shrink-0 rounded-lg object-cover"
                />
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-surface-container">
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
            {formattedDefaultPhone && !phoneEditing && (
              <button
                type="button"
                onClick={() => setPhoneEditing(true)}
                className="inline-flex min-h-11 items-center gap-1 rounded-lg px-1 text-[11px] text-on-surface-muted transition-colors hover:text-primary"
              >
                <span className="tabular-nums">{phone || formattedDefaultPhone}</span>
                <span>·</span>
                <span className="font-semibold text-primary">
                  {t("Change phone", "ስልክ ቀይር", "Bilbila jijjiiri")}
                </span>
              </button>
            )}
          </div>
        )}

        {fileError && (
          <p
            role="alert"
            className="flex items-start gap-1.5 text-[11px] font-semibold text-danger"
          >
            <AlertCircle
              className="mt-px h-3.5 w-3.5 shrink-0"
              aria-hidden="true"
            />
            {fileError}
          </p>
        )}

        {phoneEditing && (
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
              className="h-11 w-full rounded-xl border border-outline-variant/80 bg-surface-container-lowest px-3.5 text-sm text-on-surface placeholder:text-on-surface-faint transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
            />
          </div>
        )}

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

        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:items-center sm:justify-between">
          {onCancel && !embedded ? (
            <button
              type="button"
              onClick={onCancel}
              disabled={submitting}
              className="min-h-11 rounded-lg px-3 py-2 text-xs font-semibold text-on-surface-muted transition-colors hover:bg-surface-container hover:text-on-surface disabled:opacity-50"
            >
              {t("Cancel", "ሰርዝ", "Haqi")}
            </button>
          ) : null}
          <Button
            type="submit"
            size="lg"
            fullWidth={embedded || !onCancel}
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
                : t(
                    "Confirm payment",
                    "ክፍያ አረጋግጥ",
                    "Kaffaltii mirkaneessi",
                  )}
          </Button>
        </div>
        {orderNumber && !embedded && (
          <p className="text-center text-[10px] text-on-surface-faint">
            {t("Order", "ትዕዛዝ", "Ajaja")} #{orderNumber}
          </p>
        )}
      </form>
    </div>
  );
}
