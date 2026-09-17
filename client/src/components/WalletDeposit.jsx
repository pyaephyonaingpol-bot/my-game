import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { fetchMyWallet } from '../lib/tronWallet';

/**
 * Shows the custodial TRON deposit address after Google sign-in.
 * The HD seed never leaves the game server.
 */
export function WalletDeposit() {
  const { session, isSignedIn } = useAuth();
  const [wallet, setWallet] = useState(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isSignedIn || !session?.access_token) {
      setWallet(null);
      setError('');
      return undefined;
    }

    let alive = true;
    fetchMyWallet(session.access_token).then((result) => {
      if (!alive) return;
      if (result?.error) {
        setWallet(null);
        setError(result.message || result.error);
        return;
      }
      setError('');
      setWallet(result);
    });

    return () => {
      alive = false;
    };
  }, [isSignedIn, session?.access_token]);

  if (!isSignedIn) return null;

  const copyAddress = async () => {
    if (!wallet?.address) return;
    try {
      await navigator.clipboard.writeText(wallet.address);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  const trx = wallet?.chain?.trx;
  const usdt = wallet?.chain?.usdt;

  return (
    <div className="wallet-deposit">
      <p className="wallet-deposit-label">TRON deposit</p>
      {wallet?.address ? (
        <>
          <code className="wallet-deposit-address">{wallet.address}</code>
          <button type="button" className="ghost wallet-deposit-copy" onClick={copyAddress}>
            {copied ? 'Copied' : 'Copy'}
          </button>
          {(trx != null || usdt != null) && (
            <p className="wallet-deposit-bal">
              {trx != null ? `${Number(trx).toFixed(2)} TRX` : ''}
              {trx != null && usdt != null ? ' · ' : ''}
              {usdt != null ? `${Number(usdt).toFixed(2)} USDT` : ''}
            </p>
          )}
        </>
      ) : (
        <p className="auth-muted">{error || 'Assigning a unique deposit address…'}</p>
      )}
    </div>
  );
}
