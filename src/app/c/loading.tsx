import { Card, CardBody, Skeleton, SkeletonCard } from '@/ui';

export default function Loading() {
  return (
    <div className="pg">
      <div className="pg-stack pg-stack--tight">
        <Skeleton width="8rem" height={16} />
        <Skeleton width="16rem" height={28} />
      </div>
      <div className="pg-grid" aria-busy="true">
        <span className="visually-hidden" role="status">Loading your cover…</span>
        <SkeletonCard />
        <SkeletonCard />
      </div>
      <Card><CardBody><Skeleton width="40%" height={18} /><Skeleton lines={3} /></CardBody></Card>
    </div>
  );
}
