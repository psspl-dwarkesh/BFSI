import { Card, CardBody, Skeleton, SkeletonTable } from '@/ui';

export default function Loading() {
  return (
    <div className="pg">
      <div className="pg-stack pg-stack--tight">
        <Skeleton width="14rem" height="1.75rem" />
        <Skeleton width="55%" />
      </div>
      <Skeleton width="16rem" height="2.25rem" shape="rect" />
      <Card aria-busy="true"><CardBody>
        <span className="visually-hidden" role="status">Loading the value scorecard…</span>
        <SkeletonTable rows={6} columns={4} label="Loading measures…" />
      </CardBody></Card>
    </div>
  );
}
