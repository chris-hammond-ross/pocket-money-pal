/**
 * "Get the app" (ADR 0033 "The PWA", ADR 0038): an Android phone that scanned a kiosk QR in
 * its browser is sent to Pocket Money Pal: Parents on Google Play. One button, no install
 * steps. The Play link carries the scanned link as an install referrer, so the app opens
 * already pairing (or setting up). With `PMP_PWA=1` on a secure origin there's also a small
 * "Install without the app store" link, which carries on in this tab as before: pairing, then
 * the install screen (`FinishSetup`). Who sees what is `getTheAppOf` in `@pmp/shared`.
 *
 * It sits at the two QR landings, `/parent/pair?code=…` and `/setup?token=…`, before
 * anything is used up.
 */
import { appLinkBrowserOf, getAppLinkOf, getTheAppOf, installDeviceOf } from '@pmp/shared';
import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { api } from '../../lib/api';
import { isNativeShell } from '../../lib/native';
import { captureChoseWeb, choseWeb, installHints, isSecure, markChoseWeb } from '../../lib/pwa';
import { sound } from '../../lib/sounds';
import { ArcadeButton } from '../arcade';
import classes from './parent.module.css';

/** The scanned link minus our own `web=1`: what the app is handed through Play. */
function linkToCarry(scanned: string): string {
  const url = new URL(scanned);
  url.searchParams.delete('web');
  return url.toString();
}

/**
 * Shows Get the app instead of `children` where the rule says so. `scanned` is the link the
 * phone opened (taken before the page tidies its address bar, as the setup token does).
 */
export function GetTheAppGate({
  scanned,
  setup = false,
  children,
}: {
  scanned: string;
  setup?: boolean;
  children: ReactNode;
}) {
  const [chosen, setChosen] = useState(() => {
    captureChoseWeb();
    return choseWeb();
  });
  const device = installDeviceOf(navigator.userAgent, navigator.maxTouchPoints);
  const inApp = isNativeShell();
  // Only an Android browser can see the screen; nobody else waits for health.
  const mightShow = !inApp && device === 'android';
  const health = useQuery({
    queryKey: ['health'],
    queryFn: api.health,
    enabled: mightShow,
    staleTime: 60_000,
  });
  if (!mightShow) return <>{children}</>;
  if (health.isPending) return null;
  const offer = getTheAppOf({
    inApp,
    device,
    secure: isSecure(),
    pwa: health.data?.pwa ?? false,
    chosenWeb: chosen,
  });
  if (!offer.store) return <>{children}</>;
  return (
    <GetTheApp
      link={getAppLinkOf(appLinkBrowserOf(installHints(false)), linkToCarry(scanned))}
      setup={setup}
      onChooseWeb={
        offer.pwaLink
          ? () => {
              markChoseWeb();
              setChosen(true);
            }
          : null
      }
    />
  );
}

function GetTheApp({
  link,
  setup,
  onChooseWeb,
}: {
  link: string;
  setup: boolean;
  onChooseWeb: (() => void) | null;
}) {
  return (
    <div className={classes.finish} role="dialog" aria-modal="true" aria-labelledby="get-app-title">
      <div className={classes.finishPaired}>{setup ? 'LET’S SET UP' : 'PAIR THIS PHONE'}</div>
      <img className={classes.finishIcon} src="/parent/icon-192.png" alt="" />
      <h1 id="get-app-title">Get the app</h1>
      <p>
        <b>Pocket Money Pal: Parents</b> is free on Google Play.{' '}
        {setup ? 'It opens straight into setting up.' : 'It opens already pairing this phone.'}
      </p>
      <div className={classes.finishGrow} />
      <ArcadeButton
        className={`${classes.finishButton} ${classes.getAppButton}`}
        data-pulse
        onClick={() => {
          sound.tap();
          location.href = link;
        }}
      >
        ▶ Get it on Google Play
      </ArcadeButton>
      {onChooseWeb && (
        <button
          type="button"
          className={classes.finishKeep}
          onClick={() => {
            sound.tap();
            onChooseWeb();
          }}
        >
          Install without the app store
        </button>
      )}
    </div>
  );
}
