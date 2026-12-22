import { useState } from "react";
import {
  Mail,
  LockKeyhole,
  Eye,
  EyeOff,
  ArrowRight,
  UserRound,
  Tractor,
} from "lucide-react";
import { api, Logo, Language, Spin } from "./common";
const copy = {
  en: [
    "Welcome back",
    "Sign in to manage your farm and get personalised advice.",
    "Email address",
    "Password",
    "Remember me",
    "Sign in",
    "or",
    "Explore demo farm",
    "New to AgriAssist?",
    "Create account",
    "Full name",
    "Already have an account?",
    "Create your account",
    "Set up your personal farm profile in a few steps.",
    "Enter your email",
    "Enter your password",
    "At least 8 characters",
    "Smarter farming,",
    "rooted in your land.",
  ],
  hi: [
    "स्वागत है",
    "अपने खेत की देखभाल और सलाह के लिए साइन इन करें।",
    "ईमेल पता",
    "पासवर्ड",
    "मुझे याद रखें",
    "साइन इन करें",
    "या",
    "डेमो फ़ार्म देखें",
    "नए किसान हैं?",
    "खाता बनाएँ",
    "पूरा नाम",
    "पहले से खाता है?",
    "अपना खाता बनाएँ",
    "कुछ चरणों में अपने खेत का विवरण दर्ज करें।",
    "ईमेल दर्ज करें",
    "पासवर्ड दर्ज करें",
    "कम से कम 8 अक्षर",
    "बेहतर खेती,",
    "आपकी ज़मीन के लिए।",
  ],
  kn: [
    "ಮತ್ತೆ ಸ್ವಾಗತ",
    "ನಿಮ್ಮ ಕೃಷಿ ನಿರ್ವಹಣೆ ಮತ್ತು ಸಲಹೆಗಾಗಿ ಲಾಗಿನ್ ಮಾಡಿ.",
    "ಇಮೇಲ್ ವಿಳಾಸ",
    "ಪಾಸ್‌ವರ್ಡ್",
    "ನನ್ನನ್ನು ನೆನಪಿಡಿ",
    "ಲಾಗಿನ್ ಮಾಡಿ",
    "ಅಥವಾ",
    "ಮಾದರಿ ಕೃಷಿ ನೋಡಿ",
    "ಹೊಸ ಬಳಕೆದಾರರೇ?",
    "ಖಾತೆ ರಚಿಸಿ",
    "ಪೂರ್ಣ ಹೆಸರು",
    "ಈಗಾಗಲೇ ಖಾತೆ ಇದೆಯೇ?",
    "ನಿಮ್ಮ ಖಾತೆ ರಚಿಸಿ",
    "ನಿಮ್ಮ ಜಮೀನಿನ ವಿವರಗಳನ್ನು ನಮೂದಿಸಿ.",
    "ಇಮೇಲ್ ನಮೂದಿಸಿ",
    "ಪಾಸ್‌ವರ್ಡ್ ನಮೂದಿಸಿ",
    "ಕನಿಷ್ಠ 8 ಅಕ್ಷರಗಳು",
    "ಉತ್ತಮ ಕೃಷಿ,",
    "ನಿಮ್ಮ ಭೂಮಿಗೆ ತಕ್ಕಂತೆ.",
  ],
};
export default function Auth({ load, lang, setLang }) {
  const [signup, toggle] = useState(false),
    [show, reveal] = useState(false),
    [error, fail] = useState(""),
    [busy, wait] = useState("");
  const t = copy[lang];
  async function submit(path, data) {
    fail("");
    wait(path);
    try {
      await api(path, data);
      await load();
    } catch (e) {
      fail(e.message);
    } finally {
      wait("");
    }
  }
  return (
    <main className="auth" lang={lang}>
      <div className="scenery">
        <h2>
          {t[17]}
          <br />
          <em>{t[18]}</em>
        </h2>
      </div>
      <section className="login">
        <header>
          <Logo />
          <Language {...{ lang, setLang }} />
        </header>
        <form
          key={String(signup)}
          onSubmit={(e) => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.target));
            submit(signup ? "signup" : "login", {
              ...data,
              remember: !!data.remember,
            });
          }}
        >
          <h1>{t[signup ? 12 : 0]}</h1>
          <p>{t[signup ? 13 : 1]}</p>
          {signup && (
            <label>
              {t[10]}
              <div className="input">
                <UserRound />
                <input
                  required
                  name="name"
                  autoComplete="name"
                  placeholder={t[10]}
                  maxLength={100}
                />
              </div>
            </label>
          )}
          <label>
            {t[2]}
            <div className="input">
              <Mail />
              <input
                type="email"
                name="email"
                required
                placeholder={t[14]}
                autoComplete="email"
                maxLength={254}
              />
            </div>
          </label>
          <label>
            {t[3]}
            <div className="input">
              <LockKeyhole />
              <input
                type={show ? "text" : "password"}
                name="password"
                placeholder={t[signup ? 16 : 15]}
                autoComplete={signup ? "new-password" : "current-password"}
                required
                minLength={8}
                maxLength={128}
              />
              <button
                type="button"
                className="icon"
                aria-label={show ? "Hide password" : "Show password"}
                onClick={() => reveal(!show)}
              >
                {show ? <EyeOff /> : <Eye />}
              </button>
            </div>
          </label>
          {!signup && (
            <label className="check">
              <input type="checkbox" name="remember" />
              {t[4]}
            </label>
          )}
          {error && <div role="alert">{error}</div>}
          <button className="primary" disabled={!!busy}>
            {busy && busy !== "demo" ? (
              <Spin />
            ) : (
              <>
                {t[signup ? 9 : 5]}
                <ArrowRight size={19} />
              </>
            )}
          </button>
          {!signup && (
            <>
              <div className="divider">{t[6]}</div>
              <button
                type="button"
                className="outline"
                disabled={!!busy}
                onClick={() => submit("demo", {})}
              >
                {busy === "demo" ? (
                  <Spin />
                ) : (
                  <>
                    <Tractor size={21} />
                    {t[7]}
                  </>
                )}
              </button>
            </>
          )}
          <div className="switch">
            {t[signup ? 11 : 8]}{" "}
            <button
              className="text"
              type="button"
              onClick={() => {
                toggle(!signup);
                fail("");
                reveal(false);
              }}
            >
              {t[signup ? 5 : 9]}
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}
