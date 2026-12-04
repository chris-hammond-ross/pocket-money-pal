/**
 * Setup's licence stage (spec 010, ADR 0039): one key field, and "Don't have a licence?"
 * under it (to the website's pricing, where Play's rules allow a link). No button: once the
 * key is complete it's checked, and a good one moves on by itself. Self-hosters type the code
 * word from the README (`SELF-HOSTED`) instead; nothing on screen mentions it.
 */
import {
  acceptsLicenceKeyEdit,
  formatLicenceKey,
  licenceKeyCaret,
  isCompleteLicenceKey,
  selfHostedCodeWordOf,
  type RelayInfo,
} from '@pmp/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArcadeButton, CloseButton, Sheet } from '../../components/arcade';
import { connectProblem, useMayLinkToPurchase } from '../../components/parent/RemoteAccess';
import { api, ApiError } from '../../lib/api';
import { sound } from '../../lib/sounds';
import classes from './setup.module.css';

export const PRICING_URL = 'https://pocketmoneypal.com/#pricing';

/** How long "✓ Licence added" shows before setup moves on. */
const ADDED_PAUSE_MS = 900;

/** The PC has remote access already (this setup added it, or it was there before). */
export function hasLicence(info: RelayInfo | undefined): boolean {
  return info?.state === 'connected' || info?.state === 'connecting';
}

export function LicenceStage({ onNext }: { onNext: () => void }) {
  const queryClient = useQueryClient();
  const relay = useQuery({ queryKey: ['setup-relay'], queryFn: api.setupRelay, retry: false });
  const mayLink = useMayLinkToPurchase();
  const [text, setText] = useState('');
  const [justAdded, setJustAdded] = useState(false);
  const [askMove, setAskMove] = useState(false);

  // Typing or pasting reformats the key (PMP-XXXXX-…); the cursor goes back where it was.
  const input = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (caret.current === null) return;
    input.current?.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  }, [text]);

  const connect = useMutation({
    mutationFn: ({ key, takeOver }: { key: string; takeOver: boolean }) =>
      api.connectSetupRelay(key, takeOver),
    onSuccess: (info) => {
      setAskMove(false);
      queryClient.setQueryData(['setup-relay'], info);
      setJustAdded(true);
      sound.coin();
    },
    onError: (err) => {
      if (err instanceof ApiError && err.code === 'licence-in-use') {
        setAskMove(true);
        return;
      }
      sound.sad();
      // Ready to paste over: the field kept focus (and the phone its keyboard).
      input.current?.focus();
      input.current?.select();
    },
  });

  // The page re-renders as the draft saves: keep the pause from restarting each time.
  const onNextRef = useRef(onNext);
  useEffect(() => {
    onNextRef.current = onNext;
  });
  useEffect(() => {
    if (!justAdded) return;
    const timer = setTimeout(() => onNextRef.current(), ADDED_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [justAdded]);

  const word = selfHostedCodeWordOf(text);
  const complete = word === null && isCompleteLicenceKey(text);
  const inUse = connect.error instanceof ApiError && connect.error.code === 'licence-in-use';
  const failed = connect.isError && !inUse;

  // Back on this stage with the licence already in (or a PC that had one): nothing to type.
  if (!justAdded && hasLicence(relay.data)) {
    return <p className={classes.licenceAdded}>✓ Licence added</p>;
  }

  return (
    <>
      <input
        ref={input}
        className={classes.licenceInput}
        data-state={justAdded ? 'ok' : failed ? 'bad' : undefined}
        placeholder="PMP-XXXXX-XXXXX-XXXXX-XXXXX"
        value={text}
        // Not `disabled`: that would drop focus, and close the phone's keyboard.
        readOnly={connect.isPending || justAdded}
        autoFocus
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
        aria-label="Licence key"
        aria-invalid={failed || undefined}
        onChange={(e) => {
          const raw = e.target.value;
          connect.reset();
          // The code word stays as typed, not formatted into a key.
          if (selfHostedCodeWordOf(raw)) {
            setText(raw.toUpperCase());
            return;
          }
          const at = e.target.selectionStart ?? raw.length;
          if (!acceptsLicenceKeyEdit(text, raw)) {
            // The key is complete: put it back, with the cursor where it was.
            const el = e.target;
            requestAnimationFrame(() => el.setSelectionRange(at - 1, at - 1));
            return;
          }
          const next = formatLicenceKey(raw);
          caret.current = licenceKeyCaret(raw, at, next);
          setText(next);
          if (isCompleteLicenceKey(next)) {
            connect.mutate({ key: next, takeOver: false });
          }
        }}
      />

      {connect.isPending && (
        <p className={classes.licenceChecking} role="status">
          ⏳ Checking…
        </p>
      )}

      {failed && (
        <div role="alert">
          <p className={classes.error}>{connectProblem(connect.error, mayLink)}</p>
          {complete && (
            <ArcadeButton
              tone="ghost"
              size="small"
              className={classes.licenceRetry}
              onClick={() => {
                sound.tap();
                connect.mutate({ key: text, takeOver: false });
              }}
            >
              Try again
            </ArcadeButton>
          )}
        </div>
      )}

      {justAdded && <p className={classes.licenceAdded}>✓ Licence added</p>}

      {word === 'complete' && (
        <div className={classes.selfHosted}>
          <b>🛠 Self-hosted</b>
          <p>
            No relay. Phones reach this device on your local network, or at your own HTTPS address
            (a reverse proxy, Tailscale, and so on). You can add a licence later in Setup.
          </p>
          <ArcadeButton size="small" onClick={onNext}>
            Continue self-hosted
          </ArcadeButton>
        </div>
      )}

      {mayLink && word !== 'complete' && !justAdded && (
        <a className={classes.licenceLink} href={PRICING_URL} target="_blank" rel="noopener">
          Don’t have a licence?
        </a>
      )}

      {askMove && (
        <Sheet
          opened
          short
          onClose={() => setAskMove(false)}
          head={
            <>
              <span className={classes.sheetTitle}>🔁 Move remote access?</span>
              <CloseButton onClick={() => setAskMove(false)} />
            </>
          }
          footer={
            <div className={classes.sheetActions}>
              <ArcadeButton
                disabled={connect.isPending}
                onClick={() => connect.mutate({ key: text, takeOver: true })}
              >
                {connect.isPending ? '⏳ Moving…' : 'Move it'}
              </ArcadeButton>
              <ArcadeButton tone="ghost" size="small" onClick={() => setAskMove(false)}>
                Cancel
              </ArcadeButton>
            </div>
          }
        >
          <p className={classes.sheetNote}>
            This licence is in use on another device. Move remote access to this device? The other
            device’s phones will stop working remotely.
          </p>
          {connect.isError && !inUse && (
            <p className={classes.error}>{connectProblem(connect.error, mayLink)}</p>
          )}
        </Sheet>
      )}
    </>
  );
}
