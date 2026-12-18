import { useState } from "react";
import type { Account } from "../lib/client";
import { DoorlineBrand } from "./doorline-brand";
import { DoorlineIcon } from "./doorline-icon";
import { SignInForm } from "./auth/sign-in-form";

type PublicScreen = "home" | "sign_in" | "sign_up";

const features = [
  { icon: "spark", title: "Search by voice or text", body: "Describe your budget, neighbourhood, and must-haves." },
  { icon: "calendar", title: "Request a viewing", body: "Choose a time and track the owner’s response." },
  { icon: "home", title: "List a property", body: "Publish listings and manage enquiries in one place." },
] as const;

export function PublicEntry({ onSignIn }: { onSignIn: (account: Account) => void }) {
  const [screen, setScreen] = useState<PublicScreen>("home");

  function navigate(next: PublicScreen) {
    setScreen(next);
    window.scrollTo({ top: 0 });
  }

  if (screen !== "home") {
    return <SignInForm key={screen} initialMode={screen} onSignIn={onSignIn} onHome={() => navigate("home")} />;
  }

  return <div className="public-entry">
    <header className="public-header">
      <div className="public-nav">
        <button className="public-brand subtle" type="button" onClick={() => navigate("home")} aria-label="Doorline home">
          <DoorlineBrand />
        </button>
        <nav aria-label="Account access">
          <button className="subtle" type="button" onClick={() => navigate("sign_in")}>Sign in</button>
          <button className="primary" type="button" onClick={() => navigate("sign_up")}>Sign up</button>
        </nav>
      </div>
    </header>
    <main className="public-main">
      <section className="public-landing">
        <div className="landing-copy">
          <p className="landing-label"><DoorlineIcon name="spark" /> AI property assistant</p>
          <h1>Find your next home <span>in a conversation.</span></h1>
          <p>Describe the place you want by voice or text. Doorline helps you discover properties and book a viewing.</p>
          <div className="landing-actions">
            <button className="primary" type="button" onClick={() => navigate("sign_up")}>Get started <DoorlineIcon name="arrow" /></button>
            <button type="button" onClick={() => navigate("sign_in")}>Sign in</button>
          </div>
        </div>
        <section className="landing-preview" aria-label="Example property search">
          <header>
            <span className="landing-mark"><DoorlineIcon name="spark" /></span>
            <div><strong>Doorline AI</strong><small>Example conversation</small></div>
          </header>
          <div className="landing-preview-body">
            <p className="landing-question">Find me a 2 BHK with covered parking in Coimbatore.</p>
            <p className="landing-answer"><DoorlineIcon name="spark" /> Here’s a match in Saibaba Colony.</p>
            <article className="landing-listing">
              <img src="/doorline-home.webp" alt="Sample residential property exterior" />
              <div>
                <small>Saibaba Colony · Coimbatore</small>
                <h2>Garden View Apartment</h2>
                <div className="line"><span>2 BHK · 1,120 sq ft</span><strong>₹26,000 / mo</strong></div>
              </div>
            </article>
          </div>
          <div className="landing-preview-input" aria-hidden="true">
            <span>Ask about a home…</span><DoorlineIcon name="mic" />
            <span className="landing-preview-send"><DoorlineIcon name="send" /></span>
          </div>
        </section>
      </section>
      <section className="landing-features" aria-label="What you can do on Doorline">
        {features.map(feature => <article key={feature.title}>
          <span className="landing-mark"><DoorlineIcon name={feature.icon} /></span>
          <div><h2>{feature.title}</h2><p>{feature.body}</p></div>
        </article>)}
      </section>
    </main>
  </div>;
}
