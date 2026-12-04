import { HeadingSkeleton, StatTilesSkeleton, PanelSkeleton } from '../skeletons';

export default function LoadingReports() {
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">Loading reports…</span>
      <HeadingSkeleton />
      <StatTilesSkeleton count={4} />
      <PanelSkeleton lines={3} title="10rem" />
      <PanelSkeleton lines={5} title="9rem" />
    </div>
  );
}
