"use client";

/**
 * /login: email + password sign-in. On success the token is stored by
 * AuthProvider and the user is sent to the dashboard. Users who are already
 * logged in are redirected straight there.
 *
 * The page also shows the demo admin account with copy buttons, so reviewers can
 * sign in quickly. These must match ADMIN_EMAIL / ADMIN_PASSWORD in the backend's
 * environment. Anyone who can open this page can see them, so remove the note (or
 * change the password) before using the app with real data.
 */
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";

/** Demo admin account shown on the sign-in page. */
const DEMO_CREDENTIALS = [
  { label: "Email", value: "admin@example.com" },
  { label: "Password", value: "admin@123" },
];

/**
 * Copies text to the clipboard. Uses the Clipboard API, and falls back to the
 * older execCommand("copy") where that API is blocked (plain http on a
 * non-localhost host, or browsers that deny clipboard permission).
 * @returns {Promise<boolean>} true if the text was copied.
 */
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    textarea.remove();
    return ok;
  }
}

/** One credential row: the value in monospace plus a Copy button. */
function CopyableValue({ label, value }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    if (await copyText(value)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  }

  return (
    <div className="demo-credential">
      <dt>{label}</dt>
      <dd>
        <code>{value}</code>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={handleCopy}
          aria-label={`Copy ${label.toLowerCase()}`}
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </dd>
    </div>
  );
}

export default function LoginPage() {
  const { status, login } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const baseId = useId();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (status === "authenticated") {
      router.replace("/dashboard");
    }
  }, [status, router]);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (!email.trim() || !password) {
      setError("Enter your email address and password.");
      return;
    }

    setSubmitting(true);
    try {
      const user = await login(email.trim(), password);
      toast.success(`Welcome, ${user.name}. You are signed in as ${user.role}.`);
      // The effect above redirects once the session is authenticated.
    } catch (err) {
      const msg = err?.message || "Unable to sign in. Please try again.";
      setError(msg);
      toast.error(msg);
      setSubmitting(false);
    }
  }

  return (
    <section className="card login-card" aria-labelledby={`${baseId}-title`}>
      <h1 id={`${baseId}-title`} className="page-title">
        Sign in
      </h1>
      <p className="page-subtitle">Use the account your administrator created for you.</p>

      <aside className="demo-credentials" aria-label="Demo admin account">
        <p className="demo-credentials-title">Demo admin account</p>
        <dl>
          {DEMO_CREDENTIALS.map((item) => (
            <CopyableValue key={item.label} label={item.label} value={item.value} />
          ))}
        </dl>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => {
            setEmail(DEMO_CREDENTIALS[0].value);
            setPassword(DEMO_CREDENTIALS[1].value);
            setError("");
          }}
        >
          Fill in for me
        </button>
      </aside>

      <form className="login-form" noValidate onSubmit={handleSubmit}>
        {error ? (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        ) : null}

        <div className="field">
          <label htmlFor={`${baseId}-email`} className="field-label">
            Email Address
          </label>
          <input
            id={`${baseId}-email`}
            type="email"
            className="control"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
            autoFocus
          />
        </div>

        <div className="field">
          <label htmlFor={`${baseId}-password`} className="field-label">
            Password
          </label>
          <input
            id={`${baseId}-password`}
            type="password"
            className="control"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
        </div>

        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </section>
  );
}
