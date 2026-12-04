import { getLocale } from '@/i18n';
import { Card, CardBody, Skeleton, SkeletonCard } from '@/ui';

export default async function Loading() {
  const hi = (await getLocale()) === 'hi';
  return (
    <div className="pg">
      <div className="pg-stack pg-stack--tight">
        <Skeleton width="8rem" height="1rem" />
        <Skeleton width="16rem" height="1.75rem" />
      </div>
      <div className="pg-stack" aria-busy="true">
        <Skeleton width="100%" height="2.5rem" shape="rect" />
        <SkeletonCard label={hi ? 'रिन्यूअल कोटेशन लोड हो रहा है…' : 'Loading your renewal quote…'} />
        <Card><CardBody><Skeleton width="30%" height="1.125rem" /><Skeleton lines={5} /></CardBody></Card>
      </div>
    </div>
  );
}
