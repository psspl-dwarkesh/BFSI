import { HeadingSkeleton, Bar } from '../skeletons';
import styles from '../../workspace.module.css';

export default function LoadingCases() {
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">Loading the case queue…</span>
      <HeadingSkeleton />
      <ul className={styles.queue} aria-hidden="true">
        {Array.from({ length: 6 }).map((_, i) => (
          <li key={i}>
            <div><Bar w="5rem" h="0.65rem" mb="0.45rem" /><Bar w="11rem" h="1rem" /></div>
            <div><Bar w="7rem" h="1.1rem" mb="0.4rem" /><Bar w="9rem" h="0.65rem" /></div>
            <div className={styles.queueMeta}><Bar w="6rem" h="1rem" mb="0.4rem" /><Bar w="5rem" h="0.65rem" /></div>
          </li>
        ))}
      </ul>
    </div>
  );
}
