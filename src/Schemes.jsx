import { useEffect, useState } from "react";
import {
  ExternalLink,
  MapPin,
  RefreshCw,
  Sparkles,
  Landmark,
  ShieldCheck,
  HandCoins,
  Sprout,
  Droplets,
} from "lucide-react";
import { api, Spin } from "./common";
import "./schemes.css";

const icons = {
  "Income support": HandCoins,
  Irrigation: Droplets,
  "Water conservation": Droplets,
  "Crop insurance": ShieldCheck,
  "Soil testing": Sprout,
};

// Keep repeated visits to the same saved farm from spending another Gemini call.
// A profile edit replaces the farm object, and sign-out releases it.
const requests = new WeakMap();
function guidanceFor(farm, refresh) {
  if (!refresh && requests.has(farm)) return requests.get(farm);
  const pending = api("schemes", {})
    .then(({ guidance }) => guidance)
    .catch(() => null);
  requests.set(farm, pending);
  pending.then((result) => {
    if (!result && requests.get(farm) === pending) requests.delete(farm);
  });
  return pending;
}

function SchemeCard({ scheme, question }) {
  const Icon = icons[scheme.category] || Landmark;
  return (
    <article className="panel scheme-card">
      <div className="row">
        <span className={"badge " + (scheme.state ? "state-badge" : "")}>
          <Icon size={22} />
        </span>
        <div>
          <small>
            {scheme.state || "Central government"} · {scheme.category}
          </small>
          <h3>{scheme.name}</h3>
        </div>
      </div>
      <p>{scheme.detail}</p>
      {question && (
        <div className="scheme-question">
          <strong>
            <Sparkles size={15} /> What to ask
          </strong>
          {question}
        </div>
      )}
      <a
        href={scheme.url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={"Official details for " + scheme.name}
      >
        Official details <ExternalLink size={15} />
      </a>
    </article>
  );
}

export default function Schemes({ farm, go }) {
  const [schemes, setSchemes] = useState(null);
  const [error, setError] = useState("");
  const [guidance, setGuidance] = useState(undefined);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    setError("");
    setGuidance(undefined);
    api("schemes")
      .then(({ schemes }) => {
        if (!active) return;
        setSchemes(schemes);
        guidanceFor(farm, attempt > 0).then((result) => {
          if (active) setGuidance(result);
        });
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [farm, attempt]);

  const location = [
    ...new Set([farm.location, farm.district, farm.state]),
  ].join(", ");
  const local = guidance?.local || [];
  const busy = guidance === undefined && !error;
  return (
    <section className="schemes">
      <div className="between scheme-heading">
        <div>
          <h2>
            <MapPin size={22} />
            {location}
          </h2>
          <p>
            Check eligibility and application dates on the official portals.
          </p>
        </div>
        <button className="outline" onClick={() => go("Farm profile")}>
          View farm profile
        </button>
      </div>
      {error ? (
        <div role="alert">
          {error} <button onClick={() => retry(attempt + 1)}>Try again</button>
        </div>
      ) : (
        <div className="between scheme-status">
          <span role="status">
            {busy ? (
              <>
                <Spin />
                {schemes
                  ? "Gemini is checking your farm details…"
                  : "Finding schemes…"}
              </>
            ) : guidance ? (
              <>
                <Sparkles size={17} />
                Gemini suggestions for your farm
              </>
            ) : (
              "Showing official schemes only. Gemini suggestions are unavailable."
            )}
          </span>
          {!busy && (
            <button className="text" onClick={() => retry(attempt + 1)}>
              <RefreshCw size={15} />
              {guidance ? "Refresh" : "Try again"}
            </button>
          )}
        </div>
      )}
      <div className="scheme-grid">
        {schemes?.map((scheme) => (
          <SchemeCard
            key={scheme.id}
            scheme={scheme}
            question={guidance?.checks[scheme.id]}
          />
        ))}
      </div>
      {local.length > 0 && (
        <section className="scheme-local">
          <h2>Other schemes to check in {farm.state}</h2>
          <p>
            Gemini suggested these programmes. Confirm availability with your
            district agriculture office.
          </p>
          <div className="panel">
            {local.map(({ name, detail }) => (
              <article key={name}>
                <h3>{name}</h3>
                <p>{detail}</p>
              </article>
            ))}
          </div>
        </section>
      )}
      <a
        className="scheme-directory"
        href="https://search.myscheme.gov.in/"
        target="_blank"
        rel="noopener noreferrer"
      >
        Find more schemes on myScheme <ExternalLink size={15} />
      </a>
    </section>
  );
}
