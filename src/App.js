import { useState, useEffect, useRef } from "react";

const STORAGE_KEY = "kbju-diary-data-v2";
const GOALS_KEY = "kbju-diary-goals-v2";
const FAVORITES_KEY = "kbju-diary-favorites-v2";

const DEFAULT_GOALS = { calories: 2000, protein: 120, fat: 65, carbs: 250 };

function getTodayKey() {
  return new Date().toISOString().slice(0, 10);
}

function parseAIResponse(text) {
  try {
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) return JSON.parse(jsonMatch[0]);
  } catch {}
  return null;
}

async function analyzeFood(description) {
  const response = await fetch("/api/claude", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-6",
      max_tokens: 1000,
      system: `Ты — эксперт по питанию. Пользователь описывает еду, ты возвращаешь КБЖУ.
Верни ТОЛЬКО JSON без пояснений, без markdown:
{
  "name": "краткое название (до 30 символов)",
  "calories": число,
  "protein": число,
  "fat": число,
  "carbs": число
}
Все числа — целые. Если граммовка не указана — предположи стандартную порцию.`,
      messages: [{ role: "user", content: description }],
    }),
  });
  const data = await response.json();
  const text = data.content?.map(i => i.text || "").join("\n") || "";
  return parseAIResponse(text);
}

function MacroBar({ label, value, goal, color }) {
  const pct = Math.min((value / goal) * 100, 100);
  const over = value > goal;
  return (
    <div style={{ marginBottom: 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 3 }}>
        <span style={{ color: "#64748b" }}>{label}</span>
        <span style={{ color: over ? "#f87171" : "#94a3b8" }}>{Math.round(value)}<span style={{ color: "#334155" }}>/{goal}г</span></span>
      </div>
      <div style={{ height: 5, borderRadius: 3, background: "#1e293b", overflow: "hidden" }}>
        <div style={{ height: "100%", width: `${pct}%`, borderRadius: 3, background: over ? "#f87171" : color, transition: "width 0.4s ease" }} />
      </div>
    </div>
  );
}

function CalorieRing({ value, goal }) {
  const pct = Math.min(value / goal, 1);
  const r = 48;
  const circ = 2 * Math.PI * r;
  const over = value > goal;
  const color = over ? "#f87171" : pct > 0.85 ? "#fb923c" : "#34d399";
  return (
    <div style={{ position: "relative", width: 116, height: 116, flexShrink: 0 }}>
      <svg width="116" height="116" style={{ transform: "rotate(-90deg)" }}>
        <circle cx="58" cy="58" r={r} fill="none" stroke="#1e293b" strokeWidth="9" />
        <circle cx="58" cy="58" r={r} fill="none" stroke={color} strokeWidth="9"
          strokeDasharray={circ} strokeDashoffset={circ * (1 - pct)} strokeLinecap="round"
          style={{ transition: "stroke-dashoffset 0.5s ease, stroke 0.3s" }} />
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
        <div style={{ fontSize: 20, fontWeight: 700, color: over ? "#f87171" : "#f1f5f9", lineHeight: 1 }}>{Math.round(value)}</div>
        <div style={{ fontSize: 10, color: "#475569", marginTop: 2 }}>из {goal} ккал</div>
      </div>
    </div>
  );
}

const s = {
  root: { minHeight: "100vh", background: "#080d1a", color: "#e2e8f0", fontFamily: "'Inter', system-ui, sans-serif", padding: "14px 14px 40px", maxWidth: 480, margin: "0 auto" },
  header: { display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 18 },
  title: { fontSize: 18, fontWeight: 700, color: "#f1f5f9", letterSpacing: -0.5 },
  subtitle: { fontSize: 11, color: "#334155", marginTop: 2 },
  tabs: { display: "flex", gap: 3, marginBottom: 16, background: "#0d1526", borderRadius: 10, padding: 3 },
  tab: (a) => ({ flex: 1, padding: "7px 0", borderRadius: 8, border: "none", cursor: "pointer", fontSize: 12, fontWeight: 600, background: a ? "#1d4ed8" : "transparent", color: a ? "#fff" : "#475569", transition: "all 0.2s" }),
  card: { background: "#0d1526", borderRadius: 14, padding: 14, marginBottom: 10, border: "1px solid #1a2540" },
  label: { fontSize: 10, fontWeight: 700, letterSpacing: 1, color: "#334155", textTransform: "uppercase", marginBottom: 10 },
  input: { flex: 1, background: "#1a2540", border: "1px solid #243356", borderRadius: 10, color: "#f1f5f9", fontSize: 14, padding: "9px 12px", outline: "none", minWidth: 0 },
  btn: (bg) => ({ padding: "9px 14px", background: bg || "#1d4ed8", border: "none", borderRadius: 10, color: "#fff", fontWeight: 700, fontSize: 13, cursor: "pointer", whiteSpace: "nowrap" }),
  entryRow: { display: "flex", alignItems: "center", padding: "9px 0", borderBottom: "1px solid #131d30" },
  badge: (c) => ({ display: "inline-block", background: c + "18", color: c, borderRadius: 4, padding: "2px 6px", fontSize: 10, fontWeight: 700 }),
  iconBtn: { background: "none", border: "none", cursor: "pointer", fontSize: 15, padding: "2px 4px", color: "#334155", lineHeight: 1 },
  favChip: (active) => ({
    display: "flex", alignItems: "center", gap: 6, padding: "7px 10px",
    background: active ? "#1a2e5a" : "#0d1526", border: `1px solid ${active ? "#2d4a8a" : "#1a2540"}`,
    borderRadius: 10, cursor: "pointer", transition: "all 0.15s", flexShrink: 0,
  }),
};

