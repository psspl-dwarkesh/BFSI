import { Card, CardBody, Skeleton, SkeletonCard } from '@/ui';

export default function Loading() {
  return (
    <div className="pg">
      <div className="pg-stack pg-stack--tight">
        <Skeleton width="8rem" height={16} />
        <Skeleton width="14rem" height={28} />
        <Skeleton width="40%" />
      </div>
      <div className="pg-split" aria-busy="true">
        <span className="visually-hidden" role="status">Loading the claim…</span>
        <div className="pg-stack">
          <Card><CardBody><Skeleton width="35%" height={18} /><Skeleton lines={4} /></CardBody></Card>
          <Card><CardBody><Skeleton width="30%" height={18} /><Skeleton lines={3} /></CardBody></Card>
        </div>
        <SkeletonCard />
      </div>
    </div>
  );
}
