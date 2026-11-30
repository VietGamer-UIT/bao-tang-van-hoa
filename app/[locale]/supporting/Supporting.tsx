"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

import type { Locale } from "@/lib/lang";
import { getImgUrl } from "@/lib/imgProcessor";
import {
  CONTRIBUTE_COOLDOWN_MS,
  CONTRIBUTE_STORAGE_KEY,
  LIMITS,
  isDriveUrl,
  isHttpUrl,
  normalizeContribution,
  validateContribution,
  type ContributionErrors,
} from "@/lib/contribution";

// ------------------------------------------------- cooldown (localStorage)
function readLastSubmit(): number {
  try {
    return Number(localStorage.getItem(CONTRIBUTE_STORAGE_KEY)) || 0;
  } catch {
    return 0;
  }
}

function writeLastSubmit(at: number) {
  try {
    localStorage.setItem(CONTRIBUTE_STORAGE_KEY, String(at));
  } catch {
    // private mode / storage blocked: the cooldown simply lasts for this page view
  }
}

function formatRemaining(ms: number) {
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

// ------------------------------------------------------------------- styles
const inputClass =
  "w-full bg-white dark:bg-stone-800 border-2 border-stone-200 dark:border-stone-700 rounded-sm px-4 py-2 focus:outline-none focus:border-viet-red transition-colors text-sm shadow-sm font-medium dark:text-stone-100 placeholder:text-stone-400";
const errorInputClass = "!border-viet-red";

function Field({
  id,
  label,
  required,
  optionalLabel,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  optionalLabel?: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="flex items-baseline gap-2 text-xs font-extrabold uppercase tracking-wider text-stone-700 dark:text-stone-200"
      >
        <span>
          {label}
          {required && <span className="text-viet-red ml-0.5">*</span>}
        </span>
        {!required && optionalLabel && (
          <span className="text-[10px] font-medium normal-case tracking-normal text-stone-400">
            ({optionalLabel})
          </span>
        )}
      </label>
      {children}
      {hint && !error && (
        <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-relaxed">{hint}</p>
      )}
      {error && (
        <p role="alert" className="text-[11px] font-bold text-viet-red">
          {error}
        </p>
      )}
    </div>
  );
}

const EMPTY = {
  name: "",
  imageUrl: "",
  description: "",
  references: [""],
  contributorName: "",
  contact: "",
};

export default function Supporting({ dict, locale }: { dict: any; locale: Locale }) {
  const [form, setForm] = useState(EMPTY);
  const [website, setWebsite] = useState(""); // honeypot
  const [errors, setErrors] = useState<ContributionErrors>({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [previewFailed, setPreviewFailed] = useState(false);

  // Cooldown: time left before another submission is allowed
  const [remaining, setRemaining] = useState(0);
  useEffect(() => {
    const tick = () => {
      const left = readLastSubmit() + CONTRIBUTE_COOLDOWN_MS - Date.now();
      setRemaining(left > 0 ? left : 0);
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);
  const coolingDown = remaining > 0;

  const t = (key?: string) => (key ? dict[key] || key : undefined);

  function update<K extends keyof typeof EMPTY>(key: K, value: (typeof EMPTY)[K]) {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
    setFormError("");
  }

  function updateReference(index: number, value: string) {
    update(
      "references",
      form.references.map((r, i) => (i === index ? value : r)),
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting || coolingDown) return;

    const input = normalizeContribution(form);
    const found = validateContribution(input);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setFormError(dict.contribute_err_form);
      return;
    }

    setSubmitting(true);
    setFormError("");
    try {
      const res = await fetch("/api/contribute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...input, website }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        const now = Date.now();
        writeLastSubmit(now);
        setRemaining(CONTRIBUTE_COOLDOWN_MS);
        setDone(true);
        setForm(EMPTY);
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else if (res.status === 422 && data.errors) {
        setErrors(data.errors);
        setFormError(dict.contribute_err_form);
      } else {
        setFormError(dict.contribute_err_server);
      }
    } catch {
      setFormError(dict.contribute_err_network);
    } finally {
      setSubmitting(false);
    }
  }

  const imageUrl = form.imageUrl.trim();
  const canPreview = isHttpUrl(imageUrl);

  return (
    <AnimatePresence mode="wait" initial={false}>
      {done ? (
        <motion.div
          key="done"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -16 }}
          className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-8 md:p-12 text-center space-y-4 shadow-sm"
        >
          <div className="mx-auto w-14 h-14 rounded-full bg-viet-red/10 text-viet-red flex items-center justify-center">
            <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M20 6 9 17l-5-5" />
            </svg>
          </div>
          <h2 className="text-2xl font-extrabold uppercase tracking-tight text-stone-900 dark:text-stone-100">
            {dict.contribute_success_title}
          </h2>
          <p className="text-sm text-stone-600 dark:text-stone-300 max-w-md mx-auto leading-relaxed">
            {dict.contribute_success_desc}
          </p>
          <button
            type="button"
            onClick={() => setDone(false)}
            className="btn mt-2 inline-block bg-stone-900 dark:bg-stone-700 text-white px-6 py-3 hover:bg-viet-red dark:hover:bg-viet-red transition-all font-extrabold uppercase tracking-widest text-[10px]"
          >
            {dict.contribute_another}
          </button>
          {coolingDown && (
            <p className="text-[11px] text-stone-400">
              {String(dict.contribute_cooldown).replace("{time}", formatRemaining(remaining))}
            </p>
          )}
        </motion.div>
      ) : (
        <motion.form
          key="form"
          lang={locale}
          noValidate
          onSubmit={handleSubmit}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -16 }}
          className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-6 md:p-8 space-y-6 shadow-sm"
        >
          <p className="text-[11px] text-stone-500 dark:text-stone-400">
            <span className="text-viet-red font-bold">*</span> {dict.contribute_required_note}
          </p>

          {/* Name */}
          <Field id="c-name" label={dict.contribute_name_label} required error={t(errors.name)}>
            <input
              id="c-name"
              type="text"
              maxLength={LIMITS.name}
              value={form.name}
              onChange={(e) => update("name", e.target.value)}
              placeholder={dict.contribute_name_placeholder}
              className={`${inputClass} ${errors.name ? errorInputClass : ""}`}
            />
          </Field>

          {/* Image link */}
          <Field
            id="c-image"
            label={dict.contribute_image_label}
            required
            hint={dict.contribute_image_hint}
            error={t(errors.imageUrl)}
          >
            <input
              id="c-image"
              type="url"
              inputMode="url"
              maxLength={LIMITS.url}
              value={form.imageUrl}
              onChange={(e) => {
                update("imageUrl", e.target.value);
                setPreviewFailed(false);
              }}
              placeholder="https://drive.google.com/file/d/.../view"
              className={`${inputClass} ${errors.imageUrl ? errorInputClass : ""}`}
            />
            {canPreview && (
              <div className="mt-2 flex items-start gap-3">
                <div className="w-28 h-28 shrink-0 bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 overflow-hidden flex items-center justify-center">
                  {!previewFailed ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={imageUrl}
                      src={getImgUrl(imageUrl, 400)}
                      alt={dict.contribute_image_preview}
                      className="w-full h-full object-cover"
                      onError={() => setPreviewFailed(true)}
                    />
                  ) : (
                    <span className="text-[10px] text-stone-400 text-center px-2">
                      {dict.contribute_image_preview_error}
                    </span>
                  )}
                </div>
                {!isDriveUrl(imageUrl) && (
                  <p className="text-[11px] text-amber-700 dark:text-amber-400 leading-relaxed">
                    {dict.contribute_image_not_drive}
                  </p>
                )}
              </div>
            )}
          </Field>

          {/* Description */}
          <Field
            id="c-description"
            label={dict.contribute_description_label}
            required
            error={t(errors.description)}
          >
            <textarea
              id="c-description"
              rows={6}
              maxLength={LIMITS.description}
              value={form.description}
              onChange={(e) => update("description", e.target.value)}
              placeholder={dict.contribute_description_placeholder}
              className={`${inputClass} resize-y min-h-32 ${errors.description ? errorInputClass : ""}`}
            />
            <p className="text-right text-[10px] text-stone-400 tabular-nums">
              {form.description.length}/{LIMITS.description}
            </p>
          </Field>

          {/* References */}
          <Field
            id="c-ref-0"
            label={dict.contribute_references_label}
            required
            hint={dict.contribute_references_hint}
            error={t(errors.references)}
          >
            <div className="space-y-2">
              {form.references.map((ref, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className="w-5 text-right text-[11px] text-stone-400 tabular-nums">{i + 1}.</span>
                  <input
                    id={`c-ref-${i}`}
                    type="url"
                    inputMode="url"
                    maxLength={LIMITS.url}
                    value={ref}
                    onChange={(e) => updateReference(i, e.target.value)}
                    placeholder="https://..."
                    className={`${inputClass} ${errors.references ? errorInputClass : ""}`}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      update(
                        "references",
                        form.references.length > 1
                          ? form.references.filter((_, j) => j !== i)
                          : [""],
                      )
                    }
                    aria-label={dict.contribute_remove_reference}
                    title={dict.contribute_remove_reference}
                    className="btn shrink-0 p-2 text-stone-400 hover:text-viet-red transition-colors"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M18 6 6 18" />
                      <path d="m6 6 12 12" />
                    </svg>
                  </button>
                </div>
              ))}
              {form.references.length < LIMITS.references && (
                <button
                  type="button"
                  onClick={() => update("references", [...form.references, ""])}
                  className="btn ml-7 text-[11px] font-extrabold uppercase tracking-wider text-stone-500 hover:text-viet-red transition-colors"
                >
                  + {dict.contribute_add_reference}
                </button>
              )}
            </div>
          </Field>

          <div className="h-px bg-stone-200 dark:bg-stone-800" />

          {/* Contributor */}
          <Field
            id="c-contributor"
            label={dict.contribute_contributor_label}
            optionalLabel={dict.contribute_optional}
            hint={dict.contribute_contributor_hint}
            error={t(errors.contributorName)}
          >
            <input
              id="c-contributor"
              type="text"
              autoComplete="name"
              maxLength={LIMITS.contributorName}
              value={form.contributorName}
              onChange={(e) => update("contributorName", e.target.value)}
              placeholder={dict.contribute_contributor_placeholder}
              className={`${inputClass} ${errors.contributorName ? errorInputClass : ""}`}
            />
          </Field>

          {/* Contact */}
          <Field
            id="c-contact"
            label={dict.contribute_contact_label}
            optionalLabel={dict.contribute_optional}
            hint={dict.contribute_contact_hint}
            error={t(errors.contact)}
          >
            <input
              id="c-contact"
              type="text"
              maxLength={LIMITS.contact}
              value={form.contact}
              onChange={(e) => update("contact", e.target.value)}
              placeholder={dict.contribute_contact_placeholder}
              className={`${inputClass} ${errors.contact ? errorInputClass : ""}`}
            />
          </Field>

          {/* Honeypot: hidden from people, bots fill it in */}
          <div aria-hidden="true" className="absolute -left-[10000px] w-px h-px overflow-hidden">
            <label htmlFor="c-website">Website</label>
            <input
              id="c-website"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </div>

          {formError && (
            <p role="alert" className="text-xs font-bold text-viet-red">
              {formError}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || coolingDown}
            className="btn w-full bg-stone-900 dark:bg-stone-700 text-white py-3 hover:bg-viet-red dark:hover:bg-viet-red transition-all font-extrabold uppercase tracking-widest text-[10px] disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-stone-900 dark:disabled:hover:bg-stone-700"
          >
            {submitting
              ? dict.contribute_submitting
              : coolingDown
                ? String(dict.contribute_cooldown).replace("{time}", formatRemaining(remaining))
                : dict.contribute_submit}
          </button>
        </motion.form>
      )}
    </AnimatePresence>
  );
}
