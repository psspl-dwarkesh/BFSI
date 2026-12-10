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
        <SkeletonCard label={hi ? 'आपके प्लान लोड हो रहे हैं…' : 'Loading your plans…'} />
        <Card><CardBody><Skeleton width="30%" height="1.125rem" /><Skeleton lines={4} /></CardBody></Card>
      </div>
    </div>
  );
}
