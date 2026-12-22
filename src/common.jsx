import { Sprout, Globe2, ChevronDown, LoaderCircle } from "lucide-react";

export const languages = { en: "English", hi: "हिन्दी", kn: "ಕನ್ನಡ" };
export function Language({ lang, setLang, disabled }) {
  return (
    <label className="lang">
      <Globe2 size={17} />
      {languages[lang]}
      <ChevronDown size={15} />
      <select
        aria-label="Language"
        value={lang}
        disabled={disabled}
        onChange={(e) => setLang(e.target.value)}
      >
        {Object.entries(languages).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Logo() {
  return (
    <div className="brand">
      <img src="/brand.svg" width="40" alt="" />
      AgriAssist
    </div>
  );
}
export const today = () =>
  new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Kolkata" });
export const fmt = (d) =>
  new Date(d + "T00:00:00").toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
export const age = (c) =>
  Math.round((Date.parse(today()) - Date.parse(c.planted)) / 86400000);
export const uid = () => crypto.randomUUID();
export const emptyCrop = () => ({
  id: uid(),
  name: "",
  variety: "",
  area: "",
  planted: "",
  irrigation: "Drip",
  notes: "",
});
export const acres = (n) => n + (Number(n) === 1 ? " acre" : " acres");
export const areaUsed = (f) =>
  Number(f.crops.reduce((n, c) => n + Number(c.area), 0).toFixed(4));
export function Art({ name = "" }) {
  const i = [
    /paddy|rice|ಭತ್ತ|धान/i,
    /tomato|ಟೊಮ|टमाटर/i,
    /maize|corn|ಮೆಕ್ಕೆ|मक्का/i,
    /ragi|ರಾಗಿ|रागी/i,
  ].findIndex((r) => r.test(name));
  return (
    <div className={"art art" + i} role="img" aria-label={name}>
      {i < 0 && <Sprout size={34} />}
    </div>
  );
}
export function Spin() {
  return <LoaderCircle size={22} className="spin" />;
}
export async function api(path, data, method) {
  const binary = data instanceof ArrayBuffer;
  const r = await fetch("/api/" + path, {
    method: method || (data ? "POST" : "GET"),
    headers: data
      ? {
          "Content-Type": binary
            ? "application/octet-stream"
            : "application/json",
        }
      : {},
    body: binary ? data : JSON.stringify(data),
  });
  const result = await r
    .json()
    .catch(() => ({ detail: "The server is unavailable. Please try again." }));
  if (!r.ok) {
    if (r.status === 401 && !["login", "me"].includes(path))
      window.location.reload();
    throw Error(
      Array.isArray(result.detail)
        ? result.detail[0].msg.replace("Value error, ", "")
        : result.detail,
    );
  }
  if (["signup", "demo", "login", "logout"].includes(path))
    localStorage.setItem("agri-account", String(Date.now()));
  return result;
}
export function Field({
  label,
  obj,
  field,
  change,
  options,
  type = "text",
  optional = false,
  ...props
}) {
  const attrs = {
    required: !optional,
    value: obj[field],
    onChange: (e) => change({ ...obj, [field]: e.target.value }),
  };
  return (
    <label>
      {label}
      {options ? (
        <select {...attrs} {...props}>
          {options.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      ) : type === "textarea" ? (
        <textarea maxLength={500} rows={3} {...attrs} {...props} />
      ) : (
        <input
          type={type}
          maxLength={100}
          {...(type === "number"
            ? { min: 0.0001, step: 0.0001, max: 100000 }
            : {})}
          {...attrs}
          {...props}
        />
      )}
    </label>
  );
}
