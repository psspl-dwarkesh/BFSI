// A policy's benefits now sit on its policy page. This address stays so earlier links and bookmarks still land there.
import { redirect } from 'next/navigation';

export default async function BenefitsPage({ params }: { params: Promise<{ policyNo: string }> }) {
  const { policyNo } = await params;
  redirect(`/c/policies/${policyNo}#benefits`);
}
