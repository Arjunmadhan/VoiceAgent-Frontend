import { FormEvent, useState } from "react";
import { ApiError } from "../../lib/client";
import type { Account } from "../../lib/client";
import { registerAccount, sendCode, setPassword, signIn } from "../../lib/auth";
import type { AccountType } from "../../lib/auth";
import { DoorlineBrand } from "../doorline-brand";
import { DoorlineIcon } from "../doorline-icon";

type Mode = "sign_in" | "sign_up" | "reset_password";

function nationalNumber(value: string) {
  const digits = value.replace(/[^0-9]/g, "");
  const hasCountryCode = value.trim().startsWith("+91") || (digits.length === 12 && digits.startsWith("91"));
  return (hasCountryCode ? digits.slice(2) : digits).slice(0, 10);
}

export function SignInForm({ onSignIn, initialMode, onHome }: {
  onSignIn: (account: Account) => void;
  initialMode: "sign_in" | "sign_up";
  onHome: () => void;
}) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [accountType, setAccountType] = useState<AccountType | null>(null);
  const [identifier, setIdentifier] = useState("");
  const [phone, setPhone] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPasswordValue] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [code, setCode] = useState("");
  const [developmentLength, setDevelopmentLength] = useState<number | null>(null);
  const [developmentCodeIsZero, setDevelopmentCodeIsZero] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const signingIn = mode === "sign_in";
  const signingUp = mode === "sign_up";
  const resetting = mode === "reset_password";
  const title = sent ? "Verify your mobile number" : signingUp ? "Create your account" : resetting ? "Reset your password" : "Sign in to Doorline";

  function changeMode(next: Mode) {
    setMode(next);
    setSent(false);
    setCode("");
    setPasswordValue("");
    setPasswordVisible(false);
    setDevelopmentLength(null);
    setDevelopmentCodeIsZero(false);
    setError("");
    setErrorStatus(null);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setErrorStatus(null);
    setBusy(true);
    const phoneNumber = "+91" + phone;
    try {
      if (signingIn) {
        const entered = identifier.trim();
        const mobile = nationalNumber(entered);
        const isMobile = /^(?:\+91\s*|91(?=\d{10}$))?[0-9](?:[\s-]*\d){9}$/.test(entered);
        const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(entered);
        if (!isMobile && !isEmail) {
          setError("Enter a valid email address or 10-digit mobile number.");
          return;
        }
        onSignIn(await signIn(isMobile ? "+91" + mobile : entered, password));
      } else if (!sent) {
        const reply = await sendCode(phoneNumber);
        setDevelopmentLength(reply.development_code_length ?? null);
        setDevelopmentCodeIsZero(reply.development_code_is_zero === true);
        setSent(true);
        setPasswordVisible(false);
      } else if (resetting) {
        onSignIn(await setPassword(phoneNumber, code, password));
      } else if (accountType) {
        onSignIn(await registerAccount({
          phone: phoneNumber, code, password, account_type: accountType, full_name: fullName.trim(), email: email.trim(),
        }));
      }
    } catch (reason) {
      setError((reason as Error).message);
      setErrorStatus(reason instanceof ApiError ? reason.status : null);
    } finally {
      setBusy(false);
    }
  }

  return <main className="entrance">
    <section className="entrance-form" aria-labelledby="auth-title">
      <header className="auth-navigation">
        <button className="auth-brand subtle" type="button" onClick={onHome} aria-label="Doorline home">
          <DoorlineBrand />
        </button>
        <div className="auth-switch">
          {!resetting && <span>{signingIn ? "New to Doorline?" : "Already have an account?"}</span>}
          <button className="auth-link subtle" type="button" disabled={busy}
            onClick={() => changeMode(signingIn ? "sign_up" : "sign_in")}>
            {signingIn ? "Sign up" : "Sign in"}
          </button>
        </div>
      </header>
      <form className="login" onSubmit={submit}>
        <header className="auth-form-heading">
          <h1 id="auth-title">{title}</h1>
          {!sent && <p>{signingIn ? "Enter your email address or mobile number to continue."
            : signingUp ? "Find a place to buy or rent, or list a property you own."
            : "We’ll send a verification code to the mobile number on your account."}</p>}
        </header>
        {sent ? <>
          <p id="verification-hint">{developmentLength === null
            ? <>Enter the verification code sent to +91 {phone}.</>
            : signingUp && developmentCodeIsZero
              ? <>Development mode. Enter <strong>{"0".repeat(developmentLength)}</strong> to continue.</>
              : <>Development mode. Enter the {developmentLength}-digit development code.</>}</p>
          <label>Verification code
            <input required autoComplete="one-time-code" inputMode="numeric" aria-describedby="verification-hint"
              minLength={developmentLength ?? 4} maxLength={developmentLength ?? 10}
              pattern="[0-9]+" value={code} onChange={event => setCode(event.target.value.replace(/[^0-9]/g, ""))} />
          </label>
        </> : <div className={"auth-fields" + (signingUp ? " auth-fields-paired" : "")}>
          {signingUp && <>
            <fieldset className="account-types">
              <legend>Choose your account type</legend>
              <label className="account-choice"><input type="radio" name="accountType" required
                checked={accountType === "buyer"} onChange={() => setAccountType("buyer")} />
                <span><strong>I’m a buyer</strong><small>Find a home to buy or rent.</small></span>
              </label>
              <label className="account-choice"><input type="radio" name="accountType" required
                checked={accountType === "seller"} onChange={() => setAccountType("seller")} />
                <span><strong>I’m a seller</strong><small>List a property and manage viewings.</small></span>
              </label>
            </fieldset>
            <label>Full name<input required name="name" placeholder="Your full name" autoComplete="name" maxLength={100} value={fullName} onChange={event => setFullName(event.target.value)} /></label>
            <label>Email address<input required type="email" name="email" placeholder="you@example.com" autoComplete="email" maxLength={254} value={email} onChange={event => setEmail(event.target.value)} /></label>
          </>}
          {signingIn ? <label>Email or mobile number
            <input required name="identifier" placeholder="Email address or 10-digit mobile number" autoComplete="username" autoCapitalize="none" spellCheck={false}
              maxLength={254} value={identifier} onChange={event => setIdentifier(event.target.value)} />
          </label> : <label>Mobile number
            <span className="phone-field">
              <span className="phone-prefix" id="phone-prefix">+91</span>
              <input required type="tel" inputMode="numeric" name="phone" placeholder="10-digit mobile number" autoComplete="tel-national"
                aria-describedby="phone-prefix" pattern="[0-9]{10}" title="Enter a 10-digit mobile number"
                value={phone} onChange={event => setPhone(nationalNumber(event.target.value))} />
            </span>
          </label>}
          <div className="password-control">
            <div className="auth-password-label">
              <label htmlFor="account-password">{resetting ? "New password" : "Password"}</label>
              {signingIn && <button type="button" className="auth-link subtle" disabled={busy}
                onClick={() => changeMode("reset_password")}>Forgot password?</button>}
            </div>
            <div className="password-field">
              <input id="account-password" required type={passwordVisible ? "text" : "password"} name="password"
                placeholder={signingIn ? "Enter your password" : "Create a password"}
                autoComplete={signingIn ? "current-password" : "new-password"} spellCheck={false} autoCapitalize="none"
                aria-describedby={signingIn ? undefined : "password-hint"}
                minLength={signingIn ? 1 : 8} maxLength={128} value={password} onChange={event => setPasswordValue(event.target.value)} />
              <button type="button" className="password-toggle" aria-controls="account-password"
                aria-label={passwordVisible ? "Hide password" : "Show password"}
                title={passwordVisible ? "Hide password" : "Show password"}
                onClick={() => setPasswordVisible(visible => !visible)}>
                <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none"
                  stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" />
                  <circle cx="12" cy="12" r="2.5" />
                  {passwordVisible && <path d="M3 3l18 18" />}
                </svg>
              </button>
            </div>
            {!signingIn && <small id="password-hint">Use at least 8 characters.</small>}
          </div>
        </div>}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? "Please wait…" : signingIn ? "Sign in" : sent ? signingUp ? "Verify and create account" : "Verify and save password" : "Send verification code"}</button>
        {resetting && errorStatus === 404 && <button type="button" className="primary" disabled={busy}
          onClick={() => changeMode("sign_up")}>Create an account</button>}
        {sent && <button type="button" className="auth-link auth-back subtle" disabled={busy} onClick={() => { setSent(false); setCode(""); setError(""); setErrorStatus(null); }}>Change mobile number</button>}
      </form>
    </section>
    <aside className="auth-spotlight" aria-labelledby="auth-spotlight-title">
      <div className="auth-spotlight-inner">
        <div className="auth-spotlight-copy">
          <h2 id="auth-spotlight-title">From property search to your first viewing.</h2>
          <p>Tell Doorline what you’re looking for by voice or text. Explore matching listings and request a time to visit.</p>
        </div>
        <figure className="auth-preview">
          <figcaption><DoorlineIcon name="spark" /> Example search</figcaption>
          <p className="auth-preview-query">Find a 2 BHK with covered parking in Coimbatore.</p>
          <div className="auth-preview-listing">
            <img src="/doorline-home.webp" alt="Example home exterior with a covered driveway" />
            <div className="auth-preview-details">
              <div><strong>2 BHK with covered parking</strong><p>Saibaba Colony, Coimbatore</p></div>
              <span>₹26,000 <small>/ month</small></span>
            </div>
          </div>
        </figure>
      </div>
    </aside>
  </main>;
}
