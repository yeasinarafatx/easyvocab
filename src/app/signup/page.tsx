"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AuthShell from "@/components/auth/AuthShell";
import { getFriendlyAuthError } from "@/lib/authErrors";
import { trackMetaEvent } from "@/lib/metaPixel";
import { markJustSignedUp } from "@/lib/pwaInstall";
import { supabase } from "@/lib/supabase";

function EyeIcon({ open }: { open: boolean }) {
  return open ? (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-6.5 0-10-7-10-7a21.77 21.77 0 0 1 5.06-5.94" />
      <path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c6.5 0 10 7 10 7a21.8 21.8 0 0 1-3.17 4.49" />
      <path d="M1 1l22 22" />
    </svg>
  );
}

export default function SignupPage() {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [redirectPath, setRedirectPath] = useState("/dashboard");
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { id, value } = e.target;
    setFormData((prev) => ({ ...prev, [id]: value }));
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const redirectParam = params.get("redirect") ?? "";
    const resolvedRedirect =
      redirectParam.startsWith("/") && !redirectParam.startsWith("//")
        ? redirectParam
        : "/dashboard";
    setRedirectPath(resolvedRedirect);

    // If user is already logged in, send them straight to their destination
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user) {
        router.replace(resolvedRedirect);
      }
    });
  }, [router]);

  const passwordsMismatch =
    formData.confirmPassword.length > 0 && formData.password !== formData.confirmPassword;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setMessage("");

    if (formData.password.length < 8) {
      setError("পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।");
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      setError("দুইটি পাসওয়ার্ড মেলেনি। আবার চেক করে দিন।");
      return;
    }

    setLoading(true);

    try {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: formData.email.trim().toLowerCase(),
        password: formData.password,
        options: {
          data: {
            full_name: formData.name.trim(),
          },
        },
      });

      if (signUpError) throw signUpError;

      if (data?.user) {
        markJustSignedUp();
        setMessage("✓ Account created successfully! আপনাকে পরের পেজে নেওয়া হচ্ছে...");
        setTimeout(() => {
          trackMetaEvent("CompleteRegistration", { method: "email" });
          router.push(redirectPath);
        }, 800);
      }
    } catch (err: unknown) {
      setError(getFriendlyAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Create Account"
      title="নতুন অ্যাকাউন্ট তৈরি করুন"
      subtitle="একটি অ্যাকাউন্ট খুলে আপনার learning progress save করুন এবং premium access নিন।"
      footerText="আগে থেকেই অ্যাকাউন্ট আছে?"
      footerLinkLabel="Login করুন"
      footerLinkHref={`/login?redirect=${encodeURIComponent(redirectPath)}`}
    >
      <form onSubmit={handleSubmit} className="space-y-4" autoComplete="on">
        <div>
          <label htmlFor="name" className="mb-1 block text-sm font-semibold text-slate-100">
            Full Name
          </label>
          <input
            id="name"
            name="name"
            type="text"
            autoComplete="name"
            required
            value={formData.name}
            onChange={handleChange}
            disabled={loading}
            className="w-full rounded-xl border border-white/20 bg-[#131326] px-4 py-3 text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-cyan-200/60 disabled:opacity-50"
            placeholder="Your name"
          />
        </div>

        <div>
          <label htmlFor="email" className="mb-1 block text-sm font-semibold text-slate-100">
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={formData.email}
            onChange={handleChange}
            disabled={loading}
            className="w-full rounded-xl border border-white/20 bg-[#131326] px-4 py-3 text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-cyan-200/60 disabled:opacity-50"
            placeholder="you@example.com"
          />
        </div>

        <div>
          <label htmlFor="password" className="mb-1 block text-sm font-semibold text-slate-100">
            Password
          </label>
          <div className="relative">
            <input
              id="password"
              name="new-password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              minLength={8}
              required
              value={formData.password}
              onChange={handleChange}
              disabled={loading}
              className="w-full rounded-xl border border-white/20 bg-[#131326] py-3 pl-4 pr-12 text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-cyan-200/60 disabled:opacity-50"
              placeholder="কমপক্ষে ৮ অক্ষর দিন"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 transition hover:text-cyan-200 cursor-pointer"
            >
              <EyeIcon open={showPassword} />
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="confirmPassword" className="mb-1 block text-sm font-semibold text-slate-100">
            Confirm Password
          </label>
          <div className="relative">
            <input
              id="confirmPassword"
              name="confirm-password"
              type={showConfirmPassword ? "text" : "password"}
              autoComplete="new-password"
              minLength={8}
              required
              value={formData.confirmPassword}
              onChange={handleChange}
              disabled={loading}
              className={`w-full rounded-xl border bg-[#131326] py-3 pl-4 pr-12 text-sm text-slate-100 outline-none placeholder:text-slate-500 disabled:opacity-50 ${
                passwordsMismatch
                  ? "border-rose-400/70 focus:border-rose-400"
                  : "border-white/20 focus:border-cyan-200/60"
              }`}
              placeholder="পাসওয়ার্ডটি আবার লিখুন"
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword((prev) => !prev)}
              aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 transition hover:text-cyan-200 cursor-pointer"
            >
              <EyeIcon open={showConfirmPassword} />
            </button>
          </div>
          {passwordsMismatch ? (
            <p className="mt-1 text-xs font-semibold text-rose-300">
              পাসওয়ার্ড মেলেনি — আবার চেক করুন।
            </p>
          ) : null}
        </div>

        <button
          type="submit"
          disabled={loading || passwordsMismatch}
          className="w-full rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-5 py-3 text-sm font-extrabold text-[#0f0f1a] transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0f0f1a] disabled:opacity-50 cursor-pointer"
        >
          {loading ? "Creating..." : "Create Account"}
        </button>
      </form>

      {error ? <p className="mt-4 text-sm text-red-300">{error}</p> : null}
      {message ? <p className="mt-4 text-sm text-emerald-200">{message}</p> : null}
    </AuthShell>
  );
}
