import styles from "./page.module.css";
import GameFrame from "./GameFrame";
import SacredScene from "./SacredScene";

export default function Home() {
  return (
    <div className={styles.page}>
      <SacredScene />
      <GameFrame />
    </div>
  );
}
