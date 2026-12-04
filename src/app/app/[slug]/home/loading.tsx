import { HeadingSkeleton, StatTilesSkeleton, PanelSkeleton } from '../skeletons';

export default function LoadingOverview() {
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">Loading workspace overview…</span>
      <HeadingSkeleton />
      <StatTilesSkeleton count={4} />
      <PanelSkeleton lines={3} />
    </div>
  );
}
