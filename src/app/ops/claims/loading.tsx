import { Card, CardBody, Skeleton, SkeletonTable } from '@/ui';

export default function Loading() {
  return (
    <div className="pg">
      <div className="pg-stack pg-stack--tight">
        <Skeleton width="10rem" height={28} />
        <Skeleton width="60%" />
      </div>
      <Card><CardBody>
        <SkeletonTable rows={8} columns={6} label="Loading claims…" />
      </CardBody></Card>
    </div>
  );
}
