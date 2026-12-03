// Head coach only: switch Crew (follow runners, preset cheers and nudges) on or off. Off until switched on: the
// safeguarding note asks for the school's DSL to agree first (docs/SAFEGUARDING-NOTE.md, decision 8).
import { useEffect, useState } from 'react';
import { useAccount } from '../cloud/account';
import { useToast } from '../components/Toast';

export function CrewSetup() {
  const account = useAccount();
  const toast = useToast();
  const cloud = account?.isOwner ? account.crew : undefined;
  const [open, setOpen] = useState<boolean | null>(null);
  useEffect(() => {
    cloud?.isOpen().then(setOpen, () => setOpen(null));
  }, [cloud]);
  if (!cloud || open == null) return null;
  return (
    <label className="acct-label acct-toggle">
      <input
        type="checkbox"
        checked={open}
        onChange={(e) => {
          const on = e.target.checked;
          cloud.setOpen(on).then(
            () => {
              setOpen(on);
              toast(on ? 'Crew on: pupils can follow, cheer and nudge (presets only)' : 'Crew off', 'ok');
            },
            (err) => toast(`Could not change: ${err instanceof Error ? err.message : err}`, 'err'),
          );
        }}
      />
      Crew (pupils follow runners and send preset cheers and nudges; no messages; check with the DSL first)
    </label>
  );
}
