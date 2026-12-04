import { HeadingSkeleton, PanelSkeleton } from '../skeletons';

export default function LoadingAudit() {
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">Loading audit trail…</span>
      <HeadingSkeleton />
      <PanelSkeleton lines={8} title="11rem" />
    </div>
  );
}
