import { Card, CardBody, Skeleton, SkeletonTable } from '@/ui';

export default function Loading() {
  return (
    <div className="pg">
      <div className="pg-stack pg-stack--tight">
        <Skeleton width="14rem" height="1.75rem" />
        <Skeleton width="55%" />
      </div>
      <Skeleton width="30rem" height="2.25rem" shape="rect" />
      <section className="ops-kpis" aria-busy="true">
        <span className="visually-hidden" role="status">Loading claims analytics…</span>
        {Array.from({ length: 6 }, (_, i) => (
          <Card key={i}><CardBody><Skeleton width="60%" height="0.875rem" /><Skeleton width="40%" height="1.75rem" /></CardBody></Card>
        ))}
      </section>
      <Card><CardBody>
        <SkeletonTable rows={6} columns={6} label="Loading turnaround…" />
      </CardBody></Card>
      <div className="ops-charts">
        <Card><CardBody><SkeletonTable rows={4} columns={4} label="Loading rejection figures…" /></CardBody></Card>
        <Card><CardBody><SkeletonTable rows={4} columns={4} label="Loading straight-through figures…" /></CardBody></Card>
      </div>
    </div>
  );
}
