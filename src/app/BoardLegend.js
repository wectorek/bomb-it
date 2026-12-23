"use client";

import styles from "./page.module.css";
import { wallSpriteUrl } from "./assets";

const BLOCKS = [
  {
    key: "border",
    label: "Krawędź",
    hint: "Nie da się jej zniszczyć.",
  },
  {
    key: "solid",
    label: "Twarda ściana",
    hint: "Bomba się na niej zatrzymuje.",
  },
  {
    key: "destructible",
    label: "Skrzynka",
    hint: "Wybuch ją niszczy. Czasem jest pod nią bonus.",
  },
  {
    key: "hedge",
    label: "Żywopłot",
    hint: "Wybuch go ścina, potem odrasta.",
  },
];

export default function BoardLegend({ themeId = "bee", hedge = false }) {
  const blocks = hedge ? BLOCKS : BLOCKS.filter((block) => block.key !== "hedge");
  return (
    <aside className={styles.legend} aria-label="Legenda bloków">
      <p className={styles.legendTitle}>Bloki</p>
      <ul className={styles.legendList}>
        {blocks.map((block) => (
          <li key={block.key} className={styles.legendItem}>
            <span
              className={styles.legendSwatch}
              style={{
                backgroundImage: `url(${wallSpriteUrl({
                  type: block.key === "border" ? "destructible" : block.key,
                  permanent: block.key === "border",
                  themeId,
                })})`,
              }}
              aria-hidden="true"
            />
            <span>
              <span className={styles.legendLabel}>{block.label}</span>
              <span className={styles.legendHint}>{block.hint}</span>
            </span>
          </li>
        ))}
      </ul>
    </aside>
  );
}
