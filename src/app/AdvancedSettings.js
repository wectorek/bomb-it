"use client";

import styles from "./AdvancedSettings.module.css";

export const DEFAULT_ADVANCED = {
  zone: false,
  finale: false,
  finaleAfterSec: 0,
  finaleOnDuel: false,
  bombWarning: true,
  bombBlast: "cross",
  bombRange: 2,
  bombFuseSec: 1,
  bombCapacity: 1,
  hedge: false,
  hedgeRegrowSec: 8,
};

function finaleSeconds(value) {
  if (typeof value.finaleAfterSec === "number") {
    return value.finaleAfterSec > 0 ? value.finaleAfterSec : 0;
  }
  return value.finale ? 120 : 0;
}

function Choices({ options, value, onChange }) {
  return (
    <div className={styles.choices}>
      {options.map(([v, label]) => (
        <button
          key={v}
          type="button"
          className={`${styles.choice} ${v === value ? styles.choiceOn : ""}`}
          aria-pressed={v === value}
          onClick={() => onChange(v)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function Card({ title, hint, children }) {
  return (
    <section className={styles.card}>
      <h3 className={styles.cardTitle}>{title}</h3>
      {hint ? <p className={styles.hint}>{hint}</p> : null}
      {children}
    </section>
  );
}

export default function AdvancedSettings({ value, onChange }) {
  const set = (patch) => onChange({ ...value, ...patch });
  const finaleAfterSec = finaleSeconds(value);
  const finaleOnDuel = value.finaleOnDuel === true;
  const finaleOn = finaleAfterSec > 0 && !finaleOnDuel;
  const finaleMinutes = Math.max(1, Math.round(finaleAfterSec / 60) || 2);
  const finaleChoice = finaleOnDuel ? 2 : finaleOn ? 1 : 0;
  const finaleLabel = finaleOnDuel
    ? "rozwolnienie przy dwóch graczach"
    : finaleOn
      ? `rozwolnienie po ${finaleMinutes} min`
      : "bez rozwolnienia";

  return (
    <details className={styles.advanced}>
      <summary className={styles.summary}>
        Ustawienia zaawansowane
        <span className={styles.summaryMeta}>
          {finaleLabel}
          {value.zone ? " · strefa" : ""}
          {value.hedge ? ` · żywopłot ${value.hedgeRegrowSec ?? 8} s` : ""}
          {value.bombWarning === false ? " · bez ostrzeżenia" : ""}
          {` · ${value.bombBlast === "bomb" ? "bomba" : "krzyż"} ${value.bombRange ?? 2} · ${value.bombFuseSec ?? 1} s · naraz ${value.bombCapacity ?? 1}`}
        </span>
      </summary>
      <div className={styles.body}>
        <Card
          title="1. Rozwolnienie"
          hint="Arena się czyści, spadają kawałki, a zabrudzone pola ranią. Start po czasie, przy dwóch żywych graczach, albo wcale."
        >
          <Choices
            options={[
              [0, "Nie włączaj"],
              [1, "Po czasie"],
              [2, "Przy dwóch"],
            ]}
            value={finaleChoice}
            onChange={(flag) => {
              if (flag === 2) {
                set({ finale: true, finaleAfterSec: 0, finaleOnDuel: true });
                return;
              }
              if (flag === 0) {
                set({ finale: false, finaleAfterSec: 0, finaleOnDuel: false });
                return;
              }
              const seconds = finaleAfterSec > 0 ? finaleAfterSec : 120;
              set({
                finale: true,
                finaleAfterSec: seconds,
                finaleOnDuel: false,
              });
            }}
          />
          <p
            className={`${styles.status} ${finaleChoice > 0 ? styles.statusOn : ""}`}
          >
            {finaleOnDuel
              ? "Włączy się, gdy zostaną dwie żywe osoby. Jeśli mecz zaczął się we dwójkę, czeka 30 sekund."
              : finaleOn
                ? `Włączy się ${finaleMinutes} min po starcie rundy.`
                : "Wyłączone. Runda kończy się bez czyszczenia areny."}
          </p>
          {finaleOn ? (
            <label className={styles.range}>
              <span>Start po: {finaleMinutes} min</span>
              <input
                type="range"
                min="1"
                max="8"
                value={finaleMinutes}
                onChange={(event) => {
                  const seconds = Number(event.target.value) * 60;
                  set({
                    finale: true,
                    finaleAfterSec: seconds,
                    finaleOnDuel: false,
                  });
                }}
              />
            </label>
          ) : null}
        </Card>

        <Card
          title="2. Strefa"
          hint="Burza zjada brzeg planszy. Środek zostaje bezpieczny coraz krócej."
        >
          <Choices
            options={[
              [0, "Wyłączona"],
              [1, "Włączona"],
            ]}
            value={value.zone ? 1 : 0}
            onChange={(flag) => set({ zone: flag === 1 })}
          />
          <p
            className={`${styles.status} ${value.zone ? styles.statusOn : ""}`}
          >
            {value.zone
              ? "Włączona. Bezpieczny środek kurczy się w trakcie rundy."
              : "Cała plansza zostaje dostępna."}
          </p>
        </Card>

        <Card
          title="3. Żywopłot"
          hint="Zielone bloki wybuch ścina, a po chwili odrastają. Domyślnie żywopłotu nie ma na planszy."
        >
          <Choices
            options={[
              [0, "Wyłączony"],
              [1, "Włączony"],
            ]}
            value={value.hedge ? 1 : 0}
            onChange={(flag) => set({ hedge: flag === 1 })}
          />
          <p
            className={`${styles.status} ${value.hedge ? styles.statusOn : ""}`}
          >
            {value.hedge
              ? `Włączony. Ścięty żywopłot odrasta po ${value.hedgeRegrowSec ?? 8} s.`
              : "Wyłączony. Na planszy są tylko zwykłe skrzynki i twarde ściany."}
          </p>
          {value.hedge ? (
            <label className={styles.range}>
              <span>Odrasta po: {value.hedgeRegrowSec ?? 8} s</span>
              <input
                type="range"
                min="1"
                max="30"
                value={value.hedgeRegrowSec ?? 8}
                onChange={(event) =>
                  set({ hedgeRegrowSec: Number(event.target.value) })
                }
              />
            </label>
          ) : null}
        </Card>

        <Card
          title="4. Ostrzeżenie o zasięgu"
          hint="Tuż przed wybuchem pola w zasięgu bomby podświetlają się na chwilę."
        >
          <Choices
            options={[
              [1, "Włączone"],
              [0, "Wyłączone"],
            ]}
            value={value.bombWarning === false ? 0 : 1}
            onChange={(flag) => set({ bombWarning: flag === 1 })}
          />
          <p
            className={`${styles.status} ${value.bombWarning === false ? "" : styles.statusOn}`}
          >
            {value.bombWarning === false
              ? "Pola w zasięgu nie podświetlają się przed wybuchem."
              : "Włączone. Podświetlenie gaśnie, gdy bomba wybucha."}
          </p>
        </Card>

        <Card
          title="5. Bomba"
          hint="Krzyż leci w cztery strony. Bomba pokrywa cały kwadrat. Zasięg, lont i liczbę bomb naraz ustawiasz tu. Bonus zasięgu dokłada jeszcze dwa pola."
        >
          <Choices
            options={[
              ["cross", "Krzyż"],
              ["bomb", "Bomba"],
            ]}
            value={value.bombBlast === "bomb" ? "bomb" : "cross"}
            onChange={(blast) => set({ bombBlast: blast })}
          />
          <label className={styles.range}>
            <span>Zasięg: {value.bombRange ?? 2}</span>
            <input
              type="range"
              min="1"
              max="8"
              value={value.bombRange ?? 2}
              onChange={(event) =>
                set({ bombRange: Number(event.target.value) })
              }
            />
          </label>
          <label className={styles.range}>
            <span>Wybuch po: {value.bombFuseSec ?? 1} s</span>
            <input
              type="range"
              min="1"
              max="10"
              value={value.bombFuseSec ?? 1}
              onChange={(event) =>
                set({ bombFuseSec: Number(event.target.value) })
              }
            />
          </label>
          <label className={styles.range}>
            <span>Bomb naraz: {value.bombCapacity ?? 1}</span>
            <input
              type="range"
              min="1"
              max="5"
              value={value.bombCapacity ?? 1}
              onChange={(event) =>
                set({ bombCapacity: Number(event.target.value) })
              }
            />
          </label>
        </Card>

        <button
          type="button"
          className={styles.reset}
          onClick={() => onChange(DEFAULT_ADVANCED)}
        >
          Przywróć domyślne
        </button>
      </div>
    </details>
  );
}