export default function KBJUDiary() {
  const [diary, setDiary] = useState({});
  const [goals, setGoals] = useState(DEFAULT_GOALS);
  const [favorites, setFavorites] = useState([]);
  const [tab, setTab] = useState("today");
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showGoals, setShowGoals] = useState(false);
  const [draftGoals, setDraftGoals] = useState(DEFAULT_GOALS);
  // Favorite add modal
  const [showFavModal, setShowFavModal] = useState(false);
  const [favDraft, setFavDraft] = useState({ name: "", calories: "", protein: "", fat: "", carbs: "" });
  const [favLoading, setFavLoading] = useState(false);
  const [favError, setFavError] = useState("");
  const [favInput, setFavInput] = useState("");
  // History expand
  const [expandedDay, setExpandedDay] = useState(null);

  const inputRef = useRef(null);

  useEffect(() => {
    (async () => {
      try { const d = await window.storage.get(STORAGE_KEY); if (d?.value) setDiary(JSON.parse(d.value)); } catch {}
      try { const g = await window.storage.get(GOALS_KEY); if (g?.value) { const p = JSON.parse(g.value); setGoals(p); setDraftGoals(p); } } catch {}
      try { const f = await window.storage.get(FAVORITES_KEY); if (f?.value) setFavorites(JSON.parse(f.value)); } catch {}
    })();
  }, []);

  const saveDiary = async (d) => { try { await window.storage.set(STORAGE_KEY, JSON.stringify(d)); } catch {} };
  const saveFavs = async (f) => { try { await window.storage.set(FAVORITES_KEY, JSON.stringify(f)); } catch {} };

  const today = getTodayKey();
  const todayEntries = diary[today] || [];
  const totals = todayEntries.reduce((a, e) => ({ calories: a.calories + e.calories, protein: a.protein + e.protein, fat: a.fat + e.fat, carbs: a.carbs + e.carbs }), { calories: 0, protein: 0, fat: 0, carbs: 0 });

  const addEntry = async (entryData) => {
    const entry = { id: Date.now(), time: new Date().toLocaleTimeString("ru", { hour: "2-digit", minute: "2-digit" }), ...entryData };
    const newDiary = { ...diary, [today]: [...todayEntries, entry] };
    setDiary(newDiary);
    await saveDiary(newDiary);
  };

  const handleAdd = async () => {
    if (!input.trim()) return;
    setLoading(true); setError("");
    try {
      const result = await analyzeFood(input.trim());
      if (!result) throw new Error("Не удалось распознать. Уточни описание.");
      await addEntry(result);
      setInput("");
      inputRef.current?.focus();
    } catch (e) { setError(e.message || "Ошибка. Попробуй ещё раз."); }
    setLoading(false);
  };

  const handleAddFavorite = async (fav) => {
    await addEntry({ name: fav.name, calories: fav.calories, protein: fav.protein, fat: fav.fat, carbs: fav.carbs });
  };

  const handleDelete = async (id) => {
    const newDiary = { ...diary, [today]: todayEntries.filter(e => e.id !== id) };
    setDiary(newDiary); await saveDiary(newDiary);
  };

  const deleteFavorite = async (id) => {
    const newFavs = favorites.filter(f => f.id !== id);
    setFavorites(newFavs); await saveFavs(newFavs);
  };

  const saveGoals = async () => {
    setGoals(draftGoals);
    try { await window.storage.set(GOALS_KEY, JSON.stringify(draftGoals)); } catch {}
    setShowGoals(false);
  };

  // Favorite modal: analyze by text
  const analyzeFavText = async () => {
    if (!favInput.trim()) return;
    setFavLoading(true); setFavError("");
    try {
      const result = await analyzeFood(favInput.trim());
      if (!result) throw new Error("Не удалось распознать");
      setFavDraft({ name: result.name, calories: result.calories, protein: result.protein, fat: result.fat, carbs: result.carbs });
    } catch (e) { setFavError(e.message); }
    setFavLoading(false);
  };

  const saveFavorite = async () => {
    const f = { id: Date.now(), name: favDraft.name, calories: Number(favDraft.calories), protein: Number(favDraft.protein), fat: Number(favDraft.fat), carbs: Number(favDraft.carbs) };
    if (!f.name || !f.calories) return;
    const newFavs = [...favorites, f];
    setFavorites(newFavs); await saveFavs(newFavs);
    setShowFavModal(false);
    setFavDraft({ name: "", calories: "", protein: "", fat: "", carbs: "" });
    setFavInput("");
  };

  const historyDays = Object.keys(diary).filter(d => d !== today && diary[d]?.length > 0).sort((a, b) => b.localeCompare(a)).slice(0, 14);

  return (
    <div style={s.root}>
      {/* Header */}
      <div style={s.header}>
        <div>
          <div style={s.title}>🥦 Дневник КБЖУ</div>
          <div style={s.subtitle}>{new Date().toLocaleDateString("ru", { weekday: "long", day: "numeric", month: "long" })}</div>
        </div>
        <button onClick={() => { setShowGoals(!showGoals); setDraftGoals(goals); }}
          style={{ background: "#0d1526", border: "1px solid #1a2540", borderRadius: 9, color: "#64748b", padding: "7px 12px", cursor: "pointer", fontSize: 12 }}>
          ⚙️ Нормы
        </button>
      </div>

      {/* Goals panel */}
      {showGoals && (
        <div style={{ ...s.card, marginBottom: 14 }}>
          <div style={s.label}>Дневные нормы</div>
          {[["calories", "Калории (ккал)"], ["protein", "Белки (г)"], ["fat", "Жиры (г)"], ["carbs", "Углеводы (г)"]].map(([key, label]) => (
            <div key={key} style={{ marginBottom: 8 }}>
              <div style={{ fontSize: 11, color: "#475569", marginBottom: 3 }}>{label}</div>
              <input type="number" style={{ ...s.input, flex: "unset", width: "100%", boxSizing: "border-box" }}
                value={draftGoals[key]} onChange={e => setDraftGoals(p => ({ ...p, [key]: Number(e.target.value) }))} />
            </div>
          ))}
          <button style={{ ...s.btn(), width: "100%", marginTop: 8 }} onClick={saveGoals}>Сохранить</button>
        </div>
      )}

      {/* Tabs */}
      <div style={s.tabs}>
        {[["today", "Сегодня"], ["favorites", "Избранное"], ["history", "История"]].map(([key, label]) => (
          <button key={key} style={s.tab(tab === key)} onClick={() => setTab(key)}>{label}</button>
        ))}
      </div>

      {/* TODAY */}
      {tab === "today" && (
        <>
          {/* Summary */}
          <div style={{ ...s.card, display: "flex", alignItems: "center", gap: 16 }}>
            <CalorieRing value={totals.calories} goal={goals.calories} />
            <div style={{ flex: 1 }}>
              <MacroBar label="Белки" value={totals.protein} goal={goals.protein} color="#60a5fa" />
              <MacroBar label="Жиры" value={totals.fat} goal={goals.fat} color="#f59e0b" />
              <MacroBar label="Углеводы" value={totals.carbs} goal={goals.carbs} color="#34d399" />
            </div>
          </div>

          {/* Favorites quick-add strip */}
          {favorites.length > 0 && (
            <div style={{ marginBottom: 10 }}>
              <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: 1, color: "#334155", textTransform: "uppercase", marginBottom: 7 }}>Быстрое добавление</div>
              <div style={{ display: "flex", gap: 7, overflowX: "auto", paddingBottom: 4 }}>
                {favorites.map(fav => (
                  <div key={fav.id} style={s.favChip(false)} onClick={() => handleAddFavorite(fav)}>
                    <div>
                      <div style={{ fontSize: 12, fontWeight: 600, color: "#cbd5e1", whiteSpace: "nowrap" }}>{fav.name}</div>
                      <div style={{ fontSize: 10, color: "#475569" }}>{fav.calories} ккал</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Add food */}
          <div style={s.card}>
            <div style={s.label}>Добавить</div>
            <div style={{ display: "flex", gap: 7 }}>
              <input ref={inputRef} style={s.input}
                placeholder="Гречка 150г, яйцо 2шт…"
                value={input} onChange={e => setInput(e.target.value)}
                onKeyDown={e => e.key === "Enter" && !loading && handleAdd()}
                disabled={loading} />
              <button style={s.btn()} onClick={handleAdd} disabled={loading || !input.trim()}>
                {loading ? "…" : "+ Добавить"}
              </button>
            </div>
            {error && <div style={{ marginTop: 7, fontSize: 11, color: "#f87171" }}>{error}</div>}
            {loading && <div style={{ marginTop: 7, fontSize: 11, color: "#475569" }}>Анализирую…</div>}
          </div>

          {/* Entries list */}
          {todayEntries.length > 0 && (
            <div style={s.card}>
              <div style={s.label}>Съедено сегодня</div>
              {[...todayEntries].reverse().map((e, i, arr) => (
                <div key={e.id} style={{ ...s.entryRow, borderBottom: i === arr.length - 1 ? "none" : "1px solid #131d30" }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: "#f1f5f9", marginBottom: 3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{e.name}</div>
                    <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                      <span style={s.badge("#60a5fa")}>Б {e.protein}г</span>
                      <span style={s.badge("#f59e0b")}>Ж {e.fat}г</span>
                      <span style={s.badge("#34d399")}>У {e.carbs}г</span>
                    </div>
                  </div>
                  <div style={{ textAlign: "right", marginLeft: 10, flexShrink: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: "#f1f5f9" }}>{e.calories} ккал</div>
                    <div style={{ fontSize: 10, color: "#334155" }}>{e.time}</div>
                  </div>
                  <button style={s.iconBtn} onClick={() => handleDelete(e.id)}>×</button>
                </div>
              ))}
            </div>
          )}

          {todayEntries.length === 0 && (
            <div style={{ textAlign: "center", padding: "40px 0", color: "#1e293b" }}>
              <div style={{ fontSize: 32 }}>🍽️</div>
              <div style={{ marginTop: 8, fontSize: 13 }}>Пока пусто — добавь первый приём</div>
            </div>
          )}
        </>
      )}

      {/* FAVORITES */}
      {tab === "favorites" && (
        <>
          <button style={{ ...s.btn(), width: "100%", marginBottom: 12 }} onClick={() => { setShowFavModal(true); setFavDraft({ name: "", calories: "", protein: "", fat: "", carbs: "" }); setFavInput(""); setFavError(""); }}>
            + Добавить постоянный продукт
          </button>

          {showFavModal && (
            <div style={{ ...s.card, marginBottom: 12 }}>
              <div style={s.label}>Новый продукт</div>
              {/* Quick analyze */}
              <div style={{ marginBottom: 12 }}>
                <div style={{ fontSize: 11, color: "#475569", marginBottom: 5 }}>Заполнить автоматически</div>
                <div style={{ display: "flex", gap: 7 }}>
                  <input style={s.input} placeholder="Творог 5% 100г" value={favInput}
                    onChange={e => setFavInput(e.target.value)}
                    onKeyDown={e => e.key === "Enter" && analyzeFavText()}
                    disabled={favLoading} />
                  <button style={s.btn("#334155")} onClick={analyzeFavText} disabled={favLoading || !favInput.trim()}>
                    {favLoading ? "…" : "Найти"}
                  </button>
                </div>
                {favError && <div style={{ marginTop: 5, fontSize: 11, color: "#f87171" }}>{favError}</div>}
              </div>

              <div style={{ borderTop: "1px solid #1a2540", paddingTop: 12 }}>
                <div style={{ fontSize: 11, color: "#475569", marginBottom: 8 }}>или введи вручную</div>
                {[["name", "Название"], ["calories", "Калории (ккал)"], ["protein", "Белки (г)"], ["fat", "Жиры (г)"], ["carbs", "Углеводы (г)"]].map(([key, label]) => (
                  <div key={key} style={{ marginBottom: 7 }}>
                    <div style={{ fontSize: 11, color: "#475569", marginBottom: 3 }}>{label}</div>
                    <input style={{ ...s.input, flex: "unset", width: "100%", boxSizing: "border-box" }}
                      type={key === "name" ? "text" : "number"}
                      value={favDraft[key]}
                      onChange={e => setFavDraft(p => ({ ...p, [key]: e.target.value }))} />
                  </div>
                ))}
                <div style={{ display: "flex", gap: 7, marginTop: 10 }}>
                  <button style={{ ...s.btn(), flex: 1 }} onClick={saveFavorite} disabled={!favDraft.name || !favDraft.calories}>Сохранить</button>
                  <button style={{ ...s.btn("#1a2540"), flex: 1 }} onClick={() => setShowFavModal(false)}>Отмена</button>
                </div>
              </div>
            </div>
          )}

          {favorites.length === 0 && !showFavModal && (
            <div style={{ textAlign: "center", padding: "40px 0", color: "#1e293b" }}>
              <div style={{ fontSize: 32 }}>⭐</div>
              <div style={{ marginTop: 8, fontSize: 13 }}>Добавь продукты, которые ешь регулярно</div>
              <div style={{ marginTop: 4, fontSize: 11, color: "#1a2540" }}>Они появятся на вкладке «Сегодня» для быстрого добавления</div>
            </div>
          )}

          {favorites.map(fav => (
            <div key={fav.id} style={s.card}>
              <div style={{ display: "flex", alignItems: "center" }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: "#f1f5f9", marginBottom: 5 }}>{fav.name}</div>
                  <div style={{ display: "flex", gap: 4 }}>
                    <span style={s.badge("#60a5fa")}>Б {fav.protein}г</span>
                    <span style={s.badge("#f59e0b")}>Ж {fav.fat}г</span>
                    <span style={s.badge("#34d399")}>У {fav.carbs}г</span>
                  </div>
                </div>
                <div style={{ textAlign: "right", marginLeft: 10 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: "#f1f5f9" }}>{fav.calories} ккал</div>
                </div>
                <button style={{ ...s.iconBtn, marginLeft: 8, fontSize: 17 }} onClick={() => deleteFavorite(fav.id)}>×</button>
              </div>
              <button style={{ ...s.btn("#132040"), width: "100%", marginTop: 10, fontSize: 12 }} onClick={() => { handleAddFavorite(fav); setTab("today"); }}>
                + Добавить сегодня
              </button>
            </div>
          ))}
        </>
      )}

      {/* HISTORY */}
      {tab === "history" && (
        <>
          {historyDays.length === 0 && (
            <div style={{ textAlign: "center", padding: "40px 0", color: "#1e293b" }}>
              <div style={{ fontSize: 32 }}>📅</div>
              <div style={{ marginTop: 8, fontSize: 13 }}>История появится после первого дня</div>
            </div>
          )}
          {historyDays.map(day => {
            const entries = diary[day] || [];
            const t = entries.reduce((a, e) => ({ calories: a.calories + e.calories, protein: a.protein + e.protein, fat: a.fat + e.fat, carbs: a.carbs + e.carbs }), { calories: 0, protein: 0, fat: 0, carbs: 0 });
            const calPct = Math.round((t.calories / goals.calories) * 100);
            const dateLabel = new Date(day).toLocaleDateString("ru", { day: "numeric", month: "long", weekday: "short" });
            const isExpanded = expandedDay === day;
            return (
              <div key={day} style={s.card}>
                <div style={{ display: "flex", alignItems: "center", cursor: "pointer" }} onClick={() => setExpandedDay(isExpanded ? null : day)}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: "#cbd5e1", marginBottom: 5 }}>{dateLabel}</div>
                    <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                      <span style={s.badge("#60a5fa")}>Б {Math.round(t.protein)}г</span>
                      <span style={s.badge("#f59e0b")}>Ж {Math.round(t.fat)}г</span>
                      <span style={s.badge("#34d399")}>У {Math.round(t.carbs)}г</span>
                    </div>
                  </div>
                  <div style={{ textAlign: "right", marginLeft: 10 }}>
                    <div style={{ fontSize: 14, fontWeight: 700, color: calPct > 105 ? "#f87171" : "#f1f5f9" }}>{Math.round(t.calories)} ккал</div>
                    <div style={{ fontSize: 10, color: calPct > 105 ? "#f87171" : "#475569" }}>{calPct}% нормы</div>
                  </div>
                  <div style={{ marginLeft: 8, color: "#334155", fontSize: 12 }}>{isExpanded ? "▲" : "▼"}</div>
                </div>
                {isExpanded && (
                  <div style={{ marginTop: 10, borderTop: "1px solid #131d30", paddingTop: 8 }}>
                    {entries.map((e, i) => (
                      <div key={e.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 0", borderBottom: i < entries.length - 1 ? "1px solid #0d1526" : "none" }}>
                        <div>
                          <div style={{ fontSize: 12, color: "#94a3b8" }}>{e.name}</div>
                          <div style={{ fontSize: 10, color: "#334155" }}>{e.time}</div>
                        </div>
                        <div style={{ fontSize: 12, fontWeight: 600, color: "#64748b" }}>{e.calories} ккал</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}