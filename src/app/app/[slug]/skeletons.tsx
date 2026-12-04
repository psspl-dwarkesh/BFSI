import styles from '../workspace.module.css';

/** A single shimmering placeholder bar. Width/height are passed as CSS lengths. */
export function Bar({ w = '100%', h = '1rem', mb }: { w?: string; h?: string; mb?: string }) {
  return <div className={styles.skeleton} style={{ inlineSize: w, blockSize: h, marginBlockEnd: mb }} aria-hidden="true" />;
}

/** Heading placeholder: an eyebrow line plus a title line. */
export function HeadingSkeleton() {
  return (
    <div className={styles.heading}>
      <div style={{ flex: 1 }}>
        <Bar w="11rem" h="0.7rem" mb="0.6rem" />
        <Bar w="17rem" h="1.5rem" />
      </div>
    </div>
  );
}

/** A row of KPI/stat tiles. */
export function StatTilesSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className={styles.metrics}>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className={styles.statTile}>
          <Bar w="6rem" h="0.65rem" mb="0.85rem" />
          <Bar w="3.5rem" h="1.6rem" mb="0.85rem" />
          <Bar w="5rem" h="0.6rem" />
        </div>
      ))}
    </div>
  );
}

/** A panel with a title and a few body lines. */
export function PanelSkeleton({ lines = 3, title = '12rem' }: { lines?: number; title?: string }) {
  return (
    <section className={styles.panel}>
      <Bar w={title} h="1rem" mb="1.1rem" />
      {Array.from({ length: lines }).map((_, i) => (
        <Bar key={i} h="1.5rem" mb="0.65rem" />
      ))}
    </section>
  );
}
