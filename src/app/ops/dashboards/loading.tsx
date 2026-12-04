import { Card, CardBody, Skeleton, SkeletonTable } from '@/ui';

export default function Loading() {
  return (
    <div className="pg">
      <div className="pg-stack pg-stack--tight">
        <Skeleton width="14rem" height={28} />
        <Skeleton width="55%" />
      </div>
      <section className="pg-grid pg-grid--wide" aria-busy="true">
        <span className="visually-hidden" role="status">Loading dashboards…</span>
        {Array.from({ length: 5 }, (_, i) => (
          <Card key={i}><CardBody><Skeleton width="50%" height={14} /><Skeleton width="30%" height={28} /></CardBody></Card>
        ))}
      </section>
      <Card><CardBody>
        <SkeletonTable rows={6} columns={4} label="Loading figures…" />
      </CardBody></Card>
    </div>
  );
}
