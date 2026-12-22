import { useState, useEffect, useRef } from "react";
import { ArrowRight, ArrowLeft, X, Trash2, Sprout } from "lucide-react";
import {
  emptyCrop,
  Field,
  Logo,
  Spin,
  uid,
  areaUsed,
  today,
  languages,
} from "./common";

function ProfileFields({ obj, change }) {
  const attrs = { obj, change };
  return (
    <div className="grid">
      <Field label="Full name" field="name" {...attrs} />
      <label>
        Assistant language
        <select
          value={obj.language}
          onChange={(e) => change({ ...obj, language: e.target.value })}
        >
          {Object.entries(languages).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <Field
        label="Village or city"
        field="location"
        placeholder="e.g. Pandavapura"
        {...attrs}
      />
      <Field
        label="District"
        field="district"
        placeholder="e.g. Mandya"
        {...attrs}
      />
      <Field label="State" field="state" {...attrs} />
      <Field
        label="Total land (acres)"
        field="area"
        type="number"
        placeholder="e.g. 4.5"
        {...attrs}
      />
      <Field
        label="Main water source"
        field="water"
        options={[
          "Borewell",
          "Rainfall",
          "Canal",
          "Open well",
          "Pond",
          "River",
          "Tank",
          "Mixed",
          "Other",
        ]}
        {...attrs}
      />
      <Field
        label="Soil type"
        field="soil"
        options={[
          "Unknown",
          "Red soil",
          "Black soil",
          "Alluvial",
          "Sandy",
          "Loam",
          "Clay",
          "Clay loam",
          "Sandy loam",
          "Laterite",
          "Mixed",
        ]}
        {...attrs}
      />
    </div>
  );
}
function CropFields({ obj, change }) {
  const attrs = { obj, change };
  return (
    <>
      <div className="grid">
        <Field
          label="Crop name"
          field="name"
          placeholder="e.g. Paddy"
          list="suggestions"
          {...attrs}
        />
        <Field
          label="Variety (optional)"
          field="variety"
          placeholder="e.g. MTU 1001"
          optional
          {...attrs}
        />
        <Field label="Area (acres)" field="area" type="number" {...attrs} />
        <Field
          label="Planting date"
          field="planted"
          type="date"
          max={today()}
          {...attrs}
        />
      </div>
      <datalist id="suggestions">
        {[
          "Paddy",
          "Tomato",
          "Maize",
          "Ragi",
          "Wheat",
          "Chilli",
          "Groundnut",
          "Sugarcane",
          "Cotton",
          "Banana",
        ].map((c) => (
          <option key={c}>{c}</option>
        ))}
      </datalist>
      <Field
        label="Irrigation method"
        field="irrigation"
        options={[
          "Drip",
          "Flood",
          "Rainfed",
          "Sprinkler",
          "Furrow",
          "Manual",
          "Other",
        ]}
        {...attrs}
      />
      <Field
        label="Field notes (optional)"
        field="notes"
        type="textarea"
        placeholder="Plot name, growth stage, soil test results or concerns"
        optional
        {...attrs}
      />
    </>
  );
}
export function Setup({ name, lang, save, logout }) {
  const [farm, update] = useState({
    name,
    location: "",
    district: "",
    state: "Karnataka",
    area: "",
    water: "Borewell",
    soil: "Unknown",
    language: lang,
    crops: [emptyCrop()],
    entries: [],
  });
  const [count, setCount] = useState(1),
    [step, go] = useState(0),
    [err, fail] = useState(""),
    [busy, wait] = useState(false);
  const current = farm.crops[step - 1],
    total = Number(count);
  async function next(e) {
    e.preventDefault();
    fail("");
    if (!step) {
      update({
        ...farm,
        crops: Array.from(
          { length: total },
          (_, i) => farm.crops[i] || emptyCrop(),
        ),
      });
    } else if (
      areaUsed({ ...farm, crops: farm.crops.slice(0, step) }) >
      Number(farm.area)
    ) {
      fail("Crop area exceeds your total land. Check the acreage.");
      return;
    }
    if (step < total) {
      go(step + 1);
      window.scrollTo(0, 0);
      return;
    }
    wait(true);
    try {
      await save(farm);
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="setup">
      <header>
        <Logo />
        <button className="text" onClick={logout}>
          Sign out
        </button>
      </header>
      <form className="panel" onSubmit={next}>
        <span className="tag">
          <Sprout size={16} />
          Step {step + 1} of {total + 1}
        </span>
        <h1>
          {step ? "Crop " + step + " of " + total : "Tell us about your farm"}
        </h1>
        <p>
          {step
            ? areaUsed(farm) + " of " + farm.area + " acres allocated"
            : "Your assistant will use these details to personalise its advice."}
        </p>
        {step ? (
          <CropFields
            key={step}
            obj={current}
            change={(v) =>
              update({
                ...farm,
                crops: farm.crops.map((c) => (c.id === v.id ? v : c)),
              })
            }
          />
        ) : (
          <>
            <ProfileFields obj={farm} change={update} />
            <label>
              How many crops are growing now?
              <input
                type="number"
                min={0}
                max={100}
                required
                value={count}
                onChange={(e) => setCount(e.target.value)}
              />
            </label>
          </>
        )}
        {err && <div role="alert">{err}</div>}
        <div className="actions">
          {step > 0 && (
            <button
              type="button"
              onClick={() => {
                fail("");
                go(step - 1);
              }}
              className="outline"
            >
              <ArrowLeft size={18} />
              Back
            </button>
          )}
          <button disabled={busy} className="primary">
            {busy ? <Spin /> : step === total ? "Open dashboard" : "Continue"}
            <ArrowRight size={18} />
          </button>
        </div>
      </form>
    </div>
  );
}
function EntryFields({ obj, change, farm }) {
  const attrs = { obj, change },
    nut = obj.kind === "Nutrient";
  return (
    <>
      <div className="grid">
        <label>
          Crop
          <select
            required
            value={obj.cropId}
            onChange={(e) => change({ ...obj, cropId: e.target.value })}
          >
            {farm.crops.map((c) => (
              <option value={c.id} key={c.id}>
                {c.name} {c.variety} · {c.area} ac
              </option>
            ))}
          </select>
        </label>
        <Field
          label="Date"
          type="date"
          field="on"
          min={farm.crops.find((c) => c.id === obj.cropId)?.planted}
          max={today()}
          {...attrs}
        />
      </div>
      <Field
        label="Activity"
        field="kind"
        options={["Nutrient", "Irrigation", "Observation"]}
        {...attrs}
      />
      <Field
        label={nut ? "Fertilizer or nutrient" : "Activity title"}
        placeholder={nut ? "e.g. Vermicompost" : "e.g. Leaf check"}
        field="product"
        {...attrs}
      />
      <Field
        label={nut ? "Quantity and unit" : "Amount or duration (optional)"}
        optional={!nut}
        field="amount"
        maxLength={80}
        placeholder={nut ? "e.g. 25 kg" : "e.g. 45 minutes"}
        {...attrs}
      />
      <Field
        label={nut ? "Why was it applied?" : "Details and reason"}
        field="reason"
        type="textarea"
        {...attrs}
      />
    </>
  );
}
export function Editor({ dialog, close, farm, save }) {
  const { type, item, kind } = dialog,
    profile = type === "profile",
    crop = type === "crop",
    key = crop ? "crops" : "entries";
  const [obj, change] = useState(
    () =>
      item ||
      (profile
        ? farm
        : crop
          ? emptyCrop()
          : {
              id: uid(),
              kind: kind || "Nutrient",
              cropId: dialog.cropId || farm.crops[0]?.id || "",
              on: today(),
              product: "",
              amount: "",
              reason: "",
            }),
  );
  const [err, fail] = useState(""),
    [busy, wait] = useState(false);
  const ref = useRef();
  useEffect(() => {
    ref.current.showModal();
  }, []);
  async function apply(remove) {
    if (remove && crop && farm.entries.some((e) => e.cropId === item.id)) {
      fail("Remove this crop’s log entries first.");
      return;
    }
    if (remove && !confirm("Delete this record permanently?")) return;
    const records = farm[key];
    const next = profile
      ? obj
      : {
          ...farm,
          [key]: remove
            ? records.filter((r) => r.id !== obj.id)
            : item
              ? records.map((r) => (r.id === obj.id ? obj : r))
              : [...records, obj],
        };
    wait(true);
    try {
      await save(next);
      close();
    } catch (e) {
      fail(e.message);
      wait(false);
    }
  }
  const fields = { obj, change, farm };
  return (
    <dialog ref={ref} onCancel={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          apply(false);
        }}
      >
        <div className="between">
          <h2>
            {profile
              ? "Farm profile"
              : (item ? "Edit " : "Add ") +
                (crop ? "crop" : kind === "Nutrient" ? "nutrient" : "activity")}
          </h2>
          <button
            type="button"
            className="icon"
            aria-label="Close"
            onClick={close}
          >
            <X />
          </button>
        </div>
        {profile ? (
          <ProfileFields {...fields} />
        ) : crop ? (
          <CropFields {...fields} />
        ) : (
          <EntryFields {...fields} />
        )}
        {err && <div role="alert">{err}</div>}
        <div className="actions">
          {item && (
            <button
              type="button"
              className="text danger"
              disabled={busy}
              onClick={() => apply(true)}
            >
              <Trash2 size={16} />
              Delete
            </button>
          )}
          <button className="primary" disabled={busy}>
            {busy ? <Spin /> : "Save changes"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
