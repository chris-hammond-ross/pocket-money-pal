import {
  formatPairingCode,
  nativeCan,
  normalisePairingCode,
  scannedPairingOf,
  type DeviceMe,
  type PairCheckResult,
} from '@pmp/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { api, ApiError } from '../../lib/api';
import { celebrate } from '../../lib/confetti';
import { nativeInfo, nativeRequest, NativeError } from '../../lib/native';
import { markFinishSetup } from '../../lib/pwa';
import { sound } from '../../lib/sounds';
import { ArcadeButton } from '../arcade';
import classes from './parent.module.css';

function codeProblem(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 404) return 'That code doesn’t exist. Check it and try again.';
    if (err.status === 410) return 'That code has expired or was already used. Ask for a new one.';
    if (err.status === 403) return 'This is the family device. Pair a phone instead.';
    if (err.status === 400) return 'A code has 8 letters and numbers, like K7QM-4PXD.';
  }
  return 'Can’t reach the family device. Check you’re on the home Wi-Fi.';
}

/**
 * "Pair this phone" (ADR 0008): for a phone that isn't paired, or was revoked. A code
 * comes from the QR (`/parent/pair?code=…`) or is typed; then the phone picks which
 * grown-up it's for.
 */
export function PairScreen({ onPaired }: { onPaired?: (me: DeviceMe) => void }) {
  const [params] = useSearchParams();
  const queryClient = useQueryClient();
  const [typed, setTyped] = useState(() => params.get('code') ?? '');
  const [checked, setChecked] = useState<{ code: string; result: PairCheckResult } | null>(null);

  const check = useMutation({
    mutationFn: (code: string) => api.checkPairingCode(code),
    onSuccess: (result, code) => {
      setChecked({ code, result });
      sound.pop();
    },
    onError: () => sound.sad(),
  });

  const pair = useMutation({
    mutationFn: ({ code, parentId }: { code: string; parentId: number }) =>
      api.pair(code, parentId),
    onSuccess: (me) => {
      // Paired, or moved here from another address: install the app next (spec 009).
      markFinishSetup();
      sound.fanfare();
      celebrate({ count: 140, y: 0.5 });
      onPaired?.(me);
      // /parent/pair then redirects to /parent by itself, saying who it paired as.
      queryClient.setQueryData(['device-me'], me);
      void queryClient.invalidateQueries();
    },
    onError: () => sound.sad(),
  });

  // A code from the QR is checked straight away.
  const fromQr = params.get('code');
  useEffect(() => {
    const code = fromQr ? normalisePairingCode(fromQr) : null;
    if (code) check.mutate(code);
    // Once, for the code the page opened with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromQr]);

  const code = normalisePairingCode(typed);

  // In the parents' app: scan the kiosk's code with the camera (ADR 0035). A code for this
  // address is checked here; one for another address is opened, and the app moves there.
  const shell = useQuery({ queryKey: ['native-info'], queryFn: nativeInfo, staleTime: Infinity });
  const [scanProblem, setScanProblem] = useState<string | null>(null);
  const scan = async () => {
    sound.tap();
    setScanProblem(null);
    try {
      const { text } = await nativeRequest('scanQr');
      const scanned = scannedPairingOf(text);
      if (!scanned) {
        sound.sad();
        setScanProblem('That isn’t a Pocket Money Pal code. Scan the one on the family screen.');
      } else if (scanned.url && new URL(scanned.url).origin !== location.origin) {
        location.href = scanned.url;
      } else if (scanned.code) {
        setTyped(formatPairingCode(scanned.code));
        check.mutate(scanned.code);
      }
    } catch (err) {
      if (err instanceof NativeError && err.code === 'cancelled') return;
      sound.sad();
      setScanProblem('The camera couldn’t read a code. Try again, or type it below.');
    }
  };

  if (checked) {
    return (
      <div className={classes.pairScreen}>
        <div className={classes.logo}>📱</div>
        <h1>WHO’S THIS PHONE FOR?</h1>
        <p>It will check chores as this grown-up.</p>
        <div className={classes.who2}>
          {checked.result.parents.map((p) => (
            <ArcadeButton
              key={p.id}
              disabled={pair.isPending}
              onClick={() => pair.mutate({ code: checked.code, parentId: p.id })}
            >
              🧙 {p.name}
            </ArcadeButton>
          ))}
        </div>
        {pair.error && <p className={classes.error}>{codeProblem(pair.error)}</p>}
        <ArcadeButton tone="ghost" size="small" onClick={() => setChecked(null)}>
          ‹ Use a different code
        </ArcadeButton>
      </div>
    );
  }

  return (
    <div className={classes.pairScreen}>
      <div className={classes.logo}>🐷</div>
      <h1>PAIR THIS PHONE</h1>
      <p>
        Ask a grown-up whose phone is already paired to open <b>🎮 Players → Pair another phone</b>,
        then{' '}
        {nativeCan(shell.data ?? null, 'scanQr')
          ? 'scan the code with this app.'
          : 'scan the code with your camera.'}
      </p>
      <p>No phone paired yet? The quest board on the family device shows a code.</p>
      {nativeCan(shell.data ?? null, 'scanQr') && (
        <>
          <ArcadeButton onClick={() => void scan()}>📷 Scan the code</ArcadeButton>
          {scanProblem && <p className={classes.error}>{scanProblem}</p>}
        </>
      )}
      <p>Or type the code here:</p>
      <input
        className={classes.codeInput}
        placeholder="K7QM-4PXD"
        value={typed}
        maxLength={12}
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
        aria-label="Pairing code"
        onChange={(e) => setTyped(e.target.value)}
        onBlur={() => code && setTyped(formatPairingCode(code))}
      />
      {check.error && <p className={classes.error}>{codeProblem(check.error)}</p>}
      <ArcadeButton disabled={!code || check.isPending} onClick={() => code && check.mutate(code)}>
        ▶ Next
      </ArcadeButton>
    </div>
  );
}
