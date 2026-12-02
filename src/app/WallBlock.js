"use client";

import { wallSpriteUrl } from "./assets";
import styles from "./WallBlock.module.css";
import { cellToPixels, wallBlockSize } from "./board";

export default function WallBlock({
  row,
  col,
  type = "destructible",
  permanent = false,
  themeId = "bee",
}) {
  const { x, y } = cellToPixels(row, col);
  const backgroundImage = `url(${wallSpriteUrl({ type, permanent, themeId })})`;

  return (
    <div
      className={`${styles.block} ${type === "hedge" ? styles.hedge : ""}`}
      style={{
        left: `${x}px`,
        top: `${y}px`,
        width: `${wallBlockSize}px`,
        height: `${wallBlockSize}px`,
        backgroundImage,
      }}
    />
  );
}
