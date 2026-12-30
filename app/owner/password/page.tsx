import { changeOwnerPassword } from '@/app/owner/actions';
import { Profile } from '@/components/profile';
import { requireOwner } from '@/lib/owner';
export default async function Page() {
  const owner = await requireOwner();
  return <Profile name={owner.name} role="Product owner" facts={[['Access', 'Companies, logins and PF and ESI rates'], ['Not visible to you', 'Workers, attendance and pay']]}
    note="Other devices will be signed out." action={changeOwnerPassword} back={['/owner', 'Back to companies']} />;
}
