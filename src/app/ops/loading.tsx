import { Skeleton, SkeletonCard } from '@/ui';

export default function Loading() {
  return (
    <div className="pg">
      <div className="pg-stack pg-stack--tight">
        <Skeleton width="9rem" height={28} />
        <Skeleton width="40%" />
      </div>
      <div className="pg-grid pg-grid--wide">
        <SkeletonCard label="Loading your queue…" />
        <SkeletonCard />
      </div>
    </div>
  );
}
