import { Card, CardBody, Skeleton, SkeletonCard } from '@/ui';

export default function Loading() {
  return (
    <div className="pg">
      <div className="pg-stack pg-stack--tight">
        <Skeleton width="8rem" height={16} />
        <Skeleton width="14rem" height={28} />
      </div>
      <div className="pg-stack" aria-busy="true">
        <span className="visually-hidden" role="status">Loading your claim…</span>
        <SkeletonCard />
        <Card><CardBody><Skeleton width="30%" height={18} /><Skeleton lines={4} /></CardBody></Card>
      </div>
    </div>
  );
}
