import { Card, CardBody, Skeleton, SkeletonCard, SkeletonTable } from '@/ui';

export default function Loading() {
  return (
    <div className="pg">
      <div className="pg-stack pg-stack--tight">
        <Skeleton width="9rem" height="1.75rem" />
        <Skeleton width="45%" />
      </div>
      <div className="pg-grid">
        <SkeletonCard label="Loading your worklist…" />
        <SkeletonCard />
      </div>
      <Card><CardBody>
        <SkeletonTable rows={5} columns={4} />
      </CardBody></Card>
    </div>
  );
}
