import styles from "./page.module.css";

export default function SacredScene() {
  return (
    <div className={styles.sacredScene} aria-hidden="true">
      <div className={styles.churchSky} />
      <div className={styles.church} />
      <img className={styles.pope} src="/ui/pope.svg" alt="" />
      <img
        className={`${styles.pope} ${styles.popeLate}`}
        src="/ui/pope.svg"
        alt=""
      />
      <img
        className={`${styles.pope} ${styles.popeHigh}`}
        src="/ui/pope.svg"
        alt=""
      />
      <img
        className={`${styles.pope} ${styles.popeSmall}`}
        src="/ui/pope.svg"
        alt=""
      />
      <img
        className={`${styles.pope} ${styles.popeWide}`}
        src="/ui/pope.svg"
        alt=""
      />
      <div className={styles.latinCross}>
        <span className={styles.crossStem} />
        <span className={styles.crossBar} />
      </div>
      <p className={styles.papalWords}>Papieskie bity</p>
    </div>
  );
}
