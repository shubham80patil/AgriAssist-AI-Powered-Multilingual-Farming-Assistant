import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  MessageCircle,
  Sprout,
  FlaskConical,
  BookOpen,
  UserRound,
  Landmark,
  LogOut,
  MapPin,
  ArrowRight,
  LandPlot,
  Droplets,
  Pencil,
  Plus,
  Menu,
  X,
  CalendarDays,
  Sparkles,
  ChevronRight,
  NotebookPen,
  Leaf,
} from "lucide-react";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/lora";
import "@fontsource-variable/lora/wght-italic.css";
import "./style.css";
import "./assistant.css";
import {
  Logo,
  api,
  Spin,
  Art,
  age,
  areaUsed,
  acres,
  fmt,
  today,
  languages,
} from "./common";
import Auth from "./Auth";
import { Setup, Editor } from "./Forms";
import Assistant from "./Assistant";
import Schemes from "./Schemes";

const pages = {
  Dashboard: LayoutDashboard,
  "Farm assistant": MessageCircle,
  "My crops": Sprout,
  Nutrients: FlaskConical,
  "Farm log": BookOpen,
  "Farm profile": UserRound,
  "Government Schemes": Landmark,
};

function CropCards({ farm, edit, full, go }) {
  if (!farm.crops.length)
    return (
      <div className="panel empty">
        <Sprout />
        <h3>No crops yet</h3>
        <button className="outline" onClick={() => edit({ type: "crop" })}>
          <Plus size={17} />
          Add crop
        </button>
      </div>
    );
  return (
    <div className="cards">
      {farm.crops.slice(0, full ? undefined : 3).map((c) => (
        <article key={c.id} className="crop panel">
          <div className="row">
            <Art name={c.name} />
            <div>
              <h3>{c.name}</h3>
              <small>{c.variety || acres(c.area)}</small>
            </div>
            <button
              className="icon"
              aria-label={"Edit " + c.name}
              onClick={() => edit({ type: "crop", item: c })}
            >
              <Pencil size={16} />
            </button>
          </div>
          <div className="between">
            <span>
              <LandPlot />
              {acres(c.area)}
            </span>
            <span>
              <CalendarDays />
              {age(c)} days
            </span>
          </div>
          {full && (
            <>
              <p>
                Planted {fmt(c.planted)} · {c.irrigation}
              </p>
              {c.notes && <p>{c.notes}</p>}
              <button className="text" onClick={() => go("Farm log", c.id)}>
                View activity <ArrowRight size={15} />
              </button>
            </>
          )}
        </article>
      ))}
    </div>
  );
}

function Activities({ farm, edit, nutrients, short, filter }) {
  const records = farm.entries
    .filter(
      (e) =>
        (!nutrients || e.kind === "Nutrient") &&
        (!filter || filter === e.cropId),
    )
    .reverse()
    .sort((a, b) => b.on.localeCompare(a.on));
  return (
    <div className="panel log">
      {records.length ? (
        records.slice(0, short ? 4 : undefined).map((e) => {
          const Icon = {
            Nutrient: FlaskConical,
            Irrigation: Droplets,
            Observation: NotebookPen,
          }[e.kind];
          const crop = farm.crops.find((c) => c.id === e.cropId);
          return (
            <button
              className="entry"
              key={e.id}
              onClick={() => edit({ type: "entry", item: e, kind: e.kind })}
            >
              <span className={"badge " + e.kind}>
                <Icon size={20} />
              </span>
              <div>
                <strong>
                  {e.product}
                  {e.amount ? " · " + e.amount : ""}
                </strong>
                <small>
                  {crop.name} {crop.variety} · {e.kind}
                </small>
                {!short && <p>{e.reason}</p>}
              </div>
              <small>{fmt(e.on)}</small>
              <ChevronRight size={17} />
            </button>
          );
        })
      ) : (
        <div className="empty">
          No {nutrients ? "nutrients" : "activities"} recorded yet.
        </div>
      )}
    </div>
  );
}

function Home({ farm, edit, go }) {
  const used = areaUsed(farm);
  return (
    <>
      <section className="banner">
        <div>
          <span>
            <MapPin size={16} />
            {farm.location}, {farm.state}
          </span>
          <h1>Welcome, {farm.name.split(" ")[0]}!</h1>
          <p>What would you like to know about your farm?</p>
          <button className="primary" onClick={() => go("Farm assistant")}>
            <Sparkles size={17} />
            Ask farm assistant
            <ArrowRight size={16} />
          </button>
        </div>
      </section>
      <div className="stats panel">
        {[
          [LandPlot, "Total land", acres(farm.area)],
          [Leaf, "Cultivated", acres(used)],
          [Sprout, "Active crops", farm.crops.length],
          [Droplets, "Water source", farm.water],
        ].map(([Icon, title, v]) => (
          <div key={title} className="row">
            <span className="badge">
              <Icon size={23} />
            </span>
            <div>
              <small>{title}</small>
              <h3>{v}</h3>
            </div>
          </div>
        ))}
      </div>
      <div className="between section">
        <h2>My crops</h2>
        <button className="text" onClick={() => go("My crops")}>
          View all <ArrowRight size={16} />
        </button>
      </div>
      <CropCards {...{ farm, edit, go }} />
      <div className="between section">
        <h2>Recent activity</h2>
        <button className="text" onClick={() => go("Farm log")}>
          Farm log <ArrowRight size={16} />
        </button>
      </div>
      <Activities {...{ farm, edit }} short />
    </>
  );
}

