import { MustSignIn } from '../../../components/history';
import { viewer } from '../../../lib/viewer';

export const metadata = { title: 'Edit' };

// Each page in here also checks for the owner itself before it loads anything.
export default async function OwnerOnly({ children }) {
  const person = await viewer();
  if (!person) return <MustSignIn />;
  if (person.is_owner) return children;
  return (
    <div className="past">
      <h1>Edit the question</h1>
      <p style={{ margin: '14px 0 8px' }}>Only the site owner can edit questions. You’re signed in as {person.name}.</p>
    </div>
  );
}
