import { Card, CardBody, Skeleton, SkeletonTable } from '@/ui';

export default function Loading() {
  return (
    <div className="pg">
      <div className="pg-stack pg-stack--tight">
        <Skeleton width="12rem" height={28} />
        <Skeleton width="55%" />
      </div>
      <section className="pg-grid pg-grid--wide" aria-busy="true">
        <span className="visually-hidden" role="status">Loading audit events…</span>
        {Array.from({ length: 4 }, (_, i) => (
          <Card key={i}><CardBody><Skeleton width="60%" height={14} /><Skeleton width="35%" height={24} /></CardBody></Card>
        ))}
      </section>
      <Card><CardBody>
        <SkeletonTable rows={8} columns={5} label="Loading audit events…" />
      </CardBody></Card>
    </div>
  );
}