function Dashboard({ user, save, logout, setUser }) {
  const { farm } = user;
  const [page, pageTo] = useState("Dashboard"),
    [menu, open] = useState(false),
    [dialog, edit] = useState(null),
    [filter, byCrop] = useState("");
  function go(p, id = "") {
    pageTo(p);
    byCrop(id);
    open(false);
    window.scrollTo(0, 0);
  }
  const nutrients = page === "Nutrients",
    crops = page === "My crops",
    profile = page === "Farm profile",
    home = page === "Dashboard",
    chat = page === "Farm assistant";
  const share = { farm, edit, go };
  return (
    <div className="layout">
      {menu && <div className="shade" onClick={() => open(false)} />}
      <aside className={menu ? "open" : ""}>
        <div className="between">
          <Logo />
          <button
            className="mobile icon"
            aria-label="Close menu"
            onClick={() => open(false)}
          >
            <X />
          </button>
        </div>
        <nav>
          {Object.entries(pages).map(([name, Icon]) => (
            <button
              key={name}
              className={page === name ? "active" : ""}
              onClick={() => go(name)}
            >
              <Icon size={20} />
              {name}
            </button>
          ))}
        </nav>
        <div className="account">
          <button className="row" onClick={() => go("Farm profile")}>
            <b>{farm.name[0]}</b>
            <div>
              <strong>{farm.name}</strong>
              <small>{user.email || "Demo farm"}</small>
            </div>
          </button>
          <button className="signout" onClick={logout}>
            <LogOut size={18} />
            Sign out
          </button>
        </div>
      </aside>
      <main className={"workspace " + (chat ? "chat" : "")}>
        <header>
          <button
            className="mobile icon"
            aria-label="Open menu"
            onClick={() => open(true)}
          >
            <Menu />
          </button>
          <h2>{page}</h2>
          <span className="date">
            <CalendarDays size={17} />
            {fmt(today())}
          </span>
        </header>
        {chat ? (
          <Assistant {...{ user, setUser }} />
        ) : (
          <div className="content">
            {home ? (
              <Home {...share} />
            ) : page === "Government Schemes" ? (
              <Schemes farm={farm} go={go} key={user.revision} />
            ) : profile ? (
              <section className="panel profile">
                <div className="between">
                  <h2>{farm.name}</h2>
                  <button
                    className="outline"
                    onClick={() => edit({ type: "profile" })}
                  >
                    <Pencil size={17} />
                    Edit profile
                  </button>
                </div>
                <dl>
                  {Object.entries({
                    Email: user.email || "Demo account",
                    "Assistant language": languages[farm.language],
                    "Village or city": farm.location,
                    District: farm.district,
                    State: farm.state,
                    "Total area": acres(farm.area),
                    "Soil type": farm.soil,
                    "Water source": farm.water,
                    Crops: farm.crops.length,
                  }).map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ) : (
              <>
                <div className="between toolbar">
                  {crops ? (
                    <strong>
                      {areaUsed(farm)} of {farm.area} acres planted
                    </strong>
                  ) : (
                    <select
                      aria-label="Filter by crop"
                      value={filter}
                      onChange={(e) => byCrop(e.target.value)}
                    >
                      <option value="">All crops</option>
                      {farm.crops.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} {c.variety}
                        </option>
                      ))}
                    </select>
                  )}
                  {crops || !farm.crops.length ? (
                    <button
                      className="primary"
                      onClick={() => edit({ type: "crop" })}
                    >
                      <Plus size={18} />
                      Add crop
                    </button>
                  ) : (
                    <button
                      className="primary"
                      onClick={() =>
                        edit({
                          type: "entry",
                          cropId: filter,
                          kind: nutrients ? "Nutrient" : "Observation",
                        })
                      }
                    >
                      <Plus size={18} />
                      {nutrients ? "Add nutrient" : "Log activity"}
                    </button>
                  )}
                </div>
                {crops ? (
                  <CropCards {...share} full />
                ) : (
                  <Activities
                    {...share}
                    nutrients={nutrients}
                    filter={filter}
                  />
                )}
              </>
            )}
          </div>
        )}
      </main>
      {dialog && (
        <Editor {...{ dialog, farm, save }} close={() => edit(null)} />
      )}
    </div>
  );
}
function App() {
  const [user, setUser] = useState(undefined),
    [lang, setLang] = useState("en"),
    [err, fail] = useState("");
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [!!user, !!user?.farm]);
  useEffect(() => {
    const refresh = (e) => {
      if (e.key === "agri-account") window.location.reload();
    };
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, []);
  async function load() {
    setUser(await api("me"));
  }
  useEffect(() => {
    load().catch((e) => {
      if (e.message === "Please sign in again.") setUser(null);
      else fail(e.message);
    });
  }, []);
  async function save(farm) {
    const result = await api("farm?revision=" + user.revision, farm, "PUT");
    setUser((u) => ({ ...u, ...result }));
  }
  async function logout() {
    try {
      await api("logout", {});
      setUser(null);
    } catch (e) {
      alert(e.message);
    }
  }
  if (err)
    return (
      <div role="alert">
        {err} <button onClick={() => location.reload()}>Retry</button>
      </div>
    );
  if (user === undefined)
    return (
      <div className="empty">
        <Spin />
      </div>
    );
  if (!user) return <Auth {...{ load, lang, setLang }} />;
  if (!user.farm) return <Setup name={user.name} {...{ save, logout, lang }} />;
  return <Dashboard {...{ user, setUser, save, logout }} />;
}
createRoot(document.getElementById("root")).render(<App />);
